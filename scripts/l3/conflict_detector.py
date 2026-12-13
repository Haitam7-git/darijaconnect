
import json
from pathlib import Path

from scripts.l3.retrieval_policy import (
    RetrievalDecision,
    evaluate_retrieval,
)

CONFLICTS_FILE = Path(
    "data/synthetic/evaluations/conflicts.json"
)


def detect_conflicts(
    results: list[tuple],
    min_similarity: float = 0.50,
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

    for rule in rules:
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
