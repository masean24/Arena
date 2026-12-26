'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArcadeButton, Avatar, sfx } from '@arenaverse/ui';
import {
  ArrowUpDown,
  CheckCircle2,
  Clock,
  Crown,
  Eye,
  Lightbulb,
  Play,
  SkipForward,
  Sparkles,
  Trophy,
  X,
  XCircle,
} from 'lucide-react';
import { FirstPersonHud, supportsWebGL, ViewModeToggle3D } from '@arenaverse/tabletop-3d';
import {
  canBeatCombo,
  classifyCombo,
  findWinningHint,
  isRedSuit,
  sortCards,
  SUIT_SYMBOLS,
  THREE_DIAMOND_ID,
  TWO_SPADE_ID,
  type ClassifiedCombo,
  type ComboKind,
  type PlayingCard,
  type SortMode,
} from './cards';
import type { CapsaBantingAction, CapsaBantingPlayerView, CapsaPublicPlayer } from './core';
import { CapsaBantingScene3D } from './scene-3d';

export interface CapsaBantingStageProps {
  view: CapsaBantingPlayerView;
  locale: 'id' | 'en';
  isSpectator?: boolean;
  onAction: (action: CapsaBantingAction) => void;
  onReplay?: () => void;
  onExit?: () => void;
  exitLabel?: string;
}

const CB_STYLES = `
@keyframes cb-amber-pulse {
  0%, 100% { box-shadow: 0 0 0 0 rgba(255, 183, 3, 0.65), 0 0 12px rgba(255, 183, 3, 0.35); }
  50% { box-shadow: 0 0 0 5px rgba(255, 183, 3, 0), 0 0 18px rgba(255, 183, 3, 0.55); }
}
@keyframes cb-3d-glow {
  0%, 100% { box-shadow: 0 8px 18px rgba(0,0,0,0.38), 0 0 0 2px #fbbf24, 0 0 14px rgba(251, 191, 36, 0.65); }
  50% { box-shadow: 0 8px 18px rgba(0,0,0,0.38), 0 0 0 3px #fde68a, 0 0 22px rgba(251, 191, 36, 0.9); }
}
@keyframes cb-card-enter {
  from { opacity: 0; transform: translateY(10px) scale(0.95); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}
.cb-shell {
  width: 100%;
  max-width: 100%;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
  overflow: hidden;
}
.cb-table-rim {
  border-radius: 26px;
  padding: 6px;
  background: linear-gradient(155deg, #4b3222 0%, #2b1b12 45%, #3d281a 100%);
  box-shadow: 0 18px 40px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(255, 224, 150, 0.25);
  border: 1px solid rgba(255, 200, 96, 0.28);
  min-width: 0;
  box-sizing: border-box;
}
.cb-felt {
  border-radius: 21px;
  background: radial-gradient(ellipse at 50% 42%, #15744f 0%, #0d4e35 55%, #07291c 100%);
  border: 1px solid rgba(255, 232, 175, 0.16);
  box-shadow: inset 0 6px 26px rgba(0, 0, 0, 0.45);
  padding: 14px 12px 16px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  position: relative;
  min-width: 0;
  box-sizing: border-box;
}
.cb-felt-inner-oval {
  border-radius: 18px;
  border: 1px dashed rgba(255, 230, 170, 0.18);
  background: rgba(4, 24, 16, 0.26);
  padding: 14px 10px;
  min-height: 158px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  min-width: 0;
}
.cb-seats {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px;
  min-width: 0;
}
.cb-seat {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 10px;
  border-radius: 14px;
  background: rgba(8, 22, 17, 0.72);
  border: 1px solid rgba(255, 255, 255, 0.12);
  min-width: 0;
  max-width: 100%;
  flex: 1 1 140px;
  box-sizing: border-box;
  transition: border-color 160ms ease, background 160ms ease, box-shadow 160ms ease;
}
.cb-seat-active {
  background: rgba(255, 183, 3, 0.16);
  border-color: #fbbf24;
  box-shadow: 0 0 18px rgba(251, 191, 36, 0.28);
}
.cb-seat-alert {
  animation: cb-amber-pulse 1.3s ease-in-out infinite;
  border-color: #f59e0b !important;
}
.cb-card {
  border-radius: 10px;
  border: 1.5px solid #d6d1c4;
  background: linear-gradient(160deg, #ffffff 0%, #f5f1e6 68%, #e9e2d2 100%);
  position: relative;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: 4px 5px;
  box-sizing: border-box;
  flex-shrink: 0;
  user-select: none;
  box-shadow: 0 5px 12px rgba(0, 0, 0, 0.36), inset 0 1px 0 rgba(255, 255, 255, 0.9);
  transition: transform 140ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 140ms ease, opacity 140ms ease;
}
.cb-card-hand {
  width: 60px;
  height: 88px;
  cursor: pointer;
}
.cb-card-hand:hover {
  transform: translateY(-6px);
}
.cb-card-table {
  width: 58px;
  height: 84px;
  animation: cb-card-enter 190ms cubic-bezier(0.22, 1, 0.36, 1);
}
.cb-card-selected {
  transform: translateY(-15px) !important;
  border-color: #f59e0b !important;
  box-shadow: 0 14px 24px rgba(0, 0, 0, 0.5), 0 0 0 2.5px #fbbf24 !important;
  z-index: 12 !important;
}
.cb-card-3d-hint {
  animation: cb-3d-glow 1.35s ease-in-out infinite;
  border-color: #f59e0b !important;
}
.cb-hand-dock {
  border-radius: 20px;
  background: linear-gradient(180deg, rgba(16, 24, 38, 0.96) 0%, rgba(10, 14, 23, 0.98) 100%);
  border: 1px solid rgba(255, 255, 255, 0.11);
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
  box-sizing: border-box;
  box-shadow: 0 12px 30px rgba(0, 0, 0, 0.45);
}
.cb-hand-scroll {
  display: flex;
  align-items: flex-end;
  overflow-x: auto;
  overflow-y: visible;
  padding: 20px 6px 8px;
  max-width: 100%;
  box-sizing: border-box;
  scrollbar-width: thin;
  scrollbar-color: rgba(255, 255, 255, 0.2) transparent;
}
.cb-toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  justify-content: space-between;
  min-width: 0;
}
.cb-toolbar-group {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
}
.cb-3d-frame {
  border-radius: 21px;
  overflow: hidden;
  border: 1px solid rgba(226, 180, 90, 0.28);
  background: #120b08;
  display: flex;
  flex-direction: column;
  min-width: 0;
  position: relative;
  box-shadow: 0 20px 50px rgba(0, 0, 0, 0.58), inset 0 1px 0 rgba(255, 224, 163, 0.14);
}
.cb-3d-viewport {
  width: 100%;
  height: clamp(460px, calc(100dvh - 156px), 760px);
  min-height: 360px;
  position: relative;
  overflow: hidden;
}
.cb-3d-podium-overlay {
  position: absolute;
  inset: 0;
  z-index: 30;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  background: rgba(10, 8, 6, 0.56);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  overflow-y: auto;
}
.cb-3d-podium-card {
  width: 100%;
  max-width: 520px;
  border-radius: 22px;
  padding: 20px 16px;
  background: linear-gradient(160deg, rgba(16, 56, 39, 0.92) 0%, rgba(16, 18, 15, 0.94) 100%);
  border: 1px solid rgba(226, 180, 90, 0.42);
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.65), inset 0 1px 0 rgba(255, 232, 175, 0.22);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
}
@media (max-width: 520px) {
  .cb-felt { padding: 11px 8px 13px; gap: 10px; }
  .cb-felt-inner-oval { min-height: 138px; padding: 11px 8px; }
  .cb-seat { flex: 1 1 120px; padding: 6px 8px; gap: 6px; }
  .cb-card-hand { width: 52px; height: 78px; padding: 3px 4px; }
  .cb-card-table { width: 48px; height: 72px; padding: 3px 4px; }
  .cb-hand-dock { padding: 10px 8px; }
  .cb-hand-scroll { padding: 18px 4px 6px; }
  .cb-3d-viewport { height: clamp(380px, 72dvh, 560px); min-height: 320px; }
}
`;

function comboKindLabel(kind: ComboKind, locale: 'id' | 'en'): string {
  if (kind === 'single') return locale === 'en' ? 'Single (1)' : 'Single (1)';
  if (kind === 'pair') return locale === 'en' ? 'Pair (2)' : 'Pair (2)';
  if (kind === 'triple') return locale === 'en' ? 'Triple (3)' : 'Triple (3)';
  return locale === 'en' ? '5-Card Poker (5)' : 'Kombinasi 5 Kartu';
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

function PlayingCardFace({
  card,
  variant = 'hand',
  selected = false,
  hintGlow = false,
  overlapPx = 0,
  zIndex = 1,
  disabled = false,
  onClick,
}: {
  card: PlayingCard;
  variant?: 'hand' | 'table';
  selected?: boolean;
  hintGlow?: boolean;
  overlapPx?: number;
  zIndex?: number;
  disabled?: boolean;
  onClick?: () => void;
}) {
  const red = isRedSuit(card.suit);
  const ink = red ? '#dc2626' : '#111827';
  const suitChar = SUIT_SYMBOLS[card.suit];
  const isFaceOrAceOrTwo = card.rank === 'A' || card.rank === 'K' || card.rank === 'Q' || card.rank === 'J' || card.rank === '2';

  const classes = [
    'cb-card',
    variant === 'hand' ? 'cb-card-hand' : 'cb-card-table',
    selected ? 'cb-card-selected' : '',
    hintGlow && !selected ? 'cb-card-3d-hint' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const style: React.CSSProperties = {
    color: ink,
    marginLeft: overlapPx ? -overlapPx : 0,
    zIndex,
    opacity: disabled && variant === 'hand' ? 0.88 : 1,
  };

  const inner = (
    <>
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'flex-start',
          lineHeight: 0.95,
          fontFamily: 'var(--av-font-display)',
          fontWeight: 800,
        }}
      >
        <span style={{ fontSize: variant === 'hand' ? '0.84rem' : '0.78rem', letterSpacing: '-0.04em' }}>
          {card.rank}
        </span>
        <span style={{ fontSize: variant === 'hand' ? '0.72rem' : '0.68rem' }}>{suitChar}</span>
      </div>

      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          pointerEvents: 'none',
          fontSize: isFaceOrAceOrTwo
            ? variant === 'hand'
              ? '1.45rem'
              : '1.3rem'
            : variant === 'hand'
              ? '1.35rem'
              : '1.2rem',
          fontWeight: 800,
          opacity: 0.92,
          fontFamily: 'var(--av-font-display)',
        }}
      >
        {suitChar}
      </div>

      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'flex-end',
          lineHeight: 0.95,
          fontFamily: 'var(--av-font-display)',
          fontWeight: 800,
          transform: 'rotate(180deg)',
          alignSelf: 'flex-end',
        }}
      >
        <span style={{ fontSize: variant === 'hand' ? '0.7rem' : '0.64rem', letterSpacing: '-0.04em' }}>
          {card.rank}
        </span>
      </div>

      {card.id === THREE_DIAMOND_ID && hintGlow && (
        <span
          style={{
            position: 'absolute',
            top: -8,
            right: -4,
            background: '#fbbf24',
            color: '#111827',
            borderRadius: 999,
            fontSize: '0.58rem',
            fontWeight: 900,
            padding: '1px 5px',
            boxShadow: '0 2px 6px rgba(0,0,0,0.45)',
          }}
        >
          START
        </span>
      )}
    </>
  );

  if (variant === 'table') {
    return (
      <div className={classes} style={style} aria-label={`${card.rank}${suitChar}`}>
        {inner}
      </div>
    );
  }

  return (
    <button
      type="button"
      className={classes}
      style={{
        ...style,
        cursor: 'pointer',
        outline: 'none',
        textAlign: 'left',
      }}
      onClick={onClick}
      aria-pressed={selected}
      aria-label={`${card.rank}${suitChar}`}
    >
      {inner}
    </button>
  );
}

function SeatBadge({
  player,
  isTurn,
  isSelf,
  turnSec,
  locale,
}: {
  player: CapsaPublicPlayer;
  isTurn: boolean;
  isSelf: boolean;
  turnSec: number;
  locale: 'id' | 'en';
}) {
  const lowCardsAlert = !isSelf && player.handCount > 0 && player.handCount <= 2;

  return (
    <div
      className={`cb-seat ${isTurn ? 'cb-seat-active' : ''} ${lowCardsAlert ? 'cb-seat-alert' : ''}`.trim()}
    >
      <Avatar config={player.avatarConfig} size={32} isBot={player.isBot} />
      <div style={{ minWidth: 0, flex: 1 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 4,
            minWidth: 0,
          }}
        >
          <span
            style={{
              fontSize: '0.8rem',
              fontWeight: 700,
              color: isTurn ? '#fde68a' : '#f3f6fc',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {player.nickname}
            {isSelf ? (locale === 'en' ? ' (You)' : ' (Kamu)') : ''}
          </span>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            marginTop: 2,
            flexWrap: 'wrap',
          }}
        >
          <span
            className="tabular"
            style={{
              fontSize: '0.7rem',
              fontWeight: 700,
              padding: '1px 6px',
              borderRadius: 999,
              background: lowCardsAlert
                ? 'rgba(251, 191, 36, 0.25)'
                : 'rgba(255, 255, 255, 0.1)',
              color: lowCardsAlert ? '#fde68a' : '#d1fae5',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 3,
            }}
          >
            🂠 {player.handCount}
          </span>

          {player.hasPassed && (
            <span
              style={{
                fontSize: '0.64rem',
                fontWeight: 800,
                letterSpacing: '0.04em',
                padding: '1px 6px',
                borderRadius: 999,
                background: 'rgba(148, 163, 184, 0.28)',
                color: '#e2e8f0',
                textTransform: 'uppercase',
              }}
            >
              PASS
            </span>
          )}

          {isTurn && (
            <span
              className="tabular"
              style={{
                fontSize: '0.68rem',
                fontWeight: 800,
                color: turnSec <= 6 ? '#fca5a5' : '#fbbf24',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 2,
              }}
            >
              <Clock size={10} />
              {turnSec}s
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

export function CapsaBantingStage({
  view,
  locale,
  isSpectator = false,
  onAction,
  onReplay,
  onExit,
  exitLabel,
}: CapsaBantingStageProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [sortMode, setSortMode] = useState<SortMode>('rank');
  const [hintNotice, setHintNotice] = useState<string | null>(null);
  const [webglSupported, setWebglSupported] = useState(true);
  const [viewMode, setViewMode] = useState<'3d' | '2d'>('3d');
  const [recenterKey, setRecenterKey] = useState(0);
  const victoryPlayedRef = useRef(false);

  useEffect(() => {
    const ok = supportsWebGL();
    setWebglSupported(ok);
    if (!ok) {
      setViewMode('2d');
    }
  }, []);

  const isMyTurn = !isSpectator && view.phase === 'playing' && view.myPlayerId === view.currentTurnPlayerId;
  const turnSec = Math.ceil(view.turnRemainingMs / 1000);
  const isEn = locale === 'en';
  const use3D = viewMode === '3d' && webglSupported;

  // Order seats so opponents sit up top while current player still appears in the roster badge (2D mode)
  const seatPlayers = useMemo(() => {
    if (!view.myPlayerId) return view.players;
    const others = view.players.filter((p) => p.playerId !== view.myPlayerId);
    const self = view.players.find((p) => p.playerId === view.myPlayerId);
    return self ? [...others, self] : view.players;
  }, [view.players, view.myPlayerId]);

  // Prune selected cards that have left the player's hand
  useEffect(() => {
    const valid = new Set(view.myHand.map((c) => c.id));
    setSelectedIds((prev) => {
      const filtered = prev.filter((id) => valid.has(id));
      return filtered.length === prev.length ? prev : filtered;
    });
  }, [view.myHand]);

  // Clear stale hint toast when turn or trick changes
  useEffect(() => {
    setHintNotice(null);
  }, [view.currentTurnPlayerId, view.currentTrick?.ownerId, view.trickCount]);

  // Play victory sound once when game finishes
  useEffect(() => {
    if (view.phase === 'finished' && !victoryPlayedRef.current) {
      victoryPlayedRef.current = true;
      sfx.victory();
    } else if (view.phase !== 'finished') {
      victoryPlayedRef.current = false;
    }
  }, [view.phase]);

  const sortedHand = useMemo(() => sortCards(view.myHand, sortMode), [view.myHand, sortMode]);
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const selectedCards = useMemo(
    () => view.myHand.filter((c) => selectedSet.has(c.id)),
    [view.myHand, selectedSet],
  );

  const evalResult = useMemo(() => {
    if (selectedCards.length === 0) {
      return {
        valid: false,
        combo: null as ClassifiedCombo | null,
        tone: 'neutral' as const,
        message: view.mustPlayThreeDiamond && isMyTurn
          ? isEn
            ? 'Opening play must include 3♦'
            : 'Langkah pembuka wajib sertakan 3♦'
          : isMyTurn
            ? isEn
              ? 'Select cards to play'
              : 'Pilih kartu untuk dimainkan'
            : isEn
              ? 'Plan your next move while waiting'
              : 'Siapkan kartumu sambil menunggu',
      };
    }

    if (view.mustPlayThreeDiamond && !selectedSet.has(THREE_DIAMOND_ID)) {
      return {
        valid: false,
        combo: null,
        tone: 'warn' as const,
        message: isEn ? 'Must include 3♦!' : 'Wajib sertakan 3♦!',
      };
    }

    const combo = classifyCombo(selectedCards);
    if (!combo) {
      return {
        valid: false,
        combo: null,
        tone: 'error' as const,
        message: isEn ? 'Invalid combo' : 'Kombinasi tidak valid',
      };
    }

    if (view.currentTrick && combo.kind !== view.currentTrick.combo.kind) {
      return {
        valid: false,
        combo,
        tone: 'warn' as const,
        message: isEn
          ? `Need ${comboKindLabel(view.currentTrick.combo.kind, locale)}`
          : `Harus ${comboKindLabel(view.currentTrick.combo.kind, locale)}`,
      };
    }

    if (!canBeatCombo(combo, view.currentTrick?.combo ?? null)) {
      return {
        valid: false,
        combo,
        tone: 'error' as const,
        message: isEn ? 'Too weak' : 'Kurang tinggi',
      };
    }

    const label = isEn ? combo.labelEn : combo.labelId;
    return {
      valid: true,
      combo,
      tone: 'valid' as const,
      message: `VALID: ${label}!`,
    };
  }, [selectedCards, selectedSet, view.mustPlayThreeDiamond, view.currentTrick, isMyTurn, isEn, locale]);

  const canPass = isMyTurn && view.currentTrick !== null && !view.mustPlayThreeDiamond;
  const canPlay = isMyTurn && evalResult.valid && evalResult.combo !== null;

  // Responsive card overlap so 13-17 cards fit neatly and stay tactile
  const handOverlap = sortedHand.length >= 15 ? 24 : sortedHand.length >= 12 ? 20 : sortedHand.length >= 9 ? 14 : 6;

  const activePlayer = view.players.find((p) => p.playerId === view.currentTurnPlayerId);
  const currentTrick = view.currentTrick;

  const turnLabel = isSpectator
    ? `${activePlayer?.nickname ?? ''}...`
    : isMyTurn
      ? isEn
        ? 'Your Turn!'
        : 'Giliranmu!'
      : isEn
        ? `${activePlayer?.nickname ?? ''}'s turn`
        : `Giliran ${activePlayer?.nickname ?? ''}`;

  const statusText =
    view.lastEvent || (isEn ? 'Capsa Banting • Big Two' : 'Capsa Banting • Big Two');

  const diegeticValidationTone: 'neutral' | 'valid' | 'warn' | 'error' = hintNotice
    ? 'error'
    : evalResult.tone;

  const diegeticValidationMessage = hintNotice
    ? isEn
      ? 'No Beat — Pass!'
      : 'Pass Saja!'
    : selectedCards.length === 0
      ? view.mustPlayThreeDiamond && isMyTurn
        ? isEn
          ? '3♦ Required'
          : 'Wajib 3♦'
        : isMyTurn
          ? isEn
            ? 'Select Cards'
            : 'Pilih Kartu'
          : isEn
            ? 'Waiting Turn'
            : 'Menunggu Giliran'
      : evalResult.message;

  const diegeticValidationSubtext = hintNotice
    ? isEn
      ? 'Tap PASS to skip'
      : 'Tekan PASS'
    : evalResult.tone === 'valid'
      ? isEn
        ? 'Tap PLAY to submit'
        : 'Tekan MAIN untuk keluar'
      : isEn
        ? `${sortedHand.length} cards in hand`
        : `${sortedHand.length} kartu di tangan`;

  const renderPodiumInner = () => {
    if (!view.outcome) return null;
    const remainingMap = (view.outcome.matchSummary?.remainingCards ?? {}) as Record<string, number>;
    return (
      <>
        <div style={{ textAlign: 'center' }}>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '4px 12px',
              borderRadius: 999,
              background: 'rgba(251, 191, 36, 0.2)',
              border: '1px solid rgba(251, 191, 36, 0.45)',
              color: '#fde68a',
              fontWeight: 800,
              fontSize: '0.78rem',
              marginBottom: 8,
            }}
          >
            <Trophy size={16} />
            <span>{isEn ? 'Match Finished!' : 'Pertandingan Selesai!'}</span>
          </div>
          <h2
            style={{
              margin: 0,
              fontFamily: 'var(--av-font-display)',
              fontSize: '1.55rem',
              color: '#ffffff',
              textShadow: '0 2px 10px rgba(0,0,0,0.45)',
            }}
          >
            {view.outcome.rankings[0]?.nickname}{' '}
            <span style={{ color: '#fbbf24' }}>{isEn ? 'Wins!' : 'Menang!'}</span>
          </h2>
        </div>

        <div className="av-podium-list" style={{ width: '100%', maxWidth: 520 }}>
          {view.outcome.rankings.map((r) => {
            const pRec = view.players.find((p) => p.playerId === r.playerId);
            const leftCount = remainingMap[r.playerId] ?? pRec?.handCount ?? 0;
            const penaltyBadge = leftCount >= 13 ? '3×' : leftCount >= 10 ? '2×' : null;
            return (
              <div
                key={r.playerId}
                className="av-podium-row"
                data-rank={r.rank}
                style={{
                  background: r.rank === 1 ? 'rgba(251, 191, 36, 0.16)' : 'rgba(8, 22, 17, 0.72)',
                  border: r.rank === 1 ? '1px solid rgba(251, 191, 36, 0.55)' : '1px solid rgba(255,255,255,0.1)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                  <span
                    className="tabular"
                    style={{
                      fontWeight: 900,
                      width: 28,
                      color: r.rank === 1 ? '#fbbf24' : '#e2e8f0',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 2,
                    }}
                  >
                    {r.rank === 1 ? <Crown size={16} /> : `#${r.rank}`}
                  </span>
                  {pRec && <Avatar config={pRec.avatarConfig} size={34} isBot={r.isBot} />}
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 700, color: '#f8fafc', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {r.nickname}
                    </div>
                    <div className="tabular" style={{ fontSize: '0.72rem', color: leftCount === 0 ? '#6ee7b7' : '#cbd5e1' }}>
                      {leftCount === 0
                        ? isEn
                          ? 'Empty hand (Winner)'
                          : 'Kartu habis (Juara)'
                        : isEn
                          ? `${leftCount} card${leftCount > 1 ? 's' : ''} left`
                          : `Sisa ${leftCount} kartu`}
                      {penaltyBadge && (
                        <span
                          style={{
                            marginLeft: 6,
                            padding: '0px 5px',
                            borderRadius: 999,
                            background: 'rgba(255, 77, 109, 0.28)',
                            color: '#fecdd3',
                            fontWeight: 800,
                            fontSize: '0.64rem',
                          }}
                        >
                          {penaltyBadge}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <span
                  className="tabular"
                  style={{ fontWeight: 800, fontFamily: 'var(--av-font-display)', color: r.rank === 1 ? '#fde68a' : '#f3f6fc' }}
                >
                  {r.score} pts
                </span>
              </div>
            );
          })}
        </div>

        <div style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap' }}>
          {onReplay && (
            <ArcadeButton variant="primary" onClick={onReplay}>
              {isEn ? 'Play Again' : 'Main Lagi'}
            </ArcadeButton>
          )}
          {onExit && (
            <ArcadeButton variant="secondary" onClick={onExit}>
              {exitLabel ?? (isEn ? 'Back' : 'Kembali')}
            </ArcadeButton>
          )}
        </div>
      </>
    );
  };

  // Podium view when match finishes
  if (view.phase === 'finished' && view.outcome) {
    if (use3D) {
      return (
        <div className="cb-shell">
          <style>{CB_STYLES}</style>
          <div className="cb-3d-frame">
            <div className="cb-3d-viewport">
              <CapsaBantingScene3D
                view={view}
                locale={locale}
                isSpectator={isSpectator}
                recenterKey={recenterKey}
                onWebGLContextLost={() => {
                  setWebglSupported(false);
                  setViewMode('2d');
                }}
              />
              <FirstPersonHud
                turnLabel={isEn ? 'Match Finished' : 'Pertandingan Selesai'}
                statusText={view.outcome.rankings[0]?.nickname ? `${view.outcome.rankings[0].nickname} ${isEn ? 'Wins!' : 'Menang!'}` : undefined}
                isSpectator={isSpectator}
                locale={locale}
                onRecenter={() => setRecenterKey((k) => k + 1)}
                onSwitch2D={() => setViewMode('2d')}
              />
              <div className="cb-3d-podium-overlay">
                <div className="cb-3d-podium-card">{renderPodiumInner()}</div>
              </div>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="cb-shell">
        <style>{CB_STYLES}</style>
        <div className="cb-table-rim">
          <div className="cb-felt" style={{ alignItems: 'center', gap: 16, padding: '20px 14px' }}>
            {renderPodiumInner()}
          </div>
        </div>
      </div>
    );
  }

  const toggleCard = (cardId: string) => {
    sfx.click();
    setHintNotice(null);
    setSelectedIds((prev) =>
      prev.includes(cardId) ? prev.filter((id) => id !== cardId) : [...prev, cardId],
    );
  };

  const handlePlay = () => {
    if (!canPlay || !evalResult.combo) {
      sfx.error();
      return;
    }
    const combo = evalResult.combo;
    const isBomb = combo.fiveRank === 'four-of-a-kind' || combo.fiveRank === 'straight-flush';
    const hasTwoSpade = combo.cards.some((c) => c.id === TWO_SPADE_ID);
    if (isBomb || hasTwoSpade) sfx.capture();
    else if (combo.kind === 'five') sfx.hit(true);
    else sfx.hit(false);

    onAction({ type: 'PLAY_CARDS', cardIds: combo.cards.map((c) => c.id) });
    setSelectedIds([]);
    setHintNotice(null);
  };

  const handlePass = () => {
    if (!canPass) {
      sfx.error();
      return;
    }
    sfx.click();
    onAction({ type: 'PASS' });
    setSelectedIds([]);
    setHintNotice(null);
  };

  const handleHint = () => {
    const hint = findWinningHint(
      view.myHand,
      view.currentTrick?.combo ?? null,
      view.mustPlayThreeDiamond,
    );
    if (!hint) {
      sfx.error();
      setSelectedIds([]);
      setHintNotice(
        isEn ? 'No beating combo — Pass!' : 'Tidak ada kombinasi lebih tinggi — Pass!',
      );
      return;
    }
    sfx.click();
    setSelectedIds(hint.cards.map((c) => c.id));
    setHintNotice(null);
  };

  const handleSortToggle = () => {
    sfx.click();
    setSortMode((prev) => (prev === 'rank' ? 'suit' : 'rank'));
  };

  const handleClear = () => {
    sfx.click();
    setSelectedIds([]);
    setHintNotice(null);
  };

  // Default 100% Pure First-Person 3D Café Tabletop viewport (NO 2D card docks, bars, or footers!)
  if (use3D) {
    return (
      <div className="cb-shell">
        <style>{CB_STYLES}</style>
        <div className="cb-3d-frame">
          <div className="cb-3d-viewport">
            <CapsaBantingScene3D
              view={view}
              locale={locale}
              isSpectator={isSpectator}
              recenterKey={recenterKey}
              sortedHand={sortedHand}
              selectedIds={selectedIds}
              sortMode={sortMode}
              canPlay={canPlay}
              canPass={canPass}
              isMyTurn={isMyTurn}
              validationMessage={diegeticValidationMessage}
              validationSubtext={diegeticValidationSubtext}
              validationTone={diegeticValidationTone}
              onToggleCard={toggleCard}
              onPlay={handlePlay}
              onPass={handlePass}
              onHint={handleHint}
              onSortToggle={handleSortToggle}
              onClear={handleClear}
              onWebGLContextLost={() => {
                setWebglSupported(false);
                setViewMode('2d');
              }}
            />

            <FirstPersonHud
              turnLabel={turnLabel}
              timerText={`${turnSec}s`}
              timerUrgent={turnSec <= 6}
              statusText={statusText}
              isSpectator={isSpectator}
              locale={locale}
              onRecenter={() => setRecenterKey((k) => k + 1)}
              onSwitch2D={() => setViewMode('2d')}
            />
          </div>
        </div>
      </div>
    );
  }

  const tableOverlap = currentTrick && currentTrick.combo.cards.length >= 5 ? 16 : 6;

  return (
    <div className="cb-shell">
      <style>{CB_STYLES}</style>

      {isSpectator && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            padding: '7px 12px',
            borderRadius: 12,
            background: 'rgba(0, 194, 255, 0.14)',
            border: '1px solid rgba(0, 194, 255, 0.4)',
            color: '#bae6fd',
            fontSize: '0.8rem',
            fontWeight: 700,
          }}
        >
          <Eye size={15} />
          <span>{isEn ? 'Spectating Capsa Banting match' : 'Menonton pertandingan Capsa Banting'}</span>
        </div>
      )}

      {/* 2D Fallback Emerald Felt Table */}
      <div className="cb-table-rim">
        <div className="cb-felt">
          {/* 2D Header with View Mode Toggle */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center' }}>
            <ViewModeToggle3D
              mode={viewMode}
              onChange={setViewMode}
              locale={locale}
              disabled3d={!webglSupported}
            />
          </div>

          {/* Top seat roster */}
          <div className="cb-seats">
            {seatPlayers.map((player) => (
              <SeatBadge
                key={player.playerId}
                player={player}
                isTurn={player.playerId === view.currentTurnPlayerId}
                isSelf={player.playerId === view.myPlayerId}
                turnSec={turnSec}
                locale={locale}
              />
            ))}
          </div>

          {/* Center trick area */}
          <div className="cb-felt-inner-oval">
            {/* Turn pill + timer */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
              <span
                style={{
                  padding: '4px 12px',
                  borderRadius: 999,
                  fontSize: '0.75rem',
                  fontWeight: 800,
                  letterSpacing: '0.02em',
                  background: isMyTurn ? '#fbbf24' : 'rgba(8, 22, 17, 0.72)',
                  color: isMyTurn ? '#111827' : '#e2e8f0',
                  border: isMyTurn ? '1px solid #fde68a' : '1px solid rgba(255,255,255,0.16)',
                }}
              >
                {isSpectator
                  ? `${activePlayer?.nickname ?? ''}...`
                  : isMyTurn
                    ? isEn
                      ? 'Your Turn!'
                      : 'Giliranmu!'
                    : isEn
                      ? `${activePlayer?.nickname ?? ''}'s turn`
                      : `Giliran ${activePlayer?.nickname ?? ''}`}
              </span>

              <span
                className="tabular"
                style={{
                  padding: '4px 9px',
                  borderRadius: 999,
                  fontSize: '0.72rem',
                  fontWeight: 800,
                  background: turnSec <= 6 ? 'rgba(255, 77, 109, 0.3)' : 'rgba(8, 22, 17, 0.65)',
                  color: turnSec <= 6 ? '#fecdd3' : '#d1fae5',
                  border: '1px solid rgba(255,255,255,0.14)',
                }}
              >
                {turnSec}s
              </span>
            </div>

            {/* Active trick cards or free lead state */}
            {currentTrick ? (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    padding: '3px 11px',
                    borderRadius: 999,
                    fontSize: '0.73rem',
                    fontWeight: 800,
                    textTransform: 'uppercase',
                    letterSpacing: '0.04em',
                    background:
                      currentTrick.combo.fiveRank === 'four-of-a-kind' ||
                      currentTrick.combo.fiveRank === 'straight-flush'
                        ? 'rgba(255, 77, 109, 0.28)'
                        : currentTrick.combo.kind === 'five'
                          ? 'rgba(251, 191, 36, 0.25)'
                          : 'rgba(255, 255, 255, 0.14)',
                    color: '#fef3c7',
                    border: '1px solid rgba(255, 224, 150, 0.32)',
                  }}
                >
                  <Sparkles size={12} />
                  {comboDisplayBadge(currentTrick.combo)}
                </span>

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: '4px 0',
                  }}
                >
                  {currentTrick.combo.cards.map((card, idx) => (
                    <PlayingCardFace
                      key={card.id}
                      card={card}
                      variant="table"
                      overlapPx={idx === 0 ? 0 : tableOverlap}
                      zIndex={idx + 1}
                    />
                  ))}
                </div>

                <div style={{ fontSize: '0.75rem', color: '#a7f3d0', fontWeight: 600 }}>
                  {isEn ? `Played by ${currentTrick.ownerNickname}` : `Dimainkan ${currentTrick.ownerNickname}`}
                </div>
              </div>
            ) : (
              <div style={{ textAlign: 'center', padding: '12px 6px' }}>
                <div
                  style={{
                    fontFamily: 'var(--av-font-display)',
                    fontSize: '1.05rem',
                    fontWeight: 800,
                    color: view.mustPlayThreeDiamond ? '#fde68a' : '#d1fae5',
                  }}
                >
                  {view.mustPlayThreeDiamond
                    ? isEn
                      ? 'Opening Lead: 3♦ Required'
                      : 'Pembuka: Wajib 3♦'
                    : isEn
                      ? 'Free Lead — Play Any Combo!'
                      : 'Jalan Bebas — Bebas Kombinasi!'}
                </div>
                <div style={{ fontSize: '0.76rem', color: 'rgba(209, 250, 229, 0.78)', marginTop: 4 }}>
                  {isEn
                    ? 'Single • Pair • Triple • Straight • Flush • Full House • Quads • Straight Flush'
                    : 'Single • Pair • Triple • Straight • Flush • Full House • Quads • Straight Flush'}
                </div>
              </div>
            )}

            {/* Latest event ticker */}
            <div
              style={{
                fontSize: '0.76rem',
                color: 'rgba(255, 255, 255, 0.85)',
                textAlign: 'center',
                minHeight: 18,
              }}
            >
              {view.lastEvent}
            </div>
          </div>
        </div>
      </div>

      {/* Player Hand Dock */}
      {!isSpectator && (
        <div className="cb-hand-dock">
          {/* Hand header + Live Combo Preview Badge */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 8,
            }}
          >
            <span
              className="tabular"
              style={{
                fontSize: '0.76rem',
                fontWeight: 800,
                textTransform: 'uppercase',
                letterSpacing: '0.04em',
                color: 'var(--av-text-muted)',
              }}
            >
              {isEn ? `Your Hand (${sortedHand.length})` : `Kartumu (${sortedHand.length})`}
            </span>

            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                padding: '3px 10px',
                borderRadius: 999,
                fontSize: '0.74rem',
                fontWeight: 800,
                background: hintNotice
                  ? 'rgba(255, 77, 109, 0.22)'
                  : evalResult.tone === 'valid'
                    ? 'rgba(16, 217, 160, 0.22)'
                    : evalResult.tone === 'error'
                      ? 'rgba(255, 77, 109, 0.22)'
                      : evalResult.tone === 'warn'
                        ? 'rgba(251, 191, 36, 0.22)'
                        : 'rgba(255, 255, 255, 0.08)',
                color: hintNotice
                  ? '#fecdd3'
                  : evalResult.tone === 'valid'
                    ? '#6ee7b7'
                    : evalResult.tone === 'error'
                      ? '#fecdd3'
                      : evalResult.tone === 'warn'
                        ? '#fde68a'
                        : '#cbd5e1',
                border:
                  hintNotice || evalResult.tone === 'error'
                    ? '1px solid rgba(255, 77, 109, 0.45)'
                    : evalResult.tone === 'valid'
                      ? '1px solid rgba(16, 217, 160, 0.45)'
                      : evalResult.tone === 'warn'
                        ? '1px solid rgba(251, 191, 36, 0.45)'
                        : '1px solid rgba(255, 255, 255, 0.1)',
              }}
            >
              {hintNotice ? (
                <>
                  <XCircle size={13} />
                  {hintNotice}
                </>
              ) : evalResult.tone === 'valid' ? (
                <>
                  <CheckCircle2 size={13} />
                  {evalResult.message}
                </>
              ) : evalResult.tone === 'error' ? (
                <>
                  <XCircle size={13} />
                  {evalResult.message}
                </>
              ) : (
                evalResult.message
              )}
            </span>
          </div>

          {/* Card tray */}
          <div className="cb-hand-scroll">
            {sortedHand.map((card, idx) => (
              <PlayingCardFace
                key={card.id}
                card={card}
                variant="hand"
                selected={selectedSet.has(card.id)}
                hintGlow={isMyTurn && view.mustPlayThreeDiamond && card.id === THREE_DIAMOND_ID}
                overlapPx={idx === 0 ? 0 : handOverlap}
                zIndex={selectedSet.has(card.id) ? 30 + idx : idx + 1}
                disabled={!isMyTurn}
                onClick={() => toggleCard(card.id)}
              />
            ))}
          </div>

          {/* Controls */}
          <div className="cb-toolbar">
            <div className="cb-toolbar-group">
              <ArcadeButton variant="secondary" size="sm" silent onClick={handleSortToggle}>
                <ArrowUpDown size={13} />
                {sortMode === 'rank'
                  ? isEn
                    ? 'By Rank'
                    : 'Urut Angka'
                  : isEn
                    ? 'By Suit'
                    : 'Urut Kembang'}
              </ArcadeButton>

              <ArcadeButton
                variant="cyan"
                size="sm"
                silent
                disabled={!isMyTurn}
                onClick={handleHint}
              >
                <Lightbulb size={13} />
                {isEn ? 'Hint' : 'Saran'}
              </ArcadeButton>

              <ArcadeButton
                variant="ghost"
                size="sm"
                disabled={selectedIds.length === 0}
                onClick={() => {
                  setSelectedIds([]);
                  setHintNotice(null);
                }}
              >
                <X size={13} />
                {isEn ? 'Clear' : 'Bersih'}
              </ArcadeButton>
            </div>

            <div className="cb-toolbar-group">
              <ArcadeButton
                variant="secondary"
                size="sm"
                silent
                disabled={!canPass}
                onClick={handlePass}
              >
                <SkipForward size={13} />
                {isEn ? 'Pass' : 'Pass'}
              </ArcadeButton>

              <ArcadeButton
                variant="emerald"
                size="sm"
                silent
                disabled={!canPlay}
                onClick={handlePlay}
              >
                <Play size={13} />
                {isEn ? 'Play' : 'Mainkan'}
                {selectedCards.length > 0 ? ` (${selectedCards.length})` : ''}
              </ArcadeButton>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
