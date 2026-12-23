"""The six import scenarios, end to end through ``run()``, against an in-memory fake database.

Nothing here touches PostgreSQL: see test_import_integration.py for the real SQL.
"""

import contextlib
import io
import json
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from scripts.l3 import config
from scripts.l3 import import_synthetic_chunks as importer
from scripts.l3.import_synthetic_chunks import sha256_text
from scripts.l3.tests.fake_db import FakeDatabase, FakeReadOnlyError

DOCS = {
    "TEST-A": ["premier passage de A", "second passage de A"],
    "TEST-B": ["unique passage de B"],
}


class ImportScenarioTests(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.addCleanup(self.directory.cleanup)
        self.root = Path(self.directory.name)
        self.db = FakeDatabase()
        patcher = mock.patch.object(config, "connect", self.db.connect)
        patcher.start()
        self.addCleanup(patcher.stop)

    # ---- helpers
    def write(self, docs, name="chunks.jsonl"):
        lines = []
        for document_id, passages in docs.items():
            for ordinal, content in enumerate(passages):
                lines.append(
                    json.dumps(
                        {
                            "document_id": document_id,
                            "ordinal": ordinal,
                            "language": "fr",
                            "content": content,
                            "content_hash": sha256_text(content),
                            "is_synthetic": True,
                        },
                        ensure_ascii=False,
                    )
                )
        (self.root / name).write_text("\n".join(lines) + "\n", encoding="utf-8")
        (self.root / "manifest.json").write_text(json.dumps([{"id": d} for d in docs]), encoding="utf-8")
        return self.root / name

    def run_import(self, chunks_path, *flags):
        out, err = io.StringIO(), io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
            code = importer.run(["--chunks", str(chunks_path), "--manifest", str(self.root / "manifest.json"), *flags])
        return code, out.getvalue(), err.getvalue()

    def keys(self):
        return sorted(self.db.rows)

    # ---- scenarios
    def test_scenario_1_first_import_creates_three_chunks(self):
        path = self.write(DOCS)
        code, out, _ = self.run_import(path)
        self.assertEqual(code, 0)
        self.assertEqual(self.keys(), [("TEST-A", 0), ("TEST-A", 1), ("TEST-B", 0)])
        self.assertIn("3 inserted, 0 updated, 0 left untouched", out)
        self.assertEqual(self.db.lock_calls, 1)

    def test_scenario_2_second_import_writes_nothing(self):
        path = self.write(DOCS)
        self.run_import(path)
        self.db.set_embedding("TEST-A", 0, [0.1, 0.2])
        writes_before, snapshot = self.db.writes, self.db.snapshot()

        code, out, _ = self.run_import(path)

        self.assertEqual(code, 0)
        self.assertEqual(self.db.writes, writes_before, "an unchanged import must not write a single row")
        self.assertEqual(self.db.snapshot(), snapshot)
        self.assertIn("0 inserted, 0 updated, 3 left untouched", out)

    def test_scenario_3_modified_document_updates_only_the_affected_chunk(self):
        path = self.write(DOCS)
        self.run_import(path)
        for key in self.keys():
            self.db.set_embedding(*key, [0.5])
        writes_before = self.db.writes

        modified = {"TEST-A": ["premier passage de A", "second passage MODIFIÉ"], "TEST-B": DOCS["TEST-B"]}
        code, out, _ = self.run_import(self.write(modified))

        self.assertEqual(code, 0)
        self.assertEqual(self.db.writes - writes_before, 1)
        self.assertEqual(self.db.rows[("TEST-A", 1)]["content"], "second passage MODIFIÉ")
        self.assertIsNone(self.db.rows[("TEST-A", 1)]["embedding"], "a changed text must lose its stale embedding")
        self.assertEqual(self.db.rows[("TEST-A", 0)]["embedding"], [0.5])
        self.assertEqual(self.db.rows[("TEST-B", 0)]["embedding"], [0.5])
        self.assertIn("1 updated", out)
        self.assertIn("embed_synthetic_chunks", out)

    def test_scenario_4_chunk_removed_from_the_source_is_reported_not_deleted(self):
        self.run_import(self.write(DOCS))

        shrunk = {"TEST-A": ["premier passage de A"], "TEST-B": DOCS["TEST-B"]}
        code, out, _ = self.run_import(self.write(shrunk))

        self.assertEqual(code, 0)
        self.assertIn(("TEST-A", 1), self.db.rows, "without --prune nothing may be deleted")
        self.assertIn("WARNING: 1 stale chunk(s)", out)

    def test_scenario_5_prune_deletes_only_stale_chunks_of_the_imported_documents(self):
        self.run_import(self.write({**DOCS, "TEST-OLD": ["document retiré du corpus"]}))
        shrunk = {"TEST-A": ["premier passage de A"], "TEST-B": DOCS["TEST-B"]}
        path = self.write(shrunk)

        code, out, _ = self.run_import(path, "--prune")

        self.assertEqual(code, 0)
        self.assertEqual(self.keys(), [("TEST-A", 0), ("TEST-B", 0), ("TEST-OLD", 0)])
        self.assertIn("Pruned 1 stale chunk(s)", out)
        self.assertIn("Orphan documents", out)

    def test_prune_refuses_to_exceed_the_safety_cap_and_deletes_nothing(self):
        self.run_import(self.write({"TEST-A": [f"passage {i}" for i in range(6)]}))
        before = self.db.snapshot()

        code, _, err = self.run_import(self.write({"TEST-A": ["passage 0"]}), "--prune", "--max-prune", "2")

        self.assertEqual(code, 2)
        self.assertIn("--max-prune", err)
        self.assertEqual(self.db.snapshot(), before)

    def test_scenario_6a_invalid_file_never_reaches_the_database(self):
        path = self.write(DOCS)
        text = path.read_text(encoding="utf-8").replace(sha256_text("unique passage de B"), "0" * 64)
        path.write_text(text, encoding="utf-8")

        code, _, err = self.run_import(path)

        self.assertEqual(code, 2)
        self.assertIn("nothing was written", err)
        self.assertEqual(self.db.connections, 0, "validation must fail before any connection is opened")

    def test_scenario_6b_failure_in_the_middle_rolls_everything_back(self):
        self.run_import(self.write({"TEST-A": ["ancien A0", "ancien A1"]}))
        before = self.db.snapshot()
        self.db.fail_on_write = self.db.writes + 2  # the 2nd write of the next import fails

        changed = {"TEST-A": ["nouveau A0", "nouveau A1"], "TEST-B": ["nouveau B0"]}
        code, _, err = self.run_import(self.write(changed))

        self.assertEqual(code, 1)
        self.assertIn("rolled back", err)
        self.assertEqual(self.db.snapshot(), before, "a failed import must leave the data exactly as it was")

    def test_scenario_6c_empty_file_never_deletes_anything(self):
        self.run_import(self.write(DOCS))
        before = self.db.snapshot()
        path = self.write(DOCS)
        path.write_text("\n\n", encoding="utf-8")

        code, _, err = self.run_import(path, "--prune")

        self.assertEqual(code, 2)
        self.assertIn("empty", err)
        self.assertEqual(self.db.snapshot(), before)

    # ---- modes
    def test_check_only_never_opens_a_connection(self):
        code, out, _ = self.run_import(self.write(DOCS), "--check-only")
        self.assertEqual((code, self.db.connections), (0, 0))
        self.assertIn("Validated 3 chunk(s)", out)

    def test_check_only_cannot_be_combined_with_prune(self):
        with self.assertRaises(SystemExit):
            self.run_import(self.write(DOCS), "--check-only", "--prune")

    def test_dry_run_reads_in_a_read_only_transaction_and_writes_nothing(self):
        path = self.write(DOCS)
        code, out, _ = self.run_import(path, "--dry-run")
        self.assertEqual(code, 0)
        self.assertEqual((self.db.rows, self.db.writes, self.db.lock_calls), ({}, 0, 0))
        self.assertTrue(self.db.last_read_only)
        self.assertIn("3 to insert", out)
        self.assertIn("Dry run: nothing was written", out)

    def test_the_fake_database_really_refuses_writes_when_read_only(self):
        with self.db.connect() as connection:
            connection.read_only = True
            with connection.cursor() as cursor:
                with self.assertRaises(FakeReadOnlyError):
                    cursor.execute(importer.UPSERT, ("TEST-A", 0, "fr", "x", sha256_text("x")))

    def test_database_errors_are_reported_without_a_traceback_or_a_secret(self):
        def broken():
            raise RuntimeError("connection refused to host 127.0.0.1 port 5432")

        with mock.patch.object(config, "connect", broken):
            code, _, err = self.run_import(self.write(DOCS))
        self.assertEqual(code, 1)
        self.assertNotIn("Traceback", err)

    def test_prune_scope_never_includes_other_documents_even_with_same_chunk_numbers(self):
        self.run_import(self.write({**DOCS, "TEST-C": ["c0", "c1", "c2"]}))
        self.run_import(self.write({"TEST-A": ["premier passage de A"]}), "--prune")
        self.assertEqual(sorted(k for k in self.db.rows if k[0] == "TEST-C"), [("TEST-C", 0), ("TEST-C", 1), ("TEST-C", 2)])


if __name__ == "__main__":
    unittest.main()
