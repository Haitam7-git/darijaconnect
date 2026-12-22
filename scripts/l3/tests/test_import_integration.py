"""Integration tests of the importer and of the embedding guard against a REAL PostgreSQL + pgvector.

SKIPPED unless these variables are set, deliberately different from the application ones (POSTGRES_*),
so that a development ``.env`` can never be picked up by accident:

    L3_TEST_POSTGRES_HOST, L3_TEST_POSTGRES_PORT, L3_TEST_POSTGRES_DB,
    L3_TEST_POSTGRES_USER, L3_TEST_POSTGRES_PASSWORD

Isolation guarantees (even if the variables point to a database that already holds data):
  - everything happens in a throwaway schema ``l3_test_<random>``, created by the test and dropped at the end;
  - the connection ``search_path`` is that schema first, so an existing ``public.synthetic_chunks`` is shadowed
    and never read or written (a test checks its row count before and after);
  - every DROP is schema-qualified and guarded by the ``l3_test_`` prefix;
  - the ``vector`` extension must already be installed: the tests neither install nor drop it.
Prefer a throwaway database anyway: ``CREATE DATABASE darijaconnect_l3_test;`` then ``CREATE EXTENSION vector;``.
"""

from __future__ import annotations

import contextlib
import importlib.util
import io
import json
import os
import secrets
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from scripts.l3 import config
from scripts.l3 import import_synthetic_chunks as importer
from scripts.l3.import_synthetic_chunks import sha256_text

REQUIRED = ("HOST", "PORT", "DB", "USER", "PASSWORD")
ENABLED = all(os.environ.get(f"L3_TEST_POSTGRES_{name}") for name in REQUIRED) and bool(importlib.util.find_spec("psycopg"))
MIGRATION = config.ROOT / "infra/sql/001_synthetic_chunks.sql"
SCHEMA_PREFIX = "l3_test_"

DOCS = {"TEST-A": ["premier passage de A", "second passage de A"], "TEST-B": ["unique passage de B"]}


@unittest.skipUnless(ENABLED, "set L3_TEST_POSTGRES_* to run the PostgreSQL integration tests")
class ImporterAgainstPostgresTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        import psycopg

        cls.psycopg = psycopg
        cls.target = {name.lower(): os.environ[f"L3_TEST_POSTGRES_{name}"] for name in REQUIRED}
        cls.schema = SCHEMA_PREFIX + secrets.token_hex(4)
        assert cls.schema.startswith(SCHEMA_PREFIX)

        cls.admin = psycopg.connect(
            host=cls.target["host"],
            port=int(cls.target["port"]),
            dbname=cls.target["db"],
            user=cls.target["user"],
            password=cls.target["password"],
            autocommit=True,
            options=f"-c search_path={cls.schema},public",
        )

        if cls.admin.execute("SELECT 1 FROM pg_extension WHERE extname = 'vector'").fetchone() is None:
            cls.admin.close()
            raise unittest.SkipTest("the vector extension must already be installed in the test database")

        # A sentinel table in this dedicated test database ensures the
        # isolation test always runs, even when public.synthetic_chunks
        # did not exist before the test.
        cls.public_fixture_created = False

        if cls._public_snapshot() is None:
            cls.admin.execute("""
                CREATE TABLE public.synthetic_chunks (
                    sentinel_id INTEGER PRIMARY KEY,
                    payload TEXT NOT NULL,
                    metadata JSONB NOT NULL DEFAULT '{}'::jsonb
                )
            """)
            cls.admin.execute("""
                INSERT INTO public.synthetic_chunks
                    (sentinel_id, payload, metadata)
                VALUES
                    (1, 'sentinel-one', '{"marker":"preserve-1"}'::jsonb),
                    (2, 'sentinel-two', '{"marker":"preserve-2"}'::jsonb)
            """)
            cls.public_fixture_created = True

        cls.public_before = cls._public_snapshot()
        if cls.public_before is None:
            raise RuntimeError("Could not establish public table snapshot")

        cls.admin.execute(f'CREATE SCHEMA "{cls.schema}"')

    @classmethod
    def tearDownClass(cls):
        try:
            if cls.schema.startswith(SCHEMA_PREFIX):
                cls.admin.execute(
                    f'DROP SCHEMA IF EXISTS "{cls.schema}" CASCADE'
                )

            if getattr(cls, "public_fixture_created", False):
                cls.admin.execute(
                    "DROP TABLE IF EXISTS public.synthetic_chunks"
                )
        finally:
            cls.admin.close()

    @classmethod
    def _public_snapshot(cls):
        relation = cls.admin.execute("""
            SELECT
                pg_get_userbyid(c.relowner),
                c.relkind,
                c.relpersistence,
                c.relrowsecurity,
                c.relforcerowsecurity,
                COALESCE(c.relacl::text, '')
            FROM pg_class c
            JOIN pg_namespace n ON n.oid = c.relnamespace
            WHERE n.nspname = 'public'
              AND c.relname = 'synthetic_chunks'
        """).fetchone()

        if relation is None:
            return None

        columns = cls.admin.execute("""
            SELECT
                ordinal_position,
                column_name,
                data_type,
                udt_name,
                is_nullable,
                column_default
            FROM information_schema.columns
            WHERE table_schema = 'public'
              AND table_name = 'synthetic_chunks'
            ORDER BY ordinal_position
        """).fetchall()

        constraints = cls.admin.execute("""
            SELECT
                conname,
                contype,
                pg_get_constraintdef(oid),
                convalidated
            FROM pg_constraint
            WHERE conrelid = 'public.synthetic_chunks'::regclass
            ORDER BY conname
        """).fetchall()

        indexes = cls.admin.execute("""
            SELECT indexname, indexdef
            FROM pg_indexes
            WHERE schemaname = 'public'
              AND tablename = 'synthetic_chunks'
            ORDER BY indexname
        """).fetchall()

        rows = cls.admin.execute("""
            SELECT COALESCE(
                jsonb_agg(row_data ORDER BY row_data::text),
                '[]'::jsonb
            )::text
            FROM (
                SELECT to_jsonb(t) AS row_data
                FROM public.synthetic_chunks AS t
            ) AS snapshot
        """).fetchone()[0]

        triggers = cls.admin.execute("""
            SELECT tgname, pg_get_triggerdef(oid), tgenabled
            FROM pg_trigger
            WHERE tgrelid = 'public.synthetic_chunks'::regclass
              AND NOT tgisinternal
            ORDER BY tgname
        """).fetchall()

        return {
            "relation": relation,
            "columns": tuple(columns),
            "constraints": tuple(constraints),
            "indexes": tuple(indexes),
            "rows": rows,
            "triggers": tuple(triggers),
        }

    def setUp(self):
        self.admin.execute(f'DROP TABLE IF EXISTS "{self.schema}".synthetic_chunks')
        self.apply_migration()

        self.directory = tempfile.TemporaryDirectory()
        self.addCleanup(self.directory.cleanup)
        self.root = Path(self.directory.name)

        env = {
            "POSTGRES_HOST": self.target["host"],
            "POSTGRES_PORT": self.target["port"],
            "POSTGRES_DB": self.target["db"],
            "POSTGRES_USER": self.target["user"],
            "POSTGRES_PASSWORD": self.target["password"],
            "PGOPTIONS": f"-c search_path={self.schema},public",
        }
        patcher = mock.patch.dict(os.environ, env)
        patcher.start()
        self.addCleanup(patcher.stop)
        loaded = mock.patch.object(config, "_env_loaded", True)  # never read a development .env
        loaded.start()
        self.addCleanup(loaded.stop)

    # ---- helpers
    def apply_migration(self):
        self.admin.execute(MIGRATION.read_text(encoding="utf-8"))

    def write(self, docs):
        lines = [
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
            for document_id, passages in docs.items()
            for ordinal, content in enumerate(passages)
        ]
        chunks = self.root / "chunks.jsonl"
        chunks.write_text("\n".join(lines) + "\n", encoding="utf-8")
        (self.root / "manifest.json").write_text(json.dumps([{"id": d} for d in {**DOCS, "TEST-OLD": 0}]), encoding="utf-8")
        return chunks

    def run_import(self, chunks, *flags):
        out, err = io.StringIO(), io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
            code = importer.run(["--chunks", str(chunks), "--manifest", str(self.root / "manifest.json"), *flags])
        return code, out.getvalue(), err.getvalue()

    def state(self):
        rows = self.admin.execute(
            "SELECT document_id, chunk_index, content, content_hash, embedding IS NULL, xmin::text "
            "FROM synthetic_chunks ORDER BY 1, 2"
        ).fetchall()
        return {(d, i): {"content": c, "hash": h, "no_embedding": e, "xmin": x} for d, i, c, h, e, x in rows}

    def set_embedding(self, document_id, index):
        self.admin.execute(
            "UPDATE synthetic_chunks SET embedding = '[0.1,0.2,0.3]'::vector WHERE document_id = %s AND chunk_index = %s",
            (document_id, index),
        )

    # ---- migration
    def test_migration_can_be_applied_twice_and_its_constraints_hold(self):
        self.apply_migration()  # second application: must not fail
        self.assertEqual(self.admin.execute("SELECT count(*) FROM synthetic_chunks").fetchone()[0], 0)

        good = ("TEST-A", 0, "fr", "texte", "a" * 64)
        insert = "INSERT INTO synthetic_chunks (document_id, chunk_index, language, content, content_hash, is_synthetic) VALUES (%s,%s,%s,%s,%s,%s)"
        bad_rows = {
            "not synthetic": (*good[:4], good[4], False),
            "negative index": ("TEST-A", -1, "fr", "texte", "a" * 64, True),
            "blank content": ("TEST-A", 0, "fr", "   ", "a" * 64, True),
            "bad hash": ("TEST-A", 0, "fr", "texte", "xyz", True),
            "null hash": ("TEST-A", 0, "fr", "texte", None, True),
        }
        for label, params in bad_rows.items():
            with self.subTest(label), self.assertRaises(self.psycopg.Error):
                self.admin.execute(insert, params)

        self.admin.execute(insert, (*good, True))
        with self.assertRaises(self.psycopg.errors.UniqueViolation):
            self.admin.execute(insert, (*good, True))

    # ---- second line of defence of the SQL itself (the plan already keeps unchanged rows away from the database)
    def test_the_upsert_statement_alone_never_rewrites_an_identical_row(self):
        params = ("TEST-A", 0, "fr", "texte", sha256_text("texte"))
        self.admin.execute(importer.UPSERT, params)
        self.set_embedding("TEST-A", 0)
        before = self.state()

        self.admin.execute(importer.UPSERT, params)  # identical values: must be a no-op for the row
        self.assertEqual(self.state(), before)

        self.admin.execute(importer.UPSERT, ("TEST-A", 0, "fr", "texte changé", sha256_text("texte changé")))
        after = self.state()
        self.assertNotEqual(after[("TEST-A", 0)]["xmin"], before[("TEST-A", 0)]["xmin"])
        self.assertTrue(after[("TEST-A", 0)]["no_embedding"], "changed text: the stale embedding is dropped by the SQL itself")

    # ---- scenarios 1 and 2
    def test_scenarios_1_and_2_import_is_idempotent_and_does_not_rewrite_unchanged_rows(self):
        chunks = self.write(DOCS)

        code, out, _ = self.run_import(chunks)
        first = self.state()
        self.assertEqual((code, len(first)), (0, 3))
        self.assertIn("3 inserted", out)

        code, out, _ = self.run_import(chunks)
        second = self.state()
        self.assertEqual(code, 0)
        self.assertIn("0 inserted, 0 updated, 3 left untouched", out)
        self.assertEqual(second, first, "same rows, same row versions (xmin): nothing was rewritten")

    # ---- scenario 3
    def test_scenario_3_only_the_modified_chunk_is_updated_and_loses_its_embedding(self):
        chunks = self.write(DOCS)
        self.run_import(chunks)
        for document_id, index in [("TEST-A", 0), ("TEST-A", 1), ("TEST-B", 0)]:
            self.set_embedding(document_id, index)
        before = self.state()

        code, out, _ = self.run_import(self.write({"TEST-A": [DOCS["TEST-A"][0], "second passage MODIFIÉ"], "TEST-B": DOCS["TEST-B"]}))
        after = self.state()

        self.assertEqual(code, 0)
        self.assertIn("1 updated", out)
        self.assertEqual([k for k in after if after[k] != before[k]], [("TEST-A", 1)])
        self.assertTrue(after[("TEST-A", 1)]["no_embedding"])
        self.assertFalse(after[("TEST-A", 0)]["no_embedding"])
        self.assertFalse(after[("TEST-B", 0)]["no_embedding"])

    # ---- scenarios 4 and 5
    def test_scenarios_4_and_5_stale_chunk_is_reported_then_pruned_only_on_explicit_request(self):
        self.run_import(self.write({**DOCS, "TEST-OLD": ["document retiré du corpus"]}))
        shrunk = self.write({"TEST-A": [DOCS["TEST-A"][0]], "TEST-B": DOCS["TEST-B"]})

        code, out, _ = self.run_import(shrunk)
        self.assertEqual(code, 0)
        self.assertIn(("TEST-A", 1), self.state(), "reported, not deleted")
        self.assertIn("WARNING: 1 stale chunk(s)", out)

        code, out, _ = self.run_import(shrunk, "--prune")
        self.assertEqual(code, 0)
        self.assertIn("Pruned 1 stale chunk(s)", out)
        self.assertEqual(sorted(self.state()), [("TEST-A", 0), ("TEST-B", 0), ("TEST-OLD", 0)])

    def test_prune_cap_deletes_nothing(self):
        self.run_import(self.write({"TEST-A": [f"passage {i}" for i in range(5)]}))
        before = self.state()
        code, _, err = self.run_import(self.write({"TEST-A": ["passage 0"]}), "--prune", "--max-prune", "2")
        self.assertEqual(code, 2)
        self.assertIn("--max-prune", err)
        self.assertEqual(self.state(), before)

    # ---- scenario 6
    def test_scenario_6_invalid_file_and_interrupted_import_leave_the_data_untouched(self):
        chunks = self.write(DOCS)
        self.run_import(chunks)
        before = self.state()

        broken = self.write({"TEST-A": ["premier passage de A", "second passage de A"], "TEST-B": ["x"]})
        broken.write_text(broken.read_text(encoding="utf-8").replace(sha256_text("x"), "f" * 64), encoding="utf-8")
        code, _, err = self.run_import(broken, "--prune")
        self.assertEqual((code, self.state()), (2, before))
        self.assertIn("nothing was written", err)

        psycopg = self.psycopg
        original, seen = psycopg.Cursor.execute, {"writes": 0}

        def crash_on_second_write(cursor, query, params=None, **kwargs):
            if isinstance(query, str) and query.lstrip().startswith("INSERT INTO synthetic_chunks"):
                seen["writes"] += 1
                if seen["writes"] == 2:
                    raise psycopg.errors.OperationalError("simulated crash in the middle of the import")
            return original(cursor, query, params, **kwargs)

        changed = self.write({"TEST-A": ["nouveau A0", "nouveau A1"], "TEST-B": ["nouveau B0"]})
        with mock.patch.object(psycopg.Cursor, "execute", crash_on_second_write):
            code, _, err = self.run_import(changed)

        self.assertEqual(code, 1)
        self.assertEqual(seen["writes"], 2, "the first write really happened before the crash")
        self.assertIn("rolled back", err)
        self.assertEqual(self.state(), before, "the first write was undone: no half-applied import")

    # ---- dry run
    def test_dry_run_never_writes(self):
        chunks = self.write(DOCS)
        code, out, _ = self.run_import(chunks, "--dry-run")
        self.assertEqual((code, self.state()), (0, {}))
        self.assertIn("3 to insert", out)

        self.run_import(chunks)
        before = self.state()
        self.run_import(self.write({"TEST-A": ["autre texte"], "TEST-B": DOCS["TEST-B"]}), "--dry-run", "--prune")
        self.assertEqual(self.state(), before)

        with config.connect() as connection:
            connection.read_only = True
            with self.assertRaises(self.psycopg.errors.ReadOnlySqlTransaction):
                connection.execute("DELETE FROM synthetic_chunks")

    # ---- embedding race
    def test_embedding_is_never_attached_to_a_text_that_changed_while_it_was_computed(self):
        from scripts.l3 import embed_synthetic_chunks as embedder

        self.run_import(self.write({"TEST-A": ["texte d'origine"]}))
        new_text = "texte modifié pendant l'appel à l'API"

        def api_call_during_which_an_import_changes_the_text(client, text):
            self.admin.execute(
                "UPDATE synthetic_chunks SET content = %s, content_hash = %s WHERE document_id = 'TEST-A'",
                (new_text, sha256_text(new_text)),
            )
            return [0.1, 0.2, 0.3]

        out = io.StringIO()
        with mock.patch.object(config, "cohere_client", lambda: object()), mock.patch.object(
            embedder, "generate_embedding", api_call_during_which_an_import_changes_the_text
        ), contextlib.redirect_stdout(out):
            embedder.main()

        self.assertIn("Skipped", out.getvalue())
        self.assertTrue(self.state()[("TEST-A", 0)]["no_embedding"], "the stale embedding must not be stored")

        with mock.patch.object(config, "cohere_client", lambda: object()), mock.patch.object(
            embedder, "generate_embedding", lambda client, text: [0.4, 0.5, 0.6]
        ), contextlib.redirect_stdout(io.StringIO()):
            embedder.main()
        self.assertFalse(self.state()[("TEST-A", 0)]["no_embedding"], "a second run embeds the new text")

    # ---- isolation proof (named zz so that it runs last)
    def test_zz_an_existing_public_table_was_never_touched(self):
        self.assertIsNotNone(self.public_before)
        self.assertEqual(
            self._public_snapshot(),
            self.public_before,
            "The public table structure, indexes, constraints, triggers "
            "and row contents must remain unchanged.",
        )


if __name__ == "__main__":
    unittest.main()
