import json
import tempfile
import unittest
from pathlib import Path

from scripts.l3 import import_synthetic_chunks as importer
from scripts.l3.import_synthetic_chunks import ImportValidationError, sha256_text

ALLOWED = {"TEST-FR-01", "TEST-FR-02"}


def record(**overrides):
    content = overrides.pop("content", "DOCUMENT FICTIF — texte de test.")
    try:
        default_hash = sha256_text(content)
    except (AttributeError, UnicodeEncodeError):  # deliberately invalid content in some tests
        default_hash = "0" * 64
    base = {
        "document_id": "TEST-FR-01",
        "ordinal": 0,
        "language": "fr",
        "content": content,
        "content_hash": default_hash,
        "is_synthetic": True,
    }
    base.update(overrides)
    return base


def validate(*records):
    return importer.validate_chunks(list(enumerate(records, start=1)), ALLOWED)


class ChunkValidationTests(unittest.TestCase):
    def assertRejected(self, *records, containing=""):
        with self.assertRaises(ImportValidationError) as raised:
            validate(*records)
        self.assertIn(containing, str(raised.exception))

    def test_a_valid_chunk_is_accepted(self):
        chunk = validate(record())[0]
        self.assertEqual((chunk.document_id, chunk.ordinal, chunk.language), ("TEST-FR-01", 0, "fr"))

    def test_only_strictly_synthetic_chunks_are_accepted(self):
        for value in (False, "true", 1, None):
            with self.subTest(is_synthetic=value):
                self.assertRejected(record(is_synthetic=value), containing="is_synthetic")
        broken = record()
        del broken["is_synthetic"]
        self.assertRejected(broken, containing="is_synthetic")

    def test_document_must_be_listed_in_the_manifest(self):
        self.assertRejected(record(document_id="OFFICIAL-001"), containing="manifest")
        self.assertRejected(record(document_id=None), containing="manifest")

    def test_ordinal_must_be_a_non_negative_integer(self):
        for value in (-1, "1", 1.5, True, None):
            with self.subTest(ordinal=value):
                self.assertRejected(record(ordinal=value), containing="ordinal")

    def test_language_is_bounded_like_the_column(self):
        for value in ("", "   ", "x" * 11, None, 5):
            with self.subTest(language=value):
                self.assertRejected(record(language=value), containing="language")

    def test_content_must_be_text_the_database_can_store(self):
        for value in ("", "   \n", None, "ab\x00cd", "lone surrogate \ud800"):
            with self.subTest(content=value):
                self.assertRejected(record(content=value, content_hash="0" * 64), containing="content")

    def test_hash_must_match_the_content(self):
        self.assertRejected(record(content_hash="0" * 64), containing="does not match")
        self.assertRejected(record(content_hash="ABC"), containing="SHA-256")
        self.assertRejected(record(content_hash=sha256_text("x").upper()), containing="SHA-256")

    def test_duplicated_key_is_rejected_instead_of_silently_overwritten(self):
        self.assertRejected(record(), record(content="autre", content_hash=sha256_text("autre")), containing="duplicated")

    def test_an_empty_file_is_rejected(self):
        self.assertRejected(containing="empty")

    def test_a_non_object_line_is_rejected(self):
        with self.assertRaises(ImportValidationError):
            importer.validate_chunks([(1, ["not", "an", "object"])], ALLOWED)


class FileReadingTests(unittest.TestCase):
    def write(self, text):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        path = Path(directory.name) / "chunks.jsonl"
        path.write_text(text, encoding="utf-8")
        return path

    def test_invalid_json_reports_the_line_number(self):
        path = self.write(json.dumps(record()) + "\n\n{not json}\n")
        with self.assertRaises(ImportValidationError) as raised:
            importer.read_chunk_records(path)
        self.assertIn("chunks.jsonl:3", str(raised.exception))

    def test_blank_lines_are_ignored_and_line_numbers_are_kept(self):
        path = self.write("\n" + json.dumps(record()) + "\n\n" + json.dumps(record(ordinal=1)) + "\n")
        self.assertEqual([number for number, _ in importer.read_chunk_records(path)], [2, 4])

    def test_missing_file_is_a_clean_error(self):
        with self.assertRaises(ImportValidationError):
            importer.read_chunk_records(Path("/nonexistent/chunks.jsonl"))

    def test_manifest_ids(self):
        path = self.write(json.dumps([{"id": "A"}, {"id": "B"}]))
        self.assertEqual(importer.load_manifest_ids(path), {"A", "B"})

        invalid_manifests = [
            [],
            {},
            [{"nope": 1}],
            [{"id": ""}],
            [{"id": "   "}],
            [{"id": 123}],
            [{"id": ["A"]}],
            [{"id": None}],
            ["A"],
            [{"id": "A"}, {"id": "A"}],
            [{"id": " A "}],
        ]

        for manifest in invalid_manifests:
            with self.subTest(manifest=manifest):
                with self.assertRaises(ImportValidationError):
                    importer.load_manifest_ids(
                        self.write(json.dumps(manifest))
                    )

        with self.assertRaises(ImportValidationError):
            importer.load_manifest_ids(self.write("not json"))


class RepositoryDataTests(unittest.TestCase):
    def test_the_committed_corpus_passes_the_importer_validation(self):
        records = importer.read_chunk_records()
        chunks = importer.validate_chunks(records, importer.load_manifest_ids())
        self.assertEqual(len(chunks), len(records))
        self.assertGreaterEqual(len(chunks), 3)


if __name__ == "__main__":
    unittest.main()
