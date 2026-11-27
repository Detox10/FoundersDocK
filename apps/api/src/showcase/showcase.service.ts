import { Injectable, NotFoundException } from '@nestjs/common';
import type {
  CreateShowcaseFeedbackInput,
  CreateShowcaseInput,
  DiscoveryQuery,
} from '@innovanta/validators';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ShowcaseService {
  constructor(private readonly prisma: PrismaService) {}

  async listShowcases(query: DiscoveryQuery) {
    const skip = (query.page - 1) * query.limit;
    const where = query.q
      ? {
          OR: [
            { title: { contains: query.q, mode: 'insensitive' as const } },
            { summary: { contains: query.q, mode: 'insensitive' as const } },
          ],
        }
      : {};

    const [items, total] = await Promise.all([
      this.prisma.showcase.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit,
        include: {
          author: { select: { id: true, profile: { select: { displayName: true } } } },
          project: { select: { id: true, name: true, slug: true } },
          _count: { select: { feedback: true } },
        },
      }),
      this.prisma.showcase.count({ where }),
    ]);

    return { items, page: query.page, limit: query.limit, total };
  }

  async getShowcaseById(id: string) {
    const showcase = await this.prisma.showcase.findUnique({
      where: { id },
      include: {
        author: { select: { id: true, profile: { select: { displayName: true } } } },
        project: { select: { id: true, name: true, slug: true } },
        feedback: {
          orderBy: { createdAt: 'asc' },
          take: 100,
          include: {
            author: { select: { id: true, profile: { select: { displayName: true } } } },
          },
        },
      },
    });
    if (!showcase) {
      throw new NotFoundException({ code: 'SHOWCASE_NOT_FOUND', message: 'Showcase not found.' });
    }
    return showcase;
  }

  async createShowcase(authorId: string, input: CreateShowcaseInput) {
    return this.prisma.showcase.create({
      data: {
        authorId,
        projectId: input.projectId,
        title: input.title,
        summary: input.summary,
        impactNote: input.impactNote,
        evidenceUrl: input.evidenceUrl === '' ? null : input.evidenceUrl,
      },
    });
  }

  async addFeedback(showcaseId: string, authorId: string, input: CreateShowcaseFeedbackInput) {
    const showcase = await this.prisma.showcase.findUnique({
      where: { id: showcaseId },
      select: { id: true },
    });
    if (!showcase) {
      throw new NotFoundException({ code: 'SHOWCASE_NOT_FOUND', message: 'Showcase not found.' });
    }

    return this.prisma.showcaseFeedback.create({
      data: {
        showcaseId,
        authorId,
        comment: input.comment,
      },
      include: {
        author: { select: { id: true, profile: { select: { displayName: true } } } },
      },
    });
  }
}
