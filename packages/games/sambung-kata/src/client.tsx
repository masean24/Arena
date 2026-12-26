'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArcadeButton, Avatar, sfx } from '@arenaverse/ui';
import {
  AlertCircle,
  Bomb,
  Clock,
  Eye,
  Flame,
  Heart,
  Send,
  Skull,
  Sparkles,
  Trophy,
  Zap,
} from 'lucide-react';
import {
  validateWordSubmission,
  type SambungKataAction,
  type SambungKataPlayerView,
} from './core';

export interface SambungKataStageProps {
  view: SambungKataPlayerView;
  locale: 'id' | 'en';
  isSpectator?: boolean;
  onAction: (action: SambungKataAction) => void;
  onReplay?: () => void;
  onExit?: () => void;
  exitLabel?: string;
}

const DANGER_THRESHOLD_MS = 4_000;

export function SambungKataStage({
  view,
  locale,
  isSpectator = false,
  onAction,
  onReplay,
  onExit,
  exitLabel,
}: SambungKataStageProps) {
  const isEn = locale === 'en';
  const inputRef = useRef<HTMLInputElement | null>(null);
  const historyScrollRef = useRef<HTMLDivElement | null>(null);

  const [draft, setDraft] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [errorShakeKey, setErrorShakeKey] = useState(0);
  const [bombShakeKey, setBombShakeKey] = useState(0);
  const [explosionFlash, setExplosionFlash] = useState(false);
  const [wordPopKey, setWordPopKey] = useState(0);
  const [smoothRemainingMs, setSmoothRemainingMs] = useState(view.turnRemainingMs);

  const prevChainRef = useRef(view.chainLength);
  const prevWordRef = useRef(view.currentWord);
  const prevExplosionRef = useRef(view.explosionCount);
  const prevErrorSeqRef = useRef(view.lastError?.seq ?? 0);
  const prevPhaseRef = useRef(view.phase);
  const prevTickSecRef = useRef<number | null>(null);
  const prevTurnActiveRef = useRef<string | null>(view.activePlayerId);
  const syncAnchorRef = useRef<{ remainingMs: number; capturedAt: number }>({
    remainingMs: view.turnRemainingMs,
    capturedAt: Date.now(),
  });

  const me = view.players.find((p) => p.playerId === view.myPlayerId) ?? null;
  const activePlayer = view.players.find((p) => p.playerId === view.activePlayerId) ?? null;
  const isEliminated = Boolean(me && !me.alive);
  const isMyTurn =
    !isSpectator &&
    view.phase === 'playing' &&
    Boolean(me) &&
    Boolean(me?.alive) &&
    view.activePlayerId === view.myPlayerId;

  // Re-anchor smooth countdown whenever the server updates turnRemainingMs or currentWord
  useEffect(() => {
    syncAnchorRef.current = {
      remainingMs: view.turnRemainingMs,
      capturedAt: Date.now(),
    };
    setSmoothRemainingMs(view.turnRemainingMs);
  }, [view.turnRemainingMs, view.turnStartedAt, view.activePlayerId, view.currentWord, view.phase]);

  // Smooth local fuse interpolation for crisp 60fps-style bar motion
  useEffect(() => {
    if (view.phase !== 'playing') {
      setSmoothRemainingMs(0);
      return;
    }
    const id = window.setInterval(() => {
      const elapsed = Math.max(0, Date.now() - syncAnchorRef.current.capturedAt);
      const next = Math.max(0, syncAnchorRef.current.remainingMs - elapsed);
      setSmoothRemainingMs(next);
    }, 60);
    return () => window.clearInterval(id);
  }, [view.phase]);

  // Auto-focus text input whenever it becomes my turn
  useEffect(() => {
    if (isMyTurn) {
      const timer = window.setTimeout(() => {
        inputRef.current?.focus();
      }, 40);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [isMyTurn, view.currentWord, view.activePlayerId]);

  // Clear stale draft/error when active player changes
  useEffect(() => {
    if (prevTurnActiveRef.current !== view.activePlayerId) {
      prevTurnActiveRef.current = view.activePlayerId;
      setLocalError(null);
      setDraft('');
    }
  }, [view.activePlayerId]);

  // Pop animation + correct SFX when chain advances
  useEffect(() => {
    const chainGrew = view.chainLength > prevChainRef.current;
    const wordChanged = view.currentWord !== prevWordRef.current;
    if (chainGrew) {
      const lastEntry = view.history[view.history.length - 1];
      if (lastEntry && lastEntry.playerId === view.myPlayerId) {
        sfx.hit(lastEntry.word.length >= 6);
      } else {
        sfx.correct();
      }
      setDraft('');
      setLocalError(null);
      setWordPopKey((k) => k + 1);
    } else if (wordChanged) {
      setWordPopKey((k) => k + 1);
    }
    prevChainRef.current = view.chainLength;
    prevWordRef.current = view.currentWord;
  }, [view.chainLength, view.currentWord, view.history, view.myPlayerId]);

  // Auto-scroll word history pill bar to newest entry
  useEffect(() => {
    const el = historyScrollRef.current;
    if (el) {
      el.scrollLeft = el.scrollWidth;
    }
  }, [view.history.length]);

  // Explosion shake + SFX
  useEffect(() => {
    if (view.explosionCount > prevExplosionRef.current) {
      sfx.error();
      setBombShakeKey((k) => k + 1);
      setExplosionFlash(true);
      setLocalError(null);
      const timer = window.setTimeout(() => setExplosionFlash(false), 680);
      prevExplosionRef.current = view.explosionCount;
      return () => window.clearTimeout(timer);
    }
    prevExplosionRef.current = view.explosionCount;
    return undefined;
  }, [view.explosionCount]);

  // Surface server-side inline validation errors without clearing turn
  useEffect(() => {
    const serverSeq = view.lastError?.seq ?? 0;
    if (serverSeq > prevErrorSeqRef.current && view.lastError) {
      prevErrorSeqRef.current = serverSeq;
      if (view.lastError.playerId === view.myPlayerId) {
        sfx.wrong();
        setLocalError(view.lastError.message);
        setErrorShakeKey((k) => k + 1);
        inputRef.current?.focus();
      }
    }
  }, [view.lastError, view.myPlayerId]);

  // Tick SFX in final 4 seconds
  const displaySeconds = Math.max(0, Math.ceil(smoothRemainingMs / 1000));
  useEffect(() => {
    if (view.phase !== 'playing') {
      prevTickSecRef.current = null;
      return;
    }
    if (smoothRemainingMs > 0 && smoothRemainingMs <= DANGER_THRESHOLD_MS && displaySeconds >= 1) {
      if (prevTickSecRef.current !== displaySeconds) {
        prevTickSecRef.current = displaySeconds;
        sfx.tick();
      }
    } else if (smoothRemainingMs > DANGER_THRESHOLD_MS) {
      prevTickSecRef.current = null;
    }
  }, [view.phase, smoothRemainingMs, displaySeconds]);

  // Victory fanfare
  useEffect(() => {
    if (view.phase === 'finished' && prevPhaseRef.current !== 'finished') {
      sfx.victory();
    }
    prevPhaseRef.current = view.phase;
  }, [view.phase]);

  const fuseRatio =
    view.turnDurationMs > 0
      ? Math.max(0, Math.min(1, smoothRemainingMs / view.turnDurationMs))
      : 0;
  const isDanger = view.phase === 'playing' && smoothRemainingMs <= DANGER_THRESHOLD_MS;

  const currentWordParts = useMemo(() => {
    const upperWord = view.currentWord.toUpperCase();
    const prefixLen = Math.min(view.requiredPrefix.length, upperWord.length);
    return {
      head: upperWord.slice(0, Math.max(0, upperWord.length - prefixLen)),
      tail: upperWord.slice(Math.max(0, upperWord.length - prefixLen)),
    };
  }, [view.currentWord, view.requiredPrefix]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isMyTurn) return;

    const trimmed = draft.trim();
    const validation = validateWordSubmission(
      trimmed,
      view.requiredPrefix,
      view.usedWords,
      locale,
    );

    if (!validation.ok) {
      sfx.wrong();
      setLocalError(validation.message);
      setErrorShakeKey((k) => k + 1);
      inputRef.current?.focus();
      return;
    }

    sfx.click();
    setLocalError(null);
    onAction({ type: 'SUBMIT_WORD', word: validation.normalized });
    setDraft('');
  };

  const upperPrefix = view.requiredPrefix.toUpperCase();
  const visibleError =
    localError ??
    (view.lastError && view.lastError.playerId === view.myPlayerId ? view.lastError.message : null);

  if (view.phase === 'finished' && view.outcome) {
    const winner = view.outcome.rankings[0];
    return (
      <div
        className="av-blitz-stage sk-root"
        style={{ width: '100%', maxWidth: '100%', boxSizing: 'border-box', overflowX: 'hidden' }}
      >
        <div style={{ textAlign: 'center', padding: '12px 8px 6px' }}>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              color: 'var(--av-amber)',
              fontWeight: 800,
              fontSize: '0.85rem',
              letterSpacing: '0.05em',
              textTransform: 'uppercase',
              marginBottom: 8,
            }}
          >
            <Trophy size={20} />
            <span>{isEn ? 'Sambung Kata Complete!' : 'Sambung Kata Selesai!'}</span>
          </div>
          <h2
            style={{
              margin: 0,
              fontFamily: 'var(--av-font-display)',
              fontSize: 'clamp(1.35rem, 5vw, 1.85rem)',
              color: 'var(--av-text)',
              wordBreak: 'break-word',
            }}
          >
            {isEn ? 'Last Survivor' : 'Pemenang Terakhir'}: {winner?.nickname ?? '-'}
          </h2>
          <div
            className="tabular"
            style={{
              marginTop: 8,
              display: 'inline-flex',
              flexWrap: 'wrap',
              justifyContent: 'center',
              gap: 12,
              fontSize: '0.8rem',
              color: 'var(--av-text-muted)',
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <Flame size={14} color="#FF9F1C" />
              {view.chainLength} {isEn ? 'chain' : 'rantai'}
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <Bomb size={14} color="#FF4D6D" />
              {view.explosionCount} {isEn ? 'booms' : 'ledakan'}
            </span>
            <span>
              {view.matchLetters === 2
                ? isEn
                  ? '2-Letter Mode'
                  : 'Mode 2 Huruf'
                : isEn
                  ? '1-Letter Mode'
                  : 'Mode 1 Huruf'}
            </span>
          </div>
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
                          {pRec.wordsSubmitted} {isEn ? 'words' : 'kata'}
                        </span>
                        {pRec.longestWord && (
                          <span style={{ color: '#67E8F9' }}>
                            {pRec.longestWord.toUpperCase()}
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
                    fontSize: '1.02rem',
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

  return (
    <div
      className="sk-root"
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
      <style>{`
        .sk-root * {
          box-sizing: border-box;
        }
        @keyframes sk-bomb-shake {
          0%, 100% { transform: translate3d(0, 0, 0) rotate(0deg); }
          15% { transform: translate3d(-6px, 2px, 0) rotate(-3deg); }
          30% { transform: translate3d(6px, -2px, 0) rotate(3deg); }
          45% { transform: translate3d(-5px, -1px, 0) rotate(-2deg); }
          60% { transform: translate3d(5px, 2px, 0) rotate(2deg); }
          75% { transform: translate3d(-2px, 1px, 0) rotate(-1deg); }
        }
        @keyframes sk-error-shake {
          0%, 100% { transform: translateX(0); }
          20% { transform: translateX(-6px); }
          40% { transform: translateX(6px); }
          60% { transform: translateX(-4px); }
          80% { transform: translateX(4px); }
        }
        @keyframes sk-word-pop {
          0% { transform: scale(0.88); opacity: 0.65; }
          65% { transform: scale(1.06); opacity: 1; }
          100% { transform: scale(1); opacity: 1; }
        }
        @keyframes sk-pulse-danger {
          0%, 100% { transform: scale(1); filter: drop-shadow(0 0 10px rgba(244, 63, 94, 0.55)); }
          50% { transform: scale(1.09); filter: drop-shadow(0 0 22px rgba(244, 63, 94, 0.95)); }
        }
        @keyframes sk-pulse-idle {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-3px); }
        }
        @keyframes sk-spark {
          0%, 100% { opacity: 1; transform: scale(1); }
          50% { opacity: 0.45; transform: scale(1.3); }
        }
        .sk-shake-bomb {
          animation: sk-bomb-shake 0.52s cubic-bezier(0.36, 0.07, 0.19, 0.97) both;
        }
        .sk-shake-error {
          animation: sk-error-shake 0.36s ease-in-out both;
        }
        .sk-word-pop {
          animation: sk-word-pop 0.28s cubic-bezier(0.22, 1, 0.36, 1) both;
        }
        .sk-bomb-danger {
          animation: sk-pulse-danger 0.48s ease-in-out infinite;
        }
        .sk-bomb-idle {
          animation: sk-pulse-idle 1.8s ease-in-out infinite;
        }
        .sk-spark-dot {
          animation: sk-spark 0.35s ease-in-out infinite;
        }
        .sk-history-scroll {
          display: flex;
          gap: 6px;
          overflow-x: auto;
          overflow-y: hidden;
          padding: 2px 2px 4px;
          scrollbar-width: none;
          -webkit-overflow-scrolling: touch;
          width: 100%;
          max-width: 100%;
        }
        .sk-history-scroll::-webkit-scrollbar {
          display: none;
        }
        .sk-players-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 8px;
          width: 100%;
        }
        @media (min-width: 560px) {
          .sk-players-grid {
            grid-template-columns: repeat(4, minmax(0, 1fr));
          }
        }
      `}</style>

      {/* Spectator / Eliminated Banner */}
      {(isSpectator || isEliminated) && (
        <div style={{ display: 'flex', justifyContent: 'center' }}>
          <span
            className="av-mini-pill"
            style={{
              padding: '6px 14px',
              fontSize: '0.78rem',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              background: isEliminated ? 'rgba(244, 63, 94, 0.16)' : undefined,
              borderColor: isEliminated ? 'rgba(244, 63, 94, 0.4)' : undefined,
              color: isEliminated ? '#FDA4AF' : undefined,
            }}
          >
            {isEliminated ? <Skull size={14} /> : <Eye size={14} />}
            {isEliminated
              ? isEn
                ? 'Eliminated — watching remaining players'
                : 'Tereliminasi — menonton sisa pemain'
              : isEn
                ? 'Spectating match'
                : 'Menonton pertandingan'}
          </span>
        </div>
      )}

      {/* Top HUD Bar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 8,
          padding: '10px 12px',
          borderRadius: 14,
          background: 'linear-gradient(135deg, #121A2E 0%, #0E1525 100%)',
          border: '1px solid var(--av-border-strong)',
          width: '100%',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              padding: '4px 10px',
              borderRadius: 999,
              fontSize: '0.75rem',
              fontWeight: 800,
              color: '#FDE047',
              background: 'rgba(250, 204, 21, 0.14)',
              border: '1px solid rgba(250, 204, 21, 0.35)',
              whiteSpace: 'nowrap',
            }}
          >
            <Flame size={13} />
            {view.chainLength}
          </span>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              padding: '4px 10px',
              borderRadius: 999,
              fontSize: '0.72rem',
              fontWeight: 700,
              color: '#67E8F9',
              background: 'rgba(0, 194, 255, 0.12)',
              border: '1px solid rgba(0, 194, 255, 0.3)',
              whiteSpace: 'nowrap',
            }}
          >
            <Zap size={12} />
            {view.matchLetters === 2
              ? isEn
                ? '2 Letters'
                : '2 Huruf'
              : isEn
                ? '1 Letter'
                : '1 Huruf'}
          </span>
        </div>

        <div
          className="tabular"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: '4px 10px',
            borderRadius: 999,
            fontSize: '0.82rem',
            fontWeight: 900,
            color: isDanger ? '#FFE4E6' : '#E2E8F0',
            background: isDanger ? 'rgba(244, 63, 94, 0.28)' : 'rgba(148, 163, 184, 0.14)',
            border: isDanger
              ? '1px solid rgba(244, 63, 94, 0.6)'
              : '1px solid rgba(148, 163, 184, 0.25)',
            whiteSpace: 'nowrap',
          }}
        >
          <Clock size={14} color={isDanger ? '#FB7185' : '#38BDF8'} />
          <span>{displaySeconds}s</span>
        </div>
      </div>

      {/* Arcade Bomb Centerpiece + Current Word */}
      <div
        key={`bomb-wrap-${bombShakeKey}`}
        className={bombShakeKey > 0 && explosionFlash ? 'sk-shake-bomb' : undefined}
        style={{
          position: 'relative',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 14,
          padding: '20px 14px 18px',
          borderRadius: 20,
          background: explosionFlash
            ? 'radial-gradient(circle at 50% 42%, rgba(244, 63, 94, 0.42) 0%, #1C1020 58%, #0E1525 100%)'
            : isDanger
              ? 'radial-gradient(circle at 50% 36%, rgba(244, 63, 94, 0.22) 0%, #161428 55%, #0D1424 100%)'
              : 'radial-gradient(circle at 50% 32%, rgba(255, 159, 28, 0.15) 0%, #111A30 58%, #0B1222 100%)',
          border: explosionFlash
            ? '2px solid rgba(244, 63, 94, 0.85)'
            : isDanger
              ? '2px solid rgba(244, 63, 94, 0.52)'
              : isMyTurn
                ? '2px solid rgba(0, 194, 255, 0.55)'
                : '1px solid var(--av-border-strong)',
          boxShadow: explosionFlash
            ? '0 0 36px rgba(244, 63, 94, 0.45)'
            : isMyTurn
              ? '0 0 28px rgba(0, 194, 255, 0.18), 0 12px 32px rgba(0, 0, 0, 0.35)'
              : '0 12px 32px rgba(0, 0, 0, 0.35)',
          transition: 'border-color 0.2s ease, box-shadow 0.2s ease',
          overflow: 'hidden',
          width: '100%',
        }}
      >
        {/* Active Turn Pill */}
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: '4px 12px',
            borderRadius: 999,
            fontSize: '0.76rem',
            fontWeight: 800,
            letterSpacing: '0.03em',
            background: isMyTurn
              ? 'linear-gradient(90deg, rgba(0, 194, 255, 0.25), rgba(16, 217, 160, 0.22))'
              : 'rgba(148, 163, 184, 0.14)',
            border: isMyTurn
              ? '1px solid rgba(0, 194, 255, 0.55)'
              : '1px solid rgba(148, 163, 184, 0.25)',
            color: isMyTurn ? '#7DD3FC' : '#CBD5E1',
            maxWidth: '100%',
          }}
        >
          <Sparkles size={13} />
          <span
            style={{
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {isMyTurn
              ? isEn
                ? 'YOUR TURN — TYPE FAST!'
                : 'GILIRANMU — KETIK CEPAT!'
              : activePlayer
                ? isEn
                  ? `${activePlayer.nickname}'s turn`
                  : `Giliran ${activePlayer.nickname}`
                : isEn
                  ? 'Waiting...'
                  : 'Menunggu...'}
          </span>
        </div>

        {/* Glowing Bomb Graphic */}
        <div
          style={{
            position: 'relative',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: 82,
            height: 82,
          }}
        >
          <div
            className={isDanger ? 'sk-bomb-danger' : 'sk-bomb-idle'}
            style={{
              width: 72,
              height: 72,
              borderRadius: '50%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: isDanger
                ? 'radial-gradient(circle at 35% 30%, #FB7185 0%, #BE123C 52%, #4C0519 100%)'
                : 'radial-gradient(circle at 35% 30%, #475569 0%, #1E293B 55%, #090D16 100%)',
              border: isDanger
                ? '2px solid rgba(254, 205, 211, 0.65)'
                : '2px solid rgba(251, 191, 36, 0.45)',
              boxShadow: isDanger
                ? '0 0 28px rgba(244, 63, 94, 0.65), inset 0 -6px 12px rgba(0,0,0,0.45)'
                : '0 0 22px rgba(251, 191, 36, 0.2), inset 0 -6px 12px rgba(0,0,0,0.55)',
            }}
          >
            <Bomb size={34} color={isDanger ? '#FFF1F2' : '#FBBF24'} strokeWidth={2.2} />
          </div>
          {/* Glowing Spark */}
          <span
            className="sk-spark-dot"
            style={{
              position: 'absolute',
              top: 3,
              right: 12,
              width: 14,
              height: 14,
              borderRadius: '50%',
              background: isDanger ? '#FB7185' : '#FDE047',
              boxShadow: isDanger
                ? '0 0 14px 4px rgba(244, 63, 94, 0.9)'
                : '0 0 12px 3px rgba(250, 204, 21, 0.85)',
            }}
          />
        </div>

        {/* Last Explosion Notice */}
        {explosionFlash && view.lastExplosion && (
          <div
            style={{
              fontSize: '0.8rem',
              fontWeight: 800,
              color: '#FFE4E6',
              background: 'rgba(244, 63, 94, 0.35)',
              border: '1px solid rgba(254, 205, 211, 0.45)',
              borderRadius: 999,
              padding: '4px 12px',
              textAlign: 'center',
            }}
          >
            {isEn
              ? `BOOM! ${view.lastExplosion.nickname} lost a heart`
              : `DUAR! ${view.lastExplosion.nickname} kehilangan 1 nyawa`}
          </div>
        )}

        {/* Current Word with Glowing Required Suffix */}
        <div
          key={`word-${wordPopKey}`}
          className="sk-word-pop"
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 6,
            width: '100%',
            padding: '0 4px',
          }}
        >
          <span
            style={{
              fontSize: '0.7rem',
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: '0.1em',
              color: 'var(--av-text-muted)',
            }}
          >
            {isEn ? 'Current Word' : 'Kata Saat Ini'}
          </span>

          <div
            style={{
              fontFamily: 'var(--av-font-display)',
              fontSize: 'clamp(1.75rem, 8.5vw, 2.85rem)',
              fontWeight: 900,
              letterSpacing: '0.09em',
              lineHeight: 1.1,
              textAlign: 'center',
              wordBreak: 'break-all',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexWrap: 'wrap',
              gap: 2,
            }}
          >
            <span style={{ color: '#F8FAFC' }}>{currentWordParts.head}</span>
            <span
              style={{
                display: 'inline-block',
                padding: '2px 8px',
                borderRadius: 10,
                color: '#0F172A',
                background: 'linear-gradient(135deg, #FBBF24 0%, #38BDF8 100%)',
                boxShadow:
                  '0 0 18px rgba(251, 191, 36, 0.55), 0 0 28px rgba(56, 189, 248, 0.35)',
              }}
            >
              {currentWordParts.tail}
            </span>
          </div>

          <span
            style={{
              fontSize: '0.78rem',
              color: '#94A3B8',
              fontWeight: 600,
            }}
          >
            {isEn ? 'Next word must start with ' : 'Kata berikutnya harus diawali '}
            <strong style={{ color: '#FBBF24', letterSpacing: '0.06em' }}>{upperPrefix}</strong>
          </span>
        </div>

        {/* Glowing Fuse Progress Bar */}
        <div
          style={{
            width: '100%',
            height: 10,
            borderRadius: 999,
            background: 'rgba(15, 23, 42, 0.9)',
            border: '1px solid rgba(148, 163, 184, 0.22)',
            overflow: 'hidden',
            position: 'relative',
          }}
        >
          <div
            style={{
              height: '100%',
              width: `${Math.max(0, Math.min(100, fuseRatio * 100))}%`,
              borderRadius: 999,
              background: isDanger
                ? 'linear-gradient(90deg, #FB7185 0%, #F43F5E 55%, #E11D48 100%)'
                : 'linear-gradient(90deg, #10D9A0 0%, #FBBF24 65%, #F97316 100%)',
              boxShadow: isDanger
                ? '0 0 16px rgba(244, 63, 94, 0.85)'
                : '0 0 12px rgba(251, 191, 36, 0.5)',
              transition: 'width 60ms linear, background 0.2s ease',
            }}
          />
        </div>
      </div>

      {/* Input + Submit Form */}
      <form
        onSubmit={handleSubmit}
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
          width: '100%',
        }}
      >
        <div
          style={{
            display: 'flex',
            gap: 8,
            width: '100%',
            minWidth: 0,
          }}
        >
          <input
            ref={inputRef}
            type="text"
            value={draft}
            disabled={!isMyTurn}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            enterKeyHint="send"
            onChange={(e) => {
              setDraft(e.target.value);
              if (localError) setLocalError(null);
            }}
            placeholder={
              isMyTurn
                ? isEn
                  ? `Start with "${upperPrefix}"...`
                  : `Mulai dengan "${upperPrefix}"...`
                : isEn
                  ? `Waiting for ${activePlayer?.nickname ?? 'turn'}...`
                  : `Menunggu ${activePlayer?.nickname ?? 'giliran'}...`
            }
            style={{
              flex: 1,
              minWidth: 0,
              height: 48,
              padding: '0 14px',
              borderRadius: 14,
              fontSize: '1rem',
              fontWeight: 700,
              letterSpacing: '0.03em',
              color: '#F8FAFC',
              background: isMyTurn ? '#0F172A' : 'rgba(15, 23, 42, 0.55)',
              border: visibleError
                ? '2px solid rgba(244, 63, 94, 0.85)'
                : isMyTurn
                  ? '2px solid rgba(0, 194, 255, 0.6)'
                  : '1px solid rgba(148, 163, 184, 0.25)',
              outline: 'none',
              boxShadow: isMyTurn ? '0 0 18px rgba(0, 194, 255, 0.14)' : 'none',
            }}
          />
          <ArcadeButton
            type="submit"
            variant={isMyTurn ? 'cyan' : 'secondary'}
            disabled={!isMyTurn || draft.trim().length === 0}
            silent
            style={{
              height: 48,
              padding: '0 16px',
              flexShrink: 0,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              whiteSpace: 'nowrap',
            }}
          >
            <Send size={16} />
            <span>{isEn ? 'Submit' : 'Kirim'}</span>
          </ArcadeButton>
        </div>

        {/* Inline Error Shake Pill */}
        {visibleError && (
          <div
            key={`err-${errorShakeKey}`}
            className="sk-shake-error"
            role="alert"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              alignSelf: 'flex-start',
              padding: '5px 12px',
              borderRadius: 999,
              fontSize: '0.78rem',
              fontWeight: 700,
              color: '#FFE4E6',
              background: 'rgba(244, 63, 94, 0.24)',
              border: '1px solid rgba(244, 63, 94, 0.58)',
              maxWidth: '100%',
            }}
          >
            <AlertCircle size={14} color="#FB7185" style={{ flexShrink: 0 }} />
            <span style={{ wordBreak: 'break-word' }}>{visibleError}</span>
          </div>
        )}
      </form>

      {/* Scrolling Word Chain History Pills */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 6,
          padding: '8px 10px',
          borderRadius: 14,
          background: 'rgba(15, 23, 42, 0.65)',
          border: '1px solid rgba(148, 163, 184, 0.16)',
          width: '100%',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: '0.68rem',
            fontWeight: 700,
            textTransform: 'uppercase',
            letterSpacing: '0.08em',
            color: 'var(--av-text-muted)',
          }}
        >
          <span>{isEn ? 'Word Chain' : 'Rantai Kata'}</span>
          <span className="tabular">
            {view.usedWords.length} {isEn ? 'used' : 'kata'}
          </span>
        </div>
        <div ref={historyScrollRef} className="sk-history-scroll">
          {view.history.map((entry, idx) => {
            const isLatest = idx === view.history.length - 1;
            return (
              <div
                key={`${entry.word}-${entry.chainIndex}-${idx}`}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  padding: '4px 10px',
                  borderRadius: 999,
                  flexShrink: 0,
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  whiteSpace: 'nowrap',
                  background: isLatest
                    ? 'rgba(251, 191, 36, 0.2)'
                    : entry.isStarter
                      ? 'rgba(56, 189, 248, 0.14)'
                      : 'rgba(148, 163, 184, 0.12)',
                  border: isLatest
                    ? '1px solid rgba(251, 191, 36, 0.5)'
                    : entry.isStarter
                      ? '1px solid rgba(56, 189, 248, 0.3)'
                      : '1px solid rgba(148, 163, 184, 0.18)',
                  color: isLatest ? '#FEF08A' : entry.isStarter ? '#7DD3FC' : '#E2E8F0',
                }}
              >
                <span>{entry.word.toUpperCase()}</span>
                {entry.points > 0 && (
                  <span
                    className="tabular"
                    style={{ fontSize: '0.68rem', color: '#34D399', fontWeight: 800 }}
                  >
                    +{entry.points}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Responsive Player Heart Cards */}
      <div className="sk-players-grid">
        {view.players.map((player) => {
          const isTurn = player.playerId === view.activePlayerId && view.phase === 'playing';
          const isSelf = player.playerId === view.myPlayerId;
          return (
            <div
              key={player.playerId}
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
                padding: '9px 10px',
                borderRadius: 14,
                minWidth: 0,
                opacity: player.alive ? 1 : 0.45,
                background: isTurn
                  ? isDanger
                    ? 'linear-gradient(135deg, rgba(244, 63, 94, 0.24), rgba(15, 23, 42, 0.95))'
                    : 'linear-gradient(135deg, rgba(251, 191, 36, 0.2), rgba(15, 23, 42, 0.95))'
                  : 'rgba(15, 23, 42, 0.72)',
                border: isTurn
                  ? isDanger
                    ? '1.5px solid rgba(244, 63, 94, 0.75)'
                    : '1.5px solid rgba(251, 191, 36, 0.7)'
                  : isSelf
                    ? '1px solid rgba(0, 194, 255, 0.42)'
                    : '1px solid rgba(148, 163, 184, 0.16)',
                boxShadow: isTurn
                  ? isDanger
                    ? '0 0 18px rgba(244, 63, 94, 0.35)'
                    : '0 0 16px rgba(251, 191, 36, 0.22)'
                  : 'none',
                transition: 'border-color 0.2s ease, box-shadow 0.2s ease, opacity 0.2s ease',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
                <div style={{ position: 'relative', flexShrink: 0 }}>
                  <Avatar config={player.avatarConfig} size={30} isBot={player.isBot} />
                  {isTurn && (
                    <span
                      style={{
                        position: 'absolute',
                        bottom: -3,
                        right: -4,
                        width: 15,
                        height: 15,
                        borderRadius: '50%',
                        background: isDanger ? '#F43F5E' : '#FBBF24',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        boxShadow: '0 0 8px rgba(0,0,0,0.4)',
                      }}
                    >
                      <Bomb size={9} color="#0F172A" strokeWidth={2.5} />
                    </span>
                  )}
                </div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div
                    style={{
                      fontSize: '0.78rem',
                      fontWeight: 800,
                      color: isTurn ? '#FEF08A' : '#F1F5F9',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {player.nickname}
                  </div>
                  <div
                    className="tabular"
                    style={{
                      fontSize: '0.7rem',
                      fontWeight: 700,
                      color: '#67E8F9',
                    }}
                  >
                    {player.score} pts
                  </div>
                </div>
              </div>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 4,
                }}
              >
                <div
                  aria-label={`${player.hearts} hearts`}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}
                >
                  {[0, 1, 2].map((heartIdx) => {
                    const filled = heartIdx < player.hearts;
                    return (
                      <Heart
                        key={heartIdx}
                        size={13}
                        fill={filled ? '#FB7185' : 'transparent'}
                        color={filled ? '#FB7185' : '#475569'}
                        strokeWidth={2.2}
                      />
                    );
                  })}
                </div>
                {!player.alive && (
                  <span
                    style={{
                      fontSize: '0.62rem',
                      fontWeight: 800,
                      color: '#FB7185',
                      textTransform: 'uppercase',
                      letterSpacing: '0.04em',
                    }}
                  >
                    OUT
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
