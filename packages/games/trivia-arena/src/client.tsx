'use client';

import React, { useEffect, useMemo, useRef } from 'react';
import { ArcadeButton, Avatar, sfx } from '@arenaverse/ui';
import {
  CheckCircle2,
  Clock,
  Cpu,
  Eye,
  Film,
  Flame,
  FlaskConical,
  Globe2,
  Lock,
  Medal,
  Trophy,
  XCircle,
} from 'lucide-react';
import type { TriviaAction, TriviaOptionIndex, TriviaPlayerView } from './core';
import type { TriviaCategory } from './questions';

export interface TriviaArenaStageProps {
  view: TriviaPlayerView;
  locale: 'id' | 'en';
  isSpectator?: boolean;
  onAction: (action: TriviaAction) => void;
  onReplay?: () => void;
  onExit?: () => void;
  exitLabel?: string;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

const OPTION_STYLES: ReadonlyArray<{
  bg: string;
  lip: string;
  badgeBg: string;
  text: string;
  ring: string;
}> = [
  {
    bg: 'linear-gradient(180deg, #F43F5E 0%, #E11D48 100%)',
    lip: '#9F1239',
    badgeBg: 'rgba(255,255,255,0.22)',
    text: '#FFFFFF',
    ring: '#FECDD3',
  },
  {
    bg: 'linear-gradient(180deg, #0EA5E9 0%, #0284C7 100%)',
    lip: '#075985',
    badgeBg: 'rgba(255,255,255,0.22)',
    text: '#FFFFFF',
    ring: '#BAE6FD',
  },
  {
    bg: 'linear-gradient(180deg, #FBBF24 0%, #F59E0B 100%)',
    lip: '#B45309',
    badgeBg: 'rgba(10,16,32,0.16)',
    text: '#111827',
    ring: '#FEF08A',
  },
  {
    bg: 'linear-gradient(180deg, #10B981 0%, #059669 100%)',
    lip: '#065F46',
    badgeBg: 'rgba(255,255,255,0.22)',
    text: '#FFFFFF',
    ring: '#A7F3D0',
  },
];

const CATEGORY_META: Record<
  TriviaCategory,
  { color: string; bg: string; border: string; Icon: React.ComponentType<{ size?: number }> }
> = {
  indonesia: {
    color: '#FDA4AF',
    bg: 'rgba(244, 63, 94, 0.16)',
    border: 'rgba(244, 63, 94, 0.36)',
    Icon: Globe2,
  },
  science: {
    color: '#7DD3FC',
    bg: 'rgba(14, 165, 233, 0.16)',
    border: 'rgba(14, 165, 233, 0.36)',
    Icon: FlaskConical,
  },
  pop: {
    color: '#FDE047',
    bg: 'rgba(250, 204, 21, 0.16)',
    border: 'rgba(250, 204, 21, 0.36)',
    Icon: Film,
  },
  sports: {
    color: '#6EE7B7',
    bg: 'rgba(16, 185, 129, 0.16)',
    border: 'rgba(16, 185, 129, 0.36)',
    Icon: Medal,
  },
  tech: {
    color: '#67E8F9',
    bg: 'rgba(0, 194, 255, 0.16)',
    border: 'rgba(0, 194, 255, 0.36)',
    Icon: Cpu,
  },
};

export function TriviaArenaStage({
  view,
  locale,
  isSpectator = false,
  onAction,
  onReplay,
  onExit,
  exitLabel,
}: TriviaArenaStageProps) {
  const isEn = locale === 'en';
  const me = view.players.find((p) => p.playerId === view.myPlayerId);
  const canAnswer = !isSpectator && view.phase === 'question' && Boolean(me) && !me?.hasAnswered;
  const secs = Math.max(0, Math.ceil(view.phaseRemainingMs / 1000));
  const timerPct =
    view.questionDurationMs > 0
      ? Math.max(0, Math.min(100, (view.phaseRemainingMs / view.questionDurationMs) * 100))
      : 0;
  const timerColor =
    view.phase === 'reveal'
      ? '#64748B'
      : secs <= 5
        ? '#FF4D6D'
        : secs <= 8
          ? '#FF9F1C'
          : '#10D9A0';

  const onActionRef = useRef(onAction);
  onActionRef.current = onAction;
  const canAnswerRef = useRef(canAnswer);
  canAnswerRef.current = canAnswer;

  const lastTickKeyRef = useRef<string | null>(null);
  const lastRevealQuestionRef = useRef<number | null>(null);
  const victoryPlayedRef = useRef(false);

  // Countdown tick SFX in last 5 seconds of each question
  useEffect(() => {
    if (view.phase !== 'question') {
      lastTickKeyRef.current = null;
      return;
    }
    if (secs > 0 && secs <= 5) {
      const key = `${view.questionNumber}:${secs}`;
      if (lastTickKeyRef.current !== key) {
        lastTickKeyRef.current = key;
        sfx.tick();
      }
    }
  }, [view.phase, view.questionNumber, secs]);

  // Reveal feedback SFX once per question
  useEffect(() => {
    if (view.phase === 'reveal' && lastRevealQuestionRef.current !== view.questionNumber) {
      lastRevealQuestionRef.current = view.questionNumber;
      if (!isSpectator && me) {
        if (me.lastAnswerCorrect === true) {
          sfx.correct();
        } else {
          sfx.wrong();
        }
      }
    } else if (view.phase === 'question') {
      lastRevealQuestionRef.current = null;
    }
  }, [view.phase, view.questionNumber, isSpectator, me]);

  // Victory SFX once at match end
  useEffect(() => {
    if (view.phase === 'finished' && !victoryPlayedRef.current) {
      victoryPlayedRef.current = true;
      sfx.victory();
    } else if (view.phase !== 'finished') {
      victoryPlayedRef.current = false;
    }
  }, [view.phase]);

  // Keyboard 1-4 shortcuts for answering
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!canAnswerRef.current) return;
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target) {
        const tag = target.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable) {
          return;
        }
      }
      let idx: TriviaOptionIndex | null = null;
      if (e.key === '1') idx = 0;
      else if (e.key === '2') idx = 1;
      else if (e.key === '3') idx = 2;
      else if (e.key === '4') idx = 3;
      if (idx === null) return;
      e.preventDefault();
      sfx.click();
      onActionRef.current({ type: 'ANSWER', optionIndex: idx });
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const sortedPlayers = useMemo(
    () =>
      [...view.players].sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        if (b.correctCount !== a.correctCount) return b.correctCount - a.correctCount;
        return a.nickname.localeCompare(b.nickname);
      }),
    [view.players],
  );

  const answeredCount = useMemo(
    () => view.players.filter((p) => p.hasAnswered).length,
    [view.players],
  );

  const handleChooseOption = (optionIndex: TriviaOptionIndex) => {
    if (!canAnswer) return;
    sfx.click();
    onAction({ type: 'ANSWER', optionIndex });
  };

  if (view.phase === 'finished' && view.outcome) {
    const winner = view.outcome.rankings[0];
    return (
      <div
        className="av-blitz-stage"
        style={{ width: '100%', maxWidth: '100%', boxSizing: 'border-box', overflowX: 'hidden' }}
      >
        <div style={{ textAlign: 'center', padding: '10px 8px 4px' }}>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              color: 'var(--av-amber)',
              fontWeight: 800,
              fontSize: '0.88rem',
              letterSpacing: '0.04em',
              textTransform: 'uppercase',
              marginBottom: 8,
            }}
          >
            <Trophy size={20} />
            <span>{isEn ? 'Trivia Arena Complete!' : 'Trivia Arena Selesai!'}</span>
          </div>
          <h2
            style={{
              margin: 0,
              fontFamily: 'var(--av-font-display)',
              fontSize: 'clamp(1.4rem, 5vw, 1.8rem)',
              color: 'var(--av-text)',
              wordBreak: 'break-word',
            }}
          >
            {isEn ? 'Champion' : 'Juara'}: {winner?.nickname ?? '-'}
          </h2>
        </div>

        <div className="av-podium-list" style={{ width: '100%', boxSizing: 'border-box' }}>
          {view.outcome.rankings.map((r) => {
            const pRec = view.players.find((p) => p.playerId === r.playerId);
            return (
              <div
                key={r.playerId}
                className="av-podium-row"
                data-rank={r.rank}
                style={{ gap: 10, minWidth: 0, boxSizing: 'border-box' }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flex: 1 }}>
                  <span
                    className="tabular"
                    style={{
                      fontWeight: 900,
                      width: 28,
                      flexShrink: 0,
                      fontFamily: 'var(--av-font-display)',
                      color:
                        r.rank === 1
                          ? 'var(--av-amber)'
                          : r.rank === 2
                            ? '#CBD5E1'
                            : r.rank === 3
                              ? '#FDBA74'
                              : 'var(--av-text-muted)',
                    }}
                  >
                    #{r.rank}
                  </span>
                  {pRec && (
                    <div style={{ flexShrink: 0 }}>
                      <Avatar config={pRec.avatarConfig} size={36} isBot={r.isBot} />
                    </div>
                  )}
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div
                      style={{
                        fontWeight: 700,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {r.nickname}
                    </div>
                    {pRec && (
                      <div
                        className="tabular"
                        style={{
                          fontSize: '0.73rem',
                          color: 'var(--av-text-muted)',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8,
                          flexWrap: 'wrap',
                        }}
                      >
                        <span>
                          {pRec.correctCount}/{view.totalQuestions} {isEn ? 'correct' : 'benar'}
                        </span>
                        {pRec.bestStreak >= 2 && (
                          <span style={{ color: '#FF9F1C', display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                            <Flame size={12} /> {pRec.bestStreak}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
                <span
                  className="tabular"
                  style={{
                    fontWeight: 900,
                    fontFamily: 'var(--av-font-display)',
                    fontSize: '1.05rem',
                    flexShrink: 0,
                  }}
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
      </div>
    );
  }

  const catMeta = CATEGORY_META[view.category] ?? CATEGORY_META.indonesia;
  const CategoryIcon = catMeta.Icon;
  const myStreak = me?.streak ?? 0;

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
        width: '100%',
        maxWidth: '100%',
        boxSizing: 'border-box',
        overflowX: 'hidden',
      }}
    >
      {/* Spectator Banner */}
      {isSpectator && (
        <div style={{ display: 'flex', justifyContent: 'center' }}>
          <span
            className="av-mini-pill"
            style={{
              padding: '6px 14px',
              fontSize: '0.8rem',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <Eye size={14} />
            {isEn ? 'Spectating match' : 'Menonton pertandingan'}
          </span>
        </div>
      )}

      {/* Vibrant Game-Show Header */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
          padding: '12px 14px',
          borderRadius: 16,
          background: 'linear-gradient(135deg, #121A2E 0%, #0E1525 100%)',
          border: '1px solid var(--av-border-strong)',
          boxShadow: '0 8px 24px rgba(0, 0, 0, 0.28)',
          boxSizing: 'border-box',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 8,
            minWidth: 0,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', minWidth: 0 }}>
            <span
              className="tabular"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                padding: '4px 10px',
                borderRadius: 999,
                background: 'rgba(255,255,255,0.09)',
                border: '1px solid rgba(255,255,255,0.12)',
                color: 'var(--av-text)',
                fontFamily: 'var(--av-font-display)',
                fontWeight: 800,
                fontSize: '0.82rem',
                whiteSpace: 'nowrap',
              }}
            >
              Q {view.questionNumber}/{view.totalQuestions}
            </span>

            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                padding: '4px 10px',
                borderRadius: 999,
                background: catMeta.bg,
                border: `1px solid ${catMeta.border}`,
                color: catMeta.color,
                fontWeight: 700,
                fontSize: '0.78rem',
                whiteSpace: 'nowrap',
              }}
            >
              <CategoryIcon size={13} />
              {view.categoryLabel}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
            {!isSpectator && (
              <span
                className="tabular"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  padding: '4px 10px',
                  borderRadius: 999,
                  background:
                    myStreak >= 2 ? 'rgba(255, 159, 28, 0.22)' : 'rgba(255,255,255,0.06)',
                  border:
                    myStreak >= 2
                      ? '1px solid rgba(255, 159, 28, 0.5)'
                      : '1px solid rgba(255,255,255,0.1)',
                  color: myStreak >= 2 ? '#FBBF24' : 'var(--av-text-muted)',
                  fontWeight: 800,
                  fontSize: '0.8rem',
                  whiteSpace: 'nowrap',
                }}
              >
                <Flame size={14} />
                {myStreak}
              </span>
            )}

            <span
              className="tabular"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                padding: '4px 10px',
                borderRadius: 999,
                background:
                  view.phase === 'question' && secs <= 5
                    ? 'rgba(255, 77, 109, 0.22)'
                    : 'rgba(255,255,255,0.07)',
                border:
                  view.phase === 'question' && secs <= 5
                    ? '1px solid rgba(255, 77, 109, 0.55)'
                    : '1px solid rgba(255,255,255,0.12)',
                color: view.phase === 'question' && secs <= 5 ? '#FDA4AF' : 'var(--av-text)',
                fontFamily: 'var(--av-font-display)',
                fontWeight: 900,
                fontSize: '0.86rem',
                whiteSpace: 'nowrap',
              }}
            >
              <Clock size={13} />
              {view.phase === 'reveal' ? (isEn ? 'Reveal' : 'Jawab') : `${secs}s`}
            </span>
          </div>
        </div>

        {/* 15s Timer Progress Bar */}
        <div
          style={{
            width: '100%',
            height: 8,
            borderRadius: 999,
            background: 'rgba(255,255,255,0.08)',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              width: view.phase === 'reveal' ? '100%' : `${timerPct}%`,
              height: '100%',
              borderRadius: 999,
              backgroundColor: timerColor,
              transition: 'width 280ms linear, background-color 250ms ease',
            }}
          />
        </div>
      </div>

      {/* Question Card */}
      <div
        style={{
          padding: 'clamp(16px, 4vw, 24px)',
          borderRadius: 18,
          background:
            'radial-gradient(circle at 50% 0%, rgba(0, 194, 255, 0.14), transparent 65%), #11192C',
          border: '1px solid var(--av-border-strong)',
          boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.06)',
          textAlign: 'center',
          boxSizing: 'border-box',
        }}
      >
        <h2
          style={{
            margin: 0,
            fontFamily: 'var(--av-font-display)',
            fontSize: 'clamp(1.08rem, 3.8vw, 1.42rem)',
            lineHeight: 1.38,
            fontWeight: 800,
            color: '#F8FAFC',
            wordBreak: 'break-word',
          }}
        >
          {view.questionText}
        </h2>

        {/* Status / Lock / Reveal Feedback Strip */}
        <div
          style={{
            marginTop: 12,
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            gap: 8,
            minHeight: 26,
            flexWrap: 'wrap',
          }}
        >
          {view.phase === 'question' && !isSpectator && me?.hasAnswered && (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '4px 12px',
                borderRadius: 999,
                background: 'rgba(0, 194, 255, 0.16)',
                border: '1px solid rgba(0, 194, 255, 0.38)',
                color: '#7DD3FC',
                fontSize: '0.8rem',
                fontWeight: 700,
              }}
            >
              <Lock size={13} />
              {isEn
                ? `Answer locked! (${answeredCount}/${view.players.length})`
                : `Jawaban terkunci! (${answeredCount}/${view.players.length})`}
            </span>
          )}

          {view.phase === 'question' && (isSpectator || !me?.hasAnswered) && (
            <span style={{ fontSize: '0.78rem', color: 'var(--av-text-muted)', fontWeight: 600 }}>
              {isSpectator
                ? isEn
                  ? `${answeredCount}/${view.players.length} players answered`
                  : `${answeredCount}/${view.players.length} pemain telah menjawab`
                : isEn
                  ? 'Tap an option or press keys 1–4'
                  : 'Pilih jawaban atau tekan tombol 1–4'}
            </span>
          )}

          {view.phase === 'reveal' && (
            <>
              {isSpectator ? (
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '4px 12px',
                    borderRadius: 999,
                    background: 'rgba(16, 217, 160, 0.16)',
                    border: '1px solid rgba(16, 217, 160, 0.4)',
                    color: '#6EE7B7',
                    fontSize: '0.82rem',
                    fontWeight: 800,
                  }}
                >
                  <CheckCircle2 size={14} />
                  {isEn
                    ? `Correct: ${view.correctIndex !== null ? OPTION_LETTERS[view.correctIndex] : '-'}`
                    : `Benar: ${view.correctIndex !== null ? OPTION_LETTERS[view.correctIndex] : '-'}`}
                </span>
              ) : me?.lastAnswerCorrect === true ? (
                <span
                  className="tabular"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '4px 14px',
                    borderRadius: 999,
                    background: 'rgba(16, 217, 160, 0.2)',
                    border: '1px solid rgba(16, 217, 160, 0.5)',
                    color: '#6EE7B7',
                    fontSize: '0.84rem',
                    fontWeight: 800,
                  }}
                >
                  <CheckCircle2 size={14} />
                  {isEn ? `Correct! +${me.lastPointsDelta} pts` : `Benar! +${me.lastPointsDelta} poin`}
                </span>
              ) : me?.lastAnswerCorrect === false ? (
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '4px 14px',
                    borderRadius: 999,
                    background: 'rgba(255, 77, 109, 0.2)',
                    border: '1px solid rgba(255, 77, 109, 0.5)',
                    color: '#FDA4AF',
                    fontSize: '0.84rem',
                    fontWeight: 800,
                  }}
                >
                  <XCircle size={14} />
                  {isEn
                    ? `Wrong! Answer: ${view.correctIndex !== null ? OPTION_LETTERS[view.correctIndex] : '-'}`
                    : `Salah! Jawaban: ${view.correctIndex !== null ? OPTION_LETTERS[view.correctIndex] : '-'}`}
                </span>
              ) : (
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '4px 14px',
                    borderRadius: 999,
                    background: 'rgba(255, 159, 28, 0.2)',
                    border: '1px solid rgba(255, 159, 28, 0.48)',
                    color: '#FCD34D',
                    fontSize: '0.84rem',
                    fontWeight: 800,
                  }}
                >
                  <Clock size={14} />
                  {isEn
                    ? `Time's up! Answer: ${view.correctIndex !== null ? OPTION_LETTERS[view.correctIndex] : '-'}`
                    : `Waktu habis! Jawaban: ${view.correctIndex !== null ? OPTION_LETTERS[view.correctIndex] : '-'}`}
                </span>
              )}
            </>
          )}
        </div>
      </div>

      {/* 4 Bold Colored Arcade Answer Buttons (A-D + keys 1-4) */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))',
          gap: 10,
          width: '100%',
          boxSizing: 'border-box',
        }}
      >
        {view.options.map((label, rawIdx) => {
          const idx = rawIdx as TriviaOptionIndex;
          const style = OPTION_STYLES[idx];
          const isPicked = view.myAnswerIndex === idx;
          const isReveal = view.phase === 'reveal';
          const isCorrect = isReveal && view.correctIndex === idx;
          const isWrongPick = isReveal && isPicked && view.correctIndex !== idx;
          const isLockedOther = view.phase === 'question' && Boolean(me?.hasAnswered) && !isPicked;
          const isMutedReveal = isReveal && !isCorrect && !isWrongPick;

          let bg = style.bg;
          let lip = style.lip;
          let textColor = style.text;
          let badgeBg = style.badgeBg;
          let boxShadow = `0 4px 0 ${lip}, 0 10px 20px rgba(0, 0, 0, 0.22)`;
          let opacity = 1;

          if (isCorrect) {
            bg = 'linear-gradient(180deg, #10D9A0 0%, #059669 100%)';
            lip = '#065F46';
            textColor = '#FFFFFF';
            badgeBg = 'rgba(255,255,255,0.24)';
            boxShadow = `0 4px 0 ${lip}, 0 0 0 3px #A7F3D0, 0 10px 28px rgba(16, 217, 160, 0.4)`;
          } else if (isWrongPick) {
            bg = 'linear-gradient(180deg, #EF4444 0%, #DC2626 100%)';
            lip = '#991B1B';
            textColor = '#FFFFFF';
            badgeBg = 'rgba(255,255,255,0.24)';
            boxShadow = `0 4px 0 ${lip}, 0 0 0 3px #FECACA, 0 10px 24px rgba(239, 68, 68, 0.35)`;
          } else if (isLockedOther) {
            opacity = 0.42;
          } else if (isMutedReveal) {
            opacity = 0.34;
          } else if (isPicked && view.phase === 'question') {
            boxShadow = `0 4px 0 ${lip}, 0 0 0 3px ${style.ring}, 0 12px 26px rgba(0, 0, 0, 0.35)`;
          }

          return (
            <button
              key={idx}
              type="button"
              disabled={!canAnswer}
              onClick={() => handleChooseOption(idx)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                width: '100%',
                minWidth: 0,
                padding: '13px 14px',
                borderRadius: 15,
                border: 'none',
                background: bg,
                color: textColor,
                boxShadow,
                opacity,
                cursor: canAnswer ? 'pointer' : 'default',
                textAlign: 'left',
                fontFamily: 'var(--av-font-sans)',
                fontWeight: 700,
                fontSize: '0.96rem',
                lineHeight: 1.28,
                transition: 'transform 100ms ease, opacity 180ms ease, box-shadow 180ms ease',
                boxSizing: 'border-box',
              }}
            >
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: 34,
                  height: 34,
                  borderRadius: 10,
                  background: badgeBg,
                  fontFamily: 'var(--av-font-display)',
                  fontWeight: 900,
                  fontSize: '0.98rem',
                  flexShrink: 0,
                }}
              >
                {OPTION_LETTERS[idx]}
              </span>

              <span
                style={{
                  flex: 1,
                  minWidth: 0,
                  wordBreak: 'break-word',
                  textShadow: textColor === '#FFFFFF' ? '0 1px 2px rgba(0,0,0,0.22)' : 'none',
                }}
              >
                {label}
              </span>

              <span style={{ display: 'inline-flex', alignItems: 'center', flexShrink: 0 }}>
                {isCorrect && <CheckCircle2 size={20} />}
                {isWrongPick && <XCircle size={20} />}
                {!isReveal && isPicked && <Lock size={17} />}
                {!isReveal && !isPicked && canAnswer && (
                  <span
                    className="tabular"
                    style={{
                      fontSize: '0.68rem',
                      fontWeight: 800,
                      padding: '2px 6px',
                      borderRadius: 6,
                      background: badgeBg,
                      opacity: 0.85,
                    }}
                  >
                    {idx + 1}
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>

      {/* Live Scoreboard */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 6,
          padding: 12,
          borderRadius: 16,
          background: '#0E1422',
          border: '1px solid var(--av-border)',
          boxSizing: 'border-box',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '0 2px 4px',
            fontSize: '0.74rem',
            fontWeight: 800,
            textTransform: 'uppercase',
            letterSpacing: '0.06em',
            color: 'var(--av-text-muted)',
          }}
        >
          <span>{isEn ? 'Live Scoreboard' : 'Papan Skor'}</span>
          <span className="tabular">
            {answeredCount}/{view.players.length} {isEn ? 'locked' : 'siap'}
          </span>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))',
            gap: 6,
          }}
        >
          {sortedPlayers.map((p, rankIdx) => {
            const isMe = p.playerId === view.myPlayerId;
            return (
              <div
                key={p.playerId}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  padding: '8px 10px',
                  borderRadius: 12,
                  background: isMe ? 'rgba(0, 194, 255, 0.1)' : 'rgba(255,255,255,0.03)',
                  border: isMe
                    ? '1px solid rgba(0, 194, 255, 0.35)'
                    : '1px solid rgba(255,255,255,0.06)',
                  minWidth: 0,
                  boxSizing: 'border-box',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flex: 1 }}>
                  <span
                    className="tabular"
                    style={{
                      fontSize: '0.75rem',
                      fontWeight: 800,
                      color: rankIdx === 0 ? 'var(--av-amber)' : 'var(--av-text-dim)',
                      width: 18,
                      flexShrink: 0,
                    }}
                  >
                    #{rankIdx + 1}
                  </span>
                  <div style={{ flexShrink: 0 }}>
                    <Avatar config={p.avatarConfig} size={26} isBot={p.isBot} />
                  </div>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div
                      style={{
                        fontSize: '0.82rem',
                        fontWeight: 700,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                        color: 'var(--av-text)',
                      }}
                    >
                      {p.nickname}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                  {p.streak >= 2 && (
                    <span
                      className="tabular"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 2,
                        fontSize: '0.7rem',
                        fontWeight: 800,
                        color: '#FBBF24',
                      }}
                    >
                      <Flame size={12} />
                      {p.streak}
                    </span>
                  )}

                  {view.phase === 'question' && p.hasAnswered && (
                    <span
                      title={isEn ? 'Answered' : 'Sudah menjawab'}
                      style={{ color: '#00C2FF', display: 'inline-flex', alignItems: 'center' }}
                    >
                      <Lock size={13} />
                    </span>
                  )}

                  {view.phase === 'reveal' && p.lastAnswerCorrect === true && (
                    <span
                      className="tabular"
                      style={{ fontSize: '0.72rem', fontWeight: 800, color: '#10D9A0' }}
                    >
                      +{p.lastPointsDelta}
                    </span>
                  )}

                  {view.phase === 'reveal' && p.lastAnswerCorrect === false && (
                    <span style={{ color: '#FF4D6D', display: 'inline-flex', alignItems: 'center' }}>
                      <XCircle size={13} />
                    </span>
                  )}

                  <span
                    className="tabular"
                    style={{
                      fontFamily: 'var(--av-font-display)',
                      fontWeight: 800,
                      fontSize: '0.9rem',
                      color: 'var(--av-text)',
                    }}
                  >
                    {p.score}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
