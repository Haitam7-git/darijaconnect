import { Logger } from '@nestjs/common';
import type { NextFunction, Response } from 'express';
import type { RequestWithId } from './request-id.middleware.js';

const logger = new Logger('HTTP');

/** Logged instead of the real path when no route matched (404, body too large, ...). */
export const UNMATCHED_ROUTE = '(unmatched)';

/**
 * Route pattern handled by the request (e.g. `/api/v1/sources/:id`), never the concrete URL.
 * Express only knows the pattern once a route has matched. Nest answers unknown URLs through a
 * catch-all route (`/api/v1*path`); wildcard patterns are reported as unmatched so that the log
 * stays explicit.
 */
function routePattern(req: RequestWithId): string {
  const pattern: unknown = req.route?.path;
  if (typeof pattern !== 'string' || pattern.includes('*')) return UNMATCHED_ROUTE;
  return `${req.baseUrl}${pattern}`;
}

/**
 * Minimal access log required by the L2 design (section 3.4): method, route, status, latency and
 * correlation ID.
 *
 * Privacy: the log contains the route PATTERN, not the requested URL. Identifiers and any text
 * typed into a URL (path segments, query string) therefore never reach the logs, and requests
 * that match no route are logged as "(unmatched)" because their path is entirely client-controlled.
 * Headers and body are never logged either.
 */
export function requestLoggerMiddleware(
  req: RequestWithId,
  res: Response,
  next: NextFunction,
): void {
  const startedAt = process.hrtime.bigint();

  res.on('finish', () => {
    const latencyMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
    logger.log(
      `[${req.id}] ${req.method} ${routePattern(req)} ${res.statusCode} ${latencyMs.toFixed(1)}ms`,
    );
  });

  next();
}
