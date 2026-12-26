'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { ArcadeButton, Avatar, sfx } from '@arenaverse/ui';
import { FirstPersonHud, ViewModeToggle3D, supportsWebGL } from '@arenaverse/tabletop-3d';
import { Clock, Crosshair, Crown, Eye, Flame, SlidersHorizontal, Trophy, X } from 'lucide-react';
import {
  BASELINE_HALF_SPAN,
  BASELINE_OFFSET,
  BOARD_HALF,
  BOARD_SIZE,
  COIN_RADIUS,
  MAX_SHOT_POWER,
  MIN_SHOT_POWER,
  POCKETS,
  POCKET_RADIUS,
  STRIKER_RADIUS,
  clamp,
  clampBaselineOffset,
  clampShotPower,
  getBaselineForwardAngle,
  getStrikerPositionForBaseline,
  normalizeAngle,
  type BaselineSide,
  type KarambolAction,
  type KarambolPlayerView,
} from './core';
import {
  KarambolScene3D,
  computeAimPreviewHit,
  type AimPreview,
} from './scene-3d';

const TABLE_PLANE = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const SVG_MARGIN = 0.72;
const SVG_SPAN = BOARD_SIZE + SVG_MARGIN * 2;
const SVG_HALF = SVG_SPAN / 2;

function getSvgRotationDeg(side: BaselineSide): number {
  switch (side) {
    case 'north':
      return 180;
    case 'west':
      return -90;
    case 'east':
      return 90;
    default:
      return 0;
  }
}

function powerColor(power: number): string {
  if (power < 0.45) return '#f0cf79';
  if (power < 0.78) return '#fbbf24';
  return '#fb7185';
}

function degToRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

function radToDeg(rad: number): number {
  return (rad * 180) / Math.PI;
}

interface FallbackBoard2DProps {
  view: KarambolPlayerView;
  viewerSide: BaselineSide;
  aim: AimPreview | null;
  isMyTurn: boolean;
  svgRef: React.RefObject<SVGSVGElement | null>;
}

function FallbackBoard2D({
  view,
  viewerSide,
  aim,
  isMyTurn,
  svgRef,
}: FallbackBoard2DProps) {
  const rotDeg = getSvgRotationDeg(viewerSide);
  const activePlayer = view.players[view.currentSeat];

  const aimHit = useMemo(() => {
    if (!aim || view.phase !== 'aiming' || !isMyTurn || view.striker.pocketed) return null;
    return computeAimPreviewHit(view.striker.x, view.striker.z, aim.angle, view.coins);
  }, [aim, isMyTurn, view.coins, view.phase, view.striker.pocketed, view.striker.x, view.striker.z]);

  return (
    <svg
      ref={svgRef}
      viewBox={`${-SVG_HALF} ${-SVG_HALF} ${SVG_SPAN} ${SVG_SPAN}`}
      style={{
        width: '100%',
        height: '100%',
        display: 'block',
        background: 'radial-gradient(circle at center, #1b2234 0%, #0b101d 100%)',
      }}
    >
      <defs>
        <radialGradient id="kb-birch" cx="50%" cy="50%" r="65%">
          <stop offset="0%" stopColor="#f4dda8" />
          <stop offset="55%" stopColor="#e5bf80" />
          <stop offset="100%" stopColor="#c5944f" />
        </radialGradient>
        <radialGradient id="kb-queen" cx="35%" cy="35%" r="70%">
          <stop offset="0%" stopColor="#ff6b6b" />
          <stop offset="65%" stopColor="#dc2626" />
          <stop offset="100%" stopColor="#7f1d1d" />
        </radialGradient>
        <radialGradient id="kb-striker" cx="35%" cy="35%" r="70%">
          <stop offset="0%" stopColor="#67e8f9" />
          <stop offset="60%" stopColor="#06b6d4" />
          <stop offset="100%" stopColor="#0e7490" />
        </radialGradient>
        <radialGradient id="kb-white" cx="35%" cy="35%" r="70%">
          <stop offset="0%" stopColor="#fffaf0" />
          <stop offset="100%" stopColor="#d8c39b" />
        </radialGradient>
        <radialGradient id="kb-black" cx="35%" cy="35%" r="70%">
          <stop offset="0%" stopColor="#52525b" />
          <stop offset="100%" stopColor="#18181b" />
        </radialGradient>
      </defs>

      <g transform={`rotate(${rotDeg})`}>
        {/* Rosewood outer frame */}
        <rect
          x={-BOARD_HALF - 0.5}
          y={-BOARD_HALF - 0.5}
          width={BOARD_SIZE + 1}
          height={BOARD_SIZE + 1}
          rx={0.36}
          fill="#52201c"
          stroke="#d4af37"
          strokeWidth={0.07}
        />

        {/* Golden birch playfield */}
        <rect
          x={-BOARD_HALF}
          y={-BOARD_HALF}
          width={BOARD_SIZE}
          height={BOARD_SIZE}
          rx={0.14}
          fill="url(#kb-birch)"
          stroke="#3b1e14"
          strokeWidth={0.04}
        />

        {/* Center geometric rose */}
        <circle cx={0} cy={0} r={1.25} fill="none" stroke="#2d1a10" strokeWidth={0.045} />
        <circle cx={0} cy={0} r={1.16} fill="none" stroke="#991b1b" strokeWidth={0.025} />
        {Array.from({ length: 8 }).map((_, i) => {
          const a = (i * Math.PI) / 4;
          const a1 = a + Math.PI / 8;
          const a2 = a - Math.PI / 8;
          const ro = 1.06;
          const ri = 0.36;
          const pts = `0,0 ${Math.cos(a) * ro},${Math.sin(a) * ro} ${Math.cos(a1) * ri},${Math.sin(a1) * ri}`;
          const pts2 = `0,0 ${Math.cos(a) * ro},${Math.sin(a) * ro} ${Math.cos(a2) * ri},${Math.sin(a2) * ri}`;
          return (
            <g key={i}>
              <polygon points={pts} fill={i % 2 === 0 ? '#991b1b' : '#1f2937'} />
              <polygon points={pts2} fill={i % 2 === 0 ? '#dc2626' : '#374151'} />
            </g>
          );
        })}
        <circle cx={0} cy={0} r={0.44} fill="#f3dba9" stroke="#2d1a10" strokeWidth={0.03} />
        <circle cx={0} cy={0} r={0.27} fill="#b91c1c" stroke="#facc15" strokeWidth={0.035} />

        {/* 4 diagonal corner arrows */}
        {[
          [-1, -1],
          [1, -1],
          [-1, 1],
          [1, 1],
        ].map(([sx, sz], idx) => (
          <g key={idx}>
            <line
              x1={sx * 1.48}
              y1={sz * 1.48}
              x2={sx * 2.94}
              y2={sz * 2.94}
              stroke="#3b1e14"
              strokeWidth={0.035}
            />
            <circle cx={sx * 1.48} cy={sz * 1.48} r={0.055} fill="#991b1b" />
          </g>
        ))}

        {/* 4 baselines */}
        {(['south', 'north', 'west', 'east'] as BaselineSide[]).map((side) => {
          const p1 = getStrikerPositionForBaseline(side, -BASELINE_HALF_SPAN);
          const p2 = getStrikerPositionForBaseline(side, BASELINE_HALF_SPAN);
          const isHoriz = side === 'south' || side === 'north';
          const isActive = activePlayer?.baselineSide === side && view.phase === 'aiming';
          const g = 0.22;
          return (
            <g key={side}>
              {isActive && (
                <line
                  x1={p1.x}
                  y1={p1.z}
                  x2={p2.x}
                  y2={p2.z}
                  stroke={activePlayer.color}
                  strokeWidth={0.56}
                  strokeOpacity={0.24}
                  strokeLinecap="round"
                />
              )}
              <line
                x1={p1.x + (isHoriz ? 0 : -g)}
                y1={p1.z + (isHoriz ? -g : 0)}
                x2={p2.x + (isHoriz ? 0 : -g)}
                y2={p2.z + (isHoriz ? -g : 0)}
                stroke="#2d1a10"
                strokeWidth={0.03}
              />
              <line
                x1={p1.x + (isHoriz ? 0 : g)}
                y1={p1.z + (isHoriz ? g : 0)}
                x2={p2.x + (isHoriz ? 0 : g)}
                y2={p2.z + (isHoriz ? g : 0)}
                stroke="#2d1a10"
                strokeWidth={0.025}
              />
              <circle cx={p1.x} cy={p1.z} r={0.22} fill="#dc2626" stroke="#2d1a10" strokeWidth={0.03} />
              <circle cx={p2.x} cy={p2.z} r={0.22} fill="#dc2626" stroke="#2d1a10" strokeWidth={0.03} />
              <circle cx={p1.x} cy={p1.z} r={0.11} fill="none" stroke="#fde68a" strokeWidth={0.02} />
              <circle cx={p2.x} cy={p2.z} r={0.11} fill="none" stroke="#fde68a" strokeWidth={0.02} />
            </g>
          );
        })}

        {/* Corner pockets with brass rings */}
        {POCKETS.map((p, idx) => (
          <g key={idx}>
            <circle cx={p.x} cy={p.z} r={POCKET_RADIUS} fill="#090708" stroke="#d4af37" strokeWidth={0.06} />
          </g>
        ))}

        {/* Coins */}
        {view.coins.map((c) => {
          if (c.pocketed) return null;
          const fill =
            c.kind === 'queen'
              ? 'url(#kb-queen)'
              : c.kind === 'white'
                ? 'url(#kb-white)'
                : 'url(#kb-black)';
          const ring = c.kind === 'queen' ? '#facc15' : c.kind === 'white' ? '#c9b084' : '#71717a';
          return (
            <g key={c.id} transform={`translate(${c.x}, ${c.z})`}>
              <circle r={COIN_RADIUS} fill={fill} stroke="#1f2937" strokeWidth={0.02} />
              <circle r={COIN_RADIUS * 0.65} fill="none" stroke={ring} strokeWidth={0.024} />
              {c.kind === 'queen' && <circle r={COIN_RADIUS * 0.25} fill="#fef08a" />}
            </g>
          );
        })}

        {/* Aim laser preview */}
        {aim && aimHit && view.phase === 'aiming' && isMyTurn && !view.striker.pocketed && (
          <g>
            <line
              x1={view.striker.x}
              y1={view.striker.z}
              x2={aimHit.endX}
              y2={aimHit.endZ}
              stroke={powerColor(aim.power)}
              strokeWidth={0.055}
              strokeDasharray="0.18 0.14"
              strokeLinecap="round"
            />
            {aimHit.hitCoin && (
              <>
                <circle
                  cx={aimHit.ghostX}
                  cy={aimHit.ghostZ}
                  r={STRIKER_RADIUS}
                  fill="none"
                  stroke={powerColor(aim.power)}
                  strokeWidth={0.04}
                  strokeOpacity={0.8}
                />
                <line
                  x1={aimHit.hitCoin.x}
                  y1={aimHit.hitCoin.z}
                  x2={aimHit.hitCoin.x + aimHit.deflectX * 0.95}
                  y2={aimHit.hitCoin.z + aimHit.deflectZ * 0.95}
                  stroke="#fde047"
                  strokeWidth={0.045}
                  strokeLinecap="round"
                />
              </>
            )}
          </g>
        )}

        {/* Striker */}
        {!view.striker.pocketed && (
          <g transform={`translate(${view.striker.x}, ${view.striker.z})`}>
            {isMyTurn && view.phase === 'aiming' && (
              <circle
                r={STRIKER_RADIUS + 0.1}
                fill="none"
                stroke="#22d3ee"
                strokeWidth={0.045}
                strokeOpacity={0.8}
              />
            )}
            <circle r={STRIKER_RADIUS} fill="url(#kb-striker)" stroke="#ecfeff" strokeWidth={0.028} />
            <circle r={STRIKER_RADIUS * 0.68} fill="none" stroke="#f0f9ff" strokeWidth={0.022} />
            <circle r={STRIKER_RADIUS * 0.24} fill="#fef08a" />
          </g>
        )}
      </g>
    </svg>
  );
}

export interface Karambol3DStageProps {
  view: KarambolPlayerView;
  locale: 'id' | 'en';
  isSpectator?: boolean;
  onAction: (action: KarambolAction) => void;
  onReplay?: () => void;
  onExit?: () => void;
  exitLabel?: string;
}

export function Karambol3DStage({
  view,
  locale,
  isSpectator = false,
  onAction,
  onReplay,
  onExit,
  exitLabel,
}: Karambol3DStageProps) {
  const isEn = locale === 'en';
  const [webglSupported, setWebglSupported] = useState(true);
  const [renderMode, setRenderMode] = useState<'3d' | '2d'>('3d');
  const [recenterKey, setRecenterKey] = useState(0);
  const [sliderDrawerOpen, setSliderDrawerOpen] = useState(false);
  const effectiveMode = webglSupported ? renderMode : '2d';

  const containerRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const cameraRef = useRef<THREE.Camera | null>(null);
  const raycasterRef = useRef(new THREE.Raycaster());
  const ndcRef = useRef(new THREE.Vector2());
  const hitPointRef = useRef(new THREE.Vector3());

  const onActionRef = useRef(onAction);
  onActionRef.current = onAction;

  const viewerSeat = view.viewerSeat;
  const effectiveSpectator = isSpectator || viewerSeat === null;
  const activePlayer = view.players[view.currentSeat];
  const viewerPlayer =
    viewerSeat !== null ? view.players.find((p) => p.seatIndex === viewerSeat) : undefined;
  const viewerSide: BaselineSide = viewerPlayer?.baselineSide ?? 'south';
  const forwardAngle = getBaselineForwardAngle(viewerSide);

  const isMyTurn =
    !effectiveSpectator &&
    view.phase === 'aiming' &&
    viewerSeat !== null &&
    view.currentSeat === viewerSeat;

  // Local aiming state synced to controls, baseline nudge tabs & drag gestures
  const [offsetDraft, setOffsetDraft] = useState(view.striker.offset);
  const [aimRelDeg, setAimRelDeg] = useState(0);
  const [powerDraft, setPowerDraft] = useState(0.68);
  const [isDragging, setIsDragging] = useState(false);
  const [dragMode, setDragMode] = useState<'pending' | 'aim' | 'slide'>('pending');

  const offsetDraftRef = useRef(view.striker.offset);
  offsetDraftRef.current = offsetDraft;

  const dragStartRef = useRef<{
    startX: number;
    startZ: number;
    startOffset: number;
    strikerX: number;
    strikerZ: number;
    startDist: number;
    tapJump: boolean;
  } | null>(null);
  const dragModeRef = useRef<'pending' | 'aim' | 'slide'>('pending');
  const dragAngleRef = useRef<number>(forwardAngle);
  const dragPowerRef = useRef<number>(0.68);
  const lastOffsetSentAtRef = useRef<number>(0);

  // Event banner auto-hide
  const [bannerEventId, setBannerEventId] = useState<number | null>(null);
  const [nowTick, setNowTick] = useState(() => Date.now());

  useEffect(() => {
    setWebglSupported(supportsWebGL());
  }, []);

  // Reset aiming controls cleanly when a new turn begins
  useEffect(() => {
    if (view.phase === 'aiming' && isMyTurn) {
      setOffsetDraft(view.striker.offset);
      offsetDraftRef.current = view.striker.offset;
      setAimRelDeg(0);
      setPowerDraft(0.68);
    }
    // Only reset on turn change / phase entering aiming
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view.turnCount, view.phase, isMyTurn]);

  // Countdown clock refresh
  useEffect(() => {
    if (view.phase !== 'aiming') return;
    const id = window.setInterval(() => setNowTick(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [view.phase]);

  // Rising-counter SFX triggers & flash banner
  const prevHitRef = useRef(view.hitCount);
  const prevWallRef = useRef(view.wallHitCount);
  const prevPocketRef = useRef(view.pocketCount);
  const prevFoulRef = useRef(view.foulCount);
  const prevPhaseRef = useRef(view.phase);
  const prevEventIdRef = useRef<number>(view.lastEvent?.id ?? 0);

  useEffect(() => {
    if (view.hitCount > prevHitRef.current) {
      sfx.hit(view.striker.lastPower > 0.72);
    }
    prevHitRef.current = view.hitCount;

    if (view.wallHitCount > prevWallRef.current) {
      sfx.click();
    }
    prevWallRef.current = view.wallHitCount;

    if (view.pocketCount > prevPocketRef.current) {
      sfx.sink();
    }
    prevPocketRef.current = view.pocketCount;

    if (view.foulCount > prevFoulRef.current) {
      sfx.error();
    }
    prevFoulRef.current = view.foulCount;

    if (prevPhaseRef.current !== 'finished' && view.phase === 'finished') {
      sfx.victory();
    }
    prevPhaseRef.current = view.phase;

    if (view.lastEvent && view.lastEvent.id > prevEventIdRef.current) {
      prevEventIdRef.current = view.lastEvent.id;
      setBannerEventId(view.lastEvent.id);
      const timer = window.setTimeout(() => {
        setBannerEventId((cur) => (cur === view.lastEvent?.id ? null : cur));
      }, 2100);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [
    view.foulCount,
    view.hitCount,
    view.lastEvent,
    view.phase,
    view.pocketCount,
    view.striker.lastPower,
    view.wallHitCount,
  ]);

  const aimWorldAngle = normalizeAngle(forwardAngle + degToRad(aimRelDeg));
  const aimPreview: AimPreview | null = isMyTurn && view.phase === 'aiming'
    ? {
        angle: aimWorldAngle,
        power: powerDraft,
        isDragging,
        dragMode: isDragging ? dragMode : undefined,
      }
    : null;

  const sendOffset = useCallback(
    (nextOffset: number, force = false) => {
      const clamped = clampBaselineOffset(nextOffset);
      offsetDraftRef.current = clamped;
      setOffsetDraft(clamped);
      if (!isMyTurn) return;
      const now = performance.now();
      if (force || now - lastOffsetSentAtRef.current >= 45) {
        lastOffsetSentAtRef.current = now;
        onActionRef.current({ type: 'POSITION_STRIKER', offset: clamped });
      }
    },
    [isMyTurn],
  );

  const handleNudgeBaseline = useCallback(
    (delta: number) => {
      if (!isMyTurn) return;
      sfx.click();
      sendOffset(offsetDraftRef.current + delta, true);
    },
    [isMyTurn, sendOffset],
  );

  const fireStrike = useCallback(
    (angle = aimWorldAngle, power = powerDraft) => {
      if (!isMyTurn) return;
      sfx.click();
      onActionRef.current({
        type: 'STRIKE',
        angle: normalizeAngle(angle),
        power: clampShotPower(power),
      });
    },
    [aimWorldAngle, isMyTurn, powerDraft],
  );

  /**
   * Projects pointer into viewer-local board XZ where the viewer's baseline is
   * always horizontal along z = +BASELINE_OFFSET and forward is -Z.
   */
  const projectPointerToViewerLocal = useCallback(
    (clientX: number, clientY: number): { x: number; z: number } | null => {
      if (effectiveMode === '3d' && cameraRef.current && containerRef.current) {
        const rect = containerRef.current.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return null;
        ndcRef.current.set(
          ((clientX - rect.left) / rect.width) * 2 - 1,
          -((clientY - rect.top) / rect.height) * 2 + 1,
        );
        raycasterRef.current.setFromCamera(ndcRef.current, cameraRef.current);
        const hit = raycasterRef.current.ray.intersectPlane(TABLE_PLANE, hitPointRef.current);
        if (hit) {
          return { x: hit.x, z: hit.z };
        }
      }

      if (effectiveMode === '2d' && svgRef.current) {
        const svg = svgRef.current;
        const ctm = svg.getScreenCTM();
        if (ctm) {
          const pt = svg.createSVGPoint();
          pt.x = clientX;
          pt.y = clientY;
          const local = pt.matrixTransform(ctm.inverse());
          return { x: local.x, z: local.y };
        }
      }

      return null;
    },
    [effectiveMode],
  );

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!isMyTurn || e.button !== 0 || view.striker.pocketed) return;
      if (e.target instanceof Element && e.target.closest('button, input, label')) return;
      const local = projectPointerToViewerLocal(e.clientX, e.clientY);
      if (!local) return;

      // Ignore clicks landing on the 3D brass < / > baseline nudge tabs
      if (
        effectiveMode === '3d' &&
        Math.abs(local.z - BASELINE_OFFSET) < 0.42 &&
        Math.abs(Math.abs(local.x) - 2.5) < 0.34
      ) {
        return;
      }

      const strikerX = offsetDraftRef.current;
      const strikerZ = BASELINE_OFFSET;
      const distFromStriker = Math.hypot(local.x - strikerX, local.z - strikerZ);
      const onBaselineStrip =
        Math.abs(local.z - BASELINE_OFFSET) < 0.46 &&
        Math.abs(local.x) <= BASELINE_HALF_SPAN + 0.14;

      if (distFromStriker > 2.4 && !onBaselineStrip) return;

      const tapJump = distFromStriker > 0.95 && onBaselineStrip;
      const initialMode: 'pending' | 'aim' | 'slide' = tapJump ? 'slide' : 'pending';
      const initialStrikerX = tapJump ? clampBaselineOffset(local.x) : strikerX;

      if (tapJump) {
        sendOffset(initialStrikerX, true);
      }

      dragStartRef.current = {
        startX: local.x,
        startZ: local.z,
        startOffset: initialStrikerX,
        strikerX: initialStrikerX,
        strikerZ,
        startDist: distFromStriker,
        tapJump,
      };
      dragModeRef.current = initialMode;
      dragAngleRef.current = aimWorldAngle;
      dragPowerRef.current = powerDraft;
      setDragMode(initialMode);
      setIsDragging(true);
      e.currentTarget.setPointerCapture?.(e.pointerId);
    },
    [
      aimWorldAngle,
      effectiveMode,
      isMyTurn,
      powerDraft,
      projectPointerToViewerLocal,
      sendOffset,
      view.striker.pocketed,
    ],
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!isDragging || !dragStartRef.current) return;
      const local = projectPointerToViewerLocal(e.clientX, e.clientY);
      if (!local) return;

      const start = dragStartRef.current;
      const dx = local.x - start.startX;
      const dz = local.z - start.startZ;
      const moved = Math.hypot(dx, dz);

      let mode = dragModeRef.current;
      if (mode === 'pending' && moved >= 0.14) {
        const pullSideways =
          start.startDist <= 1.0 && Math.abs(dx) > Math.abs(dz) * 1.35 && dz < 0.48;
        mode = pullSideways ? 'slide' : 'aim';
        dragModeRef.current = mode;
        setDragMode(mode);
      }

      if (mode === 'slide') {
        const nextOffset = start.tapJump ? local.x : start.startOffset + dx;
        const clamped = clampBaselineOffset(nextOffset);
        start.strikerX = clamped;
        sendOffset(clamped, false);
        return;
      }

      if (mode === 'aim') {
        const pullX = start.strikerX - local.x;
        const pullZ = start.strikerZ - local.z;
        const pullLen = Math.hypot(pullX, pullZ);
        if (pullLen < 0.12) return;

        // Forward in viewer-local XZ is -Z (angle = -Math.PI / 2)
        const localAngle = Math.atan2(pullZ, pullX);
        const rel = clamp(radToDeg(normalizeAngle(localAngle + Math.PI / 2)), -82, 82);
        const clampedPower = clampShotPower(pullLen / 2.2);

        dragAngleRef.current = normalizeAngle(forwardAngle + degToRad(rel));
        dragPowerRef.current = clampedPower;
        setAimRelDeg(Math.round(rel));
        setPowerDraft(Number(clampedPower.toFixed(2)));
      }
    },
    [forwardAngle, isDragging, projectPointerToViewerLocal, sendOffset],
  );

  const handlePointerUp = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!isDragging) return;
      e.currentTarget.releasePointerCapture?.(e.pointerId);
      const start = dragStartRef.current;
      const mode = dragModeRef.current;
      dragStartRef.current = null;
      dragModeRef.current = 'pending';
      setDragMode('pending');
      setIsDragging(false);

      if (!start || !isMyTurn) return;
      if (mode === 'slide') {
        sendOffset(offsetDraftRef.current, true);
        return;
      }
      if (mode === 'aim') {
        const local = projectPointerToViewerLocal(e.clientX, e.clientY);
        if (!local) return;
        const pullLen = Math.hypot(start.strikerX - local.x, start.strikerZ - local.z);
        if (pullLen >= 0.32) {
          fireStrike(dragAngleRef.current, dragPowerRef.current);
        }
      }
    },
    [fireStrike, isDragging, isMyTurn, projectPointerToViewerLocal, sendOffset],
  );

  // Keyboard shortcuts for crisp desktop play
  useEffect(() => {
    if (!isMyTurn) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        if (e.shiftKey) {
          sendOffset(offsetDraftRef.current - 0.18, true);
        } else {
          setAimRelDeg((prev) => clamp(prev - 3, -82, 82));
        }
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        if (e.shiftKey) {
          sendOffset(offsetDraftRef.current + 0.18, true);
        } else {
          setAimRelDeg((prev) => clamp(prev + 3, -82, 82));
        }
      } else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        setPowerDraft((p) => Number(clampShotPower(p + 0.05).toFixed(2)));
      } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        setPowerDraft((p) => Number(clampShotPower(p - 0.05).toFixed(2)));
      } else if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        fireStrike();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [fireStrike, isMyTurn, sendOffset]);

  const rankedPlayers = useMemo(() => {
    return [...view.players].sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (Number(b.queenPocketed) !== Number(a.queenPocketed)) {
        return Number(b.queenPocketed) - Number(a.queenPocketed);
      }
      if (b.coinsPocketed !== a.coinsPocketed) return b.coinsPocketed - a.coinsPocketed;
      return a.seatIndex - b.seatIndex;
    });
  }, [view.players]);

  const turnRemainingSec = Math.max(0, Math.ceil((view.turnEndsAt - nowTick) / 1000));
  const showBanner =
    bannerEventId !== null && view.lastEvent && view.lastEvent.id === bannerEventId;

  const fallbackElement = (
    <FallbackBoard2D
      view={view}
      viewerSide={viewerSide}
      aim={aimPreview}
      isMyTurn={isMyTurn}
      svgRef={svgRef}
    />
  );

  const hudTurnLabel =
    view.phase === 'finished'
      ? isEn
        ? 'Match Complete'
        : 'Selesai'
      : view.phase === 'simulating'
        ? isEn
          ? 'Rolling…'
          : 'Meluncur…'
        : isMyTurn
          ? isEn
            ? 'Your Turn'
            : 'Giliranmu'
          : `${activePlayer?.nickname ?? ''}`;

  const hudStatusText =
    showBanner && view.lastEvent
      ? `${view.lastEvent.text} · ${view.remainingCoins}/19`
      : `${view.remainingCoins}/19 ${isEn ? 'coins' : 'koin'}${view.queenRemaining ? ' · ♛' : ''}`;

  const podiumOverlay = view.phase === 'finished' && (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        zIndex: 30,
        background: 'rgba(14, 9, 6, 0.78)',
        backdropFilter: 'blur(8px)',
        WebkitBackdropFilter: 'blur(8px)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 12,
        padding: 16,
      }}
    >
      <div
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 8,
          fontSize: 'clamp(22px, 4vw, 30px)',
          fontWeight: 900,
          color: '#f0cf79',
          textShadow: '0 0 20px rgba(240, 207, 121, 0.42)',
        }}
      >
        <Trophy size={26} />
        {isEn ? 'MATCH COMPLETE' : 'PERMAINAN SELESAI'}
      </div>

      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 6,
          width: '100%',
          maxWidth: 320,
        }}
      >
        {rankedPlayers.map((p, idx) => (
          <div
            key={p.playerId}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              padding: '8px 12px',
              borderRadius: 12,
              background:
                idx === 0
                  ? 'rgba(226, 180, 90, 0.18)'
                  : 'rgba(28, 19, 14, 0.88)',
              border:
                idx === 0
                  ? '1.5px solid #e2b85b'
                  : '1px solid rgba(226, 180, 90, 0.22)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span
                style={{
                  width: 22,
                  fontWeight: 900,
                  color: idx === 0 ? '#f0cf79' : '#c9b493',
                }}
              >
                #{idx + 1}
              </span>
              <Avatar config={p.avatarConfig} size={24} />
              <span style={{ fontWeight: 700, fontSize: 13, color: '#fbf2e2' }}>
                {p.nickname}
              </span>
              {p.queenPocketed && <Crown size={14} color="#facc15" fill="#facc15" />}
            </div>
            <span style={{ fontWeight: 900, fontSize: 14, color: p.color }}>
              {p.score} {isEn ? 'pts' : 'poin'}
            </span>
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', gap: 10, marginTop: 4 }}>
        {onReplay && (
          <ArcadeButton onClick={onReplay}>
            {isEn ? 'Play Again' : 'Main Lagi'}
          </ArcadeButton>
        )}
        {onExit && (
          <ArcadeButton variant="ghost" onClick={onExit}>
            {exitLabel ?? (isEn ? 'Exit' : 'Keluar')}
          </ArcadeButton>
        )}
      </div>
    </div>
  );

  // Default 100% Pure First-Person 3D Café Tabletop mode
  if (effectiveMode === '3d') {
    return (
      <div
        ref={containerRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        style={{
          position: 'relative',
          width: '100%',
          height: 'clamp(460px, calc(100dvh - 110px), 780px)',
          borderRadius: 18,
          overflow: 'hidden',
          border: '1px solid rgba(226, 180, 90, 0.28)',
          background: '#120b08',
          boxShadow: '0 18px 48px rgba(0, 0, 0, 0.55)',
          touchAction: 'none',
          userSelect: 'none',
          cursor: isMyTurn
            ? isDragging
              ? dragMode === 'slide'
                ? 'ew-resize'
                : 'grabbing'
              : 'grab'
            : 'default',
          color: '#f7ecda',
          fontFamily: 'ui-sans-serif, system-ui, -apple-system, sans-serif',
        }}
      >
        <KarambolScene3D
          view={view}
          aim={aimPreview}
          cameraRef={cameraRef}
          isMyTurn={isMyTurn}
          recenterKey={recenterKey}
          onNudgeBaseline={handleNudgeBaseline}
          onWebGLContextLost={() => setWebglSupported(false)}
          fallback={fallbackElement}
        />

        {/* Ultra-thin floating espresso-brass corner HUD */}
        <FirstPersonHud
          turnLabel={hudTurnLabel}
          timerText={view.phase === 'aiming' ? `${turnRemainingSec}s` : undefined}
          timerUrgent={view.phase === 'aiming' && turnRemainingSec <= 5}
          statusText={hudStatusText}
          isSpectator={effectiveSpectator}
          locale={locale}
          onRecenter={() => {
            sfx.click();
            setRecenterKey((k) => k + 1);
          }}
          onSwitch2D={() => {
            sfx.click();
            setSliderDrawerOpen(false);
            setRenderMode('2d');
          }}
          extraRight={
            !effectiveSpectator && view.phase !== 'finished' ? (
              <button
                type="button"
                onClick={() => {
                  sfx.click();
                  setSliderDrawerOpen((open) => !open);
                }}
                title={isEn ? 'Precision Sliders' : 'Panel Presisi'}
                aria-label={isEn ? 'Precision Sliders' : 'Panel Presisi'}
                aria-expanded={sliderDrawerOpen}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: 30,
                  height: 30,
                  padding: 0,
                  borderRadius: 999,
                  background: sliderDrawerOpen
                    ? 'rgba(226, 180, 90, 0.3)'
                    : 'rgba(18, 12, 9, 0.72)',
                  backdropFilter: 'blur(10px)',
                  WebkitBackdropFilter: 'blur(10px)',
                  border: sliderDrawerOpen
                    ? '1px solid rgba(240, 207, 121, 0.72)'
                    : '1px solid rgba(226, 180, 90, 0.24)',
                  boxShadow:
                    '0 6px 18px rgba(0, 0, 0, 0.36), inset 0 1px 0 rgba(255, 224, 163, 0.08)',
                  color: sliderDrawerOpen ? '#fde68a' : '#f3e3c6',
                  cursor: 'pointer',
                }}
              >
                <SlidersHorizontal size={13} strokeWidth={2.2} />
              </button>
            ) : undefined
          }
        />

        {/* Brief non-blocking floating event toast */}
        {showBanner && view.lastEvent && view.phase !== 'finished' && (
          <div
            style={{
              position: 'absolute',
              bottom: sliderDrawerOpen ? 204 : 18,
              left: '50%',
              transform: 'translateX(-50%)',
              zIndex: 22,
              padding: '7px 16px',
              borderRadius: 999,
              background:
                view.lastEvent.kind === 'queen'
                  ? 'linear-gradient(135deg, rgba(153, 27, 27, 0.94), rgba(220, 38, 38, 0.92))'
                  : view.lastEvent.kind === 'foul'
                    ? 'linear-gradient(135deg, rgba(76, 5, 25, 0.94), rgba(190, 18, 60, 0.92))'
                    : view.lastEvent.kind === 'pocket'
                      ? 'linear-gradient(135deg, rgba(6, 95, 70, 0.94), rgba(5, 150, 105, 0.92))'
                      : 'rgba(20, 13, 9, 0.88)',
              border:
                view.lastEvent.kind === 'queen'
                  ? '1.5px solid #f0cf79'
                  : '1px solid rgba(226, 180, 90, 0.42)',
              boxShadow: '0 8px 24px rgba(0, 0, 0, 0.5)',
              color: '#fff8eb',
              fontSize: 13,
              fontWeight: 800,
              letterSpacing: '0.02em',
              whiteSpace: 'nowrap',
              pointerEvents: 'none',
            }}
          >
            {view.lastEvent.text}
          </div>
        )}

        {/* Optional floating translucent slider drawer (DEFAULT CLOSED) */}
        {sliderDrawerOpen && !effectiveSpectator && view.phase !== 'finished' && (
          <div
            onPointerDown={(e) => e.stopPropagation()}
            onPointerMove={(e) => e.stopPropagation()}
            onPointerUp={(e) => e.stopPropagation()}
            style={{
              position: 'absolute',
              bottom: 12,
              right: 12,
              zIndex: 25,
              width: 'min(310px, calc(100% - 24px))',
              padding: '10px 12px',
              borderRadius: 14,
              background: 'rgba(18, 12, 9, 0.84)',
              backdropFilter: 'blur(12px)',
              WebkitBackdropFilter: 'blur(12px)',
              border: '1px solid rgba(226, 180, 90, 0.3)',
              boxShadow: '0 12px 32px rgba(0, 0, 0, 0.56)',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
              opacity: isMyTurn ? 1 : 0.62,
              cursor: 'default',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                fontSize: 11,
                fontWeight: 800,
                letterSpacing: '0.04em',
                color: '#f0cf79',
                textTransform: 'uppercase',
              }}
            >
              <span>{isEn ? 'Precision Controls' : 'Kontrol Presisi'}</span>
              <button
                type="button"
                onClick={() => {
                  sfx.click();
                  setSliderDrawerOpen(false);
                }}
                aria-label={isEn ? 'Close controls' : 'Tutup panel'}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: 22,
                  height: 22,
                  borderRadius: 999,
                  background: 'rgba(226, 180, 90, 0.14)',
                  border: '1px solid rgba(226, 180, 90, 0.28)',
                  color: '#f3e3c6',
                  cursor: 'pointer',
                  padding: 0,
                }}
              >
                <X size={12} />
              </button>
            </div>

            <label style={{ display: 'flex', flexDirection: 'column', gap: 3, fontSize: 11, fontWeight: 700 }}>
              <span style={{ display: 'flex', justifyContent: 'space-between', color: '#e6d3b3' }}>
                <span>{isEn ? 'Baseline' : 'Posisi'}</span>
                <span style={{ color: '#f0cf79', fontVariantNumeric: 'tabular-nums' }}>
                  {offsetDraft.toFixed(2)}
                </span>
              </span>
              <input
                type="range"
                min={-BASELINE_HALF_SPAN}
                max={BASELINE_HALF_SPAN}
                step={0.05}
                value={offsetDraft}
                disabled={!isMyTurn}
                onChange={(e) => sendOffset(parseFloat(e.target.value))}
                style={{ width: '100%', accentColor: '#e2b85b', cursor: isMyTurn ? 'pointer' : 'not-allowed' }}
              />
            </label>

            <label style={{ display: 'flex', flexDirection: 'column', gap: 3, fontSize: 11, fontWeight: 700 }}>
              <span style={{ display: 'flex', justifyContent: 'space-between', color: '#e6d3b3' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <Crosshair size={11} />
                  {isEn ? 'Angle' : 'Sudut'}
                </span>
                <span style={{ color: '#fde68a', fontVariantNumeric: 'tabular-nums' }}>
                  {aimRelDeg > 0 ? `+${aimRelDeg}°` : `${aimRelDeg}°`}
                </span>
              </span>
              <input
                type="range"
                min={-82}
                max={82}
                step={1}
                value={aimRelDeg}
                disabled={!isMyTurn}
                onChange={(e) => setAimRelDeg(parseFloat(e.target.value))}
                style={{ width: '100%', accentColor: '#fbbf24', cursor: isMyTurn ? 'pointer' : 'not-allowed' }}
              />
            </label>

            <label style={{ display: 'flex', flexDirection: 'column', gap: 3, fontSize: 11, fontWeight: 700 }}>
              <span style={{ display: 'flex', justifyContent: 'space-between', color: '#e6d3b3' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <Flame size={11} />
                  {isEn ? 'Power' : 'Tenaga'}
                </span>
                <span style={{ color: powerColor(powerDraft), fontVariantNumeric: 'tabular-nums' }}>
                  {Math.round(powerDraft * 100)}%
                </span>
              </span>
              <input
                type="range"
                min={MIN_SHOT_POWER}
                max={MAX_SHOT_POWER}
                step={0.01}
                value={powerDraft}
                disabled={!isMyTurn}
                onChange={(e) => setPowerDraft(parseFloat(e.target.value))}
                style={{
                  width: '100%',
                  accentColor: powerColor(powerDraft),
                  cursor: isMyTurn ? 'pointer' : 'not-allowed',
                }}
              />
            </label>

            <ArcadeButton
              disabled={!isMyTurn}
              onClick={() => fireStrike()}
              style={{
                width: '100%',
                minHeight: 36,
                fontWeight: 900,
                letterSpacing: '0.06em',
              }}
            >
              {isEn ? 'STRIKE' : 'SENTIL!'}
            </ArcadeButton>
          </div>
        )}

        {podiumOverlay}
      </div>
    );
  }

  // Crisp 2D Classic SVG Board view (ONLY when toggled via 2D icon or WebGL unavailable)
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
        width: '100%',
        maxWidth: 920,
        margin: '0 auto',
        color: '#f8fafc',
        fontFamily: 'ui-sans-serif, system-ui, -apple-system, sans-serif',
      }}
    >
      {/* Compact Scoreboard Header */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          padding: '8px 10px',
          borderRadius: 16,
          background: 'rgba(11, 16, 32, 0.88)',
          border: '1px solid rgba(148, 163, 184, 0.22)',
          boxShadow: '0 8px 24px rgba(2, 6, 23, 0.35)',
        }}
      >
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 6,
            flex: '1 1 220px',
            minWidth: 0,
          }}
        >
          {view.players.map((p) => {
            const isActive = view.phase === 'aiming' && view.currentSeat === p.seatIndex;
            return (
              <div
                key={p.playerId}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '4px 9px',
                  borderRadius: 999,
                  background: isActive ? `${p.color}24` : 'rgba(30, 41, 59, 0.7)',
                  border: isActive
                    ? `1.5px solid ${p.color}`
                    : '1px solid rgba(148, 163, 184, 0.2)',
                  boxShadow: isActive ? `0 0 12px ${p.color}44` : 'none',
                  minWidth: 0,
                }}
              >
                <Avatar config={p.avatarConfig} size={22} />
                <span
                  style={{
                    fontSize: 12,
                    fontWeight: 700,
                    maxWidth: 74,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {p.nickname}
                </span>
                {p.queenPocketed && (
                  <Crown size={13} color="#facc15" fill="#facc15" aria-label="Queen" />
                )}
                <span
                  style={{
                    fontSize: 10,
                    fontWeight: 700,
                    color: '#cbd5e1',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 2,
                  }}
                >
                  ●{p.coinsPocketed}
                </span>
                <span
                  style={{
                    fontSize: 12,
                    fontWeight: 900,
                    color: p.score < 0 ? '#fb7185' : p.color,
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {p.score}
                </span>
              </div>
            );
          })}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
          {effectiveSpectator && (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                padding: '4px 9px',
                borderRadius: 999,
                fontSize: 11,
                fontWeight: 800,
                letterSpacing: '0.04em',
                background: 'rgba(148, 163, 184, 0.2)',
                border: '1px solid rgba(148, 163, 184, 0.35)',
                color: '#e2e8f0',
              }}
            >
              <Eye size={12} />
              {isEn ? 'SPECTATOR' : 'PENONTON'}
            </span>
          )}

          {view.phase === 'aiming' && (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                padding: '4px 9px',
                borderRadius: 999,
                fontSize: 12,
                fontWeight: 800,
                fontVariantNumeric: 'tabular-nums',
                background:
                  turnRemainingSec <= 5
                    ? 'rgba(225, 29, 72, 0.28)'
                    : 'rgba(30, 41, 59, 0.85)',
                border:
                  turnRemainingSec <= 5
                    ? '1px solid #fb7185'
                    : '1px solid rgba(148, 163, 184, 0.25)',
                color: turnRemainingSec <= 5 ? '#fda4af' : '#f8fafc',
              }}
            >
              <Clock size={12} />
              {turnRemainingSec}s
            </span>
          )}

          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              padding: '4px 8px',
              borderRadius: 999,
              fontSize: 11,
              fontWeight: 700,
              background: 'rgba(30, 41, 59, 0.82)',
              border: '1px solid rgba(148, 163, 184, 0.22)',
              color: '#fde68a',
            }}
            title={isEn ? 'Coins left' : 'Koin tersisa'}
          >
            {view.queenRemaining && (
              <span
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: 999,
                  background: '#ef4444',
                  boxShadow: '0 0 6px #ef4444',
                }}
              />
            )}
            {view.remainingCoins}/19
          </span>

          <ViewModeToggle3D
            mode={effectiveMode}
            onChange={(m) => {
              sfx.click();
              setRenderMode(m);
            }}
            locale={locale}
            disabled3d={!webglSupported}
          />
        </div>
      </div>

      {/* Main Playable 2D Viewport */}
      <div
        ref={containerRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        style={{
          position: 'relative',
          width: '100%',
          height: 'clamp(330px, 56vw, 470px)',
          borderRadius: 18,
          overflow: 'hidden',
          border: `2px solid ${
            isMyTurn
              ? `${viewerPlayer?.color ?? '#22d3ee'}99`
              : 'rgba(148, 163, 184, 0.26)'
          }`,
          background: '#0c111e',
          boxShadow: '0 14px 34px rgba(2, 6, 23, 0.5)',
          touchAction: 'none',
          userSelect: 'none',
          cursor: isMyTurn
            ? isDragging
              ? dragMode === 'slide'
                ? 'ew-resize'
                : 'grabbing'
              : 'grab'
            : 'default',
        }}
      >
        {fallbackElement}

        {/* Turn Status Pill */}
        {view.phase !== 'finished' && (
          <div
            style={{
              position: 'absolute',
              top: 10,
              left: 10,
              padding: '5px 11px',
              borderRadius: 999,
              background: 'rgba(11, 16, 32, 0.84)',
              border: `1px solid ${activePlayer?.color ?? '#94a3b8'}88`,
              fontSize: 11,
              fontWeight: 800,
              color: '#f8fafc',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              pointerEvents: 'none',
              backdropFilter: 'blur(6px)',
            }}
          >
            <span
              style={{
                width: 8,
                height: 8,
                borderRadius: 999,
                background: activePlayer?.color ?? '#94a3b8',
                boxShadow: `0 0 8px ${activePlayer?.color ?? '#94a3b8'}`,
              }}
            />
            {view.phase === 'simulating'
              ? isEn
                ? 'Rolling…'
                : 'Meluncur…'
              : isMyTurn
                ? isEn
                  ? 'Your Turn — Drag Striker or Use Sliders'
                  : 'Giliranmu — Tarik Striker atau Pakai Panel'
                : `${activePlayer?.nickname ?? ''} ${isEn ? 'is aiming…' : 'sedang membidik…'}`}
          </div>
        )}

        {/* Flash Banner (Queen / Pocket / Foul / Timeout) */}
        {showBanner && view.lastEvent && (
          <div
            style={{
              position: 'absolute',
              top: '50%',
              left: '50%',
              transform: 'translate(-50%, -50%)',
              padding: '10px 22px',
              borderRadius: 999,
              background:
                view.lastEvent.kind === 'queen'
                  ? 'linear-gradient(135deg, #991b1b, #dc2626)'
                  : view.lastEvent.kind === 'foul'
                    ? 'linear-gradient(135deg, #4c0519, #be123c)'
                    : view.lastEvent.kind === 'pocket'
                      ? 'linear-gradient(135deg, #065f46, #059669)'
                      : 'rgba(15, 23, 42, 0.9)',
              border:
                view.lastEvent.kind === 'queen'
                  ? '2px solid #facc15'
                  : '1.5px solid rgba(255,255,255,0.4)',
              boxShadow: '0 10px 30px rgba(0, 0, 0, 0.55)',
              color: '#ffffff',
              fontSize: 'clamp(14px, 3vw, 20px)',
              fontWeight: 900,
              letterSpacing: '0.03em',
              whiteSpace: 'nowrap',
              pointerEvents: 'none',
            }}
          >
            {view.lastEvent.text}
          </div>
        )}

        {podiumOverlay}
      </div>

      {/* Compact Dual Control Bar (2D mode only) */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
          alignItems: 'center',
          gap: 10,
          padding: '10px 12px',
          borderRadius: 16,
          background: 'rgba(11, 16, 32, 0.9)',
          border: '1px solid rgba(148, 163, 184, 0.22)',
          opacity: isMyTurn ? 1 : 0.58,
        }}
      >
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, fontWeight: 700 }}>
          <span style={{ display: 'flex', justifyContent: 'space-between', color: '#cbd5e1' }}>
            <span>{isEn ? 'Baseline' : 'Posisi'}</span>
            <span style={{ color: '#38bdf8', fontVariantNumeric: 'tabular-nums' }}>
              {offsetDraft.toFixed(2)}
            </span>
          </span>
          <input
            type="range"
            min={-BASELINE_HALF_SPAN}
            max={BASELINE_HALF_SPAN}
            step={0.05}
            value={offsetDraft}
            disabled={!isMyTurn}
            onChange={(e) => sendOffset(parseFloat(e.target.value))}
            style={{ width: '100%', accentColor: '#06b6d4', cursor: isMyTurn ? 'pointer' : 'not-allowed' }}
          />
        </label>

        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, fontWeight: 700 }}>
          <span style={{ display: 'flex', justifyContent: 'space-between', color: '#cbd5e1' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <Crosshair size={11} />
              {isEn ? 'Angle' : 'Sudut'}
            </span>
            <span style={{ color: '#fde047', fontVariantNumeric: 'tabular-nums' }}>
              {aimRelDeg > 0 ? `+${aimRelDeg}°` : `${aimRelDeg}°`}
            </span>
          </span>
          <input
            type="range"
            min={-82}
            max={82}
            step={1}
            value={aimRelDeg}
            disabled={!isMyTurn}
            onChange={(e) => setAimRelDeg(parseFloat(e.target.value))}
            style={{ width: '100%', accentColor: '#facc15', cursor: isMyTurn ? 'pointer' : 'not-allowed' }}
          />
        </label>

        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, fontWeight: 700 }}>
          <span style={{ display: 'flex', justifyContent: 'space-between', color: '#cbd5e1' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <Flame size={11} />
              {isEn ? 'Power' : 'Tenaga'}
            </span>
            <span style={{ color: powerColor(powerDraft), fontVariantNumeric: 'tabular-nums' }}>
              {Math.round(powerDraft * 100)}%
            </span>
          </span>
          <input
            type="range"
            min={MIN_SHOT_POWER}
            max={MAX_SHOT_POWER}
            step={0.01}
            value={powerDraft}
            disabled={!isMyTurn}
            onChange={(e) => setPowerDraft(parseFloat(e.target.value))}
            style={{
              width: '100%',
              accentColor: powerColor(powerDraft),
              cursor: isMyTurn ? 'pointer' : 'not-allowed',
            }}
          />
        </label>

        <div style={{ display: 'flex', justifyContent: 'stretch' }}>
          <ArcadeButton
            disabled={!isMyTurn}
            onClick={() => fireStrike()}
            style={{
              width: '100%',
              minHeight: 40,
              fontWeight: 900,
              letterSpacing: '0.06em',
            }}
          >
            {isEn ? 'STRIKE' : 'SENTIL!'}
          </ArcadeButton>
        </div>
      </div>
    </div>
  );
}
