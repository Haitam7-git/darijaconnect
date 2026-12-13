import unittest
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from scripts.l3.prepare_corpus import normalize, chunk_text

class PrepareCorpusTests(unittest.TestCase):
    def test_preserves_darija_and_accents(self):
        self.assertEqual(normalize('شنو  خاصني؟\nÉtat  civil'), 'شنو خاصني؟\nÉtat civil')
    def test_chunk_bounded(self):
        text = ' '.join(['texte'] * 500)
        chunks = chunk_text(text, max_chars=120, overlap=20)
        self.assertGreater(len(chunks), 1)
        self.assertTrue(all(len(x) <= 120 for x in chunks))
    def test_empty(self):
        self.assertEqual(chunk_text('   '), [])
    def test_invalid_overlap(self):
        with self.assertRaises(ValueError):
            chunk_text('hello', max_chars=20, overlap=20)

if __name__ == '__main__':
    unittest.main()
