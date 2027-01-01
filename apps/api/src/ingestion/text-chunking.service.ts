import { UnprocessableEntityException } from '@nestjs/common';

export const MAX_CHARS_PER_CHUNK = 1200;
export const CHUNK_OVERLAP_CHARS = 120;
export const MAX_CHUNKS_PER_DOCUMENT = 1000;

export class TextChunkingService {
  chunk(text: string): string[] {
    if (typeof text !== 'string' || !text.trim()) {
      throw new UnprocessableEntityException('Cannot chunk an empty document.');
    }

    const paragraphs = text
      .normalize('NFC')
      .replace(/\r\n?/g, '\n')
      .split(/\n+/)
      .map((paragraph) => paragraph.trim())
      .filter(Boolean);

    const pieces: string[] = [];

    for (const paragraph of paragraphs) {
      pieces.push(...this.splitLongParagraph(paragraph));

      if (pieces.length > MAX_CHUNKS_PER_DOCUMENT) {
        throw new UnprocessableEntityException('The document exceeds the maximum chunk count.');
      }
    }

    const chunks: string[] = [];
    let current = '';

    for (const piece of pieces) {
      const candidate = current ? `${current}\n\n${piece}` : piece;

      if (candidate.length <= MAX_CHARS_PER_CHUNK) {
        current = candidate;
      } else {
        if (current) {
          chunks.push(current);
        }
        current = piece;
      }

      if (chunks.length >= MAX_CHUNKS_PER_DOCUMENT) {
        throw new UnprocessableEntityException('The document exceeds the maximum chunk count.');
      }
    }

    if (current) {
      chunks.push(current);
    }

    if (chunks.length === 0) {
      throw new UnprocessableEntityException('The document contains no usable text.');
    }

    return chunks;
  }

  private splitLongParagraph(paragraph: string): string[] {
    if (paragraph.length <= MAX_CHARS_PER_CHUNK) {
      return [paragraph];
    }

    const pieces: string[] = [];
    let start = 0;

    while (start < paragraph.length) {
      const maximumEnd = Math.min(start + MAX_CHARS_PER_CHUNK, paragraph.length);

      let end = maximumEnd;

      if (maximumEnd < paragraph.length) {
        const space = paragraph.lastIndexOf(' ', maximumEnd);

        if (space > start + Math.floor(MAX_CHARS_PER_CHUNK / 2)) {
          end = space;
        }
      }

      if (end <= start) {
        end = maximumEnd;
      }

      const piece = paragraph.slice(start, end).trim();

      if (piece) {
        pieces.push(piece);
      }

      if (end >= paragraph.length) {
        break;
      }

      start = Math.max(start + 1, end - CHUNK_OVERLAP_CHARS);
    }

    return pieces;
  }
}
