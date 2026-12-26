'use client';

import React, { use, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getGameById } from '@arenaverse/config';
import {
  createMulberry32,
  scheduleNextBotActionDelay,
  type BotDifficulty,
  type GameOutcome,
  type PlayerSlot,
} from '@arenaverse/game-sdk';
import { ArcadeButton } from '@arenaverse/ui';
import { ArrowLeft, Bot, HelpCircle, Play, RotateCcw, Share2 } from 'lucide-react';
import { TopNav } from '@/components/TopNav';
import { AvatarStudioModal } from '@/components/AvatarStudioModal';
import { HowToPlayModal } from '@/components/HowToPlayModal';
import { GameStageRenderer } from '@/components/GameStageRenderer';
import { getClientGameDefinition } from '@/lib/client-game-registry';
import { recordLocalMatch } from '@/lib/history-store';
import { recordDailyActivity } from '@/lib/progression-store';
import { shareOrDownloadMatchCard } from '@/lib/share-card';
import { useSession } from '@/lib/session';

const BOT_NAMES = [
  'Budi Bot',
  'Sari AI',
  'Raka CPU',
  'Tika Bot',
  'Dimas AI',
  'Lina Bot',
  'Aji CPU',
  'Nadia AI',
  'Fajar Bot',
];

const IMMERSIVE_3D_GAMES = new Set([
  'chess-classic',
  'ludo-classic',
  'connect-four',
  'color-clash',
  'capsa-banting',
  'domino-gaple',
  'congklak',
  'karambol-3d',
  'mini-golf-3d',
  'air-hockey-3d',
  'knockout-arena-3d',
]);

function makeBotAvatar(i: number): string {
  const colors = ['#E5534B', '#E2B45A', '#1EA876', '#3CB8B0', '#D99B43'];
  return JSON.stringify({
    shellColor: colors[i % colors.length],
    visorStyle: i % 2 === 0 ? 'shades' : 'dots',
    accessory: i === 0 ? 'antenna' : 'headphones',
    backdrop: '#241A13',
  });
}

export default function UniversalSoloPage({
  params,
}: {
  params: Promise<{ gameId: string }>;
}) {
  const { gameId } = use(params);
  const router = useRouter();
  const { playerId, nickname, avatarSerialized, equippedTitle, locale, t } = useSession();
  const [profileOpen, setProfileOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const catalog = getGameById(gameId);
  const def = getClientGameDefinition(gameId);
  const maxBots = Math.max(1, Math.min(9, (def?.maxPlayers ?? 4) - 1));
  const minBots = Math.max(1, (def?.minPlayers ?? 2) - 1);

  const [difficulty, setDifficulty] = useState<BotDifficulty>('medium');
  const [botCount, setBotCount] = useState(Math.max(minBots, Math.min(2, maxBots)));
  const [houseRules, setHouseRules] = useState<Record<string, string | number | boolean>>({
    stackDrawCards: true,
    enableMrWhite: true,
    variant: 'connect4',
    category: 'all',
    timeControl: 'blitz',
    teamMode: false,
    matchLetters: 1,
    humanRole: 'operative',
  });
  const [view, setView] = useState<{ phase?: string; outcome?: GameOutcome | null } | null>(null);
  const stateRef = useRef<unknown | null>(null);
  const matchPlayerIdRef = useRef<string>(playerId);
  const matchIdRef = useRef<string>('');
  const recordedRef = useRef<boolean>(false);
  const botScheduleRef = useRef<Record<string, number>>({});
  const seedRef = useRef<number>(1);
  const lastTickRef = useRef<number>(0);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2600);
  };

  const maybeRecordOutcome = (nextView: { phase?: string; outcome?: GameOutcome | null }) => {
    if (nextView.phase !== 'finished' || !nextView.outcome || recordedRef.current) return;
    const meRank = nextView.outcome.rankings.find((r) => r.playerId === matchPlayerIdRef.current);
    if (!meRank) return;
    recordedRef.current = true;
    recordLocalMatch({
      id: matchIdRef.current || `solo-${gameId}-${Date.now()}`,
      gameId,
      mode: 'solo',
      rank: meRank.rank,
      totalPlayers: nextView.outcome.rankings.length,
      score: meRank.score,
      won: meRank.rank === 1,
      playedAt: new Date().toISOString(),
    });
    recordDailyActivity();
  };

  const handleShareScorecard = async () => {
    if (!view?.outcome || sharing) return;
    setSharing(true);
    try {
      const rankings = view.outcome.rankings ?? [];
      const me = rankings.find((r) => r.playerId === matchPlayerIdRef.current) ?? rankings[0];
      const result = await shareOrDownloadMatchCard({
        gameTitle: catalog?.title[locale] ?? gameId,
        modeLabel: t('profilePage.modeSolo'),
        playerName: nickname,
        playerTitle: equippedTitle || undefined,
        rank: me?.rank ?? 1,
        score: me?.score ?? 0,
        totalPlayers: Math.max(1, rankings.length),
        podium: rankings.slice(0, 4).map((r) => ({
          rank: r.rank,
          nickname: r.nickname,
          score: r.score,
        })),
        locale,
      });
      if (result === 'shared' || result === 'downloaded') {
        showToast(t('v3.shareCopied'));
      }
    } finally {
      setSharing(false);
    }
  };

  const startGame = () => {
    if (!def) return;
    const nowMs = Date.now();
    const activePid = playerId;
    matchPlayerIdRef.current = activePid;
    matchIdRef.current = `solo-${gameId}-${nowMs}-${Math.random().toString(36).slice(2, 6)}`;
    recordedRef.current = false;

    const players: PlayerSlot[] = [
      {
        playerId: activePid,
        nickname,
        avatarConfig: avatarSerialized,
        isBot: false,
        seatIndex: 0,
      },
      ...Array.from({ length: botCount }).map((_, idx) => ({
        playerId: `solo-bot-${idx}`,
        nickname: BOT_NAMES[idx] ?? `Bot ${idx + 1}`,
        avatarConfig: makeBotAvatar(idx),
        isBot: true,
        botDifficulty: difficulty,
        seatIndex: idx + 1,
      })),
    ];

    const seed = Math.floor(Math.random() * 0xffffffff);
    seedRef.current = seed;
    const initial = def.createInitialState(
      players,
      { seed, locale, mode: 'solo', houseRules },
      nowMs,
    );
    stateRef.current = initial;
    botScheduleRef.current = {};
    lastTickRef.current = nowMs;
    setView(def.projectStateForPlayer(initial, activePid) as { phase?: string; outcome?: GameOutcome | null });
  };

  useEffect(() => {
    if (!def || !view || view.phase === 'finished') return;
    const intervalMs = Math.max(50, Math.round(1000 / Math.max(2, def.tickRateHz ?? 6)));

    const timer = window.setInterval(() => {
      const current = stateRef.current;
      if (!current) return;
      const nowMs = Date.now();
      const dtMs = Math.min(250, Math.max(16, nowMs - lastTickRef.current));
      lastTickRef.current = nowMs;

      let next = def.tick ? def.tick(current, dtMs, nowMs) : current;
      const rng = createMulberry32((seedRef.current ^ nowMs) >>> 0);
      for (let idx = 0; idx < botCount; idx += 1) {
        const botId = `solo-bot-${idx}`;
        const dueAt = botScheduleRef.current[botId] ?? 0;
        if (nowMs >= dueAt) {
          const botView = def.projectStateForPlayer(next, botId);
          const action = def.computeBotAction(botView, botId, difficulty, rng, nowMs);
          if (action) {
            next = def.applyAction(next, botId, action, nowMs);
          }
          const delay = def.botCadenceMs
            ? def.botCadenceMs(difficulty, rng)
            : scheduleNextBotActionDelay(difficulty, rng);
          botScheduleRef.current[botId] = nowMs + delay;
        }
      }

      stateRef.current = next;
      const projected = def.projectStateForPlayer(next, matchPlayerIdRef.current) as {
        phase?: string;
        outcome?: GameOutcome | null;
      };
      maybeRecordOutcome(projected);
      setView(projected);
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [botCount, def, difficulty, view?.phase]);

  const handleAction = (action: Record<string, unknown>) => {
    if (!def || !stateRef.current) return;
    const activePid = matchPlayerIdRef.current;
    const check = def.validateAction(stateRef.current, activePid, action);
    if (!check.ok) return;
    const next = def.applyAction(stateRef.current, activePid, action, Date.now());
    stateRef.current = next;
    const projected = def.projectStateForPlayer(next, activePid) as {
      phase?: string;
      outcome?: GameOutcome | null;
    };
    maybeRecordOutcome(projected);
    setView(projected);
  };

  const botCounts = Array.from({ length: maxBots - minBots + 1 }, (_, i) => minBots + i);
  const isImmersive3D = Boolean(view && IMMERSIVE_3D_GAMES.has(gameId));

  return (
    <div className="av-shell">
      <TopNav showTabs={false} onOpenProfile={() => setProfileOpen(true)} />

      <main
        className="av-container"
        style={
          isImmersive3D
            ? { maxWidth: 1380, padding: '12px 14px 28px', width: '100%' }
            : { maxWidth: 920, padding: '24px 16px 48px', width: '100%' }
        }
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: isImmersive3D ? 8 : 10,
            marginBottom: isImmersive3D ? 10 : 18,
          }}
        >
          <ArcadeButton variant="ghost" size="sm" onClick={() => router.push('/')}>
            <ArrowLeft size={16} />
            {t('blitz.backLobby')}
          </ArcadeButton>
          <div style={{ display: 'flex', alignItems: 'center', gap: isImmersive3D ? 6 : 8, flexWrap: 'wrap' }}>
            <ArcadeButton id="solo-guide-btn" variant="secondary" size="sm" onClick={() => setGuideOpen(true)}>
              <HelpCircle size={14} />
              {t('guide.button')}
            </ArcadeButton>
            {view?.phase === 'finished' && view?.outcome && (
              <ArcadeButton
                id="solo-share-card-btn"
                variant="emerald"
                size="sm"
                disabled={sharing}
                onClick={handleShareScorecard}
              >
                <Share2 size={14} />
                {t('v3.shareCard')}
              </ArcadeButton>
            )}
            {view && def && (
              <ArcadeButton id="solo-restart-btn" variant="secondary" size="sm" onClick={startGame}>
                <RotateCcw size={14} />
                {t('blitz.restart')}
              </ArcadeButton>
            )}
            <span className="av-badge av-badge-live">
              <Bot size={13} /> {isImmersive3D ? 'Solo' : 'Offline Solo Mode'}
            </span>
          </div>
        </div>

        {isImmersive3D && def && catalog ? (
          <div className="av-solo-theater">
            <GameStageRenderer
              gameId={gameId}
              view={view!}
              locale={locale}
              onAction={handleAction}
              onReplay={startGame}
              onExit={() => router.push('/')}
              exitLabel={t('blitz.backLobby')}
            />
            {view?.phase === 'finished' && view?.outcome && (
              <div style={{ display: 'flex', justifyContent: 'center', marginTop: 12 }}>
                <ArcadeButton
                  id="solo-share-card-footer-btn"
                  variant="emerald"
                  size="md"
                  disabled={sharing}
                  onClick={handleShareScorecard}
                >
                  <Share2 size={16} />
                  {locale === 'id' ? 'Bagikan Hasil (PNG)' : 'Share Result (PNG)'}
                </ArcadeButton>
              </div>
            )}
          </div>
        ) : (
        <section className="av-stage-panel">
          {!def || !catalog ? (
            <div className="av-empty-box">
              <h3>{locale === 'en' ? 'Game not available yet' : 'Game belum tersedia'}</h3>
              <ArcadeButton variant="secondary" onClick={() => router.push('/')}>
                {t('blitz.backLobby')}
              </ArcadeButton>
            </div>
          ) : (
            <>
              <div>
                <h1 style={{ margin: '0 0 6px', fontFamily: 'var(--av-font-display)', fontSize: '1.8rem' }}>
                  {catalog.title[locale]}
                </h1>
                <p style={{ margin: 0, color: 'var(--av-text-muted)', fontSize: '0.92rem' }}>
                  {catalog.subtitle[locale]}
                </p>
              </div>

              {!view ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  <div className="av-field" style={{ marginBottom: 0 }}>
                    <label>{t('blitz.difficulty')}</label>
                    <div className="av-filter-bar">
                      {(['easy', 'medium', 'hard'] as const).map((lvl) => (
                        <button
                          key={lvl}
                          type="button"
                          className="av-chip"
                          data-active={difficulty === lvl}
                          onClick={() => setDifficulty(lvl)}
                        >
                          {t(`blitz.${lvl}`)}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="av-field" style={{ marginBottom: 0 }}>
                    <label>{t('blitz.botCount')}</label>
                    <div className="av-filter-bar">
                      {botCounts.map((cnt) => (
                        <button
                          key={cnt}
                          type="button"
                          className="av-chip"
                          data-active={botCount === cnt}
                          onClick={() => setBotCount(cnt)}
                        >
                          {cnt} Bot
                        </button>
                      ))}
                    </div>
                  </div>

                  {gameId === 'undercover' && (
                    <div className="av-field" style={{ marginBottom: 0 }}>
                      <label>{locale === 'en' ? 'Mode' : 'Aturan Room'}</label>
                      <div className="av-filter-bar">
                        <button
                          type="button"
                          id="solo-rule-mrwhite"
                          className="av-chip"
                          data-active={houseRules.enableMrWhite !== false}
                          onClick={() =>
                            setHouseRules((prev) => ({
                              ...prev,
                              enableMrWhite: prev.enableMrWhite === false,
                            }))
                          }
                        >
                          Mr. White (5–8p): {houseRules.enableMrWhite === false ? 'OFF' : 'ON'}
                        </button>
                      </div>
                    </div>
                  )}

                  {gameId === 'connect-four' && (
                    <div className="av-field" style={{ marginBottom: 0 }}>
                      <label>{locale === 'en' ? 'Board Variant' : 'Varian Papan'}</label>
                      <div className="av-filter-bar">
                        {([
                          { id: 'connect4', label: 'Connect 4 (7×6)' },
                          { id: 'gomoku', label: 'Gomoku (15×15)' },
                        ] as const).map((v) => (
                          <button
                            key={v.id}
                            type="button"
                            id={`solo-rule-c4-${v.id}`}
                            className="av-chip"
                            data-active={(houseRules.variant ?? 'connect4') === v.id}
                            onClick={() => setHouseRules((prev) => ({ ...prev, variant: v.id }))}
                          >
                            {v.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {gameId === 'trivia-arena' && (
                    <div className="av-field" style={{ marginBottom: 0 }}>
                      <label>{locale === 'en' ? 'Category' : 'Kategori'}</label>
                      <div className="av-filter-bar">
                        {([
                          { id: 'all', idLabel: 'Semua', enLabel: 'All' },
                          { id: 'indonesia', idLabel: 'Indonesia', enLabel: 'Indonesia' },
                          { id: 'science', idLabel: 'Sains', enLabel: 'Science' },
                          { id: 'pop', idLabel: 'Pop', enLabel: 'Pop' },
                          { id: 'sports', idLabel: 'Olahraga', enLabel: 'Sports' },
                          { id: 'tech', idLabel: 'Teknologi', enLabel: 'Tech' },
                        ] as const).map((cat) => (
                          <button
                            key={cat.id}
                            type="button"
                            id={`solo-rule-trivia-${cat.id}`}
                            className="av-chip"
                            data-active={(houseRules.category ?? 'all') === cat.id}
                            onClick={() => setHouseRules((prev) => ({ ...prev, category: cat.id }))}
                          >
                            {locale === 'en' ? cat.enLabel : cat.idLabel}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {gameId === 'chess-classic' && (
                    <div className="av-field" style={{ marginBottom: 0 }}>
                      <label>{locale === 'en' ? 'Time Control' : 'Kontrol Waktu'}</label>
                      <div className="av-filter-bar">
                        {([
                          { id: 'blitz', label: 'Blitz (3+2)' },
                          { id: 'rapid', label: 'Rapid (10+0)' },
                        ] as const).map((tc) => (
                          <button
                            key={tc.id}
                            type="button"
                            id={`solo-rule-chess-${tc.id}`}
                            className="av-chip"
                            data-active={(houseRules.timeControl ?? 'blitz') === tc.id}
                            onClick={() => setHouseRules((prev) => ({ ...prev, timeControl: tc.id }))}
                          >
                            {tc.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {gameId === 'domino-gaple' && botCount === 3 && (
                    <div className="av-field" style={{ marginBottom: 0 }}>
                      <label>{locale === 'en' ? 'Team Mode' : 'Mode Tim'}</label>
                      <div className="av-filter-bar">
                        <button
                          type="button"
                          id="solo-rule-gaple-team"
                          className="av-chip"
                          data-active={houseRules.teamMode === true}
                          onClick={() =>
                            setHouseRules((prev) => ({ ...prev, teamMode: prev.teamMode !== true }))
                          }
                        >
                          {locale === 'en' ? '2v2 Pairs' : 'Pasangan 2v2'}:{' '}
                          {houseRules.teamMode === true ? 'ON' : 'OFF'}
                        </button>
                      </div>
                    </div>
                  )}

                  {gameId === 'sambung-kata' && (
                    <div className="av-field" style={{ marginBottom: 0 }}>
                      <label>{locale === 'en' ? 'Chain Rule' : 'Aturan Huruf'}</label>
                      <div className="av-filter-bar">
                        {([
                          { id: 1, idLabel: '1 Huruf Akhir', enLabel: 'Last 1 Letter' },
                          { id: 2, idLabel: '2 Huruf Akhir (Sulit)', enLabel: 'Last 2 Letters (Hard)' },
                        ] as const).map((ml) => (
                          <button
                            key={ml.id}
                            type="button"
                            id={`solo-rule-sk-${ml.id}`}
                            className="av-chip"
                            data-active={(houseRules.matchLetters === 2 ? 2 : 1) === ml.id}
                            onClick={() => setHouseRules((prev) => ({ ...prev, matchLetters: ml.id }))}
                          >
                            {locale === 'en' ? ml.enLabel : ml.idLabel}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {gameId === 'codenames' && (
                    <div className="av-field" style={{ marginBottom: 0 }}>
                      <label>{locale === 'en' ? 'Your Role' : 'Peran Kamu'}</label>
                      <div className="av-filter-bar">
                        {([
                          { id: 'operative', idLabel: 'Agen (Penebak)', enLabel: 'Operative (Guesser)' },
                          { id: 'spymaster', idLabel: 'Spymaster (Pemberi Sandi)', enLabel: 'Spymaster (Clue Giver)' },
                        ] as const).map((role) => (
                          <button
                            key={role.id}
                            type="button"
                            id={`solo-rule-codenames-${role.id}`}
                            className="av-chip"
                            data-active={(houseRules.humanRole ?? 'operative') === role.id}
                            onClick={() => setHouseRules((prev) => ({ ...prev, humanRole: role.id }))}
                          >
                            {locale === 'en' ? role.enLabel : role.idLabel}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div>
                    <ArcadeButton id="solo-start-btn" variant="primary" size="lg" onClick={startGame}>
                      <Play size={18} />
                      {t('blitz.startSolo')}
                    </ArcadeButton>
                  </div>

                  <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--av-text-dim)' }}>
                    {t('blitz.soloOfflineNote')}
                  </p>
                </div>
              ) : (
                <>
                  <GameStageRenderer
                    gameId={gameId}
                    view={view}
                    locale={locale}
                    onAction={handleAction}
                    onReplay={startGame}
                    onExit={() => router.push('/')}
                    exitLabel={t('blitz.backLobby')}
                  />
                  {view.phase === 'finished' && view.outcome && (
                    <div style={{ display: 'flex', justifyContent: 'center', marginTop: 4 }}>
                      <ArcadeButton
                        id="solo-share-card-footer-btn"
                        variant="emerald"
                        size="md"
                        disabled={sharing}
                        onClick={handleShareScorecard}
                      >
                        <Share2 size={16} />
                        {locale === 'id' ? 'Bagikan Hasil (PNG)' : 'Share Result (PNG)'}
                      </ArcadeButton>
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </section>
        )}
      </main>

      <AvatarStudioModal open={profileOpen} onClose={() => setProfileOpen(false)} />
      <HowToPlayModal gameId={guideOpen ? gameId : null} onClose={() => setGuideOpen(false)} />
      {toast && <div className="av-toast">{toast}</div>}
    </div>
  );
}
