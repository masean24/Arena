import type { BotDifficulty } from '@arenaverse/game-sdk';
import {
  createConnectFourDefinition,
  getLegalColumns,
  getLowestEmptyRow,
  type CellMark,
  type ConnectFourAction,
  type ConnectFourPlayerView,
} from './core';

const AXES: ReadonlyArray<[number, number]> = [
  [0, 1],
  [1, 0],
  [1, 1],
  [1, -1],
];

const WIN_SCORE = 1_000_000;

function opponentMark(mark: 1 | 2): 1 | 2 {
  return mark === 1 ? 2 : 1;
}

function hasWinAt(
  board: CellMark[][],
  rows: number,
  cols: number,
  targetLen: number,
  row: number,
  col: number,
  mark: 1 | 2,
): boolean {
  for (const [dr, dc] of AXES) {
    let count = 1;
    let r = row + dr;
    let c = col + dc;
    while (r >= 0 && r < rows && c >= 0 && c < cols && board[r][c] === mark) {
      count += 1;
      r += dr;
      c += dc;
    }
    r = row - dr;
    c = col - dc;
    while (r >= 0 && r < rows && c >= 0 && c < cols && board[r][c] === mark) {
      count += 1;
      r -= dr;
      c -= dc;
    }
    if (count >= targetLen) return true;
  }
  return false;
}

function getOrderedColumns(cols: number): number[] {
  const center = Math.floor(cols / 2);
  const ordered: number[] = [];
  for (let offset = 0; offset < cols; offset += 1) {
    if (offset === 0) {
      ordered.push(center);
    } else {
      if (center - offset >= 0) ordered.push(center - offset);
      if (center + offset < cols) ordered.push(center + offset);
    }
  }
  return ordered;
}

function scoreConnect4Window(
  a: CellMark,
  b: CellMark,
  c: CellMark,
  d: CellMark,
  myMark: 1 | 2,
  oppMark: 1 | 2,
): number {
  let mine = 0;
  let opp = 0;
  if (a === myMark) mine += 1;
  else if (a === oppMark) opp += 1;
  if (b === myMark) mine += 1;
  else if (b === oppMark) opp += 1;
  if (c === myMark) mine += 1;
  else if (c === oppMark) opp += 1;
  if (d === myMark) mine += 1;
  else if (d === oppMark) opp += 1;

  if (mine > 0 && opp > 0) return 0;
  if (mine === 4) return 100_000;
  if (opp === 4) return -100_000;
  if (mine === 3) return 120;
  if (mine === 2) return 14;
  if (opp === 3) return -140;
  if (opp === 2) return -12;
  return 0;
}

function evaluateConnect4Board(board: CellMark[][], rows: number, cols: number, myMark: 1 | 2): number {
  const oppMark = opponentMark(myMark);
  const centerCol = Math.floor(cols / 2);
  let score = 0;

  // Center-column control bias
  for (let r = 0; r < rows; r += 1) {
    const cell = board[r][centerCol];
    if (cell === myMark) score += 6;
    else if (cell === oppMark) score -= 6;
  }

  // Horizontal windows
  for (let r = 0; r < rows; r += 1) {
    const row = board[r];
    for (let c = 0; c <= cols - 4; c += 1) {
      score += scoreConnect4Window(row[c], row[c + 1], row[c + 2], row[c + 3], myMark, oppMark);
    }
  }
  // Vertical windows
  for (let r = 0; r <= rows - 4; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      score += scoreConnect4Window(
        board[r][c],
        board[r + 1][c],
        board[r + 2][c],
        board[r + 3][c],
        myMark,
        oppMark,
      );
    }
  }
  // Diagonal down-right
  for (let r = 0; r <= rows - 4; r += 1) {
    for (let c = 0; c <= cols - 4; c += 1) {
      score += scoreConnect4Window(
        board[r][c],
        board[r + 1][c + 1],
        board[r + 2][c + 2],
        board[r + 3][c + 3],
        myMark,
        oppMark,
      );
    }
  }
  // Diagonal down-left
  for (let r = 0; r <= rows - 4; r += 1) {
    for (let c = 3; c < cols; c += 1) {
      score += scoreConnect4Window(
        board[r][c],
        board[r + 1][c - 1],
        board[r + 2][c - 2],
        board[r + 3][c - 3],
        myMark,
        oppMark,
      );
    }
  }

  return score;
}

function negamaxConnect4(
  board: CellMark[][],
  rows: number,
  cols: number,
  orderedCols: number[],
  depth: number,
  alpha: number,
  beta: number,
  playerMark: 1 | 2,
): number {
  const oppMark = opponentMark(playerMark);
  let hasMove = false;
  let best = -Infinity;
  let curAlpha = alpha;

  for (const col of orderedCols) {
    const row = getLowestEmptyRow(board, col);
    if (row === -1) continue;
    hasMove = true;

    board[row][col] = playerMark;
    if (hasWinAt(board, rows, cols, 4, row, col, playerMark)) {
      board[row][col] = 0;
      return WIN_SCORE + depth;
    }

    const score =
      depth <= 1
        ? evaluateConnect4Board(board, rows, cols, playerMark)
        : -negamaxConnect4(board, rows, cols, orderedCols, depth - 1, -beta, -curAlpha, oppMark);

    board[row][col] = 0;

    if (score > best) best = score;
    if (score > curAlpha) curAlpha = score;
    if (curAlpha >= beta) break;
  }

  if (!hasMove) return 0;
  return best;
}

function pickConnect4Move(
  view: ConnectFourPlayerView,
  myMark: 1 | 2,
  difficulty: BotDifficulty,
  rng: () => number,
): ConnectFourAction | null {
  const legal = view.legalColumns.length > 0 ? view.legalColumns : getLegalColumns(view.board, view.cols);
  if (legal.length === 0) return null;
  if (legal.length === 1) return { type: 'DROP_DISC', col: legal[0] };

  const board = view.board.map((row) => [...row]);
  const orderedCols = getOrderedColumns(view.cols).filter((c) => legal.includes(c));
  const oppMark = opponentMark(myMark);

  // Fast win-in-1 check
  for (const col of orderedCols) {
    const row = getLowestEmptyRow(board, col);
    if (row === -1) continue;
    board[row][col] = myMark;
    const winsNow = hasWinAt(board, view.rows, view.cols, 4, row, col, myMark);
    board[row][col] = 0;
    if (winsNow) return { type: 'DROP_DISC', col };
  }

  const searchDepth = difficulty === 'easy' ? 1 : difficulty === 'medium' ? 3 : 5;
  let bestCol = orderedCols[0];
  let bestScore = -Infinity;

  for (const col of orderedCols) {
    const row = getLowestEmptyRow(board, col);
    if (row === -1) continue;

    board[row][col] = myMark;
    let score =
      searchDepth === 1
        ? evaluateConnect4Board(board, view.rows, view.cols, myMark)
        : -negamaxConnect4(
            board,
            view.rows,
            view.cols,
            orderedCols,
            searchDepth - 1,
            -Infinity,
            Infinity,
            oppMark,
          );
    board[row][col] = 0;

    if (difficulty === 'easy') {
      score += (rng() - 0.5) * 32;
    }

    if (score > bestScore) {
      bestScore = score;
      bestCol = col;
    }
  }

  return { type: 'DROP_DISC', col: bestCol };
}

function getGomokuCandidates(board: CellMark[][], rows: number, cols: number): Array<[number, number]> {
  const occupied: Array<[number, number]> = [];
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      if (board[r][c] !== 0) occupied.push([r, c]);
    }
  }

  if (occupied.length === 0) {
    return [[Math.floor(rows / 2), Math.floor(cols / 2)]];
  }

  const seen = new Uint8Array(rows * cols);
  const candidates: Array<[number, number]> = [];

  for (const [sr, sc] of occupied) {
    const rMin = Math.max(0, sr - 2);
    const rMax = Math.min(rows - 1, sr + 2);
    const cMin = Math.max(0, sc - 2);
    const cMax = Math.min(cols - 1, sc + 2);
    for (let r = rMin; r <= rMax; r += 1) {
      for (let c = cMin; c <= cMax; c += 1) {
        if (board[r][c] !== 0) continue;
        const idx = r * cols + c;
        if (seen[idx]) continue;
        seen[idx] = 1;
        candidates.push([r, c]);
      }
    }
  }

  return candidates;
}

function scoreGomokuPlacement(
  board: CellMark[][],
  rows: number,
  cols: number,
  row: number,
  col: number,
  mark: 1 | 2,
): number {
  const opp = opponentMark(mark);
  let total = 0;
  let openThrees = 0;
  let fours = 0;

  for (const [dr, dc] of AXES) {
    // Contiguous run length + open ends when placing mark at (row, col)
    let pos = 0;
    let r = row + dr;
    let c = col + dc;
    while (r >= 0 && r < rows && c >= 0 && c < cols && board[r][c] === mark) {
      pos += 1;
      r += dr;
      c += dc;
    }
    const posOpen = r >= 0 && r < rows && c >= 0 && c < cols && board[r][c] === 0;

    let neg = 0;
    r = row - dr;
    c = col - dc;
    while (r >= 0 && r < rows && c >= 0 && c < cols && board[r][c] === mark) {
      neg += 1;
      r -= dr;
      c -= dc;
    }
    const negOpen = r >= 0 && r < rows && c >= 0 && c < cols && board[r][c] === 0;

    const len = 1 + pos + neg;
    const openEnds = (posOpen ? 1 : 0) + (negOpen ? 1 : 0);

    if (len >= 5) {
      total += WIN_SCORE;
    } else if (len === 4 && openEnds === 2) {
      fours += 1;
      total += 120_000;
    } else if (len === 4 && openEnds === 1) {
      fours += 1;
      total += 12_000;
    } else if (len === 3 && openEnds === 2) {
      openThrees += 1;
      total += 10_000;
    } else if (len === 3 && openEnds === 1) {
      total += 900;
    } else if (len === 2 && openEnds === 2) {
      total += 420;
    } else if (len === 2 && openEnds === 1) {
      total += 70;
    } else if (len === 1 && openEnds === 2) {
      total += 25;
    }

    // Check 5-cell windows containing (row, col) to detect broken 3/4 threats
    let bestSpanBonus = 0;
    for (let shift = -4; shift <= 0; shift += 1) {
      const startR = row + dr * shift;
      const startC = col + dc * shift;
      const endR = startR + dr * 4;
      const endC = startC + dc * 4;
      if (
        startR < 0 ||
        startR >= rows ||
        startC < 0 ||
        startC >= cols ||
        endR < 0 ||
        endR >= rows ||
        endC < 0 ||
        endC >= cols
      ) {
        continue;
      }

      let mine = 1; // virtual placement at (row, col)
      let blocked = false;
      for (let k = 0; k < 5; k += 1) {
        const cr = startR + dr * k;
        const cc = startC + dc * k;
        if (cr === row && cc === col) continue;
        const cell = board[cr][cc];
        if (cell === opp) {
          blocked = true;
          break;
        }
        if (cell === mark) mine += 1;
      }
      if (blocked) continue;

      if (mine === 4 && len < 4) bestSpanBonus = Math.max(bestSpanBonus, 5_500);
      else if (mine === 3 && len < 3) bestSpanBonus = Math.max(bestSpanBonus, 1_100);
    }
    total += bestSpanBonus;
  }

  // Fork bonuses for creating double threats
  if (fours >= 2) total += 80_000;
  else if (fours >= 1 && openThrees >= 1) total += 60_000;
  else if (openThrees >= 2) total += 40_000;

  return total;
}

function pickGomokuMove(
  view: ConnectFourPlayerView,
  myMark: 1 | 2,
  difficulty: BotDifficulty,
  rng: () => number,
): ConnectFourAction | null {
  const { rows, cols } = view;
  const board = view.board.map((row) => [...row]);
  const oppMark = opponentMark(myMark);
  const candidates = getGomokuCandidates(board, rows, cols);
  if (candidates.length === 0) return null;
  if (candidates.length === 1) {
    return { type: 'PLACE_STONE', row: candidates[0][0], col: candidates[0][1] };
  }

  // 1. Immediate win-in-1
  for (const [r, c] of candidates) {
    board[r][c] = myMark;
    const winsNow = hasWinAt(board, rows, cols, 5, r, c, myMark);
    board[r][c] = 0;
    if (winsNow) return { type: 'PLACE_STONE', row: r, col: c };
  }

  // 2. Must-block opponent 4 (win-in-1 threat)
  const urgentBlocks: Array<{ r: number; c: number; score: number }> = [];
  for (const [r, c] of candidates) {
    board[r][c] = oppMark;
    const oppWinsNow = hasWinAt(board, rows, cols, 5, r, c, oppMark);
    board[r][c] = 0;
    if (oppWinsNow) {
      const score =
        scoreGomokuPlacement(board, rows, cols, r, c, myMark) +
        scoreGomokuPlacement(board, rows, cols, r, c, oppMark);
      urgentBlocks.push({ r, c, score });
    }
  }
  if (urgentBlocks.length > 0) {
    urgentBlocks.sort((a, b) => b.score - a.score);
    return { type: 'PLACE_STONE', row: urgentBlocks[0].r, col: urgentBlocks[0].c };
  }

  // 3. Evaluate open-3 threats, offensive lines, defensive blocks, and center bias
  const centerR = Math.floor(rows / 2);
  const centerC = Math.floor(cols / 2);
  const offenseWeight = difficulty === 'hard' ? 1.1 : difficulty === 'medium' ? 1.05 : 1.0;
  const defenseWeight = difficulty === 'hard' ? 1.08 : 1.0;

  let bestMove = candidates[0];
  let bestScore = -Infinity;

  for (const [r, c] of candidates) {
    const offense = scoreGomokuPlacement(board, rows, cols, r, c, myMark);
    const defense = scoreGomokuPlacement(board, rows, cols, r, c, oppMark);
    const centerBias = (rows - (Math.abs(r - centerR) + Math.abs(c - centerC))) * 2;
    let total = offense * offenseWeight + defense * defenseWeight + centerBias;

    if (difficulty === 'easy') {
      total += (rng() - 0.5) * 350;
    }

    if (total > bestScore) {
      bestScore = total;
      bestMove = [r, c];
    }
  }

  return { type: 'PLACE_STONE', row: bestMove[0], col: bestMove[1] };
}

export function computeConnectFourBotAction(
  view: ConnectFourPlayerView,
  botId: string,
  difficulty: BotDifficulty,
  rng: () => number,
): ConnectFourAction | null {
  if (view.phase !== 'playing') return null;
  if (view.currentTurnPlayerId !== botId) return null;

  const me = view.players.find((p) => p.playerId === botId);
  if (!me) return null;

  if (view.variant === 'gomoku') {
    return pickGomokuMove(view, me.mark, difficulty, rng);
  }
  return pickConnect4Move(view, me.mark, difficulty, rng);
}

export const connectFourGame = createConnectFourDefinition(computeConnectFourBotAction);
