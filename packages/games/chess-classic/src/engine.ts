export type PieceColor = 'w' | 'b';
export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
export type PromotionPiece = 'q' | 'r' | 'b' | 'n';

export interface Piece {
  color: PieceColor;
  type: PieceType;
}

/** 64-element board where index = row * 8 + col (row 0 = rank 8, col 0 = file a). */
export type Board = (Piece | null)[];

export interface CastlingRights {
  wK: boolean;
  wQ: boolean;
  bK: boolean;
  bQ: boolean;
}

export interface ChessMove {
  from: number;
  to: number;
  promotion?: PromotionPiece;
}

export interface ChessMoveRecord {
  from: number;
  to: number;
  promotion?: PromotionPiece;
  san: string;
  color: PieceColor;
  piece: PieceType;
  captured?: PieceType;
  isCheck: boolean;
  isCheckmate: boolean;
  isCastle?: 'K' | 'Q';
  isEnPassant?: boolean;
}

export type ChessGameStatus =
  | 'playing'
  | 'checkmate'
  | 'stalemate'
  | 'draw_threefold'
  | 'draw_fifty_move'
  | 'draw_insufficient';

export interface ChessPosition {
  board: Board;
  turn: PieceColor;
  castling: CastlingRights;
  enPassant: number | null;
  halfMoveClock: number;
  fullMoveNumber: number;
  positionCounts: Record<string, number>;
}

export interface SearchUndo {
  from: number;
  to: number;
  movedPiece: Piece;
  capturedPiece: Piece | null;
  capturedSq: number;
  prevCastling: CastlingRights;
  prevEnPassant: number | null;
  prevTurn: PieceColor;
  rookFrom: number;
  rookTo: number;
  isPromotion: boolean;
}

export const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
export const PROMOTION_PIECES: readonly PromotionPiece[] = ['q', 'r', 'b', 'n'];

export const PIECE_VALUES: Record<PieceType, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

const KNIGHT_OFFSETS: readonly (readonly [number, number])[] = [
  [-2, -1],
  [-2, 1],
  [-1, -2],
  [-1, 2],
  [1, -2],
  [1, 2],
  [2, -1],
  [2, 1],
];

const KING_OFFSETS: readonly (readonly [number, number])[] = [
  [-1, -1],
  [-1, 0],
  [-1, 1],
  [0, -1],
  [0, 1],
  [1, -1],
  [1, 0],
  [1, 1],
];

const BISHOP_DIRS: readonly (readonly [number, number])[] = [
  [-1, -1],
  [-1, 1],
  [1, -1],
  [1, 1],
];

const ROOK_DIRS: readonly (readonly [number, number])[] = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

export function oppositeColor(color: PieceColor): PieceColor {
  return color === 'w' ? 'b' : 'w';
}

export function squareRow(sq: number): number {
  return sq >> 3;
}

export function squareCol(sq: number): number {
  return sq & 7;
}

export function toSquare(row: number, col: number): number {
  return (row << 3) | col;
}

export function inBounds(row: number, col: number): boolean {
  return row >= 0 && row < 8 && col >= 0 && col < 8;
}

export function squareToAlgebraic(sq: number): string {
  const row = squareRow(sq);
  const col = squareCol(sq);
  return `${FILES[col]}${8 - row}`;
}

export function algebraicToSquare(alg: string): number {
  if (alg.length !== 2) throw new Error(`Invalid algebraic square: ${alg}`);
  const col = FILES.indexOf(alg[0] as (typeof FILES)[number]);
  const rank = Number(alg[1]);
  if (col < 0 || !Number.isInteger(rank) || rank < 1 || rank > 8) {
    throw new Error(`Invalid algebraic square: ${alg}`);
  }
  return toSquare(8 - rank, col);
}

export function cloneBoard(board: Board): Board {
  return board.map((p) => (p ? { color: p.color, type: p.type } : null));
}

export function clonePosition(pos: ChessPosition): ChessPosition {
  return {
    board: cloneBoard(pos.board),
    turn: pos.turn,
    castling: { ...pos.castling },
    enPassant: pos.enPassant,
    halfMoveClock: pos.halfMoveClock,
    fullMoveNumber: pos.fullMoveNumber,
    positionCounts: { ...pos.positionCounts },
  };
}

function encodeBoardPlacement(board: Board): string {
  const ranks: string[] = [];
  for (let row = 0; row < 8; row += 1) {
    let empty = 0;
    let rankStr = '';
    for (let col = 0; col < 8; col += 1) {
      const piece = board[toSquare(row, col)];
      if (!piece) {
        empty += 1;
      } else {
        if (empty > 0) {
          rankStr += String(empty);
          empty = 0;
        }
        rankStr += piece.color === 'w' ? piece.type.toUpperCase() : piece.type;
      }
    }
    if (empty > 0) rankStr += String(empty);
    ranks.push(rankStr);
  }
  return ranks.join('/');
}

function encodeCastling(c: CastlingRights): string {
  let out = '';
  if (c.wK) out += 'K';
  if (c.wQ) out += 'Q';
  if (c.bK) out += 'k';
  if (c.bQ) out += 'q';
  return out || '-';
}

export function findKing(board: Board, color: PieceColor): number {
  for (let i = 0; i < 64; i += 1) {
    const p = board[i];
    if (p && p.color === color && p.type === 'k') return i;
  }
  return -1;
}

export function isSquareAttacked(board: Board, sq: number, byColor: PieceColor): boolean {
  const row = squareRow(sq);
  const col = squareCol(sq);

  // Pawns: white moves up (row decreases), so white pawns attack from row + 1
  const pawnRow = byColor === 'w' ? row + 1 : row - 1;
  if (pawnRow >= 0 && pawnRow < 8) {
    if (col - 1 >= 0) {
      const p = board[toSquare(pawnRow, col - 1)];
      if (p && p.color === byColor && p.type === 'p') return true;
    }
    if (col + 1 < 8) {
      const p = board[toSquare(pawnRow, col + 1)];
      if (p && p.color === byColor && p.type === 'p') return true;
    }
  }

  // Knights
  for (let i = 0; i < 8; i += 1) {
    const nr = row + KNIGHT_OFFSETS[i][0];
    const nc = col + KNIGHT_OFFSETS[i][1];
    if (inBounds(nr, nc)) {
      const p = board[toSquare(nr, nc)];
      if (p && p.color === byColor && p.type === 'n') return true;
    }
  }

  // King
  for (let i = 0; i < 8; i += 1) {
    const kr = row + KING_OFFSETS[i][0];
    const kc = col + KING_OFFSETS[i][1];
    if (inBounds(kr, kc)) {
      const p = board[toSquare(kr, kc)];
      if (p && p.color === byColor && p.type === 'k') return true;
    }
  }

  // Bishops / Queens (diagonals)
  for (let i = 0; i < 4; i += 1) {
    const dr = BISHOP_DIRS[i][0];
    const dc = BISHOP_DIRS[i][1];
    let r = row + dr;
    let c = col + dc;
    while (inBounds(r, c)) {
      const p = board[toSquare(r, c)];
      if (p) {
        if (p.color === byColor && (p.type === 'b' || p.type === 'q')) return true;
        break;
      }
      r += dr;
      c += dc;
    }
  }

  // Rooks / Queens (orthogonals)
  for (let i = 0; i < 4; i += 1) {
    const dr = ROOK_DIRS[i][0];
    const dc = ROOK_DIRS[i][1];
    let r = row + dr;
    let c = col + dc;
    while (inBounds(r, c)) {
      const p = board[toSquare(r, c)];
      if (p) {
        if (p.color === byColor && (p.type === 'r' || p.type === 'q')) return true;
        break;
      }
      r += dr;
      c += dc;
    }
  }

  return false;
}

export function isInCheck(board: Board, color: PieceColor): boolean {
  const kingSq = findKing(board, color);
  if (kingSq === -1) return false;
  return isSquareAttacked(board, kingSq, oppositeColor(color));
}

function isEnPassantLegal(
  board: Board,
  turn: PieceColor,
  fromSq: number,
  enPassantSq: number,
): boolean {
  const fromRow = squareRow(fromSq);
  const epCol = squareCol(enPassantSq);
  const capturedSq = toSquare(fromRow, epCol);
  const movedPawn = board[fromSq];
  const capturedPawn = board[capturedSq];
  if (!movedPawn || movedPawn.color !== turn || movedPawn.type !== 'p') return false;
  if (!capturedPawn || capturedPawn.color === turn || capturedPawn.type !== 'p') return false;

  board[enPassantSq] = movedPawn;
  board[fromSq] = null;
  board[capturedSq] = null;
  const safe = !isInCheck(board, turn);
  board[fromSq] = movedPawn;
  board[enPassantSq] = null;
  board[capturedSq] = capturedPawn;
  return safe;
}

function hasValidEnPassant(
  board: Board,
  turn: PieceColor,
  enPassant: number | null,
): boolean {
  if (enPassant === null) return false;
  const epRow = squareRow(enPassant);
  const epCol = squareCol(enPassant);
  const pawnRow = turn === 'w' ? epRow + 1 : epRow - 1;
  if (pawnRow < 0 || pawnRow >= 8) return false;

  for (const dc of [-1, 1]) {
    const pc = epCol + dc;
    if (pc < 0 || pc >= 8) continue;
    const fromSq = toSquare(pawnRow, pc);
    const p = board[fromSq];
    if (p && p.color === turn && p.type === 'p') {
      if (isEnPassantLegal(board, turn, fromSq, enPassant)) return true;
    }
  }
  return false;
}

/**
 * Canonical position key per FIDE rules:
 * piece placement + side to move + castling rights + en passant square ONLY if legally capturable.
 */
export function getPositionKey(
  pos: Pick<ChessPosition, 'board' | 'turn' | 'castling' | 'enPassant'>,
): string {
  const placement = encodeBoardPlacement(pos.board);
  const castling = encodeCastling(pos.castling);
  const ep =
    pos.enPassant !== null && hasValidEnPassant(pos.board, pos.turn, pos.enPassant)
      ? squareToAlgebraic(pos.enPassant)
      : '-';
  return `${placement} ${pos.turn} ${castling} ${ep}`;
}

export function toFen(pos: ChessPosition): string {
  const placement = encodeBoardPlacement(pos.board);
  const castling = encodeCastling(pos.castling);
  const ep = pos.enPassant !== null ? squareToAlgebraic(pos.enPassant) : '-';
  return `${placement} ${pos.turn} ${castling} ${ep} ${pos.halfMoveClock} ${pos.fullMoveNumber}`;
}

export function parseFen(fen: string): ChessPosition {
  const parts = fen.trim().split(/\s+/);
  if (parts.length < 4) {
    throw new Error(`Invalid FEN: ${fen}`);
  }
  const [placement, turnStr, castleStr, epStr, halfStr = '0', fullStr = '1'] = parts;
  const ranks = placement.split('/');
  if (ranks.length !== 8) {
    throw new Error(`Invalid FEN ranks: ${fen}`);
  }

  const board: Board = new Array(64).fill(null);
  for (let row = 0; row < 8; row += 1) {
    let col = 0;
    for (const ch of ranks[row]) {
      if (ch >= '1' && ch <= '8') {
        col += Number(ch);
      } else {
        const lower = ch.toLowerCase();
        if (!'pnbrqk'.includes(lower) || col >= 8) {
          throw new Error(`Invalid FEN piece '${ch}' in ${fen}`);
        }
        board[toSquare(row, col)] = {
          color: ch === lower ? 'b' : 'w',
          type: lower as PieceType,
        };
        col += 1;
      }
    }
    if (col !== 8) {
      throw new Error(`Invalid FEN rank width in ${fen}`);
    }
  }

  const turn: PieceColor = turnStr === 'b' ? 'b' : 'w';
  const castling: CastlingRights = {
    wK: castleStr.includes('K'),
    wQ: castleStr.includes('Q'),
    bK: castleStr.includes('k'),
    bQ: castleStr.includes('q'),
  };
  const enPassant = epStr === '-' ? null : algebraicToSquare(epStr);
  const halfMoveClock = Number(halfStr) || 0;
  const fullMoveNumber = Math.max(1, Number(fullStr) || 1);

  const pos: ChessPosition = {
    board,
    turn,
    castling,
    enPassant,
    halfMoveClock,
    fullMoveNumber,
    positionCounts: {},
  };
  pos.positionCounts[getPositionKey(pos)] = 1;
  return pos;
}

export const INITIAL_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export function createInitialPosition(): ChessPosition {
  return parseFen(INITIAL_FEN);
}

/**
 * In-place move application for fast legality checks and alpha-beta search.
 * Must always be paired with `unmakeMoveInPlace`.
 */
export function makeMoveInPlace(
  board: Board,
  turn: PieceColor,
  castling: CastlingRights,
  enPassant: number | null,
  move: ChessMove,
): { undo: SearchUndo; nextCastling: CastlingRights; nextEnPassant: number | null; nextTurn: PieceColor } {
  const movedPiece = board[move.from]!;
  const prevCastling: CastlingRights = {
    wK: castling.wK,
    wQ: castling.wQ,
    bK: castling.bK,
    bQ: castling.bQ,
  };

  let capturedSq = move.to;
  let capturedPiece = board[move.to];
  let nextEnPassant: number | null = null;
  let rookFrom = -1;
  let rookTo = -1;
  const isPromotion = Boolean(move.promotion && movedPiece.type === 'p');

  // En passant capture removes enemy pawn beside the moving pawn
  if (movedPiece.type === 'p' && move.to === enPassant && capturedPiece === null) {
    capturedSq = toSquare(squareRow(move.from), squareCol(move.to));
    capturedPiece = board[capturedSq];
    board[capturedSq] = null;
  }

  // Move piece
  board[move.from] = null;
  board[move.to] = isPromotion ? { color: turn, type: move.promotion! } : movedPiece;

  // Double pawn push sets en passant target
  if (movedPiece.type === 'p' && Math.abs(move.to - move.from) === 16) {
    nextEnPassant = (move.from + move.to) >> 1;
  }

  // Castling moves the rook as well
  if (movedPiece.type === 'k') {
    if (move.from === 60 && move.to === 62) {
      rookFrom = 63;
      rookTo = 61;
    } else if (move.from === 60 && move.to === 58) {
      rookFrom = 56;
      rookTo = 59;
    } else if (move.from === 4 && move.to === 6) {
      rookFrom = 7;
      rookTo = 5;
    } else if (move.from === 4 && move.to === 2) {
      rookFrom = 0;
      rookTo = 3;
    }
    if (rookFrom !== -1) {
      board[rookTo] = board[rookFrom];
      board[rookFrom] = null;
    }
  }

  // Update castling rights
  const nextCastling: CastlingRights = {
    wK: castling.wK,
    wQ: castling.wQ,
    bK: castling.bK,
    bQ: castling.bQ,
  };
  if (movedPiece.type === 'k') {
    if (turn === 'w') {
      nextCastling.wK = false;
      nextCastling.wQ = false;
    } else {
      nextCastling.bK = false;
      nextCastling.bQ = false;
    }
  }
  if (move.from === 63 || move.to === 63) nextCastling.wK = false;
  if (move.from === 56 || move.to === 56) nextCastling.wQ = false;
  if (move.from === 7 || move.to === 7) nextCastling.bK = false;
  if (move.from === 0 || move.to === 0) nextCastling.bQ = false;

  return {
    undo: {
      from: move.from,
      to: move.to,
      movedPiece,
      capturedPiece,
      capturedSq,
      prevCastling,
      prevEnPassant: enPassant,
      prevTurn: turn,
      rookFrom,
      rookTo,
      isPromotion,
    },
    nextCastling,
    nextEnPassant,
    nextTurn: oppositeColor(turn),
  };
}

export function unmakeMoveInPlace(board: Board, undo: SearchUndo): void {
  if (undo.rookFrom !== -1) {
    board[undo.rookFrom] = board[undo.rookTo];
    board[undo.rookTo] = null;
  }
  board[undo.from] = undo.movedPiece;
  board[undo.to] = null;
  if (undo.capturedPiece !== null) {
    board[undo.capturedSq] = undo.capturedPiece;
  }
}

export function generateLegalMovesFromState(
  board: Board,
  turn: PieceColor,
  castling: CastlingRights,
  enPassant: number | null,
  onlyCaptures = false,
): ChessMove[] {
  const opp = oppositeColor(turn);
  const pseudo: ChessMove[] = [];

  for (let sq = 0; sq < 64; sq += 1) {
    const piece = board[sq];
    if (!piece || piece.color !== turn) continue;
    const row = squareRow(sq);
    const col = squareCol(sq);

    if (piece.type === 'p') {
      const dir = turn === 'w' ? -1 : 1;
      const startRow = turn === 'w' ? 6 : 1;
      const promoRow = turn === 'w' ? 0 : 7;
      const nextRow = row + dir;

      if (nextRow >= 0 && nextRow < 8) {
        // Single push
        const forwardSq = toSquare(nextRow, col);
        if (board[forwardSq] === null) {
          if (nextRow === promoRow) {
            for (const promo of PROMOTION_PIECES) {
              pseudo.push({ from: sq, to: forwardSq, promotion: promo });
            }
          } else if (!onlyCaptures) {
            pseudo.push({ from: sq, to: forwardSq });
            // Double push
            if (row === startRow) {
              const twoSq = toSquare(row + dir * 2, col);
              if (board[twoSq] === null) {
                pseudo.push({ from: sq, to: twoSq });
              }
            }
          }
        }

        // Diagonal captures & en passant
        for (const dc of [-1, 1]) {
          const nc = col + dc;
          if (nc < 0 || nc >= 8) continue;
          const diagSq = toSquare(nextRow, nc);
          const target = board[diagSq];
          if (target && target.color === opp) {
            if (nextRow === promoRow) {
              for (const promo of PROMOTION_PIECES) {
                pseudo.push({ from: sq, to: diagSq, promotion: promo });
              }
            } else {
              pseudo.push({ from: sq, to: diagSq });
            }
          } else if (enPassant !== null && diagSq === enPassant) {
            const adjSq = toSquare(row, nc);
            const adj = board[adjSq];
            if (adj && adj.color === opp && adj.type === 'p') {
              pseudo.push({ from: sq, to: diagSq });
            }
          }
        }
      }
      continue;
    }

    if (piece.type === 'n') {
      for (let i = 0; i < 8; i += 1) {
        const nr = row + KNIGHT_OFFSETS[i][0];
        const nc = col + KNIGHT_OFFSETS[i][1];
        if (!inBounds(nr, nc)) continue;
        const dst = toSquare(nr, nc);
        const target = board[dst];
        if (onlyCaptures && !target) continue;
        if (!target || target.color === opp) {
          pseudo.push({ from: sq, to: dst });
        }
      }
      continue;
    }

    if (piece.type === 'b' || piece.type === 'r' || piece.type === 'q') {
      const dirs =
        piece.type === 'b'
          ? BISHOP_DIRS
          : piece.type === 'r'
            ? ROOK_DIRS
            : [...BISHOP_DIRS, ...ROOK_DIRS];
      for (let i = 0; i < dirs.length; i += 1) {
        const dr = dirs[i][0];
        const dc = dirs[i][1];
        let nr = row + dr;
        let nc = col + dc;
        while (inBounds(nr, nc)) {
          const dst = toSquare(nr, nc);
          const target = board[dst];
          if (!target) {
            if (!onlyCaptures) pseudo.push({ from: sq, to: dst });
          } else {
            if (target.color === opp) {
              pseudo.push({ from: sq, to: dst });
            }
            break;
          }
          nr += dr;
          nc += dc;
        }
      }
      continue;
    }

    // King
    for (let i = 0; i < 8; i += 1) {
      const nr = row + KING_OFFSETS[i][0];
      const nc = col + KING_OFFSETS[i][1];
      if (!inBounds(nr, nc)) continue;
      const dst = toSquare(nr, nc);
      const target = board[dst];
      if (onlyCaptures && !target) continue;
      if (!target || target.color === opp) {
        pseudo.push({ from: sq, to: dst });
      }
    }

    if (!onlyCaptures) {
      if (turn === 'w' && sq === 60) {
        if (
          castling.wK &&
          board[63]?.color === 'w' &&
          board[63]?.type === 'r' &&
          !board[61] &&
          !board[62] &&
          !isSquareAttacked(board, 60, 'b') &&
          !isSquareAttacked(board, 61, 'b') &&
          !isSquareAttacked(board, 62, 'b')
        ) {
          pseudo.push({ from: 60, to: 62 });
        }
        if (
          castling.wQ &&
          board[56]?.color === 'w' &&
          board[56]?.type === 'r' &&
          !board[59] &&
          !board[58] &&
          !board[57] &&
          !isSquareAttacked(board, 60, 'b') &&
          !isSquareAttacked(board, 59, 'b') &&
          !isSquareAttacked(board, 58, 'b')
        ) {
          pseudo.push({ from: 60, to: 58 });
        }
      } else if (turn === 'b' && sq === 4) {
        if (
          castling.bK &&
          board[7]?.color === 'b' &&
          board[7]?.type === 'r' &&
          !board[5] &&
          !board[6] &&
          !isSquareAttacked(board, 4, 'w') &&
          !isSquareAttacked(board, 5, 'w') &&
          !isSquareAttacked(board, 6, 'w')
        ) {
          pseudo.push({ from: 4, to: 6 });
        }
        if (
          castling.bQ &&
          board[0]?.color === 'b' &&
          board[0]?.type === 'r' &&
          !board[3] &&
          !board[2] &&
          !board[1] &&
          !isSquareAttacked(board, 4, 'w') &&
          !isSquareAttacked(board, 3, 'w') &&
          !isSquareAttacked(board, 2, 'w')
        ) {
          pseudo.push({ from: 4, to: 2 });
        }
      }
    }
  }

  // Filter out moves that leave own king in check (handles pins and horizontal EP pin!)
  const legal: ChessMove[] = [];
  for (let i = 0; i < pseudo.length; i += 1) {
    const m = pseudo[i];
    const { undo } = makeMoveInPlace(board, turn, castling, enPassant, m);
    const safe = !isInCheck(board, turn);
    unmakeMoveInPlace(board, undo);
    if (safe) legal.push(m);
  }
  return legal;
}

export function getLegalMoves(pos: ChessPosition): ChessMove[] {
  return generateLegalMovesFromState(pos.board, pos.turn, pos.castling, pos.enPassant, false);
}

export function movesMatch(a: ChessMove, b: ChessMove): boolean {
  return a.from === b.from && a.to === b.to && (a.promotion ?? undefined) === (b.promotion ?? undefined);
}

function buildSanLabel(
  pos: ChessPosition,
  move: ChessMove,
  legalMovesBefore: ChessMove[],
  movedPiece: Piece,
  isCapture: boolean,
  isCastle: 'K' | 'Q' | undefined,
  isCheck: boolean,
  isCheckmate: boolean,
): string {
  const suffix = isCheckmate ? '#' : isCheck ? '+' : '';
  if (isCastle === 'K') return `O-O${suffix}`;
  if (isCastle === 'Q') return `O-O-O${suffix}`;

  const toAlg = squareToAlgebraic(move.to);
  if (movedPiece.type === 'p') {
    const fromFile = FILES[squareCol(move.from)];
    const core = isCapture ? `${fromFile}x${toAlg}` : toAlg;
    const promo = move.promotion ? `=${move.promotion.toUpperCase()}` : '';
    return `${core}${promo}${suffix}`;
  }

  const pieceLetter = movedPiece.type.toUpperCase();
  const ambiguous = legalMovesBefore.filter((other) => {
    if (other.from === move.from || other.to !== move.to) return false;
    const p = pos.board[other.from];
    return p !== null && p.color === movedPiece.color && p.type === movedPiece.type;
  });

  let disambig = '';
  if (ambiguous.length > 0) {
    const fromCol = squareCol(move.from);
    const fromRow = squareRow(move.from);
    const sameFile = ambiguous.some((m) => squareCol(m.from) === fromCol);
    const sameRank = ambiguous.some((m) => squareRow(m.from) === fromRow);
    if (!sameFile) {
      disambig = FILES[fromCol];
    } else if (!sameRank) {
      disambig = String(8 - fromRow);
    } else {
      disambig = `${FILES[fromCol]}${8 - fromRow}`;
    }
  }

  return `${pieceLetter}${disambig}${isCapture ? 'x' : ''}${toAlg}${suffix}`;
}

export function applyMove(
  pos: ChessPosition,
  move: ChessMove,
): { position: ChessPosition; san: string; record: ChessMoveRecord } {
  const legalMoves = getLegalMoves(pos);
  const matched = legalMoves.find((m) => movesMatch(m, move));
  if (!matched) {
    throw new Error(
      `Illegal move: ${squareToAlgebraic(move.from)}->${squareToAlgebraic(move.to)}${move.promotion ?? ''}`,
    );
  }

  const movedPiece = pos.board[matched.from]!;
  const isEnPassant =
    movedPiece.type === 'p' &&
    matched.to === pos.enPassant &&
    pos.board[matched.to] === null;
  const capturedSq = isEnPassant
    ? toSquare(squareRow(matched.from), squareCol(matched.to))
    : matched.to;
  const capturedPiece = pos.board[capturedSq];
  const isCapture = capturedPiece !== null;

  let isCastle: 'K' | 'Q' | undefined;
  if (movedPiece.type === 'k') {
    if (matched.to - matched.from === 2) isCastle = 'K';
    else if (matched.from - matched.to === 2) isCastle = 'Q';
  }

  const nextBoard = cloneBoard(pos.board);
  const { nextCastling, nextEnPassant, nextTurn } = makeMoveInPlace(
    nextBoard,
    pos.turn,
    pos.castling,
    pos.enPassant,
    matched,
  );

  const nextHalfMove =
    movedPiece.type === 'p' || isCapture ? 0 : pos.halfMoveClock + 1;
  const nextFullMove =
    pos.turn === 'b' ? pos.fullMoveNumber + 1 : pos.fullMoveNumber;

  const nextCounts = { ...pos.positionCounts };
  const nextPos: ChessPosition = {
    board: nextBoard,
    turn: nextTurn,
    castling: nextCastling,
    enPassant: nextEnPassant,
    halfMoveClock: nextHalfMove,
    fullMoveNumber: nextFullMove,
    positionCounts: nextCounts,
  };
  const key = getPositionKey(nextPos);
  nextCounts[key] = (nextCounts[key] ?? 0) + 1;

  const inCheck = isInCheck(nextBoard, nextTurn);
  const oppLegal = inCheck ? getLegalMoves(nextPos) : null;
  const isCheckmate = inCheck && oppLegal !== null && oppLegal.length === 0;

  const san = buildSanLabel(
    pos,
    matched,
    legalMoves,
    movedPiece,
    isCapture,
    isCastle,
    inCheck,
    isCheckmate,
  );

  const record: ChessMoveRecord = {
    from: matched.from,
    to: matched.to,
    ...(matched.promotion ? { promotion: matched.promotion } : {}),
    san,
    color: pos.turn,
    piece: movedPiece.type,
    ...(capturedPiece ? { captured: capturedPiece.type } : {}),
    isCheck: inCheck,
    isCheckmate,
    ...(isCastle ? { isCastle } : {}),
    ...(isEnPassant ? { isEnPassant } : {}),
  };

  return { position: nextPos, san, record };
}

/**
 * Checks insufficient material draw:
 * K vs K, K+N vs K, K+B vs K, and K+B vs K+B (same square color).
 */
export function isInsufficientMaterial(board: Board): boolean {
  let whiteKnights = 0;
  let blackKnights = 0;
  const whiteBishopColors: number[] = [];
  const blackBishopColors: number[] = [];

  for (let sq = 0; sq < 64; sq += 1) {
    const p = board[sq];
    if (!p || p.type === 'k') continue;
    if (p.type === 'p' || p.type === 'r' || p.type === 'q') return false;
    if (p.type === 'n') {
      if (p.color === 'w') whiteKnights += 1;
      else blackKnights += 1;
    } else if (p.type === 'b') {
      const sqColor = (squareRow(sq) + squareCol(sq)) & 1;
      if (p.color === 'w') whiteBishopColors.push(sqColor);
      else blackBishopColors.push(sqColor);
    }
  }

  const totalKnights = whiteKnights + blackKnights;
  const totalBishops = whiteBishopColors.length + blackBishopColors.length;

  // K vs K
  if (totalKnights === 0 && totalBishops === 0) return true;
  // K+N vs K
  if (totalKnights === 1 && totalBishops === 0) return true;
  // K+B vs K
  if (totalKnights === 0 && totalBishops === 1) return true;
  // K+B vs K+B (same square color)
  if (
    totalKnights === 0 &&
    whiteBishopColors.length === 1 &&
    blackBishopColors.length === 1 &&
    whiteBishopColors[0] === blackBishopColors[0]
  ) {
    return true;
  }
  return false;
}

export function getGameStatus(
  pos: ChessPosition,
  cachedLegalMoves?: ChessMove[],
): ChessGameStatus {
  const legal = cachedLegalMoves ?? getLegalMoves(pos);
  if (legal.length === 0) {
    return isInCheck(pos.board, pos.turn) ? 'checkmate' : 'stalemate';
  }
  if (isInsufficientMaterial(pos.board)) return 'draw_insufficient';
  if (pos.halfMoveClock >= 100) return 'draw_fifty_move';
  const key = getPositionKey(pos);
  if ((pos.positionCounts[key] ?? 0) >= 3) return 'draw_threefold';
  return 'playing';
}

/**
 * Returns White material minus Black material (positive = White leads).
 */
export function getMaterialBalance(board: Board): number {
  let balance = 0;
  for (let i = 0; i < 64; i += 1) {
    const p = board[i];
    if (!p) continue;
    const val = PIECE_VALUES[p.type];
    balance += p.color === 'w' ? val : -val;
  }
  return balance;
}
