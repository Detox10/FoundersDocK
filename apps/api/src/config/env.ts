import { parseApiEnv, type ApiEnv } from '@innovanta/validators';
import { loadEnvFiles } from './load-env';

export function loadApiEnv(raw?: Record<string, string | undefined>): ApiEnv {
  if (!raw && process.env.NODE_ENV !== 'test') {
    loadEnvFiles();
  }
  return parseApiEnv(raw ?? process.env);
}
