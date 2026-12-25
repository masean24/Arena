'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArcadeButton, Avatar, sfx } from '@arenaverse/ui';
import {
  Check,
  Clock,
  Eye,
  EyeOff,
  HelpCircle,
  MessageSquare,
  Send,
  Shield,
  Sparkles,
  Trophy,
  UserX,
  Users,
  Vote,
} from 'lucide-react';
import {
  MAX_CLUE_LENGTH,
  MAX_GUESS_LENGTH,
  type ClueEntry,
  type UndercoverAction,
  type UndercoverPlayerView,
  type UndercoverRole,
} from './core';

export interface UndercoverStageProps {
  view: UndercoverPlayerView;
  locale: 'id' | 'en';
  isSpectator?: boolean;
  onAction: (action: UndercoverAction) => void;
  onReplay?: () => void;
  onExit?: () => void;
  exitLabel?: string;
}

function getRoleMeta(
  role: UndercoverRole,
  locale: 'id' | 'en',
): { label: string; bg: string; color: string; border: string } {
  const isEn = locale === 'en';
  if (role === 'undercover') {
    return {
      label: 'Undercover',
      bg: 'rgba(255, 77, 109, 0.16)',
      color: '#FF758F',
      border: 'rgba(255, 77, 109, 0.42)',
    };
  }
  if (role === 'mr_white') {
    return {
      label: 'Mr. White',
      bg: 'rgba(255, 159, 28, 0.16)',
      color: '#FFB84D',
      border: 'rgba(255, 159, 28, 0.45)',
    };
  }
  return {
    label: isEn ? 'Civilian' : 'Warga',
    bg: 'rgba(16, 217, 160, 0.15)',
    color: '#2CE6B2',
    border: 'rgba(16, 217, 160, 0.4)',
  };
}

function getPhaseLabel(phase: UndercoverPlayerView['phase'], locale: 'id' | 'en'): string {
  const isEn = locale === 'en';
  switch (phase) {
    case 'clue':
      return isEn ? 'Clue Phase' : 'Beri Petunjuk';
    case 'voting':
      return isEn ? 'Vote Suspect' : 'Voting Tersangka';
    case 'mr_white_guess':
      return isEn ? 'Mr. White Guess' : 'Tebakan Mr. White';
    case 'round_reveal':
      return isEn ? 'Round Result' : 'Hasil Ronde';
    case 'finished':
      return isEn ? 'Finished' : 'Selesai';
  }
}

export function UndercoverStage({
  view,
  locale,
  isSpectator = false,
  onAction,
  onReplay,
  onExit,
  exitLabel,
}: UndercoverStageProps) {
  const isEn = locale === 'en';
  const [wordRevealed, setWordRevealed] = useState(false);
  const [clueDraft, setClueDraft] = useState('');
  const [guessDraft, setGuessDraft] = useState('');

  const prevPhaseRef = useRef<UndercoverPlayerView['phase']>(view.phase);
  const victoryPlayedRef = useRef(false);

  const me = useMemo(
    () => (view.myPlayerId ? view.players.find((p) => p.playerId === view.myPlayerId) ?? null : null),
    [view.myPlayerId, view.players],
  );
  const isMyClueTurn =
    !isSpectator &&
    view.phase === 'clue' &&
    Boolean(me?.alive) &&
    view.currentTurnPlayerId === view.myPlayerId;
  const canVote =
    !isSpectator && view.phase === 'voting' && Boolean(me?.alive) && !me?.hasVoted;
  const isMrWhiteGuessing =
    !isSpectator &&
    view.phase === 'mr_white_guess' &&
    view.myPlayerId === view.mrWhitePlayerId;

  const secs = Math.ceil(view.phaseRemainingMs / 1000);
  const timerUrgent = secs <= 6 && view.phase !== 'finished' && view.phase !== 'round_reveal';

  const activeSpeaker = view.currentTurnPlayerId
    ? view.players.find((p) => p.playerId === view.currentTurnPlayerId) ?? null
    : null;
  const mrWhitePlayer = view.mrWhitePlayerId
    ? view.players.find((p) => p.playerId === view.mrWhitePlayerId) ?? null
    : null;
  const eliminatedPlayer = view.roundEliminatedPlayerId
    ? view.players.find((p) => p.playerId === view.roundEliminatedPlayerId) ?? null
    : null;

  // Group clues by round
  const cluesByRound = useMemo(() => {
    const grouped = new Map<number, ClueEntry[]>();
    for (const entry of view.clues) {
      const list = grouped.get(entry.round) ?? [];
      list.push(entry);
      grouped.set(entry.round, list);
    }
    return [...grouped.entries()].sort((a, b) => a[0] - b[0]);
  }, [view.clues]);

  const avatarById = useMemo(() => {
    const map = new Map<string, { avatarConfig: string; isBot: boolean; alive: boolean }>();
    for (const p of view.players) {
      map.set(p.playerId, { avatarConfig: p.avatarConfig, isBot: p.isBot, alive: p.alive });
    }
    return map;
  }, [view.players]);

  // SFX transitions
  useEffect(() => {
    const prev = prevPhaseRef.current;
    if (prev !== view.phase) {
      if (view.phase === 'round_reveal') {
        if (view.roundWasTie || (view.mrWhiteLastGuess && !view.mrWhiteGuessedCorrectly)) {
          sfx.wrong();
        } else if (view.roundEliminatedPlayerId) {
          sfx.capture();
        }
      } else if (view.phase === 'mr_white_guess') {
        sfx.capture();
      } else if (view.phase === 'finished' && !victoryPlayedRef.current) {
        victoryPlayedRef.current = true;
        if (view.mrWhiteGuessedCorrectly) {
          sfx.correct();
        }
        sfx.victory();
      }
      if (view.phase !== 'finished') {
        victoryPlayedRef.current = false;
      }
      if (view.phase === 'clue') {
        setClueDraft('');
      }
      if (view.phase === 'mr_white_guess') {
        setGuessDraft('');
      }
      prevPhaseRef.current = view.phase;
    }
  }, [
    view.phase,
    view.roundWasTie,
    view.roundEliminatedPlayerId,
    view.mrWhiteLastGuess,
    view.mrWhiteGuessedCorrectly,
  ]);

  // Also ensure finish SFX plays if component mounts directly in finished state
  useEffect(() => {
    if (view.phase === 'finished' && !victoryPlayedRef.current) {
      victoryPlayedRef.current = true;
      sfx.victory();
    }
  }, [view.phase]);

  const handleToggleReveal = () => {
    sfx.click();
    setWordRevealed((r) => !r);
  };

  const handleSubmitClue = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = clueDraft.trim();
    if (!isMyClueTurn || trimmed.length === 0) return;
    sfx.click();
    onAction({ type: 'SUBMIT_CLUE', text: trimmed.slice(0, MAX_CLUE_LENGTH) });
    setClueDraft('');
  };

  const handleVote = (targetId: string) => {
    if (!canVote || targetId === view.myPlayerId) return;
    sfx.capture();
    onAction({ type: 'CAST_VOTE', targetPlayerId: targetId });
  };

  const handleMrWhiteGuess = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = guessDraft.trim();
    if (!isMrWhiteGuessing || trimmed.length === 0) return;
    sfx.click();
    onAction({ type: 'MR_WHITE_GUESS', text: trimmed.slice(0, MAX_GUESS_LENGTH) });
    setGuessDraft('');
  };

  // ===== FINISHED PODIUM =====
  if (view.phase === 'finished' && view.outcome) {
    const winnerTitle =
      view.winnerTeam === 'civilians'
        ? isEn
          ? 'Civilians Win!'
          : 'Warga Menang!'
        : view.winnerTeam === 'undercover'
          ? isEn
            ? 'Undercover Wins!'
            : 'Undercover Menang!'
          : view.winnerTeam === 'mr_white'
            ? isEn
              ? 'Mr. White Wins!'
              : 'Mr. White Menang!'
            : isEn
              ? 'Match Complete!'
              : 'Pertandingan Selesai!';

    const winnerAccent =
      view.winnerTeam === 'civilians'
        ? '#10D9A0'
        : view.winnerTeam === 'undercover'
          ? '#FF4D6D'
          : '#FF9F1C';

    return (
      <div className="av-blitz-stage" style={{ width: '100%', maxWidth: '100%', overflowX: 'hidden' }}>
        <div style={{ textAlign: 'center', padding: '8px 0' }}>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              color: winnerAccent,
              fontWeight: 800,
              marginBottom: 6,
              fontSize: '0.9rem',
              textTransform: 'uppercase',
              letterSpacing: '0.04em',
            }}
          >
            <Trophy size={20} />
            <span>{isEn ? 'Undercover Complete' : 'Undercover Selesai'}</span>
          </div>
          <h2
            style={{
              margin: 0,
              fontFamily: 'var(--av-font-display)',
              fontSize: 'clamp(1.35rem, 5vw, 1.8rem)',
              color: '#f3f6fc',
            }}
          >
            {winnerTitle}
          </h2>
          <p style={{ margin: '6px 0 0', fontSize: '0.88rem', color: 'var(--av-text-muted)' }}>
            {view.lastEvent}
          </p>
        </div>

        {/* Revealed Secret Words Comparison */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
            gap: 10,
            width: '100%',
          }}
        >
          <div
            style={{
              borderRadius: 14,
              padding: '12px 14px',
              background: 'rgba(16, 217, 160, 0.1)',
              border: '1px solid rgba(16, 217, 160, 0.35)',
              textAlign: 'center',
            }}
          >
            <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#2CE6B2', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              {isEn ? 'Civilian Word' : 'Kata Warga'}
            </div>
            <div style={{ marginTop: 4, fontFamily: 'var(--av-font-display)', fontWeight: 800, fontSize: '1.12rem', overflowWrap: 'anywhere' }}>
              {view.revealedCivilianWord ?? '-'}
            </div>
          </div>
          <div
            style={{
              borderRadius: 14,
              padding: '12px 14px',
              background: 'rgba(255, 77, 109, 0.1)',
              border: '1px solid rgba(255, 77, 109, 0.35)',
              textAlign: 'center',
            }}
          >
            <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#FF758F', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              {isEn ? 'Undercover Word' : 'Kata Undercover'}
            </div>
            <div style={{ marginTop: 4, fontFamily: 'var(--av-font-display)', fontWeight: 800, fontSize: '1.12rem', overflowWrap: 'anywhere' }}>
              {view.revealedUndercoverWord ?? '-'}
            </div>
          </div>
        </div>

        {/* Podium with revealed roles & secret words */}
        <div className="av-podium-list" style={{ width: '100%' }}>
          {view.outcome.rankings.map((r) => {
            const pRec = view.players.find((p) => p.playerId === r.playerId);
            const roleMeta = pRec?.revealedRole ? getRoleMeta(pRec.revealedRole, locale) : null;
            return (
              <div
                key={r.playerId}
                className="av-podium-row"
                data-rank={r.rank}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  flexWrap: 'wrap',
                  padding: '10px 12px',
                  borderRadius: 14,
                  background: '#0e1422',
                  border: r.rank === 1 ? `1px solid ${winnerAccent}` : '1px solid var(--av-border)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flex: '1 1 180px' }}>
                  <span className="tabular" style={{ fontWeight: 800, width: 26, flexShrink: 0 }}>
                    #{r.rank}
                  </span>
                  {pRec && <Avatar config={pRec.avatarConfig} size={34} isBot={r.isBot} />}
                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <span style={{ fontWeight: 700, overflowWrap: 'anywhere' }}>{r.nickname}</span>
                      {roleMeta && (
                        <span
                          style={{
                            fontSize: '0.68rem',
                            fontWeight: 800,
                            padding: '2px 7px',
                            borderRadius: 999,
                            background: roleMeta.bg,
                            color: roleMeta.color,
                            border: `1px solid ${roleMeta.border}`,
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {roleMeta.label}
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: '0.76rem', color: 'var(--av-text-muted)', marginTop: 2 }}>
                      {pRec?.revealedWord
                        ? pRec.revealedWord
                        : pRec?.revealedRole === 'mr_white'
                          ? isEn
                            ? 'No secret word'
                            : 'Tanpa kata'
                          : '-'}
                    </div>
                  </div>
                </div>
                <span className="tabular" style={{ fontWeight: 800, fontFamily: 'var(--av-font-display)', flexShrink: 0 }}>
                  {r.score} pts
                </span>
              </div>
            );
          })}
        </div>

        <div style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap', paddingTop: 4 }}>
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
      </div>
    );
  }

  // ===== ACTIVE GAME STAGE =====
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
        width: '100%',
        maxWidth: '100%',
        overflowX: 'hidden',
        boxSizing: 'border-box',
      }}
    >
      {/* Spectator Banner */}
      {isSpectator && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '8px 12px',
            borderRadius: 12,
            background: 'rgba(0, 194, 255, 0.1)',
            border: '1px solid rgba(0, 194, 255, 0.3)',
            color: '#7DD3FC',
            fontSize: '0.82rem',
            fontWeight: 600,
          }}
        >
          <Eye size={15} style={{ flexShrink: 0 }} />
          <span>
            {isEn
              ? 'Spectator mode — roles and secret words stay hidden until the end.'
              : 'Mode penonton — peran dan kata rahasia tetap tertutup sampai akhir.'}
          </span>
        </div>
      )}

      {/* Phase Header + Round + Timer Pill */}
      <div
        style={{
          borderRadius: 16,
          background: 'linear-gradient(180deg, #162035 0%, #0f1626 100%)',
          border: '1px solid var(--av-border-strong)',
          padding: '12px 14px',
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <span
              className="av-mini-pill tabular"
              style={{ padding: '4px 10px', fontSize: '0.75rem', fontWeight: 700 }}
            >
              {isEn ? `Round ${view.round}/${view.maxRounds}` : `Ronde ${view.round}/${view.maxRounds}`}
            </span>
            <span
              className="av-mini-pill"
              style={{
                padding: '4px 10px',
                fontSize: '0.75rem',
                fontWeight: 700,
                background: 'rgba(0, 194, 255, 0.14)',
                color: '#38BDF8',
                border: '1px solid rgba(0, 194, 255, 0.3)',
              }}
            >
              {view.category}
            </span>
            <span
              className={`av-mini-pill ${
                view.phase === 'voting' || view.phase === 'mr_white_guess'
                  ? 'av-mini-pill-coral'
                  : 'av-mini-pill-amber'
              }`}
              style={{ padding: '4px 10px', fontSize: '0.75rem', fontWeight: 800 }}
            >
              {getPhaseLabel(view.phase, locale)}
            </span>
          </div>

          <span
            className={`av-mini-pill tabular ${timerUrgent ? 'av-mini-pill-coral' : ''}`}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              padding: '4px 10px',
              fontSize: '0.8rem',
              fontWeight: 800,
            }}
          >
            <Clock size={13} />
            {secs}s
          </span>
        </div>

        <div
          style={{
            fontSize: '0.86rem',
            color: 'var(--av-text-muted)',
            lineHeight: 1.4,
            overflowWrap: 'anywhere',
          }}
        >
          {view.lastEvent}
        </div>
      </div>

      {/* Privacy Tap-to-Reveal Secret Word Card (hidden for spectators) */}
      {!isSpectator && me && (
        <button
          type="button"
          onClick={handleToggleReveal}
          aria-pressed={wordRevealed}
          style={{
            width: '100%',
            borderRadius: 16,
            padding: '14px 16px',
            border: wordRevealed
              ? view.isMrWhite
                ? '1px solid rgba(255, 159, 28, 0.6)'
                : '1px solid rgba(0, 194, 255, 0.5)'
              : '1px dashed var(--av-border-strong)',
            background: wordRevealed
              ? view.isMrWhite
                ? 'linear-gradient(135deg, rgba(255, 159, 28, 0.16) 0%, #101727 100%)'
                : 'linear-gradient(135deg, rgba(0, 194, 255, 0.14) 0%, #101727 100%)'
              : '#0e1422',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            cursor: 'pointer',
            textAlign: 'left',
            transition: 'border-color 140ms ease, background 140ms ease',
          }}
        >
          <div style={{ minWidth: 0, flex: 1 }}>
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                fontSize: '0.72rem',
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.06em',
                color: wordRevealed
                  ? view.isMrWhite
                    ? '#FFB84D'
                    : '#38BDF8'
                  : 'var(--av-text-dim)',
              }}
            >
              {view.isMrWhite && wordRevealed ? <HelpCircle size={13} /> : <Shield size={13} />}
              <span>
                {isEn ? 'Your Secret Word' : 'Kata Rahasiamu'}
              </span>
            </div>

            <div
              style={{
                marginTop: 4,
                fontFamily: 'var(--av-font-display)',
                fontWeight: 800,
                fontSize: 'clamp(1.18rem, 4.5vw, 1.45rem)',
                letterSpacing: wordRevealed ? '-0.01em' : '0.06em',
                color: wordRevealed
                  ? view.isMrWhite
                    ? '#FFB84D'
                    : '#f3f6fc'
                  : '#98a6c0',
                filter: wordRevealed ? 'none' : 'blur(6px)',
                userSelect: wordRevealed ? 'text' : 'none',
                transition: 'filter 160ms ease',
                overflowWrap: 'anywhere',
              }}
            >
              {wordRevealed
                ? view.isMrWhite
                  ? 'MR. WHITE'
                  : view.mySecretWord ?? '—'
                : '••••••••'}
            </div>

            <div style={{ marginTop: 4, fontSize: '0.75rem', color: 'var(--av-text-muted)', lineHeight: 1.35 }}>
              {!wordRevealed
                ? isEn
                  ? 'Tap to peek safely (keep away from friends!)'
                  : 'Ketuk untuk mengintip aman (jaga dari teman!)'
                : view.isMrWhite
                  ? isEn
                    ? 'You have no word — blend in and deduce the Civilian word!'
                    : 'Kamu tidak punya kata — berbaur dan tebak kata Warga!'
                  : isEn
                    ? 'Civilian or Undercover? Only clues reveal the truth.'
                    : 'Warga atau Undercover? Amati petunjuk untuk membedakan.'}
            </div>
          </div>

          <div
            style={{
              width: 38,
              height: 38,
              borderRadius: 12,
              background: 'rgba(255, 255, 255, 0.06)',
              border: '1px solid var(--av-border)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: wordRevealed ? '#f3f6fc' : 'var(--av-text-muted)',
              flexShrink: 0,
            }}
            aria-hidden="true"
          >
            {wordRevealed ? <EyeOff size={18} /> : <Eye size={18} />}
          </div>
        </button>
      )}

      {/* Dramatic Mr. White Last-Chance Guess Panel */}
      {view.phase === 'mr_white_guess' && (
        <div
          style={{
            borderRadius: 16,
            padding: '16px 14px',
            background: 'linear-gradient(150deg, rgba(255, 159, 28, 0.16) 0%, rgba(255, 77, 109, 0.12) 100%)',
            border: '1px solid rgba(255, 159, 28, 0.55)',
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#FFB84D', fontWeight: 800, fontSize: '0.9rem' }}>
            <Sparkles size={17} style={{ flexShrink: 0 }} />
            <span>
              {isEn
                ? `MR. WHITE CAUGHT: ${mrWhitePlayer?.nickname ?? ''}!`
                : `MR. WHITE TERTANGKAP: ${mrWhitePlayer?.nickname ?? ''}!`}
            </span>
          </div>

          {isMrWhiteGuessing ? (
            <form onSubmit={handleMrWhiteGuess} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ fontSize: '0.84rem', color: '#f3f6fc', lineHeight: 1.4 }}>
                {isEn
                  ? 'One last chance! Guess the Civilian word to steal the victory:'
                  : 'Kesempatan terakhir! Tebak kata Warga untuk mencuri kemenangan:'}
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <input
                  type="text"
                  className="av-input"
                  value={guessDraft}
                  onChange={(e) => setGuessDraft(e.target.value)}
                  maxLength={MAX_GUESS_LENGTH}
                  placeholder={isEn ? 'Type Civilian word...' : 'Ketik kata Warga...'}
                  autoFocus
                  style={{ flex: '1 1 180px', minWidth: 0 }}
                />
                <ArcadeButton
                  type="submit"
                  variant="primary"
                  disabled={guessDraft.trim().length === 0}
                  silent
                >
                  <Send size={15} />
                  {isEn ? 'Guess!' : 'Tebak!'}
                </ArcadeButton>
              </div>
            </form>
          ) : (
            <div style={{ fontSize: '0.86rem', color: 'var(--av-text-muted)' }}>
              {isEn
                ? `Holding breath... ${mrWhitePlayer?.nickname ?? 'Mr. White'} is guessing the Civilian word (${secs}s left).`
                : `Tahan napas... ${mrWhitePlayer?.nickname ?? 'Mr. White'} sedang menebak kata Warga (${secs}d tersisa).`}
            </div>
          )}
        </div>
      )}

      {/* Round Reveal Banner */}
      {view.phase === 'round_reveal' && (
        <div
          style={{
            borderRadius: 16,
            padding: '14px 16px',
            background: view.roundWasTie
              ? 'rgba(255, 159, 28, 0.12)'
              : 'rgba(255, 77, 109, 0.12)',
            border: view.roundWasTie
              ? '1px solid rgba(255, 159, 28, 0.45)'
              : '1px solid rgba(255, 77, 109, 0.45)',
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            flexWrap: 'wrap',
          }}
        >
          {eliminatedPlayer ? (
            <>
              <Avatar config={eliminatedPlayer.avatarConfig} size={40} isBot={eliminatedPlayer.isBot} />
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <span style={{ fontFamily: 'var(--av-font-display)', fontWeight: 800, fontSize: '1rem' }}>
                    {eliminatedPlayer.nickname}
                  </span>
                  {eliminatedPlayer.revealedRole && (() => {
                    const meta = getRoleMeta(eliminatedPlayer.revealedRole, locale);
                    return (
                      <span
                        style={{
                          fontSize: '0.7rem',
                          fontWeight: 800,
                          padding: '2px 8px',
                          borderRadius: 999,
                          background: meta.bg,
                          color: meta.color,
                          border: `1px solid ${meta.border}`,
                        }}
                      >
                        {meta.label}
                      </span>
                    );
                  })()}
                </div>
                <div style={{ fontSize: '0.82rem', color: 'var(--av-text-muted)', marginTop: 2 }}>
                  {view.mrWhiteLastGuess
                    ? isEn
                      ? `Guessed "${view.mrWhiteLastGuess}" — missed!`
                      : `Menebak "${view.mrWhiteLastGuess}" — meleset!`
                    : isEn
                      ? 'Eliminated from the match.'
                      : 'Tereliminasi dari permainan.'}
                </div>
              </div>
            </>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, color: '#FFB84D', fontSize: '0.9rem' }}>
              <Users size={18} />
              <span>
                {isEn
                  ? 'Tie vote! Everyone stays safe into the next round.'
                  : 'Suara seri! Semua pemain lanjut ke ronde berikutnya.'}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Player Status & Interactive Voting Grid */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            flexWrap: 'wrap',
          }}
        >
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              fontSize: '0.76rem',
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: '0.05em',
              color: 'var(--av-text-muted)',
            }}
          >
            {view.phase === 'voting' ? <Vote size={14} /> : <Users size={14} />}
            {view.phase === 'voting'
              ? isEn
                ? 'Tap a suspect to vote'
                : 'Ketuk tersangka untuk voting'
              : isEn
                ? 'Players'
                : 'Pemain'}
          </span>
          {view.phase === 'voting' && me?.alive && me.hasVoted && (
            <span className="av-mini-pill av-mini-pill-emerald" style={{ padding: '3px 9px', fontSize: '0.72rem' }}>
              <Check size={12} style={{ verticalAlign: '-1px', marginRight: 3 }} />
              {isEn ? 'Vote cast' : 'Sudah memilih'}
            </span>
          )}
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))',
            gap: 8,
            width: '100%',
          }}
        >
          {view.players.map((p) => {
            const isMe = p.playerId === view.myPlayerId;
            const isSpeaking = view.phase === 'clue' && p.playerId === view.currentTurnPlayerId;
            const isVotedByMe = view.myVoteTargetId === p.playerId;
            const clickable = canVote && p.alive && !isMe;
            const roleMeta = p.revealedRole ? getRoleMeta(p.revealedRole, locale) : null;
            const showVotes =
              (view.phase === 'voting' || view.phase === 'round_reveal') && p.votesReceived > 0;

            return (
              <button
                key={p.playerId}
                type="button"
                disabled={!clickable}
                onClick={() => handleVote(p.playerId)}
                style={{
                  position: 'relative',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 9,
                  padding: '10px 10px',
                  borderRadius: 14,
                  background: !p.alive
                    ? 'rgba(14, 20, 34, 0.55)'
                    : isVotedByMe
                      ? 'rgba(255, 77, 109, 0.16)'
                      : isSpeaking
                        ? 'rgba(255, 159, 28, 0.14)'
                        : '#0e1422',
                  border: !p.alive
                    ? '1px solid rgba(255, 255, 255, 0.05)'
                    : isVotedByMe
                      ? '1px solid #FF4D6D'
                      : isSpeaking
                        ? '1px solid #FF9F1C'
                        : clickable
                          ? '1px solid rgba(255, 255, 255, 0.16)'
                          : '1px solid var(--av-border)',
                  opacity: p.alive ? 1 : 0.58,
                  cursor: clickable ? 'pointer' : 'default',
                  textAlign: 'left',
                  minWidth: 0,
                  width: '100%',
                  transition: 'border-color 140ms ease, transform 120ms ease, background 140ms ease',
                }}
              >
                <div style={{ position: 'relative', flexShrink: 0 }}>
                  <Avatar config={p.avatarConfig} size={36} isBot={p.isBot} />
                  {!p.alive && (
                    <span
                      style={{
                        position: 'absolute',
                        bottom: -2,
                        right: -2,
                        width: 16,
                        height: 16,
                        borderRadius: '50%',
                        background: '#FF4D6D',
                        color: '#fff',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <UserX size={10} />
                    </span>
                  )}
                </div>

                <div style={{ minWidth: 0, flex: 1 }}>
                  <div
                    style={{
                      fontSize: '0.84rem',
                      fontWeight: 700,
                      color: p.alive ? '#f3f6fc' : 'var(--av-text-muted)',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {p.nickname}
                    {isMe ? (isEn ? ' (You)' : ' (Kamu)') : ''}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginTop: 3, flexWrap: 'wrap' }}>
                    {!p.alive && roleMeta ? (
                      <span
                        style={{
                          fontSize: '0.66rem',
                          fontWeight: 800,
                          padding: '1px 6px',
                          borderRadius: 999,
                          background: roleMeta.bg,
                          color: roleMeta.color,
                          border: `1px solid ${roleMeta.border}`,
                        }}
                      >
                        {roleMeta.label}
                      </span>
                    ) : view.phase === 'clue' ? (
                      <span
                        style={{
                          fontSize: '0.7rem',
                          fontWeight: 600,
                          color: isSpeaking
                            ? '#FFB84D'
                            : p.hasSubmittedClue
                              ? '#2CE6B2'
                              : 'var(--av-text-dim)',
                        }}
                      >
                        {isSpeaking
                          ? isEn
                            ? 'Giving clue...'
                            : 'Giliran clue...'
                          : p.hasSubmittedClue
                            ? isEn
                              ? 'Done'
                              : 'Sudah'
                            : isEn
                              ? 'Waiting'
                              : 'Menunggu'}
                      </span>
                    ) : view.phase === 'voting' ? (
                      <span
                        style={{
                          fontSize: '0.7rem',
                          fontWeight: 600,
                          color: isVotedByMe
                            ? '#FF758F'
                            : p.hasVoted
                              ? '#2CE6B2'
                              : 'var(--av-text-dim)',
                        }}
                      >
                        {isVotedByMe
                          ? isEn
                            ? 'Your vote'
                            : 'Pilihanmu'
                          : p.hasVoted
                            ? isEn
                              ? 'Voted'
                              : 'Sudah vote'
                            : clickable
                              ? isEn
                                ? 'Tap to vote'
                                : 'Ketuk vote'
                              : isEn
                                ? 'Thinking...'
                                : 'Memilih...'}
                      </span>
                    ) : (
                      <span style={{ fontSize: '0.7rem', color: 'var(--av-text-dim)' }}>
                        {isEn ? 'Alive' : 'Hidup'}
                      </span>
                    )}
                  </div>
                </div>

                {showVotes && (
                  <span
                    className="tabular"
                    style={{
                      position: 'absolute',
                      top: -6,
                      right: -4,
                      minWidth: 22,
                      height: 22,
                      padding: '0 6px',
                      borderRadius: 999,
                      background: '#FF4D6D',
                      color: '#fff',
                      fontSize: '0.74rem',
                      fontWeight: 800,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      boxShadow: '0 3px 8px rgba(0,0,0,0.45)',
                    }}
                  >
                    {p.votesReceived}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Clue Input Bar */}
      {view.phase === 'clue' && !isSpectator && me?.alive && (
        <div
          style={{
            borderRadius: 14,
            padding: '10px 12px',
            background: isMyClueTurn ? 'rgba(255, 159, 28, 0.1)' : '#0e1422',
            border: isMyClueTurn
              ? '1px solid rgba(255, 159, 28, 0.5)'
              : '1px solid var(--av-border)',
          }}
        >
          {isMyClueTurn ? (
            <form onSubmit={handleSubmitClue} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.75rem' }}>
                <span style={{ fontWeight: 700, color: '#FFB84D' }}>
                  {isEn ? 'Your turn — drop a subtle clue!' : 'Giliranmu — beri petunjuk tipis!'}
                </span>
                <span className="tabular" style={{ color: 'var(--av-text-dim)' }}>
                  {clueDraft.length}/{MAX_CLUE_LENGTH}
                </span>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <input
                  type="text"
                  className="av-input"
                  value={clueDraft}
                  onChange={(e) => setClueDraft(e.target.value)}
                  maxLength={MAX_CLUE_LENGTH}
                  placeholder={isEn ? 'Describe without saying the word...' : 'Jelaskan tanpa menyebut katanya...'}
                  autoFocus
                  style={{ flex: '1 1 180px', minWidth: 0 }}
                />
                <ArcadeButton
                  type="submit"
                  variant="primary"
                  disabled={clueDraft.trim().length === 0}
                  silent
                >
                  <Send size={15} />
                  {isEn ? 'Send' : 'Kirim'}
                </ArcadeButton>
              </div>
            </form>
          ) : (
            <div style={{ fontSize: '0.84rem', color: 'var(--av-text-muted)', textAlign: 'center' }}>
              {isEn
                ? `Waiting for ${activeSpeaker?.nickname ?? 'player'}'s clue...`
                : `Menunggu petunjuk dari ${activeSpeaker?.nickname ?? 'pemain'}...`}
            </div>
          )}
        </div>
      )}

      {/* Live Clue Board */}
      <div
        style={{
          borderRadius: 16,
          background: '#0c1220',
          border: '1px solid var(--av-border)',
          padding: '12px 12px',
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            fontSize: '0.76rem',
            fontWeight: 700,
            textTransform: 'uppercase',
            letterSpacing: '0.05em',
            color: 'var(--av-text-muted)',
          }}
        >
          <MessageSquare size={14} />
          <span>{isEn ? 'Clue Board' : 'Papan Petunjuk'}</span>
        </div>

        {cluesByRound.length === 0 ? (
          <div style={{ fontSize: '0.83rem', color: 'var(--av-text-dim)', padding: '6px 0' }}>
            {isEn
              ? 'No clues yet — first speaker is up!'
              : 'Belum ada petunjuk — giliran pembicara pertama!'}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxHeight: 280, overflowY: 'auto' }}>
            {cluesByRound.map(([roundNum, entries]) => (
              <div key={roundNum} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--av-text-dim)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  {isEn ? `Round ${roundNum}` : `Ronde ${roundNum}`}
                </div>
                {entries.map((entry, idx) => {
                  const av = avatarById.get(entry.playerId);
                  return (
                    <div
                      key={`${roundNum}-${entry.playerId}-${idx}`}
                      style={{
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: 8,
                        padding: '7px 9px',
                        borderRadius: 10,
                        background: 'rgba(255, 255, 255, 0.03)',
                        border: '1px solid var(--av-border)',
                        minWidth: 0,
                      }}
                    >
                      {av && <Avatar config={av.avatarConfig} size={24} isBot={av.isBot} />}
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--av-text-muted)', marginRight: 6 }}>
                          {entry.nickname}:
                        </span>
                        <span
                          style={{
                            fontSize: '0.86rem',
                            color: entry.skipped ? 'var(--av-text-dim)' : '#f3f6fc',
                            fontStyle: entry.skipped ? 'italic' : 'normal',
                            overflowWrap: 'anywhere',
                          }}
                        >
                          {entry.skipped
                            ? isEn
                              ? '(skipped)'
                              : '(dilewati)'
                            : `"${entry.text}"`}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
