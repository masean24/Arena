import {
  randInt,
  type BotDifficulty,
  type GameConfig,
  type GameDefinition,
  type GameOutcome,
  type PlayerSlot,
} from '@arenaverse/game-sdk';
import { GOLF_COURSES, getGateRect, type GolfHoleDef } from './courses';

export const GOLF_BALL_COLORS = [
  '#FFFFFF',
  '#00C2FF',
  '#FF4D6D',
  '#FFB703',
  '#10D9A0',
  '#38BDF8',
  '#FB7185',
  '#FACC15',
] as const;

export const GOLF_BALL_RADIUS = 0.22;
const MAX_LAUNCH_SPEED = 14.5;
const STOP_SPEED = 0.14;
const HOLE_DURATION_MS = 50_000;
const HOLE_SUMMARY_MS = 3_200;
const MAX_STROKES_PER_HOLE = 8;

export interface GolfPlayerState {
  playerId: string;
  nickname: string;
  avatarConfig: string;
  isBot: boolean;
  botDifficulty?: BotDifficulty;
  ballColor: string;
  x: number;
  z: number;
  vx: number;
  vz: number;
  lastSafeX: number;
  lastSafeZ: number;
  moving: boolean;
  sunk: boolean;
  strokesOnHole: number;
  totalStrokes: number;
  holeScores: number[];
  lastHazardAt: number;
}

export interface MiniGolfState {
  seed: number;
  locale: 'id' | 'en';
  phase: 'playing_hole' | 'hole_summary' | 'finished';
  holeIndex: number;
  elapsedMs: number;
  phaseRemainingMs: number;
  players: GolfPlayerState[];
}

export interface MiniGolfPlayerView {
  phase: 'playing_hole' | 'hole_summary' | 'finished';
  locale: 'id' | 'en';
  holeIndex: number;
  totalHoles: number;
  elapsedMs: number;
  phaseRemainingMs: number;
  course: GolfHoleDef;
  players: Array<Omit<GolfPlayerState, 'botDifficulty'>>;
  myPlayerId: string | null;
  outcome: GameOutcome | null;
}

export type MiniGolfAction = {
  type: 'PUTT';
  angleRad: number;
  power: number; // 0.08..1
};

function resolveCircleAABB(
  b: GolfPlayerState,
  rx: number,
  rz: number,
  rw: number,
  rd: number,
  restitution = 0.78,
  obsVx = 0,
  obsVz = 0,
): void {
  const halfW = rw / 2;
  const halfD = rd / 2;
  const closestX = Math.max(rx - halfW, Math.min(b.x, rx + halfW));
  const closestZ = Math.max(rz - halfD, Math.min(b.z, rz + halfD));
  const dx = b.x - closestX;
  const dz = b.z - closestZ;
  const distSq = dx * dx + dz * dz;
  if (distSq >= GOLF_BALL_RADIUS * GOLF_BALL_RADIUS) return;

  const dist = Math.sqrt(distSq);
  let nx = 0;
  let nz = 0;
  let overlap = 0;
  if (dist > 1e-6) {
    nx = dx / dist;
    nz = dz / dist;
    overlap = GOLF_BALL_RADIUS - dist;
  } else {
    const penLeft = Math.abs(b.x - (rx - halfW));
    const penRight = Math.abs(rx + halfW - b.x);
    const penTop = Math.abs(b.z - (rz - halfD));
    const penBottom = Math.abs(rz + halfD - b.z);
    const minPen = Math.min(penLeft, penRight, penTop, penBottom);
    if (minPen === penLeft) {
      nx = -1;
      overlap = penLeft + GOLF_BALL_RADIUS;
    } else if (minPen === penRight) {
      nx = 1;
      overlap = penRight + GOLF_BALL_RADIUS;
    } else if (minPen === penTop) {
      nz = -1;
      overlap = penTop + GOLF_BALL_RADIUS;
    } else {
      nz = 1;
      overlap = penBottom + GOLF_BALL_RADIUS;
    }
  }

  b.x += nx * overlap;
  b.z += nz * overlap;
  const rvx = b.vx - obsVx;
  const rvz = b.vz - obsVz;
  const vn = rvx * nx + rvz * nz;
  if (vn < 0) {
    b.vx -= (1 + restitution) * vn * nx;
    b.vz -= (1 + restitution) * vn * nz;
  }
}

function insideRect(x: number, z: number, rx: number, rz: number, rw: number, rd: number): boolean {
  return Math.abs(x - rx) <= rw / 2 && Math.abs(z - rz) <= rd / 2;
}

function stepBallPhysics(b: GolfPlayerState, course: GolfHoleDef, elapsedMs: number, dtSec: number): void {
  if (b.sunk) return;

  const subDt = dtSec / 2;
  for (let step = 0; step < 2; step += 1) {
    if (b.moving) {
      // Boost pads apply acceleration
      for (const pad of course.boostPads) {
        if (insideRect(b.x, b.z, pad.x, pad.z, pad.w, pad.d)) {
          b.vx += pad.accelX * subDt;
          b.vz += pad.accelZ * subDt;
        }
      }

      b.x += b.vx * subDt;
      b.z += b.vz * subDt;

      // Bounds reflection
      const minX = course.bounds.minX + GOLF_BALL_RADIUS;
      const maxX = course.bounds.maxX - GOLF_BALL_RADIUS;
      const minZ = course.bounds.minZ + GOLF_BALL_RADIUS;
      const maxZ = course.bounds.maxZ - GOLF_BALL_RADIUS;
      if (b.x < minX) {
        b.x = minX;
        b.vx = Math.abs(b.vx) * 0.78;
      } else if (b.x > maxX) {
        b.x = maxX;
        b.vx = -Math.abs(b.vx) * 0.78;
      }
      if (b.z < minZ) {
        b.z = minZ;
        b.vz = Math.abs(b.vz) * 0.78;
      } else if (b.z > maxZ) {
        b.z = maxZ;
        b.vz = -Math.abs(b.vz) * 0.78;
      }

      // Static walls
      for (const wall of course.walls) {
        resolveCircleAABB(b, wall.x, wall.z, wall.w, wall.d, 0.78);
      }

      // Circular bumpers
      for (const bmp of course.bumpers) {
        const dx = b.x - bmp.x;
        const dz = b.z - bmp.z;
        const minDist = GOLF_BALL_RADIUS + bmp.radius;
        const distSq = dx * dx + dz * dz;
        if (distSq < minDist * minDist && distSq > 1e-8) {
          const dist = Math.sqrt(distSq);
          const nx = dx / dist;
          const nz = dz / dist;
          b.x = bmp.x + nx * minDist;
          b.z = bmp.z + nz * minDist;
          const vn = b.vx * nx + b.vz * nz;
          if (vn < 0) {
            const boost = bmp.boost ?? 1.18;
            b.vx -= (1 + boost) * vn * nx;
            b.vz -= (1 + boost) * vn * nz;
          }
        }
      }

      // Water hazard check
      for (const wz of course.waterZones) {
        if (insideRect(b.x, b.z, wz.x, wz.z, wz.w, wz.d)) {
          b.x = b.lastSafeX;
          b.z = b.lastSafeZ;
          b.vx = 0;
          b.vz = 0;
          b.moving = false;
          b.strokesOnHole = Math.min(MAX_STROKES_PER_HOLE, b.strokesOnHole + 1);
          b.lastHazardAt = elapsedMs;
          if (b.strokesOnHole >= MAX_STROKES_PER_HOLE) {
            b.sunk = true;
          }
          return;
        }
      }

      // Damping & stop check
      const damp = Math.exp(-1.55 * subDt);
      b.vx *= damp;
      b.vz *= damp;
      const speed = Math.hypot(b.vx, b.vz);

      // Cup sink check
      const cdx = b.x - course.cup[0];
      const cdz = b.z - course.cup[1];
      if (Math.hypot(cdx, cdz) <= course.cupRadius && speed <= 6.8) {
        b.x = course.cup[0];
        b.z = course.cup[1];
        b.vx = 0;
        b.vz = 0;
        b.moving = false;
        b.sunk = true;
        return;
      }

      if (speed < STOP_SPEED) {
        b.vx = 0;
        b.vz = 0;
        b.moving = false;
      }
    }

    // Moving gate resolves even if ball is resting right in its path
    if (course.movingGate) {
      const g = getGateRect(course.movingGate, elapsedMs);
      const gateSpeed =
        Math.cos((elapsedMs / 1000) * course.movingGate.speed) *
        course.movingGate.range *
        course.movingGate.speed;
      const gateVx = course.movingGate.axis === 'x' ? gateSpeed : 0;
      const gateVz = course.movingGate.axis === 'z' ? gateSpeed : 0;
      resolveCircleAABB(b, g.x, g.z, g.w, g.d, 0.85, gateVx, gateVz);
      if (!b.moving && Math.hypot(b.vx, b.vz) > STOP_SPEED) {
        b.moving = true;
      }
    }
  }
}

function finalizeHoleScores(players: GolfPlayerState[]): GolfPlayerState[] {
  return players.map((p) => {
    const holeScore = p.sunk ? p.strokesOnHole : Math.max(p.strokesOnHole, MAX_STROKES_PER_HOLE);
    return {
      ...p,
      sunk: true,
      strokesOnHole: holeScore,
      totalStrokes: p.totalStrokes + holeScore,
      holeScores: [...p.holeScores, holeScore],
    };
  });
}

function computeOutcome(state: MiniGolfState): GameOutcome | null {
  if (state.phase !== 'finished') return null;
  const totalPar = GOLF_COURSES.reduce((sum, h) => sum + h.par, 0);
  const sorted = [...state.players].sort((a, b) => a.totalStrokes - b.totalStrokes);
  return {
    rankings: sorted.map((p, idx) => ({
      playerId: p.playerId,
      nickname: p.nickname,
      rank: idx + 1,
      score: Math.max(50, 1000 - p.totalStrokes * 25),
      isBot: p.isBot,
    })),
    matchSummary: {
      totalPar,
      totalHoles: GOLF_COURSES.length,
      strokesByPlayer: Object.fromEntries(sorted.map((p) => [p.playerId, p.totalStrokes])),
    },
  };
}

export function createMiniGolfDefinition(
  botFn: (
    view: MiniGolfPlayerView,
    botId: string,
    difficulty: BotDifficulty,
    rng: () => number,
  ) => MiniGolfAction | null,
): GameDefinition<MiniGolfState, MiniGolfPlayerView, MiniGolfAction> {
  return {
    id: 'mini-golf-3d',
    profile: 'realtime-tick',
    tickRateHz: 20,
    minPlayers: 1,
    maxPlayers: 8,
    publicMaxPlayers: 8,
    rankedEnabled: true,
    overflowPolicy: 'spectate-rotate',

    createInitialState(players: PlayerSlot[], config: GameConfig): MiniGolfState {
      const course = GOLF_COURSES[0];
      return {
        seed: config.seed,
        locale: config.locale,
        phase: 'playing_hole',
        holeIndex: 0,
        elapsedMs: 0,
        phaseRemainingMs: HOLE_DURATION_MS,
        players: players.map((p, idx) => ({
          playerId: p.playerId,
          nickname: p.nickname,
          avatarConfig: p.avatarConfig,
          isBot: p.isBot,
          botDifficulty: p.botDifficulty,
          ballColor: GOLF_BALL_COLORS[idx % GOLF_BALL_COLORS.length],
          x: course.tee[0],
          z: course.tee[1],
          vx: 0,
          vz: 0,
          lastSafeX: course.tee[0],
          lastSafeZ: course.tee[1],
          moving: false,
          sunk: false,
          strokesOnHole: 0,
          totalStrokes: 0,
          holeScores: [],
          lastHazardAt: -1,
        })),
      };
    },

    validateAction(state: MiniGolfState, playerId: string, action: MiniGolfAction) {
      if (state.phase !== 'playing_hole') return { ok: false as const, reason: 'HOLE_NOT_ACTIVE' };
      const player = state.players.find((p) => p.playerId === playerId);
      if (!player) return { ok: false as const, reason: 'NOT_IN_MATCH' };
      if (player.sunk) return { ok: false as const, reason: 'ALREADY_SUNK' };
      if (player.moving) return { ok: false as const, reason: 'BALL_MOVING' };
      if (!action || action.type !== 'PUTT') return { ok: false as const, reason: 'INVALID_ACTION' };
      if (!Number.isFinite(action.angleRad) || !Number.isFinite(action.power)) {
        return { ok: false as const, reason: 'BAD_NUMBERS' };
      }
      return { ok: true as const };
    },

    applyAction(state: MiniGolfState, playerId: string, action: MiniGolfAction): MiniGolfState {
      const check = this.validateAction(state, playerId, action);
      if (!check.ok) return state;

      const power = Math.max(0.08, Math.min(1, action.power));
      const speed = power * MAX_LAUNCH_SPEED;
      const vx = Math.cos(action.angleRad) * speed;
      const vz = Math.sin(action.angleRad) * speed;

      const players = state.players.map((p) => {
        if (p.playerId !== playerId) return p;
        return {
          ...p,
          lastSafeX: p.x,
          lastSafeZ: p.z,
          vx,
          vz,
          moving: true,
          strokesOnHole: p.strokesOnHole + 1,
        };
      });

      return { ...state, players };
    },

    tick(state: MiniGolfState, dtMs: number): MiniGolfState {
      if (state.phase === 'finished') return state;
      const clampedDtMs = Math.min(120, Math.max(10, dtMs));
      const dtSec = clampedDtMs / 1000;
      const nextElapsed = state.elapsedMs + clampedDtMs;

      if (state.phase === 'hole_summary') {
        const nextRem = Math.max(0, state.phaseRemainingMs - clampedDtMs);
        if (nextRem > 0) {
          return { ...state, elapsedMs: nextElapsed, phaseRemainingMs: nextRem };
        }
        const nextHole = state.holeIndex + 1;
        if (nextHole >= GOLF_COURSES.length) {
          return { ...state, elapsedMs: nextElapsed, phase: 'finished', phaseRemainingMs: 0 };
        }
        const course = GOLF_COURSES[nextHole];
        return {
          ...state,
          elapsedMs: nextElapsed,
          phase: 'playing_hole',
          holeIndex: nextHole,
          phaseRemainingMs: HOLE_DURATION_MS,
          players: state.players.map((p) => ({
            ...p,
            x: course.tee[0],
            z: course.tee[1],
            vx: 0,
            vz: 0,
            lastSafeX: course.tee[0],
            lastSafeZ: course.tee[1],
            moving: false,
            sunk: false,
            strokesOnHole: 0,
          })),
        };
      }

      const course = GOLF_COURSES[state.holeIndex];
      const nextPlayers = state.players.map((p) => {
        const copy = { ...p };
        stepBallPhysics(copy, course, nextElapsed, dtSec);
        if (!copy.moving && !copy.sunk && copy.strokesOnHole >= MAX_STROKES_PER_HOLE) {
          copy.sunk = true;
        }
        return copy;
      });

      const nextRem = Math.max(0, state.phaseRemainingMs - clampedDtMs);
      const allSunk = nextPlayers.every((p) => p.sunk);

      if (allSunk || nextRem === 0) {
        return {
          ...state,
          elapsedMs: nextElapsed,
          phase: 'hole_summary',
          phaseRemainingMs: HOLE_SUMMARY_MS,
          players: finalizeHoleScores(nextPlayers),
        };
      }

      return {
        ...state,
        elapsedMs: nextElapsed,
        phaseRemainingMs: nextRem,
        players: nextPlayers,
      };
    },

    projectStateForPlayer(state: MiniGolfState, playerId: string | null): MiniGolfPlayerView {
      const owner = playerId ? state.players.find((p) => p.playerId === playerId) : undefined;
      return {
        phase: state.phase,
        locale: state.locale,
        holeIndex: state.holeIndex,
        totalHoles: GOLF_COURSES.length,
        elapsedMs: state.elapsedMs,
        phaseRemainingMs: state.phaseRemainingMs,
        course: GOLF_COURSES[state.holeIndex],
        players: state.players.map(({ botDifficulty: _b, ...rest }) => rest),
        myPlayerId: owner ? owner.playerId : null,
        outcome: computeOutcome(state),
      };
    },

    computeBotAction(
      view: MiniGolfPlayerView,
      botId: string,
      difficulty: BotDifficulty,
      rng: () => number,
    ): MiniGolfAction | null {
      return botFn(view, botId, difficulty, rng);
    },

    botCadenceMs(difficulty: BotDifficulty, rng: () => number): number {
      if (difficulty === 'easy') return randInt(rng, 1300, 2000);
      if (difficulty === 'medium') return randInt(rng, 900, 1500);
      return randInt(rng, 650, 1100);
    },

    getOutcome(state: MiniGolfState): GameOutcome | null {
      return computeOutcome(state);
    },
  };
}
