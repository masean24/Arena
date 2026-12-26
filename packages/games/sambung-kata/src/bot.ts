import type { BotDifficulty } from '@arenaverse/game-sdk';
import { getBotWordCandidates } from './dictionary';
import {
  createSambungKataDefinition,
  type SambungKataAction,
  type SambungKataPlayerView,
} from './core';

function reactionDelayMs(botId: string, chainLength: number, difficulty: BotDifficulty): number {
  let hash = chainLength * 37 + 17;
  for (let i = 0; i < botId.length; i += 1) {
    hash = (hash * 31 + botId.charCodeAt(i)) >>> 0;
  }
  if (difficulty === 'easy') return 2600 + (hash % 1800);
  if (difficulty === 'medium') return 1500 + (hash % 1300);
  return 800 + (hash % 900);
}

export function computeSambungKataBotAction(
  view: SambungKataPlayerView,
  botId: string,
  difficulty: BotDifficulty,
  rng: () => number,
  nowMs: number,
): SambungKataAction | null {
  if (view.phase !== 'playing') return null;
  if (view.activePlayerId !== botId) return null;

  const me = view.players.find((p) => p.playerId === botId);
  if (!me || !me.alive) return null;

  const turnElapsedMs =
    nowMs >= view.turnStartedAt
      ? Math.max(view.turnElapsedMs, nowMs - view.turnStartedAt)
      : view.turnElapsedMs;
  const minDelayMs = reactionDelayMs(botId, view.chainLength, difficulty);
  if (turnElapsedMs < minDelayMs) return null;

  const usedSet = new Set(view.usedWords);
  let candidates = getBotWordCandidates(view.requiredPrefix, usedSet, view.locale);

  // Fallback to 1-letter prefix if the 2-letter prefix isn't in the bank
  if (candidates.length === 0 && view.requiredPrefix.length === 2) {
    candidates = getBotWordCandidates(view.requiredPrefix.slice(-1), usedSet, view.locale);
  }

  if (candidates.length === 0) return null;

  // Hard bots favor slightly longer words for higher score; easy bots pick randomly
  if (difficulty === 'hard' && candidates.length > 3) {
    const sorted = [...candidates].sort((a, b) => b.length - a.length);
    const pool = sorted.slice(0, Math.min(8, sorted.length));
    const pick = pool[Math.floor(rng() * pool.length)] ?? pool[0];
    return { type: 'SUBMIT_WORD', word: pick };
  }

  const pick = candidates[Math.floor(rng() * candidates.length)] ?? candidates[0];
  return { type: 'SUBMIT_WORD', word: pick };
}

export const sambungKataGame = createSambungKataDefinition(computeSambungKataBotAction);
