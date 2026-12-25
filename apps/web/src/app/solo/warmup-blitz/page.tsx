'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  createMulberry32,
  scheduleNextBotActionDelay,
  warmupBlitzGame,
  type BlitzPlayerView,
  type BlitzState,
  type BotDifficulty,
  type PlayerSlot,
} from '@arenaverse/game-sdk';
import { ArcadeButton } from '@arenaverse/ui';
import { ArrowLeft, Bot, Play } from 'lucide-react';
import { TopNav } from '@/components/TopNav';
import { AvatarStudioModal } from '@/components/AvatarStudioModal';
import { ReflexBlitzBoard } from '@/components/ReflexBlitzBoard';
import { useSession } from '@/lib/session';

const BOT_NAMES = ['Budi Bot', 'Sari AI', 'Raka CPU'];

function makeBotAvatar(i: number): string {
  const colors = ['#FF4D6D', '#FF9F1C', '#10D9A0'];
  return JSON.stringify({
    shellColor: colors[i % colors.length],
    visorStyle: i % 2 === 0 ? 'shades' : 'dots',
    accessory: i === 0 ? 'antenna' : 'headphones',
    backdrop: '#1E293B',
  });
}

export default function SoloWarmupBlitzPage() {
  const router = useRouter();
  const { playerId, nickname, avatarSerialized, locale, t } = useSession();
  const [profileOpen, setProfileOpen] = useState(false);

  const [difficulty, setDifficulty] = useState<BotDifficulty>('medium');
  const [botCount, setBotCount] = useState(2);
  const [view, setView] = useState<BlitzPlayerView | null>(null);
  const stateRef = useRef<BlitzState | null>(null);
  const lastTickRef = useRef<number>(0);

  const startGame = () => {
    const nowMs = Date.now();
    const players: PlayerSlot[] = [
      {
        playerId,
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
    const initial = warmupBlitzGame.createInitialState(players, { seed, locale, mode: 'solo' }, nowMs);
    stateRef.current = initial;
    lastTickRef.current = nowMs;
    setView(warmupBlitzGame.projectStateForPlayer(initial, playerId));
  };

  useEffect(() => {
    if (!view || view.phase === 'finished') return;

    const timer = window.setInterval(() => {
      const current = stateRef.current;
      if (!current) return;
      const nowMs = Date.now();
      const dtMs = Math.min(200, Math.max(16, nowMs - lastTickRef.current));
      lastTickRef.current = nowMs;

      let next = warmupBlitzGame.tick!(current, dtMs, nowMs);
      if (next.phase === 'active') {
        const rng = createMulberry32((next.seed ^ nowMs) >>> 0);
        for (const p of next.players) {
          if (!p.isBot) continue;
          const dueAt = next.botNextActAt[p.playerId] ?? nowMs + 800;
          if (nowMs >= dueAt) {
            const botView = warmupBlitzGame.projectStateForPlayer(next, p.playerId);
            const action = warmupBlitzGame.computeBotAction(
              botView,
              p.playerId,
              p.botDifficulty ?? 'medium',
              rng,
              nowMs,
            );
            if (action) {
              next = warmupBlitzGame.applyAction(next, p.playerId, action, nowMs);
            }
            next.botNextActAt[p.playerId] = nowMs + scheduleNextBotActionDelay(p.botDifficulty ?? 'medium', rng);
          }
        }
      }

      stateRef.current = next;
      setView(warmupBlitzGame.projectStateForPlayer(next, playerId));
    }, 80);

    return () => window.clearInterval(timer);
  }, [playerId, view?.phase]);

  const handleHitPad = (padIndex: number) => {
    const current = stateRef.current;
    if (!current) return;
    const next = warmupBlitzGame.applyAction(
      current,
      playerId,
      { type: 'HIT_PAD', padIndex, roundNumber: current.roundNumber },
      Date.now(),
    );
    stateRef.current = next;
    setView(warmupBlitzGame.projectStateForPlayer(next, playerId));
  };

  return (
    <div className="av-shell">
      <TopNav showTabs={false} onOpenProfile={() => setProfileOpen(true)} />

      <main className="av-container" style={{ maxWidth: 860, padding: '26px 16px 48px', width: '100%' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 18 }}>
          <ArcadeButton variant="ghost" size="sm" onClick={() => router.push('/')}>
            <ArrowLeft size={16} />
            {t('blitz.backLobby')}
          </ArcadeButton>
          <span className="av-badge av-badge-live">
            <Bot size={13} /> Offline Solo Mode
          </span>
        </div>

        <section className="av-stage-panel">
          <div>
            <h1 style={{ margin: '0 0 6px', fontFamily: 'var(--av-font-display)', fontSize: '1.8rem' }}>
              {t('blitz.title')}
            </h1>
            <p style={{ margin: 0, color: 'var(--av-text-muted)', fontSize: '0.92rem' }}>
              {t('blitz.subtitle')}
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
                  {[1, 2, 3].map((cnt) => (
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
            <ReflexBlitzBoard
              view={view}
              onHitPad={handleHitPad}
              onReplay={startGame}
              onExit={() => router.push('/')}
              exitLabel={t('blitz.backLobby')}
            />
          )}
        </section>
      </main>

      <AvatarStudioModal open={profileOpen} onClose={() => setProfileOpen(false)} />
    </div>
  );
}
