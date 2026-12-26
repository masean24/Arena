'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  formatRupiah,
  getCafeGameShelfDef,
  type DuelChallenge,
} from '@arenaverse/config';
import {
  createMulberry32,
  scheduleNextBotActionDelay,
  type BotDifficulty,
  type GameOutcome,
  type PlayerSlot,
} from '@arenaverse/game-sdk';
import { Flag, Swords, Trophy, ArrowLeft } from 'lucide-react';
import { GameStageRenderer } from '@/components/GameStageRenderer';
import { getClientGameDefinition } from '@/lib/client-game-registry';
import { useSession } from '@/lib/session';

export interface LiveDuelModalProps {
  challenge: DuelChallenge;
  onFinish: (won: boolean) => void;
  onCancel: () => void;
}

interface DuelViewState {
  phase?: string;
  outcome?: GameOutcome | null;
}

const EXTRA_BOT_NAMES = ['Raka Meja', 'Dina Kopi', 'Bima Gaple'];

function makeNpcAvatar(primaryColor: string, seedIndex: number): string {
  return JSON.stringify({
    shellColor: primaryColor || '#E5534B',
    visorStyle: seedIndex % 2 === 0 ? 'shades' : 'dots',
    accessory: seedIndex === 0 ? 'headphones' : 'antenna',
    backdrop: '#241A13',
  });
}

function getDefaultHouseRules(gameId: string): Record<string, string | number | boolean> {
  if (gameId === 'connect-four') return { variant: 'connect4' };
  if (gameId === 'chess-classic') return { timeControl: 'blitz' };
  if (gameId === 'color-clash') return { stackDrawCards: true };
  if (gameId === 'domino-gaple') return { teamMode: false };
  return {};
}

export function LiveDuelModal({ challenge, onFinish, onCancel }: LiveDuelModalProps) {
  const { playerId, nickname, avatarSerialized, locale } = useSession();
  const def = useMemo(() => getClientGameDefinition(challenge.gameId), [challenge.gameId]);
  const shelfDef = useMemo(() => getCafeGameShelfDef(challenge.gameId), [challenge.gameId]);

  const [view, setView] = useState<DuelViewState | null>(null);
  const [confirmForfeit, setConfirmForfeit] = useState(false);

  const stateRef = useRef<unknown | null>(null);
  const matchPlayerIdRef = useRef<string>(playerId || 'juragan-local');
  const botIdsRef = useRef<string[]>([]);
  const botScheduleRef = useRef<Record<string, number>>({});
  const seedRef = useRef<number>(1);
  const lastTickRef = useRef<number>(0);

  const gameTitle = shelfDef?.title[locale] ?? challenge.gameId;
  const difficulty: BotDifficulty = challenge.difficulty;
  const difficultyLabel =
    difficulty === 'hard'
      ? locale === 'en'
        ? 'Hard'
        : 'Sulit'
      : difficulty === 'medium'
        ? locale === 'en'
          ? 'Medium'
          : 'Sedang'
        : locale === 'en'
          ? 'Easy'
          : 'Santai';

  // Initialize real ArenaVerse match state on mount / new challenge
  useEffect(() => {
    if (!def) {
      setView(null);
      return;
    }

    const nowMs = Date.now();
    const activePid = playerId && playerId !== 'g_pending' ? playerId : 'juragan-local';
    matchPlayerIdRef.current = activePid;

    const botCount = Math.max(1, (def.minPlayers ?? 2) - 1);
    const botSlots: PlayerSlot[] = Array.from({ length: botCount }).map((_, idx) => {
      const botId = `duel-bot-${idx}`;
      return {
        playerId: botId,
        nickname: idx === 0 ? challenge.challengerName : EXTRA_BOT_NAMES[(idx - 1) % EXTRA_BOT_NAMES.length],
        avatarConfig: makeNpcAvatar(
          idx === 0 ? challenge.challengerColor : '#E2B45A',
          idx,
        ),
        isBot: true,
        botDifficulty: difficulty,
        seatIndex: idx + 1,
      };
    });

    botIdsRef.current = botSlots.map((b) => b.playerId);

    const players: PlayerSlot[] = [
      {
        playerId: activePid,
        nickname: nickname || 'Juragan',
        avatarConfig: avatarSerialized,
        isBot: false,
        seatIndex: 0,
      },
      ...botSlots,
    ];

    const seed = (Math.floor(Math.random() * 0xffffffff) ^ nowMs) >>> 0;
    seedRef.current = seed;
    const initial = def.createInitialState(
      players,
      {
        seed,
        locale,
        mode: 'solo',
        houseRules: getDefaultHouseRules(challenge.gameId),
      },
      nowMs,
    );

    stateRef.current = initial;
    botScheduleRef.current = {};
    lastTickRef.current = nowMs;
    setConfirmForfeit(false);
    setView(def.projectStateForPlayer(initial, activePid) as DuelViewState);
  }, [avatarSerialized, challenge.challengerColor, challenge.challengerName, challenge.gameId, challenge.id, def, difficulty, locale, nickname, playerId]);

  // Headless game tick + bot runner
  useEffect(() => {
    if (!def || !view || view.phase === 'finished') return;
    const intervalMs = def.tickRateHz && def.tickRateHz > 10 ? 50 : 150;

    const timer = window.setInterval(() => {
      const current = stateRef.current;
      if (!current) return;

      const nowMs = Date.now();
      const dtMs = Math.min(250, Math.max(16, nowMs - lastTickRef.current));
      lastTickRef.current = nowMs;

      let next = def.tick ? def.tick(current, dtMs, nowMs) : current;
      const rng = createMulberry32((seedRef.current ^ nowMs) >>> 0);

      for (const botId of botIdsRef.current) {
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
      const projected = def.projectStateForPlayer(next, matchPlayerIdRef.current) as DuelViewState;
      setView(projected);
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [def, difficulty, view?.phase]);

  const handleAction = (action: Record<string, unknown>) => {
    if (!def || !stateRef.current) return;
    const activePid = matchPlayerIdRef.current;
    const check = def.validateAction(stateRef.current, activePid, action);
    if (!check.ok) return;
    const next = def.applyAction(stateRef.current, activePid, action, Date.now());
    stateRef.current = next;
    setView(def.projectStateForPlayer(next, activePid) as DuelViewState);
  };

  const rankings = view?.outcome?.rankings ?? [];
  const meRank = rankings.find((r) => r.playerId === matchPlayerIdRef.current);
  const isFinished = view?.phase === 'finished' && Boolean(view?.outcome);
  const playerWon = Boolean(meRank && meRank.rank === 1);
  const lossPenalty = Math.round(challenge.stakeCash * 0.4);

  if (!def) {
    return (
      <div className="jm-modal-backdrop" role="dialog" aria-modal="true" aria-label="Duel Meja">
        <div className="jm-modal-card jm-modal-compact">
          <div className="jm-modal-head">
            <span className="jm-pill jm-pill-amber">
              <Swords size={13} /> Duel Meja
            </span>
          </div>
          <h3 className="jm-modal-title">
            {locale === 'en' ? 'Duel game unavailable' : 'Game duel belum tersedia'}
          </h3>
          <p className="jm-muted">
            {locale === 'en'
              ? `Could not load ${gameTitle}. Return to the café cleanly.`
              : `Tidak dapat memuat ${gameTitle}. Kembali ke kafe tanpa penalti.`}
          </p>
          <div className="jm-modal-actions">
            <button type="button" className="jm-btn jm-btn-brass" onClick={onCancel}>
              <ArrowLeft size={16} /> {locale === 'en' ? 'Back to Café' : 'Kembali ke Kafe'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="jm-modal-backdrop jm-duel-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`Duel ${gameTitle}`}
    >
      <div className="jm-duel-shell">
        <header className="jm-duel-topbar">
          <div className="jm-duel-meta">
            <span className="jm-duel-challenger-dot" style={{ background: challenge.challengerColor }} />
            <div className="jm-duel-title-wrap">
              <div className="jm-duel-title">
                <Swords size={15} />
                <span>{gameTitle}</span>
                <span className="jm-tag jm-tag-brass">{difficultyLabel}</span>
              </div>
              <div className="jm-duel-sub">
                vs <strong>{challenge.challengerName}</strong> · Hadiah{' '}
                <span className="jm-mono jm-text-emerald">+{formatRupiah(challenge.rewardCash)}</span>
              </div>
            </div>
          </div>

          {!isFinished && (
            <div className="jm-duel-controls">
              {confirmForfeit ? (
                <div className="jm-duel-confirm-row">
                  <button
                    type="button"
                    className="jm-btn jm-btn-coral jm-btn-sm"
                    onClick={() => onFinish(false)}
                  >
                    {locale === 'en' ? 'Confirm' : 'Ya, Menyerah'}
                  </button>
                  <button
                    type="button"
                    className="jm-btn jm-btn-ghost jm-btn-sm"
                    onClick={() => setConfirmForfeit(false)}
                  >
                    {locale === 'en' ? 'Cancel' : 'Batal'}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className="jm-btn jm-btn-ghost jm-btn-sm"
                  onClick={() => setConfirmForfeit(true)}
                >
                  <Flag size={14} />
                  {locale === 'en' ? 'Forfeit' : 'Menyerah'}
                </button>
              )}
            </div>
          )}
        </header>

        <div className="jm-duel-stage">
          {view ? (
            <GameStageRenderer
              gameId={challenge.gameId}
              view={view}
              locale={locale}
              onAction={handleAction}
              onExit={() => (isFinished ? onFinish(playerWon) : setConfirmForfeit(true))}
              exitLabel={isFinished ? (locale === 'en' ? 'Back to Café' : 'Kembali ke Kafe') : (locale === 'en' ? 'Forfeit' : 'Menyerah')}
            />
          ) : (
            <div className="jm-duel-loading">
              {locale === 'en' ? 'Setting up the table...' : 'Menyiapkan meja duel...'}
            </div>
          )}

          {isFinished && (
            <div className="jm-duel-result-overlay">
              <div className={`jm-duel-result-card ${playerWon ? 'is-win' : 'is-loss'}`}>
                <div className="jm-duel-result-icon">
                  {playerWon ? <Trophy size={32} /> : <Swords size={30} />}
                </div>
                <h2 className="jm-duel-result-title">
                  {playerWon
                    ? locale === 'en'
                      ? 'Victory at the Table!'
                      : 'Menang Telak!'
                    : locale === 'en'
                      ? 'Tough Match!'
                      : 'Belum Beruntung!'}
                </h2>
                <p className="jm-duel-result-desc">
                  {playerWon
                    ? locale === 'en'
                      ? `${challenge.challengerName} tips big for your café reputation.`
                      : `${challenge.challengerName} kagum dan langsung traktir tip gede!`
                    : locale === 'en'
                      ? `${challenge.challengerName} took this round. Come back stronger!`
                      : `${challenge.challengerName} unggul tipis kali ini. Besok balas!`}
                </p>

                <div className="jm-duel-reward-box">
                  <div className="jm-duel-reward-row">
                    <span>{playerWon ? (locale === 'en' ? 'Duel Prize' : 'Hadiah Duel') : (locale === 'en' ? 'Table Stake' : 'Taruhan Meja')}</span>
                    <strong className={`jm-mono ${playerWon ? 'jm-text-emerald' : 'jm-text-coral'}`}>
                      {playerWon ? `+${formatRupiah(challenge.rewardCash)}` : `-${formatRupiah(lossPenalty)}`}
                    </strong>
                  </div>
                  <div className="jm-duel-reward-row">
                    <span>Rating</span>
                    <strong className={`jm-mono ${playerWon ? 'jm-text-brass' : 'jm-text-coral'}`}>
                      {playerWon ? `+${challenge.rewardRep.toFixed(2)} ★` : '-0.03 ★'}
                    </strong>
                  </div>
                  {meRank && (
                    <div className="jm-duel-reward-row">
                      <span>{locale === 'en' ? 'Rank' : 'Peringkat'}</span>
                      <strong className="jm-mono">
                        #{meRank.rank} / {rankings.length}
                      </strong>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  id="jm-duel-return-btn"
                  className={`jm-btn jm-btn-lg ${playerWon ? 'jm-btn-emerald' : 'jm-btn-brass'}`}
                  onClick={() => onFinish(playerWon)}
                >
                  <ArrowLeft size={17} />
                  {locale === 'en' ? 'Return to Café' : 'Kembali ke Kafe'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
