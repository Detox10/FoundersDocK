import 'reflect-metadata';
import { INestApplication, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { HealthModule } from '../health/health.module';
import { PrismaModule } from '../prisma/prisma.module';
import { PrismaService } from '../prisma/prisma.service';
import { createOpenApiDocument, OPENAPI_CONFIG } from './openapi';

@Module({
  imports: [PrismaModule, HealthModule],
})
class OpenApiTestModule {}

describe('OpenAPI Document Generation', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await NestFactory.create(OpenApiTestModule, { logger: false });
    app.setGlobalPrefix('api/v1');
    const prisma = app.get(PrismaService);
    prisma.$connect = vi.fn().mockResolvedValue(undefined);
    prisma.$disconnect = vi.fn().mockResolvedValue(undefined);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('generates OpenAPI 3.0 document containing /api/v1 health paths and cookie auth scheme', () => {
    const doc = createOpenApiDocument(app);
    expect(doc.openapi).toMatch(/^3\./);
    expect(doc.info.title).toBe(OPENAPI_CONFIG.title);
    expect(Object.keys(doc.components?.securitySchemes ?? {}).length).toBeGreaterThanOrEqual(1);
    expect(doc.paths['/api/v1/health']).toBeDefined();
    expect(doc.paths['/api/v1/health/live']).toBeDefined();
    expect(doc.paths['/api/v1/health/ready']).toBeDefined();
  });
});
