import { warmupBlitzGame, type GameDefinition } from '@arenaverse/game-sdk';
import { colorClashGame } from '@arenaverse/game-color-clash';
import { ludoClassicGame } from '@arenaverse/game-ludo-classic';
import { drawGuessGame } from '@arenaverse/game-draw-guess';
import { miniGolf3dGame } from '@arenaverse/game-mini-golf-3d';
import { knockoutArena3dGame } from '@arenaverse/game-knockout-arena-3d';
import { undercoverGame } from '@arenaverse/game-undercover';
import { connectFourGame } from '@arenaverse/game-connect-four';
import { triviaArenaGame } from '@arenaverse/game-trivia-arena';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyClientGameDef = GameDefinition<any, any, any>;

export const CLIENT_GAME_REGISTRY: Record<string, AnyClientGameDef> = {
  'warmup-blitz': warmupBlitzGame,
  'color-clash': colorClashGame,
  'ludo-classic': ludoClassicGame,
  'draw-guess': drawGuessGame,
  'mini-golf-3d': miniGolf3dGame,
  'knockout-arena-3d': knockoutArena3dGame,
  undercover: undercoverGame,
  'connect-four': connectFourGame,
  'trivia-arena': triviaArenaGame,
};

export function getClientGameDefinition(gameId: string): AnyClientGameDef | null {
  return CLIENT_GAME_REGISTRY[gameId] ?? null;
}
