import {
  createMulberry32,
  shuffleDeterministic,
  type BotDifficulty,
  type GameConfig,
  type GameDefinition,
  type GameOutcome,
  type PlayerSlot,
} from '@arenaverse/game-sdk';
import {
  CODENAMES_WORDS,
  isSingleAlphabeticWord,
  normalizeCodenamesWord,
} from './words';

export type CodenamesTeam = 'red' | 'blue';
export type CodenamesRole = 'spymaster' | 'operative';
export type CardRole = 'red' | 'blue' | 'neutral' | 'assassin';
export type VisibleCardRole = CardRole | 'hidden';
export type CodenamesPhase = 'clue' | 'guess' | 'finished';
export type CodenamesWinReason = 'all_cards' | 'assassin';

export const BOARD_SIZE = 25;
export const RED_CARD_COUNT = 9;
export const BLUE_CARD_COUNT = 8;
export const NEUTRAL_CARD_COUNT = 7;
export const ASSASSIN_CARD_COUNT = 1;

export const CLUE_DURATION_MS = 35_000;
export const GUESS_DURATION_MS = 40_000;

export interface CodenamesPlayer {
  playerId: string;
  nickname: string;
  avatarConfig: string;
  isBot: boolean;
  botDifficulty?: BotDifficulty;
  seatIndex: number;
  team: CodenamesTeam;
  role: CodenamesRole;
}

export interface CodenamesCard {
  index: number;
  wordId: string;
  word: string;
  role: CardRole;
  revealed: boolean;
  revealedByTeam: CodenamesTeam | null;
  revealedByPlayerId: string | null;
  revealedAtTurn: number | null;
}

export interface CodenamesClueEntry {
  word: string;
  count: number;
  team: CodenamesTeam;
  givenByPlayerId: string;
  givenByNickname: string;
  turn: number;
}

export interface CodenamesGuessEntry {
  index: number;
  word: string;
  role: CardRole;
  team: CodenamesTeam;
  guessedByPlayerId: string;
  guessedByNickname: string;
  turn: number;
}

export interface CodenamesState {
  seed: number;
  locale: 'id' | 'en';
  phase: CodenamesPhase;
  activeTeam: CodenamesTeam;
  turnNumber: number;
  redRemaining: number;
  blueRemaining: number;
  cards: CodenamesCard[];
  players: CodenamesPlayer[];
  activeClue: CodenamesClueEntry | null;
  guessesRemaining: number;
  guessesUsedThisTurn: number;
  clueHistory: CodenamesClueEntry[];
  guessHistory: CodenamesGuessEntry[];
  phaseRemainingMs: number;
  phaseDurationMs: number;
  phaseEndsAt: number;
  winnerTeam: CodenamesTeam | null;
  winReason: CodenamesWinReason | null;
  lastEvent: string;
  lastEventAt: number;
}

export interface CodenamesPublicPlayer {
  playerId: string;
  nickname: string;
  avatarConfig: string;
  isBot: boolean;
  seatIndex: number;
  team: CodenamesTeam;
  role: CodenamesRole;
}

export interface CodenamesProjectedCard {
  index: number;
  word: string;
  revealed: boolean;
  /** Strictly 'hidden' for unrevealed cards when viewed by Operatives or Spectators. */
  role: VisibleCardRole;
  revealedByTeam: CodenamesTeam | null;
}

export interface CodenamesPlayerView {
  phase: CodenamesPhase;
  locale: 'id' | 'en';
  activeTeam: CodenamesTeam;
  turnNumber: number;
  redRemaining: number;
  blueRemaining: number;
  cards: CodenamesProjectedCard[];
  players: CodenamesPublicPlayer[];
  activeClue: CodenamesClueEntry | null;
  guessesRemaining: number;
  guessesUsedThisTurn: number;
  clueHistory: CodenamesClueEntry[];
  guessHistory: CodenamesGuessEntry[];
  phaseRemainingMs: number;
  phaseDurationMs: number;
  winnerTeam: CodenamesTeam | null;
  winReason: CodenamesWinReason | null;
  myPlayerId: string | null;
  myTeam: CodenamesTeam | null;
  myRole: CodenamesRole | null;
  lastEvent: string;
  outcome: GameOutcome | null;
}

export type CodenamesAction =
  | { type: 'GIVE_CLUE'; word: string; count: number }
  | { type: 'GUESS_CARD'; index: number }
  | { type: 'END_TURN' };

export type CodenamesBotActionFn = (
  view: CodenamesPlayerView,
  botId: string,
  difficulty: BotDifficulty,
  rng: () => number,
  nowMs: number,
) => CodenamesAction | null;

export function getOtherTeam(team: CodenamesTeam): CodenamesTeam {
  return team === 'red' ? 'blue' : 'red';
}

function assignTeamAndRole(
  seatIndex: number,
  config: GameConfig,
): { team: CodenamesTeam; role: CodenamesRole } {
  const isSolo = config.mode === 'solo';
  const humanRole = config.houseRules?.humanRole === 'spymaster' ? 'spymaster' : 'operative';

  if (isSolo && humanRole === 'operative') {
    if (seatIndex === 0) return { team: 'red', role: 'operative' };
    if (seatIndex === 1) return { team: 'red', role: 'spymaster' };
    if (seatIndex === 2) return { team: 'blue', role: 'spymaster' };
    if (seatIndex === 3) return { team: 'blue', role: 'operative' };
    return {
      team: seatIndex % 2 === 0 ? 'red' : 'blue',
      role: 'operative',
    };
  }

  // Multiplayer (and Solo with humanRole === 'spymaster')
  if (seatIndex === 0) return { team: 'red', role: 'spymaster' };
  if (seatIndex === 1) return { team: 'blue', role: 'spymaster' };
  return {
    team: seatIndex % 2 === 0 ? 'red' : 'blue',
    role: 'operative',
  };
}

function buildInitialDeck(seed: number, locale: 'id' | 'en'): CodenamesCard[] {
  const rng = createMulberry32(seed);
  const selectedWords = shuffleDeterministic(CODENAMES_WORDS, rng).slice(0, BOARD_SIZE);

  const rolesPool: CardRole[] = [
    ...Array.from({ length: RED_CARD_COUNT }, (): CardRole => 'red'),
    ...Array.from({ length: BLUE_CARD_COUNT }, (): CardRole => 'blue'),
    ...Array.from({ length: NEUTRAL_CARD_COUNT }, (): CardRole => 'neutral'),
    ...Array.from({ length: ASSASSIN_CARD_COUNT }, (): CardRole => 'assassin'),
  ];
  const shuffledRoles = shuffleDeterministic(rolesPool, rng);

  return selectedWords.map((entry, index) => ({
    index,
    wordId: entry.id,
    word: entry.word[locale],
    role: shuffledRoles[index],
    revealed: false,
    revealedByTeam: null,
    revealedByPlayerId: null,
    revealedAtTurn: null,
  }));
}

function teamLabel(team: CodenamesTeam, locale: 'id' | 'en'): string {
  if (locale === 'en') return team === 'red' ? 'Red Team' : 'Blue Team';
  return team === 'red' ? 'Tim Merah' : 'Tim Biru';
}

function buildOutcome(state: CodenamesState): GameOutcome | null {
  if (state.phase !== 'finished' || !state.winnerTeam) return null;

  const rankings = state.players
    .map((p) => {
      const won = p.team === state.winnerTeam;
      return {
        playerId: p.playerId,
        nickname: p.nickname,
        rank: won ? 1 : 2,
        score: won ? 100 : 0,
        isBot: p.isBot,
      };
    })
    .sort((a, b) => a.rank - b.rank || a.nickname.localeCompare(b.nickname));

  const assassinCard = state.cards.find((c) => c.role === 'assassin') ?? null;

  return {
    rankings,
    matchSummary: {
      winnerTeam: state.winnerTeam,
      winReason: state.winReason,
      redRemaining: state.redRemaining,
      blueRemaining: state.blueRemaining,
      turns: state.turnNumber,
      assassinWord: assassinCard?.word ?? null,
    },
  };
}

function transitionToNextClue(
  state: CodenamesState,
  nowMs: number,
  eventText: string,
  overrides: Partial<CodenamesState> = {},
): CodenamesState {
  const nextTeam = getOtherTeam(state.activeTeam);
  return {
    ...state,
    ...overrides,
    phase: 'clue',
    activeTeam: nextTeam,
    turnNumber: state.turnNumber + 1,
    activeClue: null,
    guessesRemaining: 0,
    guessesUsedThisTurn: 0,
    phaseRemainingMs: CLUE_DURATION_MS,
    phaseDurationMs: CLUE_DURATION_MS,
    phaseEndsAt: nowMs + CLUE_DURATION_MS,
    lastEvent: eventText,
    lastEventAt: nowMs,
  };
}

function finishGame(
  state: CodenamesState,
  winnerTeam: CodenamesTeam,
  winReason: CodenamesWinReason,
  nowMs: number,
  eventText: string,
  overrides: Partial<CodenamesState> = {},
): CodenamesState {
  return {
    ...state,
    ...overrides,
    phase: 'finished',
    winnerTeam,
    winReason,
    activeClue: null,
    guessesRemaining: 0,
    phaseRemainingMs: 0,
    phaseDurationMs: 0,
    phaseEndsAt: nowMs,
    lastEvent: eventText,
    lastEventAt: nowMs,
  };
}

export function createCodenamesDefinition(
  computeBotActionFn: CodenamesBotActionFn,
): GameDefinition<CodenamesState, CodenamesPlayerView, CodenamesAction> {
  return {
    id: 'codenames',
    profile: 'turn-based',
    tickRateHz: 2,
    minPlayers: 4,
    maxPlayers: 8,
    publicMaxPlayers: 8,
    rankedEnabled: false,
    overflowPolicy: 'spectate-rotate',

    createInitialState(players: PlayerSlot[], config: GameConfig, nowMs: number): CodenamesState {
      const sorted = [...players].sort((a, b) => a.seatIndex - b.seatIndex);
      const assignedPlayers: CodenamesPlayer[] = sorted.map((slot, idx) => {
        const assignment = assignTeamAndRole(idx, config);
        return {
          playerId: slot.playerId,
          nickname: slot.nickname,
          avatarConfig: slot.avatarConfig,
          isBot: slot.isBot,
          botDifficulty: slot.botDifficulty,
          seatIndex: slot.seatIndex,
          team: assignment.team,
          role: assignment.role,
        };
      });

      const cards = buildInitialDeck(config.seed, config.locale);
      const isEn = config.locale === 'en';

      return {
        seed: config.seed,
        locale: config.locale,
        phase: 'clue',
        activeTeam: 'red',
        turnNumber: 1,
        redRemaining: RED_CARD_COUNT,
        blueRemaining: BLUE_CARD_COUNT,
        cards,
        players: assignedPlayers,
        activeClue: null,
        guessesRemaining: 0,
        guessesUsedThisTurn: 0,
        clueHistory: [],
        guessHistory: [],
        phaseRemainingMs: CLUE_DURATION_MS,
        phaseDurationMs: CLUE_DURATION_MS,
        phaseEndsAt: nowMs + CLUE_DURATION_MS,
        winnerTeam: null,
        winReason: null,
        lastEvent: isEn
          ? 'Red Team moves first. Waiting for Spymaster clue.'
          : 'Tim Merah mulai duluan. Menunggu petunjuk Spymaster.',
        lastEventAt: nowMs,
      };
    },

    validateAction(
      state: CodenamesState,
      playerId: string,
      action: CodenamesAction,
    ): { ok: true } | { ok: false; reason: string } {
      if (state.phase === 'finished') {
        return { ok: false, reason: 'Game is already finished' };
      }

      const actor = state.players.find((p) => p.playerId === playerId);
      if (!actor) {
        return { ok: false, reason: 'Player is not in this match' };
      }

      if (actor.team !== state.activeTeam) {
        return { ok: false, reason: 'Not your team turn' };
      }

      if (action.type === 'GIVE_CLUE') {
        if (state.phase !== 'clue') {
          return { ok: false, reason: 'Not in clue phase' };
        }
        if (actor.role !== 'spymaster') {
          return { ok: false, reason: 'Only the active Spymaster can give a clue' };
        }
        if (typeof action.count !== 'number' || !Number.isInteger(action.count) || action.count < 1 || action.count > 9) {
          return { ok: false, reason: 'Clue count must be an integer between 1 and 9' };
        }
        if (typeof action.word !== 'string' || !isSingleAlphabeticWord(action.word)) {
          return { ok: false, reason: 'Clue must be a single clean alphabetic word (2-20 letters)' };
        }

        const normClue = normalizeCodenamesWord(action.word);
        const matchesBoardWord = state.cards.some(
          (card) => !card.revealed && normalizeCodenamesWord(card.word) === normClue,
        );
        if (matchesBoardWord) {
          return { ok: false, reason: 'Clue cannot match an unrevealed word on the board' };
        }

        return { ok: true };
      }

      if (action.type === 'GUESS_CARD') {
        if (state.phase !== 'guess') {
          return { ok: false, reason: 'Not in guess phase' };
        }
        if (actor.role !== 'operative') {
          return { ok: false, reason: 'Only active team Operatives can guess' };
        }
        if (state.guessesRemaining <= 0) {
          return { ok: false, reason: 'No guesses remaining this turn' };
        }
        if (
          typeof action.index !== 'number' ||
          !Number.isInteger(action.index) ||
          action.index < 0 ||
          action.index >= BOARD_SIZE
        ) {
          return { ok: false, reason: 'Card index must be an integer between 0 and 24' };
        }
        if (state.cards[action.index].revealed) {
          return { ok: false, reason: 'Card is already revealed' };
        }

        return { ok: true };
      }

      if (action.type === 'END_TURN') {
        if (state.phase !== 'guess') {
          return { ok: false, reason: 'Can only end turn during guess phase' };
        }
        if (actor.role !== 'operative') {
          return { ok: false, reason: 'Only active team Operatives can end the turn' };
        }
        return { ok: true };
      }

      return { ok: false, reason: 'Unknown action type' };
    },

    applyAction(
      state: CodenamesState,
      playerId: string,
      action: CodenamesAction,
      nowMs: number,
    ): CodenamesState {
      const check = this.validateAction(state, playerId, action);
      if (!check.ok) return state;

      const actor = state.players.find((p) => p.playerId === playerId)!;
      const isEn = state.locale === 'en';
      const otherTeam = getOtherTeam(state.activeTeam);

      if (action.type === 'GIVE_CLUE') {
        const cleanWord = action.word.trim().toUpperCase();
        const clueEntry: CodenamesClueEntry = {
          word: cleanWord,
          count: action.count,
          team: state.activeTeam,
          givenByPlayerId: actor.playerId,
          givenByNickname: actor.nickname,
          turn: state.turnNumber,
        };

        return {
          ...state,
          phase: 'guess',
          activeClue: clueEntry,
          guessesRemaining: action.count + 1,
          guessesUsedThisTurn: 0,
          clueHistory: [...state.clueHistory, clueEntry],
          phaseRemainingMs: GUESS_DURATION_MS,
          phaseDurationMs: GUESS_DURATION_MS,
          phaseEndsAt: nowMs + GUESS_DURATION_MS,
          lastEvent: isEn
            ? `${actor.nickname} gave clue "${cleanWord} · ${action.count}"`
            : `${actor.nickname} memberi petunjuk "${cleanWord} · ${action.count}"`,
          lastEventAt: nowMs,
        };
      }

      if (action.type === 'END_TURN') {
        return transitionToNextClue(
          state,
          nowMs,
          isEn
            ? `${actor.nickname} ended ${teamLabel(state.activeTeam, state.locale)}'s turn.`
            : `${actor.nickname} mengakhiri giliran ${teamLabel(state.activeTeam, state.locale)}.`,
        );
      }

      // GUESS_CARD
      const card = state.cards[action.index];
      const nextCards = state.cards.map((c, idx) =>
        idx === action.index
          ? {
              ...c,
              revealed: true,
              revealedByTeam: state.activeTeam,
              revealedByPlayerId: actor.playerId,
              revealedAtTurn: state.turnNumber,
            }
          : c,
      );

      let redRemaining = state.redRemaining;
      let blueRemaining = state.blueRemaining;
      if (card.role === 'red') redRemaining -= 1;
      if (card.role === 'blue') blueRemaining -= 1;

      const guessesRemaining = Math.max(0, state.guessesRemaining - 1);
      const guessesUsedThisTurn = state.guessesUsedThisTurn + 1;

      const guessEntry: CodenamesGuessEntry = {
        index: card.index,
        word: card.word,
        role: card.role,
        team: state.activeTeam,
        guessedByPlayerId: actor.playerId,
        guessedByNickname: actor.nickname,
        turn: state.turnNumber,
      };
      const nextGuessHistory = [...state.guessHistory, guessEntry];

      const baseUpdate: Partial<CodenamesState> = {
        cards: nextCards,
        redRemaining,
        blueRemaining,
        guessHistory: nextGuessHistory,
      };

      // 1. Assassin -> instant loss
      if (card.role === 'assassin') {
        return finishGame(
          state,
          otherTeam,
          'assassin',
          nowMs,
          isEn
            ? `${actor.nickname} hit the ASSASSIN (${card.word})! ${teamLabel(otherTeam, state.locale)} wins!`
            : `${actor.nickname} mengenai ASSASSIN (${card.word})! ${teamLabel(otherTeam, state.locale)} menang!`,
          baseUpdate,
        );
      }

      // 2. All Red cards found -> Red wins
      if (redRemaining === 0) {
        return finishGame(
          state,
          'red',
          'all_cards',
          nowMs,
          isEn
            ? `${actor.nickname} revealed ${card.word}. Red Team found all agents and wins!`
            : `${actor.nickname} membuka ${card.word}. Tim Merah menemukan semua agen dan menang!`,
          baseUpdate,
        );
      }

      // 3. All Blue cards found -> Blue wins
      if (blueRemaining === 0) {
        return finishGame(
          state,
          'blue',
          'all_cards',
          nowMs,
          isEn
            ? `${actor.nickname} revealed ${card.word}. Blue Team found all agents and wins!`
            : `${actor.nickname} membuka ${card.word}. Tim Biru menemukan semua agen dan menang!`,
          baseUpdate,
        );
      }

      // 4. Correct own-team card
      if (card.role === state.activeTeam) {
        if (guessesRemaining > 0) {
          return {
            ...state,
            ...baseUpdate,
            guessesRemaining,
            guessesUsedThisTurn,
            phaseRemainingMs: GUESS_DURATION_MS,
            phaseDurationMs: GUESS_DURATION_MS,
            phaseEndsAt: nowMs + GUESS_DURATION_MS,
            lastEvent: isEn
              ? `${actor.nickname} found ${card.word}! (${guessesRemaining} guesses left)`
              : `${actor.nickname} menemukan ${card.word}! (${guessesRemaining} tebakan tersisa)`,
            lastEventAt: nowMs,
          };
        }
        return transitionToNextClue(
          state,
          nowMs,
          isEn
            ? `${actor.nickname} found ${card.word}! Out of guesses — turn passes.`
            : `${actor.nickname} menemukan ${card.word}! Tebakan habis — giliran berpindah.`,
          baseUpdate,
        );
      }

      // 5. Opponent card -> ends turn
      if (card.role === otherTeam) {
        return transitionToNextClue(
          state,
          nowMs,
          isEn
            ? `${actor.nickname} uncovered opponent agent ${card.word}! Turn passes.`
            : `${actor.nickname} membuka agen lawan ${card.word}! Giliran berpindah.`,
          baseUpdate,
        );
      }

      // 6. Neutral bystander -> ends turn
      return transitionToNextClue(
        state,
        nowMs,
        isEn
          ? `${actor.nickname} hit neutral bystander ${card.word}. Turn passes.`
          : `${actor.nickname} memilih warga netral ${card.word}. Giliran berpindah.`,
        baseUpdate,
      );
    },

    tick(state: CodenamesState, dtMs: number, nowMs: number): CodenamesState {
      if (state.phase === 'finished') return state;
      let rem = Math.max(0, state.phaseEndsAt - nowMs);
      if (dtMs >= state.phaseRemainingMs) rem = 0;

      if (rem > 0) {
        // 1Hz throttle to avoid unnecessary SQLite/WS traffic
        if (Math.ceil(rem / 1000) === Math.ceil(state.phaseRemainingMs / 1000)) {
          return state;
        }
        return { ...state, phaseRemainingMs: rem };
      }

      const isEn = state.locale === 'en';
      if (state.phase === 'clue') {
        return transitionToNextClue(
          state,
          nowMs,
          isEn
            ? `${teamLabel(state.activeTeam, state.locale)} Spymaster ran out of time.`
            : `Spymaster ${teamLabel(state.activeTeam, state.locale)} kehabisan waktu.`,
        );
      }

      return transitionToNextClue(
        state,
        nowMs,
        isEn
          ? `${teamLabel(state.activeTeam, state.locale)} ran out of guess time.`
          : `Waktu tebak ${teamLabel(state.activeTeam, state.locale)} habis.`,
      );
    },

    projectStateForPlayer(state: CodenamesState, playerId: string | null): CodenamesPlayerView {
      const me = playerId ? state.players.find((p) => p.playerId === playerId) ?? null : null;
      const canSeeKeycard = state.phase === 'finished' || me?.role === 'spymaster';

      const cards: CodenamesProjectedCard[] = state.cards.map((card) => ({
        index: card.index,
        word: card.word,
        revealed: card.revealed,
        role: card.revealed || canSeeKeycard ? card.role : 'hidden',
        revealedByTeam: card.revealedByTeam,
      }));

      const players: CodenamesPublicPlayer[] = state.players.map((p) => ({
        playerId: p.playerId,
        nickname: p.nickname,
        avatarConfig: p.avatarConfig,
        isBot: p.isBot,
        seatIndex: p.seatIndex,
        team: p.team,
        role: p.role,
      }));

      return {
        phase: state.phase,
        locale: state.locale,
        activeTeam: state.activeTeam,
        turnNumber: state.turnNumber,
        redRemaining: state.redRemaining,
        blueRemaining: state.blueRemaining,
        cards,
        players,
        activeClue: state.activeClue,
        guessesRemaining: state.guessesRemaining,
        guessesUsedThisTurn: state.guessesUsedThisTurn,
        clueHistory: state.clueHistory,
        guessHistory: state.guessHistory,
        phaseRemainingMs: state.phaseRemainingMs,
        phaseDurationMs: state.phaseDurationMs,
        winnerTeam: state.winnerTeam,
        winReason: state.winReason,
        myPlayerId: me?.playerId ?? null,
        myTeam: me?.team ?? null,
        myRole: me?.role ?? null,
        lastEvent: state.lastEvent,
        outcome: buildOutcome(state),
      };
    },

    computeBotAction(
      view: CodenamesPlayerView,
      botId: string,
      difficulty: BotDifficulty,
      rng: () => number,
      nowMs: number,
    ): CodenamesAction | null {
      return computeBotActionFn(view, botId, difficulty, rng, nowMs);
    },

    botCadenceMs(difficulty: BotDifficulty, rng: () => number): number {
      const base = difficulty === 'hard' ? 1400 : difficulty === 'medium' ? 1900 : 2400;
      return Math.round(base + rng() * 900);
    },

    getOutcome(state: CodenamesState): GameOutcome | null {
      return buildOutcome(state);
    },
  };
}
