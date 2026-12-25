'use client';

import React, { useEffect, useRef } from 'react';
import { type BlitzColor, type BlitzPlayerView } from '@arenaverse/game-sdk';
import { ArcadeButton, Avatar, sfx } from '@arenaverse/ui';
import { Trophy, Sparkles } from 'lucide-react';
import { useSession } from '@/lib/session';

const COLOR_HEX: Record<BlitzColor, string> = {
  coral: '#FF4D6D',
  cyan: '#00C2FF',
  amber: '#FFB703',
  emerald: '#10D9A0',
  sky: '#38BDF8',
  rose: '#FB7185',
};

const COLOR_LABELS: Record<'id' | 'en', Record<BlitzColor, string>> = {
  id: {
    coral: 'Koral',
    cyan: 'Sian',
    amber: 'Kuning',
    emerald: 'Zamrud',
    sky: 'Biru Langit',
    rose: 'Mawar',
  },
  en: {
    coral: 'Coral',
    cyan: 'Cyan',
    amber: 'Amber',
    emerald: 'Emerald',
    sky: 'Sky',
    rose: 'Rose',
  },
};

export interface ReflexBlitzBoardProps {
  view: BlitzPlayerView;
  isSpectator?: boolean;
  onHitPad: (padIndex: number) => void;
  onReplay?: () => void;
  onExit?: () => void;
  exitLabel?: string;
}

export function ReflexBlitzBoard({
  view,
  isSpectator = false,
  onHitPad,
  onReplay,
  onExit,
  exitLabel,
}: ReflexBlitzBoardProps) {
  const { locale, t } = useSession();
  const me = view.players.find((p) => p.playerId === view.myPlayerId);
  const lastSecRef = useRef<number>(-1);
  const victoryPlayedRef = useRef(false);

  useEffect(() => {
    if (view.phase === 'countdown') {
      const sec = Math.ceil(view.countdownMs / 1000);
      if (sec !== lastSecRef.current && sec > 0) {
        lastSecRef.current = sec;
        sfx.countdown(false);
      }
      victoryPlayedRef.current = false;
    } else if (view.phase === 'active' && lastSecRef.current !== 0) {
      lastSecRef.current = 0;
      sfx.countdown(true);
    } else if (view.phase === 'finished' && !victoryPlayedRef.current) {
      victoryPlayedRef.current = true;
      sfx.victory();
    }
  }, [view.countdownMs, view.phase]);

  const timeSec = (view.remainingMs / 1000).toFixed(1);
  const countdownNum = Math.ceil(view.countdownMs / 1000);

  if (view.phase === 'finished' && view.outcome) {
    return (
      <div className="av-blitz-stage">
        <div style={{ textAlign: 'center', padding: '10px 0 6px' }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, color: 'var(--av-amber)', fontWeight: 700, marginBottom: 6 }}>
            <Trophy size={22} />
            <span>{t('blitz.roundOver')}</span>
          </div>
          <h2 style={{ margin: 0, fontFamily: 'var(--av-font-display)', fontSize: '1.7rem' }}>
            {t('blitz.winner')}: {view.outcome.rankings[0]?.nickname}
          </h2>
        </div>

        <div className="av-podium-list">
          {view.outcome.rankings.map((r) => {
            const pRec = view.players.find((p) => p.playerId === r.playerId);
            return (
              <div key={r.playerId} className="av-podium-row" data-rank={r.rank}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <span className="tabular" style={{ fontFamily: 'var(--av-font-display)', fontWeight: 800, fontSize: '1.1rem', width: 26 }}>
                    #{r.rank}
                  </span>
                  {pRec && <Avatar config={pRec.avatarConfig} size={36} isBot={r.isBot} />}
                  <div>
                    <div style={{ fontWeight: 700 }}>{r.nickname}</div>
                    {r.isBot && <span className="av-mini-pill">{t('room.botBadge')}</span>}
                  </div>
                </div>
                <span className="tabular" style={{ fontFamily: 'var(--av-font-display)', fontSize: '1.25rem', fontWeight: 800, color: r.rank === 1 ? 'var(--av-amber)' : 'var(--av-text)' }}>
                  {r.score}
                </span>
              </div>
            );
          })}
        </div>

        <div style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap' }}>
          {onReplay && (
            <ArcadeButton id="blitz-replay-btn" variant="primary" onClick={onReplay}>
              {t('blitz.playAgain')}
            </ArcadeButton>
          )}
          {onExit && (
            <ArcadeButton id="blitz-exit-btn" variant="secondary" onClick={onExit}>
              {exitLabel ?? t('blitz.backRoom')}
            </ArcadeButton>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="av-blitz-stage">
      {isSpectator && (
        <div
          style={{
            padding: '10px 14px',
            borderRadius: 12,
            background: 'var(--av-cyan-soft)',
            color: '#c9f1ff',
            fontSize: '0.86rem',
            fontWeight: 600,
          }}
        >
          {t('blitz.spectatingBanner')}
        </div>
      )}

      <div className="av-blitz-hud">
        <div className="av-blitz-stat">
          <span className="av-blitz-stat-label">{t('blitz.timeLeft')}</span>
          <span className="av-blitz-stat-value tabular" style={{ color: view.remainingMs < 5000 ? 'var(--av-coral)' : 'var(--av-text)' }}>
            {timeSec}s
          </span>
        </div>

        <div className="av-blitz-stat">
          <span className="av-blitz-stat-label">{t('blitz.score')}</span>
          <span className="av-blitz-stat-value tabular">
            {me ? me.score : '—'}
            {me && me.combo > 1 && (
              <span style={{ fontSize: '0.85rem', color: 'var(--av-amber)', marginLeft: 8 }}>
                x{me.combo}
              </span>
            )}
          </span>
        </div>

        <div className="av-blitz-stat">
          <span className="av-blitz-stat-label" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <Sparkles size={12} /> {t('blitz.secretBonus')}
          </span>
          {view.mySecretBonusColor ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 2 }}>
              <span
                style={{
                  width: 18,
                  height: 18,
                  borderRadius: 5,
                  backgroundColor: COLOR_HEX[view.mySecretBonusColor],
                  display: 'inline-block',
                  flexShrink: 0,
                }}
              />
              <span style={{ fontFamily: 'var(--av-font-display)', fontWeight: 800, fontSize: '1rem' }}>
                {COLOR_LABELS[locale][view.mySecretBonusColor]}
              </span>
            </div>
          ) : (
            <span style={{ color: 'var(--av-text-dim)', fontSize: '0.9rem' }}>Spectator</span>
          )}
        </div>
      </div>

      <div className="av-blitz-board">
        {view.phase === 'countdown' && (
          <div className="av-blitz-countdown tabular">{countdownNum > 0 ? countdownNum : 'GO!'}</div>
        )}
        {[0, 1, 2, 3, 4, 5].map((idx) => {
          const isLit = view.phase === 'active' && view.activePadIndex === idx;
          const color = view.padColor;
          const isBonusLit = isLit && view.mySecretBonusColor === color;
          return (
            <button
              key={idx}
              id={`blitz-pad-${idx}`}
              type="button"
              className="av-blitz-pad"
              data-lit={isLit}
              disabled={isSpectator || view.phase !== 'active'}
              style={
                isLit
                  ? {
                      backgroundColor: COLOR_HEX[color],
                      boxShadow: `0 6px 0 rgba(0,0,0,0.45), 0 0 28px ${COLOR_HEX[color]}66`,
                    }
                  : undefined
              }
              onClick={() => {
                if (isLit) {
                  sfx.hit(isBonusLit);
                } else {
                  sfx.error();
                }
                onHitPad(idx);
              }}
            >
              <span>{isLit ? COLOR_LABELS[locale][color].toUpperCase() : `PAD ${idx + 1}`}</span>
              {isBonusLit && <span style={{ fontSize: '0.72rem' }}>+50 BONUS</span>}
            </button>
          );
        })}
      </div>

      <div className="av-roster-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))' }}>
        {[...view.players]
          .sort((a, b) => b.score - a.score)
          .map((p) => (
            <div key={p.playerId} className="av-podium-row" style={{ padding: '8px 12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                <Avatar config={p.avatarConfig} size={28} isBot={p.isBot} />
                <span style={{ fontSize: '0.84rem', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {p.nickname}
                </span>
              </div>
              <span className="tabular" style={{ fontWeight: 800, fontFamily: 'var(--av-font-display)' }}>
                {p.score}
              </span>
            </div>
          ))}
      </div>
    </div>
  );
}
