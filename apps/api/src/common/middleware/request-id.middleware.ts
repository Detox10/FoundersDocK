import { Injectable, NestMiddleware } from '@nestjs/common';
import { randomUUID } from 'node:crypto';

export interface RequestWithId {
  headers?: Record<string, string | string[] | undefined>;
  requestId?: string;
}

export interface ResponseWithHeader {
  setHeader(name: string, value: string): void;
}

/**
 * Assigns and propagates X-Request-Id on every incoming request and response.
 */
@Injectable()
export class RequestIdMiddleware implements NestMiddleware {
  use(req: RequestWithId, res: ResponseWithHeader, next: () => void): void {
    const incoming = req.headers?.['x-request-id'];
    const requestId =
      typeof incoming === 'string' && incoming.trim().length > 0 && incoming.trim().length <= 128
        ? incoming.trim()
        : randomUUID();

    req.requestId = requestId;
    res.setHeader('X-Request-Id', requestId);
    next();
  }
}
