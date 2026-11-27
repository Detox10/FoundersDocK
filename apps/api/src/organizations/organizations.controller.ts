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
  addOrganizationMemberSchema,
  createOrganizationSchema,
  discoveryQuerySchema,
  type AddOrganizationMemberInput,
  type CreateOrganizationInput,
  type DiscoveryQuery,
} from '@innovanta/validators';
import type { AuthenticatedUser } from '../auth/auth.constants';
import { CurrentUser } from '../auth/current-user.decorator';
import { SessionAuthGuard } from '../auth/session-auth.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { OrganizationsService } from './organizations.service';

@Controller('organizations')
export class OrganizationsController {
  constructor(
    @Inject(OrganizationsService) private readonly organizationsService: OrganizationsService,
  ) {}

  @Get()
  list(@Query(new ZodValidationPipe(discoveryQuerySchema)) query: DiscoveryQuery) {
    return this.organizationsService.listOrganizations(query);
  }

  @Post()
  @UseGuards(SessionAuthGuard)
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createOrganizationSchema)) body: CreateOrganizationInput,
  ) {
    return this.organizationsService.createOrganization(user.id, body);
  }

  @Post(':id/members')
  @UseGuards(SessionAuthGuard)
  addMember(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(addOrganizationMemberSchema)) body: AddOrganizationMemberInput,
  ) {
    return this.organizationsService.addMember(id, user.id, body);
  }
}
