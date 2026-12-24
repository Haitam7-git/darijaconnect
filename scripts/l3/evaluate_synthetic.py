
import argparse
import json
from pathlib import Path

from scripts.l3.conflict_detector import detect_conflicts
from scripts.l3.retrieval_policy import DEFAULT_MIN_SIMILARITY

ROOT = Path(__file__).resolve().parents[2]

CASES_PATH = (
    ROOT / "data/synthetic/evaluations/retrieval_cases.json"
)


def calculate_metrics(expected, retrieved, k):
    expected = set(expected)
    retrieved = list(dict.fromkeys(retrieved[:k]))

    if not expected:
        return None

    relevant = expected.intersection(retrieved)

    precision = len(relevant) / k
    recall = len(relevant) / len(expected)

    reciprocal_rank = 0.0

    for rank, document_id in enumerate(retrieved, start=1):
        if document_id in expected:
            reciprocal_rank = 1.0 / rank
            break

    return {
        "precision": precision,
        "recall": recall,
        "mrr": reciprocal_rank,
    }


def evaluate_case(case, k, threshold):
    results = detect_conflicts(
        # Search is imported lazily to avoid unnecessary
        # API initialization during module import.
        search_results(case["question"], k),
        min_similarity=threshold,
        question=case["question"],
    )

    retrieved_ids = results.document_ids
    expected = case["expected_documents"]
    behavior = case["expected_behavior"]

    if behavior == "retrieve":
        passed = (
            results.status == "retrieved"
            and bool(set(expected) & set(retrieved_ids))
        )

    elif behavior == "conflicting_sources":
        passed = (
            results.status == "review_required"
            and set(expected).issubset(set(retrieved_ids))
        )

    elif behavior == "insufficient_sources":
        passed = results.status == "insufficient_sources"

    else:
        raise ValueError(
            f"Unknown behavior: {behavior}"
        )

    metrics = calculate_metrics(
        expected,
        retrieved_ids,
        k,
    )

    return passed, results, metrics


def main():
    parser = argparse.ArgumentParser(
        description="DarijaConnect synthetic RAG evaluation"
    )

    parser.add_argument("--k", type=int, default=3)
    parser.add_argument("--threshold", type=float, default=DEFAULT_MIN_SIMILARITY)

    args = parser.parse_args()

    if not 1 <= args.k <= 20:
        parser.error("--k must be between 1 and 20")

    if not 0 <= args.threshold <= 1:
        parser.error("--threshold must be between 0 and 1")

    cases = json.loads(
        CASES_PATH.read_text(encoding="utf-8")
    )

    checks = []
    precision_scores = []
    recall_scores = []
    mrr_scores = []

    print("\nDARIJACONNECT — SYNTHETIC RAG EVALUATION")
    print(f"Top-K: {args.k}")
    print(f"Similarity threshold: {args.threshold}")
    print("=" * 65)

    for case in cases:
        passed, decision, metrics = evaluate_case(
            case,
            args.k,
            args.threshold,
        )

        checks.append(passed)

        if metrics is not None:
            precision_scores.append(metrics["precision"])
            recall_scores.append(metrics["recall"])
            mrr_scores.append(metrics["mrr"])

        print(
            f"\n{case['id']} ({case['language']})"
        )
        print(f"Question: {case['question']}")
        print(f"Expected behavior: {case['expected_behavior']}")
        print(f"Actual status: {decision.status}")
        print(f"Retrieved: {decision.document_ids}")
        print(f"Result: {'PASS' if passed else 'FAIL'}")

        if metrics is not None:
            print(
                f"P@{args.k}: {metrics['precision']:.3f} | "
                f"R@{args.k}: {metrics['recall']:.3f} | "
                f"RR: {metrics['mrr']:.3f}"
            )
        else:
            print("Ranking metrics: N/A (no relevant documents expected)")

    total = len(checks)
    passed = sum(checks)

    if total == 0:
        parser.error(f"No evaluation case found in {CASES_PATH}")

    print("\n" + "=" * 65)
    print("FINAL EVALUATION")

    print(f"Cases passed: {passed}/{total}")
    print(f"Pass rate: {passed / total * 100:.2f}%")

    if precision_scores:
        print(
            f"Precision@{args.k}: "
            f"{sum(precision_scores) / len(precision_scores):.3f}"
        )

        print(
            f"Recall@{args.k}: "
            f"{sum(recall_scores) / len(recall_scores):.3f}"
        )

        print(
            f"MRR@{args.k}: "
            f"{sum(mrr_scores) / len(mrr_scores):.3f}"
        )

    print("=" * 65)
    return 0 if passed == total else 1


# Lazy import of the Cohere/pgvector search function.
def search_results(question, k):
    from scripts.l3.search_synthetic import search

    return search(question, limit=k)


if __name__ == "__main__":
    raise SystemExit(main())
