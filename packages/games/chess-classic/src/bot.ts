import type { BotDifficulty } from '@arenaverse/game-sdk';
import { createChessDefinition, type ChessAction, type ChessPlayerView } from './core';
import {
  cloneBoard,
  generateLegalMovesFromState,
  getPositionKey,
  isInCheck,
  isInsufficientMaterial,
  makeMoveInPlace,
  squareRow,
  unmakeMoveInPlace,
  type Board,
  type CastlingRights,
  type ChessMove,
  type PieceColor,
  type PieceType,
} from './engine';

const MATE_SCORE = 100_000;
const INFINITY_SCORE = 1_000_000;

const CP_VALUES: Record<PieceType, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20_000,
};

// Piece-square tables from White's perspective (row 0 = rank 8, row 7 = rank 1).
const PAWN_PST: readonly number[] = [
  0, 0, 0, 0, 0, 0, 0, 0,
  50, 50, 50, 50, 50, 50, 50, 50,
  10, 10, 20, 30, 30, 20, 10, 10,
  5, 5, 10, 25, 25, 10, 5, 5,
  0, 0, 0, 20, 20, 0, 0, 0,
  5, -5, -10, 0, 0, -10, -5, 5,
  5, 10, 10, -20, -20, 10, 10, 5,
  0, 0, 0, 0, 0, 0, 0, 0,
];

const KNIGHT_PST: readonly number[] = [
  -50, -40, -30, -30, -30, -30, -40, -50,
  -40, -20, 0, 0, 0, 0, -20, -40,
  -30, 0, 10, 15, 15, 10, 0, -30,
  -30, 5, 15, 20, 20, 15, 5, -30,
  -30, 0, 15, 20, 20, 15, 0, -30,
  -30, 5, 10, 15, 15, 10, 5, -30,
  -40, -20, 0, 5, 5, 0, -20, -40,
  -50, -40, -30, -30, -30, -30, -40, -50,
];

const BISHOP_PST: readonly number[] = [
  -20, -10, -10, -10, -10, -10, -10, -20,
  -10, 0, 0, 0, 0, 0, 0, -10,
  -10, 0, 5, 10, 10, 5, 0, -10,
  -10, 5, 5, 10, 10, 5, 5, -10,
  -10, 0, 10, 10, 10, 10, 0, -10,
  -10, 10, 10, 10, 10, 10, 10, -10,
  -10, 5, 0, 0, 0, 0, 5, -10,
  -20, -10, -10, -10, -10, -10, -10, -20,
];

const ROOK_PST: readonly number[] = [
  0, 0, 0, 0, 0, 0, 0, 0,
  5, 10, 10, 10, 10, 10, 10, 5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  0, 0, 0, 5, 5, 0, 0, 0,
];

const QUEEN_PST: readonly number[] = [
  -20, -10, -10, -5, -5, -10, -10, -20,
  -10, 0, 0, 0, 0, 0, 0, -10,
  -10, 0, 5, 5, 5, 5, 0, -10,
  -5, 0, 5, 5, 5, 5, 0, -5,
  0, 0, 5, 5, 5, 5, 0, -5,
  -10, 5, 5, 5, 5, 5, 0, -10,
  -10, 0, 5, 0, 0, 0, 0, -10,
  -20, -10, -10, -5, -5, -10, -10, -20,
];

const KING_MID_PST: readonly number[] = [
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -20, -30, -30, -40, -40, -30, -30, -20,
  -10, -20, -20, -20, -20, -20, -20, -10,
  20, 20, 0, 0, 0, 0, 20, 20,
  20, 30, 10, 0, 0, 10, 30, 20,
];

const PST_MAP: Record<PieceType, readonly number[]> = {
  p: PAWN_PST,
  n: KNIGHT_PST,
  b: BISHOP_PST,
  r: ROOK_PST,
  q: QUEEN_PST,
  k: KING_MID_PST,
};

/** Static evaluation from the perspective of `sideToMove`. */
export function evaluateBoard(board: Board, sideToMove: PieceColor): number {
  let score = 0;
  for (let sq = 0; sq < 64; sq += 1) {
    const p = board[sq];
    if (!p) continue;
    const pstSq = p.color === 'w' ? sq : ((7 - squareRow(sq)) << 3) | (sq & 7);
    const val = CP_VALUES[p.type] + PST_MAP[p.type][pstSq];
    score += p.color === 'w' ? val : -val;
  }
  return sideToMove === 'w' ? score : -score;
}

function scoreMoveForOrdering(board: Board, move: ChessMove, enPassant: number | null): number {
  const attacker = board[move.from];
  if (!attacker) return 0;

  let score = 0;
  const victim = board[move.to];
  if (victim) {
    // MVV-LVA: prefer capturing high-value pieces with low-value pieces
    score += 10 * CP_VALUES[victim.type] - CP_VALUES[attacker.type] + 1_000;
  } else if (attacker.type === 'p' && move.to === enPassant) {
    score += 10 * CP_VALUES.p - CP_VALUES.p + 1_000;
  }

  if (move.promotion) {
    score += CP_VALUES[move.promotion] + 500;
  }
  if (attacker.type === 'k' && Math.abs(move.to - move.from) === 2) {
    score += 120;
  }
  return score;
}

function orderMoves(board: Board, moves: ChessMove[], enPassant: number | null): ChessMove[] {
  return [...moves].sort(
    (a, b) => scoreMoveForOrdering(board, b, enPassant) - scoreMoveForOrdering(board, a, enPassant),
  );
}

function quiescence(
  board: Board,
  turn: PieceColor,
  castling: CastlingRights,
  enPassant: number | null,
  alpha: number,
  beta: number,
  qDepth: number,
): number {
  const standPat = evaluateBoard(board, turn);
  if (standPat >= beta) return beta;
  if (standPat > alpha) alpha = standPat;
  if (qDepth <= 0) return alpha;

  const captures = orderMoves(
    board,
    generateLegalMovesFromState(board, turn, castling, enPassant, true),
    enPassant,
  );

  for (let i = 0; i < captures.length; i += 1) {
    const move = captures[i];
    const { undo, nextCastling, nextEnPassant, nextTurn } = makeMoveInPlace(
      board,
      turn,
      castling,
      enPassant,
      move,
    );
    const score = -quiescence(board, nextTurn, nextCastling, nextEnPassant, -beta, -alpha, qDepth - 1);
    unmakeMoveInPlace(board, undo);

    if (score >= beta) return beta;
    if (score > alpha) alpha = score;
  }

  return alpha;
}

function negamax(
  board: Board,
  turn: PieceColor,
  castling: CastlingRights,
  enPassant: number | null,
  depth: number,
  alpha: number,
  beta: number,
  ply: number,
  useQuiescence: boolean,
): number {
  if (isInsufficientMaterial(board)) return 0;

  const moves = generateLegalMovesFromState(board, turn, castling, enPassant, false);
  if (moves.length === 0) {
    return isInCheck(board, turn) ? -(MATE_SCORE - ply) : 0;
  }

  if (depth <= 0) {
    if (useQuiescence && !isInCheck(board, turn)) {
      return quiescence(board, turn, castling, enPassant, alpha, beta, 2);
    }
    return evaluateBoard(board, turn);
  }

  const ordered = orderMoves(board, moves, enPassant);
  let best = -INFINITY_SCORE;

  for (let i = 0; i < ordered.length; i += 1) {
    const move = ordered[i];
    const { undo, nextCastling, nextEnPassant, nextTurn } = makeMoveInPlace(
      board,
      turn,
      castling,
      enPassant,
      move,
    );
    const score = -negamax(
      board,
      nextTurn,
      nextCastling,
      nextEnPassant,
      depth - 1,
      -beta,
      -alpha,
      ply + 1,
      useQuiescence,
    );
    unmakeMoveInPlace(board, undo);

    if (score > best) best = score;
    if (score > alpha) alpha = score;
    if (alpha >= beta) break;
  }

  return best;
}

export function computeChessBotAction(
  view: ChessPlayerView,
  botId: string,
  difficulty: BotDifficulty,
  rng: () => number,
): ChessAction | null {
  if (view.phase !== 'playing') return null;
  if (view.currentTurnPlayerId !== botId) return null;
  if (view.legalMoves.length === 0) return null;

  if (view.legalMoves.length === 1) {
    const only = view.legalMoves[0];
    return {
      type: 'MOVE',
      from: only.from,
      to: only.to,
      ...(only.promotion ? { promotion: only.promotion } : {}),
    };
  }

  const depth = difficulty === 'easy' ? 1 : difficulty === 'medium' ? 2 : 3;
  const useQuiescence = difficulty === 'hard';
  const board = cloneBoard(view.board);
  const ordered = orderMoves(board, view.legalMoves, view.enPassant);

  // Lightly shuffle equal-ordering candidates via rng for natural variety without weakening search
  const tiesAdjusted = [...ordered];
  for (let i = tiesAdjusted.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    if (j !== i && scoreMoveForOrdering(board, tiesAdjusted[i], view.enPassant) === scoreMoveForOrdering(board, tiesAdjusted[j], view.enPassant)) {
      const tmp = tiesAdjusted[i];
      tiesAdjusted[i] = tiesAdjusted[j];
      tiesAdjusted[j] = tmp;
    }
  }

  const scored: Array<{ move: ChessMove; score: number }> = [];
  let alpha = -INFINITY_SCORE;
  let bestScore = -INFINITY_SCORE;
  let bestMove = tiesAdjusted[0];
  const beta = INFINITY_SCORE;

  for (let i = 0; i < tiesAdjusted.length; i += 1) {
    const move = tiesAdjusted[i];
    const { undo, nextCastling, nextEnPassant, nextTurn } = makeMoveInPlace(
      board,
      view.turnColor,
      view.castling,
      view.enPassant,
      move,
    );

    let score: number;
    const nextKey = getPositionKey({
      board,
      turn: nextTurn,
      castling: nextCastling,
      enPassant: nextEnPassant,
    });
    const immediateMoves = generateLegalMovesFromState(board, nextTurn, nextCastling, nextEnPassant, false);

    if (immediateMoves.length === 0) {
      score = isInCheck(board, nextTurn) ? MATE_SCORE - 1 : 0;
    } else if (isInsufficientMaterial(board) || (view.positionCounts[nextKey] ?? 0) >= 2) {
      score = 0;
    } else if (depth === 1) {
      score = -evaluateBoard(board, nextTurn);
    } else {
      // Only tighten alpha window for medium/hard; easy needs accurate top-3 ranking
      const searchAlpha = difficulty === 'easy' ? -INFINITY_SCORE : alpha;
      score = -negamax(
        board,
        nextTurn,
        nextCastling,
        nextEnPassant,
        depth - 1,
        -beta,
        -searchAlpha,
        1,
        useQuiescence,
      );
      if (difficulty !== 'easy' && score > alpha) {
        alpha = score;
      }
    }

    unmakeMoveInPlace(board, undo);
    scored.push({ move, score });
    if (score > bestScore) {
      bestScore = score;
      bestMove = move;
    }
  }

  let chosen = bestMove;
  if (difficulty === 'easy') {
    scored.sort((a, b) => b.score - a.score);
    const poolSize = Math.min(3, scored.length);
    // Still take immediate mate-in-1 if clearly forced at top, otherwise pick from top 3
    if (scored[0].score < MATE_SCORE - 10) {
      const pick = Math.floor(rng() * poolSize);
      chosen = scored[pick].move;
    } else {
      chosen = scored[0].move;
    }
  }

  return {
    type: 'MOVE',
    from: chosen.from,
    to: chosen.to,
    ...(chosen.promotion ? { promotion: chosen.promotion } : {}),
  };
}

export const chessClassicGame = createChessDefinition(computeChessBotAction);
