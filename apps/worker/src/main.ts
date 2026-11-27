import { loadWorkerEnv } from './config/env';
import { WorkerRuntime } from './worker';

function bootstrap(): void {
  const env = loadWorkerEnv();
  const runtime = new WorkerRuntime(env);
  runtime.start();

  const shutdown = (signal: string) => {
    console.log(`[worker] received ${signal}, shutting down cleanly...`);
    void runtime.stop().then(() => process.exit(0));
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  console.log(
    `[worker] started (env=${env.NODE_ENV}, concurrency=${env.WORKER_CONCURRENCY}, heartbeatMs=${env.WORKER_HEARTBEAT_MS})`,
  );
}

bootstrap();
