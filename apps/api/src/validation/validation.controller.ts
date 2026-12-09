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
  Res,
  UseGuards,
} from '@nestjs/common';

interface SvgResponseLike {
  status: (code: number) => unknown;
  setHeader: (name: string, value: string) => void;
  send: (body: string) => unknown;
}
import { Throttle } from '@nestjs/throttler';
import {
  createImprovementSchema,
  createTestCampaignSchema,
  createTestMissionSchema,
  createTestSubmissionSchema,
  listValidationCampaignsQuerySchema,
  retestImprovementSchema,
  reviewTestSubmissionSchema,
  type CreateImprovementInput,
  type CreateTestCampaignInput,
  type CreateTestMissionInput,
  type CreateTestSubmissionInput,
  type ListValidationCampaignsQuery,
  type RetestImprovementInput,
  type ReviewTestSubmissionInput,
} from '@innovanta/validators';
import type { AuthenticatedUser } from '../auth/auth.constants';
import { CurrentUser } from '../auth/current-user.decorator';
import { OptionalAuthGuard, SessionAuthGuard } from '../auth/session-auth.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { ValidationService } from './validation.service';

@Controller('validation')
export class ValidationController {
  constructor(
    @Inject(ValidationService) private readonly validationService: ValidationService,
  ) {}

  @Get('campaigns')
  @UseGuards(OptionalAuthGuard)
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  listCampaigns(
    @CurrentUser() user: AuthenticatedUser | undefined,
    @Query(new ZodValidationPipe(listValidationCampaignsQuerySchema))
    query: ListValidationCampaignsQuery,
  ) {
    return this.validationService.listCampaigns(query, user?.id);
  }

  @Get('campaigns/:id')
  @UseGuards(OptionalAuthGuard)
  getCampaign(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser | undefined,
  ) {
    return this.validationService.getCampaignById(id, user?.id);
  }

  @Get('campaigns/:id/report')
  @UseGuards(OptionalAuthGuard)
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  getCampaignReport(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser | undefined,
  ) {
    return this.validationService.getCampaignReport(id, user?.id);
  }

  @Get('campaigns/:id/verify')
  @UseGuards(OptionalAuthGuard)
  verifyCampaignProof(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('fingerprint') fingerprint: string | undefined,
    @CurrentUser() user: AuthenticatedUser | undefined,
  ) {
    return this.validationService.verifyCampaignProof(id, fingerprint, user?.id);
  }

  @Get('campaigns/:id/triage')
  @UseGuards(OptionalAuthGuard)
  getCampaignTriage(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser | undefined,
  ) {
    return this.validationService.getCampaignTriage(id, user?.id);
  }

  @Post('campaigns')
  @UseGuards(SessionAuthGuard)
  createCampaign(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createTestCampaignSchema)) body: CreateTestCampaignInput,
  ) {
    return this.validationService.createCampaign(user.id, body);
  }

  @Post('campaigns/:id/missions')
  @UseGuards(SessionAuthGuard)
  addMission(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createTestMissionSchema)) body: CreateTestMissionInput,
  ) {
    return this.validationService.addMission(id, user.id, body);
  }

  @Post('campaigns/:id/publish')
  @UseGuards(SessionAuthGuard)
  publishCampaign(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.validationService.publishCampaign(id, user.id);
  }

  @Post('campaigns/:id/close')
  @UseGuards(SessionAuthGuard)
  closeCampaign(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.validationService.closeCampaign(id, user.id);
  }

  @Post('campaigns/:id/submissions')
  @UseGuards(SessionAuthGuard)
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  submitFindings(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createTestSubmissionSchema)) body: CreateTestSubmissionInput,
  ) {
    return this.validationService.submitFindings(id, user.id, body);
  }

  @Patch('submissions/:id/review')
  @UseGuards(SessionAuthGuard)
  reviewSubmission(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(reviewTestSubmissionSchema)) body: ReviewTestSubmissionInput,
  ) {
    return this.validationService.reviewSubmission(id, user.id, body);
  }

  @Post('campaigns/:id/improvements')
  @UseGuards(SessionAuthGuard)
  logImprovement(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createImprovementSchema)) body: CreateImprovementInput,
  ) {
    return this.validationService.logImprovement(id, user.id, body);
  }

  @Post('improvements/:id/retest')
  @UseGuards(SessionAuthGuard)
  retestImprovement(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(retestImprovementSchema)) body: RetestImprovementInput,
  ) {
    return this.validationService.retestImprovement(id, user.id, body);
  }

  @Get('impact/:identifier')
  @UseGuards(OptionalAuthGuard)
  getImpact(
    @Param('identifier') identifier: string,
    @CurrentUser() user: AuthenticatedUser | undefined,
  ) {
    return this.validationService.getImpactByIdentifier(identifier, user?.id);
  }

  @Get('leaderboard')
  @UseGuards(OptionalAuthGuard)
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  getLeaderboard(@Query('limit') limitRaw?: string) {
    const parsed = limitRaw !== undefined ? Number(limitRaw) : undefined;
    return this.validationService.getLeaderboard(parsed);
  }

  @Get('credits')
  @UseGuards(SessionAuthGuard)
  getCredits(@CurrentUser() user: AuthenticatedUser) {
    return this.validationService.getCredits(user.id);
  }

  @Get('momentum')
  @UseGuards(SessionAuthGuard)
  getMomentum(@CurrentUser() user: AuthenticatedUser) {
    return this.validationService.getMomentum(user.id);
  }

  @Get('campaigns/:id/badge.svg')
  async getCampaignBadgeSvg(@Param('id') id: string, @Res() res: SvgResponseLike) {
    const { found, svg } = await this.validationService.getCampaignBadgeSvg(id);
    res.status(found ? 200 : 404);
    res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(svg);
  }

  @Get('badge/:username.svg')
  async getBadgeSvg(@Param('username') username: string, @Res() res: SvgResponseLike) {
    const { found, svg } = await this.validationService.getBadgeSvgByUsername(username);
    res.status(found ? 200 : 404);
    res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(svg);
  }
}
