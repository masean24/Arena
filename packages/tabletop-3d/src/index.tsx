'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { Html, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { Box, Grid3x3, RotateCcw } from 'lucide-react';

/* -------------------------------------------------------------------------- */
/*                               WebGL Utilities                              */
/* -------------------------------------------------------------------------- */

/**
 * SSR-safe WebGL availability check using WebGL2 / WebGL canvas contexts.
 */
export function supportsWebGL(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return false;
  }
  try {
    const canvas = document.createElement('canvas');
    const gl =
      canvas.getContext('webgl2', { failIfMajorPerformanceCaveat: false }) ||
      canvas.getContext('webgl', { failIfMajorPerformanceCaveat: false });
    return Boolean(gl);
  } catch {
    return false;
  }
}

export interface WebGLErrorBoundary3DProps {
  fallback: React.ReactNode;
  children: React.ReactNode;
  onError?: (error: Error, info: React.ErrorInfo) => void;
}

interface WebGLErrorBoundary3DState {
  hasError: boolean;
}

/**
 * Error boundary that catches WebGL context or R3F mount failures and renders fallback UI.
 */
export class WebGLErrorBoundary3D extends React.Component<
  WebGLErrorBoundary3DProps,
  WebGLErrorBoundary3DState
> {
  constructor(props: WebGLErrorBoundary3DProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): WebGLErrorBoundary3DState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    this.props.onError?.(error, info);
  }

  render(): React.ReactNode {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

/* -------------------------------------------------------------------------- */
/*                              Avatar Parsing                                */
/* -------------------------------------------------------------------------- */

export type AvatarVisorStyle = 'dots' | 'happy' | 'shades' | 'cyclops';
export type AvatarAccessory = 'none' | 'crown' | 'headphones' | 'cap' | 'antenna';

export interface ParsedAvatarConfig {
  shellColor: string;
  visorStyle: AvatarVisorStyle;
  accessory: AvatarAccessory;
  backdrop: string;
}

const VALID_VISORS: readonly AvatarVisorStyle[] = ['dots', 'happy', 'shades', 'cyclops'];
const VALID_ACCESSORIES: readonly AvatarAccessory[] = [
  'none',
  'crown',
  'headphones',
  'cap',
  'antenna',
];

const FALLBACK_SHELL_COLOR = '#00C2FF';
const FALLBACK_BACKDROP = '#172542';

function isValidHexOrColor(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length >= 3 && value.trim().length <= 32;
}

/**
 * Safely parses a JSON-serialized avatar config string with vibrant defaults.
 */
export function parseAvatarConfig(
  avatarConfig?: string,
  fallbackShellColor: string = FALLBACK_SHELL_COLOR,
): ParsedAvatarConfig {
  const base: ParsedAvatarConfig = {
    shellColor: fallbackShellColor,
    visorStyle: 'happy',
    accessory: 'headphones',
    backdrop: FALLBACK_BACKDROP,
  };
  if (!avatarConfig) return base;
  try {
    const obj = JSON.parse(avatarConfig) as Record<string, unknown>;
    if (!obj || typeof obj !== 'object') return base;
    return {
      shellColor: isValidHexOrColor(obj.shellColor) ? obj.shellColor.trim() : base.shellColor,
      visorStyle: VALID_VISORS.includes(obj.visorStyle as AvatarVisorStyle)
        ? (obj.visorStyle as AvatarVisorStyle)
        : base.visorStyle,
      accessory: VALID_ACCESSORIES.includes(obj.accessory as AvatarAccessory)
        ? (obj.accessory as AvatarAccessory)
        : base.accessory,
      backdrop: isValidHexOrColor(obj.backdrop) ? obj.backdrop.trim() : base.backdrop,
    };
  } catch {
    return base;
  }
}

/**
 * Extracts only the shell color from an avatar config JSON string.
 */
export function parseAvatarShellColor(
  avatarConfig?: string,
  fallback: string = FALLBACK_SHELL_COLOR,
): string {
  return parseAvatarConfig(avatarConfig, fallback).shellColor;
}

/* -------------------------------------------------------------------------- */
/*                         Cached Canvas Texture Helpers                      */
/* -------------------------------------------------------------------------- */

const textureCache = new Map<string, THREE.CanvasTexture>();

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export interface TextLabelTextureOptions {
  text: string;
  subtext?: string;
  width?: number;
  height?: number;
  background?: string;
  textColor?: string;
  subtextColor?: string;
  borderColor?: string;
  borderWidth?: number;
  borderRadius?: number;
  fontSize?: number;
  subtextFontSize?: number;
  fontFamily?: string;
  fontWeight?: string | number;
  align?: CanvasTextAlign;
  paddingX?: number;
  cacheKey?: string;
}

/**
 * Creates (and caches) a crisp offscreen canvas texture for 3D labels, tiles, or board markings.
 * Returns null during SSR when document is unavailable.
 */
export function makeTextLabelTexture(options: TextLabelTextureOptions): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;

  const {
    text,
    subtext,
    width = 256,
    height = 128,
    background = '#0f172a',
    textColor = '#f8fafc',
    subtextColor = '#cbd5e1',
    borderColor = 'rgba(255,255,255,0.22)',
    borderWidth = 4,
    borderRadius = 20,
    fontSize = 48,
    subtextFontSize = 24,
    fontFamily = 'ui-sans-serif, system-ui, -apple-system, sans-serif',
    fontWeight = 800,
    align = 'center',
    paddingX = 18,
    cacheKey,
  } = options;

  const key =
    cacheKey ??
    `label:${width}x${height}:${background}:${textColor}:${subtextColor}:${borderColor}:${borderWidth}:${borderRadius}:${fontSize}:${subtextFontSize}:${fontWeight}:${align}:${paddingX}:${text}:${subtext ?? ''}`;

  const cached = textureCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, width, height);

  const inset = borderWidth / 2;
  drawRoundedRect(ctx, inset, inset, width - borderWidth, height - borderWidth, borderRadius);
  ctx.fillStyle = background;
  ctx.fill();

  if (borderWidth > 0) {
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = borderWidth;
    ctx.stroke();
  }

  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  const x = align === 'left' ? paddingX : align === 'right' ? width - paddingX : width / 2;

  ctx.fillStyle = textColor;
  ctx.font = `${fontWeight} ${fontSize}px ${fontFamily}`;
  if (subtext) {
    ctx.fillText(text, x, height * 0.42, width - paddingX * 2);
    ctx.fillStyle = subtextColor;
    ctx.font = `700 ${subtextFontSize}px ${fontFamily}`;
    ctx.fillText(subtext, x, height * 0.72, width - paddingX * 2);
  } else {
    ctx.fillText(text, x, height / 2, width - paddingX * 2);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  textureCache.set(key, texture);
  return texture;
}

export interface CardFaceTextureOptions {
  rank: string;
  suitSymbol?: string;
  color?: string;
  background?: string;
  borderColor?: string;
  centerLabel?: string;
  width?: number;
  height?: number;
  cornerOnly?: boolean;
  cacheKey?: string;
}

/**
 * Creates (and caches) a crisp playing-card face CanvasTexture with zero external image loading.
 */
export function createCardTexture(options: CardFaceTextureOptions): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;

  const {
    rank,
    suitSymbol = '',
    color = '#0f172a',
    background = '#fffdf8',
    borderColor = '#cbd5e1',
    centerLabel,
    width = 256,
    height = 360,
    cornerOnly = false,
    cacheKey,
  } = options;

  const key =
    cacheKey ??
    `card:${width}x${height}:${rank}:${suitSymbol}:${color}:${background}:${borderColor}:${centerLabel ?? ''}:${cornerOnly ? 1 : 0}`;

  const cached = textureCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, width, height);

  // Outer card body
  drawRoundedRect(ctx, 4, 4, width - 8, height - 8, 22);
  ctx.fillStyle = background;
  ctx.fill();
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 5;
  ctx.stroke();

  // Subtle inner frame
  drawRoundedRect(ctx, 14, 14, width - 28, height - 28, 15);
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.08)';
  ctx.lineWidth = 2;
  ctx.stroke();

  const font = 'ui-sans-serif, system-ui, -apple-system, sans-serif';
  ctx.fillStyle = color;

  // Top-left index
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.font = `900 ${Math.round(width * 0.22)}px ${font}`;
  ctx.fillText(rank, width * 0.2, height * 0.075);
  if (suitSymbol) {
    ctx.font = `700 ${Math.round(width * 0.16)}px ${font}`;
    ctx.fillText(suitSymbol, width * 0.2, height * 0.215);
  }

  // Bottom-right rotated index
  ctx.save();
  ctx.translate(width, height);
  ctx.rotate(Math.PI);
  ctx.font = `900 ${Math.round(width * 0.22)}px ${font}`;
  ctx.fillText(rank, width * 0.2, height * 0.075);
  if (suitSymbol) {
    ctx.font = `700 ${Math.round(width * 0.16)}px ${font}`;
    ctx.fillText(suitSymbol, width * 0.2, height * 0.215);
  }
  ctx.restore();

  // Center emblem
  if (!cornerOnly) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const centerText = centerLabel ?? (suitSymbol || rank);
    const isLong = centerText.length > 2;
    ctx.font = `900 ${Math.round(width * (isLong ? 0.22 : 0.42))}px ${font}`;
    ctx.fillText(centerText, width / 2, height / 2, width * 0.72);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  textureCache.set(key, texture);
  return texture;
}

/**
 * Creates (and caches) a patterned arcade card-back CanvasTexture.
 */
export function createCardBackTexture(
  primaryColor: string = '#1d4ed8',
  accentColor: string = '#fbbf24',
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;

  const key = `cardback:${primaryColor}:${accentColor}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const width = 128;
  const height = 180;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // White card border
  drawRoundedRect(ctx, 2, 2, width - 4, height - 4, 14);
  ctx.fillStyle = '#f8fafc';
  ctx.fill();

  // Inner colored panel
  drawRoundedRect(ctx, 10, 10, width - 20, height - 20, 9);
  ctx.fillStyle = primaryColor;
  ctx.fill();

  // Subtle cross-hatch diamond pattern
  ctx.save();
  drawRoundedRect(ctx, 14, 14, width - 28, height - 28, 7);
  ctx.clip();
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 2;
  for (let i = -height; i < width + height; i += 16) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + height, height);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(i + height, 0);
    ctx.lineTo(i, height);
    ctx.stroke();
  }
  ctx.restore();

  // Gold inner frame
  drawRoundedRect(ctx, 16, 16, width - 32, height - 32, 6);
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Center diamond crest
  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = accentColor;
  ctx.fillRect(-14, -14, 28, 28);
  ctx.fillStyle = primaryColor;
  ctx.fillRect(-9, -9, 18, 18);
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  textureCache.set(key, texture);
  return texture;
}

/**
 * React hook wrapper around `makeTextLabelTexture` for ergonomic memoized usage.
 */
export function useCardFaceCanvas(options: CardFaceTextureOptions): THREE.CanvasTexture | null {
  const { rank, suitSymbol, color, background, borderColor, centerLabel, width, height, cornerOnly, cacheKey } =
    options;
  return useMemo(
    () =>
      createCardTexture({
        rank,
        suitSymbol,
        color,
        background,
        borderColor,
        centerLabel,
        width,
        height,
        cornerOnly,
        cacheKey,
      }),
    [rank, suitSymbol, color, background, borderColor, centerLabel, width, height, cornerOnly, cacheKey],
  );
}

/**
 * Disposes all cached canvas textures created by this package.
 */
export function disposeCachedTextures(): void {
  textureCache.forEach((tex) => tex.dispose());
  textureCache.clear();
}

function createRadialGlowTexture(
  innerColor: string = 'rgba(255, 198, 112, 0.52)',
  midColor: string = 'rgba(245, 158, 66, 0.16)',
  cacheKey: string = 'radial-sconce-glow',
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const cached = textureCache.get(cacheKey);
  if (cached) return cached;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, innerColor);
  grad.addColorStop(0.38, midColor);
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  textureCache.set(cacheKey, texture);
  return texture;
}

function createWoodFloorTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const key = 'cafe-wood-floor-v1';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#140d09';
  ctx.fillRect(0, 0, w, h);

  const planks = 8;
  const plankW = w / planks;
  const tones = ['#1a110b', '#160e09', '#1d130c', '#150d08', '#1b120b', '#170f0a', '#1e140d', '#160e09'];

  for (let i = 0; i < planks; i++) {
    const x = i * plankW;
    ctx.fillStyle = tones[i % tones.length];
    ctx.fillRect(x, 0, plankW - 2, h);

    // Subtle wood grain lines
    ctx.fillStyle = 'rgba(255, 210, 155, 0.025)';
    for (let g = 0; g < 14; g++) {
      const gx = x + ((g * 19 + i * 11) % (plankW - 6)) + 2;
      ctx.fillRect(gx, 0, 1.5, h);
    }

    // Staggered cross plank seam
    const seamY = ((i * 173 + 90) % (h - 80)) + 40;
    ctx.fillStyle = '#0c0705';
    ctx.fillRect(x, seamY, plankW, 2);

    // Vertical seam
    ctx.fillStyle = '#0a0604';
    ctx.fillRect(x + plankW - 2, 0, 2, h);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(5, 5);
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  textureCache.set(key, texture);
  return texture;
}

interface PlaqueTextureOptions {
  title: string;
  subtitle?: string;
  accentColor: string;
  active: boolean;
  statusPill?: string;
}

function createPlaqueTexture({
  title,
  subtitle,
  accentColor,
  active,
  statusPill,
}: PlaqueTextureOptions): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;

  const key = `plaque:512x160:${title}:${subtitle ?? ''}:${accentColor}:${active ? 1 : 0}:${statusPill ?? ''}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const w = 512;
  const h = 160;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Warm espresso matte face gradient
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, active ? '#251811' : '#1b120d');
  bg.addColorStop(1, active ? '#170f0a' : '#120b08');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle horizontal wood/leather sheen lines
  ctx.fillStyle = 'rgba(255, 224, 163, 0.025)';
  for (let y = 14; y < h; y += 16) {
    ctx.fillRect(0, y, w, 1);
  }

  // Outer brushed antique brass border
  drawRoundedRect(ctx, 8, 8, w - 16, h - 16, 16);
  ctx.strokeStyle = active ? '#f0cf79' : '#b88f3d';
  ctx.lineWidth = active ? 6 : 4;
  ctx.stroke();

  // Inner hairline frame
  drawRoundedRect(ctx, 18, 18, w - 36, h - 36, 10);
  ctx.strokeStyle = active ? 'rgba(240, 207, 121, 0.45)' : 'rgba(201, 162, 75, 0.25)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Active LED indicator bar on the left side
  const ledX = 32;
  const ledY = 34;
  const ledW = 10;
  const ledH = h - 68;
  if (active) {
    ctx.save();
    ctx.shadowColor = accentColor;
    ctx.shadowBlur = 18;
    drawRoundedRect(ctx, ledX, ledY, ledW, ledH, 5);
    ctx.fillStyle = accentColor;
    ctx.fill();
    ctx.restore();
  } else {
    drawRoundedRect(ctx, ledX, ledY, ledW, ledH, 5);
    ctx.fillStyle = 'rgba(201, 162, 75, 0.28)';
    ctx.fill();
  }

  const font = 'ui-sans-serif, system-ui, -apple-system, sans-serif';
  let pillReserve = 0;

  // Optional status pill badge on right (e.g. PASS / CHECK! / BOT)
  if (statusPill) {
    const label = statusPill.trim().toUpperCase();
    ctx.font = `900 24px ${font}`;
    const textW = Math.min(168, Math.ceil(ctx.measureText(label).width));
    const pillW = Math.max(76, textW + 28);
    const pillH = 44;
    const pillX = w - 32 - pillW;
    const pillY = (h - pillH) / 2;
    pillReserve = pillW + 18;

    const isAlert =
      label.includes('CHECK') || label.includes('SKAK') || label.includes('OUT') || label.includes('WAIT');
    const isBot = label === 'BOT';

    drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 22);
    ctx.fillStyle = isBot
      ? 'rgba(201, 162, 75, 0.22)'
      : isAlert
        ? 'rgba(220, 83, 66, 0.92)'
        : 'rgba(217, 170, 78, 0.95)';
    ctx.fill();
    ctx.strokeStyle = isBot ? 'rgba(201, 162, 75, 0.58)' : 'rgba(255, 240, 200, 0.55)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = isBot ? '#f3dfb0' : isAlert ? '#fff8f2' : '#1b1108';
    ctx.fillText(label, pillX + pillW / 2, pillY + pillH / 2 + 1, pillW - 18);
  }

  // Title & subtitle
  const textX = 58;
  const maxTextW = Math.max(120, w - textX - 32 - pillReserve);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  ctx.fillStyle = active ? '#fff8eb' : '#f2e6d2';
  ctx.font = `800 ${subtitle ? 40 : 46}px ${font}`;
  ctx.fillText(title, textX, subtitle ? h * 0.4 : h * 0.51, maxTextW);

  if (subtitle) {
    ctx.fillStyle = active ? '#f0cf79' : '#d8b467';
    ctx.font = `700 28px ${font}`;
    ctx.fillText(subtitle, textX, h * 0.7, maxTextW);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  textureCache.set(key, texture);
  return texture;
}

type ButtonCapVariant = 'gold' | 'emerald' | 'coral' | 'walnut' | 'teal';

const BUTTON_PALETTES: Record<
  ButtonCapVariant,
  {
    top: string;
    bottom: string;
    base: string;
    rim: string;
    text: string;
    subtext: string;
    glow: string;
  }
> = {
  gold: {
    top: '#e2b85b',
    bottom: '#b58029',
    base: '#4a3314',
    rim: '#f5dc93',
    text: '#1b1108',
    subtext: '#3b260c',
    glow: '#f5c762',
  },
  emerald: {
    top: '#248c62',
    bottom: '#15593e',
    base: '#0e2d21',
    rim: '#c9a24b',
    text: '#fbf5e8',
    subtext: '#bfead6',
    glow: '#34d399',
  },
  coral: {
    top: '#d15647',
    bottom: '#943025',
    base: '#401713',
    rim: '#e5bc6f',
    text: '#fff7f0',
    subtext: '#ffd6cc',
    glow: '#f87171',
  },
  walnut: {
    top: '#523624',
    bottom: '#322015',
    base: '#1b110b',
    rim: '#c9a24b',
    text: '#f5e1b4',
    subtext: '#d3b26d',
    glow: '#d9aa4e',
  },
  teal: {
    top: '#26848f',
    bottom: '#17545c',
    base: '#0f2c31',
    rim: '#c9a24b',
    text: '#f4fcfc',
    subtext: '#b6e6eb',
    glow: '#2dd4bf',
  },
};

function createButtonCapTexture(
  label: string,
  sublabel: string | undefined,
  variant: ButtonCapVariant,
  disabled: boolean,
  active: boolean,
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;

  const key = `btn:512x192:${variant}:${disabled ? 1 : 0}:${active ? 1 : 0}:${label}:${sublabel ?? ''}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const palette = BUTTON_PALETTES[variant];
  const w = 512;
  const h = 192;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  if (disabled) {
    grad.addColorStop(0, '#362c25');
    grad.addColorStop(1, '#241c17');
  } else {
    grad.addColorStop(0, palette.top);
    grad.addColorStop(1, palette.bottom);
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle top sheen
  const sheen = ctx.createLinearGradient(0, 0, 0, h * 0.45);
  sheen.addColorStop(0, disabled ? 'rgba(255,255,255,0.03)' : 'rgba(255,250,235,0.22)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, w, h * 0.45);

  // Inlaid brass perimeter line
  drawRoundedRect(ctx, 12, 12, w - 24, h - 24, 20);
  ctx.strokeStyle = disabled ? 'rgba(180,160,130,0.22)' : active ? '#fff1c1' : palette.rim;
  ctx.lineWidth = active ? 8 : 5;
  ctx.stroke();

  const font = 'ui-sans-serif, system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = disabled ? 'rgba(220, 205, 185, 0.42)' : palette.text;
  ctx.font = `900 ${sublabel ? 54 : 62}px ${font}`;
  ctx.fillText(label, w / 2, sublabel ? h * 0.42 : h * 0.52, w - 68);

  if (sublabel) {
    ctx.fillStyle = disabled ? 'rgba(200, 185, 165, 0.34)' : palette.subtext;
    ctx.font = `700 28px ${font}`;
    ctx.fillText(sublabel, w / 2, h * 0.74, w - 68);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  textureCache.set(key, texture);
  return texture;
}

/* -------------------------------------------------------------------------- */
/*                              ViewModeToggle3D                              */
/* -------------------------------------------------------------------------- */

export interface ViewModeToggle3DProps {
  mode: '3d' | '2d';
  onChange: (mode: '3d' | '2d') => void;
  locale?: 'id' | 'en';
  disabled3d?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

/**
 * Sleek Vanilla CSS pill toggle switching between 3D Table and 2D Classic views,
 * styled in warm espresso glass and antique brass to match the café lounge.
 */
export function ViewModeToggle3D({
  mode,
  onChange,
  locale = 'en',
  disabled3d = false,
  className,
  style,
}: ViewModeToggle3DProps): React.ReactElement {
  const label3d = locale === 'id' ? '3D Meja' : '3D Table';
  const label2d = locale === 'id' ? '2D Klasik' : '2D Classic';
  const disabledHint =
    locale === 'id' ? 'WebGL tidak tersedia di perangkat ini' : 'WebGL is unavailable on this device';

  const buttonBase: React.CSSProperties = {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
    border: 'none',
    outline: 'none',
    borderRadius: 999,
    padding: '6px 12px',
    fontSize: 12,
    fontWeight: 700,
    letterSpacing: '0.01em',
    lineHeight: 1,
    cursor: 'pointer',
    transition: 'background 180ms ease, color 180ms ease, box-shadow 180ms ease, opacity 180ms ease',
    whiteSpace: 'nowrap',
    fontFamily: 'ui-sans-serif, system-ui, -apple-system, sans-serif',
  };

  const activeStyle: React.CSSProperties = {
    background: 'linear-gradient(135deg, #d9aa4e 0%, #b27b25 100%)',
    color: '#1b1108',
    boxShadow: '0 2px 10px rgba(217, 170, 78, 0.42), inset 0 1px 0 rgba(255, 244, 214, 0.45)',
  };

  const inactiveStyle: React.CSSProperties = {
    background: 'transparent',
    color: 'rgba(243, 229, 204, 0.78)',
    boxShadow: 'none',
  };

  const disabledStyle: React.CSSProperties = {
    opacity: 0.42,
    cursor: 'not-allowed',
  };

  return (
    <div
      role="group"
      aria-label={locale === 'id' ? 'Mode Tampilan' : 'View Mode'}
      className={className}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 3,
        padding: 4,
        borderRadius: 999,
        background: 'rgba(18, 12, 9, 0.82)',
        border: '1px solid rgba(226, 180, 90, 0.28)',
        boxShadow: '0 8px 24px rgba(0, 0, 0, 0.5), inset 0 1px 0 rgba(255, 224, 163, 0.1)',
        backdropFilter: 'blur(10px)',
        WebkitBackdropFilter: 'blur(10px)',
        userSelect: 'none',
        ...style,
      }}
    >
      <button
        type="button"
        disabled={disabled3d}
        aria-pressed={mode === '3d'}
        title={disabled3d ? disabledHint : label3d}
        onClick={() => {
          if (!disabled3d && mode !== '3d') onChange('3d');
        }}
        style={{
          ...buttonBase,
          ...(mode === '3d' && !disabled3d ? activeStyle : inactiveStyle),
          ...(disabled3d ? disabledStyle : null),
        }}
      >
        <Box size={14} strokeWidth={2.2} />
        <span>{label3d}</span>
      </button>

      <button
        type="button"
        aria-pressed={mode === '2d'}
        title={label2d}
        onClick={() => {
          if (mode !== '2d') onChange('2d');
        }}
        style={{
          ...buttonBase,
          ...(mode === '2d' ? activeStyle : inactiveStyle),
        }}
      >
        <Grid3x3 size={14} strokeWidth={2.2} />
        <span>{label2d}</span>
      </button>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*                              CafeLoungeRoom3D                              */
/* -------------------------------------------------------------------------- */

interface ShelfBoxSpec {
  x: number;
  w: number;
  h: number;
  d: number;
  color: string;
  band: string;
  tiltZ?: number;
}

interface ShelfRowSpec {
  y: number;
  items: ShelfBoxSpec[];
}

const CAFE_SHELF_ROWS: readonly ShelfRowSpec[] = [
  {
    y: 1.55,
    items: [
      { x: -8.6, w: 1.05, h: 1.12, d: 0.34, color: '#1c5d43', band: '#d4af37' },
      { x: -7.45, w: 0.92, h: 0.98, d: 0.32, color: '#7a2729', band: '#e6c88a' },
      { x: -6.45, w: 0.64, h: 1.18, d: 0.3, color: '#22406d', band: '#d8b467', tiltZ: 0.08 },
      { x: -4.9, w: 1.28, h: 0.94, d: 0.36, color: '#9a6d28', band: '#f3e5cc' },
      { x: -3.55, w: 0.78, h: 1.14, d: 0.32, color: '#d6c8b0', band: '#5c3a21' },
      { x: -2.4, w: 1.1, h: 1.02, d: 0.34, color: '#1d5760', band: '#e2b85b' },
      { x: -1.1, w: 0.88, h: 1.18, d: 0.34, color: '#532944', band: '#d9b56c' },
      { x: 0.15, w: 1.22, h: 1.06, d: 0.36, color: '#1f5e45', band: '#f0cf79' },
      { x: 1.5, w: 0.74, h: 1.16, d: 0.32, color: '#8b4028', band: '#f2e4cc', tiltZ: -0.06 },
      { x: 2.6, w: 1.08, h: 0.96, d: 0.34, color: '#22406d', band: '#e5bc6f' },
      { x: 3.9, w: 0.96, h: 1.1, d: 0.32, color: '#7a2729', band: '#d4af37' },
      { x: 5.25, w: 1.32, h: 0.92, d: 0.36, color: '#d6c8b0', band: '#7a2729' },
      { x: 6.75, w: 0.86, h: 1.14, d: 0.32, color: '#9a6d28', band: '#2b1b11' },
      { x: 8.1, w: 1.16, h: 1.05, d: 0.34, color: '#1d5760', band: '#f3e5cc' },
    ],
  },
  {
    y: 3.05,
    items: [
      { x: -8.2, w: 1.18, h: 0.96, d: 0.34, color: '#22406d', band: '#f0cf79' },
      { x: -6.95, w: 0.88, h: 1.12, d: 0.32, color: '#9a6d28', band: '#f5e8d0' },
      { x: -5.65, w: 1.24, h: 1.02, d: 0.36, color: '#7a2729', band: '#f0d28c' },
      { x: -4.2, w: 0.9, h: 1.08, d: 0.32, color: '#1c5d43', band: '#f5e6c8' },
      { x: -2.95, w: 1.14, h: 0.88, d: 0.34, color: '#d6c8b0', band: '#1c5d43' },
      { x: -1.65, w: 0.82, h: 1.16, d: 0.32, color: '#8b4028', band: '#e5bc6f', tiltZ: 0.05 },
      { x: -0.35, w: 1.26, h: 0.98, d: 0.36, color: '#532944', band: '#f3dfb0' },
      { x: 1.1, w: 0.98, h: 1.12, d: 0.34, color: '#1d5760', band: '#d4af37' },
      { x: 2.35, w: 0.72, h: 0.92, d: 0.3, color: '#7a2729', band: '#f3e5cc' },
      { x: 3.5, w: 1.2, h: 1.08, d: 0.36, color: '#1c5d43', band: '#e2b85b' },
      { x: 4.95, w: 0.9, h: 1.0, d: 0.32, color: '#9a6d28', band: '#f7efe0' },
      { x: 6.25, w: 1.15, h: 1.14, d: 0.34, color: '#22406d', band: '#e6c88a' },
      { x: 7.75, w: 1.28, h: 0.94, d: 0.36, color: '#8b4028', band: '#d4af37' },
    ],
  },
  {
    y: 4.55,
    items: [
      { x: -7.6, w: 1.25, h: 0.86, d: 0.34, color: '#532944', band: '#e2b85b' },
      { x: -6.15, w: 0.96, h: 1.04, d: 0.32, color: '#1c5d43', band: '#f3e5cc' },
      { x: -4.7, w: 1.18, h: 0.94, d: 0.34, color: '#8b4028', band: '#f0cf79' },
      { x: -3.25, w: 0.88, h: 1.08, d: 0.32, color: '#22406d', band: '#f5e8d0' },
      { x: -1.85, w: 1.22, h: 0.92, d: 0.36, color: '#d6c8b0', band: '#22406d' },
      { x: -0.45, w: 0.98, h: 1.02, d: 0.34, color: '#7a2729', band: '#d4af37' },
      { x: 0.95, w: 1.14, h: 0.96, d: 0.34, color: '#9a6d28', band: '#2b1b11' },
      { x: 2.45, w: 1.08, h: 1.06, d: 0.34, color: '#1d5760', band: '#f3dfb0' },
      { x: 3.9, w: 0.84, h: 0.9, d: 0.32, color: '#1c5d43', band: '#f0cf79', tiltZ: -0.07 },
      { x: 5.2, w: 1.2, h: 1.02, d: 0.36, color: '#7a2729', band: '#e6c88a' },
      { x: 6.7, w: 1.04, h: 0.96, d: 0.34, color: '#22406d', band: '#d4af37' },
    ],
  },
];

function WallSconce3D({
  position,
  rotationY = 0,
  glowTexture,
}: {
  position: [number, number, number];
  rotationY?: number;
  glowTexture: THREE.CanvasTexture | null;
}): React.ReactElement {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Warm amber halo wash directly against the paneled wall */}
      {glowTexture && (
        <mesh position={[0, 0.08, 0.03]}>
          <planeGeometry args={[5.4, 5.4]} />
          <meshBasicMaterial
            map={glowTexture}
            transparent
            opacity={0.78}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </mesh>
      )}

      {/* Antique brass oval backplate */}
      <mesh position={[0, -0.08, 0.06]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.28, 0.3, 0.08, 18]} />
        <meshStandardMaterial color="#c9a24b" metalness={0.78} roughness={0.28} />
      </mesh>

      {/* Curved/angled brass arm */}
      <mesh position={[0, -0.06, 0.24]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.045, 0.055, 0.34, 12]} />
        <meshStandardMaterial color="#b48d3c" metalness={0.75} roughness={0.32} />
      </mesh>

      {/* Brass socket cup */}
      <mesh position={[0, 0.05, 0.38]}>
        <cylinderGeometry args={[0.14, 0.09, 0.14, 14]} />
        <meshStandardMaterial color="#c9a24b" metalness={0.8} roughness={0.26} />
      </mesh>

      {/* Glowing warm frosted amber glass shade */}
      <mesh position={[0, 0.26, 0.38]}>
        <cylinderGeometry args={[0.28, 0.16, 0.36, 18, 1, false]} />
        <meshStandardMaterial
          color="#ffdca0"
          emissive="#ffae4a"
          emissiveIntensity={1.35}
          roughness={0.32}
          metalness={0.05}
        />
      </mesh>

      {/* Warm brass top trim ring on shade */}
      <mesh position={[0, 0.44, 0.38]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.28, 0.018, 8, 22]} />
        <meshStandardMaterial color="#d4af37" metalness={0.82} roughness={0.25} />
      </mesh>
    </group>
  );
}

export interface CafeLoungeRoom3DProps {
  /** Half-extent of the espresso café room walls (default 18.5). */
  radius?: number;
  /** Floor Y position beneath the table pedestal plinth (default -2.73). */
  floorY?: number;
  /** Height of the hanging billiard pendant lamp housing above the table (default 6.2). */
  pendantY?: number;
  /** Render the physical hanging brass billiard pendant lamp (default true). */
  showPendant?: boolean;
  /** Render decorative board-game café shelves along the back wall (default true). */
  showShelves?: boolean;
  /** Render glowing antique brass wall sconces (default true). */
  showSconces?: boolean;
}

/**
 * Cozy warm espresso-walnut 3D board-game café room enclosing the tabletop:
 * plank wood floor, circular woven rug, vertical wainscoting walls with antique brass
 * chair-rail trim, decorative board-game shelves, glowing wall sconces, and a hanging
 * brass billiard pendant lamp positioned safely above seated eye-level cameras.
 */
export function CafeLoungeRoom3D({
  radius = 18.5,
  floorY = -2.73,
  pendantY = 6.2,
  showPendant = true,
  showShelves = true,
  showSconces = true,
}: CafeLoungeRoom3DProps): React.ReactElement {
  const wallH = 14.5;
  const ceilingY = floorY + wallH;
  const wainscotH = 3.6;
  const wainscotTopY = floorY + wainscotH;
  const wallCenterY = floorY + wallH / 2;
  const span = radius * 2;
  const cordLen = Math.max(0.5, ceilingY - pendantY - 0.55);

  const floorTexture = useMemo(() => createWoodFloorTexture(), []);
  const sconceGlow = useMemo(
    () =>
      createRadialGlowTexture(
        'rgba(255, 202, 118, 0.54)',
        'rgba(232, 146, 52, 0.16)',
        'cafe-sconce-halo-v1',
      ),
    [],
  );

  // Evenly spaced vertical wainscoting battens along walls
  const battenOffsets = useMemo(() => {
    const step = 2.6;
    const count = Math.floor((span - 2) / step);
    const arr: number[] = [];
    for (let i = 0; i <= count; i++) {
      arr.push(-span / 2 + 1 + i * step);
    }
    return arr;
  }, [span]);

  return (
    <group name="cafe-lounge-room">
      {/* Warm wooden café floor */}
      <mesh position={[0, floorY, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[span + 2, span + 2]} />
        <meshStandardMaterial
          map={floorTexture ?? undefined}
          color={floorTexture ? '#ffffff' : '#140d09'}
          roughness={0.78}
          metalness={0.05}
        />
      </mesh>

      {/* Subtle plank accent strips beneath the table zone */}
      {[-5.2, -3.9, -2.6, -1.3, 0, 1.3, 2.6, 3.9, 5.2].map((px, idx) => (
        <mesh key={idx} position={[px, floorY + 0.004, 0]} receiveShadow>
          <boxGeometry args={[1.22, 0.008, 16]} />
          <meshStandardMaterial
            color={idx % 2 === 0 ? '#1b110b' : '#160e09'}
            roughness={0.76}
            metalness={0.04}
          />
        </mesh>
      ))}

      {/* Grounding woven espresso-burgundy circular café rug beneath the table pedestal */}
      <mesh position={[0, floorY + 0.012, 0]} receiveShadow>
        <cylinderGeometry args={[6.4, 6.45, 0.02, 48]} />
        <meshStandardMaterial color="#2a1612" roughness={0.94} metalness={0.02} />
      </mesh>
      <mesh position={[0, floorY + 0.024, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[6.12, 0.045, 8, 64]} />
        <meshStandardMaterial color="#8f6c2f" roughness={0.55} metalness={0.45} />
      </mesh>

      {/* Ceiling cap so upward glances feel enclosed in a warm café */}
      <mesh position={[0, ceilingY, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[span + 2, span + 2]} />
        <meshStandardMaterial color="#120b08" roughness={0.95} metalness={0.02} />
      </mesh>

      {/* Back wall (upper plaster + lower wainscoting + brass chair rail + battens) */}
      <group position={[0, 0, -radius]}>
        {/* Upper warm espresso plaster */}
        <mesh position={[0, wallCenterY, -0.15]}>
          <boxGeometry args={[span, wallH, 0.3]} />
          <meshStandardMaterial color="#17100c" roughness={0.94} metalness={0.02} />
        </mesh>
        {/* Lower wainscoting panel */}
        <mesh position={[0, floorY + wainscotH / 2, 0.03]}>
          <boxGeometry args={[span, wainscotH, 0.14]} />
          <meshStandardMaterial color="#2a1c13" roughness={0.62} metalness={0.06} />
        </mesh>
        {/* Vertical wainscot battens */}
        {battenOffsets.map((bx) => (
          <mesh key={bx} position={[bx, floorY + wainscotH / 2, 0.11]}>
            <boxGeometry args={[0.14, wainscotH - 0.18, 0.05]} />
            <meshStandardMaterial color="#1e130c" roughness={0.58} metalness={0.05} />
          </mesh>
        ))}
        {/* Dark walnut rail directly under brass trim */}
        <mesh position={[0, wainscotTopY - 0.06, 0.11]}>
          <boxGeometry args={[span, 0.16, 0.12]} />
          <meshStandardMaterial color="#1f140d" roughness={0.52} metalness={0.08} />
        </mesh>
        {/* Brushed antique brass chair-rail trim */}
        <mesh position={[0, wainscotTopY + 0.04, 0.14]}>
          <boxGeometry args={[span, 0.08, 0.08]} />
          <meshStandardMaterial color="#c9a24b" metalness={0.76} roughness={0.3} />
        </mesh>
        {/* Baseboard molding */}
        <mesh position={[0, floorY + 0.18, 0.12]}>
          <boxGeometry args={[span, 0.36, 0.1]} />
          <meshStandardMaterial color="#120b08" roughness={0.68} metalness={0.06} />
        </mesh>
      </group>

      {/* Left wall */}
      <group position={[-radius, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
        <mesh position={[0, wallCenterY, -0.15]}>
          <boxGeometry args={[span, wallH, 0.3]} />
          <meshStandardMaterial color="#17100c" roughness={0.94} metalness={0.02} />
        </mesh>
        <mesh position={[0, floorY + wainscotH / 2, 0.03]}>
          <boxGeometry args={[span, wainscotH, 0.14]} />
          <meshStandardMaterial color="#2a1c13" roughness={0.62} metalness={0.06} />
        </mesh>
        {battenOffsets.map((bx) => (
          <mesh key={bx} position={[bx, floorY + wainscotH / 2, 0.11]}>
            <boxGeometry args={[0.14, wainscotH - 0.18, 0.05]} />
            <meshStandardMaterial color="#1e130c" roughness={0.58} metalness={0.05} />
          </mesh>
        ))}
        <mesh position={[0, wainscotTopY - 0.06, 0.11]}>
          <boxGeometry args={[span, 0.16, 0.12]} />
          <meshStandardMaterial color="#1f140d" roughness={0.52} metalness={0.08} />
        </mesh>
        <mesh position={[0, wainscotTopY + 0.04, 0.14]}>
          <boxGeometry args={[span, 0.08, 0.08]} />
          <meshStandardMaterial color="#c9a24b" metalness={0.76} roughness={0.3} />
        </mesh>
        <mesh position={[0, floorY + 0.18, 0.12]}>
          <boxGeometry args={[span, 0.36, 0.1]} />
          <meshStandardMaterial color="#120b08" roughness={0.68} metalness={0.06} />
        </mesh>
      </group>

      {/* Right wall */}
      <group position={[radius, 0, 0]} rotation={[0, -Math.PI / 2, 0]}>
        <mesh position={[0, wallCenterY, -0.15]}>
          <boxGeometry args={[span, wallH, 0.3]} />
          <meshStandardMaterial color="#17100c" roughness={0.94} metalness={0.02} />
        </mesh>
        <mesh position={[0, floorY + wainscotH / 2, 0.03]}>
          <boxGeometry args={[span, wainscotH, 0.14]} />
          <meshStandardMaterial color="#2a1c13" roughness={0.62} metalness={0.06} />
        </mesh>
        {battenOffsets.map((bx) => (
          <mesh key={bx} position={[bx, floorY + wainscotH / 2, 0.11]}>
            <boxGeometry args={[0.14, wainscotH - 0.18, 0.05]} />
            <meshStandardMaterial color="#1e130c" roughness={0.58} metalness={0.05} />
          </mesh>
        ))}
        <mesh position={[0, wainscotTopY - 0.06, 0.11]}>
          <boxGeometry args={[span, 0.16, 0.12]} />
          <meshStandardMaterial color="#1f140d" roughness={0.52} metalness={0.08} />
        </mesh>
        <mesh position={[0, wainscotTopY + 0.04, 0.14]}>
          <boxGeometry args={[span, 0.08, 0.08]} />
          <meshStandardMaterial color="#c9a24b" metalness={0.76} roughness={0.3} />
        </mesh>
        <mesh position={[0, floorY + 0.18, 0.12]}>
          <boxGeometry args={[span, 0.36, 0.1]} />
          <meshStandardMaterial color="#120b08" roughness={0.68} metalness={0.06} />
        </mesh>
      </group>

      {/* Front wall behind the player */}
      <group position={[0, 0, radius]} rotation={[0, Math.PI, 0]}>
        <mesh position={[0, wallCenterY, -0.15]}>
          <boxGeometry args={[span, wallH, 0.3]} />
          <meshStandardMaterial color="#17100c" roughness={0.94} metalness={0.02} />
        </mesh>
        <mesh position={[0, floorY + wainscotH / 2, 0.03]}>
          <boxGeometry args={[span, wainscotH, 0.14]} />
          <meshStandardMaterial color="#2a1c13" roughness={0.62} metalness={0.06} />
        </mesh>
        <mesh position={[0, wainscotTopY + 0.04, 0.14]}>
          <boxGeometry args={[span, 0.08, 0.08]} />
          <meshStandardMaterial color="#c9a24b" metalness={0.76} roughness={0.3} />
        </mesh>
      </group>

      {/* Decorative Board-Game Café Shelves along the back wall */}
      {showShelves && (
        <group position={[0, 0, -radius + 0.38]}>
          {CAFE_SHELF_ROWS.map((row) => (
            <group key={row.y} position={[0, row.y, 0]}>
              {/* Walnut floating shelf plank */}
              <mesh position={[0, 0, 0.16]}>
                <boxGeometry args={[19.2, 0.14, 0.62]} />
                <meshStandardMaterial color="#2b1b11" roughness={0.55} metalness={0.08} />
              </mesh>
              {/* Thin brass shelf lip */}
              <mesh position={[0, 0.02, 0.48]}>
                <boxGeometry args={[19.2, 0.04, 0.03]} />
                <meshStandardMaterial color="#c9a24b" metalness={0.75} roughness={0.3} />
              </mesh>
              {/* Brass support brackets */}
              {[-8.4, -4.2, 0, 4.2, 8.4].map((bx) => (
                <mesh key={bx} position={[bx, -0.18, 0.04]}>
                  <boxGeometry args={[0.1, 0.28, 0.44]} />
                  <meshStandardMaterial color="#b48d3c" metalness={0.76} roughness={0.32} />
                </mesh>
              ))}
              {/* Matte board-game box silhouettes */}
              {row.items.map((box, idx) => (
                <group
                  key={idx}
                  position={[box.x, 0.07 + box.h / 2, 0.14]}
                  rotation={[0, 0, box.tiltZ ?? 0]}
                >
                  <mesh>
                    <boxGeometry args={[box.w, box.h, box.d]} />
                    <meshStandardMaterial color={box.color} roughness={0.86} metalness={0.04} />
                  </mesh>
                  {/* Subtle matte spine stripe */}
                  <mesh position={[0, box.h * 0.18, box.d / 2 + 0.005]}>
                    <boxGeometry args={[box.w * 0.72, 0.08, 0.01]} />
                    <meshStandardMaterial color={box.band} roughness={0.75} metalness={0.18} />
                  </mesh>
                </group>
              ))}
            </group>
          ))}
        </group>
      )}

      {/* Glowing antique brass wall sconces casting warm amber halo pools */}
      {showSconces && (
        <group>
          <WallSconce3D
            position={[-11.6, 3.6, -radius + 0.16]}
            rotationY={0}
            glowTexture={sconceGlow}
          />
          <WallSconce3D
            position={[11.6, 3.6, -radius + 0.16]}
            rotationY={0}
            glowTexture={sconceGlow}
          />
          <WallSconce3D
            position={[-radius + 0.16, 3.6, -5.2]}
            rotationY={Math.PI / 2}
            glowTexture={sconceGlow}
          />
          <WallSconce3D
            position={[radius - 0.16, 3.6, -5.2]}
            rotationY={-Math.PI / 2}
            glowTexture={sconceGlow}
          />
        </group>
      )}

      {/* Physical hanging brass billiard pendant lamp high above the table */}
      {showPendant && (
        <group position={[0, pendantY, 0]}>
          {/* Ceiling cord */}
          <mesh position={[0, 0.55 + cordLen / 2, 0]}>
            <cylinderGeometry args={[0.045, 0.045, cordLen, 10]} />
            <meshStandardMaterial color="#1f150f" roughness={0.5} metalness={0.6} />
          </mesh>

          {/* Ceiling canopy rose */}
          <mesh position={[0, ceilingY - pendantY - 0.1, 0]}>
            <cylinderGeometry args={[0.38, 0.18, 0.2, 18]} />
            <meshStandardMaterial color="#b9933e" metalness={0.78} roughness={0.28} />
          </mesh>

          {/* Brushed brass upper cap / finial */}
          <mesh position={[0, 0.52, 0]}>
            <cylinderGeometry args={[0.26, 0.42, 0.26, 20]} />
            <meshStandardMaterial color="#c9a24b" metalness={0.82} roughness={0.26} />
          </mesh>

          {/* Flared dark-brass billiard outer shade */}
          <mesh position={[0, 0.08, 0]}>
            <cylinderGeometry args={[0.46, 2.28, 0.78, 36, 1, true]} />
            <meshStandardMaterial
              color="#2e2015"
              metalness={0.68}
              roughness={0.34}
              side={THREE.FrontSide}
            />
          </mesh>

          {/* Antique brass outer rim ring */}
          <mesh position={[0, -0.31, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[2.28, 0.055, 10, 48]} />
            <meshStandardMaterial color="#d4af37" metalness={0.86} roughness={0.22} />
          </mesh>

          {/* Glowing warm-honey inner diffuser */}
          <mesh position={[0, 0.05, 0]}>
            <cylinderGeometry args={[0.44, 2.2, 0.7, 36, 1, true]} />
            <meshStandardMaterial
              color="#ffe5b4"
              emissive="#ffc76b"
              emissiveIntensity={1.45}
              roughness={0.35}
              side={THREE.BackSide}
            />
          </mesh>

          {/* Recessed warm glowing bulb */}
          <mesh position={[0, -0.06, 0]}>
            <sphereGeometry args={[0.24, 16, 14]} />
            <meshStandardMaterial
              color="#fff4d6"
              emissive="#ffd27d"
              emissiveIntensity={1.8}
              roughness={0.2}
            />
          </mesh>

          {/* Ultra-soft downward honey light cone haze */}
          <mesh position={[0, -2.55, 0]}>
            <cylinderGeometry args={[2.15, 5.2, 4.5, 32, 1, true]} />
            <meshBasicMaterial
              color="#ffcf80"
              transparent
              opacity={0.03}
              depthWrite={false}
              side={THREE.DoubleSide}
              blending={THREE.AdditiveBlending}
            />
          </mesh>
        </group>
      )}
    </group>
  );
}

/* -------------------------------------------------------------------------- */
/*                            CameraRecenterHelper                            */
/* -------------------------------------------------------------------------- */

interface OrbitControlsLike {
  target?: THREE.Vector3;
  update?: () => void;
  addEventListener?: (event: string, listener: () => void) => void;
  removeEventListener?: (event: string, listener: () => void) => void;
}

function CameraRecenterHelper({
  recenterKey,
  cameraPosition,
  cameraTarget,
}: {
  recenterKey?: number;
  cameraPosition: [number, number, number];
  cameraTarget: [number, number, number];
}): null {
  const camera = useThree((state) => state.camera);
  const controls = useThree((state) => state.controls) as OrbitControlsLike | null;
  const prevKeyRef = useRef<number | undefined>(recenterKey);
  const activeRef = useRef(false);
  const goalPosRef = useRef(new THREE.Vector3(...cameraPosition));
  const goalTargetRef = useRef(new THREE.Vector3(...cameraTarget));

  useEffect(() => {
    goalPosRef.current.set(cameraPosition[0], cameraPosition[1], cameraPosition[2]);
  }, [cameraPosition[0], cameraPosition[1], cameraPosition[2]]);

  useEffect(() => {
    goalTargetRef.current.set(cameraTarget[0], cameraTarget[1], cameraTarget[2]);
  }, [cameraTarget[0], cameraTarget[1], cameraTarget[2]]);

  useEffect(() => {
    if (recenterKey !== undefined && recenterKey !== prevKeyRef.current) {
      prevKeyRef.current = recenterKey;
      activeRef.current = true;
    } else if (recenterKey === undefined) {
      prevKeyRef.current = undefined;
    }
  }, [recenterKey]);

  useEffect(() => {
    if (!controls?.addEventListener) return;
    const cancel = () => {
      activeRef.current = false;
    };
    controls.addEventListener('start', cancel);
    return () => {
      controls.removeEventListener?.('start', cancel);
    };
  }, [controls]);

  useFrame((_, delta) => {
    if (!activeRef.current) return;
    const alpha = 1 - Math.exp(-8.5 * Math.min(delta, 0.05));
    camera.position.lerp(goalPosRef.current, alpha);
    const targetVec = controls?.target;
    let targetDist = 0;
    if (targetVec) {
      targetVec.lerp(goalTargetRef.current, alpha);
      controls?.update?.();
      targetDist = targetVec.distanceTo(goalTargetRef.current);
    } else {
      camera.lookAt(goalTargetRef.current);
    }
    const posDist = camera.position.distanceTo(goalPosRef.current);
    if (posDist < 0.015 && targetDist < 0.015) {
      camera.position.copy(goalPosRef.current);
      if (targetVec) {
        targetVec.copy(goalTargetRef.current);
        controls?.update?.();
      }
      activeRef.current = false;
    }
  });

  return null;
}

/* -------------------------------------------------------------------------- */
/*                               TabletopCanvas                               */
/* -------------------------------------------------------------------------- */

export interface TabletopCanvasProps {
  children: React.ReactNode;
  fallback?: React.ReactNode;
  cameraPosition?: [number, number, number];
  cameraFov?: number;
  /** Alias for `cameraFov`. */
  fov?: number;
  target?: [number, number, number];
  /** Alias for `target`. */
  cameraTarget?: [number, number, number];
  backgroundColor?: string;
  fogNear?: number;
  fogFar?: number;
  minPolarAngle?: number;
  maxPolarAngle?: number;
  minAzimuthAngle?: number;
  maxAzimuthAngle?: number;
  minDistance?: number;
  maxDistance?: number;
  enableRotate?: boolean;
  enableZoom?: boolean;
  enableDamping?: boolean;
  dampingFactor?: number;
  controls?: boolean;
  /** Render the cozy espresso-walnut 3D café lounge room around the table (default true). */
  showCafeRoom?: boolean;
  /** Increment to smoothly lerp camera & target back to default seated POV. */
  recenterKey?: number;
  height?: number | string;
  minHeight?: number | string;
  className?: string;
  style?: React.CSSProperties;
  onPointerMissed?: (event: MouseEvent) => void;
  onWebGLContextLost?: () => void;
}

/**
 * Shared first-person espresso board-game café R3F canvas wrapper with seated eye-level
 * POV camera defaults, cozy wood/brass lounge room, warm pendant lighting, error boundary,
 * SSR-safe WebGL detection, and smooth head-glance OrbitControls.
 */
export function TabletopCanvas({
  children,
  fallback = null,
  cameraPosition = [0, 5.1, 6.4],
  cameraFov = 44,
  fov,
  target = [0, 0.35, -0.35],
  cameraTarget,
  backgroundColor = '#120b08',
  fogNear = 15,
  fogFar = 36,
  minPolarAngle = 0.3,
  maxPolarAngle = 1.18,
  minAzimuthAngle = -0.78,
  maxAzimuthAngle = 0.78,
  minDistance = 3.2,
  maxDistance = 16,
  enableRotate = true,
  enableZoom = true,
  enableDamping = true,
  dampingFactor = 0.075,
  controls = true,
  showCafeRoom = true,
  recenterKey,
  height = 'clamp(520px, calc(100dvh - 120px), 840px)',
  minHeight = 360,
  className,
  style,
  onPointerMissed,
  onWebGLContextLost,
}: TabletopCanvasProps): React.ReactElement {
  const [webglState, setWebglState] = useState<'checking' | 'ready' | 'unavailable'>('checking');
  const cleanupRef = useRef<(() => void) | null>(null);

  const resolvedFov = fov ?? cameraFov;
  const resolvedTargetSource = cameraTarget ?? target;
  const memoTarget = useMemo<[number, number, number]>(
    () => [resolvedTargetSource[0], resolvedTargetSource[1], resolvedTargetSource[2]],
    [resolvedTargetSource[0], resolvedTargetSource[1], resolvedTargetSource[2]],
  );

  useEffect(() => {
    setWebglState(supportsWebGL() ? 'ready' : 'unavailable');
    return () => {
      cleanupRef.current?.();
      cleanupRef.current = null;
    };
  }, []);

  if (webglState === 'unavailable') {
    return <>{fallback}</>;
  }

  return (
    <div
      className={className}
      style={{
        position: 'relative',
        width: '100%',
        height,
        minHeight,
        overflow: 'hidden',
        background: backgroundColor,
        border: '1px solid rgba(226, 180, 90, 0.24)',
        boxShadow: 'inset 0 0 0 1px rgba(255, 224, 163, 0.05), 0 18px 48px rgba(0, 0, 0, 0.52)',
        ...style,
      }}
    >
      {webglState === 'ready' && (
        <WebGLErrorBoundary3D fallback={fallback}>
          <Canvas
            shadows
            dpr={[1, 1.75]}
            gl={{
              antialias: true,
              powerPreference: 'high-performance',
            }}
            camera={{
              position: cameraPosition,
              fov: resolvedFov,
              near: 0.1,
              far: 120,
            }}
            onPointerMissed={onPointerMissed}
            onCreated={({ gl }) => {
              const canvas = gl.domElement;
              const handleLost = (event: Event) => {
                event.preventDefault();
                setWebglState('unavailable');
                onWebGLContextLost?.();
              };
              canvas.addEventListener('webglcontextlost', handleLost, false);
              cleanupRef.current?.();
              cleanupRef.current = () => {
                canvas.removeEventListener('webglcontextlost', handleLost, false);
              };
            }}
          >
            <color attach="background" args={[backgroundColor]} />
            <fog attach="fog" args={[backgroundColor, fogNear, fogFar]} />

            {/* Soft warm espresso café base lighting */}
            <ambientLight intensity={0.48} color="#f5e6d3" />
            <hemisphereLight args={['#ffe8c8', '#22150e', 0.42]} />

            {/* Warm golden overhead pendant key light */}
            <directionalLight
              position={[3.5, 9.8, 4.8]}
              intensity={1.5}
              color="#ffe3b0"
              castShadow
              shadow-mapSize={[2048, 2048]}
              shadow-bias={-0.0004}
              shadow-normalBias={0.025}
              shadow-camera-near={1}
              shadow-camera-far={30}
              shadow-camera-left={-12}
              shadow-camera-right={12}
              shadow-camera-top={12}
              shadow-camera-bottom={-12}
            />

            {/* Cozy amber wall-sconce fill lights */}
            <pointLight position={[-8.8, 4.4, -8.5]} intensity={46} distance={28} decay={2} color="#f5a64a" />
            <pointLight position={[8.8, 4.4, -8.5]} intensity={44} distance={28} decay={2} color="#f5a64a" />
            <pointLight position={[0, 5.2, 8.8]} intensity={20} distance={24} decay={2} color="#fde6b8" />

            {/* Gentle emerald/teal bounce light so every piece pops */}
            <pointLight position={[0, 1.0, -4.4]} intensity={14} distance={18} decay={2} color="#34d399" />
            <pointLight position={[-7.5, 3.4, 2.2]} intensity={10} distance={18} decay={2} color="#2dd4bf" />

            {showCafeRoom && <CafeLoungeRoom3D />}

            {controls && (
              <OrbitControls
                makeDefault
                enablePan={false}
                enableRotate={enableRotate}
                enableZoom={enableZoom}
                enableDamping={enableDamping}
                dampingFactor={dampingFactor}
                target={memoTarget}
                minPolarAngle={minPolarAngle}
                maxPolarAngle={maxPolarAngle}
                minAzimuthAngle={minAzimuthAngle}
                maxAzimuthAngle={maxAzimuthAngle}
                minDistance={minDistance}
                maxDistance={maxDistance}
              />
            )}

            <CameraRecenterHelper
              recenterKey={recenterKey}
              cameraPosition={cameraPosition}
              cameraTarget={memoTarget}
            />

            {children}
          </Canvas>
        </WebGLErrorBoundary3D>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*                               TabletopSurface                              */
/* -------------------------------------------------------------------------- */

export interface TabletopSurfaceProps {
  width?: number;
  depth?: number;
  feltColor?: string;
  feltBorderColor?: string;
  rimColor?: string;
  brassColor?: string;
  thickness?: number;
  railWidth?: number;
  railHeight?: number;
  y?: number;
  showPedestal?: boolean;
  children?: React.ReactNode;
}

/**
 * Tactile walnut-rimmed arcade game table with matte felt top aligned to `y`,
 * beveled wooden rails, brass corner caps, and a crafted pedestal skirt underneath.
 */
export function TabletopSurface({
  width = 10,
  depth = 7,
  feltColor = '#14533c',
  feltBorderColor = '#0c3828',
  rimColor = '#5c3a21',
  brassColor = '#d4af37',
  thickness = 0.42,
  railWidth = 0.5,
  railHeight = 0.2,
  y = 0,
  showPedestal = true,
  children,
}: TabletopSurfaceProps): React.ReactElement {
  const outerW = width + railWidth * 2;
  const outerD = depth + railWidth * 2;
  const railTotalH = thickness + railHeight;
  const railCenterY = y - thickness + railTotalH / 2;
  const bevelH = 0.05;
  const cornerRadius = railWidth * 0.56;
  const cornerCapY = y + railHeight + 0.015;
  const inlayMargin = 0.26;

  const corners: Array<[number, number]> = [
    [-width / 2 - railWidth / 2, -depth / 2 - railWidth / 2],
    [width / 2 + railWidth / 2, -depth / 2 - railWidth / 2],
    [-width / 2 - railWidth / 2, depth / 2 + railWidth / 2],
    [width / 2 + railWidth / 2, depth / 2 + railWidth / 2],
  ];

  const pedestalTopY = y - thickness;

  return (
    <group>
      {/* Matte felt playing surface (top sits flush at y) */}
      <mesh position={[0, y - thickness / 2, 0]} receiveShadow>
        <boxGeometry args={[width, thickness, depth]} />
        <meshStandardMaterial color={feltColor} roughness={0.86} metalness={0.04} />
      </mesh>

      {/* Subtle tailored felt border frame */}
      <mesh position={[0, y + 0.002, -depth / 2 + inlayMargin / 2]} receiveShadow>
        <boxGeometry args={[width, 0.004, inlayMargin]} />
        <meshStandardMaterial color={feltBorderColor} roughness={0.9} metalness={0.02} />
      </mesh>
      <mesh position={[0, y + 0.002, depth / 2 - inlayMargin / 2]} receiveShadow>
        <boxGeometry args={[width, 0.004, inlayMargin]} />
        <meshStandardMaterial color={feltBorderColor} roughness={0.9} metalness={0.02} />
      </mesh>
      <mesh position={[-width / 2 + inlayMargin / 2, y + 0.002, 0]} receiveShadow>
        <boxGeometry args={[inlayMargin, 0.004, Math.max(0.1, depth - inlayMargin * 2)]} />
        <meshStandardMaterial color={feltBorderColor} roughness={0.9} metalness={0.02} />
      </mesh>
      <mesh position={[width / 2 - inlayMargin / 2, y + 0.002, 0]} receiveShadow>
        <boxGeometry args={[inlayMargin, 0.004, Math.max(0.1, depth - inlayMargin * 2)]} />
        <meshStandardMaterial color={feltBorderColor} roughness={0.9} metalness={0.02} />
      </mesh>

      {/* Thin gold inlay pinstripe around inner edge */}
      <mesh position={[0, y + 0.0045, -depth / 2 + inlayMargin]} receiveShadow>
        <boxGeometry args={[Math.max(0.1, width - inlayMargin * 2), 0.004, 0.025]} />
        <meshStandardMaterial color={brassColor} metalness={0.68} roughness={0.34} />
      </mesh>
      <mesh position={[0, y + 0.0045, depth / 2 - inlayMargin]} receiveShadow>
        <boxGeometry args={[Math.max(0.1, width - inlayMargin * 2), 0.004, 0.025]} />
        <meshStandardMaterial color={brassColor} metalness={0.68} roughness={0.34} />
      </mesh>
      <mesh position={[-width / 2 + inlayMargin, y + 0.0045, 0]} receiveShadow>
        <boxGeometry args={[0.025, 0.004, Math.max(0.1, depth - inlayMargin * 2)]} />
        <meshStandardMaterial color={brassColor} metalness={0.68} roughness={0.34} />
      </mesh>
      <mesh position={[width / 2 - inlayMargin, y + 0.0045, 0]} receiveShadow>
        <boxGeometry args={[0.025, 0.004, Math.max(0.1, depth - inlayMargin * 2)]} />
        <meshStandardMaterial color={brassColor} metalness={0.68} roughness={0.34} />
      </mesh>

      {/* 4 walnut wooden rails */}
      <mesh position={[0, railCenterY, -depth / 2 - railWidth / 2]} castShadow receiveShadow>
        <boxGeometry args={[outerW - railWidth * 0.4, railTotalH, railWidth]} />
        <meshStandardMaterial color={rimColor} roughness={0.44} metalness={0.08} />
      </mesh>
      <mesh position={[0, railCenterY, depth / 2 + railWidth / 2]} castShadow receiveShadow>
        <boxGeometry args={[outerW - railWidth * 0.4, railTotalH, railWidth]} />
        <meshStandardMaterial color={rimColor} roughness={0.44} metalness={0.08} />
      </mesh>
      <mesh position={[-width / 2 - railWidth / 2, railCenterY, 0]} castShadow receiveShadow>
        <boxGeometry args={[railWidth, railTotalH, outerD - railWidth * 0.4]} />
        <meshStandardMaterial color={rimColor} roughness={0.44} metalness={0.08} />
      </mesh>
      <mesh position={[width / 2 + railWidth / 2, railCenterY, 0]} castShadow receiveShadow>
        <boxGeometry args={[railWidth, railTotalH, outerD - railWidth * 0.4]} />
        <meshStandardMaterial color={rimColor} roughness={0.44} metalness={0.08} />
      </mesh>

      {/* Raised beveled top strips on rails to catch overhead pendant light */}
      <mesh position={[0, y + railHeight + bevelH / 2, -depth / 2 - railWidth / 2]} castShadow receiveShadow>
        <boxGeometry args={[outerW - railWidth * 0.85, bevelH, railWidth * 0.72]} />
        <meshStandardMaterial color={rimColor} roughness={0.34} metalness={0.1} />
      </mesh>
      <mesh position={[0, y + railHeight + bevelH / 2, depth / 2 + railWidth / 2]} castShadow receiveShadow>
        <boxGeometry args={[outerW - railWidth * 0.85, bevelH, railWidth * 0.72]} />
        <meshStandardMaterial color={rimColor} roughness={0.34} metalness={0.1} />
      </mesh>
      <mesh position={[-width / 2 - railWidth / 2, y + railHeight + bevelH / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[railWidth * 0.72, bevelH, outerD - railWidth * 0.85]} />
        <meshStandardMaterial color={rimColor} roughness={0.34} metalness={0.1} />
      </mesh>
      <mesh position={[width / 2 + railWidth / 2, y + railHeight + bevelH / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[railWidth * 0.72, bevelH, outerD - railWidth * 0.85]} />
        <meshStandardMaterial color={rimColor} roughness={0.34} metalness={0.1} />
      </mesh>

      {/* 4 brass corner caps with decorative center domes */}
      {corners.map(([cx, cz], idx) => (
        <group key={idx} position={[cx, 0, cz]}>
          <mesh position={[0, railCenterY + 0.01, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[cornerRadius * 1.05, cornerRadius * 1.08, railTotalH + 0.04, 20]} />
            <meshStandardMaterial color={brassColor} metalness={0.75} roughness={0.28} />
          </mesh>
          <mesh position={[0, cornerCapY + 0.035, 0]} castShadow>
            <sphereGeometry args={[cornerRadius * 0.34, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshStandardMaterial color={brassColor} metalness={0.85} roughness={0.2} />
          </mesh>
        </group>
      ))}

      {/* Crafted pedestal skirt underneath the table */}
      {showPedestal && (
        <group>
          {/* Dark walnut recessed apron skirt */}
          <mesh position={[0, pedestalTopY - 0.24, 0]} receiveShadow>
            <boxGeometry args={[outerW * 0.9, 0.48, outerD * 0.9]} />
            <meshStandardMaterial color="#2b1b11" roughness={0.62} metalness={0.08} />
          </mesh>

          {/* Subtle brass trim collar under apron */}
          <mesh position={[0, pedestalTopY - 0.49, 0]}>
            <boxGeometry args={[outerW * 0.86, 0.05, outerD * 0.86]} />
            <meshStandardMaterial color={brassColor} metalness={0.7} roughness={0.32} />
          </mesh>

          {/* Tapered center pedestal column */}
          <mesh position={[0, pedestalTopY - 1.32, 0]}>
            <cylinderGeometry
              args={[
                Math.min(width, depth) * 0.28,
                Math.min(width, depth) * 0.19,
                1.65,
                24,
              ]}
            />
            <meshStandardMaterial color="#231712" roughness={0.58} metalness={0.14} />
          </mesh>

          {/* Pedestal plinth ring */}
          <mesh position={[0, pedestalTopY - 2.22, 0]}>
            <cylinderGeometry
              args={[
                Math.min(width, depth) * 0.31,
                Math.min(width, depth) * 0.35,
                0.18,
                28,
              ]}
            />
            <meshStandardMaterial color="#1a1210" roughness={0.45} metalness={0.25} />
          </mesh>

          {/* Subtle brass halo around base */}
          <mesh position={[0, pedestalTopY - 2.13, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[Math.min(width, depth) * 0.315, 0.025, 10, 48]} />
            <meshStandardMaterial color={brassColor} metalness={0.78} roughness={0.26} />
          </mesh>
        </group>
      )}

      {children}
    </group>
  );
}

/* -------------------------------------------------------------------------- */
/*                              DiegeticPlaque3D                              */
/* -------------------------------------------------------------------------- */

export interface DiegeticPlaque3DProps {
  position: [number, number, number];
  rotation?: [number, number, number];
  width?: number;
  height?: number;
  title: string;
  subtitle?: string;
  accentColor?: string;
  active?: boolean;
  statusPill?: string;
  /** Upward tilt toward the player's eyes in radians (default -0.52). */
  tiltX?: number;
}

/**
 * Physical beveled walnut-and-brass nameplate plaque resting on the table rim,
 * angled gently toward the seated player with a crisp high-DPI 512×160 canvas face.
 */
export function DiegeticPlaque3D({
  position,
  rotation = [0, 0, 0],
  width = 1.65,
  height = 0.52,
  title,
  subtitle,
  accentColor = '#34d399',
  active = false,
  statusPill,
  tiltX = -0.52,
}: DiegeticPlaque3DProps): React.ReactElement {
  const faceTex = useMemo(
    () =>
      createPlaqueTexture({
        title,
        subtitle,
        accentColor,
        active,
        statusPill,
      }),
    [title, subtitle, accentColor, active, statusPill],
  );

  const ledMatRef = useRef<THREE.MeshStandardMaterial | null>(null);

  useFrame(({ clock }) => {
    if (!active || !ledMatRef.current) return;
    const pulse = 0.5 + 0.5 * Math.sin(clock.getElapsedTime() * 3.8);
    ledMatRef.current.emissiveIntensity = 0.95 + pulse * 0.65;
  });

  const frameBorder = 0.055;
  const frameDepth = 0.075;
  const baseDepth = Math.max(0.18, height * 0.42);
  const rivetOffsetX = width / 2 - 0.032;
  const rivetOffsetY = height / 2 - 0.032;

  return (
    <group position={position} rotation={rotation}>
      {/* Grounded walnut plinth foot resting flush on local y = 0 */}
      <mesh position={[0, 0.038, 0.02]} castShadow receiveShadow>
        <boxGeometry args={[width + frameBorder * 1.6, 0.076, baseDepth]} />
        <meshStandardMaterial color="#2a1910" roughness={0.55} metalness={0.08} />
      </mesh>
      {/* Thin front brass plinth inlay strip */}
      <mesh position={[0, 0.078, baseDepth / 2 + 0.008]}>
        <boxGeometry args={[width + frameBorder * 0.8, 0.016, 0.02]} />
        <meshStandardMaterial
          color={active ? '#f0cf79' : '#c9a24b'}
          metalness={0.82}
          roughness={0.26}
        />
      </mesh>

      {/* Active glowing LED strip along front foot edge */}
      {active && (
        <mesh position={[0, 0.022, baseDepth / 2 + 0.024]}>
          <boxGeometry args={[width * 0.72, 0.026, 0.018]} />
          <meshStandardMaterial
            ref={ledMatRef}
            color={accentColor}
            emissive={accentColor}
            emissiveIntensity={1.25}
            roughness={0.25}
          />
        </mesh>
      )}

      {/* Angled beveled walnut & brass nameplate tilted toward the player's eyes */}
      <group
        position={[0, 0.075 + Math.cos(Math.abs(tiltX)) * (height * 0.46), 0.01]}
        rotation={[tiltX, 0, 0]}
      >
        {/* Walnut body */}
        <mesh castShadow receiveShadow>
          <boxGeometry args={[width + frameBorder * 2, height + frameBorder * 2, frameDepth]} />
          <meshStandardMaterial color="#3c2416" roughness={0.44} metalness={0.08} />
        </mesh>

        {/* Brushed antique brass bezel collar */}
        <mesh position={[0, 0, frameDepth * 0.14]}>
          <boxGeometry args={[width + 0.045, height + 0.045, frameDepth * 0.86]} />
          <meshStandardMaterial
            color={active ? '#e8c468' : '#b8903c'}
            metalness={0.8}
            roughness={0.28}
          />
        </mesh>

        {/* High-DPI espresso/brass plaque face */}
        <mesh position={[0, 0, frameDepth / 2 + 0.008]}>
          <planeGeometry args={[width, height]} />
          <meshStandardMaterial
            map={faceTex ?? undefined}
            color={faceTex ? '#ffffff' : '#1b120d'}
            roughness={0.58}
            metalness={0.12}
            emissive={active ? '#332410' : '#000000'}
            emissiveIntensity={active ? 0.28 : 0}
          />
        </mesh>

        {/* 4 tiny antique brass corner rivets */}
        {[
          [-rivetOffsetX, rivetOffsetY],
          [rivetOffsetX, rivetOffsetY],
          [-rivetOffsetX, -rivetOffsetY],
          [rivetOffsetX, -rivetOffsetY],
        ].map(([rx, ry], idx) => (
          <mesh
            key={idx}
            position={[rx, ry, frameDepth / 2 + 0.012]}
            rotation={[Math.PI / 2, 0, 0]}
          >
            <cylinderGeometry args={[0.014, 0.014, 0.012, 8]} />
            <meshStandardMaterial color="#e2be67" metalness={0.86} roughness={0.22} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

/* -------------------------------------------------------------------------- */
/*                              DiegeticButton3D                              */
/* -------------------------------------------------------------------------- */

export interface DiegeticButton3DProps {
  position: [number, number, number];
  rotation?: [number, number, number];
  width?: number;
  depth?: number;
  height?: number;
  label: string;
  sublabel?: string;
  variant?: 'gold' | 'emerald' | 'coral' | 'walnut' | 'teal';
  disabled?: boolean;
  active?: boolean;
  onClick?: () => void;
}

/**
 * Physical tactile 3D wooden/brass tabletop button resting on local y = 0.
 * Smoothly lifts on hover and depresses on click via `useFrame` on an inner cap ref.
 */
export function DiegeticButton3D({
  position,
  rotation = [0, 0, 0],
  width = 1.38,
  depth = 0.56,
  height = 0.14,
  label,
  sublabel,
  variant = 'gold',
  disabled = false,
  active = false,
  onClick,
}: DiegeticButton3DProps): React.ReactElement {
  const [hovered, setHovered] = useState(false);
  const [pressed, setPressed] = useState(false);
  const hoveredRef = useRef(false);
  const pressedRef = useRef(false);

  // IMPORTANT: never bind JSX `position` on the animated cap group ref
  const capRef = useRef<THREE.Group | null>(null);
  const baseH = height * 0.42;
  const capH = height * 0.62;
  const restCapY = baseH + capH * 0.44;
  const capYRef = useRef(restCapY);

  const palette = BUTTON_PALETTES[variant];
  const interactive = !disabled && Boolean(onClick);

  const capTex = useMemo(
    () => createButtonCapTexture(label, sublabel, variant, disabled, active),
    [label, sublabel, variant, disabled, active],
  );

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

  useEffect(() => {
    pressedRef.current = pressed;
  }, [pressed]);

  useEffect(() => {
    if (disabled) {
      setHovered(false);
      setPressed(false);
      hoveredRef.current = false;
      pressedRef.current = false;
    }
  }, [disabled]);

  useFrame((_, delta) => {
    if (!capRef.current) return;
    const goalY =
      !disabled && pressedRef.current
        ? restCapY - Math.min(0.045, height * 0.34)
        : !disabled && hoveredRef.current
          ? restCapY + 0.026
          : restCapY;
    const alpha = 1 - Math.exp(-20 * Math.min(delta, 0.05));
    capYRef.current += (goalY - capYRef.current) * alpha;
    capRef.current.position.y = capYRef.current;
  });

  const handlePointerOver = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    if (interactive) setHovered(true);
  };

  const handlePointerOut = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    setHovered(false);
    setPressed(false);
  };

  const handlePointerDown = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    if (interactive) setPressed(true);
  };

  const handlePointerUp = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    setPressed(false);
  };

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (interactive) onClick?.();
  };

  return (
    <group position={position} rotation={rotation}>
      {/* Grounded beveled brass/walnut socket base */}
      <mesh position={[0, baseH / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[width + 0.12, baseH, depth + 0.12]} />
        <meshStandardMaterial color="#2a1a10" roughness={0.5} metalness={0.14} />
      </mesh>
      <mesh position={[0, baseH + 0.008, 0]} receiveShadow>
        <boxGeometry args={[width + 0.06, 0.018, depth + 0.06]} />
        <meshStandardMaterial
          color={disabled ? '#574a3f' : active || hovered ? '#f0cf79' : '#c9a24b'}
          metalness={0.8}
          roughness={0.28}
          emissive={!disabled && (active || hovered) ? palette.glow : '#000000'}
          emissiveIntensity={!disabled && active ? 0.45 : !disabled && hovered ? 0.28 : 0}
        />
      </mesh>

      {/* Animated tactile button cap (position mutated strictly via capRef in useFrame) */}
      <group
        ref={capRef}
        onPointerOver={handlePointerOver}
        onPointerOut={handlePointerOut}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onClick={handleClick}
      >
        {/* Solid beveled cap body */}
        <mesh castShadow receiveShadow>
          <boxGeometry args={[width, capH, depth]} />
          <meshStandardMaterial
            color={disabled ? '#2d2520' : palette.base}
            roughness={0.42}
            metalness={variant === 'gold' ? 0.65 : 0.2}
          />
        </mesh>

        {/* Crisp labeled top plate */}
        <mesh position={[0, capH / 2 + 0.004, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[width - 0.04, depth - 0.04]} />
          <meshStandardMaterial
            map={capTex ?? undefined}
            color={capTex ? '#ffffff' : palette.top}
            roughness={disabled ? 0.78 : variant === 'gold' ? 0.34 : 0.42}
            metalness={disabled ? 0.08 : variant === 'gold' ? 0.42 : 0.14}
            emissive={!disabled && (hovered || active) ? palette.glow : '#000000'}
            emissiveIntensity={!disabled && active ? 0.22 : !disabled && hovered ? 0.14 : 0}
          />
        </mesh>
      </group>
    </group>
  );
}

/* -------------------------------------------------------------------------- */
/*                               SeatedAvatar3D                               */
/* -------------------------------------------------------------------------- */

export interface SeatedAvatar3DProps {
  position: [number, number, number];
  rotationY?: number;
  nickname: string;
  avatarConfig?: string;
  isActiveTurn?: boolean;
  isBot?: boolean;
  badge?: string;
  statusPill?: string;
  accentColor?: string;
  cardCount?: number;
  cardBackColor?: string;
  showNameplate?: boolean;
  /** Render a diegetic 3D walnut-and-brass plaque instead of floating HTML pill (default true). */
  diegetic?: boolean;
  scale?: number;
  nameplateY?: number;
}

function AvatarVisor({ style, accent }: { style: AvatarVisorStyle; accent: string }) {
  return (
    <group position={[0, 0.03, 0.34]}>
      {/* Dark glossy visor plate */}
      <mesh>
        <boxGeometry args={[0.56, 0.22, 0.12]} />
        <meshStandardMaterial color="#0f172a" roughness={0.18} metalness={0.6} />
      </mesh>

      {style === 'dots' && (
        <>
          <mesh position={[-0.13, 0, 0.068]}>
            <sphereGeometry args={[0.055, 12, 12]} />
            <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={1.6} />
          </mesh>
          <mesh position={[0.13, 0, 0.068]}>
            <sphereGeometry args={[0.055, 12, 12]} />
            <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={1.6} />
          </mesh>
        </>
      )}

      {style === 'happy' && (
        <>
          <mesh position={[-0.13, 0.01, 0.065]} rotation={[0, 0, Math.PI]}>
            <torusGeometry args={[0.06, 0.018, 8, 12, Math.PI]} />
            <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={1.7} />
          </mesh>
          <mesh position={[0.13, 0.01, 0.065]} rotation={[0, 0, Math.PI]}>
            <torusGeometry args={[0.06, 0.018, 8, 12, Math.PI]} />
            <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={1.7} />
          </mesh>
        </>
      )}

      {style === 'shades' && (
        <mesh position={[0, 0.01, 0.066]}>
          <boxGeometry args={[0.46, 0.095, 0.025]} />
          <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={1.4} roughness={0.15} />
        </mesh>
      )}

      {style === 'cyclops' && (
        <mesh position={[0, 0, 0.066]}>
          <cylinderGeometry args={[0.085, 0.085, 0.03, 18]} />
          <meshStandardMaterial
            color={accent}
            emissive={accent}
            emissiveIntensity={1.8}
            roughness={0.15}
          />
        </mesh>
      )}
    </group>
  );
}

function AvatarAccessoryMesh({ accessory, shellColor }: { accessory: AvatarAccessory; shellColor: string }) {
  if (accessory === 'none') return null;

  if (accessory === 'crown') {
    return (
      <group position={[0, 0.41, 0]}>
        <mesh castShadow>
          <cylinderGeometry args={[0.24, 0.2, 0.16, 8]} />
          <meshStandardMaterial color="#facc15" metalness={0.82} roughness={0.22} />
        </mesh>
        {[-0.14, 0, 0.14].map((x, idx) => (
          <mesh key={idx} position={[x, 0.11, 0.06]} castShadow>
            <coneGeometry args={[0.065, 0.14, 6]} />
            <meshStandardMaterial color="#fde047" metalness={0.85} roughness={0.18} />
          </mesh>
        ))}
        <mesh position={[0, 0.01, 0.21]}>
          <sphereGeometry args={[0.035, 10, 10]} />
          <meshStandardMaterial color="#f43f5e" emissive="#f43f5e" emissiveIntensity={0.8} />
        </mesh>
      </group>
    );
  }

  if (accessory === 'headphones') {
    return (
      <group position={[0, 0.08, 0]}>
        <mesh rotation={[0, 0, Math.PI / 2]}>
          <torusGeometry args={[0.42, 0.042, 10, 24, Math.PI]} />
          <meshStandardMaterial color="#1e293b" roughness={0.35} metalness={0.5} />
        </mesh>
        <mesh position={[-0.41, -0.04, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.14, 0.14, 0.12, 16]} />
          <meshStandardMaterial color="#334155" roughness={0.3} metalness={0.45} />
        </mesh>
        <mesh position={[0.41, -0.04, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.14, 0.14, 0.12, 16]} />
          <meshStandardMaterial color="#334155" roughness={0.3} metalness={0.45} />
        </mesh>
        <mesh position={[-0.475, -0.04, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.075, 0.075, 0.02, 14]} />
          <meshStandardMaterial color={shellColor} emissive={shellColor} emissiveIntensity={0.8} />
        </mesh>
        <mesh position={[0.475, -0.04, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.075, 0.075, 0.02, 14]} />
          <meshStandardMaterial color={shellColor} emissive={shellColor} emissiveIntensity={0.8} />
        </mesh>
      </group>
    );
  }

  if (accessory === 'cap') {
    return (
      <group position={[0, 0.28, 0]}>
        <mesh castShadow>
          <sphereGeometry args={[0.37, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.56]} />
          <meshStandardMaterial color="#1e293b" roughness={0.55} metalness={0.12} />
        </mesh>
        <mesh position={[0, 0.02, 0.31]} rotation={[0.12, 0, 0]} castShadow>
          <boxGeometry args={[0.44, 0.055, 0.28]} />
          <meshStandardMaterial color="#0f172a" roughness={0.5} metalness={0.15} />
        </mesh>
        <mesh position={[0, 0.36, 0]}>
          <sphereGeometry args={[0.05, 10, 10]} />
          <meshStandardMaterial color={shellColor} roughness={0.35} />
        </mesh>
      </group>
    );
  }

  // antenna
  return (
    <group position={[0, 0.39, 0]}>
      <mesh position={[0, 0.14, 0]} castShadow>
        <cylinderGeometry args={[0.028, 0.036, 0.28, 8]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.75} roughness={0.25} />
      </mesh>
      <mesh position={[0, 0.31, 0]}>
        <sphereGeometry args={[0.075, 14, 14]} />
        <meshStandardMaterial color={shellColor} emissive={shellColor} emissiveIntensity={1.5} />
      </mesh>
    </group>
  );
}

/**
 * Cute stylized 3D tabletop player bust seated at a table edge, facing local +Z.
 */
export function SeatedAvatar3D({
  position,
  rotationY = 0,
  nickname,
  avatarConfig,
  isActiveTurn = false,
  isBot = false,
  badge,
  statusPill,
  accentColor,
  cardCount,
  cardBackColor = '#1e3a8a',
  showNameplate = true,
  diegetic = true,
  scale = 1,
  nameplateY = 2.05,
}: SeatedAvatar3DProps): React.ReactElement {
  const parsed = useMemo(
    () => parseAvatarConfig(avatarConfig, accentColor ?? FALLBACK_SHELL_COLOR),
    [avatarConfig, accentColor],
  );
  const effectiveAccent = accentColor ?? parsed.shellColor;

  const cardBackTex = useMemo(
    () => (cardCount && cardCount > 0 ? createCardBackTexture(cardBackColor, '#fbbf24') : null),
    [cardCount, cardBackColor],
  );

  // Subtle deterministic phase offset so seated players don't bob in robotic unison
  const phase = useMemo(() => {
    let hash = 0;
    for (let i = 0; i < nickname.length; i++) {
      hash = (hash * 31 + nickname.charCodeAt(i)) | 0;
    }
    return (Math.abs(hash) % 100) * 0.0628;
  }, [nickname]);

  // IMPORTANT: never bind JSX `position` on the bobbing inner group ref
  const bobRef = useRef<THREE.Group | null>(null);
  const ringRef = useRef<THREE.Mesh | null>(null);
  const ringMatRef = useRef<THREE.MeshBasicMaterial | null>(null);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (bobRef.current) {
      const amp = isActiveTurn ? 0.052 : 0.028;
      const speed = isActiveTurn ? 3.2 : 1.75;
      bobRef.current.position.y = Math.sin(t * speed + phase) * amp;
      bobRef.current.rotation.z = Math.sin(t * speed * 0.5 + phase) * (isActiveTurn ? 0.032 : 0.012);
    }
    if (ringRef.current && ringMatRef.current) {
      const pulse = 0.5 + 0.5 * Math.sin(t * 4.2);
      const s = 1 + pulse * 0.08;
      ringRef.current.scale.set(s, s, 1);
      ringMatRef.current.opacity = 0.58 + pulse * 0.36;
    }
  });

  const visibleCards = cardCount && cardCount > 0 ? Math.min(12, Math.floor(cardCount)) : 0;
  const showLegacyHtml = !diegetic && showNameplate;
  const plaqueStatusPill = statusPill ?? (isBot ? 'BOT' : undefined);
  const plaqueSubtitle =
    statusPill && isBot ? (badge ? `${badge} · BOT` : 'BOT') : badge;

  return (
    <group position={position} rotation={[0, rotationY, 0]} scale={scale}>
      {/* Carved walnut parlor chair backrest framing the seated bust */}
      <group position={[0, 0, -0.58]}>
        {/* Upholstered deep burgundy seat cushion lip */}
        <mesh position={[0, 0.045, 0.24]} castShadow receiveShadow>
          <boxGeometry args={[1.12, 0.09, 0.72]} />
          <meshStandardMaterial color="#3d1d19" roughness={0.82} metalness={0.04} />
        </mesh>
        {/* Walnut seat apron frame */}
        <mesh position={[0, 0.015, 0.24]} receiveShadow>
          <boxGeometry args={[1.18, 0.06, 0.78]} />
          <meshStandardMaterial color="#2f1c11" roughness={0.48} metalness={0.08} />
        </mesh>
        {/* Left & right turned walnut rear stiles */}
        {[-0.52, 0.52].map((sx) => (
          <group key={sx} position={[sx, 0, -0.02]}>
            <mesh position={[0, 0.74, 0]} castShadow receiveShadow>
              <cylinderGeometry args={[0.052, 0.064, 1.48, 12]} />
              <meshStandardMaterial color="#3a2315" roughness={0.44} metalness={0.08} />
            </mesh>
            {/* Brass finial cap */}
            <mesh position={[0, 1.51, 0]}>
              <sphereGeometry args={[0.068, 12, 10]} />
              <meshStandardMaterial color="#c9a24b" metalness={0.82} roughness={0.26} />
            </mesh>
          </group>
        ))}
        {/* Carved curved walnut top crest rail */}
        <mesh position={[0, 1.38, -0.02]} castShadow receiveShadow>
          <boxGeometry args={[1.12, 0.16, 0.09]} />
          <meshStandardMaterial color="#422717" roughness={0.4} metalness={0.08} />
        </mesh>
        <mesh position={[0, 1.49, -0.02]} castShadow>
          <boxGeometry args={[0.68, 0.1, 0.085]} />
          <meshStandardMaterial color="#422717" roughness={0.4} metalness={0.08} />
        </mesh>
        {/* Antique brass medallion inlay on crest rail */}
        <mesh position={[0, 1.43, 0.03]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.06, 0.06, 0.02, 14]} />
          <meshStandardMaterial color="#d4af37" metalness={0.84} roughness={0.24} />
        </mesh>
        {/* Lower chair stretcher rail */}
        <mesh position={[0, 0.24, -0.02]} receiveShadow>
          <boxGeometry args={[1.04, 0.085, 0.07]} />
          <meshStandardMaterial color="#2f1c11" roughness={0.5} metalness={0.08} />
        </mesh>
        {/* Vertical walnut backrest slats */}
        {[-0.24, 0, 0.24].map((rx) => (
          <mesh key={rx} position={[rx, 0.8, -0.03]} castShadow receiveShadow>
            <boxGeometry args={[0.09, 1.06, 0.05]} />
            <meshStandardMaterial color="#352013" roughness={0.46} metalness={0.08} />
          </mesh>
        ))}
        {/* Central tufted velvet backrest cushion */}
        <mesh position={[0, 0.82, 0.02]} castShadow receiveShadow>
          <boxGeometry args={[0.72, 0.78, 0.07]} />
          <meshStandardMaterial color="#44201b" roughness={0.84} metalness={0.04} />
        </mesh>
        {/* Subtle brass tack trim across backrest cushion */}
        {[-0.3, 0.3].map((tx) => (
          <React.Fragment key={tx}>
            <mesh position={[tx, 1.14, 0.06]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.018, 0.018, 0.015, 8]} />
              <meshStandardMaterial color="#c9a24b" metalness={0.85} roughness={0.25} />
            </mesh>
            <mesh position={[tx, 0.5, 0.06]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.018, 0.018, 0.015, 8]} />
              <meshStandardMaterial color="#c9a24b" metalness={0.85} roughness={0.25} />
            </mesh>
          </React.Fragment>
        ))}
      </group>

      {/* Grounded contact base / pedestal disc */}
      <mesh position={[0, 0.035, 0]} receiveShadow castShadow>
        <cylinderGeometry args={[0.56, 0.62, 0.07, 24]} />
        <meshStandardMaterial color="#2a1d16" roughness={0.5} metalness={0.3} />
      </mesh>

      {/* Active turn glowing ring directly on the surface under the bust */}
      {isActiveTurn && (
        <mesh ref={ringRef} position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.66, 0.84, 36]} />
          <meshBasicMaterial
            ref={ringMatRef}
            color={effectiveAccent}
            transparent
            opacity={0.85}
            side={THREE.DoubleSide}
          />
        </mesh>
      )}

      {/* Animated breathing bust (position mutated exclusively via bobRef in useFrame) */}
      <group ref={bobRef}>
        {/* Torso */}
        <mesh position={[0, 0.44, 0]} castShadow receiveShadow>
          <capsuleGeometry args={[0.31, 0.34, 8, 18]} />
          <meshStandardMaterial color={parsed.shellColor} roughness={0.36} metalness={0.14} />
        </mesh>

        {/* Collar trim */}
        <mesh position={[0, 0.78, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.24, 0.042, 8, 22]} />
          <meshStandardMaterial color="#0f172a" roughness={0.4} metalness={0.4} />
        </mesh>

        {/* Subtle shoulder emblem stripe */}
        <mesh position={[0, 0.47, 0.29]}>
          <boxGeometry args={[0.24, 0.08, 0.06]} />
          <meshStandardMaterial
            color="#f8fafc"
            roughness={0.35}
            emissive={isActiveTurn ? effectiveAccent : '#000000'}
            emissiveIntensity={isActiveTurn ? 0.55 : 0}
          />
        </mesh>

        {/* Head */}
        <group position={[0, 1.14, 0]}>
          <mesh castShadow receiveShadow>
            <sphereGeometry args={[0.38, 22, 20]} />
            <meshStandardMaterial color={parsed.shellColor} roughness={0.32} metalness={0.16} />
          </mesh>

          <AvatarVisor style={parsed.visorStyle} accent={isActiveTurn ? '#fef08a' : '#7dd3fc'} />
          <AvatarAccessoryMesh accessory={parsed.accessory} shellColor={parsed.shellColor} />
        </group>
      </group>

      {/* Fanned 3D card rack held in front of avatar */}
      {visibleCards > 0 && (
        <group position={[0, 0.42, 0.78]}>
          {Array.from({ length: visibleCards }).map((_, idx) => {
            const norm = visibleCards === 1 ? 0 : idx / (visibleCards - 1) - 0.5;
            const spreadAngle = norm * Math.min(0.85, visibleCards * 0.11);
            const x = norm * Math.min(1.08, visibleCards * 0.135);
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
                <boxGeometry args={[0.28, 0.4, 0.016]} />
                <meshStandardMaterial
                  map={cardBackTex ?? undefined}
                  color={cardBackTex ? '#ffffff' : cardBackColor}
                  roughness={0.42}
                  metalness={0.08}
                />
              </mesh>
            );
          })}
        </group>
      )}

      {/* Physical diegetic 3D walnut-and-brass nameplate resting cleanly in front of the avatar */}
      {diegetic && (
        <DiegeticPlaque3D
          position={[0, 0.02, visibleCards > 0 ? 1.18 : 0.86]}
          width={1.58}
          height={0.48}
          title={nickname}
          subtitle={plaqueSubtitle}
          statusPill={plaqueStatusPill}
          accentColor={effectiveAccent}
          active={isActiveTurn}
          tiltX={-0.54}
        />
      )}

      {/* Legacy floating HTML nameplate pill (only when diegetic={false}) */}
      {showLegacyHtml && (
        <Html
          center
          distanceFactor={10.5}
          position={[0, nameplateY, 0]}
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
            {statusPill && (
              <span
                style={{
                  fontSize: 9,
                  fontWeight: 800,
                  letterSpacing: '0.06em',
                  textTransform: 'uppercase',
                  padding: '2px 7px',
                  borderRadius: 999,
                  background: 'rgba(245, 158, 11, 0.92)',
                  color: '#0b1020',
                  boxShadow: '0 2px 8px rgba(245, 158, 11, 0.45)',
                  whiteSpace: 'nowrap',
                }}
              >
                {statusPill}
              </span>
            )}

            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '4px 10px',
                borderRadius: 999,
                background: 'rgba(18, 12, 9, 0.88)',
                border: isActiveTurn
                  ? `1.5px solid ${effectiveAccent}`
                  : '1px solid rgba(226, 180, 90, 0.3)',
                boxShadow: isActiveTurn
                  ? `0 0 14px ${effectiveAccent}88, 0 4px 12px rgba(2, 6, 23, 0.65)`
                  : '0 4px 12px rgba(2, 6, 23, 0.55)',
                color: '#f8fafc',
                fontSize: 11,
                fontWeight: 700,
                lineHeight: 1.1,
                whiteSpace: 'nowrap',
                backdropFilter: 'blur(6px)',
                WebkitBackdropFilter: 'blur(6px)',
              }}
            >
              <span
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: 999,
                  background: parsed.shellColor,
                  boxShadow: isActiveTurn ? `0 0 6px ${effectiveAccent}` : 'none',
                  flexShrink: 0,
                }}
              />
              <span
                style={{
                  maxWidth: 96,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {nickname}
              </span>
              {isBot && (
                <span
                  style={{
                    fontSize: 8,
                    fontWeight: 800,
                    letterSpacing: '0.04em',
                    padding: '1px 4px',
                    borderRadius: 4,
                    background: 'rgba(201, 162, 75, 0.22)',
                    color: '#f3dfb0',
                  }}
                >
                  BOT
                </span>
              )}
              {badge && (
                <span
                  style={{
                    fontSize: 10,
                    fontWeight: 800,
                    padding: '1px 6px',
                    borderRadius: 999,
                    background: `${effectiveAccent}2b`,
                    color: effectiveAccent,
                    border: `1px solid ${effectiveAccent}66`,
                  }}
                >
                  {badge}
                </span>
              )}
            </div>
          </div>
        </Html>
      )}
    </group>
  );
}

/* -------------------------------------------------------------------------- */
/*                               FirstPersonHud                               */
/* -------------------------------------------------------------------------- */

export interface FirstPersonHudProps {
  left?: React.ReactNode;
  turnLabel?: string;
  timerText?: string;
  timerUrgent?: boolean;
  statusText?: string;
  isSpectator?: boolean;
  locale: 'id' | 'en';
  onRecenter?: () => void;
  onSwitch2D?: () => void;
  extraRight?: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}

/**
 * Ultra-thin floating espresso-brass corner HUD rendered inside a relative 3D stage wrapper.
 * Keeps 95%+ of the viewport pure uninterrupted 3D while offering minimal turn status
 * top-left and compact Recenter / 2D Classic controls top-right.
 */
export function FirstPersonHud({
  left,
  turnLabel,
  timerText,
  timerUrgent = false,
  statusText,
  isSpectator = false,
  locale,
  onRecenter,
  onSwitch2D,
  extraRight,
  className,
  style,
}: FirstPersonHudProps): React.ReactElement {
  const glassPillStyle: React.CSSProperties = {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 8,
    padding: '6px 11px',
    borderRadius: 999,
    background: 'rgba(18, 12, 9, 0.72)',
    backdropFilter: 'blur(10px)',
    WebkitBackdropFilter: 'blur(10px)',
    border: '1px solid rgba(226, 180, 90, 0.24)',
    boxShadow: '0 6px 20px rgba(0, 0, 0, 0.38), inset 0 1px 0 rgba(255, 224, 163, 0.08)',
    color: '#f7ecda',
    fontSize: 12,
    fontWeight: 700,
    lineHeight: 1.1,
    whiteSpace: 'nowrap',
    fontFamily: 'ui-sans-serif, system-ui, -apple-system, sans-serif',
  };

  const iconBtnStyle: React.CSSProperties = {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    height: 30,
    padding: '0 10px',
    borderRadius: 999,
    background: 'rgba(18, 12, 9, 0.72)',
    backdropFilter: 'blur(10px)',
    WebkitBackdropFilter: 'blur(10px)',
    border: '1px solid rgba(226, 180, 90, 0.24)',
    boxShadow: '0 6px 18px rgba(0, 0, 0, 0.36), inset 0 1px 0 rgba(255, 224, 163, 0.08)',
    color: '#f3e3c6',
    fontSize: 11,
    fontWeight: 700,
    lineHeight: 1,
    cursor: 'pointer',
    transition: 'background 150ms ease, border-color 150ms ease, color 150ms ease',
    fontFamily: 'ui-sans-serif, system-ui, -apple-system, sans-serif',
  };

  const hasStatusContent = Boolean(turnLabel || timerText || statusText || isSpectator);
  const recenterTitle = locale === 'id' ? 'Pusatkan Kamera' : 'Recenter Camera';
  const switch2DTitle = locale === 'id' ? 'Beralih ke 2D Klasik' : 'Switch to 2D Classic';
  const spectatorLabel = locale === 'id' ? 'Penonton' : 'Spectator';

  return (
    <div
      className={className}
      style={{
        position: 'absolute',
        inset: 0,
        zIndex: 20,
        pointerEvents: 'none',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: '10px 12px',
        userSelect: 'none',
        ...style,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: 10,
          width: '100%',
        }}
      >
        {/* Top-left ultra-thin status cluster */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 8,
            minWidth: 0,
            maxWidth: '72%',
          }}
        >
          {left && <div style={{ pointerEvents: 'auto', display: 'inline-flex' }}>{left}</div>}

          {hasStatusContent && (
            <div
              style={{
                ...glassPillStyle,
                border: timerUrgent
                  ? '1px solid rgba(248, 113, 113, 0.62)'
                  : glassPillStyle.border,
              }}
            >
              {turnLabel && (
                <>
                  <span
                    style={{
                      width: 7,
                      height: 7,
                      borderRadius: 999,
                      background: timerUrgent ? '#f87171' : '#e2b85b',
                      boxShadow: timerUrgent
                        ? '0 0 8px rgba(248, 113, 113, 0.85)'
                        : '0 0 8px rgba(226, 184, 91, 0.72)',
                      flexShrink: 0,
                    }}
                  />
                  <span style={{ color: '#fbf2e2' }}>{turnLabel}</span>
                </>
              )}

              {timerText && (
                <>
                  {turnLabel && (
                    <span
                      style={{
                        width: 1,
                        height: 12,
                        background: 'rgba(226, 180, 90, 0.28)',
                        flexShrink: 0,
                      }}
                    />
                  )}
                  <span
                    style={{
                      fontVariantNumeric: 'tabular-nums',
                      color: timerUrgent ? '#fca5a5' : '#f0cf79',
                      fontWeight: 800,
                    }}
                  >
                    {timerText}
                  </span>
                </>
              )}

              {statusText && (
                <>
                  {(turnLabel || timerText) && (
                    <span
                      style={{
                        width: 1,
                        height: 12,
                        background: 'rgba(226, 180, 90, 0.28)',
                        flexShrink: 0,
                      }}
                    />
                  )}
                  <span style={{ color: 'rgba(243, 224, 186, 0.86)', fontWeight: 600 }}>
                    {statusText}
                  </span>
                </>
              )}

              {isSpectator && (
                <span
                  style={{
                    fontSize: 9,
                    fontWeight: 800,
                    letterSpacing: '0.06em',
                    textTransform: 'uppercase',
                    padding: '2px 6px',
                    borderRadius: 999,
                    background: 'rgba(226, 180, 90, 0.18)',
                    border: '1px solid rgba(226, 180, 90, 0.36)',
                    color: '#f0cf79',
                  }}
                >
                  {spectatorLabel}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Top-right compact glass controls */}
        {(extraRight || onRecenter || onSwitch2D) && (
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              pointerEvents: 'auto',
              flexShrink: 0,
            }}
          >
            {extraRight}

            {onRecenter && (
              <button
                type="button"
                onClick={onRecenter}
                title={recenterTitle}
                aria-label={recenterTitle}
                style={{
                  ...iconBtnStyle,
                  width: 30,
                  padding: 0,
                }}
              >
                <RotateCcw size={13} strokeWidth={2.2} />
              </button>
            )}

            {onSwitch2D && (
              <button
                type="button"
                onClick={onSwitch2D}
                title={switch2DTitle}
                aria-label={switch2DTitle}
                style={iconBtnStyle}
              >
                <Grid3x3 size={13} strokeWidth={2.2} />
                <span>2D</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
