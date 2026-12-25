import type { BotDifficulty } from '@arenaverse/game-sdk';
import {
  LUDO_FINISH_PROGRESS,
  LUDO_SAFE_TILES,
  createLudoDefinition,
  toGlobalTile,
  type LudoAction,
  type LudoPlayerView,
} from './core';

function isThreatened(myGlobal: number, oppGlobals: number[]): boolean {
  for (const opp of oppGlobals) {
    const dist = (myGlobal - opp + 52) % 52;
    if (dist >= 1 && dist <= 6) return true;
  }
  return false;
}

export function computeLudoBotAction(
  view: LudoPlayerView,
  botId: string,
  difficulty: BotDifficulty,
  rng: () => number,
): LudoAction | null {
  if (view.phase !== 'playing') return null;
  if (view.currentTurnPlayerId !== botId) return null;

  if (view.turnSubPhase === 'roll') {
    return { type: 'ROLL_DICE' };
  }
  if (view.turnSubPhase !== 'move' || view.legalTokenIndices.length === 0 || view.diceValue === null) {
    return null;
  }

  const legal = view.legalTokenIndices;
  if (legal.length === 1 || difficulty === 'easy') {
    const pick = legal[Math.floor(rng() * legal.length)];
    return { type: 'MOVE_TOKEN', tokenIndex: pick as 0 | 1 | 2 | 3 };
  }

  const me = view.players.find((p) => p.playerId === botId)!;
  const oppGlobals: number[] = [];
  for (const opp of view.players) {
    if (opp.playerId === botId) continue;
    for (const tok of opp.tokens) {
      const g = toGlobalTile(opp.startOffset, tok);
      if (g !== null) oppGlobals.push(g);
    }
  }

  const scored = legal.map((idx) => {
    const oldPos = me.tokens[idx];
    const newPos = oldPos === -1 ? 0 : oldPos + view.diceValue!;
    const oldGlobal = toGlobalTile(me.startOffset, oldPos);
    const newGlobal = toGlobalTile(me.startOffset, newPos);

    let score = newPos * 0.4;
    if (newPos === LUDO_FINISH_PROGRESS) score += 160;
    if (oldPos === -1) score += difficulty === 'hard' ? 85 : 95;
    if (newPos >= 51 && oldPos < 51) score += 90;

    if (newGlobal !== null) {
      const canCapture = !LUDO_SAFE_TILES.has(newGlobal) && oppGlobals.includes(newGlobal);
      if (canCapture) score += 140;

      if (difficulty === 'hard') {
        if (LUDO_SAFE_TILES.has(newGlobal)) score += 45;
        if (oldGlobal !== null && !LUDO_SAFE_TILES.has(oldGlobal) && isThreatened(oldGlobal, oppGlobals)) {
          score += 60;
        }
        if (!LUDO_SAFE_TILES.has(newGlobal) && isThreatened(newGlobal, oppGlobals)) {
          score -= 50;
        }
      }
    }

    return { idx, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return { type: 'MOVE_TOKEN', tokenIndex: scored[0].idx as 0 | 1 | 2 | 3 };
}

export const ludoClassicGame = createLudoDefinition(computeLudoBotAction);
