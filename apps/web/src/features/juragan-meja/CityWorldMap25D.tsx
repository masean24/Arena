'use client';

import React, { useMemo } from 'react';
import {
  formatRupiah,
  getCafeCityDef,
  getCafeTierDef,
  getCentralKitchenLevelDef,
  getDistrictsForCity,
  type CafeBranchState,
  type CafeCityId,
  type CafeDistrictDef,
  type CafeDistrictId,
  type CentralKitchenState,
  type DuelChallenge,
  type OwnedAssetState,
  type SecondFloorRoomType,
  type SupporterCosmeticId,
} from '@arenaverse/config';

export interface CityWorldMapProps {
  activeCityId: CafeCityId;
  activeBranchId: CafeDistrictId;
  branches: CafeBranchState[];
  assets: OwnedAssetState[];
  centralKitchen: CentralKitchenState;
  activeGuestsCountByBranch?: Record<string, number>;
  pendingDuel?: DuelChallenge | null;
  enabledCosmetics: SupporterCosmeticId[];
  locale: 'id' | 'en';
  onSelectBranch: (districtId: CafeDistrictId) => void;
  onBuyBranch: (districtId: CafeDistrictId) => void;
  onOpenSupplyChain: () => void;
  onOpenFloor2?: (districtId: CafeDistrictId) => void;
}

interface LotCoord {
  x: number;
  y: number;
}

// Spaciously separated isometric lot anchors on 1120x620 canvas so roofs & floating badges never collide
const LOT_COORDS: Record<0 | 1 | 2 | 3, LotCoord> = {
  0: { x: 326, y: 428 }, // West-South
  1: { x: 486, y: 206 }, // North-Center
  2: { x: 808, y: 214 }, // East-North
  3: { x: 794, y: 434 }, // South-East
};

const CK_POS: LotCoord = { x: 146, y: 314 };
const PLAZA_POS: LotCoord = { x: 566, y: 328 };

// Smooth closed road loop path shared by asphalt rendering & delivery vehicle motion
const ROAD_LOOP_PATH =
  'M 214 328 C 214 252, 344 256, 424 268 C 510 280, 622 280, 718 268 C 824 254, 898 272, 898 332 C 898 394, 818 398, 706 388 C 612 380, 520 380, 422 388 C 312 398, 214 396, 214 328 Z';

function formatShortRp(amount: number): string {
  if (amount <= 0) return 'GRATIS';
  if (amount >= 1_000_000) {
    const jt = amount / 1_000_000;
    const str = Number.isInteger(jt) ? jt.toFixed(0) : jt.toFixed(2).replace(/0$/, '');
    return `Rp ${str.replace('.', ',')}jt`;
  }
  return `Rp ${Math.round(amount / 1000)}rb`;
}

function shortDistrictLabel(district: CafeDistrictDef, locale: 'id' | 'en'): string {
  const full = district.name[locale];
  return full.length > 16 ? `${full.slice(0, 15)}…` : full;
}

function isoDiamond(cx: number, cy: number, rx: number, ry: number): string {
  return `${cx},${cy - ry} ${cx + rx},${cy} ${cx},${cy + ry} ${cx - rx},${cy}`;
}

function isoPrism(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  height: number,
): { top: string; left: string; right: string } {
  const ty = cy - height;
  return {
    top: `${cx},${ty - ry} ${cx + rx},${ty} ${cx},${ty + ry} ${cx - rx},${ty}`,
    left: `${cx - rx},${ty} ${cx},${ty + ry} ${cx},${cy + ry} ${cx - rx},${cy}`,
    right: `${cx},${ty + ry} ${cx + rx},${ty} ${cx + rx},${cy} ${cx},${cy + ry}`,
  };
}

function handleKeyActivate(e: React.KeyboardEvent, action: () => void) {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    action();
  }
}

function roomWindowColor(type?: SecondFloorRoomType): string {
  if (type === 'gaming-booth') return '#7ADDD6';
  if (type === 'vip-boardgame') return '#F6CA6E';
  if (type === 'kos-ac') return '#AEE8FF';
  return '#FFD894';
}

function CozyTree({
  x,
  y,
  scale = 1,
  variant = 'emerald',
}: {
  x: number;
  y: number;
  scale?: number;
  variant?: 'emerald' | 'beringin' | 'palm' | 'pine';
}) {
  if (variant === 'palm') {
    return (
      <g transform={`translate(${x}, ${y}) scale(${scale})`}>
        <ellipse cx="2" cy="2" rx="12" ry="5" fill="#0B0F0C" opacity="0.32" />
        <path
          d="M 0 2 Q 4 -18 9 -36"
          fill="none"
          stroke="#6A452C"
          strokeWidth="5"
          strokeLinecap="round"
        />
        <path
          d="M 9 -36 Q -8 -44 -20 -32 Q -6 -34 9 -36 Z"
          fill="#2B7A4B"
          stroke="#194B2D"
          strokeWidth="0.6"
        />
        <path
          d="M 9 -36 Q 24 -48 36 -36 Q 22 -34 9 -36 Z"
          fill="#35945A"
          stroke="#194B2D"
          strokeWidth="0.6"
        />
        <path
          d="M 9 -36 Q -2 -54 -14 -50 Q 2 -44 9 -36 Z"
          fill="#3CA665"
        />
        <path
          d="M 9 -36 Q 24 -30 30 -16 Q 16 -26 9 -36 Z"
          fill="#246B40"
        />
        <circle cx="8" cy="-34" r="2.2" fill="#7D4F28" />
        <circle cx="12" cy="-33" r="2" fill="#6B4220" />
      </g>
    );
  }

  if (variant === 'pine') {
    return (
      <g transform={`translate(${x}, ${y}) scale(${scale})`}>
        <ellipse cx="0" cy="2" rx="12" ry="5" fill="#0B0F0C" opacity="0.34" />
        <rect x="-2.5" y="-8" width="5" height="10" rx="1" fill="#5A3924" />
        <polygon points="0,-38 -15,-14 15,-14" fill="#1D5A44" />
        <polygon points="0,-46 -11,-24 11,-24" fill="#277558" />
        <polygon points="0,-52 -7,-35 7,-35" fill="#328F6D" />
      </g>
    );
  }

  const canopyDark = variant === 'beringin' ? '#1E4C2E' : '#1E5438';
  const canopyMid = variant === 'beringin' ? '#2A6B3E' : '#2A754C';
  const canopyHi = variant === 'beringin' ? '#3B8A50' : '#3C9B63';

  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      <ellipse cx="0" cy="3" rx="16" ry="7" fill="#090D0A" opacity="0.32" />
      <rect x="-3" y="-12" width="6" height="14" rx="2" fill="#5E3C24" />
      {variant === 'beringin' && (
        <>
          <line x1="-8" y1="-16" x2="-10" y2="-2" stroke="#4D301C" strokeWidth="1.4" opacity="0.7" />
          <line x1="8" y1="-16" x2="10" y2="-2" stroke="#4D301C" strokeWidth="1.4" opacity="0.7" />
        </>
      )}
      <circle cx="-9" cy="-18" r="11" fill={canopyDark} />
      <circle cx="9" cy="-17" r="11" fill={canopyDark} />
      <circle cx="0" cy="-26" r="13" fill={canopyMid} />
      <circle cx="-4" cy="-30" r="8" fill={canopyHi} opacity="0.9" />
      <circle cx="6" cy="-21" r="6" fill={canopyHi} opacity="0.5" />
    </g>
  );
}

function StreetLamp({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x}, ${y})`}>
      <ellipse cx="0" cy="1" rx="5" ry="2.2" fill="#090705" opacity="0.4" />
      <line x1="0" y1="0" x2="0" y2="-26" stroke="#2B211A" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="0" cy="-27" r="14" fill="url(#cw-lamp-glow)" />
      <circle cx="0" cy="-27" r="3" fill="#FFF0C4" />
    </g>
  );
}

function CentralLandmark({ cityId }: { cityId: CafeCityId }) {
  const { x, y } = PLAZA_POS;

  if (cityId === 'jogja') {
    return (
      <g transform={`translate(${x}, ${y})`}>
        {/* Heritage octagonal stone plaza */}
        <polygon points={isoDiamond(0, 0, 74, 34)} fill="#685341" stroke="#3B2C20" strokeWidth="2" />
        <polygon points={isoDiamond(0, -1, 62, 28)} fill="#8A6E53" stroke="#E2B45A" strokeWidth="1.2" strokeOpacity="0.6" />
        <polygon points={isoDiamond(0, -2, 38, 17)} fill="#4E3B2B" stroke="#D98E4B" strokeWidth="1" />

        {/* Tugu Jogja stepped base */}
        <g transform="translate(0, -4)">
          <polygon points={isoPrism(0, 0, 20, 10, 12).top} fill="#EAE0CE" />
          <polygon points={isoPrism(0, 0, 20, 10, 12).left} fill="#CFC0A6" />
          <polygon points={isoPrism(0, 0, 20, 10, 12).right} fill="#B2A086" />

          <polygon points={isoPrism(0, -12, 13, 6.5, 16).top} fill="#F5ECD9" />
          <polygon points={isoPrism(0, -12, 13, 6.5, 16).left} fill="#DED1B8" />
          <polygon points={isoPrism(0, -12, 13, 6.5, 16).right} fill="#C2B194" />

          {/* Iconic white-gold obelisk spire */}
          <polygon points="-7,-28 7,-28 4,-66 -4,-66" fill="#FAF2E1" stroke="#C8B696" strokeWidth="0.6" />
          <polygon points="0,-28 7,-28 4,-66 0,-66" fill="#E0D2B8" />
          <polygon points="-5,-66 5,-66 0,-84" fill="url(#cw-gold-spire)" />
          <circle cx="0" cy="-86" r="2.8" fill="#FFF3C6" />
          <circle cx="0" cy="-70" r="28" fill="url(#cw-lamp-glow)" opacity="0.55" />
        </g>

        {/* Warm angkringan lantern glow & beringin mini shrubs */}
        <circle cx="-42" cy="-2" r="10" fill="url(#cw-lamp-glow)" opacity="0.65" />
        <rect x="-48" y="-6" width="12" height="7" rx="1.5" fill="#7D4927" stroke="#E2B45A" strokeWidth="0.8" />
        <circle cx="44" cy="-2" r="10" fill="url(#cw-lamp-glow)" opacity="0.65" />
        <rect x="38" y="-6" width="12" height="7" rx="1.5" fill="#7D4927" stroke="#E2B45A" strokeWidth="0.8" />
        <CozyTree x={-56} y={-20} scale={0.78} variant="beringin" />
        <CozyTree x={58} y={-18} scale={0.76} variant="beringin" />
      </g>
    );
  }

  if (cityId === 'bali') {
    return (
      <g transform={`translate(${x}, ${y})`}>
        {/* Sandstone mosaic courtyard */}
        <polygon points={isoDiamond(0, 0, 76, 35)} fill="#6B5C4E" stroke="#3D3127" strokeWidth="2" />
        <polygon points={isoDiamond(0, -1, 62, 28)} fill="#877360" stroke="#E2B45A" strokeWidth="1" strokeOpacity="0.55" />
        {/* Turquoise lotus pool */}
        <ellipse cx="0" cy="4" rx="28" ry="12" fill="#1E7B8C" stroke="#D9C5A3" strokeWidth="2.5" />
        <ellipse cx="0" cy="4" rx="20" ry="8" fill="#3CB8B0" opacity="0.48" className="cw-ripple" />
        <circle cx="-6" cy="5" r="2.6" fill="#F6B8C8" />
        <circle cx="8" cy="2" r="2.2" fill="#F6B8C8" />

        {/* Candi Bentar split gate */}
        <g transform="translate(0, -14)">
          {/* Left half */}
          <polygon points="-32,2 -14,2 -14,-50 -20,-50 -22,-36 -27,-36 -28,-22 -32,-22" fill="#B5936F" stroke="#5A422D" strokeWidth="1" />
          <polygon points="-24,2 -14,2 -14,-50 -20,-50 -22,-36 -24,-36" fill="#D4B28C" />
          {/* Right half */}
          <polygon points="14,2 32,2 32,-22 28,-22 27,-36 22,-36 20,-50 14,-50" fill="#9E7B57" stroke="#5A422D" strokeWidth="1" />
          <polygon points="14,2 24,2 24,-36 22,-36 20,-50 14,-50" fill="#C4A07A" />
          {/* Subtle golden halo between gate halves */}
          <ellipse cx="0" cy="-24" rx="16" ry="20" fill="url(#cw-lamp-glow)" opacity="0.35" />
        </g>

        <CozyTree x={-56} y={-8} scale={0.78} variant="palm" />
        <CozyTree x={58} y={-6} scale={0.82} variant="palm" />
      </g>
    );
  }

  // Nusantara: lush emerald park plaza & monument fountain
  return (
    <g transform={`translate(${x}, ${y})`}>
      <polygon points={isoDiamond(0, 0, 76, 35)} fill="#36593C" stroke="#1E3522" strokeWidth="2" />
      <polygon points={isoDiamond(0, -1, 63, 29)} fill="#49704D" stroke="#A69578" strokeWidth="2" />
      <polygon points={isoDiamond(0, -2, 46, 21)} fill="#7A6B56" stroke="#E2B45A" strokeWidth="1" strokeOpacity="0.45" />

      {/* Circular stone fountain */}
      <ellipse cx="0" cy="0" rx="28" ry="13" fill="#B5A48C" stroke="#6B5A44" strokeWidth="1.8" />
      <ellipse cx="0" cy="-1" rx="22" ry="9.5" fill="#2A8A9C" />
      <ellipse cx="0" cy="-1" rx="16" ry="6.5" fill="#5ED2DF" opacity="0.45" className="cw-ripple" />
      {/* Center fountain spire */}
      <rect x="-4" y="-22" width="8" height="21" rx="2" fill="#CFC1AC" />
      <ellipse cx="0" cy="-22" rx="9" ry="4" fill="#E3D7C4" />
      <path d="M 0 -24 Q -10 -18 -14 -4" fill="none" stroke="#9EF0FA" strokeWidth="1.5" opacity="0.8" />
      <path d="M 0 -24 Q 10 -18 14 -4" fill="none" stroke="#9EF0FA" strokeWidth="1.5" opacity="0.8" />
      <circle cx="0" cy="-26" r="3" fill="#E6FCFF" />

      {/* Tiny benches & cozy trees */}
      <rect x="-50" y="2" width="14" height="4.5" rx="1.5" fill="#6F4729" />
      <rect x="36" y="-8" width="14" height="4.5" rx="1.5" fill="#6F4729" />
      <CozyTree x={-52} y={-14} scale={0.72} variant="emerald" />
      <CozyTree x={54} y={10} scale={0.72} variant="emerald" />
    </g>
  );
}

function CityBackdropAndGround({ cityId }: { cityId: CafeCityId }) {
  const city = getCafeCityDef(cityId);

  return (
    <g>
      {/* Sky */}
      <rect x="0" y="0" width="1120" height="620" fill={`url(#cw-sky-${cityId})`} />

      {/* Ambient horizon glow */}
      <ellipse
        cx="560"
        cy="176"
        rx="540"
        ry="150"
        fill={
          cityId === 'bali'
            ? '#F69A5A'
            : cityId === 'jogja'
              ? '#D98E4B'
              : '#3CB8B0'
        }
        opacity="0.14"
      />

      {/* Twinkling stars */}
      {[
        [92, 42],
        [184, 28],
        [298, 56],
        [412, 24],
        [634, 34],
        [720, 18],
        [884, 48],
        [986, 26],
        [1048, 72],
      ].map(([sx, sy], i) => (
        <circle
          key={i}
          cx={sx}
          cy={sy}
          r={i % 2 === 0 ? 1.5 : 1.1}
          fill="#FFF3D6"
          opacity={0.45 + (i % 3) * 0.16}
        />
      ))}

      {/* City-specific North horizon scenery */}
      {cityId === 'nusantara' && (
        <g opacity="0.82">
          {/* Soft twilight skyline silhouettes */}
          {[
            [68, 86, 44, 96],
            [118, 62, 36, 120],
            [162, 98, 42, 84],
            [240, 112, 34, 70],
            [860, 102, 42, 80],
            [908, 56, 48, 126],
            [962, 82, 44, 100],
            [1014, 108, 38, 74],
          ].map(([bx, by, bw, bh], i) => (
            <g key={i}>
              <rect x={bx} y={by} width={bw} height={bh} rx="3" fill="#182026" />
              <rect x={bx + 8} y={by + 16} width="6" height="8" rx="1" fill="#E2B45A" opacity="0.45" />
              <rect x={bx + 20} y={by + 28} width="6" height="8" rx="1" fill="#3CB8B0" opacity="0.38" />
              <rect x={bx + 10} y={by + 46} width="6" height="8" rx="1" fill="#E2B45A" opacity="0.35" />
            </g>
          ))}
        </g>
      )}

      {cityId === 'jogja' && (
        <g opacity="0.9">
          {/* Gentle Kaliurang hills & iconic volcanic cone silhouette */}
          <path
            d="M 0 185 Q 150 112 310 156 Q 430 116 560 72 Q 690 116 820 154 Q 980 108 1120 176 L 1120 220 L 0 220 Z"
            fill="#283526"
          />
          <path
            d="M 0 198 Q 190 138 390 178 Q 570 124 760 174 Q 960 132 1120 188 L 1120 230 L 0 230 Z"
            fill="#32442C"
          />
          {/* Subtle terracotta mist */}
          <ellipse cx="560" cy="148" rx="340" ry="26" fill="#F0B77A" opacity="0.08" />
        </g>
      )}

      {cityId === 'bali' && (
        <g>
          {/* Warm sunset sun disk */}
          <circle cx="910" cy="96" r="46" fill="url(#cw-bali-sun)" opacity="0.72" />
          {/* Terraced emerald Ubud rice paddies in the north */}
          <path d="M 0 178 Q 220 116 440 162 Q 680 110 900 158 Q 1030 126 1120 164 L 1120 220 L 0 220 Z" fill="#1D4A2E" />
          <path d="M 0 190 Q 210 138 430 174 Q 680 134 900 172 Q 1030 144 1120 178 L 1120 225 L 0 225 Z" fill="#2A693A" />
          <path d="M 0 202 Q 210 158 420 188 Q 680 154 890 186 Q 1020 160 1120 192 L 1120 230 L 0 230 Z" fill="#3B8747" />
          <path d="M 0 190 Q 210 138 430 174 Q 680 134 900 172 Q 1030 144 1120 178" fill="none" stroke="#92EC90" strokeWidth="1.2" opacity="0.42" />
        </g>
      )}

      {/* Extruded 2.5D tabletop miniature diorama ground slab */}
      {/* Bottom drop shadow */}
      <rect x="44" y="168" width="1032" height="422" rx="46" fill="#070504" opacity="0.55" />
      {/* Earth/stone slab thickness rim */}
      <rect x="38" y="162" width="1044" height="420" rx="44" fill="#271D17" stroke="#150F0B" strokeWidth="2.5" />
      {/* Main walkable green neighborhood surface */}
      <rect x="38" y="146" width="1044" height="410" rx="44" fill={`url(#cw-ground-${cityId})`} stroke={city.theme.accent} strokeOpacity="0.35" strokeWidth="2" />

      {/* Subtle grass/park texture patches */}
      <ellipse cx="290" cy="200" rx="88" ry="30" fill="#FFFFFF" opacity="0.03" />
      <ellipse cx="950" cy="260" rx="74" ry="44" fill="#FFFFFF" opacity="0.03" />
      <ellipse cx="566" cy="462" rx="140" ry="26" fill="#FFFFFF" opacity="0.025" />

      {/* South Waterfront / Canal / Beach Boardwalk strip */}
      <g>
        <clipPath id="cw-slab-clip">
          <rect x="38" y="146" width="1044" height="410" rx="44" />
        </clipPath>
        <g clipPath="url(#cw-slab-clip)">
          {cityId === 'bali' ? (
            <>
              {/* Warm sand edge */}
              <path d="M 0 502 Q 280 486 560 506 Q 840 488 1120 500 L 1120 580 L 0 580 Z" fill="#C9A878" opacity="0.88" />
              {/* Sparkling ocean water */}
              <path d="M 0 518 Q 280 502 560 520 Q 840 504 1120 516 L 1120 580 L 0 580 Z" fill={`url(#cw-water-${cityId})`} />
              <path d="M 140 528 Q 210 522 280 528 M 470 538 Q 560 530 650 538 M 820 530 Q 900 524 980 530" fill="none" stroke="#B6F4F8" strokeWidth="2" opacity="0.5" />
              {/* Wooden Sanur boardwalk deck */}
              <rect x="460" y="486" width="212" height="18" rx="4" fill="#784E30" stroke="#3F2715" strokeWidth="1.2" />
              {[480, 500, 520, 540, 560, 580, 600, 620, 640].map((px) => (
                <line key={px} x1={px} y1="486" x2={px} y2="504" stroke="#4D301C" strokeWidth="1" />
              ))}
            </>
          ) : (
            <>
              {/* Stone riverfront embankment */}
              <path d="M 0 506 Q 560 492 1120 508 L 1120 580 L 0 580 Z" fill="#5B5048" />
              {/* Canal water */}
              <path d="M 0 516 Q 560 502 1120 518 L 1120 580 L 0 580 Z" fill={`url(#cw-water-${cityId})`} />
              <path d="M 160 534 Q 250 528 340 534 M 500 529 Q 600 523 700 529 M 840 536 Q 920 530 1000 536" fill="none" stroke="#85DCE0" strokeWidth="1.8" opacity="0.4" />
              {/* Cozy wooden pier railing */}
              <rect x="478" y="492" width="176" height="14" rx="3" fill="#6F4A2D" stroke="#3E2817" strokeWidth="1.1" />
              <line x1="486" y1="490" x2="646" y2="490" stroke="#D9B277" strokeWidth="1.6" opacity="0.65" />
            </>
          )}
        </g>
      </g>

      {/* Roadways: sidewalk curb -> asphalt -> center dashed line */}
      <g>
        {/* Spur to Central Kitchen */}
        <path d="M 152 332 L 222 332" stroke="#6E655E" strokeWidth="42" strokeLinecap="round" />
        <path d="M 152 332 L 222 332" stroke={city.theme.road} strokeWidth="32" strokeLinecap="round" />

        {/* Spurs to the 4 lots */}
        <line x1="326" y1="386" x2="326" y2="424" stroke="#6E655E" strokeWidth="34" />
        <line x1="326" y1="386" x2="326" y2="424" stroke={city.theme.road} strokeWidth="24" />
        <line x1="486" y1="224" x2="486" y2="274" stroke="#6E655E" strokeWidth="34" />
        <line x1="486" y1="224" x2="486" y2="274" stroke={city.theme.road} strokeWidth="24" />
        <line x1="808" y1="228" x2="808" y2="272" stroke="#6E655E" strokeWidth="34" />
        <line x1="808" y1="228" x2="808" y2="272" stroke={city.theme.road} strokeWidth="24" />
        <line x1="794" y1="388" x2="794" y2="428" stroke="#6E655E" strokeWidth="34" />
        <line x1="794" y1="388" x2="794" y2="428" stroke={city.theme.road} strokeWidth="24" />

        {/* Main road loop */}
        <path d={ROAD_LOOP_PATH} fill="none" stroke="#6E655E" strokeWidth="44" strokeLinejoin="round" />
        <path id="cw-road-loop" d={ROAD_LOOP_PATH} fill="none" stroke={city.theme.road} strokeWidth="34" strokeLinejoin="round" />
        <path
          d={ROAD_LOOP_PATH}
          fill="none"
          stroke="#F0CB7B"
          strokeOpacity="0.45"
          strokeWidth="2"
          strokeDasharray="10 12"
        />

        {/* Zebra crosswalks near central plaza */}
        {[462, 668].map((cx) => (
          <g key={cx} opacity="0.7">
            <rect x={cx - 3} y="314" width="6" height="4" rx="1" fill="#F7EFE4" />
            <rect x={cx - 3} y="322" width="6" height="4" rx="1" fill="#F7EFE4" />
            <rect x={cx - 3} y="330" width="6" height="4" rx="1" fill="#F7EFE4" />
            <rect x={cx - 3} y="338" width="6" height="4" rx="1" fill="#F7EFE4" />
          </g>
        ))}
      </g>

      {/* Cozy decorative perimeter trees */}
      <CozyTree x={84} y={208} scale={0.9} variant={cityId === 'bali' ? 'palm' : cityId === 'jogja' ? 'beringin' : 'emerald'} />
      <CozyTree x={198} y={196} scale={0.8} variant={cityId === 'bali' ? 'palm' : 'emerald'} />
      <CozyTree x={378} y={182} scale={0.78} variant={cityId === 'jogja' ? 'pine' : 'emerald'} />
      <CozyTree x={644} y={182} scale={0.86} variant={cityId === 'bali' ? 'palm' : cityId === 'jogja' ? 'beringin' : 'emerald'} />
      <CozyTree x={1026} y={214} scale={0.9} variant={cityId === 'bali' ? 'palm' : 'emerald'} />
      <CozyTree x={1012} y={422} scale={0.84} variant={cityId === 'bali' ? 'palm' : 'emerald'} />
      <CozyTree x={198} y={472} scale={0.88} variant={cityId === 'bali' ? 'palm' : cityId === 'jogja' ? 'beringin' : 'emerald'} />
      <CozyTree x={928} y={474} scale={0.86} variant={cityId === 'bali' ? 'palm' : 'emerald'} />
      <CozyTree x={614} y={468} scale={0.76} variant={cityId === 'jogja' ? 'pine' : 'emerald'} />

      {/* Warm streetlights */}
      <StreetLamp x={242} y={376} />
      <StreetLamp x={442} y={288} />
      <StreetLamp x={690} y={286} />
      <StreetLamp x={872} y={378} />
      <StreetLamp x={486} y={398} />
      <StreetLamp x={662} y={402} />
    </g>
  );
}

function CityAssetLandmarks({ assets }: { assets: OwnedAssetState[] }) {
  const owned = new Set(assets.map((a) => a.id));

  return (
    <g>
      {/* Booth Board Game CFD pop-up tent near central plaza */}
      {owned.has('booth-cfd') && (
        <g transform="translate(492, 376)">
          <ellipse cx="0" cy="4" rx="22" ry="9" fill="#090705" opacity="0.32" />
          <line x1="-14" y1="2" x2="-14" y2="-16" stroke="#3B2618" strokeWidth="2" />
          <line x1="14" y1="2" x2="14" y2="-16" stroke="#3B2618" strokeWidth="2" />
          <polygon points="0,-28 -18,-14 18,-14" fill="#E5534B" stroke="#2F1F16" strokeWidth="1" />
          <polygon points="0,-28 -8,-14 8,-14" fill="#F7EFE4" />
          <rect x="-12" y="-6" width="24" height="8" rx="1.5" fill="#C9973C" />
        </g>
      )}

      {/* Kontrakan 3 Pintu rowhouse */}
      {owned.has('kontrakan-3pintu') && (
        <g transform="translate(292, 224)">
          <ellipse cx="0" cy="4" rx="44" ry="18" fill="#090705" opacity="0.3" />
          <polygon points={isoPrism(0, 0, 34, 15, 22).left} fill="#E6D6BE" stroke="#5A422E" strokeWidth="1" />
          <polygon points={isoPrism(0, 0, 34, 15, 22).right} fill="#C9B496" stroke="#5A422E" strokeWidth="1" />
          <polygon points={isoPrism(0, 0, 34, 15, 22).top} fill="#B8563E" stroke="#6E2E20" strokeWidth="1" />
          {/* 3 tiny doors */}
          {[-20, -10, 0].map((dx, i) => (
            <rect key={i} x={dx} y={-9 + i * 4.5} width="5" height="9" fill="#5A3621" />
          ))}
          <text x="0" y="-30" textAnchor="middle" fontSize="8" fontWeight="800" fill="#F0CB7B">
            🏘️
          </text>
        </g>
      )}

      {/* Ruko Sewa commercial shophouse */}
      {owned.has('ruko-sewa') && (
        <g transform="translate(956, 336)">
          <ellipse cx="0" cy="6" rx="42" ry="18" fill="#090705" opacity="0.32" />
          <polygon points={isoPrism(0, 0, 32, 15, 42).left} fill="#3E5C6B" stroke="#1E303A" strokeWidth="1" />
          <polygon points={isoPrism(0, 0, 32, 15, 42).right} fill="#2C4450" stroke="#1E303A" strokeWidth="1" />
          <polygon points={isoPrism(0, 0, 32, 15, 42).top} fill="#E2B45A" stroke="#7A5A1E" strokeWidth="1" />
          <rect x="-22" y="-30" width="8" height="10" rx="1" fill="#FCE6B6" opacity="0.85" />
          <rect x="-10" y="-25" width="8" height="10" rx="1" fill="#FCE6B6" opacity="0.85" />
          <rect x="8" y="-24" width="8" height="10" rx="1" fill="#7ADDD6" opacity="0.8" />
        </g>
      )}

      {/* Villa Board Game Retreat */}
      {owned.has('villa-boardgame') && (
        <g transform="translate(944, 158)">
          <ellipse cx="0" cy="4" rx="44" ry="18" fill="#090705" opacity="0.3" />
          {/* Turquoise mini pool */}
          <ellipse cx="-24" cy="4" rx="14" ry="6" fill="#2BB5C4" stroke="#F7EFE4" strokeWidth="1.2" />
          <polygon points={isoPrism(8, 0, 26, 12, 22).left} fill="#F2E4CE" stroke="#6F4C2F" strokeWidth="1" />
          <polygon points={isoPrism(8, 0, 26, 12, 22).right} fill="#D4C0A1" stroke="#6F4C2F" strokeWidth="1" />
          <polygon points="8,-38 -20,-18 36,-18" fill="#9E4A36" stroke="#4D2116" strokeWidth="1" />
          <rect x="-2" y="-12" width="10" height="8" rx="1" fill="#FFE29E" opacity="0.9" />
        </g>
      )}

      {/* Genset Senyap Pro hub */}
      {owned.has('genset-senyap') && (
        <g transform="translate(106, 418)">
          <ellipse cx="0" cy="3" rx="22" ry="9" fill="#090705" opacity="0.32" />
          <polygon points={isoPrism(0, 0, 16, 8, 16).left} fill="#1EA876" stroke="#0F4D36" strokeWidth="1" />
          <polygon points={isoPrism(0, 0, 16, 8, 16).right} fill="#147A55" stroke="#0F4D36" strokeWidth="1" />
          <polygon points={isoPrism(0, 0, 16, 8, 16).top} fill="#E2B45A" stroke="#6B4D18" strokeWidth="1" />
          <text x="0" y="-12" textAnchor="middle" fontSize="9">
            ⚡
          </text>
        </g>
      )}

      {/* Mesin Roastery / Ruko Gudang roasting chimney near Central Kitchen */}
      {(owned.has('mesin-roastery') || owned.has('ruko-gudang')) && (
        <g transform="translate(222, 258)">
          <polygon points={isoPrism(0, 0, 14, 7, 20).left} fill="#7B432C" stroke="#3D1F13" strokeWidth="0.9" />
          <polygon points={isoPrism(0, 0, 14, 7, 20).right} fill="#5C301E" stroke="#3D1F13" strokeWidth="0.9" />
          <polygon points={isoPrism(0, 0, 14, 7, 20).top} fill="#C9973C" />
          <rect x="-4" y="-34" width="8" height="14" rx="1" fill="#3B2B22" />
          <circle cx="0" cy="-42" r="4" fill="#F7EFE4" opacity="0.35" className="cw-steam" />
          <circle cx="4" cy="-50" r="5" fill="#F7EFE4" opacity="0.22" className="cw-steam" />
        </g>
      )}
    </g>
  );
}

function CentralKitchenBuilding({
  centralKitchen,
  locale,
  onClick,
}: {
  centralKitchen: CentralKitchenState;
  locale: 'id' | 'en';
  onClick: () => void;
}) {
  const { x, y } = CK_POS;
  const levelDef = getCentralKitchenLevelDef(centralKitchen.level);
  const built = centralKitchen.level >= 1;
  const cap = Math.max(1, levelDef.capacity);
  const ratio = built ? Math.max(0, Math.min(1, centralKitchen.pantryStock / cap)) : 0;

  return (
    <g
      transform={`translate(${x}, ${y})`}
      className="cw-interactive"
      role="button"
      tabIndex={0}
      aria-label={
        built
          ? `Central Kitchen Lv.${centralKitchen.level} (${centralKitchen.pantryStock}/${levelDef.capacity})`
          : locale === 'id'
            ? 'Buka Central Kitchen'
            : 'Open Central Kitchen'
      }
      onClick={onClick}
      onKeyDown={(e) => handleKeyActivate(e, onClick)}
    >
      {/* Logistics lot pad */}
      <polygon
        points={isoDiamond(0, 12, 62, 28)}
        fill={built ? '#4C433B' : '#353C31'}
        stroke={built ? '#E2B45A' : '#E2B45A'}
        strokeOpacity={built ? 0.55 : 0.72}
        strokeWidth={built ? 2 : 2}
        strokeDasharray={built ? undefined : '6 5'}
      />

      {!built ? (
        <g transform="translate(0, 4)">
          <polygon points={isoPrism(-14, 4, 14, 7, 10).top} fill="#C9973C" opacity="0.7" />
          <polygon points={isoPrism(-14, 4, 14, 7, 10).left} fill="#8C6324" opacity="0.7" />
          <polygon points={isoPrism(-14, 4, 14, 7, 10).right} fill="#6E4D1B" opacity="0.7" />
          <text x="0" y="-26" textAnchor="middle" fontSize="14">
            🏭
          </text>
          <g transform="translate(0, -56)">
            <rect
              x="-58"
              y="0"
              width="116"
              height="30"
              rx="10"
              fill="#17110C"
              stroke="#E2B45A"
              strokeWidth="1.5"
              strokeDasharray="4 3"
            />
            <text x="0" y="13" textAnchor="middle" fontSize="8.8" fontWeight="800" fill="#F4D28A">
              {locale === 'id' ? 'GUDANG PUSAT' : 'CENTRAL KITCHEN'}
            </text>
            <text x="0" y="24" textAnchor="middle" fontSize="7.8" fill="#62E1B1" fontWeight="700">
              {locale === 'id' ? '+ Buka Gudang' : '+ Build Hub'}
            </text>
          </g>
        </g>
      ) : (
        <g transform="translate(0, 8)">
          {/* Warm brick logistics warehouse */}
          <polygon points={isoPrism(0, 0, 42, 19, 34).left} fill="#7A3E2A" stroke="#36180E" strokeWidth="1.1" />
          <polygon points={isoPrism(0, 0, 42, 19, 34).right} fill="#5C2D1E" stroke="#36180E" strokeWidth="1.1" />
          <polygon points={isoPrism(0, 0, 44, 20, 34).top} fill="#3F322A" stroke="#221914" strokeWidth="1.1" />

          {/* Rolling bay door on front-left */}
          <polygon points="-28,-4 -8,5 -8,-16 -28,-25" fill="#CFC4B4" stroke="#3B2E25" strokeWidth="1" />
          <line x1="-28" y1="-19" x2="-8" y2="-10" stroke="#7A6D60" strokeWidth="1" />
          <line x1="-28" y1="-13" x2="-8" y2="-4" stroke="#7A6D60" strokeWidth="1" />

          {/* Striped warehouse awning */}
          <polygon points="-32,-26 -5,-14 -1,-18 -28,-30" fill="#E5534B" stroke="#2E1A12" strokeWidth="0.7" />
          <polygon points="8,-10 34,-22 30,-26 4,-14" fill="#1EA876" stroke="#123C2B" strokeWidth="0.7" />

          {/* Supply crates on front-right */}
          <rect x="14" y="0" width="9" height="8" rx="1" fill="#C9973C" stroke="#5A3D12" strokeWidth="0.8" />
          <rect x="24" y="-3" width="8" height="7" rx="1" fill="#B5822D" stroke="#5A3D12" strokeWidth="0.8" />

          {/* Roof badge + tiny emerald pantry fill bar */}
          <g transform="translate(0, -82)">
            <rect
              x="-52"
              y="0"
              width="104"
              height="38"
              rx="10"
              fill="#140D09"
              fillOpacity="0.92"
              stroke="#E2B45A"
              strokeWidth="1.5"
            />
            <text x="0" y="13.5" textAnchor="middle" fontSize="9.2" fontWeight="800" fill="#F4D28A">
              🏭 CK Lv.{centralKitchen.level}
            </text>
            {/* Pantry fill bar */}
            <rect x="-40" y="19" width="80" height="6" rx="3" fill="#2A1E16" />
            <rect
              x="-40"
              y="19"
              width={Math.max(0, Math.round(80 * ratio))}
              height="6"
              rx="3"
              fill={ratio > 0.35 ? '#1EA876' : ratio > 0.1 ? '#E2B45A' : '#E5534B'}
            />
            <text x="0" y="33.5" textAnchor="middle" fontSize="7.4" fontWeight="700" fill="#CFEADF">
              {centralKitchen.pantryStock}/{levelDef.capacity}
              {centralKitchen.autoDistribute ? ' · AUTO' : ''}
            </text>
          </g>
        </g>
      )}
    </g>
  );
}

function OwnedBranchBuilding({
  district,
  branch,
  isActive,
  guestCount,
  hasDuel,
  hasCat,
  locale,
  onSelect,
  onOpenFloor2,
}: {
  district: CafeDistrictDef;
  branch: CafeBranchState;
  isActive: boolean;
  guestCount: number;
  hasDuel: boolean;
  hasCat: boolean;
  locale: 'id' | 'en';
  onSelect: () => void;
  onOpenFloor2?: () => void;
}) {
  const coord = LOT_COORDS[district.lotSlot];
  const tier = branch.tier;
  const tierDef = getCafeTierDef(tier);
  const floor2Open = branch.secondFloor.unlocked;
  const floor2Rooms = branch.secondFloor.rooms;
  const filledRooms = floor2Rooms.length;

  // Scale building silhouette cleanly by tier
  const rx = tier === 1 ? 38 : tier === 2 ? 44 : tier === 3 ? 49 : 54;
  const ry = tier === 1 ? 18 : tier === 2 ? 20 : tier === 3 ? 22 : 24;
  const wallH = tier === 1 ? 26 : tier === 2 ? 34 : tier === 3 ? 38 : 42;
  const f2H = floor2Open ? 28 : 0;

  const leftWallColor =
    tier === 1 ? '#8F5B39' : tier === 2 ? '#8A442E' : tier === 3 ? '#2B4236' : '#32241C';
  const rightWallColor =
    tier === 1 ? '#6F4428' : tier === 2 ? '#6B3321' : tier === 3 ? '#1F3128' : '#241812';
  const roofTopColor =
    tier === 1 ? '#C84A3E' : tier === 2 ? '#9E3E2A' : tier === 3 ? '#175E44' : '#C9973C';
  const roofRimColor =
    tier === 1 ? '#F7EFE4' : tier === 2 ? '#E2B45A' : tier === 3 ? '#E2B45A' : '#FFE39C';

  const groundPrism = isoPrism(0, 0, rx, ry, wallH);
  const f2Prism = floor2Open ? isoPrism(0, -wallH, rx - 2, ry - 1, f2H) : null;
  const totalTopY = -wallH - f2H;
  const roofPeekY = totalTopY - (tier >= 3 ? 24 : 20);
  const badgeY = roofPeekY - 46;

  return (
    <g
      transform={`translate(${coord.x}, ${coord.y})`}
      className="cw-interactive"
      role="button"
      tabIndex={0}
      aria-label={`${district.name[locale]} — Tier ${tier}${floor2Open ? `, Kos ${filledRooms}/4` : ''}`}
      onClick={onSelect}
      onKeyDown={(e) => handleKeyActivate(e, onSelect)}
    >
      {/* Active pulsing brass/emerald isometric rim */}
      {isActive && (
        <polygon
          points={isoDiamond(0, 14, rx + 26, ry + 13)}
          fill="none"
          stroke="#F0CB7B"
          strokeWidth="3.5"
          className="cw-active-rim"
        />
      )}

      {/* Property lot pad */}
      <polygon
        points={isoDiamond(0, 14, rx + 18, ry + 9)}
        fill={isActive ? '#3D4C39' : '#354033'}
        stroke={isActive ? '#E2B45A' : '#1E251D'}
        strokeWidth={isActive ? 2 : 1.5}
      />

      {/* Soft building shadow */}
      <ellipse cx="4" cy="14" rx={rx + 4} ry={ry + 2} fill="#090705" opacity="0.34" />

      {/* Ground floor building body */}
      <g transform="translate(0, 8)">
        <polygon points={groundPrism.left} fill={leftWallColor} stroke="#1B120C" strokeWidth="1.2" />
        <polygon points={groundPrism.right} fill={rightWallColor} stroke="#1B120C" strokeWidth="1.2" />
        <polygon points={groundPrism.top} fill={roofTopColor} stroke={roofRimColor} strokeWidth="1.2" />

        {/* Warm glowing storefront windows & door on front-left */}
        <polygon
          points={`${-rx * 0.62},${ry * 0.34 - wallH * 0.62} ${-rx * 0.18},${ry * 0.6 - wallH * 0.62} ${-rx * 0.18},${ry * 0.6 - 5} ${-rx * 0.62},${ry * 0.34 - 5}`}
          fill="#FFE4A3"
          opacity={tier >= 3 ? 0.92 : 0.85}
          stroke="#2A1B12"
          strokeWidth="1"
        />
        {/* Brass door on front-right */}
        <polygon
          points={`${rx * 0.2},${ry * 0.62 - 20} ${rx * 0.48},${ry * 0.46 - 20} ${rx * 0.48},${ry * 0.46 - 2} ${rx * 0.2},${ry * 0.62 - 2}`}
          fill={tier >= 3 ? '#1EA876' : '#4E2D1A'}
          stroke="#E2B45A"
          strokeWidth="0.9"
        />
        {/* Warm side window on front-right */}
        <polygon
          points={`${rx * 0.58},${ry * 0.38 - wallH * 0.58} ${rx * 0.84},${ry * 0.22 - wallH * 0.58} ${rx * 0.84},${ry * 0.22 - 9} ${rx * 0.58},${ry * 0.38 - 9}`}
          fill={tier === 3 ? '#62E1B1' : '#FFD384'}
          opacity="0.78"
        />

        {/* Tier 1 striped warkop awning */}
        {tier === 1 && (
          <g>
            {Array.from({ length: 4 }).map((_, i) => {
              const x0 = -rx + 4 + i * ((rx - 6) / 4);
              const x1 = x0 + (rx - 6) / 4;
              const y0 = 2 + i * (ry / 4) - wallH + 6;
              return (
                <polygon
                  key={i}
                  points={`${x0},${y0} ${x1},${y0 + ry / 4} ${x1 - 5},${y0 + ry / 4 + 9} ${x0 - 5},${y0 + 9}`}
                  fill={i % 2 === 0 ? '#E5534B' : '#F7EFE4'}
                  stroke="#2B1A12"
                  strokeWidth="0.5"
                />
              );
            })}
          </g>
        )}

        {/* Tier 3 emerald brass band trim */}
        {tier === 3 && (
          <line
            x1={-rx}
            y1={-wallH + 3}
            x2={0}
            y2={ry - wallH + 3}
            stroke="#E2B45A"
            strokeWidth="2.4"
          />
        )}

        {/* Stacked Lantai 2 Kos / Gaming Booth Story */}
        {floor2Open && f2Prism && (
          <g>
            <polygon points={f2Prism.left} fill="#E6D5BC" stroke="#4D3524" strokeWidth="1.1" />
            <polygon points={f2Prism.right} fill="#CBB69A" stroke="#4D3524" strokeWidth="1.1" />
            <polygon points={f2Prism.top} fill="#362820" stroke="#E2B45A" strokeWidth="1" />

            {/* Subtle balcony rail on front-left */}
            <line
              x1={-rx + 3}
              y1={-wallH - 3}
              x2={-1}
              y2={ry - wallH - 3}
              stroke="#5A3C26"
              strokeWidth="2"
            />
            <line
              x1={-rx + 3}
              y1={-wallH - 7}
              x2={-1}
              y2={ry - wallH - 7}
              stroke="#E2B45A"
              strokeWidth="1.2"
            />

            {/* 4 glowing room windows mapped to slots 0..3 */}
            {[0, 1].map((idx) => {
              const room = floor2Rooms.find((r) => r.slot === idx);
              const wx = -rx * 0.72 + idx * rx * 0.38;
              const wy = -wallH - f2H * 0.68 + idx * (ry * 0.2);
              return (
                <g key={`f2l-${idx}`}>
                  <rect
                    x={wx}
                    y={wy}
                    width="11"
                    height="12"
                    rx="1.5"
                    fill={room ? roomWindowColor(room.type) : '#51443A'}
                    stroke="#3B2A1E"
                    strokeWidth="0.9"
                  />
                  {room?.type === 'kos-ac' && (
                    <rect x={wx + 12} y={wy + 6} width="5" height="4" rx="0.8" fill="#E6ECEF" stroke="#596A73" strokeWidth="0.5" />
                  )}
                </g>
              );
            })}
            {[2, 3].map((idx) => {
              const room = floor2Rooms.find((r) => r.slot === idx);
              const sub = idx - 2;
              const wx = rx * 0.16 + sub * rx * 0.38;
              const wy = -wallH - f2H * 0.56 - sub * (ry * 0.2);
              return (
                <g key={`f2r-${idx}`}>
                  <rect
                    x={wx}
                    y={wy}
                    width="11"
                    height="12"
                    rx="1.5"
                    fill={room ? roomWindowColor(room.type) : '#463A32'}
                    stroke="#3B2A1E"
                    strokeWidth="0.9"
                  />
                  {room?.type === 'kos-ac' && (
                    <rect x={wx + 12} y={wy + 6} width="5" height="4" rx="0.8" fill="#E6ECEF" stroke="#596A73" strokeWidth="0.5" />
                  )}
                </g>
              );
            })}
          </g>
        )}

        {/* Roof cap */}
        <polygon
          points={`0,${roofPeekY} ${-rx - 4},${totalTopY + 1} 0,${totalTopY + ry + 3} ${rx + 4},${totalTopY + 1}`}
          fill={tier === 4 ? '#2B1F18' : roofTopColor}
          stroke={roofRimColor}
          strokeWidth={tier === 4 ? 1.8 : 1.1}
        />
        <polygon
          points={`0,${roofPeekY} 0,${totalTopY + ry + 3} ${rx + 4},${totalTopY + 1}`}
          fill="#000000"
          opacity="0.16"
        />

        {/* Tier 4 Grand Flagship corner trophy spire & festoon string lights */}
        {tier === 4 && (
          <g>
            <line x1="0" y1={roofPeekY} x2="0" y2={roofPeekY - 14} stroke="#F0CB7B" strokeWidth="2.4" />
            <circle cx="0" cy={roofPeekY - 16} r="4.2" fill="#FFE69A" stroke="#8E6216" strokeWidth="1" />
            {/* Glowing string lights along roof edge */}
            {[-0.7, -0.4, -0.1, 0.2, 0.5, 0.8].map((t, idx) => (
              <circle
                key={idx}
                cx={t * rx}
                cy={totalTopY + ry * (1 - Math.abs(t)) + 2}
                r="2.1"
                fill={idx % 2 === 0 ? '#FFE79E' : '#7ADDD6'}
              />
            ))}
          </g>
        )}

        {/* Supporter Kucing Oren strolling on active porch */}
        {isActive && hasCat && (
          <g transform={`translate(${-rx * 0.4}, ${ry * 0.92})`} className="cw-cat-stroll">
            <ellipse cx="0" cy="2" rx="6" ry="2.4" fill="#090705" opacity="0.3" />
            <ellipse cx="0" cy="-2" rx="5.5" ry="3.5" fill="#EE9542" />
            <circle cx="4.5" cy="-4.5" r="3" fill="#F2A052" />
            <polygon points="3,-7 4,-9.5 5.2,-7" fill="#E07D2B" />
            <polygon points="5.2,-7 6.5,-9.5 7.2,-6.8" fill="#E07D2B" />
            <path d="M -5 -2 Q -9 -6 -7 -9" fill="none" stroke="#E07D2B" strokeWidth="1.6" strokeLinecap="round" />
          </g>
        )}
      </g>

      {/* Crisp Dark-Espresso Roof Status Pill Badge */}
      <g transform={`translate(0, ${badgeY})`}>
        <rect
          x="-69"
          y="0"
          width="138"
          height="24"
          rx="12"
          fill="#140D09"
          fillOpacity="0.94"
          stroke={isActive ? '#F0CB7B' : '#3CB8B0'}
          strokeWidth={isActive ? 2 : 1.3}
        />
        <text
          x="-14"
          y="15.5"
          textAnchor="middle"
          fontSize="9.2"
          fontWeight="800"
          fill={isActive ? '#FFE6A8' : '#F7EFE4'}
        >
          {shortDistrictLabel(district, locale)}
        </text>
        {/* Tier badge chip inside pill */}
        <rect x="38" y="4" width="25" height="16" rx="8" fill={tier === 4 ? '#E2B45A' : tier === 3 ? '#1EA876' : '#6A462B'} />
        <text
          x="50.5"
          y="15"
          textAnchor="middle"
          fontSize="8.2"
          fontWeight="900"
          fill={tier === 4 ? '#1A120B' : '#FFFFFF'}
        >
          T{tier}
        </text>

        {/* Live micro-badge row right under the pill */}
        <g transform="translate(0, 27)">
          {floor2Open && (
            <g
              transform={`translate(${hasDuel || branch.hasManager || guestCount > 0 ? -28 : 0}, 0)`}
              onClick={(e) => {
                if (!onOpenFloor2) return;
                e.stopPropagation();
                onOpenFloor2();
              }}
              style={{ cursor: onOpenFloor2 ? 'pointer' : 'default' }}
            >
              <rect x="-26" y="0" width="52" height="15" rx="7.5" fill="#173D30" stroke="#4AD69F" strokeWidth="1" />
              <text x="0" y="10.5" textAnchor="middle" fontSize="7.6" fontWeight="800" fill="#B8F7DC">
                🏠 {filledRooms}/4
              </text>
            </g>
          )}
          {branch.hasManager && (
            <g transform={`translate(${floor2Open ? 14 : -14}, 0)`}>
              <rect x="-12" y="0" width="24" height="15" rx="7.5" fill="#2B1F16" stroke="#E2B45A" strokeWidth="1" />
              <text x="0" y="10.5" textAnchor="middle" fontSize="8">
                👔
              </text>
            </g>
          )}
          {guestCount > 0 && (
            <g transform={`translate(${floor2Open && branch.hasManager ? 47 : floor2Open ? 22 : branch.hasManager ? 20 : 0}, 0)`}>
              <rect x="-16" y="0" width="32" height="15" rx="7.5" fill="#1A2D38" stroke="#3CB8B0" strokeWidth="1" />
              <text x="0" y="10.5" textAnchor="middle" fontSize="7.5" fontWeight="800" fill="#9AF0EA">
                👥{guestCount}
              </text>
            </g>
          )}
        </g>

        {/* Pulsing Duel Alert Badge when pending duel on active branch */}
        {hasDuel && (
          <g transform="translate(0, -19)" className="cw-duel-pulse">
            <rect x="-32" y="0" width="64" height="17" rx="8.5" fill="#C9372F" stroke="#FFE19A" strokeWidth="1.3" />
            <text x="0" y="11.8" textAnchor="middle" fontSize="8.2" fontWeight="900" fill="#FFF7E8">
              ⚔️ DUEL!
            </text>
          </g>
        )}

        {/* Accessible screen-reader title */}
        <title>{`${district.name[locale]} — ${tierDef.name[locale]}`}</title>
      </g>
    </g>
  );
}

function ForSaleLot({
  district,
  locale,
  onBuy,
}: {
  district: CafeDistrictDef;
  locale: 'id' | 'en';
  onBuy: () => void;
}) {
  const coord = LOT_COORDS[district.lotSlot];
  const priceLabel = formatShortRp(district.unlockCost);

  return (
    <g
      transform={`translate(${coord.x}, ${coord.y})`}
      className="cw-interactive"
      role="button"
      tabIndex={0}
      aria-label={`${locale === 'id' ? 'Beli lahan' : 'Buy lot'} ${district.name[locale]} (${formatRupiah(district.unlockCost)})`}
      onClick={onBuy}
      onKeyDown={(e) => handleKeyActivate(e, onBuy)}
    >
      {/* Fenced grass/cobble isometric lot */}
      <polygon
        points={isoDiamond(0, 14, 62, 28)}
        fill="#394B34"
        stroke="#C9973C"
        strokeWidth="2"
        strokeDasharray="6 5"
      />
      <polygon points={isoDiamond(0, 14, 48, 22)} fill="#43573D" opacity="0.65" />

      {/* Wooden corner fence posts */}
      {[
        [-58, 14],
        [58, 14],
        [0, -14],
        [0, 42],
      ].map(([px, py], i) => (
        <rect key={i} x={px - 2.5} y={py - 11} width="5" height="12" rx="1" fill="#7D5231" stroke="#3B2514" strokeWidth="0.7" />
      ))}

      {/* Cute orange traffic cone & surveyor peg */}
      <g transform="translate(-26, 12)">
        <polygon points="0,-12 -6,2 6,2" fill="#E86A33" stroke="#7A2D11" strokeWidth="0.8" />
        <line x1="-3.5" y1="-4" x2="3.5" y2="-4" stroke="#F7EFE4" strokeWidth="2" />
      </g>
      <g transform="translate(26, 16)">
        <line x1="0" y1="2" x2="0" y2="-12" stroke="#D9B277" strokeWidth="2" />
        <polygon points="0,-12 9,-9 0,-6" fill="#E5534B" />
      </g>

      {/* Gleaming brass DIJUAL / FOR SALE signboard */}
      <g transform="translate(0, -18)">
        <line x1="-18" y1="0" x2="-18" y2="28" stroke="#5A3B22" strokeWidth="3.5" />
        <line x1="18" y1="0" x2="18" y2="28" stroke="#5A3B22" strokeWidth="3.5" />
        <rect
          x="-58"
          y="-34"
          width="116"
          height="42"
          rx="10"
          fill="#1D140E"
          stroke="#E2B45A"
          strokeWidth="2"
        />
        <rect x="-52" y="-29" width="104" height="13" rx="6" fill="url(#cw-gold-spire)" />
        <text x="0" y="-19.5" textAnchor="middle" fontSize="8" fontWeight="900" fill="#1C130C" letterSpacing="0.6">
          {locale === 'id' ? 'DIJUAL' : 'FOR SALE'}
        </text>
        <text x="0" y="-6.5" textAnchor="middle" fontSize="8.8" fontWeight="800" fill="#F7EFE4">
          {shortDistrictLabel(district, locale)}
        </text>
        <text x="0" y="3.5" textAnchor="middle" fontSize="8" fontWeight="800" fill="#62E1B1">
          {priceLabel}
        </text>
      </g>
    </g>
  );
}

function AnimatedDeliveryVehicle({ assets, autoDistribute }: { assets: OwnedAssetState[]; autoDistribute: boolean }) {
  const hasVan = assets.some((a) => a.id === 'mobil-box');
  const hasBike = assets.some((a) => a.id === 'motor-kurir');
  if (!hasVan && !hasBike && !autoDistribute) return null;

  const isVan = hasVan;

  return (
    <g>
      <g>
        {isVan ? (
          <g transform="translate(-14, -10)">
            <ellipse cx="14" cy="12" rx="14" ry="5" fill="#090705" opacity="0.35" />
            <rect x="2" y="-4" width="22" height="13" rx="2.5" fill="#F7EFE4" stroke="#3A281A" strokeWidth="1" />
            <rect x="19" y="0" width="8" height="9" rx="2" fill="#E5534B" stroke="#3A281A" strokeWidth="1" />
            <circle cx="8" cy="10" r="3" fill="#231A15" />
            <circle cx="22" cy="10" r="3" fill="#231A15" />
            <rect x="6" y="0" width="9" height="4" rx="1" fill="#1EA876" />
          </g>
        ) : (
          <g transform="translate(-10, -8)">
            <ellipse cx="10" cy="10" rx="9" ry="3.5" fill="#090705" opacity="0.32" />
            <rect x="2" y="-2" width="8" height="7" rx="1.5" fill="#E2B45A" stroke="#3B2412" strokeWidth="0.9" />
            <path d="M 8 5 L 17 5 L 14 -2" fill="none" stroke="#E5534B" strokeWidth="2.8" strokeLinecap="round" />
            <circle cx="6" cy="7" r="2.6" fill="#231A15" />
            <circle cx="16" cy="7" r="2.6" fill="#231A15" />
          </g>
        )}
        <animateMotion
          dur={isVan ? '18s' : '13s'}
          repeatCount="indefinite"
          rotate="auto"
          path={ROAD_LOOP_PATH}
        />
      </g>
    </g>
  );
}

export function CityWorldMap25D({
  activeCityId,
  activeBranchId,
  branches,
  assets,
  centralKitchen,
  activeGuestsCountByBranch,
  pendingDuel,
  enabledCosmetics,
  locale,
  onSelectBranch,
  onBuyBranch,
  onOpenSupplyChain,
  onOpenFloor2,
}: CityWorldMapProps) {
  const cityDef = getCafeCityDef(activeCityId);
  const districts = useMemo(() => getDistrictsForCity(activeCityId), [activeCityId]);
  const branchMap = useMemo(() => {
    const map = new Map<CafeDistrictId, CafeBranchState>();
    for (const b of branches) {
      map.set(b.id, b);
    }
    return map;
  }, [branches]);

  const hasCat = enabledCosmetics.includes('kucing-oren');

  // Painter-order sorting by y so northern lots render behind southern lots cleanly
  const sortedDistricts = useMemo(
    () => [...districts].sort((a, b) => LOT_COORDS[a.lotSlot].y - LOT_COORDS[b.lotSlot].y),
    [districts],
  );

  const ownedInCityCount = districts.filter((d) => branchMap.has(d.id)).length;

  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        borderRadius: 18,
        overflow: 'hidden',
        border: '1px solid rgba(226, 180, 90, 0.34)',
        background: cityDef.theme.skyTop,
        boxShadow: '0 14px 36px rgba(5, 3, 2, 0.56)',
      }}
    >
      <style>{`
        .cw-interactive {
          cursor: pointer;
          outline: none;
          transition: filter 160ms ease;
        }
        .cw-interactive:hover,
        .cw-interactive:focus-visible {
          filter: drop-shadow(0 0 10px rgba(240, 203, 123, 0.65)) brightness(1.06);
        }
        @keyframes cw-active-pulse {
          0%, 100% { stroke-opacity: 0.95; stroke-width: 3.6px; }
          50% { stroke-opacity: 0.35; stroke-width: 2.4px; }
        }
        .cw-active-rim {
          animation: cw-active-pulse 2s ease-in-out infinite;
        }
        @keyframes cw-duel-bob {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.72; }
        }
        .cw-duel-pulse {
          animation: cw-duel-bob 1.2s ease-in-out infinite;
        }
        @keyframes cw-ripple-anim {
          0%, 100% { opacity: 0.52; }
          50% { opacity: 0.22; }
        }
        .cw-ripple {
          animation: cw-ripple-anim 2.4s ease-in-out infinite;
        }
        @keyframes cw-steam-anim {
          0% { opacity: 0.4; }
          50% { opacity: 0.14; }
          100% { opacity: 0.4; }
        }
        .cw-steam {
          animation: cw-steam-anim 2.8s ease-in-out infinite;
        }
        @keyframes cw-cat-anim {
          0%, 100% { transform: translate(-22px, 18px); }
          50% { transform: translate(-6px, 24px); }
        }
        .cw-cat-stroll {
          animation: cw-cat-anim 6s ease-in-out infinite;
        }
      `}</style>

      <svg
        viewBox="0 0 1120 620"
        width="100%"
        height="100%"
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label={`${cityDef.name[locale]} — ${locale === 'id' ? 'Peta Dunia Isometrik' : 'Isometric City World Map'}`}
        style={{ display: 'block' }}
      >
        <defs>
          <linearGradient id="cw-sky-nusantara" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#121118" />
            <stop offset="58%" stopColor="#231B20" />
            <stop offset="100%" stopColor="#3B2922" />
          </linearGradient>
          <linearGradient id="cw-sky-jogja" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1A1110" />
            <stop offset="58%" stopColor="#3A2118" />
            <stop offset="100%" stopColor="#61361F" />
          </linearGradient>
          <linearGradient id="cw-sky-bali" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1E142B" />
            <stop offset="52%" stopColor="#5E2B3E" />
            <stop offset="100%" stopColor="#C86D42" />
          </linearGradient>

          <linearGradient id="cw-ground-nusantara" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#304130" />
            <stop offset="100%" stopColor="#243125" />
          </linearGradient>
          <linearGradient id="cw-ground-jogja" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#3B492D" />
            <stop offset="100%" stopColor="#2B3622" />
          </linearGradient>
          <linearGradient id="cw-ground-bali" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#325236" />
            <stop offset="100%" stopColor="#26402B" />
          </linearGradient>

          <linearGradient id="cw-water-nusantara" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#1A454C" />
            <stop offset="50%" stopColor="#24626D" />
            <stop offset="100%" stopColor="#1A454C" />
          </linearGradient>
          <linearGradient id="cw-water-jogja" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#1D4441" />
            <stop offset="50%" stopColor="#2B615B" />
            <stop offset="100%" stopColor="#1D4441" />
          </linearGradient>
          <linearGradient id="cw-water-bali" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#185C75" />
            <stop offset="50%" stopColor="#2787A3" />
            <stop offset="100%" stopColor="#185C75" />
          </linearGradient>

          <radialGradient id="cw-lamp-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FFE6A8" stopOpacity="0.8" />
            <stop offset="100%" stopColor="#E2B45A" stopOpacity="0" />
          </radialGradient>

          <linearGradient id="cw-gold-spire" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FFF0B8" />
            <stop offset="100%" stopColor="#C8973C" />
          </linearGradient>

          <linearGradient id="cw-bali-sun" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FFE7A3" />
            <stop offset="100%" stopColor="#E56842" />
          </linearGradient>
        </defs>

        <CityBackdropAndGround cityId={activeCityId} />

        {/* Asset landmarks situated around the city block */}
        <CityAssetLandmarks assets={assets} />

        {/* Animated delivery scooter or logistics van */}
        <AnimatedDeliveryVehicle assets={assets} autoDistribute={centralKitchen.autoDistribute} />

        {/* Central park / Tugu Jogja / Candi Bentar landmark */}
        <CentralLandmark cityId={activeCityId} />

        {/* Central Kitchen & Logistics Hub (far-west plot) */}
        <CentralKitchenBuilding
          centralKitchen={centralKitchen}
          locale={locale}
          onClick={onOpenSupplyChain}
        />

        {/* 4 Property Lots (painter-ordered north → south) */}
        {sortedDistricts.map((district) => {
          const branch = branchMap.get(district.id);
          if (!branch) {
            return (
              <ForSaleLot
                key={district.id}
                district={district}
                locale={locale}
                onBuy={() => onBuyBranch(district.id)}
              />
            );
          }

          const isActive = district.id === activeBranchId;
          const guestCount = activeGuestsCountByBranch?.[district.id] ?? 0;
          const hasDuel = Boolean(pendingDuel && isActive);

          return (
            <OwnedBranchBuilding
              key={district.id}
              district={district}
              branch={branch}
              isActive={isActive}
              guestCount={guestCount}
              hasDuel={hasDuel}
              hasCat={hasCat}
              locale={locale}
              onSelect={() => onSelectBranch(district.id)}
              onOpenFloor2={onOpenFloor2 ? () => onOpenFloor2(district.id) : undefined}
            />
          );
        })}

        {/* Compact City Title & Bonus Pill (top-left, safe margin) */}
        <g transform="translate(22, 18)">
          <rect
            x="0"
            y="0"
            width="244"
            height="42"
            rx="12"
            fill="#140D09"
            fillOpacity="0.86"
            stroke={cityDef.theme.accent}
            strokeOpacity="0.55"
            strokeWidth="1.2"
          />
          <text x="14" y="18" fontSize="11.5" fontWeight="800" fill="#FFE6A8">
            {cityDef.emoji} {cityDef.name[locale]}
          </text>
          <text x="14" y="32.5" fontSize="8.8" fill="#D5C8B8" fontWeight="600">
            {cityDef.bonusTag[locale]} · {ownedInCityCount}/4 {locale === 'id' ? 'Cabang' : 'Branches'}
          </text>
        </g>

        {/* Compact interaction cue chip (bottom-right, safe margin) */}
        <g transform="translate(866, 578)">
          <rect
            x="0"
            y="0"
            width="230"
            height="26"
            rx="13"
            fill="#140D09"
            fillOpacity="0.82"
            stroke="#E2B45A"
            strokeOpacity="0.34"
            strokeWidth="1"
          />
          <text x="115" y="16.5" textAnchor="middle" fontSize="8.6" fontWeight="700" fill="#E8DCCB">
            {locale === 'id'
              ? 'Klik lahan untuk kelola · Gudang di kiri'
              : 'Tap lots to manage · Hub on left'}
          </text>
        </g>
      </svg>
    </div>
  );
}

export default CityWorldMap25D;
