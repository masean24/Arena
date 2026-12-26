'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArcadeButton, Avatar, sfx } from '@arenaverse/ui';
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  Crown,
  Eye,
  Hand,
  Layers,
  SkipForward,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';
import { FirstPersonHud, supportsWebGL, ViewModeToggle3D } from '@arenaverse/tabletop-3d';
import {
  getMatchingSides,
  handPipSum,
  isDoubleTile,
  type DominoGapleAction,
  type DominoGaplePlayerView,
  type DominoSide,
  type DominoTeamStanding,
  type DominoTile,
  type PlacedTile,
} from './core';
import { DominoGapleScene3D } from './scene-3d';

export interface DominoGapleStageProps {
  view: DominoGaplePlayerView;
  locale: 'id' | 'en';
  isSpectator?: boolean;
  onAction: (action: DominoGapleAction) => void;
  onReplay?: () => void;
  onExit?: () => void;
  exitLabel?: string;
}

const DG_STYLES = `
@keyframes dg-amber-pulse {
  0%, 100% { box-shadow: 0 0 0 0 rgba(245, 158, 11, 0.7), 0 0 12px rgba(245, 158, 11, 0.35); }
  50% { box-shadow: 0 0 0 5px rgba(245, 158, 11, 0), 0 0 18px rgba(245, 158, 11, 0.55); }
}
@keyframes dg-shake {
  0%, 100% { transform: translateX(0); }
  22% { transform: translateX(-5px); }
  55% { transform: translateX(5px); }
  80% { transform: translateX(-2px); }
}
@keyframes dg-pop {
  from { opacity: 0; transform: translateY(8px) scale(0.94); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}
.dg-shell {
  width: 100%;
  max-width: 100%;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
  color: #f8fafc;
  font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, sans-serif;
}
.dg-frame {
  border-radius: 24px;
  padding: 5px;
  background: linear-gradient(155deg, #633c23 0%, #3d2415 48%, #4a2c1a 100%);
  border: 1px solid rgba(212, 175, 55, 0.32);
  box-shadow: 0 18px 40px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(255, 226, 158, 0.25);
  overflow: hidden;
  min-width: 0;
}
.dg-felt-2d {
  border-radius: 19px;
  background: radial-gradient(ellipse at 50% 42%, #19453c 0%, #12332c 58%, #091d19 100%);
  border: 1px solid rgba(212, 175, 55, 0.18);
  box-shadow: inset 0 6px 28px rgba(0, 0, 0, 0.48);
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-height: 290px;
  position: relative;
}
.dg-tile-btn {
  position: relative;
  border: none;
  background: transparent;
  padding: 0;
  cursor: pointer;
  transition: transform 150ms ease, filter 150ms ease, opacity 150ms ease;
  outline: none;
  flex-shrink: 0;
}
.dg-tile-btn:focus-visible {
  outline: 2px solid #22d3ee;
  outline-offset: 3px;
  border-radius: 10px;
}
.dg-tile-btn.playable:hover {
  transform: translateY(-7px) scale(1.03);
}
.dg-tile-btn.selected {
  transform: translateY(-12px) scale(1.06);
  filter: drop-shadow(0 12px 18px rgba(251, 191, 36, 0.48));
}
.dg-tile-btn.unplayable {
  opacity: 0.48;
  cursor: not-allowed;
}
.dg-tile-btn.shake {
  animation: dg-shake 280ms ease;
}
.dg-seat-low {
  animation: dg-amber-pulse 1.5s infinite;
}
.dg-chain-row {
  animation: dg-pop 200ms ease;
}
`;

const PIP_GRID: Record<number, Array<[number, number]>> = {
  0: [],
  1: [[50, 50]],
  2: [
    [24, 24],
    [76, 76],
  ],
  3: [
    [24, 24],
    [50, 50],
    [76, 76],
  ],
  4: [
    [24, 24],
    [76, 24],
    [24, 76],
    [76, 76],
  ],
  5: [
    [24, 24],
    [76, 24],
    [50, 50],
    [24, 76],
    [76, 76],
  ],
  6: [
    [24, 20],
    [76, 20],
    [24, 50],
    [76, 50],
    [24, 80],
    [76, 80],
  ],
};

function PipHalfSvg({
  value,
  isDouble,
  size,
}: {
  value: number;
  isDouble: boolean;
  size: number;
}) {
  const coords = PIP_GRID[value] ?? [];
  const fill = value === 6 || isDouble ? '#dc2626' : '#18181b';
  const r = value === 1 ? 12.5 : value === 6 ? 8.2 : 9.4;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      aria-hidden="true"
      style={{ display: 'block' }}
    >
      {coords.map(([cx, cy], idx) => (
        <g key={idx}>
          <circle cx={cx + 1} cy={cy + 1.5} r={r + 1} fill="rgba(255,255,255,0.45)" />
          <circle cx={cx} cy={cy} r={r} fill={fill} />
          <circle cx={cx - r * 0.28} cy={cy - r * 0.28} r={r * 0.24} fill="rgba(255,255,255,0.28)" />
        </g>
      ))}
    </svg>
  );
}

function IvoryDominoSvg({
  first,
  second,
  orientation = 'vertical',
  size = 42,
  highlight = 'none',
}: {
  first: number;
  second: number;
  orientation?: 'vertical' | 'horizontal';
  size?: number;
  highlight?: 'none' | 'playable' | 'selected' | 'opening' | 'last';
}) {
  const isDouble = first === second;
  const borderColor =
    highlight === 'selected'
      ? '#fbbf24'
      : highlight === 'opening'
        ? '#f59e0b'
        : highlight === 'last'
          ? '#fbbf24'
          : highlight === 'playable'
            ? '#38bdf8'
            : '#b9a581';

  const shadow =
    highlight === 'selected'
      ? '0 0 0 2px rgba(251,191,36,0.9), 0 8px 18px rgba(0,0,0,0.48)'
      : highlight === 'opening'
        ? '0 0 0 2px rgba(245,158,11,0.9), 0 4px 14px rgba(245,158,11,0.35)'
        : highlight === 'last'
          ? '0 0 0 2px rgba(251,191,36,0.85), 0 4px 12px rgba(251,191,36,0.35)'
          : highlight === 'playable'
            ? '0 0 0 1.5px rgba(56,189,248,0.72), 0 5px 10px rgba(0,0,0,0.35)'
            : '0 4px 8px rgba(0,0,0,0.36)';

  const isHorizontal = orientation === 'horizontal';
  const dividerStyle: React.CSSProperties = isHorizontal
    ? {
        width: 2,
        alignSelf: 'stretch',
        background: 'linear-gradient(180deg, #7c5c22 0%, #d4af37 50%, #7c5c22 100%)',
        position: 'relative',
        margin: '4px 0',
      }
    : {
        height: 2,
        alignSelf: 'stretch',
        background: 'linear-gradient(90deg, #7c5c22 0%, #d4af37 50%, #7c5c22 100%)',
        position: 'relative',
        margin: '0 4px',
      };

  return (
    <div
      style={{
        display: 'inline-flex',
        flexDirection: isHorizontal ? 'row' : 'column',
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: Math.max(6, Math.round(size * 0.2)),
        background: 'linear-gradient(145deg, #fffef9 0%, #f5eddb 58%, #e6d7ba 100%)',
        border: `2px solid ${borderColor}`,
        boxShadow: `${shadow}, inset 0 1px 0 rgba(255,255,255,0.9), inset 0 -2px 3px rgba(120,87,26,0.18)`,
        padding: 2,
        position: 'relative',
        userSelect: 'none',
      }}
      aria-label={`${first}-${second}`}
    >
      <PipHalfSvg value={first} isDouble={isDouble} size={size} />
      <div style={dividerStyle}>
        <span
          style={{
            position: 'absolute',
            top: '50%',
            left: '50%',
            width: Math.max(5, Math.round(size * 0.16)),
            height: Math.max(5, Math.round(size * 0.16)),
            transform: 'translate(-50%, -50%)',
            borderRadius: 999,
            background: 'radial-gradient(circle at 35% 35%, #fef08a, #d4af37 60%, #78571a)',
          }}
        />
      </div>
      <PipHalfSvg value={second} isDouble={isDouble} size={size} />
    </div>
  );
}

function DominoBoard2D({
  chain,
  leftEnd,
  rightEnd,
  lastPlayedTileId,
  selectedTileId,
  selectableSides,
  locale,
  onPlaySide,
}: {
  chain: readonly PlacedTile[];
  leftEnd: number | null;
  rightEnd: number | null;
  lastPlayedTileId: string | null;
  selectedTileId: string | null;
  selectableSides: DominoSide[];
  locale: 'id' | 'en';
  onPlaySide: (side: DominoSide) => void;
}) {
  const showLeft = Boolean(selectedTileId) && selectableSides.includes('left');
  const showRight = Boolean(selectedTileId) && selectableSides.includes('right');

  if (chain.length === 0) {
    return (
      <div
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 10,
          borderRadius: 16,
          border: '1px dashed rgba(212, 175, 55, 0.28)',
          background: 'rgba(4, 22, 18, 0.34)',
          padding: 20,
          minHeight: 168,
        }}
      >
        <div
          style={{
            fontSize: 13,
            fontWeight: 800,
            letterSpacing: '0.08em',
            color: 'rgba(248, 224, 152, 0.8)',
            textTransform: 'uppercase',
          }}
        >
          {locale === 'id' ? 'Meja Kosong — Batu Pembuka' : 'Open Table — Opening Tile'}
        </div>
        {showRight && (
          <button
            type="button"
            onClick={() => onPlaySide('right')}
            style={{
              border: '1.5px solid #f59e0b',
              background: 'rgba(245, 158, 11, 0.18)',
              color: '#fde68a',
              borderRadius: 999,
              padding: '8px 18px',
              fontWeight: 800,
              fontSize: 13,
              cursor: 'pointer',
            }}
          >
            {locale === 'id' ? 'Letakkan di Sini' : 'Place Opening Tile'}
          </button>
        )}
      </div>
    );
  }

  return (
    <div
      style={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 16,
        border: '1px dashed rgba(212, 175, 55, 0.24)',
        background: 'rgba(4, 22, 18, 0.34)',
        padding: '16px 12px',
        minHeight: 175,
        overflowX: 'auto',
      }}
    >
      <div
        className="dg-chain-row"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 6,
          maxWidth: '100%',
        }}
      >
        {showLeft && (
          <button
            type="button"
            onClick={() => onPlaySide('left')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              padding: '8px 12px',
              borderRadius: 10,
              border: '2px dashed #22d3ee',
              background: 'rgba(34, 211, 238, 0.16)',
              color: '#67e8f9',
              fontSize: 11,
              fontWeight: 900,
              letterSpacing: '0.04em',
              cursor: 'pointer',
            }}
          >
            <ArrowLeft size={14} />
            {locale === 'id' ? `KIRI [${leftEnd}]` : `LEFT [${leftEnd}]`}
          </button>
        )}

        {chain.map((tile) => (
          <div
            key={tile.id}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <IvoryDominoSvg
              first={tile.left}
              second={tile.right}
              orientation={tile.isDouble ? 'vertical' : 'horizontal'}
              size={tile.isDouble ? 24 : 26}
              highlight={tile.id === lastPlayedTileId ? 'last' : 'none'}
            />
          </div>
        ))}

        {showRight && (
          <button
            type="button"
            onClick={() => onPlaySide('right')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              padding: '8px 12px',
              borderRadius: 10,
              border: '2px dashed #f59e0b',
              background: 'rgba(245, 158, 11, 0.16)',
              color: '#fde68a',
              fontSize: 11,
              fontWeight: 900,
              letterSpacing: '0.04em',
              cursor: 'pointer',
            }}
          >
            {locale === 'id' ? `[${rightEnd}] KANAN` : `[${rightEnd}] RIGHT`}
            <ArrowRight size={14} />
          </button>
        )}
      </div>
    </div>
  );
}

export function DominoGapleStage({
  view,
  locale,
  isSpectator = false,
  onAction,
  onReplay,
  onExit,
  exitLabel,
}: DominoGapleStageProps): React.ReactElement {
  const [viewMode, setViewMode] = useState<'3d' | '2d'>('3d');
  const [webglAvailable, setWebglAvailable] = useState(true);
  const [recenterKey, setRecenterKey] = useState(0);
  const [selectedTileId, setSelectedTileId] = useState<string | null>(null);
  const [shakeTileId, setShakeTileId] = useState<string | null>(null);
  const prevMoveRef = useRef<number>(view.moveCount);
  const prevPhaseRef = useRef<DominoGaplePlayerView['phase']>(view.phase);

  useEffect(() => {
    const ok = supportsWebGL();
    setWebglAvailable(ok);
    if (!ok) setViewMode('2d');
  }, []);

  // Sound cues on move transitions & match finish
  useEffect(() => {
    if (view.phase === 'finished' && prevPhaseRef.current !== 'finished') {
      sfx.victory();
    } else if (view.moveCount !== prevMoveRef.current) {
      if (view.lastPlayKind === 'double') sfx.capture();
      else if (view.lastPlayKind === 'draw') sfx.capture();
      else if (view.lastPlayKind === 'play') sfx.hit(false);
      else if (view.lastPlayKind === 'pass') sfx.click();
    }
    prevMoveRef.current = view.moveCount;
    prevPhaseRef.current = view.phase;
  }, [view.moveCount, view.lastPlayKind, view.phase]);

  const isMyTurn = !isSpectator && view.phase === 'playing' && view.currentTurnPlayerId === view.myPlayerId;
  const activePlayer = view.players.find((p) => p.playerId === view.currentTurnPlayerId);

  // Clear selection whenever turn changes or tile leaves hand
  useEffect(() => {
    if (!isMyTurn) {
      setSelectedTileId(null);
      return;
    }
    if (selectedTileId && !view.myHand.some((t) => t.id === selectedTileId)) {
      setSelectedTileId(null);
    }
  }, [isMyTurn, selectedTileId, view.myHand, view.chain.length]);

  const legalSideMap = useMemo(() => {
    const map = new Map<string, DominoSide[]>();
    for (const tile of view.myHand) {
      map.set(
        tile.id,
        getMatchingSides(tile, view.leftEnd, view.rightEnd, view.mustPlayOpeningTileId),
      );
    }
    return map;
  }, [view.myHand, view.leftEnd, view.rightEnd, view.mustPlayOpeningTileId]);

  const hasAnyLegalPlay = useMemo(() => {
    for (const sides of legalSideMap.values()) {
      if (sides.length > 0) return true;
    }
    return false;
  }, [legalSideMap]);

  const canDraw = isMyTurn && !hasAnyLegalPlay && view.boneyardCount > 0;
  const canPass = isMyTurn && !hasAnyLegalPlay && view.boneyardCount === 0;

  const selectedSides = selectedTileId ? (legalSideMap.get(selectedTileId) ?? []) : [];
  const selectedTile = selectedTileId
    ? view.myHand.find((t) => t.id === selectedTileId) ?? null
    : null;

  const handleTileClick = (tile: DominoTile) => {
    if (!isMyTurn) {
      sfx.error();
      setShakeTileId(tile.id);
      setTimeout(() => setShakeTileId(null), 300);
      return;
    }
    const sides = legalSideMap.get(tile.id) ?? [];
    if (sides.length === 0) {
      sfx.error();
      setShakeTileId(tile.id);
      setTimeout(() => setShakeTileId(null), 300);
      return;
    }
    if (sides.length === 1) {
      sfx.click();
      setSelectedTileId(null);
      onAction({ type: 'PLAY_TILE', tileId: tile.id, side: sides[0] });
      return;
    }
    // Both left and right match! Toggle selection to choose side via glowing markers or buttons
    sfx.click();
    setSelectedTileId((prev) => (prev === tile.id ? null : tile.id));
  };

  const handlePlaySide = (side: DominoSide) => {
    if (!isMyTurn || !selectedTileId) return;
    const sides = legalSideMap.get(selectedTileId) ?? [];
    if (!sides.includes(side)) return;
    sfx.click();
    setSelectedTileId(null);
    onAction({ type: 'PLAY_TILE', tileId: selectedTileId, side });
  };

  const handleDrawTile = () => {
    if (!canDraw) return;
    sfx.click();
    onAction({ type: 'DRAW_TILE' });
  };

  const handlePass = () => {
    if (!canPass) return;
    sfx.click();
    onAction({ type: 'PASS' });
  };

  const secondsLeft = Math.ceil(view.turnRemainingMs / 1000);
  const timerUrgent = secondsLeft <= 5 && view.phase === 'playing';
  const myPipTotal = useMemo(() => handPipSum(view.myHand), [view.myHand]);
  const timerPct = Math.max(0, Math.min(100, (view.turnRemainingMs / view.turnDurationMs) * 100));

  const outcome = view.outcome;
  const remainingPipsMap = (outcome?.matchSummary?.remainingPips ?? {}) as Record<string, number>;
  const remainingTilesMap = (outcome?.matchSummary?.remainingTiles ?? {}) as Record<string, number>;
  const teamStandings = Array.isArray(outcome?.matchSummary?.teamStandings)
    ? (outcome?.matchSummary?.teamStandings as DominoTeamStanding[])
    : null;

  const isPure3D = viewMode === '3d' && webglAvailable;

  const hudTurnLabel =
    view.phase === 'finished'
      ? locale === 'id'
        ? 'Selesai'
        : 'Finished'
      : isMyTurn
        ? locale === 'id'
          ? 'Giliranmu!'
          : 'Your turn!'
        : locale === 'id'
          ? `Giliran ${activePlayer?.nickname ?? ''}`
          : `${activePlayer?.nickname ?? ''}'s turn`;

  const hudTimerText = view.phase === 'playing' ? `${secondsLeft}s` : undefined;
  const openEndsText =
    view.leftEnd !== null && view.rightEnd !== null
      ? `◀ ${view.leftEnd} | ${view.rightEnd} ▶`
      : '';
  const hudStatusText = [openEndsText, view.lastEvent].filter(Boolean).join(' · ') || undefined;

  const podiumCard =
    view.phase === 'finished' && outcome ? (
      <div
        style={{
          borderRadius: 20,
          padding: '18px 16px',
          background:
            'linear-gradient(155deg, rgba(15, 23, 42, 0.96) 0%, rgba(18, 51, 44, 0.92) 100%)',
          border: '1.5px solid rgba(251, 191, 36, 0.5)',
          boxShadow: '0 16px 36px rgba(0, 0, 0, 0.5)',
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 10,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div
              style={{
                width: 42,
                height: 42,
                borderRadius: 14,
                background: 'rgba(251, 191, 36, 0.2)',
                border: '1px solid rgba(251, 191, 36, 0.65)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#fbbf24',
              }}
            >
              <Trophy size={22} />
            </div>
            <div>
              <div style={{ fontSize: 17, fontWeight: 900, color: '#fef08a' }}>
                {view.winReason === 'deadlock'
                  ? locale === 'id'
                    ? 'Palang / Deadlock!'
                    : 'Deadlock / Palang!'
                  : locale === 'id'
                    ? 'Habis Kartu!'
                    : 'Out of Tiles!'}
              </div>
              <div style={{ fontSize: 12, color: '#cbd5e1', fontWeight: 600 }}>
                {view.lastEvent}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8 }}>
            {onReplay && (
              <ArcadeButton variant="primary" size="sm" onClick={onReplay}>
                {locale === 'id' ? 'Main Lagi' : 'Play Again'}
              </ArcadeButton>
            )}
            {onExit && (
              <ArcadeButton variant="secondary" size="sm" onClick={onExit}>
                {exitLabel ?? (locale === 'id' ? 'Keluar' : 'Exit')}
              </ArcadeButton>
            )}
          </div>
        </div>

        {teamStandings && (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
              gap: 8,
            }}
          >
            {teamStandings.map((t) => (
              <div
                key={t.team}
                style={{
                  padding: '10px 12px',
                  borderRadius: 12,
                  background: t.won ? 'rgba(251, 191, 36, 0.16)' : 'rgba(15, 23, 42, 0.72)',
                  border: t.won ? '1.5px solid #fbbf24' : '1px solid rgba(148,163,184,0.22)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  fontSize: 12,
                  fontWeight: 700,
                }}
              >
                <div>
                  <div
                    style={{
                      color: t.team === 'A' ? '#67e8f9' : '#fda4af',
                      fontWeight: 900,
                    }}
                  >
                    {locale === 'id' ? `Tim ${t.team}` : `Team ${t.team}`} {t.won ? '🏆' : ''}
                  </div>
                  <div style={{ fontSize: 11, color: '#cbd5e1' }}>
                    {t.nicknames.join(' & ')}
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontWeight: 900, color: '#f8fafc' }}>{t.totalPips} pip</div>
                  <div style={{ fontSize: 10, color: '#94a3b8' }}>
                    {t.totalTiles} {locale === 'id' ? 'batu' : 'tiles'}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {outcome.rankings.map((entry) => {
            const pips = remainingPipsMap[entry.playerId] ?? 0;
            const tiles = remainingTilesMap[entry.playerId] ?? 0;
            return (
              <div
                key={entry.playerId}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '8px 12px',
                  borderRadius: 12,
                  background:
                    entry.rank === 1 ? 'rgba(251, 191, 36, 0.14)' : 'rgba(15, 23, 42, 0.65)',
                  border:
                    entry.rank === 1
                      ? '1px solid rgba(251,191,36,0.45)'
                      : '1px solid rgba(148,163,184,0.16)',
                  fontSize: 12,
                  fontWeight: 700,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span
                    style={{
                      width: 24,
                      textAlign: 'center',
                      fontWeight: 900,
                      color: entry.rank === 1 ? '#fbbf24' : '#94a3b8',
                    }}
                  >
                    {entry.rank === 1 ? <Crown size={15} /> : `#${entry.rank}`}
                  </span>
                  <span>{entry.nickname}</span>
                </div>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  <span style={{ color: '#cbd5e1' }}>
                    {tiles} {locale === 'id' ? 'batu' : 'tiles'}
                  </span>
                  <span style={{ color: pips === 0 ? '#6ee7b7' : '#fca5a5', fontWeight: 900 }}>
                    {pips} pip
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    ) : null;

  if (isPure3D) {
    return (
      <div
        className="dg-shell"
        style={{
          position: 'relative',
          height: 'clamp(480px, calc(100dvh - 156px), 760px)',
          minHeight: 420,
          borderRadius: 20,
          overflow: 'hidden',
          gap: 0,
          background: '#120b08',
        }}
      >
        <style>{DG_STYLES}</style>

        <DominoGapleScene3D
          view={view}
          locale={locale}
          isSpectator={isSpectator}
          isMyTurn={isMyTurn}
          canDraw={canDraw}
          canPass={canPass}
          selectedTileId={selectedTileId}
          selectableSides={selectedSides}
          legalSideMap={legalSideMap}
          shakeTileId={shakeTileId}
          recenterKey={recenterKey}
          onTileClick={handleTileClick}
          onPlaySide={handlePlaySide}
          onDrawTile={handleDrawTile}
          onPass={handlePass}
          onClearSelection={() => setSelectedTileId(null)}
          onWebGLContextLost={() => {
            setWebglAvailable(false);
            setViewMode('2d');
          }}
        />

        <FirstPersonHud
          turnLabel={hudTurnLabel}
          timerText={hudTimerText}
          timerUrgent={timerUrgent}
          statusText={hudStatusText}
          isSpectator={isSpectator}
          locale={locale}
          onRecenter={() => setRecenterKey((k) => k + 1)}
          onSwitch2D={() => {
            sfx.click();
            setViewMode('2d');
          }}
          extraRight={
            onExit ? (
              <button
                type="button"
                onClick={onExit}
                title={exitLabel ?? (locale === 'id' ? 'Keluar' : 'Exit')}
                aria-label={exitLabel ?? (locale === 'id' ? 'Keluar' : 'Exit')}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: 30,
                  height: 30,
                  padding: 0,
                  borderRadius: 999,
                  background: 'rgba(18, 12, 9, 0.72)',
                  backdropFilter: 'blur(10px)',
                  WebkitBackdropFilter: 'blur(10px)',
                  border: '1px solid rgba(226, 180, 90, 0.24)',
                  boxShadow:
                    '0 6px 18px rgba(0, 0, 0, 0.36), inset 0 1px 0 rgba(255, 224, 163, 0.08)',
                  color: '#f3e3c6',
                  cursor: 'pointer',
                }}
              >
                <X size={13} strokeWidth={2.2} />
              </button>
            ) : undefined
          }
        />

        {podiumCard && (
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
              backdropFilter: 'blur(4px)',
              WebkitBackdropFilter: 'blur(4px)',
            }}
          >
            <div style={{ width: '100%', maxWidth: 520, maxHeight: '100%', overflowY: 'auto' }}>
              {podiumCard}
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="dg-shell">
      <style>{DG_STYLES}</style>

      {/* Top HUD bar */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          padding: '8px 12px',
          borderRadius: 16,
          background: 'rgba(11, 16, 32, 0.85)',
          border: '1px solid rgba(212, 175, 55, 0.25)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              padding: '4px 10px',
              borderRadius: 999,
              background: isMyTurn ? 'rgba(251, 191, 36, 0.22)' : 'rgba(148, 163, 184, 0.14)',
              border: isMyTurn ? '1px solid rgba(251, 191, 36, 0.6)' : '1px solid rgba(148,163,184,0.22)',
              color: isMyTurn ? '#fde68a' : '#cbd5e1',
              fontSize: 11,
              fontWeight: 800,
            }}
          >
            {isMyTurn ? <Sparkles size={13} /> : <Clock size={13} />}
            {view.phase === 'finished'
              ? locale === 'id'
                ? 'Selesai'
                : 'Finished'
              : isMyTurn
                ? locale === 'id'
                  ? 'Giliranmu!'
                  : 'Your turn!'
                : locale === 'id'
                  ? `Giliran ${activePlayer?.nickname ?? ''}`
                  : `${activePlayer?.nickname ?? ''}'s turn`}
          </span>

          {/* Open chain ends badge */}
          {view.leftEnd !== null && view.rightEnd !== null && (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '4px 10px',
                borderRadius: 999,
                background: 'rgba(15, 23, 42, 0.9)',
                border: '1px solid rgba(148, 163, 184, 0.24)',
                fontSize: 11,
                fontWeight: 800,
              }}
            >
              <span style={{ color: '#22d3ee' }}>◀ {view.leftEnd}</span>
              <span style={{ color: 'rgba(148,163,184,0.45)' }}>|</span>
              <span style={{ color: '#f59e0b' }}>{view.rightEnd} ▶</span>
            </span>
          )}

          {/* Boneyard counter */}
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              padding: '4px 10px',
              borderRadius: 999,
              background: 'rgba(15, 23, 42, 0.9)',
              border: '1px solid rgba(212, 175, 55, 0.3)',
              color: '#fde68a',
              fontSize: 11,
              fontWeight: 800,
            }}
          >
            <Layers size={12} />
            {locale === 'id' ? `Sisa: ${view.boneyardCount}` : `Boneyard: ${view.boneyardCount}`}
          </span>

          {/* Turn timer pill */}
          {view.phase === 'playing' && (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                padding: '4px 10px',
                borderRadius: 999,
                background: timerUrgent ? 'rgba(239, 68, 68, 0.24)' : 'rgba(15, 23, 42, 0.9)',
                border: timerUrgent ? '1px solid rgba(248, 113, 113, 0.7)' : '1px solid rgba(148,163,184,0.22)',
                color: timerUrgent ? '#fca5a5' : '#e2e8f0',
                fontSize: 11,
                fontWeight: 800,
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              <Clock size={12} />
              {secondsLeft}s
            </span>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <ViewModeToggle3D
            mode={viewMode}
            onChange={(next) => {
              sfx.click();
              setViewMode(next);
            }}
            locale={locale}
            disabled3d={!webglAvailable}
          />
          {onExit && (
            <button
              type="button"
              onClick={onExit}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                padding: '7px 11px',
                borderRadius: 999,
                border: '1px solid rgba(148,163,184,0.28)',
                background: 'rgba(15,23,42,0.85)',
                color: '#cbd5e1',
                fontSize: 11,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              <X size={13} />
              {exitLabel ?? (locale === 'id' ? 'Keluar' : 'Exit')}
            </button>
          )}
        </div>
      </div>

      {/* Slim turn timer bar */}
      {view.phase === 'playing' && (
        <div
          style={{
            height: 4,
            borderRadius: 999,
            background: 'rgba(15, 23, 42, 0.75)',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              height: '100%',
              width: `${timerPct}%`,
              borderRadius: 999,
              background: timerUrgent
                ? 'linear-gradient(90deg, #ef4444, #f97316)'
                : 'linear-gradient(90deg, #22d3ee, #fbbf24)',
              transition: 'width 350ms linear',
            }}
          />
        </div>
      )}

      {/* Spectator banner */}
      {isSpectator && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
            padding: '6px 12px',
            borderRadius: 12,
            background: 'rgba(56, 189, 248, 0.14)',
            border: '1px solid rgba(56, 189, 248, 0.4)',
            color: '#bae6fd',
            fontSize: 12,
            fontWeight: 700,
          }}
        >
          <Eye size={14} />
          {locale === 'id'
            ? 'Mode Penonton — Kamu melihat meja tanpa kartu lawan'
            : 'Spectator Mode — Watching the table with hidden hands'}
        </div>
      )}

      {/* 2D Classic Domino Tabletop Stage */}
      <div className="dg-frame">
          <div className="dg-felt-2d">
            {/* Opponents / Seats bar in 2D Classic */}
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 8 }}>
              {view.players.map((p) => {
                const isTurn = p.playerId === view.currentTurnPlayerId && view.phase === 'playing';
                const low = p.handCount > 0 && p.handCount <= 2;
                const isMe = p.playerId === view.myPlayerId;
                return (
                  <div
                    key={p.playerId}
                    className={low ? 'dg-seat-low' : undefined}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 7,
                      padding: '6px 10px',
                      borderRadius: 12,
                      background: isTurn ? 'rgba(251, 191, 36, 0.16)' : 'rgba(8, 22, 18, 0.78)',
                      border: isTurn
                        ? '1.5px solid #fbbf24'
                        : low
                          ? '1.5px solid #f59e0b'
                          : '1px solid rgba(255,255,255,0.12)',
                      fontSize: 11,
                      fontWeight: 700,
                    }}
                  >
                    <Avatar config={p.avatarConfig} size={26} isBot={p.isBot} />
                    <span>
                      {p.nickname}
                      {isMe ? (locale === 'id' ? ' (Kamu)' : ' (You)') : ''}
                    </span>
                    {p.team && (
                      <span
                        style={{
                          fontSize: 9,
                          fontWeight: 900,
                          padding: '1px 5px',
                          borderRadius: 4,
                          background: p.team === 'A' ? 'rgba(34,211,238,0.2)' : 'rgba(251,113,133,0.2)',
                          color: p.team === 'A' ? '#67e8f9' : '#fda4af',
                        }}
                      >
                        T{p.team}
                      </span>
                    )}
                    <span
                      style={{
                        padding: '1px 6px',
                        borderRadius: 999,
                        background: low ? 'rgba(245, 158, 11, 0.28)' : 'rgba(148,163,184,0.18)',
                        color: low ? '#fde68a' : '#e2e8f0',
                        fontSize: 10,
                        fontWeight: 800,
                      }}
                    >
                      {p.handCount}
                    </span>
                    {p.hasPassed && (
                      <span
                        style={{
                          padding: '1px 6px',
                          borderRadius: 999,
                          background: 'rgba(245, 158, 11, 0.92)',
                          color: '#0b1020',
                          fontSize: 9,
                          fontWeight: 900,
                        }}
                      >
                        PASS
                      </span>
                    )}
                  </div>
                );
              })}
            </div>

            <DominoBoard2D
              chain={view.chain}
              leftEnd={view.leftEnd}
              rightEnd={view.rightEnd}
              lastPlayedTileId={view.lastPlayedTileId}
              selectedTileId={selectedTileId}
              selectableSides={selectedSides}
              locale={locale}
              onPlaySide={handlePlaySide}
            />

            {view.lastEvent && (
              <div
                style={{
                  textAlign: 'center',
                  fontSize: 11,
                  fontWeight: 700,
                  color: 'rgba(248, 250, 252, 0.85)',
                }}
              >
                {view.lastEvent}
              </div>
            )}
          </div>
      </div>

      {/* Tactile Foreground Domino Tile Dock (hidden for spectators) */}
      {!isSpectator && view.phase === 'playing' && (
        <div
          style={{
            borderRadius: 20,
            padding: '12px 14px',
            background: 'linear-gradient(180deg, rgba(15, 23, 42, 0.92) 0%, rgba(9, 13, 24, 0.96) 100%)',
            border: isMyTurn
              ? '1.5px solid rgba(251, 191, 36, 0.48)'
              : '1px solid rgba(148, 163, 184, 0.2)',
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
          }}
        >
          {/* Dock action bar */}
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, fontWeight: 700 }}>
              <span style={{ color: '#e2e8f0' }}>
                {locale === 'id'
                  ? `Batu Kamu (${view.myHand.length})`
                  : `Your Tiles (${view.myHand.length})`}
              </span>
              <span
                style={{
                  padding: '2px 8px',
                  borderRadius: 999,
                  background: 'rgba(148, 163, 184, 0.16)',
                  color: '#cbd5e1',
                  fontSize: 10,
                  fontWeight: 800,
                }}
              >
                {myPipTotal} pip
              </span>
              {view.mustPlayOpeningTileId && isMyTurn && (
                <span
                  style={{
                    padding: '2px 8px',
                    borderRadius: 999,
                    background: 'rgba(245, 158, 11, 0.24)',
                    border: '1px solid rgba(245, 158, 11, 0.6)',
                    color: '#fde68a',
                    fontSize: 10,
                    fontWeight: 800,
                  }}
                >
                  {locale === 'id' ? 'Wajib buka balak!' : 'Play opening tile!'}
                </span>
              )}
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
              {/* Explicit Left / Right side buttons when selected tile fits both ends */}
              {selectedTile && selectedSides.includes('left') && selectedSides.includes('right') && (
                <>
                  <ArcadeButton
                    variant="secondary"
                    size="sm"
                    onClick={() => handlePlaySide('left')}
                  >
                    <ArrowLeft size={14} />
                    {locale === 'id' ? `Kiri [${view.leftEnd}]` : `Left [${view.leftEnd}]`}
                  </ArcadeButton>
                  <ArcadeButton
                    variant="primary"
                    size="sm"
                    onClick={() => handlePlaySide('right')}
                  >
                    {locale === 'id' ? `[${view.rightEnd}] Kanan` : `[${view.rightEnd}] Right`}
                    <ArrowRight size={14} />
                  </ArcadeButton>
                </>
              )}

              {canDraw && (
                <ArcadeButton
                  variant="primary"
                  size="sm"
                  onClick={handleDrawTile}
                >
                  <Hand size={14} />
                  {locale === 'id' ? `Ambil (${view.boneyardCount})` : `Draw (${view.boneyardCount})`}
                </ArcadeButton>
              )}

              {canPass && (
                <ArcadeButton
                  variant="secondary"
                  size="sm"
                  onClick={handlePass}
                >
                  <SkipForward size={14} />
                  {locale === 'id' ? 'Lewati / Pass' : 'Pass'}
                </ArcadeButton>
              )}
            </div>
          </div>

          {/* Tile hand scroll strip */}
          <div
            style={{
              display: 'flex',
              alignItems: 'flex-end',
              justifyContent: 'center',
              gap: 10,
              overflowX: 'auto',
              padding: '14px 4px 4px',
              minHeight: 112,
            }}
          >
            {view.myHand.map((tile) => {
              const sides = legalSideMap.get(tile.id) ?? [];
              const playable = isMyTurn && sides.length > 0;
              const isSelected = selectedTileId === tile.id;
              const isOpening = tile.id === view.mustPlayOpeningTileId && isMyTurn;
              const shaking = shakeTileId === tile.id;
              const highlight = isSelected
                ? 'selected'
                : isOpening
                  ? 'opening'
                  : playable
                    ? 'playable'
                    : 'none';

              return (
                <button
                  key={tile.id}
                  type="button"
                  onClick={() => handleTileClick(tile)}
                  className={`dg-tile-btn ${playable ? 'playable' : 'unplayable'} ${isSelected ? 'selected' : ''} ${shaking ? 'shake' : ''}`}
                  title={
                    !isMyTurn
                      ? locale === 'id'
                        ? 'Tunggu giliranmu'
                        : 'Wait for your turn'
                      : sides.length === 2
                        ? locale === 'id'
                          ? 'Klik lalu pilih Kiri atau Kanan'
                          : 'Click then choose Left or Right'
                        : playable
                          ? locale === 'id'
                            ? 'Klik untuk pasang'
                            : 'Click to play'
                          : locale === 'id'
                            ? 'Tidak cocok dengan ujung meja'
                            : 'Does not match open ends'
                  }
                >
                  <IvoryDominoSvg
                    first={tile.a}
                    second={tile.b}
                    orientation="vertical"
                    size={38}
                    highlight={highlight}
                  />
                  {sides.length === 2 && isMyTurn && (
                    <span
                      style={{
                        position: 'absolute',
                        top: -10,
                        left: '50%',
                        transform: 'translateX(-50%)',
                        padding: '1px 5px',
                        borderRadius: 999,
                        background: 'rgba(11, 16, 32, 0.92)',
                        border: '1px solid #fbbf24',
                        color: '#fde68a',
                        fontSize: 8,
                        fontWeight: 900,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      ⇄
                    </span>
                  )}
                  {isDoubleTile(tile) && (
                    <span
                      style={{
                        position: 'absolute',
                        bottom: -7,
                        left: '50%',
                        transform: 'translateX(-50%)',
                        fontSize: 8,
                        fontWeight: 900,
                        color: '#fca5a5',
                        letterSpacing: '0.04em',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {locale === 'id' ? 'BALAK' : 'DBL'}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Finished Podium */}
      {podiumCard}
    </div>
  );
}
