import { describe, expect, it } from 'vitest';
import { loadApiEnv } from './env';

describe('API Env Validation', () => {
  it('fails fast in production when DATABASE_URL or SESSION_SECRET is missing', () => {
    expect(() => loadApiEnv({ NODE_ENV: 'production' })).toThrow();
    expect(() =>
      loadApiEnv({
        NODE_ENV: 'production',
        DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/innovanta',
        SESSION_SECRET: 'too-short',
      }),
    ).toThrow();
    expect(() =>
      loadApiEnv({
        NODE_ENV: 'production',
        DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/innovanta',
        SESSION_SECRET: 'dev-secret-replace-me-with-real-value-0123456',
      }),
    ).toThrow();
    expect(() =>
      loadApiEnv({
        NODE_ENV: 'production',
        DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/innovanta',
        SESSION_SECRET: '0123456789abcdef0123456789abcdef',
        CORS_ORIGIN: '*',
      }),
    ).toThrow();
    expect(() =>
      loadApiEnv({
        NODE_ENV: 'production',
        DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/innovanta',
        SESSION_SECRET: '0123456789abcdef0123456789abcdef',
        WEB_ORIGIN: 'https://foundersdock.vercel.app, *',
      }),
    ).toThrow();
  });

  it('parses valid production and development configuration with defaults', () => {
    const devEnv = loadApiEnv({ NODE_ENV: 'development' });
    expect(devEnv.PORT).toBe(4000);
    expect(devEnv.BODY_LIMIT).toBe('256kb');
    expect(devEnv.REQUEST_TIMEOUT_MS).toBe(30000);
    expect(devEnv.TRUST_PROXY_HOPS).toBe(0);

    const prodEnv = loadApiEnv({
      NODE_ENV: 'production',
      DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/innovanta',
      SESSION_SECRET: '0123456789abcdef0123456789abcdef',
    });
    expect(prodEnv.NODE_ENV).toBe('production');
    expect(prodEnv.TRUST_PROXY_HOPS).toBe(1);

    const customProxyEnv = loadApiEnv({
      NODE_ENV: 'production',
      DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/innovanta',
      SESSION_SECRET: '0123456789abcdef0123456789abcdef',
      TRUST_PROXY_HOPS: '2',
    });
    expect(customProxyEnv.TRUST_PROXY_HOPS).toBe(2);

    expect(() => loadApiEnv({ NODE_ENV: 'development', TRUST_PROXY_HOPS: 'true' })).toThrow();
    expect(() => loadApiEnv({ NODE_ENV: 'development', TRUST_PROXY_HOPS: '6' })).toThrow();
  });
});
