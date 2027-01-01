import 'reflect-metadata';
import { validateEnv } from './env.validation.js';

describe('RAG_MIN_SIMILARITY environment validation', () => {
  it('defaults to 0.5', () => {
    expect(validateEnv({}).RAG_MIN_SIMILARITY).toBe(0.5);
  });

  it('converts a numeric environment string', () => {
    expect(validateEnv({ RAG_MIN_SIMILARITY: '0.75' }).RAG_MIN_SIMILARITY).toBe(0.75);
  });

  it.each(['-0.01', '1.01', 'NaN', 'Infinity'])('rejects an invalid threshold: %s', (value) => {
    expect(() => validateEnv({ RAG_MIN_SIMILARITY: value })).toThrow(
      'Invalid environment configuration',
    );
  });
});
