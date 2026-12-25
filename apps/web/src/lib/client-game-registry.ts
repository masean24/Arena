import { warmupBlitzGame, type GameDefinition } from '@arenaverse/game-sdk';
import { colorClashGame } from '@arenaverse/game-color-clash';
import { ludoClassicGame } from '@arenaverse/game-ludo-classic';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyClientGameDef = GameDefinition<any, any, any>;

export const CLIENT_GAME_REGISTRY: Record<string, AnyClientGameDef> = {
  'warmup-blitz': warmupBlitzGame,
  'color-clash': colorClashGame,
  'ludo-classic': ludoClassicGame,
};

export function getClientGameDefinition(gameId: string): AnyClientGameDef | null {
  return CLIENT_GAME_REGISTRY[gameId] ?? null;
}
