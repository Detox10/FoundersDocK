import { ArgumentsHost, BadRequestException, HttpStatus } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { ApiExceptionFilter } from './api-exception.filter';

function createMockHost(requestId?: string) {
  const json = vi.fn();
  const status = vi.fn(() => ({ json }));
  const host = {
    switchToHttp: () => ({
      getRequest: () => ({
        headers: requestId ? { 'x-request-id': requestId } : {},
      }),
      getResponse: () => ({ status }),
    }),
  } as unknown as ArgumentsHost;

  return { host, status, json };
}

describe('ApiExceptionFilter', () => {
  const filter = new ApiExceptionFilter();

  it('formats HttpException using ApiErrorEnvelope and preserves x-request-id', () => {
    const { host, status, json } = createMockHost('req-123');
    filter.catch(
      new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'Invalid payload',
        details: [{ field: 'title', message: 'Required' }],
      }),
      host,
    );

    expect(status).toHaveBeenCalledWith(HttpStatus.BAD_REQUEST);
    expect(json).toHaveBeenCalledWith({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid payload',
        requestId: 'req-123',
        details: [{ field: 'title', message: 'Required' }],
      },
    });
  });

  it('masks unexpected errors without leaking stack traces', () => {
    const { host, status, json } = createMockHost();
    filter.catch(new Error('SELECT * FROM secret_table failed'), host);

    expect(status).toHaveBeenCalledWith(HttpStatus.INTERNAL_SERVER_ERROR);
    const payload = json.mock.calls[0]?.[0];
    expect(payload.error.code).toBe('INTERNAL_SERVER_ERROR');
    expect(payload.error.message).toBe('An unexpected error occurred.');
    expect(payload.error.details).toEqual([]);
    expect(payload.error.requestId).toBeTruthy();
    expect(JSON.stringify(payload)).not.toContain('secret_table');
  });
});
