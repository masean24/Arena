import type { BotDifficulty, GameConfig, GameDefinition, GameOutcome, PlayerSlot } from './definition';
import { createMulberry32, randInt } from './prng';

export const BLITZ_COLORS = ['coral', 'cyan', 'amber', 'emerald', 'sky', 'rose'] as const;
export type BlitzColor = (typeof BLITZ_COLORS)[number];

export interface BlitzPlayerRecord {
  playerId: string;
  nickname: string;
  avatarConfig: string;
  isBot: boolean;
  botDifficulty?: BotDifficulty;
  score: number;
  combo: number;
  hits: number;
  misses: number;
  secretBonusColor: BlitzColor;
  lastHitPad: number | null;
  lastResult: 'hit' | 'bonus' | 'miss' | null;
  lastActionAt: number;
  lastHitRound: number;
}

export interface BlitzState {
  seed: number;
  rngCounter: number;
  phase: 'countdown' | 'active' | 'finished';
  roundNumber: number;
  activePadIndex: number; // 0..5
  padColor: BlitzColor;
  roundDurationMs: number;
  remainingMs: number;
  countdownMs: number;
  players: BlitzPlayerRecord[];
  botNextActAt: Record<string, number>;
  startedAt: number;
  roundStartedAt: number;
}

export interface BlitzPublicPlayer {
  playerId: string;
  nickname: string;
  avatarConfig: string;
  isBot: boolean;
  score: number;
  combo: number;
  hits: number;
  misses: number;
  lastResult: 'hit' | 'bonus' | 'miss' | null;
}

export interface BlitzPlayerView {
  phase: 'countdown' | 'active' | 'finished';
  roundNumber: number;
  activePadIndex: number;
  padColor: BlitzColor;
  remainingMs: number;
  countdownMs: number;
  roundDurationMs: number;
  roundStartedAt?: number;
  players: BlitzPublicPlayer[];
  /**
   * Projected strictly for the owning playerId. Always null for spectators & other players.
   */
  mySecretBonusColor: BlitzColor | null;
  myPlayerId: string | null;
  outcome: GameOutcome | null;
}

export type BlitzAction = {
  type: 'HIT_PAD';
  padIndex: number;
  roundNumber: number;
};

const TOTAL_ROUND_MS = 20_000;
const COUNTDOWN_MS = 3_000;
const PAD_COUNT = 6;
const MIN_BOT_REACTION_MS: Record<BotDifficulty, number> = {
  easy: 650,
  medium: 420,
  hard: 260,
};

function pickNextTarget(state: BlitzState, avoidPad: number): { padIndex: number; color: BlitzColor; nextCounter: number } {
  const rng = createMulberry32((state.seed ^ (state.rngCounter * 2654435761)) >>> 0);
  let padIndex = randInt(rng, 0, PAD_COUNT - 1);
  if (padIndex === avoidPad) {
    padIndex = (padIndex + 1 + randInt(rng, 0, PAD_COUNT - 2)) % PAD_COUNT;
  }
  const color = BLITZ_COLORS[randInt(rng, 0, BLITZ_COLORS.length - 1)];
  return { padIndex, color, nextCounter: state.rngCounter + 1 };
}

function getBotDelayMs(difficulty: BotDifficulty, rng: () => number): number {
  if (difficulty === 'easy') return randInt(rng, 1050, 1750);
  if (difficulty === 'medium') return randInt(rng, 680, 1200);
  return randInt(rng, 390, 760);
}

function computeOutcome(state: BlitzState): GameOutcome | null {
  if (state.phase !== 'finished') return null;
  const sorted = [...state.players].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.hits !== a.hits) return b.hits - a.hits;
    return a.misses - b.misses;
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
      totalRounds: state.roundNumber,
      durationMs: state.roundDurationMs,
    },
  };
}

export const warmupBlitzGame: GameDefinition<BlitzState, BlitzPlayerView, BlitzAction> = {
  id: 'warmup-blitz',
  profile: 'realtime-tick',
  tickRateHz: 10,
  minPlayers: 1,
  maxPlayers: 8,
  publicMaxPlayers: 8,
  rankedEnabled: false,
  overflowPolicy: 'spectate-rotate',

  createInitialState(players: PlayerSlot[], config: GameConfig, nowMs: number): BlitzState {
    const rng = createMulberry32(config.seed);
    const activePadIndex = randInt(rng, 0, PAD_COUNT - 1);
    const padColor = BLITZ_COLORS[randInt(rng, 0, BLITZ_COLORS.length - 1)];

    const records: BlitzPlayerRecord[] = players.map((p) => ({
      playerId: p.playerId,
      nickname: p.nickname,
      avatarConfig: p.avatarConfig,
      isBot: p.isBot,
      botDifficulty: p.botDifficulty,
      score: 0,
      combo: 0,
      hits: 0,
      misses: 0,
      secretBonusColor: BLITZ_COLORS[randInt(rng, 0, BLITZ_COLORS.length - 1)],
      lastHitPad: null,
      lastResult: null,
      lastActionAt: 0,
      lastHitRound: -1,
    }));

    const botNextActAt: Record<string, number> = {};
    for (const p of records) {
      if (p.isBot) {
        botNextActAt[p.playerId] = nowMs + COUNTDOWN_MS + getBotDelayMs(p.botDifficulty ?? 'medium', rng);
      }
    }

    return {
      seed: config.seed,
      rngCounter: 1,
      phase: 'countdown',
      roundNumber: 1,
      activePadIndex,
      padColor,
      roundDurationMs: TOTAL_ROUND_MS,
      remainingMs: TOTAL_ROUND_MS,
      countdownMs: COUNTDOWN_MS,
      players: records,
      botNextActAt,
      startedAt: nowMs,
      roundStartedAt: nowMs + COUNTDOWN_MS,
    };
  },

  validateAction(state: BlitzState, playerId: string, action: BlitzAction) {
    if (state.phase !== 'active') {
      return { ok: false as const, reason: 'ROUND_NOT_ACTIVE' };
    }
    if (!action || action.type !== 'HIT_PAD') {
      return { ok: false as const, reason: 'INVALID_ACTION' };
    }
    if (!Number.isInteger(action.padIndex) || action.padIndex < 0 || action.padIndex >= PAD_COUNT) {
      return { ok: false as const, reason: 'INVALID_PAD' };
    }
    const player = state.players.find((p) => p.playerId === playerId);
    if (!player) {
      return { ok: false as const, reason: 'NOT_IN_MATCH' };
    }
    if (action.roundNumber !== state.roundNumber) {
      return { ok: false as const, reason: 'STALE_ROUND' };
    }
    if (player.lastHitRound === state.roundNumber) {
      return { ok: false as const, reason: 'ALREADY_HIT_ROUND' };
    }
    return { ok: true as const };
  },

  applyAction(state: BlitzState, playerId: string, action: BlitzAction, nowMs: number): BlitzState {
    const check = this.validateAction(state, playerId, action);
    if (!check.ok) return state;

    const isCorrect = action.padIndex === state.activePadIndex;
    let shouldAdvanceRound = false;

    const nextPlayers = state.players.map((p) => {
      if (p.playerId !== playerId) return p;
      if (isCorrect) {
        shouldAdvanceRound = true;
        const isBonus = state.padColor === p.secretBonusColor;
        const nextCombo = p.combo + 1;
        const comboBonus = Math.min(nextCombo - 1, 5) * 10;
        const points = 100 + comboBonus + (isBonus ? 50 : 0);
        return {
          ...p,
          score: p.score + points,
          combo: nextCombo,
          hits: p.hits + 1,
          lastHitPad: action.padIndex,
          lastResult: isBonus ? ('bonus' as const) : ('hit' as const),
          lastActionAt: nowMs,
          lastHitRound: state.roundNumber,
        };
      }
      return {
        ...p,
        score: Math.max(0, p.score - 20),
        combo: 0,
        misses: p.misses + 1,
        lastHitPad: action.padIndex,
        lastResult: 'miss' as const,
        lastActionAt: nowMs,
        lastHitRound: state.roundNumber,
      };
    });

    if (!shouldAdvanceRound) {
      return { ...state, players: nextPlayers };
    }

    const next = pickNextTarget(state, state.activePadIndex);
    const rng = createMulberry32((state.seed ^ (next.nextCounter * 97)) >>> 0);
    const nextBotSchedule = { ...state.botNextActAt };
    for (const p of nextPlayers) {
      if (p.isBot) {
        nextBotSchedule[p.playerId] = nowMs + getBotDelayMs(p.botDifficulty ?? 'medium', rng);
      }
    }

    return {
      ...state,
      players: nextPlayers,
      roundNumber: state.roundNumber + 1,
      activePadIndex: next.padIndex,
      padColor: next.color,
      rngCounter: next.nextCounter,
      botNextActAt: nextBotSchedule,
      roundStartedAt: nowMs,
    };
  },

  tick(state: BlitzState, dtMs: number, nowMs: number): BlitzState {
    if (state.phase === 'finished') return state;

    if (state.phase === 'countdown') {
      const nextCountdown = Math.max(0, state.countdownMs - dtMs);
      if (nextCountdown === 0) {
        const rng = createMulberry32((state.seed ^ 0x51a9) >>> 0);
        const nextBotSchedule: Record<string, number> = {};
        for (const p of state.players) {
          if (p.isBot) {
            nextBotSchedule[p.playerId] = nowMs + getBotDelayMs(p.botDifficulty ?? 'medium', rng);
          }
        }
        return {
          ...state,
          phase: 'active',
          countdownMs: 0,
          botNextActAt: nextBotSchedule,
          roundStartedAt: nowMs,
        };
      }
      return { ...state, countdownMs: nextCountdown };
    }

    const nextRemaining = Math.max(0, state.remainingMs - dtMs);
    if (nextRemaining === 0) {
      return {
        ...state,
        phase: 'finished',
        remainingMs: 0,
      };
    }

    return {
      ...state,
      remainingMs: nextRemaining,
    };
  },

  projectStateForPlayer(state: BlitzState, playerId: string | null): BlitzPlayerView {
    const owner = playerId ? state.players.find((p) => p.playerId === playerId) : undefined;
    return {
      phase: state.phase,
      roundNumber: state.roundNumber,
      activePadIndex: state.activePadIndex,
      padColor: state.padColor,
      remainingMs: state.remainingMs,
      countdownMs: state.countdownMs,
      roundDurationMs: state.roundDurationMs,
      roundStartedAt: state.roundStartedAt,
      players: state.players.map((p) => ({
        playerId: p.playerId,
        nickname: p.nickname,
        avatarConfig: p.avatarConfig,
        isBot: p.isBot,
        score: p.score,
        combo: p.combo,
        hits: p.hits,
        misses: p.misses,
        lastResult: p.lastResult,
      })),
      mySecretBonusColor: owner ? owner.secretBonusColor : null,
      myPlayerId: owner ? owner.playerId : null,
      outcome: computeOutcome(state),
    };
  },

  computeBotAction(
    view: BlitzPlayerView,
    _botId: string,
    difficulty: BotDifficulty,
    rng: () => number,
    nowMs: number,
  ): BlitzAction | null {
    if (view.phase !== 'active') return null;
    if (nowMs - (view.roundStartedAt ?? 0) < MIN_BOT_REACTION_MS[difficulty]) {
      return null;
    }
    const missChance = difficulty === 'easy' ? 0.22 : difficulty === 'medium' ? 0.08 : 0.02;
    const willMiss = rng() < missChance;
    const padIndex = willMiss ? (view.activePadIndex + 1 + Math.floor(rng() * (PAD_COUNT - 1))) % PAD_COUNT : view.activePadIndex;
    return {
      type: 'HIT_PAD',
      padIndex,
      roundNumber: view.roundNumber,
    };
  },

  getOutcome(state: BlitzState): GameOutcome | null {
    return computeOutcome(state);
  },
};

export function scheduleNextBotActionDelay(difficulty: BotDifficulty, rng: () => number): number {
  return getBotDelayMs(difficulty, rng);
}
