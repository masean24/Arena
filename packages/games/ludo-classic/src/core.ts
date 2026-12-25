import {
  createMulberry32,
  randInt,
  type BotDifficulty,
  type GameConfig,
  type GameDefinition,
  type GameOutcome,
  type PlayerSlot,
} from '@arenaverse/game-sdk';

export const LUDO_COLORS = ['coral', 'cyan', 'amber', 'emerald'] as const;
export type LudoColor = (typeof LUDO_COLORS)[number];

export const LUDO_START_OFFSETS = [0, 13, 26, 39] as const;
export const LUDO_SAFE_TILES = new Set<number>([0, 8, 13, 21, 26, 34, 39, 47]);
export const LUDO_FINISH_PROGRESS = 56;

export interface LudoPlayerState {
  playerId: string;
  nickname: string;
  avatarConfig: string;
  isBot: boolean;
  botDifficulty?: BotDifficulty;
  color: LudoColor;
  startOffset: number;
  /** -1 = yard base, 0..50 = shared outer track, 51..55 = 5 home-stretch tiles, 56 = center finish triangle */
  tokens: [number, number, number, number];
}

export interface LudoState {
  seed: number;
  rngCounter: number;
  phase: 'playing' | 'finished';
  players: LudoPlayerState[];
  currentTurnIndex: number;
  turnSubPhase: 'roll' | 'move' | 'passing';
  diceValue: number | null;
  consecutiveSixes: number;
  turnRemainingMs: number;
  turnEndsAt: number;
  passPauseMs: number;
  winnerId: string | null;
  lastEvent: string;
  lastEventAt: number;
  locale: 'id' | 'en';
}

export interface LudoPlayerView {
  phase: 'playing' | 'finished';
  players: Omit<LudoPlayerState, 'botDifficulty'>[];
  currentTurnPlayerId: string;
  turnSubPhase: 'roll' | 'move' | 'passing';
  diceValue: number | null;
  consecutiveSixes: number;
  legalTokenIndices: number[];
  turnRemainingMs: number;
  myPlayerId: string | null;
  lastEvent: string;
  outcome: GameOutcome | null;
}

export type LudoAction =
  | { type: 'ROLL_DICE' }
  | { type: 'MOVE_TOKEN'; tokenIndex: 0 | 1 | 2 | 3 };

const TURN_MS = 20_000;
const PASS_PAUSE_MS = 850;

export function toGlobalTile(startOffset: number, progress: number): number | null {
  if (progress < 0 || progress > 50) return null;
  return (startOffset + progress) % 52;
}

export function getLegalTokenIndices(player: LudoPlayerState, dice: number | null): number[] {
  if (dice === null) return [];
  const legal: number[] = [];
  for (let i = 0; i < 4; i += 1) {
    const pos = player.tokens[i];
    if (pos === LUDO_FINISH_PROGRESS) continue;
    if (pos === -1) {
      if (dice === 6) legal.push(i);
    } else if (pos + dice <= LUDO_FINISH_PROGRESS) {
      legal.push(i);
    }
  }
  return legal;
}

function computeLudoOutcome(state: LudoState): GameOutcome | null {
  if (state.phase !== 'finished') return null;
  const sorted = [...state.players].sort((a, b) => {
    if (a.playerId === state.winnerId) return -1;
    if (b.playerId === state.winnerId) return 1;
    const finA = a.tokens.filter((t) => t === LUDO_FINISH_PROGRESS).length;
    const finB = b.tokens.filter((t) => t === LUDO_FINISH_PROGRESS).length;
    if (finB !== finA) return finB - finA;
    const progA = a.tokens.reduce((s, t) => s + Math.max(0, t), 0);
    const progB = b.tokens.reduce((s, t) => s + Math.max(0, t), 0);
    return progB - progA;
  });

  return {
    rankings: sorted.map((p, idx) => ({
      playerId: p.playerId,
      nickname: p.nickname,
      rank: idx + 1,
      score: p.tokens.reduce((s, t) => s + Math.max(0, t), 0),
      isBot: p.isBot,
    })),
    matchSummary: { winnerId: state.winnerId },
  };
}

export function createLudoDefinition(
  botFn: (
    view: LudoPlayerView,
    botId: string,
    difficulty: BotDifficulty,
    rng: () => number,
  ) => LudoAction | null,
): GameDefinition<LudoState, LudoPlayerView, LudoAction> {
  return {
    id: 'ludo-classic',
    profile: 'turn-based',
    tickRateHz: 4,
    minPlayers: 2,
    maxPlayers: 4,
    publicMaxPlayers: 4,
    rankedEnabled: true,
    overflowPolicy: 'spectate-rotate',

    createInitialState(players: PlayerSlot[], config: GameConfig, nowMs: number): LudoState {
      // Opposite corners look great in 2-player games (coral vs amber)
      const seatPresets =
        players.length === 2 ? [0, 2] : players.length === 3 ? [0, 1, 2] : [0, 1, 2, 3];

      const ludoPlayers: LudoPlayerState[] = players.slice(0, 4).map((p, idx) => {
        const seat = seatPresets[idx] ?? idx;
        return {
          playerId: p.playerId,
          nickname: p.nickname,
          avatarConfig: p.avatarConfig,
          isBot: p.isBot,
          botDifficulty: p.botDifficulty,
          color: LUDO_COLORS[seat],
          startOffset: LUDO_START_OFFSETS[seat],
          tokens: [-1, -1, -1, -1],
        };
      });

      return {
        seed: config.seed,
        rngCounter: 1,
        phase: 'playing',
        players: ludoPlayers,
        currentTurnIndex: 0,
        turnSubPhase: 'roll',
        diceValue: null,
        consecutiveSixes: 0,
        turnRemainingMs: TURN_MS,
        turnEndsAt: nowMs + TURN_MS,
        passPauseMs: 0,
        winnerId: null,
        lastEvent: config.locale === 'en' ? 'Roll the dice to begin!' : 'Lempar dadu untuk mulai!',
        lastEventAt: nowMs,
        locale: config.locale,
      };
    },

    validateAction(state: LudoState, playerId: string, action: LudoAction) {
      if (state.phase !== 'playing') return { ok: false as const, reason: 'GAME_FINISHED' };
      const active = state.players[state.currentTurnIndex];
      if (!active || active.playerId !== playerId) {
        return { ok: false as const, reason: 'NOT_YOUR_TURN' };
      }
      if (action.type === 'ROLL_DICE') {
        if (state.turnSubPhase !== 'roll') return { ok: false as const, reason: 'ALREADY_ROLLED' };
        return { ok: true as const };
      }
      if (action.type === 'MOVE_TOKEN') {
        if (state.turnSubPhase !== 'move' || state.diceValue === null) {
          return { ok: false as const, reason: 'ROLL_FIRST' };
        }
        const legal = getLegalTokenIndices(active, state.diceValue);
        if (!legal.includes(action.tokenIndex)) {
          return { ok: false as const, reason: 'ILLEGAL_TOKEN' };
        }
        return { ok: true as const };
      }
      return { ok: false as const, reason: 'UNKNOWN_ACTION' };
    },

    applyAction(state: LudoState, playerId: string, action: LudoAction, nowMs: number): LudoState {
      const check = this.validateAction(state, playerId, action);
      if (!check.ok) return state;

      const isEn = state.locale === 'en';
      const players = state.players.map((p) => ({
        ...p,
        tokens: [...p.tokens] as [number, number, number, number],
      }));
      const me = players[state.currentTurnIndex];

      if (action.type === 'ROLL_DICE') {
        const rng = createMulberry32((state.seed ^ (state.rngCounter * 2654435761)) >>> 0);
        const dice = randInt(rng, 1, 6);
        const nextCounter = state.rngCounter + 1;

        if (dice === 6 && state.consecutiveSixes >= 2) {
          // 3rd consecutive six forfeits turn!
          return {
            ...state,
            rngCounter: nextCounter,
            diceValue: 6,
            consecutiveSixes: 0,
            turnSubPhase: 'passing',
            passPauseMs: PASS_PAUSE_MS,
            turnRemainingMs: TURN_MS,
            turnEndsAt: nowMs + TURN_MS,
            lastEvent: isEn
              ? `${me.nickname} rolled three 6s — turn forfeited!`
              : `${me.nickname} dapat 6 tiga kali — giliran batal!`,
            lastEventAt: nowMs,
          };
        }

        const legal = getLegalTokenIndices(me, dice);
        if (legal.length === 0) {
          return {
            ...state,
            rngCounter: nextCounter,
            diceValue: dice,
            consecutiveSixes: dice === 6 ? state.consecutiveSixes + 1 : 0,
            turnSubPhase: 'passing',
            passPauseMs: PASS_PAUSE_MS,
            turnRemainingMs: TURN_MS,
            turnEndsAt: nowMs + TURN_MS,
            lastEvent: isEn
              ? `${me.nickname} rolled ${dice} (no moves)`
              : `${me.nickname} dapat dadu ${dice} (tidak bisa jalan)`,
            lastEventAt: nowMs,
          };
        }

        return {
          ...state,
          rngCounter: nextCounter,
          diceValue: dice,
          consecutiveSixes: dice === 6 ? state.consecutiveSixes + 1 : 0,
          turnSubPhase: 'move',
          turnRemainingMs: TURN_MS,
          turnEndsAt: nowMs + TURN_MS,
          lastEvent: isEn
            ? `${me.nickname} rolled ${dice}! Pick a token.`
            : `${me.nickname} dapat dadu ${dice}! Pilih bidak.`,
          lastEventAt: nowMs,
        };
      }

      // MOVE_TOKEN
      const dice = state.diceValue!;
      const oldPos = me.tokens[action.tokenIndex];
      const newPos = oldPos === -1 ? 0 : oldPos + dice;
      me.tokens[action.tokenIndex] = newPos;

      let captured = false;
      let capturedName = '';
      const globalDest = toGlobalTile(me.startOffset, newPos);
      if (globalDest !== null && !LUDO_SAFE_TILES.has(globalDest)) {
        for (const opp of players) {
          if (opp.playerId === me.playerId) continue;
          for (let i = 0; i < 4; i += 1) {
            const oppGlobal = toGlobalTile(opp.startOffset, opp.tokens[i]);
            if (oppGlobal === globalDest) {
              opp.tokens[i] = -1;
              captured = true;
              capturedName = opp.nickname;
            }
          }
        }
      }

      const reachedFinish = newPos === LUDO_FINISH_PROGRESS;
      const allFinished = me.tokens.every((t) => t === LUDO_FINISH_PROGRESS);
      if (allFinished) {
        return {
          ...state,
          phase: 'finished',
          players,
          winnerId: me.playerId,
          diceValue: dice,
          turnSubPhase: 'roll',
          lastEvent: isEn ? `${me.nickname} finished all 4 tokens!` : `${me.nickname} menang Ludo!`,
          lastEventAt: nowMs,
        };
      }

      const bonusRoll = dice === 6 || captured || reachedFinish;
      const nextTurn = bonusRoll
        ? state.currentTurnIndex
        : (state.currentTurnIndex + 1) % players.length;

      let eventMsg = isEn ? `${me.nickname} moved forward ${dice}` : `${me.nickname} maju ${dice} langkah`;
      if (oldPos === -1) {
        eventMsg = isEn ? `${me.nickname} deployed a token!` : `${me.nickname} mengeluarkan bidak!`;
      } else if (captured) {
        eventMsg = isEn
          ? `${me.nickname} captured ${capturedName}! Bonus roll!`
          : `${me.nickname} memakan bidak ${capturedName}! Lempar lagi!`;
      } else if (reachedFinish) {
        eventMsg = isEn
          ? `${me.nickname} scored a token home! Bonus roll!`
          : `${me.nickname} masuk finish! Lempar lagi!`;
      } else if (dice === 6) {
        eventMsg = isEn ? `${me.nickname} moved 6 — Bonus roll!` : `${me.nickname} maju 6 — Lempar lagi!`;
      }

      return {
        ...state,
        players,
        currentTurnIndex: nextTurn,
        turnSubPhase: 'roll',
        diceValue: null,
        consecutiveSixes: bonusRoll && dice === 6 ? state.consecutiveSixes : 0,
        turnRemainingMs: TURN_MS,
        turnEndsAt: nowMs + TURN_MS,
        lastEvent: eventMsg,
        lastEventAt: nowMs,
      };
    },

    tick(state: LudoState, dtMs: number, nowMs: number): LudoState {
      if (state.phase !== 'playing') return state;

      if (state.turnSubPhase === 'passing') {
        const nextPause = Math.max(0, state.passPauseMs - dtMs);
        if (nextPause > 0) return { ...state, passPauseMs: nextPause };
        return {
          ...state,
          currentTurnIndex: (state.currentTurnIndex + 1) % state.players.length,
          turnSubPhase: 'roll',
          diceValue: null,
          consecutiveSixes: 0,
          passPauseMs: 0,
          turnRemainingMs: TURN_MS,
          turnEndsAt: nowMs + TURN_MS,
        };
      }

      let rem = Math.max(0, state.turnEndsAt - nowMs);
      if (dtMs >= state.turnRemainingMs) rem = 0;
      if (rem > 0) {
        if (Math.ceil(rem / 1000) === Math.ceil(state.turnRemainingMs / 1000)) {
          return state;
        }
        return { ...state, turnRemainingMs: rem };
      }

      const active = state.players[state.currentTurnIndex];
      if (!active) return state;
      if (state.turnSubPhase === 'roll') {
        return this.applyAction(state, active.playerId, { type: 'ROLL_DICE' }, nowMs);
      }
      const legal = getLegalTokenIndices(active, state.diceValue);
      if (legal.length > 0) {
        return this.applyAction(
          state,
          active.playerId,
          { type: 'MOVE_TOKEN', tokenIndex: legal[0] as 0 | 1 | 2 | 3 },
          nowMs,
        );
      }
      return state;
    },

    projectStateForPlayer(state: LudoState, playerId: string | null): LudoPlayerView {
      const active = state.players[state.currentTurnIndex];
      const owner = playerId ? state.players.find((p) => p.playerId === playerId) : undefined;
      const legalTokenIndices =
        active && state.turnSubPhase === 'move' && owner && owner.playerId === active.playerId
          ? getLegalTokenIndices(active, state.diceValue)
          : [];

      return {
        phase: state.phase,
        players: state.players.map(({ botDifficulty: _b, ...rest }) => ({
          ...rest,
          tokens: [...rest.tokens] as [number, number, number, number],
        })),
        currentTurnPlayerId: active?.playerId ?? '',
        turnSubPhase: state.turnSubPhase,
        diceValue: state.diceValue,
        consecutiveSixes: state.consecutiveSixes,
        legalTokenIndices,
        turnRemainingMs: state.turnRemainingMs,
        myPlayerId: owner ? owner.playerId : null,
        lastEvent: state.lastEvent,
        outcome: computeLudoOutcome(state),
      };
    },

    computeBotAction(
      view: LudoPlayerView,
      botId: string,
      difficulty: BotDifficulty,
      rng: () => number,
    ): LudoAction | null {
      return botFn(view, botId, difficulty, rng);
    },

    botCadenceMs(difficulty: BotDifficulty, rng: () => number): number {
      if (difficulty === 'easy') return randInt(rng, 850, 1400);
      if (difficulty === 'medium') return randInt(rng, 600, 1050);
      return randInt(rng, 450, 820);
    },

    getOutcome(state: LudoState): GameOutcome | null {
      return computeLudoOutcome(state);
    },
  };
}
