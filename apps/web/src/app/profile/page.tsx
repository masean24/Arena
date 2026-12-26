'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  evaluateAchievements,
  evaluateDailyChallengeProgress,
  getDailyChallenges,
  getGameById,
} from '@arenaverse/config';
import { getRankTier } from '@arenaverse/db';
import { getSupabaseBrowserClient } from '@arenaverse/db/client';
import { ArcadeButton, Avatar } from '@arenaverse/ui';
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  Flame,
  Gamepad2,
  History,
  Lock,
  ShieldCheck,
  Sparkles,
  Trophy,
  UserCog,
} from 'lucide-react';
import { TopNav } from '@/components/TopNav';
import { AvatarStudioModal } from '@/components/AvatarStudioModal';
import { AccountUpgradeModal } from '@/components/AccountUpgradeModal';
import {
  computeStats,
  getLocalMatchHistory,
  type LocalMatchRecord,
} from '@/lib/history-store';
import { getDailyStreak, getTournamentWins } from '@/lib/progression-store';
import { useSession } from '@/lib/session';

interface RatingSummary {
  gameId: string;
  seasonId: string;
  mmr: number;
  wins: number;
  losses: number;
  peakMmr: number;
}

export default function ProfilePage() {
  const router = useRouter();
  const {
    playerId,
    username,
    nickname,
    avatar,
    equippedTitle,
    setEquippedTitle,
    locale,
    tier,
    email,
    supabaseEnabled,
    t,
  } = useSession();
  const [profileOpen, setProfileOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [records, setRecords] = useState<LocalMatchRecord[]>([]);
  const [ratings, setRatings] = useState<RatingSummary[]>([]);
  const [streakDays, setStreakDays] = useState(0);
  const [tournamentWins, setTournamentWins] = useState(0);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const local = getLocalMatchHistory();
    setRecords(local);
    setStreakDays(getDailyStreak().days);
    setTournamentWins(getTournamentWins());
    setHydrated(true);

    if (tier === 'user' && supabaseEnabled) {
      const supabase = getSupabaseBrowserClient();
      if (supabase) {
        supabase
          .from('game_ratings')
          .select('game_id, season_id, mmr, wins, losses, peak_mmr')
          .eq('user_id', playerId)
          .order('mmr', { ascending: false })
          .then(({ data }) => {
            if (!cancelled && data) {
              setRatings(
                data.map((r) => ({
                  gameId: String(r.game_id),
                  seasonId: String(r.season_id),
                  mmr: Number(r.mmr),
                  wins: Number(r.wins),
                  losses: Number(r.losses),
                  peakMmr: Number(r.peak_mmr),
                })),
              );
            }
          });

        supabase
          .from('match_participants')
          .select('match_id, rank, score, mmr_delta, matches(game_id, mode, ended_at)')
          .eq('user_id', playerId)
          .order('id', { ascending: false })
          .limit(30)
          .then(({ data }) => {
            if (cancelled || !data) return;
            const remote: LocalMatchRecord[] = data.map((row) => {
              const m = Array.isArray(row.matches) ? row.matches[0] : row.matches;
              const rank = Number(row.rank);
              return {
                id: `sb-${row.match_id}`,
                gameId: String((m as { game_id?: string } | null)?.game_id ?? 'color-clash'),
                mode: ((m as { mode?: string } | null)?.mode ?? 'ranked') as LocalMatchRecord['mode'],
                rank,
                totalPlayers: Math.max(2, rank),
                score: Number(row.score ?? 0),
                won: rank === 1,
                mmrDelta: typeof row.mmr_delta === 'number' ? row.mmr_delta : undefined,
                playedAt: String((m as { ended_at?: string } | null)?.ended_at ?? new Date().toISOString()),
              };
            });
            const seen = new Set(remote.map((r) => r.id));
            const merged = [...remote, ...local.filter((l) => !seen.has(l.id))].sort(
              (a, b) => new Date(b.playedAt).getTime() - new Date(a.playedAt).getTime(),
            );
            setRecords(merged.slice(0, 60));
          });
      }
    }

    return () => {
      cancelled = true;
    };
  }, [playerId, supabaseEnabled, tier]);

  const stats = computeStats(records);
  const favGame = stats.favoriteGameId ? getGameById(stats.favoriteGameId) : undefined;
  const dailyDateKey = new Date().toISOString().slice(0, 10);
  const dailyProgress = hydrated
    ? evaluateDailyChallengeProgress(getDailyChallenges(dailyDateKey), records, dailyDateKey)
    : [];
  const dailyDoneCount = dailyProgress.filter((d) => d.completed).length;
  const achievements = evaluateAchievements(records, { streakDays, tournamentWins });
  const unlockedCount = achievements.filter((a) => a.unlocked).length;

  const modeLabel = (mode: LocalMatchRecord['mode']) => {
    if (mode === 'ranked') return t('profilePage.modeRanked');
    if (mode === 'public') return t('profilePage.modePublic');
    if (mode === 'party') return t('profilePage.modeParty');
    return t('profilePage.modeSolo');
  };

  return (
    <div className="av-shell">
      <TopNav showTabs={false} onOpenProfile={() => setProfileOpen(true)} />

      <main className="av-container" style={{ maxWidth: 960, padding: '24px 16px 48px', width: '100%' }}>
        <div style={{ marginBottom: 16 }}>
          <ArcadeButton variant="ghost" size="sm" onClick={() => router.push('/')}>
            <ArrowLeft size={16} />
            {t('blitz.backLobby')}
          </ArcadeButton>
        </div>

        {/* Profile Header Card */}
        <section className="av-account-banner">
          <div style={{ display: 'flex', alignItems: 'center', gap: 16, minWidth: 0 }}>
            <Avatar config={avatar} size={74} />
            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <h1 style={{ margin: 0, fontFamily: 'var(--av-font-display)', fontSize: '1.65rem' }}>
                  {nickname}
                </h1>
                <span className={tier === 'user' ? 'av-mini-pill av-mini-pill-emerald' : 'av-mini-pill'}>
                  {tier === 'user' ? t('nav.accountUser') : t('nav.accountGuest')}
                </span>
                {equippedTitle && (
                  <span className="av-title-pill" id="profile-equipped-title">
                    <Sparkles size={11} />
                    {equippedTitle}
                  </span>
                )}
              </div>
              {username && (
                <div style={{ fontSize: '0.84rem', color: 'var(--av-cyan)', fontWeight: 700, marginTop: 2 }}>
                  @{username}
                </div>
              )}
              <p style={{ margin: '4px 0 0', fontSize: '0.86rem', color: 'var(--av-text-muted)' }}>
                {tier === 'user' && email ? t('account.signedInAs', { email }) : t('profilePage.subtitle')}
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <ArcadeButton variant="secondary" size="sm" onClick={() => setProfileOpen(true)}>
              <UserCog size={14} />
              {t('profilePage.editAvatar')}
            </ArcadeButton>
            {tier !== 'user' && (
              <ArcadeButton variant="primary" size="sm" onClick={() => setAccountOpen(true)}>
                <ShieldCheck size={14} />
                {t('friends.upgradeCta')}
              </ArcadeButton>
            )}
          </div>
        </section>

        {/* KPI Cards */}
        <section className="av-profile-kpis">
          <div className="av-blitz-stat">
            <span className="av-blitz-stat-label">{t('profilePage.totalMatches')}</span>
            <span className="av-blitz-stat-value tabular">{stats.totalMatches}</span>
          </div>
          <div className="av-blitz-stat">
            <span className="av-blitz-stat-label">{t('profilePage.wins')}</span>
            <span className="av-blitz-stat-value tabular" style={{ color: 'var(--av-emerald)' }}>
              {stats.wins}
            </span>
          </div>
          <div className="av-blitz-stat">
            <span className="av-blitz-stat-label">{t('profilePage.winRate')}</span>
            <span className="av-blitz-stat-value tabular" style={{ color: 'var(--av-amber)' }}>
              {stats.winRatePct}%
            </span>
          </div>
          <div className="av-blitz-stat">
            <span className="av-blitz-stat-label">{t('profilePage.favoriteGame')}</span>
            <span
              className="av-blitz-stat-value"
              style={{ fontSize: '1.05rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
            >
              {favGame ? favGame.title[locale] : '—'}
            </span>
          </div>
        </section>

        {/* Daily Challenges & Streak */}
        <section className="av-surface-card" style={{ marginBottom: 18 }} id="profile-daily-section">
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 10,
              marginBottom: 14,
            }}
          >
            <h2
              style={{
                margin: 0,
                fontFamily: 'var(--av-font-display)',
                fontSize: '1.15rem',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <Flame size={19} color="#ff9f1c" />
              {t('v3.dailyTitle')}
            </h2>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span className="av-daily-streak-badge tabular" id="profile-streak-badge">
                <Flame size={13} />
                {t('v3.dailyStreak', { days: streakDays })}
              </span>
              <span className="av-daily-count-pill tabular">
                {dailyDoneCount}/{dailyProgress.length || 3} {t('v3.dailyDone')}
              </span>
            </div>
          </div>

          <div className="av-daily-card-list">
            {dailyProgress.map((item) => {
              const pct = item.target > 0 ? Math.min(100, Math.round((item.progress / item.target) * 100)) : 0;
              const featuredGame = item.challenge.gameId ? getGameById(item.challenge.gameId) : undefined;
              const isFeaturedPlayable = featuredGame?.status === 'playable';

              return (
                <div key={item.id} className="av-daily-card" data-done={item.completed}>
                  <div>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'flex-start',
                        justifyContent: 'space-between',
                        gap: 8,
                        marginBottom: 5,
                      }}
                    >
                      <strong style={{ fontSize: '0.92rem', lineHeight: 1.3 }}>
                        {item.challenge.title[locale]}
                      </strong>
                      {item.completed ? (
                        <CheckCircle2 size={17} color="#10d9a0" style={{ flexShrink: 0 }} />
                      ) : (
                        <span className="av-mini-pill av-mini-pill-amber tabular" style={{ flexShrink: 0 }}>
                          +{item.challenge.rewardXp} XP
                        </span>
                      )}
                    </div>
                    <p style={{ margin: 0, fontSize: '0.79rem', color: 'var(--av-text-muted)', lineHeight: 1.4 }}>
                      {item.challenge.description[locale]}
                    </p>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <div>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          fontSize: '0.73rem',
                          color: item.completed ? 'var(--av-emerald)' : 'var(--av-text-dim)',
                          fontWeight: 700,
                          marginBottom: 5,
                        }}
                        className="tabular"
                      >
                        <span>{item.completed ? t('v3.dailyDone') : `${item.progress}/${item.target}`}</span>
                        <span>{pct}%</span>
                      </div>
                      <div className="av-progress-track">
                        <div
                          className="av-progress-fill"
                          data-done={item.completed}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>

                    {!item.completed && (
                      <ArcadeButton
                        variant={isFeaturedPlayable ? 'primary' : 'secondary'}
                        size="sm"
                        onClick={() =>
                          router.push(isFeaturedPlayable && featuredGame ? `/solo/${featuredGame.id}` : '/')
                        }
                      >
                        <Gamepad2 size={14} />
                        {t('v3.dailyPlay')}
                      </ArcadeButton>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Achievements & Custom Titles */}
        <section className="av-surface-card" style={{ marginBottom: 18 }} id="profile-achievements-section">
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 10,
              marginBottom: 14,
            }}
          >
            <h2
              style={{
                margin: 0,
                fontFamily: 'var(--av-font-display)',
                fontSize: '1.15rem',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <Award size={19} color="#00c2ff" />
              {t('v3.achievementsTitle')}
            </h2>
            <span className="av-mini-pill av-mini-pill-amber tabular">
              {unlockedCount}/{achievements.length} {t('v3.unlocked')}
            </span>
          </div>

          <div className="av-badge-grid">
            {achievements.map((entry) => {
              const titleText = entry.achievement.title[locale];
              const isEquipped =
                equippedTitle === entry.achievement.title.id ||
                equippedTitle === entry.achievement.title.en;
              const pct =
                entry.target > 0 ? Math.min(100, Math.round((entry.progress / entry.target) * 100)) : 0;

              return (
                <article
                  key={entry.id}
                  id={`badge-card-${entry.id}`}
                  className="av-badge-card"
                  data-unlocked={entry.unlocked}
                >
                  <div className="av-badge-head">
                    <span className="av-badge-icon" aria-hidden="true">
                      {entry.achievement.icon}
                    </span>
                    <span
                      className={
                        entry.unlocked ? 'av-mini-pill av-mini-pill-emerald' : 'av-mini-pill'
                      }
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                    >
                      {entry.unlocked ? <CheckCircle2 size={11} /> : <Lock size={10} />}
                      {entry.unlocked ? t('v3.unlocked') : t('v3.locked')}
                    </span>
                  </div>

                  <div>
                    <div style={{ fontWeight: 800, fontSize: '0.9rem', fontFamily: 'var(--av-font-display)' }}>
                      {entry.achievement.name[locale]}
                    </div>
                    <p
                      style={{
                        margin: '3px 0 0',
                        fontSize: '0.76rem',
                        color: 'var(--av-text-muted)',
                        lineHeight: 1.38,
                      }}
                    >
                      {entry.achievement.description[locale]}
                    </p>
                  </div>

                  <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: 7 }}>
                    <div className="av-progress-track">
                      <div
                        className="av-progress-fill"
                        data-done={entry.unlocked}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                      <span className="tabular" style={{ fontSize: '0.71rem', color: 'var(--av-text-dim)', fontWeight: 700 }}>
                        {entry.progress}/{entry.target}
                      </span>
                      <span className="av-title-pill" title={titleText}>
                        {titleText}
                      </span>
                    </div>

                    {entry.unlocked && (
                      <ArcadeButton
                        id={`badge-equip-${entry.id}`}
                        variant={isEquipped ? 'secondary' : 'primary'}
                        size="sm"
                        onClick={() => setEquippedTitle(isEquipped ? '' : titleText)}
                      >
                        {isEquipped ? t('v3.unequip') : t('v3.equipTitle')}
                      </ArcadeButton>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* Ranked Ratings */}
        {ratings.length > 0 && (
          <section className="av-surface-card" style={{ marginBottom: 18 }}>
            <h2 style={{ margin: '0 0 12px', fontFamily: 'var(--av-font-display)', fontSize: '1.15rem', display: 'flex', alignItems: 'center', gap: 8 }}>
              <Trophy size={18} color="#ff9f1c" />
              {t('profilePage.rankedRatings')}
            </h2>
            <div className="av-friends-grid">
              {ratings.map((r) => {
                const game = getGameById(r.gameId);
                const info = getRankTier(r.mmr);
                return (
                  <div key={`${r.gameId}-${r.seasonId}`} className="av-friend-row">
                    <div>
                      <div style={{ fontWeight: 700 }}>{game?.title[locale] ?? r.gameId}</div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--av-text-dim)' }}>
                        {r.wins}W - {r.losses}L · Peak {r.peakMmr}
                      </div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div className="tabular" style={{ fontWeight: 800, fontFamily: 'var(--av-font-display)' }}>
                        {r.mmr} MMR
                      </div>
                      <span className="av-rank-tier-pill" style={{ color: info.color, background: info.bg }}>
                        {info.label}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Recent Match History */}
        <section className="av-surface-card">
          <h2 style={{ margin: '0 0 14px', fontFamily: 'var(--av-font-display)', fontSize: '1.15rem', display: 'flex', alignItems: 'center', gap: 8 }}>
            <History size={18} color="#00c2ff" />
            {t('profilePage.recentMatches')}
          </h2>

          {records.length === 0 ? (
            <div className="av-empty-box" style={{ padding: '32px 18px' }}>
              <Gamepad2 size={30} color="#00c2ff" style={{ marginBottom: 8 }} />
              <p style={{ margin: '0 0 14px' }}>{t('profilePage.emptyHistory')}</p>
              <ArcadeButton variant="primary" size="sm" onClick={() => router.push('/')}>
                {t('profilePage.playNow')}
              </ArcadeButton>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {records.map((rec) => {
                const game = getGameById(rec.gameId);
                return (
                  <div key={rec.id} className="av-history-row">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                      <span
                        className={rec.won ? 'av-mini-pill av-mini-pill-emerald tabular' : 'av-mini-pill tabular'}
                        style={{ minWidth: 42, textAlign: 'center' }}
                      >
                        #{rec.rank}
                      </span>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>
                          {game?.title[locale] ?? rec.gameId}
                        </div>
                        <div style={{ fontSize: '0.76rem', color: 'var(--av-text-dim)' }}>
                          {modeLabel(rec.mode)} · {new Date(rec.playedAt).toLocaleString(locale === 'id' ? 'id-ID' : 'en-US')}
                        </div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                      {typeof rec.mmrDelta === 'number' && (
                        <span
                          className={
                            rec.mmrDelta >= 0
                              ? 'av-mini-pill av-mini-pill-emerald tabular'
                              : 'av-mini-pill av-mini-pill-coral tabular'
                          }
                        >
                          {rec.mmrDelta >= 0 ? `+${rec.mmrDelta}` : rec.mmrDelta} MMR
                        </span>
                      )}
                      <span className="tabular" style={{ fontWeight: 800, fontFamily: 'var(--av-font-display)' }}>
                        {rec.score} pts
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>

      <AvatarStudioModal open={profileOpen} onClose={() => setProfileOpen(false)} />
      <AccountUpgradeModal open={accountOpen} onClose={() => setAccountOpen(false)} />
    </div>
  );
}
