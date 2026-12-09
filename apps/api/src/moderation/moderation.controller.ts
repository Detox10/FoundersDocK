import {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  createReportSchema,
  paginationQuerySchema,
  reviewReportSchema,
  type CreateReportInput,
  type PaginationQuery,
  type ReviewReportInput,
} from '@innovanta/validators';
import type { AuthenticatedUser } from '../auth/auth.constants';
import { CurrentUser } from '../auth/current-user.decorator';
import { ModeratorOrAdminGuard, SessionAuthGuard } from '../auth/session-auth.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { ModerationService } from './moderation.service';

@Controller()
@UseGuards(SessionAuthGuard)
export class ModerationController {
  constructor(
    @Inject(ModerationService) private readonly moderationService: ModerationService,
  ) {}

  @Post('reports')
  submitReport(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createReportSchema)) body: CreateReportInput,
  ) {
    return this.moderationService.submitReport(user.id, body);
  }

  @Get('moderation/reports')
  @UseGuards(ModeratorOrAdminGuard)
  listReports(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(paginationQuerySchema)) query: PaginationQuery,
  ) {
    return this.moderationService.listReports(user.role, query);
  }

  @Patch('moderation/reports/:id')
  @UseGuards(ModeratorOrAdminGuard)
  reviewReport(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(reviewReportSchema)) body: ReviewReportInput,
  ) {
    return this.moderationService.reviewReport(id, user.id, user.role, body);
  }

  @Get('moderation/audit-logs')
  @UseGuards(ModeratorOrAdminGuard)
  listAuditLogs(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(paginationQuerySchema)) query: PaginationQuery,
  ) {
    return this.moderationService.listAuditLogs(user.role, query);
  }
}
