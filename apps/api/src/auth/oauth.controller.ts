import { Controller, Get, Inject, Query, Req, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  SESSION_TTL_MS,
  parseCookieHeader,
  serializeSessionCookie,
  type AuthenticatedRequest,
} from './auth.constants';
import { OAUTH_STATE_COOKIE_NAME, OAuthFlowError, OAuthService } from './oauth.service';

interface RedirectResponseLike {
  setHeader(name: string, value: string | string[]): void;
  status(code: number): RedirectResponseLike;
  redirect(url: string): void;
}

@Controller('auth')
export class OAuthController {
  constructor(@Inject(OAuthService) private readonly oauthService: OAuthService) {}

  @Get('providers')
  getProviders() {
    return this.oauthService.getProvidersStatus();
  }

  @Get('oauth/google')
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  async startGoogle(@Res() res: RedirectResponseLike) {
    try {
      const { redirectUrl, stateCookie } = await this.oauthService.beginGoogleAuthorization();
      res.setHeader('Set-Cookie', stateCookie);
      res.status(302).redirect(redirectUrl);
    } catch (err) {
      this.redirectWithOAuthError(res, err);
    }
  }

  @Get('oauth/google/callback')
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  async googleCallback(
    @Query('code') code: string | undefined,
    @Query('state') state: string | undefined,
    @Query('error') error: string | undefined,
    @Req() req: AuthenticatedRequest,
    @Res() res: RedirectResponseLike,
  ) {
    try {
      const cookies = parseCookieHeader(req.headers?.cookie);
      const userAgent =
        typeof req.headers?.['user-agent'] === 'string' ? req.headers['user-agent'] : undefined;
      const { token, redirectTo } = await this.oauthService.completeGoogleCallback({
        code,
        state,
        error,
        cookieValue: cookies[OAUTH_STATE_COOKIE_NAME],
        userAgent,
      });
      res.setHeader('Set-Cookie', [
        this.oauthService.serializeStateCookie('', 0),
        serializeSessionCookie(token, Math.floor(SESSION_TTL_MS / 1000)),
      ]);
      res.status(302).redirect(redirectTo);
    } catch (err) {
      res.setHeader('Set-Cookie', this.oauthService.serializeStateCookie('', 0));
      this.redirectWithOAuthError(res, err);
    }
  }

  @Get('oauth/github')
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  async startGithub(@Res() res: RedirectResponseLike) {
    try {
      const { redirectUrl, stateCookie } = await this.oauthService.beginGithubAuthorization();
      res.setHeader('Set-Cookie', stateCookie);
      res.status(302).redirect(redirectUrl);
    } catch (err) {
      this.redirectWithOAuthError(res, err);
    }
  }

  @Get('oauth/github/callback')
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  async githubCallback(
    @Query('code') code: string | undefined,
    @Query('state') state: string | undefined,
    @Query('error') error: string | undefined,
    @Req() req: AuthenticatedRequest,
    @Res() res: RedirectResponseLike,
  ) {
    try {
      const cookies = parseCookieHeader(req.headers?.cookie);
      const userAgent =
        typeof req.headers?.['user-agent'] === 'string' ? req.headers['user-agent'] : undefined;
      const { token, redirectTo } = await this.oauthService.completeGithubCallback({
        code,
        state,
        error,
        cookieValue: cookies[OAUTH_STATE_COOKIE_NAME],
        userAgent,
      });
      res.setHeader('Set-Cookie', [
        this.oauthService.serializeStateCookie('', 0),
        serializeSessionCookie(token, Math.floor(SESSION_TTL_MS / 1000)),
      ]);
      res.status(302).redirect(redirectTo);
    } catch (err) {
      res.setHeader('Set-Cookie', this.oauthService.serializeStateCookie('', 0));
      this.redirectWithOAuthError(res, err);
    }
  }

  private redirectWithOAuthError(res: RedirectResponseLike, err: unknown) {
    const { webUrl } = this.oauthService.getPublicUrls();
    const code = err instanceof OAuthFlowError ? err.reasonCode : 'oauth_failed';
    res.status(302).redirect(`${webUrl}/auth?oauthError=${encodeURIComponent(code)}`);
  }
}
