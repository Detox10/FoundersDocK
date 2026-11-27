import { Global, Module } from '@nestjs/common';
import { LatencyMetricsService } from '../common/metrics/latency-metrics.service';
import { CacheService } from './cache.service';
import { RedisThrottlerStorage } from './redis-throttler.storage';

@Global()
@Module({
  providers: [CacheService, RedisThrottlerStorage, LatencyMetricsService],
  exports: [CacheService, RedisThrottlerStorage, LatencyMetricsService],
})
export class CacheModule {}
