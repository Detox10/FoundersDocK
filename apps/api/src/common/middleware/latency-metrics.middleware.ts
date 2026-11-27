import { Inject, Injectable, NestMiddleware } from '@nestjs/common';
import { LatencyMetricsService } from '../metrics/latency-metrics.service';

interface ResponseLike {
  headersSent?: boolean;
  setHeader(name: string, value: string): void;
  end: (...args: any[]) => any;
}

/**
 * Measures request duration, attaches X-Response-Time, and updates in-memory percentiles.
 */
@Injectable()
export class LatencyMetricsMiddleware implements NestMiddleware {
  constructor(@Inject(LatencyMetricsService) private readonly metrics: LatencyMetricsService) {}

  use(_req: unknown, res: ResponseLike, next: () => void): void {
    const start = process.hrtime.bigint();
    const origEnd = res.end.bind(res);
    let recorded = false;

    res.end = (...args: any[]) => {
      if (!recorded) {
        recorded = true;
        const durationMs = Number(process.hrtime.bigint() - start) / 1_000_000;
        this.metrics.record(durationMs);
        if (!res.headersSent) {
          res.setHeader('X-Response-Time', `${durationMs.toFixed(2)}ms`);
        }
      }
      return origEnd(...args);
    };

    next();
  }
}
