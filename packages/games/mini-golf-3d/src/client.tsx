'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { ArcadeButton, Avatar, sfx } from '@arenaverse/ui';
import { Eye, RotateCcw, RotateCw, Trophy } from 'lucide-react';
import { getGateRect } from './courses';
import { GOLF_BALL_RADIUS, type MiniGolfAction, type MiniGolfPlayerView } from './core';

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

interface AimState {
  active: boolean;
  angleRad: number;
  power: number;
}

function CameraRig({
  mode,
  yawOffset,
  focusX,
  focusZ,
}: {
  mode: 'follow' | 'overhead';
  yawOffset: number;
  focusX: number;
  focusZ: number;
}) {
  const { camera } = useThree();
  const targetVec = useRef(new THREE.Vector3());
  const posVec = useRef(new THREE.Vector3());

  useFrame(() => {
    if (mode === 'overhead') {
      posVec.current.set(0, 19.5, 2.2);
      targetVec.current.set(0, 0, 0);
    } else {
      const dist = 9.5;
      posVec.current.set(
        focusX + Math.sin(yawOffset) * dist,
        7.8,
        focusZ + Math.cos(yawOffset) * dist,
      );
      targetVec.current.set(focusX, 0.2, focusZ - 1.2);
    }
    camera.position.lerp(posVec.current, 0.08);
    camera.lookAt(targetVec.current);
  });

  return null;
}

function WindmillBlades({ x, z }: { x: number; z: number }) {
  const groupRef = useRef<THREE.Group | null>(null);
  useFrame((_s, dt) => {
    if (groupRef.current) {
      groupRef.current.rotation.z += dt * 1.4;
    }
  });
  return (
    <group position={[x, 2.2, z]}>
      <mesh position={[0, -1.1, 0]} castShadow>
        <cylinderGeometry args={[0.55, 0.85, 2.2, 6]} />
        <meshStandardMaterial color="#E2E8F0" flatShading />
      </mesh>
      <mesh position={[0, 0.3, 0]} castShadow>
        <coneGeometry args={[0.72, 0.9, 6]} />
        <meshStandardMaterial color="#FF4D6D" flatShading />
      </mesh>
      <group ref={groupRef} position={[0, -0.2, 0.65]}>
        {[0, 1, 2, 3].map((i) => (
          <mesh key={i} rotation={[0, 0, (i * Math.PI) / 2]} position={[0, 0, 0]} castShadow>
            <boxGeometry args={[0.24, 3.0, 0.08]} />
            <meshStandardMaterial color="#FFB703" flatShading />
          </mesh>
        ))}
      </group>
    </group>
  );
}

function GolfScene({
  view,
  aim,
  cameraMode,
  yawOffset,
}: {
  view: MiniGolfPlayerView;
  aim: AimState;
  cameraMode: 'follow' | 'overhead';
  yawOffset: number;
}) {
  const c = view.course;
  const w = c.bounds.maxX - c.bounds.minX;
  const d = c.bounds.maxZ - c.bounds.minZ;
  const cx = (c.bounds.minX + c.bounds.maxX) / 2;
  const cz = (c.bounds.minZ + c.bounds.maxZ) / 2;
  const me = view.players.find((p) => p.playerId === view.myPlayerId);
  const gate = c.movingGate ? getGateRect(c.movingGate, view.elapsedMs) : null;

  return (
    <>
      <color attach="background" args={['#0c182c']} />
      <fog attach="fog" args={['#0c182c', 22, 46]} />
      <ambientLight intensity={0.68} />
      <directionalLight
        position={[10, 18, 12]}
        intensity={1.3}
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
      />

      <CameraRig
        mode={cameraMode}
        yawOffset={yawOffset}
        focusX={me ? me.x : cx}
        focusZ={me ? me.z : cz}
      />

      {/* Shimmering Turquoise Water Backdrop */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.75, 0]} receiveShadow>
        <planeGeometry args={[64, 64]} />
        <meshStandardMaterial color="#0b557a" roughness={0.28} metalness={0.18} />
      </mesh>

      {/* Island Rocky Pedestal */}
      <mesh position={[cx, -0.45, cz]} receiveShadow castShadow>
        <boxGeometry args={[w + 1.2, 0.7, d + 1.2]} />
        <meshStandardMaterial color="#334155" flatShading />
      </mesh>

      {/* Emerald Turf Fairway */}
      <mesh position={[cx, -0.05, cz]} receiveShadow>
        <boxGeometry args={[w, 0.12, d]} />
        <meshStandardMaterial color="#10b981" roughness={0.85} flatShading />
      </mesh>

      {/* Outer Warm Wood Borders */}
      <mesh position={[c.bounds.minX - 0.25, 0.25, cz]} castShadow receiveShadow>
        <boxGeometry args={[0.5, 0.6, d + 1.0]} />
        <meshStandardMaterial color="#b45309" flatShading />
      </mesh>
      <mesh position={[c.bounds.maxX + 0.25, 0.25, cz]} castShadow receiveShadow>
        <boxGeometry args={[0.5, 0.6, d + 1.0]} />
        <meshStandardMaterial color="#b45309" flatShading />
      </mesh>
      <mesh position={[cx, 0.25, c.bounds.minZ - 0.25]} castShadow receiveShadow>
        <boxGeometry args={[w + 1.0, 0.6, 0.5]} />
        <meshStandardMaterial color="#b45309" flatShading />
      </mesh>
      <mesh position={[cx, 0.25, c.bounds.maxZ + 0.25]} castShadow receiveShadow>
        <boxGeometry args={[w + 1.0, 0.6, 0.5]} />
        <meshStandardMaterial color="#b45309" flatShading />
      </mesh>

      {/* Interior Walls */}
      {c.walls.map((wl, i) => (
        <mesh key={i} position={[wl.x, (wl.h ?? 0.6) / 2, wl.z]} castShadow receiveShadow>
          <boxGeometry args={[wl.w, wl.h ?? 0.6, wl.d]} />
          <meshStandardMaterial color="#d97706" flatShading />
        </mesh>
      ))}

      {/* Circular Glowing Bumpers */}
      {c.bumpers.map((bmp, i) => (
        <group key={i} position={[bmp.x, 0.35, bmp.z]}>
          <mesh castShadow receiveShadow>
            <cylinderGeometry args={[bmp.radius, bmp.radius * 1.08, 0.62, 16]} />
            <meshStandardMaterial color="#ffb703" emissive="#b45309" emissiveIntensity={0.35} flatShading />
          </mesh>
          <mesh position={[0, 0.32, 0]}>
            <cylinderGeometry args={[bmp.radius * 0.55, bmp.radius * 0.55, 0.08, 16]} />
            <meshStandardMaterial color="#ff4d6d" />
          </mesh>
        </group>
      ))}

      {/* Moving Gate + Windmill Decor */}
      {gate && c.movingGate && (
        <>
          <mesh position={[gate.x, 0.42, gate.z]} castShadow receiveShadow>
            <boxGeometry args={[gate.w, 0.72, gate.d]} />
            <meshStandardMaterial color="#ff4d6d" flatShading />
          </mesh>
          <WindmillBlades x={c.bounds.minX - 1.4} z={c.movingGate.cz} />
        </>
      )}

      {/* Boost Pads */}
      {c.boostPads.map((pad, i) => (
        <mesh key={i} position={[pad.x, 0.03, pad.z]} receiveShadow>
          <boxGeometry args={[pad.w, 0.04, pad.d]} />
          <meshStandardMaterial color="#00c2ff" emissive="#00c2ff" emissiveIntensity={0.45} />
        </mesh>
      ))}

      {/* Water Hazard Pools */}
      {c.waterZones.map((wz, i) => (
        <mesh key={i} position={[wz.x, 0.025, wz.z]} receiveShadow>
          <boxGeometry args={[wz.w, 0.03, wz.d]} />
          <meshStandardMaterial color="#0284c7" roughness={0.18} metalness={0.3} />
        </mesh>
      ))}

      {/* Cup Hole & Flagstick */}
      <group position={[c.cup[0], 0.02, c.cup[1]]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[c.cupRadius, 24]} />
          <meshStandardMaterial color="#070b14" />
        </mesh>
        <mesh position={[0, 1.15, 0]} castShadow>
          <cylinderGeometry args={[0.04, 0.04, 2.3, 8]} />
          <meshStandardMaterial color="#f8fafc" />
        </mesh>
        <mesh position={[0.42, 1.92, 0]} castShadow>
          <boxGeometry args={[0.8, 0.5, 0.05]} />
          <meshStandardMaterial color="#ff9f1c" />
        </mesh>
      </group>

      {/* Balls (Own ball solid, opponents translucent ghost; spectators see all solid) */}
      {view.players.map((p) => {
        if (p.sunk) return null;
        const isSelf = p.playerId === view.myPlayerId;
        const isSolid = isSelf || !view.myPlayerId;
        return (
          <mesh
            key={p.playerId}
            position={[p.x, GOLF_BALL_RADIUS + 0.01, p.z]}
            castShadow={isSolid}
          >
            <sphereGeometry args={[GOLF_BALL_RADIUS, 20, 20]} />
            <meshStandardMaterial
              color={p.ballColor}
              roughness={0.22}
              metalness={0.1}
              transparent={!isSolid}
              opacity={isSolid ? 1 : 0.42}
            />
          </mesh>
        );
      })}

      {/* 3D Dotted Aim Trajectory Preview */}
      {aim.active && me && !me.sunk && !me.moving && (
        <>
          {[0.8, 1.5, 2.2, 2.9, 3.6].map((dist, idx) => {
            const scale = 0.25 + aim.power * 0.95;
            const px = me.x + Math.cos(aim.angleRad) * dist * scale;
            const pz = me.z + Math.sin(aim.angleRad) * dist * scale;
            return (
              <mesh key={idx} position={[px, 0.14, pz]}>
                <sphereGeometry args={[0.085 - idx * 0.01, 10, 10]} />
                <meshStandardMaterial
                  color={aim.power > 0.78 ? '#ff4d6d' : aim.power > 0.45 ? '#ffb703' : '#10d9a0'}
                  emissive={aim.power > 0.78 ? '#ff4d6d' : '#ffb703'}
                  emissiveIntensity={0.6}
                />
              </mesh>
            );
          })}
        </>
      )}
    </>
  );
}

/** Clean 2D top-down fallback if WebGL context is unavailable */
function FallbackGolf2D({ view, aim }: { view: MiniGolfPlayerView; aim: AimState }) {
  const c = view.course;
  const w = c.bounds.maxX - c.bounds.minX;
  const d = c.bounds.maxZ - c.bounds.minZ;
  const pad = 1.2;
  const gate = c.movingGate ? getGateRect(c.movingGate, view.elapsedMs) : null;
  const me = view.players.find((p) => p.playerId === view.myPlayerId);

  return (
    <svg
      viewBox={`${c.bounds.minX - pad} ${c.bounds.minZ - pad} ${w + pad * 2} ${d + pad * 2}`}
      style={{ width: '100%', height: '100%', background: '#0b557a' }}
    >
      <rect x={c.bounds.minX} y={c.bounds.minZ} width={w} height={d} fill="#10b981" stroke="#b45309" strokeWidth="0.4" rx="0.2" />
      {c.waterZones.map((wz, i) => (
        <rect key={i} x={wz.x - wz.w / 2} y={wz.z - wz.d / 2} width={wz.w} height={wz.d} fill="#0284c7" />
      ))}
      {c.boostPads.map((bp, i) => (
        <rect key={i} x={bp.x - bp.w / 2} y={bp.z - bp.d / 2} width={bp.w} height={bp.d} fill="#00c2ff" opacity="0.7" />
      ))}
      {c.walls.map((wl, i) => (
        <rect key={i} x={wl.x - wl.w / 2} y={wl.z - wl.d / 2} width={wl.w} height={wl.d} fill="#d97706" />
      ))}
      {gate && <rect x={gate.x - gate.w / 2} y={gate.z - gate.d / 2} width={gate.w} height={gate.d} fill="#ff4d6d" />}
      {c.bumpers.map((b, i) => (
        <circle key={i} cx={b.x} cy={b.z} r={b.radius} fill="#ffb703" stroke="#ff4d6d" strokeWidth="0.1" />
      ))}
      <circle cx={c.cup[0]} cy={c.cup[1]} r={c.cupRadius} fill="#070b14" />
      {aim.active && me && !me.sunk && (
        <line
          x1={me.x}
          y1={me.z}
          x2={me.x + Math.cos(aim.angleRad) * (1 + aim.power * 3.5)}
          y2={me.z + Math.sin(aim.angleRad) * (1 + aim.power * 3.5)}
          stroke="#ffffff"
          strokeWidth="0.12"
          strokeDasharray="0.25 0.2"
        />
      )}
      {view.players.map((p) => {
        if (p.sunk) return null;
        const isSolid = p.playerId === view.myPlayerId || !view.myPlayerId;
        return (
          <circle
            key={p.playerId}
            cx={p.x}
            cy={p.z}
            r={GOLF_BALL_RADIUS}
            fill={p.ballColor}
            opacity={isSolid ? 1 : 0.45}
            stroke="#0a0e17"
            strokeWidth="0.06"
          />
        );
      })}
    </svg>
  );
}

function getParCallout(strokes: number, par: number): string {
  if (strokes <= 1) return 'Hole-in-One!';
  const diff = strokes - par;
  if (diff <= -2) return 'Eagle';
  if (diff === -1) return 'Birdie';
  if (diff === 0) return 'Par';
  if (diff === 1) return 'Bogey';
  return `+${diff}`;
}

export interface MiniGolf3DStageProps {
  view: MiniGolfPlayerView;
  locale: 'id' | 'en';
  isSpectator?: boolean;
  onAction: (action: MiniGolfAction) => void;
  onReplay?: () => void;
  onExit?: () => void;
  exitLabel?: string;
}

export function MiniGolf3DStage({
  view,
  locale,
  isSpectator = false,
  onAction,
  onReplay,
  onExit,
  exitLabel,
}: MiniGolf3DStageProps) {
  const [cameraMode, setCameraMode] = useState<'follow' | 'overhead'>('follow');
  const [yawOffset, setYawOffset] = useState(0);
  const [aim, setAim] = useState<AimState>({ active: false, angleRad: -Math.PI / 2, power: 0 });
  const dragStartRef = useRef<[number, number] | null>(null);
  const [webglSupported, setWebglSupported] = useState(true);

  const me = view.players.find((p) => p.playerId === view.myPlayerId);
  const canPutt = !isSpectator && view.phase === 'playing_hole' && Boolean(me && !me.sunk && !me.moving);
  const secs = Math.ceil(view.phaseRemainingMs / 1000);
  const effectiveSpectator = isSpectator || !view.myPlayerId;

  const victoryPlayedRef = useRef(false);
  const prevHoleRef = useRef(view.holeIndex);
  const prevSunkRef = useRef(Boolean(me?.sunk));
  const prevHazardAtRef = useRef(me?.lastHazardAt ?? -1);

  useEffect(() => {
    try {
      const c = document.createElement('canvas');
      setWebglSupported(Boolean(c.getContext('webgl2') || c.getContext('webgl')));
    } catch {
      setWebglSupported(false);
    }
  }, []);

  useEffect(() => {
    if (view.phase === 'finished' && !victoryPlayedRef.current) {
      victoryPlayedRef.current = true;
      sfx.victory();
    } else if (view.phase !== 'finished') {
      victoryPlayedRef.current = false;
    }
  }, [view.phase]);

  useEffect(() => {
    if (view.holeIndex !== prevHoleRef.current) {
      prevHoleRef.current = view.holeIndex;
      prevSunkRef.current = Boolean(me?.sunk);
      prevHazardAtRef.current = me?.lastHazardAt ?? -1;
      return;
    }
    const nowSunk = Boolean(me?.sunk);
    if (view.phase === 'playing_hole' && !prevSunkRef.current && nowSunk) {
      sfx.sink();
    }
    prevSunkRef.current = nowSunk;

    const hazardAt = me?.lastHazardAt ?? -1;
    if (view.phase === 'playing_hole' && hazardAt > prevHazardAtRef.current) {
      sfx.splash();
    }
    prevHazardAtRef.current = hazardAt;
  }, [me?.lastHazardAt, me?.sunk, view.holeIndex, view.phase]);

  if (view.phase === 'finished' && view.outcome) {
    return (
      <div className="av-blitz-stage">
        <div style={{ textAlign: 'center', padding: '8px 0' }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, color: 'var(--av-amber)', fontWeight: 700, marginBottom: 6 }}>
            <Trophy size={22} />
            <span>{locale === 'en' ? '3D Mini Golf Complete!' : '3D Mini Golf Selesai!'}</span>
          </div>
          <h2 style={{ margin: 0, fontFamily: 'var(--av-font-display)', fontSize: '1.65rem' }}>
            {locale === 'en' ? 'Champion' : 'Juara'}: {view.outcome.rankings[0]?.nickname}
          </h2>
        </div>

        <div className="av-podium-list">
          {view.outcome.rankings.map((r) => {
            const pRec = view.players.find((p) => p.playerId === r.playerId);
            return (
              <div key={r.playerId} className="av-podium-row" data-rank={r.rank}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span className="tabular" style={{ fontWeight: 800, width: 28 }}>#{r.rank}</span>
                  {pRec && <Avatar config={pRec.avatarConfig} size={34} isBot={r.isBot} />}
                  <span style={{ fontWeight: 700 }}>{r.nickname}</span>
                </div>
                <span className="tabular" style={{ fontWeight: 800, fontFamily: 'var(--av-font-display)' }}>
                  {pRec?.totalStrokes ?? 0} {locale === 'en' ? 'strokes' : 'pukulan'}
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

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canPutt) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStartRef.current = [e.clientX, e.clientY];
    setAim({ active: true, angleRad: -Math.PI / 2 - yawOffset, power: 0.1 });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStartRef.current) return;
    const [sx, sy] = dragStartRef.current;
    const dx = sx - e.clientX;
    const dy = sy - e.clientY;
    const dist = Math.hypot(dx, dy);
    const power = Math.max(0.08, Math.min(1, dist / 140));
    const screenAngle = Math.atan2(dy, dx);
    // Align drag angle with current camera yaw
    const worldAngle = cameraMode === 'overhead' ? screenAngle : screenAngle - yawOffset;
    setAim({ active: true, angleRad: worldAngle, power });
  };

  const handlePointerUp = () => {
    if (!dragStartRef.current) return;
    dragStartRef.current = null;
    if (aim.power >= 0.12 && canPutt) {
      sfx.hit(aim.power > 0.7);
      onAction({ type: 'PUTT', angleRad: aim.angleRad, power: aim.power });
    }
    setAim((prev) => ({ ...prev, active: false, power: 0 }));
  };

  const playerScore = (p: MiniGolfPlayerView['players'][number]) =>
    view.phase === 'hole_summary' ? p.totalStrokes : p.totalStrokes + p.strokesOnHole;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {effectiveSpectator && (
        <div style={{ display: 'flex', justifyContent: 'center' }}>
          <span className="av-mini-pill" style={{ padding: '6px 14px', fontSize: '0.82rem' }}>
            {locale === 'en' ? 'Spectating match' : 'Menonton pertandingan'}
          </span>
        </div>
      )}

      {/* Top HUD */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, padding: '10px 14px', borderRadius: 14, background: '#0e1422', border: '1px solid var(--av-border-strong)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span className="av-mini-pill av-mini-pill-amber tabular">
            Hole {view.holeIndex + 1}/{view.totalHoles}
          </span>
          <strong style={{ fontSize: '0.94rem' }}>{view.course.name[locale]}</strong>
          <span className="av-mini-pill tabular">Par {view.course.par}</span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span className="av-mini-pill tabular">{secs}s</span>
          <button type="button" className="av-icon-btn" title="Rotate Left" onClick={() => setYawOffset((y) => y - 0.35)}>
            <RotateCcw size={15} />
          </button>
          <button type="button" className="av-icon-btn" title="Rotate Right" onClick={() => setYawOffset((y) => y + 0.35)}>
            <RotateCw size={15} />
          </button>
          <button
            type="button"
            className="av-chip"
            style={{ padding: '5px 10px', fontSize: '0.76rem' }}
            data-active={cameraMode === 'overhead'}
            onClick={() => setCameraMode((m) => (m === 'follow' ? 'overhead' : 'follow'))}
          >
            <Eye size={12} style={{ verticalAlign: '-2px', marginRight: 4 }} />
            {cameraMode === 'follow' ? '3D' : 'Top'}
          </button>
        </div>
      </div>

      {/* 3D Viewport with Sling-Aim Touch/Mouse Capture */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        style={{
          width: '100%',
          height: 390,
          borderRadius: 18,
          overflow: 'hidden',
          border: '2px solid rgba(255,255,255,0.14)',
          background: '#0c182c',
          position: 'relative',
          touchAction: 'none',
          cursor: canPutt ? 'grab' : 'default',
          userSelect: 'none',
        }}
      >
        {webglSupported ? (
          <WebGLErrorBoundary fallback={<FallbackGolf2D view={view} aim={aim} />}>
            <Canvas shadows dpr={[1, 1.5]} camera={{ fov: 46, position: [0, 10, 12] }}>
              <GolfScene view={view} aim={aim} cameraMode={cameraMode} yawOffset={yawOffset} />
            </Canvas>
          </WebGLErrorBoundary>
        ) : (
          <FallbackGolf2D view={view} aim={aim} />
        )}

        {/* Aim Power Meter */}
        {aim.active && (
          <div style={{ position: 'absolute', bottom: 14, left: '50%', transform: 'translateX(-50%)', width: 200, padding: '8px 12px', borderRadius: 12, background: 'rgba(10,14,23,0.86)', border: '1px solid rgba(255,255,255,0.2)', pointerEvents: 'none' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', fontWeight: 700, marginBottom: 4 }}>
              <span>POWER</span>
              <span className="tabular">{Math.round(aim.power * 100)}%</span>
            </div>
            <div style={{ height: 8, borderRadius: 999, background: '#1e293b', overflow: 'hidden' }}>
              <div
                style={{
                  width: `${Math.round(aim.power * 100)}%`,
                  height: '100%',
                  background: aim.power > 0.78 ? '#ff4d6d' : aim.power > 0.45 ? '#ffb703' : '#10d9a0',
                }}
              />
            </div>
          </div>
        )}

        {view.phase === 'playing_hole' && canPutt && !aim.active && (
          <div style={{ position: 'absolute', bottom: 12, left: '50%', transform: 'translateX(-50%)', padding: '5px 12px', borderRadius: 999, background: 'rgba(10,14,23,0.78)', color: '#f3f6fc', fontSize: '0.76rem', fontWeight: 600, pointerEvents: 'none', whiteSpace: 'nowrap' }}>
            {locale === 'en' ? 'Drag back anywhere to aim & putt' : 'Tarik ke belakang untuk bidik & pukul'}
          </div>
        )}

        {view.phase === 'playing_hole' && me?.sunk && (
          <div style={{ position: 'absolute', bottom: 12, left: '50%', transform: 'translateX(-50%)', padding: '6px 14px', borderRadius: 999, background: 'rgba(16, 217, 160, 0.22)', border: '1px solid #10D9A0', color: '#E6FFF7', fontSize: '0.82rem', fontWeight: 800, pointerEvents: 'none', whiteSpace: 'nowrap' }}>
            {getParCallout(me.strokesOnHole, view.course.par)} · {me.strokesOnHole} {locale === 'en' ? 'strokes' : 'pukulan'}
          </div>
        )}

        {view.phase === 'hole_summary' && (
          <div style={{ position: 'absolute', inset: 0, background: 'rgba(10,14,23,0.78)', backdropFilter: 'blur(4px)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
            <div style={{ fontFamily: 'var(--av-font-display)', fontSize: '1.6rem', fontWeight: 800, color: 'var(--av-amber)' }}>
              {locale === 'en' ? `Hole ${view.holeIndex + 1} Complete!` : `Hole ${view.holeIndex + 1} Selesai!`}
            </div>
            {me && (
              <div className="av-mini-pill av-mini-pill-amber" style={{ fontSize: '0.86rem', padding: '5px 12px' }}>
                {getParCallout(me.strokesOnHole, view.course.par)} · {me.strokesOnHole} {locale === 'en' ? 'strokes' : 'pukulan'}
              </div>
            )}
            <span style={{ fontSize: '0.88rem', color: 'var(--av-text-muted)' }}>
              {locale === 'en' ? 'Next tee loading...' : 'Menuju lintasan berikutnya...'}
            </span>
          </div>
        )}
      </div>

      {/* Live Scorecard */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 8 }}>
        {[...view.players]
          .sort((a, b) => playerScore(a) - playerScore(b))
          .map((p) => (
            <div key={p.playerId} className="av-podium-row" style={{ padding: '7px 10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                <span style={{ width: 12, height: 12, borderRadius: '50%', background: p.ballColor, border: '1px solid #0a0e17', flexShrink: 0 }} />
                <span style={{ fontSize: '0.8rem', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {p.nickname} {p.sunk ? '⛳' : ''}
                </span>
              </div>
              <span className="tabular" style={{ fontSize: '0.8rem', fontWeight: 800 }}>
                {view.phase === 'hole_summary'
                  ? p.totalStrokes
                  : `${p.strokesOnHole} / ${playerScore(p)}`}
              </span>
            </div>
          ))}
      </div>
    </div>
  );
}
