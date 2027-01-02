import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { EmbeddingsModule } from '../embeddings/embeddings.module.js';
import { AuthorizedDocumentFetcher } from './authorized-document-fetcher.js';
import { HtmlTextExtractor } from './html-text-extractor.js';
import { IngestionRepository } from './ingestion.repository.js';
import { IngestionService } from './ingestion.service.js';
import { IdaratiApiClient } from './idarati-api.client.js';
import { IdaratiDocumentNormalizer } from './idarati-document.normalizer.js';
import { TextChunkingService } from './text-chunking.service.js';

@Module({
  imports: [ConfigModule, EmbeddingsModule],
  providers: [
    {
      provide: AuthorizedDocumentFetcher,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => new AuthorizedDocumentFetcher(config),
    },
    HtmlTextExtractor,
    TextChunkingService,
    IngestionRepository,
    IngestionService,
    IdaratiApiClient,
    IdaratiDocumentNormalizer,
  ],
  exports: [IngestionService, IdaratiApiClient, IdaratiDocumentNormalizer],
})
export class IngestionModule {}
