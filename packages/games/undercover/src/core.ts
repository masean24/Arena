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
  WORD_PAIRS,
  findWordPairById,
  normalizeWord,
  type UndercoverWordPair,
} from './word-pairs';

export type UndercoverRole = 'civilian' | 'undercover' | 'mr_white';
export type UndercoverPhase =
  | 'clue'
  | 'voting'
  | 'mr_white_guess'
  | 'round_reveal'
  | 'finished';
export type UndercoverWinnerTeam = 'civilians' | 'undercover' | 'mr_white' | 'tie';

export interface ClueEntry {
  playerId: string;
  nickname: string;
  round: number;
  text: string;
  skipped?: boolean;
}

export interface UndercoverPlayer {
  playerId: string;
  nickname: string;
  avatarConfig: string;
  isBot: boolean;
  botDifficulty?: BotDifficulty;
  role: UndercoverRole;
  alive: boolean;
  eliminatedRound: number | null;
}

export interface UndercoverState {
  seed: number;
  locale: 'id' | 'en';
  phase: UndercoverPhase;
  round: number;
  maxRounds: number;
  wordPairId: string;
  enableMrWhite: boolean;
  players: UndercoverPlayer[];
  /** Ordered playerIds for clue turns in the current round (alive players only). */
  clueOrder: string[];
  clueTurnIndex: number;
  clues: ClueEntry[];
  /** voterId -> targetPlayerId for the current voting phase */
  votes: Record<string, string>;
  roundEliminatedPlayerId: string | null;
  roundWasTie: boolean;
  mrWhitePlayerId: string | null;
  mrWhiteLastGuess: string | null;
  mrWhiteGuessedCorrectly: boolean;
  phaseRemainingMs: number;
  phaseDurationMs: number;
  phaseEndsAt: number;
  winnerTeam: UndercoverWinnerTeam | null;
  winnerPlayerIds: string[];
  lastEvent: string;
  lastEventAt: number;
}

export interface UndercoverPublicPlayer {
  playerId: string;
  nickname: string;
  avatarConfig: string;
  isBot: boolean;
  alive: boolean;
  eliminatedRound: number | null;
  hasSubmittedClue: boolean;
  hasVoted: boolean;
  votesReceived: number;
  /** Strictly null for ALL alive players until phase === 'finished' or they are eliminated. */
  revealedRole: UndercoverRole | null;
  /** Strictly null until phase === 'finished'. */
  revealedWord: string | null;
}

export interface UndercoverPlayerView {
  phase: UndercoverPhase;
  locale: 'id' | 'en';
  round: number;
  maxRounds: number;
  category: string;
  phaseRemainingMs: number;
  phaseDurationMs: number;
  currentTurnPlayerId: string | null;
  players: UndercoverPublicPlayer[];
  clues: ClueEntry[];
  roundEliminatedPlayerId: string | null;
  roundWasTie: boolean;
  mrWhitePlayerId: string | null;
  mrWhiteLastGuess: string | null;
  mrWhiteGuessedCorrectly: boolean;
  winnerTeam: UndercoverWinnerTeam | null;
  winnerPlayerIds: string[];
  /** Strictly null until phase === 'finished'. */
  revealedCivilianWord: string | null;
  /** Strictly null until phase === 'finished'. */
  revealedUndercoverWord: string | null;
  /** Strictly projected: assigned word for Civilian/Undercover (no role label!), null for Mr. White & spectators. */
  mySecretWord: string | null;
  /** Strictly projected: true only for Mr. White, false for Civilian/Undercover & spectators. */
  isMrWhite: boolean;
  myVoteTargetId: string | null;
  myPlayerId: string | null;
  lastEvent: string;
  outcome: GameOutcome | null;
}

export type UndercoverAction =
  | { type: 'SUBMIT_CLUE'; text: string }
  | { type: 'CAST_VOTE'; targetPlayerId: string }
  | { type: 'MR_WHITE_GUESS'; text: string };

export const CLUE_DURATION_MS = 22_000;
export const VOTING_DURATION_MS = 25_000;
export const MR_WHITE_GUESS_DURATION_MS = 18_000;
export const ROUND_REVEAL_DURATION_MS = 3_500;
export const MAX_ROUNDS = 5;
export const MAX_CLUE_LENGTH = 40;
export const MAX_GUESS_LENGTH = 50;

export function sanitizeClueText(text: string): string {
  return text
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_CLUE_LENGTH)
    .trim();
}

export function sanitizeGuessText(text: string): string {
  return text
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_GUESS_LENGTH)
    .trim();
}

function getPair(wordPairId: string): UndercoverWordPair {
  return findWordPairById(wordPairId) ?? WORD_PAIRS[0];
}

function getSecretWordForPlayer(
  player: UndercoverPlayer,
  pair: UndercoverWordPair,
  locale: 'id' | 'en',
): string | null {
  if (player.role === 'civilian') return pair.civilian[locale];
  if (player.role === 'undercover') return pair.undercover[locale];
  return null;
}

function assignRoles(
  playerCount: number,
  enableMrWhite: boolean,
  rng: () => number,
): UndercoverRole[] {
  const undercoverCount = playerCount >= 7 ? 2 : playerCount >= 2 ? 1 : 0;
  const mrWhiteCount = playerCount >= 5 && enableMrWhite ? 1 : 0;
  const civilianCount = Math.max(0, playerCount - undercoverCount - mrWhiteCount);

  const roles: UndercoverRole[] = [];
  for (let i = 0; i < undercoverCount; i += 1) roles.push('undercover');
  for (let i = 0; i < mrWhiteCount; i += 1) roles.push('mr_white');
  for (let i = 0; i < civilianCount; i += 1) roles.push('civilian');
  return shuffleDeterministic(roles, rng);
}

function buildClueOrder(
  players: UndercoverPlayer[],
  round: number,
  seed: number,
): string[] {
  const alive = players.filter((p) => p.alive);
  if (alive.length === 0) return [];
  const offset = (Math.abs(seed) + round - 1) % alive.length;
  const rotated = [...alive.slice(offset), ...alive.slice(0, offset)];

  // Classic Undercover courtesy: avoid making Mr. White speak first on Round 1
  if (round === 1 && rotated[0]?.role === 'mr_white' && rotated.length > 1) {
    const swapIdx = rotated.findIndex((p, idx) => idx > 0 && p.role !== 'mr_white');
    if (swapIdx > 0) {
      const tmp = rotated[0];
      rotated[0] = rotated[swapIdx];
      rotated[swapIdx] = tmp;
    }
  }
  return rotated.map((p) => p.playerId);
}

function evaluateWinCondition(state: UndercoverState): {
  team: UndercoverWinnerTeam;
  winnerIds: string[];
} | null {
  const alive = state.players.filter((p) => p.alive);
  const aliveCivilians = alive.filter((p) => p.role === 'civilian');
  const aliveUndercover = alive.filter((p) => p.role === 'undercover');
  const aliveMrWhite = alive.filter((p) => p.role === 'mr_white');

  // Civilians win when all Undercover and Mr. White players are eliminated
  if (aliveUndercover.length === 0 && aliveMrWhite.length === 0) {
    return {
      team: 'civilians',
      winnerIds: state.players.filter((p) => p.role === 'civilian').map((p) => p.playerId),
    };
  }

  // Undercover wins when aliveUndercover >= aliveCivilians or final 2 with Undercover alive
  if (
    aliveUndercover.length > 0 &&
    (aliveUndercover.length >= aliveCivilians.length || alive.length <= 2)
  ) {
    const winners = state.players
      .filter(
        (p) =>
          p.role === 'undercover' ||
          (p.role === 'mr_white' && p.alive && aliveCivilians.length === 0),
      )
      .map((p) => p.playerId);
    return { team: 'undercover', winnerIds: winners };
  }

  // Mr. White wins by surviving to final 2 (with no Undercover left)
  if (alive.length <= 2 && aliveMrWhite.length > 0) {
    return {
      team: 'mr_white',
      winnerIds: aliveMrWhite.map((p) => p.playerId),
    };
  }

  // Max rounds reached without elimination victory -> surviving impostors win
  if (state.round >= state.maxRounds) {
    const survivingImpostors = alive
      .filter((p) => p.role === 'undercover' || p.role === 'mr_white')
      .map((p) => p.playerId);
    if (aliveUndercover.length > 0) {
      return { team: 'undercover', winnerIds: survivingImpostors };
    }
    if (aliveMrWhite.length > 0) {
      return { team: 'mr_white', winnerIds: survivingImpostors };
    }
  }

  return null;
}

function finishGame(
  state: UndercoverState,
  team: UndercoverWinnerTeam,
  winnerIds: string[],
  eventMsg: string,
  nowMs: number,
  extra?: Partial<UndercoverState>,
): UndercoverState {
  return {
    ...state,
    ...extra,
    phase: 'finished',
    mrWhitePlayerId: null,
    winnerTeam: team,
    winnerPlayerIds: winnerIds,
    phaseRemainingMs: 0,
    phaseDurationMs: 0,
    phaseEndsAt: nowMs,
    lastEvent: eventMsg,
    lastEventAt: nowMs,
  };
}

function formatTeamWinEvent(team: UndercoverWinnerTeam, locale: 'id' | 'en'): string {
  const isEn = locale === 'en';
  if (team === 'civilians') {
    return isEn ? 'Civilians caught all impostors!' : 'Warga berhasil menangkap semua penyamar!';
  }
  if (team === 'undercover') {
    return isEn ? 'Undercover agents outsmarted everyone!' : 'Undercover berhasil mengelabui semua pemain!';
  }
  if (team === 'mr_white') {
    return isEn ? 'Mr. White stole the victory!' : 'Mr. White berhasil mencuri kemenangan!';
  }
  return isEn ? 'Match ended in a tie!' : 'Pertandingan berakhir seri!';
}

function computeOutcome(state: UndercoverState): GameOutcome | null {
  if (state.phase !== 'finished' || !state.winnerTeam) return null;
  const winnerSet = new Set(state.winnerPlayerIds);

  const scored = state.players.map((p) => {
    const isWinner = winnerSet.has(p.playerId);
    let score = 0;
    if (isWinner) {
      score = p.role === 'mr_white' && state.mrWhiteGuessedCorrectly ? 120 : 100;
      if (p.alive) score += 10;
    } else if (p.alive) {
      score = 25;
    } else {
      score = Math.min(20, (p.eliminatedRound ?? 1) * 5);
    }
    return { player: p, isWinner, score };
  });

  scored.sort((a, b) => {
    if (a.isWinner !== b.isWinner) return a.isWinner ? -1 : 1;
    if (b.score !== a.score) return b.score - a.score;
    if (a.player.alive !== b.player.alive) return a.player.alive ? -1 : 1;
    return a.player.nickname.localeCompare(b.player.nickname);
  });

  const pair = getPair(state.wordPairId);
  return {
    rankings: scored.map((entry, idx) => ({
      playerId: entry.player.playerId,
      nickname: entry.player.nickname,
      rank: idx + 1,
      score: entry.score,
      isBot: entry.player.isBot,
    })),
    matchSummary: {
      winnerTeam: state.winnerTeam,
      winnerPlayerIds: state.winnerPlayerIds,
      roundsPlayed: state.round,
      category: pair.category[state.locale],
      civilianWord: pair.civilian[state.locale],
      undercoverWord: pair.undercover[state.locale],
      mrWhiteGuessedCorrectly: state.mrWhiteGuessedCorrectly,
    },
  };
}

function resolveVoting(state: UndercoverState, nowMs: number): UndercoverState {
  const isEn = state.locale === 'en';
  const aliveIds = new Set(state.players.filter((p) => p.alive).map((p) => p.playerId));
  const counts = new Map<string, number>();
  for (const [voterId, targetId] of Object.entries(state.votes)) {
    if (aliveIds.has(voterId) && aliveIds.has(targetId) && voterId !== targetId) {
      counts.set(targetId, (counts.get(targetId) ?? 0) + 1);
    }
  }

  let maxVotes = 0;
  let leaders: string[] = [];
  for (const [targetId, count] of counts.entries()) {
    if (count > maxVotes) {
      maxVotes = count;
      leaders = [targetId];
    } else if (count === maxVotes && count > 0) {
      leaders.push(targetId);
    }
  }

  // Exact tie or zero votes -> no elimination this round
  if (maxVotes === 0 || leaders.length !== 1) {
    return {
      ...state,
      phase: 'round_reveal',
      roundEliminatedPlayerId: null,
      roundWasTie: true,
      mrWhitePlayerId: null,
      phaseRemainingMs: ROUND_REVEAL_DURATION_MS,
      phaseDurationMs: ROUND_REVEAL_DURATION_MS,
      phaseEndsAt: nowMs + ROUND_REVEAL_DURATION_MS,
      lastEvent: isEn
        ? 'Vote tied! No one was eliminated this round.'
        : 'Hasil voting seri! Tidak ada yang tereliminasi ronde ini.',
      lastEventAt: nowMs,
    };
  }

  const eliminatedId = leaders[0];
  const players = state.players.map((p) =>
    p.playerId === eliminatedId
      ? { ...p, alive: false, eliminatedRound: state.round }
      : p,
  );
  const eliminated = players.find((p) => p.playerId === eliminatedId)!;

  // Eliminated player is Mr. White -> dramatic last-chance word guess!
  if (eliminated.role === 'mr_white') {
    return {
      ...state,
      players,
      phase: 'mr_white_guess',
      roundEliminatedPlayerId: eliminated.playerId,
      roundWasTie: false,
      mrWhitePlayerId: eliminated.playerId,
      mrWhiteLastGuess: null,
      mrWhiteGuessedCorrectly: false,
      phaseRemainingMs: MR_WHITE_GUESS_DURATION_MS,
      phaseDurationMs: MR_WHITE_GUESS_DURATION_MS,
      phaseEndsAt: nowMs + MR_WHITE_GUESS_DURATION_MS,
      lastEvent: isEn
        ? `${eliminated.nickname} was Mr. White! One last chance to guess the word.`
        : `${eliminated.nickname} adalah Mr. White! Satu kesempatan terakhir menebak kata.`,
      lastEventAt: nowMs,
    };
  }

  const roleLabel =
    eliminated.role === 'undercover'
      ? 'Undercover'
      : isEn
        ? 'Civilian'
        : 'Warga';

  return {
    ...state,
    players,
    phase: 'round_reveal',
    roundEliminatedPlayerId: eliminated.playerId,
    roundWasTie: false,
    mrWhitePlayerId: null,
    phaseRemainingMs: ROUND_REVEAL_DURATION_MS,
    phaseDurationMs: ROUND_REVEAL_DURATION_MS,
    phaseEndsAt: nowMs + ROUND_REVEAL_DURATION_MS,
    lastEvent: isEn
      ? `${eliminated.nickname} was eliminated (${roleLabel}).`
      : `${eliminated.nickname} tereliminasi (${roleLabel}).`,
    lastEventAt: nowMs,
  };
}

function advanceClueTurn(
  state: UndercoverState,
  clues: ClueEntry[],
  eventMsg: string,
  nowMs: number,
): UndercoverState {
  const isEn = state.locale === 'en';
  const nextTurnIdx = state.clueTurnIndex + 1;
  if (nextTurnIdx >= state.clueOrder.length) {
    return {
      ...state,
      clues,
      phase: 'voting',
      votes: {},
      clueTurnIndex: 0,
      phaseRemainingMs: VOTING_DURATION_MS,
      phaseDurationMs: VOTING_DURATION_MS,
      phaseEndsAt: nowMs + VOTING_DURATION_MS,
      lastEvent: isEn
        ? 'All clues are in! Vote out the suspect.'
        : 'Semua petunjuk terkumpul! Waktunya voting tersangka.',
      lastEventAt: nowMs,
    };
  }

  return {
    ...state,
    clues,
    clueTurnIndex: nextTurnIdx,
    phaseRemainingMs: CLUE_DURATION_MS,
    phaseDurationMs: CLUE_DURATION_MS,
    phaseEndsAt: nowMs + CLUE_DURATION_MS,
    lastEvent: eventMsg,
    lastEventAt: nowMs,
  };
}

export function createUndercoverDefinition(
  botFn: (
    view: UndercoverPlayerView,
    botId: string,
    difficulty: BotDifficulty,
    rng: () => number,
  ) => UndercoverAction | null,
): GameDefinition<UndercoverState, UndercoverPlayerView, UndercoverAction> {
  return {
    id: 'undercover',
    profile: 'turn-based',
    tickRateHz: 2,
    minPlayers: 3,
    maxPlayers: 8,
    publicMaxPlayers: 8,
    rankedEnabled: false,
    overflowPolicy: 'spectate-rotate',

    createInitialState(players: PlayerSlot[], config: GameConfig, nowMs: number): UndercoverState {
      const rng = createMulberry32(config.seed);
      const enableMrWhite = config.houseRules?.enableMrWhite !== false;
      const roles = assignRoles(players.length, enableMrWhite, rng);
      const wordPair = WORD_PAIRS[randInt(rng, 0, WORD_PAIRS.length - 1)];

      const undercoverPlayers: UndercoverPlayer[] = players.map((p, idx) => ({
        playerId: p.playerId,
        nickname: p.nickname,
        avatarConfig: p.avatarConfig,
        isBot: p.isBot,
        botDifficulty: p.botDifficulty,
        role: roles[idx] ?? 'civilian',
        alive: true,
        eliminatedRound: null,
      }));

      const clueOrder = buildClueOrder(undercoverPlayers, 1, config.seed);
      const firstPlayer = undercoverPlayers.find((p) => p.playerId === clueOrder[0]);
      const isEn = config.locale === 'en';

      return {
        seed: config.seed,
        locale: config.locale,
        phase: 'clue',
        round: 1,
        maxRounds: MAX_ROUNDS,
        wordPairId: wordPair.id,
        enableMrWhite,
        players: undercoverPlayers,
        clueOrder,
        clueTurnIndex: 0,
        clues: [],
        votes: {},
        roundEliminatedPlayerId: null,
        roundWasTie: false,
        mrWhitePlayerId: null,
        mrWhiteLastGuess: null,
        mrWhiteGuessedCorrectly: false,
        phaseRemainingMs: CLUE_DURATION_MS,
        phaseDurationMs: CLUE_DURATION_MS,
        phaseEndsAt: nowMs + CLUE_DURATION_MS,
        winnerTeam: null,
        winnerPlayerIds: [],
        lastEvent: isEn
          ? `Round 1 started! ${firstPlayer?.nickname ?? ''} gives the first clue.`
          : `Ronde 1 dimulai! ${firstPlayer?.nickname ?? ''} memberi petunjuk pertama.`,
        lastEventAt: nowMs,
      };
    },

    validateAction(state: UndercoverState, playerId: string, action: UndercoverAction) {
      if (state.phase === 'finished') return { ok: false as const, reason: 'GAME_FINISHED' };
      const actor = state.players.find((p) => p.playerId === playerId);
      if (!actor) return { ok: false as const, reason: 'NOT_IN_MATCH' };

      if (action.type === 'SUBMIT_CLUE') {
        if (state.phase !== 'clue') return { ok: false as const, reason: 'WRONG_PHASE' };
        if (!actor.alive) return { ok: false as const, reason: 'PLAYER_ELIMINATED' };
        const expectedId = state.clueOrder[state.clueTurnIndex];
        if (expectedId !== playerId) return { ok: false as const, reason: 'NOT_YOUR_TURN' };
        if (typeof action.text !== 'string' || sanitizeClueText(action.text).length === 0) {
          return { ok: false as const, reason: 'EMPTY_CLUE' };
        }
        return { ok: true as const };
      }

      if (action.type === 'CAST_VOTE') {
        if (state.phase !== 'voting') return { ok: false as const, reason: 'WRONG_PHASE' };
        if (!actor.alive) return { ok: false as const, reason: 'PLAYER_ELIMINATED' };
        if (state.votes[playerId]) return { ok: false as const, reason: 'ALREADY_VOTED' };
        if (action.targetPlayerId === playerId) return { ok: false as const, reason: 'CANNOT_VOTE_SELF' };
        const target = state.players.find((p) => p.playerId === action.targetPlayerId);
        if (!target || !target.alive) return { ok: false as const, reason: 'INVALID_TARGET' };
        return { ok: true as const };
      }

      if (action.type === 'MR_WHITE_GUESS') {
        if (state.phase !== 'mr_white_guess') return { ok: false as const, reason: 'WRONG_PHASE' };
        if (state.mrWhitePlayerId !== playerId) return { ok: false as const, reason: 'NOT_MR_WHITE' };
        if (typeof action.text !== 'string' || sanitizeGuessText(action.text).length === 0) {
          return { ok: false as const, reason: 'EMPTY_GUESS' };
        }
        return { ok: true as const };
      }

      return { ok: false as const, reason: 'UNKNOWN_ACTION' };
    },

    applyAction(
      state: UndercoverState,
      playerId: string,
      action: UndercoverAction,
      nowMs: number,
    ): UndercoverState {
      const check = this.validateAction(state, playerId, action);
      if (!check.ok) return state;

      const isEn = state.locale === 'en';
      const actor = state.players.find((p) => p.playerId === playerId)!;

      if (action.type === 'SUBMIT_CLUE') {
        const clean = sanitizeClueText(action.text);
        const clues: ClueEntry[] = [
          ...state.clues,
          { playerId, nickname: actor.nickname, round: state.round, text: clean },
        ];
        return advanceClueTurn(
          state,
          clues,
          isEn
            ? `${actor.nickname} dropped a clue.`
            : `${actor.nickname} memberikan petunjuk.`,
          nowMs,
        );
      }

      if (action.type === 'CAST_VOTE') {
        const target = state.players.find((p) => p.playerId === action.targetPlayerId)!;
        const votes = { ...state.votes, [playerId]: target.playerId };
        const updated: UndercoverState = {
          ...state,
          votes,
          lastEvent: isEn
            ? `${actor.nickname} voted.`
            : `${actor.nickname} sudah memilih.`,
          lastEventAt: nowMs,
        };

        const aliveCount = state.players.filter((p) => p.alive).length;
        const voteCount = Object.keys(votes).length;
        if (voteCount >= aliveCount) {
          return resolveVoting(updated, nowMs);
        }
        return updated;
      }

      // MR_WHITE_GUESS
      const pair = getPair(state.wordPairId);
      const cleanGuess = sanitizeGuessText(action.text);
      const civilianWord = pair.civilian[state.locale];
      const matched = normalizeWord(cleanGuess) === normalizeWord(civilianWord);

      if (matched) {
        return finishGame(
          state,
          'mr_white',
          [actor.playerId],
          isEn
            ? `${actor.nickname} (Mr. White) guessed the word correctly and stole the win!`
            : `${actor.nickname} (Mr. White) menebak kata dengan tepat dan mencuri kemenangan!`,
          nowMs,
          {
            mrWhiteLastGuess: cleanGuess,
            mrWhiteGuessedCorrectly: true,
          },
        );
      }

      return {
        ...state,
        phase: 'round_reveal',
        mrWhitePlayerId: null,
        mrWhiteLastGuess: cleanGuess,
        mrWhiteGuessedCorrectly: false,
        phaseRemainingMs: ROUND_REVEAL_DURATION_MS,
        phaseDurationMs: ROUND_REVEAL_DURATION_MS,
        phaseEndsAt: nowMs + ROUND_REVEAL_DURATION_MS,
        lastEvent: isEn
          ? `${actor.nickname} guessed "${cleanGuess}" — wrong!`
          : `${actor.nickname} menebak "${cleanGuess}" — salah!`,
        lastEventAt: nowMs,
      };
    },

    tick(state: UndercoverState, dtMs: number, nowMs: number): UndercoverState {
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
        const currentId = state.clueOrder[state.clueTurnIndex];
        const current = state.players.find((p) => p.playerId === currentId);
        if (!current) {
          return resolveVoting(state, nowMs);
        }
        const clues: ClueEntry[] = [
          ...state.clues,
          {
            playerId: current.playerId,
            nickname: current.nickname,
            round: state.round,
            text: '...',
            skipped: true,
          },
        ];
        return advanceClueTurn(
          state,
          clues,
          isEn
            ? `${current.nickname} ran out of time and skipped.`
            : `${current.nickname} kehabisan waktu dan dilewati.`,
          nowMs,
        );
      }

      if (state.phase === 'voting') {
        return resolveVoting(state, nowMs);
      }

      if (state.phase === 'mr_white_guess') {
        const mrWhite = state.players.find((p) => p.playerId === state.mrWhitePlayerId);
        return {
          ...state,
          phase: 'round_reveal',
          mrWhitePlayerId: null,
          mrWhiteLastGuess: null,
          mrWhiteGuessedCorrectly: false,
          phaseRemainingMs: ROUND_REVEAL_DURATION_MS,
          phaseDurationMs: ROUND_REVEAL_DURATION_MS,
          phaseEndsAt: nowMs + ROUND_REVEAL_DURATION_MS,
          lastEvent: isEn
            ? `${mrWhite?.nickname ?? 'Mr. White'} ran out of time to guess.`
            : `${mrWhite?.nickname ?? 'Mr. White'} kehabisan waktu menebak.`,
          lastEventAt: nowMs,
        };
      }

      // round_reveal -> check win condition or advance to next round
      const win = evaluateWinCondition(state);
      if (win) {
        return finishGame(
          state,
          win.team,
          win.winnerIds,
          formatTeamWinEvent(win.team, state.locale),
          nowMs,
        );
      }

      const nextRound = state.round + 1;
      const clueOrder = buildClueOrder(state.players, nextRound, state.seed);
      const firstPlayer = state.players.find((p) => p.playerId === clueOrder[0]);
      return {
        ...state,
        phase: 'clue',
        round: nextRound,
        clueOrder,
        clueTurnIndex: 0,
        votes: {},
        roundEliminatedPlayerId: null,
        roundWasTie: false,
        mrWhitePlayerId: null,
        mrWhiteLastGuess: null,
        mrWhiteGuessedCorrectly: false,
        phaseRemainingMs: CLUE_DURATION_MS,
        phaseDurationMs: CLUE_DURATION_MS,
        phaseEndsAt: nowMs + CLUE_DURATION_MS,
        lastEvent: isEn
          ? `Round ${nextRound}! ${firstPlayer?.nickname ?? ''} speaks first.`
          : `Ronde ${nextRound}! ${firstPlayer?.nickname ?? ''} mulai lebih dulu.`,
        lastEventAt: nowMs,
      };
    },

    projectStateForPlayer(state: UndercoverState, playerId: string | null): UndercoverPlayerView {
      const owner = playerId ? state.players.find((p) => p.playerId === playerId) : undefined;
      const pair = getPair(state.wordPairId);
      const isFinished = state.phase === 'finished';

      const voteCounts = new Map<string, number>();
      if (state.phase === 'voting' || state.phase === 'mr_white_guess' || state.phase === 'round_reveal') {
        for (const targetId of Object.values(state.votes)) {
          voteCounts.set(targetId, (voteCounts.get(targetId) ?? 0) + 1);
        }
      }

      const roundClueSet = new Set(
        state.clues.filter((c) => c.round === state.round).map((c) => c.playerId),
      );

      const isMrWhite = Boolean(owner && owner.role === 'mr_white');
      const mySecretWord =
        owner && owner.role !== 'mr_white'
          ? getSecretWordForPlayer(owner, pair, state.locale)
          : null;

      return {
        phase: state.phase,
        locale: state.locale,
        round: state.round,
        maxRounds: state.maxRounds,
        category: pair.category[state.locale],
        phaseRemainingMs: state.phaseRemainingMs,
        phaseDurationMs: state.phaseDurationMs,
        currentTurnPlayerId:
          state.phase === 'clue' ? (state.clueOrder[state.clueTurnIndex] ?? null) : null,
        players: state.players.map((p) => ({
          playerId: p.playerId,
          nickname: p.nickname,
          avatarConfig: p.avatarConfig,
          isBot: p.isBot,
          alive: p.alive,
          eliminatedRound: p.eliminatedRound,
          hasSubmittedClue: roundClueSet.has(p.playerId),
          hasVoted: Boolean(state.votes[p.playerId]),
          votesReceived: voteCounts.get(p.playerId) ?? 0,
          revealedRole: isFinished || !p.alive ? p.role : null,
          revealedWord: isFinished ? getSecretWordForPlayer(p, pair, state.locale) : null,
        })),
        clues: state.clues.map((c) => ({ ...c })),
        roundEliminatedPlayerId: state.roundEliminatedPlayerId,
        roundWasTie: state.roundWasTie,
        mrWhitePlayerId: state.phase === 'mr_white_guess' ? state.mrWhitePlayerId : null,
        mrWhiteLastGuess: state.mrWhiteLastGuess,
        mrWhiteGuessedCorrectly: state.mrWhiteGuessedCorrectly,
        winnerTeam: state.winnerTeam,
        winnerPlayerIds: [...state.winnerPlayerIds],
        revealedCivilianWord: isFinished ? pair.civilian[state.locale] : null,
        revealedUndercoverWord: isFinished ? pair.undercover[state.locale] : null,
        mySecretWord,
        isMrWhite,
        myVoteTargetId: owner ? (state.votes[owner.playerId] ?? null) : null,
        myPlayerId: owner ? owner.playerId : null,
        lastEvent: state.lastEvent,
        outcome: computeOutcome(state),
      };
    },

    computeBotAction(
      view: UndercoverPlayerView,
      botId: string,
      difficulty: BotDifficulty,
      rng: () => number,
    ): UndercoverAction | null {
      return botFn(view, botId, difficulty, rng);
    },

    botCadenceMs(difficulty: BotDifficulty, rng: () => number): number {
      if (difficulty === 'easy') return randInt(rng, 1600, 2600);
      if (difficulty === 'medium') return randInt(rng, 1000, 1800);
      return randInt(rng, 700, 1300);
    },

    getOutcome(state: UndercoverState): GameOutcome | null {
      return computeOutcome(state);
    },
  };
}
