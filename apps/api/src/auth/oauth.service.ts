import {
  Inject,
  Injectable,
  InternalServerErrorException,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';
import { safePublicUrlSchema } from '@innovanta/validators';
import { CacheService } from '../cache/cache.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService } from './auth.service';

export type OAuthProvider = 'google' | 'github';

interface OAuthStatePayload {
  provider: OAuthProvider;
  state: string;
  nonce: string;
  codeVerifier?: string;
  exp: number;
}

interface VerifiedOAuthProfile {
  provider: OAuthProvider;
  providerAccountId: string;
  providerUsername?: string;
  email: string;
  displayName: string;
  avatarUrl?: string;
  bio?: string;
  portfolioUrl?: string;
  accessTokenEnc?: string;
}

export const OAUTH_STATE_COOKIE_NAME = 'innovanta_oauth_state';
const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;
const OAUTH_STATE_TTL_SECONDS = 600;
const OAUTH_FETCH_TIMEOUT_MS = 10_000;
const MAX_MEMORY_OAUTH_NONCES = 10_000;
const DELETED_EMAIL_SUFFIX = '@deleted.foundersdock.invalid';

export class OAuthFlowError extends Error {
  constructor(
    public readonly reasonCode:
      | 'provider_not_configured'
      | 'oauth_cancelled'
      | 'access_denied'
      | 'invalid_state'
      | 'email_not_verified'
      | 'account_disabled'
      | 'oauth_failed',
    message?: string,
  ) {
    super(message ?? reasonCode);
    this.name = 'OAuthFlowError';
  }
}

@Injectable()
export class OAuthService {
  private readonly memoryNonces = new Map<string, number>();

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuthService) private readonly authService: AuthService,
    @Optional() @Inject(CacheService) private readonly cache?: CacheService,
  ) {}

  private getSecretBase(): string {
    const configured = process.env.SESSION_SECRET?.trim();
    if (configured) {
      return configured;
    }
    if (process.env.NODE_ENV === 'production') {
      throw new InternalServerErrorException('SESSION_SECRET is not configured.');
    }
    return 'dev-local-fallback-proof-secret';
  }

  private getAesKey(): Buffer {
    return createHash('sha256')
      .update(`foundersdock:oauth-token:v1:${this.getSecretBase()}`)
      .digest();
  }

  private getStateHmacKey(): Buffer {
    return createHash('sha256')
      .update(`foundersdock:oauth-state:v1:${this.getSecretBase()}`)
      .digest();
  }

  getPublicUrls(): { apiUrl: string; webUrl: string; callbackBaseUrl: string } {
    const apiRaw = process.env.API_PUBLIC_URL?.trim();
    const webRaw = process.env.WEB_PUBLIC_URL?.trim();
    const fallbackOrigin = process.env.WEB_ORIGIN?.split(',')[0]?.trim();
    const webUrl = (webRaw || fallbackOrigin || 'http://localhost:3000').replace(/\/+$/, '');
    const callbackOverride = process.env.OAUTH_CALLBACK_BASE_URL?.trim();
    return {
      apiUrl: (apiRaw || 'http://localhost:4000').replace(/\/+$/, ''),
      webUrl,
      callbackBaseUrl: (callbackOverride || webUrl).replace(/\/+$/, ''),
    };
  }

  getCallbackUrl(provider: OAuthProvider): string {
    const { callbackBaseUrl } = this.getPublicUrls();
    return `${callbackBaseUrl}/api/v1/auth/oauth/${provider}/callback`;
  }

  getProvidersStatus(): {
    google: boolean;
    github: boolean;
    callbackUrls?: { google: string; github: string };
  } {
    const google = Boolean(
      process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim(),
    );
    const github = Boolean(
      process.env.GITHUB_CLIENT_ID?.trim() && process.env.GITHUB_CLIENT_SECRET?.trim(),
    );
    if (process.env.NODE_ENV === 'production') {
      return { google, github };
    }
    return {
      google,
      github,
      callbackUrls: {
        google: this.getCallbackUrl('google'),
        github: this.getCallbackUrl('github'),
      },
    };
  }

  encryptToken(plaintext: string): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.getAesKey(), iv);
    const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `v1:${iv.toString('base64url')}:${tag.toString('base64url')}:${encrypted.toString('base64url')}`;
  }

  decryptToken(ciphertext: string): string {
    const parts = ciphertext.split(':');
    if (parts.length !== 4 || parts[0] !== 'v1') {
      throw new Error('Malformed encrypted OAuth token.');
    }
    const [, ivB64, tagB64, dataB64] = parts as [string, string, string, string];
    const iv = Buffer.from(ivB64, 'base64url');
    const tag = Buffer.from(tagB64, 'base64url');
    const data = Buffer.from(dataB64, 'base64url');
    const decipher = createDecipheriv('aes-256-gcm', this.getAesKey(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
  }

  serializeStateCookie(value: string, maxAgeSeconds: number): string {
    const isProd = process.env.NODE_ENV === 'production';
    const attrs = [
      `${OAUTH_STATE_COOKIE_NAME}=${encodeURIComponent(value)}`,
      'Path=/',
      'HttpOnly',
      'SameSite=Lax',
      `Max-Age=${maxAgeSeconds}`,
    ];
    if (isProd) {
      attrs.push('Secure');
    }
    return attrs.join('; ');
  }

  createSignedState(provider: OAuthProvider, includePkce: boolean): {
    state: string;
    nonce: string;
    codeChallenge?: string;
    cookieValue: string;
  } {
    const state = randomBytes(24).toString('base64url');
    const nonce = randomBytes(16).toString('base64url');
    const codeVerifier = includePkce ? randomBytes(32).toString('base64url') : undefined;
    const codeChallenge = codeVerifier
      ? createHash('sha256').update(codeVerifier).digest('base64url')
      : undefined;

    const exp = Date.now() + OAUTH_STATE_TTL_MS;
    const payload: OAuthStatePayload = {
      provider,
      state,
      nonce,
      ...(codeVerifier ? { codeVerifier } : {}),
      exp,
    };
    const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
    const sigB64 = createHmac('sha256', this.getStateHmacKey()).update(payloadB64).digest('base64url');

    this.pruneMemoryNonces(Date.now());
    if (this.memoryNonces.size >= MAX_MEMORY_OAUTH_NONCES) {
      const oldestKey = this.memoryNonces.keys().next().value;
      if (oldestKey) this.memoryNonces.delete(oldestKey);
    }
    this.memoryNonces.set(nonce, exp);

    return {
      state,
      nonce,
      codeChallenge,
      cookieValue: `${payloadB64}.${sigB64}`,
    };
  }

  private pruneMemoryNonces(nowMs: number): void {
    for (const [key, expMs] of this.memoryNonces.entries()) {
      if (expMs <= nowMs) {
        this.memoryNonces.delete(key);
      }
    }
  }

  private async persistStateNonce(nonce: string, provider: OAuthProvider): Promise<void> {
    const redis = this.cache?.getClient();
    if (redis) {
      try {
        await redis.set(`oauth:state:${nonce}`, provider, 'EX', OAUTH_STATE_TTL_SECONDS);
      } catch {
        // Fallback to bounded memory nonces if Redis is temporarily unavailable.
      }
    }
  }

  private async consumeStateNonce(
    nonce: string | undefined,
    expectedProvider: OAuthProvider,
  ): Promise<void> {
    if (!nonce || nonce.length < 16 || nonce.length > 128) {
      throw new OAuthFlowError('invalid_state', 'Missing OAuth state nonce.');
    }

    const redis = this.cache?.getClient();
    if (redis) {
      const key = `oauth:state:${nonce}`;
      try {
        let consumed: string | null = null;
        if (typeof redis.getdel === 'function') {
          consumed = await redis.getdel(key);
        } else if (typeof redis.multi === 'function') {
          const execRes = await redis.multi().get(key).del(key).exec();
          const first = execRes?.[0];
          if (first && !first[0] && typeof first[1] === 'string') {
            consumed = first[1];
          }
        } else {
          consumed = await redis.get(key);
          if (consumed !== null) {
            await redis.del(key);
          }
        }

        if (consumed === expectedProvider) {
          this.memoryNonces.delete(nonce);
          return;
        }
        if (consumed !== null) {
          throw new OAuthFlowError('invalid_state', 'OAuth state nonce provider mismatch.');
        }
        throw new OAuthFlowError('invalid_state', 'OAuth state already consumed or expired.');
      } catch (err) {
        if (err instanceof OAuthFlowError) {
          throw err;
        }
        // Only fall through to memory check on transient Redis connection error.
      }
    }

    const nowMs = Date.now();
    this.pruneMemoryNonces(nowMs);
    const expMs = this.memoryNonces.get(nonce);
    if (!expMs || expMs <= nowMs) {
      throw new OAuthFlowError('invalid_state', 'OAuth state already consumed or expired.');
    }
    this.memoryNonces.delete(nonce);
  }

  private async fetchWithTimeout(url: string, init: RequestInit): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), OAUTH_FETCH_TIMEOUT_MS);
    try {
      return await fetch(url, { ...init, signal: controller.signal });
    } catch {
      throw new OAuthFlowError('oauth_failed');
    } finally {
      clearTimeout(timer);
    }
  }

  verifySignedState(
    expectedProvider: OAuthProvider,
    cookieValue: string | undefined,
    queryState: string | undefined,
  ): OAuthStatePayload {
    if (!cookieValue || !queryState) {
      throw new OAuthFlowError('invalid_state', 'Missing OAuth state.');
    }
    const dotIdx = cookieValue.indexOf('.');
    if (dotIdx <= 0) {
      throw new OAuthFlowError('invalid_state', 'Malformed OAuth state.');
    }
    const payloadB64 = cookieValue.slice(0, dotIdx);
    const sigB64 = cookieValue.slice(dotIdx + 1);
    const expectedSigB64 = createHmac('sha256', this.getStateHmacKey())
      .update(payloadB64)
      .digest('base64url');

    const a = Buffer.from(sigB64);
    const b = Buffer.from(expectedSigB64);
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      throw new OAuthFlowError('invalid_state', 'Invalid OAuth signature.');
    }

    let payload: OAuthStatePayload;
    try {
      payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as OAuthStatePayload;
    } catch {
      throw new OAuthFlowError('invalid_state', 'Invalid OAuth payload.');
    }

    if (
      payload.provider !== expectedProvider ||
      typeof payload.exp !== 'number' ||
      payload.exp <= Date.now() ||
      typeof payload.nonce !== 'string' ||
      payload.nonce.length < 16
    ) {
      throw new OAuthFlowError('invalid_state', 'Expired OAuth state.');
    }

    const sa = Buffer.from(payload.state);
    const sb = Buffer.from(queryState);
    if (sa.length !== sb.length || !timingSafeEqual(sa, sb)) {
      throw new OAuthFlowError('invalid_state', 'OAuth state mismatch.');
    }

    return payload;
  }

  async beginGoogleAuthorization(): Promise<{ redirectUrl: string; stateCookie: string }> {
    const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
    if (!clientId || !clientSecret) {
      throw new OAuthFlowError('provider_not_configured');
    }

    const { state, nonce, codeChallenge, cookieValue } = this.createSignedState('google', true);
    await this.persistStateNonce(nonce, 'google');
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: this.getCallbackUrl('google'),
      response_type: 'code',
      scope: 'openid email profile',
      state,
      code_challenge: codeChallenge ?? '',
      code_challenge_method: 'S256',
      prompt: 'select_account',
    });

    return {
      redirectUrl: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
      stateCookie: this.serializeStateCookie(cookieValue, OAUTH_STATE_TTL_SECONDS),
    };
  }

  async beginGithubAuthorization(): Promise<{ redirectUrl: string; stateCookie: string }> {
    const clientId = process.env.GITHUB_CLIENT_ID?.trim();
    const clientSecret = process.env.GITHUB_CLIENT_SECRET?.trim();
    if (!clientId || !clientSecret) {
      throw new OAuthFlowError('provider_not_configured');
    }

    const { state, nonce, cookieValue } = this.createSignedState('github', false);
    await this.persistStateNonce(nonce, 'github');
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: this.getCallbackUrl('github'),
      scope: 'read:user user:email',
      state,
    });

    return {
      redirectUrl: `https://github.com/login/oauth/authorize?${params.toString()}`,
      stateCookie: this.serializeStateCookie(cookieValue, OAUTH_STATE_TTL_SECONDS),
    };
  }

  async completeGoogleCallback(params: {
    code?: string;
    state?: string;
    error?: string;
    cookieValue?: string;
    userAgent?: string;
  }): Promise<{ token: string; redirectTo: string }> {
    if (params.error) {
      throw new OAuthFlowError(params.error === 'access_denied' ? 'access_denied' : 'oauth_cancelled');
    }
    const verifiedState = this.verifySignedState('google', params.cookieValue, params.state);
    await this.consumeStateNonce(verifiedState.nonce, 'google');
    if (!params.code || !verifiedState.codeVerifier) {
      throw new OAuthFlowError('invalid_state');
    }

    const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
    if (!clientId || !clientSecret) {
      throw new OAuthFlowError('provider_not_configured');
    }

    const tokenRes = await this.fetchWithTimeout('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code: params.code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: this.getCallbackUrl('google'),
        grant_type: 'authorization_code',
        code_verifier: verifiedState.codeVerifier,
      }).toString(),
    });
    if (!tokenRes.ok) {
      throw new OAuthFlowError('oauth_failed');
    }
    const tokenData = (await tokenRes.json()) as { access_token?: string };
    if (!tokenData.access_token) {
      throw new OAuthFlowError('oauth_failed');
    }

    const userRes = await this.fetchWithTimeout('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    if (!userRes.ok) {
      throw new OAuthFlowError('oauth_failed');
    }
    const googleUser = (await userRes.json()) as {
      sub?: string;
      email?: string;
      email_verified?: boolean;
      name?: string;
      picture?: string;
    };

    if (!googleUser.sub || !googleUser.email || googleUser.email_verified !== true) {
      throw new OAuthFlowError('email_not_verified');
    }

    const avatarParsed = googleUser.picture
      ? safePublicUrlSchema.safeParse(googleUser.picture)
      : null;

    return this.signInWithVerifiedProfile(
      {
        provider: 'google',
        providerAccountId: String(googleUser.sub),
        email: googleUser.email,
        displayName:
          googleUser.name?.trim().slice(0, 80) ||
          googleUser.email.split('@')[0]?.slice(0, 80) ||
          'Builder',
        ...(avatarParsed?.success ? { avatarUrl: avatarParsed.data } : {}),
      },
      params.userAgent,
    );
  }

  async completeGithubCallback(params: {
    code?: string;
    state?: string;
    error?: string;
    cookieValue?: string;
    userAgent?: string;
  }): Promise<{ token: string; redirectTo: string }> {
    if (params.error) {
      throw new OAuthFlowError(params.error === 'access_denied' ? 'access_denied' : 'oauth_cancelled');
    }
    const verifiedState = this.verifySignedState('github', params.cookieValue, params.state);
    await this.consumeStateNonce(verifiedState.nonce, 'github');
    if (!params.code) {
      throw new OAuthFlowError('invalid_state');
    }

    const clientId = process.env.GITHUB_CLIENT_ID?.trim();
    const clientSecret = process.env.GITHUB_CLIENT_SECRET?.trim();
    if (!clientId || !clientSecret) {
      throw new OAuthFlowError('provider_not_configured');
    }

    const tokenRes = await this.fetchWithTimeout('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        client_id: clientId,
        client_secret: clientSecret,
        code: params.code,
        redirect_uri: this.getCallbackUrl('github'),
      }),
    });
    if (!tokenRes.ok) {
      throw new OAuthFlowError('oauth_failed');
    }
    const tokenData = (await tokenRes.json()) as { access_token?: string };
    if (!tokenData.access_token) {
      throw new OAuthFlowError('oauth_failed');
    }

    const ghHeaders = {
      Authorization: `Bearer ${tokenData.access_token}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'FoundersDocK',
    };

    const [ghUserRes, ghEmailsRes] = await Promise.all([
      this.fetchWithTimeout('https://api.github.com/user', { headers: ghHeaders }),
      this.fetchWithTimeout('https://api.github.com/user/emails', { headers: ghHeaders }),
    ]);

    if (!ghUserRes.ok || !ghEmailsRes.ok) {
      throw new OAuthFlowError('oauth_failed');
    }

    const ghUser = (await ghUserRes.json()) as {
      id?: number | string;
      login?: string;
      name?: string | null;
      avatar_url?: string | null;
      html_url?: string | null;
      bio?: string | null;
    };
    const ghEmails = (await ghEmailsRes.json()) as Array<{
      email?: string;
      primary?: boolean;
      verified?: boolean;
    }>;

    const primaryVerified =
      ghEmails.find((e) => e.primary === true && e.verified === true) ??
      ghEmails.find((e) => e.verified === true);

    if (!ghUser.id || !primaryVerified?.email) {
      throw new OAuthFlowError('email_not_verified');
    }

    const avatarParsed = ghUser.avatar_url ? safePublicUrlSchema.safeParse(ghUser.avatar_url) : null;
    const portfolioParsed = ghUser.html_url ? safePublicUrlSchema.safeParse(ghUser.html_url) : null;

    return this.signInWithVerifiedProfile(
      {
        provider: 'github',
        providerAccountId: String(ghUser.id),
        providerUsername: ghUser.login?.trim().slice(0, 60),
        email: primaryVerified.email,
        displayName:
          ghUser.name?.trim().slice(0, 80) || ghUser.login?.trim().slice(0, 80) || 'Builder',
        ...(avatarParsed?.success ? { avatarUrl: avatarParsed.data } : {}),
        ...(ghUser.bio?.trim() ? { bio: ghUser.bio.trim().slice(0, 500) } : {}),
        ...(portfolioParsed?.success ? { portfolioUrl: portfolioParsed.data } : {}),
        accessTokenEnc: this.encryptToken(tokenData.access_token),
      },
      params.userAgent,
    );
  }

  async signInWithVerifiedProfile(
    profile: VerifiedOAuthProfile,
    userAgent?: string,
  ): Promise<{ token: string; redirectTo: string }> {
    const normalizedEmail = profile.email.trim().toLowerCase();
    const { webUrl } = this.getPublicUrls();

    const existingOAuth = await this.prisma.oAuthAccount.findUnique({
      where: {
        provider_providerAccountId: {
          provider: profile.provider,
          providerAccountId: profile.providerAccountId,
        },
      },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            isActive: true,
            deletedAt: true,
            profile: { select: { id: true, username: true } },
          },
        },
      },
    });

    if (existingOAuth) {
      const linkedUser = existingOAuth.user;
      if (
        !linkedUser.isActive ||
        linkedUser.deletedAt !== null ||
        linkedUser.email.endsWith(DELETED_EMAIL_SUFFIX)
      ) {
        throw new OAuthFlowError('account_disabled');
      }

      if (profile.accessTokenEnc || profile.providerUsername) {
        await this.prisma.oAuthAccount.update({
          where: { id: existingOAuth.id },
          data: {
            ...(profile.providerUsername ? { providerUsername: profile.providerUsername } : {}),
            ...(profile.accessTokenEnc ? { accessTokenEnc: profile.accessTokenEnc } : {}),
          },
        });
      }

      const token = await this.authService.issueSession(linkedUser.id, userAgent);
      const nextPath = linkedUser.profile ? '/validate' : '/onboarding';
      return { token, redirectTo: `${webUrl}${nextPath}` };
    }

    const existingByEmail = await this.prisma.user.findFirst({
      where: {
        email: { equals: normalizedEmail, mode: 'insensitive' },
        deletedAt: null,
      },
      select: {
        id: true,
        email: true,
        isActive: true,
        deletedAt: true,
        profile: { select: { id: true, username: true } },
      },
    });

    if (existingByEmail) {
      if (!existingByEmail.isActive || existingByEmail.email.endsWith(DELETED_EMAIL_SUFFIX)) {
        throw new OAuthFlowError('account_disabled');
      }

      await this.prisma.oAuthAccount.create({
        data: {
          userId: existingByEmail.id,
          provider: profile.provider,
          providerAccountId: profile.providerAccountId,
          providerUsername: profile.providerUsername,
          accessTokenEnc: profile.accessTokenEnc,
        },
      });

      const token = await this.authService.issueSession(existingByEmail.id, userAgent);
      const nextPath = existingByEmail.profile ? '/validate' : '/onboarding';
      return { token, redirectTo: `${webUrl}${nextPath}` };
    }

    const createdUser = await this.prisma.$transaction(async (tx) => {
      return tx.user.create({
        data: {
          email: normalizedEmail,
          passwordHash: null,
          role: 'MEMBER',
          profile: {
            create: {
              displayName: profile.displayName,
              ...(profile.avatarUrl ? { avatarUrl: profile.avatarUrl } : {}),
              ...(profile.bio ? { bio: profile.bio } : {}),
              ...(profile.portfolioUrl ? { portfolioUrl: profile.portfolioUrl } : {}),
            },
          },
          oauthAccounts: {
            create: {
              provider: profile.provider,
              providerAccountId: profile.providerAccountId,
              providerUsername: profile.providerUsername,
              accessTokenEnc: profile.accessTokenEnc,
            },
          },
        },
        select: { id: true },
      });
    });

    const token = await this.authService.issueSession(createdUser.id, userAgent);
    return { token, redirectTo: `${webUrl}/onboarding` };
  }

  async getConnectedGithubCredentials(
    userId: string,
  ): Promise<{ username: string | null; accessToken: string | null }> {
    const account = await this.prisma.oAuthAccount.findFirst({
      where: { userId, provider: 'github' },
      select: { providerUsername: true, accessTokenEnc: true },
    });
    if (!account) {
      return { username: null, accessToken: null };
    }
    let accessToken: string | null = null;
    if (account.accessTokenEnc) {
      try {
        accessToken = this.decryptToken(account.accessTokenEnc);
      } catch {
        throw new UnauthorizedException({
          code: 'GITHUB_TOKEN_INVALID',
          message: 'Saved GitHub connection expired. Please reconnect GitHub or enter a username.',
        });
      }
    }
    return {
      username: account.providerUsername ?? null,
      accessToken,
    };
  }
}
