import { Controller, Get, Inject, Optional, ServiceUnavailableException, UseGuards } from '@nestjs/common';
import type { HealthLiveResponse, HealthReadyResponse } from '@innovanta/api-contracts';
import { AdminRoleGuard, SessionAuthGuard } from '../auth/session-auth.guard';
import { CacheService } from '../cache/cache.service';
import { LatencyMetricsService } from '../common/metrics/latency-metrics.service';
import { PrismaService } from '../prisma/prisma.service';

@Controller('health')
export class HealthController {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Optional() @Inject(CacheService) private readonly cache?: CacheService,
    @Optional() @Inject(LatencyMetricsService) private readonly metrics?: LatencyMetricsService,
  ) {}

  @Get()
  check() {
    return { status: 'ok', service: 'innovanta-api' };
  }

  @Get('live')
  live(): HealthLiveResponse {
    return {
      status: 'ok',
      service: 'innovanta-api',
      timestamp: new Date().toISOString(),
    };
  }

  @Get('metrics')
  @UseGuards(SessionAuthGuard, AdminRoleGuard)
  getMetrics() {
    return {
      service: 'innovanta-api',
      latencyMs: this.metrics?.getSnapshot() ?? { count: 0, p50Ms: 0, p95Ms: 0, p99Ms: 0 },
      cache: this.cache?.getStats() ?? {
        redisEnabled: false,
        hits: 0,
        misses: 0,
        bypass: 0,
        errors: 0,
        hitRatio: 0,
      },
      timestamp: new Date().toISOString(),
    };
  }

  @Get('ready')
  async ready(): Promise<HealthReadyResponse> {
    if (!process.env.DATABASE_URL) {
      throw new ServiceUnavailableException({
        code: 'DATABASE_NOT_CONFIGURED',
        message: 'Database connection is not configured.',
      });
    }

    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return {
        status: 'ready',
        service: 'innovanta-api',
        database: 'connected',
        timestamp: new Date().toISOString(),
      };
    } catch {
      throw new ServiceUnavailableException({
        code: 'DATABASE_UNAVAILABLE',
        message: 'Database readiness check failed.',
      });
    }
  }
}
