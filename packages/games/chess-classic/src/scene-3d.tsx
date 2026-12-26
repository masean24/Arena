'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import {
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
  topClockLabel: string;
  isTopLowClock: boolean;
  onSquareClick: (sq: number) => void;
  fallback: React.ReactNode;
  onWebGLContextLost?: () => void;
}

/* -------------------------------------------------------------------------- */
/*                               Board Constants                              */
/* -------------------------------------------------------------------------- */

const SQ_SIZE = 0.88;
const GRID_SPAN = SQ_SIZE * 8; // 7.04
const BOARD_BASE_H = 0.16;
const TILE_H = 0.055;
const BOARD_TOP_Y = BOARD_BASE_H + TILE_H; // 0.215
const FRAME_WIDTH = 0.46;
const OUTER_FRAME = GRID_SPAN + FRAME_WIDTH * 2; // 7.96
const BOARD_Z_OFFSET = 0.28;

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
    const targetY = isSelected ? 0.28 + Math.sin(t * 4.5) * 0.045 : hovered && canInteract ? 0.08 : 0;
    const targetScale = isSelected ? 1.07 : hovered && canInteract ? 1.03 : 1;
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
    <group position={[x, BOARD_TOP_Y + 0.014, z]}>
      <mesh ref={meshRef} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.165, 28]} />
        <meshBasicMaterial
          ref={matRef}
          color="#00e5ff"
          transparent
          opacity={0.76}
          depthWrite={false}
        />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.175, 0.22, 28]} />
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
    <group position={[x, BOARD_TOP_Y + 0.016, z]}>
      <mesh ref={ringRef} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.31, 0.405, 32]} />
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
    <group position={[x, BOARD_TOP_Y + 0.018, z]}>
      <mesh ref={ringRef} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.305, 0.425, 36]} />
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
        <planeGeometry args={[SQ_SIZE - 0.03, SQ_SIZE - 0.03]} />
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
      <mesh position={[0, 0.045, 0]} castShadow receiveShadow>
        <boxGeometry args={[OUTER_FRAME + 0.28, 0.09, OUTER_FRAME + 0.28]} />
        <meshStandardMaterial color={MAHOGANY_PLINTH} roughness={0.5} metalness={0.08} />
      </mesh>

      {/* Main mahogany board body (top flush with BOARD_BASE_H) */}
      <mesh position={[0, 0.09 + (BOARD_BASE_H - 0.09) / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[OUTER_FRAME, BOARD_BASE_H - 0.09, OUTER_FRAME]} />
        <meshStandardMaterial color={MAHOGANY_TOP} roughness={0.38} metalness={0.08} />
      </mesh>

      {/* Dark backing plate under the 64 raised tiles so seams look inlaid */}
      <mesh position={[0, BOARD_BASE_H + TILE_H / 2 - 0.005, 0]} receiveShadow>
        <boxGeometry args={[GRID_SPAN + 0.04, TILE_H - 0.006, GRID_SPAN + 0.04]} />
        <meshStandardMaterial color="#1f140e" roughness={0.7} metalness={0.05} />
      </mesh>

      {/* Raised beveled mahogany border frame (4 sides) */}
      <mesh position={[0, BOARD_BASE_H + 0.024, -frameMid]} castShadow receiveShadow>
        <boxGeometry args={[OUTER_FRAME, 0.048, FRAME_WIDTH]} />
        <meshStandardMaterial color={MAHOGANY_TOP} roughness={0.34} metalness={0.1} />
      </mesh>
      <mesh position={[0, BOARD_BASE_H + 0.024, frameMid]} castShadow receiveShadow>
        <boxGeometry args={[OUTER_FRAME, 0.048, FRAME_WIDTH]} />
        <meshStandardMaterial color={MAHOGANY_TOP} roughness={0.34} metalness={0.1} />
      </mesh>
      <mesh position={[-frameMid, BOARD_BASE_H + 0.024, 0]} castShadow receiveShadow>
        <boxGeometry args={[FRAME_WIDTH, 0.048, GRID_SPAN]} />
        <meshStandardMaterial color={MAHOGANY_TOP} roughness={0.34} metalness={0.1} />
      </mesh>
      <mesh position={[frameMid, BOARD_BASE_H + 0.024, 0]} castShadow receiveShadow>
        <boxGeometry args={[FRAME_WIDTH, 0.048, GRID_SPAN]} />
        <meshStandardMaterial color={MAHOGANY_TOP} roughness={0.34} metalness={0.1} />
      </mesh>

      {/* Brushed brass inlay strip framing the 8×8 grid */}
      <mesh position={[0, BOARD_TOP_Y - 0.003, -inlayOffset]} receiveShadow>
        <boxGeometry args={[inlayLen, 0.012, 0.032]} />
        <meshStandardMaterial color={BRASS_COLOR} metalness={0.82} roughness={0.25} />
      </mesh>
      <mesh position={[0, BOARD_TOP_Y - 0.003, inlayOffset]} receiveShadow>
        <boxGeometry args={[inlayLen, 0.012, 0.032]} />
        <meshStandardMaterial color={BRASS_COLOR} metalness={0.82} roughness={0.25} />
      </mesh>
      <mesh position={[-inlayOffset, BOARD_TOP_Y - 0.003, 0]} receiveShadow>
        <boxGeometry args={[0.032, 0.012, inlayLen]} />
        <meshStandardMaterial color={BRASS_COLOR} metalness={0.82} roughness={0.25} />
      </mesh>
      <mesh position={[inlayOffset, BOARD_TOP_Y - 0.003, 0]} receiveShadow>
        <boxGeometry args={[0.032, 0.012, inlayLen]} />
        <meshStandardMaterial color={BRASS_COLOR} metalness={0.82} roughness={0.25} />
      </mesh>

      {/* Subtle brass corner studs */}
      {[
        [-cornerPos, -cornerPos],
        [cornerPos, -cornerPos],
        [-cornerPos, cornerPos],
        [cornerPos, cornerPos],
      ].map(([cx, cz], idx) => (
        <mesh key={idx} position={[cx, BOARD_BASE_H + 0.056, cz]} castShadow>
          <cylinderGeometry args={[0.055, 0.068, 0.02, 16]} />
          <meshStandardMaterial color={BRASS_COLOR} metalness={0.86} roughness={0.22} />
        </mesh>
      ))}

      {/* Crisp file coordinates (a–h) along South & North borders */}
      {coordTextures.files.map(({ label, tex }, col) => {
        if (!tex) return null;
        const x = (flipped ? 3.5 - col : col - 3.5) * SQ_SIZE;
        return (
          <React.Fragment key={`file-${label}`}>
            <mesh position={[x, BOARD_BASE_H + 0.052, coordOffset]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[0.26, 0.26]} />
              <meshBasicMaterial map={tex} transparent depthWrite={false} />
            </mesh>
            <mesh position={[x, BOARD_BASE_H + 0.052, -coordOffset]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[0.26, 0.26]} />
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
            <mesh position={[-coordOffset, BOARD_BASE_H + 0.052, z]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[0.26, 0.26]} />
              <meshBasicMaterial map={tex} transparent depthWrite={false} />
            </mesh>
            <mesh position={[coordOffset, BOARD_BASE_H + 0.052, z]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[0.26, 0.26]} />
              <meshBasicMaterial map={tex} transparent depthWrite={false} opacity={0.78} />
            </mesh>
          </React.Fragment>
        );
      })}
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
  topClockLabel,
  isTopLowClock,
  onSquareClick,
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

  return (
    <TabletopCanvas
      cameraPosition={[0, 7.6, 8.85]}
      cameraFov={39}
      target={[0, 0.25, -0.35]}
      backgroundColor="#08121a"
      fogNear={16}
      fogFar={40}
      minPolarAngle={0.22}
      maxPolarAngle={Math.PI * 0.44}
      minDistance={5.6}
      maxDistance={16.5}
      height="100%"
      minHeight={360}
      fallback={fallback}
      onWebGLContextLost={onWebGLContextLost}
    >
      <TabletopSurface
        width={10.2}
        depth={10.8}
        feltColor="#0f3f32"
        feltBorderColor="#07261d"
        rimColor="#3f2514"
        brassColor={BRASS_COLOR}
        y={0}
      >
        {/* Seated 3D Opponent across the North edge facing the player */}
        {topPlayer && (
          <SeatedAvatar3D
            position={[0, 0, -4.62]}
            rotationY={0}
            scale={0.94}
            nameplateY={2.02}
            nickname={topPlayer.nickname}
            avatarConfig={topPlayer.avatarConfig}
            isBot={topPlayer.isBot}
            isActiveTurn={view.phase === 'playing' && view.turnColor === topPlayer.color}
            badge={topClockLabel}
            statusPill={topInCheck ? (isEn ? 'CHECK!' : 'SKAK!') : undefined}
            accentColor={isTopLowClock ? '#ff4d6d' : '#10d9a0'}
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
                  <boxGeometry args={[SQ_SIZE - 0.01, TILE_H, SQ_SIZE - 0.01]} />
                  <meshStandardMaterial
                    color={tileColor}
                    roughness={isLight ? 0.36 : 0.42}
                    metalness={0.04}
                  />
                </mesh>

                {/* Last Move Warm Golden Amber Highlight */}
                {(isLastFrom || isLastTo) && !isSelected && (
                  <mesh position={[x, BOARD_TOP_Y + 0.005, z]} rotation={[-Math.PI / 2, 0, 0]}>
                    <planeGeometry args={[SQ_SIZE - 0.03, SQ_SIZE - 0.03]} />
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
                  <group position={[x, BOARD_TOP_Y + 0.008, z]}>
                    <mesh rotation={[-Math.PI / 2, 0, 0]}>
                      <planeGeometry args={[SQ_SIZE - 0.025, SQ_SIZE - 0.025]} />
                      <meshBasicMaterial color="#00c2ff" transparent opacity={0.34} depthWrite={false} />
                    </mesh>
                    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.004, 0]}>
                      <ringGeometry args={[0.31, 0.38, 32]} />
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
