import {
  randInt,
  type BotDifficulty,
  type GameConfig,
  type GameDefinition,
  type GameOutcome,
  type PlayerSlot,
} from '@arenaverse/game-sdk';

export type ConnectFourVariant = 'connect4' | 'gomoku';
export type CellMark = 0 | 1 | 2;
export type PieceColor = 'coral' | 'amber' | 'cyan';

export const CONNECT4_ROWS = 6;
export const CONNECT4_COLS = 7;
export const CONNECT4_TARGET = 4;

export const GOMOKU_ROWS = 15;
export const GOMOKU_COLS = 15;
export const GOMOKU_TARGET = 5;

const TURN_MS = 20_000;

export interface ConnectFourPlayerState {
  playerId: string;
  nickname: string;
  avatarConfig: string;
  isBot: boolean;
  botDifficulty?: BotDifficulty;
  mark: 1 | 2;
  color: PieceColor;
}

export interface ConnectFourState {
  seed: number;
  variant: ConnectFourVariant;
  rows: number;
  cols: number;
  targetLen: number;
  phase: 'playing' | 'finished';
  board: CellMark[][];
  winningCells: [number, number][];
  lastMove: { row: number; col: number } | null;
  moveCount: number;
  players: ConnectFourPlayerState[];
  currentTurnIndex: number;
  turnRemainingMs: number;
  turnEndsAt: number;
  winnerId: string | null;
  isDraw: boolean;
  lastEvent: string;
  lastEventAt: number;
  locale: 'id' | 'en';
}

export interface ConnectFourPlayerView {
  variant: ConnectFourVariant;
  rows: number;
  cols: number;
  targetLen: number;
  phase: 'playing' | 'finished';
  board: CellMark[][];
  winningCells: [number, number][];
  lastMove: { row: number; col: number } | null;
  moveCount: number;
  players: Omit<ConnectFourPlayerState, 'botDifficulty'>[];
  currentTurnPlayerId: string;
  turnRemainingMs: number;
  myPlayerId: string | null;
  myMark: 1 | 2 | null;
  legalColumns: number[];
  winnerId: string | null;
  isDraw: boolean;
  lastEvent: string;
  outcome: GameOutcome | null;
}

export type ConnectFourAction =
  | { type: 'DROP_DISC'; col: number }
  | { type: 'PLACE_STONE'; row: number; col: number };

const WIN_DIRECTIONS: ReadonlyArray<[number, number]> = [
  [0, 1],
  [1, 0],
  [1, 1],
  [1, -1],
];

export function createEmptyBoard(rows: number, cols: number): CellMark[][] {
  return Array.from({ length: rows }, () => Array<CellMark>(cols).fill(0));
}

export function getLowestEmptyRow(board: CellMark[][], col: number): number {
  if (!Number.isInteger(col) || col < 0 || board.length === 0 || col >= board[0].length) {
    return -1;
  }
  for (let row = board.length - 1; row >= 0; row -= 1) {
    if (board[row][col] === 0) return row;
  }
  return -1;
}

export function getLegalColumns(board: CellMark[][], cols: number): number[] {
  const legal: number[] = [];
  if (board.length === 0) return legal;
  for (let col = 0; col < cols; col += 1) {
    if (board[0][col] === 0) legal.push(col);
  }
  return legal;
}

export function findWinningCells(
  board: CellMark[][],
  rows: number,
  cols: number,
  targetLen: number,
  playerMark: 1 | 2,
): [number, number][] {
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      if (board[r][c] !== playerMark) continue;
      for (const [dr, dc] of WIN_DIRECTIONS) {
        const endR = r + dr * (targetLen - 1);
        const endC = c + dc * (targetLen - 1);
        if (endR < 0 || endR >= rows || endC < 0 || endC >= cols) continue;

        let matched = true;
        for (let k = 1; k < targetLen; k += 1) {
          if (board[r + dr * k][c + dc * k] !== playerMark) {
            matched = false;
            break;
          }
        }
        if (matched) {
          const cells: [number, number][] = [];
          for (let k = 0; k < targetLen; k += 1) {
            cells.push([r + dr * k, c + dc * k]);
          }
          return cells;
        }
      }
    }
  }
  return [];
}

function computeOutcome(state: ConnectFourState): GameOutcome | null {
  if (state.phase !== 'finished') return null;

  if (state.isDraw || !state.winnerId) {
    return {
      rankings: state.players.map((p) => ({
        playerId: p.playerId,
        nickname: p.nickname,
        rank: 1,
        score: 50,
        isBot: p.isBot,
      })),
      matchSummary: {
        winnerId: null,
        isDraw: true,
        variant: state.variant,
        moves: state.moveCount,
      },
    };
  }

  const sorted = [...state.players].sort((a, b) => {
    if (a.playerId === state.winnerId) return -1;
    if (b.playerId === state.winnerId) return 1;
    return 0;
  });

  return {
    rankings: sorted.map((p, idx) => ({
      playerId: p.playerId,
      nickname: p.nickname,
      rank: idx + 1,
      score: p.playerId === state.winnerId ? 100 : 0,
      isBot: p.isBot,
    })),
    matchSummary: {
      winnerId: state.winnerId,
      isDraw: false,
      variant: state.variant,
      moves: state.moveCount,
    },
  };
}

function pickTimeoutAction(state: ConnectFourState): ConnectFourAction | null {
  if (state.variant === 'connect4') {
    const center = Math.floor(state.cols / 2);
    for (let offset = 0; offset < state.cols; offset += 1) {
      const candidates = offset === 0 ? [center] : [center - offset, center + offset];
      for (const col of candidates) {
        if (col >= 0 && col < state.cols && getLowestEmptyRow(state.board, col) !== -1) {
          return { type: 'DROP_DISC', col };
        }
      }
    }
    return null;
  }

  const centerR = Math.floor(state.rows / 2);
  const centerC = Math.floor(state.cols / 2);
  let best: { row: number; col: number; dist: number } | null = null;
  for (let r = 0; r < state.rows; r += 1) {
    for (let c = 0; c < state.cols; c += 1) {
      if (state.board[r][c] !== 0) continue;
      const dist = Math.abs(r - centerR) + Math.abs(c - centerC);
      if (!best || dist < best.dist) {
        best = { row: r, col: c, dist };
      }
    }
  }
  return best ? { type: 'PLACE_STONE', row: best.row, col: best.col } : null;
}

export function createConnectFourDefinition(
  botFn: (
    view: ConnectFourPlayerView,
    botId: string,
    difficulty: BotDifficulty,
    rng: () => number,
  ) => ConnectFourAction | null,
): GameDefinition<ConnectFourState, ConnectFourPlayerView, ConnectFourAction> {
  return {
    id: 'connect-four',
    profile: 'turn-based',
    tickRateHz: 2,
    minPlayers: 2,
    maxPlayers: 2,
    publicMaxPlayers: 2,
    rankedEnabled: true,
    overflowPolicy: 'spectate-rotate',

    createInitialState(players: PlayerSlot[], config: GameConfig, nowMs: number): ConnectFourState {
      const variant: ConnectFourVariant =
        config.houseRules?.variant === 'gomoku' ? 'gomoku' : 'connect4';
      const rows = variant === 'gomoku' ? GOMOKU_ROWS : CONNECT4_ROWS;
      const cols = variant === 'gomoku' ? GOMOKU_COLS : CONNECT4_COLS;
      const targetLen = variant === 'gomoku' ? GOMOKU_TARGET : CONNECT4_TARGET;
      const colors: [PieceColor, PieceColor] =
        variant === 'gomoku' ? ['coral', 'cyan'] : ['coral', 'amber'];

      const mappedPlayers: ConnectFourPlayerState[] = players.slice(0, 2).map((p, idx) => ({
        playerId: p.playerId,
        nickname: p.nickname,
        avatarConfig: p.avatarConfig,
        isBot: p.isBot,
        botDifficulty: p.botDifficulty,
        mark: (idx === 0 ? 1 : 2) as 1 | 2,
        color: colors[idx] ?? 'amber',
      }));

      const initialMsg =
        variant === 'gomoku'
          ? config.locale === 'en'
            ? 'Place a stone to begin!'
            : 'Taruh batu untuk mulai!'
          : config.locale === 'en'
            ? 'Drop a disc to begin!'
            : 'Jatuhkan keping untuk mulai!';

      return {
        seed: config.seed,
        variant,
        rows,
        cols,
        targetLen,
        phase: 'playing',
        board: createEmptyBoard(rows, cols),
        winningCells: [],
        lastMove: null,
        moveCount: 0,
        players: mappedPlayers,
        currentTurnIndex: 0,
        turnRemainingMs: TURN_MS,
        turnEndsAt: nowMs + TURN_MS,
        winnerId: null,
        isDraw: false,
        lastEvent: initialMsg,
        lastEventAt: nowMs,
        locale: config.locale,
      };
    },

    validateAction(state: ConnectFourState, playerId: string, action: ConnectFourAction) {
      if (state.phase !== 'playing') return { ok: false as const, reason: 'GAME_FINISHED' };
      const active = state.players[state.currentTurnIndex];
      if (!active || active.playerId !== playerId) {
        return { ok: false as const, reason: 'NOT_YOUR_TURN' };
      }

      if (state.variant === 'connect4') {
        if (action.type !== 'DROP_DISC') {
          return { ok: false as const, reason: 'WRONG_ACTION_TYPE' };
        }
        if (!Number.isInteger(action.col) || action.col < 0 || action.col >= state.cols) {
          return { ok: false as const, reason: 'INVALID_COLUMN' };
        }
        if (getLowestEmptyRow(state.board, action.col) === -1) {
          return { ok: false as const, reason: 'COLUMN_FULL' };
        }
        return { ok: true as const };
      }

      if (action.type !== 'PLACE_STONE') {
        return { ok: false as const, reason: 'WRONG_ACTION_TYPE' };
      }
      if (
        !Number.isInteger(action.row) ||
        !Number.isInteger(action.col) ||
        action.row < 0 ||
        action.row >= state.rows ||
        action.col < 0 ||
        action.col >= state.cols
      ) {
        return { ok: false as const, reason: 'INVALID_CELL' };
      }
      if (state.board[action.row][action.col] !== 0) {
        return { ok: false as const, reason: 'CELL_OCCUPIED' };
      }
      return { ok: true as const };
    },

    applyAction(
      state: ConnectFourState,
      playerId: string,
      action: ConnectFourAction,
      nowMs: number,
    ): ConnectFourState {
      const check = this.validateAction(state, playerId, action);
      if (!check.ok) return state;

      const me = state.players[state.currentTurnIndex];
      const nextBoard = state.board.map((row) => [...row]);
      let row = 0;
      let col = 0;

      if (action.type === 'DROP_DISC') {
        col = action.col;
        row = getLowestEmptyRow(nextBoard, col);
      } else {
        row = action.row;
        col = action.col;
      }

      nextBoard[row][col] = me.mark;
      const moveCount = state.moveCount + 1;
      const isEn = state.locale === 'en';
      const winningCells = findWinningCells(nextBoard, state.rows, state.cols, state.targetLen, me.mark);

      if (winningCells.length > 0) {
        return {
          ...state,
          phase: 'finished',
          board: nextBoard,
          winningCells,
          lastMove: { row, col },
          moveCount,
          winnerId: me.playerId,
          isDraw: false,
          turnRemainingMs: 0,
          turnEndsAt: nowMs,
          lastEvent: isEn
            ? `${me.nickname} connected ${state.targetLen}!`
            : `${me.nickname} menyambung ${state.targetLen}!`,
          lastEventAt: nowMs,
        };
      }

      if (moveCount >= state.rows * state.cols) {
        return {
          ...state,
          phase: 'finished',
          board: nextBoard,
          winningCells: [],
          lastMove: { row, col },
          moveCount,
          winnerId: null,
          isDraw: true,
          turnRemainingMs: 0,
          turnEndsAt: nowMs,
          lastEvent: isEn ? 'Board full — Draw!' : 'Papan penuh — Seri!',
          lastEventAt: nowMs,
        };
      }

      const nextTurnIndex = (state.currentTurnIndex + 1) % state.players.length;
      const eventMsg =
        state.variant === 'connect4'
          ? isEn
            ? `${me.nickname} dropped in column ${col + 1}`
            : `${me.nickname} menjatuhkan di kolom ${col + 1}`
          : isEn
            ? `${me.nickname} placed at (${row + 1}, ${col + 1})`
            : `${me.nickname} menaruh di (${row + 1}, ${col + 1})`;

      return {
        ...state,
        board: nextBoard,
        lastMove: { row, col },
        moveCount,
        currentTurnIndex: nextTurnIndex,
        turnRemainingMs: TURN_MS,
        turnEndsAt: nowMs + TURN_MS,
        lastEvent: eventMsg,
        lastEventAt: nowMs,
      };
    },

    tick(state: ConnectFourState, dtMs: number, nowMs: number): ConnectFourState {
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
      const fallback = pickTimeoutAction(state);
      if (!fallback) return state;
      return this.applyAction(state, active.playerId, fallback, nowMs);
    },

    projectStateForPlayer(state: ConnectFourState, playerId: string | null): ConnectFourPlayerView {
      const active = state.players[state.currentTurnIndex];
      const owner = playerId ? state.players.find((p) => p.playerId === playerId) : undefined;
      const legalColumns =
        state.variant === 'connect4' &&
        state.phase === 'playing' &&
        owner &&
        active &&
        owner.playerId === active.playerId
          ? getLegalColumns(state.board, state.cols)
          : [];

      return {
        variant: state.variant,
        rows: state.rows,
        cols: state.cols,
        targetLen: state.targetLen,
        phase: state.phase,
        board: state.board.map((row) => [...row]),
        winningCells: state.winningCells.map(([r, c]) => [r, c]),
        lastMove: state.lastMove ? { ...state.lastMove } : null,
        moveCount: state.moveCount,
        players: state.players.map(({ botDifficulty: _b, ...rest }) => ({ ...rest })),
        currentTurnPlayerId: active?.playerId ?? '',
        turnRemainingMs: state.turnRemainingMs,
        myPlayerId: owner ? owner.playerId : null,
        myMark: owner ? owner.mark : null,
        legalColumns,
        winnerId: state.winnerId,
        isDraw: state.isDraw,
        lastEvent: state.lastEvent,
        outcome: computeOutcome(state),
      };
    },

    computeBotAction(
      view: ConnectFourPlayerView,
      botId: string,
      difficulty: BotDifficulty,
      rng: () => number,
    ): ConnectFourAction | null {
      return botFn(view, botId, difficulty, rng);
    },

    botCadenceMs(difficulty: BotDifficulty, rng: () => number): number {
      if (difficulty === 'easy') return randInt(rng, 750, 1250);
      if (difficulty === 'medium') return randInt(rng, 520, 920);
      return randInt(rng, 380, 720);
    },

    getOutcome(state: ConnectFourState): GameOutcome | null {
      return computeOutcome(state);
    },
  };
}
