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

export const CARD_COLORS = ['coral', 'cyan', 'amber', 'emerald'] as const;
export type CardColor = (typeof CARD_COLORS)[number];
export type CardKind = 'number' | 'skip' | 'reverse' | 'draw2' | 'wild' | 'wild4';

export interface ClashCard {
  id: string;
  color: CardColor | 'wild';
  kind: CardKind;
  value?: number;
}

export interface ColorClashPlayer {
  playerId: string;
  nickname: string;
  avatarConfig: string;
  isBot: boolean;
  botDifficulty?: BotDifficulty;
  hand: ClashCard[];
  calledClash: boolean;
}

export interface ColorClashState {
  seed: number;
  rngCounter: number;
  phase: 'playing' | 'finished';
  drawPile: ClashCard[];
  discardPile: ClashCard[];
  currentColor: CardColor;
  direction: 1 | -1;
  currentTurnIndex: number;
  pendingDrawCount: number;
  turnRemainingMs: number;
  turnDurationMs: number;
  turnEndsAt: number;
  stackDrawCards: boolean;
  players: ColorClashPlayer[];
  winnerId: string | null;
  lastEvent: string;
  lastEventAt: number;
  /** Player who just dropped to 1 card without calling CLASH (catchable until next turn finishes) */
  catchablePlayerId: string | null;
  locale: 'id' | 'en';
}

export interface ColorClashPublicPlayer {
  playerId: string;
  nickname: string;
  avatarConfig: string;
  isBot: boolean;
  cardCount: number;
  calledClash: boolean;
}

export interface ColorClashPlayerView {
  phase: 'playing' | 'finished';
  topCard: ClashCard;
  currentColor: CardColor;
  direction: 1 | -1;
  currentTurnPlayerId: string;
  pendingDrawCount: number;
  drawPileCount: number;
  turnRemainingMs: number;
  stackDrawCards: boolean;
  players: ColorClashPublicPlayer[];
  /** Strictly projected only for the owning playerId. Always empty for spectators. */
  myHand: ClashCard[];
  myPlayerId: string | null;
  catchablePlayerId: string | null;
  lastEvent: string;
  outcome: GameOutcome | null;
}

export type ColorClashAction =
  | { type: 'PLAY_CARD'; cardId: string; chosenColor?: CardColor }
  | { type: 'DRAW_CARD' }
  | { type: 'CALL_CLASH' }
  | { type: 'CATCH_CLASH'; targetPlayerId: string };

const TURN_MS = 25_000;
const INITIAL_HAND_SIZE = 7;

export function buildClashDeck(): ClashCard[] {
  const deck: ClashCard[] = [];
  let seq = 0;
  for (const color of CARD_COLORS) {
    deck.push({ id: `c${seq++}`, color, kind: 'number', value: 0 });
    for (let n = 1; n <= 9; n += 1) {
      deck.push({ id: `c${seq++}`, color, kind: 'number', value: n });
      deck.push({ id: `c${seq++}`, color, kind: 'number', value: n });
    }
    for (const kind of ['skip', 'reverse', 'draw2'] as const) {
      deck.push({ id: `c${seq++}`, color, kind });
      deck.push({ id: `c${seq++}`, color, kind });
    }
  }
  for (let i = 0; i < 4; i += 1) {
    deck.push({ id: `w${seq++}`, color: 'wild', kind: 'wild' });
    deck.push({ id: `w${seq++}`, color: 'wild', kind: 'wild4' });
  }
  return deck;
}

export function cardPenaltyPoints(card: ClashCard): number {
  if (card.kind === 'number') return card.value ?? 0;
  if (card.kind === 'wild' || card.kind === 'wild4') return 50;
  return 20;
}

export function canPlayCard(
  card: ClashCard,
  topCard: ClashCard,
  currentColor: CardColor,
  pendingDrawCount: number,
  stackDrawCards: boolean,
): boolean {
  if (pendingDrawCount > 0) {
    if (!stackDrawCards) return false;
    if (topCard.kind === 'draw2' && card.kind === 'draw2') return true;
    if (topCard.kind === 'wild4' && card.kind === 'wild4') return true;
    return false;
  }
  if (card.kind === 'wild' || card.kind === 'wild4') return true;
  if (card.color === currentColor) return true;
  if (card.kind === 'number' && topCard.kind === 'number' && card.value === topCard.value) return true;
  if (card.kind !== 'number' && card.kind === topCard.kind) return true;
  return false;
}

function drawCardsFromDeck(
  state: ColorClashState,
  count: number,
): { drawn: ClashCard[]; drawPile: ClashCard[]; discardPile: ClashCard[]; nextCounter: number } {
  let drawPile = [...state.drawPile];
  let discardPile = [...state.discardPile];
  let nextCounter = state.rngCounter;
  const drawn: ClashCard[] = [];

  for (let i = 0; i < count; i += 1) {
    if (drawPile.length === 0) {
      if (discardPile.length <= 1) break;
      const top = discardPile[discardPile.length - 1];
      const toShuffle = discardPile.slice(0, -1);
      const rng = createMulberry32((state.seed ^ (nextCounter * 2654435761)) >>> 0);
      nextCounter += 1;
      drawPile = shuffleDeterministic(toShuffle, rng);
      discardPile = [top];
    }
    const card = drawPile.pop();
    if (card) drawn.push(card);
  }
  return { drawn, drawPile, discardPile, nextCounter };
}

function nextIndex(current: number, steps: number, direction: 1 | -1, len: number): number {
  return (current + steps * direction + len * 4) % len;
}

function computeClashOutcome(state: ColorClashState): GameOutcome | null {
  if (state.phase !== 'finished') return null;
  const scored = state.players.map((p) => {
    const penalty = p.hand.reduce((sum, c) => sum + cardPenaltyPoints(c), 0);
    return {
      playerId: p.playerId,
      nickname: p.nickname,
      isBot: p.isBot,
      cardCount: p.hand.length,
      penalty,
    };
  });
  scored.sort((a, b) => {
    if (a.playerId === state.winnerId) return -1;
    if (b.playerId === state.winnerId) return 1;
    if (a.cardCount !== b.cardCount) return a.cardCount - b.cardCount;
    return a.penalty - b.penalty;
  });

  return {
    rankings: scored.map((p, idx) => ({
      playerId: p.playerId,
      nickname: p.nickname,
      rank: idx + 1,
      score: idx === 0 ? 100 + scored.reduce((s, o) => s + o.penalty, 0) : Math.max(0, 100 - p.penalty),
      isBot: p.isBot,
    })),
    matchSummary: {
      winnerId: state.winnerId,
      totalCardsInPlay: 108,
    },
  };
}

export function createColorClashDefinition(
  botFn: (
    view: ColorClashPlayerView,
    botId: string,
    difficulty: BotDifficulty,
    rng: () => number,
  ) => ColorClashAction | null,
): GameDefinition<ColorClashState, ColorClashPlayerView, ColorClashAction> {
  return {
    id: 'color-clash',
    profile: 'turn-based',
    tickRateHz: 2,
    minPlayers: 2,
    maxPlayers: 8,
    publicMaxPlayers: 8,
    rankedEnabled: true,
    overflowPolicy: 'spectate-rotate',

    createInitialState(players: PlayerSlot[], config: GameConfig, nowMs: number): ColorClashState {
      const rng = createMulberry32(config.seed);
      const deck = shuffleDeterministic(buildClashDeck(), rng);
      const drawPile = [...deck];
      const clashPlayers: ColorClashPlayer[] = players.map((p) => {
        const hand = drawPile.splice(drawPile.length - INITIAL_HAND_SIZE, INITIAL_HAND_SIZE);
        return {
          playerId: p.playerId,
          nickname: p.nickname,
          avatarConfig: p.avatarConfig,
          isBot: p.isBot,
          botDifficulty: p.botDifficulty,
          hand,
          calledClash: false,
        };
      });

      // Ensure starter card is not wild/wild4
      let starterIdx = drawPile.length - 1;
      while (starterIdx >= 0 && drawPile[starterIdx].color === 'wild') {
        starterIdx -= 1;
      }
      const starterCard = starterIdx >= 0 ? drawPile.splice(starterIdx, 1)[0] : { id: 'start0', color: 'coral' as CardColor, kind: 'number' as CardKind, value: 0 };
      const stackDrawCards = config.houseRules?.stackDrawCards !== false;

      return {
        seed: config.seed,
        rngCounter: 1,
        phase: 'playing',
        drawPile,
        discardPile: [starterCard],
        currentColor: starterCard.color === 'wild' ? 'coral' : starterCard.color,
        direction: 1,
        currentTurnIndex: 0,
        pendingDrawCount: 0,
        turnRemainingMs: TURN_MS,
        turnDurationMs: TURN_MS,
        turnEndsAt: nowMs + TURN_MS,
        stackDrawCards,
        players: clashPlayers,
        winnerId: null,
        lastEvent: config.locale === 'en' ? 'Match started! Play a matching card.' : 'Match dimulai! Keluarkan kartu yang cocok.',
        lastEventAt: nowMs,
        catchablePlayerId: null,
        locale: config.locale,
      };
    },

    validateAction(state: ColorClashState, playerId: string, action: ColorClashAction) {
      if (state.phase !== 'playing') return { ok: false as const, reason: 'GAME_FINISHED' };
      const actor = state.players.find((p) => p.playerId === playerId);
      if (!actor) return { ok: false as const, reason: 'NOT_IN_MATCH' };

      if (action.type === 'CALL_CLASH') {
        if (actor.hand.length > 2) return { ok: false as const, reason: 'TOO_MANY_CARDS' };
        return { ok: true as const };
      }

      if (action.type === 'CATCH_CLASH') {
        if (!state.catchablePlayerId || state.catchablePlayerId !== action.targetPlayerId) {
          return { ok: false as const, reason: 'NOT_CATCHABLE' };
        }
        if (action.targetPlayerId === playerId) {
          return { ok: false as const, reason: 'CANNOT_CATCH_SELF' };
        }
        return { ok: true as const };
      }

      const active = state.players[state.currentTurnIndex];
      if (!active || active.playerId !== playerId) {
        return { ok: false as const, reason: 'NOT_YOUR_TURN' };
      }

      if (action.type === 'DRAW_CARD') {
        return { ok: true as const };
      }

      if (action.type === 'PLAY_CARD') {
        const card = actor.hand.find((c) => c.id === action.cardId);
        if (!card) return { ok: false as const, reason: 'CARD_NOT_IN_HAND' };
        const top = state.discardPile[state.discardPile.length - 1];
        if (!canPlayCard(card, top, state.currentColor, state.pendingDrawCount, state.stackDrawCards)) {
          return { ok: false as const, reason: 'ILLEGAL_CARD' };
        }
        if ((card.kind === 'wild' || card.kind === 'wild4') && !action.chosenColor) {
          return { ok: false as const, reason: 'MISSING_COLOR' };
        }
        if (action.chosenColor && !CARD_COLORS.includes(action.chosenColor)) {
          return { ok: false as const, reason: 'INVALID_COLOR' };
        }
        return { ok: true as const };
      }

      return { ok: false as const, reason: 'UNKNOWN_ACTION' };
    },

    applyAction(state: ColorClashState, playerId: string, action: ColorClashAction, nowMs: number): ColorClashState {
      const check = this.validateAction(state, playerId, action);
      if (!check.ok) return state;

      const isEn = state.locale === 'en';
      const players = state.players.map((p) => ({ ...p, hand: [...p.hand] }));

      if (action.type === 'CALL_CLASH') {
        const me = players.find((p) => p.playerId === playerId)!;
        me.calledClash = true;
        return {
          ...state,
          players,
          catchablePlayerId: state.catchablePlayerId === playerId ? null : state.catchablePlayerId,
          lastEvent: isEn ? `${me.nickname} shouted CLASH!` : `${me.nickname} teriak CLASH!`,
          lastEventAt: nowMs,
        };
      }

      if (action.type === 'CATCH_CLASH') {
        const catcher = players.find((p) => p.playerId === playerId)!;
        const target = players.find((p) => p.playerId === action.targetPlayerId)!;
        const draw = drawCardsFromDeck(state, 2);
        target.hand.push(...draw.drawn);
        target.calledClash = false;
        return {
          ...state,
          players,
          drawPile: draw.drawPile,
          discardPile: draw.discardPile,
          rngCounter: draw.nextCounter,
          catchablePlayerId: null,
          lastEvent: isEn
            ? `${catcher.nickname} caught ${target.nickname}! +2 cards`
            : `${catcher.nickname} menangkap ${target.nickname}! +2 kartu`,
          lastEventAt: nowMs,
        };
      }

      if (action.type === 'DRAW_CARD') {
        const me = players[state.currentTurnIndex];
        const drawCount = state.pendingDrawCount > 0 ? state.pendingDrawCount : 1;
        const draw = drawCardsFromDeck(state, drawCount);
        me.hand.push(...draw.drawn);
        me.calledClash = false;
        let catchablePlayerId = state.catchablePlayerId;
        if (catchablePlayerId === me.playerId && me.hand.length >= 2) {
          catchablePlayerId = null;
        } else if (catchablePlayerId && catchablePlayerId !== me.playerId) {
          catchablePlayerId = null;
        }
        const nextTurn = nextIndex(state.currentTurnIndex, 1, state.direction, players.length);
        return {
          ...state,
          players,
          drawPile: draw.drawPile,
          discardPile: draw.discardPile,
          rngCounter: draw.nextCounter,
          pendingDrawCount: 0,
          currentTurnIndex: nextTurn,
          turnRemainingMs: TURN_MS,
          turnEndsAt: nowMs + TURN_MS,
          catchablePlayerId,
          lastEvent: isEn
            ? `${me.nickname} drew ${draw.drawn.length} card${draw.drawn.length > 1 ? 's' : ''}`
            : `${me.nickname} ambil ${draw.drawn.length} kartu`,
          lastEventAt: nowMs,
        };
      }

      // PLAY_CARD
      const me = players[state.currentTurnIndex];
      const cardIdx = me.hand.findIndex((c) => c.id === action.cardId);
      const [played] = me.hand.splice(cardIdx, 1);
      const discardPile = [...state.discardPile, played];
      let nextDirection = state.direction;
      let nextColor: CardColor =
        played.color === 'wild' ? (action.chosenColor ?? 'coral') : played.color;
      let pendingDrawCount = state.pendingDrawCount;
      let step = 1;
      let eventMsg = isEn ? `${me.nickname} played a card` : `${me.nickname} memainkan kartu`;

      if (played.kind === 'skip') {
        step = 2;
        eventMsg = isEn ? `${me.nickname} played Skip!` : `${me.nickname} main Skip!`;
      } else if (played.kind === 'reverse') {
        nextDirection = state.direction === 1 ? -1 : 1;
        if (players.length === 2) step = 2;
        eventMsg = isEn ? `${me.nickname} reversed turn order!` : `${me.nickname} membalik arah giliran!`;
      } else if (played.kind === 'draw2') {
        pendingDrawCount += 2;
        eventMsg = isEn
          ? `${me.nickname} dropped +2! (stack: ${pendingDrawCount})`
          : `${me.nickname} lempar +2! (tumpuk: ${pendingDrawCount})`;
      } else if (played.kind === 'wild') {
        eventMsg = isEn
          ? `${me.nickname} switched color to ${nextColor.toUpperCase()}`
          : `${me.nickname} ganti warna ke ${nextColor.toUpperCase()}`;
      } else if (played.kind === 'wild4') {
        pendingDrawCount += 4;
        eventMsg = isEn
          ? `${me.nickname} dropped WILD +4! (stack: ${pendingDrawCount})`
          : `${me.nickname} lempar WILD +4! (tumpuk: ${pendingDrawCount})`;
      }

      // Check victory!
      if (me.hand.length === 0) {
        return {
          ...state,
          phase: 'finished',
          players,
          discardPile,
          currentColor: nextColor,
          direction: nextDirection,
          pendingDrawCount: 0,
          winnerId: me.playerId,
          catchablePlayerId: null,
          lastEvent: isEn ? `${me.nickname} won Color Clash!` : `${me.nickname} memenangkan Color Clash!`,
          lastEventAt: nowMs,
        };
      }

      // Clear previous player's stale CLASH vulnerability when the next player completes their turn,
      // then mark me catchable if I just dropped to 1 card without calling CLASH.
      let catchablePlayerId: string | null = state.catchablePlayerId;
      if (catchablePlayerId && catchablePlayerId !== me.playerId) {
        catchablePlayerId = null;
      }
      if (me.hand.length === 1) {
        if (!me.calledClash) {
          catchablePlayerId = me.playerId;
        }
      } else {
        me.calledClash = false;
        if (catchablePlayerId === me.playerId) catchablePlayerId = null;
      }

      const nextTurn = nextIndex(state.currentTurnIndex, step, nextDirection, players.length);
      return {
        ...state,
        players,
        discardPile,
        currentColor: nextColor,
        direction: nextDirection,
        pendingDrawCount,
        currentTurnIndex: nextTurn,
        turnRemainingMs: TURN_MS,
        turnEndsAt: nowMs + TURN_MS,
        catchablePlayerId,
        lastEvent: eventMsg,
        lastEventAt: nowMs,
      };
    },

    tick(state: ColorClashState, dtMs: number, nowMs: number): ColorClashState {
      if (state.phase !== 'playing') return state;
      let rem = Math.max(0, state.turnEndsAt - nowMs);
      if (dtMs >= state.turnRemainingMs) rem = 0;
      if (rem > 0) {
        // Only trigger state mutation on second boundaries to minimize SQLite/WS traffic
        if (Math.ceil(rem / 1000) === Math.ceil(state.turnRemainingMs / 1000)) {
          return state;
        }
        return { ...state, turnRemainingMs: rem };
      }
      const active = state.players[state.currentTurnIndex];
      if (!active) return state;
      return this.applyAction(state, active.playerId, { type: 'DRAW_CARD' }, nowMs);
    },

    projectStateForPlayer(state: ColorClashState, playerId: string | null): ColorClashPlayerView {
      const owner = playerId ? state.players.find((p) => p.playerId === playerId) : undefined;
      const active = state.players[state.currentTurnIndex];
      return {
        phase: state.phase,
        topCard: state.discardPile[state.discardPile.length - 1],
        currentColor: state.currentColor,
        direction: state.direction,
        currentTurnPlayerId: active?.playerId ?? '',
        pendingDrawCount: state.pendingDrawCount,
        drawPileCount: state.drawPile.length,
        turnRemainingMs: state.turnRemainingMs,
        stackDrawCards: state.stackDrawCards,
        players: state.players.map((p) => ({
          playerId: p.playerId,
          nickname: p.nickname,
          avatarConfig: p.avatarConfig,
          isBot: p.isBot,
          cardCount: p.hand.length,
          calledClash: p.calledClash,
        })),
        myHand: owner ? owner.hand.map((c) => ({ ...c })) : [],
        myPlayerId: owner ? owner.playerId : null,
        catchablePlayerId: state.catchablePlayerId,
        lastEvent: state.lastEvent,
        outcome: computeClashOutcome(state),
      };
    },

    computeBotAction(
      view: ColorClashPlayerView,
      botId: string,
      difficulty: BotDifficulty,
      rng: () => number,
    ): ColorClashAction | null {
      return botFn(view, botId, difficulty, rng);
    },

    botCadenceMs(difficulty: BotDifficulty, rng: () => number): number {
      if (difficulty === 'easy') return randInt(rng, 1100, 1800);
      if (difficulty === 'medium') return randInt(rng, 750, 1300);
      return randInt(rng, 550, 1000);
    },

    getOutcome(state: ColorClashState): GameOutcome | null {
      return computeClashOutcome(state);
    },
  };
}
