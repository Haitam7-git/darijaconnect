
import json
import unicodedata
from pathlib import Path

from scripts.l3.retrieval_policy import (
    DEFAULT_MIN_SIMILARITY,
    RetrievalDecision,
    evaluate_retrieval,
)

ROOT = Path(__file__).resolve().parents[2]

CONFLICTS_FILE = (
    ROOT / "data/synthetic/evaluations/conflicts.json"
)


def normalize(text: str) -> str:
    text = unicodedata.normalize("NFKD", text.casefold())
    return "".join(
        char for char in text
        if not unicodedata.combining(char)
    )


def detect_conflicts(
    results: list[tuple],
    min_similarity: float = DEFAULT_MIN_SIMILARITY,
    question: str | None = None,
) -> RetrievalDecision:

    decision = evaluate_retrieval(
        results,
        min_similarity=min_similarity,
    )

    if decision.status != "retrieved":
        return decision

    retrieved_ids = set(decision.document_ids)

    rules = json.loads(
        CONFLICTS_FILE.read_text(encoding="utf-8")
    )

    normalized_question = (
        normalize(question) if question else None
    )

    for rule in rules:

        # Check whether the question concerns this conflict.
        if normalized_question is not None:
            trigger_terms = rule.get("trigger_terms", [])

            relevant_topic = any(
                normalize(term) in normalized_question
                for term in trigger_terms
            )

            if not relevant_topic:
                continue

        conflicting_ids = set(rule["document_ids"])

        if conflicting_ids.issubset(retrieved_ids):
            return RetrievalDecision(
                status="review_required",
                document_ids=decision.document_ids,
                reason=(
                    f"Contradiction documentée : "
                    f"{rule['reason']}"
                ),
            )

    return decision
