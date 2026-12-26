'use client';

import React, { useMemo } from 'react';
import {
  getCafeMenuItemDef,
  getCafeTierDef,
  type ActiveGuest,
  type BrewOrder,
  type CafeDistrictId,
  type CafeStaffState,
  type DuelChallenge,
  type SupporterCosmeticId,
} from '@arenaverse/config';

export interface CafeDioramaProps {
  tier: 1 | 2 | 3 | 4;
  districtId: CafeDistrictId;
  unlockedGameCount: number;
  guests: ActiveGuest[];
  brewQueue: BrewOrder[];
  dirtyTableIds: number[];
  staff: CafeStaffState[];
  enabledCosmetics: SupporterCosmeticId[];
  pendingDuelGuestId?: string | null;
  pendingDuel?: DuelChallenge | null;
  locale: 'id' | 'en';
  readonly?: boolean;
  onGuestClick?: (guest: ActiveGuest) => void;
  onTableClean?: (tableId: number) => void;
  onDuelClick?: () => void;
  cafeName?: string;
  donorName?: string;
}

interface IsoPoint {
  x: number;
  y: number;
}

// Isometric projection constants tuned for 920x520 viewBox
const ORIGIN_X = 460;
const ORIGIN_Y = 172;
const TILE_W = 33.5;
const TILE_H = 14.4;
const GRID_SIZE = 10;
const SLAB_DEPTH = 25;

function iso(u: number, v: number, z = 0): IsoPoint {
  return {
    x: ORIGIN_X + (u - v) * TILE_W,
    y: ORIGIN_Y + (u + v) * TILE_H - z,
  };
}

function pts(points: IsoPoint[]): string {
  return points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
}

function isoBoxPath(
  u0: number,
  v0: number,
  u1: number,
  v1: number,
  z0: number,
  z1: number,
): { top: string; left: string; right: string } {
  const t00 = iso(u0, v0, z1);
  const t10 = iso(u1, v0, z1);
  const t11 = iso(u1, v1, z1);
  const t01 = iso(u0, v1, z1);
  const b10 = iso(u1, v0, z0);
  const b11 = iso(u1, v1, z0);
  const b01 = iso(u0, v1, z0);
  return {
    top: pts([t00, t10, t11, t01]),
    // Front-left face (+v normal)
    left: pts([t01, t11, b11, b01]),
    // Front-right face (+u normal)
    right: pts([t10, t11, b11, b10]),
  };
}

function getTableSlots(tier: 1 | 2 | 3 | 4): Array<{ tableId: number; u: number; v: number }> {
  if (tier === 1) {
    return [
      { tableId: 0, u: 4.9, v: 4.3 },
      { tableId: 1, u: 6.8, v: 6.6 },
    ];
  }
  if (tier === 2) {
    return [
      { tableId: 0, u: 4.3, v: 3.7 },
      { tableId: 1, u: 7.2, v: 3.7 },
      { tableId: 2, u: 4.4, v: 6.7 },
      { tableId: 3, u: 7.2, v: 6.7 },
    ];
  }
  if (tier === 3) {
    return [
      { tableId: 0, u: 3.6, v: 3.4 },
      { tableId: 1, u: 6.0, v: 3.4 },
      { tableId: 2, u: 8.3, v: 3.4 },
      { tableId: 3, u: 3.7, v: 6.4 },
      { tableId: 4, u: 6.0, v: 6.4 },
      { tableId: 5, u: 8.3, v: 6.4 },
    ];
  }
  // Tier 4: 8 flagship tables leaving front-left corner clear for entrance mat & Si Oyeng
  return [
    { tableId: 0, u: 3.4, v: 3.05 },
    { tableId: 1, u: 5.85, v: 3.05 },
    { tableId: 2, u: 8.25, v: 3.05 },
    { tableId: 3, u: 3.4, v: 5.55 },
    { tableId: 4, u: 5.85, v: 5.55 },
    { tableId: 5, u: 8.25, v: 5.55 },
    { tableId: 6, u: 5.85, v: 8.0 },
    { tableId: 7, u: 8.2, v: 8.0 },
  ];
}

function getWallHeight(tier: 1 | 2 | 3 | 4): number {
  if (tier === 1) return 86;
  if (tier === 2) return 108;
  if (tier === 3) return 122;
  return 132;
}

const DISTRICT_THEME: Record<
  CafeDistrictId,
  {
    skyTop: string;
    skyMid: string;
    skyBottom: string;
    horizonGlow: string;
    windowTintTop: string;
    windowTintBottom: string;
    ambientRim: string;
    labelId: string;
    labelEn: string;
  }
> = {
  kampus: {
    skyTop: '#0E1F28',
    skyMid: '#183640',
    skyBottom: '#35261B',
    horizonGlow: '#3CB8B0',
    windowTintTop: '#163B47',
    windowTintBottom: '#D49A55',
    ambientRim: '#3CB8B0',
    labelId: 'Teras Kampus',
    labelEn: 'Campus Terrace',
  },
  'alun-alun': {
    skyTop: '#1A110C',
    skyMid: '#3B2314',
    skyBottom: '#6E3B1C',
    horizonGlow: '#E2B45A',
    windowTintTop: '#2E1E14',
    windowTintBottom: '#E8B85B',
    ambientRim: '#E2B45A',
    labelId: 'Alun-Alun Kota',
    labelEn: 'City Square',
  },
  scbd: {
    skyTop: '#0B1020',
    skyMid: '#161F38',
    skyBottom: '#2B2233',
    horizonGlow: '#7BA7E0',
    windowTintTop: '#111930',
    windowTintBottom: '#364A72',
    ambientRim: '#6B9DF2',
    labelId: 'District SCBD',
    labelEn: 'SCBD District',
  },
  pantai: {
    skyTop: '#2A1824',
    skyMid: '#8C3B3C',
    skyBottom: '#E38A4B',
    horizonGlow: '#F6B86C',
    windowTintTop: '#6B3540',
    windowTintBottom: '#F29B5C',
    ambientRim: '#E5534B',
    labelId: 'Tepi Pantai',
    labelEn: 'Seaside Sunset',
  },
  // ── Kota Pelajar (Jogja) ──
  pogung: {
    skyTop: '#131B24',
    skyMid: '#233238',
    skyBottom: '#4A301D',
    horizonGlow: '#D98E4B',
    windowTintTop: '#1B3138',
    windowTintBottom: '#E2A45E',
    ambientRim: '#D98E4B',
    labelId: 'Kampung Pogung',
    labelEn: 'Pogung Dorms',
  },
  malioboro: {
    skyTop: '#1B110D',
    skyMid: '#432215',
    skyBottom: '#7A3B1C',
    horizonGlow: '#E8A84E',
    windowTintTop: '#331B11',
    windowTintBottom: '#F0BE68',
    ambientRim: '#E8A84E',
    labelId: 'Lorong Malioboro',
    labelEn: 'Malioboro Lane',
  },
  tugu: {
    skyTop: '#14101C',
    skyMid: '#31212A',
    skyBottom: '#623822',
    horizonGlow: '#F2CA74',
    windowTintTop: '#241B29',
    windowTintBottom: '#F2CA74',
    ambientRim: '#E2B45A',
    labelId: 'Simpang Tugu Jogja',
    labelEn: 'Tugu Plaza',
  },
  kaliurang: {
    skyTop: '#0D1C1B',
    skyMid: '#183834',
    skyBottom: '#2E4C37',
    horizonGlow: '#45C496',
    windowTintTop: '#163834',
    windowTintBottom: '#74D1AE',
    ambientRim: '#1EA876',
    labelId: 'Bukit Kaliurang',
    labelEn: 'Kaliurang Hills',
  },
  // ── Kota Dewata (Bali) ──
  canggu: {
    skyTop: '#191828',
    skyMid: '#3E2F47',
    skyBottom: '#BC6E4A',
    horizonGlow: '#3CB8B0',
    windowTintTop: '#243E4A',
    windowTintBottom: '#EC9E62',
    ambientRim: '#3CB8B0',
    labelId: 'Batu Bolong Canggu',
    labelEn: 'Canggu Hub',
  },
  ubud: {
    skyTop: '#0F2218',
    skyMid: '#1E442D',
    skyBottom: '#4E6834',
    horizonGlow: '#7CE08A',
    windowTintTop: '#1D422B',
    windowTintBottom: '#A8C868',
    ambientRim: '#4CD17C',
    labelId: 'Teras Sawah Ubud',
    labelEn: 'Ubud Terraces',
  },
  kuta: {
    skyTop: '#261224',
    skyMid: '#8F343F',
    skyBottom: '#E87F43',
    horizonGlow: '#F7A95A',
    windowTintTop: '#61273A',
    windowTintBottom: '#F48F55',
    ambientRim: '#E5534B',
    labelId: 'Sunset Strip Kuta',
    labelEn: 'Kuta Sunset',
  },
  sanur: {
    skyTop: '#132234',
    skyMid: '#244F68',
    skyBottom: '#CC8B4B',
    horizonGlow: '#E2B45A',
    windowTintTop: '#1F4A62',
    windowTintBottom: '#F5C77A',
    ambientRim: '#E2B45A',
    labelId: 'Boardwalk Sanur',
    labelEn: 'Sanur Boardwalk',
  },
};

const GAME_BOX_COLORS = [
  '#1EA876',
  '#E5534B',
  '#E2B45A',
  '#3CB8B0',
  '#D9822B',
  '#6E8CE8',
  '#B85CA8',
  '#F7EFE4',
  '#2E7D5C',
  '#C94A38',
];

function patienceColor(patience: number): string {
  if (patience > 60) return '#1EA876';
  if (patience >= 30) return '#E2B45A';
  return '#E5534B';
}

function DistrictBackdrop({ districtId }: { districtId: CafeDistrictId }) {
  const theme = DISTRICT_THEME[districtId];

  return (
    <g>
      <rect x="0" y="0" width="920" height="520" fill={`url(#jm-sky-${districtId})`} />
      {/* Soft horizon radial halo behind café */}
      <ellipse cx="460" cy="240" rx="440" ry="190" fill={`url(#jm-glow-${districtId})`} opacity="0.5" />

      {(districtId === 'kampus' || districtId === 'pogung') && (
        <g opacity="0.88">
          {/* Stars */}
          <circle cx="95" cy="52" r="1.4" fill="#F7EFE4" opacity="0.7" />
          <circle cx="170" cy="36" r="1.1" fill="#F7EFE4" opacity="0.55" />
          <circle cx="755" cy="48" r="1.5" fill="#F7EFE4" opacity="0.7" />
          <circle cx="835" cy="72" r="1.2" fill="#F7EFE4" opacity="0.6" />
          {/* Campus / Pogung dorm silhouettes */}
          {districtId === 'pogung' ? (
            <g>
              <path d="M0 325 L0 228 L48 198 L98 228 L98 325 Z" fill="#231915" />
              <rect x="18" y="238" width="14" height="16" rx="2" fill="#E2A45E" opacity="0.65" />
              <rect x="44" y="238" width="14" height="16" rx="2" fill="#E2A45E" opacity="0.5" />
              <rect x="70" y="238" width="14" height="16" rx="2" fill="#D98E4B" opacity="0.7" />
              <path d="M792 332 L792 222 L855 190 L920 222 L920 332 Z" fill="#231915" />
              <rect x="816" y="236" width="16" height="18" rx="2" fill="#F0BE68" opacity="0.65" />
              <rect x="846" y="236" width="16" height="18" rx="2" fill="#D98E4B" opacity="0.55" />
            </g>
          ) : (
            <g>
              <path d="M0 320 L0 210 L40 210 L65 182 L90 210 L130 210 L130 320 Z" fill="#102128" />
              <rect x="48" y="218" width="10" height="16" rx="2" fill="#E2B45A" opacity="0.55" />
              <rect x="70" y="218" width="10" height="16" rx="2" fill="#E2B45A" opacity="0.45" />
            </g>
          )}
          {/* Leafy trees */}
          <circle cx="78" cy="296" r="36" fill={districtId === 'pogung' ? '#1B3526' : '#12302B'} />
          <circle cx="108" cy="312" r="28" fill={districtId === 'pogung' ? '#244632' : '#184038'} />
          <circle cx="840" cy="292" r="42" fill={districtId === 'pogung' ? '#1B3526' : '#12302B'} />
          <circle cx="805" cy="316" r="30" fill={districtId === 'pogung' ? '#244632' : '#184038'} />
          <circle cx="888" cy="326" r="32" fill="#14362F" />
          {/* Warm streetlamps */}
          <g>
            <line x1="112" y1="340" x2="112" y2="232" stroke="#1E1813" strokeWidth="3.5" />
            <circle cx="112" cy="228" r="24" fill="url(#jm-lamp-halo)" />
            <circle cx="112" cy="228" r="4.5" fill="#FCE6B6" />
          </g>
          <g>
            <line x1="812" y1="342" x2="812" y2="238" stroke="#1E1813" strokeWidth="3.5" />
            <circle cx="812" cy="234" r="24" fill="url(#jm-lamp-halo)" />
            <circle cx="812" cy="234" r="4.5" fill="#FCE6B6" />
          </g>
        </g>
      )}

      {(districtId === 'alun-alun' || districtId === 'malioboro' || districtId === 'tugu') && (
        <g opacity="0.92">
          {/* Festival / heritage lantern strings */}
          <path d="M0 92 Q 120 156 260 112" fill="none" stroke="#4B3222" strokeWidth="2" />
          <path d="M660 108 Q 795 162 920 96" fill="none" stroke="#4B3222" strokeWidth="2" />
          {[
            [42, 114],
            [92, 128],
            [144, 134],
            [196, 128],
            [726, 126],
            [780, 136],
            [834, 130],
            [886, 112],
          ].map(([lx, ly], idx) => (
            <g key={idx} className="jm-lantern-sway" style={{ animationDelay: `${idx * 0.25}s` }}>
              <circle cx={lx} cy={ly + 6} r="16" fill="url(#jm-lamp-halo)" opacity="0.65" />
              <ellipse
                cx={lx}
                cy={ly + 6}
                rx="6"
                ry="7.5"
                fill={
                  districtId === 'tugu'
                    ? idx % 2 === 0
                      ? '#F2CA74'
                      : '#F7EFE4'
                    : idx % 2 === 0
                      ? '#E5534B'
                      : '#E2B45A'
                }
                stroke="#2F1F16"
                strokeWidth="1"
              />
            </g>
          ))}
          {districtId === 'tugu' ? (
            <g opacity="0.9">
              {/* Iconic Tugu Jogja obelisk silhouette peeking on the left horizon */}
              <polygon points="56,365 76,365 70,224 62,224" fill="#F2E4C8" opacity="0.88" />
              <polygon points="62,224 70,224 66,184" fill="#E2B45A" />
              <rect x="46" y="314" width="40" height="51" fill="#3B2A20" />
              <rect x="52" y="294" width="28" height="20" fill="#4A3528" />
              <circle cx="66" cy="212" r="28" fill="url(#jm-lamp-halo)" opacity="0.55" />
              {/* Heritage shophouse silhouette right */}
              <path d="M792 365 L792 268 L856 236 L920 268 L920 365 Z" fill="#2A170E" />
              <circle cx="856" cy="292" r="22" fill="url(#jm-lamp-halo)" opacity="0.5" />
            </g>
          ) : districtId === 'malioboro' ? (
            <g>
              {/* Heritage terracotta colonnade silhouettes */}
              <path d="M0 365 L0 232 L135 232 L135 365 Z" fill="#2E1810" />
              <path d="M785 365 L785 240 L920 240 L920 365 Z" fill="#2E1810" />
              {[22, 62, 102].map((bx) => (
                <rect key={bx} x={bx} y="254" width="20" height="32" rx="10" fill="#E8A84E" opacity="0.32" />
              ))}
              {[806, 846, 886].map((bx) => (
                <rect key={bx} x={bx} y="262" width="20" height="32" rx="10" fill="#E8A84E" opacity="0.32" />
              ))}
              <circle cx="68" cy="290" r="24" fill="url(#jm-lamp-halo)" opacity="0.45" />
              <circle cx="852" cy="296" r="24" fill="url(#jm-lamp-halo)" opacity="0.45" />
            </g>
          ) : (
            <g>
              {/* Town square pavilion silhouettes */}
              <path d="M0 365 L0 265 L60 235 L120 265 L120 365 Z" fill="#2A170E" />
              <path d="M800 365 L800 272 L860 242 L920 272 L920 365 Z" fill="#2A170E" />
              <circle cx="60" cy="285" r="22" fill="url(#jm-lamp-halo)" opacity="0.5" />
              <circle cx="860" cy="292" r="22" fill="url(#jm-lamp-halo)" opacity="0.5" />
            </g>
          )}
        </g>
      )}

      {districtId === 'scbd' && (
        <g opacity="0.9">
          {/* Skyscraper skyline left */}
          {[
            { x: 18, y: 155, w: 48, h: 210, c: '#111829' },
            { x: 74, y: 108, w: 44, h: 257, c: '#141D33' },
            { x: 124, y: 192, w: 38, h: 173, c: '#0F1526' },
            // right side
            { x: 752, y: 178, w: 42, h: 187, c: '#121B30' },
            { x: 800, y: 96, w: 54, h: 269, c: '#162038' },
            { x: 862, y: 146, w: 46, h: 219, c: '#10172A' },
          ].map((b, i) => (
            <g key={i}>
              <rect x={b.x} y={b.y} width={b.w} height={b.h} fill={b.c} rx="2" />
              <line x1={b.x + 2} y1={b.y + 1} x2={b.x + b.w - 2} y2={b.y + 1} stroke="#4C6FA8" strokeOpacity="0.45" />
              {/* Glowing office window specks */}
              {Array.from({ length: 12 }).map((_, wi) => {
                const col = wi % 3;
                const row = Math.floor(wi / 3);
                const lit = (wi + i) % 3 !== 0;
                return lit ? (
                  <rect
                    key={wi}
                    x={b.x + 8 + col * 12}
                    y={b.y + 18 + row * 24}
                    width="6"
                    height="9"
                    rx="1"
                    fill={(wi + i) % 2 === 0 ? '#E2B45A' : '#85B4F0'}
                    opacity="0.55"
                  />
                ) : null;
              })}
            </g>
          ))}
        </g>
      )}

      {(districtId === 'kaliurang' || districtId === 'ubud') && (
        <g opacity="0.9">
          {/* Misty mountain / highland hills */}
          <path
            d="M0 365 L0 218 Q 130 140 280 228 Q 430 175 560 220 Q 720 135 920 210 L920 365 Z"
            fill={districtId === 'ubud' ? '#173A26' : '#122E2A'}
            opacity="0.88"
          />
          {districtId === 'ubud' ? (
            <g opacity="0.72">
              {/* Stepped emerald Ubud rice terraces */}
              <path d="M0 295 Q 110 265 240 298 L240 365 L0 365 Z" fill="#235430" />
              <path d="M0 320 Q 110 295 230 326 L230 365 L0 365 Z" fill="#316E39" />
              <path d="M680 298 Q 800 262 920 292 L920 365 L680 365 Z" fill="#235430" />
              <path d="M690 325 Q 810 292 920 322 L920 365 L690 365 Z" fill="#316E39" />
              <path d="M0 295 Q 110 265 240 298" fill="none" stroke="#85E089" strokeWidth="1.2" opacity="0.5" />
              <path d="M680 298 Q 800 262 920 292" fill="none" stroke="#85E089" strokeWidth="1.2" opacity="0.5" />
            </g>
          ) : (
            <g opacity="0.85">
              {/* Kaliurang pine silhouettes & cool mist */}
              {[38, 86, 128, 804, 854, 892].map((tx, idx) => (
                <polygon
                  key={idx}
                  points={`${tx},190 ${tx - 20},288 ${tx + 20},288`}
                  fill={idx % 2 === 0 ? '#0F2A26' : '#163D36'}
                />
              ))}
              <ellipse cx="140" cy="242" rx="140" ry="22" fill="#9AE8CE" opacity="0.08" />
              <ellipse cx="780" cy="236" rx="150" ry="24" fill="#9AE8CE" opacity="0.08" />
            </g>
          )}
          {/* Subtle fireflies / lanterns */}
          <circle cx="96" cy="222" r="2.2" fill="#E8E496" opacity="0.7" />
          <circle cx="148" cy="252" r="1.8" fill="#E8E496" opacity="0.55" />
          <circle cx="826" cy="228" r="2.2" fill="#E8E496" opacity="0.7" />
          <circle cx="776" cy="258" r="1.8" fill="#E8E496" opacity="0.55" />
        </g>
      )}

      {(districtId === 'pantai' || districtId === 'canggu' || districtId === 'kuta' || districtId === 'sanur') && (
        <g>
          {/* Sunset/sunrise disk peeking behind café */}
          <circle
            cx={districtId === 'sanur' ? 200 : 725}
            cy={districtId === 'sanur' ? 196 : 205}
            r={districtId === 'kuta' ? 62 : 54}
            fill="url(#jm-sun-disk)"
            opacity={districtId === 'sanur' ? 0.65 : 0.74}
          />
          {/* Ocean horizon bands */}
          <rect
            x="0"
            y="295"
            width="920"
            height="225"
            fill={districtId === 'sanur' ? '#143448' : districtId === 'canggu' ? '#1B283A' : '#231420'}
            opacity="0.68"
          />
          <line x1="0" y1="295" x2="920" y2="295" stroke="#F6B86C" strokeWidth="1.5" strokeOpacity="0.45" />
          <line x1="650" y1="312" x2="860" y2="312" stroke={districtId === 'sanur' ? '#E2B45A' : '#F6B86C'} strokeWidth="2" strokeOpacity="0.32" />
          <line x1="690" y1="328" x2="890" y2="328" stroke={districtId === 'canggu' ? '#3CB8B0' : '#E5534B'} strokeWidth="1.5" strokeOpacity="0.28" />
          {/* Candi Bentar split gate motif on Sanur/Canggu horizon */}
          {(districtId === 'canggu' || districtId === 'sanur') && (
            <g fill="#261D22" opacity="0.72">
              <polygon points="84,295 102,295 96,246 84,246" />
              <polygon points="108,295 126,295 126,246 114,246" />
            </g>
          )}
          {/* Palm silhouettes */}
          <g fill="#1F1214" opacity="0.92">
            <path d="M52 380 Q 62 270 92 196" fill="none" stroke="#1F1214" strokeWidth="9" strokeLinecap="round" />
            <path d="M92 196 Q 48 164 14 190 Q 52 184 92 196 Z" />
            <path d="M92 196 Q 124 152 162 174 Q 124 176 92 196 Z" />
            <path d="M92 196 Q 66 138 30 144 Q 68 158 92 196 Z" />
            <path d="M92 196 Q 134 190 158 228 Q 122 204 92 196 Z" />

            <path d="M862 390 Q 848 275 820 206" fill="none" stroke="#1F1214" strokeWidth="9" strokeLinecap="round" />
            <path d="M820 206 Q 778 176 748 206 Q 786 196 820 206 Z" />
            <path d="M820 206 Q 856 160 902 182 Q 860 186 820 206 Z" />
            <path d="M820 206 Q 796 146 760 154 Q 794 170 820 206 Z" />
          </g>
        </g>
      )}

      {/* Subtle ambient rim circle at bottom */}
      <ellipse cx="460" cy="486" rx="340" ry="30" fill="#090604" opacity="0.65" />
      <ellipse cx="460" cy="486" rx="280" ry="18" fill={theme.ambientRim} opacity="0.06" />
    </g>
  );
}

function WindowScenery({
  districtId,
  clipId,
  x,
  y,
  w,
  h,
}: {
  districtId: CafeDistrictId;
  clipId: string;
  x: number;
  y: number;
  w: number;
  h: number;
}) {
  const theme = DISTRICT_THEME[districtId];
  return (
    <g clipPath={`url(#${clipId})`}>
      <linearGradient id={`${clipId}-grad`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor={theme.windowTintTop} />
        <stop offset="100%" stopColor={theme.windowTintBottom} />
      </linearGradient>
      <rect x={x} y={y} width={w} height={h} fill={`url(#${clipId}-grad)`} />
      {districtId === 'scbd' && (
        <g opacity="0.7">
          <rect x={x + 6} y={y + h * 0.45} width={14} height={h * 0.6} fill="#0F162A" />
          <rect x={x + 24} y={y + h * 0.25} width={16} height={h * 0.8} fill="#141E38" />
          <circle cx={x + 30} cy={y + h * 0.4} r="1.4" fill="#E2B45A" />
          <circle cx={x + 35} cy={y + h * 0.52} r="1.4" fill="#85B4F0" />
          <circle cx={x + 12} cy={y + h * 0.62} r="1.3" fill="#E2B45A" />
        </g>
      )}
      {(districtId === 'pantai' || districtId === 'canggu' || districtId === 'kuta' || districtId === 'sanur') && (
        <g opacity="0.85">
          <circle cx={x + w * 0.55} cy={y + h * 0.52} r={Math.min(w, h) * 0.2} fill="#F7C97E" />
          <rect x={x} y={y + h * 0.68} width={w} height={h * 0.35} fill={districtId === 'sanur' ? '#174359' : '#562834'} opacity="0.78" />
          <line x1={x} y1={y + h * 0.68} x2={x + w} y2={y + h * 0.68} stroke="#F6B86C" strokeWidth="1.2" />
        </g>
      )}
      {(districtId === 'alun-alun' || districtId === 'malioboro' || districtId === 'tugu') && (
        <g opacity="0.82">
          <circle cx={x + w * 0.32} cy={y + h * 0.38} r="4.5" fill={districtId === 'tugu' ? '#F2CA74' : '#E5534B'} />
          <circle cx={x + w * 0.7} cy={y + h * 0.42} r="4.5" fill="#E2B45A" />
          <circle cx={x + w * 0.52} cy={y + h * 0.65} r="12" fill="#E2B45A" opacity="0.22" />
        </g>
      )}
      {(districtId === 'kampus' || districtId === 'pogung') && (
        <g opacity="0.75">
          <circle cx={x + w * 0.25} cy={y + h * 0.85} r="16" fill="#0F2D27" />
          <circle cx={x + w * 0.78} cy={y + h * 0.82} r="14" fill="#133830" />
          <circle cx={x + w * 0.52} cy={y + h * 0.45} r="2" fill="#FCE6B6" />
        </g>
      )}
      {(districtId === 'kaliurang' || districtId === 'ubud') && (
        <g opacity="0.82">
          <path d={`M ${x} ${y + h * 0.82} Q ${x + w * 0.4} ${y + h * 0.48} ${x + w} ${y + h * 0.78} L ${x + w} ${y + h} L ${x} ${y + h} Z`} fill={districtId === 'ubud' ? '#245932' : '#123832'} />
          <circle cx={x + w * 0.66} cy={y + h * 0.42} r="2.2" fill="#E8E496" opacity="0.75" />
        </g>
      )}
      {/* Diagonal glass reflection sheen */}
      <line
        x1={x + 4}
        y1={y + h * 0.2}
        x2={x + w * 0.45}
        y2={y}
        stroke="#F7EFE4"
        strokeOpacity="0.18"
        strokeWidth="3"
      />
    </g>
  );
}

function FloorSlabAndTiles({ tier }: { tier: 1 | 2 | 3 | 4 }) {
  const c00 = iso(0, 0, 0);
  const c10 = iso(GRID_SIZE, 0, 0);
  const c11 = iso(GRID_SIZE, GRID_SIZE, 0);
  const c01 = iso(0, GRID_SIZE, 0);

  const b10 = iso(GRID_SIZE, 0, -SLAB_DEPTH);
  const b11 = iso(GRID_SIZE, GRID_SIZE, -SLAB_DEPTH);
  const b01 = iso(0, GRID_SIZE, -SLAB_DEPTH);

  const floorBaseFill =
    tier === 1
      ? '#5E3D26'
      : tier === 2
        ? '#4F3321'
        : tier === 3
          ? '#2D211B'
          : '#251B16';

  return (
    <g>
      {/* Thick walnut isometric base slab */}
      <polygon points={pts([c01, c11, b11, b01])} fill="#2B1C13" stroke="#180F0A" strokeWidth="1" />
      <polygon points={pts([c10, c11, b11, b10])} fill="#1F140E" stroke="#180F0A" strokeWidth="1" />
      {/* Brass bevel trim strip on Tier 3–4 */}
      {tier >= 3 && (
        <>
          <line
            x1={c01.x}
            y1={c01.y + 4}
            x2={c11.x}
            y2={c11.y + 4}
            stroke="#E2B45A"
            strokeWidth="2"
            strokeOpacity="0.7"
          />
          <line
            x1={c11.x}
            y1={c11.y + 4}
            x2={c10.x}
            y2={c10.y + 4}
            stroke="#B68A39"
            strokeWidth="2"
            strokeOpacity="0.65"
          />
        </>
      )}

      {/* Main floor diamond */}
      <polygon points={pts([c00, c10, c11, c01])} fill={floorBaseFill} stroke="#1B120C" strokeWidth="1.2" />

      {/* Floor pattern by tier */}
      {tier <= 2 &&
        // Warm wooden porch planks
        Array.from({ length: 10 }).map((_, i) => {
          const pA = iso(0, i + 0.5, 0);
          const pB = iso(GRID_SIZE, i + 0.5, 0);
          const pEdgeA = iso(0, i, 0);
          const pEdgeB = iso(GRID_SIZE, i, 0);
          return (
            <g key={i}>
              <polygon
                points={pts([
                  iso(0, i, 0),
                  iso(GRID_SIZE, i, 0),
                  iso(GRID_SIZE, i + 1, 0),
                  iso(0, i + 1, 0),
                ])}
                fill={i % 2 === 0 ? (tier === 1 ? '#6A462B' : '#583A26') : tier === 1 ? '#5B3B24' : '#4E3220'}
                opacity="0.85"
              />
              <line
                x1={pEdgeA.x}
                y1={pEdgeA.y}
                x2={pEdgeB.x}
                y2={pEdgeB.y}
                stroke="#3A2315"
                strokeWidth="0.9"
                strokeOpacity="0.65"
              />
              {i % 3 === 0 && (
                <line
                  x1={pA.x + (pB.x - pA.x) * 0.45}
                  y1={pA.y + (pB.y - pA.y) * 0.45}
                  x2={pA.x + (pB.x - pA.x) * 0.48}
                  y2={pA.y + (pB.y - pA.y) * 0.48}
                  stroke="#3A2315"
                  strokeWidth="1"
                  strokeOpacity="0.5"
                />
              )}
            </g>
          );
        })}

      {tier >= 3 && (
        // Classic checkerboard batik/terracotta/espresso café tiles
        <g>
          {Array.from({ length: 10 }).map((_, u) =>
            Array.from({ length: 10 }).map((__, v) => {
              const odd = (u + v) % 2 === 0;
              const fill =
                tier === 4
                  ? odd
                    ? '#3A281E'
                    : '#2A1D16'
                  : odd
                    ? '#523426'
                    : '#312119';
              const tile = [iso(u, v), iso(u + 1, v), iso(u + 1, v + 1), iso(u, v + 1)];
              const center = iso(u + 0.5, v + 0.5);
              return (
                <g key={`${u}-${v}`}>
                  <polygon
                    points={pts(tile)}
                    fill={fill}
                    stroke="#1D130E"
                    strokeWidth="0.6"
                  />
                  {/* Subtle diamond batik inlay on alternating tiles */}
                  {tier === 4 && odd && (u + v) % 4 === 0 && (
                    <polygon
                      points={pts([
                        iso(u + 0.5, v + 0.28),
                        iso(u + 0.72, v + 0.5),
                        iso(u + 0.5, v + 0.72),
                        iso(u + 0.28, v + 0.5),
                      ])}
                      fill="#E2B45A"
                      opacity="0.14"
                    />
                  )}
                  {tier === 3 && !odd && (
                    <circle cx={center.x} cy={center.y} r="1.4" fill="#E2B45A" opacity="0.11" />
                  )}
                </g>
              );
            }),
          )}
        </g>
      )}

      {/* Tier 2 warm woven rug in center */}
      {tier === 2 && (
        <g>
          <polygon
            points={pts([iso(3.2, 3.0), iso(8.4, 3.0), iso(8.4, 8.2), iso(3.2, 8.2)])}
            fill="#6B2B23"
            stroke="#E2B45A"
            strokeWidth="1.6"
            opacity="0.88"
          />
          <polygon
            points={pts([iso(3.7, 3.5), iso(7.9, 3.5), iso(7.9, 7.7), iso(3.7, 7.7)])}
            fill="none"
            stroke="#F7EFE4"
            strokeWidth="1"
            strokeDasharray="4 4"
            opacity="0.45"
          />
        </g>
      )}

      {/* Tier 3–4 billiard emerald runner / border accent */}
      {tier >= 3 && (
        <polygon
          points={pts([iso(0.25, 0.25), iso(9.75, 0.25), iso(9.75, 9.75), iso(0.25, 9.75)])}
          fill="none"
          stroke={tier === 4 ? '#E2B45A' : '#1EA876'}
          strokeWidth="1.4"
          strokeOpacity="0.28"
        />
      )}

      {/* Cozy entrance welcome mat near front-left edge */}
      <polygon
        points={pts([iso(2.2, 8.55), iso(4.1, 8.55), iso(4.1, 9.45), iso(2.2, 9.45)])}
        fill={tier >= 3 ? '#1A5D44' : '#7A3A2B'}
        stroke="#E2B45A"
        strokeWidth="1"
        strokeOpacity="0.55"
      />
    </g>
  );
}

function WallsAndArchitecture({
  tier,
  districtId,
  unlockedGameCount,
  enabledCosmetics,
  donorName,
  cafeName,
  locale,
}: {
  tier: 1 | 2 | 3 | 4;
  districtId: CafeDistrictId;
  unlockedGameCount: number;
  enabledCosmetics: SupporterCosmeticId[];
  donorName?: string;
  cafeName?: string;
  locale: 'id' | 'en';
}) {
  const wallH = getWallHeight(tier);
  const c00 = iso(0, 0, 0);
  const c01 = iso(0, GRID_SIZE, 0);
  const c10 = iso(GRID_SIZE, 0, 0);
  const t00 = iso(0, 0, wallH);
  const t01 = iso(0, GRID_SIZE, wallH);
  const t10 = iso(GRID_SIZE, 0, wallH);

  const hasWallOfFame = enabledCosmetics.includes('wall-of-fame');
  const hasSupporterTitle = enabledCosmetics.includes('gelar-supporter');

  const shelfGames = Math.max(2, Math.min(18, unlockedGameCount));

  // Wall color palette per tier
  const leftWallFill =
    tier === 1 ? '#3D271A' : tier === 2 ? '#593324' : tier === 3 ? '#2B201A' : '#241812';
  const rightWallFill =
    tier === 1 ? '#322015' : tier === 2 ? '#4B2B1E' : tier === 3 ? '#231A15' : '#1E140F';

  // Left wall arched windows (computed in screen coords along u=0 plane)
  const makeWallRect = (v0: number, v1: number, z0: number, z1: number) =>
    pts([iso(0, v0, z1), iso(0, v1, z1), iso(0, v1, z0), iso(0, v0, z0)]);

  const makeRightWallRect = (u0: number, u1: number, z0: number, z1: number) =>
    pts([iso(u0, 0, z1), iso(u1, 0, z1), iso(u1, 0, z0), iso(u0, 0, z0)]);

  // Helper for arched window polygon approximation on left wall (u=0)
  const makeLeftArchPath = (vStart: number, vEnd: number, zBottom: number, zSpring: number, zTop: number) => {
    const pBL = iso(0, vStart, zBottom);
    const pBR = iso(0, vEnd, zBottom);
    const pSR = iso(0, vEnd, zSpring);
    const pSL = iso(0, vStart, zSpring);
    const pMid = iso(0, (vStart + vEnd) / 2, zTop);
    return `M ${pBL.x.toFixed(1)} ${pBL.y.toFixed(1)} L ${pBR.x.toFixed(1)} ${pBR.y.toFixed(1)} L ${pSR.x.toFixed(1)} ${pSR.y.toFixed(1)} Q ${pMid.x.toFixed(1)} ${(pMid.y - 8).toFixed(1)} ${pSL.x.toFixed(1)} ${pSL.y.toFixed(1)} Z`;
  };

  // Board game shelf right wall coords (u: 1.5..5.2, v: 0..0.75)
  const shelfRows = [
    { z0: 26, z1: 42 },
    { z0: 46, z1: 62 },
    { z0: 66, z1: 82 },
  ];

  // Wall of Fame plaque position on right wall (u: 6.1..9.1, z: 42..92)
  const wofFrame = isoBoxPath(6.0, 0.0, 9.0, 0.16, 40, 90);
  const wofCenter = iso(7.5, 0.18, 66);

  return (
    <g>
      {/* Back walls (Tier 1 uses airy porch half-wall + wooden posts so sky shines through!) */}
      {tier === 1 ? (
        <g>
          {/* Porch half-wall left */}
          <polygon
            points={pts([iso(0, 0, 44), iso(0, GRID_SIZE, 44), c01, c00])}
            fill={leftWallFill}
            stroke="#24150C"
            strokeWidth="1"
          />
          {/* Porch half-wall right */}
          <polygon
            points={pts([iso(0, 0, 44), iso(GRID_SIZE, 0, 44), c10, c00])}
            fill={rightWallFill}
            stroke="#24150C"
            strokeWidth="1"
          />
          {/* Porch wooden support pillars */}
          {[0, 3.4, 6.8, 9.8].map((v, i) => {
            const p = iso(0, v, 0);
            const pt = iso(0, v, wallH + 6);
            return (
              <line key={`pl-${i}`} x1={p.x} y1={p.y} x2={pt.x} y2={pt.y} stroke="#4B3222" strokeWidth="6" />
            );
          })}
          {[3.4, 6.8, 9.8].map((u, i) => {
            const p = iso(u, 0, 0);
            const pt = iso(u, 0, wallH + 6);
            return (
              <line key={`pr-${i}`} x1={p.x} y1={p.y} x2={pt.x} y2={pt.y} stroke="#3E281B" strokeWidth="6" />
            );
          })}
          {/* Striped terracotta & cream tarp awning across left wall */}
          {Array.from({ length: 8 }).map((_, i) => {
            const v0 = (i * 10) / 8;
            const v1 = ((i + 1) * 10) / 8;
            return (
              <polygon
                key={`awl-${i}`}
                points={pts([
                  iso(-0.15, v0, wallH + 16),
                  iso(-0.15, v1, wallH + 16),
                  iso(1.15, v1, wallH - 12),
                  iso(1.15, v0, wallH - 12),
                ])}
                fill={i % 2 === 0 ? '#E5534B' : '#F7EFE4'}
                stroke="#2F1F16"
                strokeWidth="0.6"
              />
            );
          })}
          {/* Striped tarp awning across right wall */}
          {Array.from({ length: 8 }).map((_, i) => {
            const u0 = (i * 10) / 8;
            const u1 = ((i + 1) * 10) / 8;
            return (
              <polygon
                key={`awr-${i}`}
                points={pts([
                  iso(u0, -0.15, wallH + 16),
                  iso(u1, -0.15, wallH + 16),
                  iso(u1, 1.15, wallH - 12),
                  iso(u0, 1.15, wallH - 12),
                ])}
                fill={i % 2 === 0 ? '#C9443C' : '#EEDFC9'}
                stroke="#2F1F16"
                strokeWidth="0.6"
              />
            );
          })}
          {/* Chalkboard menu sign hanging on right porch wall */}
          <g>
            <polygon
              points={makeRightWallRect(6.0, 8.6, 48, 84)}
              fill="#181F1A"
              stroke="#6A462B"
              strokeWidth="2.5"
            />
            {(() => {
              const m = iso(7.3, 0.08, 69);
              return (
                <g transform={`translate(${m.x.toFixed(1)}, ${m.y.toFixed(1)}) skewY(23.5)`}>
                  <text
                    x="0"
                    y="-8"
                    textAnchor="middle"
                    fontSize="8.5"
                    fontWeight="700"
                    fill="#E2B45A"
                    letterSpacing="0.8"
                  >
                    MENU WARKOP
                  </text>
                  <text x="0" y="3" textAnchor="middle" fontSize="6.5" fill="#F7EFE4" opacity="0.85">
                    Kopi Tubruk • Teh
                  </text>
                  <text x="0" y="12" textAnchor="middle" fontSize="6.5" fill="#1EA876" opacity="0.9">
                    Indomie • Gaple
                  </text>
                </g>
              );
            })()}
          </g>
        </g>
      ) : (
        <g>
          {/* Solid back-left wall */}
          <polygon points={pts([t00, t01, c01, c00])} fill={leftWallFill} stroke="#1B120C" strokeWidth="1.2" />
          {/* Solid back-right wall */}
          <polygon points={pts([t00, t10, c10, c00])} fill={rightWallFill} stroke="#1B120C" strokeWidth="1.2" />

          {/* Brick accent texture rows on Tier 2 */}
          {tier === 2 && (
            <g opacity="0.22" stroke="#24120A" strokeWidth="0.8">
              {[24, 42, 60, 78, 94].map((z) => (
                <g key={z}>
                  <line x1={iso(0, 0, z).x} y1={iso(0, 0, z).y} x2={iso(0, 10, z).x} y2={iso(0, 10, z).y} />
                  <line x1={iso(0, 0, z).x} y1={iso(0, 0, z).y} x2={iso(10, 0, z).x} y2={iso(10, 0, z).y} />
                </g>
              ))}
            </g>
          )}

          {/* Walnut wainscoting lower panel */}
          <polygon points={makeWallRect(0, 10, 0, 34)} fill="#2E1E15" stroke="#180F0A" strokeWidth="0.8" />
          <polygon points={makeRightWallRect(0, 10, 0, 34)} fill="#251810" stroke="#180F0A" strokeWidth="0.8" />
          {/* Wainscot brass or oak top rail */}
          <line
            x1={iso(0, 0, 34).x}
            y1={iso(0, 0, 34).y}
            x2={iso(0, 10, 34).x}
            y2={iso(0, 10, 34).y}
            stroke={tier >= 3 ? '#E2B45A' : '#6F492D'}
            strokeWidth={tier >= 3 ? '2' : '2.6'}
            strokeOpacity={tier >= 3 ? '0.65' : '0.8'}
          />
          <line
            x1={iso(0, 0, 34).x}
            y1={iso(0, 0, 34).y}
            x2={iso(10, 0, 34).x}
            y2={iso(10, 0, 34).y}
            stroke={tier >= 3 ? '#E2B45A' : '#6F492D'}
            strokeWidth={tier >= 3 ? '2' : '2.6'}
            strokeOpacity={tier >= 3 ? '0.65' : '0.8'}
          />

          {/* Top cornice crown molding */}
          <polygon
            points={pts([iso(0, 0, wallH + 6), iso(0, 10, wallH + 6), t01, t00])}
            fill="#3B2619"
            stroke="#180F0A"
            strokeWidth="0.8"
          />
          <polygon
            points={pts([iso(0, 0, wallH + 6), iso(10, 0, wallH + 6), t10, t00])}
            fill="#2E1D13"
            stroke="#180F0A"
            strokeWidth="0.8"
          />
          {tier >= 3 && (
            <>
              <line x1={t00.x} y1={t00.y} x2={t01.x} y2={t01.y} stroke="#E2B45A" strokeWidth="1.6" strokeOpacity="0.6" />
              <line x1={t00.x} y1={t00.y} x2={t10.x} y2={t10.y} stroke="#E2B45A" strokeWidth="1.6" strokeOpacity="0.6" />
            </>
          )}

          {/* Tall arched windows on left wall showing district scenery */}
          {(tier === 2
            ? [
                { v0: 6.2, v1: 8.6, z0: 44, zS: 76, zT: 90 },
              ]
            : tier === 3
              ? [
                  { v0: 2.2, v1: 4.5, z0: 42, zS: 86, zT: 103 },
                  { v0: 5.9, v1: 8.3, z0: 42, zS: 86, zT: 103 },
                ]
              : [
                  { v0: 1.8, v1: 4.1, z0: 40, zS: 92, zT: 112 },
                  { v0: 5.5, v1: 8.3, z0: 36, zS: 96, zT: 118 },
                ]
          ).map((win, idx) => {
            const pathD = makeLeftArchPath(win.v0, win.v1, win.z0, win.zS, win.zT);
            const pBL = iso(0, win.v0, win.z0);
            const pBR = iso(0, win.v1, win.z0);
            const pTop = iso(0, (win.v0 + win.v1) / 2, win.zT);
            const minX = Math.min(pBL.x, pBR.x);
            const maxX = Math.max(pBL.x, pBR.x);
            const minY = pTop.y - 6;
            const maxY = Math.max(pBL.y, pBR.y);
            const clipId = `jm-win-clip-${idx}`;
            const midV = (win.v0 + win.v1) / 2;
            const midZ = (win.z0 + win.zS) / 2;
            return (
              <g key={clipId}>
                <defs>
                  <clipPath id={clipId}>
                    <path d={pathD} />
                  </clipPath>
                </defs>
                <WindowScenery
                  districtId={districtId}
                  clipId={clipId}
                  x={minX}
                  y={minY}
                  w={maxX - minX}
                  h={maxY - minY}
                />
                {/* Window mullions */}
                <line
                  x1={iso(0, midV, win.z0).x}
                  y1={iso(0, midV, win.z0).y}
                  x2={iso(0, midV, win.zT).x}
                  y2={iso(0, midV, win.zT).y}
                  stroke={tier >= 4 ? '#E2B45A' : '#3B2518'}
                  strokeWidth="2"
                  strokeOpacity="0.85"
                />
                <line
                  x1={iso(0, win.v0, midZ).x}
                  y1={iso(0, win.v0, midZ).y}
                  x2={iso(0, win.v1, midZ).x}
                  y2={iso(0, win.v1, midZ).y}
                  stroke={tier >= 4 ? '#E2B45A' : '#3B2518'}
                  strokeWidth="2"
                  strokeOpacity="0.85"
                />
                {/* Ornate frame border */}
                <path
                  d={pathD}
                  fill="none"
                  stroke={tier >= 3 ? '#E2B45A' : '#6A462B'}
                  strokeWidth={tier === 4 ? '3' : '2.4'}
                  strokeOpacity="0.9"
                />
              </g>
            );
          })}

          {/* Corner column pilaster */}
          <line x1={c00.x} y1={c00.y} x2={t00.x} y2={t00.y} stroke="#1B120C" strokeWidth="3.5" />
          <line
            x1={c00.x}
            y1={c00.y}
            x2={t00.x}
            y2={t00.y}
            stroke={tier >= 3 ? '#E2B45A' : '#5E3E29'}
            strokeWidth="1.1"
            strokeOpacity="0.45"
          />

          {/* Café Banner Nameplate on back-left wall top (or near center) */}
          {cafeName && (
            <g>
              {(() => {
                const sc = iso(0.08, 4.9, wallH - 12);
                return (
                  <g transform={`translate(${sc.x.toFixed(1)}, ${sc.y.toFixed(1)}) skewY(-23.2)`}>
                    <rect
                      x="-48"
                      y="-11"
                      width="96"
                      height="21"
                      rx="4"
                      fill="#18100B"
                      stroke="#E2B45A"
                      strokeWidth="1.4"
                    />
                    <text
                      x="0"
                      y="3"
                      textAnchor="middle"
                      fontSize="9"
                      fontWeight="700"
                      fill="#F7EFE4"
                      letterSpacing="0.6"
                    >
                      {cafeName.slice(0, 16).toUpperCase()}
                    </text>
                    {hasSupporterTitle && (
                      <circle cx="-39" cy="-0.5" r="3" fill="#E2B45A" />
                    )}
                  </g>
                );
              })()}
            </g>
          )}
        </g>
      )}

      {/* Board Game Shelf along back-right wall (Tier 2–4, tiny rack on Tier 1) */}
      <g>
        {(() => {
          const shelfU0 = tier === 1 ? 2.2 : 1.7;
          const shelfU1 = tier === 1 ? 4.4 : tier === 4 ? 5.5 : 4.9;
          const shelfH = tier === 1 ? 58 : tier === 4 ? 92 : 84;
          const box = isoBoxPath(shelfU0, 0.08, shelfU1, 0.82, 0, shelfH);
          const visibleRows = tier === 1 ? shelfRows.slice(0, 2) : shelfRows;
          return (
            <g>
              <polygon points={box.top} fill="#4B3222" stroke="#1E130C" strokeWidth="1" />
              <polygon points={box.left} fill="#322016" stroke="#1E130C" strokeWidth="1" />
              <polygon points={box.right} fill="#261810" stroke="#1E130C" strokeWidth="1" />
              {/* Illuminated collector top glow on Tier 4 */}
              {tier === 4 && (
                <line
                  x1={iso(shelfU0 + 0.1, 0.78, shelfH - 2).x}
                  y1={iso(shelfU0 + 0.1, 0.78, shelfH - 2).y}
                  x2={iso(shelfU1 - 0.1, 0.78, shelfH - 2).x}
                  y2={iso(shelfU1 - 0.1, 0.78, shelfH - 2).y}
                  stroke="#FCE6B6"
                  strokeWidth="2.5"
                  strokeOpacity="0.85"
                />
              )}
              {/* Shelf compartments filled by unlockedGameCount */}
              {visibleRows.map((row, ri) => {
                const perRow = Math.ceil(shelfGames / visibleRows.length);
                const startIdx = ri * 6;
                const countHere = Math.max(0, Math.min(6, shelfGames - startIdx));
                const slotCount = tier === 1 ? Math.min(3, countHere || 1) : countHere;
                const gap = (shelfU1 - shelfU0 - 0.36) / 6;
                return (
                  <g key={ri}>
                    {/* Dark recess */}
                    <polygon
                      points={pts([
                        iso(shelfU0 + 0.14, 0.82, row.z1 - 2),
                        iso(shelfU1 - 0.14, 0.82, row.z1 - 2),
                        iso(shelfU1 - 0.14, 0.82, row.z0),
                        iso(shelfU0 + 0.14, 0.82, row.z0),
                      ])}
                      fill="#160F0A"
                    />
                    {/* Colorful board game boxes */}
                    {Array.from({ length: slotCount }).map((__, bi) => {
                      const bu0 = shelfU0 + 0.2 + bi * (tier === 1 ? 0.62 : gap);
                      const bu1 = bu0 + (tier === 1 ? 0.48 : Math.min(0.46, gap * 0.82));
                      const bh = row.z0 + 10 + ((bi + ri) % 3) * 2.2;
                      const color = GAME_BOX_COLORS[(ri * 6 + bi) % GAME_BOX_COLORS.length];
                      return (
                        <polygon
                          key={bi}
                          points={pts([
                            iso(bu0, 0.85, bh),
                            iso(bu1, 0.85, bh),
                            iso(bu1, 0.85, row.z0 + 1),
                            iso(bu0, 0.85, row.z0 + 1),
                          ])}
                          fill={color}
                          stroke="#1B120C"
                          strokeWidth="0.6"
                        />
                      );
                    })}
                    {/* Subtle shelf rail */}
                    <line
                      x1={iso(shelfU0 + 0.1, 0.84, row.z0).x}
                      y1={iso(shelfU0 + 0.1, 0.84, row.z0).y}
                      x2={iso(shelfU1 - 0.1, 0.84, row.z0).x}
                      y2={iso(shelfU1 - 0.1, 0.84, row.z0).y}
                      stroke={tier === 4 ? '#E2B45A' : '#6A462B'}
                      strokeWidth="1.4"
                      opacity={perRow > 0 ? 0.9 : 0.4}
                    />
                  </g>
                );
              })}
            </g>
          );
        })()}
      </g>

      {/* Wall of Fame Framed Glowing Brass Plaque (Saweria cosmetic) */}
      {hasWallOfFame && (
        <g className="jm-subtle-glow">
          <polygon points={wofFrame.top} fill="#E2B45A" stroke="#7A5618" strokeWidth="0.8" />
          <polygon points={wofFrame.left} fill="#1B120C" stroke="#E2B45A" strokeWidth="2.4" />
          <polygon points={wofFrame.right} fill="#8D6520" stroke="#5A3E10" strokeWidth="0.8" />
          {/* Ambient glow halo */}
          <ellipse cx={wofCenter.x} cy={wofCenter.y} rx="42" ry="26" fill="url(#jm-lamp-halo)" opacity="0.55" />
          <g transform={`translate(${wofCenter.x.toFixed(1)}, ${wofCenter.y.toFixed(1)}) skewY(23.2)`}>
            <rect x="-38" y="-17" width="76" height="34" rx="2" fill="#17100B" stroke="#E2B45A" strokeWidth="1" />
            <text x="0" y="-6" textAnchor="middle" fontSize="6.4" fontWeight="700" fill="#E2B45A" letterSpacing="1">
              ★ WALL OF FAME ★
            </text>
            <text x="0" y="6" textAnchor="middle" fontSize="8.8" fontWeight="800" fill="#F7EFE4">
              {(donorName || 'SUPPORTER').slice(0, 12).toUpperCase()}
            </text>
            <text x="0" y="14" textAnchor="middle" fontSize="5.2" fill="#3CB8B0" opacity="0.9">
              {locale === 'id' ? 'PENDUKUNG KAFE' : 'CAFE PATRON'}
            </text>
          </g>
        </g>
      )}

      {/* Hanging warm brass pendant lamps (Tier 2–4) */}
      {tier >= 2 && (
        <g>
          {(tier === 2
            ? [
                { u: 4.5, v: 4.5 },
                { u: 7.0, v: 5.5 },
              ]
            : tier === 3
              ? [
                  { u: 3.5, v: 3.8 },
                  { u: 6.2, v: 3.8 },
                  { u: 6.2, v: 6.8 },
                ]
              : [
                  { u: 3.6, v: 3.4 },
                  { u: 6.6, v: 3.4 },
                  { u: 5.2, v: 6.6 },
                  { u: 7.8, v: 6.2 },
                ]
          ).map((l, idx) => {
            const topP = iso(l.u, l.v, wallH + 22);
            const bulbP = iso(l.u, l.v, wallH - 12);
            return (
              <g key={`lamp-${idx}`}>
                <line x1={topP.x} y1={topP.y} x2={bulbP.x} y2={bulbP.y} stroke="#1D140E" strokeWidth="1.2" />
                <circle cx={bulbP.x} cy={bulbP.y + 4} r="28" fill="url(#jm-lamp-halo)" opacity="0.4" />
                <path
                  d={`M ${bulbP.x - 9} ${bulbP.y + 3} Q ${bulbP.x} ${bulbP.y - 6} ${bulbP.x + 9} ${bulbP.y + 3} Z`}
                  fill="#E2B45A"
                  stroke="#5E4014"
                  strokeWidth="0.9"
                />
                <circle cx={bulbP.x} cy={bulbP.y + 4} r="2.8" fill="#FFF2D1" />
              </g>
            );
          })}
        </g>
      )}

      {/* Tier 4 Grand Arena Café glowing festoon string lights */}
      {tier === 4 && (
        <g>
          <path
            d={`M ${t01.x} ${t01.y + 6} Q 460 112 ${t10.x} ${t10.y + 6}`}
            fill="none"
            stroke="#3B291E"
            strokeWidth="1.1"
          />
          <path
            d={`M ${iso(0, 5.2, wallH + 2).x} ${iso(0, 5.2, wallH + 2).y} Q 460 90 ${iso(5.2, 0, wallH + 2).x} ${iso(5.2, 0, wallH + 2).y}`}
            fill="none"
            stroke="#3B291E"
            strokeWidth="1"
          />
          {[0.12, 0.24, 0.36, 0.48, 0.6, 0.72, 0.84].map((t, i) => {
            const x = t01.x + (t10.x - t01.x) * t;
            const yBase = (1 - t) * (1 - t) * (t01.y + 6) + 2 * (1 - t) * t * 112 + t * t * (t10.y + 6);
            return (
              <g key={`sl-${i}`} className="jm-twinkle" style={{ animationDelay: `${i * 0.35}s` }}>
                <circle cx={x} cy={yBase + 3} r="8" fill="url(#jm-lamp-halo)" opacity="0.55" />
                <circle cx={x} cy={yBase + 3} r="2.2" fill="#FFF2D1" />
              </g>
            );
          })}
        </g>
      )}

      {/* Potted lush plants (Tier 3–4) */}
      {tier >= 3 && (
        <g>
          {[
            { u: 0.75, v: 9.0 },
            { u: 9.25, v: 0.9 },
          ].map((pl, idx) => {
            const b = iso(pl.u, pl.v, 0);
            return (
              <g key={`plant-${idx}`} transform={`translate(${b.x.toFixed(1)}, ${b.y.toFixed(1)})`}>
                <ellipse cx="0" cy="0" rx="12" ry="6" fill="#0B0705" opacity="0.45" />
                <polygon points="-8,-16 8,-16 6,-1 -6,-1" fill="#A65A38" stroke="#2F1F16" strokeWidth="1" />
                <ellipse cx="0" cy="-16" rx="8" ry="3.5" fill="#4B2E1E" />
                <path d="M0,-16 Q-18,-28 -14,-44 Q-4,-32 0,-18 Z" fill="#1EA876" stroke="#0E523A" strokeWidth="0.8" />
                <path d="M0,-16 Q18,-26 14,-42 Q5,-30 0,-18 Z" fill="#188C62" stroke="#0E523A" strokeWidth="0.8" />
                <path d="M0,-18 Q-2,-44 4,-52 Q6,-34 0,-18 Z" fill="#3CB8B0" stroke="#155D58" strokeWidth="0.8" />
              </g>
            );
          })}
        </g>
      )}
    </g>
  );
}

function TournamentDais() {
  const base = isoBoxPath(0.65, 0.55, 2.05, 1.95, 0, 10);
  const pedestal = isoBoxPath(1.05, 0.95, 1.65, 1.55, 10, 26);
  const top = iso(1.35, 1.25, 26);
  return (
    <g>
      {/* Emerald & brass corner dais */}
      <polygon points={base.top} fill="#175B43" stroke="#E2B45A" strokeWidth="1.2" />
      <polygon points={base.left} fill="#0F3C2C" stroke="#E2B45A" strokeWidth="0.9" />
      <polygon points={base.right} fill="#0B2E22" stroke="#E2B45A" strokeWidth="0.9" />
      {/* Pedestal */}
      <polygon points={pedestal.top} fill="#3A261A" stroke="#E2B45A" strokeWidth="0.9" />
      <polygon points={pedestal.left} fill="#2B1C13" stroke="#160E0A" strokeWidth="0.8" />
      <polygon points={pedestal.right} fill="#20150E" stroke="#160E0A" strokeWidth="0.8" />
      {/* Brass Cup Trophy */}
      <g transform={`translate(${top.x.toFixed(1)}, ${top.y.toFixed(1)})`}>
        <circle cx="0" cy="-16" r="18" fill="url(#jm-lamp-halo)" opacity="0.55" />
        <rect x="-5" y="-4" width="10" height="4" rx="1" fill="#A67C28" />
        <rect x="-2" y="-11" width="4" height="8" fill="#E2B45A" />
        <path d="M-7,-24 L7,-24 L5,-11 L-5,-11 Z" fill="#F2CB72" stroke="#8C651C" strokeWidth="0.9" />
        <path d="M-7,-22 Q-12,-20 -6,-15" fill="none" stroke="#E2B45A" strokeWidth="1.6" />
        <path d="M7,-22 Q12,-20 6,-15" fill="none" stroke="#E2B45A" strokeWidth="1.6" />
      </g>
    </g>
  );
}

function ChibiCharacter({
  x,
  y,
  shellColor,
  shirtColor,
  accentColor,
  bobDelay = 0,
  apron = false,
  tray = false,
  medal = false,
  facing = 'right',
}: {
  x: number;
  y: number;
  shellColor: string;
  shirtColor: string;
  accentColor: string;
  bobDelay?: number;
  apron?: boolean;
  tray?: boolean;
  medal?: boolean;
  facing?: 'left' | 'right';
}) {
  const dir = facing === 'right' ? 1 : -1;
  return (
    <g transform={`translate(${x.toFixed(1)}, ${y.toFixed(1)})`}>
      <g className="jm-bob" style={{ animationDelay: `${bobDelay.toFixed(2)}s` }}>
        {/* Contact shadow */}
        <ellipse cx="0" cy="2" rx="10" ry="4.5" fill="#0A0604" opacity="0.4" />
        {/* Torso / Shirt */}
        <path
          d="M -9 -2 Q -9 -17 0 -17 Q 9 -17 9 -2 Z"
          fill={shirtColor}
          stroke="#1B120C"
          strokeWidth="1.2"
        />
        {/* Barista / staff apron */}
        {apron && (
          <path d="M -5.5 -2 L -5 -13 L 5 -13 L 5.5 -2 Z" fill="#F7EFE4" opacity="0.92" />
        )}
        {/* Jagoan gold medal */}
        {medal && (
          <g>
            <path d="M -3 -15 L 0 -9 L 3 -15" fill="none" stroke="#E5534B" strokeWidth="1.5" />
            <circle cx="0" cy="-9" r="3" fill="#E2B45A" stroke="#7A5618" strokeWidth="0.8" />
          </g>
        )}
        {/* Head */}
        <circle cx="0" cy="-24" r="9.2" fill={shellColor} stroke="#1B120C" strokeWidth="1.2" />
        {/* Hair / cap accent cap */}
        <path
          d="M -9.2 -25 Q -7 -35 1 -34 Q 9.5 -33 9.2 -24 Q 4 -29 -4 -28 Z"
          fill={accentColor}
          stroke="#1B120C"
          strokeWidth="0.9"
        />
        {/* Cute eyes & gentle smile */}
        <circle cx={dir * 2.5 - 2.2} cy="-23.2" r="1.15" fill="#1B120C" />
        <circle cx={dir * 2.5 + 2.2} cy="-23.2" r="1.15" fill="#1B120C" />
        <path
          d={`M ${dir * 2.2 - 2} -19.8 Q ${dir * 2.2} -18.2 ${dir * 2.2 + 2} -19.8`}
          fill="none"
          stroke="#1B120C"
          strokeWidth="1"
          strokeLinecap="round"
        />
        {/* Rosy cheeks */}
        <circle cx={dir * 2.5 - 4.4} cy="-21.4" r="1.3" fill="#E5534B" opacity="0.32" />
        <circle cx={dir * 2.5 + 4.4} cy="-21.4" r="1.3" fill="#E5534B" opacity="0.32" />
        {/* Pelayan brass serving tray */}
        {tray && (
          <g transform={`translate(${dir * 12}, -11)`}>
            <ellipse cx="0" cy="0" rx="8" ry="3.2" fill="#E2B45A" stroke="#6F4F14" strokeWidth="0.9" />
            <rect x="-2.5" y="-5" width="5" height="4.5" rx="1" fill="#F7EFE4" stroke="#4B3222" strokeWidth="0.6" />
          </g>
        )}
      </g>
    </g>
  );
}

function EspressoBarCounter({
  tier,
  hasGoldenEspresso,
  barista,
}: {
  tier: 1 | 2 | 3 | 4;
  hasGoldenEspresso: boolean;
  barista?: CafeStaffState;
}) {
  const counterBox = isoBoxPath(0.65, 2.25, 2.0, 6.25, 0, 26);
  const machinePos = iso(1.3, 3.05, 26);
  const domePos = iso(1.35, 5.15, 26);
  const baristaPos = iso(0.92, 4.15, 8);

  return (
    <g>
      {/* Barista standing behind counter */}
      {barista && (
        <ChibiCharacter
          x={baristaPos.x}
          y={baristaPos.y}
          shellColor="#F2CBA5"
          shirtColor="#1EA876"
          accentColor="#2F1F16"
          apron
          facing="right"
          bobDelay={0.4}
        />
      )}

      {/* Walnut / royal espresso counter body */}
      <polygon
        points={counterBox.left}
        fill={tier >= 3 ? '#2B1C13' : '#4A2F1F'}
        stroke="#180F0A"
        strokeWidth="1"
      />
      <polygon
        points={counterBox.right}
        fill={tier >= 3 ? '#1F140E' : '#3C2518'}
        stroke="#180F0A"
        strokeWidth="1"
      />
      {/* Brass bar front inlay strips */}
      {tier >= 3 && (
        <line
          x1={iso(2.0, 2.35, 16).x}
          y1={iso(2.0, 2.35, 16).y}
          x2={iso(2.0, 6.15, 16).x}
          y2={iso(2.0, 6.15, 16).y}
          stroke="#E2B45A"
          strokeWidth="1.6"
          strokeOpacity="0.65"
        />
      )}
      {/* Marble / oak countertop */}
      <polygon
        points={counterBox.top}
        fill={tier >= 4 ? '#E8DCCB' : tier === 3 ? '#DDD0BE' : '#7A5134'}
        stroke="#2A1B12"
        strokeWidth="1.2"
      />

      {/* Espresso machine (Solid Gold when espresso-emas cosmetic enabled!) */}
      <g transform={`translate(${machinePos.x.toFixed(1)}, ${machinePos.y.toFixed(1)})`}>
        {hasGoldenEspresso ? (
          <g>
            <circle cx="0" cy="-10" r="22" fill="url(#jm-lamp-halo)" opacity="0.6" />
            <rect x="-12" y="-22" width="24" height="20" rx="3" fill="url(#jm-gold-grad)" stroke="#755210" strokeWidth="1.2" />
            <rect x="-9" y="-16" width="18" height="6" rx="1" fill="#3B2808" opacity="0.8" />
            <circle cx="0" cy="-5" r="2.2" fill="#FFF3CF" />
            {/* Sparkling gold glints */}
            <path d="M-13,-24 L-11,-20 L-7,-18 L-11,-16 L-13,-12 L-15,-16 L-19,-18 L-15,-20 Z" fill="#FFF8DC" className="jm-twinkle" />
            <path d="M13,-12 L14.5,-9 L17.5,-7.5 L14.5,-6 L13,-3 L11.5,-6 L8.5,-7.5 L11.5,-9 Z" fill="#FFF8DC" className="jm-twinkle" style={{ animationDelay: '0.8s' }} />
          </g>
        ) : tier >= 2 ? (
          <g>
            <rect x="-11" y="-19" width="22" height="17" rx="2.5" fill="#463E3A" stroke="#18120F" strokeWidth="1.1" />
            <rect x="-8" y="-14" width="16" height="5" rx="1" fill="#1C1816" />
            <circle cx="-4" cy="-6" r="1.8" fill="#E2B45A" />
            <circle cx="4" cy="-6" r="1.8" fill="#1EA876" />
          </g>
        ) : (
          // Simple Warkop coffee kettle
          <g>
            <path d="M-7,-2 L-6,-14 L6,-14 L7,-2 Z" fill="#B6BEC4" stroke="#2B2E30" strokeWidth="1" />
            <path d="M6,-11 Q12,-10 10,-5" fill="none" stroke="#2B2E30" strokeWidth="1.5" />
            <rect x="-4" y="-17" width="8" height="3" rx="1" fill="#3B2518" />
          </g>
        )}

        {/* Rising coffee steam wisps */}
        <path
          d="M -3 -24 Q -7 -32 -2 -40"
          fill="none"
          stroke="#F7EFE4"
          strokeWidth="1.6"
          strokeLinecap="round"
          className="jm-steam"
        />
        <path
          d="M 4 -24 Q 8 -33 3 -42"
          fill="none"
          stroke="#F7EFE4"
          strokeWidth="1.4"
          strokeLinecap="round"
          className="jm-steam"
          style={{ animationDelay: '0.9s' }}
        />
      </g>

      {/* Glass pastry dome on Tier 3–4, warm mug stack on Tier 1–2 */}
      <g transform={`translate(${domePos.x.toFixed(1)}, ${domePos.y.toFixed(1)})`}>
        {tier >= 3 ? (
          <g>
            <ellipse cx="0" cy="0" rx="11" ry="4.5" fill="#C9BAAB" stroke="#4B3222" strokeWidth="0.9" />
            <ellipse cx="-2" cy="-3" rx="4" ry="2.5" fill="#D98A4E" />
            <ellipse cx="3" cy="-2" rx="3.8" ry="2.4" fill="#B86B35" />
            <path
              d="M -9 -1 A 9 9 0 0 1 9 -1 Z"
              fill="#F7EFE4"
              fillOpacity="0.24"
              stroke="#F7EFE4"
              strokeOpacity="0.58"
              strokeWidth="1"
            />
          </g>
        ) : (
          <g>
            <rect x="-5" y="-6" width="5" height="6" rx="1" fill="#F7EFE4" stroke="#4B3222" strokeWidth="0.7" />
            <rect x="2" y="-7" width="5" height="7" rx="1" fill="#E2B45A" stroke="#4B3222" strokeWidth="0.7" />
          </g>
        )}
      </g>
    </g>
  );
}

function KucingOren() {
  const pos = iso(2.85, 7.65, 0);
  return (
    <g transform={`translate(${pos.x.toFixed(1)}, ${pos.y.toFixed(1)})`}>
      {/* Cozy cream pillow rug under Si Oyeng */}
      <ellipse cx="0" cy="2" rx="22" ry="10.5" fill="#6B2B23" stroke="#E2B45A" strokeWidth="1.2" />
      <ellipse cx="0" cy="1" rx="17" ry="7.5" fill="#8C3B31" opacity="0.6" />
      {/* Animated wagging tail */}
      <path
        d="M 11 -1 Q 22 -2 20 -10"
        fill="none"
        stroke="#E68A38"
        strokeWidth="4.2"
        strokeLinecap="round"
        className="jm-tail-wag"
      />
      {/* Curled body */}
      <ellipse cx="1" cy="-3" rx="11.5" ry="7.2" fill="#EE9542" stroke="#5A2F0C" strokeWidth="1" />
      {/* Cute orange tabby stripes */}
      <path d="M -2 -9 Q 0 -5 1 -1" fill="none" stroke="#B85E18" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M 4 -8.5 Q 5 -5 6 -1.5" fill="none" stroke="#B85E18" strokeWidth="1.8" strokeLinecap="round" />
      {/* Head */}
      <circle cx="-7" cy="-8" r="6.6" fill="#F2A052" stroke="#5A2F0C" strokeWidth="1" />
      {/* Triangle ears */}
      <polygon points="-12,-12 -11,-19 -6,-13.5" fill="#EE9542" stroke="#5A2F0C" strokeWidth="0.9" />
      <polygon points="-4,-13 -1,-18 0,-11" fill="#EE9542" stroke="#5A2F0C" strokeWidth="0.9" />
      {/* Sleepy blinking eyes */}
      <path d="M -10 -7.5 Q -8.8 -6.2 -7.6 -7.5" fill="none" stroke="#3D1F08" strokeWidth="1.1" strokeLinecap="round" />
      <path d="M -6 -7.5 Q -4.8 -6.2 -3.6 -7.5" fill="none" stroke="#3D1F08" strokeWidth="1.1" strokeLinecap="round" />
      {/* Tiny pink nose */}
      <circle cx="-6.8" cy="-5.2" r="1" fill="#E5534B" />
      {/* Tiny "Si Oyeng" nametag floating discreetly */}
      <text x="0" y="17" textAnchor="middle" fontSize="6.5" fontWeight="700" fill="#F7EFE4" opacity="0.72">
        Si Oyeng
      </text>
    </g>
  );
}

function IsometricTable({
  tableId,
  u,
  v,
  tier,
  guest,
  brewOrder,
  isDirty,
  hasDuel,
  locale,
  readonly,
  onGuestClick,
  onTableClean,
  onDuelClick,
}: {
  tableId: number;
  u: number;
  v: number;
  tier: 1 | 2 | 3 | 4;
  guest?: ActiveGuest;
  brewOrder?: BrewOrder;
  isDirty: boolean;
  hasDuel: boolean;
  locale: 'id' | 'en';
  readonly?: boolean;
  onGuestClick?: (guest: ActiveGuest) => void;
  onTableClean?: (tableId: number) => void;
  onDuelClick?: () => void;
}) {
  const center = iso(u, v, 0);
  const top = iso(u, v, 18);
  const menuDef = guest ? getCafeMenuItemDef(guest.menuId) : undefined;
  const isInteractiveGuest = !readonly && guest && (guest.status === 'waiting_order' || guest.status === 'ready');
  const isInteractiveDirty = !readonly && isDirty;

  const progress =
    brewOrder && brewOrder.durationSec > 0
      ? Math.max(0, Math.min(1, brewOrder.elapsedSec / brewOrder.durationSec))
      : 0;
  const ringRadius = 11.5;
  const circumference = 2 * Math.PI * ringRadius;
  const dashOffset = circumference * (1 - progress);

  const labelText = isDirty
    ? locale === 'id'
      ? `Meja ${tableId + 1} kotor — bersihkan`
      : `Dirty table ${tableId + 1} — clean`
    : guest
      ? `${guest.name} — ${guest.status.replace('_', ' ')}`
      : locale === 'id'
        ? `Meja ${tableId + 1} kosong`
        : `Empty table ${tableId + 1}`;

  const handleActivate = () => {
    if (readonly) return;
    if (isDirty) {
      onTableClean?.(tableId);
      return;
    }
    if (guest && (guest.status === 'waiting_order' || guest.status === 'ready')) {
      onGuestClick?.(guest);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handleActivate();
    }
  };

  const feltTop = tier >= 3;
  const chairLeft = iso(u - 0.62, v + 0.12, 0);
  const chairRight = iso(u + 0.62, v - 0.12, 0);
  const guestPos = iso(u - 0.56, v + 0.1, 10);

  return (
    <g
      role={isInteractiveDirty || isInteractiveGuest ? 'button' : undefined}
      tabIndex={isInteractiveDirty || isInteractiveGuest ? 0 : undefined}
      aria-label={labelText}
      onClick={isInteractiveDirty || isInteractiveGuest ? handleActivate : undefined}
      onKeyDown={isInteractiveDirty || isInteractiveGuest ? handleKeyDown : undefined}
      style={{ cursor: isInteractiveDirty || isInteractiveGuest ? 'pointer' : 'default' }}
    >
      {/* Table floor shadow */}
      <ellipse cx={center.x} cy={center.y + 2} rx="29" ry="13.5" fill="#080503" opacity="0.45" />

      {/* Back/left stool */}
      <g transform={`translate(${chairLeft.x.toFixed(1)}, ${chairLeft.y.toFixed(1)})`}>
        <ellipse cx="0" cy="0" rx="8" ry="4" fill="#0A0604" opacity="0.35" />
        <line x1="-4" y1="-1" x2="-4" y2="-9" stroke="#2B1C13" strokeWidth="1.8" />
        <line x1="4" y1="-1" x2="4" y2="-9" stroke="#2B1C13" strokeWidth="1.8" />
        <ellipse cx="0" cy="-10" rx="8" ry="4.2" fill={tier >= 3 ? '#7A3A2B' : '#5E3B23'} stroke="#1B120C" strokeWidth="0.9" />
      </g>

      {/* Seated guest chibi */}
      {guest && (
        <ChibiCharacter
          x={guestPos.x}
          y={guestPos.y}
          shellColor={guest.shellColor}
          shirtColor={guest.shirtColor}
          accentColor={guest.accentColor}
          bobDelay={tableId * 0.35}
          facing="right"
        />
      )}

      {/* Table wooden legs */}
      <line x1={center.x - 13} y1={center.y + 2} x2={top.x - 13} y2={top.y + 6} stroke="#2A1B12" strokeWidth="3.2" />
      <line x1={center.x + 13} y1={center.y + 2} x2={top.x + 13} y2={top.y + 6} stroke="#23160F" strokeWidth="3.2" />
      <line x1={center.x} y1={center.y + 9} x2={top.x} y2={top.y + 11} stroke="#1B110B" strokeWidth="3.4" />

      {/* Tabletop walnut rim + billiard emerald felt (Tier 3–4) or warm teak (Tier 1–2) */}
      <ellipse cx={top.x} cy={top.y + 3.5} rx="27.5" ry="13.8" fill="#2A1B12" stroke="#140D09" strokeWidth="1" />
      <ellipse
        cx={top.x}
        cy={top.y}
        rx="27.5"
        ry="13.8"
        fill={feltTop ? '#4B3222' : '#7D5131'}
        stroke={feltTop ? '#E2B45A' : '#3B2518'}
        strokeWidth={feltTop ? '1.3' : '1'}
      />
      {feltTop ? (
        <g>
          <ellipse cx={top.x} cy={top.y} rx="22.5" ry="10.4" fill="#1EA876" stroke="#116647" strokeWidth="1" />
          {/* Tiny antique brass corner inlay dots */}
          <circle cx={top.x - 22} cy={top.y} r="1.4" fill="#E2B45A" />
          <circle cx={top.x + 22} cy={top.y} r="1.4" fill="#E2B45A" />
          <circle cx={top.x} cy={top.y - 10.5} r="1.4" fill="#E2B45A" />
          <circle cx={top.x} cy={top.y + 10.5} r="1.4" fill="#E2B45A" />
        </g>
      ) : (
        <ellipse cx={top.x} cy={top.y} rx="23" ry="10.6" fill="#92603A" opacity="0.65" />
      )}

      {/* Subtle table number tag on rim */}
      <text
        x={top.x + 15}
        y={top.y + 15}
        textAnchor="middle"
        fontSize="6.2"
        fontWeight="700"
        fill="#F7EFE4"
        opacity="0.45"
      >
        #{tableId + 1}
      </text>

      {/* Tabletop contents: board game pieces when playing */}
      {guest?.status === 'playing' && (
        <g transform={`translate(${top.x.toFixed(1)}, ${top.y.toFixed(1)})`}>
          <polygon points="-10,-1 0,-6 10,-1 0,4" fill="#F7EFE4" stroke="#2F1F16" strokeWidth="0.8" />
          <circle cx="-3" cy="-1" r="1.6" fill="#E5534B" />
          <circle cx="3" cy="-2" r="1.6" fill="#1B120C" />
          <rect x="6" y="-5" width="4" height="5" rx="1" fill="#E2B45A" stroke="#2F1F16" strokeWidth="0.6" />
        </g>
      )}

      {/* Dirty stacked mugs when dirty */}
      {isDirty && (
        <g transform={`translate(${top.x.toFixed(1)}, ${top.y.toFixed(1)})`}>
          <rect x="-8" y="-6" width="6" height="6" rx="1" fill="#D5C7B8" stroke="#3B2518" strokeWidth="0.7" />
          <rect x="-1" y="-8" width="6" height="7" rx="1" fill="#C4B29F" stroke="#3B2518" strokeWidth="0.7" />
          <rect x="6" y="-5" width="5" height="5" rx="1" fill="#D5C7B8" stroke="#3B2518" strokeWidth="0.7" />
          <ellipse cx="0" cy="2" rx="7" ry="2.2" fill="#5A3921" opacity="0.7" />
        </g>
      )}

      {/* Right stool */}
      <g transform={`translate(${chairRight.x.toFixed(1)}, ${chairRight.y.toFixed(1)})`}>
        <ellipse cx="0" cy="0" rx="8" ry="4" fill="#0A0604" opacity="0.35" />
        <line x1="-4" y1="-1" x2="-4" y2="-9" stroke="#2B1C13" strokeWidth="1.8" />
        <line x1="4" y1="-1" x2="4" y2="-9" stroke="#2B1C13" strokeWidth="1.8" />
        <ellipse cx="0" cy="-10" rx="8" ry="4.2" fill={tier >= 3 ? '#7A3A2B' : '#5E3B23'} stroke="#1B120C" strokeWidth="0.9" />
      </g>

      {/* Pulsing clickable highlight ring on floor for actionable states */}
      {isDirty && (
        <ellipse
          cx={top.x}
          cy={top.y}
          rx="32"
          ry="16.5"
          fill="none"
          stroke="#E2B45A"
          strokeWidth="2.2"
          className="jm-pulse-ring"
        />
      )}
      {guest?.status === 'ready' && !isDirty && (
        <ellipse
          cx={top.x}
          cy={top.y}
          rx="32"
          ry="16.5"
          fill="none"
          stroke="#1EA876"
          strokeWidth="2.4"
          className="jm-pulse-ring"
        />
      )}

      {/* Floating Status / Order Bubble */}
      {isDirty && (
        <g transform={`translate(${top.x.toFixed(1)}, ${(top.y - 34).toFixed(1)})`}>
          <g className="jm-float">
            <rect
              x="-34"
              y="-12"
              width="68"
              height="21"
              rx="10.5"
              fill="#2B1C13"
              stroke="#E2B45A"
              strokeWidth="1.8"
            />
            <text x="0" y="2" textAnchor="middle" fontSize="9.2" fontWeight="800" fill="#FCE6B6">
              {locale === 'id' ? '✨ Bersihkan!' : '✨ Clean!'}
            </text>
          </g>
        </g>
      )}

      {!isDirty && guest && guest.status === 'waiting_order' && (
        <g transform={`translate(${(guestPos.x + 2).toFixed(1)}, ${(guestPos.y - 52).toFixed(1)})`}>
          <g className="jm-float">
            {/* Radial patience ring */}
            <circle cx="0" cy="0" r="16" fill="#F7EFE4" stroke={patienceColor(guest.patience)} strokeWidth="3.2" />
            <circle
              cx="0"
              cy="0"
              r="19.5"
              fill="none"
              stroke="#1EA876"
              strokeWidth="1.6"
              className="jm-pulse-ring"
            />
            <text x="0" y="5" textAnchor="middle" fontSize="14">
              {menuDef?.emoji ?? '☕'}
            </text>
          </g>
        </g>
      )}

      {!isDirty && guest && guest.status === 'brewing' && (
        <g transform={`translate(${(guestPos.x + 2).toFixed(1)}, ${(guestPos.y - 52).toFixed(1)})`}>
          <circle cx="0" cy="0" r="15" fill="#2B1C13" stroke="#5A3E24" strokeWidth="2" />
          <circle
            cx="0"
            cy="0"
            r={ringRadius}
            fill="none"
            stroke="#E2B45A"
            strokeWidth="3"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            transform="rotate(-90)"
          />
          <text x="0" y="4.5" textAnchor="middle" fontSize="11.5">
            {menuDef?.emoji ?? '⏳'}
          </text>
        </g>
      )}

      {!isDirty && guest && guest.status === 'ready' && (
        <g transform={`translate(${(guestPos.x + 2).toFixed(1)}, ${(guestPos.y - 54).toFixed(1)})`}>
          <g className="jm-float">
            <rect
              x="-29"
              y="-12"
              width="58"
              height="22"
              rx="11"
              fill="#1EA876"
              stroke="#F7EFE4"
              strokeWidth="1.8"
            />
            <text x="0" y="2.5" textAnchor="middle" fontSize="9.5" fontWeight="900" fill="#FFFFFF" letterSpacing="0.5">
              {locale === 'id' ? 'SIAP!' : 'READY!'}
            </text>
          </g>
        </g>
      )}

      {!isDirty && guest && guest.status === 'playing' && (
        <g transform={`translate(${(guestPos.x + 2).toFixed(1)}, ${(guestPos.y - 48).toFixed(1)})`}>
          <rect x="-18" y="-10" width="36" height="16" rx="8" fill="#1E140E" stroke="#3CB8B0" strokeWidth="1.2" opacity="0.92" />
          <text x="0" y="1.5" textAnchor="middle" fontSize="9">
            🎲
          </text>
          {/* Subtle remaining play bar */}
          <rect x="-12" y="8" width="24" height="2.6" rx="1.3" fill="#2A1D16" />
          <rect
            x="-12"
            y="8"
            width={Math.max(4, Math.min(24, (guest.playTimeRemainingSec / 25) * 24))}
            height="2.6"
            rx="1.3"
            fill="#3CB8B0"
          />
        </g>
      )}

      {/* Floating Duel Challenge Badge */}
      {hasDuel && (
        <g
          transform={`translate(${(top.x + 24).toFixed(1)}, ${(top.y - 48).toFixed(1)})`}
          onClick={(e) => {
            if (readonly) return;
            e.stopPropagation();
            onDuelClick?.();
          }}
          style={{ cursor: readonly ? 'default' : 'pointer' }}
        >
          <circle cx="0" cy="0" r="17" fill="url(#jm-lamp-halo)" opacity="0.8" className="jm-pulse-ring" />
          <circle cx="0" cy="0" r="13.5" fill="#2B1C13" stroke="#E2B45A" strokeWidth="2.2" />
          <text x="0" y="4.5" textAnchor="middle" fontSize="12.5">
            ⚔️
          </text>
        </g>
      )}
    </g>
  );
}

export function CafeDiorama25D({
  tier,
  districtId,
  unlockedGameCount,
  guests,
  brewQueue,
  dirtyTableIds,
  staff,
  enabledCosmetics,
  pendingDuelGuestId,
  pendingDuel,
  locale,
  readonly = false,
  onGuestClick,
  onTableClean,
  onDuelClick,
  cafeName,
  donorName,
}: CafeDioramaProps) {
  const tierDef = getCafeTierDef(tier);
  const district = DISTRICT_THEME[districtId];

  const slots = useMemo(() => getTableSlots(tier), [tier]);
  const hasKucingOren = enabledCosmetics.includes('kucing-oren');
  const hasGoldenEspresso = enabledCosmetics.includes('espresso-emas');

  const barista = staff.find((s) => s.role === 'barista');
  const pelayan = staff.find((s) => s.role === 'pelayan');
  const jagoan = staff.find((s) => s.role === 'jagoan');

  const guestByTable = useMemo(() => {
    const map = new Map<number, ActiveGuest>();
    for (const g of guests) {
      map.set(g.tableId, g);
    }
    return map;
  }, [guests]);

  const brewByGuestOrTable = useMemo(() => {
    const byGuest = new Map<string, BrewOrder>();
    const byTable = new Map<number, BrewOrder>();
    for (const b of brewQueue) {
      byGuest.set(b.guestId, b);
      byTable.set(b.tableId, b);
    }
    return { byGuest, byTable };
  }, [brewQueue]);

  // Determine which table hosts the duel badge (if any)
  const duelTableId = useMemo(() => {
    if (!pendingDuel) return null;
    if (pendingDuelGuestId) {
      const target = guests.find((g) => g.id === pendingDuelGuestId);
      if (target) return target.tableId;
    }
    return 0;
  }, [pendingDuel, pendingDuelGuestId, guests]);

  const showCounterDuelBadge =
    Boolean(pendingDuel) && duelTableId === 0 && !guestByTable.has(0);

  // Build painter-ordered renderables sorted by isometric depth (u + v)
  const renderItems = useMemo(() => {
    const items: Array<{ key: string; depth: number; node: React.ReactNode }> = [];

    if (tier === 4) {
      items.push({
        key: 'dais',
        depth: 2.6,
        node: <TournamentDais />,
      });
    }

    if (jagoan) {
      const jp = iso(3.55, 1.55, 0);
      items.push({
        key: 'staff-jagoan',
        depth: 5.1,
        node: (
          <ChibiCharacter
            x={jp.x}
            y={jp.y}
            shellColor="#E8B994"
            shirtColor="#3A281E"
            accentColor="#E2B45A"
            medal
            facing="left"
            bobDelay={0.9}
          />
        ),
      });
    }

    items.push({
      key: 'espresso-bar',
      depth: 5.6,
      node: (
        <EspressoBarCounter
          tier={tier}
          hasGoldenEspresso={hasGoldenEspresso}
          barista={barista}
        />
      ),
    });

    if (pelayan) {
      const pp = iso(4.7, 5.0, 0);
      items.push({
        key: 'staff-pelayan',
        depth: 9.7,
        node: (
          <ChibiCharacter
            x={pp.x}
            y={pp.y}
            shellColor="#F0C6A2"
            shirtColor="#E5534B"
            accentColor="#2F1F16"
            apron
            tray
            facing="right"
            bobDelay={1.2}
          />
        ),
      });
    }

    if (hasKucingOren) {
      items.push({
        key: 'kucing-oren',
        depth: 10.5,
        node: <KucingOren />,
      });
    }

    for (const slot of slots) {
      const guest = guestByTable.get(slot.tableId);
      const brewOrder = guest
        ? brewByGuestOrTable.byGuest.get(guest.id) ?? brewByGuestOrTable.byTable.get(slot.tableId)
        : undefined;
      const isDirty = dirtyTableIds.includes(slot.tableId);
      const hasDuel = !showCounterDuelBadge && duelTableId === slot.tableId;
      items.push({
        key: `table-${slot.tableId}`,
        depth: slot.u + slot.v,
        node: (
          <IsometricTable
            tableId={slot.tableId}
            u={slot.u}
            v={slot.v}
            tier={tier}
            guest={guest}
            brewOrder={brewOrder}
            isDirty={isDirty}
            hasDuel={hasDuel}
            locale={locale}
            readonly={readonly}
            onGuestClick={onGuestClick}
            onTableClean={onTableClean}
            onDuelClick={onDuelClick}
          />
        ),
      });
    }

    return items.sort((a, b) => a.depth - b.depth);
  }, [
    tier,
    jagoan,
    pelayan,
    barista,
    hasGoldenEspresso,
    hasKucingOren,
    slots,
    guestByTable,
    brewByGuestOrTable,
    dirtyTableIds,
    duelTableId,
    showCounterDuelBadge,
    locale,
    readonly,
    onGuestClick,
    onTableClean,
    onDuelClick,
  ]);

  const counterDuelPos = iso(1.5, 4.1, 64);

  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        aspectRatio: '920 / 520',
        borderRadius: 18,
        overflow: 'hidden',
        background: '#120D0A',
        border: '1px solid rgba(226, 180, 90, 0.22)',
      }}
    >
      <style>{`
        @keyframes jm-bob {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-2px); }
        }
        @keyframes jm-float {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-3.5px); }
        }
        @keyframes jm-steam {
          0% { opacity: 0; transform: translateY(2px); }
          40% { opacity: 0.65; }
          100% { opacity: 0; transform: translateY(-10px); }
        }
        @keyframes jm-pulse-ring {
          0%, 100% { opacity: 0.9; transform: scale(1); }
          50% { opacity: 0.35; transform: scale(1.04); }
        }
        @keyframes jm-tail-wag {
          0%, 100% { transform: rotate(0deg); }
          50% { transform: rotate(10deg); }
        }
        @keyframes jm-twinkle {
          0%, 100% { opacity: 0.95; }
          50% { opacity: 0.35; }
        }
        @keyframes jm-lantern-sway {
          0%, 100% { transform: translateX(0px); }
          50% { transform: translateX(1.8px); }
        }
        .jm-bob { animation: jm-bob 2.6s ease-in-out infinite; transform-origin: center bottom; }
        .jm-float { animation: jm-float 2.1s ease-in-out infinite; }
        .jm-steam { animation: jm-steam 2.4s ease-out infinite; }
        .jm-pulse-ring { animation: jm-pulse-ring 1.6s ease-in-out infinite; transform-box: fill-box; transform-origin: center; }
        .jm-tail-wag { animation: jm-tail-wag 2.2s ease-in-out infinite; transform-box: fill-box; transform-origin: left bottom; }
        .jm-twinkle { animation: jm-twinkle 2.1s ease-in-out infinite; }
        .jm-lantern-sway { animation: jm-lantern-sway 3.2s ease-in-out infinite; }
      `}</style>

      <svg
        viewBox="0 0 920 520"
        width="100%"
        height="100%"
        preserveAspectRatio="xMidYMid slice"
        role="img"
        aria-label={`${cafeName ?? tierDef.name[locale]} — ${district[locale === 'id' ? 'labelId' : 'labelEn']}`}
        style={{ display: 'block' }}
      >
        <defs>
          {(Object.keys(DISTRICT_THEME) as CafeDistrictId[]).map((id) => {
            const th = DISTRICT_THEME[id];
            return (
              <React.Fragment key={id}>
                <linearGradient id={`jm-sky-${id}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={th.skyTop} />
                  <stop offset="56%" stopColor={th.skyMid} />
                  <stop offset="100%" stopColor={th.skyBottom} />
                </linearGradient>
                <radialGradient id={`jm-glow-${id}`} cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor={th.horizonGlow} stopOpacity="0.45" />
                  <stop offset="100%" stopColor={th.horizonGlow} stopOpacity="0" />
                </radialGradient>
              </React.Fragment>
            );
          })}

          <radialGradient id="jm-lamp-halo" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FCE6B6" stopOpacity="0.72" />
            <stop offset="100%" stopColor="#E2B45A" stopOpacity="0" />
          </radialGradient>

          <linearGradient id="jm-sun-disk" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FFE19A" />
            <stop offset="100%" stopColor="#E5534B" />
          </linearGradient>

          <linearGradient id="jm-gold-grad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FFE8A3" />
            <stop offset="50%" stopColor="#E2B45A" />
            <stop offset="100%" stopColor="#9F7018" />
          </linearGradient>
        </defs>

        <DistrictBackdrop districtId={districtId} />
        <FloorSlabAndTiles tier={tier} />
        <WallsAndArchitecture
          tier={tier}
          districtId={districtId}
          unlockedGameCount={unlockedGameCount}
          enabledCosmetics={enabledCosmetics}
          donorName={donorName}
          cafeName={cafeName}
          locale={locale}
        />

        {/* Depth-sorted interior props, staff, Si Oyeng, tables & guests */}
        {renderItems.map((item) => (
          <React.Fragment key={item.key}>{item.node}</React.Fragment>
        ))}

        {/* Fallback duel badge on counter when no guest is seated at table 0 */}
        {showCounterDuelBadge && (
          <g
            transform={`translate(${counterDuelPos.x.toFixed(1)}, ${counterDuelPos.y.toFixed(1)})`}
            onClick={() => {
              if (!readonly) onDuelClick?.();
            }}
            style={{ cursor: readonly ? 'default' : 'pointer' }}
            role={readonly ? undefined : 'button'}
            aria-label={locale === 'id' ? 'Tantangan Duel Tersedia' : 'Duel Challenge Available'}
          >
            <circle cx="0" cy="0" r="20" fill="url(#jm-lamp-halo)" className="jm-pulse-ring" />
            <circle cx="0" cy="0" r="15" fill="#2B1C13" stroke="#E2B45A" strokeWidth="2.4" />
            <text x="0" y="5" textAnchor="middle" fontSize="14">
              ⚔️
            </text>
          </g>
        )}

        {/* Minimal tasteful corner badge for tier & district */}
        <g transform="translate(18, 16)">
          <rect
            x="0"
            y="0"
            width="174"
            height="34"
            rx="10"
            fill="#120D0A"
            fillOpacity="0.72"
            stroke="#E2B45A"
            strokeOpacity="0.35"
            strokeWidth="1"
          />
          <text x="12" y="15" fontSize="9.5" fontWeight="800" fill="#E2B45A" letterSpacing="0.5">
            {`LVL ${tier} · ${tierDef.name[locale].toUpperCase()}`}
          </text>
          <text x="12" y="27" fontSize="8.8" fill="#F7EFE4" opacity="0.82">
            {district[locale === 'id' ? 'labelId' : 'labelEn']}
          </text>
        </g>
      </svg>
    </div>
  );
}

export default CafeDiorama25D;
