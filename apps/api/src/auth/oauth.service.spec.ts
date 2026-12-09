import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CacheService } from '../cache/cache.service';
import type { PrismaService } from '../prisma/prisma.service';
import type { AuthService } from './auth.service';
import { OAuthFlowError, OAuthService } from './oauth.service';

describe('OAuthService (AES-256-GCM Token Crypto, PKCE State & Verified-Email Linking)', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('encrypts and decrypts GitHub OAuth access tokens with AES-256-GCM and rejects tampering', () => {
    vi.stubEnv('SESSION_SECRET', '0123456789abcdef0123456789abcdef');
    const service = new OAuthService({} as PrismaService, {} as AuthService);
    const rawToken = 'gho_testTokenSecret1234567890';

    const enc = service.encryptToken(rawToken);
    expect(enc.startsWith('v1:')).toBe(true);
    expect(enc).not.toContain(rawToken);
    expect(service.decryptToken(enc)).toBe(rawToken);

    const parts = enc.split(':');
    const tampered = `${parts[0]}:${parts[1]}:${parts[2]}:AAAA${parts[3]?.slice(4) ?? ''}`;
    expect(() => service.decryptToken(tampered)).toThrow();
  });

  it('validates signed OAuth state and rejects state mismatch or expired cookies', () => {
    vi.stubEnv('SESSION_SECRET', '0123456789abcdef0123456789abcdef');
    const service = new OAuthService({} as PrismaService, {} as AuthService);

    const { state, codeChallenge, cookieValue } = service.createSignedState('google', true);
    expect(state.length).toBeGreaterThanOrEqual(24);
    expect(codeChallenge).toBeTruthy();

    const verified = service.verifySignedState('google', cookieValue, state);
    expect(verified.provider).toBe('google');
    expect(verified.codeVerifier).toBeTruthy();

    expect(() => service.verifySignedState('google', cookieValue, 'wrong-state')).toThrowError(
      OAuthFlowError,
    );
    expect(() => service.verifySignedState('github', cookieValue, state)).toThrowError(
      OAuthFlowError,
    );
    expect(() => service.verifySignedState('google', 'tampered.sig', state)).toThrowError(
      OAuthFlowError,
    );
  });

  it('reports configured OAuth provider availability and generates same-origin WEB_PUBLIC_URL callback URIs', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('WEB_PUBLIC_URL', 'https://foundersdock.vercel.app');
    vi.stubEnv('GOOGLE_CLIENT_ID', '');
    vi.stubEnv('GOOGLE_CLIENT_SECRET', '');
    vi.stubEnv('GITHUB_CLIENT_ID', 'gh-id');
    vi.stubEnv('GITHUB_CLIENT_SECRET', 'gh-secret');

    const service = new OAuthService({} as PrismaService, {} as AuthService);
    expect(service.getProvidersStatus()).toEqual({
      google: false,
      github: true,
      callbackUrls: {
        google: 'https://foundersdock.vercel.app/api/v1/auth/oauth/google/callback',
        github: 'https://foundersdock.vercel.app/api/v1/auth/oauth/github/callback',
      },
    });
    await expect(service.beginGoogleAuthorization()).rejects.toThrowError(OAuthFlowError);

    const ghAuth = await service.beginGithubAuthorization();
    expect(ghAuth.redirectUrl).toContain('https://github.com/login/oauth/authorize');
    expect(ghAuth.redirectUrl).toContain(
      encodeURIComponent('https://foundersdock.vercel.app/api/v1/auth/oauth/github/callback'),
    );

    vi.stubEnv('NODE_ENV', 'production');
    expect(service.getProvidersStatus()).toEqual({ google: false, github: true });
  });

  it('links verified email to an existing active user and rejects unverified OAuth emails', async () => {
    vi.stubEnv('SESSION_SECRET', '0123456789abcdef0123456789abcdef');
    vi.stubEnv('GOOGLE_CLIENT_ID', 'g-id');
    vi.stubEnv('GOOGLE_CLIENT_SECRET', 'g-secret');
    vi.stubEnv('GITHUB_CLIENT_ID', 'gh-id');
    vi.stubEnv('GITHUB_CLIENT_SECRET', 'gh-secret');

    const oAuthFindUnique = vi.fn().mockResolvedValue(null);
    const oAuthCreate = vi.fn().mockResolvedValue({ id: 'oa-1' });
    const userFindFirst = vi.fn().mockResolvedValue({
      id: 'user-existing',
      email: 'builder@example.com',
      isActive: true,
      deletedAt: null,
      profile: { id: 'prof-1', username: 'builder' },
    });
    const issueSession = vi.fn().mockResolvedValue('session-tok-123');

    const prisma = {
      oAuthAccount: { findUnique: oAuthFindUnique, create: oAuthCreate },
      user: { findFirst: userFindFirst },
    } as unknown as PrismaService;

    const service = new OAuthService(prisma, { issueSession } as unknown as AuthService);

    // 1. Unverified Google email must be rejected
    const { state: gState, cookieValue: gCookie } = service.createSignedState('google', true);
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ access_token: 'g-access' }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({
            sub: 'google-123',
            email: 'builder@example.com',
            email_verified: false,
          }),
        }),
    );

    await expect(
      service.completeGoogleCallback({
        code: 'code-1',
        state: gState,
        cookieValue: gCookie,
      }),
    ).rejects.toMatchObject({ reasonCode: 'email_not_verified' });
    expect(oAuthCreate).not.toHaveBeenCalled();

    // 2. Verified GitHub email links existing active user and encrypts access token
    const { state: ghState, cookieValue: ghCookie } = service.createSignedState('github', false);
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ access_token: 'gho_secret_token' }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({
            id: 4242,
            login: 'octobuilder',
            name: 'Octo Builder',
            avatar_url: 'https://avatars.githubusercontent.com/u/4242',
            html_url: 'https://github.com/octobuilder',
          }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: async () => [
            { email: 'unverified@example.com', primary: false, verified: false },
            { email: 'Builder@Example.com', primary: true, verified: true },
          ],
        }),
    );

    const res = await service.completeGithubCallback({
      code: 'code-2',
      state: ghState,
      cookieValue: ghCookie,
    });

    expect(oAuthCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId: 'user-existing',
        provider: 'github',
        providerAccountId: '4242',
        providerUsername: 'octobuilder',
        accessTokenEnc: expect.stringMatching(/^v1:/),
      }),
    });
    expect(res.token).toBe('session-tok-123');
    expect(res.redirectTo).toBe('http://localhost:3000/validate');
  });

  it('SEC-04: rejects OAuth state replay using single-use Redis GETDEL nonce consumption', async () => {
    vi.stubEnv('SESSION_SECRET', '0123456789abcdef0123456789abcdef');
    vi.stubEnv('GOOGLE_CLIENT_ID', 'g-id');
    vi.stubEnv('GOOGLE_CLIENT_SECRET', 'g-secret');

    const redisStore = new Map<string, string>();
    const cache = {
      getClient: () => ({
        set: vi.fn(async (key: string, val: string) => {
          redisStore.set(key, val);
          return 'OK';
        }),
        getdel: vi.fn(async (key: string) => {
          const val = redisStore.get(key) ?? null;
          redisStore.delete(key);
          return val;
        }),
      }),
    } as unknown as CacheService;

    const prisma = {
      oAuthAccount: { findUnique: vi.fn().mockResolvedValue(null), create: vi.fn() },
      user: {
        findFirst: vi.fn().mockResolvedValue({
          id: 'user-replay-1',
          email: 'replay@example.com',
          isActive: true,
          deletedAt: null,
          profile: { id: 'prof-1', username: 'replay' },
        }),
      },
    } as unknown as PrismaService;

    const service = new OAuthService(
      prisma,
      { issueSession: vi.fn().mockResolvedValue('tok-1') } as unknown as AuthService,
      cache,
    );

    const { redirectUrl, stateCookie } = await service.beginGoogleAuthorization();
    const state = new URL(redirectUrl).searchParams.get('state')!;
    const rawCookieValue = decodeURIComponent(
      stateCookie.split(';')[0]!.split('=').slice(1).join('='),
    );
    expect(redisStore.size).toBe(1);

    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce({ ok: true, json: async () => ({ access_token: 'g-tok' }) })
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({
            sub: 'g-sub-1',
            email: 'replay@example.com',
            email_verified: true,
          }),
        }),
    );

    const first = await service.completeGoogleCallback({
      code: 'code-ok',
      state,
      cookieValue: rawCookieValue,
    });
    expect(first.token).toBe('tok-1');
    expect(redisStore.size).toBe(0);

    // Replay with exact same code, state, and cookie must be blocked
    await expect(
      service.completeGoogleCallback({
        code: 'code-ok',
        state,
        cookieValue: rawCookieValue,
      }),
    ).rejects.toMatchObject({ reasonCode: 'invalid_state' });
  });
});
