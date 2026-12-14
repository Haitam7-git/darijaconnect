
import unittest

from scripts.l3.conflict_detector import detect_conflicts


class ConflictDetectorTests(unittest.TestCase):

    def test_detects_known_conflict(self):
        rows = [
            ("TEST-FR-01", "fr", "3 jours", 0.20),
            ("TEST-FR-02", "fr", "10 jours", 0.30),
        ]

        decision = detect_conflicts(rows)

        self.assertEqual(
            decision.status,
            "review_required",
        )

        self.assertIn(
            "TEST-FR-01",
            decision.document_ids,
        )

        self.assertIn(
            "TEST-FR-02",
            decision.document_ids,
        )

    def test_without_conflict(self):
        rows = [
            ("TEST-FR-01", "fr", "3 jours", 0.20),
        ]

        decision = detect_conflicts(rows)

        self.assertEqual(
            decision.status,
            "retrieved",
        )

    def test_conflict_below_threshold(self):
        rows = [
            ("TEST-FR-01", "fr", "3 jours", 0.20),
            ("TEST-FR-02", "fr", "10 jours", 0.70),
        ]

        decision = detect_conflicts(rows)

        self.assertEqual(
            decision.status,
            "retrieved",
        )

    def test_no_reliable_sources(self):
        rows = [
            ("TEST-FR-01", "fr", "3 jours", 0.80),
        ]

        decision = detect_conflicts(rows)

        self.assertEqual(
            decision.status,
            "insufficient_sources",
        )
    def test_procedure_question_does_not_trigger_delay_conflict(self):
        rows = [
            ("TEST-FR-01", "fr", "Procedure", 0.1),
            ("TEST-FR-02", "fr", "Contradictory delay", 0.1),
        ]

        decision = detect_conflicts(
            rows,
            question="Quels documents faut-il fournir ?",
        )

        self.assertEqual(decision.status, "retrieved")

    def test_delay_question_triggers_known_conflict(self):
        rows = [
            ("TEST-FR-01", "fr", "Three days", 0.1),
            ("TEST-FR-02", "fr", "Ten days", 0.1),
        ]

        decision = detect_conflicts(
            rows,
            question="Quel est le délai de traitement ?",
        )

        self.assertEqual(decision.status, "review_required")


if __name__ == "__main__":
    unittest.main()
