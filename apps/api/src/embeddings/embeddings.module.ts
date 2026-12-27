import { Module, ServiceUnavailableException } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { CohereEmbeddingProvider } from './cohere-embedding.provider.js';
import { EMBEDDING_PROVIDER } from './embedding.constants.js';
import { EmbeddingService } from './embedding.service.js';
import type { EmbeddingInputType, EmbeddingProfile, EmbeddingProvider } from './embedding.types.js';

class UnconfiguredEmbeddingProvider implements EmbeddingProvider {
  getProfile(): EmbeddingProfile {
    throw new ServiceUnavailableException(
      'No embedding provider is configured. Configure EMBEDDING_PROVIDER before using RAG.',
    );
  }

  async embed(_texts: string[], _inputType: EmbeddingInputType): Promise<number[][]> {
    this.getProfile();
    return [];
  }
}

@Module({
  imports: [ConfigModule],
  providers: [
    {
      provide: EMBEDDING_PROVIDER,
      inject: [ConfigService],
      useFactory: (config: ConfigService): EmbeddingProvider => {
        const provider = config.get<string>('EMBEDDING_PROVIDER')?.trim().toLowerCase();

        if (!provider) {
          return new UnconfiguredEmbeddingProvider();
        }

        if (provider !== 'cohere') {
          throw new Error(
            `Unsupported EMBEDDING_PROVIDER "${provider}". Supported provider: cohere.`,
          );
        }

        return new CohereEmbeddingProvider({
          apiKey: config.get<string>('EMBEDDING_API_KEY'),
          model: config.get<string>('EMBEDDING_MODEL'),
          dimension: config.get<number>('EMBEDDING_DIMENSION'),
          timeoutMs: config.get<number>('EMBEDDING_TIMEOUT_MS', 30000),
        });
      },
    },
    EmbeddingService,
  ],
  exports: [EmbeddingService],
})
export class EmbeddingsModule {}
