import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

export const REQUEST_ID_HEADER = 'x-request-id';

// Accept only simple, bounded identifiers coming from clients (avoid log injection).
const SAFE_REQUEST_ID = /^[A-Za-z0-9._-]{8,128}$/;

export type RequestWithId = Request & { id: string };

/** Attaches a correlation ID to every request and echoes it in the response headers. */
export function requestIdMiddleware(req: Request, res: Response, next: NextFunction): void {
  const incoming = req.header(REQUEST_ID_HEADER);
  const requestId = incoming && SAFE_REQUEST_ID.test(incoming) ? incoming : randomUUID();

  (req as RequestWithId).id = requestId;
  res.setHeader(REQUEST_ID_HEADER, requestId);
  next();
}
