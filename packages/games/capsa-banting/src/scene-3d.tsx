'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import {
  createCardBackTexture,
  DiegeticButton3D,
  DiegeticPlaque3D,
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
  type SortMode,
} from './cards';
import type { CapsaBantingPlayerView, CapsaPublicPlayer } from './core';

export interface CapsaBantingScene3DProps {
  view: CapsaBantingPlayerView;
  locale: 'id' | 'en';
  isSpectator?: boolean;
  recenterKey?: number;
  sortedHand?: PlayingCard[];
  selectedIds?: readonly string[];
  sortMode?: SortMode;
  canPlay?: boolean;
  canPass?: boolean;
  isMyTurn?: boolean;
  validationMessage?: string;
  validationSubtext?: string;
  validationTone?: 'neutral' | 'valid' | 'warn' | 'error';
  onToggleCard?: (cardId: string) => void;
  onPlay?: () => void;
  onPass?: () => void;
  onHint?: () => void;
  onSortToggle?: () => void;
  onClear?: () => void;
  onWebGLContextLost?: () => void;
}

const TABLE_WIDTH = 11.2;
const TABLE_DEPTH = 7.4;

const TRICK_CARD_W = 0.96;
const TRICK_CARD_H = 1.32;
const TRICK_CARD_T = 0.032;

const HAND_CARD_W = 0.54;
const HAND_CARD_H = 0.76;
const HAND_CARD_T = 0.022;

const HAND_SINGLE_W = 0.62;
const HAND_SINGLE_H = 0.86;

const HAND_TILT_X = -0.68; // ~51° angled upward from flat table straight toward player eyes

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
 * Generates a high-resolution, cached ivory playing-card CanvasTexture.
 * - Red suits (♦, ♥): crisp casino crimson `#c81e1e`
 * - Black suits (♣, ♠): rich espresso-charcoal `#1c1411`
 * - `hand` variant uses extra-large top-left rank + suit indices so all 13–17 cards
 *   stay 100% legible even when staggered/overlapped in a two-tier fan.
 */
function getIvoryCardTexture(
  card: PlayingCard,
  variant: 'trick' | 'hand' = 'trick',
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const cacheKey = `${variant}:${card.id}`;
  const cached = cardFaceCache.get(cacheKey);
  if (cached) return cached;

  const width = 512;
  const height = 716;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const red = isRedSuit(card.suit);
  const ink = red ? '#c81e1e' : '#1c1411';
  const suitChar = SUIT_SYMBOLS[card.suit];
  const isSpecial = card.id === THREE_DIAMOND_ID || card.id === TWO_SPADE_ID;
  const isHand = variant === 'hand';

  ctx.clearRect(0, 0, width, height);

  // Outer warm ivory linen body
  roundRect(ctx, 8, 8, width - 16, height - 16, 40);
  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, '#fffef9');
  grad.addColorStop(0.58, '#faf4e6');
  grad.addColorStop(1, '#ede3ce');
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.strokeStyle = isSpecial ? '#d97706' : '#c9bfa8';
  ctx.lineWidth = isSpecial ? 11 : 8;
  ctx.stroke();

  // Inner pinstripe frame
  roundRect(ctx, 26, 26, width - 52, height - 52, 26);
  ctx.strokeStyle = isSpecial ? 'rgba(217, 119, 6, 0.55)' : 'rgba(28, 20, 17, 0.1)';
  ctx.lineWidth = isSpecial ? 4 : 3;
  ctx.stroke();

  const font = 'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillStyle = ink;

  // Top-left index (oversized for instant legibility across 17-card fans)
  const rankFontSize = isHand
    ? card.rank === '10'
      ? 148
      : 172
    : card.rank === '10'
      ? 96
      : 112;
  const suitFontSize = isHand ? 124 : 80;
  const indexX = isHand ? 128 : 94;
  const rankY = isHand ? 34 : 46;
  const suitY = isHand ? (card.rank === '10' ? 186 : 196) : 154;

  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.font = `900 ${rankFontSize}px ${font}`;
  ctx.fillText(card.rank, indexX, rankY);
  ctx.font = `800 ${suitFontSize}px ${font}`;
  ctx.fillText(suitChar, indexX, suitY);

  // Subtle decorative crest for signature Big Two cards (3♦ and 2♠)
  if (isSpecial) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(width / 2, isHand ? height * 0.62 : height / 2, isHand ? 112 : 128, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(251, 191, 36, 0.16)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(217, 119, 6, 0.5)';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.restore();
  }

  // Bottom-right rotated index (trick cards only, keeping hand face ultra-clean)
  if (!isHand) {
    ctx.save();
    ctx.translate(width, height);
    ctx.rotate(Math.PI);
    ctx.font = `900 ${rankFontSize}px ${font}`;
    ctx.fillText(card.rank, 94, 46);
    ctx.font = `800 ${suitFontSize}px ${font}`;
    ctx.fillText(suitChar, 94, 154);
    ctx.restore();
  }

  // Bold center/lower suit emblem
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `800 ${isHand ? 236 : 220}px ${font}`;
  ctx.fillText(suitChar, isHand ? width * 0.54 : width / 2, isHand ? height * 0.65 : height / 2 + 6);

  // Gold signature badge for 3♦ (start) or 2♠ (high)
  if (isSpecial) {
    const label = card.id === THREE_DIAMOND_ID ? '3♦' : '2♠';
    const badgeW = isHand ? 104 : 116;
    const badgeH = isHand ? 48 : 40;
    const badgeX = width - badgeW - 38;
    const badgeY = 44;
    roundRect(ctx, badgeX, badgeY, badgeW, badgeH, badgeH / 2);
    ctx.fillStyle = '#f59e0b';
    ctx.fill();
    ctx.fillStyle = '#1b1108';
    ctx.font = `900 ${isHand ? 28 : 22}px ${font}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      isHand ? (card.id === THREE_DIAMOND_ID ? 'START' : 'BOSS') : label,
      badgeX + badgeW / 2,
      badgeY + badgeH / 2 + 1,
    );
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  cardFaceCache.set(cacheKey, texture);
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
  west: { id: 'west', position: [-3.95, 0, -0.78], rotationY: Math.PI / 2 - 0.14, scale: 0.88 },
  north: { id: 'north', position: [0, 0, -2.72], rotationY: 0, scale: 0.88 },
  east: { id: 'east', position: [3.95, 0, -0.78], rotationY: -Math.PI / 2 + 0.14, scale: 0.88 },
  south: { id: 'south', position: [0, 0, 2.52], rotationY: Math.PI, scale: 0.82 },
};

function assignSeats(
  players: CapsaPublicPlayer[],
  myPlayerId: string | null,
): Array<{ player: CapsaPublicPlayer; seat: SeatTransform; isSelf: boolean }> {
  const ordered = [...players].sort((a, b) => a.seatIndex - b.seatIndex);
  if (ordered.length === 0) return [];

  if (!myPlayerId) {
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
      haloMatRef.current.opacity = 0.42 + pulse * 0.48;
    }
    if (rackGlowMatRef.current) {
      rackGlowMatRef.current.opacity = 0.24 + pulse * 0.28;
    }
  });

  return (
    <group position={position} rotation={[0, rotationY, 0]} scale={scale}>
      <mesh ref={haloRef} position={[0, 0.025, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.88, 1.08, 40]} />
        <meshBasicMaterial
          ref={haloMatRef}
          color="#f59e0b"
          transparent
          opacity={0.74}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>

      <mesh position={[0, 0.03, 0.78]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.64, 24]} />
        <meshBasicMaterial
          ref={rackGlowMatRef}
          color="#fbbf24"
          transparent
          opacity={0.38}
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
  const faceTex = useMemo(() => getIvoryCardTexture(card, 'trick'), [card]);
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
        {isSpecial && (
          <mesh position={[0, 0, -0.012]}>
            <boxGeometry args={[TRICK_CARD_W + 0.09, TRICK_CARD_H + 0.09, 0.018]} />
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

        <mesh castShadow receiveShadow>
          <boxGeometry args={[TRICK_CARD_W, TRICK_CARD_H, TRICK_CARD_T]} />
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
 * Fanned center trick cards with smooth drop-in motion and a real physical
 * 3D Brass Combo Plaque (`DiegeticPlaque3D`) resting directly on the felt in front of them.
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
      const ease = 1 - Math.pow(1 - t, 3);
      animRef.current.position.y = (1 - ease) * 0.42;
      const s = 0.88 + ease * 0.12;
      animRef.current.scale.set(s, s, s);
    }
  });

  const count = combo.cards.length;
  const isBomb = combo.fiveRank === 'four-of-a-kind' || combo.fiveRank === 'straight-flush';
  const isFive = combo.kind === 'five';

  const spacing = count >= 5 ? 0.72 : count === 3 ? 0.82 : count === 2 ? 0.90 : 0;
  const totalSpread = spacing * Math.max(0, count - 1);
  const maxYaw = count >= 5 ? 0.22 : count === 3 ? 0.14 : count === 2 ? 0.09 : 0;

  return (
    <group position={[0, 0, -0.78]}>
      {/* Animated card fan (never bind JSX position/scale to animRef) */}
      <group ref={animRef}>
        {combo.cards.map((card, idx) => {
          const norm = count === 1 ? 0 : idx / (count - 1) - 0.5;
          const x = norm * totalSpread;
          const z = norm * norm * 0.28;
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

      {/* Physical 3D Brass Combo Plaque resting directly on the felt in front of the trick */}
      <DiegeticPlaque3D
        position={[0, 0.01, 0.92]}
        width={2.16}
        height={0.44}
        title={comboDisplayBadge(combo).toUpperCase()}
        subtitle={locale === 'en' ? `by ${ownerNickname}` : `oleh ${ownerNickname}`}
        statusPill={isBomb ? 'BOMB' : isFive ? '5-CARD' : undefined}
        accentColor={isBomb ? '#f43f5e' : isFive ? '#fbbf24' : '#34d399'}
        active={isFive || isBomb}
        tiltX={-0.68}
      />
    </group>
  );
}

/**
 * Interactive single 3D ivory playing card inside the player's first-person hand.
 * Uses an inner `liftRef` mutated exclusively inside `useFrame` for smooth hover/selection lift.
 */
function HandCard3D({
  card,
  cardBackTex,
  width,
  height,
  position,
  rotation,
  selected,
  openingHalo,
  interactive,
  onToggle,
}: {
  card: PlayingCard;
  cardBackTex: THREE.CanvasTexture | null;
  width: number;
  height: number;
  position: [number, number, number];
  rotation: [number, number, number];
  selected: boolean;
  openingHalo: boolean;
  interactive: boolean;
  onToggle?: (cardId: string) => void;
}) {
  const [hovered, setHovered] = useState(false);
  const hoveredRef = useRef(false);
  const selectedRef = useRef(selected);
  const liftRef = useRef<THREE.Group | null>(null);
  const haloMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const liftYRef = useRef(0);
  const liftZRef = useRef(0);

  const faceTex = useMemo(() => getIvoryCardTexture(card, 'hand'), [card]);

  useEffect(() => {
    selectedRef.current = selected;
  }, [selected]);

  useEffect(() => {
    hoveredRef.current = hovered;
    if (hovered && interactive && typeof document !== 'undefined') {
      document.body.style.cursor = 'pointer';
    }
    return () => {
      if (hovered && typeof document !== 'undefined') {
        document.body.style.cursor = 'auto';
      }
    };
  }, [hovered, interactive]);

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.05);
    const goalY = selectedRef.current ? 0.17 : hoveredRef.current && interactive ? 0.07 : 0;
    const goalZ = selectedRef.current ? 0.11 : hoveredRef.current && interactive ? 0.04 : 0;
    const alpha = 1 - Math.exp(-16 * dt);

    liftYRef.current += (goalY - liftYRef.current) * alpha;
    liftZRef.current += (goalZ - liftZRef.current) * alpha;

    if (liftRef.current) {
      liftRef.current.position.y = liftYRef.current;
      liftRef.current.position.z = liftZRef.current;
    }

    if (haloMatRef.current) {
      const pulse = 0.5 + 0.5 * Math.sin(clock.getElapsedTime() * 4.6);
      if (selectedRef.current) {
        haloMatRef.current.emissiveIntensity = 0.95 + pulse * 0.45;
      } else if (openingHalo) {
        haloMatRef.current.emissiveIntensity = 0.72 + pulse * 0.95;
      } else {
        haloMatRef.current.emissiveIntensity = 0.25;
      }
    }
  });

  const handlePointerOver = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    if (interactive) setHovered(true);
  };

  const handlePointerOut = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    setHovered(false);
  };

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (interactive) onToggle?.(card.id);
  };

  const showRim = selected || openingHalo || (hovered && interactive);
  const rimColor = selected ? '#34d399' : openingHalo ? '#fbbf24' : '#f0cf79';
  const edgeColor = selected ? '#d4af37' : openingHalo ? '#f59e0b' : '#dfd5c0';

  return (
    <group position={position} rotation={rotation}>
      {/* Animated inner group — NEVER bind JSX position/scale/rotation on liftRef */}
      <group
        ref={liftRef}
        onPointerOver={handlePointerOver}
        onPointerOut={handlePointerOut}
        onClick={handleClick}
      >
        {/* Emerald/gold selection rim or pulsing golden brass opening halo */}
        {showRim && (
          <mesh position={[0, 0, -HAND_CARD_T * 0.55]}>
            <boxGeometry
              args={[
                width + (selected || openingHalo ? 0.068 : 0.042),
                height + (selected || openingHalo ? 0.068 : 0.042),
                0.012,
              ]}
            />
            <meshStandardMaterial
              ref={haloMatRef}
              color={rimColor}
              emissive={rimColor}
              emissiveIntensity={selected ? 1.1 : openingHalo ? 1.0 : 0.35}
              roughness={0.28}
              metalness={0.62}
            />
          </mesh>
        )}

        {/* Solid 3D ivory card slab */}
        <mesh castShadow receiveShadow>
          <boxGeometry args={[width, height, HAND_CARD_T]} />
          <meshStandardMaterial attach="material-0" color={edgeColor} roughness={0.5} />
          <meshStandardMaterial attach="material-1" color={edgeColor} roughness={0.5} />
          <meshStandardMaterial attach="material-2" color={edgeColor} roughness={0.5} />
          <meshStandardMaterial attach="material-3" color={edgeColor} roughness={0.5} />
          <meshStandardMaterial
            attach="material-4"
            map={faceTex ?? undefined}
            color={faceTex ? '#ffffff' : '#fffdf8'}
            roughness={0.32}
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
 * First-person fanned 3D hand of 13–17 crisp ivory playing cards angled toward the player's eyes.
 * Uses a smart 2-tier staggered amphitheater fan when > 9 cards so every single rank & suit
 * is simultaneously readable and easy to click; switches to a single curved arc for <= 9 cards.
 */
function FirstPersonCapsaHand3D({
  cards,
  selectedSet,
  mustPlayThreeDiamond,
  isMyTurn,
  onToggleCard,
}: {
  cards: PlayingCard[];
  selectedSet: Set<string>;
  mustPlayThreeDiamond: boolean;
  isMyTurn: boolean;
  onToggleCard?: (cardId: string) => void;
}) {
  const cardBackTex = useMemo(() => createCardBackTexture('#1e3a8a', '#fbbf24'), []);

  if (cards.length === 0) return null;

  const interactive = Boolean(onToggleCard);
  const useTwoTiers = cards.length > 9;

  if (!useTwoTiers) {
    const count = cards.length;
    const step = count >= 8 ? 0.50 : count >= 6 ? 0.56 : 0.64;
    const totalSpread = step * Math.max(0, count - 1);

    return (
      <group name="first-person-capsa-hand-single">
        {cards.map((card, idx) => {
          const norm = count === 1 ? 0 : idx / (count - 1) - 0.5;
          const x = norm * totalSpread;
          const y = 1.04 - norm * norm * 0.1;
          const z = 3.06 - norm * norm * 0.24 + idx * 0.008;
          const yaw = -norm * Math.min(0.24, count * 0.028);
          const roll = -norm * Math.min(0.14, count * 0.018);
          return (
            <HandCard3D
              key={card.id}
              card={card}
              cardBackTex={cardBackTex}
              width={HAND_SINGLE_W}
              height={HAND_SINGLE_H}
              position={[x, y, z]}
              rotation={[HAND_TILT_X, yaw, roll]}
              selected={selectedSet.has(card.id)}
              openingHalo={isMyTurn && mustPlayThreeDiamond && card.id === THREE_DIAMOND_ID}
              interactive={interactive}
              onToggle={onToggleCard}
            />
          );
        })}
      </group>
    );
  }

  // Smart 2-tier staggered fan: lower-half cards on front tier, upper-half cards slightly behind & higher
  const frontCount = Math.ceil(cards.length / 2);
  const frontCards = cards.slice(0, frontCount);
  const backCards = cards.slice(frontCount);

  const frontStep = frontCount >= 9 ? 0.49 : frontCount >= 8 ? 0.52 : 0.56;
  const backStep = backCards.length >= 8 ? 0.52 : backCards.length >= 7 ? 0.55 : 0.58;

  const frontSpread = frontStep * Math.max(0, frontCards.length - 1);
  const backSpread = backStep * Math.max(0, backCards.length - 1);

  return (
    <group name="first-person-capsa-hand-two-tier">
      {/* Upper-half cards on back elevated tier */}
      {backCards.map((card, idx) => {
        const count = backCards.length;
        const norm = count === 1 ? 0 : idx / (count - 1) - 0.5;
        const x = norm * backSpread;
        const y = 1.24 - norm * norm * 0.08;
        const z = 2.86 - norm * norm * 0.18 + idx * 0.008;
        const yaw = -norm * 0.18;
        const roll = -norm * 0.1;
        return (
          <HandCard3D
            key={card.id}
            card={card}
            cardBackTex={cardBackTex}
            width={HAND_CARD_W}
            height={HAND_CARD_H}
            position={[x, y, z]}
            rotation={[HAND_TILT_X, yaw, roll]}
            selected={selectedSet.has(card.id)}
            openingHalo={isMyTurn && mustPlayThreeDiamond && card.id === THREE_DIAMOND_ID}
            interactive={interactive}
            onToggle={onToggleCard}
          />
        );
      })}

      {/* Lower-half cards on front tier */}
      {frontCards.map((card, idx) => {
        const count = frontCards.length;
        const norm = count === 1 ? 0 : idx / (count - 1) - 0.5;
        const x = norm * frontSpread;
        const y = 0.94 - norm * norm * 0.08;
        const z = 3.22 - norm * norm * 0.18 + idx * 0.008;
        const yaw = -norm * 0.18;
        const roll = -norm * 0.1;
        return (
          <HandCard3D
            key={card.id}
            card={card}
            cardBackTex={cardBackTex}
            width={HAND_CARD_W}
            height={HAND_CARD_H}
            position={[x, y, z]}
            rotation={[HAND_TILT_X, yaw, roll]}
            selected={selectedSet.has(card.id)}
            openingHalo={isMyTurn && mustPlayThreeDiamond && card.id === THREE_DIAMOND_ID}
            interactive={interactive}
            onToggle={onToggleCard}
          />
        );
      })}
    </group>
  );
}

/**
 * Physical 3D table-rim control row mounted on a beveled walnut & antique brass caddy
 * between the center trick and the player's fanned hand, paired with a live validation plaque.
 */
function TableRimControls3D({
  locale,
  sortMode,
  selectedCount,
  canPlay,
  canPass,
  isMyTurn,
  validationMessage,
  validationSubtext,
  validationTone,
  onPlay,
  onPass,
  onHint,
  onSortToggle,
  onClear,
}: {
  locale: 'id' | 'en';
  sortMode: SortMode;
  selectedCount: number;
  canPlay: boolean;
  canPass: boolean;
  isMyTurn: boolean;
  validationMessage: string;
  validationSubtext?: string;
  validationTone: 'neutral' | 'valid' | 'warn' | 'error';
  onPlay?: () => void;
  onPass?: () => void;
  onHint?: () => void;
  onSortToggle?: () => void;
  onClear?: () => void;
}) {
  const isEn = locale === 'en';
  const accentColor =
    validationTone === 'valid'
      ? '#34d399'
      : validationTone === 'warn'
        ? '#fbbf24'
        : validationTone === 'error'
          ? '#f43f5e'
          : '#c9a24b';

  const statusPill = validationTone === 'valid' ? 'READY' : undefined;

  return (
    <group name="table-rim-controls">
      {/* Live Diegetic Validation Plaque angled cleanly toward the seated player */}
      <DiegeticPlaque3D
        position={[0, 0.01, 0.62]}
        width={2.85}
        height={0.42}
        title={validationMessage}
        subtitle={validationSubtext}
        statusPill={statusPill}
        accentColor={accentColor}
        active={validationTone !== 'neutral' || isMyTurn}
        tiltX={-0.68}
      />

      {/* Beveled walnut & brass button console wedge resting flush on the felt */}
      <group position={[0, 0.01, 1.14]} rotation={[0.24, 0, 0]}>
        {/* Recessed walnut caddy deck */}
        <mesh position={[0, 0.024, 0]} castShadow receiveShadow>
          <boxGeometry args={[5.62, 0.048, 0.72]} />
          <meshStandardMaterial color="#341f13" roughness={0.46} metalness={0.1} />
        </mesh>
        {/* Antique brass trim strip along front and rear edges */}
        <mesh position={[0, 0.052, 0.345]}>
          <boxGeometry args={[5.54, 0.016, 0.032]} />
          <meshStandardMaterial color="#c9a24b" metalness={0.82} roughness={0.26} />
        </mesh>
        <mesh position={[0, 0.052, -0.345]}>
          <boxGeometry args={[5.54, 0.016, 0.032]} />
          <meshStandardMaterial color="#c9a24b" metalness={0.82} roughness={0.26} />
        </mesh>

        {/* SORT */}
        <DiegeticButton3D
          position={[-2.18, 0.045, 0]}
          width={0.94}
          depth={0.46}
          height={0.13}
          label={isEn ? 'SORT' : 'URUT'}
          sublabel={sortMode === 'rank' ? (isEn ? 'By Rank' : 'Angka') : isEn ? 'By Suit' : 'Kembang'}
          variant="walnut"
          onClick={onSortToggle}
        />

        {/* HINT */}
        <DiegeticButton3D
          position={[-1.12, 0.045, 0]}
          width={0.88}
          depth={0.46}
          height={0.13}
          label={isEn ? 'HINT' : 'SARAN'}
          variant="gold"
          disabled={!isMyTurn}
          onClick={onHint}
        />

        {/* PLAY (prominent center emerald cap) */}
        <DiegeticButton3D
          position={[0, 0.045, 0]}
          width={1.16}
          depth={0.52}
          height={0.16}
          label={isEn ? 'PLAY' : 'MAIN'}
          sublabel={selectedCount > 0 ? `(${selectedCount})` : undefined}
          variant="emerald"
          disabled={!canPlay}
          active={canPlay}
          onClick={onPlay}
        />

        {/* PASS */}
        <DiegeticButton3D
          position={[1.12, 0.045, 0]}
          width={0.88}
          depth={0.46}
          height={0.13}
          label="PASS"
          variant="coral"
          disabled={!canPass}
          onClick={onPass}
        />

        {/* CLEAR */}
        <DiegeticButton3D
          position={[2.18, 0.045, 0]}
          width={0.94}
          depth={0.46}
          height={0.13}
          label={isEn ? 'CLEAR' : 'HAPUS'}
          variant="walnut"
          disabled={selectedCount === 0}
          onClick={onClear}
        />
      </group>
    </group>
  );
}

/**
 * Decorative brass-rimmed casino chip stacks placed neatly in the outer flanks.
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
    <group position={[0, 0.005, hasTrick ? -1.62 : -0.68]}>
      <mesh position={[0, 0, hasTrick ? 0.96 : 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[1.38, 0.78, 1]}>
        <ringGeometry args={[1.92, 1.99, 64]} />
        <meshStandardMaterial
          color="#d4af37"
          transparent
          opacity={0.32}
          roughness={0.38}
          metalness={0.62}
        />
      </mesh>

      {medallionTex && (
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[hasTrick ? 2.25 : 3.7, hasTrick ? 0.72 : 1.24]} />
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
 * 100% pure first-person 3D Big Two emerald tabletop inside the warm Board Game Café lounge.
 */
export function CapsaBantingScene3D({
  view,
  locale,
  isSpectator = false,
  recenterKey,
  sortedHand = [],
  selectedIds = [],
  sortMode = 'rank',
  canPlay = false,
  canPass = false,
  isMyTurn = false,
  validationMessage,
  validationSubtext,
  validationTone = 'neutral',
  onToggleCard,
  onPlay,
  onPass,
  onHint,
  onSortToggle,
  onClear,
  onWebGLContextLost,
}: CapsaBantingScene3DProps): React.ReactElement {
  const assignedSeats = useMemo(
    () => assignSeats(view.players, isSpectator ? null : view.myPlayerId),
    [view.players, isSpectator, view.myPlayerId],
  );

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const currentTrick = view.currentTrick;
  const trickKey = currentTrick
    ? `${view.trickCount}:${currentTrick.ownerId}:${currentTrick.combo.cards.map((c) => c.id).join(',')}`
    : `empty:${view.trickCount}`;

  const defaultValidationMessage =
    validationMessage ??
    (view.mustPlayThreeDiamond && isMyTurn
      ? locale === 'en'
        ? '3♦ Required'
        : 'Wajib 3♦'
      : isMyTurn
        ? locale === 'en'
          ? 'Select Cards'
          : 'Pilih Kartu'
        : locale === 'en'
          ? 'Waiting Turn'
          : 'Menunggu Giliran');

  const cardCountLabel = (count: number) =>
    locale === 'en' ? `${count} ${count === 1 ? 'card' : 'cards'}` : `${count} kartu`;

  return (
    <TabletopCanvas
      showCafeRoom={true}
      recenterKey={recenterKey}
      cameraPosition={[0, 4.8, 6.2]}
      cameraTarget={[0, 0.52, -0.3]}
      fov={44}
      backgroundColor="#120b08"
      fogNear={15}
      fogFar={36}
      minPolarAngle={0.3}
      maxPolarAngle={1.18}
      minAzimuthAngle={-0.78}
      maxAzimuthAngle={0.78}
      minDistance={3.2}
      maxDistance={16}
      height="100%"
      minHeight={360}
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

        {/* Decorative casino chip stacks framing outer flanks */}
        <DecorativeChipStack position={[-4.55, 0, 1.38]} color="#b91c1c" count={4} />
        <DecorativeChipStack position={[-3.95, 0, 1.56]} color="#fbbf24" count={3} />
        <DecorativeChipStack position={[4.55, 0, 1.38]} color="#1d4ed8" count={4} />
        <DecorativeChipStack position={[3.95, 0, 1.56]} color="#f8fafc" count={2} />

        {/* Seated 3D opponents with pure diegetic walnut-and-brass plaques */}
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
                diegetic={true}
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
                badge={
                  lowCardsAlert
                    ? `! ${cardCountLabel(player.handCount).toUpperCase()}`
                    : cardCountLabel(player.handCount)
                }
              />
            </React.Fragment>
          );
        })}

        {/* Active 3D center trick combo cards + physical brass combo plaque */}
        {currentTrick && (
          <CenterTrick3D
            combo={currentTrick.combo}
            ownerNickname={currentTrick.ownerNickname}
            trickKey={trickKey}
            locale={locale}
          />
        )}

        {/* Physical 3D table-rim control row & live validation plaque */}
        {!isSpectator && view.phase === 'playing' && (
          <TableRimControls3D
            locale={locale}
            sortMode={sortMode}
            selectedCount={selectedIds.length}
            canPlay={canPlay}
            canPass={canPass}
            isMyTurn={isMyTurn}
            validationMessage={defaultValidationMessage}
            validationSubtext={validationSubtext}
            validationTone={validationTone}
            onPlay={onPlay}
            onPass={onPass}
            onHint={onHint}
            onSortToggle={onSortToggle}
            onClear={onClear}
          />
        )}

        {/* Real 3D first-person hand of 13–17 ivory playing cards */}
        {!isSpectator && view.phase === 'playing' && sortedHand.length > 0 && (
          <FirstPersonCapsaHand3D
            cards={sortedHand}
            selectedSet={selectedSet}
            mustPlayThreeDiamond={view.mustPlayThreeDiamond}
            isMyTurn={isMyTurn}
            onToggleCard={onToggleCard}
          />
        )}
      </TabletopSurface>
    </TabletopCanvas>
  );
}
