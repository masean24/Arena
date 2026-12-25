'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ArcadeButton, Avatar, sfx } from '@arenaverse/ui';
import { Eraser, Moon, Pencil, Send, Sun, Trash2, Trophy, Undo2 } from 'lucide-react';
import type { DrawGuessAction, DrawGuessPlayerView } from './core';
import type { VectorStroke } from './word-bank';

const PALETTE = [
  '#0F172A',
  '#475569',
  '#FFFFFF',
  '#EF4444',
  '#FF9F1C',
  '#FACC15',
  '#10B981',
  '#00B8F4',
  '#FB7185',
  '#78350F',
];

const BRUSH_SIZES = [4, 8, 14];
const LOGICAL_W = 800;
const LOGICAL_H = 500;

function drawStrokeOnCtx(
  ctx: CanvasRenderingContext2D,
  stroke: VectorStroke,
  canvasBg: 'light' | 'dark',
): void {
  if (stroke.points.length === 0) return;
  const resolvedColor =
    stroke.color === 'ERASER' ? (canvasBg === 'dark' ? '#111827' : '#F8FAFC') : stroke.color;
  ctx.save();
  ctx.strokeStyle = resolvedColor;
  ctx.fillStyle = resolvedColor;
  ctx.lineWidth = stroke.size;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const pts = stroke.points.map(([x, y]) => [x * LOGICAL_W, y * LOGICAL_H] as const);
  if (pts.length === 1) {
    ctx.beginPath();
    ctx.arc(pts[0][0], pts[0][1], stroke.size / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length - 1; i += 1) {
    const mx = (pts[i][0] + pts[i + 1][0]) / 2;
    const my = (pts[i][1] + pts[i + 1][1]) / 2;
    ctx.quadraticCurveTo(pts[i][0], pts[i][1], mx, my);
  }
  const last = pts[pts.length - 1];
  ctx.lineTo(last[0], last[1]);
  ctx.stroke();
  ctx.restore();
}

export interface DrawGuessStageProps {
  view: DrawGuessPlayerView;
  locale: 'id' | 'en';
  isSpectator?: boolean;
  onAction: (action: DrawGuessAction) => void;
  onReplay?: () => void;
  onExit?: () => void;
  exitLabel?: string;
}

export function DrawGuessStage({
  view,
  locale,
  isSpectator = false,
  onAction,
  onReplay,
  onExit,
  exitLabel,
}: DrawGuessStageProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const feedContainerRef = useRef<HTMLDivElement | null>(null);
  const drawingRef = useRef(false);
  const currentPtsRef = useRef<[number, number][]>([]);
  const strokeMetaRef = useRef<{ color: string; size: number }>({ color: '#0F172A', size: 8 });
  const hasFlushedSegmentRef = useRef(false);
  const pendingStrokesRef = useRef<VectorStroke[]>([]);
  const batchTimerRef = useRef<number | null>(null);
  const onActionRef = useRef(onAction);
  onActionRef.current = onAction;

  const [inkColor, setInkColor] = useState('#0F172A');
  const [brushSize, setBrushSize] = useState(8);
  const [eraser, setEraser] = useState(false);
  const [guessText, setGuessText] = useState('');

  const isDrawer = !isSpectator && view.myPlayerId === view.drawerPlayerId;
  const me = view.players.find((p) => p.playerId === view.myPlayerId);
  const canGuess = !isSpectator && !isDrawer && !me?.hasGuessed && view.phase === 'drawing';
  const secs = Math.ceil(view.phaseRemainingMs / 1000);
  const drawerName = view.players.find((p) => p.playerId === view.drawerPlayerId)?.nickname ?? '';

  const victoryPlayedRef = useRef(false);
  const prevHasGuessedRef = useRef(Boolean(me?.hasGuessed));
  const prevCloseRef = useRef<string | null>(view.myCloseFeedback);
  const prevLastFeedIdRef = useRef<string | null>(view.guessFeed[view.guessFeed.length - 1]?.id ?? null);

  useEffect(() => {
    if (view.phase === 'finished' && !victoryPlayedRef.current) {
      victoryPlayedRef.current = true;
      sfx.victory();
    } else if (view.phase !== 'finished') {
      victoryPlayedRef.current = false;
    }
  }, [view.phase]);

  useEffect(() => {
    const nowGuessed = Boolean(me?.hasGuessed);
    if (!prevHasGuessedRef.current && nowGuessed) {
      sfx.correct();
    }
    prevHasGuessedRef.current = nowGuessed;
  }, [me?.hasGuessed]);

  useEffect(() => {
    if (view.myCloseFeedback && view.myCloseFeedback !== prevCloseRef.current) {
      sfx.wrong();
    }
    prevCloseRef.current = view.myCloseFeedback;
  }, [view.myCloseFeedback]);

  useEffect(() => {
    const last = view.guessFeed[view.guessFeed.length - 1];
    const lastId = last?.id ?? null;
    if (last && lastId !== prevLastFeedIdRef.current && last.playerId === view.myPlayerId && last.kind === 'guess') {
      sfx.wrong();
    }
    prevLastFeedIdRef.current = lastId;
  }, [view.guessFeed, view.myPlayerId]);

  // Render authoritative strokes onto canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = view.canvasBg === 'dark' ? '#111827' : '#F8FAFC';
    ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

    for (const stroke of view.strokes) {
      drawStrokeOnCtx(ctx, stroke, view.canvasBg);
    }
    if (drawingRef.current && currentPtsRef.current.length > 0) {
      drawStrokeOnCtx(
        ctx,
        {
          color: strokeMetaRef.current.color,
          size: strokeMetaRef.current.size,
          points: currentPtsRef.current,
        },
        view.canvasBg,
      );
    }
  }, [view.canvasBg, view.strokes]);

  useEffect(() => {
    const el = feedContainerRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [view.guessFeed.length]);

  useEffect(() => {
    return () => {
      if (batchTimerRef.current !== null) {
        window.clearTimeout(batchTimerRef.current);
      }
    };
  }, []);

  if (view.phase === 'finished' && view.outcome) {
    return (
      <div className="av-blitz-stage">
        <div style={{ textAlign: 'center', padding: '8px 0' }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, color: 'var(--av-amber)', fontWeight: 700, marginBottom: 6 }}>
            <Trophy size={22} />
            <span>{locale === 'en' ? 'Draw & Guess Complete!' : 'Tebak Gambar Selesai!'}</span>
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

  const flushBatch = () => {
    if (pendingStrokesRef.current.length === 0) return;
    const payload = pendingStrokesRef.current;
    pendingStrokesRef.current = [];
    onActionRef.current({ type: 'ADD_STROKES', strokes: payload });
  };

  const flushActiveSegment = () => {
    const pts = currentPtsRef.current;
    if (pts.length < 2) return;
    const segment = pts.slice();
    // Retain last point so the next streamed segment joins seamlessly
    currentPtsRef.current = [pts[pts.length - 1]];
    hasFlushedSegmentRef.current = true;
    pendingStrokesRef.current.push({
      color: strokeMetaRef.current.color,
      size: strokeMetaRef.current.size,
      points: segment,
    });
    flushBatch();
  };

  const scheduleLiveFlush = () => {
    if (batchTimerRef.current !== null) return;
    batchTimerRef.current = window.setTimeout(() => {
      batchTimerRef.current = null;
      flushActiveSegment();
    }, 100);
  };

  const getNormPos = (e: React.PointerEvent<HTMLCanvasElement>): [number, number] => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    return [Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000];
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawer || view.phase !== 'drawing') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    hasFlushedSegmentRef.current = false;
    strokeMetaRef.current = { color: eraser ? 'ERASER' : inkColor, size: brushSize };
    const pos = getNormPos(e);
    currentPtsRef.current = [pos];

    const ctx = canvasRef.current?.getContext('2d');
    if (ctx) {
      drawStrokeOnCtx(
        ctx,
        { color: strokeMetaRef.current.color, size: strokeMetaRef.current.size, points: [pos] },
        view.canvasBg,
      );
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !isDrawer) return;
    const pos = getNormPos(e);
    currentPtsRef.current.push(pos);

    const ctx = canvasRef.current?.getContext('2d');
    if (ctx) {
      drawStrokeOnCtx(
        ctx,
        {
          color: strokeMetaRef.current.color,
          size: strokeMetaRef.current.size,
          points: currentPtsRef.current.slice(-3),
        },
        view.canvasBg,
      );
    }

    if (currentPtsRef.current.length >= 380) {
      if (batchTimerRef.current !== null) {
        window.clearTimeout(batchTimerRef.current);
        batchTimerRef.current = null;
      }
      flushActiveSegment();
    } else {
      scheduleLiveFlush();
    }
  };

  const handlePointerUp = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    if (batchTimerRef.current !== null) {
      window.clearTimeout(batchTimerRef.current);
      batchTimerRef.current = null;
    }
    const pts = currentPtsRef.current;
    currentPtsRef.current = [];
    if (pts.length > 0 && (!hasFlushedSegmentRef.current || pts.length >= 2)) {
      pendingStrokesRef.current.push({
        color: strokeMetaRef.current.color,
        size: strokeMetaRef.current.size,
        points: pts,
      });
    }
    hasFlushedSegmentRef.current = false;
    flushBatch();
  };

  const handleSubmitGuess = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = guessText.trim();
    if (!clean) return;
    sfx.click();
    onAction({ type: 'SUBMIT_GUESS', text: clean });
    setGuessText('');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {isSpectator && (
        <div style={{ display: 'flex', justifyContent: 'center' }}>
          <span className="av-mini-pill" style={{ padding: '6px 14px', fontSize: '0.82rem' }}>
            {locale === 'en' ? 'Spectating match' : 'Menonton pertandingan'}
          </span>
        </div>
      )}

      {/* HUD */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 10,
          padding: '10px 14px',
          borderRadius: 14,
          background: '#0e1422',
          border: '1px solid var(--av-border-strong)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span className="av-mini-pill tabular">
            {locale === 'en' ? 'Turn' : 'Giliran'} {view.turnNumber}/{view.totalTurns}
          </span>
          <span className="av-mini-pill av-mini-pill-amber tabular" style={{ fontSize: '0.82rem' }}>
            {secs}s
          </span>
        </div>

        <div style={{ fontFamily: 'var(--av-font-mono)', fontWeight: 800, fontSize: '1.1rem', letterSpacing: '0.14em', textAlign: 'center' }}>
          {view.secretWord ? view.secretWord.toUpperCase() : view.maskedHint || '...'}
        </div>

        <div style={{ fontSize: '0.8rem', color: 'var(--av-text-muted)' }}>
          {view.category ? `${view.category} · ` : ''}
          <strong>{drawerName}</strong>
        </div>
      </div>

      {/* Canvas + Overlays */}
      <div style={{ position: 'relative', borderRadius: 16, overflow: 'hidden', border: '2px solid rgba(255,255,255,0.14)', background: view.canvasBg === 'dark' ? '#111827' : '#F8FAFC' }}>
        <canvas
          ref={canvasRef}
          width={LOGICAL_W}
          height={LOGICAL_H}
          style={{
            width: '100%',
            height: 'auto',
            display: 'block',
            touchAction: 'none',
            cursor: isDrawer && view.phase === 'drawing' ? 'crosshair' : 'default',
          }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
        />

        {view.phase === 'choosing_word' && (
          <div style={{ position: 'absolute', inset: 0, background: 'rgba(10,14,23,0.88)', backdropFilter: 'blur(6px)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 20, gap: 14 }}>
            <h3 style={{ margin: 0, fontFamily: 'var(--av-font-display)', fontSize: '1.35rem', color: '#F3F6FC' }}>
              {isDrawer
                ? locale === 'en'
                  ? 'Pick a word to draw!'
                  : 'Pilih kata untuk digambar!'
                : locale === 'en'
                  ? `${drawerName} is picking a word...`
                  : `${drawerName} sedang memilih kata...`}
            </h3>
            {isDrawer && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'center' }}>
                {view.wordChoices.map((ch) => (
                  <ArcadeButton
                    key={ch.id}
                    variant="primary"
                    onClick={() => {
                      sfx.countdown(true);
                      onAction({ type: 'CHOOSE_WORD', wordId: ch.id });
                    }}
                  >
                    <span>{ch.word}</span>
                    <span style={{ fontSize: '0.72rem', opacity: 0.72 }}>({ch.category})</span>
                  </ArcadeButton>
                ))}
              </div>
            )}
          </div>
        )}

        {view.phase === 'turn_reveal' && (
          <div style={{ position: 'absolute', inset: 0, background: 'rgba(10,14,23,0.82)', backdropFilter: 'blur(4px)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 20, gap: 8 }}>
            <span style={{ fontSize: '0.84rem', color: 'var(--av-text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>
              {locale === 'en' ? 'The word was' : 'Jawabannya adalah'}
            </span>
            <div style={{ fontFamily: 'var(--av-font-display)', fontSize: '2rem', fontWeight: 800, color: 'var(--av-amber)' }}>
              {view.secretWord?.toUpperCase()}
            </div>
          </div>
        )}
      </div>

      {/* Drawer Toolbar */}
      {isDrawer && view.phase === 'drawing' && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, padding: '10px 12px', borderRadius: 14, background: '#0e1422', border: '1px solid var(--av-border)' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {PALETTE.map((col) => (
              <button
                key={col}
                type="button"
                aria-label={col}
                onClick={() => {
                  setEraser(false);
                  setInkColor(col);
                }}
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: '50%',
                  background: col,
                  border: !eraser && inkColor === col ? '3px solid #FF9F1C' : '1px solid rgba(255,255,255,0.28)',
                  cursor: 'pointer',
                }}
              />
            ))}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            {BRUSH_SIZES.map((sz) => (
              <button
                key={sz}
                type="button"
                className="av-chip"
                style={{ padding: '4px 10px', fontSize: '0.76rem' }}
                data-active={brushSize === sz}
                onClick={() => setBrushSize(sz)}
              >
                {sz}px
              </button>
            ))}
            <button
              type="button"
              className="av-icon-btn"
              title="Pen"
              style={{ borderColor: !eraser ? 'var(--av-amber)' : undefined }}
              onClick={() => setEraser(false)}
            >
              <Pencil size={15} />
            </button>
            <button
              type="button"
              className="av-icon-btn"
              title="Eraser"
              style={{ borderColor: eraser ? 'var(--av-amber)' : undefined }}
              onClick={() => setEraser(true)}
            >
              <Eraser size={15} />
            </button>
            <button
              type="button"
              className="av-icon-btn"
              title="Undo"
              onClick={() => onAction({ type: 'UNDO_STROKE' })}
            >
              <Undo2 size={15} />
            </button>
            <button
              type="button"
              className="av-icon-btn"
              title="Clear"
              onClick={() => onAction({ type: 'CLEAR_CANVAS' })}
            >
              <Trash2 size={15} />
            </button>
            <button
              type="button"
              className="av-icon-btn"
              title="Paper theme"
              onClick={() => onAction({ type: 'SET_BG', bg: view.canvasBg === 'light' ? 'dark' : 'light' })}
            >
              {view.canvasBg === 'light' ? <Moon size={15} /> : <Sun size={15} />}
            </button>
          </div>
        </div>
      )}

      {/* Scoreboard & Guess Feed */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {[...view.players]
            .sort((a, b) => b.score - a.score)
            .map((p) => (
              <div key={p.playerId} className="av-podium-row" style={{ padding: '7px 10px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                  <Avatar config={p.avatarConfig} size={26} isBot={p.isBot} />
                  <span style={{ fontSize: '0.82rem', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {p.nickname} {p.hasGuessed ? '✓' : ''}
                  </span>
                </div>
                <span className="tabular" style={{ fontWeight: 800, fontSize: '0.88rem' }}>{p.score}</span>
              </div>
            ))}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', borderRadius: 14, background: '#0e1422', border: '1px solid var(--av-border)', overflow: 'hidden' }}>
          <div
            ref={feedContainerRef}
            style={{ maxHeight: 160, overflowY: 'auto', padding: 10, display: 'flex', flexDirection: 'column', gap: 6 }}
          >
            {view.guessFeed.map((g) => (
              <div key={g.id} className="av-chat-msg" data-kind={g.kind === 'correct' ? 'emote' : 'chat'} style={{ padding: '5px 8px', fontSize: '0.8rem' }}>
                <span className="av-chat-author" style={{ color: g.kind === 'correct' ? '#10D9A0' : undefined }}>
                  {g.nickname}
                </span>
                <span>{g.text}</span>
              </div>
            ))}
          </div>

          {view.myCloseFeedback && (
            <div style={{ padding: '5px 10px', background: 'var(--av-amber-soft)', color: '#ffe2b3', fontSize: '0.78rem', fontWeight: 700 }}>
              {view.myCloseFeedback}
            </div>
          )}

          {canGuess && (
            <form onSubmit={handleSubmitGuess} className="av-chat-form">
              <input
                id="draw-guess-input"
                className="av-input"
                style={{ padding: '8px 10px', fontSize: '0.86rem' }}
                placeholder={locale === 'en' ? 'Type your guess...' : 'Ketik tebakanmu...'}
                value={guessText}
                onChange={(e) => setGuessText(e.target.value)}
                maxLength={50}
              />
              <ArcadeButton id="draw-guess-submit" type="submit" variant="cyan" size="sm">
                <Send size={14} />
              </ArcadeButton>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
