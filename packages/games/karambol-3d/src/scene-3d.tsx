'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import {
  DiegeticPlaque3D,
  SeatedAvatar3D,
  TabletopCanvas,
  TabletopSurface,
} from '@arenaverse/tabletop-3d';
import {
  BASELINE_HALF_SPAN,
  BASELINE_OFFSET,
  BOARD_HALF,
  BOARD_SIZE,
  COIN_RADIUS,
  POCKETS,
  POCKET_OFFSET,
  POCKET_RADIUS,
  STRIKER_RADIUS,
  getBaselineForwardAngle,
  getStrikerPositionForBaseline,
  type BaselineSide,
  type KarambolCoinView,
  type KarambolPlayerView,
  type KarambolStrikerView,
} from './core';

export interface AimPreview {
  angle: number;
  power: number;
  isDragging: boolean;
  dragMode?: 'pending' | 'aim' | 'slide';
}

export interface KarambolScene3DProps {
  view: KarambolPlayerView;
  aim: AimPreview | null;
  cameraRef: React.MutableRefObject<THREE.Camera | null>;
  isMyTurn: boolean;
  recenterKey?: number;
  onNudgeBaseline?: (delta: number) => void;
  onWebGLContextLost?: () => void;
  fallback: React.ReactNode;
}

const COIN_HEIGHT = 0.14;
const STRIKER_HEIGHT = 0.175;
const PLAYFIELD_Y = 0.008;

let cachedBoardTexture: THREE.CanvasTexture | null = null;

function createBirchBoardTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (cachedBoardTexture) return cachedBoardTexture;

  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const toPx = (world: number) => ((world + BOARD_HALF) / BOARD_SIZE) * size;
  const lenPx = (world: number) => (world / BOARD_SIZE) * size;
  const cx = size / 2;
  const cy = size / 2;

  // Base golden birch wood gradient (subtle talcum-dusted bright center)
  const bg = ctx.createRadialGradient(cx, cy, size * 0.04, cx, cy, size * 0.72);
  bg.addColorStop(0, '#f3dba9');
  bg.addColorStop(0.45, '#e8c486');
  bg.addColorStop(0.85, '#d5a864');
  bg.addColorStop(1, '#c3924c');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  // Subtle horizontal birch wood grain lines
  ctx.save();
  for (let i = 0; i < 180; i += 1) {
    const y = (i / 180) * size;
    const wave = Math.sin(i * 0.37) * 5 + Math.cos(i * 0.13) * 3;
    const alpha = 0.028 + ((i * 19) % 10) * 0.005;
    ctx.strokeStyle = i % 2 === 0 ? `rgba(120, 72, 24, ${alpha})` : `rgba(255, 244, 214, ${alpha})`;
    ctx.lineWidth = 1.5 + (i % 3);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(size * 0.33, y + wave, size * 0.66, y - wave, size, y);
    ctx.stroke();
  }
  ctx.restore();

  // Subtle outer playfield pinstripe border
  ctx.strokeStyle = 'rgba(66, 32, 16, 0.45)';
  ctx.lineWidth = 6;
  ctx.strokeRect(18, 18, size - 36, size - 36);
  ctx.strokeStyle = 'rgba(180, 125, 42, 0.5)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(30, 30, size - 60, size - 60);

  // Subtle corner pocket recessed shading halo
  for (const p of POCKETS) {
    const px = toPx(p.x);
    const py = toPx(p.z);
    const pr = lenPx(POCKET_RADIUS);
    const halo = ctx.createRadialGradient(px, py, pr * 0.6, px, py, pr * 1.48);
    halo.addColorStop(0, 'rgba(30, 15, 8, 0.55)');
    halo.addColorStop(0.65, 'rgba(92, 48, 22, 0.22)');
    halo.addColorStop(1, 'rgba(92, 48, 22, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(px, py, pr * 1.48, 0, Math.PI * 2);
    ctx.fill();
  }

  // Ornate 4 corner diagonal arrows pointing toward corner pockets
  const drawDiagonalArrow = (signX: number, signZ: number) => {
    const startX = toPx(signX * 1.48);
    const startY = toPx(signZ * 1.48);
    const endX = toPx(signX * 2.98);
    const endY = toPx(signZ * 2.98);

    ctx.save();
    ctx.strokeStyle = '#3b1e14';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.lineTo(endX, endY);
    ctx.stroke();

    // Arrowhead pointing to pocket
    const angle = Math.atan2(endY - startY, endX - startX);
    const headLen = 22;
    ctx.fillStyle = '#991b1b';
    ctx.beginPath();
    ctx.moveTo(endX, endY);
    ctx.lineTo(
      endX - headLen * Math.cos(angle - 0.42),
      endY - headLen * Math.sin(angle - 0.42),
    );
    ctx.lineTo(
      endX - headLen * 0.65 * Math.cos(angle),
      endY - headLen * 0.65 * Math.sin(angle),
    );
    ctx.lineTo(
      endX - headLen * Math.cos(angle + 0.42),
      endY - headLen * Math.sin(angle + 0.42),
    );
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Decorative crescent arc at base of arrow
    const arcCenterX = toPx(signX * 1.82);
    const arcCenterY = toPx(signZ * 1.82);
    ctx.beginPath();
    ctx.arc(arcCenterX, arcCenterY, lenPx(0.32), angle + Math.PI * 0.35, angle - Math.PI * 0.35, true);
    ctx.strokeStyle = '#3b1e14';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Base dot
    ctx.fillStyle = '#991b1b';
    ctx.beginPath();
    ctx.arc(startX, startY, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  drawDiagonalArrow(-1, -1);
  drawDiagonalArrow(1, -1);
  drawDiagonalArrow(-1, 1);
  drawDiagonalArrow(1, 1);

  // Ornate geometric center rose
  const outerR = lenPx(1.26);
  ctx.save();
  ctx.translate(cx, cy);

  // Outer double circle
  ctx.strokeStyle = '#2d1a10';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(0, 0, outerR, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#991b1b';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, outerR - 11, 0, Math.PI * 2);
  ctx.stroke();

  // Scalloped floral dots ring
  const dotCount = 24;
  for (let i = 0; i < dotCount; i += 1) {
    const a = (i / dotCount) * Math.PI * 2;
    const dr = outerR - 20;
    ctx.fillStyle = i % 2 === 0 ? '#2d1a10' : '#b45309';
    ctx.beginPath();
    ctx.arc(Math.cos(a) * dr, Math.sin(a) * dr, i % 2 === 0 ? 4 : 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // 8-pointed compass rose star (alternating crimson & charcoal halves)
  const starOuter = outerR - 28;
  const starInner = lenPx(0.36);
  for (let i = 0; i < 8; i += 1) {
    const a = (i * Math.PI) / 4;
    const nextA = a + Math.PI / 8;
    const prevA = a - Math.PI / 8;

    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * starOuter, Math.sin(a) * starOuter);
    ctx.lineTo(Math.cos(nextA) * starInner, Math.sin(nextA) * starInner);
    ctx.closePath();
    ctx.fillStyle = i % 2 === 0 ? '#991b1b' : '#1f2937';
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * starOuter, Math.sin(a) * starOuter);
    ctx.lineTo(Math.cos(prevA) * starInner, Math.sin(prevA) * starInner);
    ctx.closePath();
    ctx.fillStyle = i % 2 === 0 ? '#dc2626' : '#374151';
    ctx.fill();
  }

  // Inner concentric gold & charcoal ring
  ctx.beginPath();
  ctx.arc(0, 0, lenPx(0.46), 0, Math.PI * 2);
  ctx.fillStyle = '#f3dba9';
  ctx.fill();
  ctx.strokeStyle = '#2d1a10';
  ctx.lineWidth = 4;
  ctx.stroke();

  // Inner Queen circle
  ctx.beginPath();
  ctx.arc(0, 0, lenPx(0.28), 0, Math.PI * 2);
  ctx.fillStyle = '#b91c1c';
  ctx.fill();
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, lenPx(0.11), 0, Math.PI * 2);
  ctx.fillStyle = '#fde68a';
  ctx.fill();
  ctx.restore();

  // 4 player baselines with parallel double lines & crimson end circles
  const drawBaseline = (side: BaselineSide) => {
    const start = getStrikerPositionForBaseline(side, -BASELINE_HALF_SPAN);
    const end = getStrikerPositionForBaseline(side, BASELINE_HALF_SPAN);
    const x1 = toPx(start.x);
    const y1 = toPx(start.z);
    const x2 = toPx(end.x);
    const y2 = toPx(end.z);

    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const halfGap = lenPx(0.24);
    const circleR = lenPx(0.24);

    ctx.save();
    // Subtle translucent baseline fill band
    ctx.fillStyle = 'rgba(255, 248, 224, 0.25)';
    ctx.beginPath();
    ctx.moveTo(x1 + nx * halfGap, y1 + ny * halfGap);
    ctx.lineTo(x2 + nx * halfGap, y2 + ny * halfGap);
    ctx.lineTo(x2 - nx * halfGap, y2 - ny * halfGap);
    ctx.lineTo(x1 - nx * halfGap, y1 - ny * halfGap);
    ctx.closePath();
    ctx.fill();

    // Double dark brown rails
    ctx.strokeStyle = '#2d1a10';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(x1 + nx * halfGap, y1 + ny * halfGap);
    ctx.lineTo(x2 + nx * halfGap, y2 + ny * halfGap);
    ctx.stroke();

    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x1 - nx * halfGap, y1 - ny * halfGap);
    ctx.lineTo(x2 - nx * halfGap, y2 - ny * halfGap);
    ctx.stroke();

    // End circles (authentic crimson + gold inner ring)
    for (const [ex, ey] of [
      [x1, y1],
      [x2, y2],
    ]) {
      ctx.beginPath();
      ctx.arc(ex, ey, circleR, 0, Math.PI * 2);
      ctx.fillStyle = '#dc2626';
      ctx.fill();
      ctx.strokeStyle = '#2d1a10';
      ctx.lineWidth = 4;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(ex, ey, circleR * 0.48, 0, Math.PI * 2);
      ctx.strokeStyle = '#fde68a';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
    ctx.restore();
  };

  drawBaseline('south');
  drawBaseline('north');
  drawBaseline('west');
  drawBaseline('east');

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  cachedBoardTexture = tex;
  return tex;
}

/**
 * Yaw rotation (radians around +Y) placing the viewer's baseline directly at South (+Z)
 * facing toward the café board center and opponent seats.
 */
export function getBoardYawForSeat(side: BaselineSide): number {
  switch (side) {
    case 'north':
      return Math.PI;
    case 'west':
      return Math.PI / 2;
    case 'east':
      return -Math.PI / 2;
    default:
      return 0;
  }
}

function getAvatarTransformForSide(side: BaselineSide): {
  pos: [number, number, number];
  rotationY: number;
} {
  const offset = BOARD_HALF + 1.55;
  switch (side) {
    case 'south':
      return { pos: [0, -0.1, offset], rotationY: Math.PI };
    case 'north':
      return { pos: [0, -0.1, -offset], rotationY: 0 };
    case 'west':
      return { pos: [-offset, -0.1, 0], rotationY: Math.PI / 2 };
    case 'east':
      return { pos: [offset, -0.1, 0], rotationY: -Math.PI / 2 };
  }
}

function CameraRefBinder({
  cameraRef,
}: {
  cameraRef: React.MutableRefObject<THREE.Camera | null>;
}) {
  const { camera } = useThree();

  useEffect(() => {
    cameraRef.current = camera;
    return () => {
      if (cameraRef.current === camera) {
        cameraRef.current = null;
      }
    };
  }, [camera, cameraRef]);

  return null;
}

function InterpolatedCoin3D({ coin }: { coin: KarambolCoinView }) {
  // IMPORTANT: never bind JSX `position` on the lerped group ref
  const groupRef = useRef<THREE.Group | null>(null);
  const targetPos = useRef(new THREE.Vector3(coin.x, PLAYFIELD_Y + COIN_HEIGHT / 2, coin.z));
  targetPos.current.set(
    coin.x,
    coin.pocketed ? -0.45 : PLAYFIELD_Y + COIN_HEIGHT / 2,
    coin.z,
  );
  const isPocketedRef = useRef(coin.pocketed);
  isPocketedRef.current = coin.pocketed;

  useEffect(() => {
    if (groupRef.current) {
      groupRef.current.position.set(
        coin.x,
        coin.pocketed ? -0.45 : PLAYFIELD_Y + COIN_HEIGHT / 2,
        coin.z,
      );
      if (coin.pocketed) {
        groupRef.current.scale.set(0.01, 0.01, 0.01);
        groupRef.current.visible = false;
      }
    }
    // Mount-only init so subsequent updates smoothly lerp
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useFrame(() => {
    const g = groupRef.current;
    if (!g) return;
    if (isPocketedRef.current) {
      g.position.lerp(targetPos.current, 0.25);
      const ns = Math.max(0.001, g.scale.x * 0.78);
      g.scale.set(ns, ns, ns);
      if (ns < 0.04) g.visible = false;
      return;
    }
    if (!g.visible) {
      g.visible = true;
      g.scale.set(1, 1, 1);
      g.position.copy(targetPos.current);
      return;
    }
    if (g.position.distanceTo(targetPos.current) > 2.5) {
      g.position.copy(targetPos.current);
    } else {
      g.position.lerp(targetPos.current, 0.48);
    }
  });

  const isQueen = coin.kind === 'queen';
  const isWhite = coin.kind === 'white';
  const bodyColor = isQueen ? '#dc2626' : isWhite ? '#f7efdc' : '#26262a';
  const ringColor = isQueen ? '#facc15' : isWhite ? '#d6c39c' : '#52525b';
  const centerColor = isQueen ? '#fef08a' : isWhite ? '#efe2c3' : '#18181b';

  return (
    <group ref={groupRef}>
      {/* Main turned wood coin cylinder */}
      <mesh castShadow receiveShadow>
        <cylinderGeometry args={[COIN_RADIUS, COIN_RADIUS * 1.03, COIN_HEIGHT, 28]} />
        <meshStandardMaterial
          color={bodyColor}
          roughness={isQueen ? 0.22 : 0.34}
          metalness={isQueen ? 0.18 : 0.08}
          emissive={isQueen ? '#7f1d1d' : '#000000'}
          emissiveIntensity={isQueen ? 0.45 : 0}
        />
      </mesh>
      {/* Top turned groove ring */}
      <mesh position={[0, COIN_HEIGHT / 2 + 0.002, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[COIN_RADIUS * 0.68, 0.014, 8, 24]} />
        <meshStandardMaterial
          color={ringColor}
          roughness={isQueen ? 0.2 : 0.42}
          metalness={isQueen ? 0.8 : 0.18}
        />
      </mesh>
      {/* Center medallion */}
      <mesh position={[0, COIN_HEIGHT / 2 + 0.001, 0]}>
        <cylinderGeometry args={[COIN_RADIUS * 0.3, COIN_RADIUS * 0.3, 0.008, 18]} />
        <meshStandardMaterial
          color={centerColor}
          roughness={0.28}
          metalness={isQueen ? 0.65 : 0.12}
          emissive={isQueen ? '#f59e0b' : '#000000'}
          emissiveIntensity={isQueen ? 0.3 : 0}
        />
      </mesh>
    </group>
  );
}

function InterpolatedStriker3D({
  striker,
  highlight,
}: {
  striker: KarambolStrikerView;
  highlight: boolean;
}) {
  // IMPORTANT: never bind JSX `position` on the lerped group ref
  const groupRef = useRef<THREE.Group | null>(null);
  const pulseRef = useRef<THREE.Mesh | null>(null);
  const targetPos = useRef(
    new THREE.Vector3(striker.x, PLAYFIELD_Y + STRIKER_HEIGHT / 2, striker.z),
  );
  targetPos.current.set(
    striker.x,
    striker.pocketed ? -0.5 : PLAYFIELD_Y + STRIKER_HEIGHT / 2,
    striker.z,
  );
  const pocketedRef = useRef(striker.pocketed);
  pocketedRef.current = striker.pocketed;

  useEffect(() => {
    if (groupRef.current) {
      groupRef.current.position.set(
        striker.x,
        striker.pocketed ? -0.5 : PLAYFIELD_Y + STRIKER_HEIGHT / 2,
        striker.z,
      );
    }
    // Mount-only init
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useFrame(({ clock }) => {
    const g = groupRef.current;
    if (g) {
      if (pocketedRef.current) {
        g.position.lerp(targetPos.current, 0.25);
        const ns = Math.max(0.001, g.scale.x * 0.78);
        g.scale.set(ns, ns, ns);
        if (ns < 0.04) g.visible = false;
      } else {
        if (!g.visible) {
          g.visible = true;
          g.scale.set(1, 1, 1);
          g.position.copy(targetPos.current);
        } else if (g.position.distanceTo(targetPos.current) > 2.5) {
          g.position.copy(targetPos.current);
        } else {
          g.position.lerp(targetPos.current, 0.55);
        }
      }
    }
    if (pulseRef.current) {
      const s = 1 + 0.08 * Math.sin(clock.getElapsedTime() * 5.2);
      pulseRef.current.scale.set(s, s, 1);
    }
  });

  return (
    <group ref={groupRef}>
      {/* Active turn glowing halo on board */}
      {highlight && !striker.pocketed && (
        <mesh
          ref={pulseRef}
          position={[0, -STRIKER_HEIGHT / 2 + 0.012, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <ringGeometry args={[STRIKER_RADIUS + 0.04, STRIKER_RADIUS + 0.13, 36]} />
          <meshBasicMaterial
            color="#22d3ee"
            transparent
            opacity={0.78}
            side={THREE.DoubleSide}
          />
        </mesh>
      )}
      {/* Heavy glossy cyan acrylic striker body */}
      <mesh castShadow receiveShadow>
        <cylinderGeometry args={[STRIKER_RADIUS, STRIKER_RADIUS * 1.04, STRIKER_HEIGHT, 32]} />
        <meshStandardMaterial
          color="#06b6d4"
          roughness={0.14}
          metalness={0.28}
          emissive="#0891b2"
          emissiveIntensity={highlight ? 0.42 : 0.18}
        />
      </mesh>
      {/* White acrylic outer emblem ring */}
      <mesh position={[0, STRIKER_HEIGHT / 2 + 0.002, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[STRIKER_RADIUS * 0.72, 0.016, 8, 28]} />
        <meshStandardMaterial color="#f0f9ff" roughness={0.2} metalness={0.15} />
      </mesh>
      {/* Inner crest dot */}
      <mesh position={[0, STRIKER_HEIGHT / 2 + 0.002, 0]}>
        <cylinderGeometry args={[STRIKER_RADIUS * 0.24, STRIKER_RADIUS * 0.24, 0.01, 20]} />
        <meshStandardMaterial
          color="#fef08a"
          roughness={0.22}
          metalness={0.65}
          emissive="#fbbf24"
          emissiveIntensity={0.3}
        />
      </mesh>
    </group>
  );
}

/**
 * Finds the nearest coin or wall hit along the aim ray for ghost-ball preview.
 */
export function computeAimPreviewHit(
  strikerX: number,
  strikerZ: number,
  angle: number,
  coins: KarambolCoinView[],
): {
  endX: number;
  endZ: number;
  hitCoin: KarambolCoinView | null;
  ghostX: number;
  ghostZ: number;
  deflectX: number;
  deflectZ: number;
} {
  const dx = Math.cos(angle);
  const dz = Math.sin(angle);
  const combinedR = STRIKER_RADIUS + COIN_RADIUS;

  let bestT = 9.0;
  let hitCoin: KarambolCoinView | null = null;

  for (const c of coins) {
    if (c.pocketed) continue;
    const fx = strikerX - c.x;
    const fz = strikerZ - c.z;
    const b = 2 * (fx * dx + fz * dz);
    const cc = fx * fx + fz * fz - combinedR * combinedR;
    const disc = b * b - 4 * cc;
    if (disc < 0) continue;
    const t = (-b - Math.sqrt(disc)) / 2;
    if (t > 0.05 && t < bestT) {
      bestT = t;
      hitCoin = c;
    }
  }

  // Also clamp to inner wall limits
  const limit = BOARD_HALF - STRIKER_RADIUS;
  if (dx > 0.0001) bestT = Math.min(bestT, (limit - strikerX) / dx);
  if (dx < -0.0001) bestT = Math.min(bestT, (-limit - strikerX) / dx);
  if (dz > 0.0001) bestT = Math.min(bestT, (limit - strikerZ) / dz);
  if (dz < -0.0001) bestT = Math.min(bestT, (-limit - strikerZ) / dz);

  const clampedT = Math.max(0.2, bestT);
  const endX = strikerX + dx * clampedT;
  const endZ = strikerZ + dz * clampedT;

  let deflectX = 0;
  let deflectZ = 0;
  if (hitCoin) {
    const nx = hitCoin.x - endX;
    const nz = hitCoin.z - endZ;
    const nl = Math.hypot(nx, nz) || 1;
    deflectX = nx / nl;
    deflectZ = nz / nl;
  }

  return {
    endX,
    endZ,
    hitCoin,
    ghostX: endX,
    ghostZ: endZ,
    deflectX,
    deflectZ,
  };
}

function powerColor(power: number): string {
  if (power < 0.45) return '#f0cf79';
  if (power < 0.78) return '#fbbf24';
  return '#fb7185';
}

const nudgeTabTextureCache = new Map<string, THREE.CanvasTexture>();

function createNudgeTabTexture(symbol: '<' | '>', active: boolean): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const key = `nudge-tab:${symbol}:${active ? 1 : 0}`;
  const cached = nudgeTabTextureCache.get(key);
  if (cached) return cached;

  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, size, size);

  const grad = ctx.createRadialGradient(size / 2, size * 0.38, 6, size / 2, size / 2, size / 2);
  if (active) {
    grad.addColorStop(0, '#3a2517');
    grad.addColorStop(1, '#1a1009');
  } else {
    grad.addColorStop(0, '#2a2018');
    grad.addColorStop(1, '#16100b');
  }
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size / 2 - 4, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = active ? '#f0cf79' : 'rgba(201, 162, 75, 0.45)';
  ctx.lineWidth = active ? 8 : 5;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size / 2 - 8, 0, Math.PI * 2);
  ctx.stroke();

  // Crisp chevron arrow
  ctx.strokeStyle = active ? '#fde68a' : 'rgba(232, 196, 104, 0.5)';
  ctx.lineWidth = 14;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  if (symbol === '<') {
    ctx.moveTo(size * 0.58, size * 0.28);
    ctx.lineTo(size * 0.36, size * 0.5);
    ctx.lineTo(size * 0.58, size * 0.72);
  } else {
    ctx.moveTo(size * 0.42, size * 0.28);
    ctx.lineTo(size * 0.64, size * 0.5);
    ctx.lineTo(size * 0.42, size * 0.72);
  }
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  nudgeTabTextureCache.set(key, tex);
  return tex;
}

function BrassNudgeTab3D({
  position,
  symbol,
  enabled,
  onPress,
}: {
  position: [number, number, number];
  symbol: '<' | '>';
  enabled: boolean;
  onPress: () => void;
}) {
  const [hovered, setHovered] = useState(false);
  const [pressed, setPressed] = useState(false);
  const capRef = useRef<THREE.Group | null>(null);
  const hoveredRef = useRef(false);
  const pressedRef = useRef(false);

  const tex = useMemo(() => createNudgeTabTexture(symbol, enabled), [symbol, enabled]);

  useEffect(() => {
    hoveredRef.current = hovered;
    if (hovered && enabled && typeof document !== 'undefined') {
      document.body.style.cursor = 'pointer';
    }
    return () => {
      if (hovered && typeof document !== 'undefined') {
        document.body.style.cursor = 'auto';
      }
    };
  }, [hovered, enabled]);

  useEffect(() => {
    pressedRef.current = pressed;
  }, [pressed]);

  useEffect(() => {
    if (!enabled) {
      setHovered(false);
      setPressed(false);
      hoveredRef.current = false;
      pressedRef.current = false;
    }
  }, [enabled]);

  useFrame((_, delta) => {
    if (!capRef.current) return;
    const goalY = !enabled
      ? -0.02
      : pressedRef.current
        ? -0.045
        : hoveredRef.current
          ? 0.022
          : 0;
    const alpha = 1 - Math.exp(-20 * Math.min(delta, 0.05));
    capRef.current.position.y += (goalY - capRef.current.position.y) * alpha;
  });

  const handleOver = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    if (enabled) setHovered(true);
  };
  const handleOut = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    setHovered(false);
    setPressed(false);
  };
  const handleDown = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    if (enabled) setPressed(true);
  };
  const handleUp = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    setPressed(false);
  };
  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (enabled) onPress();
  };

  return (
    <group position={position}>
      {/* Grounded walnut/brass collar reaching flush to the birch playfield */}
      <mesh position={[0, -0.075, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.21, 0.24, 0.115, 24]} />
        <meshStandardMaterial
          color="#2a1910"
          roughness={0.5}
          metalness={0.22}
        />
      </mesh>
      <mesh position={[0, -0.02, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.205, 0.02, 8, 28]} />
        <meshStandardMaterial
          color={enabled ? (hovered ? '#fde68a' : '#d4af37') : '#7b6232'}
          metalness={0.85}
          roughness={0.22}
          emissive={enabled ? '#b48224' : '#000000'}
          emissiveIntensity={enabled ? (hovered ? 0.85 : 0.42) : 0}
        />
      </mesh>

      {/* Animated clickable top cap (mutated via capRef only) */}
      <group
        ref={capRef}
        onPointerOver={handleOver}
        onPointerOut={handleOut}
        onPointerDown={handleDown}
        onPointerUp={handleUp}
        onClick={handleClick}
      >
        <mesh castShadow receiveShadow>
          <cylinderGeometry args={[0.185, 0.195, 0.052, 24]} />
          <meshStandardMaterial
            color={enabled ? '#b88c34' : '#4f3f28'}
            metalness={0.76}
            roughness={0.28}
          />
        </mesh>
        <mesh position={[0, 0.028, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.175, 24]} />
          <meshStandardMaterial
            map={tex ?? undefined}
            color={tex ? '#ffffff' : '#2a1910'}
            roughness={0.35}
            metalness={0.28}
            emissive={enabled ? '#8f6218' : '#000000'}
            emissiveIntensity={enabled ? (hovered ? 0.55 : 0.25) : 0}
          />
        </mesh>
      </group>
    </group>
  );
}

function AimGuide3D({
  striker,
  coins,
  aim,
}: {
  striker: KarambolStrikerView;
  coins: KarambolCoinView[];
  aim: AimPreview;
}) {
  const isSliding = aim.isDragging && aim.dragMode === 'slide';
  const isCharging = aim.isDragging && aim.dragMode !== 'slide';
  const color = powerColor(aim.power);
  const ringPulseRef = useRef<THREE.Mesh | null>(null);

  const hit = useMemo(
    () => computeAimPreviewHit(striker.x, striker.z, aim.angle, coins),
    [striker.x, striker.z, aim.angle, coins],
  );

  useFrame(({ clock }) => {
    if (!ringPulseRef.current) return;
    const pulse = 1 + (isCharging ? 0.045 : 0.025) * Math.sin(clock.getElapsedTime() * 6.0);
    ringPulseRef.current.scale.set(pulse, pulse, 1);
  });

  const dx = Math.cos(aim.angle);
  const dz = Math.sin(aim.angle);
  const lineY = PLAYFIELD_Y + 0.042;
  const ringY = PLAYFIELD_Y + 0.022;

  const actualDist = Math.hypot(hit.endX - striker.x, hit.endZ - striker.z);
  const startOffset = STRIKER_RADIUS + 0.1;
  const desiredArrowLen = 1.4 + aim.power * 3.6;
  const arrowTipDist = Math.max(startOffset + 0.45, Math.min(actualDist - 0.12, desiredArrowLen));
  const shaftLen = Math.max(0.25, arrowTipDist - startOffset - 0.22);
  const shaftMidDist = startOffset + shaftLen / 2;
  const headDist = startOffset + shaftLen + 0.11;

  // Remaining subtle sight dots when ray continues past arrow head to coin/wall
  const remainStart = headDist + 0.28;
  const remainDist = Math.max(0, Math.min(actualDist, 6.2) - remainStart);
  const dotCount = remainDist > 0.3 ? Math.min(10, Math.floor(remainDist / 0.36)) : 0;

  // Power ring geometry around striker
  const powerRingInner = STRIKER_RADIUS + 0.08 + (isCharging ? aim.power * 0.08 : 0.02);
  const powerRingOuter = powerRingInner + 0.055 + aim.power * 0.05;
  const arcTheta = Math.max(0.35, aim.power * Math.PI * 2);

  return (
    <group>
      {/* Glowing antique-brass power ring framing the striker */}
      <mesh
        position={[striker.x, ringY, striker.z]}
        rotation={[-Math.PI / 2, 0, 0]}
      >
        <ringGeometry args={[STRIKER_RADIUS + 0.045, STRIKER_RADIUS + 0.082, 48]} />
        <meshBasicMaterial
          color="#a67c2e"
          transparent
          opacity={isSliding ? 0.52 : 0.4}
          side={THREE.DoubleSide}
        />
      </mesh>
      {!isSliding && (
        <mesh
          ref={ringPulseRef}
          position={[striker.x, ringY + 0.006, striker.z]}
          rotation={[-Math.PI / 2, 0, -aim.angle - arcTheta / 2]}
        >
          <ringGeometry args={[powerRingInner, powerRingOuter, 48, 1, 0, arcTheta]} />
          <meshBasicMaterial
            color={color}
            transparent
            opacity={isCharging ? 0.92 : 0.72}
            side={THREE.DoubleSide}
          />
        </mesh>
      )}

      {/* Glowing antique-brass trajectory arrow shaft + soft halo */}
      {!isSliding && (
        <group>
          <mesh
            position={[
              striker.x + dx * shaftMidDist,
              lineY - 0.004,
              striker.z + dz * shaftMidDist,
            ]}
            rotation={[0, -aim.angle, 0]}
          >
            <boxGeometry args={[shaftLen, 0.014, 0.13]} />
            <meshBasicMaterial
              color="#d4af37"
              transparent
              opacity={isCharging ? 0.34 : 0.22}
            />
          </mesh>
          <mesh
            position={[
              striker.x + dx * shaftMidDist,
              lineY,
              striker.z + dz * shaftMidDist,
            ]}
            rotation={[0, -aim.angle, 0]}
          >
            <boxGeometry args={[shaftLen, 0.022, 0.056]} />
            <meshBasicMaterial
              color={color}
              transparent
              opacity={isCharging ? 0.96 : 0.84}
            />
          </mesh>

          {/* Crisp antique-brass arrowhead */}
          <mesh
            position={[
              striker.x + dx * headDist,
              lineY + 0.004,
              striker.z + dz * headDist,
            ]}
            rotation={[0, -aim.angle, -Math.PI / 2]}
            scale={[0.28, 1, 1]}
          >
            <coneGeometry args={[0.145, 0.3, 3]} />
            <meshStandardMaterial
              color="#fde68a"
              emissive={color}
              emissiveIntensity={isCharging ? 1.1 : 0.72}
              metalness={0.8}
              roughness={0.22}
            />
          </mesh>

          {/* Subtle continuation sight beads up to the hit target */}
          {Array.from({ length: dotCount }).map((_, idx) => {
            const d = remainStart + (idx / Math.max(1, dotCount)) * remainDist;
            return (
              <mesh
                key={idx}
                position={[striker.x + dx * d, lineY, striker.z + dz * d]}
                rotation={[-Math.PI / 2, 0, 0]}
              >
                <circleGeometry args={[0.036, 12]} />
                <meshBasicMaterial
                  color="#f0cf79"
                  transparent
                  opacity={0.7 - (idx / (dotCount + 2)) * 0.42}
                  side={THREE.DoubleSide}
                />
              </mesh>
            );
          })}
        </group>
      )}

      {/* Pull-back antique-brass tension tether behind striker */}
      {isCharging && (
        <group>
          <mesh
            position={[
              striker.x - dx * (STRIKER_RADIUS + aim.power * 0.72),
              lineY,
              striker.z - dz * (STRIKER_RADIUS + aim.power * 0.72),
            ]}
            rotation={[0, -aim.angle, 0]}
          >
            <boxGeometry args={[aim.power * 1.25, 0.022, 0.06]} />
            <meshBasicMaterial color={color} transparent opacity={0.85} />
          </mesh>
          <mesh
            position={[
              striker.x - dx * (STRIKER_RADIUS + aim.power * 1.34),
              lineY + 0.008,
              striker.z - dz * (STRIKER_RADIUS + aim.power * 1.34),
            ]}
            rotation={[-Math.PI / 2, 0, 0]}
          >
            <ringGeometry args={[0.06, 0.13, 20]} />
            <meshBasicMaterial color={color} transparent opacity={0.92} side={THREE.DoubleSide} />
          </mesh>
        </group>
      )}

      {/* Ghost-ball target ring & deflection vector on hit coin */}
      {!isSliding && hit.hitCoin && actualDist <= 6.2 && (
        <group>
          <mesh
            position={[hit.ghostX, PLAYFIELD_Y + 0.028, hit.ghostZ]}
            rotation={[-Math.PI / 2, 0, 0]}
          >
            <ringGeometry args={[STRIKER_RADIUS - 0.035, STRIKER_RADIUS + 0.02, 32]} />
            <meshBasicMaterial color={color} transparent opacity={0.8} side={THREE.DoubleSide} />
          </mesh>
          <mesh
            position={[
              hit.hitCoin.x + hit.deflectX * 0.56,
              lineY,
              hit.hitCoin.z + hit.deflectZ * 0.56,
            ]}
            rotation={[0, -Math.atan2(hit.deflectZ, hit.deflectX), 0]}
          >
            <boxGeometry args={[0.92, 0.02, 0.044]} />
            <meshBasicMaterial color="#fde047" transparent opacity={0.88} />
          </mesh>
        </group>
      )}
    </group>
  );
}

function ActiveBaselineHighlight({
  side,
  color,
  sliding = false,
}: {
  side: BaselineSide;
  color: string;
  sliding?: boolean;
}) {
  const isHoriz = side === 'south' || side === 'north';
  const z = side === 'south' ? BASELINE_OFFSET : side === 'north' ? -BASELINE_OFFSET : 0;
  const x = side === 'east' ? BASELINE_OFFSET : side === 'west' ? -BASELINE_OFFSET : 0;
  return (
    <mesh position={[x, PLAYFIELD_Y + 0.008, z]} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry
        args={[
          isHoriz ? BASELINE_HALF_SPAN * 2 + 0.58 : 0.62,
          isHoriz ? 0.62 : BASELINE_HALF_SPAN * 2 + 0.58,
        ]}
      />
      <meshBasicMaterial
        color={sliding ? '#f0cf79' : color}
        transparent
        opacity={sliding ? 0.36 : 0.2}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
}

export function KarambolScene3D({
  view,
  aim,
  cameraRef,
  isMyTurn,
  recenterKey = 0,
  onNudgeBaseline,
  onWebGLContextLost,
  fallback,
}: KarambolScene3DProps) {
  const isEn = view.locale === 'en';
  const boardTex = useMemo(() => createBirchBoardTexture(), []);
  const viewerPlayer =
    view.viewerSeat !== null
      ? view.players.find((p) => p.seatIndex === view.viewerSeat)
      : undefined;
  const viewerSide: BaselineSide = viewerPlayer?.baselineSide ?? 'south';
  const boardYaw = getBoardYawForSeat(viewerSide);
  const activePlayer = view.players[view.currentSeat];
  const isSlidingNow = Boolean(aim?.isDragging && aim?.dragMode === 'slide');

  const plaqueTitle = viewerPlayer
    ? viewerPlayer.nickname
    : isEn
      ? 'SPECTATOR'
      : 'PENONTON';
  const plaqueSubtitle = viewerPlayer
    ? `${viewerPlayer.queenPocketed ? '♛ ' : ''}${viewerPlayer.score} ${isEn ? 'pts' : 'poin'} · ${view.remainingCoins}/19`
    : `${view.remainingCoins}/19 ${isEn ? 'LEFT' : 'SISA'}`;

  return (
    <TabletopCanvas
      showCafeRoom={true}
      recenterKey={recenterKey}
      cameraPosition={[0, 5.2, 6.2]}
      cameraTarget={[0, 0.25, -0.35]}
      fov={43}
      backgroundColor="#120b08"
      fogNear={15}
      fogFar={36}
      minPolarAngle={0.28}
      maxPolarAngle={1.2}
      minDistance={4.0}
      maxDistance={15.5}
      enableRotate={!(aim?.isDragging)}
      enableZoom={!(aim?.isDragging)}
      height="100%"
      minHeight={360}
      fallback={fallback}
      onWebGLContextLost={onWebGLContextLost}
    >
      <CameraRefBinder cameraRef={cameraRef} />

      <TabletopSurface
        width={BOARD_SIZE}
        depth={BOARD_SIZE}
        feltColor="#dcba80"
        feltBorderColor="#ba904e"
        rimColor="#55221d"
        brassColor="#d4af37"
        thickness={0.44}
        railWidth={0.58}
        railHeight={0.28}
        y={0}
        showPedestal
      >
        {/* Physical diegetic walnut-and-brass player plaque on the front-left wooden rim */}
        <DiegeticPlaque3D
          position={[-4.25, 0.32, 1.15]}
          rotation={[0, 0.65, 0]}
          width={1.38}
          height={0.44}
          tiltX={-0.55}
          title={plaqueTitle}
          subtitle={plaqueSubtitle}
          statusPill={
            isMyTurn && view.phase === 'aiming'
              ? isEn
                ? 'TURN'
                : 'GILIRAN'
              : undefined
          }
          accentColor={viewerPlayer?.color ?? '#e2b85b'}
          active={isMyTurn && view.phase === 'aiming'}
        />

        {/* Subtle clickable 3D brass nudge tabs at the two ends of your baseline */}
        {viewerPlayer && view.phase !== 'finished' && onNudgeBaseline && (
          <>
            <BrassNudgeTab3D
              position={[-2.5, 0.14, 2.75]}
              symbol="<"
              enabled={isMyTurn && !view.striker.pocketed}
              onPress={() => onNudgeBaseline(-0.22)}
            />
            <BrassNudgeTab3D
              position={[2.5, 0.14, 2.75]}
              symbol=">"
              enabled={isMyTurn && !view.striker.pocketed}
              onPress={() => onNudgeBaseline(0.22)}
            />
          </>
        )}

        {/* Board contents rotated so the local viewer always sits South (+Z) */}
        <group rotation={[0, boardYaw, 0]}>
          {/* Golden birchwood procedural playfield artwork */}
          <mesh position={[0, PLAYFIELD_Y, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <planeGeometry args={[BOARD_SIZE, BOARD_SIZE]} />
            <meshStandardMaterial
              map={boardTex ?? undefined}
              color={boardTex ? '#ffffff' : '#e5c185'}
              roughness={0.48}
              metalness={0.04}
            />
          </mesh>

          {/* Active player's baseline highlight */}
          {activePlayer && view.phase === 'aiming' && (
            <ActiveBaselineHighlight
              side={activePlayer.baselineSide}
              color={activePlayer.color}
              sliding={isMyTurn && isSlidingNow}
            />
          )}

          {/* 4 dark recessed corner pockets with brass rings */}
          {POCKETS.map((p, idx) => (
            <group key={idx} position={[p.x, 0, p.z]}>
              <mesh position={[0, PLAYFIELD_Y + 0.005, 0]}>
                <cylinderGeometry args={[POCKET_RADIUS, POCKET_RADIUS * 0.96, 0.018, 28]} />
                <meshStandardMaterial color="#090708" roughness={0.95} metalness={0.05} />
              </mesh>
              <mesh position={[0, PLAYFIELD_Y + 0.018, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[POCKET_RADIUS + 0.02, 0.028, 10, 32]} />
                <meshStandardMaterial color="#d4af37" roughness={0.25} metalness={0.82} />
              </mesh>
            </group>
          ))}

          {/* Small decorative brass corner studs along outer frame */}
          {[
            [-POCKET_OFFSET, -BOARD_HALF - 0.29],
            [POCKET_OFFSET, -BOARD_HALF - 0.29],
            [-POCKET_OFFSET, BOARD_HALF + 0.29],
            [POCKET_OFFSET, BOARD_HALF + 0.29],
          ].map(([sx, sz], idx) => (
            <mesh key={idx} position={[sx, 0.34, sz]}>
              <sphereGeometry args={[0.045, 10, 10]} />
              <meshStandardMaterial color="#eab308" metalness={0.85} roughness={0.2} />
            </mesh>
          ))}

          {/* 19 Carrom coins */}
          {view.coins.map((coin) => (
            <InterpolatedCoin3D key={coin.id} coin={coin} />
          ))}

          {/* Glossy Cyan Striker */}
          <InterpolatedStriker3D
            striker={view.striker}
            highlight={view.phase === 'aiming' && isMyTurn}
          />

          {/* Visual Aiming Arrow, Power Ring & Ghost Ball */}
          {view.phase === 'aiming' && isMyTurn && aim && !view.striker.pocketed && (
            <AimGuide3D striker={view.striker} coins={view.coins} aim={aim} />
          )}
        </group>
      </TabletopSurface>

      {/* Seated 3D opponent busts around board edges (diegetic plaques, zero HTML bubbles) */}
      <group rotation={[0, boardYaw, 0]}>
        {view.players.map((p) => {
          if (p.seatIndex === view.viewerSeat) return null;
          const t = getAvatarTransformForSide(p.baselineSide);
          const isTurn = view.phase === 'aiming' && view.currentSeat === p.seatIndex;
          return (
            <SeatedAvatar3D
              key={p.playerId}
              position={t.pos}
              rotationY={t.rotationY}
              nickname={p.nickname}
              avatarConfig={p.avatarConfig}
              isActiveTurn={isTurn}
              isBot={p.isBot}
              accentColor={p.color}
              diegetic={true}
              badge={
                p.queenPocketed
                  ? `♛ ${p.score} · ●${p.coinsPocketed}`
                  : `${p.score} · ●${p.coinsPocketed}`
              }
              statusPill={
                isTurn ? (isEn ? 'AIMING' : 'BIDIK') : p.isBot ? 'BOT' : undefined
              }
              scale={0.86}
            />
          );
        })}
      </group>
    </TabletopCanvas>
  );
}

export { getBaselineForwardAngle };
