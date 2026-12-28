import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  allowedDevOrigins: ['127.0.0.1', 'localhost'],
  typedRoutes: true,
  headers: () =>
    Promise.resolve(
      ['/api/:path*', '/home/:path*', '/auth/:path*', '/dev/:path*'].map(
        (source) => ({
          source,
          headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }],
        }),
      ),
    ),
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'raw.githubusercontent.com',
        pathname: '/PokeAPI/sprites/**', // Allows all paths on this hostname
      },
    ],
    qualities: [25, 50, 75, 100],
  },
  experimental: {
    agentUpgrade: 'security',
    serverActions: {
      allowedOrigins: [...(process.env.ALLOWED_ORIGINS || '').split(',')],
      bodySizeLimit: '2mb',
    },
  },
  turbopack: {
    rules: {
      '*.md': {
        loaders: ['raw-loader'],
        as: '*.js',
      },
      '*.txt': {
        loaders: ['raw-loader'],
        as: '*.js',
      },
    },
  },
};

export default nextConfig;
