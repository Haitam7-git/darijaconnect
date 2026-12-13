#!/usr/bin/env python3
"""Static checks for the anonymized multilingual test cases."""
import json
import re
from pathlib import Path
from urllib.parse import urlparse
ROOT = Path(__file__).resolve().parents[2]
CASES = ROOT / 'data/evaluations/cases.jsonl'
ALLOWED_BEHAVIORS = {'sourced_answer','clarification_needed','insufficient_sources','out_of_scope','conflict_notice'}
ALLOWED_LANGUAGES = {'fr','ar','ary','mixed'}

def validate(path=CASES):
    ids = set(); count = 0
    for line in path.read_text(encoding='utf-8').splitlines():
        if not line.strip(): continue
        item = json.loads(line); count += 1
        assert item['id'] not in ids, f"duplicate id: {item['id']}"
        ids.add(item['id'])
        assert item['language'] in ALLOWED_LANGUAGES
        assert item['expected_behavior'] in ALLOWED_BEHAVIORS
        assert item['question'].strip()
        assert item['contains_personal_data'] is False
        for url in item['reference_urls']:
            u = urlparse(url)
            assert u.scheme == 'https' and u.hostname in {'www.watiqa.gov.ma','www.passeport.ma','www.idarati.ma'}
    return count

if __name__ == '__main__':
    print(f'Validated {validate()} anonymized cases')
