import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AppConfigModule } from './config/app-config.module.js';
import { THROTTLER_OPTIONS } from './config/throttling.js';
import { ChatModule } from './chat/chat.module.js';
import { HealthModule } from './health/health.module.js';

// Business modules (chat, rag, documents, ingestion, sources) are added here
// by their owners when their implementation starts.
@Module({
  imports: [AppConfigModule, ThrottlerModule.forRoot(THROTTLER_OPTIONS), HealthModule, ChatModule],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
