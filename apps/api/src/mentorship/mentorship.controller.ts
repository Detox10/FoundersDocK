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
import {
  createMentorshipRequestSchema,
  discoveryQuerySchema,
  type CreateMentorshipRequestInput,
  type DiscoveryQuery,
} from '@innovanta/validators';
import type { AuthenticatedUser } from '../auth/auth.constants';
import { CurrentUser } from '../auth/current-user.decorator';
import { SessionAuthGuard } from '../auth/session-auth.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { MentorshipService } from './mentorship.service';

@Controller()
export class MentorshipController {
  constructor(
    @Inject(MentorshipService) private readonly mentorshipService: MentorshipService,
  ) {}

  @Get('mentors')
  listMentors(@Query(new ZodValidationPipe(discoveryQuerySchema)) query: DiscoveryQuery) {
    return this.mentorshipService.listMentors(query);
  }

  @Get('mentorships')
  @UseGuards(SessionAuthGuard)
  listMySessions(@CurrentUser() user: AuthenticatedUser) {
    return this.mentorshipService.listMySessions(user.id);
  }

  @Post('mentorships')
  @UseGuards(SessionAuthGuard)
  requestSession(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createMentorshipRequestSchema))
    body: CreateMentorshipRequestInput,
  ) {
    return this.mentorshipService.requestSession(user.id, body);
  }

  @Post('mentorships/:id/accept')
  @HttpCode(HttpStatus.OK)
  @UseGuards(SessionAuthGuard)
  accept(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.mentorshipService.respond(id, user.id, 'accept');
  }

  @Post('mentorships/:id/decline')
  @HttpCode(HttpStatus.OK)
  @UseGuards(SessionAuthGuard)
  decline(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.mentorshipService.respond(id, user.id, 'decline');
  }
}
