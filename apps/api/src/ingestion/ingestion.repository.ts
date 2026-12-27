import { ConflictException, Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import type { QueryResultRow } from 'pg';
import { DatabaseService } from '../database/database.service.js';
import type { EmbeddingProfile } from '../embeddings/embedding.types.js';

export interface AuthorizedIngestionSource {
  id: string;
  title: string;
  url: string;
  organization: string;
  language: string;
  version: string;
}

export interface CompletedIngestionChunk {
  ordinal: number;
  content: string;
  contentHash: string;
  vector: number[];
}

interface SourceRow extends QueryResultRow, AuthorizedIngestionSource {}
interface IdRow extends QueryResultRow {
  id: string;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const HASH_PATTERN = /^[a-f0-9]{64}$/;
const MAX_CHUNKS = 1000;

@Injectable()
export class IngestionRepository {
  constructor(private readonly database: DatabaseService) {}

  async findAuthorizedSource(documentId: string): Promise<AuthorizedIngestionSource | null> {
    this.assertUuid(documentId);

    const result = await this.database.query<SourceRow>(
      `
        SELECT
          id::text AS id,
          title,
          url,
          organization,
          language,
          version
        FROM public.source_document
        WHERE id = $1::uuid
          AND status = 'approved'
          AND reuse_authorized IS TRUE
        LIMIT 1
      `,
      [documentId],
    );

    return result.rows[0] ?? null;
  }

  async createRun(documentId: string): Promise<string | null> {
    this.assertUuid(documentId);

    const result = await this.database.query<IdRow>(
      `
        INSERT INTO public.ingestion_run (document_id)
        SELECT id
        FROM public.source_document
        WHERE id = $1::uuid
          AND status = 'approved'
          AND reuse_authorized IS TRUE
        RETURNING id::text AS id
      `,
      [documentId],
    );

    return result.rows[0]?.id ?? null;
  }

  async markFailed(runId: string, errorCode: string): Promise<void> {
    this.assertUuid(runId);

    await this.database.query(
      `
        UPDATE public.ingestion_run
        SET
          status = 'failed',
          finished_at = clock_timestamp(),
          error_code = $2
        WHERE id = $1::uuid
          AND status = 'running'
      `,
      [runId, errorCode],
    );
  }

  async replaceChunksAndCompleteRun(
    documentId: string,
    runId: string,
    profile: EmbeddingProfile,
    chunks: CompletedIngestionChunk[],
  ): Promise<number> {
    this.assertUuid(documentId);
    this.assertUuid(runId);
    this.assertProfile(profile);

    if (!Array.isArray(chunks) || chunks.length === 0 || chunks.length > MAX_CHUNKS) {
      throw new ConflictException('The ingestion chunk batch is invalid.');
    }

    const seenOrdinals = new Set<number>();

    const payload = chunks.map((chunk, index) => {
      if (
        !Number.isSafeInteger(chunk.ordinal) ||
        chunk.ordinal < 0 ||
        chunk.ordinal !== index ||
        seenOrdinals.has(chunk.ordinal) ||
        typeof chunk.content !== 'string' ||
        !chunk.content.trim() ||
        typeof chunk.contentHash !== 'string' ||
        !HASH_PATTERN.test(chunk.contentHash)
      ) {
        throw new ConflictException('An ingestion chunk is malformed.');
      }

      seenOrdinals.add(chunk.ordinal);

      const expectedHash = createHash('sha256').update(chunk.content, 'utf8').digest('hex');

      if (expectedHash !== chunk.contentHash) {
        throw new ConflictException('An ingestion chunk content hash does not match its content.');
      }

      this.assertVector(chunk.vector, profile.dimension);

      return {
        ordinal: chunk.ordinal,
        content: chunk.content,
        content_hash: chunk.contentHash,
        embedding_text: this.toPgVector(chunk.vector),
      };
    });

    return this.database.transaction(async (client) => {
      const source = await client.query(
        `
          SELECT id, language
          FROM public.source_document
          WHERE id = $1::uuid
            AND status = 'approved'
            AND reuse_authorized IS TRUE
          FOR UPDATE
        `,
        [documentId],
      );

      if (source.rows.length !== 1) {
        throw new ConflictException('The source is no longer approved for ingestion.');
      }

      const run = await client.query(
        `
          SELECT id
          FROM public.ingestion_run
          WHERE id = $1::uuid
            AND document_id = $2::uuid
            AND status = 'running'
          FOR UPDATE
        `,
        [runId, documentId],
      );

      if (run.rows.length !== 1) {
        throw new ConflictException('The ingestion run is no longer active.');
      }

      await client.query('DELETE FROM public.document_chunk WHERE document_id = $1::uuid', [
        documentId,
      ]);

      const inserted = await client.query<IdRow>(
        `
          INSERT INTO public.document_chunk (
            document_id,
            ordinal,
            language,
            content,
            content_hash,
            embedding,
            embedding_provider,
            embedding_model,
            embedding_dimension,
            embedding_content_hash,
            embedded_at
          )
          SELECT
            source.id,
            item.ordinal,
            source.language,
            item.content,
            item.content_hash,
            item.embedding_text::vector,
            $3,
            $4,
            $5,
            item.content_hash,
            clock_timestamp()
          FROM jsonb_to_recordset($2::jsonb) AS item(
            ordinal integer,
            content text,
            content_hash text,
            embedding_text text
          )
          INNER JOIN public.source_document AS source
            ON source.id = $1::uuid
          ORDER BY item.ordinal
          RETURNING id::text AS id
        `,
        [documentId, JSON.stringify(payload), profile.provider, profile.model, profile.dimension],
      );

      if (inserted.rows.length !== chunks.length) {
        throw new ConflictException('Not all document chunks were persisted.');
      }

      const completed = await client.query(
        `
          UPDATE public.ingestion_run
          SET
            status = 'succeeded',
            finished_at = clock_timestamp(),
            extracted_chunks = $2,
            error_code = NULL
          WHERE id = $1::uuid
            AND document_id = $3::uuid
            AND status = 'running'
          RETURNING id
        `,
        [runId, chunks.length, documentId],
      );

      if (completed.rows.length !== 1) {
        throw new ConflictException('The ingestion run could not be completed.');
      }

      return inserted.rows.length;
    });
  }

  private assertUuid(value: string): void {
    if (typeof value !== 'string' || !UUID_PATTERN.test(value)) {
      throw new ConflictException('An ingestion identifier is invalid.');
    }
  }

  private assertProfile(profile: EmbeddingProfile): void {
    if (
      !profile ||
      typeof profile.provider !== 'string' ||
      !profile.provider.trim() ||
      typeof profile.model !== 'string' ||
      !profile.model.trim() ||
      !Number.isSafeInteger(profile.dimension) ||
      profile.dimension <= 0
    ) {
      throw new ConflictException('The embedding profile is invalid.');
    }
  }

  private assertVector(vector: number[], dimension: number): void {
    if (
      !Array.isArray(vector) ||
      vector.length !== dimension ||
      !vector.every((value) => typeof value === 'number' && Number.isFinite(value)) ||
      vector.every((value) => value === 0)
    ) {
      throw new ConflictException('An ingestion embedding vector is invalid.');
    }
  }

  private toPgVector(vector: number[]): string {
    return `[${vector.map((value) => value.toString()).join(',')}]`;
  }
}
