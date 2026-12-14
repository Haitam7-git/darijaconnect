import json
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / 'scripts'))
from scripts.l3.prepare_synthetic import build


class SyntheticCorpusTests(unittest.TestCase):
    def test_generates_isolated_and_labeled_chunks(self):
        with tempfile.TemporaryDirectory() as temporary:
            output = Path(temporary) / 'chunks.jsonl'
            result = build(ROOT / 'data/synthetic/manifest.json', ROOT / 'data/synthetic/raw', output)
            rows = [json.loads(row) for row in output.read_text(encoding='utf-8').splitlines()]
            self.assertEqual(result['documents_total'], 3)
            self.assertGreaterEqual(len(rows), 3)
            self.assertTrue(all(row['is_synthetic'] and not row['citation_allowed_as_official'] for row in rows))
            self.assertTrue(any('تيستفيل' in row['content'] for row in rows))
            self.assertTrue(any(row['scenario'] == 'contradiction' for row in rows))

    def test_rejects_unlabeled_documents(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            (root / 'manifest.json').write_text(json.dumps([{'id':'OFFICIAL-1','local_file':'demo.txt','title':'test','language':'fr'}]), encoding='utf-8')
            (root / 'demo.txt').write_text('faux test', encoding='utf-8')
            with self.assertRaises(ValueError):
                build(root / 'manifest.json', root, root / 'chunks.jsonl')


if __name__ == '__main__':
    unittest.main()
