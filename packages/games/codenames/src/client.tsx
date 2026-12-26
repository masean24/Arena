'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArcadeButton, Avatar, sfx } from '@arenaverse/ui';
import {
  Clock,
  Crosshair,
  Eye,
  Flag,
  Radio,
  RotateCcw,
  Send,
  Shield,
  Skull,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import {
  type CodenamesAction,
  type CodenamesPlayerView,
  type CodenamesProjectedCard,
  type CodenamesPublicPlayer,
  type CodenamesTeam,
  type VisibleCardRole,
} from './core';
import { isSingleAlphabeticWord, normalizeCodenamesWord } from './words';

export interface CodenamesStageProps {
  view: CodenamesPlayerView;
  locale: 'id' | 'en';
  isSpectator?: boolean;
  onAction: (action: CodenamesAction) => void;
  onReplay?: () => void;
  onExit?: () => void;
  exitLabel?: string;
}

const RED_CORAL = '#FF4D6D';
const BLUE_CYAN = '#00C2FF';
const NEUTRAL_IVORY = '#D9CCB2';
const ASSASSIN_OBSIDIAN = '#0E1017';

const COUNT_OPTIONS = [1, 2, 3, 4, 5] as const;

function getTeamColor(team: CodenamesTeam): string {
  return team === 'red' ? RED_CORAL : BLUE_CYAN;
}

function getTeamName(team: CodenamesTeam, locale: 'id' | 'en'): string {
  if (locale === 'en') return team === 'red' ? 'Red' : 'Blue';
  return team === 'red' ? 'Merah' : 'Biru';
}

function getCardKeyColor(role: VisibleCardRole): string {
  switch (role) {
    case 'red':
      return RED_CORAL;
    case 'blue':
      return BLUE_CYAN;
    case 'neutral':
      return '#B7AA8F';
    case 'assassin':
      return '#11131A';
    case 'hidden':
      return 'rgba(203, 189, 162, 0.35)';
  }
}

function getRoleTagLabel(role: VisibleCardRole, locale: 'id' | 'en'): string {
  const isEn = locale === 'en';
  switch (role) {
    case 'red':
      return isEn ? 'RED' : 'MERAH';
    case 'blue':
      return isEn ? 'BLUE' : 'BIRU';
    case 'neutral':
      return isEn ? 'CIV' : 'NETRAL';
    case 'assassin':
      return 'ASSASSIN';
    case 'hidden':
      return '';
  }
}

const SCOPED_STYLES = `
@keyframes cn-card-flip {
  0% {
    transform: perspective(600px) rotateY(90deg) scale(0.94);
    opacity: 0.65;
  }
  100% {
    transform: perspective(600px) rotateY(0deg) scale(1);
    opacity: 1;
  }
}
@keyframes cn-pulse-border {
  0%, 100% { opacity: 0.72; }
  50% { opacity: 1; }
}
.cn-stage-root {
  box-sizing: border-box;
  width: 100%;
  max-width: 820px;
  margin: 0 auto;
  overflow-x: hidden;
  padding: 10px 8px 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  color: #F4F1EA;
  font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
}
.cn-stage-root *, .cn-stage-root *::before, .cn-stage-root *::after {
  box-sizing: border-box;
}
.cn-board-grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 5px;
  width: 100%;
  max-width: 100%;
}
.cn-card-btn {
  appearance: none;
  border: 0;
  margin: 0;
  padding: 4px 2px;
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  width: 100%;
  min-width: 0;
  min-height: 58px;
  border-radius: 10px;
  cursor: default;
  transition: transform 140ms ease, box-shadow 140ms ease, border-color 140ms ease;
  overflow: hidden;
  user-select: none;
  -webkit-tap-highlight-color: transparent;
}
.cn-card-btn.cn-tappable {
  cursor: pointer;
}
.cn-card-btn.cn-tappable:hover {
  transform: translateY(-2px) scale(1.02);
}
.cn-card-btn.cn-tappable:active {
  transform: translateY(0) scale(0.97);
}
.cn-card-btn.cn-revealed {
  animation: cn-card-flip 340ms cubic-bezier(0.22, 1, 0.36, 1) both;
}
.cn-card-word {
  font-weight: 800;
  letter-spacing: 0.02em;
  line-height: 1.08;
  text-align: center;
  font-size: clamp(8.5px, 2.25vw, 13px);
  max-width: 100%;
  overflow-wrap: anywhere;
  word-break: break-word;
  padding: 0 1px;
}
@media (min-width: 560px) {
  .cn-stage-root {
    padding: 14px 16px 20px;
    gap: 12px;
  }
  .cn-board-grid {
    gap: 8px;
  }
  .cn-card-btn {
    min-height: 76px;
    border-radius: 12px;
    padding: 8px 6px;
  }
  .cn-card-word {
    font-size: 13px;
    letter-spacing: 0.04em;
  }
}
`;

export function CodenamesStage({
  view,
  locale,
  isSpectator = false,
  onAction,
  onReplay,
  onExit,
  exitLabel,
}: CodenamesStageProps) {
  const isEn = locale === 'en';
  const [clueDraft, setClueDraft] = useState('');
  const [clueCount, setClueCount] = useState<number>(2);
  const [validationError, setValidationError] = useState<string | null>(null);

  const prevGuessLenRef = useRef<number>(view.guessHistory.length);
  const prevClueLenRef = useRef<number>(view.clueHistory.length);
  const prevPhaseRef = useRef<CodenamesPlayerView['phase']>(view.phase);

  const effectiveSpectator = isSpectator || !view.myPlayerId;
  const isSpymaster = !effectiveSpectator && view.myRole === 'spymaster';
  const isOperative = !effectiveSpectator && view.myRole === 'operative';
  const isMyTeamActive = !effectiveSpectator && view.myTeam === view.activeTeam;

  const canGiveClue = view.phase === 'clue' && isSpymaster && isMyTeamActive;
  const canGuess =
    view.phase === 'guess' && isOperative && isMyTeamActive && view.guessesRemaining > 0;

  const secs = Math.ceil(view.phaseRemainingMs / 1000);
  const timerUrgent = secs <= 8 && view.phase !== 'finished';

  const redPlayers = useMemo(
    () => view.players.filter((p) => p.team === 'red').sort((a, b) => a.seatIndex - b.seatIndex),
    [view.players],
  );
  const bluePlayers = useMemo(
    () => view.players.filter((p) => p.team === 'blue').sort((a, b) => a.seatIndex - b.seatIndex),
    [view.players],
  );

  // Trigger tactical SFX cues on state transitions
  useEffect(() => {
    if (view.phase === 'finished' && prevPhaseRef.current !== 'finished') {
      sfx.victory();
    }
    prevPhaseRef.current = view.phase;
  }, [view.phase]);

  useEffect(() => {
    if (view.clueHistory.length > prevClueLenRef.current) {
      sfx.capture();
    }
    prevClueLenRef.current = view.clueHistory.length;
  }, [view.clueHistory.length]);

  useEffect(() => {
    if (view.guessHistory.length > prevGuessLenRef.current) {
      const latest = view.guessHistory[view.guessHistory.length - 1];
      if (latest.role === latest.team) {
        sfx.correct();
      } else {
        sfx.wrong();
      }
    }
    prevGuessLenRef.current = view.guessHistory.length;
  }, [view.guessHistory.length]);

  useEffect(() => {
    if (view.phase !== 'clue') {
      setValidationError(null);
    }
  }, [view.phase]);

  const activeBoardWords = useMemo(
    () =>
      new Set(
        view.cards.filter((c) => !c.revealed).map((c) => normalizeCodenamesWord(c.word)),
      ),
    [view.cards],
  );

  const handleClueSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canGiveClue) return;
    const raw = clueDraft.trim();
    if (!isSingleAlphabeticWord(raw)) {
      setValidationError(
        isEn
          ? 'Use one clean alphabetic word (2–20 letters).'
          : 'Gunakan satu kata huruf saja (2–20 huruf).',
      );
      sfx.error();
      return;
    }
    if (activeBoardWords.has(normalizeCodenamesWord(raw))) {
      setValidationError(
        isEn
          ? 'Clue cannot match an unrevealed card word.'
          : 'Petunjuk tidak boleh sama dengan kata di papan.',
      );
      sfx.error();
      return;
    }

    setValidationError(null);
    sfx.click();
    onAction({ type: 'GIVE_CLUE', word: raw.toUpperCase(), count: clueCount });
    setClueDraft('');
  };

  const handleCardTap = (card: CodenamesProjectedCard) => {
    if (!canGuess || card.revealed) return;
    sfx.click();
    onAction({ type: 'GUESS_CARD', index: card.index });
  };

  const handleEndTurn = () => {
    if (!canGuess) return;
    sfx.click();
    onAction({ type: 'END_TURN' });
  };

  const activeColor = getTeamColor(view.activeTeam);

  return (
    <div className="cn-stage-root">
      <style>{SCOPED_STYLES}</style>

      {/* Top War-Room Scoreboard */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr auto 1fr',
          alignItems: 'center',
          gap: 8,
          background: 'linear-gradient(180deg, rgba(16, 22, 36, 0.96), rgba(11, 15, 25, 0.96))',
          border: '1px solid rgba(255,255,255,0.09)',
          borderRadius: 14,
          padding: '8px 10px',
          boxShadow: '0 10px 26px rgba(0,0,0,0.38)',
        }}
      >
        {/* Red Score */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            minWidth: 0,
            padding: '5px 8px',
            borderRadius: 10,
            background:
              view.activeTeam === 'red' && view.phase !== 'finished'
                ? 'rgba(255, 77, 109, 0.18)'
                : 'rgba(255, 77, 109, 0.08)',
            border:
              view.activeTeam === 'red' && view.phase !== 'finished'
                ? '1.5px solid rgba(255, 77, 109, 0.72)'
                : '1px solid rgba(255, 77, 109, 0.25)',
          }}
        >
          <div
            style={{
              width: 10,
              height: 10,
              borderRadius: 99,
              background: RED_CORAL,
              boxShadow: `0 0 10px ${RED_CORAL}`,
              flexShrink: 0,
            }}
          />
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.08em', color: '#FF9EB0' }}>
              {isEn ? 'RED' : 'MERAH'}
            </div>
            <div style={{ fontSize: 14, fontWeight: 900, color: '#FFF', lineHeight: 1.05 }}>
              {view.redRemaining} <span style={{ fontSize: 10, fontWeight: 600, opacity: 0.78 }}>{isEn ? 'left' : 'sisa'}</span>
            </div>
          </div>
        </div>

        {/* Center Turn / Timer Pill */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '4px 10px',
            borderRadius: 10,
            background: 'rgba(255,255,255,0.04)',
            border: '1px solid rgba(255,255,255,0.08)',
            minWidth: 78,
          }}
        >
          {view.phase === 'finished' ? (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                fontSize: 11,
                fontWeight: 800,
                color: '#FACC15',
              }}
            >
              <Trophy size={13} />
              {isEn ? 'OVER' : 'SELESAI'}
            </span>
          ) : (
            <>
              <span
                style={{
                  fontSize: 9,
                  fontWeight: 800,
                  letterSpacing: '0.1em',
                  color: activeColor,
                  textTransform: 'uppercase',
                }}
              >
                {view.phase === 'clue' ? (isEn ? 'CLUE' : 'KODE') : isEn ? 'GUESS' : 'TEBAK'}
              </span>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  fontSize: 14,
                  fontWeight: 900,
                  fontVariantNumeric: 'tabular-nums',
                  color: timerUrgent ? '#FF6B81' : '#F4F1EA',
                }}
              >
                <Clock size={12} />
                {secs}s
              </span>
            </>
          )}
        </div>

        {/* Blue Score */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'flex-end',
            gap: 8,
            minWidth: 0,
            padding: '5px 8px',
            borderRadius: 10,
            background:
              view.activeTeam === 'blue' && view.phase !== 'finished'
                ? 'rgba(0, 194, 255, 0.18)'
                : 'rgba(0, 194, 255, 0.08)',
            border:
              view.activeTeam === 'blue' && view.phase !== 'finished'
                ? '1.5px solid rgba(0, 194, 255, 0.72)'
                : '1px solid rgba(0, 194, 255, 0.25)',
            textAlign: 'right',
          }}
        >
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.08em', color: '#7CE3FF' }}>
              {isEn ? 'BLUE' : 'BIRU'}
            </div>
            <div style={{ fontSize: 14, fontWeight: 900, color: '#FFF', lineHeight: 1.05 }}>
              {view.blueRemaining} <span style={{ fontSize: 10, fontWeight: 600, opacity: 0.78 }}>{isEn ? 'left' : 'sisa'}</span>
            </div>
          </div>
          <div
            style={{
              width: 10,
              height: 10,
              borderRadius: 99,
              background: BLUE_CYAN,
              boxShadow: `0 0 10px ${BLUE_CYAN}`,
              flexShrink: 0,
            }}
          />
        </div>
      </div>

      {/* Role & Spectator Status Strip */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 6,
          padding: '0 2px',
        }}
      >
        {effectiveSpectator ? (
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '4px 10px',
              borderRadius: 999,
              background: 'rgba(250, 204, 21, 0.12)',
              border: '1px solid rgba(250, 204, 21, 0.35)',
              color: '#FDE047',
              fontSize: 11,
              fontWeight: 700,
              letterSpacing: '0.04em',
            }}
          >
            <Eye size={13} />
            {isEn ? 'SPECTATOR MODE — Keycard Hidden' : 'MODE PENONTON — Peta Rahasia Tersembunyi'}
          </div>
        ) : (
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '4px 10px',
              borderRadius: 999,
              background: isSpymaster ? 'rgba(250, 204, 21, 0.13)' : 'rgba(255, 255, 255, 0.06)',
              border: isSpymaster
                ? '1px solid rgba(250, 204, 21, 0.48)'
                : `1px solid ${view.myTeam ? getTeamColor(view.myTeam) + '66' : 'rgba(255,255,255,0.2)'}`,
              color: isSpymaster ? '#FDE047' : '#E2E8F0',
              fontSize: 11,
              fontWeight: 800,
              letterSpacing: '0.06em',
            }}
          >
            {isSpymaster ? <Eye size={13} /> : <Crosshair size={13} />}
            {isSpymaster
              ? isEn
                ? 'SPYMASTER VIEW'
                : 'TAMPILAN SPYMASTER'
              : isEn
                ? 'OPERATIVE'
                : 'AGEN OPERATIF'}
            {view.myTeam ? (
              <span
                style={{
                  marginLeft: 2,
                  color: getTeamColor(view.myTeam),
                  fontWeight: 900,
                }}
              >
                • {getTeamName(view.myTeam, locale).toUpperCase()}
              </span>
            ) : null}
          </div>
        )}

        <div
          style={{
            fontSize: 11,
            color: 'rgba(244,241,234,0.72)',
            fontWeight: 600,
            maxWidth: '100%',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {view.lastEvent}
        </div>
      </div>

      {/* Active Clue Banner / Finished Podium */}
      {view.phase === 'finished' && view.winnerTeam ? (
        <div
          style={{
            borderRadius: 14,
            padding: '14px 16px',
            background:
              view.winnerTeam === 'red'
                ? 'linear-gradient(135deg, rgba(255, 77, 109, 0.28), rgba(17, 24, 39, 0.94))'
                : 'linear-gradient(135deg, rgba(0, 194, 255, 0.26), rgba(17, 24, 39, 0.94))',
            border: `1.5px solid ${getTeamColor(view.winnerTeam)}99`,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 8,
            textAlign: 'center',
            boxShadow: '0 14px 32px rgba(0,0,0,0.42)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {view.winReason === 'assassin' ? (
              <Skull size={22} color="#FF4D6D" />
            ) : (
              <Trophy size={22} color="#FACC15" />
            )}
            <span style={{ fontSize: 18, fontWeight: 900, letterSpacing: '0.03em' }}>
              {isEn
                ? `${getTeamName(view.winnerTeam, locale)} Team Wins!`
                : `Tim ${getTeamName(view.winnerTeam, locale)} Menang!`}
            </span>
          </div>
          <div style={{ fontSize: 12, color: 'rgba(244,241,234,0.85)', maxWidth: 460 }}>
            {view.winReason === 'assassin'
              ? isEn
                ? 'The Assassin was triggered! Full keycard revealed below.'
                : 'Kartu Assassin tersentuh! Seluruh peta rahasia kini terbuka.'
              : isEn
                ? 'All team agents uncovered! Full keycard revealed below.'
                : 'Semua agen tim berhasil ditemukan! Seluruh peta rahasia terbuka.'}
          </div>
          {(onReplay || onExit) && (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center', marginTop: 4 }}>
              {onReplay && (
                <ArcadeButton variant="primary" size="sm" onClick={onReplay}>
                  <RotateCcw size={14} style={{ marginRight: 6 }} />
                  {isEn ? 'Play Again' : 'Main Lagi'}
                </ArcadeButton>
              )}
              {onExit && (
                <ArcadeButton variant="secondary" size="sm" onClick={onExit}>
                  {exitLabel ?? (isEn ? 'Exit' : 'Keluar')}
                </ArcadeButton>
              )}
            </div>
          )}
        </div>
      ) : (
        <div
          style={{
            borderRadius: 12,
            padding: '10px 12px',
            background:
              view.phase === 'guess' && view.activeClue
                ? `linear-gradient(90deg, ${activeColor}26, rgba(16, 22, 36, 0.94) 50%, ${activeColor}26)`
                : 'rgba(16, 22, 36, 0.9)',
            border: `1px solid ${activeColor}66`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 8,
          }}
        >
          {view.phase === 'guess' && view.activeClue ? (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                <Radio size={16} color={activeColor} style={{ flexShrink: 0 }} />
                <div style={{ fontSize: 11, fontWeight: 700, opacity: 0.78, letterSpacing: '0.06em' }}>
                  {isEn ? 'CLUE' : 'PETUNJUK'}
                </div>
                <div
                  style={{
                    fontSize: 'clamp(15px, 4vw, 20px)',
                    fontWeight: 900,
                    letterSpacing: '0.08em',
                    color: '#FFFFFF',
                    background: 'rgba(0,0,0,0.32)',
                    padding: '2px 10px',
                    borderRadius: 8,
                    border: `1px solid ${activeColor}88`,
                  }}
                >
                  {view.activeClue.word} · {view.activeClue.count}
                </div>
              </div>
              <div
                style={{
                  fontSize: 11,
                  fontWeight: 800,
                  color: '#FDE047',
                  background: 'rgba(250, 204, 21, 0.12)',
                  border: '1px solid rgba(250, 204, 21, 0.35)',
                  borderRadius: 999,
                  padding: '3px 9px',
                }}
              >
                {view.guessesRemaining}{' '}
                {isEn
                  ? view.guessesRemaining === 1
                    ? 'guess left'
                    : 'guesses left'
                  : 'tebakan tersisa'}
              </div>
            </>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, fontWeight: 700 }}>
              <Sparkles size={15} color={activeColor} />
              <span>
                {canGiveClue
                  ? isEn
                    ? 'Your turn! Give a 1-word clue and count below.'
                    : 'Giliranmu! Kirim 1 kata petunjuk & jumlah kartu.'
                  : isEn
                    ? `Waiting for ${getTeamName(view.activeTeam, locale)} Spymaster clue...`
                    : `Menunggu petunjuk Spymaster Tim ${getTeamName(view.activeTeam, locale)}...`}
              </span>
            </div>
          )}
        </div>
      )}

      {/* 5x5 War-Room Tactical Spygrid */}
      <div
        style={{
          background: 'linear-gradient(180deg, #101624 0%, #0A0F1A 100%)',
          border: '1px solid rgba(255,255,255,0.09)',
          borderRadius: 16,
          padding: 7,
          boxShadow: 'inset 0 2px 14px rgba(0,0,0,0.55), 0 12px 30px rgba(0,0,0,0.4)',
        }}
      >
        <div className="cn-board-grid">
          {view.cards.map((card) => (
            <DossierCard
              key={card.index}
              card={card}
              locale={locale}
              isSpymasterView={isSpymaster || view.phase === 'finished'}
              tappable={canGuess && !card.revealed}
              onTap={() => handleCardTap(card)}
            />
          ))}
        </div>
      </div>

      {/* Action Control Bar: Spymaster Clue Form OR Operative End Turn */}
      {canGiveClue && (
        <form
          onSubmit={handleClueSubmit}
          style={{
            background: 'rgba(16, 22, 36, 0.96)',
            border: `1.5px solid ${activeColor}66`,
            borderRadius: 14,
            padding: 10,
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
          }}
        >
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <input
              type="text"
              value={clueDraft}
              onChange={(e) => {
                setClueDraft(e.target.value);
                if (validationError) setValidationError(null);
              }}
              placeholder={isEn ? '1-word clue...' : '1 kata petunjuk...'}
              maxLength={20}
              autoComplete="off"
              style={{
                flex: '1 1 160px',
                minWidth: 0,
                padding: '9px 12px',
                borderRadius: 10,
                border: '1px solid rgba(255,255,255,0.18)',
                background: '#090D16',
                color: '#FFFFFF',
                fontSize: 14,
                fontWeight: 800,
                letterSpacing: '0.05em',
                textTransform: 'uppercase',
                outline: 'none',
              }}
            />

            <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
              {COUNT_OPTIONS.map((num) => {
                const selected = clueCount === num;
                return (
                  <button
                    key={num}
                    type="button"
                    onClick={() => {
                      sfx.click();
                      setClueCount(num);
                    }}
                    style={{
                      width: 32,
                      height: 36,
                      borderRadius: 8,
                      border: selected
                        ? `1.5px solid ${activeColor}`
                        : '1px solid rgba(255,255,255,0.16)',
                      background: selected ? `${activeColor}33` : 'rgba(255,255,255,0.05)',
                      color: selected ? '#FFFFFF' : 'rgba(244,241,234,0.75)',
                      fontSize: 13,
                      fontWeight: 900,
                      cursor: 'pointer',
                    }}
                  >
                    {num}
                  </button>
                );
              })}
            </div>

            <ArcadeButton
              type="submit"
              variant={view.activeTeam === 'red' ? 'danger' : 'cyan'}
              size="sm"
              style={{ minHeight: 36, padding: '0 14px' }}
            >
              <Send size={14} style={{ marginRight: 5 }} />
              {isEn ? 'Send Clue' : 'Kirim'}
            </ArcadeButton>
          </div>
          {validationError && (
            <div style={{ fontSize: 11, fontWeight: 700, color: '#FF8FA3' }}>{validationError}</div>
          )}
        </form>
      )}

      {canGuess && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 8,
            background: 'rgba(16, 22, 36, 0.94)',
            border: `1px solid ${activeColor}55`,
            borderRadius: 12,
            padding: '8px 12px',
          }}
        >
          <span style={{ fontSize: 12, fontWeight: 700, color: 'rgba(244,241,234,0.88)' }}>
            {isEn
              ? 'Tap a classified card on the grid to reveal it.'
              : 'Ketuk kartu rahasia di papan untuk membukanya.'}
          </span>
          <ArcadeButton variant="secondary" size="sm" onClick={handleEndTurn}>
            <Flag size={13} style={{ marginRight: 5 }} />
            {isEn ? 'End Turn' : 'Akhiri Giliran'}
          </ArcadeButton>
        </div>
      )}

      {/* Compact Team Roster Pills */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
          gap: 8,
        }}
      >
        <RosterPanel
          team="red"
          players={redPlayers}
          myPlayerId={view.myPlayerId}
          isActive={view.activeTeam === 'red' && view.phase !== 'finished'}
          locale={locale}
        />
        <RosterPanel
          team="blue"
          players={bluePlayers}
          myPlayerId={view.myPlayerId}
          isActive={view.activeTeam === 'blue' && view.phase !== 'finished'}
          locale={locale}
        />
      </div>
    </div>
  );
}

interface DossierCardProps {
  card: CodenamesProjectedCard;
  locale: 'id' | 'en';
  isSpymasterView: boolean;
  tappable: boolean;
  onTap: () => void;
}

function DossierCard({ card, locale, isSpymasterView, tappable, onTap }: DossierCardProps) {
  const isRevealed = card.revealed;
  const role = card.role;

  // Revealed state styling
  if (isRevealed) {
    const isRed = role === 'red';
    const isBlue = role === 'blue';
    const isAssassin = role === 'assassin';

    const bg = isRed
      ? 'linear-gradient(155deg, #FF4D6D 0%, #C81E45 100%)'
      : isBlue
        ? 'linear-gradient(155deg, #00C2FF 0%, #0284C7 100%)'
        : isAssassin
          ? 'linear-gradient(155deg, #1E202B 0%, #090B10 100%)'
          : `linear-gradient(155deg, #CFC0A4 0%, ${NEUTRAL_IVORY} 100%)`;

    const textColor = isRed || isBlue || isAssassin ? '#FFFFFF' : '#2C261E';
    const borderColor = isAssassin
      ? '#FF4D6D'
      : isRed
        ? '#FF9EB0'
        : isBlue
          ? '#7CE3FF'
          : '#9E8F72';

    return (
      <button
        type="button"
        disabled
        aria-label={`${card.word} - ${getRoleTagLabel(role, locale)}`}
        className="cn-card-btn cn-revealed"
        style={{
          background: bg,
          color: textColor,
          border: `1.5px solid ${borderColor}`,
          boxShadow: isAssassin
            ? '0 0 16px rgba(255, 77, 109, 0.45), inset 0 1px 0 rgba(255,255,255,0.12)'
            : 'inset 0 1px 0 rgba(255,255,255,0.22)',
        }}
      >
        {isAssassin && <Skull size={14} color="#FF4D6D" style={{ marginBottom: 2, opacity: 0.95 }} />}
        <span className="cn-card-word">{card.word}</span>
        <span
          style={{
            marginTop: 2,
            fontSize: 'clamp(7px, 1.5vw, 9px)',
            fontWeight: 800,
            letterSpacing: '0.09em',
            opacity: isAssassin ? 0.95 : 0.78,
            color: isAssassin ? '#FF758F' : undefined,
          }}
        >
          {getRoleTagLabel(role, locale)}
        </span>
      </button>
    );
  }

  // Unrevealed state: Classified warm ivory dossier card
  const hasKeyHint = isSpymasterView && role !== 'hidden';
  const keyColor = getCardKeyColor(role);
  const isKeyAssassin = hasKeyHint && role === 'assassin';

  const bg = isKeyAssassin
    ? 'linear-gradient(160deg, #1E212B 0%, #0E1017 100%)'
    : hasKeyHint && role === 'red'
      ? 'linear-gradient(160deg, #FFF1F3 0%, #FDE2E7 100%)'
      : hasKeyHint && role === 'blue'
        ? 'linear-gradient(160deg, #ECFAFF 0%, #D9F2FC 100%)'
        : 'linear-gradient(160deg, #F6F2E9 0%, #E7DFCE 100%)';

  const border = isKeyAssassin
    ? '2px solid #FF4D6D'
    : hasKeyHint
      ? `2px solid ${keyColor}`
      : '1px solid #C8BFA9';

  return (
    <button
      type="button"
      onClick={onTap}
      disabled={!tappable}
      aria-label={card.word}
      className={`cn-card-btn ${tappable ? 'cn-tappable' : ''}`}
      style={{
        background: bg,
        color: isKeyAssassin ? '#FFFFFF' : '#1A202C',
        border,
        boxShadow: tappable
          ? '0 2px 6px rgba(0,0,0,0.28), inset 0 1px 0 rgba(255,255,255,0.65)'
          : 'inset 0 1px 0 rgba(255,255,255,0.45)',
      }}
    >
      {/* Top dossier tab stripe */}
      <span
        aria-hidden
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: hasKeyHint ? 4 : 3,
          background: hasKeyHint
            ? isKeyAssassin
              ? RED_CORAL
              : keyColor
            : 'rgba(130, 118, 96, 0.28)',
        }}
      />

      {/* Spymaster corner pip */}
      {hasKeyHint && (
        <span
          aria-hidden
          style={{
            position: 'absolute',
            top: 6,
            right: 5,
            width: 8,
            height: 8,
            borderRadius: 99,
            background: isKeyAssassin ? RED_CORAL : keyColor,
            boxShadow: isKeyAssassin ? '0 0 6px #FF4D6D' : undefined,
          }}
        />
      )}

      {isKeyAssassin && (
        <Skull size={12} color="#FF4D6D" style={{ marginBottom: 1, flexShrink: 0 }} />
      )}

      <span className="cn-card-word">{card.word}</span>
    </button>
  );
}

interface RosterPanelProps {
  team: CodenamesTeam;
  players: CodenamesPublicPlayer[];
  myPlayerId: string | null;
  isActive: boolean;
  locale: 'id' | 'en';
}

function RosterPanel({ team, players, myPlayerId, isActive, locale }: RosterPanelProps) {
  const isEn = locale === 'en';
  const color = getTeamColor(team);

  return (
    <div
      style={{
        background: 'rgba(16, 22, 36, 0.9)',
        border: isActive ? `1px solid ${color}88` : '1px solid rgba(255,255,255,0.08)',
        borderRadius: 12,
        padding: '8px 9px',
        minWidth: 0,
        display: 'flex',
        flexDirection: 'column',
        gap: 6,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 5,
          fontSize: 10,
          fontWeight: 800,
          letterSpacing: '0.08em',
          color,
        }}
      >
        <Users size={11} />
        {isEn ? `${getTeamName(team, locale).toUpperCase()} SQUAD` : `TIM ${getTeamName(team, locale).toUpperCase()}`}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        {players.map((p) => {
          const isMe = p.playerId === myPlayerId;
          return (
            <div
              key={p.playerId}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                padding: '3px 6px',
                borderRadius: 8,
                background: isMe ? `${color}22` : 'rgba(255,255,255,0.03)',
                border: isMe ? `1px solid ${color}66` : '1px solid transparent',
                minWidth: 0,
              }}
            >
              <Avatar config={p.avatarConfig} size={20} />
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 700,
                  color: '#F4F1EA',
                  flex: 1,
                  minWidth: 0,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {p.nickname}
                {isMe ? (isEn ? ' (You)' : ' (Kamu)') : ''}
              </span>
              <span
                title={p.role === 'spymaster' ? 'Spymaster' : 'Operative'}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 2,
                  fontSize: 9,
                  fontWeight: 800,
                  color: p.role === 'spymaster' ? '#FDE047' : 'rgba(244,241,234,0.6)',
                  flexShrink: 0,
                }}
              >
                {p.role === 'spymaster' ? <Eye size={10} /> : <Shield size={10} />}
                {p.role === 'spymaster' ? 'SPY' : 'OP'}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
