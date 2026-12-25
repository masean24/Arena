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
  TRIVIA_CATEGORY_LABELS,
  findQuestionById,
  getQuestionsByCategory,
  type TriviaCategory,
  type TriviaCategoryFilter,
} from './questions';

export const TRIVIA_QUESTION_COUNT = 8;
export const TRIVIA_QUESTION_DURATION_MS = 15_000;
export const TRIVIA_REVEAL_DURATION_MS = 3_200;

export type TriviaPhase = 'question' | 'reveal' | 'finished';
export type TriviaOptionIndex = 0 | 1 | 2 | 3;

export interface TriviaPlayer {
  playerId: string;
  nickname: string;
  avatarConfig: string;
  isBot: boolean;
  botDifficulty?: BotDifficulty;
  score: number;
  streak: number;
  prevStreak: number;
  bestStreak: number;
  correctCount: number;
  hasAnswered: boolean;
  lastAnswerIndex: TriviaOptionIndex | null;
  lastAnswerCorrect: boolean | null;
  lastPointsDelta: number;
  answeredAtElapsedMs: number | null;
}

export interface TriviaState {
  seed: number;
  locale: 'id' | 'en';
  categoryFilter: TriviaCategoryFilter;
  phase: TriviaPhase;
  players: TriviaPlayer[];
  questionIds: string[];
  questionIndex: number;
  questionStartedAt: number;
  questionDurationMs: number;
  phaseRemainingMs: number;
  phaseEndsAt: number;
}

export interface TriviaProjectedPlayer {
  playerId: string;
  nickname: string;
  avatarConfig: string;
  isBot: boolean;
  score: number;
  streak: number;
  bestStreak: number;
  correctCount: number;
  hasAnswered: boolean;
  lastAnswerIndex: TriviaOptionIndex | null;
  lastAnswerCorrect: boolean | null;
  lastPointsDelta: number;
  answeredAtElapsedMs: number | null;
}

export interface TriviaPlayerView {
  phase: TriviaPhase;
  locale: 'id' | 'en';
  categoryFilter: TriviaCategoryFilter;
  questionNumber: number;
  totalQuestions: number;
  category: TriviaCategory;
  categoryLabel: string;
  questionText: string;
  options: [string, string, string, string];
  questionStartedAt: number;
  questionElapsedMs: number;
  questionDurationMs: number;
  phaseRemainingMs: number;
  players: TriviaProjectedPlayer[];
  myPlayerId: string | null;
  myAnswerIndex: TriviaOptionIndex | null;
  /** Strictly null during 'question' for ALL players and spectators; revealed in 'reveal'/'finished' */
  correctIndex: TriviaOptionIndex | null;
  /** Strictly populated ONLY when projecting for a bot player during 'question' (never humans/spectators) */
  botHintCorrectIndex?: TriviaOptionIndex;
  outcome: GameOutcome | null;
}

export type TriviaAction = { type: 'ANSWER'; optionIndex: TriviaOptionIndex };

function parseCategoryFilter(raw: unknown): TriviaCategoryFilter {
  if (
    raw === 'indonesia' ||
    raw === 'science' ||
    raw === 'pop' ||
    raw === 'sports' ||
    raw === 'tech'
  ) {
    return raw;
  }
  return 'all';
}

function isValidOptionIndex(value: unknown): value is TriviaOptionIndex {
  return value === 0 || value === 1 || value === 2 || value === 3;
}

export function calculateTriviaScore(remainingMs: number, nextStreak: number): number {
  const clampedRemaining = Math.max(0, Math.min(TRIVIA_QUESTION_DURATION_MS, remainingMs));
  const speedBonus = Math.round((clampedRemaining / TRIVIA_QUESTION_DURATION_MS) * 100);
  const streakBonus = Math.min(Math.max(0, nextStreak - 1), 4) * 25;
  return 100 + speedBonus + streakBonus;
}

function computeOutcome(state: TriviaState): GameOutcome | null {
  if (state.phase !== 'finished') return null;
  const sorted = [...state.players].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.correctCount !== a.correctCount) return b.correctCount - a.correctCount;
    if (b.bestStreak !== a.bestStreak) return b.bestStreak - a.bestStreak;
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
      totalQuestions: state.questionIds.length,
      category: state.categoryFilter,
    },
  };
}

export function createTriviaArenaDefinition(
  botFn: (
    view: TriviaPlayerView,
    botId: string,
    difficulty: BotDifficulty,
    rng: () => number,
    nowMs: number,
  ) => TriviaAction | null,
): GameDefinition<TriviaState, TriviaPlayerView, TriviaAction> {
  return {
    id: 'trivia-arena',
    profile: 'realtime-tick',
    tickRateHz: 4,
    minPlayers: 1,
    maxPlayers: 8,
    publicMaxPlayers: 8,
    rankedEnabled: false,
    overflowPolicy: 'spectate-rotate',

    createInitialState(players: PlayerSlot[], config: GameConfig, nowMs: number): TriviaState {
      const categoryFilter = parseCategoryFilter(config.houseRules?.category);
      const pool = getQuestionsByCategory(categoryFilter);
      const rng = createMulberry32(config.seed >>> 0);
      const selected = shuffleDeterministic(pool, rng).slice(0, TRIVIA_QUESTION_COUNT);

      return {
        seed: config.seed,
        locale: config.locale,
        categoryFilter,
        phase: 'question',
        players: players.map((p) => ({
          playerId: p.playerId,
          nickname: p.nickname,
          avatarConfig: p.avatarConfig,
          isBot: p.isBot,
          botDifficulty: p.botDifficulty,
          score: 0,
          streak: 0,
          prevStreak: 0,
          bestStreak: 0,
          correctCount: 0,
          hasAnswered: false,
          lastAnswerIndex: null,
          lastAnswerCorrect: null,
          lastPointsDelta: 0,
          answeredAtElapsedMs: null,
        })),
        questionIds: selected.map((q) => q.id),
        questionIndex: 0,
        questionStartedAt: nowMs,
        questionDurationMs: TRIVIA_QUESTION_DURATION_MS,
        phaseRemainingMs: TRIVIA_QUESTION_DURATION_MS,
        phaseEndsAt: nowMs + TRIVIA_QUESTION_DURATION_MS,
      };
    },

    validateAction(state: TriviaState, playerId: string, action: TriviaAction) {
      if (state.phase !== 'question') {
        return { ok: false as const, reason: 'NOT_QUESTION_PHASE' };
      }
      const actor = state.players.find((p) => p.playerId === playerId);
      if (!actor) {
        return { ok: false as const, reason: 'NOT_IN_MATCH' };
      }
      if (actor.hasAnswered) {
        return { ok: false as const, reason: 'ALREADY_ANSWERED' };
      }
      if (!action || action.type !== 'ANSWER') {
        return { ok: false as const, reason: 'UNKNOWN_ACTION' };
      }
      if (!isValidOptionIndex(action.optionIndex)) {
        return { ok: false as const, reason: 'INVALID_OPTION' };
      }
      return { ok: true as const };
    },

    applyAction(state: TriviaState, playerId: string, action: TriviaAction, nowMs: number): TriviaState {
      const check = this.validateAction(state, playerId, action);
      if (!check.ok) return state;

      const currentId = state.questionIds[state.questionIndex];
      const question = currentId ? findQuestionById(currentId) : undefined;
      if (!question) return state;

      const remainingMs = Math.max(
        0,
        Math.min(
          state.questionDurationMs,
          Math.min(state.phaseRemainingMs, state.phaseEndsAt - nowMs),
        ),
      );
      const elapsedMs = Math.max(0, state.questionDurationMs - remainingMs);
      const isCorrect = action.optionIndex === question.correctIndex;

      const nextPlayers = state.players.map((p) => {
        if (p.playerId !== playerId) return p;
        const nextStreak = isCorrect ? p.streak + 1 : 0;
        const gain = isCorrect ? calculateTriviaScore(remainingMs, nextStreak) : 0;
        return {
          ...p,
          score: p.score + gain,
          prevStreak: p.streak,
          streak: nextStreak,
          bestStreak: Math.max(p.bestStreak, nextStreak),
          correctCount: p.correctCount + (isCorrect ? 1 : 0),
          hasAnswered: true,
          lastAnswerIndex: action.optionIndex,
          lastAnswerCorrect: isCorrect,
          lastPointsDelta: gain,
          answeredAtElapsedMs: elapsedMs,
        };
      });

      const allAnswered = nextPlayers.every((p) => p.hasAnswered);
      if (allAnswered) {
        return {
          ...state,
          players: nextPlayers,
          phase: 'reveal',
          phaseRemainingMs: TRIVIA_REVEAL_DURATION_MS,
          phaseEndsAt: nowMs + TRIVIA_REVEAL_DURATION_MS,
        };
      }

      return {
        ...state,
        players: nextPlayers,
      };
    },

    tick(state: TriviaState, dtMs: number, nowMs: number): TriviaState {
      if (state.phase === 'finished') return state;

      let nextRemaining = Math.max(0, state.phaseEndsAt - nowMs);
      if (dtMs >= state.phaseRemainingMs) nextRemaining = 0;

      if (nextRemaining > 0) {
        if (Math.ceil(nextRemaining / 1000) === Math.ceil(state.phaseRemainingMs / 1000)) {
          return state;
        }
        return { ...state, phaseRemainingMs: nextRemaining };
      }

      if (state.phase === 'question') {
        const nextPlayers = state.players.map((p) => {
          if (p.hasAnswered) return p;
          return {
            ...p,
            prevStreak: p.streak,
            streak: 0,
            lastAnswerIndex: null,
            lastAnswerCorrect: null,
            lastPointsDelta: 0,
            answeredAtElapsedMs: null,
          };
        });
        return {
          ...state,
          players: nextPlayers,
          phase: 'reveal',
          phaseRemainingMs: TRIVIA_REVEAL_DURATION_MS,
          phaseEndsAt: nowMs + TRIVIA_REVEAL_DURATION_MS,
        };
      }

      // reveal -> next question or finished
      const nextIndex = state.questionIndex + 1;
      if (nextIndex >= state.questionIds.length) {
        return {
          ...state,
          phase: 'finished',
          phaseRemainingMs: 0,
          phaseEndsAt: nowMs,
        };
      }

      return {
        ...state,
        phase: 'question',
        questionIndex: nextIndex,
        questionStartedAt: nowMs,
        phaseRemainingMs: TRIVIA_QUESTION_DURATION_MS,
        phaseEndsAt: nowMs + TRIVIA_QUESTION_DURATION_MS,
        players: state.players.map((p) => ({
          ...p,
          prevStreak: p.streak,
          hasAnswered: false,
          lastAnswerIndex: null,
          lastAnswerCorrect: null,
          lastPointsDelta: 0,
          answeredAtElapsedMs: null,
        })),
      };
    },

    projectStateForPlayer(state: TriviaState, playerId: string | null): TriviaPlayerView {
      const owner = playerId ? state.players.find((p) => p.playerId === playerId) : undefined;
      const currentId = state.questionIds[state.questionIndex];
      const question = currentId ? findQuestionById(currentId) : undefined;
      const isQuestionPhase = state.phase === 'question';
      const questionElapsedMs = isQuestionPhase
        ? Math.max(0, state.questionDurationMs - state.phaseRemainingMs)
        : state.questionDurationMs;

      const projectedPlayers: TriviaProjectedPlayer[] = state.players.map((p) => {
        const hideRoundResult = isQuestionPhase && p.hasAnswered;
        return {
          playerId: p.playerId,
          nickname: p.nickname,
          avatarConfig: p.avatarConfig,
          isBot: p.isBot,
          // Keep pre-question score/streak during 'question' so answering never leaks correctness early
          score: hideRoundResult ? p.score - p.lastPointsDelta : p.score,
          streak: hideRoundResult ? p.prevStreak : p.streak,
          bestStreak: p.bestStreak,
          correctCount: hideRoundResult && p.lastAnswerCorrect ? p.correctCount - 1 : p.correctCount,
          hasAnswered: p.hasAnswered,
          lastAnswerIndex: isQuestionPhase
            ? p.playerId === owner?.playerId
              ? p.lastAnswerIndex
              : null
            : p.lastAnswerIndex,
          lastAnswerCorrect: isQuestionPhase ? null : p.lastAnswerCorrect,
          lastPointsDelta: isQuestionPhase ? 0 : p.lastPointsDelta,
          answeredAtElapsedMs: isQuestionPhase ? null : p.answeredAtElapsedMs,
        };
      });

      const category: TriviaCategory = question ? question.category : 'indonesia';
      const options: [string, string, string, string] = question
        ? [...question.options[state.locale]] as [string, string, string, string]
        : ['', '', '', ''];

      const view: TriviaPlayerView = {
        phase: state.phase,
        locale: state.locale,
        categoryFilter: state.categoryFilter,
        questionNumber: Math.min(state.questionIndex + 1, state.questionIds.length),
        totalQuestions: state.questionIds.length,
        category,
        categoryLabel: TRIVIA_CATEGORY_LABELS[category][state.locale],
        questionText: question ? question.question[state.locale] : '',
        options,
        questionStartedAt: state.questionStartedAt,
        questionElapsedMs,
        questionDurationMs: state.questionDurationMs,
        phaseRemainingMs: state.phaseRemainingMs,
        players: projectedPlayers,
        myPlayerId: owner ? owner.playerId : null,
        myAnswerIndex: owner ? owner.lastAnswerIndex : null,
        correctIndex: !isQuestionPhase && question ? question.correctIndex : null,
        outcome: computeOutcome(state),
      };

      // Strict hidden-answer isolation: botHintCorrectIndex is ONLY attached for bots during 'question'
      if (isQuestionPhase && owner?.isBot === true && question) {
        view.botHintCorrectIndex = question.correctIndex;
      }

      return view;
    },

    computeBotAction(
      view: TriviaPlayerView,
      botId: string,
      difficulty: BotDifficulty,
      rng: () => number,
      nowMs: number,
    ): TriviaAction | null {
      return botFn(view, botId, difficulty, rng, nowMs);
    },

    botCadenceMs(difficulty: BotDifficulty, rng: () => number): number {
      if (difficulty === 'easy') return randInt(rng, 1500, 2600);
      if (difficulty === 'medium') return randInt(rng, 950, 1750);
      return randInt(rng, 600, 1200);
    },

    getOutcome(state: TriviaState): GameOutcome | null {
      return computeOutcome(state);
    },
  };
}
