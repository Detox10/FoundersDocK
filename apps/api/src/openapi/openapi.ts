import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule, type OpenAPIObject } from '@nestjs/swagger';

export const OPENAPI_CONFIG = {
  title: 'INNOVANTA 2.0 API',
  description: 'Modular-monolith REST API for INNOVANTA 2.0 (IDEA -> CONNECT -> BUILD -> LAUNCH -> GROW)',
  version: '0.8.0',
  docsPath: 'api/docs',
  jsonPath: '/api/docs-json',
};

export function createOpenApiDocument(app: INestApplication): OpenAPIObject {
  const config = new DocumentBuilder()
    .setTitle(OPENAPI_CONFIG.title)
    .setDescription(OPENAPI_CONFIG.description)
    .setVersion(OPENAPI_CONFIG.version)
    .addCookieAuth('innovanta_session')
    .build();

  return SwaggerModule.createDocument(app, config);
}

export function setupOpenApi(app: INestApplication): OpenAPIObject {
  const document = createOpenApiDocument(app);
  SwaggerModule.setup(OPENAPI_CONFIG.docsPath, app, document);
  return document;
}
