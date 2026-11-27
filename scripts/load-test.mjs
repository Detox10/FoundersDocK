/**
 * Staged Concurrency Load & Stability Harness for INNOVANTA 2.0
 * Usage: API_BASE_URL=http://127.0.0.1:4000/api/v1 node scripts/load-test.mjs
 */
const BASE_URL = process.env.API_BASE_URL ?? 'http://127.0.0.1:4000/api/v1';
const STAGES = [
  { name: 'warm-up', concurrency: 5, requestsPerStage: 25 },
  { name: 'steady', concurrency: 15, requestsPerStage: 60 },
  { name: 'burst', concurrency: 30, requestsPerStage: 90 },
];

const ENDPOINTS = ['/health/live', '/ideas', '/profiles', '/organizations', '/search?q=live&type=all'];

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * p));
  return Number(sorted[idx].toFixed(2));
}

async function runStage(stage) {
  const latencies = [];
  let errors = 0;
  let completed = 0;
  const startedAt = performance.now();

  async function worker() {
    while (completed < stage.requestsPerStage) {
      const i = completed++;
      if (i >= stage.requestsPerStage) break;
      const path = ENDPOINTS[i % ENDPOINTS.length];
      const t0 = performance.now();
      try {
        const res = await fetch(`${BASE_URL}${path}`);
        if (res.status >= 500) errors += 1;
      } catch {
        errors += 1;
      } finally {
        latencies.push(performance.now() - t0);
      }
    }
  }

  await Promise.all(Array.from({ length: stage.concurrency }, () => worker()));
  const elapsedSec = (performance.now() - startedAt) / 1000;
  latencies.sort((a, b) => a - b);

  return {
    stage: stage.name,
    concurrency: stage.concurrency,
    requests: stage.requestsPerStage,
    throughputRps: Number((stage.requestsPerStage / elapsedSec).toFixed(2)),
    p50Ms: percentile(latencies, 0.5),
    p95Ms: percentile(latencies, 0.95),
    p99Ms: percentile(latencies, 0.99),
    errorRate: Number((errors / stage.requestsPerStage).toFixed(4)),
  };
}

async function main() {
  const results = [];
  for (const stage of STAGES) {
    results.push(await runStage(stage));
  }
  console.log(JSON.stringify({ baseUrl: BASE_URL, results }, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

