'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  BRAND,
  GAMES_CATALOG,
  evaluateDailyChallengeProgress,
  formatRupiah,
  getDailyChallenges,
  getGameById,
  type DailyChallengeProgress,
  type GameCategory,
} from '@arenaverse/config';
import type { PublicRoomSummary } from '@arenaverse/game-sdk';
import { ArcadeButton, GameCoverCard, sfx } from '@arenaverse/ui';
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  Coffee,
  Eye,
  Flame,
  HelpCircle,
  Plus,
  RefreshCw,
  Shuffle,
  Sparkles,
  Store,
  Trophy,
  Users,
  Zap,
} from 'lucide-react';
import { TopNav, type NavTab } from '@/components/TopNav';
import { AvatarStudioModal } from '@/components/AvatarStudioModal';
import { AccountUpgradeModal } from '@/components/AccountUpgradeModal';
import { HowToPlayModal } from '@/components/HowToPlayModal';
import { LeaderboardPanel } from '@/components/LeaderboardPanel';
import { FriendsPanel } from '@/components/FriendsPanel';
import { getQuickCafeSummary, type QuickCafeSummary } from '@/features/juragan-meja/storage';
import { getLocalMatchHistory } from '@/lib/history-store';
import { getDailyStreak } from '@/lib/progression-store';
import { useSession } from '@/lib/session';
import { getRealtimeHttpUrl } from '@/lib/realtime-client';

const CATEGORY_OPTIONS: readonly ('all' | GameCategory)[] = ['all', 'card', 'board', 'party', '3d'];

export default function HomePage() {
  const router = useRouter();
  const { nickname, locale, tier, edge, ensureToken, t } = useSession();

  const [tab, setTab] = useState<NavTab>('lobby');
  const [category, setCategory] = useState<'all' | GameCategory>('all');
  const [codeInput, setCodeInput] = useState('');
  const [creating, setCreating] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [guideGameId, setGuideGameId] = useState<string | null>(null);

  // Public Room Browser state
  const [publicRooms, setPublicRooms] = useState<PublicRoomSummary[]>([]);
  const [filterGame, setFilterGame] = useState('all');
  const [filterLocale, setFilterLocale] = useState('all');
  const [loadingRooms, setLoadingRooms] = useState(false);

  // Daily Challenge & Streak Strip state (client-only for SSR safety)
  const [dailyItems, setDailyItems] = useState<DailyChallengeProgress[]>([]);
  const [streakDays, setStreakDays] = useState(0);
  const [cafeSummary, setCafeSummary] = useState<QuickCafeSummary | null>(null);

  useEffect(() => {
    const records = getLocalMatchHistory();
    const dateKey = new Date().toISOString().slice(0, 10);
    setDailyItems(evaluateDailyChallengeProgress(getDailyChallenges(dateKey), records, dateKey));
    setStreakDays(getDailyStreak().days);
    setCafeSummary(getQuickCafeSummary());
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2600);
  }, []);

  const fetchPublicRooms = useCallback(async () => {
    setLoadingRooms(true);
    try {
      const q = new URLSearchParams();
      if (filterGame !== 'all') q.set('gameId', filterGame);
      if (filterLocale !== 'all') q.set('locale', filterLocale);
      const res = await fetch(`${getRealtimeHttpUrl()}/api/rooms?${q.toString()}`, { cache: 'no-store' });
      if (!res.ok) {
        setPublicRooms([]);
        return;
      }
      const data = (await res.json()) as { rooms: PublicRoomSummary[] };
      setPublicRooms(data.rooms ?? []);
    } catch {
      setPublicRooms([]);
    } finally {
      setLoadingRooms(false);
    }
  }, [filterGame, filterLocale]);

  useEffect(() => {
    if (tab === 'public') {
      fetchPublicRooms();
      const iv = window.setInterval(fetchPublicRooms, 10_000);
      return () => window.clearInterval(iv);
    }
  }, [fetchPublicRooms, tab]);

  const createRoomCodeOnly = async (
    gameId = 'warmup-blitz',
    visibility: 'private' | 'public' = 'private',
  ): Promise<string | null> => {
    try {
      const token = await ensureToken();
      const res = await fetch(`${getRealtimeHttpUrl()}/api/rooms`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ gameId, visibility, locale }),
      });
      if (!res.ok) throw new Error('CREATE_FAILED');
      const data = (await res.json()) as { code: string };
      return data.code;
    } catch {
      sfx.error();
      showToast(t('errors.roomCreateFailed'));
      return null;
    }
  };

  const handleCreateRoom = async (gameId = 'warmup-blitz', visibility: 'private' | 'public' = 'private') => {
    setCreating(true);
    try {
      const code = await createRoomCodeOnly(gameId, visibility);
      if (code) {
        sfx.join();
        router.push(`/room/${code}`);
      }
    } finally {
      setCreating(false);
    }
  };

  const handleQuickMatch = async () => {
    setCreating(true);
    try {
      const token = await ensureToken();
      const res = await fetch(`${getRealtimeHttpUrl()}/api/matchmaking/quick`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ gameId: 'warmup-blitz', locale }),
      });
      if (!res.ok) throw new Error('QUICK_FAILED');
      const data = (await res.json()) as { code: string };
      sfx.join();
      router.push(`/room/${data.code}`);
    } catch {
      sfx.error();
      showToast(t('errors.roomCreateFailed'));
    } finally {
      setCreating(false);
    }
  };

  const handleRankedQueue = async (gameId = 'color-clash') => {
    if (tier !== 'user') {
      sfx.click();
      showToast(t('ranked.accountRequired'));
      setAccountOpen(true);
      return;
    }
    setCreating(true);
    try {
      const token = await ensureToken();
      const res = await fetch(`${getRealtimeHttpUrl()}/api/matchmaking/ranked`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ gameId, locale }),
      });
      if (res.status === 403) {
        showToast(t('ranked.accountRequired'));
        setAccountOpen(true);
        return;
      }
      if (!res.ok) throw new Error('RANKED_FAILED');
      const data = (await res.json()) as { code: string };
      sfx.join();
      router.push(`/room/${data.code}`);
    } catch {
      sfx.error();
      showToast(t('errors.roomCreateFailed'));
    } finally {
      setCreating(false);
    }
  };

  const handleJoinCode = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = codeInput.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (cleaned.length !== 6) {
      sfx.error();
      showToast(t('errors.invalidCode'));
      return;
    }
    sfx.join();
    router.push(`/room/${cleaned}`);
  };

  const filteredGames =
    category === 'all' ? GAMES_CATALOG : GAMES_CATALOG.filter((g) => g.category === category);

  const statusLabelFor = (status: string) => {
    if (status === 'playable') return t('catalog.playableNow');
    if (status === 'coming_m2') return t('catalog.comingM2');
    if (status === 'coming_m3') return t('catalog.comingM3');
    if (status === 'coming_m4') return t('catalog.comingM4');
    return t('catalog.comingM5');
  };

  return (
    <div className="av-shell">
      <TopNav activeTab={tab} onTabChange={setTab} onOpenProfile={() => setProfileOpen(true)} />

      <main className="av-container" style={{ flex: 1 }}>
        {tab === 'lobby' && (
          <>
            <section className="av-flagship-section" aria-label="Juragan Meja">
              <motion.div
                className="av-flagship-card"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
              >
                <div className="av-flagship-media">
                  <img
                    src="/art/juragan-meja.png"
                    alt="Juragan Meja — Board Game Café & Warkop Simulator"
                    loading="eager"
                  />
                  <span className="av-flagship-media-badge">
                    <Sparkles size={12} />
                    {t('juragan.flagshipBadge')}
                  </span>
                </div>

                <div className="av-flagship-copy">
                  <div className="av-flagship-eyebrow">
                    <span className="av-flagship-pill">
                      <Coffee size={13} />
                      {locale === 'id' ? '2.5D Isometric + Meja 3D' : '2.5D Isometric + 3D Tables'}
                    </span>
                    <span className="av-flagship-stat">
                      <Store size={13} />
                      {locale === 'id' ? '4 Distrik · 6 Aset · Saweria Fair' : '4 Districts · 6 Assets · Fair Perks'}
                    </span>
                  </div>

                  <h1 className="av-flagship-title">{t('juragan.heroTitle')}</h1>
                  <p className="av-flagship-sub">{t('juragan.heroSubtitle')}</p>

                  {cafeSummary?.exists && (
                    <div className="av-flagship-stats">
                      <span className="av-flagship-stat tabular">
                        {locale === 'id' ? `Hari ke-${cafeSummary.day}` : `Day ${cafeSummary.day}`}
                      </span>
                      <span className="av-flagship-stat tabular">
                        {locale === 'id'
                          ? `${cafeSummary.branchCount} Cabang`
                          : `${cafeSummary.branchCount} Branches`}
                      </span>
                      <span className="av-flagship-stat tabular" style={{ color: '#F3D999' }}>
                        {formatRupiah(cafeSummary.cash)}
                      </span>
                    </div>
                  )}

                  <div className="av-flagship-actions">
                    <ArcadeButton
                      id="hero-juragan-play-btn"
                      variant="primary"
                      size="lg"
                      onClick={() => {
                        sfx.join();
                        router.push('/juragan-meja');
                      }}
                    >
                      <Coffee size={18} strokeWidth={2.5} />
                      {cafeSummary?.exists
                        ? t('juragan.continueDay', { day: cafeSummary.day })
                        : t('juragan.playNew')}
                      <ArrowRight size={17} />
                    </ArcadeButton>
                    <span style={{ fontSize: '0.78rem', color: 'var(--av-text-muted)' }}>
                      {locale === 'id'
                        ? 'Gratis · Auto-save · Duel live 18 game'
                        : 'Free · Auto-save · Live duels across 18 games'}
                    </span>
                  </div>
                </div>
              </motion.div>
            </section>

            <section className="av-hero av-hero-cafe">
              <motion.div
                className="av-hero-panel av-hero-cafe-panel"
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
              >
                <div className="av-hero-cafe-backdrop" aria-hidden="true" />
                <div className="av-hero-cafe-pendant" aria-hidden="true" />

                <div className="av-hero-cafe-copy">
                  <div className="av-hero-cafe-eyebrow">
                    <span className="av-cafe-pill">
                      {locale === 'id' ? 'Board Game Café & Meja 3D' : 'Board Game Café & 3D Tables'}
                    </span>
                    <p className="av-hero-greet">{t('hero.greeting', { name: nickname })}</p>
                  </div>
                  <h1 className="av-hero-title">{t('hero.headline')}</h1>
                  <p className="av-hero-sub">{t('hero.subheadline')}</p>
                </div>

                <div className="av-hero-actions">
                  <div className="av-hero-primary-row">
                    <ArcadeButton
                      id="hero-create-party-btn"
                      variant="primary"
                      size="lg"
                      disabled={creating}
                      onClick={() => handleCreateRoom('warmup-blitz', 'private')}
                    >
                      <Plus size={19} strokeWidth={2.6} />
                      {creating ? t('hero.creating') : t('hero.createParty')}
                    </ArcadeButton>

                    <ArcadeButton
                      id="hero-quick-match-btn"
                      variant="emerald"
                      size="lg"
                      disabled={creating}
                      onClick={handleQuickMatch}
                    >
                      <Shuffle size={18} strokeWidth={2.5} />
                      {t('hero.quickMatch')}
                    </ArcadeButton>
                  </div>

                  <form className="av-code-join-row" onSubmit={handleJoinCode}>
                    <input
                      id="hero-code-input"
                      className="av-input av-code-input"
                      placeholder={t('hero.codePlaceholder')}
                      maxLength={6}
                      value={codeInput}
                      onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                      aria-label={t('hero.codePlaceholder')}
                    />
                    <ArcadeButton id="hero-join-code-btn" type="submit" variant="secondary">
                      {t('hero.join')}
                      <ArrowRight size={16} />
                    </ArcadeButton>
                  </form>

                  <div className="av-edge-row">
                    <span className="av-edge-status tabular">
                      <span className={`av-dot ${edge.online ? 'av-dot-online' : ''}`} />
                      {edge.online
                        ? `${t('hero.edgeLabel')} (${edge.region.toUpperCase()}) · ${edge.pingMs} ms`
                        : t('hero.edgeOffline')}
                    </span>
                    <button
                      id="hero-ranked-queue-btn"
                      type="button"
                      className="av-btn-ghost"
                      style={{
                        padding: '3px 8px',
                        fontSize: '0.78rem',
                        cursor: 'pointer',
                        borderRadius: 8,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5,
                        color: 'var(--av-amber)',
                        fontWeight: 700,
                      }}
                      onClick={() => handleRankedQueue('color-clash')}
                    >
                      <Trophy size={13} />
                      {t('hero.rankedQueue')} →
                    </button>
                  </div>
                </div>
              </motion.div>
            </section>

            {dailyItems.length > 0 && (
              <section className="av-daily-strip" id="lobby-daily-strip" aria-label={t('v3.dailyTitle')}>
                <div className="av-daily-strip-meta">
                  <span className="av-daily-streak-badge tabular">
                    <Flame size={13} />
                    {t('v3.dailyStreak', { days: streakDays })}
                  </span>
                  <span className="av-daily-count-pill tabular">
                    {dailyItems.filter((d) => d.completed).length}/{dailyItems.length}
                  </span>
                </div>

                <div className="av-daily-pills">
                  {dailyItems.map((item) => {
                    const featured = item.challenge.gameId ? getGameById(item.challenge.gameId) : undefined;
                    const targetHref =
                      featured?.status === 'playable' ? `/solo/${featured.id}` : '/profile';
                    return (
                      <button
                        key={item.id}
                        type="button"
                        className="av-daily-pill"
                        data-done={item.completed}
                        onClick={() => {
                          sfx.click();
                          router.push(targetHref);
                        }}
                      >
                        {item.completed ? (
                          <CheckCircle2 size={14} color="var(--av-emerald)" />
                        ) : (
                          <Flame size={13} color="var(--av-amber)" />
                        )}
                        <span>{item.challenge.title[locale]}</span>
                        <span className="tabular" style={{ opacity: 0.72, fontSize: '0.72rem' }}>
                          {item.progress}/{item.target}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            <section className="av-section">
              <div className="av-section-head">
                <h2 className="av-section-title">{t('catalog.title')}</h2>
                <div className="av-filter-bar" role="tablist" aria-label="Game categories">
                  {CATEGORY_OPTIONS.map((cat) => (
                    <button
                      key={cat}
                      id={`cat-filter-${cat}`}
                      type="button"
                      role="tab"
                      aria-selected={category === cat}
                      className="av-chip"
                      data-active={category === cat}
                      onClick={() => {
                        sfx.click();
                        setCategory(cat);
                      }}
                    >
                      {t(`catalog.${cat}`)}
                    </button>
                  ))}
                </div>
              </div>

              <div className="av-game-grid">
                {filteredGames.map((game) => {
                  const isLive = game.status === 'playable';
                  const maxDisplay = game.publicMaxPlayers ?? game.maxPlayers;
                  const tags: string[] = [];
                  if (game.rankedEnabled) tags.push(t('catalog.rankedTag'));
                  if (game.maxPlayers < BRAND.maxPartySize) tags.push(t('catalog.spectateRotate'));
                  if (cafeSummary?.unlockedGameIds.includes(game.id)) {
                    tags.push(t('juragan.inCafeShelf'));
                  }

                  return (
                    <GameCoverCard
                      key={game.id}
                      title={game.title[locale]}
                      subtitle={game.subtitle[locale]}
                      categoryLabel={t(`catalog.${game.category}`)}
                      statusLabel={statusLabelFor(game.status)}
                      isLive={isLive}
                      playersLabel={t('catalog.playersRange', { min: game.minPlayers, max: maxDisplay })}
                      estimatedMinutes={game.estimatedMinutes}
                      art={game.art}
                      extraTags={tags}
                      actions={
                        isLive ? (
                          <>
                            <ArcadeButton
                              id={`card-solo-${game.id}`}
                              variant="secondary"
                              size="sm"
                              onClick={() => router.push(`/solo/${game.id}`)}
                            >
                              <Bot size={15} />
                              {t('catalog.soloVsBot')}
                            </ArcadeButton>
                            <ArcadeButton
                              id={`card-create-${game.id}`}
                              variant="primary"
                              size="sm"
                              disabled={creating}
                              onClick={() => handleCreateRoom(game.id, 'private')}
                            >
                              <Zap size={15} />
                              {t('catalog.createRoom')}
                            </ArcadeButton>
                            {game.rankedEnabled && (
                              <ArcadeButton
                                id={`card-ranked-${game.id}`}
                                variant="ghost"
                                size="sm"
                                disabled={creating}
                                onClick={() => handleRankedQueue(game.id)}
                                title={t('ranked.noBotsNote')}
                              >
                                <Trophy size={14} />
                                {t('ranked.playRanked')}
                              </ArcadeButton>
                            )}
                            <ArcadeButton
                              id={`card-guide-${game.id}`}
                              variant="ghost"
                              size="sm"
                              onClick={() => setGuideGameId(game.id)}
                              title={t('guide.button')}
                              aria-label={t('guide.button')}
                            >
                              <HelpCircle size={14} />
                              {t('guide.button')}
                            </ArcadeButton>
                          </>
                        ) : (
                          <>
                            <ArcadeButton
                              id={`card-create-${game.id}`}
                              variant="secondary"
                              size="sm"
                              disabled={creating}
                              onClick={() => handleCreateRoom(game.id, 'private')}
                            >
                              <Plus size={15} />
                              {t('catalog.createRoom')}
                            </ArcadeButton>
                            <ArcadeButton
                              id={`card-public-${game.id}`}
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                setFilterGame(game.id);
                                setTab('public');
                              }}
                            >
                              {t('catalog.publicRooms')}
                            </ArcadeButton>
                          </>
                        )
                      }
                    />
                  );
                })}
              </div>
            </section>
          </>
        )}

        {tab === 'public' && (
          <section className="av-section" style={{ paddingTop: 28 }}>
            <div className="av-section-head">
              <div>
                <h1 className="av-section-title" style={{ fontSize: '1.85rem' }}>
                  {t('browser.title')}
                </h1>
                <p style={{ margin: '6px 0 0', color: 'var(--av-text-muted)', fontSize: '0.94rem' }}>
                  {t('browser.subtitle')}
                </p>
              </div>
              <ArcadeButton
                id="browser-create-public-btn"
                variant="primary"
                disabled={creating}
                onClick={() => handleCreateRoom(filterGame === 'all' ? 'warmup-blitz' : filterGame, 'public')}
              >
                <Plus size={17} />
                {t('browser.createPublic')}
              </ArcadeButton>
            </div>

            <div className="av-browser-controls">
              <select
                id="browser-filter-game"
                className="av-select"
                value={filterGame}
                onChange={(e) => setFilterGame(e.target.value)}
                aria-label="Filter game"
              >
                <option value="all">{t('browser.filterAllGames')}</option>
                {GAMES_CATALOG.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.title[locale]}
                  </option>
                ))}
              </select>

              <select
                id="browser-filter-locale"
                className="av-select"
                value={filterLocale}
                onChange={(e) => setFilterLocale(e.target.value)}
                aria-label="Filter language"
              >
                <option value="all">{t('browser.filterAllLangs')}</option>
                <option value="id">Bahasa Indonesia (ID)</option>
                <option value="en">English (EN)</option>
              </select>

              <ArcadeButton
                id="browser-refresh-btn"
                variant="secondary"
                size="sm"
                onClick={fetchPublicRooms}
                disabled={loadingRooms}
              >
                <RefreshCw size={15} />
                {t('browser.refresh')}
              </ArcadeButton>
            </div>

            {publicRooms.length === 0 ? (
              <div className="av-empty-box">
                <h3>{t('browser.emptyTitle')}</h3>
                <p style={{ margin: '0 0 18px' }}>{t('browser.emptyBody')}</p>
                <ArcadeButton
                  variant="cyan"
                  disabled={creating}
                  onClick={() => handleCreateRoom('warmup-blitz', 'public')}
                >
                  {t('browser.createPublic')}
                </ArcadeButton>
              </div>
            ) : (
              <div className="av-room-list">
                {publicRooms.map((room) => {
                  const game = getGameById(room.gameId);
                  const isFull = room.playerCount >= room.maxPlayers || room.status === 'playing';
                  return (
                    <article key={room.code} className="av-room-row">
                      <div className="av-room-row-info">
                        <h3>
                          {game?.title[locale] ?? room.gameId}{' '}
                          <span className="av-mini-pill tabular" style={{ marginLeft: 6 }}>
                            {room.code}
                          </span>
                        </h3>
                        <div className="av-room-row-meta tabular">
                          <span>{t('browser.hostBy', { name: room.hostNickname })}</span>
                          <span>
                            <Users size={13} style={{ verticalAlign: '-2px', marginRight: 3 }} />
                            {room.playerCount}/{room.maxPlayers}
                          </span>
                          <span>{room.locale.toUpperCase()}</span>
                          <span className={room.status === 'waiting' ? 'av-mini-pill av-mini-pill-emerald' : 'av-mini-pill av-mini-pill-amber'}>
                            {room.status === 'waiting' ? t('browser.statusWaiting') : t('browser.statusPlaying')}
                          </span>
                        </div>
                      </div>
                      <ArcadeButton
                        variant={isFull ? 'secondary' : 'emerald'}
                        size="sm"
                        onClick={() => router.push(`/room/${room.code}`)}
                      >
                        {isFull ? <Eye size={15} /> : null}
                        {isFull ? t('browser.spectate') : t('browser.joinSeat')}
                      </ArcadeButton>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {tab === 'leaderboard' && (
          <LeaderboardPanel onQueueRanked={handleRankedQueue} busy={creating} />
        )}

        {tab === 'friends' && (
          <FriendsPanel
            onOpenAccountModal={() => setAccountOpen(true)}
            onCreateInviteRoom={() => createRoomCodeOnly('warmup-blitz', 'private')}
            onToast={showToast}
          />
        )}
      </main>

      <footer className="av-footer">
        <div className="av-container" style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
          <span>
            {BRAND.name} · {BRAND.tagline[locale]}
          </span>
          <span>{t('footer.note')}</span>
        </div>
      </footer>

      <AvatarStudioModal open={profileOpen} onClose={() => setProfileOpen(false)} />
      <AccountUpgradeModal open={accountOpen} onClose={() => setAccountOpen(false)} />
      <HowToPlayModal gameId={guideGameId} onClose={() => setGuideGameId(null)} />
      {toast && <div className="av-toast">{toast}</div>}
    </div>
  );
}
