import { BadRequestException, ConflictException } from '@nestjs/common';
import { type DatabaseService } from '../database/database.service.js';
import { VectorRepository } from './vector.repository.js';

const queryMock = vi.fn();

const database = {
  query: queryMock,
} as unknown as DatabaseService;

const documentId = 'd3a7d143-9f8c-4e0b-a4a4-4c12c1252f76';
const chunkId = 'f8b55e1b-9a4c-4a3c-bcb5-93f9f4175d84';
const contentHash = 'a'.repeat(64);

const profile = {
  provider: 'cohere',
  model: 'embed-multilingual-v3.0',
  dimension: 3,
};

const chunk = {
  chunkId,
  contentHash,
  vector: [0.1, 0.2, 0.3],
};

describe('VectorRepository', () => {
  let repository: VectorRepository;

  beforeEach(() => {
    vi.clearAllMocks();
    repository = new VectorRepository(database);
  });

  it('stores vectors with their exact profile and content hash', async () => {
    queryMock.mockResolvedValueOnce({
      rows: [
        {
          inputCount: 1,
          eligibleCount: 1,
          updatedCount: 1,
        },
      ],
    });

    await repository.storeChunkEmbeddings(documentId, profile, [chunk]);

    const [sql, values] = queryMock.mock.calls[0] as [string, unknown[]];
    const payload = JSON.parse(values[0] as string) as Array<Record<string, unknown>>;

    expect(sql).toContain('jsonb_to_recordset($1::jsonb)');
    expect(sql).toContain("source.status = 'approved'");
    expect(sql).toContain('source.reuse_authorized IS TRUE');
    expect(sql).toContain('chunk.content_hash = input.content_hash');
    expect(sql).toContain('stats.input_count = stats.eligible_count');

    expect(payload).toEqual([
      {
        chunk_id: chunkId,
        content_hash: contentHash,
        embedding_text: '[0.1,0.2,0.3]',
      },
    ]);

    expect(values.slice(1)).toEqual([
      documentId,
      profile.provider,
      profile.model,
      profile.dimension,
    ]);
  });

  it('rejects an empty embedding batch without querying the database', async () => {
    await expect(repository.storeChunkEmbeddings(documentId, profile, [])).rejects.toBeInstanceOf(
      BadRequestException,
    );

    expect(queryMock).not.toHaveBeenCalled();
  });

  it('rejects vectors with a dimension different from the profile', async () => {
    await expect(
      repository.storeChunkEmbeddings(documentId, profile, [{ ...chunk, vector: [0.1, 0.2] }]),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(queryMock).not.toHaveBeenCalled();
  });

  it('rejects non-finite vector values', async () => {
    await expect(
      repository.storeChunkEmbeddings(documentId, profile, [
        { ...chunk, vector: [0.1, Number.NaN, 0.3] },
      ]),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(queryMock).not.toHaveBeenCalled();
  });

  it('rejects invalid content hashes', async () => {
    await expect(
      repository.storeChunkEmbeddings(documentId, profile, [
        { ...chunk, contentHash: 'invalid-hash' },
      ]),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(queryMock).not.toHaveBeenCalled();
  });

  it('rejects duplicate chunk identifiers in one batch', async () => {
    await expect(
      repository.storeChunkEmbeddings(documentId, profile, [
        chunk,
        { ...chunk, vector: [0.3, 0.2, 0.1] },
      ]),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(queryMock).not.toHaveBeenCalled();
  });

  it('rejects storage when a chunk is stale or its source is no longer authorized', async () => {
    queryMock.mockResolvedValueOnce({
      rows: [
        {
          inputCount: 1,
          eligibleCount: 0,
          updatedCount: 0,
        },
      ],
    });

    await expect(
      repository.storeChunkEmbeddings(documentId, profile, [chunk]),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('retrieves chunks using cosine distance and the exact embedding profile', async () => {
    const retrieved = {
      chunkId,
      documentId,
      sourceTitle: 'Passeport biométrique',
      sourceUrl: 'https://example.invalid/passeport',
      organization: 'Test organization',
      sourceVersion: 'v1',
      chunkOrdinal: 0,
      chunkLanguage: 'fr',
      content: 'Les informations du passeport.',
      similarity: 0.91,
    };

    queryMock.mockResolvedValueOnce({
      rows: [retrieved],
    });

    const result = await repository.findSimilarChunks(
      {
        profile,
        vector: [0.1, 0.2, 0.3],
      },
      3,
    );

    expect(result).toEqual([retrieved]);

    const [sql, values] = queryMock.mock.calls[0] as [string, unknown[]];

    expect(sql).toContain('chunk.embedding <=> $1::vector');
    expect(sql).toContain("source.status = 'approved'");
    expect(sql).toContain('source.reuse_authorized IS TRUE');
    expect(sql).toContain('chunk.embedding_content_hash = chunk.content_hash');
    expect(sql).toContain('chunk.embedding_provider = $2');
    expect(sql).toContain('chunk.embedding_model = $3');
    expect(sql).toContain('chunk.embedding_dimension = $4');

    expect(values).toEqual([
      '[0.1,0.2,0.3]',
      profile.provider,
      profile.model,
      profile.dimension,
      3,
    ]);
  });

  it('returns an empty result when no authorized chunks match the profile', async () => {
    queryMock.mockResolvedValueOnce({ rows: [] });

    const result = await repository.findSimilarChunks({
      profile,
      vector: [0.1, 0.2, 0.3],
    });

    expect(result).toEqual([]);
  });

  it('rejects search limits outside the supported range', async () => {
    await expect(
      repository.findSimilarChunks(
        {
          profile,
          vector: [0.1, 0.2, 0.3],
        },
        100,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(queryMock).not.toHaveBeenCalled();
  });
});
