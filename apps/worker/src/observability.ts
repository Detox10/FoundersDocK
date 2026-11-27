const SENSITIVE_KEY_PATTERN = /(password|secret|token|cookie|dsn|database_url|redis_url)/i;
const URI_PATTERN = /(postgres(?:ql)?|rediss?):\/\/[^@\s]+@/gi;

export function formatWorkerLog(
  level: 'info' | 'warn' | 'error',
  message: string,
  meta?: Record<string, unknown>,
): string {
  const safeMeta: Record<string, unknown> = {};
  if (meta) {
    for (const [k, v] of Object.entries(meta)) {
      safeMeta[k] = SENSITIVE_KEY_PATTERN.test(k)
        ? '[REDACTED]'
        : typeof v === 'string'
          ? v.replace(URI_PATTERN, '$1://[REDACTED]@')
          : v;
    }
  }
  return JSON.stringify({
    timestamp: new Date().toISOString(),
    level,
    service: process.env.OTEL_SERVICE_NAME?.trim() || 'innovanta-worker',
    message: message.replace(URI_PATTERN, '$1://[REDACTED]@'),
    ...(meta ? { meta: safeMeta } : {}),
  });
}

export function getWorkerObservabilityConfig(
  env: Record<string, string | undefined> = process.env,
) {
  return {
    otelEnabled: Boolean(env.OTEL_EXPORTER_OTLP_ENDPOINT?.trim()),
    otelServiceName: env.OTEL_SERVICE_NAME?.trim() || 'innovanta-worker',
    sentryEnabled: Boolean(env.SENTRY_DSN?.trim()),
  };
}
