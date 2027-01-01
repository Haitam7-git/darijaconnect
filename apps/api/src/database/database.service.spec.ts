import { type Pool } from 'pg';
import { DatabaseService } from './database.service.js';

function createSubject() {
  const clientQuery = vi.fn().mockResolvedValue({ rows: [] });
  const clientRelease = vi.fn();
  const poolQuery = vi.fn().mockResolvedValue({ rows: [], rowCount: 0 });
  const poolConnect = vi.fn();
  const poolEnd = vi.fn().mockResolvedValue(undefined);

  const client = {
    query: clientQuery,
    release: clientRelease,
  };

  poolConnect.mockResolvedValue(client);

  const pool = {
    query: poolQuery,
    connect: poolConnect,
    end: poolEnd,
  } as unknown as Pool;

  return {
    service: new DatabaseService(pool),
    clientQuery,
    clientRelease,
    poolQuery,
    poolEnd,
  };
}

describe('DatabaseService', () => {
  it('forwards parameterized queries to the pool', async () => {
    const { service, poolQuery } = createSubject();

    await service.query('SELECT $1::integer', [42]);

    expect(poolQuery).toHaveBeenCalledWith('SELECT $1::integer', [42]);
  });

  it('commits a successful transaction and releases the client', async () => {
    const { service, clientQuery, clientRelease } = createSubject();

    const result = await service.transaction(async () => 'success');

    expect(result).toBe('success');
    expect(clientQuery).toHaveBeenNthCalledWith(1, 'BEGIN');
    expect(clientQuery).toHaveBeenNthCalledWith(2, 'COMMIT');
    expect(clientRelease).toHaveBeenCalledWith(undefined);
  });

  it('rolls back a failed transaction and preserves the original error', async () => {
    const { service, clientQuery, clientRelease } = createSubject();
    const failure = new Error('transaction failed');

    await expect(
      service.transaction(async () => {
        throw failure;
      }),
    ).rejects.toBe(failure);

    expect(clientQuery).toHaveBeenNthCalledWith(1, 'BEGIN');
    expect(clientQuery).toHaveBeenNthCalledWith(2, 'ROLLBACK');
    expect(clientRelease).toHaveBeenCalledWith(undefined);
  });

  it('discards the client when rollback fails', async () => {
    const { service, clientQuery, clientRelease } = createSubject();
    const originalError = new Error('transaction failed');
    const rollbackError = new Error('rollback failed');

    clientQuery.mockImplementation(async (command: string) => {
      if (command === 'ROLLBACK') {
        throw rollbackError;
      }

      return { rows: [] };
    });

    await expect(
      service.transaction(async () => {
        throw originalError;
      }),
    ).rejects.toBe(originalError);

    expect(clientRelease).toHaveBeenCalledWith(rollbackError);
  });

  it('closes the pool when the module is destroyed', async () => {
    const { service, poolEnd } = createSubject();

    await service.onModuleDestroy();

    expect(poolEnd).toHaveBeenCalledOnce();
  });
});