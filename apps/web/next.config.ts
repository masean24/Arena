import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: [
    '@arenaverse/config',
    '@arenaverse/game-sdk',
    '@arenaverse/ui',
    '@arenaverse/game-color-clash',
    '@arenaverse/game-ludo-classic',
    '@arenaverse/game-draw-guess',
  ],
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
