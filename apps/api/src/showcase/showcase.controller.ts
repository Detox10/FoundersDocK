import {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  createShowcaseFeedbackSchema,
  createShowcaseSchema,
  discoveryQuerySchema,
  type CreateShowcaseFeedbackInput,
  type CreateShowcaseInput,
  type DiscoveryQuery,
} from '@innovanta/validators';
import type { AuthenticatedUser } from '../auth/auth.constants';
import { CurrentUser } from '../auth/current-user.decorator';
import { SessionAuthGuard } from '../auth/session-auth.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { ShowcaseService } from './showcase.service';

@Controller('showcases')
export class ShowcaseController {
  constructor(@Inject(ShowcaseService) private readonly showcaseService: ShowcaseService) {}

  @Get()
  list(@Query(new ZodValidationPipe(discoveryQuerySchema)) query: DiscoveryQuery) {
    return this.showcaseService.listShowcases(query);
  }

  @Get(':id')
  getOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.showcaseService.getShowcaseById(id);
  }

  @Post()
  @UseGuards(SessionAuthGuard)
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createShowcaseSchema)) body: CreateShowcaseInput,
  ) {
    return this.showcaseService.createShowcase(user.id, body);
  }

  @Post(':id/feedback')
  @UseGuards(SessionAuthGuard)
  addFeedback(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createShowcaseFeedbackSchema)) body: CreateShowcaseFeedbackInput,
  ) {
    return this.showcaseService.addFeedback(id, user.id, body);
  }
}
