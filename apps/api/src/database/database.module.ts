import { Global, Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Pool, type PoolConfig } from 'pg';
import { DATABASE_POOL } from './database.constants.js';
import { DatabaseService } from './database.service.js';

@Global()
@Module({
  providers: [
    {
      provide: DATABASE_POOL,
      inject: [ConfigService],
      useFactory: (config: ConfigService): Pool => {
        const databaseUrl = config.get<string>('DATABASE_URL')?.trim();

        const connectionOptions: PoolConfig = databaseUrl
          ? { connectionString: databaseUrl }
          : {
              host: config.get<string>('POSTGRES_HOST', 'localhost'),
              port: config.get<number>('POSTGRES_PORT', 5432),
              database: config.get<string>('POSTGRES_DB', 'darijaconnect'),
              user: config.get<string>('POSTGRES_USER', 'darija_user'),
              password: config.get<string>('POSTGRES_PASSWORD'),
            };

        const pool = new Pool({
          ...connectionOptions,
          max: 10,
          connectionTimeoutMillis: 5000,
          idleTimeoutMillis: 30000,
          application_name: 'darijaconnect-api',
        });

        const logger = new Logger('DatabasePool');

        pool.on('error', (error) => {
          const code =
            'code' in error && typeof error.code === 'string'
              ? error.code
              : 'unknown';

          logger.error(`Unexpected PostgreSQL pool error (code: ${code})`);
        });

        return pool;
      },
    },
    DatabaseService,
  ],
  exports: [DatabaseService],
})
export class DatabaseModule {}