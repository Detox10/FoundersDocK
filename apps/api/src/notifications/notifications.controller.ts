import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import {
  paginationQuerySchema,
  updateEmailPreferencesSchema,
  type PaginationQuery,
  type UpdateEmailPreferencesInput,
} from '@innovanta/validators';
import type { AuthenticatedUser } from '../auth/auth.constants';
import { CurrentUser } from '../auth/current-user.decorator';
import { SessionAuthGuard } from '../auth/session-auth.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { NotificationsService } from './notifications.service';

@Controller('notifications')
@UseGuards(SessionAuthGuard)
export class NotificationsController {
  constructor(
    @Inject(NotificationsService) private readonly notificationsService: NotificationsService,
  ) {}

  @Get()
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(paginationQuerySchema)) query: PaginationQuery,
  ) {
    return this.notificationsService.listForUser(user.id, query);
  }

  @Patch(':id/read')
  markRead(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.notificationsService.markRead(id, user.id);
  }

  @Post('read-all')
  @HttpCode(HttpStatus.OK)
  markAllRead(@CurrentUser() user: AuthenticatedUser) {
    return this.notificationsService.markAllRead(user.id);
  }

  @Get('preferences')
  getPreferences(@CurrentUser() user: AuthenticatedUser) {
    return this.notificationsService.getEmailPreferences(user.id);
  }

  @Patch('preferences')
  updatePreferences(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(updateEmailPreferencesSchema)) body: UpdateEmailPreferencesInput,
  ) {
    return this.notificationsService.updateEmailPreferences(user.id, body.emailDigestOptIn);
  }

  @Post('digest/preview')
  @HttpCode(HttpStatus.OK)
  previewWeeklyDigest(@CurrentUser() user: AuthenticatedUser) {
    return this.notificationsService.previewWeeklyDigest(user.id);
  }
}
