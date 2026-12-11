import { join } from 'node:path';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { validateEnv } from './env.validation.js';

// The single `.env` lives at the repository root (shared with Docker Compose).
// This file is at apps/api/{src|dist}/config, so the root is four levels up.
const ROOT_ENV_FILE = join(import.meta.dirname, '..', '..', '..', '..', '.env');

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: [ROOT_ENV_FILE],
      validate: validateEnv,
      cache: true,
    }),
  ],
})
export class AppConfigModule {}
