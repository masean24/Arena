import { censorProfanity } from '@arenaverse/config';
import {
  createMulberry32,
  randInt,
  shuffleDeterministic,
  type BotDifficulty,
  type GameConfig,
  type GameDefinition,
  type GameOutcome,
  type PlayerSlot,
} from '@arenaverse/game-sdk';
import {
  WORD_BANK,
  findWordById,
  getWordText,
  levenshtein,
  normalizeGuess,
  type VectorStroke,
} from './word-bank';

export interface DrawGuessPlayer {
  playerId: string;
  nickname: string;
  avatarConfig: string;
  isBot: boolean;
  botDifficulty?: BotDifficulty;
  score: number;
  hasGuessed: boolean;
}

export interface GuessFeedItem {
  id: string;
  playerId: string;
  nickname: string;
  text: string;
  kind: 'guess' | 'correct' | 'system';
}

export interface DrawGuessState {
  seed: number;
  rngCounter: number;
  locale: 'id' | 'en';
  phase: 'choosing_word' | 'drawing' | 'turn_reveal' | 'finished';
  players: DrawGuessPlayer[];
  drawerIndex: number;
  turnNumber: number;
  totalTurns: number;
  phaseRemainingMs: number;
  phaseEndsAt: number;
  turnDurationMs: number;
  wordChoices: string[]; // WordEntry IDs
  activeWordId: string | null;
  revealedHintIndices: number[];
  strokes: VectorStroke[];
  canvasBg: 'light' | 'dark';
  guessFeed: GuessFeedItem[];
  closeGuessFeedback: Record<string, string>;
}

export interface DrawGuessPlayerView {
  phase: 'choosing_word' | 'drawing' | 'turn_reveal' | 'finished';
  locale: 'id' | 'en';
  turnNumber: number;
  totalTurns: number;
  phaseRemainingMs: number;
  turnDurationMs: number;
  drawerPlayerId: string;
  players: Omit<DrawGuessPlayer, 'botDifficulty'>[];
  maskedHint: string;
  category: string;
  strokes: VectorStroke[];
  canvasBg: 'light' | 'dark';
  guessFeed: GuessFeedItem[];
  /** Strictly projected: ONLY populated for active Drawer during choosing_word */
  wordChoices: Array<{ id: string; word: string; category: string }>;
  /** Strictly projected: null for unguessed guessers & spectators during drawing */
  secretWord: string | null;
  myCloseFeedback: string | null;
  myPlayerId: string | null;
  outcome: GameOutcome | null;
}

export type DrawGuessAction =
  | { type: 'CHOOSE_WORD'; wordId: string }
  | { type: 'ADD_STROKES'; strokes: VectorStroke[] }
  | { type: 'UNDO_STROKE' }
  | { type: 'CLEAR_CANVAS' }
  | { type: 'SET_BG'; bg: 'light' | 'dark' }
  | { type: 'SUBMIT_GUESS'; text: string };

const CHOOSE_MS = 12_000;
const DRAW_MS = 65_000;
const REVEAL_MS = 4_500;
const MAX_STROKES = 320;
const MAX_FEED = 40;

function pickWordChoices(seed: number, counter: number): string[] {
  const rng = createMulberry32((seed ^ (counter * 2654435761)) >>> 0);
  return shuffleDeterministic(WORD_BANK, rng)
    .slice(0, 3)
    .map((w) => w.id);
}

function buildMaskedHint(word: string, revealed: number[]): string {
  const set = new Set(revealed);
  return word
    .split('')
    .map((ch, idx) => {
      if (ch === ' ' || ch === '-') return ch;
      if (set.has(idx)) return ch.toUpperCase();
      return '_';
    })
    .join(' ');
}

function revealOneLetter(state: DrawGuessState): number[] {
  if (!state.activeWordId) return state.revealedHintIndices;
  const entry = findWordById(state.activeWordId);
  if (!entry) return state.revealedHintIndices;
  const word = getWordText(entry, state.locale);
  const candidates = word
    .split('')
    .map((ch, idx) => (/[a-zA-Z]/.test(ch) && !state.revealedHintIndices.includes(idx) ? idx : -1))
    .filter((idx) => idx >= 0);
  if (candidates.length === 0) return state.revealedHintIndices;
  const rng = createMulberry32((state.seed ^ (state.turnNumber * 97 + state.revealedHintIndices.length * 31)) >>> 0);
  const pick = candidates[randInt(rng, 0, candidates.length - 1)];
  return [...state.revealedHintIndices, pick];
}

function sanitizeStroke(st: VectorStroke): VectorStroke | null {
  if (!st || typeof st.color !== 'string' || !Array.isArray(st.points) || st.points.length === 0) return null;
  const cleanPoints: [number, number][] = st.points.slice(0, 400).map((p) => [
    Math.max(0, Math.min(1, Number(p[0]) || 0)),
    Math.max(0, Math.min(1, Number(p[1]) || 0)),
  ]);
  const color = st.color === 'ERASER' ? 'ERASER' : st.color.slice(0, 16);
  return {
    color,
    size: Math.max(2, Math.min(28, Number(st.size) || 6)),
    points: cleanPoints,
  };
}

function computeOutcome(state: DrawGuessState): GameOutcome | null {
  if (state.phase !== 'finished') return null;
  const sorted = [...state.players].sort((a, b) => b.score - a.score);
  return {
    rankings: sorted.map((p, idx) => ({
      playerId: p.playerId,
      nickname: p.nickname,
      rank: idx + 1,
      score: p.score,
      isBot: p.isBot,
    })),
    matchSummary: { totalTurns: state.totalTurns },
  };
}

export function createDrawGuessDefinition(
  botFn: (
    view: DrawGuessPlayerView,
    botId: string,
    difficulty: BotDifficulty,
    rng: () => number,
  ) => DrawGuessAction | null,
): GameDefinition<DrawGuessState, DrawGuessPlayerView, DrawGuessAction> {
  return {
    id: 'draw-guess',
    profile: 'realtime-tick',
    tickRateHz: 5,
    minPlayers: 2,
    maxPlayers: 8,
    publicMaxPlayers: 8,
    rankedEnabled: false,
    overflowPolicy: 'spectate-rotate',

    createInitialState(players: PlayerSlot[], config: GameConfig, nowMs: number): DrawGuessState {
      return {
        seed: config.seed,
        rngCounter: 1,
        locale: config.locale,
        phase: 'choosing_word',
        players: players.map((p) => ({
          playerId: p.playerId,
          nickname: p.nickname,
          avatarConfig: p.avatarConfig,
          isBot: p.isBot,
          botDifficulty: p.botDifficulty,
          score: 0,
          hasGuessed: false,
        })),
        drawerIndex: 0,
        turnNumber: 1,
        totalTurns: players.length >= 5 ? players.length : Math.min(players.length * 2, 8),
        phaseRemainingMs: CHOOSE_MS,
        phaseEndsAt: nowMs + CHOOSE_MS,
        turnDurationMs: DRAW_MS,
        wordChoices: pickWordChoices(config.seed, 1),
        activeWordId: null,
        revealedHintIndices: [],
        strokes: [],
        canvasBg: 'light',
        guessFeed: [],
        closeGuessFeedback: {},
      };
    },

    validateAction(state: DrawGuessState, playerId: string, action: DrawGuessAction) {
      const actor = state.players.find((p) => p.playerId === playerId);
      if (!actor) return { ok: false as const, reason: 'NOT_IN_MATCH' };
      const drawer = state.players[state.drawerIndex];
      const isDrawer = drawer?.playerId === playerId;

      if (action.type === 'CHOOSE_WORD') {
        if (state.phase !== 'choosing_word' || !isDrawer) return { ok: false as const, reason: 'NOT_DRAWER' };
        if (!state.wordChoices.includes(action.wordId)) return { ok: false as const, reason: 'INVALID_WORD' };
        return { ok: true as const };
      }
      if (
        action.type === 'ADD_STROKES' ||
        action.type === 'UNDO_STROKE' ||
        action.type === 'CLEAR_CANVAS' ||
        action.type === 'SET_BG'
      ) {
        if (state.phase !== 'drawing' || !isDrawer) return { ok: false as const, reason: 'NOT_DRAWER' };
        return { ok: true as const };
      }
      if (action.type === 'SUBMIT_GUESS') {
        if (state.phase !== 'drawing') return { ok: false as const, reason: 'NOT_DRAWING' };
        if (isDrawer || actor.hasGuessed) return { ok: false as const, reason: 'CANNOT_GUESS' };
        if (typeof action.text !== 'string' || action.text.trim().length === 0) {
          return { ok: false as const, reason: 'EMPTY_GUESS' };
        }
        return { ok: true as const };
      }
      return { ok: false as const, reason: 'UNKNOWN_ACTION' };
    },

    applyAction(state: DrawGuessState, playerId: string, action: DrawGuessAction, nowMs: number): DrawGuessState {
      const check = this.validateAction(state, playerId, action);
      if (!check.ok) return state;

      if (action.type === 'CHOOSE_WORD') {
        return {
          ...state,
          phase: 'drawing',
          activeWordId: action.wordId,
          phaseRemainingMs: DRAW_MS,
          phaseEndsAt: nowMs + DRAW_MS,
          revealedHintIndices: [],
          strokes: [],
          closeGuessFeedback: {},
          players: state.players.map((p) => ({ ...p, hasGuessed: false })),
        };
      }

      if (action.type === 'ADD_STROKES') {
        const clean = action.strokes.map(sanitizeStroke).filter((x): x is VectorStroke => x !== null);
        if (clean.length === 0) return state;
        return {
          ...state,
          strokes: [...state.strokes, ...clean].slice(0, MAX_STROKES),
        };
      }

      if (action.type === 'UNDO_STROKE') {
        return { ...state, strokes: state.strokes.slice(0, -1) };
      }

      if (action.type === 'CLEAR_CANVAS') {
        return { ...state, strokes: [] };
      }

      if (action.type === 'SET_BG') {
        return { ...state, canvasBg: action.bg };
      }

      // SUBMIT_GUESS
      const entry = state.activeWordId ? findWordById(state.activeWordId) : undefined;
      if (!entry) return state;
      const secret = getWordText(entry, state.locale);
      const normSecret = normalizeGuess(secret);
      const normGuess = normalizeGuess(action.text);
      const guesser = state.players.find((p) => p.playerId === playerId)!;
      const drawer = state.players[state.drawerIndex];
      const isEn = state.locale === 'en';

      if (normGuess === normSecret) {
        const gain = Math.round(150 + 300 * (state.phaseRemainingMs / DRAW_MS));
        const nextPlayers = state.players.map((p) => {
          if (p.playerId === playerId) return { ...p, score: p.score + gain, hasGuessed: true };
          if (p.playerId === drawer.playerId) return { ...p, score: p.score + 65 };
          return p;
        });
        const feedItem: GuessFeedItem = {
          id: `g-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          playerId,
          nickname: guesser.nickname,
          text: isEn ? `guessed it! (+${gain})` : `menebak benar! (+${gain})`,
          kind: 'correct',
        };
        const nextClose = { ...state.closeGuessFeedback };
        delete nextClose[playerId];
        const allGuessed = nextPlayers
          .filter((p) => p.playerId !== drawer.playerId)
          .every((p) => p.hasGuessed);

        return {
          ...state,
          players: nextPlayers,
          guessFeed: [...state.guessFeed, feedItem].slice(-MAX_FEED),
          closeGuessFeedback: nextClose,
          phase: allGuessed ? 'turn_reveal' : state.phase,
          phaseRemainingMs: allGuessed ? REVEAL_MS : state.phaseRemainingMs,
          phaseEndsAt: allGuessed ? nowMs + REVEAL_MS : state.phaseEndsAt,
        };
      }

      // Close guess (do NOT leak near-match into public feed!)
      if (normGuess.length >= 2 && levenshtein(normGuess, normSecret) === 1) {
        return {
          ...state,
          closeGuessFeedback: {
            ...state.closeGuessFeedback,
            [playerId]: isEn ? 'So close!' : 'Hampir benar!',
          },
        };
      }

      const censored = censorProfanity(action.text.trim().slice(0, 60));
      const feedItem: GuessFeedItem = {
        id: `g-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        playerId,
        nickname: guesser.nickname,
        text: censored,
        kind: 'guess',
      };
      const nextClose = { ...state.closeGuessFeedback };
      delete nextClose[playerId];
      return {
        ...state,
        guessFeed: [...state.guessFeed, feedItem].slice(-MAX_FEED),
        closeGuessFeedback: nextClose,
      };
    },

    tick(state: DrawGuessState, dtMs: number, nowMs: number): DrawGuessState {
      if (state.phase === 'finished') return state;
      let nextRemaining = Math.max(0, state.phaseEndsAt - nowMs);
      if (dtMs >= state.phaseRemainingMs) nextRemaining = 0;

      if (state.phase === 'choosing_word') {
        if (nextRemaining > 0) {
          if (Math.ceil(nextRemaining / 1000) === Math.ceil(state.phaseRemainingMs / 1000)) {
            return state;
          }
          return { ...state, phaseRemainingMs: nextRemaining };
        }
        return {
          ...state,
          phase: 'drawing',
          activeWordId: state.wordChoices[0] ?? WORD_BANK[0].id,
          phaseRemainingMs: DRAW_MS,
          phaseEndsAt: nowMs + DRAW_MS,
          revealedHintIndices: [],
          strokes: [],
        };
      }

      if (state.phase === 'drawing') {
        let hints = state.revealedHintIndices;
        if (nextRemaining <= 35_000 && hints.length === 0) {
          hints = revealOneLetter(state);
        } else if (nextRemaining <= 15_000 && hints.length === 1) {
          hints = revealOneLetter({ ...state, revealedHintIndices: hints });
        }
        if (nextRemaining > 0) {
          if (
            hints === state.revealedHintIndices &&
            Math.ceil(nextRemaining / 1000) === Math.ceil(state.phaseRemainingMs / 1000)
          ) {
            return state;
          }
          return { ...state, phaseRemainingMs: nextRemaining, revealedHintIndices: hints };
        }
        return {
          ...state,
          phase: 'turn_reveal',
          phaseRemainingMs: REVEAL_MS,
          phaseEndsAt: nowMs + REVEAL_MS,
          revealedHintIndices: hints,
        };
      }

      // turn_reveal -> next turn or finished
      if (nextRemaining > 0) {
        if (Math.ceil(nextRemaining / 1000) === Math.ceil(state.phaseRemainingMs / 1000)) {
          return state;
        }
        return { ...state, phaseRemainingMs: nextRemaining };
      }
      if (state.turnNumber >= state.totalTurns) {
        return { ...state, phase: 'finished', phaseRemainingMs: 0, phaseEndsAt: nowMs };
      }
      const nextCounter = state.rngCounter + 1;
      return {
        ...state,
        phase: 'choosing_word',
        turnNumber: state.turnNumber + 1,
        drawerIndex: (state.drawerIndex + 1) % state.players.length,
        rngCounter: nextCounter,
        phaseRemainingMs: CHOOSE_MS,
        phaseEndsAt: nowMs + CHOOSE_MS,
        wordChoices: pickWordChoices(state.seed, nextCounter),
        activeWordId: null,
        revealedHintIndices: [],
        strokes: [],
        closeGuessFeedback: {},
        players: state.players.map((p) => ({ ...p, hasGuessed: false })),
      };
    },

    projectStateForPlayer(state: DrawGuessState, playerId: string | null): DrawGuessPlayerView {
      const drawer = state.players[state.drawerIndex];
      const owner = playerId ? state.players.find((p) => p.playerId === playerId) : undefined;
      const isDrawer = Boolean(owner && drawer && owner.playerId === drawer.playerId);
      const entry = state.activeWordId ? findWordById(state.activeWordId) : undefined;
      const rawWord = entry ? getWordText(entry, state.locale) : '';
      const canSeeSecret =
        Boolean(entry) &&
        (isDrawer ||
          Boolean(owner?.hasGuessed) ||
          state.phase === 'turn_reveal' ||
          state.phase === 'finished');

      return {
        phase: state.phase,
        locale: state.locale,
        turnNumber: state.turnNumber,
        totalTurns: state.totalTurns,
        phaseRemainingMs: state.phaseRemainingMs,
        turnDurationMs: state.turnDurationMs,
        drawerPlayerId: drawer?.playerId ?? '',
        players: state.players.map(({ botDifficulty: _b, ...rest }) => rest),
        maskedHint: entry ? buildMaskedHint(rawWord, state.revealedHintIndices) : '',
        category: entry ? entry.category[state.locale] : '',
        strokes: state.strokes,
        canvasBg: state.canvasBg,
        guessFeed: state.guessFeed,
        wordChoices:
          isDrawer && state.phase === 'choosing_word'
            ? state.wordChoices.map((id) => {
                const w = findWordById(id) ?? WORD_BANK[0];
                return { id: w.id, word: getWordText(w, state.locale), category: w.category[state.locale] };
              })
            : [],
        secretWord: canSeeSecret ? rawWord : null,
        myCloseFeedback: owner ? (state.closeGuessFeedback[owner.playerId] ?? null) : null,
        myPlayerId: owner ? owner.playerId : null,
        outcome: computeOutcome(state),
      };
    },

    computeBotAction(
      view: DrawGuessPlayerView,
      botId: string,
      difficulty: BotDifficulty,
      rng: () => number,
    ): DrawGuessAction | null {
      return botFn(view, botId, difficulty, rng);
    },

    botCadenceMs(difficulty: BotDifficulty, rng: () => number): number {
      if (difficulty === 'easy') return randInt(rng, 1600, 2600);
      if (difficulty === 'medium') return randInt(rng, 1000, 1700);
      return randInt(rng, 600, 1100);
    },

    getOutcome(state: DrawGuessState): GameOutcome | null {
      return computeOutcome(state);
    },
  };
}
