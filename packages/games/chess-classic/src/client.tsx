'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArcadeButton, Avatar, sfx } from '@arenaverse/ui';
import { FirstPersonHud, ViewModeToggle3D, supportsWebGL } from '@arenaverse/tabletop-3d';
import { ChevronDown, ChevronUp, Clock, Flag, History, Trophy, X } from 'lucide-react';
import type { ChessAction, ChessPlayerView, ChessResultReason } from './core';
import {
  FILES,
  PROMOTION_PIECES,
  toSquare,
  type PieceColor,
  type PieceType,
  type PromotionPiece,
} from './engine';
import { ChessScene3D } from './scene-3d';

export interface ChessClassicStageProps {
  view: ChessPlayerView;
  locale: 'id' | 'en';
  isSpectator?: boolean;
  onAction: (action: ChessAction) => void;
  onReplay?: () => void;
  onExit?: () => void;
  exitLabel?: string;
}

const LIGHT_SQUARE = '#E2ECE9';
const DARK_SQUARE = '#2A6E5E';

function formatClock(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function getReasonLabel(reason: ChessResultReason, locale: 'id' | 'en'): string {
  const isEn = locale === 'en';
  switch (reason) {
    case 'checkmate':
      return isEn ? 'Checkmate' : 'Skakmat';
    case 'timeout':
      return isEn ? 'Time Out' : 'Waktu Habis';
    case 'resignation':
      return isEn ? 'Resignation' : 'Menyerah';
    case 'stalemate':
      return isEn ? 'Stalemate (Draw)' : 'Pat / Stalemate (Seri)';
    case 'draw_threefold':
      return isEn ? 'Threefold Repetition' : 'Pengulangan 3 Kali';
    case 'draw_fifty_move':
      return isEn ? '50-Move Rule' : 'Aturan 50 Langkah';
    case 'draw_insufficient':
      return isEn ? 'Insufficient Material' : 'Materi Tidak Cukup';
    default:
      return isEn ? 'Match Complete' : 'Pertandingan Selesai';
  }
}

function getPieceName(type: PromotionPiece, locale: 'id' | 'en'): string {
  const isEn = locale === 'en';
  switch (type) {
    case 'q':
      return isEn ? 'Queen' : 'Menteri';
    case 'r':
      return isEn ? 'Rook' : 'Benteng';
    case 'b':
      return isEn ? 'Bishop' : 'Gajah';
    case 'n':
      return isEn ? 'Knight' : 'Kuda';
  }
}

/**
 * Custom geometric modern Staunton vector chess pieces.
 * High-contrast fills and outlines ensure crisp legibility on both light and dark squares.
 */
function ChessPieceSvg({
  type,
  color,
  size = '100%',
}: {
  type: PieceType;
  color: PieceColor;
  size?: number | string;
}) {
  const isWhite = color === 'w';
  const fill = isWhite ? '#F7F4EC' : '#1B2430';
  const shade = isWhite ? '#DDD5C4' : '#324152';
  const stroke = isWhite ? '#16202A' : '#E2ECE9';
  const accent = isWhite ? '#334155' : '#94A3B8';
  const sw = isWhite ? 3.8 : 3.2;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      aria-hidden="true"
      style={{ display: 'block', pointerEvents: 'none', filter: 'drop-shadow(0 2px 2px rgba(0,0,0,0.28))' }}
    >
      {type === 'p' && (
        <g stroke={stroke} strokeWidth={sw} strokeLinejoin="round" strokeLinecap="round">
          <path d="M27 86 H73 L68 74 H32 Z" fill={fill} />
          <path d="M35 74 C37 62 42 54 42 46 H58 C58 54 63 62 65 74 Z" fill={fill} />
          <rect x="35" y="42" width="30" height="7" rx="3.5" fill={shade} />
          <circle cx="50" cy="28" r="14" fill={fill} />
          <path d="M42 23 A10 10 0 0 1 51 18" stroke={accent} strokeWidth="2.2" fill="none" opacity="0.65" />
        </g>
      )}

      {type === 'r' && (
        <g stroke={stroke} strokeWidth={sw} strokeLinejoin="round" strokeLinecap="round">
          <path d="M22 86 H78 L73 74 H27 Z" fill={fill} />
          <path d="M31 74 L34 38 H66 L69 74 Z" fill={fill} />
          <path d="M26 38 L24 20 H36 V28 H44 V20 H56 V28 H64 V20 H76 L74 38 Z" fill={fill} />
          <rect x="28" y="34" width="44" height="6" rx="2" fill={shade} />
          <line x1="34" y1="68" x2="66" y2="68" stroke={accent} strokeWidth="2.6" />
        </g>
      )}

      {type === 'n' && (
        <g stroke={stroke} strokeWidth={sw} strokeLinejoin="round" strokeLinecap="round">
          <path d="M23 86 H77 L72 74 H28 Z" fill={fill} />
          <path
            d="M32 74 C32 62 39 54 45 48 C39 48 33 52 26 52 C21 52 19 47 22 41 L32 25 C34 21 38 17 44 15 L47 9 L55 15 C67 19 74 34 73 54 L69 74 Z"
            fill={fill}
          />
          <path d="M51 17 C62 24 67 38 65 62" stroke={shade} strokeWidth="5.5" fill="none" />
          <path d="M51 17 C62 24 67 38 65 62" stroke={accent} strokeWidth="2" fill="none" />
          <circle cx="38" cy="29" r="2.6" fill={isWhite ? '#16202A' : '#E2ECE9'} stroke="none" />
          <line x1="30" y1="74" x2="70" y2="74" stroke={stroke} strokeWidth={sw} />
        </g>
      )}

      {type === 'b' && (
        <g stroke={stroke} strokeWidth={sw} strokeLinejoin="round" strokeLinecap="round">
          <path d="M24 86 H76 L71 74 H29 Z" fill={fill} />
          <path d="M35 74 C37 64 41 58 42 52 H58 C59 58 63 64 65 74 Z" fill={fill} />
          <path
            d="M36 52 C29 41 34 26 50 18 C66 26 71 41 64 52 Z"
            fill={fill}
          />
          <rect x="33" y="48" width="34" height="7" rx="3.5" fill={shade} />
          <circle cx="50" cy="13" r="5.5" fill={fill} />
          <line x1="46" y1="36" x2="58" y2="27" stroke={accent} strokeWidth="3.2" />
          <line x1="44" y1="41" x2="56" y2="41" stroke={accent} strokeWidth="2.4" />
        </g>
      )}

      {type === 'q' && (
        <g stroke={stroke} strokeWidth={sw} strokeLinejoin="round" strokeLinecap="round">
          <path d="M22 86 H78 L73 74 H27 Z" fill={fill} />
          <path
            d="M29 74 L18 33 L35 46 L40 24 L50 42 L60 24 L65 46 L82 33 L71 74 Z"
            fill={fill}
          />
          <rect x="27" y="65" width="46" height="9" rx="3" fill={shade} />
          <circle cx="17" cy="29" r="5" fill={fill} />
          <circle cx="38" cy="19" r="5" fill={fill} />
          <circle cx="50" cy="16" r="5.5" fill={fill} />
          <circle cx="62" cy="19" r="5" fill={fill} />
          <circle cx="83" cy="29" r="5" fill={fill} />
          <path d="M32 58 Q50 64 68 58" stroke={accent} strokeWidth="2.4" fill="none" />
        </g>
      )}

      {type === 'k' && (
        <g stroke={stroke} strokeWidth={sw} strokeLinejoin="round" strokeLinecap="round">
          <line x1="50" y1="8" x2="50" y2="27" stroke={stroke} strokeWidth="5.2" />
          <line x1="41" y1="15" x2="59" y2="15" stroke={stroke} strokeWidth="5.2" />
          <path d="M22 86 H78 L73 74 H27 Z" fill={fill} />
          <path
            d="M30 74 L21 47 C18 34 31 24 44 33 L50 28 L56 33 C69 24 82 34 79 47 L70 74 Z"
            fill={fill}
          />
          <path d="M50 28 V65" stroke={accent} strokeWidth="2.5" fill="none" />
          <rect x="27" y="64" width="46" height="10" rx="3.5" fill={shade} />
          <path d="M31 56 Q50 62 69 56" stroke={accent} strokeWidth="2.2" fill="none" />
        </g>
      )}
    </svg>
  );
}

interface PendingPromotion {
  from: number;
  to: number;
  color: PieceColor;
}

export function ChessClassicStage({
  view,
  locale,
  isSpectator = false,
  onAction,
  onReplay,
  onExit,
  exitLabel,
}: ChessClassicStageProps) {
  const [selectedSq, setSelectedSq] = useState<number | null>(null);
  const [pendingPromo, setPendingPromo] = useState<PendingPromotion | null>(null);
  const [confirmResign, setConfirmResign] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(true);
  const [moveLogOpen, setMoveLogOpen] = useState(false);
  const [recenterKey, setRecenterKey] = useState(0);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [webglOk, setWebglOk] = useState(false);
  const [viewMode, setViewMode] = useState<'3d' | '2d'>('2d');

  const victoryPlayedRef = useRef(false);
  const prevMoveCountRef = useRef(view.moveHistory.length);
  const prevLastMoveSanRef = useRef(view.lastMove?.san ?? null);
  const historyScrollRef = useRef<HTMLDivElement | null>(null);
  const moveLogScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const supported = supportsWebGL();
    setWebglOk(supported);
    if (supported) {
      setViewMode('3d');
    }
  }, []);

  const isEn = locale === 'en';
  const flipped = view.myColor === 'b';
  const isMyTurn = !isSpectator && view.phase === 'playing' && view.myColor === view.turnColor;

  // Live clock tick for smooth tabular countdown between server 1Hz updates
  useEffect(() => {
    setNowMs(Date.now());
    if (view.phase !== 'playing') return;
    const id = window.setInterval(() => setNowMs(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [view.phase, view.turnEndsAt, view.turnColor]);

  // Clear selection/overlays/resign confirm when turn changes or match ends
  useEffect(() => {
    setSelectedSq(null);
    setPendingPromo(null);
    setConfirmResign(false);
  }, [view.turnColor, view.phase]);

  // SFX cues on game end and new moves
  useEffect(() => {
    if (view.phase === 'finished' && !victoryPlayedRef.current) {
      victoryPlayedRef.current = true;
      sfx.victory();
    } else if (view.phase !== 'finished') {
      victoryPlayedRef.current = false;
    }
  }, [view.phase]);

  useEffect(() => {
    const newSan = view.lastMove?.san ?? null;
    if (view.lastMove && (view.moveHistory.length !== prevMoveCountRef.current || newSan !== prevLastMoveSanRef.current)) {
      if (view.phase === 'playing') {
        if (view.lastMove.isCapture) {
          sfx.capture();
        } else {
          sfx.hit(view.lastMove.isCheck);
        }
      }
    }
    prevMoveCountRef.current = view.moveHistory.length;
    prevLastMoveSanRef.current = newSan;
  }, [view.lastMove, view.moveHistory.length, view.phase]);

  // Auto-scroll move history strip / floating popover to newest move
  useEffect(() => {
    if (historyScrollRef.current && historyOpen) {
      historyScrollRef.current.scrollLeft = historyScrollRef.current.scrollWidth;
    }
    if (moveLogScrollRef.current && moveLogOpen) {
      moveLogScrollRef.current.scrollTop = moveLogScrollRef.current.scrollHeight;
    }
  }, [view.moveHistory.length, historyOpen, moveLogOpen]);

  const legalMovesFromSelected = useMemo(() => {
    if (selectedSq === null || !isMyTurn) return [];
    return view.legalMoves.filter((m) => m.from === selectedSq);
  }, [selectedSq, isMyTurn, view.legalMoves]);

  const legalTargetSet = useMemo(() => {
    const set = new Set<number>();
    for (const m of legalMovesFromSelected) {
      set.add(m.to);
    }
    return set;
  }, [legalMovesFromSelected]);

  const whitePlayer = view.players.find((p) => p.color === 'w') ?? view.players[0];
  const blackPlayer = view.players.find((p) => p.color === 'b') ?? view.players[1];
  const bottomPlayer = flipped ? blackPlayer : whitePlayer;
  const topPlayer = flipped ? whitePlayer : blackPlayer;

  const getDisplayClock = (color: PieceColor): number => {
    if (view.phase !== 'playing' || view.turnColor !== color) {
      return view.clocksMs[color];
    }
    return Math.max(0, Math.min(view.clocksMs[color], view.turnEndsAt - nowMs));
  };

  const handle3dResignClick = () => {
    if (isSpectator || view.phase !== 'playing') return;
    if (!confirmResign) {
      setConfirmResign(true);
      sfx.click();
      return;
    }
    setConfirmResign(false);
    sfx.error();
    onAction({ type: 'RESIGN' });
  };

  const handleSquareClick = (sq: number) => {
    if (confirmResign) {
      setConfirmResign(false);
    }
    if (!isMyTurn || pendingPromo) return;
    const piece = view.board[sq];

    if (selectedSq !== null) {
      if (sq === selectedSq) {
        setSelectedSq(null);
        sfx.click();
        return;
      }

      const matching = legalMovesFromSelected.filter((m) => m.to === sq);
      if (matching.length > 0) {
        const promoMoves = matching.filter((m) => m.promotion !== undefined);
        if (promoMoves.length > 1) {
          setPendingPromo({ from: selectedSq, to: sq, color: view.turnColor });
          sfx.click();
          return;
        }
        const chosen = matching[0];
        setSelectedSq(null);
        onAction({
          type: 'MOVE',
          from: chosen.from,
          to: chosen.to,
          ...(chosen.promotion ? { promotion: chosen.promotion } : {}),
        });
        return;
      }

      // Switch selection if tapping another own piece
      if (piece && piece.color === view.myColor) {
        setSelectedSq(sq);
        sfx.click();
        return;
      }

      // Tapped invalid destination
      sfx.error();
      setSelectedSq(null);
      return;
    }

    if (piece && piece.color === view.myColor) {
      const hasMoves = view.legalMoves.some((m) => m.from === sq);
      setSelectedSq(sq);
      if (hasMoves) sfx.click();
      else sfx.error();
    }
  };

  const handlePromotionPick = (promo: PromotionPiece) => {
    if (!pendingPromo) return;
    const { from, to } = pendingPromo;
    setPendingPromo(null);
    setSelectedSq(null);
    onAction({ type: 'MOVE', from, to, promotion: promo });
  };

  // Group move history into pairs (note: moveHistory is capped to last 40 plies)
  const movePairs = useMemo(() => {
    const startMoveNum = Math.max(1, view.fullMoveNumber - Math.floor((view.moveHistory.length + (view.turnColor === 'b' ? 0 : 1)) / 2));
    const pairs: Array<{ moveNo: number; w?: string; b?: string; isLastW?: boolean; isLastB?: boolean }> = [];
    let currentPair: { moveNo: number; w?: string; b?: string; isLastW?: boolean; isLastB?: boolean } | null = null;
    let moveNo = startMoveNum;

    view.moveHistory.forEach((rec, idx) => {
      const isLast = idx === view.moveHistory.length - 1;
      if (rec.color === 'w') {
        currentPair = { moveNo, w: rec.san, isLastW: isLast };
        pairs.push(currentPair);
      } else {
        if (!currentPair) {
          currentPair = { moveNo, w: '...', b: rec.san, isLastB: isLast };
          pairs.push(currentPair);
        } else {
          currentPair.b = rec.san;
          currentPair.isLastB = isLast;
          currentPair = null;
        }
        moveNo += 1;
      }
    });
    return pairs;
  }, [view.moveHistory, view.fullMoveNumber, view.turnColor]);

  // Finished Podium Content (floats over the 3D stage when in 3D mode, standalone in 2D mode)
  const finishedPodiumCard =
    view.phase === 'finished' && view.outcome
      ? (() => {
          const isDraw = view.winnerColor === null;
          const winner = view.outcome.rankings[0];
          return (
            <div
              className="av-blitz-stage"
              style={{
                width: '100%',
                maxWidth: 460,
                margin: '0 auto',
                padding: '20px 22px',
                borderRadius: 18,
                background: 'rgba(18, 12, 9, 0.9)',
                border: '1px solid rgba(226, 180, 90, 0.36)',
                boxShadow: '0 24px 60px rgba(0, 0, 0, 0.72), inset 0 1px 0 rgba(255, 224, 163, 0.12)',
                backdropFilter: 'blur(12px)',
                WebkitBackdropFilter: 'blur(12px)',
              }}
            >
              <div style={{ textAlign: 'center', padding: '4px 0 8px' }}>
                <div
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 8,
                    color: isDraw ? '#00C2FF' : '#f0cf79',
                    fontWeight: 700,
                    marginBottom: 6,
                  }}
                >
                  <Trophy size={22} />
                  <span>{getReasonLabel(view.resultReason, locale)}</span>
                </div>
                <h2 style={{ margin: 0, fontFamily: 'var(--av-font-display)', fontSize: '1.55rem', color: '#fbf2e2' }}>
                  {isDraw
                    ? isEn
                      ? 'Draw!'
                      : 'Hasil Seri!'
                    : `${isEn ? 'Winner' : 'Pemenang'}: ${winner?.nickname ?? ''}`}
                </h2>
                <div style={{ marginTop: 6, fontSize: '0.84rem', color: 'rgba(243, 224, 186, 0.76)' }}>
                  {view.lastEvent}
                </div>
              </div>

              <div className="av-podium-list">
                {view.outcome.rankings.map((r) => {
                  const pRec = view.players.find((p) => p.playerId === r.playerId);
                  return (
                    <div key={r.playerId} className="av-podium-row" data-rank={r.rank}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <span className="tabular" style={{ fontWeight: 800, width: 28 }}>
                          {isDraw ? '=' : `#${r.rank}`}
                        </span>
                        {pRec && <Avatar config={pRec.avatarConfig} size={34} isBot={r.isBot} />}
                        <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                          <span style={{ fontWeight: 700 }}>{r.nickname}</span>
                          {pRec && (
                            <span style={{ fontSize: '0.72rem', color: 'var(--av-text-muted)' }}>
                              {pRec.color === 'w' ? (isEn ? 'White' : 'Putih') : isEn ? 'Black' : 'Hitam'}
                            </span>
                          )}
                        </div>
                      </div>
                      <span className="tabular" style={{ fontWeight: 800, fontFamily: 'var(--av-font-display)' }}>
                        {r.score} pts
                      </span>
                    </div>
                  );
                })}
              </div>

              <div style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap', marginTop: 4 }}>
                {onReplay && (
                  <ArcadeButton variant="primary" onClick={onReplay}>
                    {isEn ? 'Play Again' : 'Main Lagi'}
                  </ArcadeButton>
                )}
                {onExit && (
                  <ArcadeButton variant="secondary" onClick={onExit}>
                    {exitLabel ?? (isEn ? 'Back' : 'Kembali')}
                  </ArcadeButton>
                )}
              </div>
            </div>
          );
        })()
      : null;

  const renderPlayerCard = (player: ChessPlayerView['players'][number], isBottom: boolean) => {
    const color = player.color;
    const isActive = view.phase === 'playing' && view.turnColor === color;
    const clockMs = getDisplayClock(color);
    const isLowClock = isActive && clockMs < 20_000;
    const capturedList = view.captured[color];
    const oppColor: PieceColor = color === 'w' ? 'b' : 'w';
    const lead =
      color === 'w'
        ? view.materialAdvantage > 0
          ? view.materialAdvantage
          : 0
        : view.materialAdvantage < 0
          ? -view.materialAdvantage
          : 0;
    const canResign = isBottom && !isSpectator && view.myPlayerId === player.playerId && view.phase === 'playing';

    return (
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          width: '100%',
          boxSizing: 'border-box',
          padding: '8px 10px',
          borderRadius: 14,
          background: isActive ? '#122625' : '#0e1422',
          border: isActive ? '2px solid #10D9A0' : '1px solid var(--av-border)',
          transition: 'border-color 140ms ease, background 140ms ease',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0, flex: 1 }}>
          <Avatar config={player.avatarConfig} size={36} isBot={player.isBot} />
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
              <span
                title={color === 'w' ? (isEn ? 'White' : 'Putih') : isEn ? 'Black' : 'Hitam'}
                style={{
                  width: 10,
                  height: 10,
                  borderRadius: '50%',
                  background: color === 'w' ? '#F7F4EC' : '#1E293B',
                  border: color === 'w' ? '1.5px solid #0F172A' : '1.5px solid #CBD5E1',
                  flexShrink: 0,
                }}
              />
              <span
                style={{
                  fontWeight: 700,
                  fontSize: '0.88rem',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {player.nickname}
              </span>
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 1,
                flexWrap: 'wrap',
                minHeight: 16,
                marginTop: 2,
              }}
            >
              {capturedList.slice(0, 12).map((pt, idx) => (
                <span key={`${pt}-${idx}`} style={{ width: 14, height: 14, display: 'inline-block', marginRight: -2 }}>
                  <ChessPieceSvg type={pt} color={oppColor} size={14} />
                </span>
              ))}
              {capturedList.length > 12 && (
                <span className="tabular" style={{ fontSize: '0.68rem', color: 'var(--av-text-muted)', marginLeft: 3 }}>
                  +{capturedList.length - 12}
                </span>
              )}
              {lead > 0 && (
                <span
                  className="tabular"
                  style={{
                    fontSize: '0.72rem',
                    fontWeight: 800,
                    color: '#10D9A0',
                    marginLeft: capturedList.length > 0 ? 5 : 0,
                  }}
                >
                  +{lead}
                </span>
              )}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
          {canResign && (
            confirmResign ? (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 4,
                  padding: '3px 6px',
                  borderRadius: 10,
                  background: 'rgba(255, 77, 109, 0.14)',
                  border: '1px solid rgba(255, 77, 109, 0.5)',
                }}
              >
                <span style={{ fontSize: '0.7rem', fontWeight: 700, color: '#FF8FA3', whiteSpace: 'nowrap' }}>
                  {isEn ? 'Sure?' : 'Yakin?'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmResign(false);
                    sfx.error();
                    onAction({ type: 'RESIGN' });
                  }}
                  style={{
                    background: '#FF4D6D',
                    color: '#fff',
                    border: 'none',
                    borderRadius: 6,
                    padding: '3px 7px',
                    fontSize: '0.7rem',
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  {isEn ? 'Yes' : 'Ya'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmResign(false);
                    sfx.click();
                  }}
                  style={{
                    background: 'rgba(255,255,255,0.1)',
                    color: '#E2E8F0',
                    border: 'none',
                    borderRadius: 6,
                    padding: '3px 7px',
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {isEn ? 'No' : 'Tdk'}
                </button>
              </div>
            ) : (
              <button
                type="button"
                aria-label={isEn ? 'Resign' : 'Menyerah'}
                title={isEn ? 'Resign' : 'Menyerah'}
                onClick={() => {
                  setConfirmResign(true);
                  sfx.click();
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 4,
                  background: 'rgba(255,255,255,0.06)',
                  color: '#CBD5E1',
                  border: '1px solid rgba(255,255,255,0.12)',
                  borderRadius: 10,
                  padding: '6px 8px',
                  fontSize: '0.74rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                <Flag size={13} />
              </button>
            )
          )}

          <div
            className={`tabular ${isLowClock ? 'av-chess-clock-low' : ''}`}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              minWidth: 74,
              justifyContent: 'center',
              padding: '6px 10px',
              borderRadius: 10,
              fontFamily: 'var(--av-font-display)',
              fontSize: '1.02rem',
              fontWeight: 800,
              background: isLowClock
                ? 'rgba(255, 77, 109, 0.24)'
                : isActive
                  ? '#E2ECE9'
                  : '#162032',
              color: isLowClock ? '#FF8FA3' : isActive ? '#0B1B18' : '#94A3B8',
              border: isLowClock
                ? '1.5px solid #FF4D6D'
                : isActive
                  ? '1.5px solid #10D9A0'
                  : '1px solid rgba(255,255,255,0.08)',
            }}
          >
            <Clock size={13} />
            {formatClock(clockMs)}
          </div>
        </div>
      </div>
    );
  };

  const tcBadge = view.timeControl === 'rapid' ? '10+0' : '3+2';
  const tcName = view.timeControl === 'rapid' ? 'Rapid' : 'Blitz';
  const rows = flipped ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];
  const cols = flipped ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];
  const is3dActive = viewMode === '3d' && webglOk;

  const whiteClockMs = getDisplayClock('w');
  const blackClockMs = getDisplayClock('b');
  const isWhiteLowClock = view.phase === 'playing' && view.turnColor === 'w' && whiteClockMs < 20_000;
  const isBlackLowClock = view.phase === 'playing' && view.turnColor === 'b' && blackClockMs < 20_000;
  const topClockMs = topPlayer ? getDisplayClock(topPlayer.color) : 0;
  const isTopLowClock =
    Boolean(topPlayer) &&
    view.phase === 'playing' &&
    view.turnColor === topPlayer?.color &&
    topClockMs < 20_000;

  const activeClockMs = view.turnColor === 'w' ? whiteClockMs : blackClockMs;
  const activeClockUrgent = view.phase === 'playing' && activeClockMs < 20_000;
  const turnLabel =
    view.phase === 'finished'
      ? getReasonLabel(view.resultReason, locale)
      : isSpectator
        ? view.turnColor === 'w'
          ? isEn
            ? 'White to Move'
            : 'Giliran Putih'
          : isEn
            ? 'Black to Move'
            : 'Giliran Hitam'
        : isMyTurn
          ? isEn
            ? 'Your Turn'
            : 'Giliranmu'
          : isEn
            ? "Opponent's Turn"
            : 'Giliran Lawan';

  const statusParts: string[] = [`${tcName} ${tcBadge}`];
  if (view.lastMove?.san) {
    statusParts.push(view.lastMove.san);
  }
  if (view.phase === 'playing' && view.inCheckColor) {
    statusParts.push(isEn ? 'Check!' : 'Skak!');
  }
  const hudStatusText = statusParts.join(' · ');

  const promotionOverlay = pendingPromo && (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        background: 'rgba(12, 8, 6, 0.72)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 12,
        zIndex: 30,
        padding: 16,
      }}
    >
      <div style={{ fontWeight: 800, fontSize: '0.96rem', color: '#fbf2e2' }}>
        {isEn ? 'Choose Promotion Piece' : 'Pilih Bidak Promosi'}
      </div>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
        {PROMOTION_PIECES.map((promo) => (
          <button
            key={promo}
            type="button"
            aria-label={getPieceName(promo, locale)}
            onClick={() => handlePromotionPick(promo)}
            style={{
              width: 68,
              height: 78,
              borderRadius: 14,
              background: '#1c120d',
              border: '2px solid #d4af37',
              boxShadow: '0 8px 20px rgba(0, 0, 0, 0.45)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 2,
              padding: 6,
              cursor: 'pointer',
              color: '#f7ecda',
            }}
          >
            <ChessPieceSvg type={promo} color={pendingPromo.color} size={42} />
            <span style={{ fontSize: '0.68rem', fontWeight: 700 }}>
              {getPieceName(promo, locale)}
            </span>
          </button>
        ))}
      </div>
      <button
        type="button"
        onClick={() => {
          setPendingPromo(null);
          sfx.click();
        }}
        style={{
          background: 'rgba(255,255,255,0.12)',
          border: '1px solid rgba(226, 180, 90, 0.35)',
          color: '#f3e3c6',
          borderRadius: 10,
          padding: '6px 14px',
          fontSize: '0.78rem',
          fontWeight: 700,
          cursor: 'pointer',
        }}
      >
        {isEn ? 'Cancel' : 'Batal'}
      </button>
    </div>
  );

  // 100% Pure First-Person 3D Tabletop Viewport — ZERO 2D boxes/bars/strips around the Canvas
  if (is3dActive) {
    const moveLogBtnLabel = isEn ? 'Move Log' : 'Log Langkah';
    return (
      <div
        style={{
          position: 'relative',
          width: '100%',
          maxWidth: '100%',
          height: 'clamp(480px, calc(100dvh - 156px), 760px)',
          minHeight: 420,
          margin: '0 auto',
          borderRadius: 18,
          overflow: 'hidden',
          border: '1px solid rgba(226, 180, 90, 0.32)',
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.62)',
          background: '#120b08',
          boxSizing: 'border-box',
        }}
        role="region"
        aria-label={isEn ? '3D chess table' : 'Meja catur 3D'}
      >
        <ChessScene3D
          view={view}
          locale={locale}
          flipped={flipped}
          isMyTurn={isMyTurn}
          isSpectator={isSpectator}
          selectedSq={selectedSq}
          legalTargetSet={legalTargetSet}
          topPlayer={topPlayer}
          whiteClockLabel={formatClock(whiteClockMs)}
          blackClockLabel={formatClock(blackClockMs)}
          isWhiteLowClock={isWhiteLowClock}
          isBlackLowClock={isBlackLowClock}
          topClockLabel={formatClock(topClockMs)}
          isTopLowClock={isTopLowClock}
          confirmResign={confirmResign}
          recenterKey={recenterKey}
          onSquareClick={handleSquareClick}
          onResignClick={handle3dResignClick}
          onPointerMissed={() => {
            if (confirmResign) setConfirmResign(false);
          }}
          onWebGLContextLost={() => {
            setWebglOk(false);
            setViewMode('2d');
          }}
          fallback={
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: '100%',
                height: '100%',
                color: '#d8c390',
                fontSize: '0.85rem',
              }}
            >
              {isEn ? 'WebGL unavailable — switching to 2D board…' : 'WebGL tidak tersedia — beralih ke papan 2D…'}
            </div>
          }
        />

        {/* Minimal Floating Corner HUD (default Move Log closed so 95%+ of viewport is pure 3D) */}
        <FirstPersonHud
          turnLabel={turnLabel}
          timerText={view.phase === 'playing' ? formatClock(activeClockMs) : undefined}
          timerUrgent={activeClockUrgent}
          statusText={hudStatusText}
          isSpectator={isSpectator}
          locale={locale}
          onRecenter={() => {
            sfx.click();
            setRecenterKey((k) => k + 1);
          }}
          onSwitch2D={() => {
            sfx.click();
            setMoveLogOpen(false);
            setViewMode('2d');
          }}
          extraRight={
            <button
              type="button"
              onClick={() => {
                sfx.click();
                setMoveLogOpen((prev) => !prev);
              }}
              aria-expanded={moveLogOpen}
              aria-label={moveLogBtnLabel}
              title={moveLogBtnLabel}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 5,
                height: 30,
                padding: '0 10px',
                borderRadius: 999,
                background: moveLogOpen ? 'rgba(217, 170, 78, 0.92)' : 'rgba(18, 12, 9, 0.72)',
                backdropFilter: 'blur(10px)',
                WebkitBackdropFilter: 'blur(10px)',
                border: moveLogOpen
                  ? '1px solid rgba(255, 240, 200, 0.65)'
                  : '1px solid rgba(226, 180, 90, 0.24)',
                boxShadow: '0 6px 18px rgba(0, 0, 0, 0.36)',
                color: moveLogOpen ? '#1b1108' : '#f3e3c6',
                fontSize: 11,
                fontWeight: 700,
                lineHeight: 1,
                cursor: 'pointer',
                fontFamily: 'ui-sans-serif, system-ui, -apple-system, sans-serif',
              }}
            >
              <History size={13} strokeWidth={2.2} />
              <span className="tabular">{view.moveHistory.length}</span>
            </button>
          }
        />

        {/* Optional Floating Move Log Popover (Default CLOSED) */}
        {moveLogOpen && (
          <div
            role="dialog"
            aria-label={moveLogBtnLabel}
            style={{
              position: 'absolute',
              top: 48,
              right: 12,
              zIndex: 25,
              width: 224,
              maxHeight: 280,
              display: 'flex',
              flexDirection: 'column',
              borderRadius: 14,
              background: 'rgba(18, 12, 9, 0.88)',
              backdropFilter: 'blur(12px)',
              WebkitBackdropFilter: 'blur(12px)',
              border: '1px solid rgba(226, 180, 90, 0.32)',
              boxShadow: '0 14px 36px rgba(0, 0, 0, 0.56)',
              overflow: 'hidden',
              color: '#f7ecda',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '8px 11px',
                borderBottom: '1px solid rgba(226, 180, 90, 0.18)',
                fontSize: '0.74rem',
                fontWeight: 800,
                letterSpacing: '0.02em',
                color: '#f0cf79',
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <History size={13} />
                {isEn ? 'Moves' : 'Langkah'} ({view.moveHistory.length})
              </span>
              <button
                type="button"
                aria-label={isEn ? 'Close move log' : 'Tutup log langkah'}
                onClick={() => {
                  sfx.click();
                  setMoveLogOpen(false);
                }}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: '#d9c59d',
                  cursor: 'pointer',
                  padding: 2,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <X size={14} />
              </button>
            </div>
            <div
              ref={moveLogScrollRef}
              style={{
                padding: '8px 10px',
                overflowY: 'auto',
                display: 'flex',
                flexDirection: 'column',
                gap: 4,
              }}
            >
              {movePairs.length === 0 ? (
                <span style={{ fontSize: '0.74rem', color: 'rgba(243, 224, 186, 0.58)', fontStyle: 'italic' }}>
                  {isEn ? 'No moves yet' : 'Belum ada langkah'}
                </span>
              ) : (
                movePairs.map((pair, idx) => (
                  <div
                    key={`${pair.moveNo}-${idx}`}
                    className="tabular"
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '28px 1fr 1fr',
                      alignItems: 'center',
                      gap: 6,
                      padding: '3px 6px',
                      borderRadius: 7,
                      background: idx % 2 === 0 ? 'rgba(255, 224, 163, 0.04)' : 'transparent',
                      fontSize: '0.76rem',
                    }}
                  >
                    <span style={{ color: '#a89068', fontWeight: 700 }}>{pair.moveNo}.</span>
                    <span
                      style={{
                        fontWeight: pair.isLastW ? 800 : 600,
                        color: pair.isLastW ? '#f0cf79' : '#fbf2e2',
                      }}
                    >
                      {pair.w ?? ''}
                    </span>
                    <span
                      style={{
                        fontWeight: pair.isLastB ? 800 : 600,
                        color: pair.isLastB ? '#f0cf79' : '#d7c3a0',
                      }}
                    >
                      {pair.b ?? ''}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* Pawn Promotion Picker Overlay */}
        {promotionOverlay}

        {/* Finished Podium Overlay centered over the live 3D board */}
        {finishedPodiumCard && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              zIndex: 28,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 16,
              background: 'rgba(12, 8, 6, 0.45)',
              backdropFilter: 'blur(3px)',
              WebkitBackdropFilter: 'blur(3px)',
            }}
          >
            {finishedPodiumCard}
          </div>
        )}
      </div>
    );
  }

  // Standalone Finished Podium View in 2D mode
  if (finishedPodiumCard) {
    return finishedPodiumCard;
  }

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 10,
        width: '100%',
        maxWidth: 480,
        margin: '0 auto',
        boxSizing: 'border-box',
      }}
    >
      <style>{`
        @keyframes av-chess-check-pulse {
          0%, 100% { box-shadow: inset 0 0 0 3px #FF4D6D, inset 0 0 18px rgba(255,77,109,0.75); }
          50% { box-shadow: inset 0 0 0 4px #FF8FA3, inset 0 0 28px rgba(255,77,109,0.95); }
        }
        @keyframes av-chess-clock-pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.72; }
        }
        .av-chess-check-sq {
          animation: av-chess-check-pulse 1s ease-in-out infinite;
        }
        .av-chess-clock-low {
          animation: av-chess-clock-pulse 0.9s ease-in-out infinite;
        }
      `}</style>

      {/* Top Meta Bar: Time Control + 3D/2D Toggle + Spectator pill + Last Event */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          width: '100%',
          boxSizing: 'border-box',
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0, flexWrap: 'wrap' }}>
          <span
            className="av-mini-pill tabular"
            style={{
              padding: '3px 9px',
              fontSize: '0.72rem',
              fontWeight: 800,
              background: '#122625',
              color: '#10D9A0',
              border: '1px solid rgba(16,217,160,0.35)',
            }}
          >
            {tcName} {tcBadge}
          </span>
          <ViewModeToggle3D
            mode="2d"
            onChange={(nextMode) => {
              sfx.click();
              setViewMode(nextMode);
            }}
            locale={locale}
            disabled3d={!webglOk}
          />
          {isSpectator && (
            <span className="av-mini-pill" style={{ padding: '3px 10px', fontSize: '0.72rem' }}>
              {isEn ? 'Spectating' : 'Menonton'}
            </span>
          )}
        </div>
        <div
          style={{
            fontSize: '0.78rem',
            color: view.inCheckColor ? '#FF8FA3' : 'var(--av-text-muted)',
            fontWeight: view.inCheckColor ? 700 : 500,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            maxWidth: '100%',
          }}
        >
          {view.lastEvent}
        </div>
      </div>

      {/* Opponent / Top Clock Card */}
      {topPlayer && renderPlayerCard(topPlayer, false)}

      {/* Responsive 8x8 2D Classic SVG Chess Board */}
      <div
        style={{
          position: 'relative',
          width: 'min(100%, 480px)',
          aspectRatio: '1 / 1',
          borderRadius: 14,
          overflow: 'hidden',
          border: '3px solid #122229',
          boxShadow: '0 18px 40px rgba(0,0,0,0.52)',
          background: DARK_SQUARE,
          userSelect: 'none',
          WebkitTapHighlightColor: 'transparent',
        }}
        role="grid"
        aria-label={isEn ? 'Chess board' : 'Papan catur'}
      >
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(8, 1fr)',
            gridTemplateRows: 'repeat(8, 1fr)',
            width: '100%',
            height: '100%',
          }}
        >
          {rows.map((row, displayRowIdx) =>
            cols.map((col, displayColIdx) => {
              const sq = toSquare(row, col);
              const isLight = (row + col) % 2 === 0;
              const piece = view.board[sq];
              const isSelected = selectedSq === sq;
              const isLastFrom = view.lastMove?.from === sq;
              const isLastTo = view.lastMove?.to === sq;
              const isLegalTarget = legalTargetSet.has(sq);
              const isEnPassantCapture =
                isLegalTarget &&
                selectedSq !== null &&
                view.board[selectedSq]?.type === 'p' &&
                sq === view.enPassant &&
                piece === null;
              const isCaptureTarget = isLegalTarget && (piece !== null || isEnPassantCapture);
              const isKingInCheck =
                piece !== null && piece.type === 'k' && view.inCheckColor === piece.color;

              const bg = isSelected
                ? '#3B82A6'
                : isLastFrom || isLastTo
                  ? isLight
                    ? '#E8D98C'
                    : '#7A8C42'
                  : isLight
                    ? LIGHT_SQUARE
                    : DARK_SQUARE;

              const showRankLabel = displayColIdx === 0;
              const showFileLabel = displayRowIdx === 7;
              const coordColor = isLight ? '#2A6E5E' : '#DCEAE6';

              return (
                <button
                  key={sq}
                  type="button"
                  role="gridcell"
                  aria-label={`${FILES[col]}${8 - row}${piece ? ` ${piece.color === 'w' ? 'white' : 'black'} ${piece.type}` : ''}`}
                  className={isKingInCheck ? 'av-chess-check-sq' : undefined}
                  onClick={() => handleSquareClick(sq)}
                  style={{
                    position: 'relative',
                    padding: 0,
                    margin: 0,
                    border: 'none',
                    outline: 'none',
                    background: bg,
                    cursor: isMyTurn && (isLegalTarget || (piece && piece.color === view.myColor))
                      ? 'pointer'
                      : 'default',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: '100%',
                    height: '100%',
                    minWidth: 0,
                    minHeight: 0,
                  }}
                >
                  {showRankLabel && (
                    <span
                      style={{
                        position: 'absolute',
                        top: 2,
                        left: 3,
                        fontSize: '0.58rem',
                        fontWeight: 800,
                        lineHeight: 1,
                        color: coordColor,
                        opacity: 0.85,
                        pointerEvents: 'none',
                      }}
                    >
                      {8 - row}
                    </span>
                  )}
                  {showFileLabel && (
                    <span
                      style={{
                        position: 'absolute',
                        bottom: 2,
                        right: 3,
                        fontSize: '0.58rem',
                        fontWeight: 800,
                        lineHeight: 1,
                        color: coordColor,
                        opacity: 0.85,
                        pointerEvents: 'none',
                      }}
                    >
                      {FILES[col]}
                    </span>
                  )}

                  {piece && (
                    <div
                      style={{
                        width: '84%',
                        height: '84%',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        transform: isSelected ? 'scale(1.06)' : undefined,
                        transition: 'transform 100ms ease',
                      }}
                    >
                      <ChessPieceSvg type={piece.type} color={piece.color} />
                    </div>
                  )}

                  {/* Legal Move Dot */}
                  {isLegalTarget && !isCaptureTarget && (
                    <span
                      style={{
                        position: 'absolute',
                        width: '28%',
                        height: '28%',
                        borderRadius: '50%',
                        background: isLight ? 'rgba(16, 48, 42, 0.38)' : 'rgba(226, 236, 233, 0.48)',
                        pointerEvents: 'none',
                      }}
                    />
                  )}

                  {/* Legal Capture Ring */}
                  {isCaptureTarget && (
                    <span
                      style={{
                        position: 'absolute',
                        inset: '6%',
                        borderRadius: '50%',
                        border: '4px solid rgba(255, 183, 3, 0.88)',
                        boxShadow: 'inset 0 0 6px rgba(0,0,0,0.35)',
                        pointerEvents: 'none',
                      }}
                    />
                  )}
                </button>
              );
            }),
          )}
        </div>

        {/* Pawn Promotion Picker Overlay */}
        {promotionOverlay}
      </div>

      {/* Player / Bottom Clock Card */}
      {bottomPlayer && renderPlayerCard(bottomPlayer, true)}

      {/* Collapsible Horizontal Move History Strip */}
      <div
        style={{
          width: '100%',
          boxSizing: 'border-box',
          borderRadius: 12,
          background: '#0e1422',
          border: '1px solid var(--av-border)',
          overflow: 'hidden',
        }}
      >
        <button
          type="button"
          onClick={() => setHistoryOpen((prev) => !prev)}
          style={{
            width: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '7px 11px',
            background: 'transparent',
            border: 'none',
            color: 'var(--av-text-muted)',
            fontSize: '0.76rem',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <History size={13} />
            {isEn ? 'Moves' : 'Langkah'} ({view.moveHistory.length})
          </span>
          {historyOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </button>

        {historyOpen && (
          <div
            ref={historyScrollRef}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              overflowX: 'auto',
              padding: '0 10px 8px',
              whiteSpace: 'nowrap',
              scrollbarWidth: 'thin',
            }}
          >
            {movePairs.length === 0 ? (
              <span style={{ fontSize: '0.74rem', color: 'var(--av-text-muted)', fontStyle: 'italic' }}>
                {isEn ? 'No moves yet' : 'Belum ada langkah'}
              </span>
            ) : (
              movePairs.map((pair, idx) => (
                <div
                  key={`${pair.moveNo}-${idx}`}
                  className="tabular"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    padding: '3px 7px',
                    borderRadius: 8,
                    background: 'rgba(255,255,255,0.04)',
                    fontSize: '0.75rem',
                    flexShrink: 0,
                  }}
                >
                  <span style={{ color: '#64748B', fontWeight: 700 }}>{pair.moveNo}.</span>
                  {pair.w && (
                    <span
                      style={{
                        fontWeight: pair.isLastW ? 800 : 600,
                        color: pair.isLastW ? '#FFB703' : '#E2ECE9',
                      }}
                    >
                      {pair.w}
                    </span>
                  )}
                  {pair.b && (
                    <span
                      style={{
                        fontWeight: pair.isLastB ? 800 : 600,
                        color: pair.isLastB ? '#FFB703' : '#CBD5E1',
                      }}
                    >
                      {pair.b}
                    </span>
                  )}
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
