'use client';

import React, { useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import {
  makeTextLabelTexture,
  SeatedAvatar3D,
  TabletopCanvas,
  TabletopSurface,
} from '@arenaverse/tabletop-3d';
import type { DominoGaplePlayerView, DominoPublicPlayer, DominoSide, PlacedTile } from './core';

export interface DominoGapleScene3DProps {
  view: DominoGaplePlayerView;
  locale: 'id' | 'en';
  isSpectator?: boolean;
  selectedTileId: string | null;
  selectableSides: DominoSide[];
  onPlaySide: (side: DominoSide) => void;
  onWebGLContextLost?: () => void;
}

const TABLE_WIDTH = 12.6;
const TABLE_DEPTH = 8.4;

const TILE_L = 1.12;
const TILE_W = 0.56;
const TILE_H = 0.16;
const TILE_GAP = 0.055;
const ROW_PITCH = 1.42;
const MAX_ROW_SPAN = 7.4;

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
let cachedTileBack: THREE.CanvasTexture | null = null;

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
  halfW: number,
  height: number,
  isDouble: boolean,
): void {
  const coords = PIP_COORDS[value] ?? [];
  const useCoral = value === 6 || isDouble;
  const pipColor = useCoral ? '#dc2626' : '#18181b';
  const rimHighlight = useCoral ? 'rgba(254, 202, 202, 0.45)' : 'rgba(255, 255, 255, 0.35)';
  const radius = value === 1 ? 26 : value === 6 ? 18 : 20;
  const padX = 28;
  const padY = 26;
  const innerW = halfW - padX * 2;
  const innerH = height - padY * 2;

  for (const [nx, ny] of coords) {
    const cx = offsetX + padX + nx * innerW;
    const cy = padY + ny * innerH;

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
    ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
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
  drawHalfPips(ctx, left, 0, width / 2, height, isDouble);
  drawHalfPips(ctx, right, width / 2, width / 2, height, isDouble);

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
      scale: 1,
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
        // Wrap smoothly to next serpentine row, aligning right under previous tile's outer end
        row += 1;
        cursorZ += ROW_PITCH;
        const anchorCenterX = raw[i - 1].x;
        dir = (dir * -1) as 1 | -1;
        // Start slightly inward so the bent row reads cleanly under the previous end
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

  // Compute bounding box including space for left & right end drop markers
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
  const spanW = Math.max(0.1, maxX - minX + 1.8);
  const spanD = Math.max(0.1, maxZ - minZ + 0.9);
  const scale = Math.min(1.02, 8.2 / spanW, 4.35 / spanD);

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

const SEAT_WEST: SeatPose = { position: [-5.55, 0, -0.1], rotationY: Math.PI / 2, scale: 0.9 };
const SEAT_NORTH: SeatPose = { position: [0, 0, -3.55], rotationY: 0, scale: 0.92 };
const SEAT_EAST: SeatPose = { position: [5.55, 0, -0.1], rotationY: -Math.PI / 2, scale: 0.9 };
const SEAT_SOUTH: SeatPose = { position: [0, 0, 3.55], rotationY: Math.PI, scale: 0.88 };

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

        {/* Underside back texture (just in case camera peeks low) */}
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

function EndDropMarker3D({
  position,
  side,
  pipValue,
  locale,
  onClick,
}: {
  position: [number, number, number];
  side: DominoSide;
  pipValue: number | null;
  locale: 'id' | 'en';
  onClick: () => void;
}) {
  const [hovered, setHovered] = useState(false);
  const pulseRef = useRef<THREE.Mesh | null>(null);
  const matRef = useRef<THREE.MeshBasicMaterial | null>(null);

  const color = side === 'left' ? '#22d3ee' : '#f59e0b';
  const label =
    side === 'left'
      ? locale === 'id'
        ? `← KIRI${pipValue !== null ? ` [${pipValue}]` : ''}`
        : `← LEFT${pipValue !== null ? ` [${pipValue}]` : ''}`
      : locale === 'id'
        ? `${pipValue !== null ? `[${pipValue}] ` : ''}KANAN →`
        : `${pipValue !== null ? `[${pipValue}] ` : ''}RIGHT →`;

  useFrame(({ clock }) => {
    const p = 0.5 + 0.5 * Math.sin(clock.getElapsedTime() * 5.2);
    if (pulseRef.current) {
      const s = (hovered ? 1.12 : 1) + p * 0.1;
      pulseRef.current.scale.set(s, s, 1);
    }
    if (matRef.current) {
      matRef.current.opacity = hovered ? 0.92 : 0.48 + p * 0.36;
    }
  });

  return (
    <group position={position}>
      {/* Glowing landing ring */}
      <mesh ref={pulseRef} position={[0, 0.028, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.38, 0.56, 28]} />
        <meshBasicMaterial ref={matRef} color={color} transparent opacity={0.8} side={THREE.DoubleSide} />
      </mesh>

      {/* Clickable translucent puck */}
      <mesh
        position={[0, 0.075, 0]}
        onClick={(e) => {
          e.stopPropagation();
          onClick();
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHovered(true);
          if (typeof document !== 'undefined') document.body.style.cursor = 'pointer';
        }}
        onPointerOut={() => {
          setHovered(false);
          if (typeof document !== 'undefined') document.body.style.cursor = 'auto';
        }}
      >
        <cylinderGeometry args={[0.42, 0.44, 0.11, 24]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={hovered ? 1.45 : 0.85}
          transparent
          opacity={hovered ? 0.92 : 0.72}
          roughness={0.22}
          metalness={0.25}
        />
      </mesh>

      {/* Crisp floating side label */}
      <Html center position={[0, 0.54, 0]} distanceFactor={13} zIndexRange={[18, 0]}>
        <button
          type="button"
          onClick={onClick}
          style={{
            border: `1.5px solid ${color}`,
            background: 'rgba(11, 16, 32, 0.92)',
            color,
            borderRadius: 999,
            padding: '4px 10px',
            fontSize: 10,
            fontWeight: 900,
            letterSpacing: '0.06em',
            whiteSpace: 'nowrap',
            cursor: 'pointer',
            boxShadow: `0 0 14px ${color}88, 0 4px 12px rgba(0,0,0,0.6)`,
            fontFamily: 'ui-sans-serif, system-ui, -apple-system, sans-serif',
          }}
        >
          {label}
        </button>
      </Html>
    </group>
  );
}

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
  const backTex = useMemo(() => getDominoBackTexture(), []);
  const visible = Math.min(10, Math.max(0, handCount));
  if (visible === 0) return null;

  return (
    <group position={position} rotation={[0, rotationY, 0]} scale={scale}>
      {/* Compact wooden tile rack lip */}
      <mesh position={[0, 0.06, 0.86]} castShadow receiveShadow>
        <boxGeometry args={[Math.max(1.2, visible * 0.25 + 0.3), 0.12, 0.22]} />
        <meshStandardMaterial
          color={lowAlert ? '#7c2d12' : '#3b2113'}
          roughness={0.48}
          metalness={0.14}
        />
      </mesh>
      {/* Upright fanned ivory domino tiles */}
      <group position={[0, 0.26, 0.88]}>
        {Array.from({ length: visible }).map((_, idx) => {
          const norm = visible === 1 ? 0 : idx / (visible - 1) - 0.5;
          const x = norm * Math.min(1.65, visible * 0.24);
          const archZ = Math.cos(norm * 1.4) * 0.06;
          return (
            <mesh
              key={idx}
              position={[x, 0, archZ]}
              rotation={[-0.18, 0, -norm * 0.12]}
              castShadow
              receiveShadow
            >
              <boxGeometry args={[0.21, 0.42, 0.085]} />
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

function BoneyardStack3D({ count, locale }: { count: number; locale: 'id' | 'en' }) {
  const backTex = useMemo(() => getDominoBackTexture(), []);
  if (count <= 0) return null;

  const layers = Math.min(7, count);
  return (
    <group position={[4.55, 0, -2.55]}>
      {Array.from({ length: layers }).map((_, idx) => {
        const col = idx % 2;
        const row = Math.floor(idx / 2);
        return (
          <mesh
            key={idx}
            position={[col * 0.68 - 0.34, 0.08 + Math.floor(row / 2) * 0.17, (row % 2) * 0.42 - 0.2]}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[0.62, 0.14, 0.32]} />
            <meshStandardMaterial map={backTex ?? undefined} color="#efe4cd" roughness={0.38} />
          </mesh>
        );
      })}
      <Html center position={[0, 0.72, 0]} distanceFactor={15} zIndexRange={[8, 0]}>
        <div
          style={{
            padding: '2px 8px',
            borderRadius: 999,
            background: 'rgba(11, 16, 32, 0.85)',
            border: '1px solid rgba(212, 175, 55, 0.5)',
            color: '#fde68a',
            fontSize: 10,
            fontWeight: 800,
            whiteSpace: 'nowrap',
            pointerEvents: 'none',
            fontFamily: 'ui-sans-serif, system-ui, -apple-system, sans-serif',
          }}
        >
          {locale === 'id' ? `Sisa: ${count}` : `Pool: ${count}`}
        </div>
      </Html>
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
    <group position={[0, 0.006, 0]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} scale={[1.45, 0.92, 1]}>
        <ringGeometry args={[2.1, 2.16, 64]} />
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
          <planeGeometry args={[4.4, 1.45]} />
          <meshStandardMaterial map={medallionTex} transparent roughness={0.8} depthWrite={false} />
        </mesh>
      )}
    </group>
  );
}

/**
 * Interactive 3D Mahogany Tabletop scene for Indonesian Domino Gaple.
 */
export function DominoGapleScene3D({
  view,
  locale,
  isSpectator = false,
  selectedTileId,
  selectableSides,
  onPlaySide,
  onWebGLContextLost,
}: DominoGapleScene3DProps): React.ReactElement {
  const assignedSeats = useMemo(
    () => assignSeats(view.players, isSpectator ? null : view.myPlayerId),
    [view.players, isSpectator, view.myPlayerId],
  );

  const layout = useMemo(() => computeSerpentineChainLayout(view.chain), [view.chain]);
  const canShowLeft = Boolean(selectedTileId) && selectableSides.includes('left');
  const canShowRight = Boolean(selectedTileId) && selectableSides.includes('right');

  return (
    <TabletopCanvas
      cameraPosition={[0, 9.4, 11.4]}
      cameraFov={42}
      target={[0, 0.06, -0.15]}
      backgroundColor="#0a1210"
      fogNear={22}
      fogFar={50}
      minPolarAngle={0.22}
      maxPolarAngle={Math.PI * 0.43}
      minDistance={6.8}
      maxDistance={23}
      height="100%"
      minHeight={290}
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

        {/* Boneyard stack when playing 2p or 3p */}
        <BoneyardStack3D count={view.boneyardCount} locale={locale} />

        {/* Seated 3D opponent avatars holding fanned ivory domino racks */}
        {assignedSeats.map(({ player, seat }) => {
          const isTurn = player.playerId === view.currentTurnPlayerId;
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
                accentColor={lowAlert ? '#f59e0b' : isTurn ? '#fbbf24' : player.team === 'A' ? '#22d3ee' : player.team === 'B' ? '#fb7185' : undefined}
                statusPill={player.hasPassed ? 'PASS' : undefined}
                badge={`${teamTag}${player.handCount}`}
                nameplateY={2.05}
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

        {/* Auto-scaled serpentine ivory domino chain */}
        <group scale={[layout.scale, layout.scale, layout.scale]}>
          {layout.items.length > 1 && <ChainConnectorTrack items={layout.items} />}
          {layout.items.map((item) => (
            <DominoTileMesh3D
              key={item.tile.id}
              item={item}
              isLastPlayed={item.tile.id === view.lastPlayedTileId}
            />
          ))}

          {/* Interactive LEFT / RIGHT glowing drop indicators */}
          {canShowLeft && view.chain.length > 0 && (
            <EndDropMarker3D
              position={[layout.leftMarker.x, 0, layout.leftMarker.z]}
              side="left"
              pipValue={view.leftEnd}
              locale={locale}
              onClick={() => onPlaySide('left')}
            />
          )}
          {canShowRight && view.chain.length > 0 && (
            <EndDropMarker3D
              position={[layout.rightMarker.x, 0, layout.rightMarker.z]}
              side="right"
              pipValue={view.rightEnd}
              locale={locale}
              onClick={() => onPlaySide('right')}
            />
          )}
          {canShowRight && view.chain.length === 0 && (
            <EndDropMarker3D
              position={[0, 0, 0]}
              side="right"
              pipValue={null}
              locale={locale}
              onClick={() => onPlaySide('right')}
            />
          )}
        </group>
      </TabletopSurface>
    </TabletopCanvas>
  );
}
