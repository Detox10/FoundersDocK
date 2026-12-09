/** @type {import('next').NextConfig} */
const apiInternalUrl = process.env.API_INTERNAL_URL?.replace(/\/$/, '');
const isProd = process.env.NODE_ENV === 'production';

const cspConnectSrc = [
  "'self'",
  'https:',
  'ws:',
  'wss:',
  ...(!isProd
    ? ['http://localhost:4000', 'http://127.0.0.1:4000', 'ws://localhost:4000', 'ws://127.0.0.1:4000']
    : []),
].join(' ');

const contentSecurityPolicy = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data: https://fonts.gstatic.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "script-src 'self' 'unsafe-inline'",
  `connect-src ${cspConnectSrc}`,
].join('; ');

const securityHeaders = [
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  {
    key: 'Permissions-Policy',
    value: 'camera=(), microphone=(), geolocation=(), browsing-topics=()',
  },
  { key: 'Content-Security-Policy', value: contentSecurityPolicy },
  ...(isProd
    ? [{ key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' }]
    : []),
];

const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  productionBrowserSourceMaps: false,
  transpilePackages: ['@innovanta/types', '@innovanta/ui', '@innovanta/validators'],
  experimental: {
    cpus: 1,
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: securityHeaders,
      },
    ];
  },
  async rewrites() {
    if (!apiInternalUrl) return [];
    return [
      {
        source: '/api/v1/:path*',
        destination: `${apiInternalUrl}/api/v1/:path*`,
      },
    ];
  },
};

export default nextConfig;
