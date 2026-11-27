import { Injectable } from '@nestjs/common';
import { randomBytes } from 'node:crypto';

const SENSITIVE_KEY_PATTERN =
  /(password|secret|token|cookie|authorization|dsn|database_url|redis_url|session|apikey|api_key)/i;
const CONNECTION_URI_PATTERN = /(postgres(?:ql)?|rediss?):\/\/[^@\s]+@/gi;

export interface StructuredLogEntry {
  level: 'info' | 'warn' | 'error';
  message: string;
  requestId?: string;
  correlationId?: string;
  route?: string;
  statusCode?: number;
  durationMs?: number;
  meta?: Record<string, unknown>;
}

export interface ObservabilityConfig {
  otelEnabled: boolean;
  otelServiceName: string;
  otelEndpointConfigured: boolean;
  sentryEnabled: boolean;
}

export interface ErrorTrackerSink {
  captureException(error: Error, context?: Record<string, unknown>): void;
}

export class NoopErrorTrackerSink implements ErrorTrackerSink {
  captureException(_error: Error, _context?: Record<string, unknown>): void {
    // Intentional no-op when SENTRY_DSN is unset
  }
}

export function redactSensitiveFields(value: unknown, depth = 0): unknown {
  if (depth > 6) return '[TRUNCATED]';
  if (typeof value === 'string') {
    return value.replace(CONNECTION_URI_PATTERN, '$1://[REDACTED]@');
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactSensitiveFields(item, depth + 1));
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        out[key] = '[REDACTED]';
      } else {
        out[key] = redactSensitiveFields(val, depth + 1);
      }
    }
    return out;
  }
  return value;
}

export function getObservabilityConfig(
  env: Record<string, string | undefined> = process.env,
): ObservabilityConfig {
  const otelEndpoint = env.OTEL_EXPORTER_OTLP_ENDPOINT?.trim() ?? '';
  const sentryDsn = env.SENTRY_DSN?.trim() ?? '';
  return {
    otelEnabled: otelEndpoint.length > 0,
    otelServiceName: env.OTEL_SERVICE_NAME?.trim() || 'innovanta-api',
    otelEndpointConfigured: otelEndpoint.length > 0,
    sentryEnabled: sentryDsn.length > 0,
  };
}

export function createTraceContext(requestId?: string) {
  return {
    traceId: randomBytes(16).toString('hex'),
    spanId: randomBytes(8).toString('hex'),
    requestId: requestId ?? randomBytes(8).toString('hex'),
  };
}

export function formatStructuredLog(
  entry: StructuredLogEntry,
  service = 'innovanta-api',
): string {
  const payload = {
    timestamp: new Date().toISOString(),
    level: entry.level,
    service,
    requestId: entry.requestId,
    correlationId: entry.correlationId ?? entry.requestId,
    route: entry.route,
    statusCode: entry.statusCode,
    durationMs: entry.durationMs,
    message: redactSensitiveFields(entry.message),
    ...(entry.meta ? { meta: redactSensitiveFields(entry.meta) } : {}),
  };
  return JSON.stringify(payload);
}

@Injectable()
export class StructuredLoggerService {
  log(entry: StructuredLogEntry): void {
    const line = formatStructuredLog(entry, 'innovanta-api');
    if (entry.level === 'error') {
      process.stderr.write(`${line}\n`);
    } else {
      process.stdout.write(`${line}\n`);
    }
  }
}
