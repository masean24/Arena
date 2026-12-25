import { describe, expect, it } from 'vitest';
import { createMulberry32, type PlayerSlot } from '@arenaverse/game-sdk';
import {
  CONNECT4_COLS,
  CONNECT4_ROWS,
  GOMOKU_COLS,
  GOMOKU_ROWS,
  findWinningCells,
  getLowestEmptyRow,
  type ConnectFourState,
} from './core';
import { connectFourGame } from './bot';

const PLAYERS: PlayerSlot[] = [
  { playerId: 'p1', nickname: 'Alice', avatarConfig: '{}', isBot: false, seatIndex: 0 },
  { playerId: 'p2', nickname: 'Bob', avatarConfig: '{}', isBot: false, seatIndex: 1 },
];

describe('@arenaverse/game-connect-four', () => {
  it('stacks discs with gravity and rejects full columns', () => {
    let state = connectFourGame.createInitialState(
      PLAYERS,
      { seed: 1, locale: 'en', mode: 'party' },
      1000,
    );

    expect(state.variant).toBe('connect4');
    expect(getLowestEmptyRow(state.board, 3)).toBe(CONNECT4_ROWS - 1);

    state = connectFourGame.applyAction(state, 'p1', { type: 'DROP_DISC', col: 3 }, 1100);
    expect(state.board[5][3]).toBe(1);
    expect(state.lastMove).toEqual({ row: 5, col: 3 });

    state = connectFourGame.applyAction(state, 'p2', { type: 'DROP_DISC', col: 3 }, 1200);
    expect(state.board[4][3]).toBe(2);
    expect(getLowestEmptyRow(state.board, 3)).toBe(3);

    // Fill remaining 4 rows in column 3
    for (let i = 0; i < 4; i += 1) {
      const pid = i % 2 === 0 ? 'p1' : 'p2';
      state = connectFourGame.applyAction(state, pid, { type: 'DROP_DISC', col: 3 }, 1300 + i * 100);
    }

    expect(getLowestEmptyRow(state.board, 3)).toBe(-1);
    expect(connectFourGame.validateAction(state, 'p1', { type: 'DROP_DISC', col: 3 })).toEqual({
      ok: false,
      reason: 'COLUMN_FULL',
    });
  });

  it('detects horizontal, vertical, and both diagonal 4-in-a-row wins', () => {
    // Horizontal
    let state = connectFourGame.createInitialState(
      PLAYERS,
      { seed: 2, locale: 'en', mode: 'party' },
      0,
    );
    state = connectFourGame.applyAction(state, 'p1', { type: 'DROP_DISC', col: 0 }, 10);
    state = connectFourGame.applyAction(state, 'p2', { type: 'DROP_DISC', col: 0 }, 20);
    state = connectFourGame.applyAction(state, 'p1', { type: 'DROP_DISC', col: 1 }, 30);
    state = connectFourGame.applyAction(state, 'p2', { type: 'DROP_DISC', col: 1 }, 40);
    state = connectFourGame.applyAction(state, 'p1', { type: 'DROP_DISC', col: 2 }, 50);
    state = connectFourGame.applyAction(state, 'p2', { type: 'DROP_DISC', col: 2 }, 60);
    state = connectFourGame.applyAction(state, 'p1', { type: 'DROP_DISC', col: 3 }, 70);

    expect(state.phase).toBe('finished');
    expect(state.winnerId).toBe('p1');
    expect(state.winningCells).toEqual([
      [5, 0],
      [5, 1],
      [5, 2],
      [5, 3],
    ]);
    expect(connectFourGame.getOutcome(state)?.rankings).toEqual([
      expect.objectContaining({ playerId: 'p1', rank: 1 }),
      expect.objectContaining({ playerId: 'p2', rank: 2 }),
    ]);

    // Vertical
    let vState = connectFourGame.createInitialState(
      PLAYERS,
      { seed: 3, locale: 'id', mode: 'party' },
      0,
    );
    for (let i = 0; i < 3; i += 1) {
      vState = connectFourGame.applyAction(vState, 'p1', { type: 'DROP_DISC', col: 2 }, i * 10);
      vState = connectFourGame.applyAction(vState, 'p2', { type: 'DROP_DISC', col: 4 }, i * 10 + 5);
    }
    vState = connectFourGame.applyAction(vState, 'p1', { type: 'DROP_DISC', col: 2 }, 100);
    expect(vState.phase).toBe('finished');
    expect(vState.winningCells).toEqual([
      [2, 2],
      [3, 2],
      [4, 2],
      [5, 2],
    ]);

    // Diagonal ascending (/) and descending (\) helper checks
    const d1 = connectFourGame.createInitialState(PLAYERS, { seed: 4, locale: 'en', mode: 'party' }, 0);
    d1.board[5][0] = 1;
    d1.board[4][1] = 1;
    d1.board[3][2] = 1;
    d1.board[2][3] = 1;
    expect(findWinningCells(d1.board, CONNECT4_ROWS, CONNECT4_COLS, 4, 1)).toEqual([
      [2, 3],
      [3, 2],
      [4, 1],
      [5, 0],
    ]);

    const d2 = connectFourGame.createInitialState(PLAYERS, { seed: 5, locale: 'en', mode: 'party' }, 0);
    d2.board[1][1] = 2;
    d2.board[2][2] = 2;
    d2.board[3][3] = 2;
    d2.board[4][4] = 2;
    expect(findWinningCells(d2.board, CONNECT4_ROWS, CONNECT4_COLS, 4, 2)).toEqual([
      [1, 1],
      [2, 2],
      [3, 3],
      [4, 4],
    ]);
  });

  it('produces tied rank-1 draw outcome when Connect 4 board fills with no winner', () => {
    const state: ConnectFourState = connectFourGame.createInitialState(
      PLAYERS,
      { seed: 6, locale: 'en', mode: 'party' },
      0,
    );
    // Construct a known draw pattern leaving only (0, 6) empty for p2's final move.
    state.board = [
      [1, 1, 2, 1, 1, 2, 0],
      [2, 2, 1, 2, 2, 1, 1],
      [1, 1, 2, 1, 1, 2, 2],
      [2, 2, 1, 2, 2, 1, 1],
      [1, 1, 2, 1, 1, 2, 2],
      [2, 2, 1, 2, 2, 1, 1],
    ];
    expect(findWinningCells(state.board, CONNECT4_ROWS, CONNECT4_COLS, 4, 1)).toEqual([]);
    expect(findWinningCells(state.board, CONNECT4_ROWS, CONNECT4_COLS, 4, 2)).toEqual([]);
    state.moveCount = 41;
    state.currentTurnIndex = 1;

    const next = connectFourGame.applyAction(state, 'p2', { type: 'DROP_DISC', col: 6 }, 500);
    expect(next.phase).toBe('finished');
    expect(next.isDraw).toBe(true);
    expect(next.winnerId).toBeNull();
    const outcome = connectFourGame.getOutcome(next);
    expect(outcome?.rankings.map((r) => r.rank)).toEqual([1, 1]);
  });

  it('supports Gomoku 15x15 variant and requires 5-in-a-row', () => {
    let state = connectFourGame.createInitialState(
      PLAYERS,
      { seed: 7, locale: 'en', mode: 'party', houseRules: { variant: 'gomoku' } },
      0,
    );
    expect(state.variant).toBe('gomoku');
    expect(state.rows).toBe(GOMOKU_ROWS);
    expect(state.cols).toBe(GOMOKU_COLS);
    expect(state.targetLen).toBe(5);

    // Wrong action type rejected
    expect(connectFourGame.validateAction(state, 'p1', { type: 'DROP_DISC', col: 0 }).ok).toBe(false);

    // Build 4-in-a-row for p1 — must NOT finish yet
    for (let i = 0; i < 4; i += 1) {
      state = connectFourGame.applyAction(state, 'p1', { type: 'PLACE_STONE', row: 7, col: 4 + i }, i * 10);
      state = connectFourGame.applyAction(state, 'p2', { type: 'PLACE_STONE', row: 8, col: 4 + i }, i * 10 + 5);
    }
    expect(state.phase).toBe('playing');

    // Occupied cell rejected
    expect(connectFourGame.validateAction(state, 'p1', { type: 'PLACE_STONE', row: 7, col: 4 })).toEqual({
      ok: false,
      reason: 'CELL_OCCUPIED',
    });

    // 5th stone wins!
    state = connectFourGame.applyAction(state, 'p1', { type: 'PLACE_STONE', row: 7, col: 8 }, 200);
    expect(state.phase).toBe('finished');
    expect(state.winnerId).toBe('p1');
    expect(state.winningCells).toHaveLength(5);
  });

  it('throttles tick updates at 1Hz and auto-plays a legal move on timeout', () => {
    const start = connectFourGame.createInitialState(
      PLAYERS,
      { seed: 8, locale: 'en', mode: 'party' },
      1000,
    );

    // Within same ceiling second (20_000 -> 19_600, ceil = 20) -> exact same reference
    const sameRef = connectFourGame.tick!(start, 400, 1400);
    expect(sameRef).toBe(start);

    // Crossing second boundary (20_000 -> 18_900, ceil = 19) -> updates turnRemainingMs
    const ticked = connectFourGame.tick!(start, 1100, 2100);
    expect(ticked).not.toBe(start);
    expect(ticked.turnRemainingMs).toBe(18_900);

    // Synthetic timeout test (dtMs >= turnRemainingMs even if nowMs unchanged)
    const timedOut = connectFourGame.tick!(ticked, ticked.turnRemainingMs, 2100);
    expect(timedOut.moveCount).toBe(1);
    expect(timedOut.currentTurnIndex).toBe(1);
  });

  it('bot takes winning move and blocks immediate threat in Connect 4', () => {
    const rng = createMulberry32(42);

    // Winning move for bot (p1 = mark 1)
    const winState = connectFourGame.createInitialState(
      PLAYERS,
      { seed: 9, locale: 'en', mode: 'solo' },
      0,
    );
    winState.board[5][0] = 1;
    winState.board[5][1] = 1;
    winState.board[5][2] = 1;
    const winView = connectFourGame.projectStateForPlayer(winState, 'p1');
    expect(connectFourGame.computeBotAction(winView, 'p1', 'hard', rng, 0)).toEqual({
      type: 'DROP_DISC',
      col: 3,
    });

    // Immediate threat block for bot (p2 = mark 2)
    const blockState = connectFourGame.createInitialState(
      PLAYERS,
      { seed: 10, locale: 'en', mode: 'solo' },
      0,
    );
    blockState.currentTurnIndex = 1;
    blockState.board[5][2] = 1;
    blockState.board[4][2] = 1;
    blockState.board[3][2] = 1;
    const blockView = connectFourGame.projectStateForPlayer(blockState, 'p2');
    expect(connectFourGame.computeBotAction(blockView, 'p2', 'medium', rng, 0)).toEqual({
      type: 'DROP_DISC',
      col: 2,
    });
    expect(connectFourGame.computeBotAction(blockView, 'p2', 'hard', rng, 0)).toEqual({
      type: 'DROP_DISC',
      col: 2,
    });
  });

  it('bot opens center, takes winning move, and blocks immediate threat in Gomoku', () => {
    const rng = createMulberry32(99);

    const empty = connectFourGame.createInitialState(
      PLAYERS,
      { seed: 11, locale: 'en', mode: 'solo', houseRules: { variant: 'gomoku' } },
      0,
    );
    const emptyView = connectFourGame.projectStateForPlayer(empty, 'p1');
    expect(connectFourGame.computeBotAction(emptyView, 'p1', 'medium', rng, 0)).toEqual({
      type: 'PLACE_STONE',
      row: 7,
      col: 7,
    });

    // Winning 5-in-a-row move for p1
    const winState = connectFourGame.createInitialState(
      PLAYERS,
      { seed: 12, locale: 'en', mode: 'solo', houseRules: { variant: 'gomoku' } },
      0,
    );
    winState.board[7][4] = 1;
    winState.board[7][5] = 1;
    winState.board[7][6] = 1;
    winState.board[7][7] = 1;
    const winView = connectFourGame.projectStateForPlayer(winState, 'p1');
    const winAction = connectFourGame.computeBotAction(winView, 'p1', 'hard', rng, 0);
    expect(winAction?.type).toBe('PLACE_STONE');
    if (winAction?.type === 'PLACE_STONE') {
      expect(winAction.row).toBe(7);
      expect([3, 8]).toContain(winAction.col);
    }

    // Must-block opponent 4-in-a-row (one side already blocked at col 3)
    const blockState = connectFourGame.createInitialState(
      PLAYERS,
      { seed: 13, locale: 'en', mode: 'solo', houseRules: { variant: 'gomoku' } },
      0,
    );
    blockState.currentTurnIndex = 1;
    blockState.board[7][3] = 2; // blocked left end
    blockState.board[7][4] = 1;
    blockState.board[7][5] = 1;
    blockState.board[7][6] = 1;
    blockState.board[7][7] = 1;
    const blockView = connectFourGame.projectStateForPlayer(blockState, 'p2');
    expect(connectFourGame.computeBotAction(blockView, 'p2', 'hard', rng, 0)).toEqual({
      type: 'PLACE_STONE',
      row: 7,
      col: 8,
    });
  });
});
