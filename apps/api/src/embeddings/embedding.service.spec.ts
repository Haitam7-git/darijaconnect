import { BadGatewayException, BadRequestException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { EmbeddingService } from './embedding.service.js';
import type { EmbeddingProvider } from './embedding.types.js';

describe('EmbeddingService', () => {
  const profile = {
    provider: 'test-provider',
    model: 'test-model',
    dimension: 3,
  };

  function createProvider(): EmbeddingProvider {
    return {
      getProfile: vi.fn(() => profile),
      embed: vi.fn(async (texts) => texts.map(() => [0.1, 0.2, 0.3])),
    };
  }

  it('embeds documents using the search_document input type', async () => {
    const provider = createProvider();
    const service = new EmbeddingService(provider);

    const result = await service.embedDocuments(['Premier document', 'Deuxième document']);

    expect(result.profile).toEqual(profile);
    expect(result.vectors).toEqual([
      [0.1, 0.2, 0.3],
      [0.1, 0.2, 0.3],
    ]);

    expect(provider.embed).toHaveBeenCalledWith(
      ['Premier document', 'Deuxième document'],
      'search_document',
    );
  });

  it('embeds user queries using the search_query input type', async () => {
    const provider = createProvider();
    const service = new EmbeddingService(provider);

    const result = await service.embedQuery('Comment obtenir un passeport ?');

    expect(result.profile).toEqual(profile);
    expect(result.vector).toEqual([0.1, 0.2, 0.3]);
    expect(provider.embed).toHaveBeenCalledWith(['Comment obtenir un passeport ?'], 'search_query');
  });

  it('splits large document batches into groups of at most 96', async () => {
    const provider = createProvider();
    const service = new EmbeddingService(provider);
    const texts = Array.from({ length: 97 }, (_, index) => `Document ${index}`);

    const result = await service.embedDocuments(texts);

    expect(result.vectors).toHaveLength(97);
    expect(provider.embed).toHaveBeenCalledTimes(2);
    expect(provider.embed).toHaveBeenNthCalledWith(1, texts.slice(0, 96), 'search_document');
    expect(provider.embed).toHaveBeenNthCalledWith(2, texts.slice(96), 'search_document');
  });

  it('rejects empty batches', async () => {
    const service = new EmbeddingService(createProvider());

    await expect(service.embedDocuments([])).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects blank texts', async () => {
    const service = new EmbeddingService(createProvider());

    await expect(service.embedDocuments(['Bonjour', '   '])).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('rejects malformed vectors returned by a provider', async () => {
    const provider = createProvider();
    vi.mocked(provider.embed).mockResolvedValue([[0.1, 0.2]]);

    const service = new EmbeddingService(provider);

    await expect(service.embedDocuments(['Bonjour'])).rejects.toBeInstanceOf(BadGatewayException);
  });

  it('rejects a provider returning the wrong number of vectors', async () => {
    const provider = createProvider();
    vi.mocked(provider.embed).mockResolvedValue([]);

    const service = new EmbeddingService(provider);

    await expect(service.embedDocuments(['Bonjour'])).rejects.toBeInstanceOf(BadGatewayException);
  });
});
