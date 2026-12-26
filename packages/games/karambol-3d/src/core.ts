import type {
  BotDifficulty,
  GameConfig,
  GameOutcome,
  PlayerSlot,
} from '@arenaverse/game-sdk';

export const BOARD_HALF = 4.0;
export const BOARD_SIZE = BOARD_HALF * 2;
export const POCKET_OFFSET = 3.52;
export const POCKET_RADIUS = 0.44;
export const COIN_RADIUS = 0.24;
export const STRIKER_RADIUS = 0.31;
export const MAX_SHOT_SPEED = 14.0;
export const BASELINE_OFFSET = 2.75;
export const BASELINE_HALF_SPAN = 2.2;

export const MIN_SHOT_POWER = 0.15;
export const MAX_SHOT_POWER = 1.0;

export const COIN_POINTS = 10;
export const QUEEN_POINTS = 30;
export const FOUL_PENALTY = 10;

export const TURN_DURATION_MS = 25_000;
export const MAX_SIM_MS = 4_500;
export const STOP_SPEED = 0.06;

const SUB_STEPS = 3;
const WALL_RESTITUTION = 0.86;
const PIECE_RESTITUTION = 0.92;
const FRICTION_PER_SUBSTEP = 0.986;
const POCKET_SUCTION_RADIUS = POCKET_RADIUS * 1.18;
const POCKET_SUCTION_ACCEL = 3.2;
const COIN_MASS = 1.0;
const STRIKER_MASS = 1.35;

export const POCKETS: ReadonlyArray<{ x: number; z: number }> = [
  { x: -POCKET_OFFSET, z: -POCKET_OFFSET },
  { x: POCKET_OFFSET, z: -POCKET_OFFSET },
  { x: -POCKET_OFFSET, z: POCKET_OFFSET },
  { x: POCKET_OFFSET, z: POCKET_OFFSET },
];

export const SEAT_COLORS = ['#00C2FF', '#FF4D6D', '#FFB703', '#22C55E'] as const;

export type BaselineSide = 'south' | 'north' | 'west' | 'east';
export type CoinKind = 'white' | 'black' | 'queen';
export type KarambolPhase = 'aiming' | 'simulating' | 'finished';

export type KarambolAction =
  | { type: 'POSITION_STRIKER'; offset: number }
  | { type: 'STRIKE'; angle: number; power: number };

export interface KarambolCoin {
  id: string;
  kind: CoinKind;
  points: number;
  x: number;
  z: number;
  vx: number;
  vz: number;
  pocketed: boolean;
}

export interface KarambolStriker {
  x: number;
  z: number;
  vx: number;
  vz: number;
  offset: number;
  baselineSide: BaselineSide;
  pocketed: boolean;
  lastAngle: number;
  lastPower: number;
}

export interface KarambolPlayerState {
  playerId: string;
  nickname: string;
  avatarConfig: string;
  isBot: boolean;
  botDifficulty?: BotDifficulty;
  seatIndex: number;
  baselineSide: BaselineSide;
  color: string;
  score: number;
  coinsPocketed: number;
  queenPocketed: boolean;
}

export interface KarambolEvent {
  id: number;
  kind: 'queen' | 'pocket' | 'foul' | 'miss' | 'timeout' | 'win';
  seatIndex: number;
  playerId: string;
  nickname: string;
  pointsDelta: number;
  extraTurn: boolean;
  coinsGained: number;
  text: string;
}

export interface KarambolShotSummary {
  pocketedCoins: number;
  pocketedQueen: boolean;
  pointsGained: number;
  foul: boolean;
}

export interface KarambolState {
  seed: number;
  locale: 'id' | 'en';
  phase: KarambolPhase;
  players: KarambolPlayerState[];
  coins: KarambolCoin[];
  striker: KarambolStriker;
  currentSeat: number;
  turnEndsAt: number;
  simElapsedMs: number;
  lastEvent: KarambolEvent | null;
  shotSummary: KarambolShotSummary;
  winnerId: string | null;
  turnCount: number;
  eventSeq: number;
  hitCount: number;
  wallHitCount: number;
  pocketCount: number;
  foulCount: number;
}

export interface KarambolPlayerSummary {
  playerId: string;
  nickname: string;
  avatarConfig: string;
  isBot: boolean;
  seatIndex: number;
  baselineSide: BaselineSide;
  color: string;
  score: number;
  coinsPocketed: number;
  queenPocketed: boolean;
}

export interface KarambolCoinView {
  id: string;
  kind: CoinKind;
  points: number;
  x: number;
  z: number;
  vx: number;
  vz: number;
  pocketed: boolean;
}

export interface KarambolStrikerView {
  x: number;
  z: number;
  vx: number;
  vz: number;
  offset: number;
  baselineSide: BaselineSide;
  pocketed: boolean;
  lastAngle: number;
  lastPower: number;
}

export interface KarambolPlayerView {
  seed: number;
  locale: 'id' | 'en';
  phase: KarambolPhase;
  viewerSeat: number | null;
  currentSeat: number;
  currentTurnPlayerId: string | null;
  players: KarambolPlayerSummary[];
  coins: KarambolCoinView[];
  striker: KarambolStrikerView;
  remainingCoins: number;
  queenRemaining: boolean;
  turnEndsAt: number;
  simElapsedMs: number;
  lastEvent: KarambolEvent | null;
  winnerId: string | null;
  turnCount: number;
  hitCount: number;
  wallHitCount: number;
  pocketCount: number;
  foulCount: number;
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

export function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

export function clampBaselineOffset(offset: number): number {
  if (!Number.isFinite(offset)) return 0;
  return clamp(offset, -BASELINE_HALF_SPAN, BASELINE_HALF_SPAN);
}

export function clampShotPower(power: number): number {
  if (!Number.isFinite(power)) return 0.5;
  return clamp(power, MIN_SHOT_POWER, MAX_SHOT_POWER);
}

/**
 * Assigns natural Carrom seating:
 * - 2p: Seat 0 South (+Z), Seat 1 North (-Z)
 * - 3-4p: Seat 0 South (+Z), Seat 1 North (-Z), Seat 2 West (-X), Seat 3 East (+X)
 */
export function getSeatBaselineSide(seatIndex: number): BaselineSide {
  switch (seatIndex % 4) {
    case 0:
      return 'south';
    case 1:
      return 'north';
    case 2:
      return 'west';
    default:
      return 'east';
  }
}

/**
 * Forward inward shooting angle (world XZ, where direction = (cos(angle), sin(angle))).
 */
export function getBaselineForwardAngle(side: BaselineSide): number {
  switch (side) {
    case 'south':
      return -Math.PI / 2;
    case 'north':
      return Math.PI / 2;
    case 'west':
      return 0;
    case 'east':
      return Math.PI;
  }
}

/**
 * Converts a scalar baseline offset in [-BASELINE_HALF_SPAN, BASELINE_HALF_SPAN]
 * into world XZ coordinates. Positive offset moves right from that seat's perspective.
 */
export function getStrikerPositionForBaseline(
  side: BaselineSide,
  offset: number,
): { x: number; z: number } {
  const o = clampBaselineOffset(offset);
  switch (side) {
    case 'south':
      return { x: o, z: BASELINE_OFFSET };
    case 'north':
      return { x: -o, z: -BASELINE_OFFSET };
    case 'west':
      return { x: -BASELINE_OFFSET, z: o };
    case 'east':
      return { x: BASELINE_OFFSET, z: -o };
  }
}

/**
 * Normalizes an angle to [-PI, PI].
 */
export function normalizeAngle(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * Creates the classic 19-coin center Carrom rack:
 * - 1 Red Queen at (0, 0) worth 30 pts
 * - 6 inner coins alternating white/black worth 10 pts each
 * - 12 outer coins alternating white/black worth 10 pts each
 */
export function createInitialRack(): KarambolCoin[] {
  const coins: KarambolCoin[] = [
    {
      id: 'queen',
      kind: 'queen',
      points: QUEEN_POINTS,
      x: 0,
      z: 0,
      vx: 0,
      vz: 0,
      pocketed: false,
    },
  ];

  const innerRadius = COIN_RADIUS * 2 + 0.03;
  for (let i = 0; i < 6; i += 1) {
    const angle = (i * Math.PI) / 3;
    const kind: CoinKind = i % 2 === 0 ? 'white' : 'black';
    coins.push({
      id: `inner-${i}`,
      kind,
      points: COIN_POINTS,
      x: Math.cos(angle) * innerRadius,
      z: Math.sin(angle) * innerRadius,
      vx: 0,
      vz: 0,
      pocketed: false,
    });
  }

  const outerRadius = COIN_RADIUS * 4 + 0.06;
  for (let i = 0; i < 12; i += 1) {
    const angle = (i * Math.PI) / 6;
    const kind: CoinKind = i % 2 === 0 ? 'white' : 'black';
    coins.push({
      id: `outer-${i}`,
      kind,
      points: COIN_POINTS,
      x: Math.cos(angle) * outerRadius,
      z: Math.sin(angle) * outerRadius,
      vx: 0,
      vz: 0,
      pocketed: false,
    });
  }

  return coins;
}

function resetStrikerForSeat(side: BaselineSide): KarambolStriker {
  const pos = getStrikerPositionForBaseline(side, 0);
  return {
    x: pos.x,
    z: pos.z,
    vx: 0,
    vz: 0,
    offset: 0,
    baselineSide: side,
    pocketed: false,
    lastAngle: getBaselineForwardAngle(side),
    lastPower: 0.65,
  };
}

function emptyShotSummary(): KarambolShotSummary {
  return {
    pocketedCoins: 0,
    pocketedQueen: false,
    pointsGained: 0,
    foul: false,
  };
}

function cloneState(state: KarambolState): KarambolState {
  return {
    ...state,
    players: state.players.map((p) => ({ ...p })),
    coins: state.coins.map((c) => ({ ...c })),
    striker: { ...state.striker },
    lastEvent: state.lastEvent ? { ...state.lastEvent } : null,
    shotSummary: { ...state.shotSummary },
  };
}

function sortPlayersForRanking(players: KarambolPlayerState[]): KarambolPlayerState[] {
  return [...players].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (Number(b.queenPocketed) !== Number(a.queenPocketed)) {
      return Number(b.queenPocketed) - Number(a.queenPocketed);
    }
    if (b.coinsPocketed !== a.coinsPocketed) return b.coinsPocketed - a.coinsPocketed;
    return a.seatIndex - b.seatIndex;
  });
}

export function createKarambolInitialState(
  players: PlayerSlot[],
  config: GameConfig,
  nowMs: number,
): KarambolState {
  const ordered = [...players].sort((a, b) => a.seatIndex - b.seatIndex).slice(0, 4);
  const playerStates: KarambolPlayerState[] = ordered.map((slot, idx) => {
    const seatIndex = idx;
    const baselineSide = getSeatBaselineSide(seatIndex);
    return {
      playerId: slot.playerId,
      nickname: slot.nickname,
      avatarConfig: slot.avatarConfig,
      isBot: slot.isBot,
      botDifficulty: slot.botDifficulty,
      seatIndex,
      baselineSide,
      color: SEAT_COLORS[seatIndex % SEAT_COLORS.length],
      score: 0,
      coinsPocketed: 0,
      queenPocketed: false,
    };
  });

  const firstSide = playerStates[0]?.baselineSide ?? 'south';
  return {
    seed: config.seed,
    locale: config.locale,
    phase: 'aiming',
    players: playerStates,
    coins: createInitialRack(),
    striker: resetStrikerForSeat(firstSide),
    currentSeat: 0,
    turnEndsAt: nowMs + TURN_DURATION_MS,
    simElapsedMs: 0,
    lastEvent: null,
    shotSummary: emptyShotSummary(),
    winnerId: null,
    turnCount: 1,
    eventSeq: 0,
    hitCount: 0,
    wallHitCount: 0,
    pocketCount: 0,
    foulCount: 0,
  };
}

export function validateKarambolAction(
  state: KarambolState,
  playerId: string,
  action: KarambolAction,
): { ok: true } | { ok: false; reason: string } {
  if (state.phase !== 'aiming') {
    return { ok: false, reason: 'not_aiming' };
  }
  const activePlayer = state.players[state.currentSeat];
  if (!activePlayer || activePlayer.playerId !== playerId) {
    return { ok: false, reason: 'not_your_turn' };
  }
  if (!action || typeof action !== 'object') {
    return { ok: false, reason: 'invalid_action' };
  }
  if (action.type === 'POSITION_STRIKER') {
    if (typeof action.offset !== 'number' || !Number.isFinite(action.offset)) {
      return { ok: false, reason: 'invalid_offset' };
    }
    return { ok: true };
  }
  if (action.type === 'STRIKE') {
    if (typeof action.angle !== 'number' || !Number.isFinite(action.angle)) {
      return { ok: false, reason: 'invalid_angle' };
    }
    if (typeof action.power !== 'number' || !Number.isFinite(action.power)) {
      return { ok: false, reason: 'invalid_power' };
    }
    return { ok: true };
  }
  return { ok: false, reason: 'unknown_action' };
}

export function applyKarambolAction(
  state: KarambolState,
  playerId: string,
  action: KarambolAction,
  nowMs: number,
): KarambolState {
  if (!validateKarambolAction(state, playerId, action).ok) {
    return state;
  }

  const next = cloneState(state);
  const activePlayer = next.players[next.currentSeat];

  if (action.type === 'POSITION_STRIKER') {
    const offset = clampBaselineOffset(action.offset);
    const pos = getStrikerPositionForBaseline(activePlayer.baselineSide, offset);
    next.striker.offset = offset;
    next.striker.x = pos.x;
    next.striker.z = pos.z;
    next.striker.vx = 0;
    next.striker.vz = 0;
    next.striker.baselineSide = activePlayer.baselineSide;
    next.striker.pocketed = false;
    return next;
  }

  // STRIKE
  const angle = normalizeAngle(action.angle);
  const power = clampShotPower(action.power);
  const speed = power * MAX_SHOT_SPEED;

  next.striker.lastAngle = angle;
  next.striker.lastPower = power;
  next.striker.vx = Math.cos(angle) * speed;
  next.striker.vz = Math.sin(angle) * speed;
  next.striker.pocketed = false;
  next.phase = 'simulating';
  next.simElapsedMs = 0;
  next.shotSummary = emptyShotSummary();
  void nowMs;
  return next;
}

interface PhysBody {
  kind: 'striker' | 'coin';
  coin?: KarambolCoin;
  radius: number;
  mass: number;
  invMass: number;
  x: number;
  z: number;
  vx: number;
  vz: number;
  pocketed: boolean;
}

function advanceToNextTurn(
  next: KarambolState,
  keepSeat: boolean,
  nowMs: number,
): void {
  if (!keepSeat) {
    next.currentSeat = (next.currentSeat + 1) % next.players.length;
  }
  const active = next.players[next.currentSeat];
  next.striker = resetStrikerForSeat(active.baselineSide);
  next.phase = 'aiming';
  next.simElapsedMs = 0;
  next.turnEndsAt = nowMs + TURN_DURATION_MS;
  next.turnCount += 1;
  next.shotSummary = emptyShotSummary();
}

function finishGame(next: KarambolState): void {
  const ranked = sortPlayersForRanking(next.players);
  const winner = ranked[0] ?? null;
  next.phase = 'finished';
  next.winnerId = winner?.playerId ?? null;
  next.simElapsedMs = 0;
  next.striker.vx = 0;
  next.striker.vz = 0;
  if (winner) {
    next.eventSeq += 1;
    next.lastEvent = {
      id: next.eventSeq,
      kind: 'win',
      seatIndex: winner.seatIndex,
      playerId: winner.playerId,
      nickname: winner.nickname,
      pointsDelta: 0,
      extraTurn: false,
      coinsGained: 0,
      text:
        next.locale === 'en'
          ? `${winner.nickname} wins with ${winner.score} pts!`
          : `${winner.nickname} menang dengan ${winner.score} poin!`,
    };
  }
}

export function tickKarambol(
  state: KarambolState,
  dtMs: number,
  nowMs: number,
): KarambolState {
  if (state.phase === 'finished') return state;

  if (state.phase === 'aiming') {
    if (nowMs >= state.turnEndsAt) {
      const next = cloneState(state);
      const timedOutPlayer = next.players[next.currentSeat];
      next.eventSeq += 1;
      next.lastEvent = {
        id: next.eventSeq,
        kind: 'timeout',
        seatIndex: timedOutPlayer.seatIndex,
        playerId: timedOutPlayer.playerId,
        nickname: timedOutPlayer.nickname,
        pointsDelta: 0,
        extraTurn: false,
        coinsGained: 0,
        text:
          next.locale === 'en'
            ? `${timedOutPlayer.nickname} ran out of time`
            : `Waktu ${timedOutPlayer.nickname} habis`,
      };
      advanceToNextTurn(next, false, nowMs);
      return next;
    }
    return state;
  }

  // phase === 'simulating'
  const next = cloneState(state);
  const shooter = next.players[next.currentSeat];
  const clampedDtMs = Math.min(Math.max(dtMs, 0), 100);
  const dt = clampedDtMs / 1000;
  const subDt = dt / SUB_STEPS;

  next.simElapsedMs += clampedDtMs;

  const bodies: PhysBody[] = [];
  if (!next.striker.pocketed) {
    bodies.push({
      kind: 'striker',
      radius: STRIKER_RADIUS,
      mass: STRIKER_MASS,
      invMass: 1 / STRIKER_MASS,
      x: next.striker.x,
      z: next.striker.z,
      vx: next.striker.vx,
      vz: next.striker.vz,
      pocketed: false,
    });
  }
  for (const coin of next.coins) {
    if (!coin.pocketed) {
      bodies.push({
        kind: 'coin',
        coin,
        radius: COIN_RADIUS,
        mass: COIN_MASS,
        invMass: 1 / COIN_MASS,
        x: coin.x,
        z: coin.z,
        vx: coin.vx,
        vz: coin.vz,
        pocketed: false,
      });
    }
  }

  for (let step = 0; step < SUB_STEPS; step += 1) {
    // 1. Integrate positions
    for (const b of bodies) {
      if (b.pocketed) continue;
      b.x += b.vx * subDt;
      b.z += b.vz * subDt;
    }

    // 2. Pocket suction & drop check
    for (const b of bodies) {
      if (b.pocketed) continue;
      for (const pocket of POCKETS) {
        const dx = pocket.x - b.x;
        const dz = pocket.z - b.z;
        const dist = Math.hypot(dx, dz);

        if (dist < POCKET_RADIUS + b.radius * 0.14) {
          b.pocketed = true;
          b.x = pocket.x;
          b.z = pocket.z;
          b.vx = 0;
          b.vz = 0;

          if (b.kind === 'coin' && b.coin) {
            b.coin.pocketed = true;
            b.coin.vx = 0;
            b.coin.vz = 0;
            b.coin.x = pocket.x;
            b.coin.z = pocket.z;
            shooter.score += b.coin.points;
            shooter.coinsPocketed += 1;
            if (b.coin.kind === 'queen') {
              shooter.queenPocketed = true;
              next.shotSummary.pocketedQueen = true;
            }
            next.shotSummary.pocketedCoins += 1;
            next.shotSummary.pointsGained += b.coin.points;
            next.pocketCount += 1;
          } else if (b.kind === 'striker') {
            next.striker.pocketed = true;
            next.striker.vx = 0;
            next.striker.vz = 0;
            next.striker.x = pocket.x;
            next.striker.z = pocket.z;
            next.shotSummary.foul = true;
            next.foulCount += 1;
          }
          break;
        }

        if (dist < POCKET_SUCTION_RADIUS && dist > 0.001) {
          const pull = (1 - dist / POCKET_SUCTION_RADIUS) * POCKET_SUCTION_ACCEL * subDt;
          b.vx += (dx / dist) * pull;
          b.vz += (dz / dist) * pull;
        }
      }
    }

    // 3. Wall collisions
    for (const b of bodies) {
      if (b.pocketed) continue;
      const limit = BOARD_HALF - b.radius;

      if (b.x < -limit) {
        b.x = -limit;
        if (b.vx < -0.6) next.wallHitCount += 1;
        b.vx = Math.abs(b.vx) * WALL_RESTITUTION;
      } else if (b.x > limit) {
        b.x = limit;
        if (b.vx > 0.6) next.wallHitCount += 1;
        b.vx = -Math.abs(b.vx) * WALL_RESTITUTION;
      }

      if (b.z < -limit) {
        b.z = -limit;
        if (b.vz < -0.6) next.wallHitCount += 1;
        b.vz = Math.abs(b.vz) * WALL_RESTITUTION;
      } else if (b.z > limit) {
        b.z = limit;
        if (b.vz > 0.6) next.wallHitCount += 1;
        b.vz = -Math.abs(b.vz) * WALL_RESTITUTION;
      }
    }

    // 4. Circle-circle elastic collisions
    for (let i = 0; i < bodies.length; i += 1) {
      const a = bodies[i];
      if (a.pocketed) continue;
      for (let j = i + 1; j < bodies.length; j += 1) {
        const b = bodies[j];
        if (b.pocketed) continue;

        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const minDist = a.radius + b.radius;
        const distSq = dx * dx + dz * dz;

        if (distSq >= minDist * minDist || distSq < 1e-10) continue;

        const dist = Math.sqrt(distSq);
        const nx = dx / dist;
        const nz = dz / dist;

        // Positional separation proportional to inverse mass
        const overlap = minDist - dist;
        const invMassSum = a.invMass + b.invMass;
        const corr = overlap / invMassSum;
        a.x -= nx * corr * a.invMass;
        a.z -= nz * corr * a.invMass;
        b.x += nx * corr * b.invMass;
        b.z += nz * corr * b.invMass;

        // Velocity impulse
        const rvx = b.vx - a.vx;
        const rvz = b.vz - a.vz;
        const velAlongNormal = rvx * nx + rvz * nz;

        if (velAlongNormal < 0) {
          if (velAlongNormal < -0.35) {
            next.hitCount += 1;
          }
          const impulse = (-(1 + PIECE_RESTITUTION) * velAlongNormal) / invMassSum;
          a.vx -= impulse * nx * a.invMass;
          a.vz -= impulse * nz * a.invMass;
          b.vx += impulse * nx * b.invMass;
          b.vz += impulse * nz * b.invMass;
        }
      }
    }

    // 5. Talcum-powder board friction
    for (const b of bodies) {
      if (b.pocketed) continue;
      b.vx *= FRICTION_PER_SUBSTEP;
      b.vz *= FRICTION_PER_SUBSTEP;
      if (Math.hypot(b.vx, b.vz) < 0.005) {
        b.vx = 0;
        b.vz = 0;
      }
    }
  }

  // Write physics positions & velocities back to state
  let anyMoving = false;
  for (const b of bodies) {
    if (b.kind === 'striker') {
      next.striker.x = b.x;
      next.striker.z = b.z;
      next.striker.vx = b.vx;
      next.striker.vz = b.vz;
      next.striker.pocketed = b.pocketed;
    } else if (b.coin) {
      b.coin.x = b.x;
      b.coin.z = b.z;
      b.coin.vx = b.vx;
      b.coin.vz = b.vz;
      b.coin.pocketed = b.pocketed;
    }
    if (!b.pocketed && Math.hypot(b.vx, b.vz) >= STOP_SPEED) {
      anyMoving = true;
    }
  }

  const timedOut = next.simElapsedMs >= MAX_SIM_MS;
  if (!anyMoving || timedOut) {
    // Freeze residual drift cleanly
    next.striker.vx = 0;
    next.striker.vz = 0;
    for (const coin of next.coins) {
      coin.vx = 0;
      coin.vz = 0;
    }

    const summary = next.shotSummary;
    let delta = summary.pointsGained;
    if (summary.foul) {
      shooter.score -= FOUL_PENALTY;
      delta -= FOUL_PENALTY;
    }

    const remainingCoins = next.coins.filter((c) => !c.pocketed).length;
    if (remainingCoins === 0) {
      finishGame(next);
      return next;
    }

    const extraTurn = summary.pocketedCoins > 0 && !summary.foul;
    next.eventSeq += 1;

    if (summary.foul) {
      next.lastEvent = {
        id: next.eventSeq,
        kind: 'foul',
        seatIndex: shooter.seatIndex,
        playerId: shooter.playerId,
        nickname: shooter.nickname,
        pointsDelta: delta,
        extraTurn: false,
        coinsGained: summary.pocketedCoins,
        text:
          next.locale === 'en'
            ? `FOUL! Striker pocketed (-${FOUL_PENALTY})`
            : `PELANGGARAN! Striker masuk (-${FOUL_PENALTY})`,
      };
    } else if (summary.pocketedQueen) {
      next.lastEvent = {
        id: next.eventSeq,
        kind: 'queen',
        seatIndex: shooter.seatIndex,
        playerId: shooter.playerId,
        nickname: shooter.nickname,
        pointsDelta: delta,
        extraTurn: true,
        coinsGained: summary.pocketedCoins,
        text:
          next.locale === 'en'
            ? `QUEEN +${QUEEN_POINTS}! Extra turn!`
            : `RATU +${QUEEN_POINTS}! Giliran lagi!`,
      };
    } else if (summary.pocketedCoins > 0) {
      next.lastEvent = {
        id: next.eventSeq,
        kind: 'pocket',
        seatIndex: shooter.seatIndex,
        playerId: shooter.playerId,
        nickname: shooter.nickname,
        pointsDelta: delta,
        extraTurn: true,
        coinsGained: summary.pocketedCoins,
        text:
          next.locale === 'en'
            ? `POCKET +${summary.pointsGained}! Extra turn!`
            : `MASUK +${summary.pointsGained}! Giliran lagi!`,
      };
    } else {
      next.lastEvent = {
        id: next.eventSeq,
        kind: 'miss',
        seatIndex: shooter.seatIndex,
        playerId: shooter.playerId,
        nickname: shooter.nickname,
        pointsDelta: 0,
        extraTurn: false,
        coinsGained: 0,
        text: next.locale === 'en' ? 'No coin pocketed' : 'Belum masuk',
      };
    }

    advanceToNextTurn(next, extraTurn, nowMs);
  }

  return next;
}

export function projectKarambolStateForPlayer(
  state: KarambolState,
  playerId: string | null,
): KarambolPlayerView {
  const viewer = playerId ? state.players.find((p) => p.playerId === playerId) : undefined;
  const active = state.players[state.currentSeat] ?? null;
  const remainingCoins = state.coins.filter((c) => !c.pocketed).length;
  const queenRemaining = state.coins.some((c) => c.kind === 'queen' && !c.pocketed);

  return {
    seed: state.seed,
    locale: state.locale,
    phase: state.phase,
    viewerSeat: viewer ? viewer.seatIndex : null,
    currentSeat: state.currentSeat,
    currentTurnPlayerId: active ? active.playerId : null,
    players: state.players.map((p) => ({
      playerId: p.playerId,
      nickname: p.nickname,
      avatarConfig: p.avatarConfig,
      isBot: p.isBot,
      seatIndex: p.seatIndex,
      baselineSide: p.baselineSide,
      color: p.color,
      score: p.score,
      coinsPocketed: p.coinsPocketed,
      queenPocketed: p.queenPocketed,
    })),
    coins: state.coins.map((c) => ({
      id: c.id,
      kind: c.kind,
      points: c.points,
      x: round3(c.x),
      z: round3(c.z),
      vx: round3(c.vx),
      vz: round3(c.vz),
      pocketed: c.pocketed,
    })),
    striker: {
      x: round3(state.striker.x),
      z: round3(state.striker.z),
      vx: round3(state.striker.vx),
      vz: round3(state.striker.vz),
      offset: round3(state.striker.offset),
      baselineSide: state.striker.baselineSide,
      pocketed: state.striker.pocketed,
      lastAngle: round3(state.striker.lastAngle),
      lastPower: round3(state.striker.lastPower),
    },
    remainingCoins,
    queenRemaining,
    turnEndsAt: state.turnEndsAt,
    simElapsedMs: Math.round(state.simElapsedMs),
    lastEvent: state.lastEvent ? { ...state.lastEvent } : null,
    winnerId: state.winnerId,
    turnCount: state.turnCount,
    hitCount: state.hitCount,
    wallHitCount: state.wallHitCount,
    pocketCount: state.pocketCount,
    foulCount: state.foulCount,
  };
}

export function getKarambolOutcome(state: KarambolState): GameOutcome | null {
  if (state.phase !== 'finished') return null;
  const ranked = sortPlayersForRanking(state.players);
  return {
    rankings: ranked.map((p, idx) => ({
      playerId: p.playerId,
      nickname: p.nickname,
      rank: idx + 1,
      score: p.score,
      isBot: p.isBot,
    })),
    matchSummary: {
      gameId: 'karambol-3d',
      turnCount: state.turnCount,
      hitCount: state.hitCount,
      pocketCount: state.pocketCount,
      foulCount: state.foulCount,
      queenWinnerId: state.players.find((p) => p.queenPocketed)?.playerId ?? null,
    },
  };
}
