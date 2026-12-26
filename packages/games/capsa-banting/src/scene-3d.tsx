'use client';

import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import {
  createCardBackTexture,
  makeTextLabelTexture,
  SeatedAvatar3D,
  TabletopCanvas,
  TabletopSurface,
} from '@arenaverse/tabletop-3d';
import {
  isRedSuit,
  SUIT_SYMBOLS,
  THREE_DIAMOND_ID,
  TWO_SPADE_ID,
  type ClassifiedCombo,
  type PlayingCard,
} from './cards';
import type { CapsaBantingPlayerView, CapsaPublicPlayer } from './core';

export interface CapsaBantingScene3DProps {
  view: CapsaBantingPlayerView;
  locale: 'id' | 'en';
  isSpectator?: boolean;
  onWebGLContextLost?: () => void;
}

const TABLE_WIDTH = 11.2;
const TABLE_DEPTH = 7.4;

const CARD_W = 1.12;
const CARD_H = 1.56;
const CARD_T = 0.032;

const cardFaceCache = new Map<string, THREE.CanvasTexture>();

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

/**
 * Generates a high-resolution, cached ivory playing-card CanvasTexture for 3D center cards.
 * Uses crisp typography, casino red/charcoal inks, and gold frame accents on 3♦ and 2♠.
 */
function getIvoryCardTexture(card: PlayingCard): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const cached = cardFaceCache.get(card.id);
  if (cached) return cached;

  const width = 512;
  const height = 716;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const red = isRedSuit(card.suit);
  const ink = red ? '#c81e1e' : '#111827';
  const suitChar = SUIT_SYMBOLS[card.suit];
  const isSpecial = card.id === THREE_DIAMOND_ID || card.id === TWO_SPADE_ID;

  ctx.clearRect(0, 0, width, height);

  // Outer ivory card surface with warm linen sheen
  roundRect(ctx, 8, 8, width - 16, height - 16, 40);
  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, '#fffef9');
  grad.addColorStop(0.55, '#faf5ea');
  grad.addColorStop(1, '#efe7d6');
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.strokeStyle = isSpecial ? '#d97706' : '#cfc6b3';
  ctx.lineWidth = isSpecial ? 10 : 7;
  ctx.stroke();

  // Inner subtle pinstripe frame
  roundRect(ctx, 28, 28, width - 56, height - 56, 26);
  ctx.strokeStyle = isSpecial ? 'rgba(217, 119, 6, 0.55)' : 'rgba(17, 24, 39, 0.09)';
  ctx.lineWidth = isSpecial ? 4 : 3;
  ctx.stroke();

  const font = 'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillStyle = ink;

  // Top-left rank & suit index
  const rankFontSize = card.rank === '10' ? 92 : 106;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.font = `900 ${rankFontSize}px ${font}`;
  ctx.fillText(card.rank, 92, 46);
  ctx.font = `800 76px ${font}`;
  ctx.fillText(suitChar, 92, 152);

  // Bottom-right rotated rank & suit index
  ctx.save();
  ctx.translate(width, height);
  ctx.rotate(Math.PI);
  ctx.font = `900 ${rankFontSize}px ${font}`;
  ctx.fillText(card.rank, 92, 46);
  ctx.font = `800 76px ${font}`;
  ctx.fillText(suitChar, 92, 152);
  ctx.restore();

  // Subtle decorative center crest for signature cards (3♦ / 2♠)
  if (isSpecial) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(width / 2, height / 2, 128, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(251, 191, 36, 0.14)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(217, 119, 6, 0.45)';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.restore();
  }

  // Bold center suit emblem
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `800 220px ${font}`;
  ctx.fillText(suitChar, width / 2, height / 2 + 6);

  // Tiny gold corner badge for 3♦ (start) or 2♠ (boss)
  if (isSpecial) {
    const label = card.id === THREE_DIAMOND_ID ? 'START' : 'HIGH';
    roundRect(ctx, width - 166, 46, 116, 40, 20);
    ctx.fillStyle = '#f59e0b';
    ctx.fill();
    ctx.fillStyle = '#111827';
    ctx.font = `900 22px ${font}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, width - 108, 67);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  cardFaceCache.set(card.id, texture);
  return texture;
}

function comboDisplayBadge(combo: ClassifiedCombo): string {
  if (combo.kind === 'five') {
    if (combo.fiveRank === 'straight-flush') return 'Straight Flush';
    if (combo.fiveRank === 'four-of-a-kind') return 'Four of a Kind';
    if (combo.fiveRank === 'full-house') return 'Full House';
    if (combo.fiveRank === 'flush') return 'Flush';
    return 'Straight';
  }
  if (combo.kind === 'triple') return 'Triple';
  if (combo.kind === 'pair') return 'Pair';
  return 'Single';
}

interface SeatTransform {
  id: 'west' | 'north' | 'east' | 'south';
  position: [number, number, number];
  rotationY: number;
  scale: number;
}

const SEAT_TRANSFORMS: Record<SeatTransform['id'], SeatTransform> = {
  west: { id: 'west', position: [-4.15, 0, -0.1], rotationY: Math.PI / 2, scale: 0.94 },
  north: { id: 'north', position: [0, 0, -2.48], rotationY: 0, scale: 0.96 },
  east: { id: 'east', position: [4.15, 0, -0.1], rotationY: -Math.PI / 2, scale: 0.94 },
  south: { id: 'south', position: [0, 0, 2.52], rotationY: Math.PI, scale: 0.84 },
};

function assignSeats(
  players: CapsaPublicPlayer[],
  myPlayerId: string | null,
): Array<{ player: CapsaPublicPlayer; seat: SeatTransform; isSelf: boolean }> {
  const ordered = [...players].sort((a, b) => a.seatIndex - b.seatIndex);
  if (ordered.length === 0) return [];

  if (!myPlayerId) {
    // Spectator: show all players around the table
    const ids: SeatTransform['id'][] =
      ordered.length === 2
        ? ['north', 'south']
        : ordered.length === 3
          ? ['west', 'north', 'east']
          : ['west', 'north', 'east', 'south'];
    return ordered.slice(0, ids.length).map((player, idx) => ({
      player,
      seat: SEAT_TRANSFORMS[ids[idx]],
      isSelf: false,
    }));
  }

  const selfIdx = ordered.findIndex((p) => p.playerId === myPlayerId);
  const rotated =
    selfIdx >= 0
      ? [...ordered.slice(selfIdx + 1), ...ordered.slice(0, selfIdx)]
      : ordered.filter((p) => p.playerId !== myPlayerId);

  const ids: SeatTransform['id'][] =
    rotated.length === 1
      ? ['north']
      : rotated.length === 2
        ? ['west', 'east']
        : ['west', 'north', 'east'];

  return rotated.slice(0, ids.length).map((player, idx) => ({
    player,
    seat: SEAT_TRANSFORMS[ids[idx]],
    isSelf: false,
  }));
}

/**
 * Animated pulsing amber warning ring + soft card-rack glow for opponents down to <= 2 cards.
 */
function LowCardWarningGlow({
  position,
  rotationY,
  scale = 1,
}: {
  position: [number, number, number];
  rotationY: number;
  scale?: number;
}) {
  const haloRef = useRef<THREE.Mesh | null>(null);
  const haloMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const rackGlowMatRef = useRef<THREE.MeshBasicMaterial | null>(null);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    const pulse = 0.5 + 0.5 * Math.sin(t * 5.2);
    if (haloRef.current) {
      const s = 1 + pulse * 0.14;
      haloRef.current.scale.set(s, s, 1);
    }
    if (haloMatRef.current) {
      haloMatRef.current.opacity = 0.38 + pulse * 0.48;
    }
    if (rackGlowMatRef.current) {
      rackGlowMatRef.current.opacity = 0.22 + pulse * 0.28;
    }
  });

  return (
    <group position={position} rotation={[0, rotationY, 0]} scale={scale}>
      {/* Wide amber warning halo around seat pedestal */}
      <mesh ref={haloRef} position={[0, 0.025, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.88, 1.06, 40]} />
        <meshBasicMaterial
          ref={haloMatRef}
          color="#f59e0b"
          transparent
          opacity={0.72}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>

      {/* Warm amber underglow beneath opponent's remaining 1-2 fanned card backs */}
      <mesh position={[0, 0.03, 0.78]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.62, 24]} />
        <meshBasicMaterial
          ref={rackGlowMatRef}
          color="#fbbf24"
          transparent
          opacity={0.35}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}

/**
 * Single 3D ivory playing card lying slightly lifted on the emerald felt.
 * Adds a pulsing golden glow rim on the signature Big Two cards (3♦ and 2♠).
 */
function TrickCard3D({
  card,
  cardBackTex,
  x,
  y,
  z,
  yaw,
  pitch,
}: {
  card: PlayingCard;
  cardBackTex: THREE.CanvasTexture | null;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
}) {
  const isSpecial = card.id === THREE_DIAMOND_ID || card.id === TWO_SPADE_ID;
  const faceTex = useMemo(() => getIvoryCardTexture(card), [card]);
  const glowMatRef = useRef<THREE.MeshStandardMaterial | null>(null);

  useFrame(({ clock }) => {
    if (isSpecial && glowMatRef.current) {
      const pulse = 0.5 + 0.5 * Math.sin(clock.getElapsedTime() * 4.0);
      glowMatRef.current.emissiveIntensity = 0.55 + pulse * 0.75;
    }
  });

  const edgeColor = isSpecial ? '#f59e0b' : '#e5decb';

  return (
    <group position={[x, y, z]} rotation={[0, yaw, 0]}>
      <group rotation={[-Math.PI / 2 + pitch, 0, 0]}>
        {/* Gold glow backing plate for 3♦ and 2♠ */}
        {isSpecial && (
          <mesh position={[0, 0, -0.012]}>
            <boxGeometry args={[CARD_W + 0.1, CARD_H + 0.1, 0.018]} />
            <meshStandardMaterial
              ref={glowMatRef}
              color="#fbbf24"
              emissive="#f59e0b"
              emissiveIntensity={0.9}
              roughness={0.28}
              metalness={0.7}
            />
          </mesh>
        )}

        {/* Solid 3D ivory card slab: +Z (index 4) is crisp face, -Z (index 5) is back */}
        <mesh castShadow receiveShadow>
          <boxGeometry args={[CARD_W, CARD_H, CARD_T]} />
          <meshStandardMaterial attach="material-0" color={edgeColor} roughness={0.55} />
          <meshStandardMaterial attach="material-1" color={edgeColor} roughness={0.55} />
          <meshStandardMaterial attach="material-2" color={edgeColor} roughness={0.55} />
          <meshStandardMaterial attach="material-3" color={edgeColor} roughness={0.55} />
          <meshStandardMaterial
            attach="material-4"
            map={faceTex ?? undefined}
            color={faceTex ? '#ffffff' : '#fffdf8'}
            roughness={0.34}
            metalness={0.04}
          />
          <meshStandardMaterial
            attach="material-5"
            map={cardBackTex ?? undefined}
            color={cardBackTex ? '#ffffff' : '#1e3a8a'}
            roughness={0.44}
            metalness={0.08}
          />
        </mesh>
      </group>
    </group>
  );
}

/**
 * Fanned center trick cards with subtle drop-in motion when a new combo lands
 * and a compact floating `<Html>` combo badge right above the trick.
 */
function CenterTrick3D({
  combo,
  ownerNickname,
  trickKey,
  locale,
}: {
  combo: ClassifiedCombo;
  ownerNickname: string;
  trickKey: string;
  locale: 'id' | 'en';
}) {
  const animRef = useRef<THREE.Group | null>(null);
  const progressRef = useRef(0);
  const prevKeyRef = useRef(trickKey);

  if (prevKeyRef.current !== trickKey) {
    prevKeyRef.current = trickKey;
    progressRef.current = 0;
  }

  const cardBackTex = useMemo(() => createCardBackTexture('#1e3a8a', '#fbbf24'), []);

  useFrame((_, delta) => {
    if (!animRef.current) return;
    if (progressRef.current < 1) {
      progressRef.current = Math.min(1, progressRef.current + Math.min(delta, 0.05) * 4.8);
      const t = progressRef.current;
      // Smooth cubic ease-out settle from slightly above the felt
      const ease = 1 - Math.pow(1 - t, 3);
      animRef.current.position.y = (1 - ease) * 0.42;
      const s = 0.88 + ease * 0.12;
      animRef.current.scale.set(s, s, s);
    }
  });

  const count = combo.cards.length;
  const isBomb = combo.fiveRank === 'four-of-a-kind' || combo.fiveRank === 'straight-flush';
  const isFive = combo.kind === 'five';

  const spacing = count >= 5 ? 0.82 : count === 3 ? 0.94 : count === 2 ? 1.02 : 0;
  const totalSpread = spacing * Math.max(0, count - 1);
  const maxYaw = count >= 5 ? 0.22 : count === 3 ? 0.14 : count === 2 ? 0.09 : 0;

  return (
    <group position={[0, 0, 0.35]}>
      {/* Animated card fan (never bind JSX position/scale to animRef) */}
      <group ref={animRef}>
        {combo.cards.map((card, idx) => {
          const norm = count === 1 ? 0 : idx / (count - 1) - 0.5;
          const x = norm * totalSpread;
          const z = norm * norm * 0.36;
          const y = 0.055 + idx * 0.022;
          const yaw = -norm * maxYaw;
          return (
            <TrickCard3D
              key={card.id}
              card={card}
              cardBackTex={cardBackTex}
              x={x}
              y={y}
              z={z}
              yaw={yaw}
              pitch={0.14}
            />
          );
        })}
      </group>

      {/* Compact floating combo badge & last player nickname */}
      <Html
        center
        distanceFactor={14}
        position={[0, 1.18, -0.15]}
        zIndexRange={[10, 0]}
        style={{ pointerEvents: 'none' }}
      >
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 3,
            pointerEvents: 'none',
            userSelect: 'none',
            fontFamily: 'ui-sans-serif, system-ui, -apple-system, sans-serif',
          }}
        >
          <span
            style={{
              padding: '3px 10px',
              borderRadius: 999,
              fontSize: 11,
              fontWeight: 900,
              letterSpacing: '0.05em',
              textTransform: 'uppercase',
              whiteSpace: 'nowrap',
              background: isBomb
                ? 'rgba(225, 29, 72, 0.92)'
                : isFive
                  ? 'rgba(245, 158, 11, 0.95)'
                  : 'rgba(11, 16, 32, 0.88)',
              color: isFive && !isBomb ? '#0b1020' : '#fef3c7',
              border: isBomb
                ? '1px solid rgba(254, 205, 211, 0.7)'
                : isFive
                  ? '1px solid rgba(254, 243, 199, 0.8)'
                  : '1px solid rgba(251, 191, 36, 0.55)',
              boxShadow: isBomb
                ? '0 0 16px rgba(244, 63, 94, 0.55), 0 4px 12px rgba(0,0,0,0.5)'
                : '0 4px 14px rgba(0,0,0,0.5)',
            }}
          >
            {comboDisplayBadge(combo)}
          </span>
          <span
            style={{
              fontSize: 10,
              fontWeight: 700,
              color: '#d1fae5',
              background: 'rgba(6, 32, 21, 0.82)',
              padding: '2px 8px',
              borderRadius: 999,
              border: '1px solid rgba(167, 243, 208, 0.25)',
              whiteSpace: 'nowrap',
            }}
          >
            {locale === 'en' ? `by ${ownerNickname}` : `oleh ${ownerNickname}`}
          </span>
        </div>
      </Html>
    </group>
  );
}

/**
 * Decorative brass-rimmed casino chip stacks placed neatly in the outer front corners.
 */
function DecorativeChipStack({
  position,
  color,
  count,
}: {
  position: [number, number, number];
  color: string;
  count: number;
}) {
  return (
    <group position={position}>
      {Array.from({ length: count }).map((_, i) => (
        <group key={i} position={[0, 0.025 + i * 0.048, 0]}>
          <mesh castShadow receiveShadow>
            <cylinderGeometry args={[0.24, 0.24, 0.044, 20]} />
            <meshStandardMaterial color={color} roughness={0.34} metalness={0.18} />
          </mesh>
          <mesh position={[0, 0.002, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.175, 0.012, 6, 20]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.45} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/**
 * Printed emerald felt center medallion using `makeTextLabelTexture` for crisp signage.
 */
function CenterFeltMedallion({
  hasTrick,
  mustPlayThreeDiamond,
  locale,
}: {
  hasTrick: boolean;
  mustPlayThreeDiamond: boolean;
  locale: 'id' | 'en';
}) {
  const medallionTex = useMemo(() => {
    if (hasTrick) {
      return makeTextLabelTexture({
        text: 'CAPSA BANTING',
        subtext: 'BIG TWO • POKER',
        width: 512,
        height: 180,
        background: 'rgba(8, 48, 30, 0.72)',
        textColor: 'rgba(253, 230, 138, 0.72)',
        subtextColor: 'rgba(167, 243, 208, 0.56)',
        borderColor: 'rgba(212, 175, 55, 0.36)',
        borderWidth: 5,
        borderRadius: 90,
        fontSize: 40,
        subtextFontSize: 22,
      });
    }
    return makeTextLabelTexture({
      text: mustPlayThreeDiamond
        ? locale === 'en'
          ? 'OPENING: 3♦ REQUIRED'
          : 'PEMBUKA: WAJIB 3♦'
        : locale === 'en'
          ? 'FREE LEAD'
          : 'JALAN BEBAS',
      subtext: mustPlayThreeDiamond
        ? locale === 'en'
          ? 'Play any valid combo with 3♦'
          : 'Sertakan 3♦ di kombinasi awal'
        : locale === 'en'
          ? 'Play any valid combo!'
          : 'Mainkan kombinasi apa saja!',
      width: 640,
      height: 220,
      background: mustPlayThreeDiamond ? 'rgba(120, 53, 15, 0.58)' : 'rgba(6, 55, 34, 0.74)',
      textColor: mustPlayThreeDiamond ? '#fde68a' : '#d1fae5',
      subtextColor: mustPlayThreeDiamond ? '#fef3c7' : '#a7f3d0',
      borderColor: mustPlayThreeDiamond ? 'rgba(251, 191, 36, 0.78)' : 'rgba(212, 175, 55, 0.5)',
      borderWidth: 6,
      borderRadius: 110,
      fontSize: 42,
      subtextFontSize: 24,
    });
  }, [hasTrick, mustPlayThreeDiamond, locale]);

  return (
    <group position={[0, 0.005, hasTrick ? -1.16 : 0.25]}>
      {/* Subtle gold casino center oval ring */}
      <mesh position={[0, 0, hasTrick ? 1.48 : 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[1.38, 0.9, 1]}>
        <ringGeometry args={[2.02, 2.09, 64]} />
        <meshStandardMaterial
          color="#d4af37"
          transparent
          opacity={0.34}
          roughness={0.38}
          metalness={0.62}
        />
      </mesh>

      {medallionTex && (
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[hasTrick ? 2.4 : 3.9, hasTrick ? 0.78 : 1.34]} />
          <meshStandardMaterial
            map={medallionTex}
            transparent
            roughness={0.82}
            metalness={0.05}
            depthWrite={false}
          />
        </mesh>
      )}
    </group>
  );
}

/**
 * Interactive 3D Big Two Emerald Card Tabletop scene.
 */
export function CapsaBantingScene3D({
  view,
  locale,
  isSpectator = false,
  onWebGLContextLost,
}: CapsaBantingScene3DProps): React.ReactElement {
  const assignedSeats = useMemo(
    () => assignSeats(view.players, isSpectator ? null : view.myPlayerId),
    [view.players, isSpectator, view.myPlayerId],
  );

  const currentTrick = view.currentTrick;
  const trickKey = currentTrick
    ? `${view.trickCount}:${currentTrick.ownerId}:${currentTrick.combo.cards.map((c) => c.id).join(',')}`
    : `empty:${view.trickCount}`;

  return (
    <TabletopCanvas
      cameraPosition={[0, 8.8, 11.4]}
      cameraFov={42}
      target={[0, 0.08, -0.3]}
      backgroundColor="#071310"
      fogNear={20}
      fogFar={48}
      minPolarAngle={0.28}
      maxPolarAngle={Math.PI * 0.43}
      minDistance={6.5}
      maxDistance={21}
      height="100%"
      minHeight={270}
      onWebGLContextLost={onWebGLContextLost}
    >
      <TabletopSurface
        width={TABLE_WIDTH}
        depth={TABLE_DEPTH}
        feltColor="#0f5132"
        feltBorderColor="#093420"
        rimColor="#5c3a21"
        brassColor="#d4af37"
        thickness={0.44}
        railWidth={0.54}
        railHeight={0.21}
        y={0}
      >
        {/* Center felt medallion & gold oval pinstripe */}
        <CenterFeltMedallion
          hasTrick={Boolean(currentTrick)}
          mustPlayThreeDiamond={view.mustPlayThreeDiamond}
          locale={locale}
        />

        {/* Decorative casino chip stacks near front rail corners */}
        <DecorativeChipStack position={[-4.55, 0, 2.55]} color="#b91c1c" count={4} />
        <DecorativeChipStack position={[-3.95, 0, 2.75]} color="#fbbf24" count={3} />
        <DecorativeChipStack position={[4.55, 0, 2.55]} color="#1d4ed8" count={4} />
        <DecorativeChipStack position={[3.95, 0, 2.75]} color="#f8fafc" count={2} />

        {/* Seated 3D opponents at West, North, East (and South in spectator mode) */}
        {assignedSeats.map(({ player, seat }) => {
          const isTurn = player.playerId === view.currentTurnPlayerId;
          const lowCardsAlert = player.handCount > 0 && player.handCount <= 2;

          return (
            <React.Fragment key={player.playerId}>
              {lowCardsAlert && (
                <LowCardWarningGlow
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
                cardCount={player.handCount}
                cardBackColor={lowCardsAlert ? '#b45309' : '#1e3a8a'}
                accentColor={lowCardsAlert ? '#f59e0b' : isTurn ? '#fbbf24' : undefined}
                statusPill={player.hasPassed ? 'PASS' : undefined}
                badge={lowCardsAlert ? `! ${player.handCount}` : `🂠 ${player.handCount}`}
                nameplateY={2.05}
              />
            </React.Fragment>
          );
        })}

        {/* Active 3D center trick combo cards */}
        {currentTrick && (
          <CenterTrick3D
            combo={currentTrick.combo}
            ownerNickname={currentTrick.ownerNickname}
            trickKey={trickKey}
            locale={locale}
          />
        )}
      </TabletopSurface>
    </TabletopCanvas>
  );
}
