'use client';

import React, { use, useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  BRAND,
  GAMES_CATALOG,
  getGameById,
  sanitizeNickname,
} from '@arenaverse/config';
import {
  type BotDifficulty,
  type ClientMessage,
  type RoomChatMessage,
  type RoomSnapshot,
  type ServerMessage,
} from '@arenaverse/game-sdk';
import { WebRtcMeshVoiceTransport } from '@arenaverse/game-sdk/voice';
import { ArcadeButton, Avatar, EmoteBurst, sfx } from '@arenaverse/ui';
import {
  Bot,
  Check,
  Copy,
  Crown,
  Eye,
  Globe,
  Link2,
  Lock,
  LogOut,
  MessageSquare,
  Mic,
  MicOff,
  PhoneOff,
  Play,
  Send,
  Share2,
  Sparkles,
  Square,
  Trash2,
  Trophy,
  Users,
  Volume2,
  Wifi,
  HelpCircle,
} from 'lucide-react';
import { TopNav } from '@/components/TopNav';
import { AvatarStudioModal } from '@/components/AvatarStudioModal';
import { HowToPlayModal } from '@/components/HowToPlayModal';
import { GameStageRenderer } from '@/components/GameStageRenderer';
import { recordLocalMatch } from '@/lib/history-store';
import { incrementTournamentWins, recordDailyActivity } from '@/lib/progression-store';
import { shareOrDownloadMatchCard } from '@/lib/share-card';
import { useSession } from '@/lib/session';
import { getRealtimeWsUrl } from '@/lib/realtime-client';

const TEAM_SUPPORTED_GAMES = new Set([
  'color-clash',
  'capsa-banting',
  'trivia-arena',
  'domino-gaple',
  'codenames',
]);

const TOURNEY_SUPPORTED_GAMES = new Set([
  'connect-four',
  'chess-classic',
  'air-hockey-3d',
  'congklak',
]);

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

const CHEER_OPTIONS = [
  { kind: 'confetti', emoji: '🎉' },
  { kind: 'fire', emoji: '🔥' },
  { kind: 'clap', emoji: '👏' },
  { kind: 'wow', emoji: '🤩' },
] as const;

const CHEER_EMOJI_MAP: Record<'confetti' | 'fire' | 'clap' | 'wow', string> = {
  confetti: '🎉',
  fire: '🔥',
  clap: '👏',
  wow: '🤩',
};

interface CheerBurstItem {
  id: string;
  nickname: string;
  emoji: string;
  leftPct: number;
}

export default function PartyRoomPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code: rawCode } = use(params);
  const code = rawCode.toUpperCase();
  const router = useRouter();
  const { ready, playerId, nickname, avatarSerialized, equippedTitle, locale, ensureToken, t } = useSession();

  const [profileOpen, setProfileOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [recentEmotes, setRecentEmotes] = useState<Array<{ id: string; nickname: string; text: string }>>([]);
  const [cheerBursts, setCheerBursts] = useState<CheerBurstItem[]>([]);
  const [sharingCard, setSharingCard] = useState(false);
  const [room, setRoom] = useState<RoomSnapshot | null>(null);
  const [selfId, setSelfId] = useState(playerId);
  const [isSpectator, setIsSpectator] = useState(false);
  const [gameView, setGameView] = useState<{ phase?: string } | null>(null);
  const [wsState, setWsState] = useState<'connecting' | 'open' | 'reconnecting' | 'error'>('connecting');
  const [pingMs, setPingMs] = useState<number | null>(null);
  const [drawerTab, setDrawerTab] = useState<'chat' | 'voice'>('chat');
  const [chatInput, setChatInput] = useState('');
  const [botDifficulty, setBotDifficulty] = useState<BotDifficulty>('medium');
  const [emoteNonces, setEmoteNonces] = useState<Record<string, { text: string; nonce: number }>>({});
  const [toast, setToast] = useState<string | null>(null);
  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null);

  // Voice Mesh state
  const [voiceJoined, setVoiceJoined] = useState(false);
  const [voiceMuted, setVoiceMuted] = useState(false);
  const [pttActive, setPttActive] = useState(false);
  const [speakingMap, setSpeakingMap] = useState<Record<string, boolean>>({});
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [rankedNowMs, setRankedNowMs] = useState<number>(() => Date.now());

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTokenRef = useRef<string | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const intentionallyLeavingRef = useRef(false);
  const chatLogRef = useRef<HTMLDivElement | null>(null);
  const voiceRef = useRef<WebRtcMeshVoiceTransport | null>(null);
  const recordedTourneyIdRef = useRef<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2600);
  }, []);

  const ensureTokenRef = useRef(ensureToken);
  const tRef = useRef(t);
  const showToastRef = useRef(showToast);
  const selfIdRef = useRef(selfId);
  const nicknameRef = useRef(nickname);
  const avatarRef = useRef(avatarSerialized);
  const equippedTitleRef = useRef(equippedTitle);
  const localeRef = useRef(locale);
  ensureTokenRef.current = ensureToken;
  tRef.current = t;
  showToastRef.current = showToast;
  selfIdRef.current = selfId;
  nicknameRef.current = nickname;
  avatarRef.current = avatarSerialized;
  equippedTitleRef.current = equippedTitle;
  localeRef.current = locale;

  const sendWs = useCallback((msg: ClientMessage) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }, []);

  // Initialize swappable VoiceTransport
  useEffect(() => {
    voiceRef.current = new WebRtcMeshVoiceTransport({
      onSendSignal: (toPlayerId, payload) => {
        sendWs({ type: 'VOICE_SIGNAL', toPlayerId, payload });
      },
      onSpeakingChange: (levels) => setSpeakingMap(levels),
      onError: () => setVoiceError(tRef.current('voice.micError')),
    });
    return () => {
      voiceRef.current?.leave();
      voiceRef.current = null;
    };
  }, [sendWs]);

  // Connect WebSocket with automatic reconnect grace recovery (Strict-Mode safe)
  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    intentionallyLeavingRef.current = false;
    let localWs: WebSocket | null = null;
    let localReconnectTimer: number | null = null;

    const connect = async () => {
      try {
        const token = await ensureTokenRef.current();
        if (cancelled || intentionallyLeavingRef.current) return;

        const wsUrl = getRealtimeWsUrl(code, token, reconnectTokenRef.current, {
          nickname: nicknameRef.current,
          avatarConfig: avatarRef.current,
          locale: localeRef.current,
        });
        const ws = new WebSocket(wsUrl);
        localWs = ws;
        wsRef.current = ws;

        ws.onopen = () => {
          if (cancelled) {
            ws.close(1000, 'STALE_MOUNT');
            return;
          }
          setWsState('open');
          ws.send(JSON.stringify({ type: 'PING', ts: Date.now() }));
        };

        ws.onmessage = (event) => {
          if (cancelled) return;
          let msg: ServerMessage;
          try {
            msg = JSON.parse(String(event.data)) as ServerMessage;
          } catch {
            return;
          }

          if (msg.type === 'WELCOME') {
            selfIdRef.current = msg.playerId;
            setSelfId(msg.playerId);
            reconnectTokenRef.current = msg.reconnectToken;
            setRoom(msg.room);
            setIsSpectator(msg.isSpectator);
            setGameView((msg.gameView as { phase?: string } | null) ?? null);
            const me = msg.room.players.find((p) => p.playerId === msg.playerId);
            if (equippedTitleRef.current && me && me.title !== equippedTitleRef.current && ws.readyState === WebSocket.OPEN) {
              ws.send(
                JSON.stringify({
                  type: 'UPDATE_PROFILE',
                  nickname: sanitizeNickname(nicknameRef.current, me.nickname),
                  avatarConfig: avatarRef.current,
                  title: equippedTitleRef.current,
                }),
              );
            }
            sfx.join();
          } else if (msg.type === 'ROOM_STATE') {
            setRoom(msg.room);
            const activeIds = new Set([
              ...msg.room.players.filter((p) => p.inVoice).map((p) => p.playerId),
              ...msg.room.spectators.filter((s) => s.inVoice).map((s) => s.playerId),
            ]);
            voiceRef.current?.syncPeers([...activeIds]);
            setIsSpectator(msg.room.spectators.some((s) => s.playerId === selfIdRef.current));
            if (msg.room.status === 'waiting') {
              setGameView((prev) => (prev?.phase === 'finished' ? prev : null));
            }
          } else if (msg.type === 'GAME_STATE') {
            setGameView(msg.view as { phase?: string });
            setIsSpectator(msg.isSpectator);
          } else if (msg.type === 'MATCH_ENDED') {
            setRoom(msg.room);
            setGameView((prev) =>
              prev ? { ...prev, phase: 'finished', outcome: msg.outcome } : { phase: 'finished', outcome: msg.outcome },
            );
            const meRank = msg.outcome.rankings.find((r) => r.playerId === selfIdRef.current);
            if (meRank) {
              const mmrList = msg.outcome.matchSummary?.mmrChanges as
                | Array<{ playerId: string; mmrDelta: number }>
                | undefined;
              const myMmr = Array.isArray(mmrList)
                ? mmrList.find((c) => c.playerId === selfIdRef.current)
                : undefined;
              recordLocalMatch({
                id: `room-${code}-${msg.gameId}-${Date.now()}`,
                gameId: msg.gameId,
                mode: msg.room.mode ?? (msg.room.visibility === 'public' ? 'public' : 'party'),
                rank: meRank.rank,
                totalPlayers: msg.outcome.rankings.length,
                score: meRank.score,
                won: meRank.rank === 1,
                mmrDelta: myMmr?.mmrDelta,
                playedAt: new Date().toISOString(),
              });
              recordDailyActivity();
            }
          } else if (msg.type === 'CHAT_MESSAGE') {
            setRoom((prev) =>
              prev ? { ...prev, chat: [...prev.chat.slice(-59), msg.message] } : prev,
            );
          } else if (msg.type === 'EMOTE_EVENT') {
            sfx.emote();
            setEmoteNonces((prev) => ({
              ...prev,
              [msg.playerId]: { text: msg.text, nonce: msg.at },
            }));
            const eid = `${msg.playerId}-${msg.at}`;
            setRecentEmotes((prev) => [...prev.slice(-3), { id: eid, nickname: msg.nickname, text: msg.text }]);
            window.setTimeout(() => {
              setRecentEmotes((prev) => prev.filter((item) => item.id !== eid));
            }, 2800);
          } else if (msg.type === 'SPECTATOR_CHEER_EVENT') {
            sfx.emote();
            const cid = `${msg.playerId}-${msg.at}-${Math.random().toString(36).slice(2, 5)}`;
            const leftPct = 12 + Math.floor(Math.random() * 68);
            const emoji = CHEER_EMOJI_MAP[msg.kind] ?? '🎉';
            setCheerBursts((prev) => [...prev.slice(-7), { id: cid, nickname: msg.nickname, emoji, leftPct }]);
            window.setTimeout(() => {
              setCheerBursts((prev) => prev.filter((item) => item.id !== cid));
            }, 2600);
          } else if (msg.type === 'VOICE_SIGNAL') {
            voiceRef.current?.handleSignal(msg.fromPlayerId, msg.payload).catch(() => undefined);
          } else if (msg.type === 'PONG') {
            setPingMs(Math.max(1, Math.round(Date.now() - msg.ts)));
          } else if (msg.type === 'ERROR') {
            sfx.error();
            if (msg.code === 'RATE_LIMITED') {
              showToastRef.current(tRef.current('errors.rateLimited'));
            } else {
              showToastRef.current(msg.message);
            }
          }
        };

        ws.onclose = (ev) => {
          if (cancelled || intentionallyLeavingRef.current) return;
          if (ev.code === 1000 || ev.code === 4000 || ev.code === 4001) return;
          setWsState('reconnecting');
          localReconnectTimer = window.setTimeout(() => {
            if (!cancelled && !intentionallyLeavingRef.current) {
              connect().catch(() => setWsState('error'));
            }
          }, 1500);
          reconnectTimerRef.current = localReconnectTimer;
        };

        ws.onerror = () => {
          if (!cancelled && !intentionallyLeavingRef.current) {
            setWsState('reconnecting');
          }
        };
      } catch {
        if (!cancelled) setWsState('error');
      }
    };

    connect();

    const pingInterval = window.setInterval(() => {
      if (localWs?.readyState === WebSocket.OPEN) {
        localWs.send(JSON.stringify({ type: 'PING', ts: Date.now() }));
      }
    }, 10_000);

    return () => {
      cancelled = true;
      window.clearInterval(pingInterval);
      if (localReconnectTimer) window.clearTimeout(localReconnectTimer);
      if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
      if (localWs && (localWs.readyState === WebSocket.OPEN || localWs.readyState === WebSocket.CONNECTING)) {
        localWs.close(1000, 'NAVIGATE_AWAY');
      }
      if (wsRef.current === localWs) {
        wsRef.current = null;
      }
    };
  }, [code, ready]);

  useEffect(() => {
    const el = chatLogRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [room?.chat.length]);

  useEffect(() => {
    if (!room?.rankedCountdownEndsAt || room.status === 'playing') return;
    setRankedNowMs(Date.now());
    const iv = window.setInterval(() => setRankedNowMs(Date.now()), 250);
    return () => window.clearInterval(iv);
  }, [room?.rankedCountdownEndsAt, room?.status]);

  // KeyV Push-to-Talk when voice joined & not typing in an input (avoids colliding with Space jump in 3D games)
  useEffect(() => {
    if (!voiceJoined) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (e.code === 'KeyV' && !e.ctrlKey && !e.metaKey && !e.altKey && tag !== 'INPUT' && tag !== 'TEXTAREA' && !e.repeat) {
        e.preventDefault();
        setPttActive(true);
        voiceRef.current?.setMuted(false);
        sendWs({ type: 'VOICE_MUTE', muted: false });
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'KeyV' && pttActive) {
        setPttActive(false);
        voiceRef.current?.setMuted(voiceMuted);
        sendWs({ type: 'VOICE_MUTE', muted: voiceMuted });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [pttActive, sendWs, voiceJoined, voiceMuted]);

  const handleLeave = () => {
    intentionallyLeavingRef.current = true;
    voiceRef.current?.leave();
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.close(1000, 'LEAVE_ROOM');
    }
    sfx.leave();
    router.push('/');
  };

  const handleCopy = async (kind: 'code' | 'link') => {
    const text =
      kind === 'code'
        ? code
        : `${window.location.origin}/join/${code}`;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Fallback ignored
    }
    setCopiedType(kind);
    showToast(t('room.copied'));
    window.setTimeout(() => setCopiedType(null), 1600);
  };

  const handleShare = async () => {
    const link = `${window.location.origin}/join/${code}`;
    const text =
      locale === 'en'
        ? `Join my ${BRAND.name} party room (${code})! ${link}`
        : `Yuk mabar di Party Room ${BRAND.name} (${code})! ${link}`;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: `${BRAND.name} — ${code}`, text, url: link });
        return;
      } catch {
        // User canceled or unsupported — fall through to WhatsApp share
      }
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  };

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = chatInput.trim();
    if (!clean) return;
    sendWs({ type: 'CHAT_SEND', text: clean });
    setChatInput('');
  };

  const handleToggleVoice = async () => {
    if (!voiceRef.current) return;
    if (voiceJoined) {
      voiceRef.current.leave();
      setVoiceJoined(false);
      setVoiceError(null);
      sendWs({ type: 'VOICE_LEAVE' });
      return;
    }
    try {
      setVoiceError(null);
      const peers = room
        ? [
            ...room.players.filter((p) => p.inVoice && p.playerId !== selfId).map((p) => p.playerId),
            ...room.spectators.filter((s) => s.inVoice && s.playerId !== selfId).map((s) => s.playerId),
          ]
        : [];
      await voiceRef.current.join(selfId, peers);
      setVoiceJoined(true);
      setVoiceMuted(false);
      sendWs({ type: 'VOICE_JOIN' });
    } catch {
      setVoiceError(t('voice.micError'));
    }
  };

  const handleToggleMute = () => {
    const next = !voiceMuted;
    setVoiceMuted(next);
    voiceRef.current?.setMuted(next);
    sendWs({ type: 'VOICE_MUTE', muted: next });
  };

  const isHost = room?.hostPlayerId === selfId;
  const activeGame = room ? getGameById(room.gameId) : undefined;
  const myPlayer = room?.players.find((p) => p.playerId === selfId);
  const isTeamSupported = Boolean(room && room.mode !== 'ranked' && TEAM_SUPPORTED_GAMES.has(room.gameId));
  const isTeamMode = isTeamSupported && room?.houseRules?.teamMode === true;
  const isTourneySupported = Boolean(room && room.mode !== 'ranked' && TOURNEY_SUPPORTED_GAMES.has(room.gameId));
  const totalTourneyParticipants = (room?.players.length ?? 0) + (room?.spectators.length ?? 0);

  useEffect(() => {
    const tState = room?.tournament;
    if (!tState || tState.status !== 'finished' || !tState.championId) return;
    if (tState.championId !== selfId) return;
    if (recordedTourneyIdRef.current === tState.id) return;
    recordedTourneyIdRef.current = tState.id;
    incrementTournamentWins();
  }, [room?.tournament, selfId]);

  const handleShareScorecard = async () => {
    if (!room?.lastOutcome || sharingCard) return;
    setSharingCard(true);
    try {
      const rankings = room.lastOutcome.rankings ?? [];
      const me = rankings.find((r) => r.playerId === selfId) ?? rankings[0];
      const modeLabel =
        room.mode === 'ranked'
          ? t('profilePage.modeRanked')
          : room.mode === 'public'
            ? t('profilePage.modePublic')
            : t('profilePage.modeParty');
      const result = await shareOrDownloadMatchCard({
        gameTitle: activeGame?.title[locale] ?? room.gameId,
        modeLabel,
        playerName: me?.nickname ?? nickname,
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
      setSharingCard(false);
    }
  };

  const winningTeamSummary = (() => {
    const raw = room?.lastOutcome?.matchSummary?.teamStandings as unknown;
    if (!raw) return null;
    if (Array.isArray(raw) && raw.length > 0) {
      const list = raw as Array<{ team?: string; score?: number; won?: boolean; rank?: number }>;
      const winner =
        list.find((x) => x.won === true || x.rank === 1) ??
        [...list].sort((a, b) => Number(b.score ?? 0) - Number(a.score ?? 0))[0];
      if (winner?.team === 'A' || winner?.team === 'B') {
        return { team: winner.team as 'A' | 'B', score: winner.score };
      }
    }
    if (typeof raw === 'object' && raw !== null) {
      const rec = raw as Record<string, unknown>;
      if (typeof rec.A === 'number' && typeof rec.B === 'number') {
        return rec.A >= rec.B ? { team: 'A' as const, score: rec.A } : { team: 'B' as const, score: rec.B };
      }
    }
    return null;
  })();

  const voiceMembers = room
    ? [
        ...room.players.filter((p) => p.inVoice).map((p) => ({
          id: p.playerId,
          nickname: p.nickname,
          avatarConfig: p.avatarConfig,
          muted: p.voiceMuted,
        })),
        ...room.spectators.filter((s) => s.inVoice).map((s) => ({
          id: s.playerId,
          nickname: s.nickname,
          avatarConfig: s.avatarConfig,
          muted: s.voiceMuted,
        })),
      ]
    : [];

  const isImmersive3D = Boolean(room?.status === 'playing' && IMMERSIVE_3D_GAMES.has(room.gameId));

  return (
    <div className="av-shell">
      <TopNav showTabs={false} onOpenProfile={() => setProfileOpen(true)} />

      <main
        className="av-container av-room-wrap"
        style={
          isImmersive3D
            ? { flex: 1, maxWidth: 1420, padding: '12px 14px 28px', gap: 12 }
            : { flex: 1 }
        }
      >
        {/* Top Bar */}
        <header className="av-room-topbar">
          <div className="av-room-code-group">
            <span style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--av-text-muted)' }}>
              {t('room.codeLabel')}
            </span>
            <span className="av-room-code-pill" id="room-code-display">
              {code}
            </span>
            <ArcadeButton id="room-copy-code-btn" variant="secondary" size="sm" onClick={() => handleCopy('code')}>
              {copiedType === 'code' ? <Check size={14} /> : <Copy size={14} />}
              {t('room.copyCode')}
            </ArcadeButton>
            <ArcadeButton id="room-copy-link-btn" variant="cyan" size="sm" onClick={() => handleCopy('link')}>
              {copiedType === 'link' ? <Check size={14} /> : <Link2 size={14} />}
              {t('room.copyLink')}
            </ArcadeButton>
            <ArcadeButton id="room-share-btn" variant="emerald" size="sm" onClick={handleShare}>
              <Share2 size={14} />
              {t('room.shareWhatsApp')}
            </ArcadeButton>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            {room && room.mode === 'ranked' && (
              <span
                id="room-ranked-badge"
                className="av-mini-pill av-mini-pill-amber"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: '0.76rem', padding: '5px 10px' }}
              >
                <Trophy size={13} />
                {t('room.rankedBadge')}
              </span>
            )}
            {room && room.mode !== 'ranked' && (
              <span className="av-mini-pill" style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: '0.76rem', padding: '5px 10px' }}>
                {room.visibility === 'public' ? <Globe size={13} /> : <Lock size={13} />}
                {room.visibility === 'public' ? t('room.public') : t('room.private')}
              </span>
            )}
            <span className="av-mini-pill tabular" style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: '0.76rem', padding: '5px 10px' }}>
              <Wifi size={13} color={wsState === 'open' ? 'var(--av-emerald)' : 'var(--av-amber)'} />
              {pingMs ? `${pingMs} ms` : wsState}
            </span>
            <ArcadeButton id="room-leave-btn" variant="ghost" size="sm" onClick={handleLeave}>
              <LogOut size={15} />
              {t('room.leave')}
            </ArcadeButton>
          </div>
        </header>

        {!room ? (
          <div className="av-empty-box">
            <h3>{wsState === 'error' ? t('join.roomNotFound') : t('room.connecting')}</h3>
            <p style={{ margin: '0 0 18px' }}>
              {wsState === 'reconnecting' ? t('room.connectionLost') : ''}
            </p>
            <ArcadeButton variant="secondary" onClick={() => router.push('/')}>
              {t('join.backLobby')}
            </ArcadeButton>
          </div>
        ) : (
          <div className={`av-room-grid ${isImmersive3D ? 'av-room-grid-theater' : ''}`}>
            {/* Main Stage */}
            <section
              className={`av-stage-panel ${isImmersive3D ? 'av-stage-panel-theater' : ''}`}
              style={{ position: 'relative' }}
            >
              {cheerBursts.length > 0 && (
                <div className="av-cheer-burst-layer" aria-live="polite">
                  {cheerBursts.map((cb) => (
                    <div
                      key={cb.id}
                      className="av-cheer-burst"
                      style={{ left: `${cb.leftPct}%` }}
                    >
                      <span>{cb.emoji}</span>
                      <span>{cb.nickname}</span>
                    </div>
                  ))}
                </div>
              )}

              {room.status === 'playing' && recentEmotes.length > 0 && (
                <div className="av-ingame-emotes" aria-live="polite">
                  {recentEmotes.map((em) => (
                    <div key={em.id} className="av-ingame-emote-pill">
                      {em.nickname}: {em.text}
                    </div>
                  ))}
                </div>
              )}

              {/* Game Switcher Strip */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, gap: 8, flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--av-text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                      {t('room.switchGame')}
                    </span>
                    <ArcadeButton
                      id="room-guide-btn"
                      variant="ghost"
                      size="sm"
                      onClick={() => setGuideOpen(true)}
                      title={t('guide.button')}
                    >
                      <HelpCircle size={14} />
                      {t('guide.button')}
                    </ArcadeButton>
                  </div>
                  {!isHost && (
                    <span style={{ fontSize: '0.78rem', color: 'var(--av-text-dim)' }}>
                      {t('room.hostOnlySwitch')}
                    </span>
                  )}
                </div>

                <div className="av-switcher-strip">
                  {GAMES_CATALOG.map((g) => {
                    const blockedByRanked = room.mode === 'ranked' && !g.rankedEnabled;
                    return (
                      <button
                        key={g.id}
                        id={`switcher-${g.id}`}
                        type="button"
                        className="av-switcher-item"
                        data-active={room.gameId === g.id}
                        disabled={!isHost || blockedByRanked}
                        title={blockedByRanked ? t('ranked.noBotsNote') : undefined}
                        onClick={() => {
                          sfx.click();
                          sendWs({ type: 'SWITCH_GAME', gameId: g.id });
                        }}
                      >
                        <img src={g.art} alt="" />
                        <span>{g.title[locale]}</span>
                        {g.status === 'playable' && (
                          <span style={{ width: 7, height: 7, borderRadius: '50%', background: 'var(--av-emerald)' }} />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Mini Tournament Bracket Panel */}
              {room.tournament && (
                <div className="av-tourney-panel" id="room-tourney-panel">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <Trophy size={17} color="var(--av-amber)" />
                      <strong style={{ fontFamily: 'var(--av-font-display)', fontSize: '0.98rem' }}>
                        {t('v3.tournamentTitle')}
                      </strong>
                    </div>
                    {isHost && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        {room.tournament.status === 'active' && room.status === 'waiting' && (
                          <ArcadeButton
                            id="tourney-next-btn"
                            variant="primary"
                            size="sm"
                            onClick={() => sendWs({ type: 'ADVANCE_TOURNAMENT' })}
                          >
                            <Play size={13} />
                            {t('v3.nextMatch')}
                          </ArcadeButton>
                        )}
                        <ArcadeButton
                          id="tourney-stop-btn"
                          variant="ghost"
                          size="sm"
                          onClick={() => sendWs({ type: 'STOP_TOURNAMENT' })}
                        >
                          <Square size={12} />
                          {t('v3.stopTournament')}
                        </ArcadeButton>
                      </div>
                    )}
                  </div>

                  {room.tournament.status === 'finished' && room.tournament.championNickname && (
                    <div className="av-tourney-champion" id="tourney-champion-banner">
                      <Crown size={18} color="var(--av-amber)" />
                      <span>
                        {t('v3.champion')}: {room.tournament.championNickname}
                      </span>
                    </div>
                  )}

                  <div className="av-tourney-scroll">
                    {room.tournament.rounds.map((roundSlots, rIdx) => (
                      <div key={`round-${rIdx}`} className="av-tourney-round">
                        <span className="av-tourney-round-label">
                          {rIdx === room.tournament!.rounds.length - 1
                            ? 'Final'
                            : rIdx === room.tournament!.rounds.length - 2
                              ? 'Semifinal'
                              : `Round ${rIdx + 1}`}
                        </span>
                        {roundSlots.map((slot, mIdx) => {
                          const isActive =
                            room.tournament!.status === 'active' &&
                            room.tournament!.currentRoundIndex === rIdx &&
                            room.tournament!.currentMatchIndex === mIdx &&
                            !slot.completed;
                          return (
                            <div
                              key={slot.id}
                              className="av-tourney-match"
                              data-active={isActive}
                              data-completed={slot.completed}
                            >
                              <div className="av-tourney-slot" data-winner={Boolean(slot.winnerId && slot.winnerId === slot.playerAId)}>
                                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                  {slot.playerANickname ?? (slot.isBye ? t('v3.bye') : '—')}
                                </span>
                                {slot.isBye && !slot.playerBId && (
                                  <span className="av-mini-pill av-mini-pill-amber">{t('v3.bye')}</span>
                                )}
                                {slot.winnerId && slot.winnerId === slot.playerAId && <Crown size={12} />}
                              </div>
                              <div className="av-tourney-slot" data-winner={Boolean(slot.winnerId && slot.winnerId === slot.playerBId)}>
                                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                  {slot.playerBNickname ?? (slot.isBye ? t('v3.bye') : '—')}
                                </span>
                                {slot.winnerId && slot.winnerId === slot.playerBId && <Crown size={12} />}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Active Game Stage vs Lobby Roster */}
              {room.status === 'playing' && gameView ? (
                <>
                  <GameStageRenderer
                    gameId={room.gameId}
                    view={gameView}
                    locale={locale}
                    isSpectator={isSpectator}
                    onAction={(action) => sendWs({ type: 'GAME_ACTION', action })}
                    onReplay={isHost ? () => sendWs({ type: 'START_MATCH' }) : undefined}
                    onExit={isHost ? () => sendWs({ type: 'STOP_MATCH' }) : undefined}
                  />

                  {isSpectator && (
                    <div className="av-cheer-bar" id="spectator-cheer-bar">
                      <div className="av-cheer-row">
                        <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--av-cyan)', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                          <Eye size={14} />
                          {(() => {
                            const pickedId = room.spectatorPredictions?.[selfId];
                            const picked = room.players.find((pl) => pl.playerId === pickedId);
                            return picked
                              ? t('v3.predicted', { name: picked.nickname })
                              : t('v3.predictPrompt');
                          })()}
                        </span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span style={{ fontSize: '0.73rem', fontWeight: 700, color: 'var(--av-text-muted)' }}>
                            {t('v3.cheerPrompt')}
                          </span>
                          {CHEER_OPTIONS.map((c) => (
                            <button
                              key={c.kind}
                              id={`cheer-btn-${c.kind}`}
                              type="button"
                              className="av-cheer-btn"
                              aria-label={`${t('v3.cheerPrompt')} ${c.emoji}`}
                              onClick={() => {
                                sfx.click();
                                sendWs({ type: 'SPECTATOR_CHEER', kind: c.kind });
                              }}
                            >
                              {c.emoji}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="av-filter-bar">
                        {room.players.map((pl) => {
                          const selected = room.spectatorPredictions?.[selfId] === pl.playerId;
                          return (
                            <button
                              key={pl.playerId}
                              id={`predict-player-${pl.playerId}`}
                              type="button"
                              className="av-chip"
                              data-active={selected}
                              onClick={() => {
                                sfx.click();
                                sendWs({ type: 'SPECTATOR_PREDICT', targetPlayerId: pl.playerId });
                              }}
                            >
                              {pl.nickname}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {isHost && room.mode !== 'ranked' && gameView.phase !== 'finished' && (
                    <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                      <ArcadeButton variant="secondary" size="sm" onClick={() => sendWs({ type: 'STOP_MATCH' })}>
                        <Square size={14} />
                        {t('room.stopMatch')}
                      </ArcadeButton>
                    </div>
                  )}
                </>
              ) : gameView && gameView.phase === 'finished' ? (
                <>
                  {winningTeamSummary && (
                    <div
                      className="av-team-winner-banner"
                      data-team={winningTeamSummary.team}
                      id="room-team-winner-banner"
                    >
                      <Trophy size={20} />
                      <span>
                        {t('v3.teamWinner', { team: winningTeamSummary.team })}
                        {typeof winningTeamSummary.score === 'number' ? ` · ${winningTeamSummary.score} pts` : ''}
                      </span>
                    </div>
                  )}
                  {Array.isArray((gameView as { players?: unknown[] }).players) ? (
                    <GameStageRenderer
                      gameId={room.gameId}
                      view={gameView}
                      locale={locale}
                      isSpectator={isSpectator}
                      onAction={() => undefined}
                      onReplay={isHost && room.mode !== 'ranked' ? () => sendWs({ type: 'START_MATCH' }) : undefined}
                      onExit={() => setGameView(null)}
                      exitLabel={t('blitz.backRoom')}
                    />
                  ) : (
                    <div className="av-blitz-stage">
                      <div style={{ textAlign: 'center', padding: '10px 0 6px' }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, color: 'var(--av-amber)', fontWeight: 700, marginBottom: 6 }}>
                          <Trophy size={22} />
                          <span>{t('blitz.roundOver')}</span>
                        </div>
                        <h2 style={{ margin: 0, fontFamily: 'var(--av-font-display)', fontSize: '1.65rem' }}>
                          {t('blitz.winner')}: {room.lastOutcome?.rankings?.[0]?.nickname ?? '-'}
                        </h2>
                      </div>
                      <div className="av-podium-list">
                        {(room.lastOutcome?.rankings ?? []).map((r) => (
                          <div key={r.playerId} className="av-podium-row" data-rank={r.rank}>
                            <span style={{ fontWeight: 700 }}>#{r.rank} {r.nickname}</span>
                            <span className="tabular" style={{ fontWeight: 800 }}>{r.score}</span>
                          </div>
                        ))}
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap' }}>
                        <ArcadeButton variant="secondary" onClick={() => setGameView(null)}>
                          {t('blitz.backRoom')}
                        </ArcadeButton>
                      </div>
                    </div>
                  )}
                  {room.lastOutcome && (
                    <div style={{ display: 'flex', justifyContent: 'center' }}>
                      <ArcadeButton
                        id="room-share-card-btn"
                        variant="emerald"
                        size="sm"
                        disabled={sharingCard}
                        onClick={handleShareScorecard}
                      >
                        <Share2 size={15} />
                        {locale === 'id' ? 'Bagikan Hasil (PNG)' : 'Share Result (PNG)'}
                      </ArcadeButton>
                    </div>
                  )}
                  {Array.isArray(room.lastOutcome?.matchSummary?.mmrChanges) && (
                    <div className="av-mmr-strip">
                      <strong style={{ fontSize: '0.82rem', color: 'var(--av-amber)', marginRight: 6 }}>
                        {t('room.mmrChanges')}:
                      </strong>
                      {(
                        room.lastOutcome!.matchSummary.mmrChanges as Array<{
                          playerId: string;
                          mmrDelta: number;
                          mmrAfter: number;
                        }>
                      ).map((c) => {
                        const p = room.players.find((pl) => pl.playerId === c.playerId);
                        const sign = c.mmrDelta >= 0 ? '+' : '';
                        return (
                          <span
                            key={c.playerId}
                            className={
                              c.mmrDelta >= 0
                                ? 'av-mini-pill av-mini-pill-emerald tabular'
                                : 'av-mini-pill av-mini-pill-coral tabular'
                            }
                          >
                            {p?.nickname ?? c.playerId.slice(0, 6)}: {sign}
                            {c.mmrDelta} MMR ({c.mmrAfter})
                          </span>
                        );
                      })}
                    </div>
                  )}
                  {room.mode !== 'ranked' && (
                    <div className="av-vote-bar">
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                        <strong style={{ fontSize: '0.84rem', color: 'var(--av-text)' }}>
                          {t('room.voteNextGame')}
                        </strong>
                        {!isSpectator && (() => {
                          const readyList = room.rematchReadyIds ?? [];
                          const amReady = readyList.includes(selfId);
                          const humanOnline = room.players.filter((p) => !p.isBot && p.connectionStatus === 'online').length;
                          return (
                            <ArcadeButton
                              id="room-rematch-ready-btn"
                              variant={amReady ? 'emerald' : 'secondary'}
                              size="sm"
                              onClick={() => sendWs({ type: 'REMATCH_READY', ready: !amReady })}
                            >
                              {amReady
                                ? `${t('room.rematchReady')} (${readyList.length}/${Math.max(1, humanOnline)})`
                                : `${t('room.rematchWaiting')} (${readyList.length}/${Math.max(1, humanOnline)})`}
                            </ArcadeButton>
                          );
                        })()}
                      </div>
                      <div className="av-filter-bar">
                        {GAMES_CATALOG.filter((g) => g.status === 'playable').map((g) => {
                          const votes = Object.values(room.nextGameVotes ?? {}).filter((id) => id === g.id).length;
                          const myVote = room.nextGameVotes?.[selfId] === g.id;
                          return (
                            <button
                              key={g.id}
                              id={`vote-game-${g.id}`}
                              type="button"
                              className="av-chip"
                              data-active={myVote}
                              onClick={() => {
                                sfx.click();
                                sendWs({ type: 'VOTE_NEXT_GAME', gameId: g.id });
                              }}
                            >
                              {g.title[locale]}
                              {votes > 0 ? ` (${votes})` : ''}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <>
                  {room.mode === 'ranked' && (
                    <div className="av-ranked-banner">
                      <Trophy size={16} color="var(--av-amber)" />
                      <span>
                        {room.rankedCountdownEndsAt && room.rankedCountdownEndsAt > rankedNowMs
                          ? t('room.rankedCountdown', {
                              sec: Math.max(1, Math.ceil((room.rankedCountdownEndsAt - rankedNowMs) / 1000)),
                            })
                          : t('room.rankedNoBotsBanner')}
                      </span>
                    </div>
                  )}

                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
                    <div>
                      <h1 style={{ margin: '0 0 4px', fontFamily: 'var(--av-font-display)', fontSize: '1.6rem' }}>
                        {activeGame?.title[locale] ?? room.gameId}
                      </h1>
                      <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--av-text-muted)' }}>
                        {activeGame?.subtitle[locale]}
                      </p>
                    </div>
                    <span className="av-mini-pill tabular" style={{ fontSize: '0.8rem', padding: '5px 12px' }}>
                      {t('room.playersTitle', { count: room.players.length, max: room.maxPlayers })}
                    </span>
                  </div>

                  {activeGame?.status !== 'playable' && (
                    <div
                      style={{
                        padding: '12px 14px',
                        borderRadius: 12,
                        background: 'var(--av-amber-soft)',
                        color: '#F2D59B',
                        fontSize: '0.86rem',
                        fontWeight: 600,
                      }}
                    >
                      {t('room.comingSoonHost')}
                    </div>
                  )}

                  {room.gameId === 'color-clash' && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        disabled={!isHost}
                        className="av-chip"
                        data-active={room.houseRules?.stackDrawCards !== false}
                        onClick={() =>
                          sendWs({
                            type: 'SET_HOUSE_RULES',
                            houseRules: {
                              ...room.houseRules,
                              stackDrawCards: room.houseRules?.stackDrawCards === false,
                            },
                          })
                        }
                      >
                        {locale === 'en' ? 'Stack +2 / +4' : 'Tumpuk +2 / +4'}:{' '}
                        {room.houseRules?.stackDrawCards === false ? 'OFF' : 'ON'}
                      </button>
                    </div>
                  )}

                  {room.gameId === 'undercover' && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        id="rule-undercover-mrwhite"
                        disabled={!isHost}
                        className="av-chip"
                        data-active={room.houseRules?.enableMrWhite !== false}
                        onClick={() =>
                          sendWs({
                            type: 'SET_HOUSE_RULES',
                            houseRules: {
                              ...room.houseRules,
                              enableMrWhite: room.houseRules?.enableMrWhite === false,
                            },
                          })
                        }
                      >
                        Mr. White (5–8p): {room.houseRules?.enableMrWhite === false ? 'OFF' : 'ON'}
                      </button>
                    </div>
                  )}

                  {room.gameId === 'connect-four' && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      {([
                        { id: 'connect4', label: 'Connect 4 (7×6)' },
                        { id: 'gomoku', label: 'Gomoku (15×15)' },
                      ] as const).map((v) => {
                        const currentVariant = room.houseRules?.variant === 'gomoku' ? 'gomoku' : 'connect4';
                        return (
                          <button
                            key={v.id}
                            id={`rule-c4-${v.id}`}
                            type="button"
                            disabled={!isHost}
                            className="av-chip"
                            data-active={currentVariant === v.id}
                            onClick={() =>
                              sendWs({
                                type: 'SET_HOUSE_RULES',
                                houseRules: { ...room.houseRules, variant: v.id },
                              })
                            }
                          >
                            {v.label}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {room.gameId === 'trivia-arena' && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      {([
                        { id: 'all', idLabel: 'Semua', enLabel: 'All' },
                        { id: 'indonesia', idLabel: 'Indonesia', enLabel: 'Indonesia' },
                        { id: 'science', idLabel: 'Sains', enLabel: 'Science' },
                        { id: 'pop', idLabel: 'Pop', enLabel: 'Pop' },
                        { id: 'sports', idLabel: 'Olahraga', enLabel: 'Sports' },
                        { id: 'tech', idLabel: 'Teknologi', enLabel: 'Tech' },
                      ] as const).map((cat) => {
                        const activeCat = typeof room.houseRules?.category === 'string' ? room.houseRules.category : 'all';
                        return (
                          <button
                            key={cat.id}
                            id={`rule-trivia-${cat.id}`}
                            type="button"
                            disabled={!isHost}
                            className="av-chip"
                            data-active={activeCat === cat.id}
                            onClick={() =>
                              sendWs({
                                type: 'SET_HOUSE_RULES',
                                houseRules: { ...room.houseRules, category: cat.id },
                              })
                            }
                          >
                            {locale === 'en' ? cat.enLabel : cat.idLabel}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {room.gameId === 'chess-classic' && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      {([
                        { id: 'blitz', label: 'Blitz (3+2)' },
                        { id: 'rapid', label: 'Rapid (10+0)' },
                      ] as const).map((tc) => {
                        const activeTc = room.houseRules?.timeControl === 'rapid' ? 'rapid' : 'blitz';
                        return (
                          <button
                            key={tc.id}
                            id={`rule-chess-${tc.id}`}
                            type="button"
                            disabled={!isHost}
                            className="av-chip"
                            data-active={activeTc === tc.id}
                            onClick={() =>
                              sendWs({
                                type: 'SET_HOUSE_RULES',
                                houseRules: { ...room.houseRules, timeControl: tc.id },
                              })
                            }
                          >
                            {tc.label}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {room.gameId === 'sambung-kata' && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      {([
                        { id: 1, idLabel: '1 Huruf Akhir', enLabel: 'Last 1 Letter' },
                        { id: 2, idLabel: '2 Huruf Akhir (Sulit)', enLabel: 'Last 2 Letters (Hard)' },
                      ] as const).map((ml) => {
                        const activeMl = room.houseRules?.matchLetters === 2 ? 2 : 1;
                        return (
                          <button
                            key={ml.id}
                            id={`rule-sk-${ml.id}`}
                            type="button"
                            disabled={!isHost}
                            className="av-chip"
                            data-active={activeMl === ml.id}
                            onClick={() =>
                              sendWs({
                                type: 'SET_HOUSE_RULES',
                                houseRules: { ...room.houseRules, matchLetters: ml.id },
                              })
                            }
                          >
                            {locale === 'en' ? ml.enLabel : ml.idLabel}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* 2v2 Team Mode Toggle (for supported non-ranked games) */}
                  {isTeamSupported && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        id="rule-team-mode"
                        disabled={!isHost}
                        className="av-chip"
                        data-active={isTeamMode}
                        onClick={() =>
                          sendWs({
                            type: 'SET_HOUSE_RULES',
                            houseRules: {
                              ...room.houseRules,
                              teamMode: !isTeamMode,
                            },
                          })
                        }
                      >
                        <Users size={13} style={{ verticalAlign: '-2px', marginRight: 5 }} />
                        {t('v3.teamMode')}: {isTeamMode ? '2v2 ON' : 'OFF'}
                      </button>
                    </div>
                  )}

                  {/* Player Roster */}
                  <div className="av-roster-grid">
                    {room.players.map((p) => {
                      const burst = emoteNonces[p.playerId];
                      const isSelf = p.playerId === selfId;
                      const canAssignTeam = isTeamMode && (isHost || isSelf);
                      return (
                        <div key={p.playerId} className="av-player-slot" data-self={isSelf}>
                          {burst && Date.now() - burst.nonce < 2500 && (
                            <EmoteBurst text={burst.text} nonce={burst.nonce} />
                          )}
                          <Avatar
                            config={p.avatarConfig}
                            size={58}
                            isBot={p.isBot}
                            speaking={Boolean(speakingMap[p.playerId])}
                          />
                          <div className="av-player-slot-name">
                            {p.nickname} {isSelf ? `(${t('room.youTag')})` : ''}
                          </div>
                          {p.title && (
                            <span className="av-title-pill" title={p.title}>
                              <Sparkles size={10} />
                              {p.title}
                            </span>
                          )}
                          {isTeamMode && (
                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                              <button
                                type="button"
                                className="av-team-pill-a"
                                data-active={p.team === 'A'}
                                disabled={!canAssignTeam}
                                aria-label={`${t('v3.teamA')} - ${p.nickname}`}
                                onClick={() =>
                                  sendWs({
                                    type: 'SET_TEAM',
                                    playerId: p.playerId,
                                    team: p.team === 'A' ? null : 'A',
                                  })
                                }
                              >
                                A
                              </button>
                              <button
                                type="button"
                                className="av-team-pill-b"
                                data-active={p.team === 'B'}
                                disabled={!canAssignTeam}
                                aria-label={`${t('v3.teamB')} - ${p.nickname}`}
                                onClick={() =>
                                  sendWs({
                                    type: 'SET_TEAM',
                                    playerId: p.playerId,
                                    team: p.team === 'B' ? null : 'B',
                                  })
                                }
                              >
                                B
                              </button>
                            </div>
                          )}
                          <div className="av-player-slot-badges">
                            {p.isHost && (
                              <span className="av-mini-pill av-mini-pill-amber">
                                <Crown size={10} style={{ verticalAlign: '-1px', marginRight: 3 }} />
                                {t('room.hostBadge')}
                              </span>
                            )}
                            {p.isBot && (
                              <span className="av-mini-pill">
                                <Bot size={10} style={{ verticalAlign: '-1px', marginRight: 3 }} />
                                {t('room.botBadge')}
                              </span>
                            )}
                            {p.connectionStatus === 'reconnecting' && (
                              <span className="av-mini-pill av-mini-pill-coral">
                                {p.standInActive ? t('room.standIn') : t('room.reconnecting')}
                              </span>
                            )}
                            {!p.isHost && !p.isBot && p.connectionStatus === 'online' && (
                              <span className={p.ready ? 'av-mini-pill av-mini-pill-emerald' : 'av-mini-pill'}>
                                {p.ready ? t('room.ready') : t('room.notReady')}
                              </span>
                            )}
                          </div>
                          {isHost && room.mode !== 'ranked' && !isSelf && (
                            <button
                              type="button"
                              className="av-btn-ghost"
                              style={{ padding: '4px 8px', fontSize: '0.74rem', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4, borderRadius: 8 }}
                              onClick={() => sendWs({ type: 'REMOVE_MEMBER', playerId: p.playerId })}
                            >
                              <Trash2 size={12} /> {t('room.remove')}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Spectator Bench */}
                  {room.spectators.length > 0 && (
                    <div className="av-spectator-strip">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                        <span style={{ fontSize: '0.82rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                          <Eye size={14} color="var(--av-cyan)" />
                          {t('room.spectatorsTitle', { count: room.spectators.length })}
                        </span>
                        <span style={{ fontSize: '0.76rem', color: 'var(--av-text-dim)' }}>
                          {t('room.spectatorHint')}
                        </span>
                      </div>
                      <div className="av-spectator-list">
                        {room.spectators.map((s) => (
                          <div key={s.playerId} className="av-spectator-chip">
                            <Avatar config={s.avatarConfig} size={24} speaking={Boolean(speakingMap[s.playerId])} />
                            <span>{s.nickname}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Controls Bar */}
                  <div className="av-host-bar">
                    {isHost ? (
                      <>
                        {room.mode !== 'ranked' ? (
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                            <select
                              id="room-bot-difficulty"
                              className="av-select"
                              style={{ width: 'auto', padding: '8px 12px', fontSize: '0.84rem' }}
                              value={botDifficulty}
                              onChange={(e) => setBotDifficulty(e.target.value as BotDifficulty)}
                              aria-label="Bot difficulty"
                            >
                              <option value="easy">{t('blitz.easy')}</option>
                              <option value="medium">{t('blitz.medium')}</option>
                              <option value="hard">{t('blitz.hard')}</option>
                            </select>
                            <ArcadeButton
                              id="room-add-bot-btn"
                              variant="secondary"
                              size="sm"
                              disabled={room.players.length >= room.maxPlayers}
                              onClick={() => sendWs({ type: 'ADD_BOT', difficulty: botDifficulty })}
                            >
                              <Bot size={15} />
                              {t('room.addBot')}
                            </ArcadeButton>
                            <ArcadeButton
                              id="room-toggle-vis-btn"
                              variant="secondary"
                              size="sm"
                              onClick={() =>
                                sendWs({
                                  type: 'SET_VISIBILITY',
                                  visibility: room.visibility === 'public' ? 'private' : 'public',
                                })
                              }
                            >
                              {room.visibility === 'public' ? <Lock size={14} /> : <Globe size={14} />}
                              {room.visibility === 'public' ? t('room.togglePrivate') : t('room.togglePublic')}
                            </ArcadeButton>
                            {isTourneySupported && !room.tournament && (
                              <ArcadeButton
                                id="room-start-tourney-btn"
                                variant="cyan"
                                size="sm"
                                disabled={totalTourneyParticipants < 3}
                                title={totalTourneyParticipants < 3 ? t('v3.tourneyNeedPlayers') : undefined}
                                onClick={() => sendWs({ type: 'START_TOURNAMENT' })}
                              >
                                <Trophy size={14} />
                                {t('v3.startTournament')}
                              </ArcadeButton>
                            )}
                          </div>
                        ) : (
                          <span style={{ fontSize: '0.82rem', color: 'var(--av-text-muted)' }}>
                            {t('ranked.noBotsNote')}
                          </span>
                        )}

                        <ArcadeButton
                          id="room-start-match-btn"
                          variant="primary"
                          size="lg"
                          disabled={activeGame?.status !== 'playable'}
                          onClick={() => sendWs({ type: 'START_MATCH' })}
                        >
                          <Play size={18} />
                          {t('room.startMatch')}
                        </ArcadeButton>
                      </>
                    ) : myPlayer ? (
                      <ArcadeButton
                        id="room-ready-btn"
                        variant={myPlayer.ready ? 'secondary' : 'emerald'}
                        onClick={() => sendWs({ type: 'READY', ready: !myPlayer.ready })}
                      >
                        {myPlayer.ready ? t('room.notReady') : t('room.ready')}
                      </ArcadeButton>
                    ) : null}
                  </div>
                </>
              )}
            </section>

            {/* Right Drawer: Chat/Emotes & Voice Mesh */}
            <aside className="av-drawer">
              <div className="av-drawer-tabs">
                <button
                  id="drawer-tab-chat"
                  type="button"
                  className="av-drawer-tab"
                  data-active={drawerTab === 'chat'}
                  onClick={() => setDrawerTab('chat')}
                >
                  <MessageSquare size={15} />
                  {t('room.chatTab')}
                </button>
                <button
                  id="drawer-tab-voice"
                  type="button"
                  className="av-drawer-tab"
                  data-active={drawerTab === 'voice'}
                  onClick={() => setDrawerTab('voice')}
                >
                  <Mic size={15} />
                  {t('room.voiceTab')} ({voiceMembers.length})
                </button>
              </div>

              {drawerTab === 'chat' ? (
                <>
                  <div className="av-chat-log" id="room-chat-log" ref={chatLogRef}>
                    {room.chat.length === 0 ? (
                      <p style={{ textAlign: 'center', color: 'var(--av-text-dim)', fontSize: '0.84rem', marginTop: 28 }}>
                        {t('room.emptyChat')}
                      </p>
                    ) : (
                      room.chat.map((m: RoomChatMessage) => (
                        <div key={m.id} className="av-chat-msg" data-kind={m.kind}>
                          {m.kind !== 'system' && <span className="av-chat-author">{m.nickname}</span>}
                          <span>{m.text}</span>
                        </div>
                      ))
                    )}
                  </div>

                  <div className="av-emote-bar" aria-label={t('room.quickEmote')}>
                    {BRAND.social.quickEmotes.map((em) => (
                      <button
                        key={em}
                        type="button"
                        className="av-emote-btn"
                        onClick={() => sendWs({ type: 'EMOTE', text: em })}
                      >
                        {em}
                      </button>
                    ))}
                  </div>

                  <form className="av-chat-form" onSubmit={handleSendChat}>
                    <input
                      id="room-chat-input"
                      className="av-input"
                      style={{ padding: '9px 12px', fontSize: '0.88rem' }}
                      placeholder={t('room.chatPlaceholder')}
                      maxLength={200}
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                    />
                    <ArcadeButton id="room-chat-send-btn" type="submit" variant="cyan" size="sm" aria-label={t('room.send')}>
                      <Send size={15} />
                    </ArcadeButton>
                  </form>
                </>
              ) : (
                <div className="av-voice-panel">
                  <div>
                    <h3 style={{ margin: '0 0 4px', fontFamily: 'var(--av-font-display)', fontSize: '1rem' }}>
                      {t('voice.title')}
                    </h3>
                    <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--av-text-muted)', lineHeight: 1.45 }}>
                      {t('voice.subtitle')}
                    </p>
                  </div>

                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <ArcadeButton
                      id="voice-join-btn"
                      variant={voiceJoined ? 'danger' : 'emerald'}
                      size="sm"
                      onClick={handleToggleVoice}
                    >
                      {voiceJoined ? <PhoneOff size={15} /> : <Mic size={15} />}
                      {voiceJoined ? t('voice.leave') : t('voice.join')}
                    </ArcadeButton>

                    {voiceJoined && (
                      <ArcadeButton
                        id="voice-mute-btn"
                        variant="secondary"
                        size="sm"
                        onClick={handleToggleMute}
                      >
                        {voiceMuted ? <MicOff size={15} /> : <Mic size={15} />}
                        {voiceMuted ? t('voice.unmute') : t('voice.mute')}
                      </ArcadeButton>
                    )}
                  </div>

                  {voiceJoined && (
                    <div>
                      <button
                        type="button"
                        className="av-btn av-btn-secondary av-btn-sm"
                        style={{ width: '100%', background: pttActive ? 'var(--av-emerald)' : undefined, color: pttActive ? '#072217' : undefined }}
                        onPointerDown={() => {
                          setPttActive(true);
                          voiceRef.current?.setMuted(false);
                          sendWs({ type: 'VOICE_MUTE', muted: false });
                        }}
                        onPointerUp={() => {
                          setPttActive(false);
                          voiceRef.current?.setMuted(voiceMuted);
                          sendWs({ type: 'VOICE_MUTE', muted: voiceMuted });
                        }}
                        onPointerLeave={() => {
                          if (pttActive) {
                            setPttActive(false);
                            voiceRef.current?.setMuted(voiceMuted);
                            sendWs({ type: 'VOICE_MUTE', muted: voiceMuted });
                          }
                        }}
                      >
                        {t('voice.pttHold')}
                      </button>
                      <p style={{ margin: '6px 0 0', fontSize: '0.74rem', color: 'var(--av-text-dim)' }}>
                        {t('voice.pttHint')}
                      </p>
                    </div>
                  )}

                  {voiceError && (
                    <div style={{ padding: '9px 12px', borderRadius: 10, background: 'var(--av-coral-soft)', color: '#F7BDB9', fontSize: '0.8rem' }}>
                      {voiceError}
                    </div>
                  )}

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <span style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--av-text-muted)', textTransform: 'uppercase' }}>
                      {t('voice.connectedPeers', { count: voiceMembers.length })}
                    </span>
                    {voiceMembers.length === 0 ? (
                      <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--av-text-dim)' }}>
                        {t('voice.noPeers')}
                      </p>
                    ) : (
                      voiceMembers.map((peer) => (
                        <div key={peer.id} className="av-voice-peer">
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                            <Avatar config={peer.avatarConfig} size={30} speaking={Boolean(speakingMap[peer.id])} />
                            <div style={{ minWidth: 0 }}>
                              <div style={{ fontSize: '0.84rem', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {peer.nickname}
                              </div>
                              <div style={{ fontSize: '0.72rem', color: speakingMap[peer.id] ? 'var(--av-emerald)' : 'var(--av-text-dim)' }}>
                                {peer.muted ? t('voice.muted') : speakingMap[peer.id] ? t('voice.speaking') : 'Active'}
                              </div>
                            </div>
                          </div>
                          {peer.id !== selfId && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                              <Volume2 size={14} color="var(--av-text-dim)" />
                              <input
                                type="range"
                                min={0}
                                max={1}
                                step={0.1}
                                defaultValue={1}
                                style={{ width: 64 }}
                                aria-label={`Volume ${peer.nickname}`}
                                onChange={(e) => voiceRef.current?.setPeerVolume(peer.id, Number(e.target.value))}
                              />
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </aside>
          </div>
        )}
      </main>

      <AvatarStudioModal
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
        onSaved={(newNick, newAvatar) => {
          sendWs({
            type: 'UPDATE_PROFILE',
            nickname: sanitizeNickname(newNick, nickname),
            avatarConfig: JSON.stringify(newAvatar),
            title: equippedTitle || undefined,
          });
        }}
      />
      <HowToPlayModal
        gameId={guideOpen && room ? room.gameId : null}
        onClose={() => setGuideOpen(false)}
      />
      {toast && <div className="av-toast">{toast}</div>}
    </div>
  );
}
