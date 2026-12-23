"""The planning logic of the importer (pure functions, no database, no I/O)."""

import unittest

from scripts.l3 import import_synthetic_chunks as importer
from scripts.l3.import_synthetic_chunks import ExistingChunk, ImportChunk, ImportValidationError, build_plan, sha256_text


def chunk(document_id, ordinal, content="texte", language="fr"):
    return ImportChunk(document_id, ordinal, language, content, sha256_text(content))


def stored(c: ImportChunk, embedded=False, synthetic=True):
    return ExistingChunk(c.document_id, c.ordinal, c.language, c.content, c.content_hash, embedded, synthetic)


THREE = [chunk("A", 0), chunk("A", 1, "deux"), chunk("B", 0, "trois")]


class PlanScenarioTests(unittest.TestCase):
    def test_scenario_1_first_import_inserts_everything(self):
        plan = build_plan(THREE, [])
        self.assertEqual((len(plan.insert), len(plan.update), plan.unchanged), (3, 0, 0))
        self.assertEqual(plan.stale, {})

    def test_scenario_2_second_import_changes_nothing(self):
        plan = build_plan(THREE, [stored(c, embedded=True) for c in THREE], ["A", "B"])
        self.assertEqual((len(plan.insert), len(plan.update), plan.unchanged), (0, 0, 3))
        self.assertEqual(plan.embeddings_reset, [])

    def test_scenario_3_only_the_modified_chunk_is_updated_and_loses_its_embedding(self):
        modified = [THREE[0], chunk("A", 1, "deux, modifié"), THREE[2]]
        plan = build_plan(modified, [stored(c, embedded=True) for c in THREE], ["A", "B"])
        self.assertEqual([(c.document_id, c.ordinal) for c in plan.update], [("A", 1)])
        self.assertEqual(plan.unchanged, 2)
        self.assertEqual(plan.embeddings_reset, [("A", 1)])

    def test_a_language_only_change_keeps_the_embedding(self):
        relabelled = [chunk("A", 0, language="ary"), *THREE[1:]]
        plan = build_plan(relabelled, [stored(c, embedded=True) for c in THREE], ["A", "B"])
        self.assertEqual(len(plan.update), 1)
        self.assertEqual(plan.embeddings_reset, [])

    def test_text_changed_but_hash_kept_in_the_database_still_resets_the_embedding(self):
        tampered = ExistingChunk("A", 0, "fr", "texte altéré à la main", THREE[0].content_hash, True, True)
        plan = build_plan(THREE, [tampered, stored(THREE[1]), stored(THREE[2])], ["A", "B"])
        self.assertEqual(plan.embeddings_reset, [("A", 0)])

    def test_scenario_4_a_chunk_removed_from_the_source_is_reported_as_stale(self):
        shrunk = [THREE[0], THREE[2]]
        plan = build_plan(shrunk, [stored(c) for c in THREE], ["A", "B"])
        self.assertEqual(plan.stale, {"A": [1]})
        self.assertEqual((len(plan.insert), len(plan.update)), (0, 0))

    def test_documents_absent_from_the_file_are_orphans_and_never_stale(self):
        plan = build_plan([THREE[0]], [stored(THREE[0]), stored(chunk("OLD", 0)), stored(chunk("OLD", 1))], ["A", "OLD"])
        self.assertEqual(plan.stale, {})
        self.assertEqual(plan.orphan_documents, ["OLD"])

    def test_a_non_synthetic_row_in_scope_aborts_the_plan(self):
        with self.assertRaises(ImportValidationError):
            build_plan(THREE, [stored(THREE[0], synthetic=False)])

    def test_plan_prune_keeps_its_original_contract(self):
        self.assertEqual(importer.plan_prune({"A": {0}}, {"A": {0, 1}, "X": {0}}), {"A": [1]})


if __name__ == "__main__":
    unittest.main()
