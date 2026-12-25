'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { ArcadeButton, Avatar, sfx } from '@arenaverse/ui';
import { Trophy, Users, Zap } from 'lucide-react';
import { HEX_TILE_RADIUS, type KnockoutAction, type KnockoutPlayerView } from './core';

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

function InterpolatedBean({
  x,
  y,
  z,
  yaw,
  color,
  isSelf,
  dashing,
}: {
  x: number;
  y: number;
  z: number;
  yaw: number;
  color: string;
  isSelf: boolean;
  dashing: boolean;
}) {
  const ref = useRef<THREE.Group | null>(null);
  const targetPos = useRef(new THREE.Vector3(x, y, z));
  targetPos.current.set(x, y, z);

  useEffect(() => {
    if (ref.current) {
      ref.current.position.set(x, y, z);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useFrame(() => {
    if (!ref.current) return;
    ref.current.position.lerp(targetPos.current, 0.28);
    ref.current.rotation.y = yaw;
  });

  return (
    <group ref={ref}>
      {/* Capsule Bean Body */}
      <mesh position={[0, 0.56, 0]} castShadow>
        <capsuleGeometry args={[0.36, 0.42, 8, 16]} />
        <meshStandardMaterial color={color} roughness={0.35} />
      </mesh>
      {/* Visor Face */}
      <mesh position={[0, 0.68, 0.27]}>
        <boxGeometry args={[0.42, 0.22, 0.14]} />
        <meshStandardMaterial color="#0f172a" roughness={0.2} />
      </mesh>
      {/* Eyes */}
      <mesh position={[-0.09, 0.69, 0.35]}>
        <sphereGeometry args={[0.045, 8, 8]} />
        <meshStandardMaterial color="#ffffff" emissive="#ffffff" emissiveIntensity={0.4} />
      </mesh>
      <mesh position={[0.09, 0.69, 0.35]}>
        <sphereGeometry args={[0.045, 8, 8]} />
        <meshStandardMaterial color="#ffffff" emissive="#ffffff" emissiveIntensity={0.4} />
      </mesh>
      {/* Self indicator halo / Dash aura */}
      {(isSelf || dashing) && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.05, 0]}>
          <ringGeometry args={[0.48, 0.62, 20]} />
          <meshStandardMaterial
            color={dashing ? '#ff9f1c' : '#ffffff'}
            emissive={dashing ? '#ff9f1c' : '#00c2ff'}
            emissiveIntensity={0.8}
            side={THREE.DoubleSide}
          />
        </mesh>
      )}
    </group>
  );
}

function ArenaScene({ view }: { view: KnockoutPlayerView }) {
  return (
    <>
      <color attach="background" args={['#1d2444']} />
      <fog attach="fog" args={['#1d2444', 20, 46]} />
      <ambientLight intensity={0.75} />
      <directionalLight position={[10, 16, 10]} intensity={1.35} castShadow />
      <directionalLight position={[-10, 6, -8]} intensity={0.45} color="#ffb703" />

      {/* Low-poly floating clouds */}
      {[
        [-11, -3, -10],
        [12, -2, -9],
        [-9, 1, 9],
        [10, -1, 10],
      ].map(([cx, cy, cz], idx) => (
        <group key={idx} position={[cx, cy, cz]}>
          <mesh>
            <boxGeometry args={[3.2, 0.9, 1.8]} />
            <meshStandardMaterial color="#f8fafc" transparent opacity={0.28} flatShading />
          </mesh>
        </group>
      ))}

      {/* Stage 1: Hex Drop */}
      {view.stage === 'hex_drop' &&
        view.hexTiles.map((tile) => {
          if (tile.fallen) return null;
          const color = tile.cracking
            ? tile.crackMs < 300
              ? '#ff4d6d'
              : '#ffb703'
            : (Math.abs(tile.q + tile.r) % 2 === 0 ? '#00c2ff' : '#10d9a0');
          return (
            <mesh
              key={tile.id}
              position={[tile.x, tile.cracking ? -0.22 - (680 - tile.crackMs) * 0.0008 : -0.22, tile.z]}
              receiveShadow
              castShadow
            >
              <cylinderGeometry args={[HEX_TILE_RADIUS * 0.94, HEX_TILE_RADIUS * 0.98, 0.42, 6]} />
              <meshStandardMaterial color={color} flatShading />
            </mesh>
          );
        })}

      {/* Stage 2: Bumper Ring */}
      {view.stage === 'bumper_ring' && (
        <group>
          <mesh position={[0, -0.3, 0]} receiveShadow>
            <cylinderGeometry args={[view.arenaRadius, view.arenaRadius * 1.04, 0.6, 36]} />
            <meshStandardMaterial color="#1e293b" flatShading />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
            <ringGeometry args={[Math.max(0.2, view.arenaRadius - 0.35), view.arenaRadius, 48]} />
            <meshStandardMaterial color="#ff4d6d" emissive="#ff4d6d" emissiveIntensity={0.6} side={THREE.DoubleSide} />
          </mesh>
          {/* Central turret hub */}
          <mesh position={[0, 0.6, 0]} castShadow>
            <cylinderGeometry args={[0.55, 0.72, 1.2, 12]} />
            <meshStandardMaterial color="#ff9f1c" flatShading />
          </mesh>
          {/* Rotating Sweeper Bar */}
          <group rotation={[0, -view.sweeperAngle, 0]} position={[0, 0.46, 0]}>
            <mesh castShadow>
              <boxGeometry args={[view.arenaRadius * 2, 0.32, 0.34]} />
              <meshStandardMaterial color="#ffb703" emissive="#ff6b00" emissiveIntensity={0.5} flatShading />
            </mesh>
          </group>
        </group>
      )}

      {/* Arcade Bean Characters */}
      {view.players.map((p) => {
        if (!p.alive && p.y < -6) return null;
        return (
          <InterpolatedBean
            key={p.playerId}
            x={p.x}
            y={p.y}
            z={p.z}
            yaw={p.yaw}
            color={p.bodyColor}
            isSelf={p.playerId === view.myPlayerId}
            dashing={p.dashActiveMs > 0}
          />
        );
      })}
    </>
  );
}

function FallbackArena2D({ view }: { view: KnockoutPlayerView }) {
  const pad = 9.5;
  return (
    <svg viewBox={`${-pad} ${-pad} ${pad * 2} ${pad * 2}`} style={{ width: '100%', height: '100%', background: '#1d2444' }}>
      {view.stage === 'hex_drop' &&
        view.hexTiles.map((t) =>
          t.fallen ? null : (
            <circle key={t.id} cx={t.x} cy={t.z} r={HEX_TILE_RADIUS * 0.85} fill={t.cracking ? '#ffb703' : '#00c2ff'} opacity="0.88" />
          ),
        )}
      {view.stage === 'bumper_ring' && (
        <>
          <circle cx={0} cy={0} r={view.arenaRadius} fill="#1e293b" stroke="#ff4d6d" strokeWidth="0.35" />
          <line
            x1={-Math.cos(view.sweeperAngle) * view.arenaRadius}
            y1={-Math.sin(view.sweeperAngle) * view.arenaRadius}
            x2={Math.cos(view.sweeperAngle) * view.arenaRadius}
            y2={Math.sin(view.sweeperAngle) * view.arenaRadius}
            stroke="#ffb703"
            strokeWidth="0.38"
          />
        </>
      )}
      {view.players.map((p) =>
        !p.alive ? null : (
          <circle
            key={p.playerId}
            cx={p.x}
            cy={p.z}
            r={0.48}
            fill={p.bodyColor}
            stroke={p.playerId === view.myPlayerId ? '#ffffff' : '#0a0e17'}
            strokeWidth="0.14"
          />
        ),
      )}
    </svg>
  );
}

export interface KnockoutArena3DStageProps {
  view: KnockoutPlayerView;
  locale: 'id' | 'en';
  isSpectator?: boolean;
  onAction: (action: KnockoutAction) => void;
  onReplay?: () => void;
  onExit?: () => void;
  exitLabel?: string;
}

export function KnockoutArena3DStage({
  view,
  locale,
  isSpectator = false,
  onAction,
  onReplay,
  onExit,
  exitLabel,
}: KnockoutArena3DStageProps) {
  const [webglSupported, setWebglSupported] = useState(true);
  const [joyKnob, setJoyKnob] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const keysRef = useRef<Set<string>>(new Set());
  const joyVecRef = useRef<{ x: number; z: number }>({ x: 0, z: 0 });
  const joyCenterRef = useRef<{ x: number; y: number } | null>(null);
  const queuedJumpRef = useRef(false);
  const queuedDashRef = useRef(false);
  const lastSentRef = useRef({ moveX: 0, moveZ: 0, sentAt: 0 });
  const onActionRef = useRef(onAction);
  onActionRef.current = onAction;

  const me = view.players.find((p) => p.playerId === view.myPlayerId);
  const aliveCount = view.players.filter((p) => p.alive).length;
  const secs = Math.ceil(view.phaseRemainingMs / 1000);

  const victoryPlayedRef = useRef(false);
  const prevBumpsRef = useRef(me?.bumps ?? 0);
  const prevAliveRef = useRef(Boolean(me?.alive));
  const prevPhaseRef = useRef(view.phase);
  const prevCountdownSecRef = useRef<number | null>(null);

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

    if (view.phase === 'countdown') {
      const countSec = Math.max(1, secs);
      if (countSec !== prevCountdownSecRef.current) {
        prevCountdownSecRef.current = countSec;
        sfx.countdown(false);
      }
    } else {
      if (prevPhaseRef.current === 'countdown' && view.phase === 'playing') {
        sfx.countdown(true);
      }
      prevCountdownSecRef.current = null;
    }
    prevPhaseRef.current = view.phase;
  }, [secs, view.phase]);

  useEffect(() => {
    const bumps = me?.bumps ?? 0;
    if (bumps > prevBumpsRef.current) {
      sfx.capture();
    }
    prevBumpsRef.current = bumps;

    const alive = Boolean(me?.alive);
    if (view.phase === 'playing' && prevAliveRef.current && !alive) {
      sfx.wrong();
    }
    prevAliveRef.current = alive;
  }, [me?.alive, me?.bumps, view.phase]);

  // Desktop keyboard listeners + throttled input loop (no idle 20Hz flood)
  useEffect(() => {
    if (isSpectator || view.phase === 'finished') return;

    const clearKeys = () => {
      keysRef.current.clear();
      joyVecRef.current = { x: 0, z: 0 };
      joyCenterRef.current = null;
      setJoyKnob({ x: 0, y: 0 });
      queuedJumpRef.current = false;
      queuedDashRef.current = false;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      const k = e.code;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(k)) {
        e.preventDefault();
      }
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(k)) {
        keysRef.current.add(k);
      } else if (k === 'Space') {
        if (!e.repeat && view.phase === 'playing') sfx.click();
        queuedJumpRef.current = true;
      } else if (k === 'ShiftLeft' || k === 'ShiftRight') {
        if (!e.repeat && view.phase === 'playing') sfx.dash();
        queuedDashRef.current = true;
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearKeys);

    const interval = window.setInterval(() => {
      if (view.phase !== 'playing') return;
      const keys = keysRef.current;
      let kx = 0;
      let kz = 0;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) kx -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) kx += 1;
      if (keys.has('KeyW') || keys.has('ArrowUp')) kz -= 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) kz += 1;

      const mx = Math.abs(joyVecRef.current.x) > 0.05 ? joyVecRef.current.x : kx;
      const mz = Math.abs(joyVecRef.current.z) > 0.05 ? joyVecRef.current.z : kz;
      const jump = queuedJumpRef.current;
      const dash = queuedDashRef.current;
      queuedJumpRef.current = false;
      queuedDashRef.current = false;

      const now = Date.now();
      const last = lastSentRef.current;
      const changed = Math.hypot(mx - last.moveX, mz - last.moveZ) > 0.02;
      const movingHeartbeat = (mx !== 0 || mz !== 0) && now - last.sentAt >= 250;
      if (!changed && !jump && !dash && !movingHeartbeat) return;

      lastSentRef.current = { moveX: mx, moveZ: mz, sentAt: now };
      onActionRef.current({ type: 'INPUT', moveX: mx, moveZ: mz, jump, dash });
    }, 50);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearKeys);
      window.clearInterval(interval);
    };
  }, [isSpectator, view.phase]);

  const stageLabel =
    view.stage === 'hex_drop'
      ? locale === 'en'
        ? 'Stage 1/2 · Hex Drop'
        : 'Ronde 1/2 · Hex Drop'
      : locale === 'en'
        ? 'Stage 2/2 · Bumper Ring'
        : 'Ronde 2/2 · Bumper Ring';

  if (view.phase === 'finished' && view.outcome) {
    return (
      <div className="av-blitz-stage">
        <div style={{ textAlign: 'center', padding: '8px 0' }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, color: 'var(--av-amber)', fontWeight: 700, marginBottom: 6 }}>
            <Trophy size={22} />
            <span>{locale === 'en' ? 'Knockout Arena Champion!' : 'Juara Knockout Arena!'}</span>
          </div>
          <h2 style={{ margin: 0, fontFamily: 'var(--av-font-display)', fontSize: '1.65rem' }}>
            {view.outcome.rankings[0]?.nickname}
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
                  {r.score} pts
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

  const handleJoyDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    joyCenterRef.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  };

  const handleJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!joyCenterRef.current) return;
    const dx = e.clientX - joyCenterRef.current.x;
    const dy = e.clientY - joyCenterRef.current.y;
    const maxR = 36;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(maxR, dist);
    const angle = Math.atan2(dy, dx);
    const kx = Math.cos(angle) * clamped;
    const ky = Math.sin(angle) * clamped;
    setJoyKnob({ x: kx, y: ky });
    joyVecRef.current = { x: kx / maxR, z: ky / maxR };
  };

  const handleJoyUp = () => {
    joyCenterRef.current = null;
    setJoyKnob({ x: 0, y: 0 });
    joyVecRef.current = { x: 0, z: 0 };
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* Top HUD */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, padding: '10px 14px', borderRadius: 14, background: '#0e1422', border: '1px solid var(--av-border-strong)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span className="av-mini-pill av-mini-pill-amber">{stageLabel}</span>
          <span className="av-mini-pill tabular" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <Users size={12} /> {aliveCount}/{view.players.length}
          </span>
        </div>
        <span className="av-mini-pill tabular" style={{ fontSize: '0.84rem' }}>{secs}s</span>
      </div>

      {/* 3D Viewport + Touch Overlay Controls */}
      <div style={{ position: 'relative', width: '100%', height: 400, borderRadius: 18, overflow: 'hidden', border: '2px solid rgba(255,255,255,0.14)', background: '#1d2444' }}>
        {webglSupported ? (
          <WebGLErrorBoundary fallback={<FallbackArena2D view={view} />}>
            <Canvas shadows dpr={[1, 1.5]} camera={{ fov: 50, position: [0, 11.5, 13.5] }}>
              <ArenaScene view={view} />
            </Canvas>
          </WebGLErrorBoundary>
        ) : (
          <FallbackArena2D view={view} />
        )}

        {view.phase === 'countdown' && (
          <div className="av-blitz-countdown tabular">{Math.max(1, secs)}</div>
        )}

        {view.phase === 'round_summary' && (
          <div style={{ position: 'absolute', inset: 0, background: 'rgba(10,14,23,0.8)', backdropFilter: 'blur(4px)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
            <div style={{ fontFamily: 'var(--av-font-display)', fontSize: '1.6rem', fontWeight: 800, color: 'var(--av-amber)' }}>
              {locale === 'en' ? `Round Winner: ${view.stageWinnerName}` : `Pemenang Ronde: ${view.stageWinnerName}`}
            </div>
            <span style={{ fontSize: '0.88rem', color: 'var(--av-text-muted)' }}>
              {locale === 'en' ? 'Next: Bumper Ring!' : 'Berikutnya: Bumper Ring!'}
            </span>
          </div>
        )}

        {/* Mobile Floating Virtual Joystick (Left) + Jump/Dash (Right) */}
        {!isSpectator && me?.alive && view.phase === 'playing' && (
          <>
            <div
              onPointerDown={handleJoyDown}
              onPointerMove={handleJoyMove}
              onPointerUp={handleJoyUp}
              onPointerCancel={handleJoyUp}
              style={{
                position: 'absolute',
                bottom: 16,
                left: 16,
                width: 96,
                height: 96,
                borderRadius: '50%',
                background: 'rgba(10, 14, 23, 0.56)',
                border: '2px solid rgba(255,255,255,0.28)',
                touchAction: 'none',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <div
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: '50%',
                  background: '#ff9f1c',
                  transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)`,
                  boxShadow: '0 4px 12px rgba(0,0,0,0.45)',
                  pointerEvents: 'none',
                }}
              />
            </div>

            <div style={{ position: 'absolute', bottom: 18, right: 16, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <ArcadeButton
                variant="cyan"
                size="sm"
                onPointerDown={() => {
                  sfx.click();
                  queuedJumpRef.current = true;
                }}
              >
                JUMP
              </ArcadeButton>
              <ArcadeButton
                variant="danger"
                size="sm"
                disabled={me.dashCooldownMs > 0}
                onPointerDown={() => {
                  sfx.dash();
                  queuedDashRef.current = true;
                }}
              >
                <Zap size={13} />
                {me.dashCooldownMs > 0 ? `${(me.dashCooldownMs / 1000).toFixed(1)}s` : 'DASH'}
              </ArcadeButton>
            </div>
          </>
        )}
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, fontSize: '0.78rem', color: 'var(--av-text-dim)' }}>
        <span>{locale === 'en' ? 'Controls: WASD / Arrows · Space Jump · Shift Dash (or Touch Joystick)' : 'Kontrol: WASD / Panah · Spasi Lompat · Shift Dash (atau Joystick HP)'}</span>
        {me && !me.alive && (
          <span style={{ color: 'var(--av-coral)', fontWeight: 700 }}>
            {locale === 'en' ? 'Eliminated — watching survivors!' : 'Tereliminasi — menonton sisa pemain!'}
          </span>
        )}
      </div>

      {/* Live Standings */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(145px, 1fr))', gap: 8 }}>
        {[...view.players]
          .sort((a, b) => Number(b.alive) - Number(a.alive) || b.score - a.score)
          .map((p) => (
            <div key={p.playerId} className="av-podium-row" style={{ padding: '7px 10px', opacity: p.alive ? 1 : 0.45 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                <span style={{ width: 10, height: 10, borderRadius: '50%', background: p.bodyColor, flexShrink: 0 }} />
                <span style={{ fontSize: '0.8rem', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {p.nickname}
                </span>
              </div>
              <span className="tabular" style={{ fontSize: '0.8rem', fontWeight: 800 }}>{p.score}</span>
            </div>
          ))}
      </div>
    </div>
  );
}
