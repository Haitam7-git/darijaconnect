
from dataclasses import dataclass
from typing import Literal

Status = Literal[
    "retrieved",
    "insufficient_sources",
    "review_required",
]


@dataclass(frozen=True)
class RetrievalDecision:
    status: Status
    document_ids: list[str]
    reason: str


def evaluate_retrieval(
    results: list[tuple],
    min_similarity: float = 0.50,
) -> RetrievalDecision:
    """
    Provisional retrieval policy.

    This threshold is only for testing.
    It must be calibrated on a larger evaluation dataset.
    """

    if not results:
        return RetrievalDecision(
            status="insufficient_sources",
            document_ids=[],
            reason="No documents retrieved.",
        )

    relevant = [
        row for row in results
        if 1.0 - float(row[3]) >= min_similarity
    ]

    if not relevant:
        return RetrievalDecision(
            status="insufficient_sources",
            document_ids=[],
            reason="No passage meets the provisional threshold.",
        )

    ids = [row[0] for row in relevant]

    return RetrievalDecision(
        status="retrieved",
        document_ids=ids,
        reason="Candidate passages retrieved; content verification required.",
    )
