import { createHash } from 'node:crypto';
import { type PoolClient } from 'pg';
import { type DatabaseService } from '../database/database.service.js';
import { IngestionRepository } from './ingestion.repository.js';

const queryMock = vi.fn();
const clientQueryMock = vi.fn();

const client = {
  query: clientQueryMock,
} as unknown as PoolClient;

const database = {
  query: queryMock,
  transaction: async (callback: (client: PoolClient) => Promise<unknown>) => callback(client),
} as unknown as DatabaseService;

const documentId = 'd3a7d143-9f8c-4e0b-a4a4-4c12c1252f76';
const runId = 'f8b55e1b-9a4c-4a3c-bcb5-93f9f4175d84';
const chunkId = 'b8c55e1b-9a4c-4a3c-bcb5-93f9f4175d85';
const content = 'Les documents requis pour la demande.';
const contentHash = createHash('sha256').update(content, 'utf8').digest('hex');
const profile = {
  provider: 'cohere',
  model: 'embed-multilingual-v3.0',
  dimension: 3,
};

describe('IngestionRepository', () => {
  let repository: IngestionRepository;

  beforeEach(() => {
    vi.clearAllMocks();
    repository = new IngestionRepository(database);
  });

  it('finds only approved and reuse-authorized sources', async () => {
    queryMock.mockResolvedValueOnce({
      rows: [
        {
          id: documentId,
          title: 'Passeport',
          url: 'https://official.example/passport',
          organization: 'Official organization',
          language: 'fr',
          version: 'v1',
        },
      ],
    });

    const result = await repository.findAuthorizedSource(documentId);

    expect(result?.id).toBe(documentId);

    const [sql, values] = queryMock.mock.calls[0] as [string, unknown[]];
    expect(sql).toContain("status = 'approved'");
    expect(sql).toContain('reuse_authorized IS TRUE');
    expect(values).toEqual([documentId]);
  });

  it('creates runs only for currently authorized sources', async () => {
    queryMock.mockResolvedValueOnce({ rows: [{ id: runId }] });

    const result = await repository.createRun(documentId);

    expect(result).toBe(runId);

    const [sql] = queryMock.mock.calls[0] as [string];
    expect(sql).toContain('INSERT INTO public.ingestion_run');
    expect(sql).toContain("status = 'approved'");
    expect(sql).toContain('reuse_authorized IS TRUE');
  });

  it('marks a failed run without storing provider error details', async () => {
    queryMock.mockResolvedValueOnce({ rows: [], rowCount: 1 });

    await repository.markFailed(runId, 'SOURCE_FETCH_FAILED');

    const [sql, values] = queryMock.mock.calls[0] as [string, unknown[]];
    expect(sql).toContain("status = 'failed'");
    expect(sql).toContain("status = 'running'");
    expect(values).toEqual([runId, 'SOURCE_FETCH_FAILED']);
  });

  it('atomically replaces chunks and completes the run', async () => {
    clientQueryMock
      .mockResolvedValueOnce({
        rows: [{ id: documentId, language: 'fr' }],
      })
      .mockResolvedValueOnce({ rows: [{ id: runId }] })
      .mockResolvedValueOnce({ rows: [], rowCount: 0 })
      .mockResolvedValueOnce({ rows: [{ id: chunkId }], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [{ id: runId }], rowCount: 1 });

    const actualHash = await import('node:crypto').then(({ createHash }) =>
      createHash('sha256').update(content, 'utf8').digest('hex'),
    );

    const count = await repository.replaceChunksAndCompleteRun(documentId, runId, profile, [
      {
        ordinal: 0,
        content,
        contentHash: actualHash,
        vector: [0.1, 0.2, 0.3],
      },
    ]);

    expect(count).toBe(1);
    expect(clientQueryMock).toHaveBeenCalledTimes(5);

    const lockSql = clientQueryMock.mock.calls[0][0] as string;
    expect(lockSql).toContain('FOR UPDATE');
    expect(lockSql).toContain("status = 'approved'");
    expect(lockSql).toContain('reuse_authorized IS TRUE');

    const insertCall = clientQueryMock.mock.calls[3] as [string, unknown[]];
    expect(insertCall[0]).toContain('jsonb_to_recordset');
    expect(insertCall[0]).toContain('embedding_content_hash');
    expect(insertCall[1][0]).toBe(documentId);
    expect(insertCall[1][2]).toBe(profile.provider);
  });

  it('does not replace chunks when the source is no longer authorized', async () => {
    clientQueryMock.mockResolvedValueOnce({ rows: [] });

    await expect(
      repository.replaceChunksAndCompleteRun(documentId, runId, profile, [
        {
          ordinal: 0,
          content,
          contentHash,
          vector: [0.1, 0.2, 0.3],
        },
      ]),
    ).rejects.toThrow('no longer approved');

    expect(clientQueryMock).toHaveBeenCalledOnce();
  });

  it('rejects a chunk whose hash does not match its content', async () => {
    await expect(
      repository.replaceChunksAndCompleteRun(documentId, runId, profile, [
        {
          ordinal: 0,
          content,
          contentHash: 'c'.repeat(64),
          vector: [0.1, 0.2, 0.3],
        },
      ]),
    ).rejects.toThrow('content hash');

    expect(clientQueryMock).not.toHaveBeenCalled();
  });
});
