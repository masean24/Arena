import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: [
    '@arenaverse/config',
    '@arenaverse/db',
    '@arenaverse/game-sdk',
    '@arenaverse/ui',
    '@arenaverse/game-color-clash',
    '@arenaverse/game-ludo-classic',
    '@arenaverse/game-draw-guess',
    '@arenaverse/game-mini-golf-3d',
    '@arenaverse/game-knockout-arena-3d',
  ],
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
