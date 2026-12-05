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
  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: env.NODE_ENV === 'production' ? undefined : false,
    }),
  );
  app.useBodyParser('json', { limit: env.BODY_LIMIT });
  app.useBodyParser('urlencoded', { extended: true, limit: env.BODY_LIMIT });
  app.setGlobalPrefix('api/v1');
  app.enableCors({
    origin: env.WEB_ORIGIN,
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

  await app.listen(env.PORT, '0.0.0.0');
}

void bootstrap();
