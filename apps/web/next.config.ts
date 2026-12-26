import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: [
    '@arenaverse/config',
    '@arenaverse/db',
    '@arenaverse/game-sdk',
    '@arenaverse/tabletop-3d',
    '@arenaverse/ui',
    '@arenaverse/game-color-clash',
    '@arenaverse/game-ludo-classic',
    '@arenaverse/game-draw-guess',
    '@arenaverse/game-mini-golf-3d',
    '@arenaverse/game-knockout-arena-3d',
    '@arenaverse/game-undercover',
    '@arenaverse/game-connect-four',
    '@arenaverse/game-trivia-arena',
    '@arenaverse/game-capsa-banting',
    '@arenaverse/game-chess-classic',
    '@arenaverse/game-air-hockey-3d',
    '@arenaverse/game-domino-gaple',
    '@arenaverse/game-congklak',
    '@arenaverse/game-karambol-3d',
    '@arenaverse/game-werewolf-mini',
    '@arenaverse/game-sambung-kata',
    '@arenaverse/game-codenames',
  ],
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
