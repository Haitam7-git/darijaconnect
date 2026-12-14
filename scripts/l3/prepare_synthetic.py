
#!/usr/bin/env python3
"""Build isolated, topic-aware synthetic chunks."""

import argparse
import hashlib
import json
import re
import sys
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))

from scripts.l3.prepare_corpus import chunk_text, normalize


# Topic patterns support French and Moroccan Darija.
TOPIC_PATTERNS = {
    "conditions": re.compile(
        r"\b(paiement|incomplet|clarification)\b"
        r"|دفع|توضيح",
        re.IGNORECASE,
    ),
    "processing_delay": re.compile(
        r"\b(delai|duree|jour|jours|traitement|temps|"
        r"contradiction|contradictoire)\b"
        r"|المدة|مدة|أيام|ايام|يوم|تناقض|متناقض",
        re.IGNORECASE,
    ),
    "procedure": re.compile(
        r"\b(formulaire|carte de visite|presente|"
        r"presenter|fournir|pieces a fournir)\b"
        r"|استمارة|الاستمارة|بطاقة|خاص|تعمّر|تعمر|"
        r"يقدّم|يقدم",
        re.IGNORECASE,
    ),
}


def normalize_for_matching(text: str) -> str:
    """Normalize French accents while preserving Arabic characters."""
    text = unicodedata.normalize("NFKD", text.casefold())

    return "".join(
        char
        for char in text
        if not unicodedata.combining(char)
    )


def split_sentences(text: str) -> list[str]:
    """Split normalized text at sentence and paragraph boundaries."""
    text = normalize(text)

    parts = re.split(
        r"(?<=[.!?؟])\s+|\n+",
        text,
    )

    return [
        part.strip()
        for part in parts
        if part.strip()
    ]


def classify_sentence(sentence: str) -> str | None:
    """Identify the main topic of a sentence."""
    normalized = normalize_for_matching(sentence)

    for topic, pattern in TOPIC_PATTERNS.items():
        if pattern.search(normalized):
            return topic

    return None


def topic_aware_chunks(
    text: str,
    max_chars: int = 900,
    overlap: int = 120,
) -> list[str]:
    """
    Group sentences by topic.

    Unclassified sentences (document headers, metadata and
    disclaimers) are retained in the first topic chunk.
    """

    sentences = split_sentences(text)

    if not sentences:
        return []

    groups = {}
    context = []

    for sentence in sentences:
        topic = classify_sentence(sentence)

        if topic is None:
            context.append(sentence)
        else:
            groups.setdefault(topic, []).append(sentence)

    # Preserve generic documents that have no recognized topics.
    if not groups:
        return chunk_text(text, max_chars, overlap)

    chunks = []

    for index, topic_sentences in enumerate(groups.values()):
        parts = []

        # Preserve headers and synthetic disclaimers.
        # Include them once, in the first topic chunk.
        if index == 0:
            parts.extend(context)

        parts.extend(topic_sentences)

        fragment = "\n".join(parts)

        # Retain the existing maximum-size and overlap safeguards.
        chunks.extend(
            chunk_text(fragment, max_chars, overlap)
        )

    return chunks


def build(
    manifest_path: Path,
    raw_dir: Path,
    output_path: Path,
    max_chars: int = 900,
    overlap: int = 120,
) -> dict:

    manifest = json.loads(
        manifest_path.read_text(encoding="utf-8")
    )

    records = []
    seen = set()

    for doc in manifest:
        ident = doc["id"]

        if ident in seen:
            raise ValueError(f"Duplicate id: {ident}")

        seen.add(ident)

        if (
            doc.get("fictional") is not True
            or not ident.startswith("TEST-")
        ):
            raise ValueError(f"Not explicitly synthetic: {ident}")

        filename = doc["local_file"]

        if Path(filename).name != filename:
            raise ValueError(f"Invalid local filename: {filename}")

        text = normalize(
            (raw_dir / filename).read_text(encoding="utf-8")
        )

        if not text:
            raise ValueError(f"Empty synthetic document: {ident}")

        version_hash = hashlib.sha256(
            text.encode("utf-8")
        ).hexdigest()

        fragments = topic_aware_chunks(
            text,
            max_chars=max_chars,
            overlap=overlap,
        )

        for index, fragment in enumerate(fragments):
            records.append({
                "id": (
                    f"{ident}-{version_hash[:12]}-{index:04d}"
                ),
                "document_id": ident,
                "ordinal": index,
                "content": fragment,
                "content_hash": hashlib.sha256(
                    fragment.encode("utf-8")
                ).hexdigest(),
                "document_version_hash": version_hash,
                "source_title": doc["title"],
                "source_url": None,
                "organization": (
                    "DarijaConnect — simulation pédagogique"
                ),
                "pilot_domain": "simulation",
                "language": doc["language"],
                "collected_at": None,
                "scenario": doc["scenario"],
                "is_synthetic": True,
                "citation_allowed_as_official": False,
            })

    output_path.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    with output_path.open("w", encoding="utf-8") as stream:
        for record in records:
            stream.write(
                json.dumps(record, ensure_ascii=False) + "\n"
            )

    return {
        "documents_total": len(manifest),
        "chunks_written": len(records),
        "output": str(output_path),
        "synthetic_only": True,
    }


def main():
    parser = argparse.ArgumentParser()

    parser.add_argument(
        "--manifest",
        type=Path,
        default=ROOT / "data/synthetic/manifest.json",
    )

    parser.add_argument(
        "--raw-dir",
        type=Path,
        default=ROOT / "data/synthetic/raw",
    )

    parser.add_argument(
        "--output",
        type=Path,
        default=ROOT / "data/synthetic/processed/chunks.jsonl",
    )

    parser.add_argument("--max-chars", type=int, default=900)
    parser.add_argument("--overlap", type=int, default=120)

    args = parser.parse_args()

    if args.max_chars <= 0 or not 0 <= args.overlap < args.max_chars:
        parser.error("Require max_chars > overlap >= 0")

    print(
        json.dumps(
            build(
                args.manifest,
                args.raw_dir,
                args.output,
                args.max_chars,
                args.overlap,
            ),
            ensure_ascii=False,
            indent=2,
        )
    )


if __name__ == "__main__":
    main()
