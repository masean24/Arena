'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ArcadeButton, Avatar, sfx } from '@arenaverse/ui';
import { FirstPersonHud, ViewModeToggle3D, supportsWebGL } from '@arenaverse/tabletop-3d';
import { Dices, Trophy } from 'lucide-react';
import {
  LUDO_FINISH_PROGRESS,
  toGlobalTile,
  type LudoAction,
  type LudoColor,
  type LudoPlayerView,
} from './core';
import { LudoScene3D } from './scene-3d';

const HEX: Record<LudoColor, string> = {
  coral: '#FF4D6D',
  cyan: '#00C2FF',
  amber: '#FFB703',
  emerald: '#10D9A0',
};

const DARK_TINT: Record<LudoColor, string> = {
  coral: '#381622',
  cyan: '#0E2D3E',
  amber: '#382B0E',
  emerald: '#0C3228',
};

// Exact 52-tile clockwise outer track coordinates on 15x15 grid
const OUTER_COORDS: [number, number][] = [
  [1, 6], [2, 6], [3, 6], [4, 6], [5, 6],
  [6, 5], [6, 4], [6, 3], [6, 2], [6, 1], [6, 0],
  [7, 0],
  [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5],
  [9, 6], [10, 6], [11, 6], [12, 6], [13, 6], [14, 6],
  [14, 7],
  [14, 8], [13, 8], [12, 8], [11, 8], [10, 8], [9, 8],
  [8, 9], [8, 10], [8, 11], [8, 12], [8, 13], [8, 14],
  [7, 14],
  [6, 14], [6, 13], [6, 12], [6, 11], [6, 10], [6, 9],
  [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
  [0, 7],
  [0, 6],
];

const HOME_LANES: Record<LudoColor, [number, number][]> = {
  coral: [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7]],
  cyan: [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]],
  amber: [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7]],
  emerald: [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]],
};

const YARD_SLOTS: Record<LudoColor, [number, number][]> = {
  coral: [[1.8, 1.8], [3.8, 1.8], [1.8, 3.8], [3.8, 3.8]],
  cyan: [[10.8, 1.8], [12.8, 1.8], [10.8, 3.8], [12.8, 3.8]],
  amber: [[10.8, 10.8], [12.8, 10.8], [10.8, 12.8], [12.8, 12.8]],
  emerald: [[1.8, 10.8], [3.8, 10.8], [1.8, 12.8], [3.8, 12.8]],
};

const STAR_INDICES = [0, 8, 13, 21, 26, 34, 39, 47];

function tokenGridPos(color: LudoColor, startOffset: number, progress: number, tokenIdx: number): [number, number] {
  if (progress === -1) return YARD_SLOTS[color][tokenIdx];
  if (progress === LUDO_FINISH_PROGRESS) {
    const offsets: Record<LudoColor, [number, number]> = {
      coral: [6.4, 7.0],
      cyan: [7.0, 6.4],
      amber: [7.6, 7.0],
      emerald: [7.0, 7.6],
    };
    const [bx, by] = offsets[color];
    return [bx + ((tokenIdx % 2) - 0.5) * 0.28, by + (Math.floor(tokenIdx / 2) - 0.5) * 0.28];
  }
  if (progress >= 51) {
    return HOME_LANES[color][progress - 51];
  }
  const global = toGlobalTile(startOffset, progress) ?? 0;
  return OUTER_COORDS[global];
}

function DiceFace({ value }: { value: number | null }) {
  const pips: Record<number, [number, number][]> = {
    1: [[50, 50]],
    2: [[28, 28], [72, 72]],
    3: [[28, 28], [50, 50], [72, 72]],
    4: [[28, 28], [72, 28], [28, 72], [72, 72]],
    5: [[28, 28], [72, 28], [50, 50], [28, 72], [72, 72]],
    6: [[28, 24], [72, 24], [28, 50], [72, 50], [28, 76], [72, 76]],
  };
  return (
    <svg width="56" height="56" viewBox="0 0 100 100" aria-hidden="true">
      <rect x="4" y="4" width="92" height="92" rx="20" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="4" />
      {value && pips[value] ? (
        pips[value].map(([cx, cy], idx) => (
          <circle key={idx} cx={cx} cy={cy} r="9" fill={value === 6 ? '#FF4D6D' : '#0F172A'} />
        ))
      ) : (
        <text x="50" y="60" textAnchor="middle" fill="#64748B" fontSize="34" fontWeight="800">
          ?
        </text>
      )}
    </svg>
  );
}

export interface LudoClassicStageProps {
  view: LudoPlayerView;
  locale: 'id' | 'en';
  isSpectator?: boolean;
  onAction: (action: LudoAction) => void;
  onReplay?: () => void;
  onExit?: () => void;
  exitLabel?: string;
}

export function LudoClassicStage({
  view,
  locale,
  isSpectator = false,
  onAction,
  onReplay,
  onExit,
  exitLabel,
}: LudoClassicStageProps) {
  const isMyTurn = !isSpectator && view.myPlayerId === view.currentTurnPlayerId;
  const activePlayer = view.players.find((p) => p.playerId === view.currentTurnPlayerId);
  const turnSec = Math.ceil(view.turnRemainingMs / 1000);
  const victoryPlayedRef = useRef(false);
  const prevEventRef = useRef(view.lastEvent);
  const [webglSupported, setWebglSupported] = useState(true);
  const [viewMode, setViewMode] = useState<'3d' | '2d'>('3d');
  const [recenterKey, setRecenterKey] = useState(0);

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
    if (view.lastEvent !== prevEventRef.current) {
      prevEventRef.current = view.lastEvent;
      if (/memakan|captured/i.test(view.lastEvent)) {
        sfx.capture();
      }
    }
  }, [view.lastEvent]);

  const isFinished = view.phase === 'finished' && Boolean(view.outcome);
  const use3D = viewMode === '3d' && webglSupported;

  const finishedPodium =
    isFinished && view.outcome ? (
      <div
        className="av-blitz-stage"
        style={
          use3D
            ? {
                maxWidth: 460,
                width: '100%',
                background: 'rgba(18, 12, 9, 0.9)',
                backdropFilter: 'blur(12px)',
                WebkitBackdropFilter: 'blur(12px)',
                border: '1px solid rgba(226, 180, 90, 0.35)',
                boxShadow: '0 24px 60px rgba(0, 0, 0, 0.68)',
              }
            : undefined
        }
      >
        <div style={{ textAlign: 'center', padding: '8px 0' }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, color: 'var(--av-amber)', fontWeight: 700, marginBottom: 6 }}>
            <Trophy size={22} />
            <span>{locale === 'en' ? 'Ludo Complete!' : 'Permainan Selesai!'}</span>
          </div>
          <h2 style={{ margin: 0, fontFamily: 'var(--av-font-display)', fontSize: '1.65rem' }}>
            {locale === 'en' ? 'Winner' : 'Pemenang'}: {view.outcome.rankings[0]?.nickname}
          </h2>
        </div>

        <div className="av-podium-list">
          {view.outcome.rankings.map((r) => {
            const pRec = view.players.find((p) => p.playerId === r.playerId);
            return (
              <div key={r.playerId} className="av-podium-row" data-rank={r.rank}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span className="tabular" style={{ fontWeight: 800, width: 28 }}>#{r.rank}</span>
                  {pRec && <Avatar config={pRec.avatarConfig} size={34} isBot={r.isBot} />}
                  <span style={{ fontWeight: 700 }}>{r.nickname}</span>
                </div>
                <span className="tabular" style={{ fontWeight: 800, fontFamily: 'var(--av-font-display)' }}>
                  {r.score} pts
                </span>
              </div>
            );
          })}
        </div>

        <div style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap' }}>
          {onReplay && (
            <ArcadeButton variant="primary" onClick={onReplay}>
              {locale === 'en' ? 'Play Again' : 'Main Lagi'}
            </ArcadeButton>
          )}
          {onExit && (
            <ArcadeButton variant="secondary" onClick={onExit}>
              {exitLabel ?? (locale === 'en' ? 'Back' : 'Kembali')}
            </ArcadeButton>
          )}
        </div>
      </div>
    ) : null;

  if (isFinished && !use3D) {
    return finishedPodium!;
  }

  // Group overlapping tokens on same cell so none are hidden
  const cellCounts = new Map<string, number>();
  const tokenRenderList = view.players.flatMap((p) =>
    p.tokens.map((progress, tokenIdx) => {
      const [gx, gy] = tokenGridPos(p.color, p.startOffset, progress, tokenIdx);
      const key = `${gx.toFixed(1)},${gy.toFixed(1)}`;
      const stackOffset = cellCounts.get(key) ?? 0;
      cellCounts.set(key, stackOffset + 1);
      const isLegal =
        isMyTurn &&
        p.playerId === view.myPlayerId &&
        view.turnSubPhase === 'move' &&
        view.legalTokenIndices.includes(tokenIdx);
      return {
        playerId: p.playerId,
        color: p.color,
        tokenIdx: tokenIdx as 0 | 1 | 2 | 3,
        gx: gx + (stackOffset > 0 ? stackOffset * 0.14 : 0),
        gy: gy + (stackOffset > 0 ? stackOffset * 0.1 : 0),
        isLegal,
      };
    }),
  );

  const sortedTokens = [...tokenRenderList].sort((a, b) => Number(a.isLegal) - Number(b.isLegal));

  const cell = 32;
  const boardPx = 15 * cell;

  const board2D = (
    <div style={{ width: '100%', maxWidth: 480, aspectRatio: '1 / 1', borderRadius: 18, overflow: 'hidden', border: '2px solid rgba(255,255,255,0.14)', boxShadow: '0 18px 40px rgba(0,0,0,0.55)', background: '#0F172A' }}>
      <svg viewBox={`0 0 ${boardPx} ${boardPx}`} width="100%" height="100%" role="img" aria-label="Ludo Classic board">
        <rect x="0" y="0" width={boardPx} height={boardPx} fill="#111827" />

        {/* Corner Base Yards */}
        {(
          [
            { color: 'coral' as LudoColor, x: 0, y: 0 },
            { color: 'cyan' as LudoColor, x: 9, y: 0 },
            { color: 'amber' as LudoColor, x: 9, y: 9 },
            { color: 'emerald' as LudoColor, x: 0, y: 9 },
          ] as const
        ).map((yard) => (
          <g key={yard.color}>
            <rect
              x={yard.x * cell}
              y={yard.y * cell}
              width={6 * cell}
              height={6 * cell}
              fill={DARK_TINT[yard.color]}
              stroke={HEX[yard.color]}
              strokeWidth="3"
            />
            <rect
              x={(yard.x + 0.8) * cell}
              y={(yard.y + 0.8) * cell}
              width={4.4 * cell}
              height={4.4 * cell}
              rx="18"
              fill="rgba(10, 14, 23, 0.72)"
              stroke="rgba(255,255,255,0.1)"
              strokeWidth="1.5"
            />
            {YARD_SLOTS[yard.color].map(([sx, sy], idx) => (
              <circle
                key={idx}
                cx={(sx + 0.5) * cell}
                cy={(sy + 0.5) * cell}
                r={cell * 0.42}
                fill="rgba(255,255,255,0.06)"
                stroke={HEX[yard.color]}
                strokeWidth="2"
              />
            ))}
          </g>
        ))}

        {/* Outer Track Tiles */}
        {OUTER_COORDS.map(([gx, gy], idx) => {
          const fill =
            idx === 0
              ? DARK_TINT.coral
              : idx === 13
                ? DARK_TINT.cyan
                : idx === 26
                  ? DARK_TINT.amber
                  : idx === 39
                    ? DARK_TINT.emerald
                    : '#1A2438';
          const isStar = STAR_INDICES.includes(idx);
          return (
            <g key={idx}>
              <rect
                x={gx * cell + 1}
                y={gy * cell + 1}
                width={cell - 2}
                height={cell - 2}
                rx="4"
                fill={fill}
                stroke="rgba(255,255,255,0.12)"
                strokeWidth="1"
              />
              {isStar && (
                <text
                  x={(gx + 0.5) * cell}
                  y={(gy + 0.68) * cell}
                  textAnchor="middle"
                  fontSize="16"
                  fill="#FFB703"
                >
                  ★
                </text>
              )}
            </g>
          );
        })}

        {/* Private Colored Home Lanes */}
        {(Object.keys(HOME_LANES) as LudoColor[]).map((col) =>
          HOME_LANES[col].map(([gx, gy], idx) => (
            <rect
              key={`${col}-${idx}`}
              x={gx * cell + 1.5}
              y={gy * cell + 1.5}
              width={cell - 3}
              height={cell - 3}
              rx="4"
              fill={HEX[col]}
              fillOpacity={0.38}
              stroke={HEX[col]}
              strokeWidth="1.2"
            />
          )),
        )}

        {/* Center Finish Home Triangles */}
        <polygon points={`${6 * cell},${6 * cell} ${7.5 * cell},${7.5 * cell} ${6 * cell},${9 * cell}`} fill={HEX.coral} fillOpacity="0.85" />
        <polygon points={`${6 * cell},${6 * cell} ${9 * cell},${6 * cell} ${7.5 * cell},${7.5 * cell}`} fill={HEX.cyan} fillOpacity="0.85" />
        <polygon points={`${9 * cell},${6 * cell} ${9 * cell},${9 * cell} ${7.5 * cell},${7.5 * cell}`} fill={HEX.amber} fillOpacity="0.85" />
        <polygon points={`${6 * cell},${9 * cell} ${7.5 * cell},${7.5 * cell} ${9 * cell},${9 * cell}`} fill={HEX.emerald} fillOpacity="0.85" />
        <circle cx={7.5 * cell} cy={7.5 * cell} r="14" fill="#0A0E17" stroke="#FFFFFF" strokeWidth="2" />

        {/* Pawn Tokens (non-legal first, legal on top with larger hit target) */}
        {sortedTokens.map((t) => {
          const cx = (t.gx + 0.5) * cell;
          const cy = (t.gy + 0.5) * cell;
          return (
            <g
              key={`${t.playerId}-${t.tokenIdx}`}
              style={{ cursor: t.isLegal ? 'pointer' : 'default' }}
              onClick={() => {
                if (!t.isLegal) return;
                sfx.hit(true);
                onAction({ type: 'MOVE_TOKEN', tokenIndex: t.tokenIdx });
              }}
            >
              {t.isLegal && (
                <circle cx={cx} cy={cy} r="18" fill="transparent" />
              )}
              {t.isLegal && (
                <circle
                  cx={cx}
                  cy={cy}
                  r={cell * 0.48}
                  fill="none"
                  stroke="#FFFFFF"
                  strokeWidth="3"
                  strokeDasharray="6 3"
                />
              )}
              <circle
                cx={cx}
                cy={cy}
                r={cell * 0.34}
                fill={HEX[t.color]}
                stroke={t.isLegal ? '#FFFFFF' : '#0A0E17'}
                strokeWidth={t.isLegal ? '2.5' : '2'}
              />
              <circle cx={cx - 3} cy={cy - 3} r={cell * 0.1} fill="rgba(255,255,255,0.65)" />
            </g>
          );
        })}
      </svg>
    </div>
  );

  const statusText =
    isMyTurn && !isFinished && view.turnSubPhase === 'move'
      ? `${view.lastEvent ? `${view.lastEvent} · ` : ''}${locale === 'en' ? 'Tap a glowing pawn' : 'Klik bidak menyala'}`
      : view.lastEvent;

  if (use3D) {
    return (
      <div
        style={{
          position: 'relative',
          width: '100%',
          height: 'clamp(480px, calc(100dvh - 156px), 760px)',
          minHeight: 420,
          borderRadius: 20,
          overflow: 'hidden',
          border: '1px solid rgba(226, 180, 90, 0.24)',
          boxShadow: '0 22px 48px rgba(0, 0, 0, 0.62)',
          background: '#120b08',
        }}
      >
        <LudoScene3D
          view={view}
          locale={locale}
          isSpectator={isSpectator}
          recenterKey={recenterKey}
          onAction={onAction}
          fallback={board2D}
          hex={HEX}
          darkTint={DARK_TINT}
          outerCoords={OUTER_COORDS}
          homeLanes={HOME_LANES}
          yardSlots={YARD_SLOTS}
          starIndices={STAR_INDICES}
          tokenGridPos={tokenGridPos}
          onWebGLContextLost={() => {
            setWebglSupported(false);
            setViewMode('2d');
          }}
        />

        {!isFinished && (
          <FirstPersonHud
            turnLabel={activePlayer?.nickname ?? ''}
            timerText={`${turnSec}s`}
            timerUrgent={turnSec <= 5}
            statusText={statusText}
            isSpectator={isSpectator}
            locale={locale}
            onRecenter={() => setRecenterKey((k) => k + 1)}
            onSwitch2D={() => setViewMode('2d')}
          />
        )}

        {isFinished && finishedPodium && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              zIndex: 30,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 16,
              background: 'rgba(12, 8, 6, 0.56)',
            }}
          >
            {finishedPodium}
          </div>
        )}
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14, alignItems: 'center' }}>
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
            {locale === 'en' ? 'Spectating match' : 'Menonton pertandingan'}
          </span>
        )}

        <ViewModeToggle3D
          mode={webglSupported ? viewMode : '2d'}
          disabled3d={!webglSupported}
          locale={locale}
          onChange={setViewMode}
        />
      </div>

      {/* Player summary strip (2D classic mode only) */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(135px, 1fr))', gap: 8, width: '100%' }}>
        {view.players.map((p) => {
          const active = p.playerId === view.currentTurnPlayerId;
          const finished = p.tokens.filter((t) => t === LUDO_FINISH_PROGRESS).length;
          return (
            <div
              key={p.playerId}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '8px 10px',
                borderRadius: 12,
                background: active ? DARK_TINT[p.color] : '#0e1422',
                border: active ? `2px solid ${HEX[p.color]}` : '1px solid var(--av-border)',
              }}
            >
              <span style={{ width: 10, height: 10, borderRadius: '50%', background: HEX[p.color], flexShrink: 0 }} />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: '0.8rem', fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {p.nickname}
                </div>
                <div className="tabular" style={{ fontSize: '0.72rem', color: 'var(--av-text-muted)' }}>
                  {finished}/4 Finish
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {board2D}

      {/* Dice Dock & Status (2D classic mode only) */}
      <div
        style={{
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 12,
          padding: '12px 16px',
          borderRadius: 16,
          background: '#0e1422',
          border: '1px solid var(--av-border-strong)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <DiceFace value={view.diceValue} />
          <div>
            <div style={{ fontWeight: 700, fontSize: '0.94rem' }}>
              {activePlayer?.nickname ?? ''} · <span className="tabular" style={{ color: turnSec <= 5 ? '#FF4D6D' : 'var(--av-amber)' }}>{turnSec}s</span>
            </div>
            <div style={{ fontSize: '0.82rem', color: 'var(--av-text-muted)' }}>
              {view.lastEvent}
            </div>
          </div>
        </div>

        {isMyTurn && view.turnSubPhase === 'roll' && (
          <ArcadeButton
            id="ludo-roll-btn"
            variant="primary"
            size="lg"
            onClick={() => {
              sfx.click();
              onAction({ type: 'ROLL_DICE' });
            }}
          >
            <Dices size={18} />
            {locale === 'en' ? 'Roll Dice' : 'Lempar Dadu'}
          </ArcadeButton>
        )}

        {isMyTurn && view.turnSubPhase === 'move' && (
          <span className="av-mini-pill av-mini-pill-amber" style={{ padding: '6px 12px', fontSize: '0.8rem' }}>
            {locale === 'en' ? 'Tap a highlighted pawn' : 'Klik bidak yang menyala'}
          </span>
        )}
      </div>
    </div>
  );
}
