import {
  Body,
  Controller,
  Delete,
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
import {
  connectionFilterSchema,
  createConnectionSchema,
  type ConnectionFilterQuery,
  type CreateConnectionInput,
} from '@innovanta/validators';
import type { AuthenticatedUser } from '../auth/auth.constants';
import { CurrentUser } from '../auth/current-user.decorator';
import { SessionAuthGuard } from '../auth/session-auth.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { ConnectionsService } from './connections.service';

@Controller('connections')
@UseGuards(SessionAuthGuard)
export class ConnectionsController {
  constructor(
    @Inject(ConnectionsService) private readonly connectionsService: ConnectionsService,
  ) {}

  @Get()
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(connectionFilterSchema)) query: ConnectionFilterQuery,
  ) {
    return this.connectionsService.listForUser(user.id, query);
  }

  @Post()
  sendRequest(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createConnectionSchema)) body: CreateConnectionInput,
  ) {
    return this.connectionsService.sendRequest(user.id, body);
  }

  @Post(':id/accept')
  @HttpCode(HttpStatus.OK)
  accept(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.connectionsService.respond(id, user.id, 'accept');
  }

  @Post(':id/reject')
  @HttpCode(HttpStatus.OK)
  reject(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.connectionsService.respond(id, user.id, 'reject');
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  cancel(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.connectionsService.cancelRequest(id, user.id);
  }

  @Delete(':id')
  remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.connectionsService.removeOrCancel(id, user.id);
  }
}
