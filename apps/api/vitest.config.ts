import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: [
      'src/**/*.spec.ts',
      ...(process.env.RUN_LIVE_DB_TESTS === '1' ? ['test/**/*.spec.ts'] : []),
    ],
    maxWorkers: 2,
    minWorkers: 1,
  },
});
