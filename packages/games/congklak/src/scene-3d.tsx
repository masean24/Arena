'use client';

import React, { useMemo, useRef, useState } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { SeatedAvatar3D, TabletopCanvas, TabletopSurface } from '@arenaverse/tabletop-3d';
import {
  CONGKLAK_P0_LUMBUNG,
  CONGKLAK_P1_LUMBUNG,
  toRelativePitIndex,
  type CongklakAction,
  type CongklakPlayerView,
  type CongklakSeat,
} from './core';

const DECK_Y = 0.54;
const SMALL_PIT_SPACING = 0.96;
const SMALL_PIT_Z = 0.58;
const SMALL_PIT_RADIUS = 0.38;
const LUMBUNG_X = 4.08;
const LUMBUNG_RADIUS = 0.62;
const MAX_VISIBLE_SEEDS = 18;

const SEED_PALETTE = ['#f6efe2', '#2dd4bf', '#f59e0b', '#e8dfc8', '#14b8a6', '#fbbf24'] as const;

interface PitCoords {
  boardPos: number;
  x: number;
  z: number;
  isLumbung: boolean;
  ownerSeat: CongklakSeat;
}

const PIT_COORDS: readonly PitCoords[] = (() => {
  const arr: PitCoords[] = [];
  // 0..6: P0 South small pits, left-to-right
  for (let i = 0; i <= 6; i += 1) {
    arr.push({
      boardPos: i,
      x: (i - 3) * SMALL_PIT_SPACING,
      z: SMALL_PIT_Z,
      isLumbung: false,
      ownerSeat: 0,
    });
  }
  // 7: P0 Lumbung (East/Right)
  arr.push({
    boardPos: CONGKLAK_P0_LUMBUNG,
    x: LUMBUNG_X,
    z: 0,
    isLumbung: true,
    ownerSeat: 0,
  });
  // 8..14: P1 North small pits, counterclockwise (8 opposite 6, 14 opposite 0)
  for (let pos = 8; pos <= 14; pos += 1) {
    const col = 14 - pos;
    arr.push({
      boardPos: pos,
      x: (col - 3) * SMALL_PIT_SPACING,
      z: -SMALL_PIT_Z,
      isLumbung: false,
      ownerSeat: 1,
    });
  }
  // 15: P1 Lumbung (West/Left)
  arr.push({
    boardPos: CONGKLAK_P1_LUMBUNG,
    x: -LUMBUNG_X,
    z: 0,
    isLumbung: true,
    ownerSeat: 1,
  });
  return arr;
})();

function seededHash(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/* -------------------------------------------------------------------------- */
/*                     Cached Procedural Nusantara Textures                   */
/* -------------------------------------------------------------------------- */

let cachedTeakTex: THREE.CanvasTexture | null = null;
let cachedPitTex: THREE.CanvasTexture | null = null;
let cachedBatikBorderTex: THREE.CanvasTexture | null = null;

function getTeakWoodTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (cachedTeakTex) return cachedTeakTex;

  const w = 1024;
  const h = 384;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Deep rich Javanese teak base
  const base = ctx.createLinearGradient(0, 0, w, h);
  base.addColorStop(0, '#7c4723');
  base.addColorStop(0.35, '#8f552b');
  base.addColorStop(0.7, '#6f3d1d');
  base.addColorStop(1, '#824b25');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);

  // Flowing organic teak wood grain fibers
  for (let y = 0; y < h; y += 3) {
    ctx.beginPath();
    const waveFreq = 0.008 + (y % 17) * 0.0005;
    const waveAmp = 3.5 + Math.sin(y * 0.07) * 3;
    ctx.moveTo(0, y);
    for (let x = 0; x <= w; x += 32) {
      const dy = Math.sin(x * waveFreq + y * 0.04) * waveAmp;
      ctx.lineTo(x, y + dy);
    }
    const dark = y % 9 < 4;
    ctx.strokeStyle = dark ? 'rgba(42, 20, 8, 0.24)' : 'rgba(218, 158, 92, 0.14)';
    ctx.lineWidth = y % 12 === 0 ? 2.6 : 1.3;
    ctx.stroke();
  }

  // Subtle carved darker border vignette along the deck edges
  const vignette = ctx.createRadialGradient(w / 2, h / 2, h * 0.25, w / 2, h / 2, w * 0.56);
  vignette.addColorStop(0, 'rgba(255, 224, 178, 0.08)');
  vignette.addColorStop(1, 'rgba(24, 10, 4, 0.34)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, w, h);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  cachedTeakTex = tex;
  return tex;
}

function getRecessedPitTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (cachedPitTex) return cachedPitTex;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const grad = ctx.createRadialGradient(
    size * 0.52,
    size * 0.54,
    size * 0.06,
    size * 0.5,
    size * 0.5,
    size * 0.5,
  );
  grad.addColorStop(0, '#160a04');
  grad.addColorStop(0.45, '#2b1408');
  grad.addColorStop(0.78, '#4a2611');
  grad.addColorStop(0.95, '#6d3a1b');
  grad.addColorStop(1, '#3b1c0b');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Subtle concentric lathe/carving rings inside bowl
  ctx.strokeStyle = 'rgba(255, 214, 165, 0.08)';
  ctx.lineWidth = 2;
  for (let r = 34; r < 118; r += 20) {
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  cachedPitTex = tex;
  return tex;
}

function getBatikFeltTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (cachedBatikBorderTex) return cachedBatikBorderTex;

  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#0f3f38';
  ctx.fillRect(0, 0, size, size);

  // Subtle Kawung-inspired Nusantara geometric watermark pattern
  const step = 64;
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.09)';
  ctx.fillStyle = 'rgba(45, 212, 191, 0.045)';
  ctx.lineWidth = 1.4;
  for (let gy = 0; gy <= size; gy += step) {
    for (let gx = 0; gx <= size; gx += step) {
      ctx.beginPath();
      ctx.arc(gx, gy, 18, 0, Math.PI * 2);
      ctx.stroke();

      // 4-petal kawung rosette
      const r = 10;
      const d = 14;
      for (const [dx, dy] of [
        [-d, 0],
        [d, 0],
        [0, -d],
        [0, d],
      ]) {
        ctx.beginPath();
        ctx.ellipse(gx + dx, gy + dy, r * 0.55, r * 0.9, dx !== 0 ? Math.PI / 2 : 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3.5, 2);
  tex.needsUpdate = true;
  cachedBatikBorderTex = tex;
  return tex;
}

/* -------------------------------------------------------------------------- */
/*                               3D Subcomponents                             */
/* -------------------------------------------------------------------------- */

function SeedMound({
  count,
  pitPos,
  isLumbung,
}: {
  count: number;
  pitPos: number;
  isLumbung: boolean;
}) {
  const visible = Math.min(count, MAX_VISIBLE_SEEDS);
  const spreadRadius = isLumbung ? 0.38 : 0.23;
  const seedScale = isLumbung ? 0.088 : 0.082;
  const abundanceLift = count > MAX_VISIBLE_SEEDS ? Math.min(0.14, (count - MAX_VISIBLE_SEEDS) * 0.004) : 0;

  const placements = useMemo(() => {
    const items: Array<{
      x: number;
      y: number;
      z: number;
      rotY: number;
      rotZ: number;
      color: string;
    }> = [];
    for (let i = 0; i < visible; i += 1) {
      const layer = i < 7 ? 0 : i < 13 ? 1 : 2;
      const layerRadiusFactor = layer === 0 ? 1 : layer === 1 ? 0.7 : 0.42;
      const h1 = seededHash(pitPos * 37 + i * 11 + 1);
      const h2 = seededHash(pitPos * 53 + i * 17 + 3);
      const h3 = seededHash(pitPos * 71 + i * 23 + 7);
      const angle = i * 2.39996 + h1 * 0.35;
      const rad =
        i === 0
          ? 0.02
          : Math.sqrt(((i % 7) + 0.5) / 7) * spreadRadius * layerRadiusFactor * (0.8 + h2 * 0.28);
      const x = Math.cos(angle) * rad;
      const z = Math.sin(angle) * rad;
      const y = DECK_Y + 0.055 + layer * 0.068 + abundanceLift * (layer === 0 ? 0.35 : 0.85) + h3 * 0.012;
      const color = SEED_PALETTE[(pitPos * 3 + i) % SEED_PALETTE.length];
      items.push({
        x,
        y,
        z,
        rotY: h1 * Math.PI * 2,
        rotZ: (h2 - 0.5) * 0.35,
        color,
      });
    }
    return items;
  }, [visible, pitPos, spreadRadius, abundanceLift]);

  if (visible === 0) return null;

  return (
    <group>
      {placements.map((p, idx) => (
        <mesh
          key={idx}
          position={[p.x, p.y, p.z]}
          rotation={[0, p.rotY, p.rotZ]}
          scale={[1, 0.72, 1.2]}
          castShadow
          receiveShadow
        >
          <sphereGeometry args={[seedScale, 12, 10]} />
          <meshStandardMaterial
            color={p.color}
            roughness={0.18}
            metalness={0.16}
            emissive={p.color === '#2dd4bf' ? '#0d9488' : p.color === '#f59e0b' ? '#92400e' : '#000000'}
            emissiveIntensity={p.color === '#f6efe2' || p.color === '#e8dfc8' ? 0 : 0.14}
          />
        </mesh>
      ))}
    </group>
  );
}

function PulsingRing({
  radiusInner,
  radiusOuter,
  color,
  y,
  speed = 4.2,
  baseOpacity = 0.65,
}: {
  radiusInner: number;
  radiusOuter: number;
  color: string;
  y: number;
  speed?: number;
  baseOpacity?: number;
}) {
  const meshRef = useRef<THREE.Mesh | null>(null);
  const matRef = useRef<THREE.MeshBasicMaterial | null>(null);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    const pulse = 0.5 + 0.5 * Math.sin(t * speed);
    if (meshRef.current) {
      const s = 1 + pulse * 0.065;
      meshRef.current.scale.set(s, s, 1);
    }
    if (matRef.current) {
      matRef.current.opacity = Math.min(1, baseOpacity + pulse * 0.32);
    }
  });

  return (
    <mesh ref={meshRef} position={[0, y, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[radiusInner, radiusOuter, 40]} />
      <meshBasicMaterial
        ref={matRef}
        color={color}
        transparent
        opacity={baseOpacity}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
}

function CarvedBoatHull() {
  const teakTex = useMemo(() => getTeakWoodTexture(), []);

  const hullGeo = useMemo(() => {
    const shape = new THREE.Shape();
    shape.moveTo(-5.18, 0);
    shape.bezierCurveTo(-5.18, 0.94, -4.18, 1.48, -2.75, 1.48);
    shape.lineTo(2.75, 1.48);
    shape.bezierCurveTo(4.18, 1.48, 5.18, 0.94, 5.18, 0);
    shape.bezierCurveTo(5.18, -0.94, 4.18, -1.48, 2.75, -1.48);
    shape.lineTo(-2.75, -1.48);
    shape.bezierCurveTo(-4.18, -1.48, -5.18, -0.94, -5.18, 0);

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.42,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.07,
      bevelSegments: 4,
      curveSegments: 28,
    });
    geo.computeVertexNormals();
    return geo;
  }, []);

  const skirtGeo = useMemo(() => {
    const shape = new THREE.Shape();
    shape.moveTo(-4.88, 0);
    shape.bezierCurveTo(-4.88, 0.8, -3.9, 1.28, -2.6, 1.28);
    shape.lineTo(2.6, 1.28);
    shape.bezierCurveTo(3.9, 1.28, 4.88, 0.8, 4.88, 0);
    shape.bezierCurveTo(4.88, -0.8, 3.9, -1.28, 2.6, -1.28);
    shape.lineTo(-2.6, -1.28);
    shape.bezierCurveTo(-3.9, -1.28, -4.88, -0.8, -4.88, 0);
    return new THREE.ExtrudeGeometry(shape, {
      depth: 0.14,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.03,
      bevelSegments: 2,
      curveSegments: 24,
    });
  }, []);

  return (
    <group>
      {/* Lower plinth foot skirt */}
      <mesh
        geometry={skirtGeo}
        position={[0, 0.02, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial color="#3d200e" roughness={0.58} metalness={0.08} />
      </mesh>

      {/* Main carved teak boat hull */}
      <mesh
        geometry={hullGeo}
        position={[0, 0.06, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial
          map={teakTex ?? undefined}
          color={teakTex ? '#f5dfcb' : '#7c4723'}
          roughness={0.38}
          metalness={0.08}
        />
      </mesh>

      {/* Brass filigree center spine & side trim strips */}
      <mesh position={[0, DECK_Y + 0.004, 0]}>
        <boxGeometry args={[6.4, 0.008, 0.035]} />
        <meshStandardMaterial color="#d4af37" metalness={0.82} roughness={0.28} />
      </mesh>
      <mesh position={[0, DECK_Y + 0.004, 1.32]}>
        <boxGeometry args={[5.8, 0.008, 0.028]} />
        <meshStandardMaterial color="#d4af37" metalness={0.82} roughness={0.28} />
      </mesh>
      <mesh position={[0, DECK_Y + 0.004, -1.32]}>
        <boxGeometry args={[5.8, 0.008, 0.028]} />
        <meshStandardMaterial color="#d4af37" metalness={0.82} roughness={0.28} />
      </mesh>

      {/* Carved ornamental diamond rosettes along the spine */}
      {[-2.4, -0.96, 0, 0.96, 2.4].map((rx, idx) => (
        <mesh key={idx} position={[rx, DECK_Y + 0.009, 0]} rotation={[0, Math.PI / 4, 0]}>
          <boxGeometry args={[0.1, 0.012, 0.1]} />
          <meshStandardMaterial color="#e5c158" metalness={0.88} roughness={0.22} />
        </mesh>
      ))}

      {/* Ornamental curved dragon / perahu finials at West & East ends */}
      {([-1, 1] as const).map((dir) => (
        <group key={dir} position={[dir * 5.02, 0, 0]} rotation={[0, dir === 1 ? 0 : Math.PI, 0]}>
          {/* Sweeping wooden crest */}
          <mesh position={[0.18, 0.44, 0]} rotation={[0, 0, -0.42]} castShadow>
            <coneGeometry args={[0.3, 0.62, 10]} />
            <meshStandardMaterial color="#593016" roughness={0.36} metalness={0.1} />
          </mesh>
          {/* Brass lotus medallion */}
          <mesh position={[0.22, 0.59, 0]} castShadow>
            <sphereGeometry args={[0.11, 16, 14]} />
            <meshStandardMaterial color="#d4af37" metalness={0.88} roughness={0.2} />
          </mesh>
          <mesh position={[0.22, 0.59, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.15, 0.022, 8, 20]} />
            <meshStandardMaterial color="#f5d061" metalness={0.9} roughness={0.22} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/* -------------------------------------------------------------------------- */
/*                               Main 3D Scene                                */
/* -------------------------------------------------------------------------- */

export interface CongklakScene3DProps {
  view: CongklakPlayerView;
  isSpectator?: boolean;
  onAction: (action: CongklakAction) => void;
  onPitClickSound?: () => void;
  fallback: React.ReactNode;
  onWebGLContextLost?: () => void;
}

export function CongklakScene3D({
  view,
  isSpectator = false,
  onAction,
  onPitClickSound,
  fallback,
  onWebGLContextLost,
}: CongklakScene3DProps): React.ReactElement {
  const pitTex = useMemo(() => getRecessedPitTexture(), []);
  const batikTex = useMemo(() => getBatikFeltTexture(), []);
  const [hoveredPos, setHoveredPos] = useState<number | null>(null);

  const viewerSeat: CongklakSeat = view.mySeat ?? 0;
  const oppSeat: CongklakSeat = viewerSeat === 0 ? 1 : 0;
  const opponent = view.players.find((p) => p.seatIndex === oppSeat);
  const isMyTurn = !isSpectator && view.phase === 'playing' && view.myPlayerId === view.currentTurnPlayerId;
  const legalSet = useMemo(() => new Set(view.legalPitIndices), [view.legalPitIndices]);

  const boardRotY = viewerSeat === 1 ? Math.PI : 0;
  const lastEvent = view.lastEvent;

  const isEn = view.locale === 'en';
  const oppStatusPill =
    opponent && opponent.playerId === view.currentTurnPlayerId
      ? lastEvent?.extraTurn && lastEvent.actorSeat === oppSeat
        ? isEn
          ? 'EXTRA TURN!'
          : 'MAIN LAGI!'
        : isEn
          ? 'THINKING'
          : 'GILIRAN'
      : undefined;

  return (
    <div
      style={{
        width: '100%',
        height: 'min(54vh, 460px)',
        minHeight: 330,
        borderRadius: 18,
        overflow: 'hidden',
        border: '1px solid rgba(212, 175, 55, 0.34)',
        boxShadow: '0 20px 44px rgba(2, 6, 23, 0.62)',
      }}
    >
      <TabletopCanvas
        fallback={fallback}
        cameraPosition={[0, 7.6, 8.6]}
        cameraFov={38}
        target={[0, 0.25, -0.25]}
        backgroundColor="#071916"
        fogNear={17}
        fogFar={38}
        minPolarAngle={0.3}
        maxPolarAngle={Math.PI * 0.43}
        minDistance={6.2}
        maxDistance={16.5}
        height="100%"
        minHeight={330}
        onWebGLContextLost={onWebGLContextLost}
      >
        <TabletopSurface
          width={12.6}
          depth={6.5}
          feltColor="#0f3f38"
          feltBorderColor="#072520"
          rimColor="#5b341a"
          brassColor="#d4af37"
          y={0}
        >
          {/* Subtle Nusantara Kawung batik felt inlay mat under the boat board */}
          {batikTex && (
            <mesh position={[0, 0.004, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
              <planeGeometry args={[11.8, 5.7]} />
              <meshStandardMaterial
                map={batikTex}
                roughness={0.88}
                metalness={0.04}
                transparent
                opacity={0.92}
              />
            </mesh>
          )}

          {/* Opponent seated across the table (North) */}
          {opponent && (
            <SeatedAvatar3D
              position={[0, 0, -2.38]}
              rotationY={0}
              nickname={opponent.nickname}
              avatarConfig={opponent.avatarConfig}
              isActiveTurn={opponent.playerId === view.currentTurnPlayerId && view.phase === 'playing'}
              isBot={opponent.isBot}
              badge={`${view.pits[oppSeat === 0 ? CONGKLAK_P0_LUMBUNG : CONGKLAK_P1_LUMBUNG] ?? 0}`}
              statusPill={oppStatusPill}
              accentColor="#f59e0b"
              scale={0.88}
              nameplateY={2.0}
            />
          )}

          {/* Carved Teak Boat-Shaped Congklak Board */}
          <group position={[0, 0, 0.25]} rotation={[0, boardRotY, 0]}>
            <CarvedBoatHull />

            {PIT_COORDS.map((pit) => {
              const seedCount = view.pits[pit.boardPos] ?? 0;
              const isOwnPit = !pit.isLumbung && pit.ownerSeat === viewerSeat;
              const relIdx = isOwnPit ? toRelativePitIndex(viewerSeat, pit.boardPos) : -1;
              const isClickable = isMyTurn && isOwnPit && legalSet.has(relIdx) && seedCount > 0;
              const isHovered = hoveredPos === pit.boardPos && isClickable;

              const isCapturedPit =
                lastEvent !== null &&
                lastEvent.capturedCount > 0 &&
                (lastEvent.capturedPit === pit.boardPos || lastEvent.landingPit === pit.boardPos);

              const isExtraTurnStore =
                pit.isLumbung &&
                lastEvent !== null &&
                lastEvent.extraTurn &&
                pit.ownerSeat === lastEvent.actorSeat;

              const radius = pit.isLumbung ? LUMBUNG_RADIUS : SMALL_PIT_RADIUS;
              const innerRadius = radius * 0.87;

              const handleClick = (e: ThreeEvent<MouseEvent>) => {
                if (!isClickable) return;
                e.stopPropagation();
                onPitClickSound?.();
                onAction({ type: 'SOW', pitIndex: relIdx });
              };

              // Put small-pit count pill outside the rim facing the player's own side
              const pillZOffset = pit.isLumbung ? 0 : pit.z > 0 ? 0.56 : -0.56;
              const pillY = pit.isLumbung ? DECK_Y + 0.58 : DECK_Y + 0.22;

              return (
                <group
                  key={pit.boardPos}
                  position={[pit.x, 0, pit.z]}
                  onClick={handleClick}
                  onPointerOver={(e) => {
                    if (!isClickable) return;
                    e.stopPropagation();
                    setHoveredPos(pit.boardPos);
                    if (typeof document !== 'undefined') document.body.style.cursor = 'pointer';
                  }}
                  onPointerOut={() => {
                    if (hoveredPos === pit.boardPos) {
                      setHoveredPos(null);
                      if (typeof document !== 'undefined') document.body.style.cursor = 'auto';
                    }
                  }}
                >
                  {/* Dark carved concave pit floor */}
                  <mesh position={[0, DECK_Y + 0.005, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
                    <circleGeometry args={[innerRadius, 28]} />
                    <meshStandardMaterial
                      map={pitTex ?? undefined}
                      color={pitTex ? '#ffffff' : '#2a1308'}
                      roughness={0.72}
                      metalness={0.05}
                    />
                  </mesh>

                  {/* Carved teak inner lip + antique brass rim collar */}
                  <mesh position={[0, DECK_Y + 0.012, 0]} rotation={[Math.PI / 2, 0, 0]}>
                    <torusGeometry args={[innerRadius + 0.025, pit.isLumbung ? 0.048 : 0.032, 10, 32]} />
                    <meshStandardMaterial
                      color={isHovered ? '#67e8f9' : pit.isLumbung ? '#e0b84b' : '#b58d34'}
                      metalness={0.78}
                      roughness={0.28}
                      emissive={isHovered ? '#06b6d4' : '#000000'}
                      emissiveIntensity={isHovered ? 0.55 : 0}
                    />
                  </mesh>

                  {/* Invisible generous hit cylinder for reliable desktop & touch picking */}
                  {isClickable && (
                    <mesh position={[0, DECK_Y + 0.14, 0]}>
                      <cylinderGeometry args={[radius * 1.12, radius * 1.12, 0.34, 18]} />
                      <meshBasicMaterial transparent opacity={0} depthWrite={false} />
                    </mesh>
                  )}

                  {/* Glowing cyan clickable ring on active player's legal pits */}
                  {isClickable && (
                    <PulsingRing
                      radiusInner={radius * 0.96}
                      radiusOuter={radius * 1.16}
                      color={isHovered ? '#67e8f9' : '#22d3ee'}
                      y={DECK_Y + 0.028}
                      speed={isHovered ? 6.5 : 4.2}
                      baseOpacity={isHovered ? 0.85 : 0.55}
                    />
                  )}

                  {/* Warm golden pulse ring on NEMBAK captured pit or Extra Turn lumbung */}
                  {(isCapturedPit || isExtraTurnStore) && (
                    <PulsingRing
                      radiusInner={radius * 0.94}
                      radiusOuter={radius * 1.24}
                      color={isCapturedPit ? '#f59e0b' : '#fde047'}
                      y={DECK_Y + 0.036}
                      speed={5.8}
                      baseOpacity={0.78}
                    />
                  )}

                  {/* Organic piled cowrie/glass marble seed meshes (capped at 18/pit) */}
                  <SeedMound count={seedCount} pitPos={pit.boardPos} isLumbung={pit.isLumbung} />

                  {/* Crisp numeric count pill */}
                  <Html
                    center
                    distanceFactor={12}
                    position={[0, pillY, pillZOffset]}
                    zIndexRange={[8, 0]}
                    style={{ pointerEvents: 'none' }}
                  >
                    <div
                      style={{
                        minWidth: pit.isLumbung ? 34 : 24,
                        padding: pit.isLumbung ? '3px 9px' : '1px 6px',
                        borderRadius: 999,
                        textAlign: 'center',
                        fontFamily: 'ui-sans-serif, system-ui, -apple-system, sans-serif',
                        fontVariantNumeric: 'tabular-nums',
                        fontSize: pit.isLumbung ? 13 : 11,
                        fontWeight: 800,
                        lineHeight: 1.2,
                        color: pit.isLumbung
                          ? '#fef3c7'
                          : isClickable
                            ? '#ecfeff'
                            : '#f8fafc',
                        background: pit.isLumbung
                          ? 'rgba(38, 20, 8, 0.92)'
                          : isClickable
                            ? 'rgba(8, 51, 68, 0.92)'
                            : 'rgba(11, 16, 32, 0.85)',
                        border: isExtraTurnStore
                          ? '1.5px solid #fde047'
                          : isCapturedPit
                            ? '1.5px solid #f59e0b'
                            : pit.isLumbung
                              ? '1.5px solid rgba(212, 175, 55, 0.85)'
                              : isClickable
                                ? '1.5px solid rgba(34, 211, 238, 0.9)'
                                : '1px solid rgba(148, 163, 184, 0.35)',
                        boxShadow: isExtraTurnStore
                          ? '0 0 12px rgba(253, 224, 71, 0.7)'
                          : isCapturedPit
                            ? '0 0 12px rgba(245, 158, 11, 0.75)'
                            : '0 3px 10px rgba(2, 6, 23, 0.65)',
                        userSelect: 'none',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {seedCount}
                    </div>
                  </Html>
                </group>
              );
            })}
          </group>
        </TabletopSurface>
      </TabletopCanvas>
    </div>
  );
}
