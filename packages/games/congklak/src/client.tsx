'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArcadeButton, Avatar, sfx } from '@arenaverse/ui';
import { FirstPersonHud, ViewModeToggle3D, supportsWebGL } from '@arenaverse/tabletop-3d';
import { Flame, Sparkles, Trophy } from 'lucide-react';
import {
  CONGKLAK_P0_LUMBUNG,
  CONGKLAK_P1_LUMBUNG,
  CONGKLAK_TOTAL_SEEDS,
  toRelativePitIndex,
  type CongklakAction,
  type CongklakPlayerView,
  type CongklakSeat,
} from './core';
import { CongklakScene3D } from './scene-3d';

const DOT_PALETTE = ['#f8f1e4', '#2dd4bf', '#f59e0b'] as const;

export interface CongklakStageProps {
  view: CongklakPlayerView;
  locale: 'id' | 'en';
  isSpectator?: boolean;
  onAction: (action: CongklakAction) => void;
  onReplay?: () => void;
  onExit?: () => void;
  exitLabel?: string;
}

function seedDots2D(count: number, maxDots: number, maxRadius: number, pitKey: number) {
  const dots: Array<{ cx: number; cy: number; fill: string }> = [];
  const n = Math.min(count, maxDots);
  for (let i = 0; i < n; i += 1) {
    const angle = i * 2.39996 + (pitKey % 5) * 0.4;
    const r = i === 0 ? 0 : Math.sqrt(i / Math.max(1, n)) * maxRadius;
    dots.push({
      cx: Math.cos(angle) * r,
      cy: Math.sin(angle) * r,
      fill: DOT_PALETTE[(pitKey + i) % DOT_PALETTE.length],
    });
  }
  return dots;
}

function PlayerScoreBar({
  nickname,
  avatarConfig,
  isBot,
  lumbungCount,
  isActive,
  turnSec,
  isOpponent,
  accent,
  locale,
}: {
  nickname: string;
  avatarConfig: string;
  isBot: boolean;
  lumbungCount: number;
  isActive: boolean;
  turnSec: number;
  isOpponent: boolean;
  accent: string;
  locale: 'id' | 'en';
}) {
  const pct = Math.min(100, Math.round((lumbungCount / CONGKLAK_TOTAL_SEEDS) * 100));
  return (
    <div
      style={{
        width: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        padding: '10px 14px',
        borderRadius: 14,
        background: isActive
          ? isOpponent
            ? 'rgba(120, 53, 15, 0.32)'
            : 'rgba(8, 51, 68, 0.42)'
          : '#0e1422',
        border: isActive ? `2px solid ${accent}` : '1px solid rgba(148, 163, 184, 0.2)',
        boxShadow: isActive ? `0 0 18px ${accent}33` : 'none',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flex: 1 }}>
        <Avatar config={avatarConfig} size={36} isBot={isBot} />
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <span
              style={{
                fontWeight: 700,
                fontSize: '0.9rem',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {nickname}
            </span>
            {isActive && (
              <span
                className="tabular"
                style={{
                  fontSize: '0.72rem',
                  fontWeight: 800,
                  padding: '2px 7px',
                  borderRadius: 999,
                  background: turnSec <= 5 ? 'rgba(244, 63, 94, 0.24)' : `${accent}26`,
                  color: turnSec <= 5 ? '#fda4af' : accent,
                  border: `1px solid ${turnSec <= 5 ? '#f43f5e' : accent}66`,
                }}
              >
                {turnSec}s
              </span>
            )}
          </div>

          {/* Seed progress bar toward 98 (with 49-seed win threshold mark) */}
          <div
            style={{
              position: 'relative',
              height: 6,
              marginTop: 6,
              borderRadius: 999,
              background: 'rgba(148, 163, 184, 0.16)',
              overflow: 'hidden',
              maxWidth: 240,
            }}
          >
            <div
              style={{
                height: '100%',
                width: `${pct}%`,
                borderRadius: 999,
                background: `linear-gradient(90deg, ${accent}, #fde68a)`,
                transition: 'width 280ms ease',
              }}
            />
            <div
              title={locale === 'en' ? 'Win threshold: 50+' : 'Batas menang: 50+'}
              style={{
                position: 'absolute',
                left: '50%',
                top: 0,
                bottom: 0,
                width: 1.5,
                background: 'rgba(255, 255, 255, 0.5)',
              }}
            />
          </div>
        </div>
      </div>

      <div style={{ textAlign: 'right', flexShrink: 0 }}>
        <div
          className="tabular"
          style={{
            fontFamily: 'var(--av-font-display)',
            fontSize: '1.28rem',
            fontWeight: 800,
            color: accent,
            lineHeight: 1.05,
          }}
        >
          {lumbungCount}
          <span style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--av-text-muted)' }}>
            /{CONGKLAK_TOTAL_SEEDS}
          </span>
        </div>
        <div style={{ fontSize: '0.68rem', textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--av-text-muted)' }}>
          Lumbung
        </div>
      </div>
    </div>
  );
}

export function CongklakStage({
  view,
  locale,
  isSpectator = false,
  onAction,
  onReplay,
  onExit,
  exitLabel,
}: CongklakStageProps) {
  const isEn = locale === 'en';
  const viewerSeat: CongklakSeat = view.mySeat ?? 0;
  const oppSeat: CongklakSeat = viewerSeat === 0 ? 1 : 0;
  const mePlayer = view.players.find((p) => p.seatIndex === viewerSeat) ?? view.players[0];
  const oppPlayer = view.players.find((p) => p.seatIndex === oppSeat) ?? view.players[1];

  const isMyTurn = !isSpectator && view.phase === 'playing' && view.myPlayerId === view.currentTurnPlayerId;
  const turnSec = Math.ceil(view.turnRemainingMs / 1000);
  const legalSet = useMemo(() => new Set(view.legalPitIndices), [view.legalPitIndices]);

  const [webglSupported, setWebglSupported] = useState(true);
  const [viewMode, setViewMode] = useState<'3d' | '2d'>('3d');
  const [recenterKey, setRecenterKey] = useState(0);

  const victoryPlayedRef = useRef(false);
  const prevMoveRef = useRef(view.moveNumber);
  const lastEvent = view.lastEvent;

  useEffect(() => {
    const supported = supportsWebGL();
    setWebglSupported(supported);
    if (!supported) {
      setViewMode('2d');
    }
  }, []);

  useEffect(() => {
    if (view.phase === 'finished' && !victoryPlayedRef.current) {
      victoryPlayedRef.current = true;
      sfx.victory();
    } else if (view.phase !== 'finished') {
      victoryPlayedRef.current = false;
    }
  }, [view.phase]);

  useEffect(() => {
    if (view.moveNumber > prevMoveRef.current && view.lastEvent) {
      prevMoveRef.current = view.moveNumber;
      if (view.lastEvent.capturedCount > 0) {
        sfx.capture();
      } else if (view.lastEvent.extraTurn) {
        sfx.sink();
      } else if (view.lastEvent.actorId !== view.myPlayerId) {
        sfx.hit(false);
      }
    }
  }, [view.moveNumber, view.lastEvent, view.myPlayerId]);

  const activePlayer = view.players.find((p) => p.playerId === view.currentTurnPlayerId);
  const turnLabel =
    view.phase === 'playing'
      ? isMyTurn
        ? isEn
          ? 'Your Turn'
          : 'Giliranmu'
        : activePlayer
          ? isEn
            ? `${activePlayer.nickname}'s Turn`
            : `Giliran ${activePlayer.nickname}`
          : isEn
            ? 'Waiting…'
            : 'Menunggu…'
      : undefined;
  const timerText = view.phase === 'playing' ? `${turnSec}s` : undefined;
  const timerUrgent = view.phase === 'playing' && turnSec <= 5;

  const statusText = useMemo(() => {
    if (lastEvent?.capturedCount && lastEvent?.extraTurn) {
      return isEn
        ? `NEMBAK +${lastEvent.capturedCount}! · Extra Turn!`
        : `NEMBAK +${lastEvent.capturedCount}! · Main Lagi!`;
    }
    if (lastEvent?.capturedCount) {
      return isMyTurn
        ? isEn
          ? `NEMBAK +${lastEvent.capturedCount}! · Tap a glowing pit`
          : `NEMBAK +${lastEvent.capturedCount}! · Klik lubang menyala`
        : isEn
          ? `NEMBAK +${lastEvent.capturedCount}!`
          : `NEMBAK +${lastEvent.capturedCount}!`;
    }
    if (lastEvent?.extraTurn) {
      return isMyTurn
        ? isEn
          ? 'Extra Turn! · Tap a glowing pit'
          : 'Main Lagi! · Klik lubang menyala'
        : isEn
          ? 'Extra Turn!'
          : 'Main Lagi!';
    }
    if (isMyTurn) {
      return isEn ? 'Tap a glowing pit to sow' : 'Klik lubang menyala untuk menebar';
    }
    if (lastEvent?.message) {
      return lastEvent.message;
    }
    return isEn
      ? 'Choose a glowing pit to sow 7 seeds'
      : 'Pilih lubang menyala untuk menebar 7 biji';
  }, [lastEvent, isEn, isMyTurn]);

  const is3D = viewMode === '3d' && webglSupported;

  const finishedPodium =
    view.phase === 'finished' && view.outcome
      ? (() => {
          const isTie = Boolean(view.outcome.matchSummary.isTie);
          const winner = view.outcome.rankings[0];
          return (
            <div className="av-blitz-stage">
              <div style={{ textAlign: 'center', padding: '10px 0' }}>
                <div
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 8,
                    color: 'var(--av-amber)',
                    fontWeight: 700,
                    marginBottom: 6,
                  }}
                >
                  <Trophy size={22} />
                  <span>{isEn ? 'Congklak Complete!' : 'Congklak Selesai!'}</span>
                </div>
                <h2 style={{ margin: 0, fontFamily: 'var(--av-font-display)', fontSize: '1.65rem' }}>
                  {isTie
                    ? isEn
                      ? 'Draw — 49 vs 49!'
                      : 'Seri — 49 vs 49!'
                    : `${isEn ? 'Winner' : 'Pemenang'}: ${winner?.nickname}`}
                </h2>
              </div>

              <div className="av-podium-list">
                {view.outcome.rankings.map((r) => {
                  const pRec = view.players.find((p) => p.playerId === r.playerId);
                  return (
                    <div key={r.playerId} className="av-podium-row" data-rank={r.rank}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <span className="tabular" style={{ fontWeight: 800, width: 28 }}>
                          #{r.rank}
                        </span>
                        {pRec && <Avatar config={pRec.avatarConfig} size={34} isBot={r.isBot} />}
                        <span style={{ fontWeight: 700 }}>{r.nickname}</span>
                      </div>
                      <span className="tabular" style={{ fontWeight: 800, fontFamily: 'var(--av-font-display)' }}>
                        {r.score} {isEn ? 'seeds' : 'biji'}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'center',
                  gap: 16,
                  flexWrap: 'wrap',
                  fontSize: '0.8rem',
                  color: 'var(--av-text-muted)',
                }}
              >
                <span>
                  {isEn ? 'Captures' : 'Nembak'}: <strong>{String(view.outcome.matchSummary.totalCaptures ?? 0)}</strong>
                </span>
                <span>
                  {isEn ? 'Extra Turns' : 'Main Lagi'}: <strong>{String(view.outcome.matchSummary.totalExtraTurns ?? 0)}</strong>
                </span>
                <span>
                  {isEn ? 'Longest Chain' : 'Putaran Terpanjang'}: <strong>{String(view.outcome.matchSummary.maxLaps ?? 1)}</strong>
                </span>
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
                  <ArcadeButton variant="secondary" onClick={onExit}>
                    {exitLabel ?? (isEn ? 'Back' : 'Kembali')}
                  </ArcadeButton>
                )}
              </div>
            </div>
          );
        })()
      : null;

  if (finishedPodium && !is3D) {
    return finishedPodium;
  }

  // Board indices arranged from the viewer's seated perspective:
  // Bottom row = viewer's own small pits left-to-right; Right = viewer's lumbung
  // Top row = opponent's small pits aligned directly above their opposite pit; Left = opponent's lumbung
  const bottomPits =
    viewerSeat === 0 ? [0, 1, 2, 3, 4, 5, 6] : [8, 9, 10, 11, 12, 13, 14];
  const topPits =
    viewerSeat === 0 ? [14, 13, 12, 11, 10, 9, 8] : [6, 5, 4, 3, 2, 1, 0];
  const rightLumbungPos = viewerSeat === 0 ? CONGKLAK_P0_LUMBUNG : CONGKLAK_P1_LUMBUNG;
  const leftLumbungPos = viewerSeat === 0 ? CONGKLAK_P1_LUMBUNG : CONGKLAK_P0_LUMBUNG;

  const board2D = (
    <div
      style={{
        width: '100%',
        borderRadius: 18,
        padding: '10px 6px',
        background: 'radial-gradient(circle at 50% 45%, #124c42 0%, #092622 100%)',
        border: '1px solid rgba(212, 175, 55, 0.35)',
        boxShadow: '0 18px 40px rgba(0, 0, 0, 0.55)',
      }}
    >
      <svg
        viewBox="0 0 880 284"
        width="100%"
        style={{ display: 'block', touchAction: 'manipulation' }}
        role="img"
        aria-label={isEn ? 'Congklak Dakonan wooden board' : 'Papan Congklak Dakonan kayu'}
      >
        <defs>
          <linearGradient id="ckTeakHull" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#9d5f30" />
            <stop offset="50%" stopColor="#7d4520" />
            <stop offset="100%" stopColor="#4f2810" />
          </linearGradient>
          <radialGradient id="ckPitWell" cx="50%" cy="55%" r="55%">
            <stop offset="0%" stopColor="#140903" />
            <stop offset="68%" stopColor="#35190a" />
            <stop offset="100%" stopColor="#5a2e14" />
          </radialGradient>
          <linearGradient id="ckBrass" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#fde68a" />
            <stop offset="50%" stopColor="#d4af37" />
            <stop offset="100%" stopColor="#926b1d" />
          </linearGradient>
        </defs>

        {/* Boat-shaped carved teak Dakonan hull */}
        <path
          d="M 28 142 C 28 48, 122 18, 224 18 L 656 18 C 758 18, 852 48, 852 142 C 852 236, 758 266, 656 266 L 224 266 C 122 266, 28 236, 28 142 Z"
          fill="url(#ckTeakHull)"
          stroke="url(#ckBrass)"
          strokeWidth="4"
        />

        {/* Carved inner filigree border & center spine */}
        <path
          d="M 52 142 C 52 64, 134 32, 226 32 L 654 32 C 746 32, 828 64, 828 142 C 828 220, 746 252, 654 252 L 226 252 C 134 252, 52 220, 52 142 Z"
          fill="none"
          stroke="rgba(212, 175, 55, 0.34)"
          strokeWidth="1.8"
        />
        <line x1="176" y1="142" x2="704" y2="142" stroke="rgba(212, 175, 55, 0.42)" strokeWidth="2" />

        {/* Ornamental prow medallions */}
        <circle cx="42" cy="142" r="9" fill="url(#ckBrass)" />
        <circle cx="838" cy="142" r="9" fill="url(#ckBrass)" />

        {/* Left Lumbung (Opponent) */}
        {(() => {
          const count = view.pits[leftLumbungPos] ?? 0;
          const extraHighlight = lastEvent?.extraTurn && lastEvent.actorSeat === oppSeat;
          return (
            <g>
              {extraHighlight && (
                <circle cx="118" cy="142" r="56" fill="none" stroke="#fde047" strokeWidth="4" strokeDasharray="8 4" />
              )}
              <circle cx="118" cy="142" r="48" fill="url(#ckPitWell)" stroke="url(#ckBrass)" strokeWidth="3.5" />
              {seedDots2D(count, 16, 30, leftLumbungPos).map((d, idx) => (
                <circle key={idx} cx={118 + d.cx} cy={142 + d.cy} r="4.6" fill={d.fill} opacity="0.92" />
              ))}
              <rect x="92" y="198" width="52" height="24" rx="12" fill="rgba(11, 16, 32, 0.9)" stroke="#d4af37" strokeWidth="1.5" />
              <text x="118" y="215" textAnchor="middle" fill="#fef3c7" fontSize="14" fontWeight="800">
                {count}
              </text>
            </g>
          );
        })()}

        {/* Right Lumbung (Viewer) */}
        {(() => {
          const count = view.pits[rightLumbungPos] ?? 0;
          const extraHighlight = lastEvent?.extraTurn && lastEvent.actorSeat === viewerSeat;
          return (
            <g>
              {extraHighlight && (
                <circle cx="762" cy="142" r="56" fill="none" stroke="#fde047" strokeWidth="4" strokeDasharray="8 4" />
              )}
              <circle cx="762" cy="142" r="48" fill="url(#ckPitWell)" stroke="url(#ckBrass)" strokeWidth="3.5" />
              {seedDots2D(count, 16, 30, rightLumbungPos).map((d, idx) => (
                <circle key={idx} cx={762 + d.cx} cy={142 + d.cy} r="4.6" fill={d.fill} opacity="0.92" />
              ))}
              <rect x="736" y="198" width="52" height="24" rx="12" fill="rgba(11, 16, 32, 0.9)" stroke="#d4af37" strokeWidth="1.5" />
              <text x="762" y="215" textAnchor="middle" fill="#fef3c7" fontSize="14" fontWeight="800">
                {count}
              </text>
            </g>
          );
        })()}

        {/* Top row (Opponent small pits) */}
        {topPits.map((pos, col) => {
          const cx = 212 + col * 76;
          const cy = 90;
          const count = view.pits[pos] ?? 0;
          const capturedHighlight =
            lastEvent !== null &&
            lastEvent.capturedCount > 0 &&
            (lastEvent.capturedPit === pos || lastEvent.landingPit === pos);
          return (
            <g key={pos}>
              {capturedHighlight && (
                <circle cx={cx} cy={cy} r="36" fill="none" stroke="#f59e0b" strokeWidth="3.5" />
              )}
              <circle cx={cx} cy={cy} r="30" fill="url(#ckPitWell)" stroke="url(#ckBrass)" strokeWidth="2.2" />
              {seedDots2D(count, 12, 18, pos).map((d, idx) => (
                <circle key={idx} cx={cx + d.cx} cy={cy + d.cy} r="3.6" fill={d.fill} opacity="0.92" />
              ))}
              <rect x={cx - 17} y={cy - 54} width="34" height="19" rx="9.5" fill="rgba(11, 16, 32, 0.88)" stroke="rgba(148,163,184,0.4)" strokeWidth="1" />
              <text x={cx} y={cy - 40} textAnchor="middle" fill="#f8fafc" fontSize="12" fontWeight="800">
                {count}
              </text>
            </g>
          );
        })}

        {/* Bottom row (Viewer small pits - clickable!) */}
        {bottomPits.map((pos, col) => {
          const cx = 212 + col * 76;
          const cy = 194;
          const count = view.pits[pos] ?? 0;
          const relIdx = toRelativePitIndex(viewerSeat, pos);
          const isClickable = isMyTurn && legalSet.has(relIdx) && count > 0;
          const capturedHighlight =
            lastEvent !== null &&
            lastEvent.capturedCount > 0 &&
            (lastEvent.capturedPit === pos || lastEvent.landingPit === pos);
          return (
            <g
              key={pos}
              style={{ cursor: isClickable ? 'pointer' : 'default' }}
              role={isClickable ? 'button' : undefined}
              aria-label={isClickable ? `${isEn ? 'Sow pit' : 'Tebar lubang'} ${relIdx + 1} (${count})` : undefined}
              onClick={() => {
                if (!isClickable) return;
                sfx.hit(true);
                onAction({ type: 'SOW', pitIndex: relIdx });
              }}
            >
              {isClickable && (
                <>
                  <circle cx={cx} cy={cy} r="39" fill="transparent" />
                  <circle cx={cx} cy={cy} r="35" fill="none" stroke="#22d3ee" strokeWidth="3.2" strokeDasharray="6 4" />
                </>
              )}
              {capturedHighlight && (
                <circle cx={cx} cy={cy} r="37" fill="none" stroke="#f59e0b" strokeWidth="3.5" />
              )}
              <circle
                cx={cx}
                cy={cy}
                r="30"
                fill="url(#ckPitWell)"
                stroke={isClickable ? '#22d3ee' : 'url(#ckBrass)'}
                strokeWidth={isClickable ? 2.6 : 2.2}
              />
              {seedDots2D(count, 12, 18, pos).map((d, idx) => (
                <circle key={idx} cx={cx + d.cx} cy={cy + d.cy} r="3.6" fill={d.fill} opacity="0.94" />
              ))}
              <rect
                x={cx - 17}
                y={cy + 36}
                width="34"
                height="20"
                rx="10"
                fill={isClickable ? 'rgba(8, 51, 68, 0.95)' : 'rgba(11, 16, 32, 0.88)'}
                stroke={isClickable ? '#22d3ee' : 'rgba(148,163,184,0.4)'}
                strokeWidth={isClickable ? 1.5 : 1}
              />
              <text x={cx} y={cy + 50} textAnchor="middle" fill={isClickable ? '#ecfeff' : '#f8fafc'} fontSize="12.5" fontWeight="800">
                {count}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );

  if (is3D) {
    return (
      <div
        style={{
          position: 'relative',
          width: '100%',
          height: 'clamp(480px, calc(100dvh - 156px), 760px)',
          minHeight: 380,
          borderRadius: 18,
          overflow: 'hidden',
        }}
      >
        <CongklakScene3D
          view={view}
          isSpectator={isSpectator}
          recenterKey={recenterKey}
          height="100%"
          minHeight={380}
          onAction={onAction}
          onPitClickSound={() => sfx.hit(true)}
          fallback={board2D}
          onWebGLContextLost={() => {
            setWebglSupported(false);
            setViewMode('2d');
          }}
        />

        {!finishedPodium && (
          <FirstPersonHud
            turnLabel={turnLabel}
            timerText={timerText}
            timerUrgent={timerUrgent}
            statusText={statusText}
            isSpectator={isSpectator}
            locale={locale}
            onRecenter={() => {
              sfx.click();
              setRecenterKey((k) => k + 1);
            }}
            onSwitch2D={() => {
              sfx.click();
              setViewMode('2d');
            }}
          />
        )}

        {finishedPodium && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              zIndex: 30,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 16,
              background: 'rgba(12, 8, 5, 0.56)',
              backdropFilter: 'blur(6px)',
              WebkitBackdropFilter: 'blur(6px)',
              overflowY: 'auto',
            }}
          >
            <div
              style={{
                width: '100%',
                maxWidth: 460,
                borderRadius: 20,
                padding: '20px 18px',
                background: 'rgba(20, 13, 9, 0.9)',
                border: '1px solid rgba(226, 180, 90, 0.42)',
                boxShadow: '0 24px 60px rgba(0, 0, 0, 0.65)',
              }}
            >
              {finishedPodium}
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, alignItems: 'center', width: '100%' }}>
      {/* Top control bar: spectator badge + 3D/2D mode toggle */}
      <div
        style={{
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: isSpectator ? 'space-between' : 'flex-end',
          flexWrap: 'wrap',
          gap: 10,
        }}
      >
        {isSpectator && (
          <span className="av-mini-pill" style={{ padding: '6px 14px', fontSize: '0.82rem' }}>
            {isEn ? 'Spectating match' : 'Menonton pertandingan'}
          </span>
        )}

        <ViewModeToggle3D
          mode="2d"
          disabled3d={!webglSupported}
          locale={locale}
          onChange={(next) => {
            sfx.click();
            setViewMode(next);
          }}
        />
      </div>

      {/* Opponent (North) score bar */}
      {oppPlayer && (
        <PlayerScoreBar
          nickname={oppPlayer.nickname}
          avatarConfig={oppPlayer.avatarConfig}
          isBot={oppPlayer.isBot}
          lumbungCount={view.pits[leftLumbungPos] ?? 0}
          isActive={view.currentTurnPlayerId === oppPlayer.playerId}
          turnSec={turnSec}
          isOpponent
          accent="#f59e0b"
          locale={locale}
        />
      )}

      {/* Classic 2D SVG Carved Teak Board */}
      {board2D}

      {/* Local player (South) score bar */}
      {mePlayer && (
        <PlayerScoreBar
          nickname={mePlayer.nickname}
          avatarConfig={mePlayer.avatarConfig}
          isBot={mePlayer.isBot}
          lumbungCount={view.pits[rightLumbungPos] ?? 0}
          isActive={view.currentTurnPlayerId === mePlayer.playerId}
          turnSec={turnSec}
          isOpponent={false}
          accent="#22d3ee"
          locale={locale}
        />
      )}

      {/* Status & Celebration Dock */}
      <div
        style={{
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 10,
          padding: '10px 14px',
          borderRadius: 14,
          background: '#0e1422',
          border: '1px solid rgba(148, 163, 184, 0.22)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          {lastEvent?.capturedCount ? (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                padding: '4px 10px',
                borderRadius: 999,
                fontSize: '0.76rem',
                fontWeight: 800,
                background: 'rgba(245, 158, 11, 0.22)',
                color: '#fde68a',
                border: '1px solid rgba(245, 158, 11, 0.7)',
              }}
            >
              <Flame size={14} />
              {isEn ? `NEMBAK +${lastEvent.capturedCount}!` : `NEMBAK +${lastEvent.capturedCount}!`}
            </span>
          ) : null}

          {lastEvent?.extraTurn ? (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                padding: '4px 10px',
                borderRadius: 999,
                fontSize: '0.76rem',
                fontWeight: 800,
                background: 'rgba(250, 204, 21, 0.18)',
                color: '#fef08a',
                border: '1px solid rgba(250, 204, 21, 0.68)',
              }}
            >
              <Sparkles size={14} />
              {isEn ? 'EXTRA TURN!' : 'MAIN LAGI!'}
            </span>
          ) : null}

          <span style={{ fontSize: '0.84rem', color: 'var(--av-text-muted)' }}>
            {lastEvent
              ? lastEvent.message
              : isEn
                ? 'Choose a glowing pit to sow 7 seeds counterclockwise.'
                : 'Pilih lubang yang menyala untuk menebar 7 biji berlawanan arah jarum jam.'}
          </span>
        </div>

        {isMyTurn && (
          <span className="av-mini-pill av-mini-pill-amber" style={{ padding: '5px 12px', fontSize: '0.78rem' }}>
            {isEn ? 'Tap a glowing pit' : 'Klik lubang menyala'}
          </span>
        )}
      </div>
    </div>
  );
}
