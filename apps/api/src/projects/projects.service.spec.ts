import { ForbiddenException } from '@nestjs/common';
import { importGithubRepoItemSchema } from '@innovanta/validators';
import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service';
import { ProjectsService } from './projects.service';

describe('ProjectsService', () => {
  it('blocks non-owners/non-maintainers from adding members and non-members from creating tasks', async () => {
    const prisma = {
      project: { findUnique: vi.fn().mockResolvedValue({ id: 'p1' }) },
      projectMember: {
        findUnique: vi
          .fn()
          .mockResolvedValueOnce({ id: 'm1', role: 'CONTRIBUTOR' })
          .mockResolvedValueOnce(null),
      },
    } as unknown as PrismaService;

    const service = new ProjectsService(prisma);

    await expect(
      service.addMember('p1', 'u1', { userId: 'u2', role: 'CONTRIBUTOR' }),
    ).rejects.toBeInstanceOf(ForbiddenException);

    await expect(
      service.createTask('p1', 'outsider', { title: 'Unauthorized task' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('FDK-OAUTH-001: imports GitHub repos safely, sanitizes invalid demoUrl, and skips duplicate repoUrl', async () => {
    const createProject = vi.fn().mockResolvedValue({
      id: 'proj-new-1',
      name: 'founders-cli',
      slug: 'founders-cli',
      status: 'ACTIVE',
      members: [{ userId: 'u1', role: 'OWNER' }],
    });

    const prisma = {
      project: {
        findMany: vi.fn().mockResolvedValue([
          {
            description: 'Existing\n\nRepository: https://github.com/owner/already-there',
          },
        ]),
        findUnique: vi.fn().mockResolvedValue(null),
        create: createProject,
      },
      $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          project: {
            findUnique: vi.fn().mockResolvedValue(null),
            create: createProject,
          },
        }),
      ),
    } as unknown as PrismaService;

    const service = new ProjectsService(prisma);

    const result = await service.importGithubRepos('u1', {
      repos: [
        {
          title: 'already-there',
          summary: 'Duplicate repo',
          repoUrl: 'https://github.com/owner/already-there/',
          demoUrl: 'https://already.example.com',
          tags: ['TypeScript'],
        },
        {
          title: 'founders-cli',
          summary: 'Fast startup toolkit',
          repoUrl: 'https://github.com/owner/founders-cli',
          demoUrl: 'http://localhost:3000/unsafe-demo',
          tags: ['TypeScript', 'CLI'],
        },
      ],
    });

    expect(result.importedCount).toBe(1);
    expect(result.skippedCount).toBe(1);
    expect(createProject).toHaveBeenCalledTimes(1);
    const createdData = createProject.mock.calls[0]?.[0]?.data;
    expect(createdData.status).toBe('ACTIVE');
    expect(createdData.description).toContain('Repository: https://github.com/owner/founders-cli');
    expect(createdData.description).not.toContain('localhost:3000');
  });

  it('SEC-05: importGithubRepoItemSchema allows strictly https://github.com/<owner>/<repo> URLs', () => {
    expect(
      importGithubRepoItemSchema.safeParse({
        title: 'valid-repo',
        summary: 'Valid public GitHub repo',
        repoUrl: 'https://github.com/founders-dock/api_v2',
        tags: [],
      }).success,
    ).toBe(true);

    const badUrls = [
      'http://github.com/owner/repo',
      'https://evil.example.com/owner/repo',
      'https://169.254.169.254/latest/meta-data',
      'https://user:pass@github.com/owner/repo',
      'https://github.com/only-owner',
      'https://github.com/owner/repo/extra/path',
    ];
    for (const repoUrl of badUrls) {
      expect(
        importGithubRepoItemSchema.safeParse({
          title: 'bad-repo',
          summary: 'Invalid repo host or path',
          repoUrl,
          tags: [],
        }).success,
      ).toBe(false);
    }
  });
});
