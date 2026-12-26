'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArcadeButton, Avatar, sfx } from '@arenaverse/ui';
import { FirstPersonHud, ViewModeToggle3D, supportsWebGL } from '@arenaverse/tabletop-3d';
import { Trophy } from 'lucide-react';
import {
  getLowestEmptyRow,
  type ConnectFourAction,
  type ConnectFourPlayerView,
  type PieceColor,
} from './core';
import { ConnectFourScene3D } from './scene-3d';

const PIECE_HEX: Record<PieceColor, string> = {
  coral: '#FF4D6D',
  amber: '#FFB703',
  cyan: '#00C2FF',
};

const PIECE_DEEP: Record<PieceColor, string> = {
  coral: '#B81D3A',
  amber: '#C47D00',
  cyan: '#007DA8',
};

const PIECE_GLOW: Record<PieceColor, string> = {
  coral: 'rgba(255, 77, 109, 0.55)',
  amber: 'rgba(255, 183, 3, 0.55)',
  cyan: 'rgba(0, 194, 255, 0.55)',
};

const PIECE_TINT: Record<PieceColor, string> = {
  coral: 'rgba(56, 22, 34, 0.85)',
  amber: 'rgba(56, 43, 14, 0.85)',
  cyan: 'rgba(14, 45, 62, 0.85)',
};

const GOMOKU_STARS = new Set(['3,3', '3,11', '7,7', '11,3', '11,11']);

function WebGLFallbackTrigger({ onFallback }: { onFallback: () => void }) {
  useEffect(() => {
    onFallback();
  }, [onFallback]);
  return null;
}

export interface ConnectFourStageProps {
  view: ConnectFourPlayerView;
  locale: 'id' | 'en';
  isSpectator?: boolean;
  onAction: (action: ConnectFourAction) => void;
  onReplay?: () => void;
  onExit?: () => void;
  exitLabel?: string;
}

export function ConnectFourStage({
  view,
  locale,
  isSpectator = false,
  onAction,
  onReplay,
  onExit,
  exitLabel,
}: ConnectFourStageProps) {
  const isEn = locale === 'en';
  const isMyTurn =
    !isSpectator &&
    view.phase === 'playing' &&
    view.myPlayerId !== null &&
    view.myPlayerId === view.currentTurnPlayerId;

  const [hoveredCol, setHoveredCol] = useState<number | null>(null);
  const [hoveredCell, setHoveredCell] = useState<string | null>(null);
  const [webglSupported, setWebglSupported] = useState(true);
  const [viewMode, setViewMode] = useState<'3d' | '2d'>('3d');
  const [recenterKey, setRecenterKey] = useState(0);

  useEffect(() => {
    const ok = supportsWebGL();
    setWebglSupported(ok);
    if (!ok) {
      setViewMode('2d');
    }
  }, []);

  const handleWebGLFallback = useCallback(() => {
    setWebglSupported(false);
    setViewMode('2d');
  }, []);

  const handleRecenter = useCallback(() => {
    sfx.click();
    setRecenterKey((k) => k + 1);
  }, []);

  const victoryPlayedRef = useRef(false);
  const prevMoveCountRef = useRef(view.moveCount);

  useEffect(() => {
    if (view.phase === 'finished' && !victoryPlayedRef.current) {
      victoryPlayedRef.current = true;
      sfx.victory();
    } else if (view.phase !== 'finished') {
      victoryPlayedRef.current = false;
    }
  }, [view.phase]);

  useEffect(() => {
    if (view.moveCount > prevMoveCountRef.current) {
      sfx.hit(view.phase === 'finished');
    }
    prevMoveCountRef.current = view.moveCount;
  }, [view.moveCount, view.phase]);

  const winSet = useMemo(() => {
    const s = new Set<string>();
    for (const [r, c] of view.winningCells) {
      s.add(`${r},${c}`);
    }
    return s;
  }, [view.winningCells]);

  const playerByMark = useMemo(() => {
    const map: Record<1 | 2, ConnectFourPlayerView['players'][number] | undefined> = {
      1: view.players.find((p) => p.mark === 1),
      2: view.players.find((p) => p.mark === 2),
    };
    return map;
  }, [view.players]);

  const myPlayer = view.players.find((p) => p.playerId === view.myPlayerId);
  const activePlayer = view.players.find((p) => p.playerId === view.currentTurnPlayerId);
  const turnSec = Math.max(0, Math.ceil(view.turnRemainingMs / 1000));
  const activeColor: PieceColor = activePlayer?.color ?? 'coral';
  const myColor: PieceColor = myPlayer?.color ?? activeColor;

  const is3D = viewMode === '3d' && webglSupported;

  const turnLabel =
    view.phase === 'finished'
      ? view.isDraw
        ? isEn
          ? 'Draw'
          : 'Seri'
        : isEn
          ? 'Finished'
          : 'Selesai'
      : isMyTurn
        ? isEn
          ? 'Your turn'
          : 'Giliranmu'
        : activePlayer
          ? isEn
            ? `${activePlayer.nickname}'s turn`
            : `Giliran ${activePlayer.nickname}`
          : undefined;

  const variantDim = view.variant === 'gomoku' ? '15×15' : '7×6';
  const lastMoveLabel = view.lastMove
    ? view.variant === 'gomoku'
      ? `(${view.lastMove.row + 1},${view.lastMove.col + 1})`
      : `${isEn ? 'Col' : 'Kol'} ${view.lastMove.col + 1}`
    : isEn
      ? 'Start'
      : 'Mulai';
  const statusText = `${variantDim} · ${lastMoveLabel}`;

  const renderFinishedPodium = (asOverlay: boolean) => {
    if (view.phase !== 'finished' || !view.outcome) return null;
    const winnerRanking = view.outcome.rankings[0];
    const headline = view.isDraw
      ? isEn
        ? 'Draw Match!'
        : 'Hasil Seri!'
      : `${isEn ? 'Winner' : 'Pemenang'}: ${winnerRanking?.nickname ?? ''}`;

    return (
      <div
        className="av-blitz-stage"
        style={{
          width: asOverlay ? 'min(92%, 440px)' : '100%',
          maxWidth: asOverlay ? 440 : '100%',
          boxSizing: 'border-box',
          pointerEvents: 'auto',
          ...(asOverlay
            ? {
                padding: '20px 22px',
                borderRadius: 20,
                background: 'rgba(18, 12, 9, 0.86)',
                backdropFilter: 'blur(14px)',
                WebkitBackdropFilter: 'blur(14px)',
                border: '1px solid rgba(226, 180, 90, 0.42)',
                boxShadow: '0 24px 60px rgba(0, 0, 0, 0.72)',
              }
            : null),
        }}
      >
        <div style={{ textAlign: 'center', padding: '8px 0' }}>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              color: view.isDraw ? 'var(--av-cyan)' : 'var(--av-amber)',
              fontWeight: 700,
              marginBottom: 6,
            }}
          >
            <Trophy size={22} />
            <span>
              {view.variant === 'gomoku'
                ? isEn
                  ? 'Gomoku Complete!'
                  : 'Gomoku Selesai!'
                : isEn
                  ? 'Connect Four Complete!'
                  : 'Connect Four Selesai!'}
            </span>
          </div>
          <h2 style={{ margin: 0, fontFamily: 'var(--av-font-display)', fontSize: '1.6rem' }}>
            {headline}
          </h2>
          <div style={{ fontSize: '0.82rem', color: 'var(--av-text-muted)', marginTop: 4 }}>
            {view.moveCount} {isEn ? 'moves' : 'langkah'} · {view.targetLen}
            {isEn ? '-in-a-row' : ' beruntun'}
          </div>
        </div>

        <div className="av-podium-list">
          {view.outcome.rankings.map((r) => {
            const pRec = view.players.find((p) => p.playerId === r.playerId);
            const pColor = pRec?.color ?? 'coral';
            return (
              <div key={r.playerId} className="av-podium-row" data-rank={r.rank}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                  <span className="tabular" style={{ fontWeight: 800, width: 28, flexShrink: 0 }}>
                    #{r.rank}
                  </span>
                  {pRec && <Avatar config={pRec.avatarConfig} size={34} isBot={r.isBot} />}
                  <span
                    style={{
                      width: 10,
                      height: 10,
                      borderRadius: '50%',
                      background: PIECE_HEX[pColor],
                      boxShadow: `0 0 8px ${PIECE_GLOW[pColor]}`,
                      flexShrink: 0,
                    }}
                  />
                  <span
                    style={{
                      fontWeight: 700,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {r.nickname}
                  </span>
                </div>
                <span
                  className="tabular"
                  style={{ fontWeight: 800, fontFamily: 'var(--av-font-display)', flexShrink: 0 }}
                >
                  {r.score} pts
                </span>
              </div>
            );
          })}
        </div>

        <div style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap' }}>
          {onReplay && (
            <ArcadeButton
              variant="primary"
              onClick={() => {
                sfx.click();
                onReplay();
              }}
            >
              {isEn ? 'Play Again' : 'Main Lagi'}
            </ArcadeButton>
          )}
          {onExit && (
            <ArcadeButton
              variant="secondary"
              onClick={() => {
                sfx.click();
                onExit();
              }}
            >
              {exitLabel ?? (isEn ? 'Back' : 'Kembali')}
            </ArcadeButton>
          )}
        </div>
      </div>
    );
  };

  if (is3D) {
    return (
      <div
        style={{
          position: 'relative',
          width: '100%',
          height: 'clamp(460px, calc(100dvh - 156px), 760px)',
          minHeight: 360,
          borderRadius: 20,
          overflow: 'hidden',
          background: '#120b08',
          boxSizing: 'border-box',
        }}
      >
        <ConnectFourScene3D
          view={view}
          locale={locale}
          isMyTurn={isMyTurn}
          myColor={myColor}
          winSet={winSet}
          playerByMark={playerByMark}
          onAction={onAction}
          onPlayClick={() => sfx.click()}
          fallback2d={<WebGLFallbackTrigger onFallback={handleWebGLFallback} />}
          onWebGLContextLost={handleWebGLFallback}
          recenterKey={recenterKey}
        />

        <FirstPersonHud
          locale={locale}
          turnLabel={turnLabel}
          timerText={view.phase === 'playing' ? `${turnSec}s` : undefined}
          timerUrgent={view.phase === 'playing' && turnSec <= 5}
          statusText={statusText}
          isSpectator={isSpectator}
          onRecenter={handleRecenter}
          onSwitch2D={() => {
            sfx.click();
            setViewMode('2d');
          }}
        />

        {view.phase === 'finished' && view.outcome && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              zIndex: 30,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 16,
              background: 'rgba(12, 7, 5, 0.42)',
              boxSizing: 'border-box',
            }}
          >
            {renderFinishedPodium(true)}
          </div>
        )}
      </div>
    );
  }

  if (view.phase === 'finished' && view.outcome) {
    return renderFinishedPodium(false);
  }

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 12,
        width: '100%',
        maxWidth: '100%',
        minWidth: 0,
        boxSizing: 'border-box',
      }}
    >
      <style>{`
        @keyframes av-c4-win-pulse {
          0%, 100% { transform: scale(1); filter: brightness(1); }
          50% { transform: scale(1.06); filter: brightness(1.18); }
        }
        .av-c4-col-btn:focus-visible {
          outline: 2px solid rgba(255, 255, 255, 0.85);
          outline-offset: -2px;
        }
        .av-gm-cell-btn:focus-visible {
          outline: 2px solid #FFFFFF;
          outline-offset: -2px;
          z-index: 3;
        }
      `}</style>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: isSpectator ? 'space-between' : 'center',
          flexWrap: 'wrap',
          gap: 8,
          width: '100%',
          maxWidth: 480,
          boxSizing: 'border-box',
        }}
      >
        {isSpectator && (
          <span className="av-mini-pill" style={{ padding: '6px 14px', fontSize: '0.82rem' }}>
            {isEn ? 'Spectating match' : 'Menonton pertandingan'}
          </span>
        )}
        <ViewModeToggle3D
          mode={viewMode}
          onChange={setViewMode}
          locale={locale}
          disabled3d={!webglSupported}
        />
      </div>

      {/* Player turn chips with timer pill */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
          gap: 8,
          width: '100%',
          maxWidth: 480,
          boxSizing: 'border-box',
        }}
      >
        {view.players.map((p) => {
          const isActive = p.playerId === view.currentTurnPlayerId && view.phase === 'playing';
          const isMe = p.playerId === view.myPlayerId;
          const hex = PIECE_HEX[p.color];
          return (
            <div
              key={p.playerId}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                padding: '8px 10px',
                borderRadius: 12,
                background: isActive ? PIECE_TINT[p.color] : 'rgba(14, 20, 34, 0.92)',
                border: isActive ? `2px solid ${hex}` : '1px solid var(--av-border)',
                boxShadow: isActive ? `0 0 18px ${PIECE_GLOW[p.color]}` : 'none',
                minWidth: 0,
                boxSizing: 'border-box',
                transition: 'border-color 180ms ease, box-shadow 180ms ease, background 180ms ease',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                <span
                  style={{
                    width: 14,
                    height: 14,
                    borderRadius: '50%',
                    background: `radial-gradient(circle at 35% 30%, #FFFFFF 0%, ${hex} 34%, ${PIECE_DEEP[p.color]} 100%)`,
                    boxShadow: `0 0 8px ${PIECE_GLOW[p.color]}`,
                    flexShrink: 0,
                  }}
                />
                <div style={{ minWidth: 0 }}>
                  <div
                    style={{
                      fontSize: '0.82rem',
                      fontWeight: 700,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {p.nickname}
                  </div>
                  <div style={{ fontSize: '0.7rem', color: 'var(--av-text-muted)' }}>
                    {isActive
                      ? isMe
                        ? isEn
                          ? 'Your turn'
                          : 'Giliranmu'
                        : isEn
                          ? 'Thinking...'
                          : 'Berpikir...'
                      : isMe
                        ? isEn
                          ? 'You'
                          : 'Kamu'
                        : isEn
                          ? 'Waiting'
                          : 'Menunggu'}
                  </div>
                </div>
              </div>

              {isActive && (
                <span
                  className="tabular"
                  style={{
                    padding: '3px 8px',
                    borderRadius: 999,
                    fontSize: '0.74rem',
                    fontWeight: 800,
                    background: turnSec <= 5 ? 'rgba(255, 77, 109, 0.24)' : 'rgba(255, 255, 255, 0.1)',
                    color: turnSec <= 5 ? '#FF758F' : '#F8FAFC',
                    border: turnSec <= 5 ? '1px solid #FF4D6D' : '1px solid rgba(255,255,255,0.16)',
                    flexShrink: 0,
                  }}
                >
                  {turnSec}s
                </span>
              )}
            </div>
          );
        })}
      </div>

      {/* Board Surface */}
      {view.variant === 'connect4' ? (
        <div
          style={{
            width: 'min(100%, 460px)',
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
            boxSizing: 'border-box',
          }}
        >
          {/* Column drop preview row */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: `repeat(${view.cols}, minmax(0, 1fr))`,
              gap: 'clamp(4px, 1.4vw, 8px)',
              padding: '0 clamp(8px, 2.2vw, 14px)',
              boxSizing: 'border-box',
            }}
            aria-hidden="true"
          >
            {Array.from({ length: view.cols }, (_, col) => {
              const colOpen = view.board[0]?.[col] === 0;
              const showPreview = isMyTurn && colOpen && hoveredCol === col;
              return (
                <div
                  key={col}
                  style={{
                    width: '100%',
                    aspectRatio: '1 / 1',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <div
                    style={{
                      width: '82%',
                      height: '82%',
                      borderRadius: '50%',
                      background: `radial-gradient(circle at 32% 28%, rgba(255,255,255,0.85) 0%, ${PIECE_HEX[myColor]} 42%, ${PIECE_DEEP[myColor]} 100%)`,
                      boxShadow: showPreview ? `0 8px 18px ${PIECE_GLOW[myColor]}` : 'none',
                      opacity: showPreview ? 0.92 : 0,
                      transform: showPreview ? 'translateY(0) scale(1)' : 'translateY(-6px) scale(0.75)',
                      transition: 'opacity 140ms ease, transform 140ms ease',
                      border: '2px solid rgba(255,255,255,0.55)',
                    }}
                  />
                </div>
              );
            })}
          </div>

          {/* Glossy Cobalt-Blue Connect 4 Frame */}
          <div
            role="grid"
            aria-label="Connect Four board"
            onMouseLeave={() => setHoveredCol(null)}
            style={{
              position: 'relative',
              width: '100%',
              padding: 'clamp(8px, 2.2vw, 14px)',
              borderRadius: 'clamp(14px, 4vw, 22px)',
              background: 'linear-gradient(180deg, #2563EB 0%, #1D4ED8 38%, #153AA8 78%, #0E2978 100%)',
              border: '2px solid rgba(147, 197, 253, 0.45)',
              boxShadow:
                '0 18px 38px rgba(2, 6, 23, 0.65), inset 0 2px 0 rgba(255, 255, 255, 0.35), inset 0 -6px 12px rgba(9, 17, 52, 0.65)',
              boxSizing: 'border-box',
            }}
          >
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: `repeat(${view.cols}, minmax(0, 1fr))`,
                gap: 'clamp(4px, 1.4vw, 8px)',
                boxSizing: 'border-box',
              }}
            >
              {Array.from({ length: view.cols }, (_, col) => {
                const landingRow = getLowestEmptyRow(view.board, col);
                const isLegalCol = isMyTurn && landingRow !== -1;
                const isHovered = hoveredCol === col && isLegalCol;

                return (
                  <button
                    key={col}
                    type="button"
                    className="av-c4-col-btn"
                    disabled={!isLegalCol}
                    aria-label={
                      isEn ? `Drop disc in column ${col + 1}` : `Jatuhkan keping di kolom ${col + 1}`
                    }
                    onMouseEnter={() => setHoveredCol(col)}
                    onFocus={() => setHoveredCol(col)}
                    onBlur={() => setHoveredCol((prev) => (prev === col ? null : prev))}
                    onClick={() => {
                      if (!isLegalCol) return;
                      sfx.click();
                      onAction({ type: 'DROP_DISC', col });
                    }}
                    style={{
                      appearance: 'none',
                      border: 'none',
                      margin: 0,
                      padding: 0,
                      background: isHovered ? 'rgba(255, 255, 255, 0.12)' : 'transparent',
                      borderRadius: 999,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 'clamp(4px, 1.4vw, 8px)',
                      cursor: isLegalCol ? 'pointer' : 'default',
                      minWidth: 0,
                      transition: 'background 140ms ease',
                    }}
                  >
                    {Array.from({ length: view.rows }, (_, row) => {
                      const cell = view.board[row]?.[col] ?? 0;
                      const isWin = winSet.has(`${row},${col}`);
                      const isLast = view.lastMove?.row === row && view.lastMove?.col === col;
                      const isLandingPreview = isHovered && landingRow === row;
                      const owner = cell === 1 || cell === 2 ? playerByMark[cell] : undefined;
                      const color: PieceColor = owner?.color ?? (cell === 1 ? 'coral' : 'amber');

                      return (
                        <div
                          key={row}
                          style={{
                            position: 'relative',
                            width: '100%',
                            aspectRatio: '1 / 1',
                            borderRadius: '50%',
                            background:
                              cell === 0
                                ? '#081229'
                                : `radial-gradient(circle at 32% 28%, rgba(255,255,255,0.88) 0%, ${PIECE_HEX[color]} 36%, ${PIECE_DEEP[color]} 100%)`,
                            boxShadow:
                              cell === 0
                                ? isLandingPreview
                                  ? `inset 0 0 0 2px ${PIECE_HEX[myColor]}, inset 0 4px 10px rgba(0,0,0,0.8)`
                                  : 'inset 0 4px 10px rgba(0, 0, 0, 0.78), 0 1px 0 rgba(255, 255, 255, 0.22)'
                                : isWin
                                  ? `0 0 0 3px #FFFFFF, 0 0 20px ${PIECE_HEX[color]}, inset 0 -3px 6px rgba(0,0,0,0.28)`
                                  : `inset 0 -3px 6px rgba(0, 0, 0, 0.32), 0 2px 5px rgba(0, 0, 0, 0.45)`,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            boxSizing: 'border-box',
                            animation: isWin ? 'av-c4-win-pulse 1.1s ease-in-out infinite' : 'none',
                            transition: 'box-shadow 150ms ease, background 150ms ease',
                          }}
                        >
                          {cell === 0 && isLandingPreview && (
                            <span
                              style={{
                                width: '68%',
                                height: '68%',
                                borderRadius: '50%',
                                background: PIECE_HEX[myColor],
                                opacity: 0.28,
                              }}
                            />
                          )}
                          {cell !== 0 && isLast && (
                            <span
                              style={{
                                width: '26%',
                                height: '26%',
                                borderRadius: '50%',
                                background: '#FFFFFF',
                                opacity: 0.9,
                                boxShadow: '0 0 6px rgba(0,0,0,0.45)',
                              }}
                            />
                          )}
                        </div>
                      );
                    })}
                  </button>
                );
              })}
            </div>
          </div>
          {/* Subtle stand bar under glossy cobalt frame */}
          <div
            aria-hidden="true"
            style={{
              height: 8,
              width: '92%',
              margin: '-2px auto 0',
              borderRadius: '0 0 10px 10px',
              background: 'linear-gradient(180deg, #0D2263 0%, #071338 100%)',
              boxShadow: '0 6px 16px rgba(0,0,0,0.5)',
            }}
          />
        </div>
      ) : (
        /* Tactile Warm-Slate 15x15 Gomoku Grid */
        <div
          style={{
            width: 'min(100%, 480px)',
            aspectRatio: '1 / 1',
            padding: 'clamp(4px, 1.5vw, 10px)',
            borderRadius: 'clamp(12px, 3.2vw, 18px)',
            background: 'linear-gradient(155deg, #2B313D 0%, #20252F 55%, #191D26 100%)',
            border: '2px solid rgba(148, 163, 184, 0.28)',
            boxShadow:
              '0 18px 40px rgba(2, 6, 23, 0.62), inset 0 1px 0 rgba(255, 255, 255, 0.12)',
            boxSizing: 'border-box',
          }}
        >
          <div
            role="grid"
            aria-label="Gomoku board"
            onMouseLeave={() => setHoveredCell(null)}
            style={{
              width: '100%',
              height: '100%',
              display: 'grid',
              gridTemplateColumns: `repeat(${view.cols}, minmax(0, 1fr))`,
              gridTemplateRows: `repeat(${view.rows}, minmax(0, 1fr))`,
              boxSizing: 'border-box',
              borderRadius: 8,
              overflow: 'hidden',
              background: '#232833',
              border: '1px solid rgba(148, 163, 184, 0.25)',
            }}
          >
            {Array.from({ length: view.rows }, (_, row) =>
              Array.from({ length: view.cols }, (_, col) => {
                const key = `${row},${col}`;
                const cell = view.board[row]?.[col] ?? 0;
                const isLegalCell = isMyTurn && cell === 0;
                const isWin = winSet.has(key);
                const isLast = view.lastMove?.row === row && view.lastMove?.col === col;
                const isStar = GOMOKU_STARS.has(key);
                const isHover = isLegalCell && hoveredCell === key;
                const owner = cell === 1 || cell === 2 ? playerByMark[cell] : undefined;
                const color: PieceColor = owner?.color ?? (cell === 1 ? 'coral' : 'cyan');

                return (
                  <button
                    key={key}
                    type="button"
                    className="av-gm-cell-btn"
                    disabled={!isLegalCell}
                    aria-label={
                      isEn
                        ? `Row ${row + 1}, Column ${col + 1}`
                        : `Baris ${row + 1}, Kolom ${col + 1}`
                    }
                    onMouseEnter={() => setHoveredCell(key)}
                    onFocus={() => setHoveredCell(key)}
                    onBlur={() => setHoveredCell((prev) => (prev === key ? null : prev))}
                    onClick={() => {
                      if (!isLegalCell) return;
                      sfx.click();
                      onAction({ type: 'PLACE_STONE', row, col });
                    }}
                    style={{
                      position: 'relative',
                      appearance: 'none',
                      border: 'none',
                      padding: 0,
                      margin: 0,
                      minWidth: 0,
                      minHeight: 0,
                      width: '100%',
                      height: '100%',
                      background: isHover ? 'rgba(255, 255, 255, 0.08)' : 'transparent',
                      cursor: isLegalCell ? 'pointer' : 'default',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      boxSizing: 'border-box',
                    }}
                  >
                    {/* Crisp slate intersection hairlines */}
                    <span
                      aria-hidden="true"
                      style={{
                        position: 'absolute',
                        left: col === 0 ? '50%' : 0,
                        right: col === view.cols - 1 ? '50%' : 0,
                        top: '50%',
                        height: 1,
                        transform: 'translateY(-0.5px)',
                        background: 'rgba(203, 213, 225, 0.24)',
                        pointerEvents: 'none',
                      }}
                    />
                    <span
                      aria-hidden="true"
                      style={{
                        position: 'absolute',
                        top: row === 0 ? '50%' : 0,
                        bottom: row === view.rows - 1 ? '50%' : 0,
                        left: '50%',
                        width: 1,
                        transform: 'translateX(-0.5px)',
                        background: 'rgba(203, 213, 225, 0.24)',
                        pointerEvents: 'none',
                      }}
                    />

                    {/* Star point dot (hoshi) */}
                    {cell === 0 && isStar && !isHover && (
                      <span
                        aria-hidden="true"
                        style={{
                          position: 'relative',
                          width: '22%',
                          height: '22%',
                          borderRadius: '50%',
                          background: 'rgba(226, 232, 240, 0.45)',
                          pointerEvents: 'none',
                        }}
                      />
                    )}

                    {/* Hover stone preview */}
                    {isHover && (
                      <span
                        aria-hidden="true"
                        style={{
                          position: 'relative',
                          width: '72%',
                          height: '72%',
                          borderRadius: '50%',
                          background: PIECE_HEX[myColor],
                          opacity: 0.45,
                          boxShadow: `0 0 8px ${PIECE_GLOW[myColor]}`,
                          pointerEvents: 'none',
                        }}
                      />
                    )}

                    {/* Placed coral / cyan glowing stone */}
                    {cell !== 0 && (
                      <span
                        style={{
                          position: 'relative',
                          width: '82%',
                          height: '82%',
                          borderRadius: '50%',
                          background: `radial-gradient(circle at 33% 28%, rgba(255,255,255,0.9) 0%, ${PIECE_HEX[color]} 36%, ${PIECE_DEEP[color]} 100%)`,
                          boxShadow: isWin
                            ? `0 0 0 2px #FFFFFF, 0 0 14px ${PIECE_HEX[color]}`
                            : `0 2px 5px rgba(0, 0, 0, 0.5), 0 0 10px ${PIECE_GLOW[color]}`,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          animation: isWin ? 'av-c4-win-pulse 1.1s ease-in-out infinite' : 'none',
                          zIndex: isWin ? 2 : 1,
                        }}
                      >
                        {isLast && (
                          <span
                            style={{
                              width: '30%',
                              height: '30%',
                              borderRadius: '50%',
                              background: '#0F172A',
                              border: '1.5px solid #FFFFFF',
                              boxSizing: 'border-box',
                            }}
                          />
                        )}
                      </span>
                    )}
                  </button>
                );
              }),
            )}
          </div>
        </div>
      )}

      {/* Status bar */}
      <div
        style={{
          width: '100%',
          maxWidth: 480,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          padding: '10px 14px',
          borderRadius: 14,
          background: 'rgba(14, 20, 34, 0.94)',
          border: '1px solid var(--av-border-strong)',
          boxSizing: 'border-box',
        }}
      >
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#F8FAFC' }}>
            {view.lastEvent}
          </div>
          <div style={{ fontSize: '0.72rem', color: 'var(--av-text-muted)' }}>
            {view.variant === 'gomoku' ? 'Gomoku 15×15' : 'Connect 4 · 7×6'} · {view.moveCount}{' '}
            {isEn ? 'moves' : 'langkah'}
          </div>
        </div>

        {isMyTurn && (
          <span
            className="av-mini-pill av-mini-pill-amber"
            style={{ padding: '5px 10px', fontSize: '0.74rem', flexShrink: 0 }}
          >
            {view.variant === 'gomoku'
              ? isEn
                ? 'Tap a grid point'
                : 'Ketuk titik papan'
              : isEn
                ? 'Pick a column'
                : 'Pilih kolom'}
          </span>
        )}
      </div>
    </div>
  );
}
