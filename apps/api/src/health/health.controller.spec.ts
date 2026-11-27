import { ServiceUnavailableException } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service';
import { HealthController } from './health.controller';

describe('HealthController', () => {
  const originalDbUrl = process.env.DATABASE_URL;

  afterEach(() => {
    process.env.DATABASE_URL = originalDbUrl;
  });

  it('returns liveness payload on check() and live()', () => {
    const controller = new HealthController({} as PrismaService);
    expect(controller.check()).toEqual({ status: 'ok', service: 'innovanta-api' });
    const live = controller.live();
    expect(live.status).toBe('ok');
    expect(live.timestamp).toBeTruthy();
  });

  it('returns 503 when DATABASE_URL is missing or query fails, and 200 when SELECT 1 succeeds', async () => {
    delete process.env.DATABASE_URL;
    const prisma = { $queryRaw: vi.fn() } as unknown as PrismaService;
    const controller = new HealthController(prisma);

    await expect(controller.ready()).rejects.toBeInstanceOf(ServiceUnavailableException);

    process.env.DATABASE_URL = 'postgresql://postgres:postgres@localhost:5432/innovanta';
    (prisma.$queryRaw as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error('conn refused'));
    await expect(controller.ready()).rejects.toBeInstanceOf(ServiceUnavailableException);

    (prisma.$queryRaw as ReturnType<typeof vi.fn>).mockResolvedValueOnce([{ '?column?': 1 }]);
    const ready = await controller.ready();
    expect(ready.status).toBe('ready');
    expect(ready.database).toBe('connected');
  });
});
