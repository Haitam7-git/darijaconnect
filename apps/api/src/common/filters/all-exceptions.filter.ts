import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';
import type { RequestWithId } from '../middleware/request-id.middleware.js';

/** Error contract from the L2 design (section 5.5): every error answers with code, message, requestId. */
export interface ErrorResponseBody {
  requestId: string | undefined;
  code: string;
  message: string;
}

/** HTTP status -> stable machine-readable code (e.g. 404 -> NOT_FOUND). */
function codeFromStatus(status: number): string {
  return HttpStatus[status] ?? 'ERROR';
}

/**
 * Single place that shapes every error returned by the API.
 * Unexpected (5xx) errors are logged with their stack but never leaked to the client.
 * Domain-specific codes (e.g. INVALID_QUESTION) can be raised later with
 * `new HttpException({ code: 'INVALID_QUESTION', message: '...' }, 400)`.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const request = ctx.getRequest<RequestWithId>();
    const response = ctx.getResponse<Response>();

    const isHttp = exception instanceof HttpException;
    const status = isHttp ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;

    let code = codeFromStatus(status);
    let message = 'Internal server error';

    if (isHttp) {
      const payload = exception.getResponse();
      message = exception.message;
      if (typeof payload === 'string') {
        message = payload;
      } else if (typeof payload === 'object' && payload !== null) {
        const { code: payloadCode, message: payloadMessage } = payload as {
          code?: unknown;
          message?: unknown;
        };
        if (typeof payloadCode === 'string') code = payloadCode;
        if (Array.isArray(payloadMessage)) message = payloadMessage.join('; ');
        else if (typeof payloadMessage === 'string') message = payloadMessage;
      }
    }

    if (status >= HttpStatus.INTERNAL_SERVER_ERROR) {
      this.logger.error(
        `[${request.id}] ${request.method} ${request.originalUrl} -> ${status}`,
        exception instanceof Error ? exception.stack : String(exception),
      );
    }

    const body: ErrorResponseBody = { requestId: request.id, code, message };
    response.status(status).json(body);
  }
}
