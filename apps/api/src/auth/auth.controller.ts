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
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import type { RealtimeTokenResponse } from '@innovanta/api-contracts';
import { ApiOkResponse, ApiOperation } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { randomBytes } from 'node:crypto';
import {
  changePasswordSchema,
  confirmPasswordResetSchema,
  loginSchema,
  registerSchema,
  requestPasswordResetSchema,
  type ChangePasswordInput,
  type ConfirmPasswordResetInput,
  type LoginInput,
  type RegisterInput,
  type RequestPasswordResetInput,
} from '@innovanta/validators';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import {
  SESSION_TTL_MS,
  extractSessionCookie,
  parseCookieHeader,
  serializeCsrfCookie,
  serializeSessionCookie,
  type AuthenticatedRequest,
  type AuthenticatedUser,
  type CookieResponseLike,
} from './auth.constants';
import { AuthService } from './auth.service';
import { CurrentUser } from './current-user.decorator';
import { RealtimeTicketService } from './realtime-ticket.service';
import { SessionAuthGuard } from './session-auth.guard';

@Controller('auth')
export class AuthController {
  constructor(
    @Inject(AuthService) private readonly authService: AuthService,
    @Inject(RealtimeTicketService) private readonly realtimeTickets: RealtimeTicketService,
  ) {}

  @Get('csrf')
  getCsrfToken(@Res({ passthrough: true }) res: CookieResponseLike) {
    const csrfToken = randomBytes(32).toString('base64url');
    res.setHeader(
      'Set-Cookie',
      serializeCsrfCookie(csrfToken, Math.floor(SESSION_TTL_MS / 1000)),
    );
    return { csrfToken };
  }

  @Post('register')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  async register(
    @Body(new ZodValidationPipe(registerSchema)) body: RegisterInput,
    @Req() req: AuthenticatedRequest,
    @Res({ passthrough: true }) res: CookieResponseLike,
  ) {
    const userAgent =
      typeof req.headers?.['user-agent'] === 'string' ? req.headers['user-agent'] : undefined;
    const { user, token } = await this.authService.register(body, userAgent);
    res.setHeader('Set-Cookie', serializeSessionCookie(token, Math.floor(SESSION_TTL_MS / 1000)));
    return { user };
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  async login(
    @Body(new ZodValidationPipe(loginSchema)) body: LoginInput,
    @Req() req: AuthenticatedRequest,
    @Res({ passthrough: true }) res: CookieResponseLike,
  ) {
    const userAgent =
      typeof req.headers?.['user-agent'] === 'string' ? req.headers['user-agent'] : undefined;
    const { user, token } = await this.authService.login(body, userAgent);
    res.setHeader('Set-Cookie', serializeSessionCookie(token, Math.floor(SESSION_TTL_MS / 1000)));
    return { user };
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  async logout(
    @Req() req: AuthenticatedRequest,
    @Res({ passthrough: true }) res: CookieResponseLike,
  ) {
    const cookies = parseCookieHeader(req.headers?.cookie);
    await this.authService.logout(extractSessionCookie(cookies));
    res.setHeader('Set-Cookie', serializeSessionCookie('', 0));
    return { loggedOut: true };
  }

  @Get('me')
  @UseGuards(SessionAuthGuard)
  async me(@CurrentUser() user: AuthenticatedUser) {
    return { user: await this.authService.getMe(user.id) };
  }

  @Get('sessions')
  @UseGuards(SessionAuthGuard)
  listSessions(@CurrentUser() user: AuthenticatedUser) {
    return this.authService.listSessions(user.id);
  }

  @Delete('sessions/:id')
  @UseGuards(SessionAuthGuard)
  revokeSession(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.authService.revokeSession(id, user.id);
  }

  @Post('change-password')
  @HttpCode(HttpStatus.OK)
  @UseGuards(SessionAuthGuard)
  async changePassword(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(changePasswordSchema)) body: ChangePasswordInput,
    @Req() req: AuthenticatedRequest,
    @Res({ passthrough: true }) res: CookieResponseLike,
  ) {
    const userAgent =
      typeof req.headers?.['user-agent'] === 'string' ? req.headers['user-agent'] : undefined;
    const { changed, token } = await this.authService.changePassword(user.id, body, userAgent);
    res.setHeader('Set-Cookie', serializeSessionCookie(token, Math.floor(SESSION_TTL_MS / 1000)));
    return { changed };
  }

  @Post('realtime-token')
  @HttpCode(HttpStatus.OK)
  @UseGuards(SessionAuthGuard)
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @ApiOperation({ summary: 'Issue a 30s single-use Socket.IO handshake ticket' })
  @ApiOkResponse({ description: 'Short-lived single-use realtime handshake ticket' })
  issueRealtimeToken(@CurrentUser() user: AuthenticatedUser): Promise<RealtimeTokenResponse> {
    if (!user.sessionId) {
      throw new UnauthorizedException({
        code: 'UNAUTHORIZED',
        message: 'Active session is required for realtime authentication.',
      });
    }
    return this.realtimeTickets.issueRealtimeToken(user.id, user.sessionId);
  }

  @Post('password-reset/request')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  requestPasswordReset(
    @Body(new ZodValidationPipe(requestPasswordResetSchema)) body: RequestPasswordResetInput,
  ) {
    return this.authService.requestPasswordReset(body);
  }

  @Post('password-reset/confirm')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  confirmPasswordReset(
    @Body(new ZodValidationPipe(confirmPasswordResetSchema)) body: ConfirmPasswordResetInput,
  ) {
    return this.authService.confirmPasswordReset(body);
  }
}
