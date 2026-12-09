import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AuthModule } from './auth/auth.module';
import { CohortsModule } from './cohorts/cohorts.module';
import { CsrfGuard } from './auth/csrf.guard';
import { CacheModule } from './cache/cache.module';
import { RedisThrottlerStorage } from './cache/redis-throttler.storage';
import { LatencyMetricsMiddleware } from './common/middleware/latency-metrics.middleware';
import { PrivateCacheControlMiddleware } from './common/middleware/private-cache-control.middleware';
import { RequestIdMiddleware } from './common/middleware/request-id.middleware';
import { ConnectionsModule } from './connections/connections.module';
import { HealthModule } from './health/health.module';
import { IdeasModule } from './ideas/ideas.module';
import { MentorshipModule } from './mentorship/mentorship.module';
import { MessagingModule } from './messaging/messaging.module';
import { ModerationModule } from './moderation/moderation.module';
import { NotificationsModule } from './notifications/notifications.module';
import { OpportunitiesModule } from './opportunities/opportunities.module';
import { OrganizationsModule } from './organizations/organizations.module';
import { PrismaModule } from './prisma/prisma.module';
import { ProjectsModule } from './projects/projects.module';
import { RealtimeModule } from './realtime/realtime.module';
import { SearchModule } from './search/search.module';
import { ShowcaseModule } from './showcase/showcase.module';
import { UsersModule } from './users/users.module';
import { ValidationModule } from './validation/validation.module';

@Module({
  imports: [
    CacheModule,
    ThrottlerModule.forRootAsync({
      imports: [CacheModule],
      inject: [RedisThrottlerStorage],
      useFactory: (storage: RedisThrottlerStorage) => ({
        throttlers: [{ ttl: 60000, limit: 120 }],
        storage,
      }),
    }),
    PrismaModule,
    HealthModule,
    AuthModule,
    NotificationsModule,
    UsersModule,
    IdeasModule,
    ConnectionsModule,
    ProjectsModule,
    OpportunitiesModule,
    MessagingModule,
    ModerationModule,
    ShowcaseModule,
    MentorshipModule,
    OrganizationsModule,
    SearchModule,
    RealtimeModule,
    ValidationModule,
    CohortsModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: CsrfGuard },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer
      .apply(RequestIdMiddleware, LatencyMetricsMiddleware, PrivateCacheControlMiddleware)
      .forRoutes('*');
  }
}
