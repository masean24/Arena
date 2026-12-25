import {
  warmupBlitzGame,
  type GameDefinition,
} from '@arenaverse/game-sdk';
import { colorClashGame } from '@arenaverse/game-color-clash';
import { ludoClassicGame } from '@arenaverse/game-ludo-classic';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyGameDefinition = GameDefinition<any, any, any>;

export const GAME_REGISTRY: Record<string, AnyGameDefinition> = {
  'warmup-blitz': warmupBlitzGame,
  'color-clash': colorClashGame,
  'ludo-classic': ludoClassicGame,
};

export function getRegisteredGame(gameId: string): AnyGameDefinition | null {
  return GAME_REGISTRY[gameId] ?? null;
}
