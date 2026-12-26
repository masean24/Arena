import {
  randInt,
  type BotDifficulty,
  type GameConfig,
  type GameDefinition,
  type GameOutcome,
  type PlayerSlot,
} from '@arenaverse/game-sdk';

export type CongklakSeat = 0 | 1;

export const CONGKLAK_PIT_COUNT = 16;
export const CONGKLAK_SMALL_PITS_PER_SIDE = 7;
export const CONGKLAK_INITIAL_SEEDS = 7;
export const CONGKLAK_TOTAL_SEEDS = 98;
export const CONGKLAK_P0_LUMBUNG = 7;
export const CONGKLAK_P1_LUMBUNG = 15;
export const CONGKLAK_TURN_MS = 25_000;
export const MAX_SOW_STEPS = 400;

export interface CongklakPlayerRecord {
  playerId: string;
  nickname: string;
  avatarConfig: string;
  isBot: boolean;
  botDifficulty?: BotDifficulty;
  seatIndex: CongklakSeat;
}

export type CongklakAction = { type: 'SOW'; pitIndex: number };

export interface CongklakLastEvent {
  moveNumber: number;
  actorId: string;
  actorNickname: string;
  actorSeat: CongklakSeat;
  fromPit: number;
  fromBoardPos: number;
  lastLandingPos: number;
  extraTurn: boolean;
  capturedCount: number;
  capturedPit: number | null;
  landingPit: number | null;
  laps: number;
  steps: number;
  swept: boolean;
  hitSafetyCap: boolean;
  visitedPits: number[];
  message: string;
}

export interface CongklakState {
  phase: 'playing' | 'finished';
  locale: 'id' | 'en';
  seed: number;
  players: CongklakPlayerRecord[];
  /**
   * 16-pit counterclockwise ring:
   * - 0..6:  Player 0 (South) small pits, left-to-right from P0 view
   * - 7:     Player 0 lumbung (store)
   * - 8..14: Player 1 (North) small pits, counterclockwise (8 opposite 6, 14 opposite 0)
   * - 15:    Player 1 lumbung (store)
   */
  pits: number[];
  currentTurnIndex: CongklakSeat;
  moveNumber: number;
  totalCaptures: number;
  totalExtraTurns: number;
  maxLaps: number;
  turnRemainingMs: number;
  turnEndsAt: number;
  lastEvent: CongklakLastEvent | null;
}

export interface CongklakPlayerView {
  phase: 'playing' | 'finished';
  locale: 'id' | 'en';
  players: Array<Omit<CongklakPlayerRecord, 'botDifficulty'>>;
  pits: number[];
  currentTurnPlayerId: string;
  currentTurnSeat: CongklakSeat;
  legalPitIndices: number[];
  turnRemainingMs: number;
  turnEndsAt: number;
  myPlayerId: string | null;
  mySeat: CongklakSeat | null;
  moveNumber: number;
  lastEvent: CongklakLastEvent | null;
  outcome: GameOutcome | null;
}

export interface SowSimulationResult {
  pits: number[];
  extraTurn: boolean;
  capturedCount: number;
  capturedPit: number | null;
  landingPit: number | null;
  lastLandingPos: number;
  laps: number;
  steps: number;
  swept: boolean;
  hitSafetyCap: boolean;
  visitedPits: number[];
  p0Score: number;
  p1Score: number;
}

export function ownLumbungIndex(seat: CongklakSeat): number {
  return seat === 0 ? CONGKLAK_P0_LUMBUNG : CONGKLAK_P1_LUMBUNG;
}

export function oppLumbungIndex(seat: CongklakSeat): number {
  return seat === 0 ? CONGKLAK_P1_LUMBUNG : CONGKLAK_P0_LUMBUNG;
}

export function toBoardPitIndex(seat: CongklakSeat, relativePit: number): number {
  return seat === 0 ? relativePit : 8 + relativePit;
}

export function toRelativePitIndex(seat: CongklakSeat, boardPos: number): number {
  return seat === 0 ? boardPos : boardPos - 8;
}

export function isOwnSmallPit(seat: CongklakSeat, boardPos: number): boolean {
  return seat === 0
    ? boardPos >= 0 && boardPos <= 6
    : boardPos >= 8 && boardPos <= 14;
}

export function oppositePitIndex(boardPos: number): number {
  return 14 - boardPos;
}

export function sumSmallPits(pits: readonly number[], seat: CongklakSeat): number {
  const start = seat === 0 ? 0 : 8;
  let sum = 0;
  for (let i = 0; i < CONGKLAK_SMALL_PITS_PER_SIDE; i += 1) {
    sum += pits[start + i] ?? 0;
  }
  return sum;
}

export function totalSeeds(pits: readonly number[]): number {
  let sum = 0;
  for (let i = 0; i < pits.length; i += 1) {
    sum += pits[i] ?? 0;
  }
  return sum;
}

export function getLegalPitIndices(pits: readonly number[], seat: CongklakSeat): number[] {
  const legal: number[] = [];
  for (let rel = 0; rel < CONGKLAK_SMALL_PITS_PER_SIDE; rel += 1) {
    const pos = toBoardPitIndex(seat, rel);
    if ((pits[pos] ?? 0) > 0) {
      legal.push(rel);
    }
  }
  return legal;
}

export function createInitialPits(): number[] {
  const pits = new Array<number>(CONGKLAK_PIT_COUNT).fill(CONGKLAK_INITIAL_SEEDS);
  pits[CONGKLAK_P0_LUMBUNG] = 0;
  pits[CONGKLAK_P1_LUMBUNG] = 0;
  return pits;
}

/**
 * Pure authentic Nusantara multi-lap Dakonan sowing simulation.
 * Strictly conserves total seeds (even if the deterministic safety cap triggers).
 */
export function simulateSow(
  pits: readonly number[],
  seat: CongklakSeat,
  relativePit: number,
  maxSteps: number = MAX_SOW_STEPS,
): SowSimulationResult {
  const next = [...pits];
  const ownStore = ownLumbungIndex(seat);
  const oppStore = oppLumbungIndex(seat);
  const startPos = toBoardPitIndex(seat, relativePit);

  let hand = next[startPos] ?? 0;
  next[startPos] = 0;

  let pos = startPos;
  let steps = 0;
  let laps = 1;
  let extraTurn = false;
  let capturedCount = 0;
  let capturedPit: number | null = null;
  let landingPit: number | null = null;
  let lastLandingPos = startPos;
  let hitSafetyCap = false;
  const visitedPits: number[] = [startPos];

  while (hand > 0) {
    if (steps >= maxSteps) {
      // Safety cap: bank remaining hand into own lumbung so seed conservation is always exact.
      next[ownStore] += hand;
      hand = 0;
      hitSafetyCap = true;
      lastLandingPos = ownStore;
      break;
    }

    pos = (pos + 1) % CONGKLAK_PIT_COUNT;
    if (pos === oppStore) {
      pos = (pos + 1) % CONGKLAK_PIT_COUNT;
    }

    next[pos] += 1;
    hand -= 1;
    steps += 1;
    lastLandingPos = pos;

    if (visitedPits.length < 48) {
      visitedPits.push(pos);
    }

    if (hand === 0) {
      if (pos === ownStore) {
        extraTurn = true;
        break;
      }

      if (next[pos] > 1) {
        // Multi-lap Dakonan continuation: scoop all seeds from this non-empty small pit.
        hand = next[pos];
        next[pos] = 0;
        laps += 1;
        continue;
      }

      // Landed in an empty small pit (count is now 1).
      if (isOwnSmallPit(seat, pos)) {
        const opp = oppositePitIndex(pos);
        const oppSeeds = next[opp] ?? 0;
        if (oppSeeds > 0) {
          // NEMBAK! Capture opposite pit seeds + the landing seed straight into own lumbung.
          next[opp] = 0;
          next[pos] = 0;
          capturedCount = oppSeeds + 1;
          capturedPit = opp;
          landingPit = pos;
          next[ownStore] += capturedCount;
        }
      }
      break;
    }
  }

  let swept = false;
  const p0Small = sumSmallPits(next, 0);
  const p1Small = sumSmallPits(next, 1);

  if (p0Small === 0 || p1Small === 0) {
    swept = true;
    extraTurn = false;
    for (let i = 0; i <= 6; i += 1) {
      next[CONGKLAK_P0_LUMBUNG] += next[i];
      next[i] = 0;
    }
    for (let i = 8; i <= 14; i += 1) {
      next[CONGKLAK_P1_LUMBUNG] += next[i];
      next[i] = 0;
    }
  }

  return {
    pits: next,
    extraTurn,
    capturedCount,
    capturedPit,
    landingPit,
    lastLandingPos,
    laps,
    steps,
    swept,
    hitSafetyCap,
    visitedPits,
    p0Score: next[CONGKLAK_P0_LUMBUNG],
    p1Score: next[CONGKLAK_P1_LUMBUNG],
  };
}

export function computeCongklakOutcome(state: CongklakState): GameOutcome | null {
  if (state.phase !== 'finished') return null;

  const p0 = state.players[0];
  const p1 = state.players[1];
  const p0Score = state.pits[CONGKLAK_P0_LUMBUNG] ?? 0;
  const p1Score = state.pits[CONGKLAK_P1_LUMBUNG] ?? 0;
  const isTie = p0Score === p1Score;

  const rankings: GameOutcome['rankings'] = isTie
    ? [
        { playerId: p0.playerId, nickname: p0.nickname, rank: 1, score: p0Score, isBot: p0.isBot },
        { playerId: p1.playerId, nickname: p1.nickname, rank: 1, score: p1Score, isBot: p1.isBot },
      ]
    : p0Score > p1Score
      ? [
          { playerId: p0.playerId, nickname: p0.nickname, rank: 1, score: p0Score, isBot: p0.isBot },
          { playerId: p1.playerId, nickname: p1.nickname, rank: 2, score: p1Score, isBot: p1.isBot },
        ]
      : [
          { playerId: p1.playerId, nickname: p1.nickname, rank: 1, score: p1Score, isBot: p1.isBot },
          { playerId: p0.playerId, nickname: p0.nickname, rank: 2, score: p0Score, isBot: p0.isBot },
        ];

  return {
    rankings,
    matchSummary: {
      p0Score,
      p1Score,
      isTie,
      winnerId: isTie ? null : rankings[0].playerId,
      totalMoves: state.moveNumber,
      totalCaptures: state.totalCaptures,
      totalExtraTurns: state.totalExtraTurns,
      maxLaps: state.maxLaps,
    },
  };
}

function buildMoveMessage(
  locale: 'id' | 'en',
  nickname: string,
  relPit: number,
  res: SowSimulationResult,
): string {
  const pitLabel = relPit + 1;
  const isEn = locale === 'en';
  if (res.swept) {
    return isEn
      ? `${nickname} finished the round from pit ${pitLabel} — remaining seeds swept!`
      : `${nickname} menyapu lubang ${pitLabel} — sisa biji masuk lumbung!`;
  }
  if (res.capturedCount > 0) {
    return isEn
      ? `${nickname} NEMBAK +${res.capturedCount} seeds from pit ${pitLabel}!`
      : `${nickname} NEMBAK +${res.capturedCount} biji dari lubang ${pitLabel}!`;
  }
  if (res.extraTurn) {
    return isEn
      ? `${nickname} landed in lumbung — Extra Turn!`
      : `${nickname} masuk lumbung — Main Lagi!`;
  }
  if (res.laps > 1) {
    return isEn
      ? `${nickname} sowed pit ${pitLabel} (${res.laps} laps)`
      : `${nickname} menebar lubang ${pitLabel} (${res.laps} putaran)`;
  }
  return isEn ? `${nickname} sowed pit ${pitLabel}` : `${nickname} menebar lubang ${pitLabel}`;
}

export function createCongklakDefinition(
  botFn: (
    view: CongklakPlayerView,
    botId: string,
    difficulty: BotDifficulty,
    rng: () => number,
    nowMs: number,
  ) => CongklakAction | null,
): GameDefinition<CongklakState, CongklakPlayerView, CongklakAction> {
  return {
    id: 'congklak',
    profile: 'turn-based',
    tickRateHz: 2,
    minPlayers: 2,
    maxPlayers: 2,
    publicMaxPlayers: 2,
    rankedEnabled: true,
    overflowPolicy: 'spectate-rotate',

    createInitialState(players: PlayerSlot[], config: GameConfig, nowMs: number): CongklakState {
      const normalized: CongklakPlayerRecord[] = players.slice(0, 2).map((p, idx) => ({
        playerId: p.playerId,
        nickname: p.nickname,
        avatarConfig: p.avatarConfig,
        isBot: p.isBot,
        botDifficulty: p.botDifficulty,
        seatIndex: (idx === 0 ? 0 : 1) as CongklakSeat,
      }));

      if (normalized.length < 2) {
        normalized.push({
          playerId: 'bot-seat-1',
          nickname: 'Pendekar',
          avatarConfig: JSON.stringify({ shellColor: '#f59e0b', visorStyle: 'happy', accessory: 'crown' }),
          isBot: true,
          botDifficulty: 'medium',
          seatIndex: 1,
        });
      }

      return {
        phase: 'playing',
        locale: config.locale,
        seed: config.seed,
        players: normalized,
        pits: createInitialPits(),
        currentTurnIndex: 0,
        moveNumber: 0,
        totalCaptures: 0,
        totalExtraTurns: 0,
        maxLaps: 1,
        turnRemainingMs: CONGKLAK_TURN_MS,
        turnEndsAt: nowMs + CONGKLAK_TURN_MS,
        lastEvent: null,
      };
    },

    validateAction(state: CongklakState, playerId: string, action: CongklakAction) {
      if (state.phase !== 'playing') {
        return { ok: false, reason: 'Match already finished' };
      }
      const active = state.players[state.currentTurnIndex];
      if (!active || active.playerId !== playerId) {
        return { ok: false, reason: 'Not your turn' };
      }
      if (!action || action.type !== 'SOW') {
        return { ok: false, reason: 'Invalid action type' };
      }
      if (!Number.isInteger(action.pitIndex) || action.pitIndex < 0 || action.pitIndex >= CONGKLAK_SMALL_PITS_PER_SIDE) {
        return { ok: false, reason: 'Pit index out of range (0..6)' };
      }
      const boardPos = toBoardPitIndex(active.seatIndex, action.pitIndex);
      if ((state.pits[boardPos] ?? 0) < 1) {
        return { ok: false, reason: 'Chosen pit is empty' };
      }
      return { ok: true };
    },

    applyAction(state: CongklakState, playerId: string, action: CongklakAction, nowMs: number): CongklakState {
      const check = this.validateAction(state, playerId, action);
      if (!check.ok) return state;

      const actor = state.players[state.currentTurnIndex];
      const seat = actor.seatIndex;
      const fromBoardPos = toBoardPitIndex(seat, action.pitIndex);
      const sim = simulateSow(state.pits, seat, action.pitIndex, MAX_SOW_STEPS);

      const moveNumber = state.moveNumber + 1;
      const nextTurnIndex: CongklakSeat = sim.swept
        ? state.currentTurnIndex
        : sim.extraTurn
          ? seat
          : ((seat === 0 ? 1 : 0) as CongklakSeat);

      const lastEvent: CongklakLastEvent = {
        moveNumber,
        actorId: actor.playerId,
        actorNickname: actor.nickname,
        actorSeat: seat,
        fromPit: action.pitIndex,
        fromBoardPos,
        lastLandingPos: sim.lastLandingPos,
        extraTurn: sim.extraTurn,
        capturedCount: sim.capturedCount,
        capturedPit: sim.capturedPit,
        landingPit: sim.landingPit,
        laps: sim.laps,
        steps: sim.steps,
        swept: sim.swept,
        hitSafetyCap: sim.hitSafetyCap,
        visitedPits: sim.visitedPits,
        message: buildMoveMessage(state.locale, actor.nickname, action.pitIndex, sim),
      };

      return {
        ...state,
        phase: sim.swept ? 'finished' : 'playing',
        pits: sim.pits,
        currentTurnIndex: nextTurnIndex,
        moveNumber,
        totalCaptures: state.totalCaptures + (sim.capturedCount > 0 ? 1 : 0),
        totalExtraTurns: state.totalExtraTurns + (sim.extraTurn ? 1 : 0),
        maxLaps: Math.max(state.maxLaps, sim.laps),
        turnRemainingMs: sim.swept ? 0 : CONGKLAK_TURN_MS,
        turnEndsAt: sim.swept ? nowMs : nowMs + CONGKLAK_TURN_MS,
        lastEvent,
      };
    },

    tick(state: CongklakState, dtMs: number, nowMs: number): CongklakState {
      if (state.phase !== 'playing') return state;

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

      const legal = getLegalPitIndices(state.pits, active.seatIndex);
      if (legal.length === 0) {
        const pits = [...state.pits];
        for (let i = 0; i <= 6; i += 1) {
          pits[CONGKLAK_P0_LUMBUNG] += pits[i];
          pits[i] = 0;
        }
        for (let i = 8; i <= 14; i += 1) {
          pits[CONGKLAK_P1_LUMBUNG] += pits[i];
          pits[i] = 0;
        }
        return {
          ...state,
          phase: 'finished',
          pits,
          turnRemainingMs: 0,
          turnEndsAt: nowMs,
        };
      }

      return this.applyAction(state, active.playerId, { type: 'SOW', pitIndex: legal[0] }, nowMs);
    },

    projectStateForPlayer(state: CongklakState, playerId: string | null): CongklakPlayerView {
      const active = state.players[state.currentTurnIndex];
      const viewer = playerId ? state.players.find((p) => p.playerId === playerId) : undefined;
      const legalPitIndices =
        state.phase === 'playing' && viewer && active && viewer.playerId === active.playerId
          ? getLegalPitIndices(state.pits, active.seatIndex)
          : [];

      return {
        phase: state.phase,
        locale: state.locale,
        players: state.players.map(({ botDifficulty: _b, ...rest }) => ({ ...rest })),
        pits: [...state.pits],
        currentTurnPlayerId: active?.playerId ?? '',
        currentTurnSeat: active?.seatIndex ?? 0,
        legalPitIndices,
        turnRemainingMs: state.turnRemainingMs,
        turnEndsAt: state.turnEndsAt,
        myPlayerId: viewer ? viewer.playerId : null,
        mySeat: viewer ? viewer.seatIndex : null,
        moveNumber: state.moveNumber,
        lastEvent: state.lastEvent
          ? {
              ...state.lastEvent,
              visitedPits: [...state.lastEvent.visitedPits],
            }
          : null,
        outcome: computeCongklakOutcome(state),
      };
    },

    computeBotAction(
      view: CongklakPlayerView,
      botId: string,
      difficulty: BotDifficulty,
      rng: () => number,
      nowMs: number,
    ): CongklakAction | null {
      return botFn(view, botId, difficulty, rng, nowMs);
    },

    botCadenceMs(difficulty: BotDifficulty, rng: () => number): number {
      if (difficulty === 'easy') return randInt(rng, 900, 1450);
      if (difficulty === 'medium') return randInt(rng, 650, 1100);
      return randInt(rng, 480, 860);
    },

    getOutcome(state: CongklakState): GameOutcome | null {
      return computeCongklakOutcome(state);
    },
  };
}
