import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AppConfigModule } from './config/app-config.module.js';
import { ChatModule } from './chat/chat.module.js';
import { THROTTLER_OPTIONS } from './config/throttling.js';
import { DatabaseModule } from './database/database.module.js';
import { DocumentsModule } from './documents/documents.module.js';
import { HealthModule } from './health/health.module.js';
import { RagModule } from './rag/rag.module.js';
import { IngestionModule } from './ingestion/ingestion.module.js';

@Module({
  imports: [
    AppConfigModule,
    DatabaseModule,
    DocumentsModule,
    ChatModule,
    RagModule,
    IngestionModule,
    ThrottlerModule.forRoot(THROTTLER_OPTIONS),
    HealthModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
