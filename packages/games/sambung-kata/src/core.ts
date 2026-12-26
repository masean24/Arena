import {
  createMulberry32,
  randInt,
  type BotDifficulty,
  type GameConfig,
  type GameDefinition,
  type GameOutcome,
  type PlayerSlot,
} from '@arenaverse/game-sdk';
import {
  getBotWordCandidates,
  getRequiredPrefix,
  isProfaneWord,
  normalizeWord,
  pickStarterWord,
} from './dictionary';

export const SAMBUNG_KATA_INITIAL_HEARTS = 3;
export const SAMBUNG_KATA_BASE_FUSE_MS = 14_000;
export const SAMBUNG_KATA_FUSE_STEP_MS = 450;
export const SAMBUNG_KATA_MIN_FUSE_MS = 6_500;
export const SAMBUNG_KATA_MAX_HISTORY = 18;
export const SAMBUNG_KATA_MIN_WORD_LENGTH = 3;

export type SambungKataPhase = 'playing' | 'finished';

export type SambungKataErrorCode =
  | 'MATCH_FINISHED'
  | 'NOT_IN_MATCH'
  | 'ELIMINATED'
  | 'NOT_YOUR_TURN'
  | 'UNKNOWN_ACTION'
  | 'ALPHA_ONLY'
  | 'TOO_SHORT'
  | 'WRONG_PREFIX'
  | 'ALREADY_USED'
  | 'INAPPROPRIATE_WORD';

export interface SambungKataError {
  code: SambungKataErrorCode;
  message: string;
  word: string;
  playerId: string;
  seq: number;
}

export interface SambungKataExplosion {
  playerId: string;
  nickname: string;
  word: string;
  prefix: string;
  eliminated: boolean;
  resetStarterWord: string | null;
  seq: number;
  atMs: number;
}

export interface SambungKataHistoryEntry {
  word: string;
  playerId: string | null;
  nickname: string;
  points: number;
  chainIndex: number;
  isStarter?: boolean;
}

export interface SambungKataPlayer {
  playerId: string;
  nickname: string;
  avatarConfig: string;
  isBot: boolean;
  botDifficulty?: BotDifficulty;
  seatIndex: number;
  score: number;
  hearts: number;
  alive: boolean;
  wordsSubmitted: number;
  longestWord: string;
  eliminatedAtMs: number | null;
}

export interface SambungKataProjectedPlayer {
  playerId: string;
  nickname: string;
  avatarConfig: string;
  isBot: boolean;
  seatIndex: number;
  score: number;
  hearts: number;
  alive: boolean;
  wordsSubmitted: number;
  longestWord: string;
  eliminatedAtMs: number | null;
}

export interface SambungKataState {
  seed: number;
  rngCounter: number;
  locale: 'id' | 'en';
  matchLetters: 1 | 2;
  phase: SambungKataPhase;
  players: SambungKataPlayer[];
  activePlayerId: string | null;
  currentWord: string;
  requiredPrefix: string;
  chainLength: number;
  usedWords: string[];
  history: SambungKataHistoryEntry[];
  turnStartedAt: number;
  turnDurationMs: number;
  turnRemainingMs: number;
  turnEndsAt: number;
  explosionCount: number;
  lastExplosion: SambungKataExplosion | null;
  errorSeq: number;
  lastError: SambungKataError | null;
}

export interface SambungKataPlayerView {
  phase: SambungKataPhase;
  locale: 'id' | 'en';
  matchLetters: 1 | 2;
  currentWord: string;
  requiredPrefix: string;
  chainLength: number;
  usedWords: string[];
  history: SambungKataHistoryEntry[];
  players: SambungKataProjectedPlayer[];
  activePlayerId: string | null;
  myPlayerId: string | null;
  turnStartedAt: number;
  turnElapsedMs: number;
  turnDurationMs: number;
  turnRemainingMs: number;
  turnEndsAt: number;
  explosionCount: number;
  lastExplosion: SambungKataExplosion | null;
  lastError: SambungKataError | null;
  outcome: GameOutcome | null;
}

export type SambungKataAction = { type: 'SUBMIT_WORD'; word: string };

const ALPHA_ONLY_RE = /^[a-zA-Z]+$/;

export function computeSambungKataFuseMs(chainLength: number): number {
  const safeChain = Math.max(0, Math.floor(chainLength));
  return Math.max(
    SAMBUNG_KATA_MIN_FUSE_MS,
    SAMBUNG_KATA_BASE_FUSE_MS - safeChain * SAMBUNG_KATA_FUSE_STEP_MS,
  );
}

export function calculateSambungKataPoints(word: string): number {
  const normalized = normalizeWord(word);
  return 10 + Math.min(20, normalized.length * 2);
}

export function getSambungKataErrorMessage(
  code: SambungKataErrorCode,
  locale: 'id' | 'en',
  requiredPrefix: string,
): string {
  const upperPrefix = requiredPrefix.toUpperCase();
  if (locale === 'en') {
    switch (code) {
      case 'ALPHA_ONLY':
        return 'Letters only (A-Z), no spaces or symbols.';
      case 'TOO_SHORT':
        return `Word must be at least ${SAMBUNG_KATA_MIN_WORD_LENGTH} letters.`;
      case 'WRONG_PREFIX':
        return `Must start with "${upperPrefix}"!`;
      case 'ALREADY_USED':
        return 'Word already used! Try another one.';
      case 'INAPPROPRIATE_WORD':
        return 'Please keep words clean and friendly.';
      case 'NOT_YOUR_TURN':
        return 'Wait for your turn.';
      case 'ELIMINATED':
        return 'You have been eliminated.';
      case 'NOT_IN_MATCH':
        return 'You are not in this match.';
      case 'MATCH_FINISHED':
        return 'Match already finished.';
      default:
        return 'Invalid word.';
    }
  }

  switch (code) {
    case 'ALPHA_ONLY':
      return 'Hanya huruf (A-Z), tanpa spasi atau simbol.';
    case 'TOO_SHORT':
      return `Kata minimal ${SAMBUNG_KATA_MIN_WORD_LENGTH} huruf.`;
    case 'WRONG_PREFIX':
      return `Harus diawali "${upperPrefix}"!`;
    case 'ALREADY_USED':
      return 'Kata sudah dipakai! Cari kata lain.';
    case 'INAPPROPRIATE_WORD':
      return 'Gunakan kata yang sopan dan bersih.';
    case 'NOT_YOUR_TURN':
      return 'Tunggu giliranmu.';
    case 'ELIMINATED':
      return 'Kamu sudah tereliminasi.';
    case 'NOT_IN_MATCH':
      return 'Kamu tidak ada di pertandingan ini.';
    case 'MATCH_FINISHED':
      return 'Pertandingan sudah selesai.';
    default:
      return 'Kata tidak valid.';
  }
}

export function validateWordSubmission(
  rawWord: string,
  requiredPrefix: string,
  usedWords: readonly string[] | ReadonlySet<string>,
  locale: 'id' | 'en',
): { ok: true; normalized: string } | { ok: false; code: SambungKataErrorCode; message: string } {
  const trimmed = rawWord.trim();
  if (!trimmed || !ALPHA_ONLY_RE.test(trimmed)) {
    return {
      ok: false,
      code: 'ALPHA_ONLY',
      message: getSambungKataErrorMessage('ALPHA_ONLY', locale, requiredPrefix),
    };
  }

  const normalized = normalizeWord(trimmed);
  if (normalized.length < SAMBUNG_KATA_MIN_WORD_LENGTH) {
    return {
      ok: false,
      code: 'TOO_SHORT',
      message: getSambungKataErrorMessage('TOO_SHORT', locale, requiredPrefix),
    };
  }

  const targetPrefix = normalizeWord(requiredPrefix);
  if (targetPrefix && !normalized.startsWith(targetPrefix)) {
    return {
      ok: false,
      code: 'WRONG_PREFIX',
      message: getSambungKataErrorMessage('WRONG_PREFIX', locale, targetPrefix),
    };
  }

  const alreadyUsed = Array.isArray(usedWords)
    ? usedWords.includes(normalized)
    : (usedWords as ReadonlySet<string>).has(normalized);
  if (alreadyUsed) {
    return {
      ok: false,
      code: 'ALREADY_USED',
      message: getSambungKataErrorMessage('ALREADY_USED', locale, targetPrefix),
    };
  }

  if (isProfaneWord(normalized)) {
    return {
      ok: false,
      code: 'INAPPROPRIATE_WORD',
      message: getSambungKataErrorMessage('INAPPROPRIATE_WORD', locale, targetPrefix),
    };
  }

  return { ok: true, normalized };
}

function findNextAlivePlayerId(
  players: readonly SambungKataPlayer[],
  currentPlayerId: string | null,
): string | null {
  if (players.length === 0) return null;
  const startIdx = currentPlayerId
    ? Math.max(
        0,
        players.findIndex((p) => p.playerId === currentPlayerId),
      )
    : -1;

  for (let offset = 1; offset <= players.length; offset += 1) {
    const candidate = players[(startIdx + offset) % players.length];
    if (candidate && candidate.alive) {
      return candidate.playerId;
    }
  }
  return null;
}

function computeOutcome(state: SambungKataState): GameOutcome | null {
  if (state.phase !== 'finished') return null;
  const sorted = [...state.players].sort((a, b) => {
    if (a.alive !== b.alive) return a.alive ? -1 : 1;
    if (a.hearts !== b.hearts) return b.hearts - a.hearts;
    if (
      !a.alive &&
      !b.alive &&
      a.eliminatedAtMs !== null &&
      b.eliminatedAtMs !== null &&
      a.eliminatedAtMs !== b.eliminatedAtMs
    ) {
      return b.eliminatedAtMs - a.eliminatedAtMs;
    }
    if (b.score !== a.score) return b.score - a.score;
    if (b.wordsSubmitted !== a.wordsSubmitted) return b.wordsSubmitted - a.wordsSubmitted;
    return a.nickname.localeCompare(b.nickname);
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
      chainLength: state.chainLength,
      totalExplosions: state.explosionCount,
      matchLetters: state.matchLetters,
      locale: state.locale,
      usedWordCount: state.usedWords.length,
    },
  };
}

function appendHistory(
  history: readonly SambungKataHistoryEntry[],
  entry: SambungKataHistoryEntry,
): SambungKataHistoryEntry[] {
  const next = [...history, entry];
  return next.length > SAMBUNG_KATA_MAX_HISTORY ? next.slice(-SAMBUNG_KATA_MAX_HISTORY) : next;
}

export function createSambungKataDefinition(
  botFn: (
    view: SambungKataPlayerView,
    botId: string,
    difficulty: BotDifficulty,
    rng: () => number,
    nowMs: number,
  ) => SambungKataAction | null,
): GameDefinition<SambungKataState, SambungKataPlayerView, SambungKataAction> {
  return {
    id: 'sambung-kata',
    profile: 'realtime-tick',
    tickRateHz: 4,
    minPlayers: 2,
    maxPlayers: 8,
    publicMaxPlayers: 8,
    rankedEnabled: false,
    overflowPolicy: 'spectate-rotate',

    createInitialState(players: PlayerSlot[], config: GameConfig, nowMs: number): SambungKataState {
      const matchLetters: 1 | 2 = config.houseRules?.matchLetters === 2 ? 2 : 1;
      const rng = createMulberry32(config.seed >>> 0);
      const starterWord = pickStarterWord(config.locale, rng, matchLetters);
      const requiredPrefix = getRequiredPrefix(starterWord, matchLetters);
      const initialFuseMs = computeSambungKataFuseMs(0);

      const orderedPlayers: SambungKataPlayer[] = [...players]
        .sort((a, b) => a.seatIndex - b.seatIndex)
        .map((p) => ({
          playerId: p.playerId,
          nickname: p.nickname,
          avatarConfig: p.avatarConfig,
          isBot: p.isBot,
          botDifficulty: p.botDifficulty,
          seatIndex: p.seatIndex,
          score: 0,
          hearts: SAMBUNG_KATA_INITIAL_HEARTS,
          alive: true,
          wordsSubmitted: 0,
          longestWord: '',
          eliminatedAtMs: null,
        }));

      const firstPlayerId = orderedPlayers[0]?.playerId ?? null;

      return {
        seed: config.seed,
        rngCounter: 1,
        locale: config.locale,
        matchLetters,
        phase: orderedPlayers.length <= 1 ? 'finished' : 'playing',
        players: orderedPlayers,
        activePlayerId: firstPlayerId,
        currentWord: starterWord,
        requiredPrefix,
        chainLength: 0,
        usedWords: [starterWord],
        history: [
          {
            word: starterWord,
            playerId: null,
            nickname: config.locale === 'en' ? 'START' : 'MULAI',
            points: 0,
            chainIndex: 0,
            isStarter: true,
          },
        ],
        turnStartedAt: nowMs,
        turnDurationMs: initialFuseMs,
        turnRemainingMs: initialFuseMs,
        turnEndsAt: nowMs + initialFuseMs,
        explosionCount: 0,
        lastExplosion: null,
        errorSeq: 0,
        lastError: null,
      };
    },

    validateAction(state: SambungKataState, playerId: string, action: SambungKataAction) {
      if (state.phase !== 'playing') {
        return { ok: false as const, reason: 'MATCH_FINISHED' };
      }
      const actor = state.players.find((p) => p.playerId === playerId);
      if (!actor) {
        return { ok: false as const, reason: 'NOT_IN_MATCH' };
      }
      if (!actor.alive) {
        return { ok: false as const, reason: 'ELIMINATED' };
      }
      if (state.activePlayerId !== playerId) {
        return { ok: false as const, reason: 'NOT_YOUR_TURN' };
      }
      if (!action || action.type !== 'SUBMIT_WORD' || typeof action.word !== 'string') {
        return { ok: false as const, reason: 'UNKNOWN_ACTION' };
      }

      const wordCheck = validateWordSubmission(
        action.word,
        state.requiredPrefix,
        state.usedWords,
        state.locale,
      );
      if (!wordCheck.ok) {
        return { ok: false as const, reason: wordCheck.code };
      }

      return { ok: true as const };
    },

    applyAction(
      state: SambungKataState,
      playerId: string,
      action: SambungKataAction,
      nowMs: number,
    ): SambungKataState {
      if (state.phase !== 'playing') return state;
      const actor = state.players.find((p) => p.playerId === playerId);
      if (!actor || !actor.alive || state.activePlayerId !== playerId) return state;
      if (!action || action.type !== 'SUBMIT_WORD' || typeof action.word !== 'string') return state;

      const wordCheck = validateWordSubmission(
        action.word,
        state.requiredPrefix,
        state.usedWords,
        state.locale,
      );
      if (!wordCheck.ok) {
        const nextSeq = state.errorSeq + 1;
        return {
          ...state,
          errorSeq: nextSeq,
          lastError: {
            code: wordCheck.code,
            message: wordCheck.message,
            word: action.word.trim(),
            playerId,
            seq: nextSeq,
          },
        };
      }

      const word = wordCheck.normalized;
      const points = calculateSambungKataPoints(word);
      const nextChainLength = state.chainLength + 1;
      const nextPrefix = getRequiredPrefix(word, state.matchLetters);
      const nextDurationMs = computeSambungKataFuseMs(nextChainLength);
      const nextPlayers = state.players.map((p) => {
        if (p.playerId !== playerId) return p;
        return {
          ...p,
          score: p.score + points,
          wordsSubmitted: p.wordsSubmitted + 1,
          longestWord: word.length > p.longestWord.length ? word : p.longestWord,
        };
      });

      const nextActivePlayerId = findNextAlivePlayerId(nextPlayers, playerId);

      return {
        ...state,
        players: nextPlayers,
        activePlayerId: nextActivePlayerId,
        currentWord: word,
        requiredPrefix: nextPrefix,
        chainLength: nextChainLength,
        usedWords: [...state.usedWords, word],
        history: appendHistory(state.history, {
          word,
          playerId: actor.playerId,
          nickname: actor.nickname,
          points,
          chainIndex: nextChainLength,
        }),
        turnStartedAt: nowMs,
        turnDurationMs: nextDurationMs,
        turnRemainingMs: nextDurationMs,
        turnEndsAt: nowMs + nextDurationMs,
        lastError: null,
      };
    },

    tick(state: SambungKataState, dtMs: number, nowMs: number): SambungKataState {
      if (state.phase !== 'playing') return state;

      let nextRemaining = Math.max(0, state.turnEndsAt - nowMs);
      if (dtMs >= state.turnRemainingMs) nextRemaining = 0;

      // 1Hz throttle: only emit new state when the displayed whole second changes or bomb explodes
      if (nextRemaining > 0) {
        if (Math.ceil(nextRemaining / 1000) === Math.ceil(state.turnRemainingMs / 1000)) {
          return state;
        }
        return { ...state, turnRemainingMs: nextRemaining };
      }

      // Bomb explodes on active player
      const victimId = state.activePlayerId;
      const victim = state.players.find((p) => p.playerId === victimId);
      const nextExplosionCount = state.explosionCount + 1;

      const nextPlayers = state.players.map((p) => {
        if (p.playerId !== victimId || !p.alive) return p;
        const nextHearts = Math.max(0, p.hearts - 1);
        const nowEliminated = nextHearts === 0;
        return {
          ...p,
          hearts: nextHearts,
          alive: !nowEliminated,
          eliminatedAtMs: nowEliminated ? nowMs : p.eliminatedAtMs,
        };
      });

      const updatedVictim = nextPlayers.find((p) => p.playerId === victimId);
      const alivePlayers = nextPlayers.filter((p) => p.alive);

      if (alivePlayers.length <= 1) {
        return {
          ...state,
          players: nextPlayers,
          phase: 'finished',
          activePlayerId: alivePlayers[0]?.playerId ?? null,
          turnRemainingMs: 0,
          turnEndsAt: nowMs,
          explosionCount: nextExplosionCount,
          lastExplosion: victim
            ? {
                playerId: victim.playerId,
                nickname: victim.nickname,
                word: state.currentWord,
                prefix: state.requiredPrefix,
                eliminated: Boolean(updatedVictim && !updatedVictim.alive),
                resetStarterWord: null,
                seq: nextExplosionCount,
                atMs: nowMs,
              }
            : state.lastExplosion,
          lastError: null,
        };
      }

      const nextActivePlayerId = findNextAlivePlayerId(nextPlayers, victimId);
      const usedSet = new Set(state.usedWords);
      const remainingCandidates = getBotWordCandidates(state.requiredPrefix, usedSet, state.locale);

      let nextCurrentWord = state.currentWord;
      let nextRequiredPrefix = state.requiredPrefix;
      let nextUsedWords = state.usedWords;
      let nextHistory = state.history;
      let nextRngCounter = state.rngCounter;
      let resetStarterWord: string | null = null;

      if (remainingCandidates.length === 0) {
        const rng = createMulberry32((state.seed + state.rngCounter * 7919) >>> 0);
        nextRngCounter += 1;
        resetStarterWord = pickStarterWord(state.locale, rng, state.matchLetters, usedSet);
        nextCurrentWord = resetStarterWord;
        nextRequiredPrefix = getRequiredPrefix(resetStarterWord, state.matchLetters);
        if (!usedSet.has(resetStarterWord)) {
          nextUsedWords = [...state.usedWords, resetStarterWord];
        }
        nextHistory = appendHistory(state.history, {
          word: resetStarterWord,
          playerId: null,
          nickname: state.locale === 'en' ? 'RESET' : 'BARU',
          points: 0,
          chainIndex: state.chainLength,
          isStarter: true,
        });
      }

      const nextDurationMs = computeSambungKataFuseMs(state.chainLength);

      return {
        ...state,
        rngCounter: nextRngCounter,
        players: nextPlayers,
        activePlayerId: nextActivePlayerId,
        currentWord: nextCurrentWord,
        requiredPrefix: nextRequiredPrefix,
        usedWords: nextUsedWords,
        history: nextHistory,
        turnStartedAt: nowMs,
        turnDurationMs: nextDurationMs,
        turnRemainingMs: nextDurationMs,
        turnEndsAt: nowMs + nextDurationMs,
        explosionCount: nextExplosionCount,
        lastExplosion: victim
          ? {
              playerId: victim.playerId,
              nickname: victim.nickname,
              word: state.currentWord,
              prefix: state.requiredPrefix,
              eliminated: Boolean(updatedVictim && !updatedVictim.alive),
              resetStarterWord,
              seq: nextExplosionCount,
              atMs: nowMs,
            }
          : state.lastExplosion,
        lastError: null,
      };
    },

    projectStateForPlayer(state: SambungKataState, playerId: string | null): SambungKataPlayerView {
      const owner = playerId ? state.players.find((p) => p.playerId === playerId) : undefined;
      const turnElapsedMs =
        state.phase === 'playing'
          ? Math.max(0, state.turnDurationMs - state.turnRemainingMs)
          : state.turnDurationMs;

      return {
        phase: state.phase,
        locale: state.locale,
        matchLetters: state.matchLetters,
        currentWord: state.currentWord,
        requiredPrefix: state.requiredPrefix,
        chainLength: state.chainLength,
        usedWords: [...state.usedWords],
        history: [...state.history],
        players: state.players.map((p) => ({
          playerId: p.playerId,
          nickname: p.nickname,
          avatarConfig: p.avatarConfig,
          isBot: p.isBot,
          seatIndex: p.seatIndex,
          score: p.score,
          hearts: p.hearts,
          alive: p.alive,
          wordsSubmitted: p.wordsSubmitted,
          longestWord: p.longestWord,
          eliminatedAtMs: p.eliminatedAtMs,
        })),
        activePlayerId: state.activePlayerId,
        myPlayerId: owner ? owner.playerId : null,
        turnStartedAt: state.turnStartedAt,
        turnElapsedMs,
        turnDurationMs: state.turnDurationMs,
        turnRemainingMs: state.turnRemainingMs,
        turnEndsAt: state.turnEndsAt,
        explosionCount: state.explosionCount,
        lastExplosion: state.lastExplosion,
        lastError: state.lastError,
        outcome: computeOutcome(state),
      };
    },

    computeBotAction(
      view: SambungKataPlayerView,
      botId: string,
      difficulty: BotDifficulty,
      rng: () => number,
      nowMs: number,
    ): SambungKataAction | null {
      return botFn(view, botId, difficulty, rng, nowMs);
    },

    botCadenceMs(difficulty: BotDifficulty, rng: () => number): number {
      if (difficulty === 'easy') return randInt(rng, 2200, 3800);
      if (difficulty === 'medium') return randInt(rng, 1300, 2400);
      return randInt(rng, 700, 1400);
    },

    getOutcome(state: SambungKataState): GameOutcome | null {
      return computeOutcome(state);
    },
  };
}
