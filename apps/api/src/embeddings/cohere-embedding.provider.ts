import {
  BadGatewayException,
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { EmbeddingInputType, EmbeddingProfile, EmbeddingProvider } from './embedding.types.js';

export interface CohereEmbeddingConfig {
  apiKey?: string;
  model?: string;
  dimension?: number;
  timeoutMs?: number;
}

interface CohereEmbedResponse {
  embeddings?: {
    float?: unknown;
  };
}

const COHERE_EMBED_URL = 'https://api.cohere.com/v2/embed';
const MAX_TEXTS_PER_REQUEST = 96;

export class CohereEmbeddingProvider implements EmbeddingProvider {
  constructor(private readonly config: CohereEmbeddingConfig) {}

  getProfile(): EmbeddingProfile {
    const apiKey = this.config.apiKey?.trim();
    const model = this.config.model?.trim();
    const dimension = this.config.dimension;

    if (!apiKey || !model || !Number.isInteger(dimension) || !dimension || dimension < 1) {
      throw new ServiceUnavailableException(
        'Cohere embeddings are not configured. Set EMBEDDING_API_KEY, EMBEDDING_MODEL and EMBEDDING_DIMENSION.',
      );
    }

    if (model === 'embed-multilingual-v3.0' && dimension !== 1024) {
      throw new ServiceUnavailableException('embed-multilingual-v3.0 requires 1024 dimensions.');
    }

    if (model === 'embed-multilingual-light-v3.0' && dimension !== 384) {
      throw new ServiceUnavailableException(
        'embed-multilingual-light-v3.0 requires 384 dimensions.',
      );
    }

    if (model.startsWith('embed-v4.0') && ![256, 512, 1024, 1536].includes(dimension)) {
      throw new ServiceUnavailableException(
        'Unsupported output dimension for the selected Cohere v4 model.',
      );
    }

    if (model.startsWith('embed-v5.0') && ![256, 512, 768, 1024, 1536, 2048].includes(dimension)) {
      throw new ServiceUnavailableException(
        'Unsupported output dimension for the selected Cohere v5 model.',
      );
    }

    return {
      provider: 'cohere',
      model,
      dimension,
    };
  }

  async embed(texts: string[], inputType: EmbeddingInputType): Promise<number[][]> {
    if (!Array.isArray(texts) || texts.length === 0) {
      throw new BadRequestException('At least one text is required.');
    }

    if (texts.length > MAX_TEXTS_PER_REQUEST) {
      throw new BadRequestException(
        `Cohere accepts at most ${MAX_TEXTS_PER_REQUEST} texts per request.`,
      );
    }

    if (texts.some((text) => typeof text !== 'string' || !text.trim())) {
      throw new BadRequestException('Embedding inputs cannot contain empty texts.');
    }

    const profile = this.getProfile();
    const timeoutMs = this.config.timeoutMs ?? 30000;

    const payload: Record<string, unknown> = {
      model: profile.model,
      texts,
      input_type: inputType,
      embedding_types: ['float'],
    };

    // output_dimension is available for Cohere Embed v4 and newer.
    if (/^embed-v[45]\./.test(profile.model)) {
      payload.output_dimension = profile.dimension;
    }

    let response: Response;

    try {
      response = await fetch(COHERE_EMBED_URL, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.config.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (error: unknown) {
      const timedOut = error instanceof Error && error.name === 'TimeoutError';

      throw new ServiceUnavailableException(
        timedOut
          ? 'The embedding provider request timed out.'
          : 'The embedding provider is currently unavailable.',
      );
    }

    if (!response.ok) {
      throw new BadGatewayException(
        `Cohere embedding request failed with HTTP ${response.status}.`,
      );
    }

    let body: CohereEmbedResponse;

    try {
      body = (await response.json()) as CohereEmbedResponse;
    } catch {
      throw new BadGatewayException('Cohere returned an invalid JSON response.');
    }

    const rawVectors = body.embeddings?.float;

    if (!Array.isArray(rawVectors) || rawVectors.length !== texts.length) {
      throw new BadGatewayException('Cohere returned an unexpected number of embeddings.');
    }

    const vectors: number[][] = [];

    for (const rawVector of rawVectors) {
      if (!Array.isArray(rawVector) || rawVector.length !== profile.dimension) {
        throw new BadGatewayException('Cohere returned an embedding with an unexpected dimension.');
      }

      if (
        !rawVector.every(
          (value): value is number => typeof value === 'number' && Number.isFinite(value),
        )
      ) {
        throw new BadGatewayException(
          'Cohere returned an embedding containing invalid numeric values.',
        );
      }

      vectors.push(rawVector);
    }

    return vectors;
  }
}
