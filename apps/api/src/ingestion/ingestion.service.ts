import {
  BadGatewayException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import { EmbeddingService } from '../embeddings/embedding.service.js';
import type { EmbeddingProfile } from '../embeddings/embedding.types.js';
import {
  AuthorizedDocumentFetcher,
  IngestionConfigurationError,
  IngestionFetchError,
} from './authorized-document-fetcher.js';
import { HtmlTextExtractor } from './html-text-extractor.js';
import { IngestionRepository } from './ingestion.repository.js';
import { TextChunkingService } from './text-chunking.service.js';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface IngestionResult {
  runId: string;
  documentId: string;
  chunkCount: number;
  embeddingProfile: EmbeddingProfile;
}

@Injectable()
export class IngestionService {
  private readonly logger = new Logger(IngestionService.name);

  constructor(
    private readonly repository: IngestionRepository,
    private readonly fetcher: AuthorizedDocumentFetcher,
    private readonly extractor: HtmlTextExtractor,
    private readonly chunker: TextChunkingService,
    private readonly embeddings: EmbeddingService,
  ) {}

  async ingestAuthorizedDocument(documentId: string): Promise<IngestionResult> {
    if (typeof documentId !== 'string' || !UUID_PATTERN.test(documentId)) {
      throw new NotFoundException('Source not found.');
    }

    const source = await this.repository.findAuthorizedSource(documentId);

    if (!source) {
      throw new NotFoundException('Source not found.');
    }

    const runId = await this.repository.createRun(documentId);

    if (!runId) {
      throw new NotFoundException('Source not found.');
    }

    try {
      const fetched = await this.fetcher.fetchDocument(source.url);
      const text = this.extractor.extract(fetched.body, fetched.contentType, fetched.charset);

      const contents = this.chunker.chunk(text);
      const embedded = await this.embeddings.embedDocuments(contents);

      if (embedded.vectors.length !== contents.length) {
        throw new BadGatewayException('The embedding provider returned an incomplete result.');
      }

      const chunks = contents.map((content, ordinal) => {
        const vector = embedded.vectors[ordinal];

        if (!vector) {
          throw new BadGatewayException('The embedding provider returned an incomplete result.');
        }

        const contentHash = createHash('sha256').update(content, 'utf8').digest('hex');

        return {
          ordinal,
          content,
          contentHash,
          vector,
        };
      });

      const chunkCount = await this.repository.replaceChunksAndCompleteRun(
        documentId,
        runId,
        embedded.profile,
        chunks,
      );

      return {
        runId,
        documentId,
        chunkCount,
        embeddingProfile: embedded.profile,
      };
    } catch (error: unknown) {
      try {
        await this.repository.markFailed(runId, this.getSafeErrorCode(error));
      } catch {
        this.logger.error('Failed to record the ingestion run failure.');
      }

      throw error;
    }
  }

  private getSafeErrorCode(error: unknown): string {
    if (error instanceof IngestionFetchError) {
      return error.code;
    }

    if (error instanceof IngestionConfigurationError) {
      return error.code;
    }

    if (error instanceof ServiceUnavailableException) {
      return 'EMBEDDING_PROVIDER_UNAVAILABLE';
    }

    if (error instanceof BadGatewayException) {
      return 'EMBEDDING_PROVIDER_FAILED';
    }

    return 'INGESTION_FAILED';
  }
}
