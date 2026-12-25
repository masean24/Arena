'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { GAMES_CATALOG } from '@arenaverse/config';
import { CURRENT_SEASON_ID, getRankTier, type LeaderboardEntry } from '@arenaverse/db';
import { ArcadeButton, Avatar, sfx } from '@arenaverse/ui';
import { Medal, RefreshCw, Trophy } from 'lucide-react';
import { useSession } from '@/lib/session';
import { getRealtimeHttpUrl } from '@/lib/realtime-client';

export interface LeaderboardPanelProps {
  onQueueRanked: (gameId: string) => void;
  busy?: boolean;
}

const RANKED_GAMES = GAMES_CATALOG.filter((g) => g.rankedEnabled);

export function LeaderboardPanel({ onQueueRanked, busy = false }: LeaderboardPanelProps) {
  const { locale, t } = useSession();
  const [gameId, setGameId] = useState(RANKED_GAMES[0]?.id ?? 'color-clash');
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [source, setSource] = useState<'edge' | 'supabase'>('edge');
  const [loading, setLoading] = useState(false);

  const fetchBoard = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(
        `${getRealtimeHttpUrl()}/api/leaderboard?gameId=${encodeURIComponent(gameId)}&seasonId=${CURRENT_SEASON_ID}`,
        { cache: 'no-store' },
      );
      if (!res.ok) {
        setEntries([]);
        return;
      }
      const data = (await res.json()) as {
        source?: 'edge' | 'supabase';
        entries?: LeaderboardEntry[];
      };
      setEntries(data.entries ?? []);
      setSource(data.source === 'supabase' ? 'supabase' : 'edge');
    } catch {
      setEntries([]);
    } finally {
      setLoading(false);
    }
  }, [gameId]);

  useEffect(() => {
    fetchBoard();
  }, [fetchBoard]);

  return (
    <section className="av-section" style={{ paddingTop: 28 }}>
      <div className="av-section-head">
        <div>
          <h1 className="av-section-title" style={{ fontSize: '1.85rem', display: 'flex', alignItems: 'center', gap: 10 }}>
            <Trophy size={26} color="#ff9f1c" />
            {t('leaderboard.title')}
          </h1>
          <p style={{ margin: '6px 0 0', color: 'var(--av-text-muted)', fontSize: '0.94rem' }}>
            {t('leaderboard.subtitle')}
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span className="av-mini-pill av-mini-pill-amber" style={{ padding: '6px 12px', fontSize: '0.78rem' }}>
            {t('leaderboard.season')}
          </span>
          <span className="av-mini-pill" style={{ padding: '6px 10px', fontSize: '0.76rem' }}>
            {source === 'supabase' ? t('leaderboard.sourceSupabase') : t('leaderboard.sourceEdge')}
          </span>
          <ArcadeButton
            id="lb-refresh-btn"
            variant="secondary"
            size="sm"
            disabled={loading}
            onClick={fetchBoard}
          >
            <RefreshCw size={14} />
            {t('leaderboard.refresh')}
          </ArcadeButton>
        </div>
      </div>

      <div className="av-filter-bar" style={{ marginBottom: 18 }}>
        {RANKED_GAMES.map((g) => (
          <button
            key={g.id}
            id={`lb-game-${g.id}`}
            type="button"
            className="av-chip"
            data-active={gameId === g.id}
            onClick={() => {
              sfx.click();
              setGameId(g.id);
            }}
          >
            {g.title[locale]}
          </button>
        ))}
      </div>

      {entries.length === 0 ? (
        <div className="av-empty-box" id="lb-empty-state">
          <Medal size={34} color="#ff9f1c" style={{ marginBottom: 10 }} />
          <h3>{t('leaderboard.emptyTitle')}</h3>
          <p style={{ margin: '0 0 18px' }}>{t('leaderboard.emptyBody')}</p>
          <ArcadeButton
            id="lb-queue-ranked-btn"
            variant="primary"
            disabled={busy}
            onClick={() => onQueueRanked(gameId)}
          >
            {t('leaderboard.playRankedCta')}
          </ArcadeButton>
        </div>
      ) : (
        <div className="av-lb-table-wrap">
          <table className="av-lb-table">
            <thead>
              <tr>
                <th style={{ width: 64 }}>{t('leaderboard.rank')}</th>
                <th>{t('leaderboard.player')}</th>
                <th>{t('leaderboard.tier')}</th>
                <th style={{ textAlign: 'right' }}>{t('leaderboard.mmr')}</th>
                <th style={{ textAlign: 'right' }}>{t('leaderboard.record')}</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry) => {
                const tierInfo = getRankTier(entry.mmr);
                return (
                  <tr key={entry.userId} data-rank={entry.rank}>
                    <td className="tabular" style={{ fontWeight: 800 }}>
                      #{entry.rank}
                    </td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                        <Avatar config={entry.avatarConfig} size={32} />
                        <span style={{ fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {entry.nickname}
                        </span>
                      </div>
                    </td>
                    <td>
                      <span
                        className="av-rank-tier-pill"
                        style={{ color: tierInfo.color, background: tierInfo.bg }}
                      >
                        {tierInfo.label}
                      </span>
                    </td>
                    <td className="tabular" style={{ textAlign: 'right', fontWeight: 800 }}>
                      {entry.mmr}
                    </td>
                    <td className="tabular" style={{ textAlign: 'right', color: 'var(--av-text-muted)' }}>
                      {entry.wins}W - {entry.losses}L
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
