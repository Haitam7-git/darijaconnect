import { EventEmitter } from 'node:events';
import { Logger } from '@nestjs/common';
import type { Response } from 'express';
import type { RequestWithId } from './request-id.middleware.js';
import { requestLoggerMiddleware } from './request-logger.middleware.js';

function run(request: Record<string, unknown>, statusCode = 200): string {
  const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
  const res = Object.assign(new EventEmitter(), { statusCode }) as unknown as Response;
  const next = vi.fn();

  requestLoggerMiddleware(
    { id: 'req-12345678', method: 'GET', baseUrl: '', ...request } as unknown as RequestWithId,
    res,
    next,
  );
  res.emit('finish');

  expect(next).toHaveBeenCalledOnce();
  const message = String(log.mock.calls[0]![0]);
  log.mockRestore();
  return message;
}

describe('requestLoggerMiddleware', () => {
  it('logs the route pattern, status, latency and request id', () => {
    const message = run({ originalUrl: '/api/v1/health', route: { path: '/api/v1/health' } });

    expect(message).toMatch(/^\[req-12345678\] GET \/api\/v1\/health 200 \d+\.\dms$/);
  });

  it('never logs path segments or the query string of a matched route', () => {
    const message = run({
      originalUrl: '/api/v1/sources/0b0e8f3a-7c1d-4f7e-9d0e-secret-id?question=secret-text',
      route: { path: '/api/v1/sources/:id' },
    });

    expect(message).toContain('GET /api/v1/sources/:id 200');
    expect(message).not.toContain('secret-id');
    expect(message).not.toContain('secret-text');
  });

  it("reports Nest's catch-all 404 route (wildcard pattern) as unmatched", () => {
    const message = run(
      { originalUrl: '/api/v1/anything/AB123456', route: { path: '/api/v1*path' } },
      404,
    );

    expect(message).toMatch(/^\[req-12345678\] GET \(unmatched\) 404 /);
    expect(message).not.toContain('AB123456');
  });

  it('logs a constant for requests that match no route, whatever their path contains', () => {
    const message = run({ originalUrl: '/api/v1/chat/AB123456-personal-data' }, 404);

    expect(message).toMatch(/^\[req-12345678\] GET \(unmatched\) 404 \d+\.\dms$/);
    expect(message).not.toContain('AB123456');
  });
});
