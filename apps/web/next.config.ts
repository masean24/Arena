import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@arenaverse/config', '@arenaverse/game-sdk', '@arenaverse/ui'],
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
