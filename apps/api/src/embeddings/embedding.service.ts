import { BadGatewayException, BadRequestException, Inject, Injectable } from '@nestjs/common';
import { EMBEDDING_PROVIDER } from './embedding.constants.js';
import type {
  EmbeddedQuery,
  EmbeddingBatch,
  EmbeddingInputType,
  EmbeddingProvider,
} from './embedding.types.js';

const MAX_BATCH_SIZE = 96;

@Injectable()
export class EmbeddingService {
  constructor(
    @Inject(EMBEDDING_PROVIDER)
    private readonly provider: EmbeddingProvider,
  ) {}

  async embedDocuments(texts: string[]): Promise<EmbeddingBatch> {
    return this.embedMany(texts, 'search_document');
  }

  async embedQuery(text: string): Promise<EmbeddedQuery> {
    const result = await this.embedMany([text], 'search_query');
    const vector = result.vectors[0];

    if (!vector) {
      throw new BadGatewayException('The embedding provider returned no query vector.');
    }

    return {
      profile: result.profile,
      vector,
    };
  }

  private async embedMany(texts: string[], inputType: EmbeddingInputType): Promise<EmbeddingBatch> {
    if (!Array.isArray(texts) || texts.length === 0) {
      throw new BadRequestException('At least one text is required.');
    }

    if (texts.some((text) => typeof text !== 'string' || !text.trim())) {
      throw new BadRequestException('Embedding inputs cannot contain empty texts.');
    }

    const profile = this.provider.getProfile();
    const vectors: number[][] = [];

    for (let offset = 0; offset < texts.length; offset += MAX_BATCH_SIZE) {
      const batch = texts.slice(offset, offset + MAX_BATCH_SIZE);
      const batchVectors = await this.provider.embed(batch, inputType);

      if (batchVectors.length !== batch.length) {
        throw new BadGatewayException(
          'The embedding provider returned an unexpected number of vectors.',
        );
      }

      for (const vector of batchVectors) {
        if (
          !Array.isArray(vector) ||
          vector.length !== profile.dimension ||
          !vector.every((value) => typeof value === 'number' && Number.isFinite(value))
        ) {
          throw new BadGatewayException('The embedding provider returned a malformed vector.');
        }

        vectors.push(vector);
      }
    }

    return { profile, vectors };
  }
}
