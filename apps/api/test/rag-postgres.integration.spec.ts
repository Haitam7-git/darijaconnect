import { ConflictException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { createHash, randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { DatabaseService } from '../src/database/database.service.js';
import type { EmbeddingService } from '../src/embeddings/embedding.service.js';
import type { EmbeddingProfile } from '../src/embeddings/embedding.types.js';
import type { LlmService } from '../src/llm/llm.service.js';
import { IngestionRepository } from '../src/ingestion/ingestion.repository.js';
import { RagService } from '../src/rag/rag.service.js';
import { VectorRepository } from '../src/rag/vector.repository.js';

const integrationSuite = process.env.RAG_TEST_DATABASE_URL ? describe : describe.skip;

const TEST_DATABASE_NAME = 'darijaconnect_rag_test';

const PROFILE: EmbeddingProfile = {
  provider: 'integration-test',
  model: 'synthetic-vector-3',
  dimension: 3,
};

const hash = (content: string): string =>
  createHash('sha256').update(content, 'utf8').digest('hex');

integrationSuite('RAG PostgreSQL integration', () => {
  let pool: Pool | undefined;
  let database: DatabaseService;
  let ingestion: IngestionRepository;
  let vectors: VectorRepository;

  const documentIds = new Set<string>();

  async function createSource(status: 'approved' | 'pending_review' = 'approved'): Promise<string> {
    if (!pool) throw new Error('PostgreSQL pool is not initialized.');

    const id = randomUUID();
    const authorized = status === 'approved';

    documentIds.add(id);

    await pool.query(
      `
        INSERT INTO public.source_document (
          id,
          title,
          url,
          organization,
          language,
          version,
          status,
          reuse_authorized,
          reuse_authorized_at,
          reuse_authorization_reference
        )
        VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8,
          CASE WHEN $8 THEN clock_timestamp() ELSE NULL END,
          CASE WHEN $8 THEN 'SYNTHETIC TEST FIXTURE ONLY' ELSE NULL END
        )
      `,
      [
        id,
        `Synthetic integration source ${id}`,
        `https://integration.invalid/${id}`,
        'DarijaConnect synthetic test fixtures',
        'fr',
        'integration-v1',
        status,
        authorized,
      ],
    );

    return id;
  }

  async function insertChunk(
    documentId: string,
    ordinal: number,
    content: string,
  ): Promise<{ id: string; contentHash: string }> {
    if (!pool) throw new Error('PostgreSQL pool is not initialized.');

    const contentHash = hash(content);

    const result = await pool.query<{ id: string }>(
      `
        INSERT INTO public.document_chunk (
          document_id,
          ordinal,
          language,
          content,
          content_hash
        )
        VALUES ($1::uuid, $2, 'fr', $3, $4)
        RETURNING id::text AS id
      `,
      [documentId, ordinal, content, contentHash],
    );

    return {
      id: result.rows[0].id,
      contentHash,
    };
  }

  beforeAll(async () => {
    const connectionString = process.env.RAG_TEST_DATABASE_URL;

    if (!connectionString) {
      throw new Error('RAG_TEST_DATABASE_URL is required.');
    }

    const parsedUrl = new URL(connectionString);
    const hostname = parsedUrl.hostname.replace(/^\[|\]$/g, '').toLowerCase();
    const databaseName = decodeURIComponent(parsedUrl.pathname.replace(/^\/+/, ''));

    if (
      databaseName !== TEST_DATABASE_NAME ||
      !['localhost', '127.0.0.1', '::1'].includes(hostname) ||
      (parsedUrl.port && !['5432', '5433'].includes(parsedUrl.port))
    ) {
      throw new Error(
        'Safety guard: integration tests only accept the local darijaconnect_rag_test database.',
      );
    }

    pool = new Pool({
      connectionString,
      max: 2,
      connectionTimeoutMillis: 5000,
    });

    const identity = await pool.query<{ database: string }>(
      'SELECT current_database() AS database',
    );

    if (identity.rows[0]?.database !== TEST_DATABASE_NAME) {
      throw new Error('Connected database does not match the test database.');
    }

    const migrations = await pool.query<{ name: string }>(
      `
        SELECT name
        FROM public.darijaconnect_migrations
        WHERE name = ANY($1::text[])
      `,
      [['001_create_document_storage', '002_add_document_chunk_embeddings']],
    );

    const appliedMigrations = new Set(migrations.rows.map((row) => row.name));

    expect(appliedMigrations.has('001_create_document_storage')).toBe(true);
    expect(appliedMigrations.has('002_add_document_chunk_embeddings')).toBe(true);

    const extension = await pool.query<{ version: string }>(
      `
        SELECT extversion AS version
        FROM pg_extension
        WHERE extname = 'vector'
      `,
    );

    expect(extension.rows[0]?.version).toBe('0.8.1');

    database = new DatabaseService(pool);
    ingestion = new IngestionRepository(database);
    vectors = new VectorRepository(database);
  });

  afterEach(async () => {
    if (!pool) return;

    for (const documentId of documentIds) {
      await pool.query('DELETE FROM public.ingestion_run WHERE document_id = $1::uuid', [
        documentId,
      ]);

      await pool.query('DELETE FROM public.document_chunk WHERE document_id = $1::uuid', [
        documentId,
      ]);

      await pool.query('DELETE FROM public.source_document WHERE id = $1::uuid', [documentId]);
    }

    documentIds.clear();
  });

  afterAll(async () => {
    await pool?.end();
  });

  it('stores authorized embeddings and retrieves them with cosine similarity', async () => {
    if (!pool) throw new Error('PostgreSQL pool is not initialized.');

    const documentId = await createSource();

    const chunk = await insertChunk(
      documentId,
      0,
      'Synthetic passage for vector storage and cosine similarity testing.',
    );

    await expect(
      vectors.storeChunkEmbeddings(documentId, PROFILE, [
        {
          chunkId: chunk.id,
          contentHash: chunk.contentHash,
          vector: [1, 0, 0],
        },
      ]),
    ).resolves.toBeUndefined();

    const retrieved = await vectors.findSimilarChunks({
      profile: PROFILE,
      vector: [1, 0, 0],
    });

    expect(retrieved).toHaveLength(1);
    expect(retrieved[0].chunkId).toBe(chunk.id);
    expect(retrieved[0].documentId).toBe(documentId);
    expect(retrieved[0].similarity).toBeCloseTo(1, 6);
    expect(retrieved[0].content).toContain('Synthetic passage');
  });

  it('blocks embedding storage and retrieval after source authorization is revoked', async () => {
    if (!pool) throw new Error('PostgreSQL pool is not initialized.');

    const documentId = await createSource();

    const chunk = await insertChunk(
      documentId,
      0,
      'Synthetic passage used to test source authorization revocation.',
    );

    await vectors.storeChunkEmbeddings(documentId, PROFILE, [
      {
        chunkId: chunk.id,
        contentHash: chunk.contentHash,
        vector: [1, 0, 0],
      },
    ]);

    await pool.query(
      `
        UPDATE public.source_document
        SET
          status = 'archived',
          reuse_authorized = FALSE,
          reuse_authorized_at = NULL,
          reuse_authorization_reference = NULL
        WHERE id = $1::uuid
      `,
      [documentId],
    );

    const retrieved = await vectors.findSimilarChunks({
      profile: PROFILE,
      vector: [1, 0, 0],
    });

    expect(retrieved).toEqual([]);

    await expect(
      vectors.storeChunkEmbeddings(documentId, PROFILE, [
        {
          chunkId: chunk.id,
          contentHash: chunk.contentHash,
          vector: [1, 0, 0],
        },
      ]),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('persists ingestion transactionally and assembles a grounded RAG citation', async () => {
    if (!pool) throw new Error('PostgreSQL pool is not initialized.');

    const documentId = await createSource();

    const contents = [
      'Synthetic passage one for the integration test.',
      'Synthetic passage two for the integration test.',
    ];

    const completedChunks = contents.map((content, ordinal) => ({
      ordinal,
      content,
      contentHash: hash(content),
      vector: ordinal === 0 ? [1, 0, 0] : [0, 1, 0],
    }));

    const runId = await ingestion.createRun(documentId);

    expect(runId).toBeTruthy();

    const savedCount = await ingestion.replaceChunksAndCompleteRun(
      documentId,
      runId!,
      PROFILE,
      completedChunks,
    );

    expect(savedCount).toBe(2);

    const runState = await pool.query<{
      status: string;
      extracted_chunks: number;
    }>(
      `
        SELECT status, extracted_chunks
        FROM public.ingestion_run
        WHERE id = $1::uuid
      `,
      [runId],
    );

    expect(runState.rows[0]).toMatchObject({
      status: 'succeeded',
      extracted_chunks: 2,
    });

    const storedChunks = await pool.query<{ id: string; content: string }>(
      `
        SELECT id::text AS id, content
        FROM public.document_chunk
        WHERE document_id = $1::uuid
        ORDER BY ordinal
      `,
      [documentId],
    );

    expect(storedChunks.rows).toHaveLength(2);
    expect(storedChunks.rows[0].content).toBe(contents[0]);

    const embeddingMock = {
      embedQuery: vi.fn().mockResolvedValue({
        profile: PROFILE,
        vector: [1, 0, 0],
      }),
    } as unknown as EmbeddingService;

    const llmMock = {
      generateGroundedAnswer: vi.fn().mockResolvedValue({
        decision: 'answered',
        answer: 'Synthetic answer grounded in the retrieved passage.',
        citationIds: [storedChunks.rows[0].id],
      }),
    } as unknown as LlmService;

    const configMock = {
      get: vi.fn().mockReturnValue(0.5),
    } as unknown as ConfigService;

    const rag = new RagService(embeddingMock, vectors, llmMock, configMock);

    const answer = await rag.answerQuestion('Synthetic integration question?', 'fr');

    expect(answer.status).toBe('answered');
    expect(answer.language).toBe('fr');
    expect(answer.sources).toHaveLength(1);
    expect(answer.sources[0]).toMatchObject({
      documentId,
      passageId: storedChunks.rows[0].id,
    });
    expect(Reflect.get(llmMock, 'generateGroundedAnswer')).toHaveBeenCalledOnce();
  });

  it('preserves existing chunks when a replacement ingestion fails', async () => {
    if (!pool) throw new Error('PostgreSQL pool is not initialized.');

    const documentId = await createSource();
    const originalContent = 'Previously ingested synthetic content.';
    const firstRunId = await ingestion.createRun(documentId);
    expect(firstRunId).toBeTruthy();

    await ingestion.replaceChunksAndCompleteRun(documentId, firstRunId!, PROFILE, [
      {
        ordinal: 0,
        content: originalContent,
        contentHash: hash(originalContent),
        vector: [1, 0, 0],
      },
    ]);

    const before = await pool.query(
      `SELECT id::text AS id, content, content_hash, embedding::text AS embedding
       FROM public.document_chunk WHERE document_id = $1::uuid ORDER BY ordinal`,
      [documentId],
    );

    const failedRunId = await ingestion.createRun(documentId);

    if (failedRunId === null) {
      throw new Error('Expected an ingestion run ID for an approved source.');
    }

    const invalidContent = 'Replacement text contains an unsupported null byte: \u0000';

    await expect(
      ingestion.replaceChunksAndCompleteRun(documentId, failedRunId, PROFILE, [
        {
          ordinal: 0,
          content: invalidContent,
          contentHash: hash(invalidContent),
          vector: [0, 1, 0],
        },
      ]),
    ).rejects.toThrow();

    const after = await pool.query(
      `SELECT id::text AS id, content, content_hash, embedding::text AS embedding
       FROM public.document_chunk WHERE document_id = $1::uuid ORDER BY ordinal`,
      [documentId],
    );

    expect(after.rows).toEqual(before.rows);
    await ingestion.markFailed(failedRunId, 'INTEGRATION_EXPECTED_FAILURE');
  });

  it('does not create ingestion runs for a source awaiting approval', async () => {
    if (!pool) throw new Error('PostgreSQL pool is not initialized.');

    const documentId = await createSource('pending_review');

    expect(await ingestion.findAuthorizedSource(documentId)).toBeNull();
    expect(await ingestion.createRun(documentId)).toBeNull();

    const runs = await pool.query<{ count: string }>(
      `
        SELECT count(*)::text AS count
        FROM public.ingestion_run
        WHERE document_id = $1::uuid
      `,
      [documentId],
    );

    expect(Number(runs.rows[0].count)).toBe(0);
  });

  it('rolls back database writes when a transaction fails', async () => {
    if (!pool) throw new Error('PostgreSQL pool is not initialized.');

    const documentId = randomUUID();
    documentIds.add(documentId);

    await expect(
      database.transaction(async (client) => {
        await client.query(
          `
            INSERT INTO public.source_document (
              id,
              title,
              url,
              organization,
              language,
              version
            )
            VALUES ($1::uuid, $2, $3, $4, 'fr', 'rollback-test')
          `,
          [
            documentId,
            'Synthetic transaction rollback fixture',
            `https://integration.invalid/${documentId}`,
            'DarijaConnect synthetic test fixtures',
          ],
        );

        throw new Error('integration rollback sentinel');
      }),
    ).rejects.toThrow('integration rollback sentinel');

    const result = await pool.query('SELECT id FROM public.source_document WHERE id = $1::uuid', [
      documentId,
    ]);

    expect(result.rowCount).toBe(0);
  });
});
