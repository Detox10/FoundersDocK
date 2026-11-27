import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';
import type { ApiErrorDetail } from '@innovanta/types';

export interface SafeParseSchema<T> {
  safeParse(input: unknown):
    | { success: true; data: T }
    | {
        success: false;
        error: {
          issues: Array<{ path: Array<string | number>; message: string }>;
        };
      };
}

/**
 * Validates incoming request payloads or queries against a Zod-compatible schema.
 */
@Injectable()
export class ZodValidationPipe<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: SafeParseSchema<T>) {}

  transform(value: unknown): T {
    const result = this.schema.safeParse(value);
    if (result.success) {
      return result.data;
    }

    const details: ApiErrorDetail[] = result.error.issues.map((issue) => ({
      field: issue.path.length > 0 ? issue.path.join('.') : undefined,
      message: issue.message,
    }));

    throw new BadRequestException({
      code: 'VALIDATION_ERROR',
      message: 'Request validation failed.',
      details,
    });
  }
}
