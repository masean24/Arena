import type { BotDifficulty } from '@arenaverse/game-sdk';
import {
  createTriviaArenaDefinition,
  type TriviaAction,
  type TriviaOptionIndex,
  type TriviaPlayerView,
} from './core';

const BOT_ACCURACY: Record<BotDifficulty, number> = {
  easy: 0.45,
  medium: 0.68,
  hard: 0.86,
};

function reactionDelayMs(botId: string, questionNumber: number, difficulty: BotDifficulty): number {
  let hash = questionNumber * 31;
  for (let i = 0; i < botId.length; i += 1) {
    hash = (hash * 31 + botId.charCodeAt(i)) >>> 0;
  }
  if (difficulty === 'easy') return 3200 + (hash % 1400);
  if (difficulty === 'medium') return 2000 + (hash % 1100);
  return 1200 + (hash % 800);
}

export function computeTriviaBotAction(
  view: TriviaPlayerView,
  botId: string,
  difficulty: BotDifficulty,
  rng: () => number,
  nowMs: number,
): TriviaAction | null {
  if (view.phase !== 'question') return null;

  const me = view.players.find((p) => p.playerId === botId);
  if (!me || me.hasAnswered) return null;

  const questionElapsedMs =
    nowMs >= view.questionStartedAt
      ? Math.max(view.questionElapsedMs, nowMs - view.questionStartedAt)
      : view.questionElapsedMs;
  const minMs = reactionDelayMs(botId, view.questionNumber, difficulty);
  if (questionElapsedMs < minMs) return null;

  const allOptions: readonly TriviaOptionIndex[] = [0, 1, 2, 3];
  const hint = view.botHintCorrectIndex;

  if (typeof hint === 'number' && (hint === 0 || hint === 1 || hint === 2 || hint === 3)) {
    const accuracy = BOT_ACCURACY[difficulty];
    if (rng() < accuracy) {
      return { type: 'ANSWER', optionIndex: hint };
    }
    const wrongOptions = allOptions.filter((idx) => idx !== hint);
    const pick = wrongOptions[Math.floor(rng() * wrongOptions.length)] ?? wrongOptions[0];
    return { type: 'ANSWER', optionIndex: pick };
  }

  // Safe fallback if hint is absent
  return {
    type: 'ANSWER',
    optionIndex: allOptions[Math.floor(rng() * allOptions.length)] ?? 0,
  };
}

export const triviaArenaGame = createTriviaArenaDefinition(computeTriviaBotAction);
