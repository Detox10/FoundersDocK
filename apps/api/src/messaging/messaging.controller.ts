import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  createConversationSchema,
  paginationQuerySchema,
  sendMessageSchema,
  type CreateConversationInput,
  type PaginationQuery,
  type SendMessageInput,
} from '@innovanta/validators';
import type { AuthenticatedUser } from '../auth/auth.constants';
import { CurrentUser } from '../auth/current-user.decorator';
import { SessionAuthGuard } from '../auth/session-auth.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { MessagingService } from './messaging.service';

@Controller('conversations')
@UseGuards(SessionAuthGuard)
export class MessagingController {
  constructor(@Inject(MessagingService) private readonly messagingService: MessagingService) {}

  @Get()
  listConversations(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(paginationQuerySchema)) query: PaginationQuery,
  ) {
    return this.messagingService.listConversations(user.id, query);
  }

  @Post()
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  createConversation(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createConversationSchema)) body: CreateConversationInput,
  ) {
    return this.messagingService.createConversation(user.id, body);
  }

  @Get(':id/messages')
  listMessages(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(paginationQuerySchema)) query: PaginationQuery,
  ) {
    return this.messagingService.listMessages(id, user.id, query);
  }

  @Post(':id/messages')
  sendMessage(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(sendMessageSchema)) body: SendMessageInput,
  ) {
    return this.messagingService.sendMessage(id, user.id, body);
  }

  @Post(':id/read')
  @HttpCode(HttpStatus.OK)
  markRead(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.messagingService.markConversationRead(id, user.id);
  }
}
