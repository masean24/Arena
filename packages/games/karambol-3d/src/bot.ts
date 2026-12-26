import type { BotDifficulty, GameDefinition } from '@arenaverse/game-sdk';
import {
  BASELINE_HALF_SPAN,
  COIN_RADIUS,
  POCKETS,
  STRIKER_RADIUS,
  applyKarambolAction,
  clampBaselineOffset,
  clampShotPower,
  createKarambolInitialState,
  getBaselineForwardAngle,
  getKarambolOutcome,
  getStrikerPositionForBaseline,
  normalizeAngle,
  projectKarambolStateForPlayer,
  tickKarambol,
  validateKarambolAction,
  type KarambolAction,
  type KarambolCoinView,
  type KarambolPlayerView,
  type KarambolState,
} from './core';

function distPointToSegment(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): { dist: number; t: number } {
  const abx = bx - ax;
  const abz = bz - az;
  const lenSq = abx * abx + abz * abz;
  if (lenSq < 1e-8) {
    return { dist: Math.hypot(px - ax, pz - az), t: 0 };
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (pz - az) * abz) / lenSq));
  const cx = ax + abx * t;
  const cz = az + abz * t;
  return { dist: Math.hypot(px - cx, pz - cz), t };
}

function isSegmentBlocked(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  coins: KarambolCoinView[],
  ignoreId: string,
  clearance: number,
): boolean {
  for (const c of coins) {
    if (c.pocketed || c.id === ignoreId) continue;
    const { dist, t } = distPointToSegment(c.x, c.z, ax, az, bx, bz);
    if (t > 0.04 && t < 0.96 && dist < clearance) {
      return true;
    }
  }
  return false;
}

interface CandidateShot {
  offset: number;
  angle: number;
  power: number;
  score: number;
}

const CANDIDATE_OFFSETS: readonly number[] = Array.from({ length: 15 }, (_, i) => {
  const norm = i / 14;
  return -BASELINE_HALF_SPAN + norm * (BASELINE_HALF_SPAN * 2);
});

function evaluateBestShot(view: KarambolPlayerView, botPlayerId: string): CandidateShot | null {
  const bot = view.players.find((p) => p.playerId === botPlayerId);
  if (!bot) return null;

  const activeCoins = view.coins.filter((c) => !c.pocketed);
  if (activeCoins.length === 0) return null;

  const side = bot.baselineSide;
  const forwardAngle = getBaselineForwardAngle(side);
  const currentOffset = view.striker.offset;
  const ghostDist = COIN_RADIUS + STRIKER_RADIUS;

  const offsets = [...CANDIDATE_OFFSETS, clampBaselineOffset(currentOffset)];

  let best: CandidateShot | null = null;

  for (const coin of activeCoins) {
    for (const pocket of POCKETS) {
      const cpx = pocket.x - coin.x;
      const cpz = pocket.z - coin.z;
      const distCP = Math.hypot(cpx, cpz);
      if (distCP < 0.1) continue;

      const ux = cpx / distCP;
      const uz = cpz / distCP;

      const ghostX = coin.x - ux * ghostDist;
      const ghostZ = coin.z - uz * ghostDist;

      const pocketBlocked = isSegmentBlocked(
        coin.x,
        coin.z,
        pocket.x,
        pocket.z,
        activeCoins,
        coin.id,
        COIN_RADIUS * 2 - 0.03,
      );

      for (const offset of offsets) {
        const sPos = getStrikerPositionForBaseline(side, offset);
        const sgx = ghostX - sPos.x;
        const sgz = ghostZ - sPos.z;
        const distSG = Math.hypot(sgx, sgz);
        if (distSG < STRIKER_RADIUS + 0.12) continue;

        const dx = sgx / distSG;
        const dz = sgz / distSG;

        // Avoid shooting backward behind the baseline
        const shotAngle = Math.atan2(dz, dx);
        const forwardDelta = Math.abs(normalizeAngle(shotAngle - forwardAngle));
        if (forwardDelta > Math.PI * 0.46) continue;

        // Cut angle alignment between striker->ghost and coin->pocket
        const dot = dx * ux + dz * uz;
        if (dot < 0.34) continue;

        const strikerBlocked = isSegmentBlocked(
          sPos.x,
          sPos.z,
          ghostX,
          ghostZ,
          activeCoins,
          coin.id,
          COIN_RADIUS + STRIKER_RADIUS - 0.04,
        );

        let score = dot * 42;
        score += coin.kind === 'queen' ? 32 : 0;
        score -= (distSG + distCP) * 3.1;
        score -= pocketBlocked ? 28 : 0;
        score -= strikerBlocked ? 24 : 0;
        score -= Math.abs(offset - currentOffset) * 1.4;

        // Extra preference for crisp straight-in shots close to pockets
        if (distCP < 2.2) score += 8;

        const rawPower = 0.42 + (distSG + distCP) * 0.068 + (1 - dot) * 0.16;
        const power = clampShotPower(rawPower);

        if (!best || score > best.score) {
          best = {
            offset: clampBaselineOffset(offset),
            angle: normalizeAngle(shotAngle),
            power,
            score,
          };
        }
      }
    }
  }

  if (best) return best;

  // Fallback: break directly toward the Queen or closest coin
  const priorityCoin =
    activeCoins.find((c) => c.kind === 'queen') ??
    activeCoins.reduce((acc, c) => {
      const sPos = getStrikerPositionForBaseline(side, currentOffset);
      const dAcc = Math.hypot(acc.x - sPos.x, acc.z - sPos.z);
      const dCur = Math.hypot(c.x - sPos.x, c.z - sPos.z);
      return dCur < dAcc ? c : acc;
    });

  const sPos = getStrikerPositionForBaseline(side, currentOffset);
  const angle = Math.atan2(priorityCoin.z - sPos.z, priorityCoin.x - sPos.x);
  return {
    offset: clampBaselineOffset(currentOffset),
    angle: normalizeAngle(angle),
    power: 0.78,
    score: 0,
  };
}

/**
 * Computes a deterministic Carrom bot action using ghost-ball aim vectors toward corner pockets.
 */
export function computeKarambolBotAction(
  view: KarambolPlayerView,
  botId: string,
  difficulty: BotDifficulty,
  rng: () => number,
  _nowMs: number,
): KarambolAction | null {
  if (view.phase !== 'aiming') return null;
  if (view.currentTurnPlayerId !== botId) return null;

  const best = evaluateBestShot(view, botId);
  if (!best) return null;

  const desiredOffset = clampBaselineOffset(Math.round(best.offset * 100) / 100);
  if (Math.abs(desiredOffset - view.striker.offset) > 0.22) {
    return {
      type: 'POSITION_STRIKER',
      offset: desiredOffset,
    };
  }

  const angleJitter =
    difficulty === 'easy' ? 0.14 : difficulty === 'medium' ? 0.045 : 0.008;
  const powerJitter =
    difficulty === 'easy' ? 0.14 : difficulty === 'medium' ? 0.06 : 0.02;

  const angle = normalizeAngle(best.angle + (rng() * 2 - 1) * angleJitter);
  const power = clampShotPower(best.power + (rng() * 2 - 1) * powerJitter);

  return {
    type: 'STRIKE',
    angle,
    power,
  };
}

export const karambol3dGame: GameDefinition<
  KarambolState,
  KarambolPlayerView,
  KarambolAction
> = {
  id: 'karambol-3d',
  profile: 'realtime-tick',
  tickRateHz: 20,
  minPlayers: 2,
  maxPlayers: 4,
  publicMaxPlayers: 4,
  rankedEnabled: true,
  overflowPolicy: 'spectate-rotate',

  createInitialState: createKarambolInitialState,
  validateAction: validateKarambolAction,
  applyAction: applyKarambolAction,
  tick: tickKarambol,
  projectStateForPlayer: projectKarambolStateForPlayer,
  computeBotAction: computeKarambolBotAction,
  botCadenceMs(difficulty: BotDifficulty, rng: () => number): number {
    if (difficulty === 'easy') return Math.round(1200 + rng() * 500);
    if (difficulty === 'medium') return Math.round(850 + rng() * 350);
    return Math.round(600 + rng() * 300);
  },
  getOutcome: getKarambolOutcome,
};
