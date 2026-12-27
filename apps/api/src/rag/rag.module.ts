import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { EmbeddingsModule } from '../embeddings/embeddings.module.js';
import { LlmModule } from '../llm/llm.module.js';
import { RagService } from './rag.service.js';
import { VectorRepository } from './vector.repository.js';
import { RAG_PROVIDERS_CONFIGURED } from './rag.constants.js';

@Module({
  imports: [ConfigModule, EmbeddingsModule, LlmModule],
  providers: [
    {
      provide: RAG_PROVIDERS_CONFIGURED,
      inject: [ConfigService],
      useFactory: (config: ConfigService): boolean => {
        const embeddingProvider = config
          .get<string>('EMBEDDING_PROVIDER')
          ?.trim()
          .toLowerCase();
        const embeddingApiKey = config.get<string>('EMBEDDING_API_KEY')?.trim();
        const embeddingModel = config.get<string>('EMBEDDING_MODEL')?.trim();
        const embeddingDimension = config.get<number>('EMBEDDING_DIMENSION');

        const llmProvider = config.get<string>('LLM_PROVIDER')?.trim().toLowerCase();
        const llmBaseUrl = config.get<string>('LLM_BASE_URL')?.trim();
        const llmModel = config.get<string>('LLM_MODEL')?.trim();

        // LLM_API_KEY is optional for trusted local OpenAI-compatible endpoints.
        return (
          embeddingProvider === 'cohere' &&
          Boolean(embeddingApiKey) &&
          Boolean(embeddingModel) &&
          Number.isSafeInteger(embeddingDimension) &&
          Number(embeddingDimension) > 0 &&
          llmProvider === 'openai-compatible' &&
          Boolean(llmBaseUrl) &&
          Boolean(llmModel)
        );
      },
    },
    VectorRepository,
    RagService,
  ],
  exports: [VectorRepository, RagService, RAG_PROVIDERS_CONFIGURED],
})
export class RagModule {}
