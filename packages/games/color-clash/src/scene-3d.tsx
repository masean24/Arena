'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  SeatedAvatar3D,
  TabletopCanvas,
  TabletopSurface,
  createCardBackTexture,
  createCardTexture,
  makeTextLabelTexture,
} from '@arenaverse/tabletop-3d';
import type { CardColor, ClashCard, ColorClashPlayerView, ColorClashPublicPlayer } from './core';

export const CLASH_COLOR_HEX: Record<CardColor | 'wild', string> = {
  coral: '#FF4D6D',
  cyan: '#00B8F4',
  amber: '#FFB703',
  emerald: '#10D9A0',
  wild: '#1E293B',
};

export const CLASH_COLOR_DEEP: Record<CardColor | 'wild', string> = {
  coral: '#B3233E',
  cyan: '#00729B',
  amber: '#B57600',
  emerald: '#088A66',
  wild: '#0A0E17',
};

const COLOR_LABELS: Record<'id' | 'en', Record<CardColor, string>> = {
  id: { coral: 'Koral', cyan: 'Sian', amber: 'Amber', emerald: 'Zamrud' },
  en: { coral: 'Coral', cyan: 'Cyan', amber: 'Amber', emerald: 'Emerald' },
};

const TABLE_WIDTH = 12.6;
const TABLE_DEPTH = 8.4;
const FELT_COLOR = '#0d3b3e';
const FELT_BORDER_COLOR = '#072426';
const RIM_COLOR = '#4e2f1b';
const BRASS_COLOR = '#d4af37';

const DECK_POS: [number, number, number] = [-1.08, 0, 0.3];
const DISCARD_POS: [number, number, number] = [1.08, 0, 0.3];
const CARD_W = 1.08;
const CARD_D = 1.52;
const CARD_THICKNESS = 0.028;

export function getCardSymbol(card: ClashCard): string {
  if (card.kind === 'number') return String(card.value ?? 0);
  if (card.kind === 'skip') return '⊘';
  if (card.kind === 'reverse') return '⇄';
  if (card.kind === 'draw2') return '+2';
  if (card.kind === 'wild4') return '+4';
  return '★';
}

interface SeatPlacement {
  player: ColorClashPublicPlayer;
  position: [number, number, number];
  rotationY: number;
  scale: number;
}

function getOrderedOpponents(view: ColorClashPlayerView): ColorClashPublicPlayer[] {
  const players = view.players;
  if (players.length === 0) return [];
  const myIndex = view.myPlayerId ? players.findIndex((p) => p.playerId === view.myPlayerId) : -1;
  if (myIndex === -1) return players;
  const ordered: ColorClashPublicPlayer[] = [];
  for (let offset = 1; offset < players.length; offset += 1) {
    ordered.push(players[(myIndex + offset) % players.length]!);
  }
  return ordered;
}

function computeSeatPlacements(opponents: ColorClashPublicPlayer[]): SeatPlacement[] {
  const count = opponents.length;
  if (count === 0) return [];

  let maxAngle = Math.PI * 0.52;
  let rx = 4.65;
  let rz = 2.88;
  let scale = 0.94;

  if (count === 1) {
    maxAngle = 0;
    rz = 2.75;
    scale = 0.98;
  } else if (count === 2) {
    maxAngle = Math.PI * 0.32;
    rx = 4.35;
    rz = 2.75;
    scale = 0.96;
  } else if (count === 3) {
    maxAngle = Math.PI * 0.46;
    rx = 4.65;
    rz = 2.86;
    scale = 0.92;
  } else if (count <= 5) {
    maxAngle = Math.PI * 0.53;
    rx = 4.82;
    rz = 2.96;
    scale = 0.84;
  } else {
    maxAngle = Math.PI * 0.61;
    rx = 4.98;
    rz = 3.04;
    scale = count >= 8 ? 0.72 : 0.76;
  }

  return opponents.map((player, idx) => {
    const theta = count === 1 ? 0 : -maxAngle + (idx / (count - 1)) * (maxAngle * 2);
    const x = Math.sin(theta) * rx;
    const z = -Math.cos(theta) * rz;
    const rotationY = Math.atan2(-x, -z);
    return {
      player,
      position: [x, 0, z],
      rotationY,
      scale,
    };
  });
}

function OpponentCardFan3D({
  cardCount,
  isLastCard,
  isCatchable,
}: {
  cardCount: number;
  isLastCard: boolean;
  isCatchable: boolean;
}) {
  const glowGroupRef = useRef<THREE.Group | null>(null);
  const haloMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const cardMatRef = useRef<THREE.MeshStandardMaterial | null>(null);

  const visibleCards = Math.min(10, Math.max(0, cardCount));

  const cardBackTex = useMemo(
    () =>
      createCardBackTexture(
        isLastCard ? '#b45309' : '#0f4c5c',
        isLastCard ? '#fde047' : '#fbbf24',
      ),
    [isLastCard],
  );

  useFrame(({ clock }) => {
    if (!isLastCard) return;
    const pulse = 0.5 + 0.5 * Math.sin(clock.getElapsedTime() * 5.2);
    if (haloMatRef.current) {
      haloMatRef.current.opacity = 0.35 + pulse * 0.45;
    }
    if (glowGroupRef.current) {
      const s = 1 + pulse * 0.08;
      glowGroupRef.current.scale.set(s, s, 1);
    }
    if (cardMatRef.current) {
      cardMatRef.current.emissiveIntensity = 0.45 + pulse * 0.55;
    }
  });

  if (visibleCards === 0) return null;

  const glowColor = isCatchable ? '#ff4d6d' : '#ffb703';

  return (
    <group position={[0, 0.44, 0.8]}>
      {isLastCard && (
        <group ref={glowGroupRef} position={[0, 0.055, -0.02]}>
          <mesh>
            <planeGeometry args={[0.48, 0.6]} />
            <meshBasicMaterial
              ref={haloMatRef}
              color={glowColor}
              transparent
              opacity={0.65}
              side={THREE.DoubleSide}
              depthWrite={false}
            />
          </mesh>
        </group>
      )}

      {Array.from({ length: visibleCards }).map((_, idx) => {
        const norm = visibleCards === 1 ? 0 : idx / (visibleCards - 1) - 0.5;
        const spreadAngle = norm * Math.min(0.86, visibleCards * 0.12);
        const x = norm * Math.min(1.06, visibleCards * 0.14);
        const y = Math.cos(norm * 1.4) * 0.055;
        const z = idx * 0.012 - visibleCards * 0.006;

        return (
          <mesh
            key={idx}
            position={[x, y, z]}
            rotation={[-0.28, 0, -spreadAngle]}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[0.29, 0.41, 0.018]} />
            <meshStandardMaterial
              ref={isLastCard && idx === 0 ? cardMatRef : undefined}
              map={cardBackTex ?? undefined}
              color={cardBackTex ? '#ffffff' : isLastCard ? '#f59e0b' : '#0f4c5c'}
              emissive={isLastCard ? glowColor : '#000000'}
              emissiveIntensity={isLastCard ? 0.65 : 0}
              roughness={isLastCard ? 0.28 : 0.42}
              metalness={isLastCard ? 0.22 : 0.08}
            />
          </mesh>
        );
      })}
    </group>
  );
}

function OpponentSeat3D({
  placement,
  isActiveTurn,
  isCatchable,
  locale,
}: {
  placement: SeatPlacement;
  isActiveTurn: boolean;
  isCatchable: boolean;
  locale: 'id' | 'en';
}) {
  const { player, position, rotationY, scale } = placement;
  const isLastCard = player.cardCount === 1;

  const statusPill = player.calledClash
    ? 'CLASH!'
    : isCatchable
      ? 'CATCH!'
      : isLastCard
        ? locale === 'en'
          ? '1 CARD!'
          : '1 KARTU!'
        : undefined;

  const accentColor = isCatchable
    ? '#FF4D6D'
    : isLastCard
      ? '#FFB703'
      : isActiveTurn
        ? '#FFB703'
        : undefined;

  return (
    <group position={position} rotation={[0, rotationY, 0]} scale={scale}>
      <SeatedAvatar3D
        position={[0, 0, 0]}
        rotationY={0}
        nickname={player.nickname}
        avatarConfig={player.avatarConfig}
        isActiveTurn={isActiveTurn}
        isBot={player.isBot}
        badge={`${player.cardCount}`}
        statusPill={statusPill}
        accentColor={accentColor}
        showNameplate
        scale={1}
        nameplateY={2.02}
      />
      <OpponentCardFan3D
        cardCount={player.cardCount}
        isLastCard={isLastCard}
        isCatchable={isCatchable}
      />
    </group>
  );
}

function CenterFeltCrest({ currentColor }: { currentColor: CardColor }) {
  const ringColor = CLASH_COLOR_HEX[currentColor];
  return (
    <group position={[0, 0.008, 0.3]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <ringGeometry args={[2.56, 2.74, 64]} />
        <meshStandardMaterial color={BRASS_COLOR} metalness={0.72} roughness={0.32} opacity={0.55} transparent />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[2.56, 64]} />
        <meshStandardMaterial color="#092d30" roughness={0.92} metalness={0.04} />
      </mesh>
      <mesh position={[0, 0.003, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[2.18, 2.22, 64]} />
        <meshBasicMaterial color={ringColor} transparent opacity={0.3} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

function DirectionRing3D({
  direction,
  currentColor,
}: {
  direction: 1 | -1;
  currentColor: CardColor;
}) {
  const spinRef = useRef<THREE.Group | null>(null);
  const colorHex = CLASH_COLOR_HEX[currentColor];
  const radius = 2.42;
  const arcLen = Math.PI * 0.3;
  const arrowAngle = direction === 1 ? arcLen : 0;
  const arrowX = Math.cos(arrowAngle) * radius;
  const arrowZ = Math.sin(arrowAngle) * radius;
  const tx = direction === 1 ? -Math.sin(arrowAngle) : Math.sin(arrowAngle);
  const tz = direction === 1 ? Math.cos(arrowAngle) : -Math.cos(arrowAngle);
  const arrowYaw = Math.atan2(tx, tz);

  useFrame((_, delta) => {
    if (!spinRef.current) return;
    // From +Y looking down on XZ, negative rotation.y rotates clockwise.
    const dirSign = direction === 1 ? -1 : 1;
    spinRef.current.rotation.y += dirSign * Math.min(delta, 0.05) * 0.42;
  });

  return (
    <group position={[0, 0.025, 0.3]}>
      <group ref={spinRef}>
        {[0, 1, 2, 3].map((idx) => (
          <group key={idx} rotation={[0, idx * (Math.PI / 2), 0]}>
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[radius, 0.024, 8, 28, arcLen]} />
              <meshStandardMaterial
                color={colorHex}
                emissive={colorHex}
                emissiveIntensity={0.9}
                transparent
                opacity={0.78}
                roughness={0.25}
              />
            </mesh>
            <group position={[arrowX, 0.01, arrowZ]} rotation={[0, arrowYaw, 0]}>
              <mesh rotation={[Math.PI / 2, 0, 0]}>
                <coneGeometry args={[0.095, 0.24, 4]} />
                <meshStandardMaterial
                  color="#fef9c3"
                  emissive={colorHex}
                  emissiveIntensity={1.1}
                  roughness={0.2}
                />
              </mesh>
            </group>
          </group>
        ))}
      </group>
    </group>
  );
}

function DrawDeck3D({
  drawPileCount,
  pendingDrawCount,
  isMyTurn,
  locale,
  onDraw,
}: {
  drawPileCount: number;
  pendingDrawCount: number;
  isMyTurn: boolean;
  locale: 'id' | 'en';
  onDraw: () => void;
}) {
  const [hovered, setHovered] = useState(false);
  const topCardRef = useRef<THREE.Mesh | null>(null);
  const ringMatRef = useRef<THREE.MeshBasicMaterial | null>(null);

  const deckBackTex = useMemo(() => createCardBackTexture('#0f3d56', '#fbbf24'), []);

  const stackLayers = drawPileCount <= 0 ? 0 : Math.max(4, Math.min(14, Math.ceil(drawPileCount / 5)));
  const slabH = 0.026;
  const bodyHeight = Math.max(0.08, stackLayers * slabH);

  const labelText =
    pendingDrawCount > 0 ? `+${pendingDrawCount}` : locale === 'en' ? 'DRAW' : 'AMBIL';
  const labelTex = useMemo(
    () =>
      makeTextLabelTexture({
        text: `${labelText} • ${drawPileCount}`,
        width: 256,
        height: 68,
        background: pendingDrawCount > 0 ? '#9f1239' : isMyTurn ? '#0f172a' : '#092427',
        textColor: pendingDrawCount > 0 ? '#ffe4e6' : isMyTurn ? '#fbbf24' : '#cbd5e1',
        borderColor: pendingDrawCount > 0 ? '#ff4d6d' : isMyTurn ? '#ffb703' : 'rgba(148,163,184,0.35)',
        borderWidth: 4,
        borderRadius: 34,
        fontSize: 30,
        cacheKey: `cc-deck-label:${labelText}:${drawPileCount}:${isMyTurn ? 1 : 0}:${pendingDrawCount > 0 ? 1 : 0}`,
      }),
    [labelText, drawPileCount, isMyTurn, pendingDrawCount],
  );

  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    if (hovered && isMyTurn) {
      document.body.style.cursor = 'pointer';
    } else {
      document.body.style.cursor = '';
    }
    return () => {
      document.body.style.cursor = '';
    };
  }, [hovered, isMyTurn]);

  useFrame(({ clock }, delta) => {
    const t = clock.getElapsedTime();
    if (topCardRef.current) {
      const targetY = bodyHeight + CARD_THICKNESS / 2 + (hovered && isMyTurn ? 0.14 : 0);
      topCardRef.current.position.y = THREE.MathUtils.lerp(
        topCardRef.current.position.y,
        targetY,
        Math.min(1, delta * 14),
      );
    }
    if (ringMatRef.current) {
      const pulse = 0.5 + 0.5 * Math.sin(t * 4.5);
      ringMatRef.current.opacity = hovered ? 0.85 : 0.3 + pulse * 0.4;
    }
  });

  const handleClick = (e: { stopPropagation: () => void }) => {
    e.stopPropagation();
    if (isMyTurn) {
      onDraw();
    }
  };

  return (
    <group position={DECK_POS}>
      {/* Interactive glow halo on felt when it's player's turn */}
      {isMyTurn && (
        <mesh position={[0, 0.016, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.88, 1.02, 36]} />
          <meshBasicMaterial
            ref={ringMatRef}
            color={pendingDrawCount > 0 ? '#FF4D6D' : '#FFB703'}
            transparent
            opacity={0.55}
            side={THREE.DoubleSide}
            depthWrite={false}
          />
        </mesh>
      )}

      {/* Subtle shadow pad under deck */}
      <mesh position={[0, 0.008, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[CARD_W + 0.12, CARD_D + 0.12]} />
        <meshStandardMaterial color="#051c1e" roughness={0.95} />
      </mesh>

      {/* Stacked card layers */}
      <group
        onClick={handleClick}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHovered(true);
        }}
        onPointerOut={() => setHovered(false)}
      >
        {Array.from({ length: stackLayers }).map((_, idx) => {
          const jitterX = Math.sin(idx * 2.1) * 0.012;
          const jitterZ = Math.cos(idx * 1.7) * 0.012;
          const rotY = Math.sin(idx * 1.3) * 0.025;
          return (
            <mesh
              key={idx}
              position={[jitterX, slabH * (idx + 0.5), jitterZ]}
              rotation={[0, rotY, 0]}
              castShadow
              receiveShadow
            >
              <boxGeometry args={[CARD_W, slabH * 0.9, CARD_D]} />
              <meshStandardMaterial
                color={idx % 2 === 0 ? '#f1f5f9' : '#cbd5e1'}
                roughness={0.55}
                metalness={0.05}
              />
            </mesh>
          );
        })}

        {/* Crisp top deck card back (animated lift on hover) */}
        <mesh ref={topCardRef} castShadow receiveShadow>
          <boxGeometry args={[CARD_W, CARD_THICKNESS, CARD_D]} />
          <meshStandardMaterial attach="material-0" color="#e2e8f0" roughness={0.5} />
          <meshStandardMaterial attach="material-1" color="#e2e8f0" roughness={0.5} />
          <meshStandardMaterial
            attach="material-2"
            map={deckBackTex ?? undefined}
            color={deckBackTex ? '#ffffff' : '#0f3d56'}
            emissive={hovered && isMyTurn ? '#fbbf24' : '#000000'}
            emissiveIntensity={hovered && isMyTurn ? 0.25 : 0}
            roughness={0.35}
            metalness={0.12}
          />
          <meshStandardMaterial attach="material-3" color="#0f3d56" roughness={0.5} />
          <meshStandardMaterial attach="material-4" color="#e2e8f0" roughness={0.5} />
          <meshStandardMaterial attach="material-5" color="#e2e8f0" roughness={0.5} />
        </mesh>
      </group>

      {/* Felt-resting deck label */}
      {labelTex && (
        <mesh position={[0, 0.018, 1.06]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[1.48, 0.39]} />
          <meshBasicMaterial map={labelTex} transparent depthWrite={false} />
        </mesh>
      )}
    </group>
  );
}

function DiscardPile3D({
  topCard,
  currentColor,
  locale,
}: {
  topCard: ClashCard;
  currentColor: CardColor;
  locale: 'id' | 'en';
}) {
  const topGroupRef = useRef<THREE.Group | null>(null);
  const haloMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const ringMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const lastCardIdRef = useRef<string>(topCard.id);
  const popRef = useRef(0);

  const symbol = getCardSymbol(topCard);
  const activeHex = CLASH_COLOR_HEX[currentColor];

  const cardTex = useMemo(() => {
    const isWild = topCard.color === 'wild';
    const isAmber = topCard.color === 'amber';
    const background = isWild
      ? '#141d30'
      : isAmber
        ? '#FFB703'
        : CLASH_COLOR_DEEP[topCard.color];
    const color = isWild ? '#fde047' : isAmber ? '#0A0E17' : '#ffffff';
    const borderColor = isWild ? activeHex : '#f8fafc';
    return createCardTexture({
      rank: symbol,
      suitSymbol: isWild ? '◆' : '',
      color,
      background,
      borderColor,
      centerLabel: symbol,
      width: 256,
      height: 360,
      cacheKey: `cc-card:${topCard.color}:${topCard.kind}:${topCard.value ?? ''}:${isWild ? currentColor : 'base'}`,
    });
  }, [topCard.color, topCard.kind, topCard.value, symbol, activeHex, currentColor]);

  const colorLabelTex = useMemo(
    () =>
      makeTextLabelTexture({
        text: COLOR_LABELS[locale][currentColor].toUpperCase(),
        width: 256,
        height: 68,
        background: activeHex,
        textColor: '#0A0E17',
        borderColor: 'rgba(255,255,255,0.6)',
        borderWidth: 4,
        borderRadius: 34,
        fontSize: 30,
        cacheKey: `cc-color-label:${locale}:${currentColor}`,
      }),
    [locale, currentColor, activeHex],
  );

  useEffect(() => {
    if (lastCardIdRef.current !== topCard.id) {
      lastCardIdRef.current = topCard.id;
      popRef.current = 1;
    }
  }, [topCard.id]);

  useFrame(({ clock }, delta) => {
    const t = clock.getElapsedTime();
    const pulse = 0.5 + 0.5 * Math.sin(t * 3.8);
    if (haloMatRef.current) {
      haloMatRef.current.opacity = 0.34 + pulse * 0.34;
    }
    if (ringMatRef.current) {
      ringMatRef.current.emissiveIntensity = 0.85 + pulse * 0.75;
    }
    if (topGroupRef.current) {
      if (popRef.current > 0.001) {
        popRef.current = Math.max(0, popRef.current - delta * 3.5);
      }
      const ease = popRef.current * popRef.current;
      topGroupRef.current.position.y = 0.118 + ease * 0.42;
      const s = 1 + ease * 0.08;
      topGroupRef.current.scale.set(s, s, s);
    }
  });

  const underCards = [
    { x: -0.05, y: 0.02, z: 0.04, rot: 0.19, color: '#334155' },
    { x: 0.04, y: 0.055, z: -0.03, rot: -0.24, color: '#475569' },
    { x: -0.02, y: 0.09, z: 0.01, rot: 0.09, color: '#cbd5e1' },
  ];

  return (
    <group position={DISCARD_POS}>
      {/* Glowing active-color halo ring on felt */}
      <mesh position={[0, 0.015, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.92, 1.24, 48]} />
        <meshBasicMaterial
          ref={haloMatRef}
          color={activeHex}
          transparent
          opacity={0.5}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>

      {/* Crisp glowing active-color rim torus */}
      <mesh position={[0, 0.042, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.97, 0.034, 12, 48]} />
        <meshStandardMaterial
          ref={ringMatRef}
          color={activeHex}
          emissive={activeHex}
          emissiveIntensity={1.1}
          roughness={0.2}
          metalness={0.2}
        />
      </mesh>

      {/* Under-pile angled cards */}
      {underCards.map((c, idx) => (
        <mesh key={idx} position={[c.x, c.y, c.z]} rotation={[0, c.rot, 0]} castShadow receiveShadow>
          <boxGeometry args={[CARD_W, CARD_THICKNESS, CARD_D]} />
          <meshStandardMaterial color={c.color} roughness={0.48} metalness={0.06} />
        </mesh>
      ))}

      {/* Angled top discard card with crisp CanvasTexture */}
      <group ref={topGroupRef} rotation={[0, -0.14, 0]}>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[CARD_W, CARD_THICKNESS, CARD_D]} />
          <meshStandardMaterial attach="material-0" color="#f8fafc" roughness={0.42} />
          <meshStandardMaterial attach="material-1" color="#f8fafc" roughness={0.42} />
          <meshStandardMaterial
            attach="material-2"
            map={cardTex ?? undefined}
            color={cardTex ? '#ffffff' : activeHex}
            roughness={0.28}
            metalness={0.08}
          />
          <meshStandardMaterial attach="material-3" color="#1e293b" roughness={0.55} />
          <meshStandardMaterial attach="material-4" color="#f8fafc" roughness={0.42} />
          <meshStandardMaterial attach="material-5" color="#f8fafc" roughness={0.42} />
        </mesh>
      </group>

      {/* Felt-resting active color label */}
      {colorLabelTex && (
        <mesh position={[0, 0.018, 1.06]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[1.42, 0.39]} />
          <meshBasicMaterial map={colorLabelTex} transparent depthWrite={false} />
        </mesh>
      )}
    </group>
  );
}

export interface ColorClashScene3DProps {
  view: ColorClashPlayerView;
  locale: 'id' | 'en';
  isSpectator: boolean;
  isMyTurn: boolean;
  onDraw: () => void;
  fallback: React.ReactNode;
  onWebGLContextLost?: () => void;
}

export function ColorClashScene3D({
  view,
  locale,
  isSpectator,
  isMyTurn,
  onDraw,
  fallback,
  onWebGLContextLost,
}: ColorClashScene3DProps) {
  const orderedOpponents = useMemo(() => getOrderedOpponents(view), [view]);
  const seatPlacements = useMemo(() => computeSeatPlacements(orderedOpponents), [orderedOpponents]);

  return (
    <TabletopCanvas
      fallback={fallback}
      cameraPosition={[0, 8.9, 11.4]}
      cameraFov={40}
      target={[0, 0.18, -0.35]}
      backgroundColor="#071a1d"
      fogNear={20}
      fogFar={48}
      minPolarAngle={0.28}
      maxPolarAngle={Math.PI * 0.43}
      minDistance={6.5}
      maxDistance={21}
      height="clamp(290px, 44vh, 460px)"
      minHeight={290}
      onWebGLContextLost={onWebGLContextLost}
      style={{
        borderRadius: 20,
        border: '1px solid var(--av-border-strong)',
        boxShadow: '0 18px 40px rgba(2, 6, 23, 0.55)',
      }}
    >
      <TabletopSurface
        width={TABLE_WIDTH}
        depth={TABLE_DEPTH}
        feltColor={FELT_COLOR}
        feltBorderColor={FELT_BORDER_COLOR}
        rimColor={RIM_COLOR}
        brassColor={BRASS_COLOR}
        railWidth={0.52}
        railHeight={0.2}
      >
        <CenterFeltCrest currentColor={view.currentColor} />
        <DirectionRing3D direction={view.direction} currentColor={view.currentColor} />

        <DrawDeck3D
          drawPileCount={view.drawPileCount}
          pendingDrawCount={view.pendingDrawCount}
          isMyTurn={isMyTurn}
          locale={locale}
          onDraw={onDraw}
        />

        <DiscardPile3D
          topCard={view.topCard}
          currentColor={view.currentColor}
          locale={locale}
        />

        {seatPlacements.map((placement) => (
          <OpponentSeat3D
            key={placement.player.playerId}
            placement={placement}
            isActiveTurn={placement.player.playerId === view.currentTurnPlayerId}
            isCatchable={!isSpectator && view.catchablePlayerId === placement.player.playerId}
            locale={locale}
          />
        ))}
      </TabletopSurface>
    </TabletopCanvas>
  );
}
