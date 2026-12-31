
#!/usr/bin/env python3

"""
DarijaConnect RAG integration tests.

Tests:
1. French procedure retrieval.
2. Darija Arabic-script retrieval.
3. Known contradiction detection.
4. Question outside the available corpus.

Retrieved scenarios require working Cohere and Groq APIs.
Conflict and outside-corpus scenarios do not require Groq.
"""

import sys

from scripts.l3.rag_qwen import run_rag


# ============================================================
# TEST CASES
# ============================================================

TEST_CASES = [

    {
        "id": "RAG-001",
        "name": "French procedure",
        "question": (
            "Quels documents faut-il fournir pour "
            "obtenir une attestation à Testville ?"
        ),
        "expected_status": "retrieved",
        "expected_documents": {
            "TEST-FR-01",
        },
    },

    {
        "id": "RAG-002",
        "name": "Darija Arabic-script procedure",
        "question": (
            "شنو خاصني باش نخرج شهادة السكنى فتستفيل؟"
        ),
        "expected_status": "retrieved",
        "expected_documents": {
            "TEST-ARY-01",
        },
    },

    {
        "id": "RAG-003",
        "name": "Known contradiction",
        "question": (
            "Quel est le délai de traitement "
            "de l'attestation à Testville ?"
        ),
        "expected_status": "review_required",
        "expected_documents": {
            "TEST-FR-01",
            "TEST-FR-02",
        },
    },

    {
        "id": "RAG-004",
        "name": "Outside corpus",
        "question": (
            "Comment renouveler un passeport marocain ?"
        ),
        "expected_status": "insufficient_sources",
        "expected_documents": set(),
    },

]


# ============================================================
# TEST EXECUTION
# ============================================================

def run_tests():

    passed = 0
    failed = 0

    print()
    print("=" * 65)
    print("DARIJACONNECT — QWEN RAG INTEGRATION TESTS")
    print("=" * 65)

    for case in TEST_CASES:

        print()
        print("-" * 65)

        print(
            f"{case['id']}: {case['name']}"
        )

        print(
            f"Question: {case['question']}"
        )

        try:

            result = run_rag(
                question=case["question"],
                top_k=3,
                min_similarity=0.50,
            )

            actual_status = result["status"]

            actual_documents = set(
                result.get("documents", [])
            )

            expected_status = case["expected_status"]

            expected_documents = case["expected_documents"]

            # ------------------------------------------------
            # Validate status
            # ------------------------------------------------

            status_ok = (
                actual_status == expected_status
            )

            # ------------------------------------------------
            # Validate required documents
            # ------------------------------------------------

            documents_ok = (
                expected_documents.issubset(
                    actual_documents
                )
            )

            # ------------------------------------------------
            # Validate generated answer
            # ------------------------------------------------

            answer = result.get("answer", "")

            answer_ok = bool(
                answer and answer.strip()
            )

            # ------------------------------------------------
            # Final result
            # ------------------------------------------------

            test_ok = (
                status_ok
                and documents_ok
                and answer_ok
            )

            print(
                f"Expected status: {expected_status}"
            )

            print(
                f"Actual status:   {actual_status}"
            )

            print(
                f"Expected docs:   {sorted(expected_documents)}"
            )

            print(
                f"Actual docs:     {sorted(actual_documents)}"
            )

            print(
                f"Reason: {result.get('reason', '')}"
            )

            print(
                f"Answer: {answer}"
            )

            if test_ok:

                print(
                    f"RESULT: PASS [{case['id']}]"
                )

                passed += 1

            else:

                print(
                    f"RESULT: FAIL [{case['id']}]"
                )

                failed += 1

        except Exception as exc:

            print(
                f"ERROR: {type(exc).__name__}: {exc}"
            )

            print(
                f"RESULT: FAIL [{case['id']}]"
            )

            failed += 1

    # ========================================================
    # SUMMARY
    # ========================================================

    total = passed + failed

    pass_rate = (
        passed / total * 100
        if total
        else 0
    )

    print()
    print("=" * 65)
    print("FINAL TEST SUMMARY")
    print("=" * 65)

    print(f"Total tests: {total}")
    print(f"Passed:      {passed}")
    print(f"Failed:      {failed}")

    print(
        f"Pass rate:   {pass_rate:.2f}%"
    )

    print("=" * 65)

    return 0 if failed == 0 else 1


if __name__ == "__main__":

    sys.exit(run_tests())
