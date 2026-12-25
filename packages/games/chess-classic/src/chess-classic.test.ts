import { describe, expect, it } from 'vitest';
import { createMulberry32, type PlayerSlot } from '@arenaverse/game-sdk';
import * as ChessIndex from './index';
import {
  algebraicToSquare,
  applyMove,
  createInitialPosition,
  getGameStatus,
  getLegalMoves,
  getPositionKey,
  isInCheck,
  isInsufficientMaterial,
  parseFen,
  squareToAlgebraic,
} from './engine';
import { CHESS_TIME_CONTROLS, type ChessState } from './core';
import { chessClassicGame, computeChessBotAction } from './bot';

const PLAYERS: PlayerSlot[] = [
  { playerId: 'p1', nickname: 'WhitePlayer', avatarConfig: '{}', isBot: false, seatIndex: 0 },
  { playerId: 'p2', nickname: 'BlackPlayer', avatarConfig: '{}', isBot: false, seatIndex: 1 },
];

function mv(from: string, to: string, promotion?: 'q' | 'r' | 'b' | 'n') {
  return {
    type: 'MOVE' as const,
    from: algebraicToSquare(from),
    to: algebraicToSquare(to),
    ...(promotion ? { promotion } : {}),
  };
}

function makeState(timeControl: 'blitz' | 'rapid' = 'blitz', nowMs = 0): ChessState {
  return chessClassicGame.createInitialState(
    PLAYERS,
    { seed: 42, locale: 'en', mode: 'party', houseRules: { timeControl } },
    nowMs,
  );
}

describe('@arenaverse/game-chess-classic', () => {
  it('keeps index.ts strictly pure TypeScript (no client UI exports)', () => {
    expect(ChessIndex.chessClassicGame).toBeDefined();
    expect(ChessIndex.computeChessBotAction).toBeDefined();
    expect(ChessIndex.applyMove).toBeDefined();
    expect('ChessClassicStage' in ChessIndex).toBe(false);
    expect('default' in ChessIndex).toBe(false);
  });

  it('detects Fool’s Mate and Scholar’s Mate with SAN check/checkmate labels', () => {
    // Fool's Mate: 1. f3 e5 2. g4 Qh4#
    let s = makeState();
    s = chessClassicGame.applyAction(s, 'p1', mv('f2', 'f3'), 1_000);
    s = chessClassicGame.applyAction(s, 'p2', mv('e7', 'e5'), 2_000);
    s = chessClassicGame.applyAction(s, 'p1', mv('g2', 'g4'), 3_000);
    s = chessClassicGame.applyAction(s, 'p2', mv('d8', 'h4'), 4_000);

    expect(s.phase).toBe('finished');
    expect(s.winnerColor).toBe('b');
    expect(s.resultReason).toBe('checkmate');
    expect(s.lastMove?.san).toBe('Qh4#');
    expect(s.lastMove?.isCheckmate).toBe(true);
    const outcome = chessClassicGame.getOutcome(s);
    expect(outcome?.rankings).toEqual([
      { playerId: 'p2', nickname: 'BlackPlayer', rank: 1, score: 100, isBot: false },
      { playerId: 'p1', nickname: 'WhitePlayer', rank: 2, score: 0, isBot: false },
    ]);

    // Scholar's Mate: 1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7#
    let sc = makeState();
    sc = chessClassicGame.applyAction(sc, 'p1', mv('e2', 'e4'), 1_000);
    sc = chessClassicGame.applyAction(sc, 'p2', mv('e7', 'e5'), 2_000);
    sc = chessClassicGame.applyAction(sc, 'p1', mv('f1', 'c4'), 3_000);
    sc = chessClassicGame.applyAction(sc, 'p2', mv('b8', 'c6'), 4_000);
    sc = chessClassicGame.applyAction(sc, 'p1', mv('d1', 'h5'), 5_000);
    sc = chessClassicGame.applyAction(sc, 'p2', mv('g8', 'f6'), 6_000);
    sc = chessClassicGame.applyAction(sc, 'p1', mv('h5', 'f7'), 7_000);

    expect(sc.phase).toBe('finished');
    expect(sc.winnerColor).toBe('w');
    expect(sc.resultReason).toBe('checkmate');
    expect(sc.lastMove?.san).toBe('Qxf7#');
    expect(sc.captured.w).toEqual(['p']);
  });

  it('enforces castling kingside & queenside rules and edge cases', () => {
    // Both sides can castle K and Q; b1 attacked by black rook still permits O-O-O!
    const posAllowed = parseFen('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
    const legalAllowed = getLegalMoves(posAllowed);
    const e1 = algebraicToSquare('e1');
    expect(legalAllowed.some((m) => m.from === e1 && m.to === algebraicToSquare('g1'))).toBe(true);
    expect(legalAllowed.some((m) => m.from === e1 && m.to === algebraicToSquare('c1'))).toBe(true);

    const afterKS = applyMove(posAllowed, { from: e1, to: algebraicToSquare('g1') });
    expect(afterKS.san).toBe('O-O');
    expect(afterKS.position.board[algebraicToSquare('f1')]?.type).toBe('r');
    expect(afterKS.position.board[algebraicToSquare('h1')]).toBeNull();
    expect(afterKS.position.castling.wK).toBe(false);
    expect(afterKS.position.castling.wQ).toBe(false);

    const afterQS = applyMove(posAllowed, { from: e1, to: algebraicToSquare('c1') });
    expect(afterQS.san).toBe('O-O-O');
    expect(afterQS.position.board[algebraicToSquare('d1')]?.type).toBe('r');
    expect(afterQS.position.board[algebraicToSquare('a1')]).toBeNull();

    // Black rook attacking b1 does NOT block White queenside castling
    const b1Attacked = parseFen('1r2k3/8/8/8/8/8/8/R3K3 w Q - 0 1');
    expect(
      getLegalMoves(b1Attacked).some((m) => m.from === e1 && m.to === algebraicToSquare('c1')),
    ).toBe(true);

    // Blocked when king currently in check
    const inCheck = parseFen('4r2k/8/8/8/8/8/8/R3K2R w KQ - 0 1');
    expect(isInCheck(inCheck.board, 'w')).toBe(true);
    expect(getLegalMoves(inCheck).some((m) => m.from === e1 && m.to === algebraicToSquare('g1'))).toBe(false);
    expect(getLegalMoves(inCheck).some((m) => m.from === e1 && m.to === algebraicToSquare('c1'))).toBe(false);

    // Blocked when passing through attacked square (f1 attacked by rook on f8)
    const passThrough = parseFen('5r1k/8/8/8/8/8/8/4K2R w K - 0 1');
    expect(getLegalMoves(passThrough).some((m) => m.from === e1 && m.to === algebraicToSquare('g1'))).toBe(false);

    // Blocked when landing in check (g1 attacked by rook on g8)
    const landCheck = parseFen('6rk/8/8/8/8/8/8/4K2R w K - 0 1');
    expect(getLegalMoves(landCheck).some((m) => m.from === e1 && m.to === algebraicToSquare('g1'))).toBe(false);

    // Revoked after king moves and returns
    let posMovedK = parseFen('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
    posMovedK = applyMove(posMovedK, { from: e1, to: algebraicToSquare('e2') }).position;
    posMovedK = applyMove(posMovedK, { from: algebraicToSquare('e8'), to: algebraicToSquare('d8') }).position;
    posMovedK = applyMove(posMovedK, { from: algebraicToSquare('e2'), to: e1 }).position;
    posMovedK = applyMove(posMovedK, { from: algebraicToSquare('d8'), to: algebraicToSquare('e8') }).position;
    expect(posMovedK.castling.wK).toBe(false);
    expect(posMovedK.castling.wQ).toBe(false);
    expect(posMovedK.castling.bK).toBe(false);
    expect(posMovedK.castling.bQ).toBe(false);

    // Revoked when rook is captured on its home square
    const capRook = parseFen('4k2r/8/8/8/8/8/8/R3K2Q w k - 0 1');
    const afterCap = applyMove(capRook, {
      from: algebraicToSquare('h1'),
      to: algebraicToSquare('h8'),
    }).position;
    expect(afterCap.castling.bK).toBe(false);

    // Revoked after rook moves and returns
    let rookMoved = parseFen('4k3/8/8/8/8/8/8/R3K2R w KQ - 0 1');
    rookMoved = applyMove(rookMoved, { from: algebraicToSquare('h1'), to: algebraicToSquare('h2') }).position;
    rookMoved = applyMove(rookMoved, { from: algebraicToSquare('e8'), to: algebraicToSquare('e7') }).position;
    rookMoved = applyMove(rookMoved, { from: algebraicToSquare('h2'), to: algebraicToSquare('h1') }).position;
    expect(rookMoved.castling.wK).toBe(false);
    expect(rookMoved.castling.wQ).toBe(true);
  });

  it('handles en passant immediately, expires next turn, and prevents horizontal-pin en passant', () => {
    let pos = createInitialPosition();
    pos = applyMove(pos, { from: algebraicToSquare('e2'), to: algebraicToSquare('e4') }).position;
    pos = applyMove(pos, { from: algebraicToSquare('a7'), to: algebraicToSquare('a6') }).position;
    pos = applyMove(pos, { from: algebraicToSquare('e4'), to: algebraicToSquare('e5') }).position;
    pos = applyMove(pos, { from: algebraicToSquare('d7'), to: algebraicToSquare('d5') }).position;

    // Immediately legal
    expect(pos.enPassant).toBe(algebraicToSquare('d6'));
    const epLegal = getLegalMoves(pos);
    expect(epLegal.some((m) => m.from === algebraicToSquare('e5') && m.to === algebraicToSquare('d6'))).toBe(true);

    const afterEp = applyMove(pos, { from: algebraicToSquare('e5'), to: algebraicToSquare('d6') });
    expect(afterEp.san).toBe('exd6');
    expect(afterEp.record.isEnPassant).toBe(true);
    expect(afterEp.record.captured).toBe('p');
    expect(afterEp.position.board[algebraicToSquare('d5')]).toBeNull();

    // Expires 1 turn later if ignored
    let ignored = applyMove(pos, { from: algebraicToSquare('a2'), to: algebraicToSquare('a3') }).position;
    ignored = applyMove(ignored, { from: algebraicToSquare('a6'), to: algebraicToSquare('a5') }).position;
    expect(ignored.enPassant).toBeNull();
    expect(
      getLegalMoves(ignored).some((m) => m.from === algebraicToSquare('e5') && m.to === algebraicToSquare('d6')),
    ).toBe(false);

    // Classic horizontal double-pin edge case: White K on a5, Black p on d5, White P on e5, Black r on h5
    const pinnedEp = parseFen('8/8/8/K2pP2r/8/8/8/7k w - d6 0 1');
    const pinnedMoves = getLegalMoves(pinnedEp);
    expect(
      pinnedMoves.some((m) => m.from === algebraicToSquare('e5') && m.to === algebraicToSquare('d6')),
    ).toBe(false);

    // Canonical repetition key MUST ignore invalid/pinned en passant square
    const pinnedNoEp = parseFen('8/8/8/K2pP2r/8/8/8/7k w - - 0 1');
    expect(getPositionKey(pinnedEp)).toBe(getPositionKey(pinnedNoEp));
    // And include valid en passant square
    expect(getPositionKey(pos)).toContain('d6');
  });

  it('supports pawn promotion to q, r, b, n and rejects missing/invalid promotion', () => {
    const pos = parseFen('3rk3/4P3/8/8/8/8/8/4K3 w - - 0 1');
    const e7 = algebraicToSquare('e7');
    const e8 = algebraicToSquare('e8');
    const d8 = algebraicToSquare('d8');

    const promos: Array<'q' | 'r' | 'b' | 'n'> = ['q', 'r', 'b', 'n'];
    for (const p of promos) {
      const res = applyMove(pos, { from: e7, to: d8, promotion: p });
      expect(res.position.board[d8]?.type).toBe(p);
      expect(res.san).toContain(`=${p.toUpperCase()}`);
    }
    expect(squareToAlgebraic(e8)).toBe('e8');

    // Missing promotion on promotion move rejected by validateAction
    let s = makeState();
    s = { ...s, position: pos };
    expect(chessClassicGame.validateAction(s, 'p1', mv('e7', 'd8')).ok).toBe(false);
    expect(chessClassicGame.validateAction(s, 'p1', mv('e7', 'd8', 'r')).ok).toBe(true);
    expect(
      chessClassicGame.validateAction(s, 'p1', {
        type: 'MOVE',
        from: e7,
        to: d8,
        promotion: 'k' as 'q',
      }).ok,
    ).toBe(false);
  });

  it('detects stalemate, threefold repetition, 50-move draw, and insufficient material', () => {
    // Stalemate: Black king h8 trapped by White queen f7 + king g6
    const stalematePos = parseFen('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
    expect(getGameStatus(stalematePos)).toBe('stalemate');

    // Threefold repetition via knights shuffling back and forth
    let rep = makeState();
    for (let i = 0; i < 2; i += 1) {
      rep = chessClassicGame.applyAction(rep, 'p1', mv('g1', 'f3'), 1_000 + i * 4_000);
      rep = chessClassicGame.applyAction(rep, 'p2', mv('g8', 'f6'), 2_000 + i * 4_000);
      rep = chessClassicGame.applyAction(rep, 'p1', mv('f3', 'g1'), 3_000 + i * 4_000);
      rep = chessClassicGame.applyAction(rep, 'p2', mv('f6', 'g8'), 4_000 + i * 4_000);
    }
    expect(rep.phase).toBe('finished');
    expect(rep.resultReason).toBe('draw_threefold');
    expect(rep.winnerColor).toBeNull();
    expect(chessClassicGame.getOutcome(rep)?.rankings.every((r) => r.rank === 1 && r.score === 50)).toBe(true);

    // 50-move rule (halfMoveClock hits 100)
    const fiftyPos = parseFen('4k3/8/8/8/8/8/8/R3K3 w - - 99 60');
    const afterFifty = applyMove(fiftyPos, { from: algebraicToSquare('a1'), to: algebraicToSquare('a2') }).position;
    expect(afterFifty.halfMoveClock).toBe(100);
    expect(getGameStatus(afterFifty)).toBe('draw_fifty_move');

    // Insufficient material cases
    expect(isInsufficientMaterial(parseFen('4k3/8/8/8/8/8/8/4K3 w - - 0 1').board)).toBe(true);
    expect(isInsufficientMaterial(parseFen('4k3/8/8/8/8/8/8/4KN2 w - - 0 1').board)).toBe(true);
    expect(isInsufficientMaterial(parseFen('4k3/8/8/8/8/8/8/4KB2 w - - 0 1').board)).toBe(true);
    // K+B vs K+B same color (f1 is light: row7+col5=12 even; c8 is light: row0+col2=2 even)
    expect(isInsufficientMaterial(parseFen('2b1k3/8/8/8/8/8/8/4KB2 w - - 0 1').board)).toBe(true);
    // K+B vs K+B opposite color (f1 light vs d8 dark: row0+col3=3 odd) -> NOT insufficient!
    expect(isInsufficientMaterial(parseFen('3bk3/8/8/8/8/8/8/4KB2 w - - 0 1').board)).toBe(false);
  });

  it('handles blitz 2s increment, rapid 10+0, 1Hz clock throttle, flag-fall timeout, resignation, and view projection', () => {
    // Blitz defaults: 3 min + 2s inc
    let blitz = makeState('blitz', 0);
    expect(blitz.clocksMs).toEqual({ w: CHESS_TIME_CONTROLS.blitz.baseMs, b: CHESS_TIME_CONTROLS.blitz.baseMs });
    expect(blitz.incrementMs).toBe(2_000);

    // 1Hz throttle: no update within same second
    const sameRef = chessClassicGame.tick!(blitz, 400, 400);
    expect(sameRef).toBe(blitz);
    const ticked1s = chessClassicGame.tick!(blitz, 600, 1_000);
    expect(ticked1s).not.toBe(blitz);
    expect(ticked1s.clocksMs.w).toBe(179_000);

    // Move after 5 seconds -> remaining 175s + 2s increment = 177s
    blitz = chessClassicGame.applyAction(ticked1s, 'p1', mv('e2', 'e4'), 5_000);
    expect(blitz.clocksMs.w).toBe(177_000);
    expect(blitz.clocksMs.b).toBe(180_000);

    // View projection security: ONLY active player (now p2) gets legalMoves
    const vActive = chessClassicGame.projectStateForPlayer(blitz, 'p2');
    const vWaiting = chessClassicGame.projectStateForPlayer(blitz, 'p1');
    const vSpectator = chessClassicGame.projectStateForPlayer(blitz, null);
    expect(vActive.legalMoves.length).toBe(20);
    expect(vWaiting.legalMoves).toEqual([]);
    expect(vSpectator.legalMoves).toEqual([]);
    expect(vSpectator.myPlayerId).toBeNull();
    expect(vSpectator.myColor).toBeNull();

    // Flag-fall timeout on Black
    const timedOut = chessClassicGame.tick!(blitz, 180_000, 185_000);
    expect(timedOut.phase).toBe('finished');
    expect(timedOut.winnerColor).toBe('w');
    expect(timedOut.resultReason).toBe('timeout');
    expect(timedOut.clocksMs.b).toBe(0);

    // Rapid: 10 min + 0 inc
    let rapid = makeState('rapid', 0);
    expect(rapid.clocksMs).toEqual({ w: 600_000, b: 600_000 });
    expect(rapid.incrementMs).toBe(0);
    rapid = chessClassicGame.applyAction(rapid, 'p1', mv('d2', 'd4'), 10_000);
    expect(rapid.clocksMs.w).toBe(590_000);

    // Resign allowed even on opponent's turn
    const resigned = chessClassicGame.applyAction(rapid, 'p1', { type: 'RESIGN' }, 11_000);
    expect(resigned.phase).toBe('finished');
    expect(resigned.winnerColor).toBe('b');
    expect(resigned.resultReason).toBe('resignation');
    expect(chessClassicGame.getOutcome(resigned)?.rankings[0].playerId).toBe('p2');
  });

  it('bot finds mate-in-1 and plays legal fast bot-vs-bot games', () => {
    // Mate-in-1: White queen on h5, bishop on c4, Black king on e8 -> Qxf7#
    const matePos = parseFen('r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4');
    let mateState = makeState();
    mateState = { ...mateState, position: matePos };

    const viewMed = chessClassicGame.projectStateForPlayer(mateState, 'p1');
    const medAction = computeChessBotAction(viewMed, 'p1', 'medium', createMulberry32(1));
    expect(medAction).toEqual(mv('h5', 'f7'));

    const hardAction = computeChessBotAction(viewMed, 'p1', 'hard', createMulberry32(2));
    expect(hardAction).toEqual(mv('h5', 'f7'));

    // Bot-vs-bot game (easy vs medium) completes cleanly with strictly legal moves
    let sim = chessClassicGame.createInitialState(
      [
        { playerId: 'b1', nickname: 'BotEasy', avatarConfig: '{}', isBot: true, botDifficulty: 'easy', seatIndex: 0 },
        { playerId: 'b2', nickname: 'BotMed', avatarConfig: '{}', isBot: true, botDifficulty: 'medium', seatIndex: 1 },
      ],
      { seed: 99, locale: 'en', mode: 'solo' },
      0,
    );
    const rng = createMulberry32(77);
    let now = 0;
    for (let ply = 0; ply < 80 && sim.phase === 'playing'; ply += 1) {
      const activeId = sim.position.turn === 'w' ? 'b1' : 'b2';
      const diff = sim.position.turn === 'w' ? 'easy' : 'medium';
      const view = chessClassicGame.projectStateForPlayer(sim, activeId);
      const action = chessClassicGame.computeBotAction(view, activeId, diff, rng, now);
      expect(action).not.toBeNull();
      expect(chessClassicGame.validateAction(sim, activeId, action!).ok).toBe(true);
      now += 250;
      sim = chessClassicGame.applyAction(sim, activeId, action!, now);
    }
    expect(sim.moveHistory.length).toBeGreaterThan(0);

    // Performance sanity check for hard bot (depth 3 + quiescence)
    const openingView = chessClassicGame.projectStateForPlayer(makeState(), 'p1');
    const t0 = performance.now();
    const hardOpen = computeChessBotAction(openingView, 'p1', 'hard', createMulberry32(5));
    const elapsedMs = performance.now() - t0;
    expect(hardOpen).not.toBeNull();
    expect(elapsedMs).toBeLessThan(1_000);
  });
});
