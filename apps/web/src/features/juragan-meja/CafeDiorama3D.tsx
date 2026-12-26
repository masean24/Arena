'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import type {
  ActiveGuest,
  CafeDistrictId,
  CafeStaffState,
} from '@arenaverse/config';
import { CafeDiorama25D, type CafeDioramaProps } from './CafeDiorama25D';

const FLOOR_SIZE = 7.6;
const FLOOR_HALF = FLOOR_SIZE / 2;

const DISTRICT_COLORS: Record<
  CafeDistrictId,
  { bg: string; windowGlow: string; fog: string; keyTint: string }
> = {
  kampus: {
    bg: '#10242C',
    windowGlow: '#3CB8B0',
    fog: '#10242C',
    keyTint: '#FFE9C8',
  },
  'alun-alun': {
    bg: '#24160E',
    windowGlow: '#E2B45A',
    fog: '#24160E',
    keyTint: '#FFE2B0',
  },
  scbd: {
    bg: '#0E1526',
    windowGlow: '#6B9DF2',
    fog: '#0E1526',
    keyTint: '#E6EEFF',
  },
  pantai: {
    bg: '#3B1E26',
    windowGlow: '#F29659',
    fog: '#3B1E26',
    keyTint: '#FFD6A8',
  },
  // ── Kota Pelajar (Jogja) ──
  pogung: {
    bg: '#182429',
    windowGlow: '#D98E4B',
    fog: '#182429',
    keyTint: '#FFE3BF',
  },
  malioboro: {
    bg: '#2A1710',
    windowGlow: '#E8A84E',
    fog: '#2A1710',
    keyTint: '#FFDCA6',
  },
  tugu: {
    bg: '#1F1824',
    windowGlow: '#F2CA74',
    fog: '#1F1824',
    keyTint: '#FFF0C6',
  },
  kaliurang: {
    bg: '#122824',
    windowGlow: '#45C496',
    fog: '#122824',
    keyTint: '#E2FFF4',
  },
  // ── Kota Dewata (Bali) ──
  canggu: {
    bg: '#242033',
    windowGlow: '#3CB8B0',
    fog: '#242033',
    keyTint: '#FFE0BD',
  },
  ubud: {
    bg: '#162F1E',
    windowGlow: '#7CE08A',
    fog: '#162F1E',
    keyTint: '#F4FFD8',
  },
  kuta: {
    bg: '#3A1A26',
    windowGlow: '#F7A95A',
    fog: '#3A1A26',
    keyTint: '#FFD4A3',
  },
  sanur: {
    bg: '#172E42',
    windowGlow: '#E2B45A',
    fog: '#172E42',
    keyTint: '#FFEAC2',
  },
};

const GAME_BOX_COLORS = [
  '#1EA876',
  '#E5534B',
  '#E2B45A',
  '#3CB8B0',
  '#D9822B',
  '#6E8CE8',
  '#B85CA8',
  '#F7EFE4',
  '#2E7D5C',
  '#C94A38',
];

function getTablePositions3D(tier: 1 | 2 | 3 | 4): Array<{ tableId: number; x: number; z: number }> {
  if (tier === 1) {
    return [
      { tableId: 0, x: 0.4, z: -0.2 },
      { tableId: 1, x: 1.5, z: 1.6 },
    ];
  }
  if (tier === 2) {
    return [
      { tableId: 0, x: -0.3, z: -0.4 },
      { tableId: 1, x: 1.9, z: -0.4 },
      { tableId: 2, x: -0.2, z: 1.8 },
      { tableId: 3, x: 1.9, z: 1.8 },
    ];
  }
  if (tier === 3) {
    return [
      { tableId: 0, x: -0.7, z: -0.8 },
      { tableId: 1, x: 1.0, z: -0.8 },
      { tableId: 2, x: 2.6, z: -0.8 },
      { tableId: 3, x: -0.7, z: 1.6 },
      { tableId: 4, x: 1.0, z: 1.6 },
      { tableId: 5, x: 2.6, z: 1.6 },
    ];
  }
  // Tier 4: 8 flagship tables leaving front-left open for Si Oyeng
  return [
    { tableId: 0, x: -0.75, z: -1.1 },
    { tableId: 1, x: 0.95, z: -1.1 },
    { tableId: 2, x: 2.65, z: -1.1 },
    { tableId: 3, x: -0.75, z: 0.75 },
    { tableId: 4, x: 0.95, z: 0.75 },
    { tableId: 5, x: 2.65, z: 0.75 },
    { tableId: 6, x: 0.95, z: 2.55 },
    { tableId: 7, x: 2.65, z: 2.55 },
  ];
}

function createFloorTexture(tier: 1 | 2 | 3 | 4): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  if (tier <= 2) {
    // Warm wooden plank floor
    const plankCount = 8;
    const plankH = size / plankCount;
    for (let i = 0; i < plankCount; i += 1) {
      ctx.fillStyle =
        i % 2 === 0
          ? tier === 1
            ? '#6A462B'
            : '#583A26'
          : tier === 1
            ? '#593A22'
            : '#4C311F';
      ctx.fillRect(0, i * plankH, size, plankH);
      ctx.strokeStyle = '#331E11';
      ctx.lineWidth = 2;
      ctx.strokeRect(0, i * plankH, size, plankH);
      // Subtle grain line
      ctx.strokeStyle = 'rgba(30, 16, 8, 0.25)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, i * plankH + plankH * 0.45);
      ctx.lineTo(size, i * plankH + plankH * 0.52);
      ctx.stroke();
    }
  } else {
    // Classic batik/terracotta/espresso checkerboard tiles
    const cells = 8;
    const step = size / cells;
    for (let r = 0; r < cells; r += 1) {
      for (let c = 0; c < cells; c += 1) {
        const odd = (r + c) % 2 === 0;
        ctx.fillStyle =
          tier === 4
            ? odd
              ? '#3D2A20'
              : '#271B15'
            : odd
              ? '#563727'
              : '#302019';
        ctx.fillRect(c * step, r * step, step, step);
        ctx.strokeStyle = '#18100B';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(c * step, r * step, step, step);
        if (odd && tier === 4) {
          ctx.fillStyle = 'rgba(226, 180, 90, 0.16)';
          ctx.beginPath();
          ctx.moveTo(c * step + step * 0.5, r * step + step * 0.22);
          ctx.lineTo(c * step + step * 0.78, r * step + step * 0.5);
          ctx.lineTo(c * step + step * 0.5, r * step + step * 0.78);
          ctx.lineTo(c * step + step * 0.22, r * step + step * 0.5);
          ctx.closePath();
          ctx.fill();
        }
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createWallOfFameTexture(donorName: string, locale: 'id' | 'en'): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#17100B';
  ctx.fillRect(0, 0, 512, 256);

  ctx.strokeStyle = '#E2B45A';
  ctx.lineWidth = 14;
  ctx.strokeRect(14, 14, 484, 228);

  ctx.strokeStyle = 'rgba(226, 180, 90, 0.45)';
  ctx.lineWidth = 3;
  ctx.strokeRect(30, 30, 452, 196);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#E2B45A';
  ctx.font = 'bold 28px sans-serif';
  ctx.fillText('★ WALL OF FAME ★', 256, 86);

  ctx.fillStyle = '#F7EFE4';
  ctx.font = 'bold 52px sans-serif';
  ctx.fillText((donorName || 'SUPPORTER').slice(0, 12).toUpperCase(), 256, 152);

  ctx.fillStyle = '#3CB8B0';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText(locale === 'id' ? 'PENDUKUNG KAFE' : 'CAFE PATRON', 256, 198);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

class WebGLErrorBoundary extends React.Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { fallback: React.ReactNode; children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

function PulseRing({ color, radius = 0.72, y = 0.04 }: { color: string; radius?: number; y?: number }) {
  const ringRef = useRef<THREE.Mesh>(null);
  useFrame((state) => {
    if (!ringRef.current) return;
    const s = 1 + Math.sin(state.clock.elapsedTime * 4) * 0.07;
    ringRef.current.scale.set(s, s, 1);
    const mat = ringRef.current.material as THREE.MeshBasicMaterial;
    mat.opacity = 0.55 + Math.sin(state.clock.elapsedTime * 4) * 0.3;
  });

  return (
    <group position={[0, y, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <mesh ref={ringRef}>
        <ringGeometry args={[radius * 0.82, radius, 28]} />
        <meshBasicMaterial color={color} transparent opacity={0.8} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

function FloatingBeacon({ color, y = 1.65 }: { color: string; y?: number }) {
  const beaconRef = useRef<THREE.Mesh>(null);
  useFrame((state) => {
    if (!beaconRef.current) return;
    beaconRef.current.position.y = Math.sin(state.clock.elapsedTime * 3.5) * 0.08;
    beaconRef.current.rotation.y = state.clock.elapsedTime * 1.4;
  });

  return (
    <group position={[0, y, 0]}>
      <mesh ref={beaconRef}>
        <octahedronGeometry args={[0.16, 0]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.9} roughness={0.2} />
      </mesh>
    </group>
  );
}

function SteamPuffs({ position }: { position: [number, number, number] }) {
  const puff1 = useRef<THREE.Mesh>(null);
  const puff2 = useRef<THREE.Mesh>(null);
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (puff1.current) {
      const p = (t * 0.7) % 1;
      puff1.current.position.y = p * 0.65;
      const s = 0.06 + p * 0.09;
      puff1.current.scale.set(s, s, s);
      (puff1.current.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.45;
    }
    if (puff2.current) {
      const p = ((t * 0.7) + 0.5) % 1;
      puff2.current.position.y = p * 0.65;
      const s = 0.05 + p * 0.08;
      puff2.current.scale.set(s, s, s);
      (puff2.current.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.4;
    }
  });

  return (
    <group position={position}>
      <mesh ref={puff1}>
        <sphereGeometry args={[1, 8, 8]} />
        <meshBasicMaterial color="#F7EFE4" transparent opacity={0.4} depthWrite={false} />
      </mesh>
      <mesh ref={puff2} position={[0.08, 0, 0.05]}>
        <sphereGeometry args={[1, 8, 8]} />
        <meshBasicMaterial color="#F7EFE4" transparent opacity={0.35} depthWrite={false} />
      </mesh>
    </group>
  );
}

function KucingOren3D() {
  const tailRef = useRef<THREE.Group>(null);
  const bodyRef = useRef<THREE.Group>(null);
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (tailRef.current) {
      tailRef.current.rotation.y = Math.sin(t * 2.8) * 0.35;
    }
    if (bodyRef.current) {
      bodyRef.current.scale.y = 1 + Math.sin(t * 1.9) * 0.04;
    }
  });

  return (
    <group position={[-1.9, 0, 2.25]}>
      {/* Cozy woven mat */}
      <mesh position={[0, 0.03, 0]} receiveShadow>
        <cylinderGeometry args={[0.52, 0.56, 0.06, 20]} />
        <meshStandardMaterial color="#7A3229" roughness={0.9} />
      </mesh>
      {/* Brass rim on mat */}
      <mesh position={[0, 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.45, 0.5, 24]} />
        <meshBasicMaterial color="#E2B45A" side={THREE.DoubleSide} />
      </mesh>

      {/* Breathing body */}
      <group position={[0, 0.17, 0]}>
        <group ref={bodyRef}>
          <mesh castShadow>
            <sphereGeometry args={[0.26, 12, 10]} />
            <meshStandardMaterial color="#EE9542" roughness={0.75} />
          </mesh>
          {/* Head */}
          <mesh position={[-0.22, 0.12, 0.1]} castShadow>
            <sphereGeometry args={[0.17, 12, 10]} />
            <meshStandardMaterial color="#F2A052" roughness={0.7} />
          </mesh>
          {/* Triangle ears */}
          <mesh position={[-0.31, 0.28, 0.02]} rotation={[0, 0, 0.25]} castShadow>
            <coneGeometry args={[0.065, 0.14, 4]} />
            <meshStandardMaterial color="#E07D2B" roughness={0.75} />
          </mesh>
          <mesh position={[-0.19, 0.29, 0.18]} rotation={[0.2, 0, -0.2]} castShadow>
            <coneGeometry args={[0.065, 0.14, 4]} />
            <meshStandardMaterial color="#E07D2B" roughness={0.75} />
          </mesh>
          {/* Cute dark eyes */}
          <mesh position={[-0.35, 0.14, 0.17]}>
            <sphereGeometry args={[0.02, 6, 6]} />
            <meshBasicMaterial color="#231208" />
          </mesh>
          <mesh position={[-0.27, 0.14, 0.25]}>
            <sphereGeometry args={[0.02, 6, 6]} />
            <meshBasicMaterial color="#231208" />
          </mesh>
        </group>

        {/* Animated wagging tail */}
        <group position={[0.22, -0.02, -0.05]}>
          <group ref={tailRef}>
            <mesh position={[0.14, 0.08, -0.08]} rotation={[0.3, 0, -0.8]} castShadow>
              <capsuleGeometry args={[0.04, 0.28, 4, 8]} />
              <meshStandardMaterial color="#E68A38" roughness={0.75} />
            </mesh>
          </group>
        </group>
      </group>
    </group>
  );
}

function CharacterBust3D({
  position,
  shellColor,
  shirtColor,
  accentColor,
  apron = false,
  tray = false,
  medal = false,
  phase = 0,
}: {
  position: [number, number, number];
  shellColor: string;
  shirtColor: string;
  accentColor: string;
  apron?: boolean;
  tray?: boolean;
  medal?: boolean;
  phase?: number;
}) {
  const bobRef = useRef<THREE.Group>(null);
  useFrame((state) => {
    if (!bobRef.current) return;
    bobRef.current.position.y = Math.sin(state.clock.elapsedTime * 2.5 + phase) * 0.03;
  });

  return (
    <group position={position}>
      <group ref={bobRef}>
        {/* Torso */}
        <mesh position={[0, 0.36, 0]} castShadow>
          <capsuleGeometry args={[0.19, 0.26, 6, 10]} />
          <meshStandardMaterial color={shirtColor} roughness={0.72} />
        </mesh>
        {/* Apron front */}
        {apron && (
          <mesh position={[0.13, 0.34, 0.08]} rotation={[0, 0.55, 0]}>
            <boxGeometry args={[0.08, 0.32, 0.22]} />
            <meshStandardMaterial color="#F7EFE4" roughness={0.85} />
          </mesh>
        )}
        {/* Jagoan gold medal */}
        {medal && (
          <mesh position={[0.18, 0.44, 0.04]} rotation={[0, Math.PI / 2, 0]}>
            <cylinderGeometry args={[0.06, 0.06, 0.03, 12]} />
            <meshStandardMaterial color="#E2B45A" metalness={0.85} roughness={0.2} />
          </mesh>
        )}
        {/* Head */}
        <mesh position={[0, 0.78, 0]} castShadow>
          <sphereGeometry args={[0.2, 12, 10]} />
          <meshStandardMaterial color={shellColor} roughness={0.62} />
        </mesh>
        {/* Hair/hat cap */}
        <mesh position={[0, 0.86, -0.02]} castShadow>
          <sphereGeometry args={[0.205, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55]} />
          <meshStandardMaterial color={accentColor} roughness={0.68} />
        </mesh>
        {/* Serving tray for pelayan */}
        {tray && (
          <group position={[0.36, 0.44, 0.16]}>
            <mesh castShadow>
              <cylinderGeometry args={[0.18, 0.16, 0.03, 16]} />
              <meshStandardMaterial color="#E2B45A" metalness={0.78} roughness={0.25} />
            </mesh>
            <mesh position={[0, 0.08, 0]}>
              <cylinderGeometry args={[0.055, 0.05, 0.12, 10]} />
              <meshStandardMaterial color="#F7EFE4" roughness={0.4} />
            </mesh>
          </group>
        )}
      </group>
    </group>
  );
}

function Table3D({
  tableId,
  x,
  z,
  tier,
  guest,
  isDirty,
  hasDuel,
  readonly,
  onGuestClick,
  onTableClean,
  onDuelClick,
}: {
  tableId: number;
  x: number;
  z: number;
  tier: 1 | 2 | 3 | 4;
  guest?: ActiveGuest;
  isDirty: boolean;
  hasDuel: boolean;
  readonly?: boolean;
  onGuestClick?: (guest: ActiveGuest) => void;
  onTableClean?: (tableId: number) => void;
  onDuelClick?: () => void;
}) {
  const [hovered, setHovered] = useState(false);
  const feltTop = tier >= 3;
  const interactive = !readonly && (isDirty || guest?.status === 'waiting_order' || guest?.status === 'ready');

  const handleClick = (e: { stopPropagation: () => void }) => {
    e.stopPropagation();
    if (readonly) return;
    if (isDirty) {
      onTableClean?.(tableId);
    } else if (guest && (guest.status === 'waiting_order' || guest.status === 'ready')) {
      onGuestClick?.(guest);
    }
  };

  let ringColor: string | null = null;
  if (isDirty) {
    ringColor = '#E2B45A';
  } else if (guest?.status === 'ready') {
    ringColor = '#1EA876';
  } else if (guest?.status === 'waiting_order') {
    ringColor = guest.patience > 60 ? '#1EA876' : guest.patience >= 30 ? '#E2B45A' : '#E5534B';
  } else if (guest?.status === 'brewing') {
    ringColor = '#E2B45A';
  } else if (guest?.status === 'playing') {
    ringColor = '#3CB8B0';
  }

  return (
    <group
      position={[x, 0, z]}
      onClick={interactive ? handleClick : undefined}
      onPointerOver={
        interactive
          ? (e) => {
              e.stopPropagation();
              setHovered(true);
            }
          : undefined
      }
      onPointerOut={() => setHovered(false)}
    >
      {/* Status pulse ring on floor */}
      {ringColor && <PulseRing color={ringColor} radius={hovered ? 0.86 : 0.78} y={0.025} />}

      {/* Table leg / pedestal */}
      <mesh position={[0, 0.3, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.1, 0.14, 0.6, 10]} />
        <meshStandardMaterial color="#2A1B12" roughness={0.78} />
      </mesh>
      <mesh position={[0, 0.04, 0]} receiveShadow>
        <cylinderGeometry args={[0.3, 0.34, 0.08, 12]} />
        <meshStandardMaterial color="#24160F" roughness={0.82} />
      </mesh>

      {/* Tabletop wooden base */}
      <mesh position={[0, 0.62, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.62, 0.6, 0.09, 20]} />
        <meshStandardMaterial
          color={hovered ? '#9C6B3D' : feltTop ? '#4B3222' : '#7D5131'}
          roughness={0.55}
        />
      </mesh>

      {/* Emerald billiard felt top (Tier 3–4) */}
      {feltTop && (
        <mesh position={[0, 0.67, 0]} receiveShadow>
          <cylinderGeometry args={[0.52, 0.52, 0.025, 20]} />
          <meshStandardMaterial color={hovered ? '#25BE86' : '#1EA876'} roughness={0.82} />
        </mesh>
      )}

      {/* Brass rim ring on Tier 3–4 */}
      {feltTop && (
        <mesh position={[0, 0.672, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.52, 0.56, 24]} />
          <meshStandardMaterial color="#E2B45A" metalness={0.82} roughness={0.28} side={THREE.DoubleSide} />
        </mesh>
      )}

      {/* Stools */}
      <group position={[-0.64, 0, 0]}>
        <mesh position={[0, 0.22, 0]} castShadow>
          <cylinderGeometry args={[0.04, 0.04, 0.44, 6]} />
          <meshStandardMaterial color="#261810" roughness={0.8} />
        </mesh>
        <mesh position={[0, 0.44, 0]} castShadow>
          <cylinderGeometry args={[0.18, 0.16, 0.08, 12]} />
          <meshStandardMaterial color={feltTop ? '#7A3A2B' : '#5E3B23'} roughness={0.78} />
        </mesh>
      </group>
      <group position={[0.64, 0, 0]}>
        <mesh position={[0, 0.22, 0]} castShadow>
          <cylinderGeometry args={[0.04, 0.04, 0.44, 6]} />
          <meshStandardMaterial color="#261810" roughness={0.8} />
        </mesh>
        <mesh position={[0, 0.44, 0]} castShadow>
          <cylinderGeometry args={[0.18, 0.16, 0.08, 12]} />
          <meshStandardMaterial color={feltTop ? '#7A3A2B' : '#5E3B23'} roughness={0.78} />
        </mesh>
      </group>

      {/* Tabletop game pieces when playing */}
      {guest?.status === 'playing' && (
        <group position={[0, 0.71, 0]}>
          <mesh castShadow>
            <boxGeometry args={[0.38, 0.03, 0.34]} />
            <meshStandardMaterial color="#F7EFE4" roughness={0.7} />
          </mesh>
          <mesh position={[-0.08, 0.05, 0.04]}>
            <cylinderGeometry args={[0.04, 0.04, 0.08, 8]} />
            <meshStandardMaterial color="#E5534B" roughness={0.5} />
          </mesh>
          <mesh position={[0.09, 0.05, -0.05]}>
            <cylinderGeometry args={[0.04, 0.04, 0.08, 8]} />
            <meshStandardMaterial color="#E2B45A" metalness={0.7} roughness={0.3} />
          </mesh>
        </group>
      )}

      {/* Dirty mugs */}
      {isDirty && (
        <group position={[0, 0.71, 0]}>
          <mesh position={[-0.12, 0.05, 0.04]} castShadow>
            <cylinderGeometry args={[0.06, 0.05, 0.12, 8]} />
            <meshStandardMaterial color="#CFC2B2" roughness={0.6} />
          </mesh>
          <mesh position={[0.06, 0.07, -0.06]} castShadow>
            <cylinderGeometry args={[0.06, 0.05, 0.15, 8]} />
            <meshStandardMaterial color="#BFA995" roughness={0.6} />
          </mesh>
          <mesh position={[0.18, 0.04, 0.09]} castShadow>
            <cylinderGeometry args={[0.05, 0.045, 0.1, 8]} />
            <meshStandardMaterial color="#CFC2B2" roughness={0.6} />
          </mesh>
        </group>
      )}

      {/* Seated guest bust */}
      {guest && (
        <CharacterBust3D
          position={[-0.64, 0.2, 0]}
          shellColor={guest.shellColor}
          shirtColor={guest.shirtColor}
          accentColor={guest.accentColor}
          phase={tableId * 0.9}
        />
      )}

      {/* Floating beacons for clean / waiting / ready */}
      {isDirty && <FloatingBeacon color="#E2B45A" y={1.38} />}
      {!isDirty && guest?.status === 'ready' && <FloatingBeacon color="#1EA876" y={1.68} />}
      {!isDirty && guest?.status === 'waiting_order' && (
        <FloatingBeacon
          color={guest.patience > 60 ? '#1EA876' : guest.patience >= 30 ? '#E2B45A' : '#E5534B'}
          y={1.62}
        />
      )}

      {/* Duel diamond crest clickable */}
      {hasDuel && (
        <group
          position={[0.45, 1.95, 0]}
          onClick={(e) => {
            if (readonly) return;
            e.stopPropagation();
            onDuelClick?.();
          }}
        >
          <FloatingBeacon color="#E5534B" y={0} />
        </group>
      )}
    </group>
  );
}

function DioramaScene({
  tier,
  districtId,
  unlockedGameCount,
  guests,
  dirtyTableIds,
  staff,
  enabledCosmetics,
  pendingDuelGuestId,
  pendingDuel,
  locale,
  readonly,
  onGuestClick,
  onTableClean,
  onDuelClick,
  donorName,
}: CafeDioramaProps) {
  const district = DISTRICT_COLORS[districtId];
  const wallHeight = tier === 1 ? 1.8 : tier === 2 ? 2.8 : tier === 3 ? 3.2 : 3.5;

  const hasKucingOren = enabledCosmetics.includes('kucing-oren');
  const hasGoldenEspresso = enabledCosmetics.includes('espresso-emas');
  const hasWallOfFame = enabledCosmetics.includes('wall-of-fame');

  const barista: CafeStaffState | undefined = staff.find((s) => s.role === 'barista');
  const pelayan: CafeStaffState | undefined = staff.find((s) => s.role === 'pelayan');
  const jagoan: CafeStaffState | undefined = staff.find((s) => s.role === 'jagoan');

  const floorTex = useMemo(() => createFloorTexture(tier), [tier]);
  useEffect(() => {
    return () => {
      floorTex?.dispose();
    };
  }, [floorTex]);

  const wofTex = useMemo(
    () => (hasWallOfFame ? createWallOfFameTexture(donorName || 'SUPPORTER', locale) : null),
    [hasWallOfFame, donorName, locale],
  );
  useEffect(() => {
    return () => {
      wofTex?.dispose();
    };
  }, [wofTex]);

  const tableSlots = useMemo(() => getTablePositions3D(tier), [tier]);

  const guestByTable = useMemo(() => {
    const map = new Map<number, ActiveGuest>();
    for (const g of guests) {
      map.set(g.tableId, g);
    }
    return map;
  }, [guests]);

  const duelTableId = useMemo(() => {
    if (!pendingDuel) return null;
    if (pendingDuelGuestId) {
      const target = guests.find((g) => g.id === pendingDuelGuestId);
      if (target) return target.tableId;
    }
    return 0;
  }, [pendingDuel, pendingDuelGuestId, guests]);

  const shelfBoxCount = Math.max(2, Math.min(18, unlockedGameCount));

  return (
    <>
      <color attach="background" args={[district.bg]} />
      <fog attach="fog" args={[district.fog, 16, 30]} />

      {/* Warm boutique café lighting */}
      <ambientLight intensity={0.48} color="#F7EFE4" />
      <directionalLight
        position={[7.5, 11, 6.5]}
        intensity={1.55}
        color={district.keyTint}
        castShadow
        shadow-mapSize={[512, 512]}
        shadow-camera-left={-6}
        shadow-camera-right={6}
        shadow-camera-top={6}
        shadow-camera-bottom={-6}
      />
      {/* Warm amber interior fill */}
      <pointLight position={[-1.5, 3.2, -0.5]} intensity={12} distance={10} color="#F4C06D" />
      {/* Subtle billiard emerald bounce light */}
      <pointLight position={[2.8, 1.4, 3.2]} intensity={4.5} distance={9} color="#1EA876" />

      {/* Raised walnut floor slab */}
      <mesh position={[0, -0.22, 0]} receiveShadow>
        <boxGeometry args={[FLOOR_SIZE + 0.28, 0.44, FLOOR_SIZE + 0.28]} />
        <meshStandardMaterial color="#2A1B12" roughness={0.82} />
      </mesh>
      {/* Brass bevel trim on Tier 3–4 */}
      {tier >= 3 && (
        <mesh position={[0, -0.02, 0]}>
          <boxGeometry args={[FLOOR_SIZE + 0.34, 0.06, FLOOR_SIZE + 0.34]} />
          <meshStandardMaterial color="#E2B45A" metalness={0.8} roughness={0.28} />
        </mesh>
      )}
      {/* Patterned floor surface */}
      <mesh position={[0, 0.005, 0]} receiveShadow>
        <boxGeometry args={[FLOOR_SIZE, 0.04, FLOOR_SIZE]} />
        <meshStandardMaterial
          map={floorTex ?? undefined}
          color={floorTex ? '#FFFFFF' : tier <= 2 ? '#613E25' : '#35241B'}
          roughness={tier >= 3 ? 0.48 : 0.72}
        />
      </mesh>

      {/* Back-left wall (along z at x = -FLOOR_HALF) */}
      <mesh position={[-FLOOR_HALF - 0.12, wallHeight / 2, 0]} receiveShadow castShadow>
        <boxGeometry args={[0.24, wallHeight, FLOOR_SIZE + 0.24]} />
        <meshStandardMaterial
          color={tier === 1 ? '#452B1B' : tier === 2 ? '#593324' : '#2C201A'}
          roughness={0.85}
        />
      </mesh>
      {/* Back-right wall (along x at z = -FLOOR_HALF) */}
      <mesh position={[0, wallHeight / 2, -FLOOR_HALF - 0.12]} receiveShadow castShadow>
        <boxGeometry args={[FLOOR_SIZE + 0.24, wallHeight, 0.24]} />
        <meshStandardMaterial
          color={tier === 1 ? '#3B2416' : tier === 2 ? '#4D2C1F' : '#251B16'}
          roughness={0.85}
        />
      </mesh>

      {/* District-tinted windows on back-left wall */}
      {tier >= 2 && (
        <>
          {[-0.9, 1.55].slice(0, tier === 2 ? 1 : 2).map((wz, idx) => (
            <group key={idx} position={[-FLOOR_HALF + 0.02, wallHeight * 0.56, wz]}>
              <mesh>
                <boxGeometry args={[0.06, 1.45, 1.4]} />
                <meshStandardMaterial
                  color={district.windowGlow}
                  emissive={district.windowGlow}
                  emissiveIntensity={0.62}
                  roughness={0.2}
                />
              </mesh>
              <mesh position={[0.03, 0, 0]}>
                <boxGeometry args={[0.05, 1.55, 0.08]} />
                <meshStandardMaterial color={tier >= 3 ? '#E2B45A' : '#3B2518'} metalness={tier >= 3 ? 0.65 : 0.1} roughness={0.4} />
              </mesh>
              <mesh position={[0.03, 0, 0]}>
                <boxGeometry args={[0.05, 0.08, 1.48]} />
                <meshStandardMaterial color={tier >= 3 ? '#E2B45A' : '#3B2518'} metalness={tier >= 3 ? 0.65 : 0.1} roughness={0.4} />
              </mesh>
            </group>
          ))}
        </>
      )}

      {/* Tier 1 striped awning edge hint */}
      {tier === 1 && (
        <group position={[-FLOOR_HALF + 0.45, wallHeight + 0.12, 0]}>
          {Array.from({ length: 8 }).map((_, i) => (
            <mesh key={i} position={[0, 0, -3.3 + i * 0.94]} rotation={[0, 0, -0.35]} castShadow>
              <boxGeometry args={[1.1, 0.08, 0.9]} />
              <meshStandardMaterial color={i % 2 === 0 ? '#E5534B' : '#F7EFE4'} roughness={0.75} />
            </mesh>
          ))}
        </group>
      )}

      {/* Board game shelf along back-right wall scaling with unlockedGameCount */}
      <group position={[-0.75, 0, -FLOOR_HALF + 0.34]}>
        <mesh position={[0, 1.15, 0]} castShadow receiveShadow>
          <boxGeometry args={[2.5, 2.3, 0.56]} />
          <meshStandardMaterial color="#3B2518" roughness={0.75} />
        </mesh>
        {Array.from({ length: shelfBoxCount }).map((_, bi) => {
          const row = Math.floor(bi / 6);
          const col = bi % 6;
          return (
            <mesh
              key={bi}
              position={[-0.96 + col * 0.38, 0.45 + row * 0.62, 0.24]}
              castShadow
            >
              <boxGeometry args={[0.28, 0.42, 0.24]} />
              <meshStandardMaterial
                color={GAME_BOX_COLORS[bi % GAME_BOX_COLORS.length]}
                roughness={0.55}
              />
            </mesh>
          );
        })}
      </group>

      {/* Wall of Fame glowing brass plaque (Saweria cosmetic) */}
      {hasWallOfFame && (
        <group position={[2.0, 1.85, -FLOOR_HALF + 0.08]}>
          <mesh castShadow>
            <boxGeometry args={[2.1, 1.1, 0.12]} />
            <meshStandardMaterial color="#E2B45A" metalness={0.85} roughness={0.22} />
          </mesh>
          <mesh position={[0, 0, 0.07]}>
            <planeGeometry args={[1.92, 0.94]} />
            <meshBasicMaterial map={wofTex ?? undefined} color={wofTex ? '#FFFFFF' : '#17100B'} />
          </mesh>
        </group>
      )}

      {/* Tier 4 Tournament Dais & Brass Trophy */}
      {tier === 4 && (
        <group position={[-2.9, 0, -2.8]}>
          <mesh position={[0, 0.12, 0]} receiveShadow castShadow>
            <boxGeometry args={[1.25, 0.24, 1.25]} />
            <meshStandardMaterial color="#175B43" roughness={0.7} />
          </mesh>
          <mesh position={[0, 0.5, 0]} castShadow>
            <boxGeometry args={[0.55, 0.52, 0.55]} />
            <meshStandardMaterial color="#2A1B12" roughness={0.5} />
          </mesh>
          <mesh position={[0, 0.96, 0]} castShadow>
            <cylinderGeometry args={[0.2, 0.12, 0.36, 12]} />
            <meshStandardMaterial color="#E2B45A" metalness={0.9} roughness={0.18} />
          </mesh>
        </group>
      )}

      {/* Espresso Bar Counter */}
      <group position={[-2.75, 0, 0.15]}>
        <mesh position={[0, 0.48, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.98, 0.96, 3.05]} />
          <meshStandardMaterial color={tier >= 3 ? '#2B1C13' : '#4E311F'} roughness={0.7} />
        </mesh>
        <mesh position={[0, 0.98, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.1, 0.09, 3.16]} />
          <meshStandardMaterial
            color={tier >= 3 ? '#E0D4C3' : '#7A5134'}
            roughness={tier >= 3 ? 0.32 : 0.65}
          />
        </mesh>
        {/* Espresso Machine (Solid Gold when espresso-emas enabled!) */}
        <group position={[0.02, 1.24, -0.75]}>
          <mesh castShadow>
            <boxGeometry args={[0.56, 0.46, 0.66]} />
            <meshStandardMaterial
              color={hasGoldenEspresso ? '#E8BD55' : '#433B37'}
              metalness={hasGoldenEspresso ? 0.94 : 0.55}
              roughness={hasGoldenEspresso ? 0.14 : 0.42}
              emissive={hasGoldenEspresso ? '#9A6D14' : '#000000'}
              emissiveIntensity={hasGoldenEspresso ? 0.35 : 0}
            />
          </mesh>
          <SteamPuffs position={[0, 0.28, 0]} />
        </group>
      </group>

      {/* Hanging brass pendant lamps (Tier 2–4) */}
      {tier >= 2 &&
        [
          [-0.4, wallHeight - 0.15, -0.6],
          [1.8, wallHeight - 0.15, 1.2],
        ].map(([lx, ly, lz], i) => (
          <group key={i} position={[lx, ly, lz]}>
            <mesh position={[0, 0.35, 0]}>
              <cylinderGeometry args={[0.015, 0.015, 0.7, 6]} />
              <meshStandardMaterial color="#1B120C" />
            </mesh>
            <mesh>
              <coneGeometry args={[0.26, 0.2, 12, 1, true]} />
              <meshStandardMaterial color="#E2B45A" metalness={0.82} roughness={0.28} side={THREE.DoubleSide} />
            </mesh>
            <mesh position={[0, -0.06, 0]}>
              <sphereGeometry args={[0.08, 8, 8]} />
              <meshBasicMaterial color="#FFF0C8" />
            </mesh>
          </group>
        ))}

      {/* Visible staff busts */}
      {barista && (
        <CharacterBust3D
          position={[-3.42, 0.05, 0.15]}
          shellColor="#F2CBA5"
          shirtColor="#1EA876"
          accentColor="#2F1F16"
          apron
          phase={0.5}
        />
      )}
      {pelayan && (
        <CharacterBust3D
          position={[0.15, 0, 0.45]}
          shellColor="#F0C6A2"
          shirtColor="#E5534B"
          accentColor="#2F1F16"
          apron
          tray
          phase={1.8}
        />
      )}
      {jagoan && (
        <CharacterBust3D
          position={[-0.7, 0, -2.55]}
          shellColor="#E8B994"
          shirtColor="#3A281E"
          accentColor="#E2B45A"
          medal
          phase={2.9}
        />
      )}

      {/* Kucing Oren (Si Oyeng) cosmetic */}
      {hasKucingOren && <KucingOren3D />}

      {/* Potted plants (Tier 3–4) */}
      {tier >= 3 && (
        <group position={[3.15, 0, -2.95]}>
          <mesh position={[0, 0.25, 0]} castShadow>
            <cylinderGeometry args={[0.24, 0.18, 0.5, 10]} />
            <meshStandardMaterial color="#A65A38" roughness={0.8} />
          </mesh>
          <mesh position={[0, 0.72, 0]} castShadow>
            <dodecahedronGeometry args={[0.38, 0]} />
            <meshStandardMaterial color="#1EA876" roughness={0.78} />
          </mesh>
        </group>
      )}

      {/* Tier-scaled 3D tables */}
      {tableSlots.map((slot) => (
        <Table3D
          key={slot.tableId}
          tableId={slot.tableId}
          x={slot.x}
          z={slot.z}
          tier={tier}
          guest={guestByTable.get(slot.tableId)}
          isDirty={dirtyTableIds.includes(slot.tableId)}
          hasDuel={duelTableId === slot.tableId}
          readonly={readonly}
          onGuestClick={onGuestClick}
          onTableClean={onTableClean}
          onDuelClick={onDuelClick}
        />
      ))}

      <OrbitControls
        enablePan={false}
        enableDamping
        dampingFactor={0.08}
        minDistance={7.2}
        maxDistance={16.5}
        minPolarAngle={Math.PI * 0.18}
        maxPolarAngle={Math.PI * 0.43}
        target={[0.2, 0.7, 0.2]}
      />
    </>
  );
}

export function CafeDiorama3D(props: CafeDioramaProps) {
  const [webglFailed, setWebglFailed] = useState(false);

  useEffect(() => {
    try {
      const canvas = document.createElement('canvas');
      const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
      if (!gl) {
        setWebglFailed(true);
      }
    } catch {
      setWebglFailed(true);
    }
  }, []);

  if (webglFailed) {
    return <CafeDiorama25D {...props} />;
  }

  return (
    <WebGLErrorBoundary fallback={<CafeDiorama25D {...props} />}>
      <div
        style={{
          position: 'relative',
          width: '100%',
          aspectRatio: '920 / 520',
          borderRadius: 18,
          overflow: 'hidden',
          background: '#120D0A',
          border: '1px solid rgba(226, 180, 90, 0.22)',
        }}
      >
        <Canvas
          shadows
          dpr={[1, 1.5]}
          camera={{ position: [9.5, 9.0, 9.5], fov: 32 }}
          onCreated={({ gl }) => {
            const handleLost = (e: Event) => {
              e.preventDefault();
              setWebglFailed(true);
            };
            gl.domElement.addEventListener('webglcontextlost', handleLost, { once: true });
          }}
        >
          <DioramaScene {...props} />
        </Canvas>

        {/* Discreet corner 3D hint pill */}
        <div
          style={{
            position: 'absolute',
            top: 12,
            left: 12,
            padding: '4px 10px',
            borderRadius: 999,
            background: 'rgba(18, 13, 10, 0.72)',
            border: '1px solid rgba(226, 180, 90, 0.35)',
            color: '#E2B45A',
            fontSize: 10,
            fontWeight: 700,
            letterSpacing: '0.04em',
            pointerEvents: 'none',
          }}
        >
          {props.locale === 'id' ? 'MODE 3D · PUTAR BEBAS' : '3D VIEW · DRAG TO ORBIT'}
        </div>
      </div>
    </WebGLErrorBoundary>
  );
}

export default CafeDiorama3D;
