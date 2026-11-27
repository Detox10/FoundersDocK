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
  createApplicationSchema,
  createOpportunitySchema,
  discoveryQuerySchema,
  updateApplicationStatusSchema,
  type CreateApplicationInput,
  type CreateOpportunityInput,
  type DiscoveryQuery,
  type UpdateApplicationStatusInput,
} from '@innovanta/validators';
import type { AuthenticatedUser } from '../auth/auth.constants';
import { CurrentUser } from '../auth/current-user.decorator';
import { OptionalAuthGuard, SessionAuthGuard } from '../auth/session-auth.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { OpportunitiesService } from './opportunities.service';

@Controller('opportunities')
export class OpportunitiesController {
  constructor(
    @Inject(OpportunitiesService) private readonly opportunitiesService: OpportunitiesService,
  ) {}

  @Get()
  listOpenOpportunities(
    @Query(new ZodValidationPipe(discoveryQuerySchema)) query: DiscoveryQuery,
  ) {
    return this.opportunitiesService.listOpenOpportunities(query);
  }

  @Get(':id')
  @UseGuards(OptionalAuthGuard)
  getOpportunity(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser | undefined,
  ) {
    return this.opportunitiesService.getOpportunityById(id, user?.id);
  }

  @Post()
  @UseGuards(SessionAuthGuard)
  createOpportunity(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createOpportunitySchema)) body: CreateOpportunityInput,
  ) {
    return this.opportunitiesService.createOpportunity(user.id, body);
  }

  @Post(':id/applications')
  @UseGuards(SessionAuthGuard)
  apply(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createApplicationSchema)) body: CreateApplicationInput,
  ) {
    return this.opportunitiesService.apply(id, user.id, body);
  }

  @Get(':id/applications')
  @UseGuards(SessionAuthGuard)
  listApplications(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.opportunitiesService.listApplications(id, user.id);
  }

  @Patch(':id/applications/:applicationId')
  @UseGuards(SessionAuthGuard)
  updateApplicationStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('applicationId', ParseUUIDPipe) applicationId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(updateApplicationStatusSchema))
    body: UpdateApplicationStatusInput,
  ) {
    return this.opportunitiesService.updateApplicationStatus(id, applicationId, user.id, body);
  }
}
