'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Html, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { Box, Grid3x3 } from 'lucide-react';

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
 * Sleek Vanilla CSS pill toggle switching between 3D Table and 2D Classic views.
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
    background: 'linear-gradient(135deg, #0ea5e9 0%, #2563eb 100%)',
    color: '#ffffff',
    boxShadow: '0 2px 10px rgba(14, 165, 233, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.3)',
  };

  const inactiveStyle: React.CSSProperties = {
    background: 'transparent',
    color: 'rgba(226, 232, 240, 0.78)',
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
        background: 'rgba(11, 16, 32, 0.82)',
        border: '1px solid rgba(148, 163, 184, 0.25)',
        boxShadow: '0 8px 24px rgba(2, 6, 23, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.08)',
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
/*                               TabletopCanvas                               */
/* -------------------------------------------------------------------------- */

export interface TabletopCanvasProps {
  children: React.ReactNode;
  fallback?: React.ReactNode;
  cameraPosition?: [number, number, number];
  cameraFov?: number;
  target?: [number, number, number];
  backgroundColor?: string;
  fogNear?: number;
  fogFar?: number;
  minPolarAngle?: number;
  maxPolarAngle?: number;
  minDistance?: number;
  maxDistance?: number;
  enableRotate?: boolean;
  enableZoom?: boolean;
  enableDamping?: boolean;
  dampingFactor?: number;
  controls?: boolean;
  height?: number | string;
  minHeight?: number | string;
  className?: string;
  style?: React.CSSProperties;
  onPointerMissed?: (event: MouseEvent) => void;
  onWebGLContextLost?: () => void;
}

/**
 * Shared arcade-lounge R3F canvas wrapper with warm overhead lighting, dual rim lights,
 * error boundary, SSR-safe WebGL detection, and grounded OrbitControls.
 */
export function TabletopCanvas({
  children,
  fallback = null,
  cameraPosition = [0, 9.5, 11.5],
  cameraFov = 40,
  target = [0, 0, 0],
  backgroundColor = '#0b1020',
  fogNear = 18,
  fogFar = 44,
  minPolarAngle = 0.22,
  maxPolarAngle = Math.PI * 0.44,
  minDistance = 5,
  maxDistance = 24,
  enableRotate = true,
  enableZoom = true,
  enableDamping = true,
  dampingFactor = 0.08,
  controls = true,
  height = '100%',
  minHeight = 360,
  className,
  style,
  onPointerMissed,
  onWebGLContextLost,
}: TabletopCanvasProps): React.ReactElement {
  const [webglState, setWebglState] = useState<'checking' | 'ready' | 'unavailable'>('checking');
  const cleanupRef = useRef<(() => void) | null>(null);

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
              fov: cameraFov,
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

            {/* Soft lounge base lighting */}
            <ambientLight intensity={0.55} color="#eef2ff" />
            <hemisphereLight args={['#dbeafe', '#1e1b2e', 0.35]} />

            {/* Warm overhead pendant key light */}
            <directionalLight
              position={[4, 11, 6]}
              intensity={1.35}
              color="#fff4df"
              castShadow
              shadow-mapSize={[2048, 2048]}
              shadow-bias={-0.0004}
              shadow-normalBias={0.025}
              shadow-camera-near={1}
              shadow-camera-far={32}
              shadow-camera-left={-12}
              shadow-camera-right={12}
              shadow-camera-top={12}
              shadow-camera-bottom={-12}
            />

            {/* Soft cyan & amber rim lights so walnut wood & glossy pieces pop */}
            <pointLight position={[-9, 6, -7]} intensity={48} distance={28} decay={2} color="#38bdf8" />
            <pointLight position={[9, 5, -6]} intensity={42} distance={28} decay={2} color="#fbbf24" />
            <pointLight position={[0, 5.5, 10]} intensity={18} distance={26} decay={2} color="#fde68a" />

            {controls && (
              <OrbitControls
                makeDefault
                enablePan={false}
                enableRotate={enableRotate}
                enableZoom={enableZoom}
                enableDamping={enableDamping}
                dampingFactor={dampingFactor}
                target={target}
                minPolarAngle={minPolarAngle}
                maxPolarAngle={maxPolarAngle}
                minDistance={minDistance}
                maxDistance={maxDistance}
              />
            )}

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

  return (
    <group position={position} rotation={[0, rotationY, 0]} scale={scale}>
      {/* Grounded contact base / pedestal disc */}
      <mesh position={[0, 0.035, 0]} receiveShadow castShadow>
        <cylinderGeometry args={[0.56, 0.62, 0.07, 24]} />
        <meshStandardMaterial color="#1e293b" roughness={0.5} metalness={0.35} />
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

      {/* Compact floating nameplate pill */}
      {showNameplate && (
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
                background: 'rgba(11, 16, 32, 0.88)',
                border: isActiveTurn
                  ? `1.5px solid ${effectiveAccent}`
                  : '1px solid rgba(148, 163, 184, 0.32)',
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
                    background: 'rgba(148, 163, 184, 0.22)',
                    color: '#cbd5e1',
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
