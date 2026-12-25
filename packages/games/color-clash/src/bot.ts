import type { BotDifficulty } from '@arenaverse/game-sdk';
import {
  CARD_COLORS,
  canPlayCard,
  createColorClashDefinition,
  type CardColor,
  type ClashCard,
  type ColorClashAction,
  type ColorClashPlayerView,
} from './core';

function pickBestColor(hand: ClashCard[], rng: () => number, smart: boolean): CardColor {
  if (!smart) {
    return CARD_COLORS[Math.floor(rng() * CARD_COLORS.length)];
  }
  const counts: Record<CardColor, number> = { coral: 0, cyan: 0, amber: 0, emerald: 0 };
  for (const c of hand) {
    if (c.color !== 'wild') {
      counts[c.color] += c.kind === 'number' ? 1 : 1.5;
    }
  }
  return CARD_COLORS.reduce((best, col) => (counts[col] > counts[best] ? col : best), 'coral' as CardColor);
}

export function computeColorClashBotAction(
  view: ColorClashPlayerView,
  botId: string,
  difficulty: BotDifficulty,
  rng: () => number,
): ColorClashAction | null {
  if (view.phase !== 'playing') return null;

  // Hard bot catches uncalled CLASH players immediately!
  if (
    difficulty === 'hard' &&
    view.catchablePlayerId &&
    view.catchablePlayerId !== botId
  ) {
    return { type: 'CATCH_CLASH', targetPlayerId: view.catchablePlayerId };
  }

  // Call CLASH when down to 1 or 2 cards before playing
  const me = view.players.find((p) => p.playerId === botId);
  if (me && !me.calledClash && view.myHand.length === 1) {
    if (difficulty === 'hard' || (difficulty === 'medium' && rng() < 0.85) || (difficulty === 'easy' && rng() < 0.5)) {
      return { type: 'CALL_CLASH' };
    }
  }

  if (view.currentTurnPlayerId !== botId) return null;

  const legal = view.myHand.filter((c) =>
    canPlayCard(c, view.topCard, view.currentColor, view.pendingDrawCount, view.stackDrawCards),
  );
  if (legal.length === 0) {
    return { type: 'DRAW_CARD' };
  }

  let chosen: ClashCard;
  if (difficulty === 'easy') {
    chosen = legal[Math.floor(rng() * legal.length)];
  } else if (difficulty === 'medium') {
    const nonWild = legal.filter((c) => c.color !== 'wild');
    const pool = nonWild.length > 0 ? nonWild : legal;
    const actions = pool.filter((c) => c.kind !== 'number');
    chosen = actions.length > 0 ? actions[0] : pool[0];
  } else {
    // Hard: prioritize targeting low-card leaders & saving wild cards
    const minOppCards = Math.min(
      ...view.players.filter((p) => p.playerId !== botId).map((p) => p.cardCount),
      99,
    );
    const threatHigh = minOppCards <= 2;

    chosen = [...legal].sort((a, b) => {
      const score = (c: ClashCard): number => {
        if (threatHigh) {
          if (c.kind === 'wild4') return 120;
          if (c.kind === 'draw2') return 110;
          if (c.kind === 'skip') return 100;
          if (c.kind === 'reverse') return 85;
        }
        if (c.kind === 'draw2') return 75;
        if (c.kind === 'skip') return 68;
        if (c.kind === 'reverse') return 62;
        if (c.kind === 'number') return 50 + (c.value ?? 0);
        if (c.kind === 'wild') return 20;
        return 10; // save wild4 when not threatened
      };
      return score(b) - score(a);
    })[0];
  }

  if (chosen.kind === 'wild' || chosen.kind === 'wild4') {
    return {
      type: 'PLAY_CARD',
      cardId: chosen.id,
      chosenColor: pickBestColor(
        view.myHand.filter((c) => c.id !== chosen.id),
        rng,
        difficulty !== 'easy',
      ),
    };
  }

  return { type: 'PLAY_CARD', cardId: chosen.id };
}

export const colorClashGame = createColorClashDefinition(computeColorClashBotAction);
