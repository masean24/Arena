'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getGameById } from '@arenaverse/config';
import { getRankTier } from '@arenaverse/db';
import { getSupabaseBrowserClient } from '@arenaverse/db/client';
import { ArcadeButton, Avatar } from '@arenaverse/ui';
import { ArrowLeft, Gamepad2, History, ShieldCheck, Trophy, UserCog } from 'lucide-react';
import { TopNav } from '@/components/TopNav';
import { AvatarStudioModal } from '@/components/AvatarStudioModal';
import { AccountUpgradeModal } from '@/components/AccountUpgradeModal';
import {
  computeStats,
  getLocalMatchHistory,
  type LocalMatchRecord,
} from '@/lib/history-store';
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
  const { playerId, username, nickname, avatar, locale, tier, email, supabaseEnabled, t } = useSession();
  const [profileOpen, setProfileOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [records, setRecords] = useState<LocalMatchRecord[]>([]);
  const [ratings, setRatings] = useState<RatingSummary[]>([]);

  useEffect(() => {
    let cancelled = false;
    const local = getLocalMatchHistory();
    setRecords(local);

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
