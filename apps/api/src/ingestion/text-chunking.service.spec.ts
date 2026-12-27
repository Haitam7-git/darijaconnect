import { UnprocessableEntityException } from '@nestjs/common';
import {
  CHUNK_OVERLAP_CHARS,
  MAX_CHARS_PER_CHUNK,
  TextChunkingService,
} from './text-chunking.service.js';

describe('TextChunkingService', () => {
  let chunker: TextChunkingService;

  beforeEach(() => {
    chunker = new TextChunkingService();
  });

  it('combines short multilingual paragraphs without exceeding the limit', () => {
    const text = [
      'Demande de passeport biométrique.',
      'يجب تقديم الوثائق المطلوبة.',
      'يمكن تتبع الطلب عبر البوابة.',
    ].join('\n\n');

    const chunks = chunker.chunk(text);

    expect(chunks.length).toBeGreaterThan(0);
    expect(chunks.every((chunk) => chunk.length <= MAX_CHARS_PER_CHUNK)).toBe(true);
    expect(chunks.join('\n\n')).toContain('Demande de passeport');
    expect(chunks.join('\n\n')).toContain('يجب تقديم الوثائق المطلوبة');
  });

  it('splits long paragraphs with overlap', () => {
    const sentence = 'Une information administrative importante ';
    const text = sentence.repeat(100);

    const chunks = chunker.chunk(text);

    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every((chunk) => chunk.length <= MAX_CHARS_PER_CHUNK)).toBe(true);

    const firstTail = chunks[0].slice(-CHUNK_OVERLAP_CHARS);
    expect(chunks[1].startsWith(firstTail)).toBe(true);
  });

  it('rejects empty input', () => {
    expect(() => chunker.chunk('   ')).toThrow(UnprocessableEntityException);
  });
});
