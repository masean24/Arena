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
  buildDeck,
  canBeatCombo,
  classifyCombo,
  sortCards,
  THREE_DIAMOND_ID,
  TWO_SPADE_ID,
  type ClassifiedCombo,
  type PlayingCard,
} from './cards';

export const CAPSA_TURN_MS = 25_000;

export interface CapsaPlayer {
  playerId: string;
  nickname: string;
  avatarConfig: string;
  isBot: boolean;
  botDifficulty?: BotDifficulty;
  seatIndex: number;
  hand: PlayingCard[];
}

export interface CapsaTrick {
  combo: ClassifiedCombo;
  ownerId: string;
  ownerNickname: string;
}

export interface CapsaBantingState {
  seed: number;
  phase: 'playing' | 'finished';
  players: CapsaPlayer[];
  currentTurnIndex: number;
  currentTrick: CapsaTrick | null;
  mustPlayThreeDiamond: boolean;
  consecutivePasses: number;
  passedPlayerIds: string[];
  trickCount: number;
  turnRemainingMs: number;
  turnDurationMs: number;
  turnEndsAt: number;
  winnerId: string | null;
  lastEvent: string;
  lastEventAt: number;
  lastPlayComboKind: 'normal' | 'five' | 'bomb' | 'two-spade' | 'clear' | 'pass' | 'start';
  deckDealtCount: number;
  locale: 'id' | 'en';
}

export interface CapsaPublicPlayer {
  playerId: string;
  nickname: string;
  avatarConfig: string;
  isBot: boolean;
  seatIndex: number;
  handCount: number;
  hasPassed: boolean;
}

export interface CapsaBantingPlayerView {
  phase: 'playing' | 'finished';
  players: CapsaPublicPlayer[];
  currentTurnPlayerId: string;
  currentTrick: CapsaTrick | null;
  mustPlayThreeDiamond: boolean;
  consecutivePasses: number;
  trickCount: number;
  turnRemainingMs: number;
  turnDurationMs: number;
  /** Strictly projected only for the owning playerId. Always empty for spectators. */
  myHand: PlayingCard[];
  myPlayerId: string | null;
  winnerId: string | null;
  lastEvent: string;
  lastPlayComboKind: CapsaBantingState['lastPlayComboKind'];
  deckDealtCount: number;
  outcome: GameOutcome | null;
}

export type CapsaBantingAction =
  | { type: 'PLAY_CARDS'; cardIds: string[] }
  | { type: 'PASS' };

export function computeHandPenalty(hand: readonly PlayingCard[]): number {
  const count = hand.length;
  if (count === 0) return 0;
  // Indonesian Capsa Banting penalty multiplier:
  // 1-9 cards: 1x per card; 10-12 cards: 2x per card; 13+ cards: 3x per card
  const multiplier = count >= 13 ? 3 : count >= 10 ? 2 : 1;
  return count * multiplier;
}

function highestStrength(hand: readonly PlayingCard[]): number {
  if (hand.length === 0) return -1;
  let max = -1;
  for (const c of hand) {
    if (c.strength > max) max = c.strength;
  }
  return max;
}

function cloneCombo(combo: ClassifiedCombo): ClassifiedCombo {
  return {
    ...combo,
    cards: combo.cards.map((c) => ({ ...c })),
  };
}

function cloneTrick(trick: CapsaTrick | null): CapsaTrick | null {
  if (!trick) return null;
  return {
    ownerId: trick.ownerId,
    ownerNickname: trick.ownerNickname,
    combo: cloneCombo(trick.combo),
  };
}

function dealHands(playerCount: number, seed: number): { hands: PlayingCard[][]; deckDealtCount: number } {
  const rng = createMulberry32(seed);
  const fullDeck = buildDeck();
  const threeDiamond = fullDeck.find((c) => c.id === THREE_DIAMOND_ID)!;
  const remaining = fullDeck.filter((c) => c.id !== THREE_DIAMOND_ID);
  const shuffledRemaining = shuffleDeterministic(remaining, rng);

  // 4p: 13 each (52 cards), 3p: 17 each (51 cards, 3♦ guaranteed), 2p: 13 each (26 cards, 3♦ guaranteed)
  const handSize = playerCount === 3 ? 17 : 13;
  const totalDealt = Math.min(52, handSize * playerCount);
  const activePool = shuffleDeterministic(
    [threeDiamond, ...shuffledRemaining.slice(0, totalDealt - 1)],
    rng,
  );

  const hands: PlayingCard[][] = [];
  for (let i = 0; i < playerCount; i += 1) {
    const start = i * handSize;
    hands.push(sortCards(activePool.slice(start, start + handSize), 'rank'));
  }

  return { hands, deckDealtCount: totalDealt };
}

function computeCapsaOutcome(state: CapsaBantingState): GameOutcome | null {
  if (state.phase !== 'finished') return null;

  const entries = state.players.map((p) => {
    const penalty = computeHandPenalty(p.hand);
    return {
      playerId: p.playerId,
      nickname: p.nickname,
      isBot: p.isBot,
      handCount: p.hand.length,
      penalty,
      maxCardStrength: highestStrength(p.hand),
    };
  });

  entries.sort((a, b) => {
    if (a.playerId === state.winnerId) return -1;
    if (b.playerId === state.winnerId) return 1;
    if (a.handCount !== b.handCount) return a.handCount - b.handCount;
    if (a.maxCardStrength !== b.maxCardStrength) return a.maxCardStrength - b.maxCardStrength;
    return a.playerId.localeCompare(b.playerId);
  });

  const remainingCards: Record<string, number> = {};
  const penalties: Record<string, number> = {};
  for (const e of entries) {
    remainingCards[e.playerId] = e.handCount;
    penalties[e.playerId] = e.penalty;
  }

  return {
    rankings: entries.map((e, idx) => ({
      playerId: e.playerId,
      nickname: e.nickname,
      rank: idx + 1,
      score: e.playerId === state.winnerId ? 100 : Math.max(0, 100 - e.penalty * 2),
      isBot: e.isBot,
    })),
    matchSummary: {
      winnerId: state.winnerId,
      trickCount: state.trickCount,
      deckDealtCount: state.deckDealtCount,
      remainingCards,
      penalties,
    },
  };
}

export function createCapsaBantingDefinition(
  botFn: (
    view: CapsaBantingPlayerView,
    botId: string,
    difficulty: BotDifficulty,
    rng: () => number,
  ) => CapsaBantingAction | null,
): GameDefinition<CapsaBantingState, CapsaBantingPlayerView, CapsaBantingAction> {
  return {
    id: 'capsa-banting',
    profile: 'turn-based',
    tickRateHz: 2,
    minPlayers: 2,
    maxPlayers: 4,
    publicMaxPlayers: 4,
    rankedEnabled: true,
    overflowPolicy: 'spectate-rotate',

    createInitialState(players: PlayerSlot[], config: GameConfig, nowMs: number): CapsaBantingState {
      const { hands, deckDealtCount } = dealHands(players.length, config.seed);
      const capsaPlayers: CapsaPlayer[] = players.map((p, idx) => ({
        playerId: p.playerId,
        nickname: p.nickname,
        avatarConfig: p.avatarConfig,
        isBot: p.isBot,
        botDifficulty: p.botDifficulty,
        seatIndex: p.seatIndex ?? idx,
        hand: hands[idx] ?? [],
      }));

      const starterIdx = Math.max(
        0,
        capsaPlayers.findIndex((p) => p.hand.some((c) => c.id === THREE_DIAMOND_ID)),
      );
      const starter = capsaPlayers[starterIdx];
      const isEn = config.locale === 'en';

      return {
        seed: config.seed,
        phase: 'playing',
        players: capsaPlayers,
        currentTurnIndex: starterIdx,
        currentTrick: null,
        mustPlayThreeDiamond: true,
        consecutivePasses: 0,
        passedPlayerIds: [],
        trickCount: 0,
        turnRemainingMs: CAPSA_TURN_MS,
        turnDurationMs: CAPSA_TURN_MS,
        turnEndsAt: nowMs + CAPSA_TURN_MS,
        winnerId: null,
        lastEvent: starter
          ? isEn
            ? `${starter.nickname} opens with 3♦!`
            : `${starter.nickname} membuka dengan 3♦!`
          : '',
        lastEventAt: nowMs,
        lastPlayComboKind: 'start',
        deckDealtCount,
        locale: config.locale,
      };
    },

    validateAction(state: CapsaBantingState, playerId: string, action: CapsaBantingAction) {
      if (state.phase !== 'playing') {
        return { ok: false as const, reason: 'GAME_FINISHED' };
      }
      const actorIdx = state.players.findIndex((p) => p.playerId === playerId);
      if (actorIdx === -1) {
        return { ok: false as const, reason: 'NOT_IN_MATCH' };
      }
      if (actorIdx !== state.currentTurnIndex) {
        return { ok: false as const, reason: 'NOT_YOUR_TURN' };
      }

      if (action.type === 'PASS') {
        if (!state.currentTrick || state.mustPlayThreeDiamond) {
          return { ok: false as const, reason: 'CANNOT_PASS_ON_LEAD' };
        }
        return { ok: true as const };
      }

      if (action.type === 'PLAY_CARDS') {
        if (!Array.isArray(action.cardIds) || action.cardIds.length === 0) {
          return { ok: false as const, reason: 'NO_CARDS_SELECTED' };
        }

        const uniqueIds = new Set(action.cardIds);
        if (uniqueIds.size !== action.cardIds.length) {
          return { ok: false as const, reason: 'DUPLICATE_CARDS' };
        }

        const actor = state.players[actorIdx];
        const cards: PlayingCard[] = [];
        for (const id of action.cardIds) {
          const found = actor.hand.find((c) => c.id === id);
          if (!found) {
            return { ok: false as const, reason: 'CARD_NOT_IN_HAND' };
          }
          cards.push(found);
        }

        if (state.mustPlayThreeDiamond && !uniqueIds.has(THREE_DIAMOND_ID)) {
          return { ok: false as const, reason: 'MUST_PLAY_THREE_DIAMOND' };
        }

        const combo = classifyCombo(cards);
        if (!combo) {
          return { ok: false as const, reason: 'INVALID_COMBO' };
        }

        if (state.currentTrick) {
          if (combo.kind !== state.currentTrick.combo.kind) {
            return { ok: false as const, reason: 'COMBO_SIZE_MISMATCH' };
          }
          if (!canBeatCombo(combo, state.currentTrick.combo)) {
            return { ok: false as const, reason: 'COMBO_TOO_WEAK' };
          }
        }

        return { ok: true as const };
      }

      return { ok: false as const, reason: 'UNKNOWN_ACTION' };
    },

    applyAction(state: CapsaBantingState, playerId: string, action: CapsaBantingAction, nowMs: number): CapsaBantingState {
      const check = this.validateAction(state, playerId, action);
      if (!check.ok) return state;

      const isEn = state.locale === 'en';
      const players = state.players.map((p) => ({ ...p, hand: [...p.hand] }));
      const me = players[state.currentTurnIndex];

      if (action.type === 'PASS') {
        const nextPasses = state.consecutivePasses + 1;
        const passedPlayerIds = state.passedPlayerIds.includes(me.playerId)
          ? [...state.passedPlayerIds]
          : [...state.passedPlayerIds, me.playerId];

        if (state.currentTrick && nextPasses >= players.length - 1) {
          const ownerIdx = Math.max(
            0,
            players.findIndex((p) => p.playerId === state.currentTrick!.ownerId),
          );
          const owner = players[ownerIdx];
          return {
            ...state,
            players,
            currentTrick: null,
            currentTurnIndex: ownerIdx,
            consecutivePasses: 0,
            passedPlayerIds: [],
            turnRemainingMs: CAPSA_TURN_MS,
            turnEndsAt: nowMs + CAPSA_TURN_MS,
            lastEvent: isEn
              ? `All passed — ${owner.nickname} leads freely!`
              : `Semua pass — ${owner.nickname} jalan bebas!`,
            lastEventAt: nowMs,
            lastPlayComboKind: 'clear',
          };
        }

        const nextTurn = (state.currentTurnIndex + 1) % players.length;
        return {
          ...state,
          players,
          currentTurnIndex: nextTurn,
          consecutivePasses: nextPasses,
          passedPlayerIds,
          turnRemainingMs: CAPSA_TURN_MS,
          turnEndsAt: nowMs + CAPSA_TURN_MS,
          lastEvent: isEn ? `${me.nickname} passed` : `${me.nickname} pass`,
          lastEventAt: nowMs,
          lastPlayComboKind: 'pass',
        };
      }

      // PLAY_CARDS
      const cardIdSet = new Set(action.cardIds);
      const playedCards = me.hand.filter((c) => cardIdSet.has(c.id));
      me.hand = sortCards(
        me.hand.filter((c) => !cardIdSet.has(c.id)),
        'rank',
      );
      const combo = classifyCombo(playedCards)!;
      const trickCount = state.currentTrick === null ? state.trickCount + 1 : state.trickCount;
      const nextTrick: CapsaTrick = {
        combo,
        ownerId: me.playerId,
        ownerNickname: me.nickname,
      };
      const isBomb = combo.fiveRank === 'four-of-a-kind' || combo.fiveRank === 'straight-flush';
      const hasTwoSpade = playedCards.some((c) => c.id === TWO_SPADE_ID);
      const comboLabel = isEn ? combo.labelEn : combo.labelId;
      const lastPlayComboKind: CapsaBantingState['lastPlayComboKind'] = isBomb
        ? 'bomb'
        : hasTwoSpade
          ? 'two-spade'
          : combo.kind === 'five'
            ? 'five'
            : 'normal';

      if (me.hand.length === 0) {
        return {
          ...state,
          phase: 'finished',
          players,
          currentTrick: nextTrick,
          mustPlayThreeDiamond: false,
          consecutivePasses: 0,
          passedPlayerIds: [],
          trickCount,
          winnerId: me.playerId,
          lastEvent: isEn
            ? `${me.nickname} played ${comboLabel} and won!`
            : `${me.nickname} main ${comboLabel} dan menang!`,
          lastEventAt: nowMs,
          lastPlayComboKind,
        };
      }

      const nextTurn = (state.currentTurnIndex + 1) % players.length;
      return {
        ...state,
        players,
        currentTrick: nextTrick,
        mustPlayThreeDiamond: false,
        consecutivePasses: 0,
        passedPlayerIds: [],
        trickCount,
        currentTurnIndex: nextTurn,
        turnRemainingMs: CAPSA_TURN_MS,
        turnEndsAt: nowMs + CAPSA_TURN_MS,
        lastEvent: isEn
          ? `${me.nickname} played ${comboLabel}`
          : `${me.nickname} main ${comboLabel}`,
        lastEventAt: nowMs,
        lastPlayComboKind,
      };
    },

    tick(state: CapsaBantingState, dtMs: number, nowMs: number): CapsaBantingState {
      if (state.phase !== 'playing') return state;
      let rem = Math.max(0, state.turnEndsAt - nowMs);
      if (dtMs >= state.turnRemainingMs) rem = 0;
      if (rem > 0) {
        // Only emit state updates on 1-second boundaries to reduce network/storage churn
        if (Math.ceil(rem / 1000) === Math.ceil(state.turnRemainingMs / 1000)) {
          return state;
        }
        return { ...state, turnRemainingMs: rem };
      }

      const active = state.players[state.currentTurnIndex];
      if (!active) return state;

      if (state.mustPlayThreeDiamond) {
        return this.applyAction(
          state,
          active.playerId,
          { type: 'PLAY_CARDS', cardIds: [THREE_DIAMOND_ID] },
          nowMs,
        );
      }
      if (!state.currentTrick) {
        const lowest = sortCards(active.hand, 'rank')[0];
        if (!lowest) return state;
        return this.applyAction(
          state,
          active.playerId,
          { type: 'PLAY_CARDS', cardIds: [lowest.id] },
          nowMs,
        );
      }
      return this.applyAction(state, active.playerId, { type: 'PASS' }, nowMs);
    },

    projectStateForPlayer(state: CapsaBantingState, playerId: string | null): CapsaBantingPlayerView {
      const owner = playerId ? state.players.find((p) => p.playerId === playerId) : undefined;
      const active = state.players[state.currentTurnIndex];
      const passedSet = new Set(state.passedPlayerIds);

      return {
        phase: state.phase,
        players: state.players.map((p) => ({
          playerId: p.playerId,
          nickname: p.nickname,
          avatarConfig: p.avatarConfig,
          isBot: p.isBot,
          seatIndex: p.seatIndex,
          handCount: p.hand.length,
          hasPassed: passedSet.has(p.playerId),
        })),
        currentTurnPlayerId: active?.playerId ?? '',
        currentTrick: cloneTrick(state.currentTrick),
        mustPlayThreeDiamond: state.mustPlayThreeDiamond,
        consecutivePasses: state.consecutivePasses,
        trickCount: state.trickCount,
        turnRemainingMs: state.turnRemainingMs,
        turnDurationMs: state.turnDurationMs,
        myHand: owner ? sortCards(owner.hand, 'rank').map((c) => ({ ...c })) : [],
        myPlayerId: owner ? owner.playerId : null,
        winnerId: state.winnerId,
        lastEvent: state.lastEvent,
        lastPlayComboKind: state.lastPlayComboKind,
        deckDealtCount: state.deckDealtCount,
        outcome: computeCapsaOutcome(state),
      };
    },

    computeBotAction(
      view: CapsaBantingPlayerView,
      botId: string,
      difficulty: BotDifficulty,
      rng: () => number,
    ): CapsaBantingAction | null {
      return botFn(view, botId, difficulty, rng);
    },

    botCadenceMs(difficulty: BotDifficulty, rng: () => number): number {
      if (difficulty === 'easy') return randInt(rng, 1050, 1750);
      if (difficulty === 'medium') return randInt(rng, 750, 1250);
      return randInt(rng, 520, 960);
    },

    getOutcome(state: CapsaBantingState): GameOutcome | null {
      return computeCapsaOutcome(state);
    },
  };
}
