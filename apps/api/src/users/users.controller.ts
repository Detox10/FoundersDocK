import { Body, Controller, Get, Inject, Param, Patch, Query, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  discoveryQuerySchema,
  updateProfileSchema,
  type DiscoveryQuery,
  type UpdateProfileInput,
} from '@innovanta/validators';
import type { AuthenticatedUser } from '../auth/auth.constants';
import { CurrentUser } from '../auth/current-user.decorator';
import { OptionalAuthGuard, SessionAuthGuard } from '../auth/session-auth.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { UsersService } from './users.service';

@Controller('profiles')
export class UsersController {
  constructor(@Inject(UsersService) private readonly usersService: UsersService) {}

  @Get('me')
  @UseGuards(SessionAuthGuard)
  getMyProfile(@CurrentUser() user: AuthenticatedUser) {
    return this.usersService.getMyProfile(user.id);
  }

  @Patch('me')
  @UseGuards(SessionAuthGuard)
  updateMyProfile(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(updateProfileSchema)) body: UpdateProfileInput,
  ) {
    return this.usersService.updateMyProfile(user.id, body);
  }

  @Get()
  @UseGuards(OptionalAuthGuard)
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  discoverProfiles(
    @CurrentUser() user: AuthenticatedUser | undefined,
    @Query(new ZodValidationPipe(discoveryQuerySchema)) query: DiscoveryQuery,
  ) {
    return this.usersService.discoverProfiles(user?.id, query);
  }

  @Get(':identifier')
  @UseGuards(OptionalAuthGuard)
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  getPublicProfile(
    @Param('identifier') identifier: string,
    @CurrentUser() user: AuthenticatedUser | undefined,
  ) {
    return this.usersService.getPublicProfile(identifier, user?.id);
  }
}
