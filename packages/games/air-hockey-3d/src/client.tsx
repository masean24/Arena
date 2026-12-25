'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { ArcadeButton, Avatar, sfx } from '@arenaverse/ui';
import { Box, Layers, Trophy } from 'lucide-react';
import {
  GOAL_HALF_WIDTH,
  MALLET_RADIUS,
  PUCK_RADIUS,
  RINK_HALF_L,
  RINK_HALF_W,
  RINK_LENGTH,
  RINK_WIDTH,
  SEAT_COLORS,
  WIN_SCORE,
  clampMalletTarget,
  getHomeMalletPosition,
  type AirHockeyAction,
  type AirHockeyPlayerView,
} from './core';

class WebGLErrorBoundary extends React.Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { fallback: React.ReactNode; children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

const RAIL_HEIGHT = 0.42;
const RAIL_THICKNESS = 0.28;
const GOAL_DEPTH = 0.72;
const SIDE_RAIL_HALF_LEN = RINK_HALF_L / 2;
const END_RAIL_SEG_LEN = RINK_HALF_W - GOAL_HALF_WIDTH;
const END_RAIL_SEG_CENTER_X = GOAL_HALF_WIDTH + END_RAIL_SEG_LEN / 2;
const KEY_MOVE_SPEED = 12.0;

const SVG_PAD_X = 0.9;
const SVG_PAD_Y = 1.25;
const SVG_VIEW_W = RINK_WIDTH + SVG_PAD_X * 2;
const SVG_VIEW_H = RINK_LENGTH + SVG_PAD_Y * 2;

const TABLE_PLANE = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

function formatClock(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function CameraRig({
  viewerSeat,
  cameraRef,
}: {
  viewerSeat: 0 | 1 | null;
  cameraRef: React.MutableRefObject<THREE.Camera | null>;
}) {
  const { camera } = useThree();
  const targetPos = useRef(new THREE.Vector3());
  const lookAtVec = useRef(new THREE.Vector3());

  useEffect(() => {
    cameraRef.current = camera;
    const flipped = viewerSeat === 1;
    camera.position.set(0, 8.8, flipped ? -9.2 : 9.2);
    camera.lookAt(0, 0, flipped ? 0.35 : -0.35);
    return () => {
      if (cameraRef.current === camera) {
        cameraRef.current = null;
      }
    };
  }, [camera, cameraRef, viewerSeat]);

  useFrame(() => {
    const flipped = viewerSeat === 1;
    targetPos.current.set(0, 8.8, flipped ? -9.2 : 9.2);
    lookAtVec.current.set(0, 0, flipped ? 0.35 : -0.35);
    camera.position.lerp(targetPos.current, 0.14);
    camera.lookAt(lookAtVec.current);
  });

  return null;
}

function InterpolatedPuck({ x, z }: { x: number; z: number }) {
  const groupRef = useRef<THREE.Group | null>(null);
  const targetPos = useRef(new THREE.Vector3(x, 0, z));
  targetPos.current.set(x, 0, z);

  useEffect(() => {
    if (groupRef.current) {
      groupRef.current.position.set(x, 0, z);
    }
    // Mount-only initialization so subsequent renders smoothly lerp without snapping
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useFrame(() => {
    const g = groupRef.current;
    if (!g) return;
    if (g.position.distanceTo(targetPos.current) > 3.0) {
      g.position.copy(targetPos.current);
    } else {
      g.position.lerp(targetPos.current, 0.42);
    }
  });

  return (
    <group ref={groupRef}>
      {/* Contact glow ring */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, 0]}>
        <ringGeometry args={[PUCK_RADIUS * 0.98, PUCK_RADIUS * 1.48, 28]} />
        <meshStandardMaterial
          color="#FFB703"
          emissive="#FFB703"
          emissiveIntensity={0.85}
          transparent
          opacity={0.55}
          side={THREE.DoubleSide}
        />
      </mesh>
      {/* Outer dark bumper */}
      <mesh position={[0, 0.09, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[PUCK_RADIUS, PUCK_RADIUS * 1.03, 0.16, 28]} />
        <meshStandardMaterial color="#1e293b" roughness={0.3} metalness={0.45} />
      </mesh>
      {/* Glowing amber puck body */}
      <mesh position={[0, 0.135, 0]} castShadow>
        <cylinderGeometry args={[PUCK_RADIUS * 0.8, PUCK_RADIUS * 0.84, 0.1, 28]} />
        <meshStandardMaterial
          color="#FFB703"
          emissive="#FF9F1C"
          emissiveIntensity={0.9}
          roughness={0.22}
          metalness={0.18}
        />
      </mesh>
      {/* Bright inner core cap */}
      <mesh position={[0, 0.19, 0]}>
        <cylinderGeometry args={[PUCK_RADIUS * 0.36, PUCK_RADIUS * 0.36, 0.02, 20]} />
        <meshStandardMaterial
          color="#FFF3B0"
          emissive="#FFD166"
          emissiveIntensity={1.1}
        />
      </mesh>
    </group>
  );
}

function InterpolatedMallet({
  x,
  z,
  color,
  isSelf,
}: {
  x: number;
  z: number;
  color: string;
  isSelf: boolean;
}) {
  const groupRef = useRef<THREE.Group | null>(null);
  const targetPos = useRef(new THREE.Vector3(x, 0, z));
  targetPos.current.set(x, 0, z);

  useEffect(() => {
    if (groupRef.current) {
      groupRef.current.position.set(x, 0, z);
    }
    // Mount-only initialization so subsequent renders smoothly lerp without snapping
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useFrame(() => {
    const g = groupRef.current;
    if (!g) return;
    if (g.position.distanceTo(targetPos.current) > 3.0) {
      g.position.copy(targetPos.current);
    } else {
      g.position.lerp(targetPos.current, 0.45);
    }
  });

  return (
    <group ref={groupRef}>
      {/* Contact ring / Self indicator */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, 0]}>
        <ringGeometry args={[MALLET_RADIUS * 1.0, MALLET_RADIUS * (isSelf ? 1.36 : 1.18), 32]} />
        <meshStandardMaterial
          color={isSelf ? '#ffffff' : color}
          emissive={color}
          emissiveIntensity={isSelf ? 1.1 : 0.65}
          transparent
          opacity={isSelf ? 0.8 : 0.42}
          side={THREE.DoubleSide}
        />
      </mesh>
      {/* Wide base striker pad */}
      <mesh position={[0, 0.09, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[MALLET_RADIUS, MALLET_RADIUS * 1.02, 0.16, 32]} />
        <meshStandardMaterial color="#111827" roughness={0.28} metalness={0.5} />
      </mesh>
      {/* Glowing color collar */}
      <mesh position={[0, 0.2, 0]} castShadow>
        <cylinderGeometry args={[MALLET_RADIUS * 0.82, MALLET_RADIUS * 0.94, 0.12, 32]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={0.62}
          roughness={0.24}
          metalness={0.25}
        />
      </mesh>
      {/* Stepped inner disc */}
      <mesh position={[0, 0.29, 0]} castShadow>
        <cylinderGeometry args={[MALLET_RADIUS * 0.46, MALLET_RADIUS * 0.66, 0.09, 24]} />
        <meshStandardMaterial color="#0f172a" roughness={0.22} metalness={0.45} />
      </mesh>
      {/* Ergonomic handle shaft */}
      <mesh position={[0, 0.45, 0]} castShadow>
        <cylinderGeometry args={[MALLET_RADIUS * 0.24, MALLET_RADIUS * 0.28, 0.28, 20]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={0.45}
          roughness={0.2}
          metalness={0.3}
        />
      </mesh>
      {/* Handle cap dome */}
      <mesh position={[0, 0.62, 0]} castShadow>
        <cylinderGeometry args={[MALLET_RADIUS * 0.34, MALLET_RADIUS * 0.28, 0.1, 20]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.2} metalness={0.25} />
      </mesh>
    </group>
  );
}

function GoalSlot({
  side,
  color,
  flashing,
}: {
  side: 0 | 1;
  color: string;
  flashing: boolean;
}) {
  const dir = side === 0 ? 1 : -1;
  const mouthZ = dir * RINK_HALF_L;
  const backZ = dir * (RINK_HALF_L + GOAL_DEPTH);
  const centerZ = dir * (RINK_HALF_L + GOAL_DEPTH / 2);
  const emissiveStrength = flashing ? 1.8 : 0.72;

  return (
    <group>
      {/* Recessed glowing floor trough */}
      <mesh position={[0, -0.06, centerZ]} receiveShadow>
        <boxGeometry args={[GOAL_HALF_WIDTH * 2, 0.06, GOAL_DEPTH]} />
        <meshStandardMaterial
          color="#070d19"
          emissive={color}
          emissiveIntensity={flashing ? 0.95 : 0.25}
        />
      </mesh>
      {/* Goal line strip */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, mouthZ - dir * 0.02]}>
        <planeGeometry args={[GOAL_HALF_WIDTH * 2, 0.08]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={emissiveStrength}
        />
      </mesh>
      {/* Back wall */}
      <mesh position={[0, RAIL_HEIGHT / 2, backZ]} castShadow>
        <boxGeometry args={[GOAL_HALF_WIDTH * 2 + RAIL_THICKNESS * 2, RAIL_HEIGHT + 0.08, RAIL_THICKNESS * 0.85]} />
        <meshStandardMaterial color="#0f172a" roughness={0.35} metalness={0.5} />
      </mesh>
      {/* Back glowing accent bar */}
      <mesh position={[0, RAIL_HEIGHT * 0.56, backZ - dir * (RAIL_THICKNESS * 0.44)]}>
        <boxGeometry args={[GOAL_HALF_WIDTH * 2 - 0.08, 0.1, 0.04]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={emissiveStrength}
        />
      </mesh>
      {/* Side pocket cheeks */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * (GOAL_HALF_WIDTH + RAIL_THICKNESS * 0.42), RAIL_HEIGHT / 2, centerZ]} castShadow>
          <boxGeometry args={[RAIL_THICKNESS * 0.84, RAIL_HEIGHT + 0.06, GOAL_DEPTH]} />
          <meshStandardMaterial color="#111827" roughness={0.35} metalness={0.45} />
        </mesh>
      ))}
      {/* Glowing goal posts */}
      {[-1, 1].map((s) => (
        <mesh key={`post-${s}`} position={[s * GOAL_HALF_WIDTH, RAIL_HEIGHT * 0.58, mouthZ]}>
          <cylinderGeometry args={[0.075, 0.075, RAIL_HEIGHT + 0.18, 12]} />
          <meshStandardMaterial
            color="#f8fafc"
            emissive={color}
            emissiveIntensity={flashing ? 1.6 : 0.6}
          />
        </mesh>
      ))}
    </group>
  );
}

function AirHockeyScene({
  view,
  cameraRef,
}: {
  view: AirHockeyPlayerView;
  cameraRef: React.MutableRefObject<THREE.Camera | null>;
}) {
  const cyanFlashing = view.phase === 'goal_pause' && view.players.find((p) => p.seatIndex === 1)?.playerId === view.lastScorerId;
  const coralFlashing = view.phase === 'goal_pause' && view.players.find((p) => p.seatIndex === 0)?.playerId === view.lastScorerId;

  return (
    <>
      <color attach="background" args={['#070b14']} />
      <fog attach="fog" args={['#070b14', 18, 38]} />

      <ambientLight intensity={0.62} />
      <directionalLight
        position={[8, 16, 10]}
        intensity={1.25}
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
      />
      <pointLight position={[0, 2.8, RINK_HALF_L + 0.2]} intensity={cyanFlashing ? 16 : 7} distance={10} color={SEAT_COLORS[0]} />
      <pointLight position={[0, 2.8, -(RINK_HALF_L + 0.2)]} intensity={coralFlashing ? 16 : 7} distance={10} color={SEAT_COLORS[1]} />

      <CameraRig viewerSeat={view.viewerSeat} cameraRef={cameraRef} />

      {/* Studio floor plane */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.78, 0]}>
        <planeGeometry args={[52, 52]} />
        <meshStandardMaterial color="#050811" roughness={0.65} metalness={0.2} />
      </mesh>

      {/* Outer cabinet base */}
      <mesh position={[0, -0.34, 0]} receiveShadow castShadow>
        <boxGeometry args={[RINK_WIDTH + 0.9, 0.56, RINK_LENGTH + GOAL_DEPTH * 2 + 0.6]} />
        <meshStandardMaterial color="#111827" roughness={0.42} metalness={0.45} />
      </mesh>

      {/* Dark glossy arcade tabletop */}
      <mesh position={[0, -0.04, 0]} receiveShadow>
        <boxGeometry args={[RINK_WIDTH, 0.08, RINK_LENGTH]} />
        <meshStandardMaterial color="#0c1526" roughness={0.18} metalness={0.36} />
      </mesh>

      {/* Subtle air-table lane guides for crisp spatial readability */}
      {[-1.5, 0, 1.5].map((gx) => (
        <mesh key={gx} rotation={[-Math.PI / 2, 0, 0]} position={[gx, 0.004, 0]}>
          <planeGeometry args={[0.025, RINK_LENGTH - 0.4]} />
          <meshStandardMaterial color="#1e3a5f" transparent opacity={0.35} />
        </mesh>
      ))}
      {[-2.5, 2.5].map((gz) => (
        <mesh key={gz} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.004, gz]}>
          <planeGeometry args={[RINK_WIDTH - 0.4, 0.025]} />
          <meshStandardMaterial color="#1e3a5f" transparent opacity={0.35} />
        </mesh>
      ))}

      {/* Center line */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.008, 0]}>
        <planeGeometry args={[RINK_WIDTH - 0.08, 0.09]} />
        <meshStandardMaterial color="#38bdf8" emissive="#0ea5e9" emissiveIntensity={0.42} transparent opacity={0.7} />
      </mesh>

      {/* Center faceoff circle */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.008, 0]}>
        <ringGeometry args={[0.92, 1.0, 48]} />
        <meshStandardMaterial color="#f8fafc" emissive="#38bdf8" emissiveIntensity={0.35} transparent opacity={0.62} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.009, 0]}>
        <circleGeometry args={[0.16, 20]} />
        <meshStandardMaterial color="#38bdf8" emissive="#38bdf8" emissiveIntensity={0.5} transparent opacity={0.7} />
      </mesh>

      {/* Goal creases */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.008, RINK_HALF_L]}>
        <ringGeometry args={[GOAL_HALF_WIDTH + 0.36, GOAL_HALF_WIDTH + 0.43, 36, 1, 0, Math.PI]} />
        <meshStandardMaterial color={SEAT_COLORS[0]} emissive={SEAT_COLORS[0]} emissiveIntensity={0.5} transparent opacity={0.75} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.008, -RINK_HALF_L]}>
        <ringGeometry args={[GOAL_HALF_WIDTH + 0.36, GOAL_HALF_WIDTH + 0.43, 36, 1, Math.PI, Math.PI]} />
        <meshStandardMaterial color={SEAT_COLORS[1]} emissive={SEAT_COLORS[1]} emissiveIntensity={0.5} transparent opacity={0.75} />
      </mesh>

      {/* Left & Right perimeter rails split by team color */}
      {[-1, 1].map((sideX) => (
        <React.Fragment key={sideX}>
          {/* South (Cyan) side rail */}
          <mesh position={[sideX * (RINK_HALF_W + RAIL_THICKNESS / 2), RAIL_HEIGHT / 2, SIDE_RAIL_HALF_LEN / 2]} castShadow receiveShadow>
            <boxGeometry args={[RAIL_THICKNESS, RAIL_HEIGHT, SIDE_RAIL_HALF_LEN]} />
            <meshStandardMaterial color="#1e293b" roughness={0.3} metalness={0.48} />
          </mesh>
          <mesh position={[sideX * (RINK_HALF_W + 0.03), RAIL_HEIGHT * 0.68, SIDE_RAIL_HALF_LEN / 2]}>
            <boxGeometry args={[0.06, 0.09, SIDE_RAIL_HALF_LEN - 0.08]} />
            <meshStandardMaterial color={SEAT_COLORS[0]} emissive={SEAT_COLORS[0]} emissiveIntensity={cyanFlashing ? 1.5 : 0.78} />
          </mesh>
          {/* North (Coral) side rail */}
          <mesh position={[sideX * (RINK_HALF_W + RAIL_THICKNESS / 2), RAIL_HEIGHT / 2, -SIDE_RAIL_HALF_LEN / 2]} castShadow receiveShadow>
            <boxGeometry args={[RAIL_THICKNESS, RAIL_HEIGHT, SIDE_RAIL_HALF_LEN]} />
            <meshStandardMaterial color="#1e293b" roughness={0.3} metalness={0.48} />
          </mesh>
          <mesh position={[sideX * (RINK_HALF_W + 0.03), RAIL_HEIGHT * 0.68, -SIDE_RAIL_HALF_LEN / 2]}>
            <boxGeometry args={[0.06, 0.09, SIDE_RAIL_HALF_LEN - 0.08]} />
            <meshStandardMaterial color={SEAT_COLORS[1]} emissive={SEAT_COLORS[1]} emissiveIntensity={coralFlashing ? 1.5 : 0.78} />
          </mesh>
        </React.Fragment>
      ))}

      {/* End wall segments framing the goal mouths */}
      {[-1, 1].map((sideX) => (
        <React.Fragment key={`end-${sideX}`}>
          {/* South (Cyan) end rail */}
          <mesh position={[sideX * END_RAIL_SEG_CENTER_X, RAIL_HEIGHT / 2, RINK_HALF_L + RAIL_THICKNESS / 2]} castShadow>
            <boxGeometry args={[END_RAIL_SEG_LEN + RAIL_THICKNESS * 0.1, RAIL_HEIGHT, RAIL_THICKNESS]} />
            <meshStandardMaterial color="#1e293b" roughness={0.3} metalness={0.48} />
          </mesh>
          <mesh position={[sideX * END_RAIL_SEG_CENTER_X, RAIL_HEIGHT * 0.68, RINK_HALF_L + 0.03]}>
            <boxGeometry args={[END_RAIL_SEG_LEN - 0.08, 0.09, 0.06]} />
            <meshStandardMaterial color={SEAT_COLORS[0]} emissive={SEAT_COLORS[0]} emissiveIntensity={cyanFlashing ? 1.5 : 0.85} />
          </mesh>
          {/* North (Coral) end rail */}
          <mesh position={[sideX * END_RAIL_SEG_CENTER_X, RAIL_HEIGHT / 2, -(RINK_HALF_L + RAIL_THICKNESS / 2)]} castShadow>
            <boxGeometry args={[END_RAIL_SEG_LEN + RAIL_THICKNESS * 0.1, RAIL_HEIGHT, RAIL_THICKNESS]} />
            <meshStandardMaterial color="#1e293b" roughness={0.3} metalness={0.48} />
          </mesh>
          <mesh position={[sideX * END_RAIL_SEG_CENTER_X, RAIL_HEIGHT * 0.68, -(RINK_HALF_L + 0.03)]}>
            <boxGeometry args={[END_RAIL_SEG_LEN - 0.08, 0.09, 0.06]} />
            <meshStandardMaterial color={SEAT_COLORS[1]} emissive={SEAT_COLORS[1]} emissiveIntensity={coralFlashing ? 1.5 : 0.85} />
          </mesh>
        </React.Fragment>
      ))}

      {/* Goal slots */}
      <GoalSlot side={0} color={SEAT_COLORS[0]} flashing={cyanFlashing} />
      <GoalSlot side={1} color={SEAT_COLORS[1]} flashing={coralFlashing} />

      {/* Puck */}
      <InterpolatedPuck x={view.puck.x} z={view.puck.z} />

      {/* Mallets */}
      {view.mallets.map((m) => (
        <InterpolatedMallet
          key={m.playerId}
          x={m.x}
          z={m.z}
          color={m.color}
          isSelf={m.playerId === view.myPlayerId}
        />
      ))}
    </>
  );
}

/** Crisp 2D SVG Neon Rink fallback (also selectable via 3D/2D toggle) */
function FallbackRink2D({
  view,
  flipped,
  svgRef,
}: {
  view: AirHockeyPlayerView;
  flipped: boolean;
  svgRef: React.RefObject<SVGSVGElement | null>;
}) {
  const topColor = flipped ? SEAT_COLORS[0] : SEAT_COLORS[1];
  const bottomColor = flipped ? SEAT_COLORS[1] : SEAT_COLORS[0];
  const mapX = (x: number) => (flipped ? -x : x);
  const mapZ = (z: number) => (flipped ? -z : z);

  return (
    <svg
      ref={svgRef}
      viewBox={`${-RINK_HALF_W - SVG_PAD_X} ${-RINK_HALF_L - SVG_PAD_Y} ${SVG_VIEW_W} ${SVG_VIEW_H}`}
      preserveAspectRatio="xMidYMid meet"
      style={{ width: '100%', height: '100%', display: 'block', background: '#070b14' }}
    >
      <defs>
        <filter id="ah-neon-glow" x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="0.14" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* Tabletop surface */}
      <rect
        x={-RINK_HALF_W}
        y={-RINK_HALF_L}
        width={RINK_WIDTH}
        height={RINK_LENGTH}
        rx="0.22"
        fill="#0c1526"
        stroke="#1e293b"
        strokeWidth="0.14"
      />

      {/* Recessed goal pockets */}
      <rect
        x={-GOAL_HALF_WIDTH}
        y={-RINK_HALF_L - GOAL_DEPTH}
        width={GOAL_HALF_WIDTH * 2}
        height={GOAL_DEPTH}
        rx="0.12"
        fill="#070d19"
        stroke={topColor}
        strokeWidth="0.12"
      />
      <rect
        x={-GOAL_HALF_WIDTH}
        y={RINK_HALF_L}
        width={GOAL_HALF_WIDTH * 2}
        height={GOAL_DEPTH}
        rx="0.12"
        fill="#070d19"
        stroke={bottomColor}
        strokeWidth="0.12"
      />

      {/* Subtle court lines */}
      <line x1={-RINK_HALF_W} y1={0} x2={RINK_HALF_W} y2={0} stroke="#38bdf8" strokeWidth="0.06" strokeOpacity="0.6" />
      <circle cx={0} cy={0} r={0.96} fill="none" stroke="#38bdf8" strokeWidth="0.06" strokeOpacity="0.58" />
      <circle cx={0} cy={0} r={0.14} fill="#38bdf8" fillOpacity="0.65" />

      {/* Goal creases */}
      <path
        d={`M ${-(GOAL_HALF_WIDTH + 0.36)} ${-RINK_HALF_L} A ${GOAL_HALF_WIDTH + 0.36} ${GOAL_HALF_WIDTH + 0.36} 0 0 0 ${GOAL_HALF_WIDTH + 0.36} ${-RINK_HALF_L}`}
        fill="none"
        stroke={topColor}
        strokeWidth="0.06"
        strokeOpacity="0.72"
      />
      <path
        d={`M ${-(GOAL_HALF_WIDTH + 0.36)} ${RINK_HALF_L} A ${GOAL_HALF_WIDTH + 0.36} ${GOAL_HALF_WIDTH + 0.36} 0 0 1 ${GOAL_HALF_WIDTH + 0.36} ${RINK_HALF_L}`}
        fill="none"
        stroke={bottomColor}
        strokeWidth="0.06"
        strokeOpacity="0.72"
      />

      {/* Glowing split rails */}
      <g filter="url(#ah-neon-glow)">
        <line x1={-RINK_HALF_W} y1={-RINK_HALF_L} x2={-RINK_HALF_W} y2={0} stroke={topColor} strokeWidth="0.13" strokeLinecap="round" />
        <line x1={RINK_HALF_W} y1={-RINK_HALF_L} x2={RINK_HALF_W} y2={0} stroke={topColor} strokeWidth="0.13" strokeLinecap="round" />
        <line x1={-RINK_HALF_W} y1={-RINK_HALF_L} x2={-GOAL_HALF_WIDTH} y2={-RINK_HALF_L} stroke={topColor} strokeWidth="0.13" strokeLinecap="round" />
        <line x1={GOAL_HALF_WIDTH} y1={-RINK_HALF_L} x2={RINK_HALF_W} y2={-RINK_HALF_L} stroke={topColor} strokeWidth="0.13" strokeLinecap="round" />

        <line x1={-RINK_HALF_W} y1={0} x2={-RINK_HALF_W} y2={RINK_HALF_L} stroke={bottomColor} strokeWidth="0.13" strokeLinecap="round" />
        <line x1={RINK_HALF_W} y1={0} x2={RINK_HALF_W} y2={RINK_HALF_L} stroke={bottomColor} strokeWidth="0.13" strokeLinecap="round" />
        <line x1={-RINK_HALF_W} y1={RINK_HALF_L} x2={-GOAL_HALF_WIDTH} y2={RINK_HALF_L} stroke={bottomColor} strokeWidth="0.13" strokeLinecap="round" />
        <line x1={GOAL_HALF_WIDTH} y1={RINK_HALF_L} x2={RINK_HALF_W} y2={RINK_HALF_L} stroke={bottomColor} strokeWidth="0.13" strokeLinecap="round" />
      </g>

      {/* Puck */}
      <g transform={`translate(${mapX(view.puck.x)} ${mapZ(view.puck.z)})`}>
        <circle r={PUCK_RADIUS * 1.4} fill="#FFB703" opacity="0.22" />
        <circle r={PUCK_RADIUS} fill="#1e293b" stroke="#FFB703" strokeWidth="0.06" />
        <circle r={PUCK_RADIUS * 0.65} fill="#FFB703" />
        <circle r={PUCK_RADIUS * 0.28} fill="#FFF3B0" />
      </g>

      {/* Mallets */}
      {view.mallets.map((m) => {
        const isSelf = m.playerId === view.myPlayerId;
        return (
          <g key={m.playerId} transform={`translate(${mapX(m.x)} ${mapZ(m.z)})`}>
            <circle
              r={MALLET_RADIUS * (isSelf ? 1.24 : 1.08)}
              fill="none"
              stroke={isSelf ? '#ffffff' : m.color}
              strokeWidth={isSelf ? '0.06' : '0.03'}
              opacity={isSelf ? 0.78 : 0.45}
            />
            <circle r={MALLET_RADIUS} fill="#111827" stroke={m.color} strokeWidth="0.09" />
            <circle r={MALLET_RADIUS * 0.56} fill={m.color} opacity="0.92" />
            <circle r={MALLET_RADIUS * 0.26} fill="#f8fafc" />
          </g>
        );
      })}
    </svg>
  );
}

export interface AirHockey3DStageProps {
  view: AirHockeyPlayerView;
  locale: 'id' | 'en';
  isSpectator?: boolean;
  onAction: (action: AirHockeyAction) => void;
  onReplay?: () => void;
  onExit?: () => void;
  exitLabel?: string;
}

export function AirHockey3DStage({
  view,
  locale,
  isSpectator = false,
  onAction,
  onReplay,
  onExit,
  exitLabel,
}: AirHockey3DStageProps) {
  const [webglSupported, setWebglSupported] = useState(true);
  const [renderMode, setRenderMode] = useState<'3d' | '2d'>('3d');
  const effectiveMode = webglSupported ? renderMode : '2d';

  const containerRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const cameraRef = useRef<THREE.Camera | null>(null);
  const raycasterRef = useRef(new THREE.Raycaster());
  const ndcRef = useRef(new THREE.Vector2());
  const hitPointRef = useRef(new THREE.Vector3());

  const draggingRef = useRef(false);
  const keysRef = useRef<Set<string>>(new Set());
  const onActionRef = useRef(onAction);
  onActionRef.current = onAction;

  const viewerSeat = view.viewerSeat;
  const effectiveSpectator = isSpectator || viewerSeat === null;
  const canControl = !effectiveSpectator && view.phase === 'playing' && viewerSeat !== null;
  const flipped = viewerSeat === 1;

  const myMallet = viewerSeat !== null ? view.mallets.find((m) => m.seatIndex === viewerSeat) : undefined;
  const seat0Player = view.players.find((p) => p.seatIndex === 0);
  const seat1Player = view.players.find((p) => p.seatIndex === 1);
  const lastScorer = view.lastScorerId ? view.players.find((p) => p.playerId === view.lastScorerId) : undefined;

  const initialHome = getHomeMalletPosition(viewerSeat ?? 0);
  const lastTargetRef = useRef<{ x: number; z: number }>({
    x: myMallet?.x ?? initialHome.x,
    z: myMallet?.z ?? initialHome.z,
  });
  const lastSentRef = useRef<{ x: number; z: number; at: number }>({
    x: myMallet?.x ?? initialHome.x,
    z: myMallet?.z ?? initialHome.z,
    at: 0,
  });

  // Reset tracked target on kickoff / goal pause so keyboard controls start fresh from home
  useEffect(() => {
    if (view.phase === 'goal_pause' && viewerSeat !== null) {
      const home = getHomeMalletPosition(viewerSeat);
      lastTargetRef.current = { x: home.x, z: home.z };
      lastSentRef.current = { x: home.x, z: home.z, at: 0 };
    }
  }, [view.phase, viewerSeat]);

  // Detect WebGL capability once on mount
  useEffect(() => {
    try {
      const c = document.createElement('canvas');
      setWebglSupported(Boolean(c.getContext('webgl2') || c.getContext('webgl')));
    } catch {
      setWebglSupported(false);
    }
  }, []);

  // Rising-counter SFX triggers
  const prevHitCountRef = useRef(view.hitCount);
  const prevWallHitCountRef = useRef(view.wallHitCount);
  const prevGoalCountRef = useRef(view.goalCount);
  const prevPhaseRef = useRef(view.phase);

  useEffect(() => {
    if (view.hitCount > prevHitCountRef.current) {
      const speed = Math.hypot(view.puck.vx, view.puck.vz);
      sfx.hit(speed > 10.5);
    }
    prevHitCountRef.current = view.hitCount;

    if (view.wallHitCount > prevWallHitCountRef.current) {
      sfx.click();
    }
    prevWallHitCountRef.current = view.wallHitCount;

    if (view.goalCount > prevGoalCountRef.current) {
      sfx.sink();
    }
    prevGoalCountRef.current = view.goalCount;

    if (prevPhaseRef.current !== 'finished' && view.phase === 'finished') {
      sfx.victory();
    }
    prevPhaseRef.current = view.phase;
  }, [view.goalCount, view.hitCount, view.phase, view.puck.vx, view.puck.vz, view.wallHitCount]);

  const sendMalletTarget = useCallback(
    (rawX: number, rawZ: number, force = false) => {
      if (!canControl || viewerSeat === null) return;
      const clamped = clampMalletTarget(viewerSeat, rawX, rawZ);
      lastTargetRef.current = clamped;

      const now = performance.now();
      const dt = now - lastSentRef.current.at;
      const delta = Math.hypot(clamped.x - lastSentRef.current.x, clamped.z - lastSentRef.current.z);

      if (force || dt >= 45 || (delta >= 0.35 && dt >= 22)) {
        lastSentRef.current = { x: clamped.x, z: clamped.z, at: now };
        onActionRef.current({ type: 'MOVE_MALLET', x: clamped.x, z: clamped.z });
      }
    },
    [canControl, viewerSeat],
  );

  const projectClientToWorld = useCallback(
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
          return {
            x: flipped ? -local.x : local.x,
            z: flipped ? -local.y : local.y,
          };
        }
      }

      if (containerRef.current) {
        const rect = containerRef.current.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return null;
        const nx = (clientX - rect.left) / rect.width - 0.5;
        const ny = (clientY - rect.top) / rect.height - 0.5;
        const sx = nx * RINK_WIDTH * 1.1;
        const sz = ny * RINK_LENGTH * 1.1;
        return {
          x: flipped ? -sx : sx,
          z: flipped ? -sz : sz,
        };
      }
      return null;
    },
    [effectiveMode, flipped],
  );

  // Keyboard fallback (WASD / Arrow keys aligned to active camera orientation)
  useEffect(() => {
    if (!canControl || viewerSeat === null) return;

    const isMoveKey = (code: string) =>
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'KeyW' ||
      code === 'KeyA' ||
      code === 'KeyS' ||
      code === 'KeyD';

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }
      if (!isMoveKey(e.code)) return;
      e.preventDefault();
      keysRef.current.add(e.code);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
    };

    const onBlur = () => {
      keysRef.current.clear();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);

    let lastFrame = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      const dtSec = Math.min(0.08, (now - lastFrame) / 1000);
      lastFrame = now;
      if (keysRef.current.size === 0 || draggingRef.current) return;

      let screenX = 0;
      let screenY = 0;
      if (keysRef.current.has('ArrowLeft') || keysRef.current.has('KeyA')) screenX -= 1;
      if (keysRef.current.has('ArrowRight') || keysRef.current.has('KeyD')) screenX += 1;
      if (keysRef.current.has('ArrowUp') || keysRef.current.has('KeyW')) screenY -= 1;
      if (keysRef.current.has('ArrowDown') || keysRef.current.has('KeyS')) screenY += 1;
      if (screenX === 0 && screenY === 0) return;

      const len = Math.hypot(screenX, screenY);
      const dx = (screenX / len) * KEY_MOVE_SPEED * dtSec * (flipped ? -1 : 1);
      const dz = (screenY / len) * KEY_MOVE_SPEED * dtSec * (flipped ? -1 : 1);

      sendMalletTarget(lastTargetRef.current.x + dx, lastTargetRef.current.z + dz, true);
    }, 45);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      window.clearInterval(timer);
      keysRef.current.clear();
    };
  }, [canControl, flipped, sendMalletTarget, viewerSeat]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canControl) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    draggingRef.current = true;
    const world = projectClientToWorld(e.clientX, e.clientY);
    if (world) sendMalletTarget(world.x, world.z, true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canControl || !draggingRef.current) return;
    const world = projectClientToWorld(e.clientX, e.clientY);
    if (world) sendMalletTarget(world.x, world.z, false);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingRef.current) {
      draggingRef.current = false;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture already released
      }
    }
  };

  if (view.phase === 'finished' && view.outcome) {
    return (
      <div className="av-blitz-stage">
        <div style={{ textAlign: 'center', padding: '8px 0' }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, color: 'var(--av-amber)', fontWeight: 700, marginBottom: 6 }}>
            <Trophy size={22} />
            <span>{locale === 'en' ? '3D Air Hockey Complete!' : 'Air Hockey 3D Selesai!'}</span>
          </div>
          <h2 style={{ margin: 0, fontFamily: 'var(--av-font-display)', fontSize: '1.65rem' }}>
            {locale === 'en' ? 'Champion' : 'Juara'}: {view.outcome.rankings[0]?.nickname}
          </h2>
          <div style={{ marginTop: 6, fontSize: '0.9rem', fontWeight: 700, color: 'var(--av-text-muted)' }}>
            <span style={{ color: SEAT_COLORS[0] }}>{view.scores[0]}</span>
            {' - '}
            <span style={{ color: SEAT_COLORS[1] }}>{view.scores[1]}</span>
            {view.goldenGoal ? (locale === 'en' ? ' · Golden Goal' : ' · Gol Emas') : ''}
          </div>
        </div>

        <div className="av-podium-list">
          {view.outcome.rankings.map((r) => {
            const pRec = view.players.find((p) => p.playerId === r.playerId);
            return (
              <div key={r.playerId} className="av-podium-row" data-rank={r.rank}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span className="tabular" style={{ fontWeight: 800, width: 28 }}>#{r.rank}</span>
                  {pRec && <Avatar config={pRec.avatarConfig} size={34} isBot={r.isBot} />}
                  <span style={{ width: 10, height: 10, borderRadius: '50%', background: pRec?.color ?? '#fff', flexShrink: 0 }} />
                  <span style={{ fontWeight: 700 }}>{r.nickname}</span>
                </div>
                <span className="tabular" style={{ fontWeight: 800, fontFamily: 'var(--av-font-display)' }}>
                  {r.score} {locale === 'en' ? 'goals' : 'gol'}
                </span>
              </div>
            );
          })}
        </div>

        <div style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap' }}>
          {onReplay && (
            <ArcadeButton variant="primary" onClick={onReplay}>
              {locale === 'en' ? 'Play Again' : 'Main Lagi'}
            </ArcadeButton>
          )}
          {onExit && (
            <ArcadeButton variant="secondary" onClick={onExit}>
              {exitLabel ?? (locale === 'en' ? 'Back' : 'Kembali')}
            </ArcadeButton>
          )}
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {effectiveSpectator && (
        <div style={{ display: 'flex', justifyContent: 'center' }}>
          <span className="av-mini-pill" style={{ padding: '6px 14px', fontSize: '0.82rem' }}>
            {locale === 'en' ? 'Spectating match' : 'Menonton pertandingan'}
          </span>
        </div>
      )}

      {/* Compact Broadcast HUD Scoreboard */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr auto 1fr',
          alignItems: 'center',
          gap: 10,
          padding: '10px 14px',
          borderRadius: 14,
          background: '#0e1422',
          border: '1px solid var(--av-border-strong)',
        }}
      >
        {/* Seat 0 (Cyan) */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
          <span
            style={{
              width: 11,
              height: 11,
              borderRadius: '50%',
              background: SEAT_COLORS[0],
              boxShadow: `0 0 10px ${SEAT_COLORS[0]}`,
              flexShrink: 0,
            }}
          />
          <span
            style={{
              fontWeight: 700,
              fontSize: '0.88rem',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {seat0Player?.nickname ?? 'Cyan'}
          </span>
          <span
            className="tabular"
            style={{
              marginLeft: 'auto',
              fontFamily: 'var(--av-font-display)',
              fontSize: '1.35rem',
              fontWeight: 900,
              color: SEAT_COLORS[0],
            }}
          >
            {view.scores[0]}
          </span>
        </div>

        {/* Center clock / meta + 3D/2D toggle */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span
              className={`av-mini-pill tabular ${view.goldenGoal ? 'av-mini-pill-amber' : ''}`}
              style={{ fontSize: '0.75rem', padding: '2px 8px' }}
            >
              {view.goldenGoal ? (locale === 'en' ? 'GOLDEN GOAL' : 'GOL EMAS') : formatClock(view.matchRemainingMs)}
            </span>
            {webglSupported && (
              <button
                type="button"
                className="av-chip"
                data-active={renderMode === '2d'}
                style={{ padding: '2px 8px', fontSize: '0.72rem' }}
                onClick={() => setRenderMode((m) => (m === '3d' ? '2d' : '3d'))}
                title={locale === 'en' ? 'Toggle 3D / 2D view' : 'Ganti tampilan 3D / 2D'}
              >
                {renderMode === '3d' ? (
                  <Box size={11} style={{ verticalAlign: '-1px', marginRight: 3 }} />
                ) : (
                  <Layers size={11} style={{ verticalAlign: '-1px', marginRight: 3 }} />
                )}
                {renderMode.toUpperCase()}
              </button>
            )}
          </div>
          <span style={{ fontSize: '0.68rem', fontWeight: 700, letterSpacing: '0.06em', color: 'var(--av-text-muted)' }}>
            {locale === 'en' ? `FIRST TO ${WIN_SCORE}` : `PERTAMA KE ${WIN_SCORE}`}
          </span>
        </div>

        {/* Seat 1 (Coral) */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, justifyContent: 'flex-end' }}>
          <span
            className="tabular"
            style={{
              marginRight: 'auto',
              fontFamily: 'var(--av-font-display)',
              fontSize: '1.35rem',
              fontWeight: 900,
              color: SEAT_COLORS[1],
            }}
          >
            {view.scores[1]}
          </span>
          <span
            style={{
              fontWeight: 700,
              fontSize: '0.88rem',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {seat1Player?.nickname ?? 'Coral'}
          </span>
          <span
            style={{
              width: 11,
              height: 11,
              borderRadius: '50%',
              background: SEAT_COLORS[1],
              boxShadow: `0 0 10px ${SEAT_COLORS[1]}`,
              flexShrink: 0,
            }}
          />
        </div>
      </div>

      {/* Playable Viewport (3D R3F with WebGLErrorBoundary + 2D SVG Fallback) */}
      <div
        ref={containerRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        style={{
          width: '100%',
          height: 430,
          borderRadius: 18,
          overflow: 'hidden',
          border: `2px solid ${viewerSeat === 1 ? 'rgba(255,77,109,0.42)' : viewerSeat === 0 ? 'rgba(0,194,255,0.42)' : 'rgba(255,255,255,0.14)'}`,
          background: '#070b14',
          position: 'relative',
          touchAction: 'none',
          cursor: canControl ? 'crosshair' : 'default',
          userSelect: 'none',
        }}
      >
        {effectiveMode === '3d' ? (
          <WebGLErrorBoundary
            fallback={<FallbackRink2D view={view} flipped={flipped} svgRef={svgRef} />}
          >
            <Canvas shadows dpr={[1, 1.5]} camera={{ fov: 44, position: [0, 8.8, flipped ? -9.2 : 9.2] }}>
              <AirHockeyScene view={view} cameraRef={cameraRef} />
            </Canvas>
          </WebGLErrorBoundary>
        ) : (
          <FallbackRink2D view={view} flipped={flipped} svgRef={svgRef} />
        )}

        {/* Goal Flash Banner */}
        {view.phase === 'goal_pause' && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background: 'rgba(7,11,20,0.52)',
              backdropFilter: 'blur(3px)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              pointerEvents: 'none',
            }}
          >
            <div
              style={{
                fontFamily: 'var(--av-font-display)',
                fontSize: '2.4rem',
                fontWeight: 900,
                letterSpacing: '0.06em',
                color: lastScorer?.color ?? '#FFB703',
                textShadow: `0 0 24px ${lastScorer?.color ?? '#FFB703'}`,
              }}
            >
              {locale === 'en' ? 'GOAL!' : 'GOL!'}
            </div>
            {lastScorer && (
              <div
                style={{
                  fontSize: '1rem',
                  fontWeight: 800,
                  color: '#f8fafc',
                  padding: '4px 14px',
                  borderRadius: 999,
                  background: 'rgba(15,23,42,0.85)',
                  border: `1px solid ${lastScorer.color}`,
                }}
              >
                {lastScorer.nickname} · {view.scores[0]} - {view.scores[1]}
              </div>
            )}
            <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#cbd5e1' }}>
              {locale === 'en'
                ? `Kickoff in ${Math.max(0.1, view.phaseRemainingMs / 1000).toFixed(1)}s`
                : `Kickoff dalam ${Math.max(0.1, view.phaseRemainingMs / 1000).toFixed(1)}d`}
            </span>
          </div>
        )}

        {/* Controls hint */}
        {view.phase === 'playing' && canControl && (
          <div
            style={{
              position: 'absolute',
              bottom: 10,
              left: '50%',
              transform: 'translateX(-50%)',
              padding: '4px 12px',
              borderRadius: 999,
              background: 'rgba(7,11,20,0.78)',
              border: '1px solid rgba(255,255,255,0.14)',
              color: '#e2e8f0',
              fontSize: '0.74rem',
              fontWeight: 600,
              maxWidth: 'calc(100% - 16px)',
              textAlign: 'center',
              lineHeight: 1.3,
              pointerEvents: 'none',
              whiteSpace: 'normal',
            }}
          >
            {locale === 'en'
              ? 'Drag mallet / WASD — Push UP to attack'
              : 'Geser pemukul / WASD — Dorong ke ATAS'}
          </div>
        )}
      </div>
    </div>
  );
}
