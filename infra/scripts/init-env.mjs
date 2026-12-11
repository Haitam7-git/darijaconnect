#!/usr/bin/env node
// Creates .env from .env.example with a random local database password.
// Never overwrites an existing .env. Run from anywhere: npm run setup:env
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..', '..');
const example = join(root, '.env.example');
const target = join(root, '.env');

if (existsSync(target)) {
  console.log('.env already exists: left untouched.');
  process.exit(0);
}

const password = randomBytes(18).toString('hex');
writeFileSync(target, readFileSync(example, 'utf8').replaceAll('CHANGE_ME', password), {
  mode: 0o600,
});
console.log('.env created with a random local POSTGRES_PASSWORD (also set in DATABASE_URL).');
console.log('LLM_* and EMBEDDING_* are intentionally empty: decisions pending.');
