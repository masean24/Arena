'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import {
  DiegeticButton3D,
  SeatedAvatar3D,
  TabletopCanvas,
  TabletopSurface,
  makeTextLabelTexture,
} from '@arenaverse/tabletop-3d';
import type { ChessPlayerView } from './core';
import { FILES, toSquare, type Piece, type PieceColor, type PieceType } from './engine';

export interface ChessScene3DProps {
  view: ChessPlayerView;
  locale: 'id' | 'en';
  flipped: boolean;
  isMyTurn: boolean;
  isSpectator: boolean;
  selectedSq: number | null;
  legalTargetSet: Set<number>;
  topPlayer?: ChessPlayerView['players'][number];
  whiteClockLabel: string;
  blackClockLabel: string;
  isWhiteLowClock: boolean;
  isBlackLowClock: boolean;
  topClockLabel: string;
  isTopLowClock: boolean;
  confirmResign: boolean;
  recenterKey: number;
  onSquareClick: (sq: number) => void;
  onResignClick: () => void;
  onPointerMissed?: () => void;
  fallback: React.ReactNode;
  onWebGLContextLost?: () => void;
}

/* -------------------------------------------------------------------------- */
/*                               Board Constants                              */
/* -------------------------------------------------------------------------- */

const SQ_SIZE = 0.62;
const PIECE_SCALE = SQ_SIZE / 0.88;
const GRID_SPAN = SQ_SIZE * 8; // 4.96
const BOARD_BASE_H = 0.14;
const TILE_H = 0.048;
const BOARD_TOP_Y = BOARD_BASE_H + TILE_H; // 0.188
const FRAME_WIDTH = 0.3;
const OUTER_FRAME = GRID_SPAN + FRAME_WIDTH * 2; // 5.56
const BOARD_Z_OFFSET = -0.1;

const LIGHT_TILE_COLOR = '#e8e0cc';
const DARK_TILE_COLOR = '#2b6e5e';
const MAHOGANY_TOP = '#4b2615';
const MAHOGANY_PLINTH = '#2c150b';
const BRASS_COLOR = '#d4af37';

const IVORY_COLOR = '#f5f0e6';
const IVORY_ACCENT = '#e5dcc8';
const OBSIDIAN_COLOR = '#1e2433';
const OBSIDIAN_ACCENT = '#2f384e';
const GOLD_TRIM = '#d4af37';
const GOLD_TRIM_DARK = '#c49d3a';

const PIECE_SORT_ORDER: Record<PieceType, number> = {
  q: 0,
  r: 1,
  b: 2,
  n: 3,
  p: 4,
  k: 5,
};

function squareToWorld(row: number, col: number, flipped: boolean): [number, number] {
  const x = (flipped ? 3.5 - col : col - 3.5) * SQ_SIZE;
  const z = (flipped ? 3.5 - row : row - 3.5) * SQ_SIZE;
  return [x, z];
}

/* -------------------------------------------------------------------------- */
/*                         Shared Piece Geometries                            */
/* -------------------------------------------------------------------------- */

let cachedKnightHeadGeo: THREE.ExtrudeGeometry | null = null;
let cachedKnightManeGeo: THREE.ExtrudeGeometry | null = null;

function getKnightHeadGeometry(): THREE.ExtrudeGeometry {
  if (cachedKnightHeadGeo) return cachedKnightHeadGeo;

  // Profile drawn in XY with snout pointing toward +X, arched mane on -X.
  const shape = new THREE.Shape();
  shape.moveTo(-0.19, 0);
  shape.lineTo(0.16, 0);
  // Chest curve up toward chin/throat
  shape.quadraticCurveTo(0.15, 0.14, 0.08, 0.24);
  shape.quadraticCurveTo(0.12, 0.3, 0.23, 0.27);
  // Lower jaw & muzzle
  shape.quadraticCurveTo(0.28, 0.27, 0.29, 0.33);
  shape.quadraticCurveTo(0.28, 0.38, 0.21, 0.42);
  // Forehead bridge
  shape.quadraticCurveTo(0.13, 0.48, 0.07, 0.56);
  // Forward ear tip
  shape.lineTo(0.05, 0.67);
  shape.lineTo(-0.01, 0.6);
  // Back ear tip
  shape.lineTo(-0.05, 0.65);
  shape.lineTo(-0.09, 0.55);
  // Arched stallion crest & neck
  shape.quadraticCurveTo(-0.24, 0.45, -0.25, 0.25);
  shape.quadraticCurveTo(-0.25, 0.1, -0.19, 0);

  const depth = 0.2;
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.036,
    bevelSize: 0.026,
    bevelSegments: 4,
    curveSegments: 14,
  });
  geo.translate(0, 0, -depth / 2);
  // Rotate so the snout (+X) points toward local +Z.
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  cachedKnightHeadGeo = geo;
  return geo;
}

function getKnightManeGeometry(): THREE.ExtrudeGeometry {
  if (cachedKnightManeGeo) return cachedKnightManeGeo;

  const shape = new THREE.Shape();
  shape.moveTo(-0.2, 0.06);
  shape.quadraticCurveTo(-0.29, 0.22, -0.27, 0.4);
  shape.quadraticCurveTo(-0.22, 0.51, -0.1, 0.56);
  shape.lineTo(-0.06, 0.5);
  shape.quadraticCurveTo(-0.18, 0.42, -0.2, 0.26);
  shape.quadraticCurveTo(-0.2, 0.14, -0.14, 0.06);
  shape.closePath();

  const depth = 0.08;
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.012,
    bevelSegments: 2,
    curveSegments: 10,
  });
  geo.translate(0, 0, -depth / 2);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  cachedKnightManeGeo = geo;
  return geo;
}

/* -------------------------------------------------------------------------- */
/*                         Sculpted Staunton 3D Piece                         */
/* -------------------------------------------------------------------------- */

interface StauntonMeshProps {
  type: PieceType;
  color: PieceColor;
  knightFacingY: number;
}

function PieceBase({
  radius,
  height,
  mainColor,
  accentColor,
  goldColor,
}: {
  radius: number;
  height: number;
  mainColor: string;
  accentColor: string;
  goldColor: string;
}) {
  const isLight = mainColor === IVORY_COLOR;
  const roughness = isLight ? 0.28 : 0.24;
  const metalness = isLight ? 0.06 : 0.24;

  return (
    <group>
      {/* Weighted pedestal foot */}
      <mesh position={[0, height * 0.28, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[radius * 0.94, radius, height * 0.56, 26]} />
        <meshStandardMaterial color={mainColor} roughness={roughness} metalness={metalness} />
      </mesh>
      {/* Brushed gold base trim ring */}
      <mesh position={[0, height * 0.12, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[radius * 0.985, 0.016, 10, 32]} />
        <meshStandardMaterial color={goldColor} metalness={0.84} roughness={0.24} />
      </mesh>
      {/* Stepped upper foot bevel */}
      <mesh position={[0, height * 0.72, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[radius * 0.72, radius * 0.9, height * 0.34, 24]} />
        <meshStandardMaterial color={accentColor} roughness={roughness + 0.04} metalness={metalness} />
      </mesh>
      {/* Upper rim ring */}
      <mesh position={[0, height * 0.9, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[radius * 0.71, 0.02, 8, 28]} />
        <meshStandardMaterial color={mainColor} roughness={roughness} metalness={metalness} />
      </mesh>
    </group>
  );
}

const StauntonPieceGeometry = React.memo(function StauntonPieceGeometry({
  type,
  color,
  knightFacingY,
}: StauntonMeshProps) {
  const isWhite = color === 'w';
  const main = isWhite ? IVORY_COLOR : OBSIDIAN_COLOR;
  const accent = isWhite ? IVORY_ACCENT : OBSIDIAN_ACCENT;
  const gold = isWhite ? GOLD_TRIM : GOLD_TRIM_DARK;
  const roughness = isWhite ? 0.28 : 0.24;
  const metalness = isWhite ? 0.06 : 0.24;

  const knightHeadGeo = useMemo(() => (type === 'n' ? getKnightHeadGeometry() : null), [type]);
  const knightManeGeo = useMemo(() => (type === 'n' ? getKnightManeGeometry() : null), [type]);

  if (type === 'p') {
    return (
      <group>
        <PieceBase radius={0.265} height={0.14} mainColor={main} accentColor={accent} goldColor={gold} />
        {/* Tapered stem */}
        <mesh position={[0, 0.31, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.09, 0.17, 0.36, 22]} />
          <meshStandardMaterial color={main} roughness={roughness} metalness={metalness} />
        </mesh>
        {/* Neck collar */}
        <mesh position={[0, 0.49, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.145, 0.125, 0.045, 22]} />
          <meshStandardMaterial color={accent} roughness={roughness} metalness={metalness} />
        </mesh>
        {/* Classic sphere head */}
        <mesh position={[0, 0.615, 0]} castShadow receiveShadow>
          <sphereGeometry args={[0.135, 22, 18]} />
          <meshStandardMaterial color={main} roughness={roughness - 0.04} metalness={metalness} />
        </mesh>
      </group>
    );
  }

  if (type === 'r') {
    const merlons = 6;
    return (
      <group>
        <PieceBase radius={0.295} height={0.155} mainColor={main} accentColor={accent} goldColor={gold} />
        {/* Castle column */}
        <mesh position={[0, 0.4, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.175, 0.215, 0.5, 24]} />
          <meshStandardMaterial color={main} roughness={roughness} metalness={metalness} />
        </mesh>
        {/* Corbel ring under parapet */}
        <mesh position={[0, 0.65, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.235, 0.18, 0.075, 24]} />
          <meshStandardMaterial color={accent} roughness={roughness} metalness={metalness} />
        </mesh>
        {/* Turret crown body */}
        <mesh position={[0, 0.72, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.235, 0.235, 0.085, 24]} />
          <meshStandardMaterial color={main} roughness={roughness} metalness={metalness} />
        </mesh>
        {/* Recessed dark turret top floor */}
        <mesh position={[0, 0.764, 0]} receiveShadow>
          <cylinderGeometry args={[0.165, 0.165, 0.012, 20]} />
          <meshStandardMaterial color={isWhite ? '#c9bfab' : '#0f172a'} roughness={0.6} metalness={0.1} />
        </mesh>
        {/* 6 crenellation merlons */}
        {Array.from({ length: merlons }).map((_, i) => {
          const angle = (i / merlons) * Math.PI * 2;
          const r = 0.195;
          return (
            <mesh
              key={i}
              position={[Math.cos(angle) * r, 0.815, Math.sin(angle) * r]}
              rotation={[0, -angle, 0]}
              castShadow
              receiveShadow
            >
              <boxGeometry args={[0.075, 0.105, 0.105]} />
              <meshStandardMaterial color={main} roughness={roughness} metalness={metalness} />
            </mesh>
          );
        })}
      </group>
    );
  }

  if (type === 'n') {
    return (
      <group>
        <PieceBase radius={0.295} height={0.16} mainColor={main} accentColor={accent} goldColor={gold} />
        {/* Knight pedestal collar */}
        <mesh position={[0, 0.205, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.205, 0.225, 0.095, 22]} />
          <meshStandardMaterial color={accent} roughness={roughness} metalness={metalness} />
        </mesh>
        {/* Sculpted horse head/neck facing opponent */}
        <group position={[0, 0.23, 0]} rotation={[0, knightFacingY, 0]} scale={[1.1, 1.12, 1.05]}>
          {knightHeadGeo && (
            <mesh geometry={knightHeadGeo} castShadow receiveShadow>
              <meshStandardMaterial color={main} roughness={roughness - 0.03} metalness={metalness} />
            </mesh>
          )}
          {knightManeGeo && (
            <mesh geometry={knightManeGeo} castShadow receiveShadow>
              <meshStandardMaterial color={accent} roughness={roughness + 0.05} metalness={metalness} />
            </mesh>
          )}
          {/* Subtle gold bridle crest trim */}
          <mesh position={[0, 0.28, 0.12]} rotation={[0.4, 0, 0]}>
            <boxGeometry args={[0.23, 0.022, 0.02]} />
            <meshStandardMaterial color={gold} metalness={0.82} roughness={0.26} />
          </mesh>
          {/* Crisp sculpted eyes */}
          <mesh position={[-0.125, 0.43, 0.08]}>
            <sphereGeometry args={[0.022, 10, 10]} />
            <meshStandardMaterial color={isWhite ? '#1e2433' : '#e8e0cc'} roughness={0.2} metalness={0.3} />
          </mesh>
          <mesh position={[0.125, 0.43, 0.08]}>
            <sphereGeometry args={[0.022, 10, 10]} />
            <meshStandardMaterial color={isWhite ? '#1e2433' : '#e8e0cc'} roughness={0.2} metalness={0.3} />
          </mesh>
        </group>
      </group>
    );
  }

  if (type === 'b') {
    return (
      <group>
        <PieceBase radius={0.295} height={0.16} mainColor={main} accentColor={accent} goldColor={gold} />
        {/* Slender tapered body */}
        <mesh position={[0, 0.41, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.105, 0.195, 0.52, 24]} />
          <meshStandardMaterial color={main} roughness={roughness} metalness={metalness} />
        </mesh>
        {/* Double collar */}
        <mesh position={[0, 0.65, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.145, 0.028, 10, 24]} />
          <meshStandardMaterial color={accent} roughness={roughness} metalness={metalness} />
        </mesh>
        <mesh position={[0, 0.695, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.12, 0.016, 8, 24]} />
          <meshStandardMaterial color={gold} metalness={0.82} roughness={0.26} />
        </mesh>
        {/* Elongated mitre head */}
        <mesh position={[0, 0.85, 0]} scale={[1, 1.38, 1]} castShadow receiveShadow>
          <sphereGeometry args={[0.14, 24, 20]} />
          <meshStandardMaterial color={main} roughness={roughness - 0.04} metalness={metalness} />
        </mesh>
        {/* Subtle mitre cleft notch accent */}
        <mesh position={[0.075, 0.88, 0.085]} rotation={[0.2, 0.6, -0.58]}>
          <boxGeometry args={[0.022, 0.14, 0.05]} />
          <meshStandardMaterial color={isWhite ? '#b5a892' : '#0f172a'} roughness={0.65} metalness={0.1} />
        </mesh>
        {/* Top finial ball */}
        <mesh position={[0, 1.06, 0]} castShadow receiveShadow>
          <sphereGeometry args={[0.048, 14, 14]} />
          <meshStandardMaterial color={gold} metalness={0.82} roughness={0.25} />
        </mesh>
      </group>
    );
  }

  if (type === 'q') {
    const spikes = 8;
    return (
      <group>
        <PieceBase radius={0.315} height={0.175} mainColor={main} accentColor={accent} goldColor={gold} />
        {/* Tall flared royal body */}
        <mesh position={[0, 0.48, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.125, 0.22, 0.64, 26]} />
          <meshStandardMaterial color={main} roughness={roughness} metalness={metalness} />
        </mesh>
        {/* Waist collar */}
        <mesh position={[0, 0.78, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.175, 0.032, 10, 28]} />
          <meshStandardMaterial color={accent} roughness={roughness} metalness={metalness} />
        </mesh>
        {/* Thin gold royal collar ring */}
        <mesh position={[0, 0.825, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.155, 0.014, 8, 28]} />
          <meshStandardMaterial color={gold} metalness={0.85} roughness={0.22} />
        </mesh>
        {/* Flared coronet cup */}
        <mesh position={[0, 0.94, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.23, 0.145, 0.2, 26]} />
          <meshStandardMaterial color={main} roughness={roughness - 0.03} metalness={metalness} />
        </mesh>
        {/* Inner crown dome */}
        <mesh position={[0, 1.03, 0]} scale={[1, 0.72, 1]} castShadow receiveShadow>
          <sphereGeometry args={[0.165, 22, 16]} />
          <meshStandardMaterial color={accent} roughness={roughness} metalness={metalness} />
        </mesh>
        {/* Spiked coronet points with pearl tips */}
        {Array.from({ length: spikes }).map((_, i) => {
          const angle = (i / spikes) * Math.PI * 2;
          const r = 0.205;
          return (
            <group
              key={i}
              position={[Math.cos(angle) * r, 1.04, Math.sin(angle) * r]}
              rotation={[Math.sin(angle) * 0.22, 0, -Math.cos(angle) * 0.22]}
            >
              <mesh position={[0, 0.045, 0]} castShadow>
                <coneGeometry args={[0.042, 0.1, 10]} />
                <meshStandardMaterial color={main} roughness={roughness} metalness={metalness} />
              </mesh>
              <mesh position={[0, 0.1, 0]} castShadow>
                <sphereGeometry args={[0.025, 10, 10]} />
                <meshStandardMaterial color={gold} metalness={0.84} roughness={0.22} />
              </mesh>
            </group>
          );
        })}
        {/* Top royal orb finial */}
        <mesh position={[0, 1.185, 0]} castShadow receiveShadow>
          <sphereGeometry args={[0.056, 16, 16]} />
          <meshStandardMaterial color={gold} metalness={0.86} roughness={0.2} />
        </mesh>
      </group>
    );
  }

  // King ('k') — tallest regal silhouette with 3D cross finial
  return (
    <group>
      <PieceBase radius={0.325} height={0.185} mainColor={main} accentColor={accent} goldColor={gold} />
      {/* Stately flared column */}
      <mesh position={[0, 0.53, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.135, 0.23, 0.72, 26]} />
        <meshStandardMaterial color={main} roughness={roughness} metalness={metalness} />
      </mesh>
      {/* Double royal collar */}
      <mesh position={[0, 0.87, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.19, 0.034, 10, 28]} />
        <meshStandardMaterial color={accent} roughness={roughness} metalness={metalness} />
      </mesh>
      <mesh position={[0, 0.925, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.17, 0.017, 8, 28]} />
        <meshStandardMaterial color={gold} metalness={0.86} roughness={0.22} />
      </mesh>
      {/* Flared imperial crown cup */}
      <mesh position={[0, 1.05, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.215, 0.148, 0.22, 26]} />
        <meshStandardMaterial color={main} roughness={roughness - 0.03} metalness={metalness} />
      </mesh>
      {/* Rounded crown dome */}
      <mesh position={[0, 1.155, 0]} scale={[1, 0.65, 1]} castShadow receiveShadow>
        <sphereGeometry args={[0.19, 24, 16]} />
        <meshStandardMaterial color={main} roughness={roughness - 0.03} metalness={metalness} />
      </mesh>
      {/* Gold crown band */}
      <mesh position={[0, 1.135, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.205, 0.015, 8, 28]} />
        <meshStandardMaterial color={gold} metalness={0.86} roughness={0.22} />
      </mesh>
      {/* 3D Cross finial */}
      <group position={[0, 1.32, 0]}>
        {/* Vertical arm */}
        <mesh castShadow receiveShadow>
          <boxGeometry args={[0.058, 0.22, 0.052]} />
          <meshStandardMaterial color={gold} metalness={0.88} roughness={0.2} />
        </mesh>
        {/* Horizontal arm */}
        <mesh position={[0, 0.035, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.165, 0.055, 0.052]} />
          <meshStandardMaterial color={gold} metalness={0.88} roughness={0.2} />
        </mesh>
        {/* Center boss jewel */}
        <mesh position={[0, 0.035, 0]}>
          <sphereGeometry args={[0.034, 10, 10]} />
          <meshStandardMaterial color={isWhite ? '#fff8dc' : '#f59e0b'} metalness={0.65} roughness={0.18} />
        </mesh>
      </group>
    </group>
  );
});

/* -------------------------------------------------------------------------- */
/*                         Animated Piece Wrapper                             */
/* -------------------------------------------------------------------------- */

interface ChessPiece3DProps {
  sq: number;
  piece: Piece;
  x: number;
  z: number;
  flipped: boolean;
  isSelected: boolean;
  canInteract: boolean;
  onSquareClick: (sq: number) => void;
  onHoverChange: (sq: number | null) => void;
}

function ChessPiece3D({
  sq,
  piece,
  x,
  z,
  flipped,
  isSelected,
  canInteract,
  onSquareClick,
  onHoverChange,
}: ChessPiece3DProps) {
  const [hovered, setHovered] = useState(false);
  // IMPORTANT: Never bind JSX `position` on this animated group ref!
  const animRef = useRef<THREE.Group | null>(null);
  const knightFacingY = (piece.color === 'w') !== flipped ? Math.PI : 0;

  useFrame(({ clock }, delta) => {
    if (!animRef.current) return;
    const t = clock.getElapsedTime();
    const targetY = isSelected
      ? (0.28 + Math.sin(t * 4.5) * 0.045) * PIECE_SCALE
      : hovered && canInteract
        ? 0.08 * PIECE_SCALE
        : 0;
    const targetScale = PIECE_SCALE * (isSelected ? 1.07 : hovered && canInteract ? 1.03 : 1);
    const lerp = Math.min(1, delta * 14);
    animRef.current.position.y += (targetY - animRef.current.position.y) * lerp;
    const s = animRef.current.scale.x + (targetScale - animRef.current.scale.x) * lerp;
    animRef.current.scale.set(s, s, s);
  });

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    onSquareClick(sq);
  };

  return (
    <group position={[x, BOARD_TOP_Y, z]}>
      <group
        ref={animRef}
        scale={[PIECE_SCALE, PIECE_SCALE, PIECE_SCALE]}
        onClick={handleClick}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHovered(true);
          if (canInteract) onHoverChange(sq);
        }}
        onPointerOut={(e) => {
          e.stopPropagation();
          setHovered(false);
          onHoverChange(null);
        }}
      >
        <StauntonPieceGeometry type={piece.type} color={piece.color} knightFacingY={knightFacingY} />
      </group>
    </group>
  );
}

/* -------------------------------------------------------------------------- */
/*                      Pulsing Move / Check Indicators                       */
/* -------------------------------------------------------------------------- */

function LegalMoveDisc({ x, z }: { x: number; z: number }) {
  const matRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const meshRef = useRef<THREE.Mesh | null>(null);

  useFrame(({ clock }) => {
    const pulse = 0.5 + 0.5 * Math.sin(clock.getElapsedTime() * 4.2);
    if (meshRef.current) {
      const s = 0.92 + pulse * 0.16;
      meshRef.current.scale.set(s, s, 1);
    }
    if (matRef.current) {
      matRef.current.opacity = 0.58 + pulse * 0.28;
    }
  });

  return (
    <group position={[x, BOARD_TOP_Y + 0.012, z]}>
      <mesh ref={meshRef} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.165 * PIECE_SCALE, 28]} />
        <meshBasicMaterial
          ref={matRef}
          color="#00e5ff"
          transparent
          opacity={0.76}
          depthWrite={false}
        />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.175 * PIECE_SCALE, 0.22 * PIECE_SCALE, 28]} />
        <meshBasicMaterial color="#67e8f9" transparent opacity={0.48} depthWrite={false} />
      </mesh>
    </group>
  );
}

function CaptureHaloRing({ x, z }: { x: number; z: number }) {
  const ringRef = useRef<THREE.Mesh | null>(null);
  const matRef = useRef<THREE.MeshBasicMaterial | null>(null);

  useFrame(({ clock }) => {
    const pulse = 0.5 + 0.5 * Math.sin(clock.getElapsedTime() * 5);
    if (ringRef.current) {
      const s = 0.96 + pulse * 0.09;
      ringRef.current.scale.set(s, s, 1);
    }
    if (matRef.current) {
      matRef.current.opacity = 0.65 + pulse * 0.3;
    }
  });

  return (
    <group position={[x, BOARD_TOP_Y + 0.014, z]}>
      <mesh ref={ringRef} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.31 * PIECE_SCALE, 0.405 * PIECE_SCALE, 32]} />
        <meshBasicMaterial
          ref={matRef}
          color="#ff5a7a"
          transparent
          opacity={0.85}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}

function CheckPulseRing({ x, z }: { x: number; z: number }) {
  const ringRef = useRef<THREE.Mesh | null>(null);
  const matRef = useRef<THREE.MeshBasicMaterial | null>(null);

  useFrame(({ clock }) => {
    const pulse = 0.5 + 0.5 * Math.sin(clock.getElapsedTime() * 6.4);
    if (ringRef.current) {
      const s = 0.94 + pulse * 0.14;
      ringRef.current.scale.set(s, s, 1);
    }
    if (matRef.current) {
      matRef.current.opacity = 0.55 + pulse * 0.4;
    }
  });

  return (
    <group position={[x, BOARD_TOP_Y + 0.016, z]}>
      <mesh ref={ringRef} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.305 * PIECE_SCALE, 0.425 * PIECE_SCALE, 36]} />
        <meshBasicMaterial
          ref={matRef}
          color="#ff2e58"
          transparent
          opacity={0.85}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[SQ_SIZE - 0.02, SQ_SIZE - 0.02]} />
        <meshBasicMaterial color="#ff2e58" transparent opacity={0.22} depthWrite={false} />
      </mesh>
    </group>
  );
}

/* -------------------------------------------------------------------------- */
/*                       Beveled Wooden Board & Coords                        */
/* -------------------------------------------------------------------------- */

function BoardFrameAndCoords({ flipped }: { flipped: boolean }) {
  const coordTextures = useMemo(() => {
    const files: Array<{ label: string; tex: THREE.CanvasTexture | null }> = [];
    const ranks: Array<{ label: string; tex: THREE.CanvasTexture | null }> = [];

    for (let i = 0; i < 8; i++) {
      const fChar = FILES[i].toUpperCase();
      files.push({
        label: fChar,
        tex: makeTextLabelTexture({
          text: fChar,
          width: 64,
          height: 64,
          background: 'rgba(0,0,0,0)',
          textColor: '#e8d8b6',
          borderWidth: 0,
          borderRadius: 0,
          fontSize: 38,
          fontWeight: 800,
          cacheKey: `chess-coord-file-${fChar}`,
        }),
      });
      const rChar = String(8 - i);
      ranks.push({
        label: rChar,
        tex: makeTextLabelTexture({
          text: rChar,
          width: 64,
          height: 64,
          background: 'rgba(0,0,0,0)',
          textColor: '#e8d8b6',
          borderWidth: 0,
          borderRadius: 0,
          fontSize: 38,
          fontWeight: 800,
          cacheKey: `chess-coord-rank-${rChar}`,
        }),
      });
    }
    return { files, ranks };
  }, []);

  const halfGrid = GRID_SPAN / 2;
  const frameMid = halfGrid + FRAME_WIDTH / 2;
  const inlayOffset = halfGrid + 0.02;
  const inlayLen = GRID_SPAN + 0.08;
  const coordOffset = halfGrid + FRAME_WIDTH * 0.52;
  const cornerPos = halfGrid + FRAME_WIDTH * 0.56;

  return (
    <group>
      {/* Lower stepped dark mahogany plinth */}
      <mesh position={[0, 0.04, 0]} castShadow receiveShadow>
        <boxGeometry args={[OUTER_FRAME + 0.2, 0.08, OUTER_FRAME + 0.2]} />
        <meshStandardMaterial color={MAHOGANY_PLINTH} roughness={0.5} metalness={0.08} />
      </mesh>

      {/* Main mahogany board body (top flush with BOARD_BASE_H) */}
      <mesh position={[0, 0.08 + (BOARD_BASE_H - 0.08) / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[OUTER_FRAME, BOARD_BASE_H - 0.08, OUTER_FRAME]} />
        <meshStandardMaterial color={MAHOGANY_TOP} roughness={0.38} metalness={0.08} />
      </mesh>

      {/* Dark backing plate under the 64 raised tiles so seams look inlaid */}
      <mesh position={[0, BOARD_BASE_H + TILE_H / 2 - 0.004, 0]} receiveShadow>
        <boxGeometry args={[GRID_SPAN + 0.03, TILE_H - 0.006, GRID_SPAN + 0.03]} />
        <meshStandardMaterial color="#1f140e" roughness={0.7} metalness={0.05} />
      </mesh>

      {/* Raised beveled mahogany border frame (4 sides) */}
      <mesh position={[0, BOARD_BASE_H + 0.022, -frameMid]} castShadow receiveShadow>
        <boxGeometry args={[OUTER_FRAME, 0.044, FRAME_WIDTH]} />
        <meshStandardMaterial color={MAHOGANY_TOP} roughness={0.34} metalness={0.1} />
      </mesh>
      <mesh position={[0, BOARD_BASE_H + 0.022, frameMid]} castShadow receiveShadow>
        <boxGeometry args={[OUTER_FRAME, 0.044, FRAME_WIDTH]} />
        <meshStandardMaterial color={MAHOGANY_TOP} roughness={0.34} metalness={0.1} />
      </mesh>
      <mesh position={[-frameMid, BOARD_BASE_H + 0.022, 0]} castShadow receiveShadow>
        <boxGeometry args={[FRAME_WIDTH, 0.044, GRID_SPAN]} />
        <meshStandardMaterial color={MAHOGANY_TOP} roughness={0.34} metalness={0.1} />
      </mesh>
      <mesh position={[frameMid, BOARD_BASE_H + 0.022, 0]} castShadow receiveShadow>
        <boxGeometry args={[FRAME_WIDTH, 0.044, GRID_SPAN]} />
        <meshStandardMaterial color={MAHOGANY_TOP} roughness={0.34} metalness={0.1} />
      </mesh>

      {/* Brushed brass inlay strip framing the 8×8 grid */}
      <mesh position={[0, BOARD_TOP_Y - 0.003, -inlayOffset]} receiveShadow>
        <boxGeometry args={[inlayLen, 0.01, 0.024]} />
        <meshStandardMaterial color={BRASS_COLOR} metalness={0.82} roughness={0.25} />
      </mesh>
      <mesh position={[0, BOARD_TOP_Y - 0.003, inlayOffset]} receiveShadow>
        <boxGeometry args={[inlayLen, 0.01, 0.024]} />
        <meshStandardMaterial color={BRASS_COLOR} metalness={0.82} roughness={0.25} />
      </mesh>
      <mesh position={[-inlayOffset, BOARD_TOP_Y - 0.003, 0]} receiveShadow>
        <boxGeometry args={[0.024, 0.01, inlayLen]} />
        <meshStandardMaterial color={BRASS_COLOR} metalness={0.82} roughness={0.25} />
      </mesh>
      <mesh position={[inlayOffset, BOARD_TOP_Y - 0.003, 0]} receiveShadow>
        <boxGeometry args={[0.024, 0.01, inlayLen]} />
        <meshStandardMaterial color={BRASS_COLOR} metalness={0.82} roughness={0.25} />
      </mesh>

      {/* Subtle brass corner studs */}
      {[
        [-cornerPos, -cornerPos],
        [cornerPos, -cornerPos],
        [-cornerPos, cornerPos],
        [cornerPos, cornerPos],
      ].map(([cx, cz], idx) => (
        <mesh key={idx} position={[cx, BOARD_BASE_H + 0.05, cz]} castShadow>
          <cylinderGeometry args={[0.038, 0.048, 0.016, 16]} />
          <meshStandardMaterial color={BRASS_COLOR} metalness={0.86} roughness={0.22} />
        </mesh>
      ))}

      {/* Crisp file coordinates (a–h) along South & North borders */}
      {coordTextures.files.map(({ label, tex }, col) => {
        if (!tex) return null;
        const x = (flipped ? 3.5 - col : col - 3.5) * SQ_SIZE;
        return (
          <React.Fragment key={`file-${label}`}>
            <mesh position={[x, BOARD_BASE_H + 0.047, coordOffset]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[0.19, 0.19]} />
              <meshBasicMaterial map={tex} transparent depthWrite={false} />
            </mesh>
            <mesh position={[x, BOARD_BASE_H + 0.047, -coordOffset]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[0.19, 0.19]} />
              <meshBasicMaterial map={tex} transparent depthWrite={false} opacity={0.78} />
            </mesh>
          </React.Fragment>
        );
      })}

      {/* Crisp rank coordinates (1–8) along West & East borders */}
      {coordTextures.ranks.map(({ label, tex }, row) => {
        if (!tex) return null;
        const z = (flipped ? 3.5 - row : row - 3.5) * SQ_SIZE;
        return (
          <React.Fragment key={`rank-${label}`}>
            <mesh position={[-coordOffset, BOARD_BASE_H + 0.047, z]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[0.19, 0.19]} />
              <meshBasicMaterial map={tex} transparent depthWrite={false} />
            </mesh>
            <mesh position={[coordOffset, BOARD_BASE_H + 0.047, z]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[0.19, 0.19]} />
              <meshBasicMaterial map={tex} transparent depthWrite={false} opacity={0.78} />
            </mesh>
          </React.Fragment>
        );
      })}
    </group>
  );
}

/* -------------------------------------------------------------------------- */
/*                     Vintage Dual-Display ChessClock3D                      */
/* -------------------------------------------------------------------------- */

function roundRectPath(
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

interface ChessClock3DProps {
  position: [number, number, number];
  rotationY?: number;
  whiteTimeText: string;
  blackTimeText: string;
  activeColor: PieceColor | null;
  whiteUrgent: boolean;
  blackUrgent: boolean;
  whiteLabel: string;
  blackLabel: string;
}

function drawClockFace(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  opts: {
    whiteTimeText: string;
    blackTimeText: string;
    activeColor: PieceColor | null;
    whiteUrgent: boolean;
    blackUrgent: boolean;
    whiteLabel: string;
    blackLabel: string;
  },
): void {
  const {
    whiteTimeText,
    blackTimeText,
    activeColor,
    whiteUrgent,
    blackUrgent,
    whiteLabel,
    blackLabel,
  } = opts;

  // Deep walnut instrument plate background
  ctx.fillStyle = '#18110c';
  ctx.fillRect(0, 0, w, h);

  // Subtle brushed metal sheen lines
  ctx.fillStyle = 'rgba(255, 224, 163, 0.03)';
  for (let y = 10; y < h; y += 14) {
    ctx.fillRect(0, y, w, 1);
  }

  // Outer antique brass bezel frame
  roundRectPath(ctx, 8, 8, w - 16, h - 16, 18);
  ctx.strokeStyle = '#c9a24b';
  ctx.lineWidth = 5;
  ctx.stroke();

  const padX = 24;
  const gap = 22;
  const winW = (w - padX * 2 - gap) / 2;
  const winH = h - 48;
  const winY = 24;
  const font = 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
  const labelFont = 'ui-sans-serif, system-ui, -apple-system, sans-serif';

  const drawWindow = (
    x: number,
    sideLabel: string,
    timeText: string,
    isActive: boolean,
    isUrgent: boolean,
    isLightSide: boolean,
  ) => {
    // Window recess shadow
    roundRectPath(ctx, x - 3, winY - 3, winW + 6, winH + 6, 14);
    ctx.fillStyle = '#0c0806';
    ctx.fill();

    // LCD / brass dial background
    roundRectPath(ctx, x, winY, winW, winH, 12);
    if (isUrgent) {
      const grad = ctx.createLinearGradient(0, winY, 0, winY + winH);
      grad.addColorStop(0, '#59161b');
      grad.addColorStop(1, '#360c10');
      ctx.fillStyle = grad;
    } else if (isActive) {
      const grad = ctx.createLinearGradient(0, winY, 0, winY + winH);
      grad.addColorStop(0, '#f5ecd2');
      grad.addColorStop(1, '#dfd1aa');
      ctx.fillStyle = grad;
    } else {
      const grad = ctx.createLinearGradient(0, winY, 0, winY + winH);
      grad.addColorStop(0, '#2b241b');
      grad.addColorStop(1, '#1d1812');
      ctx.fillStyle = grad;
    }
    ctx.fill();

    // Window trim border
    roundRectPath(ctx, x + 2, winY + 2, winW - 4, winH - 4, 10);
    ctx.strokeStyle = isUrgent ? '#ff6b6b' : isActive ? '#d4af37' : '#7b653c';
    ctx.lineWidth = isUrgent || isActive ? 4 : 2.5;
    ctx.stroke();

    // Piece color swatch dot + side label (W / B)
    const dotX = x + 24;
    const dotY = winY + 29;
    ctx.beginPath();
    ctx.arc(dotX, dotY, 8.5, 0, Math.PI * 2);
    ctx.fillStyle = isLightSide ? '#f7f4ec' : '#181e29';
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = isLightSide ? '#2b1e12' : '#d8c390';
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = `900 22px ${labelFont}`;
    ctx.fillStyle = isUrgent ? '#ffb3b3' : isActive ? '#2d1e10' : '#bda982';
    ctx.fillText(sideLabel, dotX + 16, dotY + 1);

    // Active running indicator pill
    if (isActive) {
      const badgeText = isUrgent ? 'LOW' : 'RUN';
      ctx.font = `900 16px ${labelFont}`;
      const bw = 54;
      const bh = 24;
      const bx = x + winW - bw - 14;
      const by = dotY - bh / 2;
      roundRectPath(ctx, bx, by, bw, bh, 12);
      ctx.fillStyle = isUrgent ? '#ff4d6d' : '#1e5c45';
      ctx.fill();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fff8ee';
      ctx.fillText(badgeText, bx + bw / 2, by + bh / 2 + 1);
    }

    // Crisp tabular MM:SS clock digits
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 66px ${font}`;
    ctx.fillStyle = isUrgent ? '#ffe3e3' : isActive ? '#17110b' : '#cbb890';
    ctx.fillText(timeText, x + winW / 2, winY + winH * 0.62, winW - 22);
  };

  drawWindow(padX, whiteLabel, whiteTimeText, activeColor === 'w', whiteUrgent, true);

  // Brass vertical divider bar between W and B faces
  const divX = w / 2 - 2;
  ctx.fillStyle = '#9e7d34';
  ctx.fillRect(divX, 26, 4, h - 52);

  drawWindow(padX + winW + gap, blackLabel, blackTimeText, activeColor === 'b', blackUrgent, false);
}

function ChessClock3D({
  position,
  rotationY = -0.28,
  whiteTimeText,
  blackTimeText,
  activeColor,
  whiteUrgent,
  blackUrgent,
  whiteLabel,
  blackLabel,
}: ChessClock3DProps): React.ReactElement {
  // Single reusable canvas + CanvasTexture for zero memory leaks across live second ticks
  const clockAssets = useMemo(() => {
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 224;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return { canvas, ctx, texture };
  }, []);

  useEffect(() => {
    return () => {
      clockAssets?.texture.dispose();
    };
  }, [clockAssets]);

  useEffect(() => {
    if (!clockAssets) return;
    drawClockFace(clockAssets.ctx, clockAssets.canvas.width, clockAssets.canvas.height, {
      whiteTimeText,
      blackTimeText,
      activeColor,
      whiteUrgent,
      blackUrgent,
      whiteLabel,
      blackLabel,
    });
    clockAssets.texture.needsUpdate = true;
  }, [
    clockAssets,
    whiteTimeText,
    blackTimeText,
    activeColor,
    whiteUrgent,
    blackUrgent,
    whiteLabel,
    blackLabel,
  ]);

  // IMPORTANT: Never bind JSX `rotation` on this animated rocker ref!
  const rockerRef = useRef<THREE.Group | null>(null);
  const whiteUrgentMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const blackUrgentMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const faceMatRef = useRef<THREE.MeshStandardMaterial | null>(null);

  useFrame(({ clock }, delta) => {
    const t = clock.getElapsedTime();
    if (rockerRef.current) {
      // Negative Z tilts left (White) up and right (Black) down; positive Z tilts right (Black) up.
      const targetTiltZ = activeColor === 'w' ? -0.15 : activeColor === 'b' ? 0.15 : 0;
      const alpha = 1 - Math.exp(-16 * Math.min(delta, 0.05));
      rockerRef.current.rotation.z += (targetTiltZ - rockerRef.current.rotation.z) * alpha;
    }

    const urgentPulse = 0.5 + 0.5 * Math.sin(t * 7.2);
    if (whiteUrgentMatRef.current) {
      whiteUrgentMatRef.current.emissiveIntensity = whiteUrgent ? 1.15 + urgentPulse * 1.1 : 0;
    }
    if (blackUrgentMatRef.current) {
      blackUrgentMatRef.current.emissiveIntensity = blackUrgent ? 1.15 + urgentPulse * 1.1 : 0;
    }
    if (faceMatRef.current) {
      if (whiteUrgent || blackUrgent) {
        faceMatRef.current.emissive.set('#ff4d6d');
        faceMatRef.current.emissiveIntensity = 0.18 + urgentPulse * 0.24;
      } else if (activeColor !== null) {
        faceMatRef.current.emissive.set('#e8c97a');
        faceMatRef.current.emissiveIntensity = 0.14;
      } else {
        faceMatRef.current.emissive.set('#000000');
        faceMatRef.current.emissiveIntensity = 0;
      }
    }
  });

  const anyUrgent = whiteUrgent || blackUrgent;

  return (
    <group position={position} rotation={[0, rotationY, 0]} name="chess-clock-3d">
      {/* Grounded walnut plinth foot resting flush on y = 0 */}
      <mesh position={[0, 0.032, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.48, 0.064, 0.58]} />
        <meshStandardMaterial color="#25160e" roughness={0.5} metalness={0.08} />
      </mesh>
      {/* 4 antique brass corner foot pads */}
      {[
        [-0.64, -0.21],
        [0.64, -0.21],
        [-0.64, 0.21],
        [0.64, 0.21],
      ].map(([fx, fz], idx) => (
        <mesh key={idx} position={[fx, 0.012, fz]}>
          <cylinderGeometry args={[0.04, 0.045, 0.024, 12]} />
          <meshStandardMaterial color={BRASS_COLOR} metalness={0.82} roughness={0.26} />
        </mesh>
      ))}
      {/* Brass front plinth strip */}
      <mesh position={[0, 0.066, 0.265]}>
        <boxGeometry args={[1.38, 0.014, 0.02]} />
        <meshStandardMaterial
          color={anyUrgent ? '#ff6b6b' : '#c9a24b'}
          metalness={0.8}
          roughness={0.26}
          emissive={anyUrgent ? '#ff4d6d' : '#000000'}
          emissiveIntensity={anyUrgent ? 0.55 : 0}
        />
      </mesh>

      {/* Main carved walnut cabinet body */}
      <mesh position={[0, 0.34, -0.02]} castShadow receiveShadow>
        <boxGeometry args={[1.38, 0.56, 0.44]} />
        <meshStandardMaterial color="#422616" roughness={0.38} metalness={0.08} />
      </mesh>
      {/* Upper walnut crown molding */}
      <mesh position={[0, 0.635, -0.02]} castShadow receiveShadow>
        <boxGeometry args={[1.42, 0.045, 0.47]} />
        <meshStandardMaterial color="#341d10" roughness={0.42} metalness={0.08} />
      </mesh>
      {/* Side decorative brass inlay rails */}
      {[-0.695, 0.695].map((sx) => (
        <mesh key={sx} position={[sx, 0.34, -0.02]}>
          <boxGeometry args={[0.018, 0.42, 0.36]} />
          <meshStandardMaterial color="#b9923d" metalness={0.8} roughness={0.28} />
        </mesh>
      ))}

      {/* Angled brass bezel + live dual CanvasTexture clock face aimed at seated eye level */}
      <group position={[0, 0.355, 0.2]} rotation={[-0.36, 0, 0]}>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[1.34, 0.59, 0.06]} />
          <meshStandardMaterial color="#b9923d" metalness={0.82} roughness={0.26} />
        </mesh>
        <mesh position={[0, 0, 0.033]}>
          <planeGeometry args={[1.26, 0.55]} />
          <meshStandardMaterial
            ref={faceMatRef}
            map={clockAssets?.texture ?? undefined}
            color={clockAssets?.texture ? '#ffffff' : '#18110c'}
            roughness={0.38}
            metalness={0.08}
            emissive="#000000"
            emissiveIntensity={0}
          />
        </mesh>
        {/* Subtle pulsing coral beacon strips under each window when < 20s */}
        <mesh position={[-0.32, -0.285, 0.036]}>
          <boxGeometry args={[0.46, 0.024, 0.018]} />
          <meshStandardMaterial
            ref={whiteUrgentMatRef}
            color={whiteUrgent ? '#ff6b6b' : activeColor === 'w' ? '#10d9a0' : '#3d3022'}
            emissive={whiteUrgent ? '#ff3b5c' : activeColor === 'w' ? '#10d9a0' : '#000000'}
            emissiveIntensity={whiteUrgent ? 1.4 : activeColor === 'w' ? 0.65 : 0}
            roughness={0.28}
          />
        </mesh>
        <mesh position={[0.32, -0.285, 0.036]}>
          <boxGeometry args={[0.46, 0.024, 0.018]} />
          <meshStandardMaterial
            ref={blackUrgentMatRef}
            color={blackUrgent ? '#ff6b6b' : activeColor === 'b' ? '#10d9a0' : '#3d3022'}
            emissive={blackUrgent ? '#ff3b5c' : activeColor === 'b' ? '#10d9a0' : '#000000'}
            emissiveIntensity={blackUrgent ? 1.4 : activeColor === 'b' ? 0.65 : 0}
            roughness={0.28}
          />
        </mesh>
      </group>

      {/* Center pivot brass saddle on top of clock */}
      <mesh position={[0, 0.68, -0.02]} castShadow>
        <boxGeometry args={[0.14, 0.06, 0.16]} />
        <meshStandardMaterial color="#a68032" metalness={0.84} roughness={0.28} />
      </mesh>

      {/* Physical tilting brass rocker bar & plunger buttons (animated strictly via rockerRef) */}
      <group position={[0, 0.725, -0.02]}>
        <group ref={rockerRef}>
          {/* Connecting brass rocker lever */}
          <mesh castShadow receiveShadow>
            <boxGeometry args={[0.96, 0.032, 0.12]} />
            <meshStandardMaterial color="#c9a24b" metalness={0.85} roughness={0.22} />
          </mesh>
          {/* Pivot pin */}
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.022, 0.022, 0.15, 12]} />
            <meshStandardMaterial color="#e8c86a" metalness={0.9} roughness={0.18} />
          </mesh>
          {/* White (left) brass plunger button */}
          <group position={[-0.36, 0.048, 0]}>
            <mesh castShadow receiveShadow>
              <cylinderGeometry args={[0.145, 0.165, 0.075, 22]} />
              <meshStandardMaterial
                color={whiteUrgent ? '#ff6b6b' : activeColor === 'w' ? '#f0cf79' : '#9c7d3c'}
                metalness={0.82}
                roughness={0.22}
                emissive={whiteUrgent ? '#ff3b5c' : activeColor === 'w' ? '#f0cf79' : '#000000'}
                emissiveIntensity={whiteUrgent ? 0.55 : activeColor === 'w' ? 0.18 : 0}
              />
            </mesh>
            <mesh position={[0, 0.042, 0]}>
              <cylinderGeometry args={[0.1, 0.11, 0.018, 20]} />
              <meshStandardMaterial color={IVORY_COLOR} roughness={0.34} metalness={0.08} />
            </mesh>
          </group>
          {/* Black (right) brass plunger button */}
          <group position={[0.36, 0.048, 0]}>
            <mesh castShadow receiveShadow>
              <cylinderGeometry args={[0.145, 0.165, 0.075, 22]} />
              <meshStandardMaterial
                color={blackUrgent ? '#ff6b6b' : activeColor === 'b' ? '#f0cf79' : '#9c7d3c'}
                metalness={0.82}
                roughness={0.22}
                emissive={blackUrgent ? '#ff3b5c' : activeColor === 'b' ? '#f0cf79' : '#000000'}
                emissiveIntensity={blackUrgent ? 0.55 : activeColor === 'b' ? 0.18 : 0}
              />
            </mesh>
            <mesh position={[0, 0.042, 0]}>
              <cylinderGeometry args={[0.1, 0.11, 0.018, 20]} />
              <meshStandardMaterial color={OBSIDIAN_COLOR} roughness={0.3} metalness={0.28} />
            </mesh>
          </group>
        </group>
      </group>
    </group>
  );
}

/* -------------------------------------------------------------------------- */
/*                     Recessed Walnut Captured Pieces Trays                  */
/* -------------------------------------------------------------------------- */

const TRAY_W = 1.12;
const TRAY_D = 2.02;
const TRAY_WALL_T = 0.075;
const TRAY_BASE_H = 0.05;
const TRAY_WALL_H = 0.145;
const TRAY_FLOOR_Y = TRAY_BASE_H + 0.006;
const TRAY_PIECE_SCALE = 0.39;

interface SingleCapturedTrayProps {
  position: [number, number, number];
  pieces: PieceType[];
  pieceColor: PieceColor;
  label: string;
  lead: number;
  fillFromNorth: boolean;
}

function SingleCapturedTray({
  position,
  pieces,
  pieceColor,
  label,
  lead,
  fillFromNorth,
}: SingleCapturedTrayProps): React.ReactElement {
  const sortedPieces = useMemo(
    () => [...pieces].sort((a, b) => PIECE_SORT_ORDER[a] - PIECE_SORT_ORDER[b]).slice(0, 15),
    [pieces],
  );

  const labelText = lead > 0 ? `${label} +${lead}` : label;
  const labelTex = useMemo(
    () =>
      makeTextLabelTexture({
        text: labelText,
        width: 256,
        height: 64,
        background: '#1c120d',
        textColor: lead > 0 ? '#f0cf79' : '#d9c59d',
        borderColor: '#b9923d',
        borderWidth: 3,
        borderRadius: 10,
        fontSize: 30,
        fontWeight: 800,
        cacheKey: `chess-tray-label:${labelText}`,
      }),
    [labelText, lead],
  );

  const innerW = TRAY_W - TRAY_WALL_T * 2;
  const innerD = TRAY_D - TRAY_WALL_T * 2;
  const wallY = TRAY_WALL_H / 2;
  const knightFacingY = pieceColor === 'w' ? Math.PI : 0;

  return (
    <group position={position}>
      {/* Walnut tray base plate resting flush on y = 0 */}
      <mesh position={[0, TRAY_BASE_H / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[TRAY_W, TRAY_BASE_H, TRAY_D]} />
        <meshStandardMaterial color="#361f12" roughness={0.48} metalness={0.08} />
      </mesh>
      {/* Recessed dark emerald baize felt pocket floor */}
      <mesh position={[0, TRAY_BASE_H + 0.003, 0]} receiveShadow>
        <boxGeometry args={[innerW, 0.006, innerD]} />
        <meshStandardMaterial color="#122b23" roughness={0.92} metalness={0.02} />
      </mesh>

      {/* 4 raised beveled walnut rim walls forming the recessed pocket */}
      <mesh position={[0, wallY, -TRAY_D / 2 + TRAY_WALL_T / 2]} castShadow receiveShadow>
        <boxGeometry args={[TRAY_W, TRAY_WALL_H, TRAY_WALL_T]} />
        <meshStandardMaterial color="#462817" roughness={0.4} metalness={0.08} />
      </mesh>
      <mesh position={[0, wallY, TRAY_D / 2 - TRAY_WALL_T / 2]} castShadow receiveShadow>
        <boxGeometry args={[TRAY_W, TRAY_WALL_H, TRAY_WALL_T]} />
        <meshStandardMaterial color="#462817" roughness={0.4} metalness={0.08} />
      </mesh>
      <mesh position={[-TRAY_W / 2 + TRAY_WALL_T / 2, wallY, 0]} castShadow receiveShadow>
        <boxGeometry args={[TRAY_WALL_T, TRAY_WALL_H, innerD]} />
        <meshStandardMaterial color="#462817" roughness={0.4} metalness={0.08} />
      </mesh>
      <mesh position={[TRAY_W / 2 - TRAY_WALL_T / 2, wallY, 0]} castShadow receiveShadow>
        <boxGeometry args={[TRAY_WALL_T, TRAY_WALL_H, innerD]} />
        <meshStandardMaterial color="#462817" roughness={0.4} metalness={0.08} />
      </mesh>

      {/* Subtle brass inlay corner rivets */}
      {[
        [-TRAY_W / 2 + TRAY_WALL_T / 2, -TRAY_D / 2 + TRAY_WALL_T / 2],
        [TRAY_W / 2 - TRAY_WALL_T / 2, -TRAY_D / 2 + TRAY_WALL_T / 2],
        [-TRAY_W / 2 + TRAY_WALL_T / 2, TRAY_D / 2 - TRAY_WALL_T / 2],
        [TRAY_W / 2 - TRAY_WALL_T / 2, TRAY_D / 2 - TRAY_WALL_T / 2],
      ].map(([rx, rz], idx) => (
        <mesh key={idx} position={[rx, TRAY_WALL_H + 0.006, rz]}>
          <cylinderGeometry args={[0.02, 0.024, 0.012, 10]} />
          <meshStandardMaterial color={BRASS_COLOR} metalness={0.86} roughness={0.22} />
        </mesh>
      ))}

      {/* Angled brass nameplate strip on the south edge facing the seated player */}
      {labelTex && (
        <mesh position={[0, TRAY_WALL_H + 0.012, TRAY_D / 2 - 0.018]} rotation={[-0.78, 0, 0]}>
          <planeGeometry args={[0.88, 0.22]} />
          <meshStandardMaterial map={labelTex} roughness={0.5} metalness={0.18} />
        </mesh>
      )}

      {/* Neatly arranged scaled-down 3D Staunton silhouettes (3 × 5 = 15 max) */}
      {sortedPieces.map((pt, idx) => {
        const col = idx % 3;
        const row = Math.floor(idx / 3);
        const px = (col - 1) * 0.295;
        const pz = fillFromNorth ? -0.7 + row * 0.345 : 0.7 - row * 0.345;
        return (
          <group
            key={`${pt}-${idx}`}
            position={[px, TRAY_FLOOR_Y, pz]}
            scale={[TRAY_PIECE_SCALE, TRAY_PIECE_SCALE, TRAY_PIECE_SCALE]}
          >
            <StauntonPieceGeometry type={pt} color={pieceColor} knightFacingY={knightFacingY} />
          </group>
        );
      })}
    </group>
  );
}

function CapturedPiecesTrays3D({
  view,
  locale,
  flipped,
}: {
  view: ChessPlayerView;
  locale: 'id' | 'en';
  flipped: boolean;
}): React.ReactElement {
  const isEn = locale === 'en';
  const bottomColor: PieceColor = flipped ? 'b' : 'w';
  const topColor: PieceColor = flipped ? 'w' : 'b';

  const colorLabel = (c: PieceColor) =>
    c === 'w' ? (isEn ? 'WHITE' : 'PUTIH') : isEn ? 'BLACK' : 'HITAM';

  const leadFor = (c: PieceColor) =>
    c === 'w'
      ? Math.max(0, view.materialAdvantage)
      : Math.max(0, -view.materialAdvantage);

  return (
    <group position={[-3.7, 0, BOARD_Z_OFFSET]} name="captured-pieces-trays-3d">
      {/* Opponent's tray (north side): pieces captured by topColor (colored bottomColor) */}
      <SingleCapturedTray
        position={[0, 0, -1.2]}
        pieces={view.captured[topColor]}
        pieceColor={bottomColor}
        label={colorLabel(topColor)}
        lead={leadFor(topColor)}
        fillFromNorth={true}
      />
      {/* Player's tray (south side): pieces captured by bottomColor (colored topColor) */}
      <SingleCapturedTray
        position={[0, 0, 1.2]}
        pieces={view.captured[bottomColor]}
        pieceColor={topColor}
        label={colorLabel(bottomColor)}
        lead={leadFor(bottomColor)}
        fillFromNorth={false}
      />
    </group>
  );
}

/* -------------------------------------------------------------------------- */
/*                               Scene Export                                 */
/* -------------------------------------------------------------------------- */

export function ChessScene3D({
  view,
  locale,
  flipped,
  isMyTurn,
  isSpectator,
  selectedSq,
  legalTargetSet,
  topPlayer,
  whiteClockLabel,
  blackClockLabel,
  isWhiteLowClock,
  isBlackLowClock,
  topClockLabel,
  isTopLowClock,
  confirmResign,
  recenterKey,
  onSquareClick,
  onResignClick,
  onPointerMissed,
  fallback,
  onWebGLContextLost,
}: ChessScene3DProps): React.ReactElement {
  const [hoveredSq, setHoveredSq] = useState<number | null>(null);
  const isEn = locale === 'en';

  useEffect(() => {
    if (hoveredSq !== null) {
      document.body.style.cursor = 'pointer';
    } else {
      document.body.style.cursor = 'auto';
    }
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, [hoveredSq]);

  const squares = useMemo(() => {
    const list: Array<{
      sq: number;
      row: number;
      col: number;
      x: number;
      z: number;
      isLight: boolean;
    }> = [];
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 8; col++) {
        const sq = toSquare(row, col);
        const [x, z] = squareToWorld(row, col, flipped);
        list.push({
          sq,
          row,
          col,
          x,
          z,
          isLight: (row + col) % 2 === 0,
        });
      }
    }
    return list;
  }, [flipped]);

  const topInCheck = Boolean(topPlayer && view.inCheckColor === topPlayer.color);
  const canResign = !isSpectator && view.phase === 'playing';
  const activeClockColor = view.phase === 'playing' ? view.turnColor : null;

  return (
    <TabletopCanvas
      showCafeRoom={true}
      recenterKey={recenterKey}
      cameraPosition={[0, 4.75, 5.95]}
      cameraTarget={[0, 0.3, -0.35]}
      fov={43}
      backgroundColor="#120b08"
      fogNear={15}
      fogFar={36}
      minPolarAngle={0.28}
      maxPolarAngle={1.18}
      minAzimuthAngle={-0.82}
      maxAzimuthAngle={0.82}
      minDistance={4.2}
      maxDistance={13.5}
      height="100%"
      minHeight={360}
      fallback={fallback}
      onPointerMissed={onPointerMissed}
      onWebGLContextLost={onWebGLContextLost}
    >
      <TabletopSurface
        width={9.6}
        depth={9.4}
        feltColor="#0f3f32"
        feltBorderColor="#07261d"
        rimColor="#3f2514"
        brassColor={BRASS_COLOR}
        y={0}
      >
        {/* Seated 3D Opponent across the North edge in the parlor chair with diegetic plaque */}
        {topPlayer && (
          <SeatedAvatar3D
            position={[0, 0, -4.05]}
            rotationY={0}
            scale={0.9}
            diegetic={true}
            showNameplate={true}
            nickname={topPlayer.nickname}
            avatarConfig={topPlayer.avatarConfig}
            isBot={topPlayer.isBot}
            isActiveTurn={view.phase === 'playing' && view.turnColor === topPlayer.color}
            badge={topClockLabel}
            statusPill={topInCheck ? (isEn ? 'CHECK!' : 'SKAK!') : undefined}
            accentColor={isTopLowClock ? '#ff4d6d' : '#10d9a0'}
          />
        )}

        {/* Physical 3D Recessed Walnut Captured Pieces Trays along the left rim */}
        <CapturedPiecesTrays3D view={view} locale={locale} flipped={flipped} />

        {/* Physical 3D Vintage Dual-Display Wooden Chess Clock on the right rim */}
        <ChessClock3D
          position={[3.78, 0, -0.15]}
          rotationY={-0.28}
          whiteTimeText={whiteClockLabel}
          blackTimeText={blackClockLabel}
          activeColor={activeClockColor}
          whiteUrgent={isWhiteLowClock}
          blackUrgent={isBlackLowClock}
          whiteLabel={isEn ? 'W' : 'P'}
          blackLabel={isEn ? 'B' : 'H'}
        />

        {/* Physical 3D Resign Flag Token on the front-right rim */}
        {canResign && (
          <DiegeticButton3D
            position={[3.68, 0, 1.85]}
            rotation={[0, -0.22, 0]}
            width={1.16}
            depth={0.48}
            height={0.14}
            label={confirmResign ? 'CONFIRM?' : isEn ? 'RESIGN' : 'MENYERAH'}
            sublabel={confirmResign ? (isEn ? 'TAP AGAIN' : 'KLIK LAGI') : isEn ? 'FLAG' : 'KIBARKAN'}
            variant={confirmResign ? 'coral' : 'walnut'}
            active={confirmResign}
            onClick={onResignClick}
          />
        )}

        {/* Elevated Beveled Wooden Chess Board */}
        <group position={[0, 0, BOARD_Z_OFFSET]}>
          <BoardFrameAndCoords flipped={flipped} />

          {/* 64 Interactive Board Squares */}
          {squares.map(({ sq, x, z, isLight }) => {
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
            const canInteract =
              !isSpectator && isMyTurn && (isLegalTarget || (piece !== null && piece.color === view.myColor));

            const tileColor = isLight ? LIGHT_TILE_COLOR : DARK_TILE_COLOR;

            return (
              <React.Fragment key={sq}>
                {/* Raised Square Tile */}
                <mesh
                  position={[x, BOARD_BASE_H + TILE_H / 2, z]}
                  receiveShadow
                  onClick={(e) => {
                    e.stopPropagation();
                    onSquareClick(sq);
                  }}
                  onPointerOver={(e) => {
                    e.stopPropagation();
                    if (canInteract) setHoveredSq(sq);
                  }}
                  onPointerOut={(e) => {
                    e.stopPropagation();
                    setHoveredSq((prev) => (prev === sq ? null : prev));
                  }}
                >
                  <boxGeometry args={[SQ_SIZE - 0.008, TILE_H, SQ_SIZE - 0.008]} />
                  <meshStandardMaterial
                    color={tileColor}
                    roughness={isLight ? 0.36 : 0.42}
                    metalness={0.04}
                  />
                </mesh>

                {/* Last Move Warm Golden Amber Highlight */}
                {(isLastFrom || isLastTo) && !isSelected && (
                  <mesh position={[x, BOARD_TOP_Y + 0.004, z]} rotation={[-Math.PI / 2, 0, 0]}>
                    <planeGeometry args={[SQ_SIZE - 0.02, SQ_SIZE - 0.02]} />
                    <meshBasicMaterial
                      color="#f5b700"
                      transparent
                      opacity={isLight ? 0.36 : 0.4}
                      depthWrite={false}
                    />
                  </mesh>
                )}

                {/* Selected Square Cyan Glow */}
                {isSelected && (
                  <group position={[x, BOARD_TOP_Y + 0.007, z]}>
                    <mesh rotation={[-Math.PI / 2, 0, 0]}>
                      <planeGeometry args={[SQ_SIZE - 0.018, SQ_SIZE - 0.018]} />
                      <meshBasicMaterial color="#00c2ff" transparent opacity={0.34} depthWrite={false} />
                    </mesh>
                    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.003, 0]}>
                      <ringGeometry args={[0.31 * PIECE_SCALE, 0.38 * PIECE_SCALE, 32]} />
                      <meshBasicMaterial color="#38bdf8" transparent opacity={0.85} depthWrite={false} />
                    </mesh>
                  </group>
                )}

                {/* King in Check Pulsing Coral Halo */}
                {isKingInCheck && <CheckPulseRing x={x} z={z} />}

                {/* Legal Quiet Move Cyan Disc */}
                {isLegalTarget && !isCaptureTarget && <LegalMoveDisc x={x} z={z} />}

                {/* Legal Capture Target Coral Ring */}
                {isCaptureTarget && <CaptureHaloRing x={x} z={z} />}

                {/* Sculpted 3D Staunton Piece */}
                {piece && (
                  <ChessPiece3D
                    sq={sq}
                    piece={piece}
                    x={x}
                    z={z}
                    flipped={flipped}
                    isSelected={isSelected}
                    canInteract={canInteract}
                    onSquareClick={onSquareClick}
                    onHoverChange={setHoveredSq}
                  />
                )}
              </React.Fragment>
            );
          })}
        </group>
      </TabletopSurface>
    </TabletopCanvas>
  );
}
