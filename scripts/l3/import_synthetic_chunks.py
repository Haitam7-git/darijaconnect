"""Import the SYNTHETIC chunks into ``synthetic_chunks``: validated, planned, idempotent, non destructive.

Run from the repository root:  python -m scripts.l3.import_synthetic_chunks [options]

How it works
  1. The whole chunk file is validated before any database connection (see ``validate_chunks``).
     One invalid line rejects the whole file.
  2. The database is READ to build a plan: which chunks are new, which changed, which are unchanged,
     which database chunks no longer exist in the file (stale), which database documents are absent
     from the file (orphans).
  3. Only the necessary writes are executed, in ONE transaction protected by an advisory lock.
     Any error rolls everything back. Unchanged rows are never rewritten.

Safety
  --check-only   validate the file and the manifest, never opens a database connection.
  --dry-run      read the database, print the plan, write nothing (read-only transaction).
  --prune        explicit opt-in: delete stale chunks. Scope: documents present in the file only,
                 ``is_synthetic = TRUE`` only, at most --max-prune rows (default 20).
  Without --prune stale chunks are only reported; orphan documents are never deleted by this script.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
from dataclasses import dataclass, field
from pathlib import Path
from typing import Iterable, NamedTuple

from scripts.l3 import config

CHUNKS_FILE = config.ROOT / "data/synthetic/processed/chunks.jsonl"
MANIFEST_FILE = config.ROOT / "data/synthetic/manifest.json"

MAX_LANGUAGE_LENGTH = 10  # VARCHAR(10) in infra/sql/001_synthetic_chunks.sql
DEFAULT_MAX_PRUNE = 20
IMPORT_LOCK_KEY = 7330100001  # arbitrary constant: serialises concurrent L3 imports
LOCK_TIMEOUT = "10s"

_SHA256_HEX = re.compile(r"^[0-9a-f]{64}$")


class ImportValidationError(ValueError):
    """The chunk file (or the manifest) is invalid. Nothing was written."""


class ImportChunk(NamedTuple):
    document_id: str
    ordinal: int
    language: str
    content: str
    content_hash: str


class ExistingChunk(NamedTuple):
    document_id: str
    chunk_index: int
    language: str
    content: str
    content_hash: str | None
    has_embedding: bool
    is_synthetic: bool


@dataclass
class ImportPlan:
    insert: list[ImportChunk] = field(default_factory=list)
    update: list[ImportChunk] = field(default_factory=list)
    embeddings_reset: list[tuple[str, int]] = field(default_factory=list)
    unchanged: int = 0
    stale: dict[str, list[int]] = field(default_factory=dict)
    orphan_documents: list[str] = field(default_factory=list)

    @property
    def stale_count(self) -> int:
        return sum(len(indexes) for indexes in self.stale.values())


# --------------------------------------------------------------------------- validation


def sha256_text(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def load_manifest_ids(path: Path = MANIFEST_FILE) -> set[str]:
    """Load and strictly validate all synthetic document IDs."""
    try:
        manifest = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise ImportValidationError(
            f"Cannot read the manifest {path.name}: {exc}"
        ) from exc

    if not isinstance(manifest, list):
        raise ImportValidationError(
            f"The manifest {path.name} must contain a JSON array."
        )

    if not manifest:
        raise ImportValidationError(
            f"The manifest {path.name} is empty."
        )

    ids: set[str] = set()

    for index, item in enumerate(manifest, start=1):
        if not isinstance(item, dict):
            raise ImportValidationError(
                f"The manifest {path.name}, entry {index}: "
                "each document must be a JSON object."
            )

        document_id = item.get("id")

        if not isinstance(document_id, str):
            raise ImportValidationError(
                f"The manifest {path.name}, entry {index}: "
                "document id must be a string."
            )

        if not document_id.strip():
            raise ImportValidationError(
                f"The manifest {path.name}, entry {index}: "
                "document id must not be empty."
            )

        if document_id != document_id.strip():
            raise ImportValidationError(
                f"The manifest {path.name}, entry {index}: "
                "document id must not contain leading or trailing whitespace."
            )

        if document_id in ids:
            raise ImportValidationError(
                f"The manifest {path.name}, entry {index}: "
                f"duplicate document id {document_id!r}."
            )

        ids.add(document_id)

    return ids


def read_chunk_records(path: Path = CHUNKS_FILE) -> list[tuple[int, object]]:
    """Return ``(line_number, parsed_json)`` for every non-blank line."""
    try:
        text = path.read_text(encoding="utf-8")
    except OSError as exc:
        raise ImportValidationError(f"Cannot read {path}: {exc.strerror or exc}") from exc

    records = []
    for number, line in enumerate(text.splitlines(), start=1):
        if not line.strip():
            continue
        try:
            records.append((number, json.loads(line)))
        except json.JSONDecodeError as exc:
            raise ImportValidationError(f"{path.name}:{number}: invalid JSON ({exc.msg})") from exc

    return records


def validate_chunks(records: Iterable[tuple[int, object]], allowed_document_ids: set[str]) -> list[ImportChunk]:
    """Strictly validate every record. The first problem rejects the whole file (nothing is imported)."""
    chunks: list[ImportChunk] = []
    seen: dict[tuple[str, int], int] = {}

    for number, record in records:
        where = f"line {number}"

        if not isinstance(record, dict):
            raise ImportValidationError(f"{where}: a chunk must be a JSON object")

        if record.get("is_synthetic") is not True:
            raise ImportValidationError(f"{where}: only chunks with is_synthetic = true are allowed")

        document_id = record.get("document_id")
        if not isinstance(document_id, str) or document_id not in allowed_document_ids:
            raise ImportValidationError(
                f"{where}: document_id {document_id!r} is not listed in the synthetic manifest"
            )

        ordinal = record.get("ordinal")
        if isinstance(ordinal, bool) or not isinstance(ordinal, int) or ordinal < 0:
            raise ImportValidationError(f"{where}: ordinal must be an integer >= 0")

        language = record.get("language")
        if not isinstance(language, str) or not language.strip() or len(language) > MAX_LANGUAGE_LENGTH:
            raise ImportValidationError(f"{where}: language must be a non-empty string of at most {MAX_LANGUAGE_LENGTH} characters")

        content = record.get("content")
        if not isinstance(content, str) or not content.strip():
            raise ImportValidationError(f"{where}: content must be a non-blank string")
        if "\x00" in content:
            raise ImportValidationError(f"{where}: content contains a NUL character, PostgreSQL cannot store it")
        try:
            expected_hash = sha256_text(content)
        except UnicodeEncodeError as exc:
            raise ImportValidationError(f"{where}: content is not valid UTF-8 text") from exc

        content_hash = record.get("content_hash")
        if not isinstance(content_hash, str) or not _SHA256_HEX.match(content_hash):
            raise ImportValidationError(f"{where}: content_hash must be a 64-character lowercase SHA-256")
        if content_hash != expected_hash:
            raise ImportValidationError(
                f"{where}: content_hash does not match the content of {document_id}#{ordinal} "
                "(the embedding change detection relies on it)"
            )

        key = (document_id, ordinal)
        if key in seen:
            raise ImportValidationError(
                f"{where}: {document_id}#{ordinal} is duplicated (first seen on line {seen[key]}); "
                "the last one would silently overwrite the first"
            )
        seen[key] = number

        chunks.append(ImportChunk(document_id, ordinal, language, content, content_hash))

    if not chunks:
        raise ImportValidationError("The chunk file is empty: refusing to import (and never to prune) from nothing.")

    return chunks


# --------------------------------------------------------------------------- plan (pure, no I/O)


def plan_prune(file_ordinals: dict[str, set[int]], db_ordinals: dict[str, set[int]]) -> dict[str, list[int]]:
    """Stale chunks = present in the database but no longer in the imported file (same documents only)."""
    stale = {}
    for document_id, wanted in file_ordinals.items():
        extra = sorted(db_ordinals.get(document_id, set()) - wanted)
        if extra:
            stale[document_id] = extra
    return stale


def build_plan(
    chunks: list[ImportChunk],
    existing: Iterable[ExistingChunk],
    database_document_ids: Iterable[str] = (),
) -> ImportPlan:
    """Compare the file with the database state. Pure function: easy to test, never writes."""
    existing_by_key: dict[tuple[str, int], ExistingChunk] = {}
    for row in existing:
        if not row.is_synthetic:
            raise ImportValidationError(
                f"The database holds a non-synthetic row for {row.document_id}#{row.chunk_index}: "
                "refusing to touch a document that is not purely synthetic"
            )
        existing_by_key[(row.document_id, row.chunk_index)] = row

    plan = ImportPlan()
    file_ordinals: dict[str, set[int]] = {}
    db_ordinals: dict[str, set[int]] = {}

    for chunk in chunks:
        file_ordinals.setdefault(chunk.document_id, set()).add(chunk.ordinal)
        current = existing_by_key.get((chunk.document_id, chunk.ordinal))

        if current is None:
            plan.insert.append(chunk)
            continue

        if (current.language, current.content, current.content_hash) == (
            chunk.language,
            chunk.content,
            chunk.content_hash,
        ):
            plan.unchanged += 1
            continue

        plan.update.append(chunk)
        if current.has_embedding and (current.content != chunk.content or current.content_hash != chunk.content_hash):
            plan.embeddings_reset.append((chunk.document_id, chunk.ordinal))

    for row in existing_by_key.values():
        db_ordinals.setdefault(row.document_id, set()).add(row.chunk_index)

    plan.stale = plan_prune(file_ordinals, db_ordinals)
    plan.orphan_documents = sorted(set(database_document_ids) - set(file_ordinals))

    return plan


# --------------------------------------------------------------------------- database access

SELECT_EXISTING = """
    SELECT document_id, chunk_index, language, content, content_hash,
           (embedding IS NOT NULL) AS has_embedding, is_synthetic
    FROM synthetic_chunks
    WHERE document_id = ANY(%s)
"""

SELECT_DOCUMENTS = "SELECT DISTINCT document_id FROM synthetic_chunks"

# Rewrites a row only when something really changed; the embedding is dropped when the text changed.
UPSERT = """
    INSERT INTO synthetic_chunks (
        document_id, chunk_index, language, content, content_hash, is_synthetic
    )
    VALUES (%s, %s, %s, %s, %s, TRUE)
    ON CONFLICT (document_id, chunk_index)
    DO UPDATE SET
        language = EXCLUDED.language,
        content = EXCLUDED.content,
        content_hash = EXCLUDED.content_hash,
        embedding = CASE
            WHEN synthetic_chunks.content IS DISTINCT FROM EXCLUDED.content
              OR synthetic_chunks.content_hash IS DISTINCT FROM EXCLUDED.content_hash
            THEN NULL
            ELSE synthetic_chunks.embedding
        END
    WHERE (synthetic_chunks.language, synthetic_chunks.content, synthetic_chunks.content_hash)
          IS DISTINCT FROM (EXCLUDED.language, EXCLUDED.content, EXCLUDED.content_hash)
"""

DELETE_STALE = (
    "DELETE FROM synthetic_chunks "
    "WHERE document_id = %s AND chunk_index = ANY(%s) AND is_synthetic = TRUE"
)


def read_plan(cur, chunks: list[ImportChunk]) -> ImportPlan:
    document_ids = sorted({chunk.document_id for chunk in chunks})

    cur.execute(SELECT_EXISTING, (document_ids,))
    existing = [ExistingChunk(*row) for row in cur.fetchall()]

    cur.execute(SELECT_DOCUMENTS)
    database_documents = [row[0] for row in cur.fetchall()]

    return build_plan(chunks, existing, database_documents)


def apply_plan(cur, plan: ImportPlan, prune: bool) -> int:
    """Execute the writes of the plan inside the caller's transaction. Returns the number of pruned rows."""
    for chunk in [*plan.insert, *plan.update]:
        cur.execute(
            UPSERT,
            (chunk.document_id, chunk.ordinal, chunk.language, chunk.content, chunk.content_hash),
        )

    pruned = 0
    if prune:
        for document_id, indexes in plan.stale.items():
            cur.execute(DELETE_STALE, (document_id, indexes))
            pruned += cur.rowcount

    return pruned


def describe(plan: ImportPlan) -> list[str]:
    lines = [
        f"Plan: {len(plan.insert)} to insert, {len(plan.update)} to update "
        f"({len(plan.embeddings_reset)} embedding(s) will be reset), {plan.unchanged} unchanged, "
        f"{plan.stale_count} stale in the database."
    ]
    if plan.stale:
        lines.append(f"  Stale chunks (in the database, not in the file): {plan.stale}")
    if plan.orphan_documents:
        lines.append(
            f"  Orphan documents (in the database, absent from the file, never touched): {plan.orphan_documents}"
        )
    return lines


# --------------------------------------------------------------------------- command line


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--chunks", type=Path, default=CHUNKS_FILE, help="chunk file (default: %(default)s)")
    parser.add_argument("--manifest", type=Path, default=MANIFEST_FILE, help="manifest listing the allowed document ids")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--check-only", action="store_true", help="validate the files, no database access")
    mode.add_argument("--dry-run", action="store_true", help="read the database and print the plan, write nothing")
    parser.add_argument("--prune", action="store_true", help="delete stale chunks of the imported documents (explicit opt-in)")
    parser.add_argument(
        "--max-prune",
        type=int,
        default=DEFAULT_MAX_PRUNE,
        help="abort when --prune would delete more than this many chunks (default: %(default)s)",
    )
    return parser


def _database_errors() -> tuple[type[BaseException], ...]:
    """Errors reported as a clean rollback message; psycopg is only needed once the database is used."""
    try:
        import psycopg
    except ImportError:
        return (RuntimeError,)
    return (psycopg.Error, RuntimeError)


def run(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)

    if args.check_only and args.prune:
        parser.error("--check-only never touches the database: it cannot be combined with --prune")
    if args.max_prune < 0:
        parser.error("--max-prune must be >= 0")

    try:
        chunks = validate_chunks(read_chunk_records(args.chunks), load_manifest_ids(args.manifest))
    except ImportValidationError as exc:
        print(f"ERROR: invalid import file, nothing was written. {exc}", file=sys.stderr)
        return 2

    documents = len({chunk.document_id for chunk in chunks})
    print(f"Validated {len(chunks)} chunk(s) of {documents} synthetic document(s).")

    if args.check_only:
        return 0

    try:
        with config.connect() as conn:  # commits on success, rolls back on ANY error
            conn.read_only = bool(args.dry_run)

            with conn.cursor() as cur:
                cur.execute(f"SET LOCAL lock_timeout = '{LOCK_TIMEOUT}'")
                if not args.dry_run:
                    cur.execute("SELECT pg_advisory_xact_lock(%s)", (IMPORT_LOCK_KEY,))

                plan = read_plan(cur, chunks)

                for line in describe(plan):
                    print(line)

                if args.prune and plan.stale_count > args.max_prune:
                    raise ImportValidationError(
                        f"--prune would delete {plan.stale_count} chunk(s), above --max-prune={args.max_prune}. "
                        "Nothing was written. Check the source file, or raise --max-prune explicitly."
                    )

                if args.dry_run:
                    print("Dry run: nothing was written.")
                    return 0

                pruned = apply_plan(cur, plan, prune=args.prune)
    except ImportValidationError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 2
    except _database_errors() as exc:
        first_line = str(exc).strip().splitlines()[0] if str(exc).strip() else ""
        print(f"ERROR: {type(exc).__name__}: {first_line}. Transaction rolled back, nothing was written.", file=sys.stderr)
        return 1

    print(f"Done: {len(plan.insert)} inserted, {len(plan.update)} updated, {plan.unchanged} left untouched.")

    if args.prune:
        print(f"Pruned {pruned} stale chunk(s).")
    elif plan.stale:
        print(f"WARNING: {plan.stale_count} stale chunk(s) remain searchable. Review them, then re-run with --prune.")

    if plan.embeddings_reset or plan.insert:
        print("Embeddings are missing for new or changed chunks: run python -m scripts.l3.embed_synthetic_chunks")

    return 0


def main() -> None:
    sys.exit(run())


if __name__ == "__main__":
    main()
