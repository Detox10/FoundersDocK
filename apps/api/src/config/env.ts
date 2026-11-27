import { parseApiEnv, type ApiEnv } from '@innovanta/validators';

export function loadApiEnv(raw: Record<string, string | undefined> = process.env): ApiEnv {
  return parseApiEnv(raw);
}
