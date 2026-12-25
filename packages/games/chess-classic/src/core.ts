import {
  randInt,
  type BotDifficulty,
  type GameConfig,
  type GameDefinition,
  type GameOutcome,
  type PlayerSlot,
} from '@arenaverse/game-sdk';
import {
  PIECE_VALUES,
  PROMOTION_PIECES,
  applyMove,
  cloneBoard,
  createInitialPosition,
  getLegalMoves,
  getMaterialBalance,
  getGameStatus,
  isInCheck,
  movesMatch,
  oppositeColor,
  type CastlingRights,
  type ChessMove,
  type ChessMoveRecord,
  type ChessPosition,
  type Piece,
  type PieceColor,
  type PieceType,
  type PromotionPiece,
} from './engine';

export type ChessTimeControl = 'blitz' | 'rapid';

export const CHESS_TIME_CONTROLS: Record<ChessTimeControl, { baseMs: number; incrementMs: number }> = {
  blitz: { baseMs: 180_000, incrementMs: 2_000 },
  rapid: { baseMs: 600_000, incrementMs: 0 },
};

export type ChessResultReason =
  | 'checkmate'
  | 'timeout'
  | 'resignation'
  | 'stalemate'
  | 'draw_threefold'
  | 'draw_fifty_move'
  | 'draw_insufficient'
  | null;

export interface ChessPlayerState {
  playerId: string;
  nickname: string;
  avatarConfig: string;
  isBot: boolean;
  botDifficulty?: BotDifficulty;
  color: PieceColor;
}

export interface ChessLastMove {
  from: number;
  to: number;
  san: string;
  color: PieceColor;
  isCapture: boolean;
  isCheck: boolean;
  isCheckmate: boolean;
}

export interface ChessState {
  seed: number;
  locale: 'id' | 'en';
  phase: 'playing' | 'finished';
  players: [ChessPlayerState, ChessPlayerState];
  position: ChessPosition;
  timeControl: ChessTimeControl;
  incrementMs: number;
  clocksMs: { w: number; b: number };
  turnEndsAt: number;
  lastMove: ChessLastMove | null;
  moveHistory: ChessMoveRecord[];
  /** Pieces captured BY each color: `w` = black pieces captured by White, `b` = white pieces captured by Black. */
  captured: { w: PieceType[]; b: PieceType[] };
  winnerColor: PieceColor | null;
  resultReason: ChessResultReason;
  lastEvent: string;
  lastEventAt: number;
}

export interface ChessPlayerView {
  phase: 'playing' | 'finished';
  players: Omit<ChessPlayerState, 'botDifficulty'>[];
  currentTurnPlayerId: string;
  turnColor: PieceColor;
  myPlayerId: string | null;
  myColor: PieceColor | null;
  board: (Piece | null)[];
  castling: CastlingRights;
  enPassant: number | null;
  halfMoveClock: number;
  fullMoveNumber: number;
  positionCounts: Record<string, number>;
  /** Populated ONLY for the active player when it is their turn; empty array for opponent and spectators. */
  legalMoves: ChessMove[];
  lastMove: ChessLastMove | null;
  inCheckColor: PieceColor | null;
  clocksMs: { w: number; b: number };
  turnEndsAt: number;
  /** Last 40 moves in chronological order. */
  moveHistory: ChessMoveRecord[];
  /** Pieces captured BY each color (`w` = captured by White, `b` = captured by Black). */
  captured: { w: PieceType[]; b: PieceType[] };
  /** White material minus Black material (positive = White leads). */
  materialAdvantage: number;
  timeControl: ChessTimeControl;
  incrementMs: number;
  winnerColor: PieceColor | null;
  resultReason: ChessResultReason;
  lastEvent: string;
  outcome: GameOutcome | null;
}

export type ChessAction =
  | { type: 'MOVE'; from: number; to: number; promotion?: PromotionPiece }
  | { type: 'RESIGN' };

const CAPTURE_SORT_ORDER: Record<PieceType, number> = {
  q: 5,
  r: 4,
  b: 3,
  n: 2,
  p: 1,
  k: 0,
};

function sortCaptured(list: PieceType[]): PieceType[] {
  return [...list].sort((a, b) => CAPTURE_SORT_ORDER[b] - CAPTURE_SORT_ORDER[a]);
}

function getPlayerByColor(state: ChessState, color: PieceColor): ChessPlayerState {
  return color === 'w' ? state.players[0] : state.players[1];
}

function resolveTimeControl(config: GameConfig): ChessTimeControl {
  const raw = config.houseRules?.timeControl;
  if (raw === 'rapid') return 'rapid';
  return 'blitz';
}

function formatResultMessage(
  reason: ChessResultReason,
  winner: ChessPlayerState | null,
  locale: 'id' | 'en',
): string {
  const isEn = locale === 'en';
  if (reason === 'checkmate' && winner) {
    return isEn ? `Checkmate! ${winner.nickname} wins!` : `Skakmat! ${winner.nickname} menang!`;
  }
  if (reason === 'timeout' && winner) {
    return isEn ? `Time out! ${winner.nickname} wins!` : `Waktu habis! ${winner.nickname} menang!`;
  }
  if (reason === 'resignation' && winner) {
    return isEn ? `${winner.nickname} wins by resignation!` : `${winner.nickname} menang (lawan menyerah)!`;
  }
  if (reason === 'stalemate') {
    return isEn ? 'Draw by stalemate!' : 'Seri karena pat (stalemate)!';
  }
  if (reason === 'draw_threefold') {
    return isEn ? 'Draw by threefold repetition!' : 'Seri karena pengulangan tiga kali!';
  }
  if (reason === 'draw_fifty_move') {
    return isEn ? 'Draw by 50-move rule!' : 'Seri karena aturan 50 langkah!';
  }
  if (reason === 'draw_insufficient') {
    return isEn ? 'Draw by insufficient material!' : 'Seri karena materi tidak cukup!';
  }
  return isEn ? 'Match finished!' : 'Pertandingan selesai!';
}

function computeChessOutcome(state: ChessState): GameOutcome | null {
  if (state.phase !== 'finished') return null;

  const winner = state.winnerColor ? getPlayerByColor(state, state.winnerColor) : null;
  const rankings = state.players.map((p) => {
    if (!winner) {
      return {
        playerId: p.playerId,
        nickname: p.nickname,
        rank: 1,
        score: 50,
        isBot: p.isBot,
      };
    }
    const isWin = p.color === winner.color;
    return {
      playerId: p.playerId,
      nickname: p.nickname,
      rank: isWin ? 1 : 2,
      score: isWin ? 100 : 0,
      isBot: p.isBot,
    };
  });

  rankings.sort((a, b) => a.rank - b.rank);

  return {
    rankings,
    matchSummary: {
      winnerId: winner?.playerId ?? null,
      winnerColor: state.winnerColor,
      reason: state.resultReason,
      timeControl: state.timeControl,
      moveCount: state.moveHistory.length,
    },
  };
}

function isPromotionPiece(val: unknown): val is PromotionPiece {
  return typeof val === 'string' && (PROMOTION_PIECES as readonly string[]).includes(val);
}

export function createChessDefinition(
  botFn: (
    view: ChessPlayerView,
    botId: string,
    difficulty: BotDifficulty,
    rng: () => number,
    nowMs: number,
  ) => ChessAction | null,
): GameDefinition<ChessState, ChessPlayerView, ChessAction> {
  return {
    id: 'chess-classic',
    profile: 'turn-based',
    tickRateHz: 2,
    minPlayers: 2,
    maxPlayers: 2,
    publicMaxPlayers: 2,
    rankedEnabled: true,
    overflowPolicy: 'spectate-rotate',

    createInitialState(players: PlayerSlot[], config: GameConfig, nowMs: number): ChessState {
      const seat0 = players[0];
      const seat1 = players[1];
      if (!seat0 || !seat1) {
        throw new Error('chess-classic requires exactly 2 players');
      }

      const timeControl = resolveTimeControl(config);
      const { baseMs, incrementMs } = CHESS_TIME_CONTROLS[timeControl];
      const white: ChessPlayerState = {
        playerId: seat0.playerId,
        nickname: seat0.nickname,
        avatarConfig: seat0.avatarConfig,
        isBot: seat0.isBot,
        botDifficulty: seat0.botDifficulty,
        color: 'w',
      };
      const black: ChessPlayerState = {
        playerId: seat1.playerId,
        nickname: seat1.nickname,
        avatarConfig: seat1.avatarConfig,
        isBot: seat1.isBot,
        botDifficulty: seat1.botDifficulty,
        color: 'b',
      };

      return {
        seed: config.seed,
        locale: config.locale,
        phase: 'playing',
        players: [white, black],
        position: createInitialPosition(),
        timeControl,
        incrementMs,
        clocksMs: { w: baseMs, b: baseMs },
        turnEndsAt: nowMs + baseMs,
        lastMove: null,
        moveHistory: [],
        captured: { w: [], b: [] },
        winnerColor: null,
        resultReason: null,
        lastEvent:
          config.locale === 'en'
            ? `${white.nickname} (White) to move!`
            : `${white.nickname} (Putih) melangkah!`,
        lastEventAt: nowMs,
      };
    },

    validateAction(state: ChessState, playerId: string, action: ChessAction) {
      if (state.phase !== 'playing') {
        return { ok: false as const, reason: 'GAME_FINISHED' };
      }
      const actor = state.players.find((p) => p.playerId === playerId);
      if (!actor) {
        return { ok: false as const, reason: 'NOT_A_PLAYER' };
      }
      if (action.type === 'RESIGN') {
        return { ok: true as const };
      }
      if (action.type === 'MOVE') {
        if (actor.color !== state.position.turn) {
          return { ok: false as const, reason: 'NOT_YOUR_TURN' };
        }
        if (
          !Number.isInteger(action.from) ||
          !Number.isInteger(action.to) ||
          action.from < 0 ||
          action.from > 63 ||
          action.to < 0 ||
          action.to > 63
        ) {
          return { ok: false as const, reason: 'INVALID_SQUARE' };
        }
        if (action.promotion !== undefined && !isPromotionPiece(action.promotion)) {
          return { ok: false as const, reason: 'INVALID_PROMOTION' };
        }
        const legal = getLegalMoves(state.position);
        const matched = legal.find((m) => movesMatch(m, action));
        if (!matched) {
          return { ok: false as const, reason: 'ILLEGAL_MOVE' };
        }
        return { ok: true as const };
      }
      return { ok: false as const, reason: 'UNKNOWN_ACTION' };
    },

    applyAction(state: ChessState, playerId: string, action: ChessAction, nowMs: number): ChessState {
      const check = this.validateAction(state, playerId, action);
      if (!check.ok) return state;

      const actor = state.players.find((p) => p.playerId === playerId)!;

      if (action.type === 'RESIGN') {
        const winnerColor = oppositeColor(actor.color);
        const winner = getPlayerByColor(state, winnerColor);
        return {
          ...state,
          phase: 'finished',
          winnerColor,
          resultReason: 'resignation',
          lastEvent: formatResultMessage('resignation', winner, state.locale),
          lastEventAt: nowMs,
        };
      }

      // Guard against flag fall arriving before tick
      const moverColor = state.position.turn;
      const remBefore = Math.max(0, state.turnEndsAt - nowMs);
      if (remBefore <= 0) {
        const winnerColor = oppositeColor(moverColor);
        const winner = getPlayerByColor(state, winnerColor);
        return {
          ...state,
          phase: 'finished',
          clocksMs: { ...state.clocksMs, [moverColor]: 0 },
          winnerColor,
          resultReason: 'timeout',
          lastEvent: formatResultMessage('timeout', winner, state.locale),
          lastEventAt: nowMs,
        };
      }

      const { position: nextPos, san, record } = applyMove(state.position, {
        from: action.from,
        to: action.to,
        ...(action.promotion ? { promotion: action.promotion } : {}),
      });

      const nextCaptured = {
        w: [...state.captured.w],
        b: [...state.captured.b],
      };
      if (record.captured) {
        nextCaptured[moverColor] = sortCaptured([...nextCaptured[moverColor], record.captured]);
      }

      const nextHistory = [...state.moveHistory, record];
      const lastMove: ChessLastMove = {
        from: record.from,
        to: record.to,
        san,
        color: moverColor,
        isCapture: Boolean(record.captured),
        isCheck: record.isCheck,
        isCheckmate: record.isCheckmate,
      };

      const status = getGameStatus(nextPos);
      if (status !== 'playing') {
        const winnerColor = status === 'checkmate' ? moverColor : null;
        const winner = winnerColor ? getPlayerByColor(state, winnerColor) : null;
        return {
          ...state,
          phase: 'finished',
          position: nextPos,
          clocksMs: { ...state.clocksMs, [moverColor]: remBefore },
          lastMove,
          moveHistory: nextHistory,
          captured: nextCaptured,
          winnerColor,
          resultReason: status,
          lastEvent: formatResultMessage(status, winner, state.locale),
          lastEventAt: nowMs,
        };
      }

      const nextClocksMs = {
        ...state.clocksMs,
        [moverColor]: remBefore + state.incrementMs,
      };
      const nextColor = nextPos.turn;
      const isEn = state.locale === 'en';
      const checkSuffix = record.isCheck ? (isEn ? ' — Check!' : ' — Skak!') : '';

      return {
        ...state,
        position: nextPos,
        clocksMs: nextClocksMs,
        turnEndsAt: nowMs + nextClocksMs[nextColor],
        lastMove,
        moveHistory: nextHistory,
        captured: nextCaptured,
        lastEvent: `${actor.nickname}: ${san}${checkSuffix}`,
        lastEventAt: nowMs,
      };
    },

    tick(state: ChessState, dtMs: number, nowMs: number): ChessState {
      if (state.phase !== 'playing') return state;
      const activeColor = state.position.turn;
      const prevClock = state.clocksMs[activeColor];
      let rem = Math.max(0, state.turnEndsAt - nowMs);
      if (dtMs >= prevClock) rem = 0;

      if (rem > 0) {
        // 1Hz clock throttle: only emit state update across second boundaries
        if (Math.ceil(rem / 1000) === Math.ceil(prevClock / 1000)) {
          return state;
        }
        return {
          ...state,
          clocksMs: {
            ...state.clocksMs,
            [activeColor]: rem,
          },
        };
      }

      const winnerColor = oppositeColor(activeColor);
      const winner = getPlayerByColor(state, winnerColor);
      return {
        ...state,
        phase: 'finished',
        clocksMs: {
          ...state.clocksMs,
          [activeColor]: 0,
        },
        winnerColor,
        resultReason: 'timeout',
        lastEvent: formatResultMessage('timeout', winner, state.locale),
        lastEventAt: nowMs,
      };
    },

    projectStateForPlayer(state: ChessState, playerId: string | null): ChessPlayerView {
      const owner = playerId ? state.players.find((p) => p.playerId === playerId) : undefined;
      const active = getPlayerByColor(state, state.position.turn);
      const isActiveOwner =
        state.phase === 'playing' && owner !== undefined && owner.color === state.position.turn;

      const legalMoves = isActiveOwner ? getLegalMoves(state.position) : [];
      const inCheckColor = isInCheck(state.position.board, state.position.turn)
        ? state.position.turn
        : null;

      return {
        phase: state.phase,
        players: state.players.map(({ botDifficulty: _b, ...rest }) => ({ ...rest })),
        currentTurnPlayerId: active.playerId,
        turnColor: state.position.turn,
        myPlayerId: owner ? owner.playerId : null,
        myColor: owner ? owner.color : null,
        board: cloneBoard(state.position.board),
        castling: { ...state.position.castling },
        enPassant: state.position.enPassant,
        halfMoveClock: state.position.halfMoveClock,
        fullMoveNumber: state.position.fullMoveNumber,
        positionCounts: { ...state.position.positionCounts },
        legalMoves,
        lastMove: state.lastMove ? { ...state.lastMove } : null,
        inCheckColor,
        clocksMs: { ...state.clocksMs },
        turnEndsAt: state.turnEndsAt,
        moveHistory: state.moveHistory.slice(-40),
        captured: {
          w: [...state.captured.w],
          b: [...state.captured.b],
        },
        materialAdvantage: getMaterialBalance(state.position.board),
        timeControl: state.timeControl,
        incrementMs: state.incrementMs,
        winnerColor: state.winnerColor,
        resultReason: state.resultReason,
        lastEvent: state.lastEvent,
        outcome: computeChessOutcome(state),
      };
    },

    computeBotAction(
      view: ChessPlayerView,
      botId: string,
      difficulty: BotDifficulty,
      rng: () => number,
      nowMs: number,
    ): ChessAction | null {
      return botFn(view, botId, difficulty, rng, nowMs);
    },

    botCadenceMs(difficulty: BotDifficulty, rng: () => number): number {
      if (difficulty === 'easy') return randInt(rng, 700, 1300);
      if (difficulty === 'medium') return randInt(rng, 550, 1000);
      return randInt(rng, 450, 850);
    },

    getOutcome(state: ChessState): GameOutcome | null {
      return computeChessOutcome(state);
    },
  };
}

export { PIECE_VALUES };
