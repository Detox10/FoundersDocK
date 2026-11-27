import { parseWorkerEnv, type WorkerEnv } from '@innovanta/validators';

export function loadWorkerEnv(raw: Record<string, string | undefined> = process.env): WorkerEnv {
  return parseWorkerEnv(raw);
}
