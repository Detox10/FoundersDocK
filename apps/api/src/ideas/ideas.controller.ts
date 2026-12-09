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
import { Throttle } from '@nestjs/throttler';
import {
  createIdeaCommentSchema,
  createIdeaSchema,
  discoveryQuerySchema,
  updateIdeaSchema,
  type CreateIdeaCommentInput,
  type CreateIdeaInput,
  type DiscoveryQuery,
  type UpdateIdeaInput,
} from '@innovanta/validators';
import type { AuthenticatedUser } from '../auth/auth.constants';
import { CurrentUser } from '../auth/current-user.decorator';
import { OptionalAuthGuard, SessionAuthGuard } from '../auth/session-auth.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { IdeasService } from './ideas.service';

@Controller('ideas')
export class IdeasController {
  constructor(@Inject(IdeasService) private readonly ideasService: IdeasService) {}

  @Get()
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  listPublishedIdeas(
    @Query(new ZodValidationPipe(discoveryQuerySchema)) query: DiscoveryQuery,
  ) {
    return this.ideasService.listPublishedIdeas(query);
  }

  @Get(':id')
  @UseGuards(OptionalAuthGuard)
  getIdea(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser | undefined,
  ) {
    return this.ideasService.getIdeaById(id, user?.id);
  }

  @Post()
  @UseGuards(SessionAuthGuard)
  createIdea(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createIdeaSchema)) body: CreateIdeaInput,
  ) {
    return this.ideasService.createIdea(user.id, body);
  }

  @Patch(':id')
  @UseGuards(SessionAuthGuard)
  updateIdea(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(updateIdeaSchema)) body: UpdateIdeaInput,
  ) {
    return this.ideasService.updateIdea(id, user.id, body);
  }

  @Post(':id/comments')
  @UseGuards(SessionAuthGuard)
  addComment(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createIdeaCommentSchema)) body: CreateIdeaCommentInput,
  ) {
    return this.ideasService.addComment(id, user.id, body);
  }
}
