import './config/load-env';
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { ApiExceptionFilter } from './common/filters/api-exception.filter';
import { loadApiEnv } from './config/env';
import { setupOpenApi } from './openapi/openapi';

async function bootstrap(): Promise<void> {
  const env = loadApiEnv();
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.set('trust proxy', env.TRUST_PROXY_HOPS);

  app.use(
    helmet({
      contentSecurityPolicy: env.NODE_ENV === 'production' ? undefined : false,
      xContentTypeOptions: true,
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
      frameguard: { action: 'deny' },
    }),
  );
  app.useBodyParser('json', { limit: env.BODY_LIMIT });
  app.useBodyParser('urlencoded', { extended: true, limit: env.BODY_LIMIT });
  app.setGlobalPrefix('api/v1');
  const allowedOrigins = Array.from(
    new Set(
      [env.WEB_ORIGIN, env.CORS_ORIGIN]
        .filter((v): v is string => Boolean(v))
        .flatMap((v) => v.split(','))
        .map((o) => o.trim().replace(/\/+$/, ''))
        .filter(Boolean),
    ),
  );
  if (env.NODE_ENV === 'production' && allowedOrigins.some((o) => o.includes('*'))) {
    throw new Error('Wildcard CORS origin is not permitted in production');
  }
  if (env.NODE_ENV !== 'production' && allowedOrigins.includes('http://localhost:3000')) {
    allowedOrigins.push('http://127.0.0.1:3000');
  }

  app.enableCors({
    origin: allowedOrigins.length <= 1 ? allowedOrigins[0] : allowedOrigins,
    credentials: true,
    allowedHeaders: ['Content-Type', 'X-CSRF-Token', 'X-Request-Id'],
  });
  app.useGlobalFilters(new ApiExceptionFilter());

  if (env.NODE_ENV !== 'production') {
    setupOpenApi(app);
  }

  const server = app.getHttpServer();
  server.setTimeout(env.REQUEST_TIMEOUT_MS);
  server.requestTimeout = env.REQUEST_TIMEOUT_MS;

  if (env.NODE_ENV === 'production') {
    await app.listen(env.PORT, '0.0.0.0');
  } else {
    // Dual-stack bind in local dev so both 127.0.0.1 and ::1 (localhost) resolve immediately
    await app.listen(env.PORT);
  }
}

void bootstrap();
