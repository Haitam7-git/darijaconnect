import importlib.util
import os
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from scripts.l3 import config


class ConfigTests(unittest.TestCase):
    def setUp(self):
        # Never read a developer's real .env during the tests.
        patcher = mock.patch.object(config, "_env_loaded", True)
        patcher.start()
        self.addCleanup(patcher.stop)

    def test_database_config_requires_credentials_without_leaking_values(self):
        with mock.patch.dict(os.environ, {}, clear=True):
            with self.assertRaises(RuntimeError) as raised:
                config.database_config()
        self.assertIn("POSTGRES_DB", str(raised.exception))

    def test_database_config_uses_project_defaults_and_environment(self):
        env = {"POSTGRES_DB": "db", "POSTGRES_USER": "u", "POSTGRES_PASSWORD": "pw"}
        with mock.patch.dict(os.environ, env, clear=True):
            cfg = config.database_config()
        self.assertEqual((cfg.host, cfg.port, cfg.dbname, cfg.user), ("127.0.0.1", 5432, "db", "u"))

        env["POSTGRES_PORT"] = "5433"
        with mock.patch.dict(os.environ, env, clear=True):
            self.assertEqual(config.database_config().port, 5433)

    def test_invalid_number_is_reported(self):
        env = {"POSTGRES_DB": "db", "POSTGRES_USER": "u", "POSTGRES_PASSWORD": "pw", "POSTGRES_PORT": "abc"}
        with mock.patch.dict(os.environ, env, clear=True):
            with self.assertRaises(RuntimeError):
                config.database_config()

    def test_embedding_defaults_are_prototype_values_and_overridable(self):
        with mock.patch.dict(os.environ, {}, clear=True):
            cfg = config.embedding_config()
        self.assertEqual(cfg.model, config.PROTOTYPE_EMBEDDING_MODEL)
        self.assertEqual(cfg.dimension, config.PROTOTYPE_EMBEDDING_DIMENSION)

        with mock.patch.dict(os.environ, {"EMBEDDING_MODEL": "other", "EMBEDDING_DIMENSION": "512"}, clear=True):
            cfg = config.embedding_config()
        self.assertEqual((cfg.model, cfg.dimension), ("other", 512))

    def test_empty_values_are_treated_as_unset(self):
        with mock.patch.dict(os.environ, {"EMBEDDING_MODEL": "", "EMBEDDING_DIMENSION": ""}, clear=True):
            cfg = config.embedding_config()
        self.assertEqual(cfg.dimension, config.PROTOTYPE_EMBEDDING_DIMENSION)

    def test_llm_key_is_required(self):
        with mock.patch.dict(os.environ, {}, clear=True):
            with self.assertRaises(RuntimeError) as raised:
                config.llm_config()
        self.assertIn("GROQ_API_KEY", str(raised.exception))


@unittest.skipUnless(importlib.util.find_spec("dotenv"), "python-dotenv not installed")
class EnvFilePrecedenceTests(unittest.TestCase):
    def test_process_root_and_legacy_environment_precedence(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            (root / "infra").mkdir()
            (root / ".env").write_text(
                "FROM_BOTH=root\nONLY_ROOT=root\nEMPTY_ROOT=\n", encoding="utf-8"
            )
            (root / "infra" / ".env").write_text(
                "FROM_BOTH=legacy\nONLY_LEGACY=legacy\nEMPTY_ROOT=fallback\n",
                encoding="utf-8",
            )
            with mock.patch.object(config, "ROOT", root), mock.patch.object(config, "_env_loaded", False):
                with mock.patch.dict(os.environ, {"FROM_BOTH": "process"}, clear=True):
                    config.load_env()
                    self.assertEqual(os.environ["FROM_BOTH"], "process")
                    self.assertEqual(os.environ["ONLY_ROOT"], "root")
                    self.assertEqual(os.environ["ONLY_LEGACY"], "legacy")
                    # Empty optional values in root .env are treated as unset,
                    # so a non-empty legacy value remains available.
                    self.assertEqual(os.environ["EMPTY_ROOT"], "fallback")


class ImportWithoutSecretsTests(unittest.TestCase):
    def test_scripts_can_be_imported_without_any_api_key_or_database(self):
        with mock.patch.dict(os.environ, {}, clear=True):
            for module in (
                "scripts.l3.search_synthetic",
                "scripts.l3.embed_synthetic_chunks",
                "scripts.l3.import_synthetic_chunks",
                "scripts.l3.rag_qwen",
            ):
                with self.subTest(module=module):
                    importlib.import_module(module)


if __name__ == "__main__":
    unittest.main()
