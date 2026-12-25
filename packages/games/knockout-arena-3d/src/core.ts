import {
  randInt,
  type BotDifficulty,
  type GameConfig,
  type GameDefinition,
  type GameOutcome,
  type PlayerSlot,
} from '@arenaverse/game-sdk';

export const KNOCKOUT_COLORS = [
  '#00C2FF',
  '#FF4D6D',
  '#FFB703',
  '#10D9A0',
  '#FF6B00',
  '#38BDF8',
  '#FB7185',
  '#FACC15',
  '#34D399',
  '#E879F9',
  '#60A5FA',
  '#F97316',
] as const;

export const HEX_TILE_RADIUS = 0.86;
export const HEX_SPACING = 1.55;
export const PLAYER_RADIUS = 0.45;
const MOVE_SPEED = 6.4;
const GRAVITY = 24;
const JUMP_VEL = 9.2;
const DASH_SPEED = 11.5;
const DASH_COOLDOWN_MS = 2200;
const DASH_ACTIVE_MS = 260;
const COUNTDOWN_MS = 3000;
const STAGE_DURATION_MS = 45_000;
const ROUND_SUMMARY_MS = 3500;
const ELIM_Y = -4.2;
const RING_START_RADIUS = 7.8;
const RING_MIN_RADIUS = 2.8;

export type KnockoutStageType = 'hex_drop' | 'bumper_ring';

export interface HexTile {
  id: string;
  q: number;
  r: number;
  x: number;
  z: number;
  cracking: boolean;
  crackMs: number;
  fallen: boolean;
}

export interface KnockoutInput {
  moveX: number;
  moveZ: number;
  jumpQueued: boolean;
  dashQueued: boolean;
}

export interface KnockoutPlayerState {
  playerId: string;
  nickname: string;
  avatarConfig: string;
  isBot: boolean;
  botDifficulty?: BotDifficulty;
  bodyColor: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  grounded: boolean;
  alive: boolean;
  score: number;
  bumps: number;
  dashCooldownMs: number;
  dashActiveMs: number;
  sweeperCooldownMs: number;
  bumpCooldownMs: number;
  eliminatedAtMs: number | null;
  input: KnockoutInput;
}

export interface KnockoutState {
  seed: number;
  locale: 'id' | 'en';
  stageNumber: 1 | 2;
  stage: KnockoutStageType;
  phase: 'countdown' | 'playing' | 'round_summary' | 'finished';
  elapsedMs: number;
  phaseRemainingMs: number;
  arenaRadius: number;
  sweeperAngle: number;
  hexTiles: HexTile[];
  players: KnockoutPlayerState[];
  stageWinnerName: string;
}

export interface KnockoutPlayerView {
  stageNumber: 1 | 2;
  stage: KnockoutStageType;
  phase: 'countdown' | 'playing' | 'round_summary' | 'finished';
  locale: 'id' | 'en';
  elapsedMs: number;
  phaseRemainingMs: number;
  arenaRadius: number;
  sweeperAngle: number;
  hexTiles: HexTile[];
  players: Array<Omit<KnockoutPlayerState, 'botDifficulty' | 'input' | 'sweeperCooldownMs' | 'bumpCooldownMs'>>;
  myPlayerId: string | null;
  stageWinnerName: string;
  outcome: GameOutcome | null;
}

export type KnockoutAction = {
  type: 'INPUT';
  moveX: number;
  moveZ: number;
  jump?: boolean;
  dash?: boolean;
};

export function createHexGrid(radius = 3): HexTile[] {
  const tiles: HexTile[] = [];
  for (let q = -radius; q <= radius; q += 1) {
    const r1 = Math.max(-radius, -q - radius);
    const r2 = Math.min(radius, -q + radius);
    for (let r = r1; r <= r2; r += 1) {
      const x = HEX_SPACING * (q + r * 0.5);
      const z = HEX_SPACING * (r * (Math.sqrt(3) / 2));
      tiles.push({
        id: `${q},${r}`,
        q,
        r,
        x: Math.round(x * 1000) / 1000,
        z: Math.round(z * 1000) / 1000,
        cracking: false,
        crackMs: 680,
        fallen: false,
      });
    }
  }
  return tiles;
}

function clampMoveVector(mx: number, mz: number): [number, number] {
  const sx = Number.isFinite(mx) ? mx : 0;
  const sz = Number.isFinite(mz) ? mz : 0;
  const len = Math.hypot(sx, sz);
  if (len <= 1) return [sx, sz];
  return [sx / len, sz / len];
}

function spawnPositions(count: number, stage: KnockoutStageType): [number, number][] {
  const radius = stage === 'hex_drop' ? 3.2 : 4.2;
  return Array.from({ length: count }, (_, i) => {
    const a = (i / Math.max(1, count)) * Math.PI * 2;
    return [Math.cos(a) * radius, Math.sin(a) * radius];
  });
}

function finishCurrentStage(state: KnockoutState): KnockoutState {
  const alive = state.players.filter((p) => p.alive);
  const scored = state.players.map((p) => {
    const isSurvivor = p.alive;
    return {
      ...p,
      score: p.score + (isSurvivor ? 200 : 0),
    };
  });
  const top = [...scored].sort((a, b) => {
    if (a.alive !== b.alive) return a.alive ? -1 : 1;
    if (b.score !== a.score) return b.score - a.score;
    return (b.eliminatedAtMs ?? 0) - (a.eliminatedAtMs ?? 0);
  })[0];

  const isFinal = state.stageNumber >= 2;
  return {
    ...state,
    players: scored,
    stageWinnerName: alive[0]?.nickname ?? top?.nickname ?? '',
    phase: isFinal ? 'finished' : 'round_summary',
    phaseRemainingMs: isFinal ? 0 : ROUND_SUMMARY_MS,
  };
}

function computeOutcome(state: KnockoutState): GameOutcome | null {
  if (state.phase !== 'finished') return null;
  const sorted = [...state.players].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return b.bumps - a.bumps;
  });
  return {
    rankings: sorted.map((p, idx) => ({
      playerId: p.playerId,
      nickname: p.nickname,
      rank: idx + 1,
      score: p.score,
      isBot: p.isBot,
    })),
    matchSummary: { stagesPlayed: 2 },
  };
}

export function createKnockoutArenaDefinition(
  botFn: (
    view: KnockoutPlayerView,
    botId: string,
    difficulty: BotDifficulty,
    rng: () => number,
  ) => KnockoutAction | null,
): GameDefinition<KnockoutState, KnockoutPlayerView, KnockoutAction> {
  return {
    id: 'knockout-arena-3d',
    profile: 'realtime-tick',
    tickRateHz: 20,
    minPlayers: 2,
    maxPlayers: 8,
    publicMaxPlayers: 12,
    rankedEnabled: true,
    overflowPolicy: 'spectate-rotate',

    createInitialState(players: PlayerSlot[], config: GameConfig): KnockoutState {
      const spawns = spawnPositions(players.length, 'hex_drop');
      return {
        seed: config.seed,
        locale: config.locale,
        stageNumber: 1,
        stage: 'hex_drop',
        phase: 'countdown',
        elapsedMs: 0,
        phaseRemainingMs: COUNTDOWN_MS,
        arenaRadius: RING_START_RADIUS,
        sweeperAngle: 0,
        hexTiles: createHexGrid(3), // 37 tiles!
        stageWinnerName: '',
        players: players.map((p, idx) => ({
          playerId: p.playerId,
          nickname: p.nickname,
          avatarConfig: p.avatarConfig,
          isBot: p.isBot,
          botDifficulty: p.botDifficulty,
          bodyColor: KNOCKOUT_COLORS[idx % KNOCKOUT_COLORS.length],
          x: spawns[idx][0],
          y: 0.9,
          z: spawns[idx][1],
          vx: 0,
          vy: 0,
          vz: 0,
          yaw: Math.atan2(-spawns[idx][0], -spawns[idx][1]),
          grounded: true,
          alive: true,
          score: 0,
          bumps: 0,
          dashCooldownMs: 0,
          dashActiveMs: 0,
          sweeperCooldownMs: 0,
          bumpCooldownMs: 0,
          eliminatedAtMs: null,
          input: { moveX: 0, moveZ: 0, jumpQueued: false, dashQueued: false },
        })),
      };
    },

    validateAction(state: KnockoutState, playerId: string, action: KnockoutAction) {
      if (state.phase !== 'playing' && state.phase !== 'countdown') {
        return { ok: false as const, reason: 'ROUND_INACTIVE' };
      }
      const p = state.players.find((pl) => pl.playerId === playerId);
      if (!p || !p.alive) return { ok: false as const, reason: 'NOT_ALIVE' };
      if (!action || action.type !== 'INPUT') return { ok: false as const, reason: 'INVALID_ACTION' };
      return { ok: true as const };
    },

    applyAction(state: KnockoutState, playerId: string, action: KnockoutAction): KnockoutState {
      const check = this.validateAction(state, playerId, action);
      if (!check.ok) return state;

      const [moveX, moveZ] = clampMoveVector(action.moveX, action.moveZ);
      return {
        ...state,
        players: state.players.map((p) => {
          if (p.playerId !== playerId) return p;
          return {
            ...p,
            input: {
              moveX,
              moveZ,
              jumpQueued: p.input.jumpQueued || Boolean(action.jump),
              dashQueued: p.input.dashQueued || Boolean(action.dash),
            },
          };
        }),
      };
    },

    tick(state: KnockoutState, dtMs: number): KnockoutState {
      if (state.phase === 'finished') return state;
      const clampedDtMs = Math.min(100, Math.max(10, dtMs));
      const dtSec = clampedDtMs / 1000;

      if (state.phase === 'countdown') {
        const nextRem = Math.max(0, state.phaseRemainingMs - clampedDtMs);
        return {
          ...state,
          phase: nextRem === 0 ? 'playing' : 'countdown',
          phaseRemainingMs: nextRem === 0 ? STAGE_DURATION_MS : nextRem,
        };
      }

      if (state.phase === 'round_summary') {
        const nextRem = Math.max(0, state.phaseRemainingMs - clampedDtMs);
        if (nextRem > 0) return { ...state, phaseRemainingMs: nextRem };

        // Start Stage 2: Bumper Ring
        const spawns = spawnPositions(state.players.length, 'bumper_ring');
        return {
          ...state,
          stageNumber: 2,
          stage: 'bumper_ring',
          phase: 'countdown',
          elapsedMs: 0,
          phaseRemainingMs: COUNTDOWN_MS,
          arenaRadius: RING_START_RADIUS,
          sweeperAngle: 0,
          hexTiles: [],
          stageWinnerName: '',
          players: state.players.map((p, idx) => ({
            ...p,
            x: spawns[idx][0],
            y: 0.9,
            z: spawns[idx][1],
            vx: 0,
            vy: 0,
            vz: 0,
            yaw: Math.atan2(-spawns[idx][0], -spawns[idx][1]),
            grounded: true,
            alive: true,
            dashCooldownMs: 0,
            dashActiveMs: 0,
            sweeperCooldownMs: 0,
            bumpCooldownMs: 0,
            eliminatedAtMs: null,
            input: { moveX: 0, moveZ: 0, jumpQueued: false, dashQueued: false },
          })),
        };
      }

      const nextElapsed = state.elapsedMs + clampedDtMs;
      const nextRem = Math.max(0, state.phaseRemainingMs - clampedDtMs);
      const progress = Math.min(1, nextElapsed / STAGE_DURATION_MS);
      const arenaRadius =
        state.stage === 'bumper_ring'
          ? RING_START_RADIUS - (RING_START_RADIUS - RING_MIN_RADIUS) * progress
          : RING_START_RADIUS;
      const sweeperAngle =
        state.stage === 'bumper_ring'
          ? state.sweeperAngle + (1.65 + (nextElapsed / 1000) * 0.03) * dtSec
          : state.sweeperAngle;

      const hexTiles = state.hexTiles.map((t) => {
        if (!t.cracking || t.fallen) return { ...t };
        const nextCrack = Math.max(0, t.crackMs - clampedDtMs);
        return { ...t, crackMs: nextCrack, fallen: nextCrack === 0 };
      });

      const players = state.players.map((p) => ({ ...p, input: { ...p.input } }));

      // Step individual player physics
      for (const p of players) {
        if (!p.alive) continue;
        p.dashCooldownMs = Math.max(0, p.dashCooldownMs - clampedDtMs);
        p.dashActiveMs = Math.max(0, p.dashActiveMs - clampedDtMs);
        p.sweeperCooldownMs = Math.max(0, p.sweeperCooldownMs - clampedDtMs);
        p.bumpCooldownMs = Math.max(0, p.bumpCooldownMs - clampedDtMs);

        const [mx, mz] = clampMoveVector(p.input.moveX, p.input.moveZ);
        if (Math.hypot(mx, mz) > 0.08) {
          p.yaw = Math.atan2(mx, mz);
        }

        // Smooth acceleration toward desired horizontal velocity (preserves knockback momentum)
        const targetVx = mx * MOVE_SPEED;
        const targetVz = mz * MOVE_SPEED;
        const accel = p.grounded ? 10 : 4.5;
        p.vx += (targetVx - p.vx) * Math.min(1, accel * dtSec);
        p.vz += (targetVz - p.vz) * Math.min(1, accel * dtSec);

        // Dash burst
        if (p.input.dashQueued && p.dashCooldownMs === 0) {
          const dirX = Math.hypot(mx, mz) > 0.1 ? mx : Math.sin(p.yaw);
          const dirZ = Math.hypot(mx, mz) > 0.1 ? mz : Math.cos(p.yaw);
          p.vx = dirX * DASH_SPEED;
          p.vz = dirZ * DASH_SPEED;
          p.dashCooldownMs = DASH_COOLDOWN_MS;
          p.dashActiveMs = DASH_ACTIVE_MS;
        }
        p.input.dashQueued = false;

        // Jump
        if (p.input.jumpQueued && p.grounded) {
          p.vy = JUMP_VEL;
          p.grounded = false;
        }
        p.input.jumpQueued = false;

        // Gravity & integrate position
        p.vy -= GRAVITY * dtSec;
        const prevY = p.y;
        p.x += p.vx * dtSec;
        p.y += p.vy * dtSec;
        p.z += p.vz * dtSec;

        // Ground collision check (uses prevY to prevent high-speed tunneling)
        let onSolid = false;
        if (state.stage === 'hex_drop') {
          for (const tile of hexTiles) {
            if (tile.fallen) continue;
            if (Math.hypot(p.x - tile.x, p.z - tile.z) <= HEX_TILE_RADIUS + 0.14) {
              onSolid = true;
              if (prevY >= -0.35 && p.y <= 0.18 && p.vy <= 0) {
                tile.cracking = true;
              }
              break;
            }
          }
        } else {
          onSolid = Math.hypot(p.x, p.z) <= arenaRadius + 0.16;
        }

        if (onSolid && p.vy <= 0 && prevY >= -0.35 && p.y <= 0.05) {
          p.y = 0;
          p.vy = 0;
          p.grounded = true;
        } else if (!onSolid || p.y > 0.05) {
          p.grounded = false;
        }

        // Bumper Ring rotating sweeper bar collision
        if (state.stage === 'bumper_ring' && p.alive && p.y < 0.85 && p.y > -0.6) {
          const sx = Math.cos(sweeperAngle);
          const sz = Math.sin(sweeperAngle);
          const proj = p.x * sx + p.z * sz;
          if (Math.abs(proj) <= arenaRadius) {
            const perpX = -sz;
            const perpZ = sx;
            const distToBar = p.x * perpX + p.z * perpZ;
            if (Math.abs(distToBar) < 0.56 && p.sweeperCooldownMs === 0) {
              const sign = distToBar >= 0 ? 1 : -1;
              p.vx += perpX * sign * 11.5;
              p.vz += perpZ * sign * 11.5;
              p.vy = Math.max(p.vy, 3.8);
              p.grounded = false;
              p.sweeperCooldownMs = 450;
            }
          }
        }
      }

      // Player-to-player elastic knockback collisions
      for (let i = 0; i < players.length; i += 1) {
        const a = players[i];
        if (!a.alive) continue;
        for (let j = i + 1; j < players.length; j += 1) {
          const b = players[j];
          if (!b.alive) continue;
          const dx = b.x - a.x;
          const dz = b.z - a.z;
          const dy = Math.abs(b.y - a.y);
          const dist = Math.hypot(dx, dz);
          const minDist = PLAYER_RADIUS * 2;
          if (dist < minDist && dist > 1e-5 && dy < 1.1) {
            const nx = dx / dist;
            const nz = dz / dist;
            const overlap = (minDist - dist) * 0.5;
            a.x -= nx * overlap;
            a.z -= nz * overlap;
            b.x += nx * overlap;
            b.z += nz * overlap;

            let push = 3.2;
            if (a.dashActiveMs > 0) {
              if (a.bumpCooldownMs === 0) {
                b.vx += nx * 9.5;
                b.vz += nz * 9.5;
                b.vy = Math.max(b.vy, 3.2);
                a.bumps += 1;
                a.score += 15;
                a.bumpCooldownMs = 450;
              }
              push = 0.5;
            }
            if (b.dashActiveMs > 0) {
              if (b.bumpCooldownMs === 0) {
                a.vx -= nx * 9.5;
                a.vz -= nz * 9.5;
                a.vy = Math.max(a.vy, 3.2);
                b.bumps += 1;
                b.score += 15;
                b.bumpCooldownMs = 450;
              }
              push = 0.5;
            }
            a.vx -= nx * push;
            a.vz -= nz * push;
            b.vx += nx * push;
            b.vz += nz * push;
          }
        }
      }

      // Elimination checks
      for (const p of players) {
        if (p.alive && p.y < ELIM_Y) {
          p.alive = false;
          p.eliminatedAtMs = nextElapsed;
          // Award +40 survival points to everyone still alive
          for (const survivor of players) {
            if (survivor.alive) survivor.score += 40;
          }
        }
      }

      const aliveCount = players.filter((p) => p.alive).length;
      const nextState: KnockoutState = {
        ...state,
        elapsedMs: nextElapsed,
        phaseRemainingMs: nextRem,
        arenaRadius,
        sweeperAngle,
        hexTiles,
        players,
      };

      if (aliveCount <= 1 || nextRem === 0) {
        return finishCurrentStage(nextState);
      }
      return nextState;
    },

    projectStateForPlayer(state: KnockoutState, playerId: string | null): KnockoutPlayerView {
      const owner = playerId ? state.players.find((p) => p.playerId === playerId) : undefined;
      return {
        stageNumber: state.stageNumber,
        stage: state.stage,
        phase: state.phase,
        locale: state.locale,
        elapsedMs: state.elapsedMs,
        phaseRemainingMs: state.phaseRemainingMs,
        arenaRadius: state.arenaRadius,
        sweeperAngle: state.sweeperAngle,
        hexTiles: state.hexTiles,
        players: state.players.map(
          ({ botDifficulty: _b, input: _i, sweeperCooldownMs: _sw, bumpCooldownMs: _bm, ...rest }) => rest,
        ),
        myPlayerId: owner ? owner.playerId : null,
        stageWinnerName: state.stageWinnerName,
        outcome: computeOutcome(state),
      };
    },

    computeBotAction(
      view: KnockoutPlayerView,
      botId: string,
      difficulty: BotDifficulty,
      rng: () => number,
    ): KnockoutAction | null {
      return botFn(view, botId, difficulty, rng);
    },

    botCadenceMs(difficulty: BotDifficulty, rng: () => number): number {
      if (difficulty === 'easy') return randInt(rng, 240, 380);
      if (difficulty === 'medium') return randInt(rng, 130, 220);
      return randInt(rng, 80, 140);
    },

    getOutcome(state: KnockoutState): GameOutcome | null {
      return computeOutcome(state);
    },
  };
}
