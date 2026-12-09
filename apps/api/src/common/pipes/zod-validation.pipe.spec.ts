import { BadRequestException } from '@nestjs/common';
import { paginationQuerySchema } from '@innovanta/validators';
import { describe, expect, it } from 'vitest';
import { ZodValidationPipe } from './zod-validation.pipe';

describe('ZodValidationPipe', () => {
  const pipe = new ZodValidationPipe(paginationQuerySchema);

  it('parses valid pagination query parameters with defaults', () => {
    expect(pipe.transform({})).toEqual({ page: 1, limit: 20 });
    expect(pipe.transform({ page: '2', limit: '50' })).toEqual({ page: 2, limit: 50 });
  });

  it('throws BadRequestException with VALIDATION_ERROR details on invalid input', () => {
    try {
      pipe.transform({ page: '0', limit: '500' });
      expect.fail('Expected BadRequestException');
    } catch (error) {
      expect(error).toBeInstanceOf(BadRequestException);
      const response = (error as BadRequestException).getResponse() as {
        code: string;
        message: string;
        details: Array<{ field?: string; message: string }>;
      };
      expect(response.code).toBe('VALIDATION_ERROR');
      expect(response.details.length).toBeGreaterThanOrEqual(1);
    }
  });

  it('SEC-14: caps paginationQuerySchema limit strictly at <= 50', () => {
    expect(() => pipe.transform({ page: '1', limit: '51' })).toThrow(BadRequestException);
    expect(pipe.transform({ page: '1', limit: '50' })).toEqual({ page: 1, limit: 50 });
  });
});
