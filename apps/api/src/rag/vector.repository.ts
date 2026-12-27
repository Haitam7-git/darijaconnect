import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import type { QueryResultRow } from 'pg';
import { DatabaseService } from '../database/database.service.js';
import type { EmbeddedQuery, EmbeddingProfile } from '../embeddings/embedding.types.js';

export interface ChunkEmbeddingInput {
  chunkId: string;
  contentHash: string;
  vector: number[];
}

export interface RetrievedChunk {
  chunkId: string;
  documentId: string;
  sourceTitle: string;
  sourceUrl: string;
  organization: string;
  sourceVersion: string;
  chunkOrdinal: number;
  chunkLanguage: string;
  content: string;
  similarity: number;
}

interface StoreEmbeddingStatsRow extends QueryResultRow {
  inputCount: number | string;
  eligibleCount: number | string;
  updatedCount: number | string;
}

interface RetrievedChunkRow extends QueryResultRow {
  chunkId: string;
  documentId: string;
  sourceTitle: string;
  sourceUrl: string;
  organization: string;
  sourceVersion: string;
  chunkOrdinal: number;
  chunkLanguage: string;
  content: string;
  similarity: number | string;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const SHA256_PATTERN = /^[a-f0-9]{64}$/;
const DEFAULT_SEARCH_LIMIT = 5;
const MAX_SEARCH_LIMIT = 50;

@Injectable()
export class VectorRepository {
  constructor(private readonly database: DatabaseService) {}

  async storeChunkEmbeddings(
    documentId: string,
    profile: EmbeddingProfile,
    chunks: ChunkEmbeddingInput[],
  ): Promise<void> {
    this.assertUuid(documentId, 'documentId');
    this.assertProfile(profile);

    if (!Array.isArray(chunks) || chunks.length === 0) {
      throw new BadRequestException('At least one chunk embedding is required.');
    }

    const seenChunkIds = new Set<string>();

    const payload = chunks.map((chunk) => {
      if (!chunk || typeof chunk !== 'object') {
        throw new BadRequestException('A chunk embedding is malformed.');
      }

      this.assertUuid(chunk.chunkId, 'chunkId');

      const normalizedChunkId = chunk.chunkId.toLowerCase();

      if (seenChunkIds.has(normalizedChunkId)) {
        throw new BadRequestException('A chunk can appear only once in an embedding batch.');
      }

      seenChunkIds.add(normalizedChunkId);

      if (typeof chunk.contentHash !== 'string' || !SHA256_PATTERN.test(chunk.contentHash)) {
        throw new BadRequestException('A chunk content hash is invalid.');
      }

      this.assertVector(chunk.vector, profile.dimension);

      return {
        chunk_id: chunk.chunkId,
        content_hash: chunk.contentHash,
        embedding_text: this.toPgVector(chunk.vector),
      };
    });

    const result = await this.database.query<StoreEmbeddingStatsRow>(
      `
        WITH input AS MATERIALIZED (
          SELECT chunk_id, content_hash, embedding_text
          FROM jsonb_to_recordset($1::jsonb) AS item(
            chunk_id uuid,
            content_hash text,
            embedding_text text
          )
        ),
        eligible AS MATERIALIZED (
          SELECT chunk.id
          FROM input
          INNER JOIN public.document_chunk AS chunk
            ON chunk.id = input.chunk_id
           AND chunk.document_id = $2::uuid
           AND chunk.content_hash = input.content_hash
          INNER JOIN public.source_document AS source
            ON source.id = chunk.document_id
           AND source.status = 'approved'
           AND source.reuse_authorized IS TRUE
        ),
        stats AS (
          SELECT
            (SELECT count(*)::integer FROM input) AS input_count,
            (SELECT count(*)::integer FROM eligible) AS eligible_count
        ),
        updated AS (
          UPDATE public.document_chunk AS chunk
          SET
            embedding = input.embedding_text::vector,
            embedding_provider = $3,
            embedding_model = $4,
            embedding_dimension = $5,
            embedding_content_hash = input.content_hash,
            embedded_at = clock_timestamp()
          FROM input
          INNER JOIN eligible
            ON eligible.id = input.chunk_id
          CROSS JOIN stats
          WHERE chunk.id = eligible.id
            AND stats.input_count = stats.eligible_count
          RETURNING chunk.id
        )
        SELECT
          stats.input_count AS "inputCount",
          stats.eligible_count AS "eligibleCount",
          (SELECT count(*)::integer FROM updated) AS "updatedCount"
        FROM stats
      `,
      [JSON.stringify(payload), documentId, profile.provider, profile.model, profile.dimension],
    );

    const stats = result.rows[0];

    if (
      !stats ||
      Number(stats.inputCount) !== chunks.length ||
      Number(stats.eligibleCount) !== chunks.length ||
      Number(stats.updatedCount) !== chunks.length
    ) {
      throw new ConflictException(
        'One or more chunks changed or are no longer authorized for embedding storage.',
      );
    }
  }

  async findSimilarChunks(
    query: EmbeddedQuery,
    limit = DEFAULT_SEARCH_LIMIT,
  ): Promise<RetrievedChunk[]> {
    if (!query || typeof query !== 'object') {
      throw new BadRequestException('An embedded query is required.');
    }

    this.assertProfile(query.profile);
    this.assertVector(query.vector, query.profile.dimension);

    if (!Number.isInteger(limit) || limit < 1 || limit > MAX_SEARCH_LIMIT) {
      throw new BadRequestException(`Search limit must be between 1 and ${MAX_SEARCH_LIMIT}.`);
    }

    const vectorText = this.toPgVector(query.vector);

    const result = await this.database.query<RetrievedChunkRow>(
      `
        SELECT
          chunk.id::text AS "chunkId",
          source.id::text AS "documentId",
          source.title AS "sourceTitle",
          source.url AS "sourceUrl",
          source.organization AS "organization",
          source.version AS "sourceVersion",
          chunk.ordinal AS "chunkOrdinal",
          chunk.language AS "chunkLanguage",
          chunk.content AS "content",
          (
            1 - (chunk.embedding <=> $1::vector)
          )::double precision AS "similarity"
        FROM public.document_chunk AS chunk
        INNER JOIN public.source_document AS source
          ON source.id = chunk.document_id
        WHERE source.status = 'approved'
          AND source.reuse_authorized IS TRUE
          AND chunk.embedding IS NOT NULL
          AND chunk.embedding_provider = $2
          AND chunk.embedding_model = $3
          AND chunk.embedding_dimension = $4
          AND chunk.embedding_content_hash = chunk.content_hash
          AND vector_dims(chunk.embedding) = $4
        ORDER BY
          chunk.embedding <=> $1::vector ASC,
          chunk.id ASC
        LIMIT $5
      `,
      [vectorText, query.profile.provider, query.profile.model, query.profile.dimension, limit],
    );

    return result.rows.map((row) => ({
      ...row,
      similarity: Number(row.similarity),
    }));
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
      throw new BadRequestException('The embedding profile is invalid.');
    }
  }

  private assertVector(vector: number[], dimension: number): void {
    if (
      !Array.isArray(vector) ||
      vector.length !== dimension ||
      !vector.every((value) => typeof value === 'number' && Number.isFinite(value))
    ) {
      throw new BadRequestException(
        'The vector is invalid or does not match the embedding dimension.',
      );
    }
  }

  private assertUuid(value: string, field: string): void {
    if (typeof value !== 'string' || !UUID_PATTERN.test(value)) {
      throw new BadRequestException(`${field} must be a valid UUID.`);
    }
  }

  private toPgVector(vector: number[]): string {
    return `[${vector.map((value) => value.toString()).join(',')}]`;
  }
}
