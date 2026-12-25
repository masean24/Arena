'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import type { BlitzPlayerView } from '@arenaverse/game-sdk';
import type { ColorClashPlayerView } from '@arenaverse/game-color-clash';
import type { LudoPlayerView } from '@arenaverse/game-ludo-classic';
import type { DrawGuessPlayerView } from '@arenaverse/game-draw-guess';
import { ReflexBlitzBoard } from './ReflexBlitzBoard';

const ColorClashStage = dynamic(
  () => import('@arenaverse/game-color-clash/client').then((m) => m.ColorClashStage),
  { ssr: false, loading: () => <div className="av-empty-box">Loading Color Clash...</div> },
);

const LudoClassicStage = dynamic(
  () => import('@arenaverse/game-ludo-classic/client').then((m) => m.LudoClassicStage),
  { ssr: false, loading: () => <div className="av-empty-box">Loading Ludo Classic...</div> },
);

const DrawGuessStage = dynamic(
  () => import('@arenaverse/game-draw-guess/client').then((m) => m.DrawGuessStage),
  { ssr: false, loading: () => <div className="av-empty-box">Loading Draw &amp; Guess...</div> },
);

export interface GameStageRendererProps {
  gameId: string;
  view: unknown;
  locale: 'id' | 'en';
  isSpectator?: boolean;
  onAction: (action: Record<string, unknown>) => void;
  onReplay?: () => void;
  onExit?: () => void;
  exitLabel?: string;
}

export function GameStageRenderer({
  gameId,
  view,
  locale,
  isSpectator = false,
  onAction,
  onReplay,
  onExit,
  exitLabel,
}: GameStageRendererProps) {
  if (!view) return null;

  if (gameId === 'warmup-blitz') {
    const blitzView = view as BlitzPlayerView;
    return (
      <ReflexBlitzBoard
        view={blitzView}
        isSpectator={isSpectator}
        onHitPad={(padIndex) =>
          onAction({ type: 'HIT_PAD', padIndex, roundNumber: blitzView.roundNumber })
        }
        onReplay={onReplay}
        onExit={onExit}
        exitLabel={exitLabel}
      />
    );
  }

  if (gameId === 'color-clash') {
    return (
      <ColorClashStage
        view={view as ColorClashPlayerView}
        locale={locale}
        isSpectator={isSpectator}
        onAction={(a) => onAction(a as unknown as Record<string, unknown>)}
        onReplay={onReplay}
        onExit={onExit}
        exitLabel={exitLabel}
      />
    );
  }

  if (gameId === 'ludo-classic') {
    return (
      <LudoClassicStage
        view={view as LudoPlayerView}
        locale={locale}
        isSpectator={isSpectator}
        onAction={(a) => onAction(a as unknown as Record<string, unknown>)}
        onReplay={onReplay}
        onExit={onExit}
        exitLabel={exitLabel}
      />
    );
  }

  if (gameId === 'draw-guess') {
    return (
      <DrawGuessStage
        view={view as DrawGuessPlayerView}
        locale={locale}
        isSpectator={isSpectator}
        onAction={(a) => onAction(a as unknown as Record<string, unknown>)}
        onReplay={onReplay}
        onExit={onExit}
        exitLabel={exitLabel}
      />
    );
  }

  return <div className="av-empty-box">Game module not loaded: {gameId}</div>;
}
