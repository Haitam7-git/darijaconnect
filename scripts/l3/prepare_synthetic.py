#!/usr/bin/env python3
"""Build isolated FICTIONAL chunks. Never mixes with official source chunks."""
import argparse
import hashlib
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'scripts'))
from scripts.l3.prepare_corpus import chunk_text, normalize


def build(manifest_path: Path, raw_dir: Path, output_path: Path, max_chars=900, overlap=120):
    manifest = json.loads(manifest_path.read_text(encoding='utf-8'))
    records = []
    seen = set()
    for doc in manifest:
        ident = doc['id']
        if ident in seen:
            raise ValueError(f'Duplicate id: {ident}')
        seen.add(ident)
        if doc.get('fictional') is not True or not ident.startswith('TEST-'):
            raise ValueError(f'Not explicitly synthetic: {ident}')
        filename = doc['local_file']
        if Path(filename).name != filename:
            raise ValueError(f'Invalid local filename: {filename}')
        text = normalize((raw_dir / filename).read_text(encoding='utf-8'))
        if not text:
            raise ValueError(f'Empty synthetic document: {ident}')
        version_hash = hashlib.sha256(text.encode('utf-8')).hexdigest()
        for index, fragment in enumerate(chunk_text(text, max_chars, overlap)):
            records.append({
                'id': f'{ident}-{version_hash[:12]}-{index:04d}',
                'document_id': ident,
                'ordinal': index,
                'content': fragment,
                'content_hash': hashlib.sha256(fragment.encode('utf-8')).hexdigest(),
                'document_version_hash': version_hash,
                'source_title': doc['title'],
                'source_url': None,
                'organization': 'DarijaConnect — simulation pédagogique',
                'pilot_domain': 'simulation',
                'language': doc['language'],
                'collected_at': None,
                'scenario': doc['scenario'],
                'is_synthetic': True,
                'citation_allowed_as_official': False,
            })
    output_path.parent.mkdir(parents=True, exist_ok=True)
    with output_path.open('w', encoding='utf-8') as stream:
        for record in records:
            stream.write(json.dumps(record, ensure_ascii=False) + '\n')
    return {'documents_total': len(manifest), 'chunks_written': len(records), 'output': str(output_path), 'synthetic_only': True}


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--manifest', type=Path, default=ROOT / 'data/synthetic/manifest.json')
    parser.add_argument('--raw-dir', type=Path, default=ROOT / 'data/synthetic/raw')
    parser.add_argument('--output', type=Path, default=ROOT / 'data/synthetic/processed/chunks.jsonl')
    parser.add_argument('--max-chars', type=int, default=900)
    parser.add_argument('--overlap', type=int, default=120)
    args = parser.parse_args()
    print(json.dumps(build(args.manifest, args.raw_dir, args.output, args.max_chars, args.overlap), ensure_ascii=False, indent=2))
