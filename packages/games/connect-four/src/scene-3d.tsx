'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import {
  DiegeticPlaque3D,
  SeatedAvatar3D,
  TabletopCanvas,
  TabletopSurface,
} from '@arenaverse/tabletop-3d';
import {
  getLowestEmptyRow,
  type ConnectFourAction,
  type ConnectFourPlayerView,
  type PieceColor,
} from './core';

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

const PIECE_RIM: Record<PieceColor, string> = {
  coral: '#E03356',
  amber: '#E59F00',
  cyan: '#009ED6',
};

const GOMOKU_STARS: ReadonlyArray<[number, number]> = [
  [3, 3],
  [3, 11],
  [7, 7],
  [11, 3],
  [11, 11],
];

/* -------------------------------------------------------------------------- */
/*                         Shared Geometry Dimensions                         */
/* -------------------------------------------------------------------------- */

// Connect 4 standing rack (local to rack group resting flush on table y = 0)
const C4_CELL_SPACING = 0.72;
const C4_HOLE_RADIUS = 0.29;
const C4_MARGIN_X = 0.32;
const C4_MARGIN_Y = 0.3;
const C4_PLATE_DEPTH = 0.075;
const C4_BEVEL_SIZE = 0.022;
const C4_BEVEL_THICKNESS = 0.02;
const C4_DISC_RADIUS = 0.278;
const C4_DISC_THICKNESS = 0.19;
const C4_CAVITY_HALF = 0.128;
const C4_RACK_BOTTOM_Y = 0.2;
const C4_RACK_Z = 0.0;
const C4_SCALE = 0.76;

// Gomoku wooden Goban (local to goban group resting flush on table y = 0)
const GM_CELL_SPACING = 0.44;
const GM_MARGIN = 0.48;
const GM_FEET_HEIGHT = 0.16;
const GM_SLAB_HEIGHT = 0.46;
const GM_TOP_Y = GM_FEET_HEIGHT + GM_SLAB_HEIGHT;
const GM_STONE_RADIUS = 0.196;
const GM_STONE_HEIGHT = 0.132;
const GM_GOBAN_Z = 0.42;
const GM_SCALE = 0.68;

// Shared walnut rim top surface (y=0, railHeight=0.2, bevelH=0.05)
const RIM_TOP_Y = 0.25;
const RIM_WIDTH = 0.62;
const C4_TABLE_WIDTH = 9.2;
const C4_TABLE_DEPTH = 5.6;
const C4_FRONT_RIM_Z = C4_TABLE_DEPTH / 2 + RIM_WIDTH / 2;
const GM_TABLE_WIDTH = 9.2;
const GM_TABLE_DEPTH = 6.8;
const GM_FRONT_RIM_Z = GM_TABLE_DEPTH / 2 + RIM_WIDTH / 2;

/* -------------------------------------------------------------------------- */
/*                      Cached Procedural Goban Texture                       */
/* -------------------------------------------------------------------------- */

const gobanTextureCache = new Map<string, THREE.CanvasTexture>();

function createGobanWoodTexture(rows: number, cols: number): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const key = `goban:${rows}x${cols}`;
  const cached = gobanTextureCache.get(key);
  if (cached) return cached;

  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const gridSpanX = (cols - 1) * GM_CELL_SPACING;
  const gridSpanZ = (rows - 1) * GM_CELL_SPACING;
  const boardW = gridSpanX + GM_MARGIN * 2;
  const boardD = gridSpanZ + GM_MARGIN * 2;

  // Base warm Japanese kaya/hinoki wood fill
  const baseGrad = ctx.createLinearGradient(0, 0, size, size);
  baseGrad.addColorStop(0, '#d2a66b');
  baseGrad.addColorStop(0.5, '#c99c62');
  baseGrad.addColorStop(1, '#bd8e52');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, size, size);

  // Subtle vertical wood grain fibers
  for (let i = 0; i < 180; i++) {
    const x = (i / 180) * size;
    const wave = Math.sin(i * 0.37) * 6;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    for (let y = 0; y <= size; y += 64) {
      const offset = Math.sin(y * 0.008 + i * 0.21) * 5 + wave * (y / size);
      ctx.lineTo(x + offset, y);
    }
    ctx.strokeStyle =
      i % 3 === 0 ? 'rgba(130, 82, 32, 0.11)' : 'rgba(255, 228, 180, 0.09)';
    ctx.lineWidth = i % 5 === 0 ? 3.2 : 1.6;
    ctx.stroke();
  }

  // Broad warm plank band highlights
  for (let i = 0; i < 8; i++) {
    const px = (i / 8) * size;
    const bandW = size / 8;
    ctx.fillStyle =
      i % 2 === 0 ? 'rgba(255, 220, 160, 0.05)' : 'rgba(105, 62, 22, 0.045)';
    ctx.fillRect(px, 0, bandW, size);
  }

  // Subtle dark-edge vignette for handcrafted warmth
  const edgeGrad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.32,
    size / 2,
    size / 2,
    size * 0.72,
  );
  edgeGrad.addColorStop(0, 'rgba(0,0,0,0)');
  edgeGrad.addColorStop(1, 'rgba(72, 42, 14, 0.22)');
  ctx.fillStyle = edgeGrad;
  ctx.fillRect(0, 0, size, size);

  // Crisp sumi-ink grid lines aligned 1:1 with stone world coordinates
  const toU = (col: number) => ((GM_MARGIN + col * GM_CELL_SPACING) / boardW) * size;
  const toV = (row: number) => ((GM_MARGIN + row * GM_CELL_SPACING) / boardD) * size;

  const left = toU(0);
  const right = toU(cols - 1);
  const top = toV(0);
  const bottom = toV(rows - 1);

  ctx.strokeStyle = '#1e150c';
  for (let r = 0; r < rows; r++) {
    const y = toV(r);
    ctx.lineWidth = r === 0 || r === rows - 1 ? 3.4 : 2.1;
    ctx.beginPath();
    ctx.moveTo(left, y);
    ctx.lineTo(right, y);
    ctx.stroke();
  }
  for (let c = 0; c < cols; c++) {
    const x = toU(c);
    ctx.lineWidth = c === 0 || c === cols - 1 ? 3.4 : 2.1;
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.lineTo(x, bottom);
    ctx.stroke();
  }

  // Outer fine ornamental frame
  ctx.strokeStyle = 'rgba(30, 21, 12, 0.22)';
  ctx.lineWidth = 2;
  ctx.strokeRect(left - 18, top - 18, right - left + 36, bottom - top + 36);

  // 5 classic hoshi star points
  ctx.fillStyle = '#1a120a';
  for (const [hr, hc] of GOMOKU_STARS) {
    if (hr < rows && hc < cols) {
      ctx.beginPath();
      ctx.arc(toU(hc), toV(hr), 7.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  gobanTextureCache.set(key, tex);
  return tex;
}

/* -------------------------------------------------------------------------- */
/*                         Connect 4 3D Subcomponents                         */
/* -------------------------------------------------------------------------- */

function createRoundedRectShape(width: number, height: number, radius: number): THREE.Shape {
  const hw = width / 2;
  const hh = height / 2;
  const r = Math.min(radius, hw, hh);
  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  return shape;
}

interface PulsingHaloProps {
  position: [number, number, number];
  radius: number;
  tube: number;
  rotation?: [number, number, number];
  primaryColor?: string;
}

function PulsingHalo({
  position,
  radius,
  tube,
  rotation = [0, 0, 0],
  primaryColor = '#fbbf24',
}: PulsingHaloProps) {
  const meshRef = useRef<THREE.Mesh | null>(null);
  const matRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const colorGold = useMemo(() => new THREE.Color(primaryColor), [primaryColor]);
  const colorEmerald = useMemo(() => new THREE.Color('#34d399'), []);
  const blended = useMemo(() => new THREE.Color(), []);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    const pulse = 0.5 + 0.5 * Math.sin(t * 5.2);
    if (meshRef.current) {
      const s = 1 + pulse * 0.095;
      meshRef.current.scale.set(s, s, 1);
    }
    if (matRef.current) {
      blended.lerpColors(colorGold, colorEmerald, pulse * 0.55);
      matRef.current.color.copy(blended);
      matRef.current.emissive.copy(blended);
      matRef.current.emissiveIntensity = 1.15 + pulse * 1.1;
    }
  });

  return (
    <group position={position} rotation={rotation}>
      <mesh ref={meshRef}>
        <torusGeometry args={[radius, tube, 12, 36]} />
        <meshStandardMaterial
          ref={matRef}
          color={primaryColor}
          emissive={primaryColor}
          emissiveIntensity={1.5}
          metalness={0.35}
          roughness={0.2}
        />
      </mesh>
    </group>
  );
}

interface Connect4DiscProps {
  x: number;
  targetY: number;
  dropFromY: number;
  color: PieceColor;
  isLast: boolean;
  isWin: boolean;
  shouldAnimate: boolean;
}

function Connect4Disc({
  x,
  targetY,
  dropFromY,
  color,
  isLast,
  isWin,
  shouldAnimate,
}: Connect4DiscProps) {
  // Never bind JSX `position` on the animated inner group ref
  const dropGroupRef = useRef<THREE.Group | null>(null);
  const animStateRef = useRef({
    active: shouldAnimate,
    y: shouldAnimate ? dropFromY : targetY,
    vy: 0,
    bounces: 0,
    initialized: false,
  });

  useEffect(() => {
    if (!animStateRef.current.initialized) {
      animStateRef.current.initialized = true;
      if (shouldAnimate) {
        animStateRef.current.active = true;
        animStateRef.current.y = dropFromY;
        animStateRef.current.vy = -1.2;
        animStateRef.current.bounces = 0;
      } else {
        animStateRef.current.active = false;
        animStateRef.current.y = targetY;
      }
      if (dropGroupRef.current) {
        dropGroupRef.current.position.y = animStateRef.current.y;
      }
    }
  }, [dropFromY, shouldAnimate, targetY]);

  useFrame((_, delta) => {
    const g = dropGroupRef.current;
    if (!g) return;
    const s = animStateRef.current;
    if (!s.active) {
      g.position.y = targetY;
      return;
    }

    const dt = Math.min(delta, 0.05);
    s.vy -= 30 * dt;
    s.y += s.vy * dt;

    if (s.y <= targetY) {
      s.y = targetY;
      if (s.bounces < 2 && Math.abs(s.vy) > 2.0) {
        s.vy = -s.vy * 0.25;
        s.bounces += 1;
      } else {
        s.vy = 0;
        s.active = false;
      }
    }
    g.position.y = s.y;
  });

  const hex = PIECE_HEX[color];
  const deep = PIECE_DEEP[color];
  const rim = PIECE_RIM[color];
  const halfT = C4_DISC_THICKNESS / 2;

  return (
    <group position={[x, 0, 0]}>
      <group ref={dropGroupRef}>
        {/* Main glossy cylindrical disc body */}
        <mesh rotation={[Math.PI / 2, 0, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[C4_DISC_RADIUS, C4_DISC_RADIUS, C4_DISC_THICKNESS, 32]} />
          <meshPhysicalMaterial
            color={hex}
            roughness={0.22}
            metalness={0.08}
            clearcoat={0.72}
            clearcoatRoughness={0.18}
          />
        </mesh>

        {/* Both front (+1) and back (-1) recessed inner rings & markings */}
        {([1, -1] as const).map((side) => (
          <group key={side}>
            {/* Recessed inner face disc */}
            <mesh position={[0, 0, side * (halfT + 0.001)]} rotation={[side > 0 ? 0 : Math.PI, 0, 0]}>
              <circleGeometry args={[C4_DISC_RADIUS * 0.78, 28]} />
              <meshStandardMaterial color={rim} roughness={0.34} metalness={0.12} />
            </mesh>

            {/* Outer molded rim ring */}
            <mesh position={[0, 0, side * (halfT + 0.004)]}>
              <torusGeometry args={[C4_DISC_RADIUS * 0.79, 0.017, 10, 32]} />
              <meshStandardMaterial color={deep} roughness={0.28} metalness={0.15} />
            </mesh>

            {/* Inner concentric groove ring */}
            <mesh position={[0, 0, side * (halfT + 0.006)]}>
              <torusGeometry args={[C4_DISC_RADIUS * 0.46, 0.01, 8, 28]} />
              <meshStandardMaterial color={hex} roughness={0.24} metalness={0.12} />
            </mesh>

            {/* Subtle white dot on the last-move disc */}
            {isLast && (
              <mesh
                position={[0, 0, side * (halfT + 0.012)]}
                rotation={[side > 0 ? 0 : Math.PI, 0, 0]}
              >
                <circleGeometry args={[0.068, 20]} />
                <meshBasicMaterial color="#ffffff" transparent opacity={0.94} />
              </mesh>
            )}

            {/* Pulsing gold/emerald halo ring around winning 4-in-a-row discs */}
            {isWin && (
              <PulsingHalo
                position={[0, 0, side * (C4_CAVITY_HALF + C4_PLATE_DEPTH + C4_BEVEL_THICKNESS + 0.025)]}
                radius={C4_HOLE_RADIUS + 0.03}
                tube={0.026}
              />
            )}
          </group>
        ))}
      </group>
    </group>
  );
}

interface FloatingGhostDiscProps {
  x: number;
  baseY: number;
  color: PieceColor;
}

function FloatingGhostDisc({ x, baseY, color }: FloatingGhostDiscProps) {
  const bobRef = useRef<THREE.Group | null>(null);
  const hex = PIECE_HEX[color];

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (bobRef.current) {
      bobRef.current.position.y = Math.sin(t * 4.5) * 0.075;
      bobRef.current.rotation.y = Math.sin(t * 2.1) * 0.14;
    }
  });

  return (
    <group position={[x, baseY, 0]}>
      <group ref={bobRef}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[C4_DISC_RADIUS, C4_DISC_RADIUS, C4_DISC_THICKNESS, 30]} />
          <meshStandardMaterial
            color={hex}
            emissive={hex}
            emissiveIntensity={0.65}
            transparent
            opacity={0.82}
            roughness={0.18}
            metalness={0.12}
          />
        </mesh>
        <mesh>
          <torusGeometry args={[C4_DISC_RADIUS + 0.045, 0.018, 10, 32]} />
          <meshBasicMaterial color="#ffffff" transparent opacity={0.65} />
        </mesh>
        {/* Subtle downward arrow chevron */}
        <mesh position={[0, -0.4, 0]} rotation={[0, 0, Math.PI]}>
          <coneGeometry args={[0.085, 0.14, 10]} />
          <meshBasicMaterial color={hex} transparent opacity={0.85} />
        </mesh>
      </group>
    </group>
  );
}

interface Connect4Rack3DProps {
  view: ConnectFourPlayerView;
  isMyTurn: boolean;
  myColor: PieceColor;
  winSet: Set<string>;
  playerByMark: Record<1 | 2, ConnectFourPlayerView['players'][number] | undefined>;
  hoveredCol: number | null;
  setHoveredCol: (col: number | null) => void;
  onDropColumn: (col: number) => void;
}

function Connect4Rack3D({
  view,
  isMyTurn,
  myColor,
  winSet,
  playerByMark,
  hoveredCol,
  setHoveredCol,
  onDropColumn,
}: Connect4Rack3DProps) {
  const { rows, cols } = view;
  const boardW = (cols - 1) * C4_CELL_SPACING + C4_HOLE_RADIUS * 2 + C4_MARGIN_X * 2;
  const boardH = (rows - 1) * C4_CELL_SPACING + C4_HOLE_RADIUS * 2 + C4_MARGIN_Y * 2;
  const rackCenterY = C4_RACK_BOTTOM_Y + boardH / 2;
  const rackTopY = C4_RACK_BOTTOM_Y + boardH;

  const cellX = (col: number) => (col - (cols - 1) / 2) * C4_CELL_SPACING;
  const cellY = (row: number) => rackCenterY + ((rows - 1) / 2 - row) * C4_CELL_SPACING;

  // Build perforated cobalt wall plate geometry with real circular holes
  const plateGeo = useMemo(() => {
    const shape = createRoundedRectShape(boardW, boardH, 0.24);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const cx = (c - (cols - 1) / 2) * C4_CELL_SPACING;
        const cy = ((rows - 1) / 2 - r) * C4_CELL_SPACING;
        const hole = new THREE.Path();
        hole.absarc(cx, cy, C4_HOLE_RADIUS, 0, Math.PI * 2, true);
        shape.holes.push(hole);
      }
    }
    return new THREE.ExtrudeGeometry(shape, {
      depth: C4_PLATE_DEPTH,
      bevelEnabled: true,
      bevelSegments: 3,
      steps: 1,
      bevelSize: C4_BEVEL_SIZE,
      bevelThickness: C4_BEVEL_THICKNESS,
      curveSegments: 24,
    });
  }, [boardW, boardH, rows, cols]);

  useEffect(() => {
    return () => {
      plateGeo.dispose();
    };
  }, [plateGeo]);

  // Track mount moveCount so pre-existing discs don't replay drop animation on toggle to 3D
  const mountedMoveCountRef = useRef(view.moveCount);

  const footPositionsX = [-boardW / 2 - 0.04, boardW / 2 + 0.04];
  const outerHalfZ = C4_CAVITY_HALF + C4_PLATE_DEPTH + C4_BEVEL_THICKNESS;

  const hoveredLandingRow = hoveredCol !== null ? getLowestEmptyRow(view.board, hoveredCol) : -1;
  const showHoveredGhost = isMyTurn && hoveredCol !== null && hoveredLandingRow !== -1;

  return (
    <group position={[0, 0, C4_RACK_Z]} scale={C4_SCALE}>
      {/* Front perforated cobalt wall */}
      <mesh
        geometry={plateGeo}
        position={[0, rackCenterY, C4_CAVITY_HALF + C4_BEVEL_THICKNESS]}
        castShadow
        receiveShadow
      >
        <meshPhysicalMaterial
          color="#1d4ed8"
          roughness={0.24}
          metalness={0.14}
          clearcoat={0.65}
          clearcoatRoughness={0.2}
        />
      </mesh>

      {/* Back perforated cobalt wall (mirrored thickness so discs show from both sides) */}
      <mesh
        geometry={plateGeo}
        position={[0, rackCenterY, -C4_CAVITY_HALF - C4_BEVEL_THICKNESS - C4_PLATE_DEPTH]}
        castShadow
        receiveShadow
      >
        <meshPhysicalMaterial
          color="#1d4ed8"
          roughness={0.24}
          metalness={0.14}
          clearcoat={0.65}
          clearcoatRoughness={0.2}
        />
      </mesh>

      {/* Internal column divider ribs so rack feels solid from oblique angles */}
      {Array.from({ length: cols + 1 }, (_, i) => {
        const dividerX =
          i === 0
            ? -boardW / 2 + 0.08
            : i === cols
              ? boardW / 2 - 0.08
              : (i - cols / 2) * C4_CELL_SPACING;
        const thickness = i === 0 || i === cols ? 0.16 : 0.065;
        return (
          <mesh
            key={`div-${i}`}
            position={[dividerX, rackCenterY, 0]}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[thickness, boardH - 0.16, C4_CAVITY_HALF * 2 + 0.04]} />
            <meshStandardMaterial color="#153aa8" roughness={0.34} metalness={0.18} />
          </mesh>
        );
      })}

      {/* Bottom closed tray bar */}
      <mesh position={[0, C4_RACK_BOTTOM_Y + 0.08, 0]} castShadow receiveShadow>
        <boxGeometry args={[boardW - 0.04, 0.22, outerHalfZ * 2 + 0.02]} />
        <meshStandardMaterial color="#102d85" roughness={0.3} metalness={0.2} />
      </mesh>

      {/* Top chamfered cobalt rim accents (leaving open slot in middle for dropping discs) */}
      {[1, -1].map((side) => (
        <mesh
          key={`top-rail-${side}`}
          position={[0, rackTopY + 0.02, side * (C4_CAVITY_HALF + C4_PLATE_DEPTH / 2 + 0.02)]}
          castShadow
        >
          <boxGeometry args={[boardW - 0.16, 0.075, C4_PLATE_DEPTH + 0.045]} />
          <meshPhysicalMaterial
            color="#2563eb"
            roughness={0.2}
            metalness={0.15}
            clearcoat={0.75}
            clearcoatRoughness={0.15}
          />
        </mesh>
      ))}

      {/* Subtle column pip indicators along front & back bottom lip */}
      {Array.from({ length: cols }, (_, col) => {
        const isHov = showHoveredGhost && hoveredCol === col;
        return [1, -1].map((side) => (
          <mesh
            key={`pip-${col}-${side}`}
            position={[cellX(col), C4_RACK_BOTTOM_Y + 0.08, side * (outerHalfZ + 0.018)]}
            rotation={[side > 0 ? 0 : Math.PI, 0, 0]}
          >
            <circleGeometry args={[isHov ? 0.068 : 0.045, 16]} />
            <meshBasicMaterial
              color={isHov ? PIECE_HEX[myColor] : '#93c5fd'}
              transparent
              opacity={isHov ? 0.95 : 0.45}
            />
          </mesh>
        ));
      })}

      {/* Two beveled blue standing side feet resting flush on y = 0 */}
      {footPositionsX.map((fx, idx) => (
        <group key={`foot-${idx}`} position={[fx, 0, 0]}>
          {/* Anti-slip dark rubber sole */}
          <mesh position={[0, 0.025, 0]} receiveShadow>
            <boxGeometry args={[0.38, 0.05, 1.98]} />
            <meshStandardMaterial color="#0b132b" roughness={0.82} metalness={0.08} />
          </mesh>

          {/* Main beveled blue base pad */}
          <mesh position={[0, 0.135, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.34, 0.17, 1.9]} />
            <meshPhysicalMaterial
              color="#153aa8"
              roughness={0.26}
              metalness={0.18}
              clearcoat={0.6}
              clearcoatRoughness={0.2}
            />
          </mesh>

          {/* Upper narrow collar gripping the rack bottom */}
          <mesh position={[0, 0.28, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.26, 0.16, 1.16]} />
            <meshPhysicalMaterial
              color="#1d4ed8"
              roughness={0.24}
              metalness={0.16}
              clearcoat={0.62}
              clearcoatRoughness={0.18}
            />
          </mesh>

          {/* Front & back sloped buttress struts */}
          {([1, -1] as const).map((side) => (
            <mesh
              key={side}
              position={[0, 0.34, side * 0.56]}
              rotation={[side * 0.58, 0, 0]}
              castShadow
              receiveShadow
            >
              <boxGeometry args={[0.2, 0.46, 0.16]} />
              <meshStandardMaterial color="#1e40af" roughness={0.28} metalness={0.18} />
            </mesh>
          ))}

          {/* Upright side end-cap trim holding rack side cleanly */}
          <mesh position={[idx === 0 ? -0.05 : 0.05, rackCenterY * 0.55 + 0.14, 0]} castShadow>
            <boxGeometry args={[0.14, boardH * 0.55, outerHalfZ * 2 + 0.06]} />
            <meshStandardMaterial color="#1e3a8a" roughness={0.3} metalness={0.2} />
          </mesh>
        </group>
      ))}

      {/* Subtle column hover highlight beam & landing slot preview */}
      {showHoveredGhost && hoveredCol !== null && (
        <>
          <mesh position={[cellX(hoveredCol), rackCenterY, 0]}>
            <boxGeometry args={[C4_CELL_SPACING - 0.08, boardH - 0.18, 0.04]} />
            <meshBasicMaterial
              color={PIECE_HEX[myColor]}
              transparent
              opacity={0.13}
              depthWrite={false}
            />
          </mesh>
          <mesh position={[cellX(hoveredCol), cellY(hoveredLandingRow), 0]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[C4_DISC_RADIUS * 0.9, C4_DISC_RADIUS * 0.9, 0.12, 24]} />
            <meshBasicMaterial
              color={PIECE_HEX[myColor]}
              transparent
              opacity={0.32}
              depthWrite={false}
            />
          </mesh>
          <FloatingGhostDisc
            x={cellX(hoveredCol)}
            baseY={rackTopY + 0.58}
            color={myColor}
          />
        </>
      )}

      {/* Placed 3D cylindrical discs */}
      {view.board.map((rowArr, row) =>
        rowArr.map((cell, col) => {
          if (cell === 0) return null;
          const owner = playerByMark[cell];
          const color: PieceColor = owner?.color ?? (cell === 1 ? 'coral' : 'amber');
          const isLast = view.lastMove?.row === row && view.lastMove?.col === col;
          const isWin = winSet.has(`${row},${col}`);
          const shouldAnimate = isLast && view.moveCount > mountedMoveCountRef.current;
          return (
            <Connect4Disc
              key={`disc-${row}-${col}`}
              x={cellX(col)}
              targetY={cellY(row)}
              dropFromY={rackTopY + 0.65}
              color={color}
              isLast={isLast}
              isWin={isWin}
              shouldAnimate={shouldAnimate}
            />
          );
        }),
      )}

      {/* 7 invisible column hit boxes for hover + click-to-drop */}
      {Array.from({ length: cols }, (_, col) => {
        const isLegal = isMyTurn && getLowestEmptyRow(view.board, col) !== -1;
        return (
          <mesh
            key={`hit-${col}`}
            position={[cellX(col), rackCenterY + 0.32, 0]}
            onPointerOver={(e: ThreeEvent<PointerEvent>) => {
              if (!isLegal) return;
              e.stopPropagation();
              setHoveredCol(col);
              if (typeof document !== 'undefined') document.body.style.cursor = 'pointer';
            }}
            onPointerOut={() => {
              setHoveredCol(null);
              if (typeof document !== 'undefined') document.body.style.cursor = '';
            }}
            onClick={(e: ThreeEvent<MouseEvent>) => {
              if (!isLegal || e.delta > 6) return;
              e.stopPropagation();
              onDropColumn(col);
            }}
          >
            <boxGeometry args={[C4_CELL_SPACING, boardH + 1.0, outerHalfZ * 2 + 0.35]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
        );
      })}
    </group>
  );
}

/* -------------------------------------------------------------------------- */
/*                           Gomoku 3D Subcomponents                          */
/* -------------------------------------------------------------------------- */

function useGoStoneGeometry(): THREE.LatheGeometry {
  const geo = useMemo(() => {
    const pts: THREE.Vector2[] = [];
    const segments = 16;
    const r = GM_STONE_RADIUS;
    const h = GM_STONE_HEIGHT;

    // Slight flat bottom sitting flush on y = 0, rising into a smooth glossy biconvex dome
    pts.push(new THREE.Vector2(0, 0));
    pts.push(new THREE.Vector2(r * 0.62, 0));
    for (let i = 0; i <= segments; i++) {
      const t = i / segments; // 0 = rim edge, 1 = top apex
      const angle = t * (Math.PI / 2);
      const x = r * Math.cos(angle);
      const y = h * 0.22 + h * 0.78 * Math.sin(angle);
      if (i === 0) {
        pts.push(new THREE.Vector2(r * 0.88, h * 0.06));
      }
      pts.push(new THREE.Vector2(x, y));
    }
    return new THREE.LatheGeometry(pts, 32);
  }, []);

  useEffect(() => {
    return () => {
      geo.dispose();
    };
  }, [geo]);

  return geo;
}

interface GomokuStone3DProps {
  x: number;
  z: number;
  geometry: THREE.LatheGeometry;
  color: PieceColor;
  isLast: boolean;
  isWin: boolean;
  shouldAnimate: boolean;
}

function GomokuStone3D({
  x,
  z,
  geometry,
  color,
  isLast,
  isWin,
  shouldAnimate,
}: GomokuStone3DProps) {
  const animRef = useRef<THREE.Group | null>(null);
  const progressRef = useRef(shouldAnimate ? 0 : 1);

  useFrame((_, delta) => {
    const g = animRef.current;
    if (!g) return;
    if (progressRef.current < 1) {
      progressRef.current = Math.min(1, progressRef.current + Math.min(delta, 0.05) * 6.5);
      const t = progressRef.current;
      // Smooth ease-out snap down onto the wooden Goban
      const eased = 1 - Math.pow(1 - t, 3);
      g.position.y = (1 - eased) * 0.42;
      const s = 0.82 + 0.18 * eased;
      g.scale.set(s, s, s);
    } else {
      g.position.y = 0;
      g.scale.set(1, 1, 1);
    }
  });

  const hex = PIECE_HEX[color];
  const deep = PIECE_DEEP[color];

  return (
    <group position={[x, GM_TOP_Y, z]}>
      <group ref={animRef}>
        <mesh geometry={geometry} castShadow receiveShadow>
          <meshPhysicalMaterial
            color={hex}
            roughness={0.14}
            metalness={0.08}
            clearcoat={0.92}
            clearcoatRoughness={0.08}
            sheen={0.25}
            sheenColor="#ffffff"
          />
        </mesh>

        {/* Subtle grounding dark rim tint near contact */}
        <mesh position={[0, 0.008, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[GM_STONE_RADIUS * 0.8, GM_STONE_RADIUS * 1.02, 28]} />
          <meshBasicMaterial color={deep} transparent opacity={0.32} />
        </mesh>

        {/* Crisp last-move indicator pip on apex */}
        {isLast && (
          <group position={[0, GM_STONE_HEIGHT + 0.006, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <mesh>
              <circleGeometry args={[0.058, 18]} />
              <meshBasicMaterial color="#ffffff" />
            </mesh>
            <mesh position={[0, 0, 0.001]}>
              <circleGeometry args={[0.036, 18]} />
              <meshBasicMaterial color="#0f172a" />
            </mesh>
          </group>
        )}

        {/* Pulsing gold/emerald winning ring */}
        {isWin && (
          <PulsingHalo
            position={[0, 0.025, 0]}
            rotation={[Math.PI / 2, 0, 0]}
            radius={GM_STONE_RADIUS + 0.032}
            tube={0.022}
          />
        )}
      </group>
    </group>
  );
}

interface GoBowlProps {
  position: [number, number, number];
  stoneColor: PieceColor;
  geometry: THREE.LatheGeometry;
  scale?: number;
}

function DecorativeGoBowl({ position, stoneColor, geometry, scale = 1 }: GoBowlProps) {
  const hex = PIECE_HEX[stoneColor];
  return (
    <group position={position} scale={scale}>
      {/* Turned dark walnut bowl */}
      <mesh position={[0, 0.16, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.62, 0.44, 0.32, 24]} />
        <meshStandardMaterial color="#4a2e19" roughness={0.42} metalness={0.08} />
      </mesh>
      <mesh position={[0, 0.32, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.57, 0.05, 10, 28]} />
        <meshStandardMaterial color="#633e22" roughness={0.36} metalness={0.1} />
      </mesh>
      {/* Mound of glossy stones resting inside */}
      {[
        [0, 0.28, 0],
        [-0.22, 0.26, 0.14],
        [0.24, 0.25, -0.1],
        [-0.12, 0.25, -0.22],
        [0.18, 0.26, 0.2],
        [-0.28, 0.24, -0.12],
        [0.04, 0.33, 0.04],
      ].map(([sx, sy, sz], idx) => (
        <mesh
          key={idx}
          geometry={geometry}
          position={[sx, sy, sz]}
          rotation={[idx * 0.12 - 0.18, idx * 0.8, idx * 0.08 - 0.1]}
          scale={[0.88, 0.88, 0.88]}
          castShadow
        >
          <meshPhysicalMaterial
            color={hex}
            roughness={0.15}
            metalness={0.08}
            clearcoat={0.85}
            clearcoatRoughness={0.1}
          />
        </mesh>
      ))}
    </group>
  );
}

function RimGoBowl3D({
  position,
  stoneColor,
}: {
  position: [number, number, number];
  stoneColor: PieceColor;
}) {
  const stoneGeo = useGoStoneGeometry();
  return <DecorativeGoBowl position={position} stoneColor={stoneColor} geometry={stoneGeo} scale={0.42} />;
}

function SpareDiscHolder3D({
  position,
  rotation = [0, 0, 0],
  color,
}: {
  position: [number, number, number];
  rotation?: [number, number, number];
  color: PieceColor;
}) {
  const hex = PIECE_HEX[color];
  const deep = PIECE_DEEP[color];
  const rim = PIECE_RIM[color];
  const discOffsets = [-0.36, -0.18, 0, 0.18, 0.36];

  return (
    <group position={position} rotation={rotation}>
      {/* Grounded walnut caddy tray resting flush on local y = 0 */}
      <mesh position={[0, 0.045, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.12, 0.09, 0.42]} />
        <meshStandardMaterial color="#3b2314" roughness={0.46} metalness={0.08} />
      </mesh>
      {/* Front & back carved caddy lips */}
      {([-1, 1] as const).map((side) => (
        <mesh key={side} position={[0, 0.115, side * 0.175]} castShadow receiveShadow>
          <boxGeometry args={[1.12, 0.06, 0.07]} />
          <meshStandardMaterial color="#4e2f1b" roughness={0.4} metalness={0.08} />
        </mesh>
      ))}
      {/* End walnut brackets */}
      {([-1, 1] as const).map((side) => (
        <mesh key={`end-${side}`} position={[side * 0.525, 0.135, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.07, 0.1, 0.42]} />
          <meshStandardMaterial color="#4e2f1b" roughness={0.4} metalness={0.08} />
        </mesh>
      ))}
      {/* Subtle antique brass front inlay bar */}
      <mesh position={[0, 0.068, 0.214]}>
        <boxGeometry args={[0.92, 0.02, 0.014]} />
        <meshStandardMaterial color="#c9a24b" metalness={0.82} roughness={0.26} />
      </mesh>

      {/* Compact row of 5 glossy angled spare discs matching player color */}
      {discOffsets.map((dx, idx) => (
        <group key={idx} position={[dx, 0.215, 0]} rotation={[0.16, Math.PI / 2 - 0.12, 0]}>
          <mesh rotation={[Math.PI / 2, 0, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.19, 0.19, 0.11, 24]} />
            <meshPhysicalMaterial
              color={hex}
              roughness={0.2}
              metalness={0.08}
              clearcoat={0.78}
              clearcoatRoughness={0.16}
            />
          </mesh>
          <mesh position={[0, 0, 0.058]}>
            <torusGeometry args={[0.145, 0.011, 8, 22]} />
            <meshStandardMaterial color={deep} roughness={0.3} metalness={0.15} />
          </mesh>
          <mesh position={[0, 0, 0.057]}>
            <circleGeometry args={[0.14, 20]} />
            <meshStandardMaterial color={rim} roughness={0.34} metalness={0.1} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function PlayerColorToken3D({
  position,
  color,
  variant,
  active,
}: {
  position: [number, number, number];
  color: PieceColor;
  variant: 'connect4' | 'gomoku';
  active: boolean;
}) {
  const stoneGeo = useGoStoneGeometry();
  const hex = PIECE_HEX[color];
  const deep = PIECE_DEEP[color];

  return (
    <group position={position}>
      {/* Brass collar bezel resting flush on the wooden rim */}
      <mesh position={[0, 0.025, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.17, 0.19, 0.05, 22]} />
        <meshStandardMaterial
          color={active ? '#f0cf79' : '#b8903c'}
          metalness={0.82}
          roughness={0.26}
        />
      </mesh>
      {variant === 'connect4' ? (
        <group position={[0, 0.08, 0]}>
          <mesh castShadow receiveShadow>
            <cylinderGeometry args={[0.135, 0.135, 0.068, 24]} />
            <meshPhysicalMaterial
              color={hex}
              emissive={hex}
              emissiveIntensity={active ? 0.35 : 0.08}
              roughness={0.18}
              metalness={0.08}
              clearcoat={0.8}
              clearcoatRoughness={0.14}
            />
          </mesh>
          <mesh position={[0, 0.036, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.098, 0.01, 8, 20]} />
            <meshStandardMaterial color={deep} roughness={0.28} metalness={0.14} />
          </mesh>
        </group>
      ) : (
        <mesh
          geometry={stoneGeo}
          position={[0, 0.04, 0]}
          scale={[0.76, 0.76, 0.76]}
          castShadow
          receiveShadow
        >
          <meshPhysicalMaterial
            color={hex}
            emissive={hex}
            emissiveIntensity={active ? 0.35 : 0.08}
            roughness={0.14}
            metalness={0.08}
            clearcoat={0.92}
            clearcoatRoughness={0.08}
          />
        </mesh>
      )}
    </group>
  );
}

interface GomokuGoban3DProps {
  view: ConnectFourPlayerView;
  isMyTurn: boolean;
  myColor: PieceColor;
  winSet: Set<string>;
  playerByMark: Record<1 | 2, ConnectFourPlayerView['players'][number] | undefined>;
  hoveredCell: { row: number; col: number } | null;
  setHoveredCell: (cell: { row: number; col: number } | null) => void;
  onPlaceStone: (row: number, col: number) => void;
}

function GomokuGoban3D({
  view,
  isMyTurn,
  myColor,
  winSet,
  playerByMark,
  hoveredCell,
  setHoveredCell,
  onPlaceStone,
}: GomokuGoban3DProps) {
  const { rows, cols } = view;
  const gridSpanX = (cols - 1) * GM_CELL_SPACING;
  const gridSpanZ = (rows - 1) * GM_CELL_SPACING;
  const gobanW = gridSpanX + GM_MARGIN * 2;
  const gobanD = gridSpanZ + GM_MARGIN * 2;

  const cellX = (col: number) => (col - (cols - 1) / 2) * GM_CELL_SPACING;
  const cellZ = (row: number) => (row - (rows - 1) / 2) * GM_CELL_SPACING;

  const topTex = useMemo(() => createGobanWoodTexture(rows, cols), [rows, cols]);
  const stoneGeo = useGoStoneGeometry();
  const mountedMoveCountRef = useRef(view.moveCount);

  const slabMaterials = useMemo(() => {
    const sideMat = new THREE.MeshStandardMaterial({
      color: '#a97a42',
      roughness: 0.44,
      metalness: 0.05,
    });
    const bottomMat = new THREE.MeshStandardMaterial({
      color: '#7a5228',
      roughness: 0.65,
      metalness: 0.04,
    });
    const topMat = new THREE.MeshStandardMaterial({
      map: topTex ?? undefined,
      color: topTex ? '#ffffff' : '#c99c62',
      roughness: 0.36,
      metalness: 0.04,
    });
    // BoxGeometry face order: +X, -X, +Y (top), -Y (bottom), +Z, -Z
    return [sideMat, sideMat, topMat, bottomMat, sideMat, sideMat];
  }, [topTex]);

  useEffect(() => {
    return () => {
      // Dispose only unique materials created here (topTex stays cached)
      const unique = new Set(slabMaterials);
      unique.forEach((m) => m.dispose());
    };
  }, [slabMaterials]);

  const pickCellFromPoint = (point: THREE.Vector3): { row: number; col: number } | null => {
    const localX = point.x / GM_SCALE;
    const localZ = (point.z - GM_GOBAN_Z) / GM_SCALE;
    const col = Math.round(localX / GM_CELL_SPACING + (cols - 1) / 2);
    const row = Math.round(localZ / GM_CELL_SPACING + (rows - 1) / 2);
    if (row < 0 || row >= rows || col < 0 || col >= cols) return null;
    if (view.board[row]?.[col] !== 0) return null;
    return { row, col };
  };

  const p1Color: PieceColor = playerByMark[1]?.color ?? 'coral';
  const p2Color: PieceColor = playerByMark[2]?.color ?? 'cyan';
  const opponentBowlColor: PieceColor = p1Color === myColor ? p2Color : p1Color;

  const footOffsetX = gobanW / 2 - 0.68;
  const footOffsetZ = gobanD / 2 - 0.68;
  const footCorners: Array<[number, number]> = [
    [-footOffsetX, -footOffsetZ],
    [footOffsetX, -footOffsetZ],
    [-footOffsetX, footOffsetZ],
    [footOffsetX, footOffsetZ],
  ];

  const showHover =
    isMyTurn &&
    hoveredCell !== null &&
    view.board[hoveredCell.row]?.[hoveredCell.col] === 0;

  return (
    <group position={[0, 0, GM_GOBAN_Z]} scale={GM_SCALE}>
      {/* 4 traditional turned Goban legs resting flush on tabletop y = 0 */}
      {footCorners.map(([fx, fz], idx) => (
        <mesh key={idx} position={[fx, GM_FEET_HEIGHT / 2, fz]} castShadow receiveShadow>
          <cylinderGeometry args={[0.24, 0.3, GM_FEET_HEIGHT, 16]} />
          <meshStandardMaterial color="#875a2b" roughness={0.48} metalness={0.06} />
        </mesh>
      ))}

      {/* Lower bevel trim plinth under slab */}
      <mesh position={[0, GM_FEET_HEIGHT + 0.035, 0]} castShadow receiveShadow>
        <boxGeometry args={[gobanW - 0.14, 0.07, gobanD - 0.14]} />
        <meshStandardMaterial color="#8f6030" roughness={0.48} metalness={0.05} />
      </mesh>

      {/* Main thick Japanese-wood Goban slab with crisp grid + hoshi top texture */}
      <mesh
        position={[0, GM_FEET_HEIGHT + GM_SLAB_HEIGHT / 2, 0]}
        material={slabMaterials}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[gobanW, GM_SLAB_HEIGHT, gobanD]} />
      </mesh>

      {/* Opponent's turned walnut Go bowl resting on the far-left felt side */}
      <DecorativeGoBowl
        position={[-gobanW / 2 - 0.92, 0, -1.25]}
        stoneColor={opponentBowlColor}
        geometry={stoneGeo}
      />

      {/* Placed glossy dome-shaped 3D Go stones */}
      {view.board.map((rowArr, row) =>
        rowArr.map((cell, col) => {
          if (cell === 0) return null;
          const owner = playerByMark[cell];
          const color: PieceColor = owner?.color ?? (cell === 1 ? 'coral' : 'cyan');
          const isLast = view.lastMove?.row === row && view.lastMove?.col === col;
          const isWin = winSet.has(`${row},${col}`);
          const shouldAnimate = isLast && view.moveCount > mountedMoveCountRef.current;
          return (
            <GomokuStone3D
              key={`stone-${row}-${col}`}
              x={cellX(col)}
              z={cellZ(row)}
              geometry={stoneGeo}
              color={color}
              isLast={isLast}
              isWin={isWin}
              shouldAnimate={shouldAnimate}
            />
          );
        }),
      )}

      {/* Translucent hover preview stone + placement ring */}
      {showHover && hoveredCell && (
        <group position={[cellX(hoveredCell.col), GM_TOP_Y, cellZ(hoveredCell.row)]}>
          <mesh geometry={stoneGeo}>
            <meshStandardMaterial
              color={PIECE_HEX[myColor]}
              emissive={PIECE_HEX[myColor]}
              emissiveIntensity={0.45}
              transparent
              opacity={0.58}
              roughness={0.2}
            />
          </mesh>
          <mesh position={[0, 0.012, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[GM_STONE_RADIUS + 0.01, GM_STONE_RADIUS + 0.04, 24]} />
            <meshBasicMaterial color="#ffffff" transparent opacity={0.75} />
          </mesh>
        </group>
      )}

      {/* Single fast raycast plane covering the entire 15x15 intersection grid */}
      <mesh
        position={[0, GM_TOP_Y + 0.015, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        onPointerMove={(e: ThreeEvent<PointerEvent>) => {
          if (!isMyTurn) return;
          e.stopPropagation();
          const picked = pickCellFromPoint(e.point);
          setHoveredCell(picked);
          if (typeof document !== 'undefined') {
            document.body.style.cursor = picked ? 'pointer' : '';
          }
        }}
        onPointerOut={() => {
          setHoveredCell(null);
          if (typeof document !== 'undefined') document.body.style.cursor = '';
        }}
        onClick={(e: ThreeEvent<MouseEvent>) => {
          if (!isMyTurn || e.delta > 6) return;
          e.stopPropagation();
          const picked = pickCellFromPoint(e.point);
          if (picked) {
            onPlaceStone(picked.row, picked.col);
          }
        }}
      >
        <planeGeometry args={[gridSpanX + GM_CELL_SPACING, gridSpanZ + GM_CELL_SPACING]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
    </group>
  );
}

/* -------------------------------------------------------------------------- */
/*                          Main Exported 3D Scene                            */
/* -------------------------------------------------------------------------- */

export interface ConnectFourScene3DProps {
  view: ConnectFourPlayerView;
  locale: 'id' | 'en';
  isMyTurn: boolean;
  myColor: PieceColor;
  winSet: Set<string>;
  playerByMark: Record<1 | 2, ConnectFourPlayerView['players'][number] | undefined>;
  onAction: (action: ConnectFourAction) => void;
  onPlayClick?: () => void;
  fallback2d: React.ReactNode;
  onWebGLContextLost?: () => void;
  recenterKey?: number;
}

export function ConnectFourScene3D({
  view,
  locale,
  isMyTurn,
  myColor,
  winSet,
  playerByMark,
  onAction,
  onPlayClick,
  fallback2d,
  onWebGLContextLost,
  recenterKey,
}: ConnectFourScene3DProps): React.ReactElement {
  const isEn = locale === 'en';
  const [hoveredCol, setHoveredCol] = useState<number | null>(null);
  const [hoveredCell, setHoveredCell] = useState<{ row: number; col: number } | null>(null);

  useEffect(() => {
    return () => {
      if (typeof document !== 'undefined') document.body.style.cursor = '';
    };
  }, []);

  useEffect(() => {
    if (!isMyTurn) {
      setHoveredCol(null);
      setHoveredCell(null);
      if (typeof document !== 'undefined') document.body.style.cursor = '';
    }
  }, [isMyTurn]);

  const myPlayer = useMemo(() => {
    if (!view.myPlayerId) return null;
    return view.players.find((p) => p.playerId === view.myPlayerId) ?? null;
  }, [view.myPlayerId, view.players]);

  const opponent = useMemo(() => {
    if (view.players.length === 0) return null;
    if (view.myPlayerId) {
      return view.players.find((p) => p.playerId !== view.myPlayerId) ?? view.players[0];
    }
    return view.players[1] ?? view.players[0];
  }, [view.myPlayerId, view.players]);

  const opponentIsActive =
    opponent !== null && view.phase === 'playing' && opponent.playerId === view.currentTurnPlayerId;

  const isGomoku = view.variant === 'gomoku';
  const plaqueTitle = myPlayer?.nickname ?? (isEn ? 'Spectator' : 'Penonton');
  const plaqueSubtitle = `${view.moveCount} ${isEn ? 'moves' : 'langkah'}`;
  const activeTurnPill = isMyTurn ? (isEn ? 'TURN' : 'GILIRAN') : undefined;
  const opponentStatusPill = opponentIsActive ? (isEn ? 'TURN' : 'GILIRAN') : undefined;

  const handleDropColumn = (col: number) => {
    onPlayClick?.();
    onAction({ type: 'DROP_DISC', col });
  };

  const handlePlaceStone = (row: number, col: number) => {
    onPlayClick?.();
    onAction({ type: 'PLACE_STONE', row, col });
  };

  return (
    <TabletopCanvas
      fallback={fallback2d}
      onWebGLContextLost={onWebGLContextLost}
      backgroundColor="#120b08"
      showCafeRoom={true}
      recenterKey={recenterKey}
      cameraPosition={isGomoku ? [0, 5.2, 6.2] : [0, 3.8, 7.6]}
      cameraTarget={isGomoku ? [0, 0.2, -0.2] : [0, 1.45, 0]}
      cameraFov={isGomoku ? 56 : 52}
      minPolarAngle={isGomoku ? 0.28 : 0.42}
      maxPolarAngle={isGomoku ? 1.18 : 1.38}
      minAzimuthAngle={isGomoku ? -0.68 : -0.62}
      maxAzimuthAngle={isGomoku ? 0.68 : 0.62}
      minDistance={isGomoku ? 4.2 : 5.0}
      maxDistance={isGomoku ? 12.5 : 12.0}
      height="100%"
      minHeight={360}
      style={{
        borderRadius: 20,
        border: '1px solid rgba(226, 180, 90, 0.28)',
      }}
    >
      {isGomoku ? (
        <TabletopSurface
          width={GM_TABLE_WIDTH}
          depth={GM_TABLE_DEPTH}
          railWidth={RIM_WIDTH}
          feltColor="#12382c"
          feltBorderColor="#0a221b"
          rimColor="#5c3a21"
          brassColor="#d4af37"
        >
          <GomokuGoban3D
            view={view}
            isMyTurn={isMyTurn}
            myColor={myColor}
            winSet={winSet}
            playerByMark={playerByMark}
            hoveredCell={hoveredCell}
            setHoveredCell={setHoveredCell}
            onPlaceStone={handlePlaceStone}
          />

          {/* Opponent seated directly across the Goban (diegetic 3D plaque, zero HTML bubbles) */}
          {opponent && (
            <SeatedAvatar3D
              position={[0, 0, -3.1]}
              rotationY={0}
              nickname={opponent.nickname}
              avatarConfig={opponent.avatarConfig}
              isActiveTurn={opponentIsActive}
              isBot={opponent.isBot}
              accentColor={PIECE_HEX[opponent.color]}
              statusPill={opponentStatusPill}
              diegetic={true}
              scale={0.95}
            />
          )}

          {/* Player's physical turn & move-counter plaque on the front-left wooden rim */}
          <DiegeticPlaque3D
            position={[-2.15, RIM_TOP_Y, GM_FRONT_RIM_Z]}
            rotation={[0, 0.24, 0]}
            width={1.54}
            height={0.46}
            title={plaqueTitle}
            subtitle={plaqueSubtitle}
            accentColor={PIECE_HEX[myColor]}
            active={isMyTurn}
            statusPill={activeTurnPill}
            tiltX={-0.72}
          />
          <PlayerColorToken3D
            position={[-1.14, RIM_TOP_Y, GM_FRONT_RIM_Z]}
            color={myColor}
            variant="gomoku"
            active={isMyTurn}
          />

          {/* Compact Go bowl matching your stone color on the front-right wooden rim */}
          <RimGoBowl3D position={[2.15, RIM_TOP_Y, GM_FRONT_RIM_Z]} stoneColor={myColor} />
        </TabletopSurface>
      ) : (
        <TabletopSurface
          width={C4_TABLE_WIDTH}
          depth={C4_TABLE_DEPTH}
          railWidth={RIM_WIDTH}
          feltColor="#132338"
          feltBorderColor="#0b1626"
          rimColor="#5c3a21"
          brassColor="#d4af37"
        >
          <Connect4Rack3D
            view={view}
            isMyTurn={isMyTurn}
            myColor={myColor}
            winSet={winSet}
            playerByMark={playerByMark}
            hoveredCol={hoveredCol}
            setHoveredCol={setHoveredCol}
            onDropColumn={handleDropColumn}
          />

          {/* Opponent seated slightly offset so their face & plaque are visible beside the standing rack */}
          {opponent && (
            <SeatedAvatar3D
              position={[2.55, 0, -2.05]}
              rotationY={-0.38}
              nickname={opponent.nickname}
              avatarConfig={opponent.avatarConfig}
              isActiveTurn={opponentIsActive}
              isBot={opponent.isBot}
              accentColor={PIECE_HEX[opponent.color]}
              statusPill={opponentStatusPill}
              diegetic={true}
              scale={1.12}
            />
          )}

          {/* Player's physical turn & move-counter plaque on the front-left wooden rim */}
          <DiegeticPlaque3D
            position={[-2.05, RIM_TOP_Y, C4_FRONT_RIM_Z]}
            rotation={[0, 0.22, 0]}
            width={1.54}
            height={0.46}
            title={plaqueTitle}
            subtitle={plaqueSubtitle}
            accentColor={PIECE_HEX[myColor]}
            active={isMyTurn}
            statusPill={activeTurnPill}
            tiltX={-0.52}
          />
          <PlayerColorToken3D
            position={[-1.04, RIM_TOP_Y, C4_FRONT_RIM_Z]}
            color={myColor}
            variant="connect4"
            active={isMyTurn}
          />

          {/* Compact spare-disc holder matching your disc color on the front-right wooden rim */}
          <SpareDiscHolder3D
            position={[2.05, RIM_TOP_Y, C4_FRONT_RIM_Z]}
            rotation={[0, -0.22, 0]}
            color={myColor}
          />
        </TabletopSurface>
      )}
    </TabletopCanvas>
  );
}
