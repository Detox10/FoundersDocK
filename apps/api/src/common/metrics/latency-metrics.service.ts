import { Injectable } from '@nestjs/common';

export interface LatencySnapshot {
  count: number;
  p50Ms: number;
  p95Ms: number;
  p99Ms: number;
}

const MAX_SAMPLES = 1000;

@Injectable()
export class LatencyMetricsService {
  private readonly samples: number[] = [];
  private totalCount = 0;

  record(durationMs: number): void {
    this.totalCount += 1;
    if (this.samples.length >= MAX_SAMPLES) {
      this.samples.shift();
    }
    this.samples.push(durationMs);
  }

  getSnapshot(): LatencySnapshot {
    if (this.samples.length === 0) {
      return { count: this.totalCount, p50Ms: 0, p95Ms: 0, p99Ms: 0 };
    }
    const sorted = [...this.samples].sort((a, b) => a - b);
    const percentile = (p: number) => {
      const idx = Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * p));
      return Number((sorted[idx] ?? 0).toFixed(2));
    };
    return {
      count: this.totalCount,
      p50Ms: percentile(0.5),
      p95Ms: percentile(0.95),
      p99Ms: percentile(0.99),
    };
  }
}
