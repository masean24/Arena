'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArcadeButton, Avatar, sfx } from '@arenaverse/ui';
import { ViewModeToggle3D, supportsWebGL } from '@arenaverse/tabletop-3d';
import { AlertTriangle, RotateCcw, RotateCw, ShieldAlert, Trophy } from 'lucide-react';
import {
  CARD_COLORS,
  canPlayCard,
  type CardColor,
  type ClashCard,
  type ColorClashAction,
  type ColorClashPlayerView,
} from './core';
import { ColorClashScene3D } from './scene-3d';

const COLOR_HEX: Record<CardColor | 'wild', string> = {
  coral: '#FF4D6D',
  cyan: '#00B8F4',
  amber: '#FFB703',
  emerald: '#10D9A0',
  wild: '#1E293B',
};

const COLOR_DEEP: Record<CardColor | 'wild', string> = {
  coral: '#B3233E',
  cyan: '#00729B',
  amber: '#B57600',
  emerald: '#088A66',
  wild: '#0A0E17',
};

const COLOR_LABELS: Record<'id' | 'en', Record<CardColor, string>> = {
  id: { coral: 'Koral', cyan: 'Sian', amber: 'Amber', emerald: 'Zamrud' },
  en: { coral: 'Coral', cyan: 'Cyan', amber: 'Amber', emerald: 'Emerald' },
};

function CardFace({
  card,
  size = 'md',
  playable = true,
  onClick,
  selected = false,
}: {
  card: ClashCard;
  size?: 'md' | 'lg';
  playable?: boolean;
  onClick?: () => void;
  selected?: boolean;
}) {
  const w = size === 'lg' ? 112 : 84;
  const h = size === 'lg' ? 162 : 122;
  const symbol =
    card.kind === 'number'
      ? String(card.value ?? 0)
      : card.kind === 'skip'
        ? '⊘'
        : card.kind === 'reverse'
          ? '⇄'
          : card.kind === 'draw2'
            ? '+2'
            : card.kind === 'wild4'
              ? '+4'
              : '★';

  const bg =
    card.color === 'wild'
      ? 'conic-gradient(from 45deg, #FF4D6D 0 90deg, #00B8F4 90deg 180deg, #10D9A0 180deg 270deg, #FFB703 270deg 360deg)'
      : `linear-gradient(155deg, ${COLOR_HEX[card.color]} 0%, ${COLOR_DEEP[card.color]} 100%)`;

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick || !playable}
      style={{
        width: w,
        height: h,
        borderRadius: 14,
        border: selected ? '3px solid #FFFFFF' : '2px solid rgba(255,255,255,0.65)',
        background: bg,
        padding: 6,
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        cursor: onClick && playable ? 'pointer' : 'default',
        opacity: playable ? 1 : 0.45,
        boxShadow: selected
          ? '0 14px 26px rgba(0,0,0,0.6), 0 0 0 3px #FF9F1C'
          : '0 8px 18px rgba(0,0,0,0.45), inset 0 1px 0 rgba(255,255,255,0.4)',
        transform: selected ? 'translateY(-14px)' : 'none',
        transition: 'transform 140ms ease, opacity 140ms ease, box-shadow 140ms ease',
        flexShrink: 0,
      }}
    >
      <span
        style={{
          position: 'absolute',
          top: 6,
          left: 8,
          fontSize: size === 'lg' ? 13 : 11,
          fontWeight: 800,
          color: '#FFFFFF',
          textShadow: '0 1px 2px rgba(0,0,0,0.5)',
          fontFamily: 'var(--av-font-display)',
        }}
      >
        {symbol}
      </span>

      <span
        style={{
          width: size === 'lg' ? 68 : 50,
          height: size === 'lg' ? 68 : 50,
          borderRadius: '50%',
          background: 'rgba(10, 14, 23, 0.86)',
          border: '2px solid rgba(255,255,255,0.85)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: card.color === 'wild' ? '#FFB703' : COLOR_HEX[card.color],
          fontFamily: 'var(--av-font-display)',
          fontWeight: 800,
          fontSize: size === 'lg' ? 30 : 22,
          letterSpacing: '-0.03em',
        }}
      >
        {symbol}
      </span>

      <span
        style={{
          position: 'absolute',
          bottom: 6,
          right: 8,
          fontSize: size === 'lg' ? 13 : 11,
          fontWeight: 800,
          color: '#FFFFFF',
          textShadow: '0 1px 2px rgba(0,0,0,0.5)',
          fontFamily: 'var(--av-font-display)',
        }}
      >
        {symbol}
      </span>
    </button>
  );
}

export interface ColorClashStageProps {
  view: ColorClashPlayerView;
  locale: 'id' | 'en';
  isSpectator?: boolean;
  onAction: (action: ColorClashAction) => void;
  onReplay?: () => void;
  onExit?: () => void;
  exitLabel?: string;
}

export function ColorClashStage({
  view,
  locale,
  isSpectator = false,
  onAction,
  onReplay,
  onExit,
  exitLabel,
}: ColorClashStageProps) {
  const [pendingWildCard, setPendingWildCard] = useState<ClashCard | null>(null);
  const [viewMode, setViewMode] = useState<'3d' | '2d'>('3d');
  const [webglAvailable, setWebglAvailable] = useState(true);
  const victoryPlayedRef = useRef(false);
  const isMyTurn = !isSpectator && view.myPlayerId === view.currentTurnPlayerId;
  const me = view.players.find((p) => p.playerId === view.myPlayerId);
  const catchablePlayer =
    !isSpectator && view.catchablePlayerId
      ? view.players.find((p) => p.playerId === view.catchablePlayerId) ?? null
      : null;
  const turnSec = Math.ceil(view.turnRemainingMs / 1000);

  useEffect(() => {
    const supported = supportsWebGL();
    setWebglAvailable(supported);
    if (!supported) {
      setViewMode('2d');
    }
  }, []);

  useEffect(() => {
    if (!isMyTurn || view.phase !== 'playing') {
      setPendingWildCard(null);
    }
  }, [isMyTurn, view.phase]);

  useEffect(() => {
    if (view.phase === 'finished' && !victoryPlayedRef.current) {
      victoryPlayedRef.current = true;
      sfx.victory();
    } else if (view.phase !== 'finished') {
      victoryPlayedRef.current = false;
    }
  }, [view.phase]);

  const playableIds = useMemo(() => {
    if (!isMyTurn) return new Set<string>();
    return new Set(
      view.myHand
        .filter((c) => canPlayCard(c, view.topCard, view.currentColor, view.pendingDrawCount, view.stackDrawCards))
        .map((c) => c.id),
    );
  }, [isMyTurn, view.currentColor, view.myHand, view.pendingDrawCount, view.stackDrawCards, view.topCard]);

  if (view.phase === 'finished' && view.outcome) {
    return (
      <div className="av-blitz-stage">
        <div style={{ textAlign: 'center', padding: '8px 0' }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, color: 'var(--av-amber)', fontWeight: 700, marginBottom: 6 }}>
            <Trophy size={22} />
            <span>{locale === 'en' ? 'Match Finished!' : 'Pertandingan Selesai!'}</span>
          </div>
          <h2 style={{ margin: 0, fontFamily: 'var(--av-font-display)', fontSize: '1.65rem' }}>
            {locale === 'en' ? 'Winner' : 'Pemenang'}: {view.outcome.rankings[0]?.nickname}
          </h2>
        </div>

        <div className="av-podium-list">
          {view.outcome.rankings.map((r) => {
            const pRec = view.players.find((p) => p.playerId === r.playerId);
            return (
              <div key={r.playerId} className="av-podium-row" data-rank={r.rank}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span className="tabular" style={{ fontWeight: 800, width: 28 }}>#{r.rank}</span>
                  {pRec && <Avatar config={pRec.avatarConfig} size={34} isBot={r.isBot} />}
                  <span style={{ fontWeight: 700 }}>{r.nickname}</span>
                </div>
                <span className="tabular" style={{ fontWeight: 800, fontFamily: 'var(--av-font-display)' }}>
                  {r.score} pts
                </span>
              </div>
            );
          })}
        </div>

        <div style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap' }}>
          {onReplay && (
            <ArcadeButton variant="primary" onClick={onReplay}>
              {locale === 'en' ? 'Play Again' : 'Main Lagi'}
            </ArcadeButton>
          )}
          {onExit && (
            <ArcadeButton variant="secondary" onClick={onExit}>
              {exitLabel ?? (locale === 'en' ? 'Back' : 'Kembali')}
            </ArcadeButton>
          )}
        </div>
      </div>
    );
  }

  const handleCardClick = (card: ClashCard) => {
    if (!playableIds.has(card.id)) return;
    if (card.kind === 'wild' || card.kind === 'wild4') {
      sfx.click();
      setPendingWildCard(card);
      return;
    }
    sfx.hit(card.kind !== 'number');
    onAction({ type: 'PLAY_CARD', cardId: card.id });
  };

  const handleDrawCard = () => {
    if (!isMyTurn) return;
    sfx.click();
    onAction({ type: 'DRAW_CARD' });
  };

  const turnLabel = isSpectator
    ? locale === 'en'
      ? 'Spectating'
      : 'Menonton'
    : isMyTurn
      ? locale === 'en'
        ? 'Your Turn!'
        : 'Giliranmu!'
      : `${view.players.find((p) => p.playerId === view.currentTurnPlayerId)?.nickname ?? ''}...`;

  const showClashButton = !isSpectator && Boolean(me && me.cardCount <= 2 && !me.calledClash);

  const statusPills = (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
      <span
        className="av-mini-pill"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
          background: COLOR_HEX[view.currentColor],
          color: '#0A0E17',
          padding: '4px 12px',
          fontSize: '0.78rem',
        }}
      >
        {COLOR_LABELS[locale][view.currentColor]}
      </span>
      <span className="av-mini-pill" style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '4px 10px' }}>
        {view.direction === 1 ? <RotateCw size={13} /> : <RotateCcw size={13} />}
        {view.direction === 1 ? 'CW' : 'CCW'}
      </span>
      <span className="av-mini-pill tabular" style={{ padding: '4px 10px', color: turnSec <= 6 ? '#FF4D6D' : undefined }}>
        {turnSec}s
      </span>
      {view.pendingDrawCount > 0 && (
        <span className="av-mini-pill av-mini-pill-coral tabular" style={{ padding: '4px 12px' }}>
          <AlertTriangle size={12} style={{ verticalAlign: '-1px', marginRight: 4 }} />
          +{view.pendingDrawCount}
        </span>
      )}
    </div>
  );

  const classic2DView = (
    <>
      {/* Opponents Bar */}
      <div style={{ display: 'flex', gap: 10, overflowX: 'auto', paddingBottom: 4 }}>
        {view.players
          .filter((p) => p.playerId !== view.myPlayerId)
          .map((opp) => {
            const active = opp.playerId === view.currentTurnPlayerId;
            const catchable = view.catchablePlayerId === opp.playerId && !isSpectator;
            return (
              <div
                key={opp.playerId}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  padding: '8px 12px',
                  borderRadius: 14,
                  background: active ? 'rgba(255, 159, 28, 0.14)' : '#0e1422',
                  border: active ? '1px solid #FF9F1C' : '1px solid var(--av-border)',
                  flexShrink: 0,
                }}
              >
                <Avatar config={opp.avatarConfig} size={34} isBot={opp.isBot} />
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: '0.84rem', fontWeight: 700, whiteSpace: 'nowrap' }}>{opp.nickname}</div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--av-text-muted)' }} className="tabular">
                    {opp.cardCount} {locale === 'en' ? 'cards' : 'kartu'}
                    {opp.calledClash ? ' • CLASH!' : ''}
                  </div>
                </div>
                {catchable && (
                  <ArcadeButton
                    variant="danger"
                    size="sm"
                    onClick={() => {
                      sfx.capture();
                      onAction({ type: 'CATCH_CLASH', targetPlayerId: opp.playerId });
                    }}
                  >
                    <ShieldAlert size={14} />
                    CATCH!
                  </ArcadeButton>
                )}
              </div>
            );
          })}
      </div>

      {/* Center Table */}
      <div
        style={{
          borderRadius: 20,
          background: 'radial-gradient(circle at 50% 45%, #1d2a44 0%, #0e1526 78%)',
          border: '1px solid var(--av-border-strong)',
          padding: '22px 16px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 16,
          position: 'relative',
        }}
      >
        {/* Status strip */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
          {statusPills}
        </div>

        {/* Deck + Discard */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 22, flexWrap: 'wrap', justifyContent: 'center' }}>
          <button
            type="button"
            disabled={!isMyTurn}
            onClick={handleDrawCard}
            style={{
              width: 112,
              height: 162,
              borderRadius: 14,
              border: '2px solid rgba(255,255,255,0.28)',
              background: 'linear-gradient(155deg, #1b2842 0%, #0d1424 100%)',
              color: '#f3f6fc',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              cursor: isMyTurn ? 'pointer' : 'default',
              opacity: isMyTurn ? 1 : 0.65,
              boxShadow: '0 8px 20px rgba(0,0,0,0.48)',
              fontFamily: 'var(--av-font-display)',
              fontWeight: 800,
            }}
          >
            <span style={{ fontSize: '0.88rem', color: 'var(--av-amber)' }}>
              {view.pendingDrawCount > 0
                ? `+${view.pendingDrawCount}`
                : locale === 'en'
                  ? 'DRAW'
                  : 'AMBIL'}
            </span>
            <span className="tabular" style={{ fontSize: '0.78rem', color: 'var(--av-text-muted)' }}>
              {view.drawPileCount}
            </span>
          </button>

          <CardFace card={view.topCard} size="lg" playable />
        </div>

        <div style={{ fontSize: '0.85rem', color: 'var(--av-text-muted)', textAlign: 'center', minHeight: 20 }}>
          {view.lastEvent}
        </div>

        {/* Turn banner & CLASH shout */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
          <span
            className={`av-mini-pill ${isMyTurn ? 'av-mini-pill-amber' : ''}`}
            style={{ padding: '6px 14px', fontSize: '0.82rem' }}
          >
            {turnLabel}
          </span>

          {showClashButton && (
            <ArcadeButton
              variant="danger"
              size="sm"
              onClick={() => {
                sfx.countdown(true);
                onAction({ type: 'CALL_CLASH' });
              }}
            >
              CLASH!
            </ArcadeButton>
          )}
        </div>
      </div>
    </>
  );

  const is3DActive = viewMode === '3d' && webglAvailable;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* Top toolbar with status pills (in 3D) and 3D/2D toggle */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: is3DActive ? 'space-between' : 'flex-end',
          gap: 10,
          flexWrap: 'wrap',
        }}
      >
        {is3DActive && statusPills}
        <ViewModeToggle3D
          mode={is3DActive ? '3d' : '2d'}
          onChange={setViewMode}
          locale={locale}
          disabled3d={!webglAvailable}
        />
      </div>

      {is3DActive ? (
        <>
          {catchablePlayer && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                padding: '8px 12px',
                borderRadius: 14,
                background: 'rgba(255, 77, 109, 0.14)',
                border: '1px solid #FF4D6D',
                flexWrap: 'wrap',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                <Avatar config={catchablePlayer.avatarConfig} size={30} isBot={catchablePlayer.isBot} />
                <span style={{ fontSize: '0.84rem', fontWeight: 700, color: '#ffe4e6' }}>
                  {catchablePlayer.nickname}{' '}
                  {locale === 'en' ? 'forgot to call CLASH!' : 'lupa teriak CLASH!'}
                </span>
              </div>
              <ArcadeButton
                variant="danger"
                size="sm"
                onClick={() => {
                  sfx.capture();
                  onAction({ type: 'CATCH_CLASH', targetPlayerId: catchablePlayer.playerId });
                }}
              >
                <ShieldAlert size={14} />
                {locale === 'en' ? 'Catch!' : 'Catch!'}
              </ArcadeButton>
            </div>
          )}

          <div style={{ position: 'relative' }}>
            <ColorClashScene3D
              view={view}
              locale={locale}
              isSpectator={isSpectator}
              isMyTurn={isMyTurn}
              onDraw={handleDrawCard}
              fallback={classic2DView}
              onWebGLContextLost={() => {
                setWebglAvailable(false);
                setViewMode('2d');
              }}
            />
          </div>

          {/* Slim Turn Banner, Spectator Notice, Last Event & CLASH! Bar */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              flexWrap: 'wrap',
              padding: '8px 12px',
              borderRadius: 14,
              background: 'rgba(13, 59, 62, 0.45)',
              border: '1px solid var(--av-border)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', minWidth: 0 }}>
              <span
                className={`av-mini-pill ${isMyTurn ? 'av-mini-pill-amber' : ''}`}
                style={{ padding: '5px 12px', fontSize: '0.8rem', flexShrink: 0 }}
              >
                {turnLabel}
              </span>
              {view.lastEvent && (
                <span style={{ fontSize: '0.82rem', color: 'var(--av-text-muted)' }}>
                  {view.lastEvent}
                </span>
              )}
            </div>

            {showClashButton && (
              <ArcadeButton
                variant="danger"
                size="sm"
                onClick={() => {
                  sfx.countdown(true);
                  onAction({ type: 'CALL_CLASH' });
                }}
              >
                CLASH!
              </ArcadeButton>
            )}
          </div>
        </>
      ) : (
        classic2DView
      )}

      {/* My Hidden Hand */}
      {!isSpectator && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--av-text-muted)', textTransform: 'uppercase' }}>
              {locale === 'en' ? `Your Hand (${view.myHand.length})` : `Kartumu (${view.myHand.length})`}
            </span>
            {isMyTurn && playableIds.size === 0 && (
              <ArcadeButton
                variant="cyan"
                size="sm"
                onClick={() => {
                  sfx.click();
                  onAction({ type: 'DRAW_CARD' });
                }}
              >
                {view.pendingDrawCount > 0
                  ? `${locale === 'en' ? 'Draw' : 'Ambil'} +${view.pendingDrawCount}`
                  : locale === 'en'
                    ? 'Draw Card'
                    : 'Ambil Kartu'}
              </ArcadeButton>
            )}
          </div>
          <div
            style={{
              display: 'flex',
              gap: 10,
              overflowX: 'auto',
              padding: '16px 4px 10px',
              scrollbarWidth: 'thin',
              scrollbarColor: 'rgba(255,255,255,0.18) transparent',
            }}
          >
            {view.myHand.map((card) => (
              <CardFace
                key={card.id}
                card={card}
                playable={playableIds.has(card.id)}
                selected={pendingWildCard?.id === card.id}
                onClick={() => handleCardClick(card)}
              />
            ))}
          </div>
        </div>
      )}

      {/* Wild Color Picker Modal */}
      {pendingWildCard && (
        <div className="av-modal-backdrop" role="dialog" aria-modal="true">
          <div className="av-modal" style={{ maxWidth: 340, textAlign: 'center' }}>
            <h3 style={{ margin: '0 0 16px', fontFamily: 'var(--av-font-display)' }}>
              {locale === 'en' ? 'Choose Color' : 'Pilih Warna'}
            </h3>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              {CARD_COLORS.map((col) => (
                <button
                  key={col}
                  type="button"
                  onClick={() => {
                    sfx.hit(true);
                    onAction({
                      type: 'PLAY_CARD',
                      cardId: pendingWildCard.id,
                      chosenColor: col,
                    });
                    setPendingWildCard(null);
                  }}
                  style={{
                    padding: '16px 12px',
                    borderRadius: 14,
                    border: '2px solid rgba(255,255,255,0.45)',
                    background: COLOR_HEX[col],
                    color: '#0A0E17',
                    fontFamily: 'var(--av-font-display)',
                    fontWeight: 800,
                    fontSize: '0.96rem',
                    cursor: 'pointer',
                  }}
                >
                  {COLOR_LABELS[locale][col]}
                </button>
              ))}
            </div>
            <div style={{ marginTop: 14 }}>
              <ArcadeButton variant="ghost" size="sm" onClick={() => setPendingWildCard(null)}>
                {locale === 'en' ? 'Cancel' : 'Batal'}
              </ArcadeButton>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
