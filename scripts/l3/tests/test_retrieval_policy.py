
import unittest
from scripts.l3.retrieval_policy import evaluate_retrieval


class RetrievalPolicyTests(unittest.TestCase):

    def test_no_results(self):
        result = evaluate_retrieval([])
        self.assertEqual(
            result.status,
            "insufficient_sources"
        )

    def test_below_threshold(self):
        rows = [
            ("TEST-FR-01", "fr", "Fictitious text", 0.55)
        ]

        result = evaluate_retrieval(rows, 0.50)

        self.assertEqual(
            result.status,
            "insufficient_sources"
        )

    def test_relevant_document(self):
        rows = [
            ("TEST-FR-01", "fr", "Fictitious text", 0.20)
        ]

        result = evaluate_retrieval(rows, 0.50)

        self.assertEqual(result.status, "retrieved")
        self.assertEqual(
            result.document_ids,
            ["TEST-FR-01"]
        )


if __name__ == "__main__":
    unittest.main()
