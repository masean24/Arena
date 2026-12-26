'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import {
  DiegeticButton3D,
  DiegeticPlaque3D,
  SeatedAvatar3D,
  TabletopCanvas,
  TabletopSurface,
} from '@arenaverse/tabletop-3d';
import { sfx } from '@arenaverse/ui';
import {
  LUDO_FINISH_PROGRESS,
  type LudoAction,
  type LudoColor,
  type LudoPlayerView,
} from './core';

const CELL = 0.44;
const GRID_SIZE = 15;
const GRID_HALF = GRID_SIZE / 2; // 7.5
const BOARD_SPAN = GRID_SIZE * CELL; // 6.6
const BOARD_FRAME = 0.28;
const BOARD_OUTER = BOARD_SPAN + BOARD_FRAME * 2; // 7.16

const BOARD_BASE_H = 0.22;
const BOARD_SURFACE_Y = BOARD_BASE_H; // top of dark board slab
const TILE_H = 0.055;
const TILE_TOP_Y = BOARD_SURFACE_Y + TILE_H; // 0.275
const YARD_DECK_H = 0.072;
const PYRAMID_H = 0.14;

const DIE_SIZE = 0.78;
const DIE_TRAY_POS: [number, number, number] = [4.35, 0, 2.25];
const DIE_TRAY_ROT: [number, number, number] = [0, -0.34, 0];
const DIE_FLOOR_Y = 0.068;
const DIE_REST_Y = DIE_FLOOR_Y + DIE_SIZE / 2;

const MY_PLAQUE_POS: [number, number, number] = [-4.38, 0.02, 2.15];
const MY_PLAQUE_ROT: [number, number, number] = [0, 0.34, 0];

function gridToWorld(gx: number, gy: number): [number, number] {
  return [(gx + 0.5 - GRID_HALF) * CELL, (gy + 0.5 - GRID_HALF) * CELL];
}

function pyramidSurfaceY(wx: number, wz: number): number {
  const half = 1.5 * CELL;
  const maxAxis = Math.max(Math.abs(wx), Math.abs(wz));
  if (maxAxis >= half) return TILE_TOP_Y;
  return TILE_TOP_Y + (1 - maxAxis / half) * PYRAMID_H;
}

const DIE_TARGET_ROTATIONS: Record<number, [number, number, number]> = {
  1: [0, 0, 0], // +Y up
  2: [-Math.PI / 2, 0, 0], // +Z up
  3: [0, 0, Math.PI / 2], // +X up
  4: [0, 0, -Math.PI / 2], // -X up
  5: [Math.PI / 2, 0, 0], // -Z up
  6: [Math.PI, 0, 0], // -Y up
};

function normalizeAngleDiff(target: number, current: number): number {
  let diff = (target - current) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

function createStarShape(outerR: number, innerR: number): THREE.Shape {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i += 1) {
    const angle = (i * Math.PI) / 5 + Math.PI / 2;
    const r = i % 2 === 0 ? outerR : innerR;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return shape;
}

function createPawnLatheGeometry(): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.148, 0),
    new THREE.Vector2(0.156, 0.024),
    new THREE.Vector2(0.136, 0.062),
    new THREE.Vector2(0.112, 0.092),
    new THREE.Vector2(0.096, 0.16),
    new THREE.Vector2(0.072, 0.28),
    new THREE.Vector2(0.056, 0.35),
    new THREE.Vector2(0.088, 0.372),
    new THREE.Vector2(0.084, 0.398),
    new THREE.Vector2(0.056, 0.415),
  ];
  // Smooth glossy dome head
  const domeCenterY = 0.478;
  const domeR = 0.098;
  const steps = 10;
  for (let i = 0; i <= steps; i += 1) {
    const theta = -Math.PI * 0.36 + (i / steps) * (Math.PI * 0.86);
    pts.push(
      new THREE.Vector2(
        Math.max(0, Math.cos(theta) * domeR),
        domeCenterY + Math.sin(theta) * domeR,
      ),
    );
  }
  const geom = new THREE.LatheGeometry(pts, 28);
  geom.computeVertexNormals();
  return geom;
}

function createPyramidWedgeGeometry(
  v0: [number, number, number],
  v1: [number, number, number],
  v2: [number, number, number],
): THREE.BufferGeometry {
  const geom = new THREE.BufferGeometry();
  const vertices = new Float32Array([...v0, ...v1, ...v2]);
  geom.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
  geom.computeVertexNormals();
  return geom;
}

/* -------------------------------------------------------------------------- */
/*                               Ludo Board 3D                                */
/* -------------------------------------------------------------------------- */

interface LudoBoard3DProps {
  hex: Record<LudoColor, string>;
  darkTint: Record<LudoColor, string>;
  outerCoords: readonly [number, number][];
  homeLanes: Record<LudoColor, readonly [number, number][]>;
  yardSlots: Record<LudoColor, readonly [number, number][]>;
  starIndices: readonly number[];
}

function LudoBoard3D({
  hex,
  darkTint,
  outerCoords,
  homeLanes,
  yardSlots,
  starIndices,
}: LudoBoard3DProps) {
  const starGeo = useMemo(() => {
    const shape = createStarShape(0.14, 0.062);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.022,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.007,
      bevelSegments: 2,
    });
    geo.computeVertexNormals();
    return geo;
  }, []);

  const centerStarGeo = useMemo(() => {
    const shape = createStarShape(0.18, 0.08);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.032,
      bevelEnabled: true,
      bevelThickness: 0.01,
      bevelSize: 0.009,
      bevelSegments: 2,
    });
    geo.computeVertexNormals();
    return geo;
  }, []);

  const wedges = useMemo(() => {
    const h = 1.5 * CELL;
    const b = TILE_TOP_Y;
    const p = TILE_TOP_Y + PYRAMID_H;
    return [
      {
        color: 'coral' as LudoColor,
        geo: createPyramidWedgeGeometry([-h, b, -h], [-h, b, h], [0, p, 0]),
      },
      {
        color: 'cyan' as LudoColor,
        geo: createPyramidWedgeGeometry([h, b, -h], [-h, b, -h], [0, p, 0]),
      },
      {
        color: 'amber' as LudoColor,
        geo: createPyramidWedgeGeometry([h, b, h], [h, b, -h], [0, p, 0]),
      },
      {
        color: 'emerald' as LudoColor,
        geo: createPyramidWedgeGeometry([-h, b, h], [h, b, h], [0, p, 0]),
      },
    ];
  }, []);

  useEffect(() => {
    return () => {
      starGeo.dispose();
      centerStarGeo.dispose();
      wedges.forEach((w) => w.geo.dispose());
    };
  }, [starGeo, centerStarGeo, wedges]);

  const starSet = useMemo(() => new Set<number>(starIndices), [starIndices]);

  const yards: ReadonlyArray<{ color: LudoColor; gx: number; gy: number }> = [
    { color: 'coral', gx: 0, gy: 0 },
    { color: 'cyan', gx: 9, gy: 0 },
    { color: 'amber', gx: 9, gy: 9 },
    { color: 'emerald', gx: 0, gy: 9 },
  ];

  const startColors: Record<number, LudoColor> = {
    0: 'coral',
    13: 'cyan',
    26: 'amber',
    39: 'emerald',
  };

  const cornerPosts: ReadonlyArray<[number, number]> = [
    [-BOARD_OUTER / 2 + 0.14, -BOARD_OUTER / 2 + 0.14],
    [BOARD_OUTER / 2 - 0.14, -BOARD_OUTER / 2 + 0.14],
    [-BOARD_OUTER / 2 + 0.14, BOARD_OUTER / 2 - 0.14],
    [BOARD_OUTER / 2 - 0.14, BOARD_OUTER / 2 - 0.14],
  ];

  return (
    <group>
      {/* Heavy beveled obsidian board plinth */}
      <RoundedBox
        args={[BOARD_OUTER, BOARD_BASE_H, BOARD_OUTER]}
        radius={0.07}
        smoothness={3}
        position={[0, BOARD_BASE_H / 2, 0]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial color="#0b1220" roughness={0.34} metalness={0.32} />
      </RoundedBox>

      {/* Raised brushed-gold inlay frame around the 15x15 playfield */}
      {[
        { pos: [0, BOARD_SURFACE_Y + 0.018, -BOARD_SPAN / 2 - 0.06] as [number, number, number], size: [BOARD_SPAN + 0.18, 0.036, 0.06] as [number, number, number] },
        { pos: [0, BOARD_SURFACE_Y + 0.018, BOARD_SPAN / 2 + 0.06] as [number, number, number], size: [BOARD_SPAN + 0.18, 0.036, 0.06] as [number, number, number] },
        { pos: [-BOARD_SPAN / 2 - 0.06, BOARD_SURFACE_Y + 0.018, 0] as [number, number, number], size: [0.06, 0.036, BOARD_SPAN + 0.06] as [number, number, number] },
        { pos: [BOARD_SPAN / 2 + 0.06, BOARD_SURFACE_Y + 0.018, 0] as [number, number, number], size: [0.06, 0.036, BOARD_SPAN + 0.06] as [number, number, number] },
      ].map((bar, idx) => (
        <mesh key={idx} position={bar.pos} castShadow receiveShadow>
          <boxGeometry args={bar.size} />
          <meshStandardMaterial color="#d4af37" roughness={0.28} metalness={0.78} />
        </mesh>
      ))}

      {/* Corner brass rivets */}
      {cornerPosts.map(([cx, cz], idx) => (
        <mesh key={idx} position={[cx, BOARD_SURFACE_Y + 0.02, cz]} castShadow>
          <cylinderGeometry args={[0.075, 0.09, 0.045, 16]} />
          <meshStandardMaterial color="#e2be52" roughness={0.24} metalness={0.82} />
        </mesh>
      ))}

      {/* Subtle recessed playfield mat */}
      <mesh position={[0, BOARD_SURFACE_Y + 0.004, 0]} receiveShadow>
        <boxGeometry args={[BOARD_SPAN + 0.06, 0.008, BOARD_SPAN + 0.06]} />
        <meshStandardMaterial color="#090e1a" roughness={0.48} metalness={0.2} />
      </mesh>

      {/* 4 Raised Corner Home Bases (Yards) */}
      {yards.map(({ color, gx, gy }) => {
        const cx = (gx + 3 - GRID_HALF) * CELL;
        const cz = (gy + 3 - GRID_HALF) * CELL;
        const deckSpan = 6 * CELL - 0.04;
        const wellSpan = 4.4 * CELL;
        const deckTopY = BOARD_SURFACE_Y + YARD_DECK_H;
        const rimColor = hex[color];

        return (
          <group key={color}>
            {/* Colored raised yard base deck */}
            <RoundedBox
              args={[deckSpan, YARD_DECK_H, deckSpan]}
              radius={0.04}
              smoothness={2}
              position={[cx, BOARD_SURFACE_Y + YARD_DECK_H / 2, cz]}
              castShadow
              receiveShadow
            >
              <meshPhysicalMaterial
                color={darkTint[color]}
                roughness={0.26}
                metalness={0.18}
                clearcoat={0.65}
                clearcoatRoughness={0.18}
              />
            </RoundedBox>

            {/* Bright beveled accent rim around yard */}
            {[
              { p: [cx, deckTopY + 0.012, cz - deckSpan / 2 + 0.045] as [number, number, number], s: [deckSpan - 0.02, 0.024, 0.06] as [number, number, number] },
              { p: [cx, deckTopY + 0.012, cz + deckSpan / 2 - 0.045] as [number, number, number], s: [deckSpan - 0.02, 0.024, 0.06] as [number, number, number] },
              { p: [cx - deckSpan / 2 + 0.045, deckTopY + 0.012, cz] as [number, number, number], s: [0.06, 0.024, deckSpan - 0.08] as [number, number, number] },
              { p: [cx + deckSpan / 2 - 0.045, deckTopY + 0.012, cz] as [number, number, number], s: [0.06, 0.024, deckSpan - 0.08] as [number, number, number] },
            ].map((r, idx) => (
              <mesh key={idx} position={r.p} castShadow receiveShadow>
                <boxGeometry args={r.s} />
                <meshPhysicalMaterial
                  color={rimColor}
                  emissive={rimColor}
                  emissiveIntensity={0.16}
                  roughness={0.2}
                  metalness={0.15}
                  clearcoat={0.85}
                  clearcoatRoughness={0.1}
                />
              </mesh>
            ))}

            {/* Dark inner recessed yard well */}
            <RoundedBox
              args={[wellSpan, 0.026, wellSpan]}
              radius={0.03}
              smoothness={2}
              position={[cx, deckTopY + 0.008, cz]}
              receiveShadow
            >
              <meshStandardMaterial color="#0b101d" roughness={0.38} metalness={0.22} />
            </RoundedBox>

            {/* 4 Pawn home sockets */}
            {yardSlots[color].map(([sx, sy], idx) => {
              const [wx, wz] = gridToWorld(sx, sy);
              return (
                <group key={idx} position={[wx, deckTopY + 0.022, wz]}>
                  <mesh receiveShadow>
                    <cylinderGeometry args={[CELL * 0.41, CELL * 0.43, 0.016, 24]} />
                    <meshStandardMaterial color="#141e33" roughness={0.32} metalness={0.24} />
                  </mesh>
                  <mesh position={[0, 0.012, 0]} rotation={[Math.PI / 2, 0, 0]}>
                    <torusGeometry args={[CELL * 0.39, 0.024, 10, 28]} />
                    <meshPhysicalMaterial
                      color={rimColor}
                      emissive={rimColor}
                      emissiveIntensity={0.22}
                      roughness={0.18}
                      metalness={0.2}
                      clearcoat={0.9}
                    />
                  </mesh>
                </group>
              );
            })}
          </group>
        );
      })}

      {/* 52 Outer Track Tiles */}
      {outerCoords.map(([gx, gy], idx) => {
        const [wx, wz] = gridToWorld(gx, gy);
        const startCol = startColors[idx];
        const isStar = starSet.has(idx);
        const tileColor = startCol ? darkTint[startCol] : '#1c2840';
        const capColor = startCol ? hex[startCol] : '#263656';

        return (
          <group key={idx} position={[wx, 0, wz]}>
            {/* Main glossy tile block */}
            <RoundedBox
              args={[CELL - 0.028, TILE_H, CELL - 0.028]}
              radius={0.018}
              smoothness={2}
              position={[0, BOARD_SURFACE_Y + TILE_H / 2, 0]}
              castShadow
              receiveShadow
            >
              <meshPhysicalMaterial
                color={tileColor}
                roughness={0.24}
                metalness={0.2}
                clearcoat={0.78}
                clearcoatRoughness={0.12}
              />
            </RoundedBox>

            {/* Bright beveled top inlay cap */}
            <mesh position={[0, TILE_TOP_Y + 0.004, 0]} receiveShadow>
              <boxGeometry args={[CELL - 0.095, 0.008, CELL - 0.095]} />
              <meshPhysicalMaterial
                color={capColor}
                emissive={startCol ? capColor : '#000000'}
                emissiveIntensity={startCol ? 0.25 : 0}
                roughness={0.2}
                metalness={0.16}
                clearcoat={0.85}
                clearcoatRoughness={0.1}
              />
            </mesh>

            {/* Embossed golden 3D star on safe tiles */}
            {isStar && (
              <mesh
                geometry={starGeo}
                position={[0, TILE_TOP_Y + 0.008, 0]}
                rotation={[-Math.PI / 2, 0, 0]}
                castShadow
                receiveShadow
              >
                <meshStandardMaterial
                  color="#fbbf24"
                  emissive="#b45309"
                  emissiveIntensity={0.22}
                  metalness={0.82}
                  roughness={0.2}
                />
              </mesh>
            )}
          </group>
        );
      })}

      {/* Private Colored Home Lanes (5 beveled tiles per color) */}
      {(Object.keys(homeLanes) as LudoColor[]).map((col) =>
        homeLanes[col].map(([gx, gy], idx) => {
          const [wx, wz] = gridToWorld(gx, gy);
          return (
            <group key={`${col}-${idx}`} position={[wx, 0, wz]}>
              <RoundedBox
                args={[CELL - 0.028, TILE_H + 0.006, CELL - 0.028]}
                radius={0.018}
                smoothness={2}
                position={[0, BOARD_SURFACE_Y + (TILE_H + 0.006) / 2, 0]}
                castShadow
                receiveShadow
              >
                <meshPhysicalMaterial
                  color={hex[col]}
                  emissive={hex[col]}
                  emissiveIntensity={0.18}
                  roughness={0.2}
                  metalness={0.12}
                  clearcoat={0.92}
                  clearcoatRoughness={0.08}
                />
              </RoundedBox>
              {/* Glossy inner highlight tile */}
              <mesh position={[0, TILE_TOP_Y + 0.01, 0]} receiveShadow>
                <boxGeometry args={[CELL - 0.14, 0.008, CELL - 0.14]} />
                <meshPhysicalMaterial
                  color="#ffffff"
                  transparent
                  opacity={0.18}
                  roughness={0.1}
                  clearcoat={1}
                />
              </mesh>
            </group>
          );
        }),
      )}

      {/* Center Finish 4-Triangle Pyramid */}
      <group>
        {/* Solid plinth underneath pyramid */}
        <mesh position={[0, BOARD_SURFACE_Y + TILE_H / 2, 0]} receiveShadow>
          <boxGeometry args={[3 * CELL, TILE_H, 3 * CELL]} />
          <meshStandardMaterial color="#0f172a" roughness={0.3} metalness={0.25} />
        </mesh>

        {wedges.map((w) => (
          <mesh key={w.color} geometry={w.geo} castShadow receiveShadow>
            <meshPhysicalMaterial
              color={hex[w.color]}
              emissive={hex[w.color]}
              emissiveIntensity={0.2}
              roughness={0.18}
              metalness={0.12}
              clearcoat={0.95}
              clearcoatRoughness={0.07}
            />
          </mesh>
        ))}

        {/* Center medallion pedestal + gold star crest */}
        <mesh position={[0, TILE_TOP_Y + PYRAMID_H + 0.002, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.25, 0.29, 0.055, 28]} />
          <meshStandardMaterial color="#0b1220" roughness={0.26} metalness={0.45} />
        </mesh>
        <mesh
          position={[0, TILE_TOP_Y + PYRAMID_H + 0.032, 0]}
          rotation={[Math.PI / 2, 0, 0]}
        >
          <torusGeometry args={[0.24, 0.022, 10, 32]} />
          <meshStandardMaterial color="#fbbf24" metalness={0.85} roughness={0.2} />
        </mesh>
        <mesh
          geometry={centerStarGeo}
          position={[0, TILE_TOP_Y + PYRAMID_H + 0.022, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          castShadow
        >
          <meshStandardMaterial
            color="#fde047"
            emissive="#d97706"
            emissiveIntensity={0.3}
            metalness={0.86}
            roughness={0.18}
          />
        </mesh>
      </group>
    </group>
  );
}

/* -------------------------------------------------------------------------- */
/*                                Ludo Pawn 3D                                */
/* -------------------------------------------------------------------------- */

interface PawnRenderData {
  key: string;
  playerId: string;
  color: LudoColor;
  tokenIdx: 0 | 1 | 2 | 3;
  progress: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  isLegal: boolean;
  scale: number;
}

interface LudoPawn3DProps {
  pawn: PawnRenderData;
  hexColor: string;
  geometry: THREE.LatheGeometry;
  onSelect: (tokenIndex: 0 | 1 | 2 | 3) => void;
  onHoverChange: (hovered: boolean) => void;
}

function LudoPawn3D({
  pawn,
  hexColor,
  geometry,
  onSelect,
  onHoverChange,
}: LudoPawn3DProps) {
  // NEVER bind JSX `position` on the useFrame-lerped group ref!
  const groupRef = useRef<THREE.Group | null>(null);
  const ringRef = useRef<THREE.Mesh | null>(null);
  const ringMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const haloRef = useRef<THREE.Mesh | null>(null);
  const initializedRef = useRef(false);
  const [hovered, setHovered] = useState(false);

  const phaseOffset = pawn.tokenIdx * 1.1;

  useFrame(({ clock }, delta) => {
    const g = groupRef.current;
    if (!g) return;

    if (!initializedRef.current) {
      g.position.set(pawn.targetX, pawn.targetY, pawn.targetZ);
      initializedRef.current = true;
      return;
    }

    const dt = Math.min(delta, 0.05);
    const lerpFactor = 1 - Math.exp(-dt * 11);

    const dx = pawn.targetX - g.position.x;
    const dz = pawn.targetZ - g.position.z;
    const horizDist = Math.hypot(dx, dz);

    g.position.x += dx * lerpFactor;
    g.position.z += dz * lerpFactor;

    // Gentle parabolic hop when moving across tiles + lively bounce when legal
    const hopLift = horizDist > 0.04 ? Math.min(0.42, horizDist * 0.45) : 0;
    const t = clock.getElapsedTime();
    const legalBounce = pawn.isLegal
      ? Math.abs(Math.sin(t * 5.2 + phaseOffset)) * (hovered ? 0.14 : 0.095)
      : 0;

    const desiredY = pawn.targetY + hopLift + legalBounce;
    g.position.y += (desiredY - g.position.y) * lerpFactor;

    if (ringRef.current && ringMatRef.current) {
      const pulse = 0.5 + 0.5 * Math.sin(t * 6 + phaseOffset);
      const s = (hovered ? 1.14 : 1.0) + pulse * 0.12;
      ringRef.current.scale.set(s, s, 1);
      ringMatRef.current.opacity = 0.65 + pulse * 0.35;
    }
    if (haloRef.current) {
      haloRef.current.position.y = 0.06 + Math.abs(Math.sin(t * 5.2 + phaseOffset)) * 0.08;
      haloRef.current.rotation.z = t * 1.8;
    }
  });

  const handleClick = (e: { stopPropagation: () => void }) => {
    if (!pawn.isLegal) return;
    e.stopPropagation();
    sfx.hit(true);
    onSelect(pawn.tokenIdx);
  };

  return (
    <group ref={groupRef} scale={pawn.scale}>
      {/* Sculpted glossy conical dome-head pawn */}
      <mesh
        geometry={geometry}
        castShadow
        receiveShadow
        onClick={handleClick}
        onPointerOver={(e) => {
          if (!pawn.isLegal) return;
          e.stopPropagation();
          setHovered(true);
          onHoverChange(true);
        }}
        onPointerOut={() => {
          if (!pawn.isLegal) return;
          setHovered(false);
          onHoverChange(false);
        }}
      >
        <meshPhysicalMaterial
          color={hexColor}
          emissive={pawn.isLegal ? (hovered ? '#ffffff' : hexColor) : '#000000'}
          emissiveIntensity={pawn.isLegal ? (hovered ? 0.38 : 0.24) : 0}
          roughness={0.14}
          metalness={0.08}
          clearcoat={1.0}
          clearcoatRoughness={0.06}
          reflectivity={0.95}
        />
      </mesh>

      {/* Crisp white glossy specular bead catchlight on dome shoulder */}
      <mesh position={[-0.036, 0.515, 0.068]}>
        <sphereGeometry args={[0.024, 10, 10]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.78} />
      </mesh>

      {/* Subtle dark contact shadow collar ring at foot */}
      <mesh position={[0, 0.006, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.142, 0.168, 24]} />
        <meshBasicMaterial color="#050811" transparent opacity={0.62} />
      </mesh>

      {/* Legal-pawn elevated cyan/white bouncing ring + generous invisible hit target */}
      {pawn.isLegal && (
        <>
          <mesh
            position={[0, 0.28, 0]}
            onClick={handleClick}
            onPointerOver={(e) => {
              e.stopPropagation();
              setHovered(true);
              onHoverChange(true);
            }}
            onPointerOut={() => {
              setHovered(false);
              onHoverChange(false);
            }}
          >
            <cylinderGeometry args={[0.24, 0.24, 0.68, 16]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>

          <mesh ref={ringRef} position={[0, 0.022, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.18, 0.245, 28]} />
            <meshBasicMaterial
              ref={ringMatRef}
              color={hovered ? '#ffffff' : '#67e8f9'}
              transparent
              opacity={0.9}
              side={THREE.DoubleSide}
            />
          </mesh>

          <mesh ref={haloRef} position={[0, 0.08, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.205, 0.022, 10, 28]} />
            <meshBasicMaterial
              color={hovered ? '#ffffff' : '#e0f2fe'}
              transparent
              opacity={0.92}
            />
          </mesh>
        </>
      )}
    </group>
  );
}

/* -------------------------------------------------------------------------- */
/*                             3D Tumbling Die                                */
/* -------------------------------------------------------------------------- */

const PIP_OFFSETS: Record<number, readonly [number, number][]> = {
  1: [[0, 0]],
  2: [[-0.195, -0.195], [0.195, 0.195]],
  3: [[-0.195, -0.195], [0, 0], [0.195, 0.195]],
  4: [[-0.195, -0.195], [0.195, -0.195], [-0.195, 0.195], [0.195, 0.195]],
  5: [[-0.195, -0.195], [0.195, -0.195], [0, 0], [-0.195, 0.195], [0.195, 0.195]],
  6: [
    [-0.195, -0.22], [0.195, -0.22],
    [-0.195, 0], [0.195, 0],
    [-0.195, 0.22], [0.195, 0.22],
  ],
};

function DieFacePips({
  value,
  face,
  pipColor,
}: {
  value: number;
  face: '+Y' | '-Y' | '+Z' | '-Z' | '+X' | '-X';
  pipColor: string;
}) {
  const half = DIE_SIZE / 2 + 0.003;
  const pips = PIP_OFFSETS[value] ?? [];
  const r = value === 1 ? 0.084 : 0.06;

  const transform: { pos: [number, number, number]; rot: [number, number, number] } =
    face === '+Y'
      ? { pos: [0, half, 0], rot: [0, 0, 0] }
      : face === '-Y'
        ? { pos: [0, -half, 0], rot: [Math.PI, 0, 0] }
        : face === '+Z'
          ? { pos: [0, 0, half], rot: [Math.PI / 2, 0, 0] }
          : face === '-Z'
            ? { pos: [0, 0, -half], rot: [-Math.PI / 2, 0, 0] }
            : face === '+X'
              ? { pos: [half, 0, 0], rot: [0, 0, -Math.PI / 2] }
              : { pos: [-half, 0, 0], rot: [0, 0, Math.PI / 2] };

  return (
    <group position={transform.pos} rotation={transform.rot}>
      {pips.map(([px, pz], idx) => (
        <group key={idx} position={[px, 0, pz]}>
          {/* Faint recessed bevel ring */}
          <mesh position={[0, -0.004, 0]}>
            <cylinderGeometry args={[r * 1.14, r * 1.06, 0.008, 16]} />
            <meshStandardMaterial color="#d6cbb8" roughness={0.6} metalness={0.05} />
          </mesh>
          {/* Crisp espresso (or coral-red on 6) pip */}
          <mesh position={[0, 0.001, 0]}>
            <cylinderGeometry args={[r, r * 0.96, 0.012, 16]} />
            <meshStandardMaterial color={pipColor} roughness={0.35} metalness={0.1} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

const TRAY_STUDS = Array.from({ length: 8 }, (_, i) => {
  const angle = (i / 8) * Math.PI * 2 + Math.PI / 8;
  return [Math.cos(angle) * 0.848, Math.sin(angle) * 0.848] as [number, number];
});

interface LudoDie3DProps {
  value: number | null;
  canRoll: boolean;
  locale: 'id' | 'en';
  onRoll: () => void;
  onHoverChange: (hovered: boolean) => void;
}

function LudoDie3D({ value, canRoll, locale, onRoll, onHoverChange }: LudoDie3DProps) {
  // NEVER bind JSX `position` or `rotation` on the useFrame-animated group ref!
  const dieRef = useRef<THREE.Group | null>(null);
  const trayRingRef = useRef<THREE.Mesh | null>(null);
  const trayMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const trayRimMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const spinTimeRef = useRef(0);
  const lastValueRef = useRef<number | null>(value);
  const settledFaceRef = useRef<number>(value ?? 6);
  const [hovered, setHovered] = useState(false);

  // Trigger a crisp tumble animation whenever a new die value arrives
  useEffect(() => {
    if (value !== null && value !== lastValueRef.current) {
      settledFaceRef.current = value;
      spinTimeRef.current = 0.62;
    }
    lastValueRef.current = value;
  }, [value]);

  useEffect(() => {
    if (!canRoll && hovered) {
      setHovered(false);
      onHoverChange(false);
    }
  }, [canRoll, hovered, onHoverChange]);

  useFrame(({ clock }, delta) => {
    const g = dieRef.current;
    if (!g) return;

    const dt = Math.min(delta, 0.05);
    const t = clock.getElapsedTime();

    if (spinTimeRef.current > 0) {
      spinTimeRef.current = Math.max(0, spinTimeRef.current - dt);
      const progress = 1 - spinTimeRef.current / 0.62;
      const bounce = Math.sin(progress * Math.PI) * 0.68 * (1 - progress * 0.35);
      g.position.y = DIE_REST_Y + bounce;
      g.rotation.x += dt * (15 * (1 - progress * 0.6));
      g.rotation.y += dt * (11 * (1 - progress * 0.6));
      g.rotation.z += dt * (13 * (1 - progress * 0.6));
    } else {
      const target = DIE_TARGET_ROTATIONS[settledFaceRef.current] ?? DIE_TARGET_ROTATIONS[1];
      const lerp = 1 - Math.exp(-dt * 12);

      g.rotation.x += normalizeAngleDiff(target[0], g.rotation.x) * lerp;
      g.rotation.y += normalizeAngleDiff(target[1], g.rotation.y) * lerp;
      g.rotation.z += normalizeAngleDiff(target[2], g.rotation.z) * lerp;

      const floatOffset = canRoll
        ? (hovered ? 0.13 : 0.065) + Math.sin(t * 4.5) * 0.042
        : 0;
      g.position.y += (DIE_REST_Y + floatOffset - g.position.y) * lerp;
    }

    const pulse = 0.5 + 0.5 * Math.sin(t * 4.6);

    if (trayRingRef.current && trayMatRef.current) {
      const s = canRoll ? (hovered ? 1.06 : 1.0) + pulse * 0.055 : 1.0;
      trayRingRef.current.scale.set(s, s, 1);
      trayMatRef.current.opacity = canRoll ? 0.52 + pulse * 0.42 : 0.16;
    }

    if (trayRimMatRef.current) {
      trayRimMatRef.current.emissiveIntensity = canRoll
        ? (hovered ? 0.95 : 0.45) + pulse * 0.65
        : 0.06;
    }
  });

  const triggerRoll = () => {
    if (!canRoll) return;
    spinTimeRef.current = 0.68;
    sfx.click();
    onRoll();
  };

  const handleClick = (e: { stopPropagation: () => void }) => {
    if (!canRoll) return;
    e.stopPropagation();
    triggerRoll();
  };

  return (
    <group position={DIE_TRAY_POS} rotation={DIE_TRAY_ROT}>
      {/* Grounded walnut outer base */}
      <mesh position={[0, 0.036, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.84, 0.89, 0.072, 32]} />
        <meshStandardMaterial color="#3a2315" roughness={0.46} metalness={0.08} />
      </mesh>

      {/* Tactile oxblood-saddle leather inner pad */}
      <mesh position={[0, 0.06, 0]} receiveShadow>
        <cylinderGeometry args={[0.72, 0.72, 0.016, 32]} />
        <meshStandardMaterial color="#422017" roughness={0.86} metalness={0.04} />
      </mesh>

      {/* Subtle gold leather stitching ring */}
      <mesh position={[0, 0.069, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.635, 0.654, 36]} />
        <meshStandardMaterial
          color="#c9a24b"
          roughness={0.55}
          metalness={0.35}
          transparent
          opacity={0.62}
        />
      </mesh>

      {/* Inner leather wall liner */}
      <mesh position={[0, 0.132, 0]}>
        <cylinderGeometry args={[0.72, 0.72, 0.128, 32, 1, true]} />
        <meshStandardMaterial
          color="#2c1510"
          roughness={0.88}
          metalness={0.04}
          side={THREE.BackSide}
        />
      </mesh>

      {/* Outer walnut tray wall */}
      <mesh position={[0, 0.132, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.84, 0.84, 0.138, 32, 1, true]} />
        <meshStandardMaterial color="#422717" roughness={0.44} metalness={0.08} />
      </mesh>

      {/* Brushed antique brass top rim (pulses warm gold when canRoll) */}
      <mesh position={[0, 0.2, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <torusGeometry args={[0.78, 0.066, 14, 40]} />
        <meshStandardMaterial
          ref={trayRimMatRef}
          color="#d9b252"
          emissive="#f5c762"
          emissiveIntensity={canRoll ? 0.8 : 0.06}
          metalness={0.82}
          roughness={0.22}
        />
      </mesh>

      {/* Subtle brass perimeter studs */}
      {TRAY_STUDS.map(([sx, sz], idx) => (
        <mesh key={idx} position={[sx, 0.125, sz]}>
          <sphereGeometry args={[0.024, 8, 8]} />
          <meshStandardMaterial color="#e2be67" metalness={0.85} roughness={0.22} />
        </mesh>
      ))}

      {/* Active warm-gold roll pulse ring on felt around tray */}
      <mesh ref={trayRingRef} position={[0, 0.016, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.92, 1.09, 40]} />
        <meshBasicMaterial
          ref={trayMatRef}
          color={canRoll ? (hovered ? '#fef08a' : '#f5c762') : '#8f6c2f'}
          transparent
          opacity={canRoll ? 0.82 : 0.16}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Generous invisible hit cylinder for effortless desktop & mobile rolls */}
      {canRoll && (
        <mesh
          position={[0, 0.42, 0]}
          onClick={handleClick}
          onPointerOver={(e) => {
            e.stopPropagation();
            setHovered(true);
            onHoverChange(true);
          }}
          onPointerOut={() => {
            setHovered(false);
            onHoverChange(false);
          }}
        >
          <cylinderGeometry args={[0.9, 0.9, 0.88, 20]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      )}

      {/* Physical brass ROLL / KOCOK button placed cleanly beside the tray */}
      {canRoll && (
        <DiegeticButton3D
          position={[-0.08, 0.01, -1.24]}
          width={1.26}
          depth={0.48}
          height={0.14}
          label={locale === 'en' ? 'ROLL' : 'KOCOK'}
          variant="gold"
          active
          onClick={triggerRoll}
        />
      )}

      {/* Animated tumbling die (no JSX position/rotation props!) */}
      <group
        ref={dieRef}
        onClick={handleClick}
        onPointerOver={(e) => {
          if (!canRoll) return;
          e.stopPropagation();
          setHovered(true);
          onHoverChange(true);
        }}
        onPointerOut={() => {
          if (!canRoll) return;
          setHovered(false);
          onHoverChange(false);
        }}
      >
        <RoundedBox
          args={[DIE_SIZE, DIE_SIZE, DIE_SIZE]}
          radius={0.115}
          smoothness={4}
          castShadow
          receiveShadow
        >
          <meshPhysicalMaterial
            color="#faf5ea"
            emissive={canRoll ? (hovered ? '#fde68a' : '#d9aa4e') : '#000000'}
            emissiveIntensity={canRoll ? (hovered ? 0.22 : 0.08) : 0}
            roughness={0.16}
            metalness={0.04}
            clearcoat={0.94}
            clearcoatRoughness={0.08}
          />
        </RoundedBox>

        <DieFacePips value={1} face="+Y" pipColor="#1e1510" />
        <DieFacePips value={6} face="-Y" pipColor="#e11d48" />
        <DieFacePips value={2} face="+Z" pipColor="#1e1510" />
        <DieFacePips value={5} face="-Z" pipColor="#1e1510" />
        <DieFacePips value={3} face="+X" pipColor="#1e1510" />
        <DieFacePips value={4} face="-X" pipColor="#1e1510" />
      </group>
    </group>
  );
}

/* -------------------------------------------------------------------------- */
/*                               Main 3D Scene                                */
/* -------------------------------------------------------------------------- */

export interface LudoScene3DProps {
  view: LudoPlayerView;
  locale: 'id' | 'en';
  isSpectator: boolean;
  recenterKey?: number;
  onAction: (action: LudoAction) => void;
  fallback: React.ReactNode;
  hex: Record<LudoColor, string>;
  darkTint: Record<LudoColor, string>;
  outerCoords: readonly [number, number][];
  homeLanes: Record<LudoColor, readonly [number, number][]>;
  yardSlots: Record<LudoColor, readonly [number, number][]>;
  starIndices: readonly number[];
  tokenGridPos: (
    color: LudoColor,
    startOffset: number,
    progress: number,
    tokenIdx: number,
  ) => [number, number];
  onWebGLContextLost?: () => void;
}

export function LudoScene3D({
  view,
  locale,
  isSpectator,
  recenterKey,
  onAction,
  fallback,
  hex,
  darkTint,
  outerCoords,
  homeLanes,
  yardSlots,
  starIndices,
  tokenGridPos,
  onWebGLContextLost,
}: LudoScene3DProps): React.ReactElement {
  const isActiveMatch = view.phase !== 'finished';
  const isMyTurn = isActiveMatch && !isSpectator && view.myPlayerId === view.currentTurnPlayerId;
  const canRoll = isMyTurn && view.turnSubPhase === 'roll';
  const [pointerActive, setPointerActive] = useState(false);

  const myPlayer = useMemo(
    () => (!isSpectator ? view.players.find((p) => p.playerId === view.myPlayerId) : undefined),
    [isSpectator, view.players, view.myPlayerId],
  );
  const myFinished = myPlayer
    ? myPlayer.tokens.filter((t) => t === LUDO_FINISH_PROGRESS).length
    : 0;

  const pawnGeo = useMemo(() => createPawnLatheGeometry(), []);
  useEffect(() => {
    return () => {
      pawnGeo.dispose();
    };
  }, [pawnGeo]);

  // Compute pawn world positions with neat circular offsets when sharing a tile
  const pawns = useMemo<PawnRenderData[]>(() => {
    type RawPawn = {
      key: string;
      playerId: string;
      color: LudoColor;
      tokenIdx: 0 | 1 | 2 | 3;
      progress: number;
      gx: number;
      gy: number;
      isLegal: boolean;
      cellKey: string;
    };

    const grouped = new Map<string, RawPawn[]>();
    const rawList: RawPawn[] = [];

    for (const p of view.players) {
      for (let i = 0; i < 4; i += 1) {
        const tokenIdx = i as 0 | 1 | 2 | 3;
        const progress = p.tokens[tokenIdx];
        const [gx, gy] = tokenGridPos(p.color, p.startOffset, progress, tokenIdx);
        const cellKey = `${gx.toFixed(1)},${gy.toFixed(1)}`;
        const isLegal =
          isMyTurn &&
          p.playerId === view.myPlayerId &&
          view.turnSubPhase === 'move' &&
          view.legalTokenIndices.includes(tokenIdx);

        const item: RawPawn = {
          key: `${p.playerId}-${tokenIdx}`,
          playerId: p.playerId,
          color: p.color,
          tokenIdx,
          progress,
          gx,
          gy,
          isLegal,
          cellKey,
        };
        rawList.push(item);
        const arr = grouped.get(cellKey);
        if (arr) arr.push(item);
        else grouped.set(cellKey, [item]);
      }
    }

    return rawList.map((item) => {
      const stack = grouped.get(item.cellKey) ?? [item];
      const count = stack.length;
      const indexInStack = stack.indexOf(item);
      const [baseX, baseZ] = gridToWorld(item.gx, item.gy);

      let ox = 0;
      let oz = 0;
      let scale = 1.0;

      if (count > 1) {
        const radius = count === 2 ? 0.088 : count === 3 ? 0.105 : 0.115;
        const angle = (indexInStack / count) * Math.PI * 2 + Math.PI / 4;
        ox = Math.cos(angle) * radius;
        oz = Math.sin(angle) * radius;
        scale = count >= 3 ? 0.78 : 0.86;
      }

      const tx = baseX + ox;
      const tz = baseZ + oz;

      let ty = TILE_TOP_Y + 0.008;
      if (item.progress === -1) {
        ty = BOARD_SURFACE_Y + YARD_DECK_H + 0.03;
      } else if (item.progress === LUDO_FINISH_PROGRESS) {
        ty = pyramidSurfaceY(tx, tz) + 0.006;
        scale = Math.min(scale, 0.8);
      } else if (item.progress >= 51) {
        ty = TILE_TOP_Y + 0.014;
      }

      return {
        key: item.key,
        playerId: item.playerId,
        color: item.color,
        tokenIdx: item.tokenIdx,
        progress: item.progress,
        targetX: tx,
        targetY: ty,
        targetZ: tz,
        isLegal: item.isLegal,
        scale,
      };
    });
  }, [view, isMyTurn, tokenGridPos]);

  // Seat opponent avatars around North, East, and West table edges with clear room for dice tray & plaque
  const opponentSeats = useMemo(() => {
    const others = isSpectator
      ? view.players
      : view.players.filter((p) => p.playerId !== view.myPlayerId);
    const seatLayout =
      others.length === 1
        ? [{ pos: [0, 0, -4.3] as [number, number, number], rotY: 0 }]
        : others.length === 2
          ? [
              { pos: [-4.95, 0, -0.75] as [number, number, number], rotY: Math.PI / 2 },
              { pos: [4.95, 0, -0.75] as [number, number, number], rotY: -Math.PI / 2 },
            ]
          : others.length === 3
            ? [
                { pos: [-4.95, 0, -0.75] as [number, number, number], rotY: Math.PI / 2 },
                { pos: [0, 0, -4.3] as [number, number, number], rotY: 0 },
                { pos: [4.95, 0, -0.75] as [number, number, number], rotY: -Math.PI / 2 },
              ]
            : [
                { pos: [-4.95, 0, -0.75] as [number, number, number], rotY: Math.PI / 2 },
                { pos: [0, 0, -4.3] as [number, number, number], rotY: 0 },
                { pos: [4.95, 0, -0.75] as [number, number, number], rotY: -Math.PI / 2 },
                { pos: [-4.85, 0, 2.0] as [number, number, number], rotY: Math.PI / 2 },
              ];

    return others.map((player, idx) => ({
      player,
      seat: seatLayout[idx] ?? { pos: [0, 0, -4.3] as [number, number, number], rotY: 0 },
    }));
  }, [isSpectator, view.players, view.myPlayerId]);

  const handleHoverChange = (hovered: boolean) => {
    setPointerActive(hovered);
  };

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        minHeight: 420,
        borderRadius: 20,
        overflow: 'hidden',
        background: '#120b08',
        cursor: pointerActive ? 'pointer' : 'grab',
      }}
    >
      <TabletopCanvas
        fallback={fallback}
        showCafeRoom={true}
        recenterKey={recenterKey}
        cameraPosition={[0, 5.4, 6.8]}
        cameraTarget={[0, 0.25, -0.15]}
        fov={44}
        backgroundColor="#120b08"
        fogNear={15}
        fogFar={36}
        minPolarAngle={0.28}
        maxPolarAngle={1.18}
        minAzimuthAngle={-0.85}
        maxAzimuthAngle={0.85}
        minDistance={4.2}
        maxDistance={15}
        height="100%"
        minHeight={420}
        style={{ border: 'none', borderRadius: 20, boxShadow: 'none' }}
        onWebGLContextLost={onWebGLContextLost}
      >
        <TabletopSurface
          width={12.0}
          depth={10.2}
          feltColor="#132e26"
          feltBorderColor="#0d211b"
          rimColor="#4a2f1c"
          brassColor="#d4af37"
          y={0}
          showPedestal
        >
          <LudoBoard3D
            hex={hex}
            darkTint={darkTint}
            outerCoords={outerCoords}
            homeLanes={homeLanes}
            yardSlots={yardSlots}
            starIndices={starIndices}
          />

          {pawns.map((pawn) => (
            <LudoPawn3D
              key={pawn.key}
              pawn={pawn}
              hexColor={hex[pawn.color]}
              geometry={pawnGeo}
              onSelect={(tokenIndex) => onAction({ type: 'MOVE_TOKEN', tokenIndex })}
              onHoverChange={handleHoverChange}
            />
          ))}

          <LudoDie3D
            value={view.diceValue}
            canRoll={canRoll}
            locale={locale}
            onRoll={() => onAction({ type: 'ROLL_DICE' })}
            onHoverChange={handleHoverChange}
          />

          {/* Subtle front-left wooden & brass rim plaque for your own seat */}
          {myPlayer && (
            <DiegeticPlaque3D
              position={MY_PLAQUE_POS}
              rotation={MY_PLAQUE_ROT}
              width={1.48}
              height={0.48}
              title={myPlayer.nickname}
              subtitle={`${myFinished}/4`}
              accentColor={hex[myPlayer.color]}
              active={isMyTurn}
              tiltX={-0.52}
            />
          )}

          {opponentSeats.map(({ player, seat }) => {
            const finished = player.tokens.filter((t) => t === LUDO_FINISH_PROGRESS).length;
            return (
              <SeatedAvatar3D
                key={player.playerId}
                position={seat.pos}
                rotationY={seat.rotY}
                nickname={player.nickname}
                avatarConfig={player.avatarConfig}
                isActiveTurn={isActiveMatch && player.playerId === view.currentTurnPlayerId}
                isBot={player.isBot}
                badge={`${finished}/4`}
                accentColor={hex[player.color]}
                diegetic={true}
                scale={0.85}
              />
            );
          })}
        </TabletopSurface>
      </TabletopCanvas>
    </div>
  );
}
