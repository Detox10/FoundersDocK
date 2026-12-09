import { Body, Controller, Get, Inject, Param, Post, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  createCohortSchema,
  joinCohortSchema,
  type CreateCohortInput,
  type JoinCohortInput,
} from '@innovanta/validators';
import type { AuthenticatedUser } from '../auth/auth.constants';
import { CurrentUser } from '../auth/current-user.decorator';
import { OptionalAuthGuard, SessionAuthGuard } from '../auth/session-auth.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { CohortsService } from './cohorts.service';

@Controller('cohorts')
export class CohortsController {
  constructor(@Inject(CohortsService) private readonly cohortsService: CohortsService) {}

  @Post()
  @UseGuards(SessionAuthGuard)
  createCohort(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createCohortSchema)) body: CreateCohortInput,
  ) {
    return this.cohortsService.createCohort(user.id, body);
  }

  @Get()
  @UseGuards(SessionAuthGuard)
  listMyCohorts(@CurrentUser() user: AuthenticatedUser) {
    return this.cohortsService.listMyCohorts(user.id);
  }

  @Post('join')
  @UseGuards(SessionAuthGuard)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  joinCohort(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(joinCohortSchema)) body: JoinCohortInput,
  ) {
    return this.cohortsService.joinCohort(user.id, body);
  }

  @Get(':slug')
  @UseGuards(OptionalAuthGuard)
  getCohortBySlug(
    @Param('slug') slug: string,
    @CurrentUser() user: AuthenticatedUser | undefined,
  ) {
    return this.cohortsService.getCohortBySlug(slug, user?.id);
  }
}
