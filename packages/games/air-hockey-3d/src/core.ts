import {
  randInt,
  type BotDifficulty,
  type GameConfig,
  type GameDefinition,
  type GameOutcome,
  type PlayerSlot,
} from '@arenaverse/game-sdk';

export const RINK_WIDTH = 6.0;
export const RINK_LENGTH = 10.0;
export const RINK_HALF_W = RINK_WIDTH / 2;
export const RINK_HALF_L = RINK_LENGTH / 2;
export const GOAL_HALF_WIDTH = 1.15;
export const PUCK_RADIUS = 0.28;
export const MALLET_RADIUS = 0.44;
export const WIN_SCORE = 7;
export const MAX_PUCK_SPEED = 14.5;

export const MATCH_DURATION_MS = 180_000;
export const GOAL_PAUSE_MS = 1_400;
export const KICKOFF_Z_OFFSET = 0.8;
export const HOME_Z_OFFSET = 3.25;
export const MIN_MALLET_CENTER_Z = MALLET_RADIUS + 0.08;

export const SEAT_COLORS = ['#00C2FF', '#FF4D6D'] as const;

const SUB_STEPS = 3;
const MAX_MALLET_SPEED = 17.0;
const WALL_RESTITUTION = 0.94;
const MALLET_RESTITUTION = 0.88;
const MALLET_STRIKE_BOOST = 0.18;
const TABLE_FRICTION_PER_SUBSTEP = 0.996;
const CORNER_STALL_SPEED = 0.25;
const CORNER_STALL_MARGIN = 0.95;
const CORNER_NUDGE_ACCEL = 1.8;

export type AirHockeyPhase = 'playing' | 'goal_pause' | 'finished';

export type AirHockeyAction = {
  type: 'MOVE_MALLET';
  x: number;
  z: number;
};

export interface AirHockeyPuckState {
  x: number;
  z: number;
  vx: number;
  vz: number;
}

export interface AirHockeyPlayerState {
  playerId: string;
  nickname: string;
  avatarConfig: string;
  isBot: boolean;
  botDifficulty?: BotDifficulty;
  seatIndex: 0 | 1;
  color: string;
  x: number;
  z: number;
  targetX: number;
  targetZ: number;
  vx: number;
  vz: number;
  score: number;
}

export interface AirHockeyState {
  seed: number;
  locale: 'id' | 'en';
  phase: AirHockeyPhase;
  puck: AirHockeyPuckState;
  players: AirHockeyPlayerState[];
  scores: [number, number];
  lastScorerId: string | null;
  lastConcededSeat: 0 | 1 | null;
  goalBurstAt: number | null;
  elapsedMs: number;
  phaseRemainingMs: number;
  matchRemainingMs: number;
  goldenGoal: boolean;
  hitCount: number;
  wallHitCount: number;
  goalCount: number;
}

export interface AirHockeyPlayerSummary {
  playerId: string;
  nickname: string;
  avatarConfig: string;
  isBot: boolean;
  seatIndex: 0 | 1;
  color: string;
  score: number;
}

export interface AirHockeyMalletView {
  playerId: string;
  seatIndex: 0 | 1;
  color: string;
  x: number;
  z: number;
  vx: number;
  vz: number;
}

export interface AirHockeyPlayerView {
  phase: AirHockeyPhase;
  locale: 'id' | 'en';
  puck: AirHockeyPuckState;
  mallets: AirHockeyMalletView[];
  scores: [number, number];
  lastScorerId: string | null;
  goalBurstAt: number | null;
  phaseRemainingMs: number;
  matchRemainingMs: number;
  goldenGoal: boolean;
  hitCount: number;
  wallHitCount: number;
  goalCount: number;
  players: AirHockeyPlayerSummary[];
  viewerSeat: 0 | 1 | null;
  myPlayerId: string | null;
  outcome: GameOutcome | null;
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function getHomeMalletPosition(seatIndex: 0 | 1): { x: number; z: number } {
  return {
    x: 0,
    z: seatIndex === 0 ? HOME_Z_OFFSET : -HOME_Z_OFFSET,
  };
}

export function clampMalletTarget(seatIndex: 0 | 1, x: number, z: number): { x: number; z: number } {
  const maxX = RINK_HALF_W - MALLET_RADIUS;
  const clampedX = clamp(x, -maxX, maxX);
  const clampedZ =
    seatIndex === 0
      ? clamp(z, MIN_MALLET_CENTER_Z, RINK_HALF_L - MALLET_RADIUS)
      : clamp(z, -RINK_HALF_L + MALLET_RADIUS, -MIN_MALLET_CENTER_Z);
  return { x: clampedX, z: clampedZ };
}

function clampPuckSpeed(puck: AirHockeyPuckState): void {
  const speed = Math.hypot(puck.vx, puck.vz);
  if (speed > MAX_PUCK_SPEED) {
    const scale = MAX_PUCK_SPEED / speed;
    puck.vx *= scale;
    puck.vz *= scale;
  }
}

function resolveMalletPuckCollision(m: AirHockeyPlayerState, puck: AirHockeyPuckState): boolean {
  const dx = puck.x - m.x;
  const dz = puck.z - m.z;
  const minDist = PUCK_RADIUS + MALLET_RADIUS;
  const distSq = dx * dx + dz * dz;
  if (distSq >= minDist * minDist) return false;

  let nx = 0;
  let nz = m.seatIndex === 0 ? -1 : 1;
  if (distSq > 1e-10) {
    const dist = Math.sqrt(distSq);
    nx = dx / dist;
    nz = dz / dist;
  }

  // Separate puck cleanly outside the mallet perimeter
  puck.x = m.x + nx * (minDist + 0.001);
  puck.z = m.z + nz * (minDist + 0.001);

  const rvx = puck.vx - m.vx;
  const rvz = puck.vz - m.vz;
  const vn = rvx * nx + rvz * nz;

  if (vn < 0) {
    const impulse = -(1 + MALLET_RESTITUTION) * vn;
    puck.vx += impulse * nx;
    puck.vz += impulse * nz;

    const malletPush = m.vx * nx + m.vz * nz;
    if (malletPush > 0.5) {
      puck.vx += malletPush * MALLET_STRIKE_BOOST * nx;
      puck.vz += malletPush * MALLET_STRIKE_BOOST * nz;
    }

    clampPuckSpeed(puck);
    return true;
  }

  // Even on a gentle overlap without approaching relative speed, add a small push when mallet moves into puck
  const malletPush = m.vx * nx + m.vz * nz;
  if (malletPush > 0.25) {
    puck.vx += malletPush * MALLET_STRIKE_BOOST * nx;
    puck.vz += malletPush * MALLET_STRIKE_BOOST * nz;
    clampPuckSpeed(puck);
    return true;
  }

  return false;
}

function resolveWallsAndGoal(puck: AirHockeyPuckState): { wallHit: boolean; concededSeat: 0 | 1 | null } {
  let wallHit = false;
  const minX = -RINK_HALF_W + PUCK_RADIUS;
  const maxX = RINK_HALF_W - PUCK_RADIUS;

  if (puck.x < minX) {
    puck.x = minX;
    puck.vx = Math.abs(puck.vx) * WALL_RESTITUTION;
    wallHit = true;
  } else if (puck.x > maxX) {
    puck.x = maxX;
    puck.vx = -Math.abs(puck.vx) * WALL_RESTITUTION;
    wallHit = true;
  }

  const endLimit = RINK_HALF_L - PUCK_RADIUS;
  const inGoalMouth = Math.abs(puck.x) < GOAL_HALF_WIDTH;

  if (puck.z >= endLimit) {
    if (inGoalMouth) {
      const pocketLimitX = GOAL_HALF_WIDTH - 0.04;
      if (Math.abs(puck.x) > pocketLimitX) {
        puck.x = Math.sign(puck.x) * pocketLimitX;
        puck.vx = -puck.vx * 0.6;
        wallHit = true;
      }
      if (puck.z >= RINK_HALF_L) {
        return { wallHit, concededSeat: 0 };
      }
    } else {
      puck.z = endLimit;
      puck.vz = -Math.abs(puck.vz) * WALL_RESTITUTION;
      wallHit = true;
    }
  } else if (puck.z <= -endLimit) {
    if (inGoalMouth) {
      const pocketLimitX = GOAL_HALF_WIDTH - 0.04;
      if (Math.abs(puck.x) > pocketLimitX) {
        puck.x = Math.sign(puck.x) * pocketLimitX;
        puck.vx = -puck.vx * 0.6;
        wallHit = true;
      }
      if (puck.z <= -RINK_HALF_L) {
        return { wallHit, concededSeat: 1 };
      }
    } else {
      puck.z = -endLimit;
      puck.vz = Math.abs(puck.vz) * WALL_RESTITUTION;
      wallHit = true;
    }
  }

  return { wallHit, concededSeat: null };
}

function resetMalletsHome(players: AirHockeyPlayerState[]): AirHockeyPlayerState[] {
  return players.map((p) => {
    const home = getHomeMalletPosition(p.seatIndex);
    return {
      ...p,
      x: home.x,
      z: home.z,
      targetX: home.x,
      targetZ: home.z,
      vx: 0,
      vz: 0,
    };
  });
}

function computeOutcome(state: AirHockeyState): GameOutcome | null {
  if (state.phase !== 'finished') return null;
  const sorted = [...state.players].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.seatIndex - b.seatIndex;
  });
  return {
    rankings: sorted.map((p, idx) => ({
      playerId: p.playerId,
      nickname: p.nickname,
      rank: idx + 1,
      score: p.score,
      isBot: p.isBot,
    })),
    matchSummary: {
      scores: [...state.scores],
      winScore: WIN_SCORE,
      goldenGoal: state.goldenGoal,
      elapsedMs: state.elapsedMs,
      hitCount: state.hitCount,
      wallHitCount: state.wallHitCount,
      goalCount: state.goalCount,
    },
  };
}

export function createAirHockeyDefinition(
  botFn: (
    view: AirHockeyPlayerView,
    botId: string,
    difficulty: BotDifficulty,
    rng: () => number,
    nowMs: number,
  ) => AirHockeyAction | null,
): GameDefinition<AirHockeyState, AirHockeyPlayerView, AirHockeyAction> {
  return {
    id: 'air-hockey-3d',
    profile: 'realtime-tick',
    tickRateHz: 20,
    minPlayers: 2,
    maxPlayers: 2,
    publicMaxPlayers: 2,
    rankedEnabled: true,
    overflowPolicy: 'spectate-rotate',

    createInitialState(players: PlayerSlot[], config: GameConfig): AirHockeyState {
      const ordered = [...players].sort((a, b) => a.seatIndex - b.seatIndex).slice(0, 2);
      return {
        seed: config.seed,
        locale: config.locale,
        phase: 'playing',
        puck: { x: 0, z: 0, vx: 0, vz: 0 },
        players: ordered.map((p, idx) => {
          const seatIndex: 0 | 1 = idx === 0 ? 0 : 1;
          const home = getHomeMalletPosition(seatIndex);
          return {
            playerId: p.playerId,
            nickname: p.nickname,
            avatarConfig: p.avatarConfig,
            isBot: p.isBot,
            botDifficulty: p.botDifficulty,
            seatIndex,
            color: SEAT_COLORS[seatIndex],
            x: home.x,
            z: home.z,
            targetX: home.x,
            targetZ: home.z,
            vx: 0,
            vz: 0,
            score: 0,
          };
        }),
        scores: [0, 0],
        lastScorerId: null,
        lastConcededSeat: null,
        goalBurstAt: null,
        elapsedMs: 0,
        phaseRemainingMs: 0,
        matchRemainingMs: MATCH_DURATION_MS,
        goldenGoal: false,
        hitCount: 0,
        wallHitCount: 0,
        goalCount: 0,
      };
    },

    validateAction(state: AirHockeyState, playerId: string, action: AirHockeyAction) {
      if (state.phase !== 'playing') return { ok: false as const, reason: 'ROUND_NOT_ACTIVE' };
      const player = state.players.find((p) => p.playerId === playerId);
      if (!player) return { ok: false as const, reason: 'NOT_IN_MATCH' };
      if (!action || action.type !== 'MOVE_MALLET') return { ok: false as const, reason: 'INVALID_ACTION' };
      if (!Number.isFinite(action.x) || !Number.isFinite(action.z)) {
        return { ok: false as const, reason: 'BAD_COORDS' };
      }
      return { ok: true as const };
    },

    applyAction(state: AirHockeyState, playerId: string, action: AirHockeyAction): AirHockeyState {
      const check = this.validateAction(state, playerId, action);
      if (!check.ok) return state;

      return {
        ...state,
        players: state.players.map((p) => {
          if (p.playerId !== playerId) return p;
          const clamped = clampMalletTarget(p.seatIndex, action.x, action.z);
          return {
            ...p,
            targetX: clamped.x,
            targetZ: clamped.z,
          };
        }),
      };
    },

    tick(state: AirHockeyState, dtMs: number, nowMs: number): AirHockeyState {
      if (state.phase === 'finished') return state;

      const clampedDtMs = Math.min(120, Math.max(10, dtMs));
      const dtSec = clampedDtMs / 1000;
      const nextElapsed = state.elapsedMs + clampedDtMs;

      if (state.phase === 'goal_pause') {
        const nextRem = Math.max(0, state.phaseRemainingMs - clampedDtMs);
        if (nextRem > 0) {
          return {
            ...state,
            elapsedMs: nextElapsed,
            phaseRemainingMs: nextRem,
          };
        }
        const kickoffZ =
          state.lastConcededSeat === 0
            ? KICKOFF_Z_OFFSET
            : state.lastConcededSeat === 1
              ? -KICKOFF_Z_OFFSET
              : 0;
        return {
          ...state,
          elapsedMs: nextElapsed,
          phase: 'playing',
          phaseRemainingMs: 0,
          puck: { x: 0, z: kickoffZ, vx: 0, vz: 0 },
          players: resetMalletsHome(state.players),
        };
      }

      const subDt = dtSec / SUB_STEPS;
      const nextPuck: AirHockeyPuckState = { ...state.puck };
      const nextPlayers: AirHockeyPlayerState[] = state.players.map((p) => ({ ...p }));

      // Distribute desired mallet motion evenly across sub-steps to prevent high-speed tunneling
      const maxTickStep = MAX_MALLET_SPEED * dtSec;
      const perSubStep = nextPlayers.map((p) => {
        const dx = p.targetX - p.x;
        const dz = p.targetZ - p.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 1e-6) {
          return { dx: 0, dz: 0, rawVx: 0, rawVz: 0 };
        }
        const travel = Math.min(dist, maxTickStep);
        const stepX = (dx / dist) * travel;
        const stepZ = (dz / dist) * travel;
        return {
          dx: stepX / SUB_STEPS,
          dz: stepZ / SUB_STEPS,
          rawVx: stepX / dtSec,
          rawVz: stepZ / dtSec,
        };
      });

      let didMalletHit = false;
      let didWallHit = false;
      let concededSeat: 0 | 1 | null = null;

      for (let step = 0; step < SUB_STEPS; step += 1) {
        // Advance mallets and smooth velocities
        for (let i = 0; i < nextPlayers.length; i += 1) {
          const p = nextPlayers[i];
          const delta = perSubStep[i];
          const clamped = clampMalletTarget(p.seatIndex, p.x + delta.dx, p.z + delta.dz);
          p.x = clamped.x;
          p.z = clamped.z;
          p.vx = p.vx * 0.35 + delta.rawVx * 0.65;
          p.vz = p.vz * 0.35 + delta.rawVz * 0.65;
          if (Math.abs(p.vx) < 0.04) p.vx = 0;
          if (Math.abs(p.vz) < 0.04) p.vz = 0;
        }

        // Advance puck
        nextPuck.x += nextPuck.vx * subDt;
        nextPuck.z += nextPuck.vz * subDt;

        // Mallet-puck collisions
        for (const p of nextPlayers) {
          if (resolveMalletPuckCollision(p, nextPuck)) {
            didMalletHit = true;
          }
        }

        // Wall reflections and goal opening check
        const wallOutcome = resolveWallsAndGoal(nextPuck);
        if (wallOutcome.wallHit) didWallHit = true;
        if (wallOutcome.concededSeat !== null) {
          concededSeat = wallOutcome.concededSeat;
          break;
        }

        // Air-hockey table friction
        nextPuck.vx *= TABLE_FRICTION_PER_SUBSTEP;
        nextPuck.vz *= TABLE_FRICTION_PER_SUBSTEP;

        // Gentle deterministic anti-stall nudge only if dead in a corner
        const puckSpeed = Math.hypot(nextPuck.vx, nextPuck.vz);
        if (
          puckSpeed < CORNER_STALL_SPEED &&
          Math.abs(nextPuck.x) > RINK_HALF_W - CORNER_STALL_MARGIN &&
          Math.abs(nextPuck.z) > RINK_HALF_L - CORNER_STALL_MARGIN
        ) {
          const toCenterDist = Math.hypot(nextPuck.x, nextPuck.z) || 1;
          nextPuck.vx += (-nextPuck.x / toCenterDist) * CORNER_NUDGE_ACCEL * subDt;
          nextPuck.vz += (-nextPuck.z / toCenterDist) * CORNER_NUDGE_ACCEL * subDt;
        }

        clampPuckSpeed(nextPuck);
      }

      const nextHitCount = state.hitCount + (didMalletHit ? 1 : 0);
      const nextWallHitCount = state.wallHitCount + (didWallHit ? 1 : 0);

      if (concededSeat !== null) {
        const scorerSeat: 0 | 1 = concededSeat === 0 ? 1 : 0;
        const nextScores: [number, number] = [state.scores[0], state.scores[1]];
        nextScores[scorerSeat] += 1;

        const updatedPlayers = nextPlayers.map((p) =>
          p.seatIndex === scorerSeat ? { ...p, score: nextScores[scorerSeat] } : p,
        );
        const scorer = updatedPlayers.find((p) => p.seatIndex === scorerSeat) ?? updatedPlayers[0];
        const wonMatch = nextScores[scorerSeat] >= WIN_SCORE || state.goldenGoal;

        // Park puck cleanly at the scored goal line while paused/finished
        const parkedPuck: AirHockeyPuckState = {
          x: clamp(nextPuck.x, -GOAL_HALF_WIDTH + 0.1, GOAL_HALF_WIDTH - 0.1),
          z: concededSeat === 0 ? RINK_HALF_L + 0.08 : -(RINK_HALF_L + 0.08),
          vx: 0,
          vz: 0,
        };

        return {
          ...state,
          elapsedMs: nextElapsed,
          phase: wonMatch ? 'finished' : 'goal_pause',
          phaseRemainingMs: wonMatch ? 0 : GOAL_PAUSE_MS,
          puck: parkedPuck,
          players: updatedPlayers,
          scores: nextScores,
          lastScorerId: scorer ? scorer.playerId : null,
          lastConcededSeat: concededSeat,
          goalBurstAt: nowMs,
          hitCount: nextHitCount,
          wallHitCount: nextWallHitCount,
          goalCount: state.goalCount + 1,
        };
      }

      const nextMatchRemaining = Math.max(0, state.matchRemainingMs - clampedDtMs);
      let nextPhase: AirHockeyPhase = 'playing';
      let nextGoldenGoal = state.goldenGoal;

      if (nextMatchRemaining === 0) {
        if (state.scores[0] !== state.scores[1]) {
          nextPhase = 'finished';
        } else {
          nextGoldenGoal = true;
        }
      }

      return {
        ...state,
        elapsedMs: nextElapsed,
        phase: nextPhase,
        matchRemainingMs: nextMatchRemaining,
        goldenGoal: nextGoldenGoal,
        puck: nextPuck,
        players: nextPlayers,
        hitCount: nextHitCount,
        wallHitCount: nextWallHitCount,
      };
    },

    projectStateForPlayer(state: AirHockeyState, playerId: string | null): AirHockeyPlayerView {
      const owner = playerId ? state.players.find((p) => p.playerId === playerId) : undefined;
      return {
        phase: state.phase,
        locale: state.locale,
        puck: {
          x: round3(state.puck.x),
          z: round3(state.puck.z),
          vx: round3(state.puck.vx),
          vz: round3(state.puck.vz),
        },
        mallets: state.players.map((p) => ({
          playerId: p.playerId,
          seatIndex: p.seatIndex,
          color: p.color,
          x: round3(p.x),
          z: round3(p.z),
          vx: round3(p.vx),
          vz: round3(p.vz),
        })),
        scores: [state.scores[0], state.scores[1]],
        lastScorerId: state.lastScorerId,
        goalBurstAt: state.goalBurstAt,
        phaseRemainingMs: state.phaseRemainingMs,
        matchRemainingMs: state.matchRemainingMs,
        goldenGoal: state.goldenGoal,
        hitCount: state.hitCount,
        wallHitCount: state.wallHitCount,
        goalCount: state.goalCount,
        players: state.players.map((p) => ({
          playerId: p.playerId,
          nickname: p.nickname,
          avatarConfig: p.avatarConfig,
          isBot: p.isBot,
          seatIndex: p.seatIndex,
          color: p.color,
          score: p.score,
        })),
        viewerSeat: owner ? owner.seatIndex : null,
        myPlayerId: owner ? owner.playerId : null,
        outcome: computeOutcome(state),
      };
    },

    computeBotAction(
      view: AirHockeyPlayerView,
      botId: string,
      difficulty: BotDifficulty,
      rng: () => number,
      nowMs: number,
    ): AirHockeyAction | null {
      return botFn(view, botId, difficulty, rng, nowMs);
    },

    botCadenceMs(difficulty: BotDifficulty, rng: () => number): number {
      if (difficulty === 'easy') return randInt(rng, 140, 210);
      if (difficulty === 'medium') return randInt(rng, 85, 130);
      return randInt(rng, 45, 75);
    },

    getOutcome(state: AirHockeyState): GameOutcome | null {
      return computeOutcome(state);
    },
  };
}
