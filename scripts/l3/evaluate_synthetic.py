
import json
from pathlib import Path

from scripts.l3.search_synthetic import search

CASES_PATH = Path(
    "data/synthetic/evaluations/retrieval_cases.json"
)


def main():
    cases = json.loads(CASES_PATH.read_text(encoding="utf-8"))
    retrieval_checks = []

    for case in cases:
        results = search(case["question"], limit=3)
        retrieved_ids = [row[0] for row in results]
        expected = case["expected_documents"]

        if case["expected_behavior"] == "retrieve":
            passed = bool(expected) and retrieved_ids[0] in expected

        elif case["expected_behavior"] == "conflicting_sources":
            passed = all(doc in retrieved_ids for doc in expected)

        elif case["expected_behavior"] == "insufficient_sources":
            # No relevance gate has been implemented yet.
            print(
                f"{case['id']}: retrieval returned candidates; "
                "insufficient-source handling not evaluated"
            )
            continue

        else:
            raise ValueError("Unknown expected behavior")

        retrieval_checks.append(passed)

        print(
            f"{case['id']}: "
            f"{'PASS' if passed else 'FAIL'} "
            f"| Retrieved: {retrieved_ids}"
        )

    passed = sum(retrieval_checks)
    total = len(retrieval_checks)

    print(f"\nRetrieval checks: {passed}/{total}")


if __name__ == "__main__":
    main()
