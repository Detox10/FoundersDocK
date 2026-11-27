/** @type {import('next').NextConfig} */
const apiInternalUrl = process.env.API_INTERNAL_URL?.replace(/\/$/, '');

const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ['@innovanta/types', '@innovanta/ui', '@innovanta/validators'],
  experimental: {
    cpus: 1,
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
