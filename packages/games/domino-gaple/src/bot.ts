import type { BotDifficulty } from '@arenaverse/game-sdk';
import {
  createDominoGapleDefinition,
  getLegalMoves,
  isDoubleTile,
  tilePipSum,
  type DominoGapleAction,
  type DominoGaplePlayerView,
  type DominoSide,
  type DominoTile,
} from './core';

interface CandidateMove {
  tile: DominoTile;
  side: DominoSide;
  resultingLeft: number;
  resultingRight: number;
}

function simulateEnds(
  tile: DominoTile,
  side: DominoSide,
  leftEnd: number | null,
  rightEnd: number | null,
): { left: number; right: number } {
  if (leftEnd === null || rightEnd === null) {
    return { left: tile.a, right: tile.b };
  }
  if (side === 'left') {
    const newLeft = tile.b === leftEnd ? tile.a : tile.b;
    return { left: newLeft, right: rightEnd };
  }
  const newRight = tile.a === rightEnd ? tile.b : tile.a;
  return { left: leftEnd, right: newRight };
}

function buildSeenPipCounts(view: DominoGaplePlayerView): number[] {
  // Each pip 0..6 appears on 7 distinct tiles (double counts as 1 tile with that pip, or 8 pip-faces)
  const counts = [0, 0, 0, 0, 0, 0, 0];
  const seenIds = new Set<string>();

  for (const placed of view.chain) {
    if (seenIds.has(placed.id)) continue;
    seenIds.add(placed.id);
    counts[placed.left] += 1;
    if (placed.right !== placed.left) {
      counts[placed.right] += 1;
    }
  }
  for (const tile of view.myHand) {
    if (seenIds.has(tile.id)) continue;
    seenIds.add(tile.id);
    counts[tile.a] += 1;
    if (tile.b !== tile.a) {
      counts[tile.b] += 1;
    }
  }
  return counts;
}

function countPipMatchesInHand(hand: readonly DominoTile[], pip: number, excludeTileId: string): number {
  let n = 0;
  for (const t of hand) {
    if (t.id === excludeTileId) continue;
    if (t.a === pip || t.b === pip) n += 1;
  }
  return n;
}

function scoreCandidate(
  candidate: CandidateMove,
  view: DominoGaplePlayerView,
  difficulty: BotDifficulty,
  seenCounts: number[],
): number {
  const { tile, resultingLeft, resultingRight } = candidate;
  const hand = view.myHand;

  // Immediate win always wins
  if (hand.length === 1) return 100_000;

  const pipSum = tilePipSum(tile);
  const dbl = isDoubleTile(tile);

  // Shed high-pip tiles and doubles early to minimize deadlock penalty
  let score = pipSum * 4.5 + (dbl ? 26 : 0);

  const oppCounts = view.players
    .filter((p) => p.playerId !== view.myPlayerId)
    .map((p) => p.handCount);
  const minOpp = oppCounts.length > 0 ? Math.min(...oppCounts) : 7;
  const urgent = minOpp <= 2 || view.boneyardCount === 0;

  if (difficulty === 'medium' || difficulty === 'hard') {
    if (dbl) {
      // Doubles with high pips are especially dangerous in Gaple deadlocks
      score += tile.a * 4 + (urgent ? 18 : 0);
    }

    const leftMatches = countPipMatchesInHand(hand, resultingLeft, tile.id);
    const rightMatches = countPipMatchesInHand(hand, resultingRight, tile.id);
    // Keep at least one end playable in our own hand!
    score += (leftMatches + rightMatches) * 11;
    if (leftMatches === 0 && rightMatches === 0 && hand.length > 1) {
      score -= 42;
    }
  }

  if (difficulty === 'hard') {
    // Remaining unseen tiles matching each end (lower = harder for opponents to match!)
    const unseenLeft = Math.max(0, 7 - seenCounts[resultingLeft]);
    const unseenRight = Math.max(0, 7 - seenCounts[resultingRight]);

    // Encourage blocking opponents by leaving scarce ends, especially when someone is close to winning
    const blockWeight = urgent ? 9.5 : 4.2;
    score -= (unseenLeft + unseenRight) * blockWeight;

    // Bonus for creating matching double-ends ("palang" trap) when we hold a tile of that pip
    if (resultingLeft === resultingRight) {
      const mySame = countPipMatchesInHand(hand, resultingLeft, tile.id);
      if (mySame > 0) {
        score += 18 + (7 - seenCounts[resultingLeft] === 0 ? 0 : (7 - mySame) * 2);
      } else if (seenCounts[resultingLeft] >= 5) {
        // High chance of locking the board — check if we're ahead in pip count!
        const myRemainingPips =
          hand.reduce((acc, t) => acc + (t.id === tile.id ? 0 : tilePipSum(t)), 0);
        if (myRemainingPips <= 10) score += 28;
      }
    }

    // Slightly preserve low-pip flexible connectors for endgame
    if (pipSum <= 3 && hand.length > 3 && !dbl) {
      score -= 8;
    }
  }

  return score;
}

export function computeDominoBotAction(
  view: DominoGaplePlayerView,
  botId: string,
  difficulty: BotDifficulty,
  rng: () => number,
): DominoGapleAction | null {
  if (view.phase !== 'playing') return null;
  if (view.currentTurnPlayerId !== botId) return null;

  if (view.mustPlayOpeningTileId) {
    return {
      type: 'PLAY_TILE',
      tileId: view.mustPlayOpeningTileId,
      side: 'right',
    };
  }

  const legal = getLegalMoves(view.myHand, view.leftEnd, view.rightEnd, null);
  if (legal.length === 0) {
    return view.boneyardCount > 0 ? { type: 'DRAW_TILE' } : { type: 'PASS' };
  }

  const candidates: CandidateMove[] = [];
  for (const move of legal) {
    for (const side of move.sides) {
      const ends = simulateEnds(move.tile, side, view.leftEnd, view.rightEnd);
      candidates.push({
        tile: move.tile,
        side,
        resultingLeft: ends.left,
        resultingRight: ends.right,
      });
    }
  }

  const seenCounts = buildSeenPipCounts(view);
  candidates.sort(
    (a, b) =>
      scoreCandidate(b, view, difficulty, seenCounts) -
      scoreCandidate(a, view, difficulty, seenCounts),
  );

  if (difficulty === 'easy') {
    const pool = candidates.slice(0, Math.min(3, candidates.length));
    const pick = pool[Math.floor(rng() * pool.length)] ?? candidates[0];
    return { type: 'PLAY_TILE', tileId: pick.tile.id, side: pick.side };
  }

  const best = candidates[0];
  return { type: 'PLAY_TILE', tileId: best.tile.id, side: best.side };
}

export const dominoGapleGame = createDominoGapleDefinition(computeDominoBotAction);
