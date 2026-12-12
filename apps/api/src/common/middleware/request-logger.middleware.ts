import { Logger } from '@nestjs/common';
import type { NextFunction, Response } from 'express';
import type { RequestWithId } from './request-id.middleware.js';

const logger = new Logger('HTTP');

/**
 * Minimal access log required by the L2 design (section 3.4): method, path, status, latency and
 * correlation ID. It never logs the query string, headers or body, so no conversation text and no
 * personal identifier can end up in the logs.
 */
export function requestLoggerMiddleware(
  req: RequestWithId,
  res: Response,
  next: NextFunction,
): void {
  const startedAt = process.hrtime.bigint();

  res.on('finish', () => {
    const latencyMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
    const path = req.originalUrl.split('?')[0];
    logger.log(`[${req.id}] ${req.method} ${path} ${res.statusCode} ${latencyMs.toFixed(1)}ms`);
  });

  next();
}
