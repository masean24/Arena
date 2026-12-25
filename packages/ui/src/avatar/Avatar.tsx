import React from 'react';
import type { AvatarConfig } from '@arenaverse/game-sdk';

export const AVATAR_SHELL_COLORS = [
  '#00C2FF',
  '#FF9F1C',
  '#10D9A0',
  '#FF4D6D',
  '#38BDF8',
  '#FACC15',
  '#FB7185',
  '#34D399',
] as const;

export const AVATAR_BACKDROPS = [
  '#172542',
  '#132B2E',
  '#2E1E19',
  '#2D1924',
  '#1E293B',
  '#162B20',
] as const;

export const AVATAR_VISORS: readonly AvatarConfig['visorStyle'][] = ['dots', 'happy', 'shades', 'cyclops'];
export const AVATAR_ACCESSORIES: readonly AvatarConfig['accessory'][] = [
  'none',
  'crown',
  'headphones',
  'cap',
  'antenna',
];

export const DEFAULT_AVATAR: AvatarConfig = {
  shellColor: '#00C2FF',
  visorStyle: 'happy',
  accessory: 'headphones',
  backdrop: '#172542',
};

export function parseAvatar(raw: string | undefined | null): AvatarConfig {
  if (!raw) return DEFAULT_AVATAR;
  try {
    const obj = JSON.parse(raw) as Partial<AvatarConfig>;
    return {
      shellColor: typeof obj.shellColor === 'string' ? obj.shellColor : DEFAULT_AVATAR.shellColor,
      visorStyle: AVATAR_VISORS.includes(obj.visorStyle as AvatarConfig['visorStyle'])
        ? (obj.visorStyle as AvatarConfig['visorStyle'])
        : DEFAULT_AVATAR.visorStyle,
      accessory: AVATAR_ACCESSORIES.includes(obj.accessory as AvatarConfig['accessory'])
        ? (obj.accessory as AvatarConfig['accessory'])
        : DEFAULT_AVATAR.accessory,
      backdrop: typeof obj.backdrop === 'string' ? obj.backdrop : DEFAULT_AVATAR.backdrop,
    };
  } catch {
    return DEFAULT_AVATAR;
  }
}

export function serializeAvatar(cfg: AvatarConfig): string {
  return JSON.stringify(cfg);
}

export function createRandomAvatar(): AvatarConfig {
  const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(Math.random() * arr.length)];
  return {
    shellColor: pick(AVATAR_SHELL_COLORS),
    visorStyle: pick(AVATAR_VISORS),
    accessory: pick(AVATAR_ACCESSORIES),
    backdrop: pick(AVATAR_BACKDROPS),
  };
}

export interface AvatarProps {
  config: AvatarConfig | string;
  size?: number;
  speaking?: boolean;
  isBot?: boolean;
  className?: string;
}

export function Avatar({ config, size = 44, speaking = false, isBot = false, className }: AvatarProps) {
  const cfg = typeof config === 'string' ? parseAvatar(config) : config;

  return (
    <div
      className={className}
      style={{
        width: size,
        height: size,
        borderRadius: '50%',
        position: 'relative',
        flexShrink: 0,
        boxShadow: speaking
          ? '0 0 0 3px #10d9a0, 0 0 0 6px rgba(16, 217, 160, 0.25)'
          : '0 0 0 2px rgba(255, 255, 255, 0.12)',
        transition: 'box-shadow 140ms ease',
      }}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        style={{ borderRadius: '50%', display: 'block' }}
        aria-hidden="true"
      >
        <circle cx="32" cy="32" r="32" fill={cfg.backdrop} />
        <ellipse cx="32" cy="56" rx="18" ry="6" fill="rgba(0,0,0,0.28)" />

        {/* Body */}
        <path
          d="M16 56C16 45 22 40 32 40C42 40 48 45 48 56V64H16V56Z"
          fill={cfg.shellColor}
        />
        {/* Head */}
        <rect x="16" y="18" width="32" height="27" rx="13" fill={cfg.shellColor} />
        <path
          d="M21 22C24 19 31 19 36 20"
          stroke="rgba(255,255,255,0.45)"
          strokeWidth="2.5"
          strokeLinecap="round"
        />

        {/* Visor Face Plate */}
        <rect x="20" y="25" width="24" height="13" rx="6.5" fill={isBot ? '#0F172A' : '#101829'} />

        {/* Eyes / Expression */}
        {cfg.visorStyle === 'dots' && (
          <>
            <circle cx="27.5" cy="31.5" r="2.2" fill="#F8FAFC" />
            <circle cx="36.5" cy="31.5" r="2.2" fill="#F8FAFC" />
          </>
        )}
        {cfg.visorStyle === 'happy' && (
          <>
            <path d="M25 32C26 29.5 28.5 29.5 29.5 32" stroke="#10D9A0" strokeWidth="2.4" strokeLinecap="round" />
            <path d="M34.5 32C35.5 29.5 38 29.5 39 32" stroke="#10D9A0" strokeWidth="2.4" strokeLinecap="round" />
          </>
        )}
        {cfg.visorStyle === 'shades' && (
          <>
            <rect x="22.5" y="28" width="8.5" height="6.5" rx="2" fill="#00C2FF" />
            <rect x="33" y="28" width="8.5" height="6.5" rx="2" fill="#00C2FF" />
            <line x1="31" y1="30.5" x2="33" y2="30.5" stroke="#F8FAFC" strokeWidth="1.8" />
          </>
        )}
        {cfg.visorStyle === 'cyclops' && (
          <circle cx="32" cy="31.5" r="4" fill="#FFB703" stroke="#0A0E17" strokeWidth="1.5" />
        )}

        {/* Accessories */}
        {cfg.accessory === 'crown' && (
          <path
            d="M22 19L24 10L29 14L32 8L35 14L40 10L42 19H22Z"
            fill="#FFB703"
            stroke="#9A5B00"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
        )}
        {cfg.accessory === 'headphones' && (
          <>
            <path d="M14.5 30C14.5 19.5 21.5 13 32 13C42.5 13 49.5 19.5 49.5 30" stroke="#F8FAFC" strokeWidth="3.2" strokeLinecap="round" />
            <rect x="11" y="26" width="6" height="12" rx="3" fill="#FF9F1C" />
            <rect x="47" y="26" width="6" height="12" rx="3" fill="#FF9F1C" />
          </>
        )}
        {cfg.accessory === 'cap' && (
          <>
            <path d="M16 23C16 14 23 11 32 11C41 11 48 14 48 23H16Z" fill="#FF4D6D" />
            <rect x="26" y="19" width="24" height="4.5" rx="2.2" fill="#B3233E" />
          </>
        )}
        {cfg.accessory === 'antenna' && (
          <>
            <line x1="32" y1="18" x2="32" y2="9" stroke="#F8FAFC" strokeWidth="2.4" strokeLinecap="round" />
            <circle cx="32" cy="7.5" r="3.4" fill="#10D9A0" />
          </>
        )}
      </svg>
    </div>
  );
}
