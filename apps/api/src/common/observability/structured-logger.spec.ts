import { describe, expect, it } from 'vitest';
import {
  createTraceContext,
  formatStructuredLog,
  getObservabilityConfig,
  NoopErrorTrackerSink,
  redactSensitiveFields,
} from './structured-logger.service';

describe('StructuredLoggerService & Observability Config', () => {
  it('formats valid JSON logs with correlation fields and redacts secrets/URIs', () => {
    const line = formatStructuredLog({
      level: 'info',
      message: 'Connected to postgresql://admin:supersecret@db.internal:5432/innovanta',
      requestId: 'req-123',
      route: '/api/v1/auth/login',
      statusCode: 200,
      durationMs: 14.2,
      meta: {
        cookie: 'innovanta_session=secret-token',
        authorization: 'Bearer abc',
        password: 'Password123!',
        resetToken: 'reset-xyz',
        DATABASE_URL: 'postgresql://user:pass@host:5432/db',
        REDIS_URL: 'redis://:redispass@cache:6379',
        safeField: 'visible',
      },
    });

    const parsed = JSON.parse(line);
    expect(parsed.service).toBe('innovanta-api');
    expect(parsed.requestId).toBe('req-123');
    expect(parsed.correlationId).toBe('req-123');
    expect(parsed.route).toBe('/api/v1/auth/login');
    expect(parsed.statusCode).toBe(200);
    expect(parsed.durationMs).toBe(14.2);
    expect(parsed.message).not.toContain('supersecret');
    expect(parsed.message).toContain('[REDACTED]@db.internal');
    expect(parsed.meta.cookie).toBe('[REDACTED]');
    expect(parsed.meta.authorization).toBe('[REDACTED]');
    expect(parsed.meta.password).toBe('[REDACTED]');
    expect(parsed.meta.resetToken).toBe('[REDACTED]');
    expect(parsed.meta.DATABASE_URL).toBe('[REDACTED]');
    expect(parsed.meta.REDIS_URL).toBe('[REDACTED]');
    expect(parsed.meta.safeField).toBe('visible');
  });

  it('defaults observability hooks to disabled/no-op when env vars are unset', () => {
    const off = getObservabilityConfig({});
    expect(off).toEqual({
      otelEnabled: false,
      otelServiceName: 'innovanta-api',
      otelEndpointConfigured: false,
      sentryEnabled: false,
    });

    const on = getObservabilityConfig({
      OTEL_EXPORTER_OTLP_ENDPOINT: 'https://otel.internal:4318',
      OTEL_SERVICE_NAME: 'innovanta-api-prod',
      SENTRY_DSN: 'https://public@sentry.example/1',
    });
    expect(on.otelEnabled).toBe(true);
    expect(on.otelServiceName).toBe('innovanta-api-prod');
    expect(on.sentryEnabled).toBe(true);

    const trace = createTraceContext('req-1');
    expect(trace.traceId).toHaveLength(32);
    expect(trace.spanId).toHaveLength(16);

    const sink = new NoopErrorTrackerSink();
    expect(() => sink.captureException(new Error('test'))).not.toThrow();
    expect(redactSensitiveFields('redis://:secret@localhost:6379')).toBe(
      'redis://[REDACTED]@localhost:6379',
    );
  });
});
