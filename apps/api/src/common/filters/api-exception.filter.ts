import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { ApiErrorDetail, ApiErrorEnvelope } from '@innovanta/types';

interface HttpRequestLike {
  headers?: Record<string, string | string[] | undefined>;
  requestId?: string;
}

interface HttpResponseLike {
  status(code: number): HttpResponseLike;
  json(body: ApiErrorEnvelope): void;
}

/**
 * Formats all unhandled and HTTP exceptions into the standard ApiErrorEnvelope
 * without exposing stack traces or internal database details.
 */
@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const request = ctx.getRequest<HttpRequestLike>();
    const response = ctx.getResponse<HttpResponseLike>();

    const headerRequestId = request?.headers?.['x-request-id'];
    const requestId =
      request?.requestId ??
      (typeof headerRequestId === 'string' && headerRequestId.trim().length > 0
        ? headerRequestId.trim()
        : randomUUID());

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const rawResponse = exception.getResponse();
      const normalized = this.normalizeHttpException(status, rawResponse);

      response.status(status).json({
        error: {
          code: normalized.code,
          message: normalized.message,
          requestId,
          details: normalized.details,
        },
      });
      return;
    }

    if (
      typeof exception === 'object' &&
      exception !== null &&
      (((exception as { status?: unknown }).status === 413) ||
        ((exception as { type?: unknown }).type === 'entity.too.large'))
    ) {
      response.status(HttpStatus.PAYLOAD_TOO_LARGE).json({
        error: {
          code: 'PAYLOAD_TOO_LARGE',
          message: 'Request payload exceeds the maximum allowed size.',
          requestId,
          details: [],
        },
      });
      return;
    }

      response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'An unexpected error occurred.',
        requestId,
        details: [],
      },
    });
  }

  private normalizeHttpException(
    status: number,
    rawResponse: string | object,
  ): { code: string; message: string; details: ApiErrorDetail[] } {
    if (typeof rawResponse === 'string') {
      return {
        code: `HTTP_${status}`,
        message: rawResponse,
        details: [],
      };
    }

    const record = rawResponse as {
      code?: unknown;
      message?: unknown;
      details?: unknown;
    };

    const message = Array.isArray(record.message)
      ? record.message.join('; ')
      : typeof record.message === 'string'
        ? record.message
        : `Request failed with status ${status}`;

    const code =
      typeof record.code === 'string' && record.code.length > 0
        ? record.code
        : `HTTP_${status}`;

    const details = Array.isArray(record.details)
      ? (record.details as ApiErrorDetail[])
      : [];

    return { code, message, details };
  }
}
