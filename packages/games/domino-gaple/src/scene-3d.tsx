'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import {
  DiegeticButton3D,
  DiegeticPlaque3D,
  makeTextLabelTexture,
  SeatedAvatar3D,
  TabletopCanvas,
  TabletopSurface,
} from '@arenaverse/tabletop-3d';
import type {
  DominoGaplePlayerView,
  DominoPublicPlayer,
  DominoSide,
  DominoTile,
  PlacedTile,
} from './core';

export interface DominoGapleScene3DProps {
  view: DominoGaplePlayerView;
  locale: 'id' | 'en';
  isSpectator?: boolean;
  isMyTurn?: boolean;
  canDraw?: boolean;
  canPass?: boolean;
  selectedTileId: string | null;
  selectableSides: DominoSide[];
  legalSideMap?: Map<string, DominoSide[]>;
  shakeTileId?: string | null;
  recenterKey?: number;
  onTileClick?: (tile: DominoTile) => void;
  onPlaySide: (side: DominoSide) => void;
  onDrawTile?: () => void;
  onPass?: () => void;
  onClearSelection?: () => void;
  onWebGLContextLost?: () => void;
}

const TABLE_WIDTH = 10.8;
const TABLE_DEPTH = 7.0;

const TILE_L = 1.12;
const TILE_W = 0.56;
const TILE_H = 0.16;
const TILE_GAP = 0.055;
const ROW_PITCH = 1.42;
const MAX_ROW_SPAN = 7.4;

const RACK_TILE_W = 0.46;
const RACK_TILE_H = 0.92;
const RACK_TILE_D = 0.13;
const RACK_TILT = -0.56;

const PIP_COORDS: Record<number, Array<[number, number]>> = {
  0: [],
  1: [[0.5, 0.5]],
  2: [
    [0.24, 0.24],
    [0.76, 0.76],
  ],
  3: [
    [0.24, 0.24],
    [0.5, 0.5],
    [0.76, 0.76],
  ],
  4: [
    [0.24, 0.24],
    [0.76, 0.24],
    [0.24, 0.76],
    [0.76, 0.76],
  ],
  5: [
    [0.24, 0.24],
    [0.76, 0.24],
    [0.5, 0.5],
    [0.24, 0.76],
    [0.76, 0.76],
  ],
  6: [
    [0.24, 0.2],
    [0.76, 0.2],
    [0.24, 0.5],
    [0.76, 0.5],
    [0.24, 0.8],
    [0.76, 0.8],
  ],
};

const tileFaceCache = new Map<string, THREE.CanvasTexture>();
const uprightTileFaceCache = new Map<string, THREE.CanvasTexture>();
let cachedTileBack: THREE.CanvasTexture | null = null;
let cachedUprightTileBack: THREE.CanvasTexture | null = null;

type RackTileVisualState = 'idle' | 'playable' | 'selected' | 'opening' | 'dimmed';

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawHalfPips(
  ctx: CanvasRenderingContext2D,
  value: number,
  offsetX: number,
  offsetY: number,
  halfW: number,
  halfH: number,
  isDouble: boolean,
  dimmed = false,
): void {
  const coords = PIP_COORDS[value] ?? [];
  const useCoral = value === 6 || isDouble;
  const pipColor = dimmed
    ? useCoral
      ? '#9e4747'
      : '#3b3733'
    : useCoral
      ? '#dc2626'
      : '#18181b';
  const rimHighlight = useCoral
    ? dimmed
      ? 'rgba(254, 202, 202, 0.2)'
      : 'rgba(254, 202, 202, 0.45)'
    : dimmed
      ? 'rgba(255, 255, 255, 0.16)'
      : 'rgba(255, 255, 255, 0.35)';
  const radius = value === 1 ? 26 : value === 6 ? 18 : 20;
  const padX = 28;
  const padY = 26;
  const innerW = halfW - padX * 2;
  const innerH = halfH - padY * 2;

  for (const [nx, ny] of coords) {
    const cx = offsetX + padX + nx * innerW;
    const cy = offsetY + padY + ny * innerH;

    // Subtle recessed outer rim highlight
    ctx.beginPath();
    ctx.arc(cx + 1.5, cy + 2, radius + 2, 0, Math.PI * 2);
    ctx.fillStyle = rimHighlight;
    ctx.fill();

    // Inner recessed pip bowl
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fillStyle = pipColor;
    ctx.fill();

    // Glossy enamel micro-dot inside pip
    ctx.beginPath();
    ctx.arc(cx - radius * 0.28, cy - radius * 0.28, radius * 0.24, 0, Math.PI * 2);
    ctx.fillStyle = dimmed ? 'rgba(255, 255, 255, 0.14)' : 'rgba(255, 255, 255, 0.24)';
    ctx.fill();
  }
}

function getDominoFaceTexture(left: number, right: number, isHighlight: boolean): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const key = `${left}-${right}-${isHighlight ? 'hl' : 'std'}`;
  const existing = tileFaceCache.get(key);
  if (existing) return existing;

  const width = 512;
  const height = 256;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const isDouble = left === right;
  ctx.clearRect(0, 0, width, height);

  // Warm ivory domino body
  roundRect(ctx, 6, 6, width - 12, height - 12, 26);
  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, '#fffef9');
  grad.addColorStop(0.55, '#f6efe0');
  grad.addColorStop(1, '#e8dcc3');
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.strokeStyle = isHighlight ? '#fbbf24' : '#b8a682';
  ctx.lineWidth = isHighlight ? 10 : 6;
  ctx.stroke();

  // Soft inner bevel line
  roundRect(ctx, 18, 18, width - 36, height - 36, 18);
  ctx.strokeStyle = isHighlight ? 'rgba(251, 191, 36, 0.5)' : 'rgba(92, 58, 33, 0.16)';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Center antique brass divider bar
  ctx.fillStyle = '#8f6e2d';
  ctx.fillRect(width / 2 - 4, 24, 8, height - 48);
  ctx.fillStyle = 'rgba(254, 240, 138, 0.45)';
  ctx.fillRect(width / 2 - 1.5, 24, 2, height - 48);

  // Draw left & right pip halves
  drawHalfPips(ctx, left, 0, 0, width / 2, height, isDouble);
  drawHalfPips(ctx, right, width / 2, 0, width / 2, height, isDouble);

  // Center brass spinner rivet
  ctx.beginPath();
  ctx.arc(width / 2, height / 2, 13, 0, Math.PI * 2);
  const rivet = ctx.createRadialGradient(
    width / 2 - 4,
    height / 2 - 4,
    2,
    width / 2,
    height / 2,
    13,
  );
  rivet.addColorStop(0, '#fef08a');
  rivet.addColorStop(0.55, '#d4af37');
  rivet.addColorStop(1, '#78571a');
  ctx.fillStyle = rivet;
  ctx.fill();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  tileFaceCache.set(key, texture);
  return texture;
}

function getUprightDominoFaceTexture(
  top: number,
  bottom: number,
  state: RackTileVisualState,
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const key = `up:${top}-${bottom}-${state}`;
  const existing = uprightTileFaceCache.get(key);
  if (existing) return existing;

  const width = 256;
  const height = 512;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const isDouble = top === bottom;
  const dimmed = state === 'dimmed';
  ctx.clearRect(0, 0, width, height);

  // Warm ivory domino body (slightly subdued when non-playable)
  roundRect(ctx, 6, 6, width - 12, height - 12, 26);
  const grad = ctx.createLinearGradient(0, 0, width, height);
  if (dimmed) {
    grad.addColorStop(0, '#d8cfbe');
    grad.addColorStop(0.55, '#c7bda8');
    grad.addColorStop(1, '#b5a88f');
  } else {
    grad.addColorStop(0, '#fffef9');
    grad.addColorStop(0.52, '#f7f0e2');
    grad.addColorStop(1, '#e8dcc2');
  }
  ctx.fillStyle = grad;
  ctx.fill();

  // State-aware emerald / gold / amber rim
  const borderColor =
    state === 'selected'
      ? '#fbbf24'
      : state === 'opening'
        ? '#f59e0b'
        : state === 'playable'
          ? '#34d399'
          : dimmed
            ? '#8f826d'
            : '#b8a682';
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = state === 'selected' ? 14 : state === 'playable' || state === 'opening' ? 11 : 6;
  ctx.stroke();

  // Soft inner bevel line
  roundRect(ctx, 20, 20, width - 40, height - 40, 18);
  ctx.strokeStyle =
    state === 'selected'
      ? 'rgba(251, 191, 36, 0.7)'
      : state === 'opening'
        ? 'rgba(245, 158, 11, 0.58)'
        : state === 'playable'
          ? 'rgba(212, 175, 55, 0.5)'
          : 'rgba(92, 58, 33, 0.16)';
  ctx.lineWidth = state === 'selected' || state === 'playable' || state === 'opening' ? 4 : 3;
  ctx.stroke();

  // Horizontal center antique brass divider bar
  ctx.fillStyle = dimmed ? '#736041' : '#8f6e2d';
  ctx.fillRect(26, height / 2 - 4, width - 52, 8);
  ctx.fillStyle = dimmed ? 'rgba(254, 240, 138, 0.18)' : 'rgba(254, 240, 138, 0.52)';
  ctx.fillRect(26, height / 2 - 1.5, width - 52, 2);

  // Top & bottom pip halves
  drawHalfPips(ctx, top, 0, 0, width, height / 2, isDouble, dimmed);
  drawHalfPips(ctx, bottom, 0, height / 2, width, height / 2, isDouble, dimmed);

  // Center antique brass spinner rivet
  ctx.beginPath();
  ctx.arc(width / 2, height / 2, 13, 0, Math.PI * 2);
  const rivet = ctx.createRadialGradient(
    width / 2 - 4,
    height / 2 - 4,
    2,
    width / 2,
    height / 2,
    13,
  );
  rivet.addColorStop(0, dimmed ? '#d4c38a' : '#fef08a');
  rivet.addColorStop(0.55, dimmed ? '#9e8438' : '#d4af37');
  rivet.addColorStop(1, '#5e4416');
  ctx.fillStyle = rivet;
  ctx.fill();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  uprightTileFaceCache.set(key, texture);
  return texture;
}

function getDominoBackTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (cachedTileBack) return cachedTileBack;

  const width = 256;
  const height = 128;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  roundRect(ctx, 4, 4, width - 8, height - 8, 16);
  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, '#f5ecd9');
  grad.addColorStop(1, '#dfd0b3');
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.strokeStyle = '#a89370';
  ctx.lineWidth = 4;
  ctx.stroke();

  roundRect(ctx, 16, 16, width - 32, height - 32, 10);
  ctx.strokeStyle = 'rgba(120, 87, 26, 0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Subtle decorative brass diamond emblem on tile back
  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = '#c9a23b';
  ctx.fillRect(-10, -10, 20, 20);
  ctx.fillStyle = '#4a2c1a';
  ctx.fillRect(-5, -5, 10, 10);
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  cachedTileBack = texture;
  return texture;
}

function getUprightDominoBackTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (cachedUprightTileBack) return cachedUprightTileBack;

  const width = 128;
  const height = 256;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  roundRect(ctx, 4, 4, width - 8, height - 8, 16);
  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, '#f5ecd9');
  grad.addColorStop(1, '#dfd0b3');
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.strokeStyle = '#a89370';
  ctx.lineWidth = 4;
  ctx.stroke();

  roundRect(ctx, 14, 14, width - 28, height - 28, 10);
  ctx.strokeStyle = 'rgba(120, 87, 26, 0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = '#c9a23b';
  ctx.fillRect(-10, -10, 20, 20);
  ctx.fillStyle = '#4a2c1a';
  ctx.fillRect(-5, -5, 10, 10);
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  cachedUprightTileBack = texture;
  return texture;
}

interface PlacedLayoutItem {
  tile: PlacedTile;
  x: number;
  z: number;
  rotY: number;
  dir: 1 | -1;
  row: number;
  halfSpanX: number;
  halfSpanZ: number;
}

interface ChainLayoutResult {
  items: PlacedLayoutItem[];
  scale: number;
  leftMarker: { x: number; z: number; rotY: number };
  rightMarker: { x: number; z: number; rotY: number };
}

function computeSerpentineChainLayout(chain: readonly PlacedTile[]): ChainLayoutResult {
  if (chain.length === 0) {
    return {
      items: [],
      scale: 0.9,
      leftMarker: { x: -1.1, z: 0, rotY: 0 },
      rightMarker: { x: 1.1, z: 0, rotY: 0 },
    };
  }

  const raw: PlacedLayoutItem[] = [];
  let cursorX = 0;
  let cursorZ = 0;
  let dir: 1 | -1 = 1;
  let row = 0;
  let prevEdgeX = 0;

  for (let i = 0; i < chain.length; i += 1) {
    const tile = chain[i];
    const spanX = tile.isDouble ? TILE_W : TILE_L;
    const spanZ = tile.isDouble ? TILE_L : TILE_W;
    const halfX = spanX / 2;
    const halfZ = spanZ / 2;

    if (i === 0) {
      cursorX = 0;
      prevEdgeX = dir * halfX;
    } else {
      const candidateEdge = prevEdgeX + dir * (TILE_GAP + spanX);
      if (Math.abs(candidateEdge) > MAX_ROW_SPAN / 2) {
        row += 1;
        cursorZ += ROW_PITCH;
        const anchorCenterX = raw[i - 1].x;
        dir = (dir * -1) as 1 | -1;
        cursorX = anchorCenterX;
        prevEdgeX = cursorX + dir * halfX;
      } else {
        cursorX = prevEdgeX + dir * (TILE_GAP + halfX);
        prevEdgeX = cursorX + dir * halfX;
      }
    }

    const rotY = tile.isDouble ? Math.PI / 2 : dir === 1 ? 0 : Math.PI;
    raw.push({
      tile,
      x: cursorX,
      z: cursorZ,
      rotY,
      dir,
      row,
      halfSpanX: halfX,
      halfSpanZ: halfZ,
    });
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const item of raw) {
    minX = Math.min(minX, item.x - item.halfSpanX);
    maxX = Math.max(maxX, item.x + item.halfSpanX);
    minZ = Math.min(minZ, item.z - item.halfSpanZ);
    maxZ = Math.max(maxZ, item.z + item.halfSpanZ);
  }

  const centerX = (minX + maxX) / 2;
  const centerZ = (minZ + maxZ) / 2;
  const spanW = Math.max(0.1, maxX - minX + 1.85);
  const spanD = Math.max(0.1, maxZ - minZ + 0.9);
  // Fit neatly between opponent diegetic plaques and the front walnut tile rack
  const scale = Math.min(0.88, 6.2 / spanW, 2.45 / spanD);

  const items = raw.map((it) => ({
    ...it,
    x: it.x - centerX,
    z: it.z - centerZ,
  }));

  const first = items[0];
  const last = items[items.length - 1];
  const markerOffset = 0.62;

  const leftMarker = {
    x: first.x - first.dir * (first.halfSpanX + TILE_GAP + markerOffset * 0.72),
    z: first.z,
    rotY: 0,
  };
  const rightMarker = {
    x: last.x + last.dir * (last.halfSpanX + TILE_GAP + markerOffset * 0.72),
    z: last.z,
    rotY: 0,
  };

  return { items, scale, leftMarker, rightMarker };
}

interface SeatPose {
  position: [number, number, number];
  rotationY: number;
  scale: number;
}

const SEAT_WEST: SeatPose = { position: [-4.45, 0, -0.55], rotationY: Math.PI / 2, scale: 0.84 };
const SEAT_NORTH: SeatPose = { position: [0, 0, -2.72], rotationY: 0, scale: 0.86 };
const SEAT_EAST: SeatPose = { position: [4.45, 0, -0.55], rotationY: -Math.PI / 2, scale: 0.84 };
const SEAT_SOUTH: SeatPose = { position: [0, 0, 2.68], rotationY: Math.PI, scale: 0.82 };

function assignSeats(
  players: readonly DominoPublicPlayer[],
  myPlayerId: string | null,
): Array<{ player: DominoPublicPlayer; seat: SeatPose }> {
  const ordered = [...players].sort((a, b) => a.seatIndex - b.seatIndex);
  if (ordered.length === 0) return [];

  if (!myPlayerId) {
    const seats =
      ordered.length === 2
        ? [SEAT_NORTH, SEAT_SOUTH]
        : ordered.length === 3
          ? [SEAT_WEST, SEAT_NORTH, SEAT_EAST]
          : [SEAT_SOUTH, SEAT_WEST, SEAT_NORTH, SEAT_EAST];
    return ordered.map((player, idx) => ({ player, seat: seats[idx % seats.length] }));
  }

  const myIdx = ordered.findIndex((p) => p.playerId === myPlayerId);
  const rotated =
    myIdx >= 0 ? [...ordered.slice(myIdx + 1), ...ordered.slice(0, myIdx)] : ordered;
  const oppSeats =
    rotated.length === 1
      ? [SEAT_NORTH]
      : rotated.length === 2
        ? [SEAT_WEST, SEAT_EAST]
        : [SEAT_WEST, SEAT_NORTH, SEAT_EAST];
  return rotated.map((player, idx) => ({ player, seat: oppSeats[idx % oppSeats.length] }));
}

function DominoTileMesh3D({
  item,
  isLastPlayed,
}: {
  item: PlacedLayoutItem;
  isLastPlayed: boolean;
}) {
  const faceTex = useMemo(
    () => getDominoFaceTexture(item.tile.left, item.tile.right, isLastPlayed),
    [item.tile.left, item.tile.right, isLastPlayed],
  );
  const backTex = useMemo(() => getDominoBackTexture(), []);
  const animRef = useRef<THREE.Group | null>(null);
  const ageRef = useRef(isLastPlayed ? 0 : 1);

  useFrame((_, delta) => {
    if (!animRef.current) return;
    if (ageRef.current < 1) {
      ageRef.current = Math.min(1, ageRef.current + delta * 3.8);
      const t = 1 - Math.pow(1 - ageRef.current, 3);
      animRef.current.position.y = (1 - t) * 0.65;
      const bounce = 1 + Math.sin(t * Math.PI) * 0.08;
      animRef.current.scale.set(bounce, 1, bounce);
    } else {
      animRef.current.position.y = 0;
      animRef.current.scale.set(1, 1, 1);
    }
  });

  const sideMatColor = isLastPlayed ? '#fde68a' : '#e5d7bd';

  return (
    <group position={[item.x, 0, item.z]} rotation={[0, item.rotY, 0]}>
      <group ref={animRef}>
        {/* Golden ground halo for the most recently placed tile */}
        {isLastPlayed && (
          <mesh position={[0, 0.012, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[TILE_L + 0.24, TILE_W + 0.24]} />
            <meshBasicMaterial color="#fbbf24" transparent opacity={0.42} />
          </mesh>
        )}

        {/* Solid ivory domino body */}
        <mesh position={[0, TILE_H / 2, 0]} castShadow receiveShadow>
          <boxGeometry args={[TILE_L, TILE_H, TILE_W]} />
          <meshStandardMaterial color={sideMatColor} roughness={0.34} metalness={0.08} />
        </mesh>

        {/* Crisp top face with recessed pips & brass rivet */}
        <mesh position={[0, TILE_H + 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[TILE_L - 0.018, TILE_W - 0.018]} />
          <meshStandardMaterial
            map={faceTex ?? undefined}
            color={faceTex ? '#ffffff' : '#faf4e6'}
            roughness={0.28}
            metalness={0.06}
          />
        </mesh>

        {/* Underside back texture */}
        <mesh position={[0, 0.001, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <planeGeometry args={[TILE_L - 0.02, TILE_W - 0.02]} />
          <meshStandardMaterial map={backTex ?? undefined} color="#e8dcc4" roughness={0.5} />
        </mesh>
      </group>
    </group>
  );
}

function ChainConnectorTrack({ items }: { items: readonly PlacedLayoutItem[] }) {
  const segments = useMemo(() => {
    const segs: Array<{ cx: number; cz: number; len: number; angle: number }> = [];
    for (let i = 0; i < items.length - 1; i += 1) {
      const a = items[i];
      const b = items[i + 1];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz);
      if (len < 0.01) continue;
      segs.push({
        cx: (a.x + b.x) / 2,
        cz: (a.z + b.z) / 2,
        len,
        angle: -Math.atan2(dz, dx),
      });
    }
    return segs;
  }, [items]);

  return (
    <group position={[0, 0.008, 0]}>
      {segments.map((s, idx) => (
        <mesh key={idx} position={[s.cx, 0, s.cz]} rotation={[0, s.angle, 0]}>
          <boxGeometry args={[s.len, 0.008, 0.06]} />
          <meshStandardMaterial
            color="#d4af37"
            transparent
            opacity={0.38}
            roughness={0.4}
            metalness={0.65}
          />
        </mesh>
      ))}
    </group>
  );
}

/**
 * Pure 3D pulsing target pad at an open end of the serpentine chain (zero HTML).
 */
function EndDropMarker3D({
  position,
  side,
  pipValue,
  locale,
  badgeScale = 1,
  onClick,
}: {
  position: [number, number, number];
  side: DominoSide;
  pipValue: number | null;
  locale: 'id' | 'en';
  badgeScale?: number;
  onClick: () => void;
}) {
  const [hovered, setHovered] = useState(false);
  const pulseRef = useRef<THREE.Mesh | null>(null);
  const matRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const badgeRef = useRef<THREE.Group | null>(null);

  const color = side === 'left' ? '#22d3ee' : '#f59e0b';
  const label =
    side === 'left'
      ? locale === 'id'
        ? `◀ KIRI${pipValue !== null ? ` [${pipValue}]` : ''}`
        : `◀ LEFT${pipValue !== null ? ` [${pipValue}]` : ''}`
      : locale === 'id'
        ? `${pipValue !== null ? `[${pipValue}] ` : ''}KANAN ▶`
        : `${pipValue !== null ? `[${pipValue}] ` : ''}RIGHT ▶`;

  const badgeTex = useMemo(
    () =>
      makeTextLabelTexture({
        text: label,
        width: 320,
        height: 96,
        background: side === 'left' ? '#082f3a' : '#3a2408',
        textColor: side === 'left' ? '#67e8f9' : '#fde68a',
        borderColor: color,
        borderWidth: 6,
        borderRadius: 48,
        fontSize: 38,
        fontWeight: 900,
        paddingX: 20,
        cacheKey: `end-pad:${side}:${pipValue ?? 'open'}:${locale}`,
      }),
    [label, side, pipValue, color, locale],
  );

  useEffect(() => {
    if (hovered && typeof document !== 'undefined') {
      document.body.style.cursor = 'pointer';
    }
    return () => {
      if (hovered && typeof document !== 'undefined') {
        document.body.style.cursor = 'auto';
      }
    };
  }, [hovered]);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    const p = 0.5 + 0.5 * Math.sin(t * 5.2);
    if (pulseRef.current) {
      const s = (hovered ? 1.15 : 1) + p * 0.14;
      pulseRef.current.scale.set(s, s, 1);
    }
    if (matRef.current) {
      matRef.current.opacity = hovered ? 0.96 : 0.48 + p * 0.4;
    }
    if (badgeRef.current) {
      badgeRef.current.position.y = 0.48 + p * 0.08 + (hovered ? 0.08 : 0);
    }
  });

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    onClick();
  };

  return (
    <group position={position}>
      {/* Glowing landing ring */}
      <mesh ref={pulseRef} position={[0, 0.028, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.4, 0.62, 32]} />
        <meshBasicMaterial
          ref={matRef}
          color={color}
          transparent
          opacity={0.85}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Clickable glowing puck */}
      <mesh
        position={[0, 0.075, 0]}
        onClick={handleClick}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHovered(true);
        }}
        onPointerOut={(e) => {
          e.stopPropagation();
          setHovered(false);
        }}
      >
        <cylinderGeometry args={[0.44, 0.46, 0.12, 24]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={hovered ? 1.6 : 0.95}
          transparent
          opacity={hovered ? 0.94 : 0.78}
          roughness={0.22}
          metalness={0.25}
        />
      </mesh>

      {/* Diegetic 3D tilted badge (zero HTML) */}
      <group ref={badgeRef} scale={[badgeScale, badgeScale, badgeScale]}>
        <mesh
          rotation={[-0.64, 0, 0]}
          onClick={handleClick}
          onPointerOver={(e) => {
            e.stopPropagation();
            setHovered(true);
          }}
          onPointerOut={(e) => {
            e.stopPropagation();
            setHovered(false);
          }}
        >
          <planeGeometry args={[1.28, 0.38]} />
          <meshStandardMaterial
            map={badgeTex ?? undefined}
            color="#ffffff"
            emissive={color}
            emissiveIntensity={hovered ? 0.65 : 0.35}
            transparent
            roughness={0.3}
            side={THREE.DoubleSide}
          />
        </mesh>
      </group>
    </group>
  );
}

/**
 * Standing upright ivory domino rack for each opponent bust, positioned cleanly above their
 * diegetic brass nameplate so neither clips nor occludes the other.
 */
function OpponentDominoRack3D({
  position,
  rotationY,
  scale,
  handCount,
  lowAlert,
}: {
  position: [number, number, number];
  rotationY: number;
  scale: number;
  handCount: number;
  lowAlert: boolean;
}) {
  const backTex = useMemo(() => getUprightDominoBackTexture(), []);
  const visible = Math.min(10, Math.max(0, handCount));
  if (visible === 0) return null;

  const rackW = Math.max(1.18, visible * 0.23 + 0.26);

  return (
    <group position={position} rotation={[0, rotationY, 0]} scale={scale}>
      {/* Grounded sculpted stand legs keeping tiles elevated above the front DiegeticPlaque3D */}
      {[-rackW * 0.36, rackW * 0.36].map((lx) => (
        <mesh key={lx} position={[lx, 0.17, 0.58]} castShadow receiveShadow>
          <boxGeometry args={[0.1, 0.34, 0.14]} />
          <meshStandardMaterial color="#2c190e" roughness={0.5} metalness={0.12} />
        </mesh>
      ))}
      {/* Compact wooden tile rack lip */}
      <mesh position={[0, 0.34, 0.58]} castShadow receiveShadow>
        <boxGeometry args={[rackW, 0.08, 0.18]} />
        <meshStandardMaterial
          color={lowAlert ? '#7c2d12' : '#3b2113'}
          roughness={0.46}
          metalness={0.14}
        />
      </mesh>
      {/* Upright fanned ivory domino tiles */}
      <group position={[0, 0.55, 0.58]}>
        {Array.from({ length: visible }).map((_, idx) => {
          const norm = visible === 1 ? 0 : idx / (visible - 1) - 0.5;
          const x = norm * Math.min(1.58, visible * 0.21);
          const archZ = Math.cos(norm * 1.4) * 0.045;
          return (
            <mesh
              key={idx}
              position={[x, 0, archZ]}
              rotation={[-0.14, 0, -norm * 0.1]}
              castShadow
              receiveShadow
            >
              <boxGeometry args={[0.19, 0.38, 0.08]} />
              <meshStandardMaterial
                map={backTex ?? undefined}
                color={lowAlert ? '#fde68a' : '#f3e9d4'}
                roughness={0.34}
                metalness={0.08}
              />
            </mesh>
          );
        })}
      </group>
    </group>
  );
}

function LowTileWarningGlow({
  position,
  rotationY,
  scale,
}: {
  position: [number, number, number];
  rotationY: number;
  scale: number;
}) {
  const ringRef = useRef<THREE.Mesh | null>(null);
  const matRef = useRef<THREE.MeshBasicMaterial | null>(null);

  useFrame(({ clock }) => {
    const p = 0.5 + 0.5 * Math.sin(clock.getElapsedTime() * 5.6);
    if (ringRef.current) {
      const s = 1 + p * 0.18;
      ringRef.current.scale.set(s, s, 1);
    }
    if (matRef.current) {
      matRef.current.opacity = 0.36 + p * 0.44;
    }
  });

  return (
    <group position={position} rotation={[0, rotationY, 0]} scale={scale}>
      <mesh ref={ringRef} position={[0, 0.025, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.78, 0.98, 36]} />
        <meshBasicMaterial ref={matRef} color="#f59e0b" transparent opacity={0.7} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

/**
 * Clickable physical 3D boneyard stack on the left wooden rim with a diegetic plaque.
 */
function BoneyardStack3D({
  count,
  canDraw,
  locale,
  onDrawTile,
}: {
  count: number;
  canDraw: boolean;
  locale: 'id' | 'en';
  onDrawTile?: () => void;
}) {
  const backTex = useMemo(() => getDominoBackTexture(), []);
  const [hovered, setHovered] = useState(false);
  const ringRef = useRef<THREE.Mesh | null>(null);
  const ringMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const topLiftRef = useRef<THREE.Group | null>(null);

  const interactive = canDraw && count > 0 && Boolean(onDrawTile);

  useEffect(() => {
    if (hovered && interactive && typeof document !== 'undefined') {
      document.body.style.cursor = 'pointer';
    }
    return () => {
      if (hovered && typeof document !== 'undefined') {
        document.body.style.cursor = 'auto';
      }
    };
  }, [hovered, interactive]);

  useFrame(({ clock }, delta) => {
    const t = clock.getElapsedTime();
    if (ringRef.current && ringMatRef.current) {
      const p = 0.5 + 0.5 * Math.sin(t * 4.6);
      const s = (hovered ? 1.1 : 1) + p * 0.1;
      ringRef.current.scale.set(s, s, 1);
      ringMatRef.current.opacity = hovered ? 0.94 : 0.45 + p * 0.4;
    }
    if (topLiftRef.current) {
      const targetY = interactive && hovered ? 0.08 : 0;
      const alpha = 1 - Math.exp(-16 * Math.min(delta, 0.05));
      topLiftRef.current.position.y += (targetY - topLiftRef.current.position.y) * alpha;
    }
  });

  const layers = Math.min(10, Math.max(0, count));

  return (
    <group position={[-3.48, 0, 1.56]} rotation={[0, 0.28, 0]}>
      {/* Recessed brass felt tray mat beneath the boneyard */}
      <mesh position={[0, 0.015, 0]} receiveShadow>
        <boxGeometry args={[1.64, 0.03, 1.06]} />
        <meshStandardMaterial
          color="#26160d"
          roughness={0.55}
          metalness={0.14}
        />
      </mesh>
      <mesh position={[0, 0.032, 0]} receiveShadow>
        <boxGeometry args={[1.52, 0.01, 0.94]} />
        <meshStandardMaterial
          color="#0e2c24"
          roughness={0.86}
          metalness={0.05}
        />
      </mesh>

      {/* Glowing pulsing ring when drawing from the boneyard is required */}
      {interactive && (
        <mesh ref={ringRef} position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.84, 1.02, 36]} />
          <meshBasicMaterial
            ref={ringMatRef}
            color="#34d399"
            transparent
            opacity={0.78}
            side={THREE.DoubleSide}
          />
        </mesh>
      )}

      {/* Clickable stacked face-down ivory domino tiles */}
      <group
        ref={topLiftRef}
        onClick={(e) => {
          if (!interactive) return;
          e.stopPropagation();
          onDrawTile?.();
        }}
        onPointerOver={(e) => {
          if (!interactive) return;
          e.stopPropagation();
          setHovered(true);
        }}
        onPointerOut={(e) => {
          e.stopPropagation();
          setHovered(false);
        }}
      >
        {Array.from({ length: layers }).map((_, idx) => {
          const col = idx % 2;
          const level = Math.floor(idx / 4);
          const row = Math.floor((idx % 4) / 2);
          const x = col * 0.7 - 0.35;
          const z = row * 0.39 - 0.195;
          const y = 0.04 + 0.07 + level * 0.148;
          const isTopLayer = idx >= layers - 2;
          return (
            <mesh key={idx} position={[x, y, z]} castShadow receiveShadow>
              <boxGeometry args={[0.64, 0.14, 0.33]} />
              <meshStandardMaterial
                map={backTex ?? undefined}
                color={interactive && isTopLayer ? '#fef3c7' : '#efe4cd'}
                emissive={interactive && isTopLayer ? '#34d399' : '#000000'}
                emissiveIntensity={interactive && isTopLayer ? (hovered ? 0.42 : 0.2) : 0}
                roughness={0.36}
                metalness={0.08}
              />
            </mesh>
          );
        })}
      </group>

      {/* Tiny grounded diegetic walnut-and-brass count plaque right beside the stack */}
      <DiegeticPlaque3D
        position={[0, 0, 0.76]}
        width={1.32}
        height={0.4}
        title={locale === 'id' ? 'SISA BATU' : 'BONEYARD'}
        subtitle={
          count > 0
            ? canDraw
              ? locale === 'id'
                ? `${count} · KLIK`
                : `${count} · CLICK`
              : `${count}`
            : locale === 'id'
              ? 'KOSONG'
              : 'EMPTY'
        }
        statusPill={interactive ? (locale === 'id' ? 'AMBIL' : 'DRAW') : undefined}
        accentColor="#34d399"
        active={interactive}
        tiltX={-0.56}
      />
    </group>
  );
}

/**
 * Individual standing ivory double-six tile resting inside the carved walnut rack.
 */
function RackTileMesh3D({
  tile,
  x,
  tileScale,
  visualState,
  isDualEnd,
  interactive,
  isShaking,
  onClick,
}: {
  tile: DominoTile;
  x: number;
  tileScale: number;
  visualState: RackTileVisualState;
  isDualEnd: boolean;
  interactive: boolean;
  isShaking: boolean;
  onClick: () => void;
}) {
  const [hovered, setHovered] = useState(false);
  const hoveredRef = useRef(false);
  const animRef = useRef<THREE.Group | null>(null);
  const shakeAgeRef = useRef(1);
  const prevShakeRef = useRef(false);

  const faceTex = useMemo(
    () => getUprightDominoFaceTexture(tile.a, tile.b, visualState),
    [tile.a, tile.b, visualState],
  );
  const backTex = useMemo(() => getUprightDominoBackTexture(), []);

  useEffect(() => {
    hoveredRef.current = hovered;
    if (hovered && interactive && typeof document !== 'undefined') {
      document.body.style.cursor = 'pointer';
    }
    return () => {
      if (hovered && typeof document !== 'undefined') {
        document.body.style.cursor = 'auto';
      }
    };
  }, [hovered, interactive]);

  useEffect(() => {
    if (isShaking && !prevShakeRef.current) {
      shakeAgeRef.current = 0;
    }
    prevShakeRef.current = isShaking;
  }, [isShaking]);

  const w = RACK_TILE_W * tileScale;
  const h = RACK_TILE_H * tileScale;
  const d = RACK_TILE_D * tileScale;
  const baseRestY = 0.085 + (Math.cos(Math.abs(RACK_TILT)) * h) / 2;

  const isSelected = visualState === 'selected';
  const isPlayable = visualState === 'playable' || visualState === 'opening' || isSelected;
  const isDimmed = visualState === 'dimmed';

  const currentYRef = useRef(baseRestY);
  const currentZRef = useRef(0);
  const currentRotXRef = useRef(RACK_TILT);

  useFrame((_, delta) => {
    if (!animRef.current) return;
    const dt = Math.min(delta, 0.05);
    const alpha = 1 - Math.exp(-16 * dt);

    const goalY = isSelected
      ? baseRestY + 0.42
      : hoveredRef.current && isPlayable
        ? baseRestY + 0.16
        : baseRestY;
    const goalZ = isSelected
      ? 0.18
      : hoveredRef.current && isPlayable
        ? 0.09
        : 0;
    const goalRotX = isSelected
      ? RACK_TILT - 0.1
      : hoveredRef.current && isPlayable
        ? RACK_TILT - 0.05
        : RACK_TILT;

    currentYRef.current += (goalY - currentYRef.current) * alpha;
    currentZRef.current += (goalZ - currentZRef.current) * alpha;
    currentRotXRef.current += (goalRotX - currentRotXRef.current) * alpha;

    let shakeX = 0;
    if (shakeAgeRef.current < 1) {
      shakeAgeRef.current = Math.min(1, shakeAgeRef.current + dt * 3.8);
      shakeX = Math.sin(shakeAgeRef.current * Math.PI * 5) * (1 - shakeAgeRef.current) * 0.08;
    }

    animRef.current.position.set(shakeX, currentYRef.current, currentZRef.current);
    animRef.current.rotation.set(currentRotXRef.current, 0, 0);
  });

  const rimColor = isSelected
    ? '#fbbf24'
    : visualState === 'opening'
      ? '#f59e0b'
      : visualState === 'playable'
        ? hovered
          ? '#6ee7b7'
          : '#34d399'
        : isDimmed
          ? '#a89f8d'
          : '#e5d7bd';

  const emissiveColor = isSelected
    ? '#fbbf24'
    : visualState === 'opening'
      ? '#f59e0b'
      : visualState === 'playable'
        ? '#34d399'
        : '#000000';

  const emissiveIntensity = isSelected
    ? 0.55
    : visualState === 'opening'
      ? hovered
        ? 0.48
        : 0.3
      : visualState === 'playable'
        ? hovered
          ? 0.42
          : 0.16
        : 0;

  return (
    <group position={[x, 0, 0]}>
      {/* Animated upright tile group (never bind JSX position/rotation on animated ref) */}
      <group
        ref={animRef}
        onClick={(e) => {
          e.stopPropagation();
          onClick();
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHovered(true);
        }}
        onPointerOut={(e) => {
          e.stopPropagation();
          setHovered(false);
        }}
      >
        {/* Warm golden halo behind selected or hovered playable tile */}
        {(isSelected || (hovered && isPlayable)) && (
          <mesh position={[0, 0, -d * 0.48]}>
            <planeGeometry args={[w + 0.12, h + 0.12]} />
            <meshBasicMaterial
              color={isSelected ? '#fbbf24' : '#34d399'}
              transparent
              opacity={isSelected ? 0.48 : 0.28}
              side={THREE.DoubleSide}
            />
          </mesh>
        )}

        {/* Solid ivory domino body */}
        <mesh castShadow receiveShadow>
          <boxGeometry args={[w, h, d]} />
          <meshStandardMaterial
            color={rimColor}
            emissive={emissiveColor}
            emissiveIntensity={emissiveIntensity}
            roughness={isDimmed ? 0.56 : 0.3}
            metalness={0.08}
          />
        </mesh>

        {/* Crisp high-DPI portrait pip face facing squarely toward player's eyes */}
        <mesh position={[0, 0, d / 2 + 0.003]}>
          <planeGeometry args={[w - 0.014, h - 0.014]} />
          <meshStandardMaterial
            map={faceTex ?? undefined}
            color={isDimmed ? '#d2c9b8' : '#ffffff'}
            emissive={emissiveColor}
            emissiveIntensity={isSelected ? 0.2 : isPlayable && hovered ? 0.12 : 0}
            roughness={isDimmed ? 0.54 : 0.24}
            metalness={0.05}
          />
        </mesh>

        {/* Back face with decorative brass diamond emblem */}
        <mesh position={[0, 0, -d / 2 - 0.002]} rotation={[0, Math.PI, 0]}>
          <planeGeometry args={[w - 0.016, h - 0.016]} />
          <meshStandardMaterial
            map={backTex ?? undefined}
            color="#e8dcc4"
            roughness={0.48}
          />
        </mesh>

        {/* Subtle antique-gold top crest indicator when a tile fits BOTH open ends */}
        {isDualEnd && (
          <mesh position={[0, h / 2 + 0.016, 0]}>
            <boxGeometry args={[w * 0.62, 0.028, d * 0.92]} />
            <meshStandardMaterial
              color="#fbbf24"
              emissive="#f59e0b"
              emissiveIntensity={0.85}
              metalness={0.78}
              roughness={0.22}
            />
          </mesh>
        )}
      </group>
    </group>
  );
}

/**
 * Physical carved walnut domino rack resting along the front wooden rim directly in front
 * of the player's seated first-person POV.
 */
function PlayerDominoRack3D({
  hand,
  isMyTurn,
  mustPlayOpeningTileId,
  selectedTileId,
  legalSideMap,
  shakeTileId,
  onTileClick,
}: {
  hand: readonly DominoTile[];
  isMyTurn: boolean;
  mustPlayOpeningTileId: string | null;
  selectedTileId: string | null;
  legalSideMap: Map<string, DominoSide[]>;
  shakeTileId: string | null;
  onTileClick: (tile: DominoTile) => void;
}) {
  const count = hand.length;
  const maxSpan = 4.55;
  const step = count <= 1 ? 0 : Math.min(0.55, maxSpan / count);
  const tileScale = count > 8 ? Math.max(0.68, (step - 0.04) / RACK_TILE_W) : 1;
  const innerSpan = count <= 1 ? RACK_TILE_W : (count - 1) * step + RACK_TILE_W * tileScale;
  const rackWidth = Math.max(2.9, innerSpan + 0.62);

  const ledMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  useFrame(({ clock }) => {
    if (!ledMatRef.current) return;
    if (isMyTurn) {
      const p = 0.5 + 0.5 * Math.sin(clock.getElapsedTime() * 3.8);
      ledMatRef.current.emissiveIntensity = 0.75 + p * 0.65;
    } else {
      ledMatRef.current.emissiveIntensity = 0;
    }
  });

  return (
    <group position={[0, 0, 2.48]}>
      {/* Grounded sculpted dark walnut rack plinth */}
      <mesh position={[0, 0.045, 0.02]} castShadow receiveShadow>
        <boxGeometry args={[rackWidth, 0.09, 0.58]} />
        <meshStandardMaterial color="#382012" roughness={0.44} metalness={0.1} />
      </mesh>

      {/* Beveled front retaining rail lip cradling the upright ivory tiles */}
      <mesh position={[0, 0.115, 0.25]} castShadow receiveShadow>
        <boxGeometry args={[rackWidth, 0.11, 0.095]} />
        <meshStandardMaterial color="#4a2b18" roughness={0.38} metalness={0.1} />
      </mesh>

      {/* Rear angled walnut backrest support */}
      <mesh position={[0, 0.22, -0.22]} rotation={[RACK_TILT, 0, 0]} castShadow receiveShadow>
        <boxGeometry args={[rackWidth - 0.08, 0.34, 0.065]} />
        <meshStandardMaterial color="#2f1a0f" roughness={0.48} metalness={0.08} />
      </mesh>

      {/* Brushed antique brass front trim bar */}
      <mesh position={[0, 0.095, 0.302]}>
        <boxGeometry args={[rackWidth - 0.16, 0.026, 0.02]} />
        <meshStandardMaterial
          color={isMyTurn ? '#f0cf79' : '#c9a24b'}
          metalness={0.82}
          roughness={0.24}
        />
      </mesh>

      {/* Active-turn subtle emerald/gold LED accent strip */}
      <mesh position={[0, 0.024, 0.31]}>
        <boxGeometry args={[rackWidth * 0.72, 0.022, 0.016]} />
        <meshStandardMaterial
          ref={ledMatRef}
          color={isMyTurn ? '#34d399' : '#26160d'}
          emissive={isMyTurn ? '#34d399' : '#000000'}
          emissiveIntensity={isMyTurn ? 1.0 : 0}
          roughness={0.3}
        />
      </mesh>

      {/* Carved brass end-cap finials on left & right of rack */}
      {[-rackWidth / 2, rackWidth / 2].map((ex) => (
        <group key={ex} position={[ex, 0.085, 0.02]}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[0.09, 0.17, 0.61]} />
            <meshStandardMaterial color="#c9a24b" metalness={0.8} roughness={0.26} />
          </mesh>
        </group>
      ))}

      {/* Upright ivory domino tiles seated squarely in the walnut groove */}
      {hand.map((tile, idx) => {
        const sides = legalSideMap.get(tile.id) ?? [];
        const playable = isMyTurn && sides.length > 0;
        const isSelected = selectedTileId === tile.id;
        const isOpening = isMyTurn && tile.id === mustPlayOpeningTileId;
        const isDualEnd = isMyTurn && sides.length === 2;
        const visualState: RackTileVisualState = isSelected
          ? 'selected'
          : isOpening
            ? 'opening'
            : playable
              ? 'playable'
              : isMyTurn
                ? 'dimmed'
                : 'idle';
        const x = count === 1 ? 0 : (idx - (count - 1) / 2) * step;

        return (
          <RackTileMesh3D
            key={tile.id}
            tile={tile}
            x={x}
            tileScale={tileScale}
            visualState={visualState}
            isDualEnd={isDualEnd}
            interactive={playable}
            isShaking={shakeTileId === tile.id}
            onClick={() => onTileClick(tile)}
          />
        );
      })}
    </group>
  );
}

function CenterMedallion3D({
  isEmpty,
  locale,
}: {
  isEmpty: boolean;
  locale: 'id' | 'en';
}) {
  const medallionTex = useMemo(
    () =>
      makeTextLabelTexture({
        text: 'DOMINO GAPLE',
        subtext: isEmpty
          ? locale === 'id'
            ? 'Balak tertinggi membuka'
            : 'Highest double opens'
          : locale === 'id'
            ? 'Arenaverse Meja Kayu'
            : 'Arenaverse Mahogany Table',
        width: 512,
        height: 168,
        background: 'rgba(10, 34, 28, 0.0)',
        textColor: 'rgba(248, 224, 152, 0.38)',
        subtextColor: 'rgba(226, 232, 240, 0.28)',
        borderColor: 'rgba(212, 175, 55, 0.24)',
        borderWidth: 3,
        borderRadius: 32,
        fontSize: 44,
        subtextFontSize: 22,
        cacheKey: `domino-medallion:${isEmpty ? 'empty' : 'active'}:${locale}`,
      }),
    [isEmpty, locale],
  );

  return (
    <group position={[0, 0.006, -0.35]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} scale={[1.38, 0.8, 1]}>
        <ringGeometry args={[1.9, 1.96, 64]} />
        <meshStandardMaterial
          color="#d4af37"
          transparent
          opacity={0.28}
          roughness={0.38}
          metalness={0.62}
        />
      </mesh>
      {isEmpty && medallionTex && (
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[4.1, 1.35]} />
          <meshStandardMaterial map={medallionTex} transparent roughness={0.8} depthWrite={false} />
        </mesh>
      )}
    </group>
  );
}

/**
 * 100% Pure First-Person 3D Mahogany Domino Tabletop inside the warm Board Game Café lounge.
 * Zero `<Html>` bubbles or 2D HTML tile docks.
 */
export function DominoGapleScene3D({
  view,
  locale,
  isSpectator = false,
  isMyTurn = false,
  canDraw = false,
  canPass = false,
  selectedTileId,
  selectableSides,
  legalSideMap,
  shakeTileId = null,
  recenterKey,
  onTileClick,
  onPlaySide,
  onDrawTile,
  onPass,
  onClearSelection,
  onWebGLContextLost,
}: DominoGapleScene3DProps): React.ReactElement {
  const assignedSeats = useMemo(
    () => assignSeats(view.players, isSpectator ? null : view.myPlayerId),
    [view.players, isSpectator, view.myPlayerId],
  );

  const layout = useMemo(() => computeSerpentineChainLayout(view.chain), [view.chain]);
  const effectiveLegalMap = useMemo(
    () => legalSideMap ?? new Map<string, DominoSide[]>(),
    [legalSideMap],
  );
  const canShowLeft = Boolean(selectedTileId) && selectableSides.includes('left');
  const canShowRight = Boolean(selectedTileId) && selectableSides.includes('right');
  const showDualButtons = isMyTurn && canShowLeft && canShowRight && view.chain.length > 0;
  const markerBadgeScale = Math.min(1.4, Math.max(1, 0.92 / Math.max(0.4, layout.scale)));

  return (
    <TabletopCanvas
      showCafeRoom={true}
      recenterKey={recenterKey}
      cameraPosition={[0, 4.9, 6.25]}
      cameraTarget={[0, 0.35, -0.35]}
      fov={44}
      backgroundColor="#120b08"
      fogNear={15}
      fogFar={36}
      minPolarAngle={0.32}
      maxPolarAngle={1.16}
      minAzimuthAngle={-0.78}
      maxAzimuthAngle={0.78}
      minDistance={4.0}
      maxDistance={12.5}
      height="100%"
      minHeight={420}
      onPointerMissed={onClearSelection}
      onWebGLContextLost={onWebGLContextLost}
    >
      <TabletopSurface
        width={TABLE_WIDTH}
        depth={TABLE_DEPTH}
        feltColor="#12332c"
        feltBorderColor="#0b211c"
        rimColor="#4a2c1a"
        brassColor="#d4af37"
        thickness={0.46}
        railWidth={0.56}
        railHeight={0.22}
        y={0}
      >
        <CenterMedallion3D isEmpty={view.chain.length === 0} locale={locale} />

        {/* Seated 3D opponent avatars with diegetic brass nameplates & standing ivory racks */}
        {assignedSeats.map(({ player, seat }) => {
          const isTurn = player.playerId === view.currentTurnPlayerId && view.phase === 'playing';
          const lowAlert = player.handCount > 0 && player.handCount <= 2;
          const teamTag = player.team ? `T${player.team} · ` : '';

          return (
            <React.Fragment key={player.playerId}>
              {lowAlert && (
                <LowTileWarningGlow
                  position={seat.position}
                  rotationY={seat.rotationY}
                  scale={seat.scale}
                />
              )}

              <SeatedAvatar3D
                position={seat.position}
                rotationY={seat.rotationY}
                scale={seat.scale}
                nickname={player.nickname}
                avatarConfig={player.avatarConfig}
                isActiveTurn={isTurn}
                isBot={player.isBot}
                cardCount={0}
                diegetic={true}
                accentColor={
                  lowAlert
                    ? '#f59e0b'
                    : isTurn
                      ? '#fbbf24'
                      : player.team === 'A'
                        ? '#22d3ee'
                        : player.team === 'B'
                          ? '#fb7185'
                          : undefined
                }
                statusPill={player.hasPassed ? 'PASS' : undefined}
                badge={`${teamTag}${player.handCount}`}
              />

              <OpponentDominoRack3D
                position={seat.position}
                rotationY={seat.rotationY}
                scale={seat.scale}
                handCount={player.handCount}
                lowAlert={lowAlert}
              />
            </React.Fragment>
          );
        })}

        {/* Auto-scaled serpentine curved ivory domino chain */}
        <group position={[0, 0, -0.35]} scale={[layout.scale, layout.scale, layout.scale]}>
          {layout.items.length > 1 && <ChainConnectorTrack items={layout.items} />}
          {layout.items.map((item) => (
            <DominoTileMesh3D
              key={item.tile.id}
              item={item}
              isLastPlayed={item.tile.id === view.lastPlayedTileId}
            />
          ))}

          {/* Pulsing pure-3D LEFT / RIGHT target pads at open ends of the chain */}
          {canShowLeft && view.chain.length > 0 && (
            <EndDropMarker3D
              position={[layout.leftMarker.x, 0, layout.leftMarker.z]}
              side="left"
              pipValue={view.leftEnd}
              locale={locale}
              badgeScale={markerBadgeScale}
              onClick={() => onPlaySide('left')}
            />
          )}
          {canShowRight && view.chain.length > 0 && (
            <EndDropMarker3D
              position={[layout.rightMarker.x, 0, layout.rightMarker.z]}
              side="right"
              pipValue={view.rightEnd}
              locale={locale}
              badgeScale={markerBadgeScale}
              onClick={() => onPlaySide('right')}
            />
          )}
          {canShowRight && view.chain.length === 0 && (
            <EndDropMarker3D
              position={[0, 0, 0]}
              side="right"
              pipValue={null}
              locale={locale}
              badgeScale={markerBadgeScale}
              onClick={() => onPlaySide('right')}
            />
          )}
        </group>

        {/* Left rim: Clickable 3D Boneyard Stack + DiegeticPlaque3D */}
        {(view.boneyardCount > 0 || canDraw) && (
          <BoneyardStack3D
            count={view.boneyardCount}
            canDraw={!isSpectator && canDraw}
            locale={locale}
            onDrawTile={isSpectator ? undefined : onDrawTile}
          />
        )}

        {/* Dual-end quick diegetic buttons resting cleanly in front of the player's rack */}
        {showDualButtons && (
          <>
            <DiegeticButton3D
              position={[-1.35, 0, 1.48]}
              rotation={[0, 0.12, 0]}
              width={1.26}
              depth={0.48}
              height={0.14}
              label={locale === 'id' ? '◀ KIRI' : '◀ LEFT'}
              sublabel={view.leftEnd !== null ? `[${view.leftEnd}]` : undefined}
              variant="teal"
              active={true}
              onClick={() => onPlaySide('left')}
            />
            <DiegeticButton3D
              position={[1.35, 0, 1.48]}
              rotation={[0, -0.12, 0]}
              width={1.26}
              depth={0.48}
              height={0.14}
              label={locale === 'id' ? 'KANAN ▶' : 'RIGHT ▶'}
              sublabel={view.rightEnd !== null ? `[${view.rightEnd}]` : undefined}
              variant="gold"
              active={true}
              onClick={() => onPlaySide('right')}
            />
          </>
        )}

        {/* Right front rim: Physical coral brass PASS button */}
        {!isSpectator && (
          <DiegeticButton3D
            position={[3.28, 0, 2.02]}
            rotation={[0, -0.26, 0]}
            width={1.36}
            depth={0.6}
            height={0.16}
            label={locale === 'id' ? 'LEWATI' : 'PASS'}
            sublabel={canPass ? (locale === 'id' ? 'TAK ADA' : 'NO PLAYS') : undefined}
            variant="coral"
            disabled={!canPass}
            active={canPass}
            onClick={canPass ? onPass : undefined}
          />
        )}

        {/* Standing carved walnut domino rack with player's upright ivory double-six tiles */}
        {!isSpectator && (
          <PlayerDominoRack3D
            hand={view.myHand}
            isMyTurn={isMyTurn}
            mustPlayOpeningTileId={view.mustPlayOpeningTileId}
            selectedTileId={selectedTileId}
            legalSideMap={effectiveLegalMap}
            shakeTileId={shakeTileId}
            onTileClick={(tile) => onTileClick?.(tile)}
          />
        )}
      </TabletopSurface>
    </TabletopCanvas>
  );
}
