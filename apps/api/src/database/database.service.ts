import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
} from '@nestjs/common';
import {
  type Pool,
  type PoolClient,
  type QueryConfigValues,
  type QueryResult,
  type QueryResultRow,
} from 'pg';
import { DATABASE_POOL } from './database.constants.js';

@Injectable()
export class DatabaseService implements OnModuleDestroy {
  private readonly logger = new Logger(DatabaseService.name);

  constructor(
    @Inject(DATABASE_POOL)
    private readonly pool: Pool,
  ) {}

  query<R extends QueryResultRow = QueryResultRow>(
    text: string,
    values?: QueryConfigValues<unknown[]>,
  ): Promise<QueryResult<R>> {
    return this.pool.query<R, unknown[]>(text, values);
  }

  async transaction<T>(
    callback: (client: PoolClient) => Promise<T>,
  ): Promise<T> {
    const client = await this.pool.connect();
    let transactionStarted = false;
    let releaseError: Error | undefined;

    try {
      await client.query('BEGIN');
      transactionStarted = true;

      const result = await callback(client);

      await client.query('COMMIT');
      transactionStarted = false;

      return result;
    } catch (error: unknown) {
      if (transactionStarted) {
        try {
          await client.query('ROLLBACK');
        } catch (rollbackError: unknown) {
          releaseError =
            rollbackError instanceof Error
              ? rollbackError
              : new Error('PostgreSQL rollback failed');

          this.logger.error(
            'PostgreSQL rollback failed; discarding the client connection.',
          );
        }
      }

      throw error;
    } finally {
      client.release(releaseError);
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.pool.end();
  }
}