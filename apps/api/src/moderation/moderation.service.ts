import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type {
  CreateReportInput,
  PaginationQuery,
  ReviewReportInput,
} from '@innovanta/validators';
import { AuthorizationPolicy } from '../common/auth/authorization.policy';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ModerationService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async submitReport(reporterId: string, input: CreateReportInput) {
    return this.prisma.$transaction(async (tx) => {
      const report = await tx.moderationReport.create({
        data: {
          reporterId,
          targetType: input.targetType,
          targetId: input.targetId,
          reason: input.reason,
          details: input.details,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: reporterId,
          action: 'REPORT_SUBMITTED',
          targetType: input.targetType,
          targetId: input.targetId,
          metadata: { reportId: report.id, reason: input.reason },
        },
      });

      return report;
    });
  }

  async listReports(actorRole: string, query: PaginationQuery) {
    this.requireAdmin(actorRole);
    const skip = (query.page - 1) * query.limit;

    const [items, total] = await Promise.all([
      this.prisma.moderationReport.findMany({
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit,
        include: {
          reporter: {
            select: { id: true, profile: { select: { displayName: true } } },
          },
        },
      }),
      this.prisma.moderationReport.count(),
    ]);

    return { items, page: query.page, limit: query.limit, total };
  }

  async reviewReport(
    reportId: string,
    actorId: string,
    actorRole: string,
    input: ReviewReportInput,
  ) {
    this.requireAdmin(actorRole);

    const existing = await this.prisma.moderationReport.findUnique({
      where: { id: reportId },
      select: { id: true, targetType: true, targetId: true },
    });
    if (!existing) {
      throw new NotFoundException({ code: 'REPORT_NOT_FOUND', message: 'Report not found.' });
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.moderationReport.update({
        where: { id: reportId },
        data: {
          status: input.status,
          reviewedById: actorId,
          resolutionNote: input.resolutionNote,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId,
          action: 'REPORT_REVIEWED',
          targetType: existing.targetType,
          targetId: existing.targetId,
          metadata: { reportId, status: input.status },
        },
      });

      return updated;
    });
  }

  async listAuditLogs(actorRole: string, query: PaginationQuery) {
    this.requireAdmin(actorRole);
    const skip = (query.page - 1) * query.limit;
    const [items, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit,
      }),
      this.prisma.auditLog.count(),
    ]);
    return { items, page: query.page, limit: query.limit, total };
  }

  private requireAdmin(actorRole: string): void {
    AuthorizationPolicy.assertRole(
      actorRole,
      ['MODERATOR', 'ADMIN'],
      'Moderator or administrator privileges are required for moderation review.',
    );
  }
}
