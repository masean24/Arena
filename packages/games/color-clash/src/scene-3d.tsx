'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import {
  DiegeticButton3D,
  SeatedAvatar3D,
  TabletopCanvas,
  TabletopSurface,
  createCardBackTexture,
  createCardTexture,
  makeTextLabelTexture,
} from '@arenaverse/tabletop-3d';
import {
  CARD_COLORS,
  type CardColor,
  type ClashCard,
  type ColorClashPlayerView,
  type ColorClashPublicPlayer,
} from './core';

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
const FELT_COLOR = '#0e4537';
const FELT_BORDER_COLOR = '#082c23';
const RIM_COLOR = '#4a2b18';
const BRASS_COLOR = '#d4af37';

const CENTER_Z = -0.18;
const DECK_POS: [number, number, number] = [-1.18, 0, CENTER_Z];
const DISCARD_POS: [number, number, number] = [1.18, 0, CENTER_Z];
const CARD_W = 1.08;
const CARD_D = 1.52;
const CARD_THICKNESS = 0.028;

const HAND_BASE_Y = 1.48;
const HAND_BASE_Z = 3.28;
const HAND_TILT_X = -0.62;
const HAND_CARD_W = 0.7;
const HAND_CARD_H = 0.96;
const HAND_CARD_THICKNESS = 0.022;
const HAND_OVERLAP_THRESHOLD = 10;
const HAND_PAGE_SIZE = 9;

export function getCardSymbol(card: ClashCard): string {
  if (card.kind === 'number') return String(card.value ?? 0);
  if (card.kind === 'skip') return '⊘';
  if (card.kind === 'reverse') return '⇄';
  if (card.kind === 'draw2') return '+2';
  if (card.kind === 'wild4') return '+4';
  return '★';
}

function getClashCardTexture(
  card: ClashCard,
  activeHex?: string,
  cacheSuffix = 'hand',
): THREE.CanvasTexture | null {
  const symbol = getCardSymbol(card);
  const isWild = card.color === 'wild';
  const isAmber = card.color === 'amber';
  const background = isWild
    ? '#141c30'
    : isAmber
      ? '#FFB703'
      : CLASH_COLOR_DEEP[card.color];
  const color = isWild ? '#fde047' : isAmber ? '#0f141e' : '#ffffff';
  const borderColor = isWild ? (activeHex ?? '#facc15') : '#f8fafc';
  return createCardTexture({
    rank: symbol,
    suitSymbol: isWild ? '◆' : '',
    color,
    background,
    borderColor,
    centerLabel: symbol,
    width: 256,
    height: 360,
    cacheKey: `cc-card:${card.color}:${card.kind}:${card.value ?? ''}:${isWild ? (activeHex ?? 'wild') : cacheSuffix}`,
  });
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
  let rz = 2.95;
  let scale = 0.94;

  if (count === 1) {
    maxAngle = 0;
    rz = 2.86;
    scale = 0.98;
  } else if (count === 2) {
    maxAngle = Math.PI * 0.32;
    rx = 4.35;
    rz = 2.85;
    scale = 0.96;
  } else if (count === 3) {
    maxAngle = Math.PI * 0.46;
    rx = 4.65;
    rz = 2.95;
    scale = 0.92;
  } else if (count <= 5) {
    maxAngle = Math.PI * 0.53;
    rx = 4.82;
    rz = 3.05;
    scale = 0.84;
  } else {
    maxAngle = Math.PI * 0.61;
    rx = 4.98;
    rz = 3.1;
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
    <group position={[0, 0.56, 0.56]}>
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

  const cardLabel =
    locale === 'en'
      ? `${player.cardCount} ${player.cardCount === 1 ? 'card' : 'cards'}`
      : `${player.cardCount} kartu`;

  return (
    <group position={position} rotation={[0, rotationY, 0]} scale={scale}>
      <SeatedAvatar3D
        position={[0, 0, 0]}
        rotationY={0}
        nickname={player.nickname}
        avatarConfig={player.avatarConfig}
        isActiveTurn={isActiveTurn}
        isBot={player.isBot}
        badge={cardLabel}
        statusPill={statusPill}
        accentColor={accentColor}
        diegetic={true}
        showNameplate
        scale={1}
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
    <group position={[0, 0.008, CENTER_Z]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <ringGeometry args={[2.56, 2.74, 64]} />
        <meshStandardMaterial color={BRASS_COLOR} metalness={0.72} roughness={0.32} opacity={0.62} transparent />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[2.56, 64]} />
        <meshStandardMaterial color="#0a3329" roughness={0.92} metalness={0.04} />
      </mesh>
      <mesh position={[0, 0.003, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[2.18, 2.22, 64]} />
        <meshBasicMaterial color={ringColor} transparent opacity={0.34} side={THREE.DoubleSide} />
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
    const dirSign = direction === 1 ? -1 : 1;
    spinRef.current.rotation.y += dirSign * Math.min(delta, 0.05) * 0.44;
  });

  return (
    <group position={[0, 0.025, CENTER_Z]}>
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
  mustDraw,
  locale,
  onDraw,
}: {
  drawPileCount: number;
  pendingDrawCount: number;
  isMyTurn: boolean;
  mustDraw: boolean;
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
        background: pendingDrawCount > 0 ? '#9f1239' : isMyTurn ? '#1e160d' : '#08261f',
        textColor: pendingDrawCount > 0 ? '#ffe4e6' : isMyTurn ? '#fbbf24' : '#d1d5db',
        borderColor:
          pendingDrawCount > 0
            ? '#ff4d6d'
            : mustDraw
              ? '#34d399'
              : isMyTurn
                ? '#ffb703'
                : 'rgba(201,162,75,0.35)',
        borderWidth: 4,
        borderRadius: 34,
        fontSize: 30,
        cacheKey: `cc-deck-label:${labelText}:${drawPileCount}:${isMyTurn ? 1 : 0}:${mustDraw ? 1 : 0}:${pendingDrawCount > 0 ? 1 : 0}`,
      }),
    [labelText, drawPileCount, isMyTurn, mustDraw, pendingDrawCount],
  );

  useEffect(() => {
    if (!hovered || !isMyTurn || typeof document === 'undefined') return undefined;
    document.body.style.cursor = 'pointer';
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, [hovered, isMyTurn]);

  useFrame(({ clock }, delta) => {
    const t = clock.getElapsedTime();
    if (topCardRef.current) {
      const targetY =
        bodyHeight + CARD_THICKNESS / 2 + (hovered && isMyTurn ? 0.16 : mustDraw ? 0.05 + 0.04 * Math.sin(t * 5) : 0);
      topCardRef.current.position.y = THREE.MathUtils.lerp(
        topCardRef.current.position.y,
        targetY,
        Math.min(1, delta * 14),
      );
    }
    if (ringMatRef.current) {
      const speed = mustDraw ? 7.2 : 4.2;
      const pulse = 0.5 + 0.5 * Math.sin(t * speed);
      ringMatRef.current.opacity = hovered ? 0.92 : mustDraw ? 0.5 + pulse * 0.45 : 0.28 + pulse * 0.36;
    }
  });

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (isMyTurn) {
      onDraw();
    }
  };

  const haloColor = pendingDrawCount > 0 ? '#FF4D6D' : mustDraw ? '#34D399' : '#FFB703';

  return (
    <group position={DECK_POS}>
      {isMyTurn && (
        <mesh position={[0, 0.016, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.88, mustDraw ? 1.12 : 1.02, 36]} />
          <meshBasicMaterial
            ref={ringMatRef}
            color={haloColor}
            transparent
            opacity={0.55}
            side={THREE.DoubleSide}
            depthWrite={false}
          />
        </mesh>
      )}

      <mesh position={[0, 0.008, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[CARD_W + 0.14, CARD_D + 0.14]} />
        <meshStandardMaterial color="#061f18" roughness={0.95} />
      </mesh>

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

        <mesh ref={topCardRef} castShadow receiveShadow>
          <boxGeometry args={[CARD_W, CARD_THICKNESS, CARD_D]} />
          <meshStandardMaterial attach="material-0" color="#e2e8f0" roughness={0.5} />
          <meshStandardMaterial attach="material-1" color="#e2e8f0" roughness={0.5} />
          <meshStandardMaterial
            attach="material-2"
            map={deckBackTex ?? undefined}
            color={deckBackTex ? '#ffffff' : '#0f3d56'}
            emissive={hovered && isMyTurn ? haloColor : mustDraw ? haloColor : '#000000'}
            emissiveIntensity={hovered && isMyTurn ? 0.3 : mustDraw ? 0.14 : 0}
            roughness={0.35}
            metalness={0.12}
          />
          <meshStandardMaterial attach="material-3" color="#0f3d56" roughness={0.5} />
          <meshStandardMaterial attach="material-4" color="#e2e8f0" roughness={0.5} />
          <meshStandardMaterial attach="material-5" color="#e2e8f0" roughness={0.5} />
        </mesh>
      </group>

      {labelTex && (
        <mesh position={[0, 0.018, 1.04]} rotation={[-Math.PI / 2, 0, 0]}>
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

  const activeHex = CLASH_COLOR_HEX[currentColor];

  const cardTex = useMemo(
    () => getClashCardTexture(topCard, activeHex, 'base'),
    [topCard, activeHex],
  );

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

      {underCards.map((c, idx) => (
        <mesh key={idx} position={[c.x, c.y, c.z]} rotation={[0, c.rot, 0]} castShadow receiveShadow>
          <boxGeometry args={[CARD_W, CARD_THICKNESS, CARD_D]} />
          <meshStandardMaterial color={c.color} roughness={0.48} metalness={0.06} />
        </mesh>
      ))}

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

      {colorLabelTex && (
        <mesh position={[0, 0.018, 1.04]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[1.42, 0.39]} />
          <meshBasicMaterial map={colorLabelTex} transparent depthWrite={false} />
        </mesh>
      )}
    </group>
  );
}

/* -------------------------------------------------------------------------- */
/*                            Wild Color Orbs 3D                              */
/* -------------------------------------------------------------------------- */

const WILD_ORB_OFFSETS: ReadonlyArray<[number, number, number]> = [
  [-1.24, 1.24, 0.22],
  [-0.43, 1.62, 0.04],
  [0.43, 1.62, 0.04],
  [1.24, 1.24, 0.22],
];

function WildColorOrbItem({
  color,
  position,
  index,
  label,
  onPick,
}: {
  color: CardColor;
  position: [number, number, number];
  index: number;
  label: string;
  onPick: (color: CardColor) => void;
}) {
  const [hovered, setHovered] = useState(false);
  const orbGroupRef = useRef<THREE.Group | null>(null);
  const ringRef = useRef<THREE.Mesh | null>(null);
  const hex = CLASH_COLOR_HEX[color];

  const labelTex = useMemo(
    () =>
      makeTextLabelTexture({
        text: label.toUpperCase(),
        width: 192,
        height: 56,
        background: 'rgba(18, 12, 9, 0.88)',
        textColor: hex,
        borderColor: hex,
        borderWidth: 4,
        borderRadius: 28,
        fontSize: 28,
        cacheKey: `cc-wild-orb:${color}:${label}`,
      }),
    [color, label, hex],
  );

  useEffect(() => {
    if (!hovered || typeof document === 'undefined') return undefined;
    document.body.style.cursor = 'pointer';
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, [hovered]);

  useFrame(({ clock }, delta) => {
    const t = clock.getElapsedTime();
    const bob = Math.sin(t * 3.4 + index * 0.95) * 0.075;
    if (orbGroupRef.current) {
      orbGroupRef.current.position.y = bob;
      const targetScale = hovered ? 1.24 : 1;
      const s = THREE.MathUtils.lerp(orbGroupRef.current.scale.x, targetScale, Math.min(1, delta * 16));
      orbGroupRef.current.scale.set(s, s, s);
    }
    if (ringRef.current) {
      ringRef.current.rotation.z = t * 1.1 + index;
    }
  });

  return (
    <group position={position}>
      {/* Animated inner group — no JSX position/scale on animated ref */}
      <group
        ref={orbGroupRef}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHovered(true);
        }}
        onPointerOut={(e) => {
          e.stopPropagation();
          setHovered(false);
        }}
        onClick={(e) => {
          e.stopPropagation();
          onPick(color);
        }}
      >
        {/* Glowing crystal orb */}
        <mesh castShadow>
          <sphereGeometry args={[0.32, 24, 20]} />
          <meshStandardMaterial
            color={hex}
            emissive={hex}
            emissiveIntensity={hovered ? 1.25 : 0.72}
            roughness={0.14}
            metalness={0.18}
          />
        </mesh>

        {/* Brushed brass orbiting halo ring */}
        <mesh ref={ringRef} rotation={[Math.PI * 0.36, 0, 0]}>
          <torusGeometry args={[0.4, 0.024, 10, 32]} />
          <meshStandardMaterial
            color={hovered ? '#fff3c4' : BRASS_COLOR}
            metalness={0.86}
            roughness={0.22}
          />
        </mesh>

        {/* Soft glow aura sphere */}
        <mesh>
          <sphereGeometry args={[0.39, 16, 14]} />
          <meshBasicMaterial
            color={hex}
            transparent
            opacity={hovered ? 0.28 : 0.14}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </mesh>
      </group>

      {/* Crisp tilted label under orb */}
      {labelTex && (
        <mesh position={[0, -0.5, 0.08]} rotation={[-0.45, 0, 0]}>
          <planeGeometry args={[0.88, 0.26]} />
          <meshBasicMaterial map={labelTex} transparent depthWrite={false} />
        </mesh>
      )}
    </group>
  );
}

function WildColorOrbs3D({
  locale,
  onPickColor,
  onCancel,
}: {
  locale: 'id' | 'en';
  onPickColor: (color: CardColor) => void;
  onCancel: () => void;
}) {
  return (
    <group position={DISCARD_POS}>
      {/* Subtle brass arc rail linking the four color orbs */}
      <mesh position={[0, 0.36, 0.08]} rotation={[0, 0, Math.PI * 0.18]}>
        <torusGeometry args={[1.36, 0.022, 10, 48, Math.PI * 0.64]} />
        <meshStandardMaterial
          color={BRASS_COLOR}
          metalness={0.85}
          roughness={0.24}
          transparent
          opacity={0.72}
        />
      </mesh>

      {CARD_COLORS.map((col, idx) => (
        <WildColorOrbItem
          key={col}
          color={col}
          index={idx}
          position={WILD_ORB_OFFSETS[idx]!}
          label={COLOR_LABELS[locale][col]}
          onPick={onPickColor}
        />
      ))}

      {/* Compact 3D Cancel button angled directly at the player beneath the orbs */}
      <DiegeticButton3D
        position={[0, 0.7, 0.52]}
        rotation={[0.95, 0, 0]}
        width={1.08}
        depth={0.42}
        height={0.12}
        label={locale === 'en' ? 'CANCEL' : 'BATAL'}
        variant="walnut"
        onClick={onCancel}
      />
    </group>
  );
}

/* -------------------------------------------------------------------------- */
/*                           First-Person Hand 3D                             */
/* -------------------------------------------------------------------------- */

function HandCard3D({
  card,
  index,
  visibleCount,
  isPlayable,
  isMyTurn,
  isSelected,
  cardBackTex,
  onPlayCard,
}: {
  card: ClashCard;
  index: number;
  visibleCount: number;
  isPlayable: boolean;
  isMyTurn: boolean;
  isSelected: boolean;
  cardBackTex: THREE.CanvasTexture | null;
  onPlayCard: (card: ClashCard) => void;
}) {
  const [hovered, setHovered] = useState(false);
  const animRef = useRef<THREE.Group | null>(null);
  const rimMatRef = useRef<THREE.MeshBasicMaterial | null>(null);

  const cardTex = useMemo(() => getClashCardTexture(card, undefined, 'hand'), [card]);

  const norm = visibleCount <= 1 ? 0 : index / (visibleCount - 1) - 0.5;
  const step =
    visibleCount <= 1
      ? 0
      : visibleCount <= 5
        ? 0.68
        : visibleCount <= 7
          ? 0.59
          : visibleCount === 8
            ? 0.53
            : visibleCount === 9
              ? 0.48
              : 0.44;
  const maxFanAngle = Math.min(0.28, Math.max(0, (visibleCount - 1) * 0.036));
  const x = norm * step * Math.max(0, visibleCount - 1);
  const arcY = (0.25 - norm * norm) * 0.18;
  const arcZ = -norm * norm * 0.28 + index * 0.016;
  const fanRotZ = -norm * maxFanAngle;

  const interactive = isMyTurn && isPlayable;
  const tintColor = !isMyTurn ? '#eae6de' : isPlayable ? '#ffffff' : '#949088';

  useEffect(() => {
    if (!hovered || !interactive || typeof document === 'undefined') return undefined;
    document.body.style.cursor = 'pointer';
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, [hovered, interactive]);

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.05);
    const alpha = 1 - Math.exp(-16 * dt);

    if (animRef.current) {
      const lifted = isSelected || (hovered && interactive);
      const goalY = isSelected ? 0.32 : hovered && interactive ? 0.24 : 0;
      const goalZ = isSelected ? 0.3 : hovered && interactive ? 0.24 : 0;
      const goalRotZ = lifted ? 0 : fanRotZ;
      const goalScale = isSelected ? 1.1 : hovered && interactive ? 1.07 : 1;

      animRef.current.position.y += (goalY - animRef.current.position.y) * alpha;
      animRef.current.position.z += (goalZ - animRef.current.position.z) * alpha;
      animRef.current.rotation.z += (goalRotZ - animRef.current.rotation.z) * alpha;
      const nextScale = animRef.current.scale.x + (goalScale - animRef.current.scale.x) * alpha;
      animRef.current.scale.set(nextScale, nextScale, nextScale);
    }

    if (rimMatRef.current) {
      const pulse = 0.5 + 0.5 * Math.sin(clock.getElapsedTime() * 4.5 + index * 0.4);
      rimMatRef.current.opacity = isSelected
        ? 0.96
        : hovered && interactive
          ? 0.92
          : 0.48 + pulse * 0.34;
    }
  });

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (interactive) {
      onPlayCard(card);
    }
  };

  return (
    <group position={[x, arcY, arcZ]}>
      {/* Animated inner card holder — NEVER bind JSX position/rotation/scale on animRef */}
      <group
        ref={animRef}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHovered(true);
        }}
        onPointerOut={(e) => {
          e.stopPropagation();
          setHovered(false);
        }}
        onClick={handleClick}
      >
        {/* Crisp brass/emerald rim glow for legal plays */}
        {isMyTurn && isPlayable && (
          <mesh position={[0, 0, -HAND_CARD_THICKNESS / 2 - 0.005]}>
            <planeGeometry args={[HAND_CARD_W + 0.068, HAND_CARD_H + 0.068]} />
            <meshBasicMaterial
              ref={rimMatRef}
              color={isSelected ? '#fde047' : hovered ? '#fbbf24' : '#34d399'}
              transparent
              opacity={0.72}
              side={THREE.DoubleSide}
              depthWrite={false}
            />
          </mesh>
        )}

        <mesh castShadow receiveShadow>
          <boxGeometry args={[HAND_CARD_W, HAND_CARD_H, HAND_CARD_THICKNESS]} />
          <meshStandardMaterial attach="material-0" color={isPlayable && isMyTurn ? '#f3e5b8' : '#b8b4ac'} roughness={0.44} />
          <meshStandardMaterial attach="material-1" color={isPlayable && isMyTurn ? '#f3e5b8' : '#b8b4ac'} roughness={0.44} />
          <meshStandardMaterial attach="material-2" color={isPlayable && isMyTurn ? '#f3e5b8' : '#b8b4ac'} roughness={0.44} />
          <meshStandardMaterial attach="material-3" color={isPlayable && isMyTurn ? '#f3e5b8' : '#b8b4ac'} roughness={0.44} />
          {/* Front card face (+Z) directly facing seated player */}
          <meshStandardMaterial
            attach="material-4"
            map={cardTex ?? undefined}
            color={tintColor}
            emissive={
              isSelected
                ? '#facc15'
                : hovered && interactive
                  ? '#fbbf24'
                  : isMyTurn && isPlayable
                    ? '#10b981'
                    : '#000000'
            }
            emissiveIntensity={
              isSelected ? 0.24 : hovered && interactive ? 0.16 : isMyTurn && isPlayable ? 0.06 : 0
            }
            roughness={0.32}
            metalness={0.06}
          />
          {/* Card back (-Z) */}
          <meshStandardMaterial
            attach="material-5"
            map={cardBackTex ?? undefined}
            color="#d8d4cc"
            roughness={0.45}
            metalness={0.08}
          />
        </mesh>
      </group>
    </group>
  );
}

function FirstPersonHand3D({
  cards,
  playableIds,
  isMyTurn,
  pendingWildCardId,
  onPlayCard,
}: {
  cards: ClashCard[];
  playableIds: Set<string>;
  isMyTurn: boolean;
  pendingWildCardId: string | null;
  onPlayCard: (card: ClashCard) => void;
}) {
  const [scrollOffset, setScrollOffset] = useState(0);
  const cardBackTex = useMemo(() => createCardBackTexture('#0f3d56', '#fbbf24'), []);

  const needsPaging = cards.length > HAND_OVERLAP_THRESHOLD;
  const maxOffset = needsPaging ? Math.max(0, cards.length - HAND_PAGE_SIZE) : 0;
  const effectiveOffset = needsPaging ? Math.min(scrollOffset, maxOffset) : 0;

  useEffect(() => {
    if (scrollOffset > maxOffset) {
      setScrollOffset(maxOffset);
    }
  }, [maxOffset, scrollOffset]);

  const visibleCards = useMemo(
    () => (needsPaging ? cards.slice(effectiveOffset, effectiveOffset + HAND_PAGE_SIZE) : cards),
    [cards, effectiveOffset, needsPaging],
  );

  if (cards.length === 0) return null;

  const remainingRight = Math.max(0, cards.length - (effectiveOffset + HAND_PAGE_SIZE));

  return (
    <group name="first-person-hand">
      {/* Curved arc of 3D cards held right in front of the player's eyes */}
      <group position={[0, HAND_BASE_Y, HAND_BASE_Z]} rotation={[HAND_TILT_X, 0, 0]}>
        {visibleCards.map((card, idx) => (
          <HandCard3D
            key={card.id}
            card={card}
            index={idx}
            visibleCount={visibleCards.length}
            isPlayable={playableIds.has(card.id)}
            isMyTurn={isMyTurn}
            isSelected={pendingWildCardId === card.id}
            cardBackTex={cardBackTex}
            onPlayCard={onPlayCard}
          />
        ))}
      </group>

      {/* Sleek flanking DiegeticButton3D scroll arrows when holding > 10 cards */}
      {needsPaging && (
        <>
          <DiegeticButton3D
            position={[-2.74, HAND_BASE_Y - 0.02, HAND_BASE_Z - 0.04]}
            rotation={[0.95, 0.14, 0]}
            width={0.58}
            depth={0.54}
            height={0.14}
            label="◀"
            sublabel={effectiveOffset > 0 ? String(effectiveOffset) : undefined}
            variant="walnut"
            disabled={effectiveOffset <= 0}
            onClick={() => setScrollOffset((o) => Math.max(0, o - 3))}
          />
          <DiegeticButton3D
            position={[2.74, HAND_BASE_Y - 0.02, HAND_BASE_Z - 0.04]}
            rotation={[0.95, -0.14, 0]}
            width={0.58}
            depth={0.54}
            height={0.14}
            label="▶"
            sublabel={remainingRight > 0 ? String(remainingRight) : undefined}
            variant="walnut"
            disabled={effectiveOffset >= maxOffset}
            onClick={() => setScrollOffset((o) => Math.min(maxOffset, o + 3))}
          />
        </>
      )}
    </group>
  );
}

/* -------------------------------------------------------------------------- */
/*                          Physical Rim Controls                             */
/* -------------------------------------------------------------------------- */

function ClashBellButton3D({
  locale,
  onCallClash,
}: {
  locale: 'id' | 'en';
  onCallClash: () => void;
}) {
  const bellRef = useRef<THREE.Mesh | null>(null);

  useFrame(({ clock }) => {
    if (!bellRef.current) return;
    const pulse = 0.5 + 0.5 * Math.sin(clock.getElapsedTime() * 6);
    bellRef.current.scale.setScalar(1 + pulse * 0.04);
  });

  return (
    <group position={[3.42, 0.02, 0.45]} rotation={[0, -0.26, 0]}>
      {/* Physical gleaming antique brass call bell beside the CLASH! plate */}
      <group position={[0, 0, -0.56]} onClick={(e) => { e.stopPropagation(); onCallClash(); }}>
        <mesh position={[0, 0.03, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.28, 0.31, 0.06, 20]} />
          <meshStandardMaterial color="#2a1910" roughness={0.5} metalness={0.2} />
        </mesh>
        <mesh ref={bellRef} position={[0, 0.06, 0]} castShadow>
          <sphereGeometry args={[0.23, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshStandardMaterial
            color="#e8c25c"
            emissive="#d4af37"
            emissiveIntensity={0.28}
            metalness={0.88}
            roughness={0.2}
          />
        </mesh>
        <mesh position={[0, 0.295, 0]} castShadow>
          <cylinderGeometry args={[0.048, 0.056, 0.045, 14]} />
          <meshStandardMaterial color="#fff1c1" metalness={0.92} roughness={0.18} />
        </mesh>
      </group>

      <DiegeticButton3D
        position={[0, 0, 0]}
        width={1.62}
        depth={0.68}
        height={0.18}
        label="CLASH!"
        sublabel={locale === 'en' ? 'Call now' : 'Teriak!'}
        variant="gold"
        active
        onClick={onCallClash}
      />
    </group>
  );
}

/* -------------------------------------------------------------------------- */
/*                           Main 3D Scene Export                             */
/* -------------------------------------------------------------------------- */

export interface ColorClashScene3DProps {
  view: ColorClashPlayerView;
  locale: 'id' | 'en';
  isSpectator: boolean;
  isMyTurn: boolean;
  playableIds?: Set<string>;
  pendingWildCardId?: string | null;
  recenterKey?: number;
  showClashButton?: boolean;
  catchablePlayer?: ColorClashPublicPlayer | null;
  onDraw: () => void;
  onPlayCard?: (card: ClashCard) => void;
  onPickWildColor?: (color: CardColor) => void;
  onCancelWild?: () => void;
  onCallClash?: () => void;
  onCatchClash?: (targetPlayerId: string) => void;
  fallback: React.ReactNode;
  onWebGLContextLost?: () => void;
}

export function ColorClashScene3D({
  view,
  locale,
  isSpectator,
  isMyTurn,
  playableIds,
  pendingWildCardId = null,
  recenterKey,
  showClashButton = false,
  catchablePlayer = null,
  onDraw,
  onPlayCard,
  onPickWildColor,
  onCancelWild,
  onCallClash,
  onCatchClash,
  fallback,
  onWebGLContextLost,
}: ColorClashScene3DProps) {
  const orderedOpponents = useMemo(() => getOrderedOpponents(view), [view]);
  const seatPlacements = useMemo(() => computeSeatPlacements(orderedOpponents), [orderedOpponents]);
  const effectivePlayableIds = useMemo(() => playableIds ?? new Set<string>(), [playableIds]);
  const mustDraw = isMyTurn && effectivePlayableIds.size === 0;

  return (
    <TabletopCanvas
      showCafeRoom={true}
      recenterKey={recenterKey}
      cameraPosition={[0, 4.9, 6.2]}
      cameraTarget={[0, 0.45, -0.35]}
      fov={44}
      backgroundColor="#120b08"
      fogNear={16}
      fogFar={38}
      minPolarAngle={0.34}
      maxPolarAngle={1.12}
      minAzimuthAngle={-0.68}
      maxAzimuthAngle={0.68}
      minDistance={3.8}
      maxDistance={13.5}
      height="clamp(480px, calc(100dvh - 156px), 760px)"
      minHeight={420}
      fallback={fallback}
      onPointerMissed={() => {
        if (pendingWildCardId && onCancelWild) {
          onCancelWild();
        }
      }}
      onWebGLContextLost={onWebGLContextLost}
      style={{
        borderRadius: 20,
        border: '1px solid rgba(226, 180, 90, 0.28)',
        boxShadow: '0 20px 48px rgba(0, 0, 0, 0.58)',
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
          mustDraw={mustDraw}
          locale={locale}
          onDraw={onDraw}
        />

        <DiscardPile3D
          topCard={view.topCard}
          currentColor={view.currentColor}
          locale={locale}
        />

        {/* 4 glowing 3D Wild Color Orbs hovering above the discard pile */}
        {isMyTurn && pendingWildCardId && onPickWildColor && onCancelWild && (
          <WildColorOrbs3D
            locale={locale}
            onPickColor={onPickWildColor}
            onCancel={onCancelWild}
          />
        )}

        {/* Opponent seats with diegetic walnut/brass plaques */}
        {seatPlacements.map((placement) => (
          <OpponentSeat3D
            key={placement.player.playerId}
            placement={placement}
            isActiveTurn={placement.player.playerId === view.currentTurnPlayerId}
            isCatchable={!isSpectator && view.catchablePlayerId === placement.player.playerId}
            locale={locale}
          />
        ))}

        {/* Physical 3D brass CLASH! bell on front-right rim */}
        {!isSpectator && showClashButton && onCallClash && (
          <ClashBellButton3D locale={locale} onCallClash={onCallClash} />
        )}

        {/* Physical 3D coral CATCH! button on front-left rim */}
        {!isSpectator && catchablePlayer && onCatchClash && (
          <DiegeticButton3D
            position={[-3.42, 0.02, 0.45]}
            rotation={[0, 0.26, 0]}
            width={1.72}
            depth={0.68}
            height={0.18}
            label="CATCH!"
            sublabel={catchablePlayer.nickname}
            variant="coral"
            active
            onClick={() => onCatchClash(catchablePlayer.playerId)}
          />
        )}

        {/* Real 3D first-person card hand held right in front of the player's eyes */}
        {!isSpectator && view.phase === 'playing' && onPlayCard && (
          <FirstPersonHand3D
            cards={view.myHand}
            playableIds={effectivePlayableIds}
            isMyTurn={isMyTurn}
            pendingWildCardId={pendingWildCardId}
            onPlayCard={onPlayCard}
          />
        )}
      </TabletopSurface>
    </TabletopCanvas>
  );
}
