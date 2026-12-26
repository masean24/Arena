'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import type { BlitzPlayerView } from '@arenaverse/game-sdk';
import type { ColorClashPlayerView } from '@arenaverse/game-color-clash';
import type { LudoPlayerView } from '@arenaverse/game-ludo-classic';
import type { DrawGuessPlayerView } from '@arenaverse/game-draw-guess';
import type { MiniGolfPlayerView } from '@arenaverse/game-mini-golf-3d';
import type { KnockoutPlayerView } from '@arenaverse/game-knockout-arena-3d';
import type { UndercoverPlayerView } from '@arenaverse/game-undercover';
import type { ConnectFourPlayerView } from '@arenaverse/game-connect-four';
import type { TriviaPlayerView } from '@arenaverse/game-trivia-arena';
import type { CapsaBantingPlayerView } from '@arenaverse/game-capsa-banting';
import type { ChessPlayerView } from '@arenaverse/game-chess-classic';
import type { AirHockeyPlayerView } from '@arenaverse/game-air-hockey-3d';
import type { DominoGaplePlayerView } from '@arenaverse/game-domino-gaple';
import type { CongklakPlayerView } from '@arenaverse/game-congklak';
import type { KarambolPlayerView } from '@arenaverse/game-karambol-3d';
import type { WerewolfPlayerView } from '@arenaverse/game-werewolf-mini';
import type { SambungKataPlayerView } from '@arenaverse/game-sambung-kata';
import type { CodenamesPlayerView } from '@arenaverse/game-codenames';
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

const MiniGolf3DStage = dynamic(
  () => import('@arenaverse/game-mini-golf-3d/client').then((m) => m.MiniGolf3DStage),
  { ssr: false, loading: () => <div className="av-empty-box">Loading 3D Mini Golf...</div> },
);

const KnockoutArena3DStage = dynamic(
  () => import('@arenaverse/game-knockout-arena-3d/client').then((m) => m.KnockoutArena3DStage),
  { ssr: false, loading: () => <div className="av-empty-box">Loading 3D Knockout Arena...</div> },
);

const UndercoverStage = dynamic(
  () => import('@arenaverse/game-undercover/client').then((m) => m.UndercoverStage),
  { ssr: false, loading: () => <div className="av-empty-box">Loading Undercover...</div> },
);

const ConnectFourStage = dynamic(
  () => import('@arenaverse/game-connect-four/client').then((m) => m.ConnectFourStage),
  { ssr: false, loading: () => <div className="av-empty-box">Loading Connect 4...</div> },
);

const TriviaArenaStage = dynamic(
  () => import('@arenaverse/game-trivia-arena/client').then((m) => m.TriviaArenaStage),
  { ssr: false, loading: () => <div className="av-empty-box">Loading Trivia Arena...</div> },
);

const CapsaBantingStage = dynamic(
  () => import('@arenaverse/game-capsa-banting/client').then((m) => m.CapsaBantingStage),
  { ssr: false, loading: () => <div className="av-empty-box">Loading Capsa Banting...</div> },
);

const ChessClassicStage = dynamic(
  () => import('@arenaverse/game-chess-classic/client').then((m) => m.ChessClassicStage),
  { ssr: false, loading: () => <div className="av-empty-box">Loading Chess Classic...</div> },
);

const AirHockey3DStage = dynamic(
  () => import('@arenaverse/game-air-hockey-3d/client').then((m) => m.AirHockey3DStage),
  { ssr: false, loading: () => <div className="av-empty-box">Loading 3D Air Hockey...</div> },
);

const DominoGapleStage = dynamic(
  () => import('@arenaverse/game-domino-gaple/client').then((m) => m.DominoGapleStage),
  { ssr: false, loading: () => <div className="av-empty-box">Loading Domino Gaple...</div> },
);

const CongklakStage = dynamic(
  () => import('@arenaverse/game-congklak/client').then((m) => m.CongklakStage),
  { ssr: false, loading: () => <div className="av-empty-box">Loading Congklak...</div> },
);

const Karambol3DStage = dynamic(
  () => import('@arenaverse/game-karambol-3d/client').then((m) => m.Karambol3DStage),
  { ssr: false, loading: () => <div className="av-empty-box">Loading Karambol 3D...</div> },
);

const WerewolfMiniStage = dynamic(
  () => import('@arenaverse/game-werewolf-mini/client').then((m) => m.WerewolfMiniStage),
  { ssr: false, loading: () => <div className="av-empty-box">Loading Werewolf Mini...</div> },
);

const SambungKataStage = dynamic(
  () => import('@arenaverse/game-sambung-kata/client').then((m) => m.SambungKataStage),
  { ssr: false, loading: () => <div className="av-empty-box">Loading Sambung Kata...</div> },
);

const CodenamesStage = dynamic(
  () => import('@arenaverse/game-codenames/client').then((m) => m.CodenamesStage),
  { ssr: false, loading: () => <div className="av-empty-box">Loading Codenames...</div> },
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

  if (gameId === 'mini-golf-3d') {
    return (
      <MiniGolf3DStage
        view={view as MiniGolfPlayerView}
        locale={locale}
        isSpectator={isSpectator}
        onAction={(a) => onAction(a as unknown as Record<string, unknown>)}
        onReplay={onReplay}
        onExit={onExit}
        exitLabel={exitLabel}
      />
    );
  }

  if (gameId === 'knockout-arena-3d') {
    return (
      <KnockoutArena3DStage
        view={view as KnockoutPlayerView}
        locale={locale}
        isSpectator={isSpectator}
        onAction={(a) => onAction(a as unknown as Record<string, unknown>)}
        onReplay={onReplay}
        onExit={onExit}
        exitLabel={exitLabel}
      />
    );
  }

  if (gameId === 'undercover') {
    return (
      <UndercoverStage
        view={view as UndercoverPlayerView}
        locale={locale}
        isSpectator={isSpectator}
        onAction={(a) => onAction(a as unknown as Record<string, unknown>)}
        onReplay={onReplay}
        onExit={onExit}
        exitLabel={exitLabel}
      />
    );
  }

  if (gameId === 'connect-four') {
    return (
      <ConnectFourStage
        view={view as ConnectFourPlayerView}
        locale={locale}
        isSpectator={isSpectator}
        onAction={(a) => onAction(a as unknown as Record<string, unknown>)}
        onReplay={onReplay}
        onExit={onExit}
        exitLabel={exitLabel}
      />
    );
  }

  if (gameId === 'trivia-arena') {
    return (
      <TriviaArenaStage
        view={view as TriviaPlayerView}
        locale={locale}
        isSpectator={isSpectator}
        onAction={(a) => onAction(a as unknown as Record<string, unknown>)}
        onReplay={onReplay}
        onExit={onExit}
        exitLabel={exitLabel}
      />
    );
  }

  if (gameId === 'capsa-banting') {
    return (
      <CapsaBantingStage
        view={view as CapsaBantingPlayerView}
        locale={locale}
        isSpectator={isSpectator}
        onAction={(a) => onAction(a as unknown as Record<string, unknown>)}
        onReplay={onReplay}
        onExit={onExit}
        exitLabel={exitLabel}
      />
    );
  }

  if (gameId === 'chess-classic') {
    return (
      <ChessClassicStage
        view={view as ChessPlayerView}
        locale={locale}
        isSpectator={isSpectator}
        onAction={(a) => onAction(a as unknown as Record<string, unknown>)}
        onReplay={onReplay}
        onExit={onExit}
        exitLabel={exitLabel}
      />
    );
  }

  if (gameId === 'air-hockey-3d') {
    return (
      <AirHockey3DStage
        view={view as AirHockeyPlayerView}
        locale={locale}
        isSpectator={isSpectator}
        onAction={(a) => onAction(a as unknown as Record<string, unknown>)}
        onReplay={onReplay}
        onExit={onExit}
        exitLabel={exitLabel}
      />
    );
  }

  if (gameId === 'domino-gaple') {
    return (
      <DominoGapleStage
        view={view as DominoGaplePlayerView}
        locale={locale}
        isSpectator={isSpectator}
        onAction={(a) => onAction(a as unknown as Record<string, unknown>)}
        onReplay={onReplay}
        onExit={onExit}
        exitLabel={exitLabel}
      />
    );
  }

  if (gameId === 'congklak') {
    return (
      <CongklakStage
        view={view as CongklakPlayerView}
        locale={locale}
        isSpectator={isSpectator}
        onAction={(a) => onAction(a as unknown as Record<string, unknown>)}
        onReplay={onReplay}
        onExit={onExit}
        exitLabel={exitLabel}
      />
    );
  }

  if (gameId === 'karambol-3d') {
    return (
      <Karambol3DStage
        view={view as KarambolPlayerView}
        locale={locale}
        isSpectator={isSpectator}
        onAction={(a) => onAction(a as unknown as Record<string, unknown>)}
        onReplay={onReplay}
        onExit={onExit}
        exitLabel={exitLabel}
      />
    );
  }

  if (gameId === 'werewolf-mini') {
    return (
      <WerewolfMiniStage
        view={view as WerewolfPlayerView}
        locale={locale}
        isSpectator={isSpectator}
        onAction={(a) => onAction(a as unknown as Record<string, unknown>)}
        onReplay={onReplay}
        onExit={onExit}
        exitLabel={exitLabel}
      />
    );
  }

  if (gameId === 'sambung-kata') {
    return (
      <SambungKataStage
        view={view as SambungKataPlayerView}
        locale={locale}
        isSpectator={isSpectator}
        onAction={(a) => onAction(a as unknown as Record<string, unknown>)}
        onReplay={onReplay}
        onExit={onExit}
        exitLabel={exitLabel}
      />
    );
  }

  if (gameId === 'codenames') {
    return (
      <CodenamesStage
        view={view as CodenamesPlayerView}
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
