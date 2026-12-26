import type { BotDifficulty } from '@arenaverse/game-sdk';
import {
  CONGKLAK_P0_LUMBUNG,
  CONGKLAK_P1_LUMBUNG,
  MAX_SOW_STEPS,
  createCongklakDefinition,
  getLegalPitIndices,
  oppLumbungIndex,
  oppositePitIndex,
  ownLumbungIndex,
  simulateSow,
  sumSmallPits,
  toBoardPitIndex,
  type CongklakAction,
  type CongklakPlayerView,
  type CongklakSeat,
} from './core';

const MAX_EXTRA_TURN_CHAIN = 3;

function otherSeat(seat: CongklakSeat): CongklakSeat {
  return seat === 0 ? 1 : 0;
}

function evaluateBoard(pits: readonly number[], maxSeat: CongklakSeat): number {
  const oppSeat = otherSeat(maxSeat);
  const myStore = ownLumbungIndex(maxSeat);
  const oppStore = oppLumbungIndex(maxSeat);

  const mySmall = sumSmallPits(pits, maxSeat);
  const oppSmall = sumSmallPits(pits, oppSeat);

  if (mySmall === 0 || oppSmall === 0) {
    const myFinal = (pits[myStore] ?? 0) + mySmall;
    const oppFinal = (pits[oppStore] ?? 0) + oppSmall;
    const winBonus = myFinal > oppFinal ? 5000 : myFinal < oppFinal ? -5000 : 0;
    return winBonus + (myFinal - oppFinal) * 120;
  }

  const lumbungDiff = (pits[myStore] ?? 0) - (pits[oppStore] ?? 0);
  const smallDiff = mySmall - oppSmall;

  // Heuristic for empty pit ambush opportunities (potential nembak) and immediate extra-turn setups
  let tactical = 0;
  for (let rel = 0; rel < 7; rel += 1) {
    const myPos = toBoardPitIndex(maxSeat, rel);
    const oppPos = toBoardPitIndex(oppSeat, rel);
    const myCount = pits[myPos] ?? 0;
    const oppCount = pits[oppPos] ?? 0;

    if (myCount === 0) {
      const across = pits[oppositePitIndex(myPos)] ?? 0;
      if (across > 0) tactical += Math.min(across, 12) * 0.45;
    } else if (myCount === 7 - rel) {
      tactical += 5.5;
    }

    if (oppCount === 0) {
      const across = pits[oppositePitIndex(oppPos)] ?? 0;
      if (across > 0) tactical -= Math.min(across, 12) * 0.4;
    } else if (oppCount === 7 - rel) {
      tactical -= 4.5;
    }
  }

  return lumbungDiff * 18 + smallDiff * 3.2 + tactical;
}

function orderMoves(pits: readonly number[], seat: CongklakSeat, legal: number[]) {
  const myStore = ownLumbungIndex(seat);
  const beforeStore = pits[myStore] ?? 0;

  return legal
    .map((pitIndex) => {
      const sim = simulateSow(pits, seat, pitIndex, MAX_SOW_STEPS);
      const gain = (sim.pits[myStore] ?? 0) - beforeStore;
      const priority =
        (sim.extraTurn ? 45 : 0) +
        sim.capturedCount * 14 +
        gain * 4 +
        (sim.swept ? (sim.p0Score === sim.p1Score ? 0 : (seat === 0 ? sim.p0Score - sim.p1Score : sim.p1Score - sim.p0Score) * 3) : 0);
      return { pitIndex, sim, priority };
    })
    .sort((a, b) => b.priority - a.priority);
}

function alphaBeta(
  pits: readonly number[],
  turnSeat: CongklakSeat,
  maxSeat: CongklakSeat,
  depth: number,
  alpha: number,
  beta: number,
  chainLeft: number,
): number {
  const legal = getLegalPitIndices(pits, turnSeat);
  if (depth <= 0 || legal.length === 0) {
    return evaluateBoard(pits, maxSeat);
  }

  const ordered = orderMoves(pits, turnSeat, legal);
  const maximizing = turnSeat === maxSeat;

  if (maximizing) {
    let best = -Infinity;
    for (const entry of ordered) {
      const { sim } = entry;
      let score: number;
      if (sim.swept) {
        score = evaluateBoard(sim.pits, maxSeat);
      } else if (sim.extraTurn && chainLeft > 0) {
        // Preserve extra-turn chains without losing full ply lookahead!
        score = alphaBeta(sim.pits, turnSeat, maxSeat, depth, alpha, beta, chainLeft - 1);
      } else {
        score = alphaBeta(
          sim.pits,
          otherSeat(turnSeat),
          maxSeat,
          depth - 1,
          alpha,
          beta,
          MAX_EXTRA_TURN_CHAIN,
        );
      }

      if (score > best) best = score;
      if (best > alpha) alpha = best;
      if (beta <= alpha) break;
    }
    return best;
  }

  let best = Infinity;
  for (const entry of ordered) {
    const { sim } = entry;
    let score: number;
    if (sim.swept) {
      score = evaluateBoard(sim.pits, maxSeat);
    } else if (sim.extraTurn && chainLeft > 0) {
      score = alphaBeta(sim.pits, turnSeat, maxSeat, depth, alpha, beta, chainLeft - 1);
    } else {
      score = alphaBeta(
        sim.pits,
        otherSeat(turnSeat),
        maxSeat,
        depth - 1,
        alpha,
        beta,
        MAX_EXTRA_TURN_CHAIN,
      );
    }

    if (score < best) best = score;
    if (best < beta) beta = best;
    if (beta <= alpha) break;
  }
  return best;
}

/**
 * Deterministic Congklak AI using Alpha-Beta pruning that preserves extra-turn chains.
 * - easy: greedy heuristic + noise
 * - medium: depth 2 Alpha-Beta
 * - hard: depth 4 Alpha-Beta
 */
export function computeCongklakBotAction(
  view: CongklakPlayerView,
  botId: string,
  difficulty: BotDifficulty,
  rng: () => number,
  _nowMs: number = 0,
): CongklakAction | null {
  if (view.phase !== 'playing') return null;
  if (view.currentTurnPlayerId !== botId) return null;

  const botPlayer = view.players.find((p) => p.playerId === botId);
  const botSeat: CongklakSeat = botPlayer ? botPlayer.seatIndex : view.currentTurnSeat;
  const legal = view.legalPitIndices.length > 0 ? view.legalPitIndices : getLegalPitIndices(view.pits, botSeat);

  if (legal.length === 0) return null;
  if (legal.length === 1) return { type: 'SOW', pitIndex: legal[0] };

  if (difficulty === 'easy') {
    const myStore = botSeat === 0 ? CONGKLAK_P0_LUMBUNG : CONGKLAK_P1_LUMBUNG;
    const before = view.pits[myStore] ?? 0;
    let bestPit = legal[0];
    let bestScore = -Infinity;
    for (const pitIndex of legal) {
      const sim = simulateSow(view.pits, botSeat, pitIndex, MAX_SOW_STEPS);
      const gain = (sim.pits[myStore] ?? 0) - before;
      const noise = (rng() - 0.5) * 42;
      const score = gain * 8 + (sim.extraTurn ? 22 : 0) + sim.capturedCount * 10 + noise;
      if (score > bestScore) {
        bestScore = score;
        bestPit = pitIndex;
      }
    }
    return { type: 'SOW', pitIndex: bestPit };
  }

  const depth = difficulty === 'hard' ? 4 : 2;
  const ordered = orderMoves(view.pits, botSeat, legal);

  let bestPit = ordered[0].pitIndex;
  let bestScore = -Infinity;
  let alpha = -Infinity;
  const beta = Infinity;

  for (const entry of ordered) {
    const { pitIndex, sim } = entry;
    let score: number;
    if (sim.swept) {
      score = evaluateBoard(sim.pits, botSeat);
    } else if (sim.extraTurn) {
      score = alphaBeta(sim.pits, botSeat, botSeat, depth - 1, alpha, beta, MAX_EXTRA_TURN_CHAIN - 1);
    } else {
      score = alphaBeta(
        sim.pits,
        otherSeat(botSeat),
        botSeat,
        depth - 1,
        alpha,
        beta,
        MAX_EXTRA_TURN_CHAIN,
      );
    }

    // Tiny deterministic tie-breaker jitter for natural variety across equal moves
    const adjusted = score + (rng() - 0.5) * (difficulty === 'hard' ? 0.15 : 2.5);
    if (adjusted > bestScore) {
      bestScore = adjusted;
      bestPit = pitIndex;
    }
    if (score > alpha) alpha = score;
  }

  return { type: 'SOW', pitIndex: bestPit };
}

export const congklakGame = createCongklakDefinition(computeCongklakBotAction);
