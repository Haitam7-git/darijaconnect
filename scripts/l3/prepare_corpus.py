#!/usr/bin/env python3
"""Prepare reviewed local UTF-8 texts into traceable JSONL chunks.

No automatic crawling. Humans confirm provenance, reuse terms and source text.
Only records with review_status=approved and license_reviewed=true are indexed.
"""
import argparse
import hashlib
import json
import re
import unicodedata
from datetime import datetime
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parents[2]
ALLOWED_HOSTS = {"www.watiqa.gov.ma", "watiqa.gov.ma", "www.passeport.ma", "passeport.ma", "www.idarati.ma", "idarati.ma"}


def normalize(text: str) -> str:
    """Preserve Arabic letters and accents; normalize whitespace and Unicode."""
    text = unicodedata.normalize("NFC", text)
    text = text.replace("\u200b", "").replace("\ufeff", "")
    return re.sub(r"[ \t]+", " ", re.sub(r"\r\n?", "\n", text)).strip()


def chunk_text(text: str, max_chars: int = 900, overlap: int = 120) -> list[str]:
    """Character-aware splitting at whitespace, with small overlap for context."""
    if max_chars <= 0 or overlap < 0 or overlap >= max_chars:
        raise ValueError("require max_chars > overlap >= 0")
    text = normalize(text)
    if not text:
        return []
    chunks = []
    start = 0
    while start < len(text):
        end = min(len(text), start + max_chars)
        if end < len(text):
            cut = max(text.rfind("\n", start + max_chars // 2, end), text.rfind(" ", start + max_chars // 2, end))
            if cut > start:
                end = cut + 1
        fragment = text[start:end].strip()
        if fragment:
            chunks.append(fragment)
        if end >= len(text):
            break
        next_start = max(start + 1, end - overlap)
        start = next_start
    return chunks


def prepare(manifest_path: Path, raw_dir: Path, output_path: Path, max_chars: int, overlap: int) -> dict:
    sources = json.loads(manifest_path.read_text(encoding="utf-8"))
    output_path.parent.mkdir(parents=True, exist_ok=True)
    records = []
    seen_ids = set()
    skipped = []
    for source in sources:
        sid = source["id"]
        if sid in seen_ids:
            raise ValueError(f"Duplicate source id: {sid}")
        seen_ids.add(sid)
        parsed = urlparse(source["url"])
        if parsed.scheme != "https" or parsed.hostname not in ALLOWED_HOSTS:
            raise ValueError(f"Unapproved URL: {source['url']}")
        if source.get("review_status") != "approved" or source.get("license_reviewed") is not True:
            skipped.append({"id": sid, "reason": "source not approved / reuse not reviewed"})
            continue
        if not source.get("collected_at"):
            skipped.append({"id": sid, "reason": "collection date missing"})
            continue
        try:
            datetime.fromisoformat(source["collected_at"].replace("Z", "+00:00"))
        except ValueError as exc:
            raise ValueError(f"Invalid collected_at for {sid}") from exc
        file_name = source["local_file"]
        path = raw_dir / file_name
        if Path(file_name).name != file_name:
            raise ValueError(f"Invalid filename: {file_name}")
        if not path.is_file():
            skipped.append({"id": sid, "reason": "source file missing"})
            continue
        raw_text = path.read_text(encoding="utf-8")
        normalized = normalize(raw_text)
        if not normalized:
            skipped.append({"id": sid, "reason": "source file empty"})
            continue
        version_hash = hashlib.sha256(normalized.encode("utf-8")).hexdigest()
        for ordinal, fragment in enumerate(chunk_text(normalized, max_chars, overlap)):
            records.append({
                "id": f"{sid}-{version_hash[:12]}-{ordinal:04d}",
                "document_id": sid,
                "ordinal": ordinal,
                "content": fragment,
                "content_hash": hashlib.sha256(fragment.encode("utf-8")).hexdigest(),
                "document_version_hash": version_hash,
                "source_title": source["title"],
                "source_url": source["url"],
                "organization": source["organization"],
                "pilot_domain": source["pilot_domain"],
                "language": source["language"],
                "collected_at": source["collected_at"],
            })
    with output_path.open("w", encoding="utf-8") as fh:
        for record in records:
            fh.write(json.dumps(record, ensure_ascii=False) + "\n")
    return {"documents_total": len(sources), "chunks_written": len(records), "skipped": skipped, "output": str(output_path)}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--manifest", type=Path, default=ROOT / "data/sources/manifest.json")
    parser.add_argument("--raw-dir", type=Path, default=ROOT / "data/sources/raw")
    parser.add_argument("--output", type=Path, default=ROOT / "data/sources/processed/chunks.jsonl")
    parser.add_argument("--max-chars", type=int, default=900)
    parser.add_argument("--overlap", type=int, default=120)
    args = parser.parse_args()
    print(json.dumps(prepare(args.manifest, args.raw_dir, args.output, args.max_chars, args.overlap), ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
