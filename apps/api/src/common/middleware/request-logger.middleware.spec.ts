import { EventEmitter } from 'node:events';
import { Logger } from '@nestjs/common';
import type { Response } from 'express';
import { requestLoggerMiddleware } from './request-logger.middleware.js';
import type { RequestWithId } from './request-id.middleware.js';

describe('requestLoggerMiddleware', () => {
  it('logs method, path, status, latency and request id, but never the query string', () => {
    const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const req = {
      id: 'req-12345678',
      method: 'POST',
      originalUrl: '/api/v1/chat/query?question=secret-text',
    } as unknown as RequestWithId;
    const res = Object.assign(new EventEmitter(), { statusCode: 200 }) as unknown as Response;
    const next = vi.fn();

    requestLoggerMiddleware(req, res, next);
    res.emit('finish');

    expect(next).toHaveBeenCalledOnce();
    const message = String(log.mock.calls[0]![0]);
    expect(message).toMatch(/^\[req-12345678\] POST \/api\/v1\/chat\/query 200 \d+\.\dms$/);
    expect(message).not.toContain('secret-text');
    log.mockRestore();
  });
});
