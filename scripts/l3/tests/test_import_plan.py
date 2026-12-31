import unittest

from scripts.l3.import_synthetic_chunks import plan_prune


class PrunePlanTests(unittest.TestCase):
    def test_no_stale_chunk_when_file_and_database_match(self):
        self.assertEqual(plan_prune({"A": {0, 1}}, {"A": {0, 1}}), {})

    def test_reports_chunks_that_left_the_source_file(self):
        self.assertEqual(plan_prune({"A": {0, 1}}, {"A": {0, 1, 2, 3}}), {"A": [2, 3]})

    def test_never_touches_documents_absent_from_the_file(self):
        self.assertEqual(plan_prune({"A": {0}}, {"A": {0}, "OTHER": {0, 1, 2}}), {})


if __name__ == "__main__":
    unittest.main()
