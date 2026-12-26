'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArcadeButton, Avatar, sfx } from '@arenaverse/ui';
import {
  AlertTriangle,
  Check,
  Clock,
  Eye,
  EyeOff,
  FastForward,
  Flame,
  Mic,
  Moon,
  Shield,
  SkipForward,
  Sparkles,
  Sun,
  Sunrise,
  Target,
  Trophy,
  UserX,
  Users,
  Vote,
} from 'lucide-react';
import type {
  WerewolfAction,
  WerewolfPlayerView,
  WerewolfPublicPlayer,
  WerewolfRole,
} from './core';

export interface WerewolfMiniStageProps {
  view: WerewolfPlayerView;
  locale: 'id' | 'en';
  isSpectator?: boolean;
  onAction: (action: WerewolfAction) => void;
  onReplay?: () => void;
  onExit?: () => void;
  exitLabel?: string;
}

interface RoleMeta {
  label: string;
  desc: string;
  color: string;
  bg: string;
  border: string;
  icon: React.ReactNode;
}

function getRoleMeta(role: WerewolfRole, locale: 'id' | 'en'): RoleMeta {
  const isEn = locale === 'en';
  switch (role) {
    case 'werewolf':
      return {
        label: 'Werewolf',
        desc: isEn
          ? 'Pick a villager to ambush at night. Blend in during the day.'
          : 'Pilih warga untuk disergap malam ini. Menyamar saat siang.',
        color: '#FF758F',
        bg: 'rgba(255, 77, 109, 0.16)',
        border: 'rgba(255, 77, 109, 0.45)',
        icon: <Moon size={16} />,
      };
    case 'seer':
      return {
        label: isEn ? 'Seer' : 'Peramal',
        desc: isEn
          ? 'Inspect one alive player each night to uncover Werewolves.'
          : 'Periksa satu pemain hidup tiap malam untuk mengungkap Werewolf.',
        color: '#A78BFA',
        bg: 'rgba(139, 92, 246, 0.16)',
        border: 'rgba(139, 92, 246, 0.48)',
        icon: <Eye size={16} />,
      };
    case 'doctor':
      return {
        label: isEn ? 'Doctor' : 'Tabib',
        desc: isEn
          ? 'Protect one alive player (or yourself) from tonight’s attack.'
          : 'Lindungi satu pemain hidup (atau dirimu) dari serangan malam ini.',
        color: '#2CE6B2',
        bg: 'rgba(16, 217, 160, 0.16)',
        border: 'rgba(16, 217, 160, 0.45)',
        icon: <Shield size={16} />,
      };
    case 'villager':
      return {
        label: isEn ? 'Villager' : 'Warga',
        desc: isEn
          ? 'Debate by voice and vote out the Werewolves hiding among you.'
          : 'Berdiskusi lewat suara dan usir Werewolf yang bersembunyi di desa.',
        color: '#FCD34D',
        bg: 'rgba(250, 204, 21, 0.14)',
        border: 'rgba(250, 204, 21, 0.4)',
        icon: <Users size={16} />,
      };
  }
}

function getPhaseLabel(phase: WerewolfPlayerView['phase'], locale: 'id' | 'en'): string {
  const isEn = locale === 'en';
  switch (phase) {
    case 'night':
      return isEn ? 'Midnight' : 'Tengah Malam';
    case 'dawn_reveal':
      return isEn ? 'Dawn Breaks' : 'Fajar Menyingsing';
    case 'day_discuss':
      return isEn ? 'Town Square' : 'Diskusi Desa';
    case 'day_vote':
      return isEn ? 'Village Vote' : 'Voting Desa';
    case 'finished':
      return isEn ? 'Finished' : 'Selesai';
  }
}

const STAR_COORDS = [
  { left: '8%', top: '12%', size: 2, opacity: 0.7 },
  { left: '22%', top: '7%', size: 1.5, opacity: 0.5 },
  { left: '38%', top: '18%', size: 2, opacity: 0.45 },
  { left: '54%', top: '9%', size: 2.5, opacity: 0.75 },
  { left: '71%', top: '15%', size: 1.5, opacity: 0.55 },
  { left: '86%', top: '11%', size: 2, opacity: 0.8 },
  { left: '92%', top: '26%', size: 1.5, opacity: 0.4 },
  { left: '14%', top: '31%', size: 1.5, opacity: 0.35 },
];

export function WerewolfMiniStage({
  view,
  locale,
  isSpectator = false,
  onAction,
  onReplay,
  onExit,
  exitLabel,
}: WerewolfMiniStageProps) {
  const isEn = locale === 'en';
  const [roleRevealed, setRoleRevealed] = useState(false);

  const prevPhaseRef = useRef<WerewolfPlayerView['phase']>(view.phase);
  const prevReportCountRef = useRef<number>(view.seerReports.length);
  const victoryPlayedRef = useRef(false);

  const me = useMemo(
    () => (view.myPlayerId ? view.players.find((p) => p.playerId === view.myPlayerId) ?? null : null),
    [view.myPlayerId, view.players],
  );
  const effectiveSpectator = isSpectator || !me || !me.alive;

  const isNight = view.phase === 'night';
  const isDawn = view.phase === 'dawn_reveal';
  const isDiscuss = view.phase === 'day_discuss';
  const isVote = view.phase === 'day_vote';

  const secs = Math.ceil(view.phaseRemainingMs / 1000);
  const timerUrgent = secs <= 5 && view.phase !== 'finished' && view.phase !== 'dawn_reveal';

  const packmateNames = useMemo(() => {
    if (view.myRole !== 'werewolf' || view.packmateIds.length === 0) return [];
    const set = new Set(view.packmateIds);
    return view.players.filter((p) => set.has(p.playerId)).map((p) => p.nickname);
  }, [view.myRole, view.packmateIds, view.players]);

  const playerById = useMemo(() => {
    const map = new Map<string, WerewolfPublicPlayer>();
    for (const p of view.players) map.set(p.playerId, p);
    return map;
  }, [view.players]);

  // SFX transitions
  useEffect(() => {
    const prev = prevPhaseRef.current;
    if (prev !== view.phase) {
      if (view.phase === 'dawn_reveal') {
        if (view.lastNightSaved) {
          sfx.correct();
        } else if (view.lastNightKilledId) {
          sfx.capture();
        } else {
          sfx.click();
        }
      } else if (view.phase === 'night' && prev === 'day_vote') {
        if (view.lastDayWasTie) {
          sfx.wrong();
        } else if (view.lastDayEliminatedId) {
          sfx.capture();
        }
      } else if (view.phase === 'finished' && !victoryPlayedRef.current) {
        victoryPlayedRef.current = true;
        sfx.victory();
      }
      if (view.phase !== 'finished') {
        victoryPlayedRef.current = false;
      }
      prevPhaseRef.current = view.phase;
    }
  }, [
    view.phase,
    view.lastNightSaved,
    view.lastNightKilledId,
    view.lastDayWasTie,
    view.lastDayEliminatedId,
  ]);

  // Seer finding a Werewolf triggers a positive cue
  useEffect(() => {
    if (view.myRole === 'seer' && view.seerReports.length > prevReportCountRef.current) {
      const latest = view.seerReports[view.seerReports.length - 1];
      if (latest?.isWerewolf) {
        sfx.correct();
      } else {
        sfx.click();
      }
    }
    prevReportCountRef.current = view.seerReports.length;
  }, [view.myRole, view.seerReports]);

  const handleAction = (action: WerewolfAction) => {
    sfx.click();
    onAction(action);
  };

  // Atmospheric dual-theme background & borders
  const sceneStyle: React.CSSProperties = isNight
    ? {
        background:
          'radial-gradient(120% 70% at 80% 0%, rgba(56, 189, 248, 0.16) 0%, transparent 55%), linear-gradient(170deg, #070d1f 0%, #0d1f36 52%, #0f2c3f 100%)',
        border: '1px solid rgba(99, 179, 237, 0.28)',
        boxShadow: 'inset 0 1px 0 rgba(186, 230, 253, 0.14), 0 12px 32px rgba(2, 6, 23, 0.55)',
      }
    : isDawn
      ? {
          background:
            'radial-gradient(110% 70% at 50% 100%, rgba(251, 146, 60, 0.28) 0%, transparent 58%), linear-gradient(175deg, #1b1730 0%, #3b243f 55%, #6e3c36 100%)',
          border: '1px solid rgba(251, 146, 60, 0.36)',
          boxShadow: 'inset 0 1px 0 rgba(254, 215, 170, 0.18), 0 12px 32px rgba(15, 10, 22, 0.5)',
        }
      : {
          // Warm Lantern Town Square (day_discuss / day_vote)
          background:
            'radial-gradient(100% 60% at 20% 0%, rgba(251, 191, 36, 0.18) 0%, transparent 55%), radial-gradient(90% 60% at 85% 5%, rgba(249, 115, 22, 0.16) 0%, transparent 55%), linear-gradient(172deg, #1c1410 0%, #2a1d14 55%, #342317 100%)',
          border: '1px solid rgba(251, 191, 36, 0.28)',
          boxShadow: 'inset 0 1px 0 rgba(254, 243, 199, 0.14), 0 12px 32px rgba(12, 8, 5, 0.5)',
        };

  // === FINISHED PODIUM ===
  if (view.phase === 'finished' && view.outcome) {
    const villageWon = view.winnerTeam === 'village';
    const winnerColor = villageWon ? '#2CE6B2' : '#FF758F';
    const winnerTitle = villageWon
      ? isEn
        ? 'Village Wins!'
        : 'Warga Desa Menang!'
      : isEn
        ? 'Werewolves Win!'
        : 'Werewolf Menang!';

    return (
      <div
        className="av-blitz-stage"
        style={{
          width: '100%',
          maxWidth: '100%',
          overflowX: 'hidden',
          padding: 16,
          borderRadius: 20,
          boxSizing: 'border-box',
          background: villageWon
            ? 'radial-gradient(100% 65% at 50% 0%, rgba(16, 217, 160, 0.18) 0%, transparent 60%), linear-gradient(175deg, #0d1d22 0%, #111827 100%)'
            : 'radial-gradient(100% 65% at 50% 0%, rgba(255, 77, 109, 0.2) 0%, transparent 60%), linear-gradient(175deg, #1f1019 0%, #111827 100%)',
          border: `1px solid ${villageWon ? 'rgba(16, 217, 160, 0.38)' : 'rgba(255, 77, 109, 0.42)'}`,
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
        }}
      >
        <div style={{ textAlign: 'center', padding: '6px 0' }}>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              color: winnerColor,
              fontWeight: 800,
              fontSize: '0.84rem',
              textTransform: 'uppercase',
              letterSpacing: '0.06em',
              marginBottom: 6,
            }}
          >
            <Trophy size={18} />
            <span>{isEn ? 'Werewolf Mini Complete' : 'Werewolf Mini Selesai'}</span>
          </div>
          <h2
            style={{
              margin: 0,
              fontFamily: 'var(--av-font-display)',
              fontSize: 'clamp(1.35rem, 5vw, 1.85rem)',
              color: '#f8fafc',
            }}
          >
            {winnerTitle}
          </h2>
          <p style={{ margin: '6px 0 0', fontSize: '0.88rem', color: 'var(--av-text-muted)' }}>
            {view.lastEvent}
          </p>
        </div>

        {/* All Roles Revealed Podium */}
        <div className="av-podium-list" style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 8 }}>
          {view.outcome.rankings.map((r) => {
            const pRec = playerById.get(r.playerId);
            const roleMeta = pRec?.revealedRole ? getRoleMeta(pRec.revealedRole, locale) : null;
            const isWinner = view.winnerPlayerIds.includes(r.playerId);
            return (
              <div
                key={r.playerId}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  padding: '10px 12px',
                  borderRadius: 14,
                  background: isWinner ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.55)',
                  border: isWinner
                    ? `1px solid ${winnerColor}55`
                    : '1px solid rgba(255,255,255,0.08)',
                  minWidth: 0,
                }}
              >
                <span
                  className="tabular"
                  style={{
                    width: 24,
                    fontWeight: 800,
                    fontSize: '0.85rem',
                    color: r.rank === 1 ? '#FCD34D' : 'var(--av-text-dim)',
                    textAlign: 'center',
                    flexShrink: 0,
                  }}
                >
                  #{r.rank}
                </span>
                {pRec && <Avatar config={pRec.avatarConfig} size={32} isBot={pRec.isBot} />}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div
                    style={{
                      fontWeight: 700,
                      fontSize: '0.9rem',
                      color: '#f8fafc',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {r.nickname}
                  </div>
                  <div style={{ fontSize: '0.73rem', color: 'var(--av-text-dim)' }}>
                    {pRec?.alive
                      ? isEn
                        ? 'Survived'
                        : 'Bertahan'
                      : isEn
                        ? `Out round ${pRec?.eliminatedRound ?? '?'}`
                        : `Gugur ronde ${pRec?.eliminatedRound ?? '?'}`}
                  </div>
                </div>
                {roleMeta && (
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      padding: '4px 9px',
                      borderRadius: 999,
                      fontSize: '0.72rem',
                      fontWeight: 800,
                      color: roleMeta.color,
                      background: roleMeta.bg,
                      border: `1px solid ${roleMeta.border}`,
                      flexShrink: 0,
                    }}
                  >
                    {roleMeta.icon}
                    <span>{roleMeta.label}</span>
                  </span>
                )}
              </div>
            );
          })}
        </div>

        {(onReplay || onExit) && (
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap', marginTop: 4 }}>
            {onReplay && (
              <ArcadeButton variant="primary" onClick={onReplay}>
                <Sparkles size={15} />
                {isEn ? 'Play Again' : 'Main Lagi'}
              </ArcadeButton>
            )}
            {onExit && (
              <ArcadeButton variant="secondary" onClick={onExit}>
                {exitLabel ?? (isEn ? 'Exit' : 'Keluar')}
              </ArcadeButton>
            )}
          </div>
        )}
      </div>
    );
  }

  const canActNight =
    !effectiveSpectator &&
    isNight &&
    Boolean(view.myRole && view.myRole !== 'villager') &&
    !view.myHasActedNight;
  const canSuspect = !effectiveSpectator && isDiscuss;
  const canVote = !effectiveSpectator && isVote && !view.myHasVotedDay;
  const myRoleMeta = view.myRole ? getRoleMeta(view.myRole, locale) : null;

  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        maxWidth: '100%',
        overflowX: 'hidden',
        boxSizing: 'border-box',
        borderRadius: 20,
        padding: 14,
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
        transition: 'background 650ms ease, border-color 450ms ease, box-shadow 450ms ease',
        ...sceneStyle,
      }}
    >
      {/* Subtle twinkling star field during night */}
      {isNight && (
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            inset: 0,
            pointerEvents: 'none',
            borderRadius: 20,
            overflow: 'hidden',
          }}
        >
          {STAR_COORDS.map((star, idx) => (
            <span
              key={idx}
              style={{
                position: 'absolute',
                left: star.left,
                top: star.top,
                width: star.size,
                height: star.size,
                borderRadius: '50%',
                background: '#e0f2fe',
                opacity: star.opacity,
                boxShadow: '0 0 6px rgba(186, 230, 253, 0.9)',
              }}
            />
          ))}
        </div>
      )}

      {/* Atmospheric Header Bar */}
      <div
        style={{
          position: 'relative',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
          <div
            style={{
              width: 38,
              height: 38,
              borderRadius: 12,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              background: isNight
                ? 'rgba(56, 189, 248, 0.16)'
                : isDawn
                  ? 'rgba(251, 146, 60, 0.22)'
                  : 'rgba(251, 191, 36, 0.18)',
              border: isNight
                ? '1px solid rgba(125, 211, 252, 0.42)'
                : isDawn
                  ? '1px solid rgba(253, 186, 116, 0.45)'
                  : '1px solid rgba(252, 211, 77, 0.4)',
              boxShadow: isNight
                ? '0 0 18px rgba(56, 189, 248, 0.28)'
                : '0 0 18px rgba(251, 191, 36, 0.22)',
              color: isNight ? '#bae6fd' : isDawn ? '#fdba74' : '#fde68a',
            }}
          >
            {isNight ? <Moon size={20} /> : isDawn ? <Sunrise size={20} /> : <Flame size={20} />}
          </div>
          <div style={{ minWidth: 0 }}>
            <div
              style={{
                fontFamily: 'var(--av-font-display)',
                fontWeight: 800,
                fontSize: '1.02rem',
                color: '#f8fafc',
                lineHeight: 1.15,
              }}
            >
              {getPhaseLabel(view.phase, locale)}
            </div>
            <div style={{ fontSize: '0.73rem', color: isNight ? '#93c5fd' : '#fcd34d' }}>
              {isEn ? `Round ${view.round}` : `Ronde ${view.round}`}
              {isNight && view.nightTotalActiveCount > 0 && (
                <span>
                  {' '}
                  · {view.nightCompletedCount}/{view.nightTotalActiveCount}{' '}
                  {isEn ? 'ready' : 'aksi'}
                </span>
              )}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
          {effectiveSpectator && (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                padding: '4px 9px',
                borderRadius: 999,
                fontSize: '0.72rem',
                fontWeight: 800,
                background: 'rgba(148, 163, 184, 0.16)',
                border: '1px solid rgba(148, 163, 184, 0.35)',
                color: '#cbd5e1',
              }}
            >
              <Eye size={13} />
              {!isSpectator && me && !me.alive
                ? isEn
                  ? 'Eliminated · Ghost'
                  : 'Gugur · Penonton'
                : isEn
                  ? 'Spectator'
                  : 'Penonton'}
            </span>
          )}
          <span
            className="tabular"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              padding: '5px 10px',
              borderRadius: 999,
              fontSize: '0.82rem',
              fontWeight: 800,
              background: timerUrgent ? 'rgba(255, 77, 109, 0.22)' : 'rgba(15, 23, 42, 0.55)',
              border: timerUrgent
                ? '1px solid rgba(255, 77, 109, 0.6)'
                : '1px solid rgba(255, 255, 255, 0.16)',
              color: timerUrgent ? '#fda4af' : '#f8fafc',
            }}
          >
            <Clock size={14} />
            {secs}s
          </span>
        </div>
      </div>

      {/* Dawn Announcement Banner */}
      {isDawn && (
        <div
          style={{
            position: 'relative',
            borderRadius: 14,
            padding: '14px 16px',
            background: view.lastNightSaved
              ? 'rgba(16, 217, 160, 0.14)'
              : view.lastNightKilledId
                ? 'rgba(255, 77, 109, 0.16)'
                : 'rgba(251, 191, 36, 0.12)',
            border: view.lastNightSaved
              ? '1px solid rgba(16, 217, 160, 0.45)'
              : view.lastNightKilledId
                ? '1px solid rgba(255, 77, 109, 0.45)'
                : '1px solid rgba(251, 191, 36, 0.38)',
            display: 'flex',
            alignItems: 'center',
            gap: 10,
          }}
        >
          <div style={{ flexShrink: 0, color: view.lastNightSaved ? '#2CE6B2' : view.lastNightKilledId ? '#FF758F' : '#FCD34D' }}>
            {view.lastNightSaved ? <Shield size={22} /> : view.lastNightKilledId ? <UserX size={22} /> : <Sun size={22} />}
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: '0.7rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'rgba(255,255,255,0.75)' }}>
              {isEn ? 'Morning Report' : 'Kabar Pagi'}
            </div>
            <div style={{ fontFamily: 'var(--av-font-display)', fontWeight: 800, fontSize: '1rem', color: '#fff', overflowWrap: 'anywhere' }}>
              {view.dawnMessage || view.lastEvent}
            </div>
          </div>
        </div>
      )}

      {/* Event / Day Recap Strip */}
      {!isDawn && (
        <div
          style={{
            position: 'relative',
            borderRadius: 11,
            padding: '8px 11px',
            background: 'rgba(0, 0, 0, 0.28)',
            border: '1px solid rgba(255, 255, 255, 0.1)',
            fontSize: '0.8rem',
            color: '#e2e8f0',
            lineHeight: 1.35,
          }}
        >
          {view.lastEvent}
        </div>
      )}

      {/* Voice PTT (V) Tip Pill during day_discuss */}
      {isDiscuss && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            flexWrap: 'wrap',
            padding: '8px 11px',
            borderRadius: 12,
            background: 'rgba(251, 191, 36, 0.12)',
            border: '1px solid rgba(251, 191, 36, 0.35)',
          }}
        >
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: '0.79rem', color: '#fef3c7', fontWeight: 700 }}>
            <Mic size={15} style={{ color: '#fbbf24', flexShrink: 0 }} />
            <span>
              {isEn ? 'Voice Debate — Hold ' : 'Debat Suara — Tahan '}
              <kbd
                style={{
                  display: 'inline-block',
                  padding: '1px 6px',
                  borderRadius: 5,
                  background: 'rgba(15, 23, 42, 0.75)',
                  border: '1px solid rgba(252, 211, 77, 0.5)',
                  color: '#fde68a',
                  fontSize: '0.76rem',
                  fontWeight: 800,
                }}
              >
                V
              </kbd>
              {isEn ? ' to talk' : ' untuk bicara'}
            </span>
          </div>

          {!effectiveSpectator && (
            <ArcadeButton
              variant={view.myReadyToVote ? 'emerald' : 'primary'}
              size="sm"
              disabled={view.myReadyToVote}
              silent
              onClick={() => handleAction({ type: 'SKIP_DISCUSS' })}
            >
              {view.myReadyToVote ? <Check size={14} /> : <FastForward size={14} />}
              <span>
                {view.myReadyToVote
                  ? isEn
                    ? `Ready (${view.skipDiscussReadyCount}/${view.skipDiscussNeededCount})`
                    : `Siap (${view.skipDiscussReadyCount}/${view.skipDiscussNeededCount})`
                  : isEn
                    ? `Vote Now (${view.skipDiscussReadyCount}/${view.skipDiscussNeededCount})`
                    : `Langsung Vote (${view.skipDiscussReadyCount}/${view.skipDiscussNeededCount})`}
              </span>
            </ArcadeButton>
          )}
        </div>
      )}

      {/* Secret Role Card (Tap to Reveal / Hide) */}
      {myRoleMeta && view.myRole && (
        <button
          type="button"
          onClick={() => {
            sfx.click();
            setRoleRevealed((prev) => !prev);
          }}
          style={{
            position: 'relative',
            width: '100%',
            textAlign: 'left',
            borderRadius: 14,
            padding: '11px 13px',
            background: roleRevealed ? myRoleMeta.bg : 'rgba(15, 23, 42, 0.62)',
            border: roleRevealed
              ? `1px solid ${myRoleMeta.border}`
              : '1px dashed rgba(148, 163, 184, 0.42)',
            color: '#f8fafc',
            cursor: 'pointer',
            display: 'flex',
            flexDirection: 'column',
            gap: 5,
            transition: 'all 220ms ease',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: '0.78rem', fontWeight: 800, color: roleRevealed ? myRoleMeta.color : '#cbd5e1' }}>
              {roleRevealed ? myRoleMeta.icon : <EyeOff size={15} />}
              <span style={{ textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                {roleRevealed
                  ? myRoleMeta.label
                  : isEn
                    ? 'Secret Role — Tap to Reveal'
                    : 'Peran Rahasia — Ketuk untuk Lihat'}
              </span>
            </div>
            <span style={{ fontSize: '0.72rem', color: 'rgba(226,232,240,0.75)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              {roleRevealed ? <EyeOff size={13} /> : <Eye size={13} />}
              {roleRevealed ? (isEn ? 'Hide' : 'Tutup') : isEn ? 'Reveal' : 'Lihat'}
            </span>
          </div>
          {roleRevealed && (
            <>
              <div style={{ fontSize: '0.8rem', color: '#e2e8f0', lineHeight: 1.35 }}>
                {myRoleMeta.desc}
              </div>
              {packmateNames.length > 0 && (
                <div style={{ fontSize: '0.76rem', color: '#fda4af', fontWeight: 700, marginTop: 2 }}>
                  {isEn ? 'Packmate: ' : 'Rekan Werewolf: '}
                  {packmateNames.join(', ')}
                </div>
              )}
            </>
          )}
        </button>
      )}

      {/* Seer Private Report Log Box (ONLY visible to Seer) */}
      {view.myRole === 'seer' && (
        <div
          style={{
            position: 'relative',
            borderRadius: 14,
            padding: '10px 12px',
            background: 'rgba(76, 29, 149, 0.22)',
            border: '1px solid rgba(167, 139, 250, 0.4)',
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.73rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#c4b5fd' }}>
            <Eye size={14} />
            <span>{isEn ? 'Seer Private Visions' : 'Catatan Ramalan Pribadi'}</span>
          </div>
          {view.seerReports.length === 0 ? (
            <div style={{ fontSize: '0.78rem', color: 'rgba(221, 214, 254, 0.72)' }}>
              {isEn
                ? 'Inspect a player at night to record their aura here.'
                : 'Periksa pemain di malam hari untuk mencatat hasilnya di sini.'}
            </div>
          ) : (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {view.seerReports.map((rep) => (
                <span
                  key={rep.playerId}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    padding: '4px 9px',
                    borderRadius: 999,
                    fontSize: '0.74rem',
                    fontWeight: 700,
                    background: rep.isWerewolf
                      ? 'rgba(255, 77, 109, 0.22)'
                      : 'rgba(16, 217, 160, 0.16)',
                    border: rep.isWerewolf
                      ? '1px solid rgba(255, 77, 109, 0.5)'
                      : '1px solid rgba(16, 217, 160, 0.4)',
                    color: rep.isWerewolf ? '#fda4af' : '#6ee7b7',
                  }}
                >
                  <span>{rep.nickname}:</span>
                  <span>
                    {rep.isWerewolf
                      ? 'WEREWOLF'
                      : isEn
                        ? 'Safe'
                        : 'Aman'}
                  </span>
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Night Villager Sleep Notice */}
      {isNight && !effectiveSpectator && view.myRole === 'villager' && (
        <div
          style={{
            borderRadius: 12,
            padding: '10px 12px',
            background: 'rgba(15, 23, 42, 0.45)',
            border: '1px solid rgba(148, 163, 184, 0.2)',
            fontSize: '0.8rem',
            color: '#cbd5e1',
            textAlign: 'center',
          }}
        >
          {isEn
            ? 'The village sleeps while the Werewolf, Seer, and Doctor act...'
            : 'Warga tertidur sementara Werewolf, Peramal, dan Tabib beraksi...'}
        </div>
      )}

      {/* Player Avatar Card Grid (0px overflow on 390px mobile) */}
      <div
        style={{
          position: 'relative',
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))',
          gap: 10,
          width: '100%',
          minWidth: 0,
        }}
      >
        {view.players.map((p) => {
          const isMe = p.playerId === view.myPlayerId;
          const isPackmate = view.myRole === 'werewolf' && view.packmateIds.includes(p.playerId);
          const isNightSelected = isNight && view.myNightTargetId === p.playerId;
          const isMySuspect = view.mySuspectIds.includes(p.playerId);
          const isMyVote = isVote && view.myHasVotedDay && view.myDayVoteTargetId === p.playerId;
          const revealedMeta = p.revealedRole ? getRoleMeta(p.revealedRole, locale) : null;

          // Determine card action
          let actionLabel: string | null = null;
          let actionIcon: React.ReactNode = null;
          let actionVariant: 'danger' | 'secondary' | 'emerald' | 'primary' = 'secondary';
          let actionDisabled = false;
          let onCardAction: (() => void) | null = null;

          if (p.alive) {
            if (isNight && !effectiveSpectator && view.myRole && view.myRole !== 'villager') {
              if (view.myRole === 'werewolf' && !isMe && !isPackmate) {
                actionLabel = isNightSelected
                  ? isEn ? 'Targeted' : 'Dipilih'
                  : isEn ? 'Target' : 'Serang';
                actionIcon = isNightSelected ? <Check size={13} /> : <Target size={13} />;
                actionVariant = 'danger';
                actionDisabled = !canActNight;
                onCardAction = () => handleAction({ type: 'NIGHT_ACT', targetId: p.playerId });
              } else if (view.myRole === 'seer' && !isMe) {
                const alreadyChecked = view.seerReports.some((r) => r.playerId === p.playerId);
                actionLabel = isNightSelected
                  ? isEn ? 'Inspecting' : 'Diperiksa'
                  : alreadyChecked
                    ? isEn ? 'Checked' : 'Dicek'
                    : isEn ? 'Inspect' : 'Periksa';
                actionIcon = isNightSelected ? <Check size={13} /> : <Eye size={13} />;
                actionVariant = 'secondary';
                actionDisabled = !canActNight;
                onCardAction = () => handleAction({ type: 'NIGHT_ACT', targetId: p.playerId });
              } else if (view.myRole === 'doctor') {
                actionLabel = isNightSelected
                  ? isEn ? 'Protected' : 'Dilindungi'
                  : isEn ? 'Protect' : 'Lindungi';
                actionIcon = isNightSelected ? <Check size={13} /> : <Shield size={13} />;
                actionVariant = 'emerald';
                actionDisabled = !canActNight;
                onCardAction = () => handleAction({ type: 'NIGHT_ACT', targetId: p.playerId });
              }
            } else if (isDiscuss && canSuspect && !isMe) {
              actionLabel = isMySuspect
                ? isEn ? 'Suspected' : 'Dicurigai'
                : isEn ? 'Suspect' : 'Curiga';
              actionIcon = <AlertTriangle size={13} />;
              actionVariant = isMySuspect ? 'danger' : 'secondary';
              onCardAction = () => handleAction({ type: 'SUSPECT', targetId: p.playerId });
            } else if (isVote && !effectiveSpectator && !isMe) {
              actionLabel = isMyVote
                ? isEn ? 'Voted' : 'Dipilih'
                : isEn ? 'Vote' : 'Vote';
              actionIcon = isMyVote ? <Check size={13} /> : <Vote size={13} />;
              actionVariant = isMyVote ? 'primary' : 'danger';
              actionDisabled = !canVote;
              onCardAction = () => handleAction({ type: 'VOTE_LYNCH', targetId: p.playerId });
            }
          }

          return (
            <div
              key={p.playerId}
              style={{
                position: 'relative',
                minWidth: 0,
                borderRadius: 14,
                padding: '10px 8px',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 6,
                opacity: p.alive ? 1 : 0.56,
                background: isNightSelected || isMyVote
                  ? 'rgba(255, 159, 28, 0.14)'
                  : isPackmate
                    ? 'rgba(255, 77, 109, 0.1)'
                    : p.alive
                      ? 'rgba(15, 23, 42, 0.5)'
                      : 'rgba(15, 23, 42, 0.3)',
                border: isNightSelected || isMyVote
                  ? '1px solid rgba(251, 191, 36, 0.58)'
                  : isPackmate
                    ? '1px solid rgba(255, 77, 109, 0.45)'
                    : isMySuspect
                      ? '1px solid rgba(248, 113, 113, 0.48)'
                      : isNight
                        ? '1px solid rgba(148, 163, 184, 0.2)'
                        : '1px solid rgba(251, 191, 36, 0.16)',
                boxSizing: 'border-box',
              }}
            >
              {/* Suspicion badge during day_discuss */}
              {isDiscuss && p.suspectCount > 0 && (
                <span
                  className="tabular"
                  style={{
                    position: 'absolute',
                    top: 6,
                    right: 6,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 3,
                    padding: '2px 6px',
                    borderRadius: 999,
                    fontSize: '0.67rem',
                    fontWeight: 800,
                    background: 'rgba(239, 68, 68, 0.25)',
                    border: '1px solid rgba(248, 113, 113, 0.5)',
                    color: '#fecaca',
                  }}
                >
                  <AlertTriangle size={10} />
                  {p.suspectCount}
                </span>
              )}

              {/* Voted indicator during day_vote */}
              {isVote && p.hasVotedDay && (
                <span
                  style={{
                    position: 'absolute',
                    top: 6,
                    left: 6,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: 18,
                    height: 18,
                    borderRadius: '50%',
                    background: 'rgba(16, 217, 160, 0.25)',
                    border: '1px solid rgba(16, 217, 160, 0.55)',
                    color: '#6ee7b7',
                  }}
                  title={isEn ? 'Voted' : 'Sudah vote'}
                >
                  <Check size={10} />
                </span>
              )}

              {/* Live vote count pill during day_vote */}
              {isVote && p.dayVotesReceived > 0 && (
                <span
                  className="tabular"
                  style={{
                    position: 'absolute',
                    top: 6,
                    right: 6,
                    minWidth: 20,
                    height: 20,
                    padding: '0 6px',
                    borderRadius: 999,
                    background: '#FF4D6D',
                    color: '#fff',
                    fontSize: '0.7rem',
                    fontWeight: 800,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    boxShadow: '0 2px 6px rgba(0,0,0,0.4)',
                  }}
                >
                  {p.dayVotesReceived}
                </span>
              )}

              <div style={{ filter: p.alive ? 'none' : 'grayscale(1)' }}>
                <Avatar config={p.avatarConfig} size={44} isBot={p.isBot} />
              </div>

              <div
                style={{
                  width: '100%',
                  textAlign: 'center',
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  color: p.alive ? '#f8fafc' : '#94a3b8',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {p.nickname}
                {isMe ? (isEn ? ' (You)' : ' (Kamu)') : ''}
              </div>

              {isPackmate && p.alive && (
                <span
                  style={{
                    fontSize: '0.66rem',
                    fontWeight: 800,
                    color: '#fda4af',
                    padding: '1px 6px',
                    borderRadius: 999,
                    background: 'rgba(255,77,109,0.2)',
                    border: '1px solid rgba(255,77,109,0.4)',
                  }}
                >
                  {isEn ? 'Packmate' : 'Rekan'}
                </span>
              )}

              {!p.alive && revealedMeta && (
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    fontSize: '0.66rem',
                    fontWeight: 800,
                    color: revealedMeta.color,
                    padding: '2px 7px',
                    borderRadius: 999,
                    background: revealedMeta.bg,
                    border: `1px solid ${revealedMeta.border}`,
                  }}
                >
                  {revealedMeta.label}
                </span>
              )}

              {/* Live voter initials during day_vote */}
              {isVote && p.dayVoterIds.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 3, justifyContent: 'center' }}>
                  {p.dayVoterIds.slice(0, 4).map((vid) => {
                    const voter = playerById.get(vid);
                    return (
                      <span
                        key={vid}
                        style={{
                          fontSize: '0.62rem',
                          padding: '1px 5px',
                          borderRadius: 999,
                          background: 'rgba(255, 77, 109, 0.2)',
                          color: '#fecdd3',
                          maxWidth: 68,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {voter?.nickname ?? '?'}
                      </span>
                    );
                  })}
                  {p.dayVoterIds.length > 4 && (
                    <span style={{ fontSize: '0.62rem', color: '#fecdd3' }}>
                      +{p.dayVoterIds.length - 4}
                    </span>
                  )}
                </div>
              )}

              {actionLabel && onCardAction && (
                <ArcadeButton
                  variant={actionVariant}
                  size="sm"
                  disabled={actionDisabled}
                  silent
                  onClick={onCardAction}
                  style={{ width: '100%', padding: '5px 6px', fontSize: '0.73rem' }}
                >
                  {actionIcon}
                  <span>{actionLabel}</span>
                </ArcadeButton>
              )}
            </div>
          );
        })}
      </div>

      {/* Skip Vote Bar during day_vote */}
      {isVote && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            flexWrap: 'wrap',
            padding: '8px 11px',
            borderRadius: 12,
            background: 'rgba(15, 23, 42, 0.48)',
            border: '1px solid rgba(255, 255, 255, 0.12)',
          }}
        >
          <span style={{ fontSize: '0.78rem', color: '#e2e8f0' }}>
            {isEn
              ? `Skip votes: ${view.daySkipVoteCount}`
              : `Suara lewati: ${view.daySkipVoteCount}`}
          </span>
          {!effectiveSpectator && (
            <ArcadeButton
              variant={view.myHasVotedDay && view.myDayVoteTargetId === null ? 'primary' : 'secondary'}
              size="sm"
              disabled={!canVote}
              silent
              onClick={() => handleAction({ type: 'VOTE_LYNCH', targetId: null })}
            >
              {view.myHasVotedDay && view.myDayVoteTargetId === null ? (
                <Check size={14} />
              ) : (
                <SkipForward size={14} />
              )}
              <span>{isEn ? 'Skip Vote' : 'Lewati Voting'}</span>
            </ArcadeButton>
          )}
        </div>
      )}
    </div>
  );
}
