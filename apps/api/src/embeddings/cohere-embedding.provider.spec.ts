import {
  BadGatewayException,
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CohereEmbeddingProvider } from './cohere-embedding.provider.js';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('CohereEmbeddingProvider', () => {
  it('uses search_document and requests float embeddings', async () => {
    const vectors = [Array<number>(1024).fill(0.1)];
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ embeddings: { float: vectors } }),
    } as Response);

    vi.stubGlobal('fetch', fetchMock);

    const provider = new CohereEmbeddingProvider({
      apiKey: 'test-secret',
      model: 'embed-multilingual-v3.0',
      dimension: 1024,
    });

    await expect(provider.embed(['Document administratif'], 'search_document')).resolves.toEqual(
      vectors,
    );

    const options = fetchMock.mock.calls[0]?.[1] as RequestInit;
    const body = JSON.parse(options.body as string) as Record<string, unknown>;

    expect(fetchMock).toHaveBeenCalledWith('https://api.cohere.com/v2/embed', expect.any(Object));
    expect(body).toMatchObject({
      model: 'embed-multilingual-v3.0',
      texts: ['Document administratif'],
      input_type: 'search_document',
      embedding_types: ['float'],
    });
    expect(body).not.toHaveProperty('output_dimension');
    expect((options.headers as Record<string, string>).Authorization).toBe('Bearer test-secret');
  });

  it('sets output_dimension for Cohere v5 models', async () => {
    const vectors = [Array<number>(256).fill(0.2)];
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ embeddings: { float: vectors } }),
    } as Response);

    vi.stubGlobal('fetch', fetchMock);

    const provider = new CohereEmbeddingProvider({
      apiKey: 'test-secret',
      model: 'embed-v5.0-pro',
      dimension: 256,
    });

    await provider.embed(['Bonjour'], 'search_query');

    const options = fetchMock.mock.calls[0]?.[1] as RequestInit;
    const body = JSON.parse(options.body as string) as Record<string, unknown>;

    expect(body).toMatchObject({
      input_type: 'search_query',
      output_dimension: 256,
    });
  });

  it('requires explicit credentials, model and dimension', () => {
    const provider = new CohereEmbeddingProvider({});

    expect(() => provider.getProfile()).toThrow(ServiceUnavailableException);
  });

  it('rejects an invalid dimension for the multilingual v3 model', () => {
    const provider = new CohereEmbeddingProvider({
      apiKey: 'test-secret',
      model: 'embed-multilingual-v3.0',
      dimension: 384,
    });

    expect(() => provider.getProfile()).toThrow(ServiceUnavailableException);
  });

  it('rejects more than 96 texts before making a request', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const provider = new CohereEmbeddingProvider({
      apiKey: 'test-secret',
      model: 'embed-multilingual-v3.0',
      dimension: 1024,
    });

    await expect(
      provider.embed(Array<string>(97).fill('text'), 'search_document'),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects invalid provider responses', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        embeddings: { float: [[0.1, 0.2]] },
      }),
    } as Response);

    vi.stubGlobal('fetch', fetchMock);

    const provider = new CohereEmbeddingProvider({
      apiKey: 'test-secret',
      model: 'embed-multilingual-v3.0',
      dimension: 1024,
    });

    await expect(provider.embed(['Bonjour'], 'search_query')).rejects.toBeInstanceOf(
      BadGatewayException,
    );
  });

  it('does not expose provider response bodies or secrets on HTTP failure', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 429,
      json: async () => ({ message: 'private provider details' }),
    } as Response);

    vi.stubGlobal('fetch', fetchMock);

    const provider = new CohereEmbeddingProvider({
      apiKey: 'test-secret',
      model: 'embed-multilingual-v3.0',
      dimension: 1024,
    });

    await expect(provider.embed(['Bonjour'], 'search_query')).rejects.toThrow('HTTP 429');

    await expect(provider.embed(['Bonjour'], 'search_query')).rejects.not.toThrow('test-secret');
  });
});
