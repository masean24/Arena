import { warmupBlitzGame, type GameDefinition } from '@arenaverse/game-sdk';
import { colorClashGame } from '@arenaverse/game-color-clash';
import { ludoClassicGame } from '@arenaverse/game-ludo-classic';
import { drawGuessGame } from '@arenaverse/game-draw-guess';
import { miniGolf3dGame } from '@arenaverse/game-mini-golf-3d';
import { knockoutArena3dGame } from '@arenaverse/game-knockout-arena-3d';
import { undercoverGame } from '@arenaverse/game-undercover';
import { connectFourGame } from '@arenaverse/game-connect-four';
import { triviaArenaGame } from '@arenaverse/game-trivia-arena';
import { capsaBantingGame } from '@arenaverse/game-capsa-banting';
import { chessClassicGame } from '@arenaverse/game-chess-classic';
import { airHockey3dGame } from '@arenaverse/game-air-hockey-3d';
import { dominoGapleGame } from '@arenaverse/game-domino-gaple';
import { congklakGame } from '@arenaverse/game-congklak';
import { karambol3dGame } from '@arenaverse/game-karambol-3d';
import { werewolfMiniGame } from '@arenaverse/game-werewolf-mini';
import { sambungKataGame } from '@arenaverse/game-sambung-kata';
import { codenamesGame } from '@arenaverse/game-codenames';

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
  'capsa-banting': capsaBantingGame,
  'chess-classic': chessClassicGame,
  'air-hockey-3d': airHockey3dGame,
  'domino-gaple': dominoGapleGame,
  congklak: congklakGame,
  'karambol-3d': karambol3dGame,
  'werewolf-mini': werewolfMiniGame,
  'sambung-kata': sambungKataGame,
  codenames: codenamesGame,
};

export function getClientGameDefinition(gameId: string): AnyClientGameDef | null {
  return CLIENT_GAME_REGISTRY[gameId] ?? null;
}
