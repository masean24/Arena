import type { BotDifficulty } from '@arenaverse/game-sdk';
import {
  compareCombos,
  findBeatingCombos,
  TWO_SPADE_ID,
  type ClassifiedCombo,
  type PlayingCard,
} from './cards';
import {
  createCapsaBantingDefinition,
  type CapsaBantingAction,
  type CapsaBantingPlayerView,
} from './core';

function hasTwoSpade(combo: ClassifiedCombo): boolean {
  return combo.cards.some((c) => c.id === TWO_SPADE_ID);
}

function countTwos(combo: ClassifiedCombo): number {
  return combo.cards.filter((c) => c.rankValue === 12).length;
}

function isBombCombo(combo: ClassifiedCombo): boolean {
  return combo.fiveRank === 'four-of-a-kind' || combo.fiveRank === 'straight-flush';
}

function countRankInHand(hand: readonly PlayingCard[], rankValue: number): number {
  let n = 0;
  for (const c of hand) {
    if (c.rankValue === rankValue) n += 1;
  }
  return n;
}

function breaksGroupPenalty(combo: ClassifiedCombo, hand: readonly PlayingCard[]): number {
  if (combo.kind !== 'single') return 0;
  const count = countRankInHand(hand, combo.cards[0].rankValue);
  if (count >= 4) return 40;
  if (count === 3) return 24;
  if (count === 2) return 14;
  return 0;
}

function scoreFreeLead(
  combo: ClassifiedCombo,
  hand: readonly PlayingCard[],
  difficulty: BotDifficulty,
  urgent: boolean,
): number {
  // Always take an immediate winning play!
  if (combo.cards.length === hand.length) return 10_000;

  // Higher score = better lead
  const lengthScore =
    combo.kind === 'five'
      ? 240
      : combo.kind === 'triple'
        ? 175
        : combo.kind === 'pair'
          ? 125
          : 40;

  const strengthPenalty = combo.tiebreakStrength * 1.4;
  let score = lengthScore - strengthPenalty;

  if (difficulty === 'medium' || difficulty === 'hard') {
    if (isBombCombo(combo) && hand.length > 5 && !urgent) {
      score -= 130;
    }
    if (hasTwoSpade(combo) && hand.length > 4 && !urgent) {
      score -= 90;
    } else if (countTwos(combo) > 0 && hand.length > 4 && !urgent) {
      score -= 48 * countTwos(combo);
    }
  }

  if (difficulty === 'hard') {
    score -= breaksGroupPenalty(combo, hand);
    // Slightly favor shedding low cards cleanly when leading a pair or single
    if (combo.kind === 'single' && combo.primaryRank <= 5) score += 16;
    if (urgent && combo.kind === 'five') score += 40;
  }

  return score;
}

export function computeCapsaBotAction(
  view: CapsaBantingPlayerView,
  botId: string,
  difficulty: BotDifficulty,
  rng: () => number,
): CapsaBantingAction | null {
  if (view.phase !== 'playing') return null;
  if (view.currentTurnPlayerId !== botId) return null;

  const hand = view.myHand;
  const legal = findBeatingCombos(hand, view.currentTrick?.combo ?? null, view.mustPlayThreeDiamond);
  if (legal.length === 0) {
    return { type: 'PASS' };
  }

  // Always play a move that empties the bot's hand immediately
  const winningPlay = legal.find((c) => c.cards.length === hand.length);
  if (winningPlay) {
    return { type: 'PLAY_CARDS', cardIds: winningPlay.cards.map((c) => c.id) };
  }

  const minOppCards = Math.min(
    ...view.players.filter((p) => p.playerId !== botId).map((p) => p.handCount),
    99,
  );
  const urgent = minOppCards <= 2;

  // Free lead (including forced 3♦ opening)
  if (!view.currentTrick) {
    const ranked = [...legal].sort(
      (a, b) => scoreFreeLead(b, hand, difficulty, urgent) - scoreFreeLead(a, hand, difficulty, urgent),
    );
    if (difficulty === 'easy') {
      const pool = ranked.slice(0, Math.min(3, ranked.length));
      const picked = pool[Math.floor(rng() * pool.length)];
      return { type: 'PLAY_CARDS', cardIds: picked.cards.map((c) => c.id) };
    }
    const picked = ranked[0];
    return { type: 'PLAY_CARDS', cardIds: picked.cards.map((c) => c.id) };
  }

  // Following an existing trick
  const sortedByStrength = [...legal].sort(compareCombos);

  if (difficulty === 'easy') {
    const cheapest = sortedByStrength[0];
    if (!urgent && hasTwoSpade(cheapest) && hand.length > 5 && rng() < 0.4) {
      return { type: 'PASS' };
    }
    if (!urgent && cheapest.primaryRank >= 10 && rng() < 0.18) {
      return { type: 'PASS' };
    }
    const pool = sortedByStrength.slice(0, Math.min(2, sortedByStrength.length));
    const picked = pool[Math.floor(rng() * pool.length)];
    return { type: 'PLAY_CARDS', cardIds: picked.cards.map((c) => c.id) };
  }

  if (difficulty === 'medium') {
    const cheapest = sortedByStrength[0];
    // Preserve 2♠ early unless an opponent is close to winning
    if (!urgent && hasTwoSpade(cheapest) && hand.length > 5) {
      return { type: 'PASS' };
    }
    if (!urgent && isBombCombo(cheapest) && hand.length > 6 && view.currentTrick.combo.categoryOrder <= 2) {
      return { type: 'PASS' };
    }
    return { type: 'PLAY_CARDS', cardIds: cheapest.cards.map((c) => c.id) };
  }

  // Hard difficulty: conserve bombs/2s early, avoid breaking pairs/triples, block urgent threats
  if (urgent) {
    // If an opponent has 1 card left and it's a single trick, slam the highest single to deny them the lead!
    if (minOppCards === 1 && view.currentTrick.combo.kind === 'single') {
      const strongest = sortedByStrength[sortedByStrength.length - 1];
      return { type: 'PLAY_CARDS', cardIds: strongest.cards.map((c) => c.id) };
    }
    // Otherwise play a decisive beating combo (preferring a non-bomb strong stopper or 2)
    const nonBombs = sortedByStrength.filter((c) => !isBombCombo(c));
    const targetPool = nonBombs.length > 0 ? nonBombs : sortedByStrength;
    const stopper =
      minOppCards === 1 ? targetPool[targetPool.length - 1] : targetPool[0];
    return { type: 'PLAY_CARDS', cardIds: stopper.cards.map((c) => c.id) };
  }

  const scoredFollow = sortedByStrength
    .map((combo) => {
      let cost = combo.tiebreakStrength * 2 + combo.categoryOrder * 45;
      cost += breaksGroupPenalty(combo, hand);
      if (hasTwoSpade(combo) && hand.length > 4) cost += 200;
      if (countTwos(combo) > 0 && hand.length > 5) cost += 55 * countTwos(combo);
      if (isBombCombo(combo) && hand.length > 5) cost += 180;
      return { combo, cost };
    })
    .sort((a, b) => a.cost - b.cost);

  const best = scoredFollow[0];
  if (hasTwoSpade(best.combo) && hand.length > 4) {
    return { type: 'PASS' };
  }
  if (isBombCombo(best.combo) && hand.length > 6 && view.currentTrick.combo.categoryOrder <= 2) {
    return { type: 'PASS' };
  }
  if (
    view.currentTrick.combo.kind === 'single' &&
    countTwos(best.combo) > 0 &&
    hand.length > 8 &&
    view.currentTrick.combo.primaryRank < 9
  ) {
    return { type: 'PASS' };
  }

  return { type: 'PLAY_CARDS', cardIds: best.combo.cards.map((c) => c.id) };
}

export const capsaBantingGame = createCapsaBantingDefinition(computeCapsaBotAction);
