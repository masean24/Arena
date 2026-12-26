import { z } from 'zod';
import {
  ALL_CAFE_DISTRICT_IDS,
  BRAND,
  JURAGAN_FRIEND_TIP_AMOUNT,
  censorProfanity,
  getGameById,
  getMaxPlayersForRoom,
  sanitizeNickname,
} from '@arenaverse/config';
import { CURRENT_SEASON_ID, getRankTier, type LeaderboardEntry } from '@arenaverse/db';
import type { PublicRoomSummary } from '@arenaverse/game-sdk';
import { extractBearerToken, signGuestToken, verifyAnyToken } from './auth';
import type { Env } from './env';
import { LobbyRegistryDO } from './lobby-registry-do';
import { PartyRoomDO } from './party-room-do';

export { LobbyRegistryDO, PartyRoomDO };

const CAFE_CODE_REGEX = /^JM-[A-Z0-9]{5}$/;
const CAFE_CODE_EXTRACT_REGEX = /\b(JM-[A-Z0-9]{5})\b/i;
const ALL_DISTRICT_SET: ReadonlySet<string> = new Set<string>(ALL_CAFE_DISTRICT_IDS);
const CAFE_API_DETAIL_REGEX = /^\/api\/cafe\/([^/]+)$/;
const CAFE_API_VISIT_REGEX = /^\/api\/cafe\/([^/]+)\/visit$/;
const textEncoder = new TextEncoder();

const GuestAuthSchema = z.object({
  playerId: z.string().min(4).max(64).optional(),
  nickname: z.string().min(2).max(24).default('Player'),
  avatarConfig: z.string().max(400).default('{}'),
  locale: z.enum(['id', 'en']).default('id'),
});

const CreateRoomSchema = z.object({
  gameId: z.string().min(2).max(40).default('warmup-blitz'),
  visibility: z.enum(['private', 'public']).default('private'),
  locale: z.enum(['id', 'en']).default('id'),
});

const QuickMatchSchema = z.object({
  gameId: z.string().min(2).max(40).default('warmup-blitz'),
  locale: z.enum(['id', 'en']).default('id'),
});

const RankedMatchSchema = z.object({
  gameId: z.string().min(2).max(40).default('color-clash'),
  locale: z.enum(['id', 'en']).default('id'),
});

const CafeSyncSchema = z.object({
  cafeCode: z
    .string()
    .transform((s) => s.trim().toUpperCase())
    .pipe(z.string().regex(CAFE_CODE_REGEX)),
  cafeName: z.string().min(1).max(60),
  day: z.number().finite(),
  tier: z.number().finite(),
  activeBranchId: z.string().refine((id) => ALL_DISTRICT_SET.has(id), 'INVALID_DISTRICT'),
  branchCount: z.number().finite(),
  assetCount: z.number().finite(),
  unlockedGamesCount: z.number().finite(),
  netWorth: z.number().finite(),
  cash: z.number().finite(),
  rating: z.number().finite(),
  duelsWon: z.number().finite(),
  enabledCosmetics: z.array(z.string()).max(8).optional(),
});

const CafeVisitSchema = z.object({
  stars: z.number().finite().default(5),
  text: z.string().max(240).default('Kafe seru banget!'),
  tip: z.number().finite().default(JURAGAN_FRIEND_TIP_AMOUNT),
});

const SupporterRedeemSchema = z.object({
  code: z.string().min(2).max(64),
  cafeCode: z
    .string()
    .transform((s) => s.trim().toUpperCase())
    .pipe(z.string().regex(CAFE_CODE_REGEX))
    .optional(),
});

const SaweriaWebhookSchema = z.object({
  id: z.string().min(1).max(128).optional(),
  donator_name: z.string().max(120).optional(),
  donator_email: z.string().max(160).optional().nullable(),
  amount_raw: z.number().finite().optional(),
  message: z.string().max(500).optional().nullable(),
});

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function bytesToHex(bytes: Uint8Array): string {
  let hex = '';
  for (let i = 0; i < bytes.length; i += 1) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

async function verifySaweriaSignature(
  rawBody: string,
  signatureHeader: string,
  secret: string,
): Promise<boolean> {
  const provided = signatureHeader.trim().toLowerCase().replace(/^sha256=/, '');
  if (!/^[0-9a-f]{64}$/.test(provided)) return false;
  const key = await crypto.subtle.importKey(
    'raw',
    textEncoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sigBuf = await crypto.subtle.sign('HMAC', key, textEncoder.encode(rawBody));
  const expected = bytesToHex(new Uint8Array(sigBuf));
  return timingSafeEqual(expected, provided);
}

function corsHeaders(req: Request, env: Env): Headers {
  const origin = req.headers.get('Origin') ?? '';
  const allowed = env.ALLOWED_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean);
  const allowLocalhost = allowed.some(
    (entry) => entry === '*' || entry.includes('localhost') || entry.includes('127.0.0.1'),
  );
  let isLocalOrigin = false;
  if (origin.startsWith('http://localhost:') || origin.startsWith('http://127.0.0.1:')) {
    try {
      const parsedOrigin = new URL(origin);
      isLocalOrigin =
        parsedOrigin.protocol === 'http:' &&
        (parsedOrigin.hostname === 'localhost' || parsedOrigin.hostname === '127.0.0.1');
    } catch {
      isLocalOrigin = false;
    }
  }
  const allowOrigin =
    allowed.includes('*') || allowed.includes(origin) || (allowLocalhost && isLocalOrigin)
      ? origin || '*'
      : allowed[0] ?? '*';

  const headers = new Headers();
  headers.set('Access-Control-Allow-Origin', allowOrigin);
  headers.set('Vary', 'Origin');
  headers.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  headers.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  headers.set('Access-Control-Max-Age', '86400');
  return headers;
}

function jsonWithCors(req: Request, env: Env, data: unknown, status = 200): Response {
  const headers = corsHeaders(req, env);
  headers.set('Content-Type', 'application/json');
  return new Response(JSON.stringify(data), { status, headers });
}

function getLobbyStub(env: Env, region: string) {
  const id = env.LOBBY_REGISTRY.idFromName(`lobby:${region}`);
  return env.LOBBY_REGISTRY.get(id, { locationHint: 'apac' });
}

function getRoomStub(env: Env, code: string) {
  const id = env.PARTY_ROOM.idFromName(`room:${code.toUpperCase()}`);
  return env.PARTY_ROOM.get(id, { locationHint: 'apac' });
}

async function createAllocatedRoom(
  env: Env,
  host: { playerId: string; nickname: string },
  params: {
    gameId: string;
    visibility: 'private' | 'public';
    mode?: 'party' | 'public' | 'ranked';
    locale: 'id' | 'en';
  },
): Promise<{ code: string; roomId: string; mode: 'party' | 'public' | 'ranked' }> {
  const catalog = getGameById(params.gameId);
  const safeGameId = catalog ? catalog.id : 'warmup-blitz';
  const mode = params.mode ?? (params.visibility === 'public' ? 'public' : 'party');
  const maxPlayers = getMaxPlayersForRoom(safeGameId, params.visibility);
  const lobby = getLobbyStub(env, env.REGION || BRAND.defaultRegion);

  const allocRes = await lobby.fetch('https://internal/allocate-code', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      gameId: safeGameId,
      visibility: params.visibility,
      mode,
      locale: params.locale,
      region: env.REGION || BRAND.defaultRegion,
      hostNickname: host.nickname,
      maxPlayers,
    }),
  });
  if (!allocRes.ok) {
    throw new Error('ALLOCATION_FAILED');
  }
  const { code, roomId } = (await allocRes.json()) as { code: string; roomId: string };

  const roomStub = getRoomStub(env, code);
  await roomStub.fetch('https://internal/init', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      code,
      gameId: safeGameId,
      visibility: params.visibility,
      mode,
      locale: params.locale,
      region: env.REGION || BRAND.defaultRegion,
      hostPlayerId: host.playerId,
      hostNickname: host.nickname,
    }),
  });

  return { code, roomId, mode };
}

interface SupabaseLeaderboardRow {
  user_id: string;
  game_id: string;
  season_id: string;
  mmr: number;
  wins: number;
  losses: number;
  games_played: number;
  peak_mmr: number;
  profiles?: { nickname?: string; avatar_config?: unknown } | Array<{ nickname?: string; avatar_config?: unknown }> | null;
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    if (req.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(req, env) });
    }

    const url = new URL(req.url);
    const region = env.REGION || BRAND.defaultRegion;

    // Health endpoint (edge telemetry & ping ms)
    if (req.method === 'GET' && url.pathname === '/api/health') {
      return jsonWithCors(req, env, { ok: true, region, ts: Date.now() });
    }

    // Guest Auth (HMAC-SHA256 — 0 Supabase Auth MAU consumed)
    if (req.method === 'POST' && url.pathname === '/api/auth/guest') {
      let raw: unknown;
      try {
        raw = await req.json();
      } catch {
        return jsonWithCors(req, env, { error: 'BAD_JSON' }, 400);
      }
      const parsed = GuestAuthSchema.safeParse(raw);
      if (!parsed.success) {
        return jsonWithCors(req, env, { error: 'INVALID_BODY' }, 400);
      }
      const playerId = parsed.data.playerId ?? `g_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
      const nickname = sanitizeNickname(parsed.data.nickname, 'Player');
      const token = await signGuestToken(
        {
          playerId,
          nickname,
          avatarConfig: parsed.data.avatarConfig,
          locale: parsed.data.locale,
          tier: 'guest',
        },
        env.GUEST_JWT_SECRET,
      );
      return jsonWithCors(req, env, {
        token,
        playerId,
        nickname,
        avatarConfig: parsed.data.avatarConfig,
        locale: parsed.data.locale,
        tier: 'guest',
      });
    }

    // Public Room Browser (casual rooms only; excludes Ranked)
    if (req.method === 'GET' && url.pathname === '/api/rooms') {
      const lobby = getLobbyStub(env, region);
      const q = new URLSearchParams();
      if (url.searchParams.get('gameId')) q.set('gameId', url.searchParams.get('gameId')!);
      if (url.searchParams.get('locale')) q.set('locale', url.searchParams.get('locale')!);
      const res = await lobby.fetch(`https://internal/rooms?${q.toString()}`);
      const data = await res.json();
      return jsonWithCors(req, env, data, res.status);
    }

    // Room Preview metadata (for /join/[code] & dynamic OG card)
    if (req.method === 'GET' && url.pathname.startsWith('/api/rooms/')) {
      const code = url.pathname.slice('/api/rooms/'.length).toUpperCase();
      if (!/^[A-Z0-9]{6}$/.test(code)) {
        return jsonWithCors(req, env, { error: 'INVALID_CODE' }, 400);
      }
      const lobby = getLobbyStub(env, region);
      const res = await lobby.fetch(`https://internal/room/${code}`);
      const data = await res.json();
      return jsonWithCors(req, env, data, res.status);
    }

    // Seasonal Leaderboard (Supabase REST when configured, Edge SQLite fallback otherwise)
    if (req.method === 'GET' && url.pathname === '/api/leaderboard') {
      const gameId = url.searchParams.get('gameId') || 'color-clash';
      const seasonId = url.searchParams.get('seasonId') || CURRENT_SEASON_ID;

      if (env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY) {
        try {
          const base = env.SUPABASE_URL.replace(/\/$/, '');
          const restUrl =
            `${base}/rest/v1/game_ratings?select=user_id,game_id,season_id,mmr,wins,losses,games_played,peak_mmr,profiles(nickname,avatar_config)` +
            `&game_id=eq.${encodeURIComponent(gameId)}&season_id=eq.${encodeURIComponent(seasonId)}&order=mmr.desc,wins.desc&limit=50`;
          const supaRes = await fetch(restUrl, {
            headers: {
              apikey: env.SUPABASE_SERVICE_ROLE_KEY,
              Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
            },
          });
          if (supaRes.ok) {
            const rows = (await supaRes.json()) as SupabaseLeaderboardRow[];
            const entries: LeaderboardEntry[] = rows.map((r, idx) => {
              const prof = Array.isArray(r.profiles) ? r.profiles[0] : r.profiles;
              const mmr = Number(r.mmr);
              return {
                rank: idx + 1,
                userId: r.user_id,
                nickname: prof?.nickname ?? 'Player',
                avatarConfig:
                  typeof prof?.avatar_config === 'string'
                    ? prof.avatar_config
                    : JSON.stringify(prof?.avatar_config ?? {}),
                gameId: r.game_id,
                seasonId: r.season_id,
                mmr,
                wins: Number(r.wins),
                losses: Number(r.losses),
                gamesPlayed: Number(r.games_played),
                peakMmr: Number(r.peak_mmr),
                tier: getRankTier(mmr).id,
              };
            });
            return jsonWithCors(req, env, { gameId, seasonId, source: 'supabase', entries });
          }
        } catch {
          // Fall through cleanly to edge SQLite ratings
        }
      }

      const lobby = getLobbyStub(env, region);
      const res = await lobby.fetch(
        `https://internal/leaderboard?gameId=${encodeURIComponent(gameId)}&seasonId=${encodeURIComponent(seasonId)}`,
      );
      const data = (await res.json()) as { entries?: LeaderboardEntry[] };
      return jsonWithCors(req, env, {
        gameId,
        seasonId,
        source: 'edge',
        entries: data.entries ?? [],
      });
    }

    // Create Room
    if (req.method === 'POST' && url.pathname === '/api/rooms') {
      const token = extractBearerToken(req);
      const identity = token ? await verifyAnyToken(token, env) : null;
      if (!identity) {
        return jsonWithCors(req, env, { error: 'UNAUTHORIZED' }, 401);
      }
      let raw: unknown = {};
      try {
        raw = await req.json();
      } catch {
        // Default empty body allowed
      }
      const parsed = CreateRoomSchema.safeParse(raw);
      if (!parsed.success) {
        return jsonWithCors(req, env, { error: 'INVALID_BODY' }, 400);
      }
      try {
        const created = await createAllocatedRoom(env, identity, {
          ...parsed.data,
          mode: parsed.data.visibility === 'public' ? 'public' : 'party',
        });
        return jsonWithCors(req, env, created, 201);
      } catch {
        return jsonWithCors(req, env, { error: 'ROOM_CREATE_FAILED' }, 503);
      }
    }

    // Quick Match (Casual Public)
    if (req.method === 'POST' && url.pathname === '/api/matchmaking/quick') {
      const token = extractBearerToken(req);
      const identity = token ? await verifyAnyToken(token, env) : null;
      if (!identity) {
        return jsonWithCors(req, env, { error: 'UNAUTHORIZED' }, 401);
      }
      let raw: unknown = {};
      try {
        raw = await req.json();
      } catch {
        // Defaults allowed
      }
      const parsed = QuickMatchSchema.safeParse(raw);
      if (!parsed.success) {
        return jsonWithCors(req, env, { error: 'INVALID_BODY' }, 400);
      }

      const lobby = getLobbyStub(env, region);
      const lookupRes = await lobby.fetch(
        `https://internal/quick-match?gameId=${encodeURIComponent(parsed.data.gameId)}&locale=${encodeURIComponent(parsed.data.locale)}`,
      );
      const { room } = (await lookupRes.json()) as { room: PublicRoomSummary | null };
      if (room) {
        return jsonWithCors(req, env, { code: room.code, roomId: room.roomId, matchedExisting: true });
      }
      const created = await createAllocatedRoom(env, identity, {
        gameId: parsed.data.gameId,
        visibility: 'public',
        mode: 'public',
        locale: parsed.data.locale,
      });
      return jsonWithCors(req, env, { ...created, matchedExisting: false }, 201);
    }

    // Ranked Matchmaking (100% Human-Only; requires signed-in Supabase user JWT)
    if (req.method === 'POST' && url.pathname === '/api/matchmaking/ranked') {
      const token = extractBearerToken(req);
      const identity = token ? await verifyAnyToken(token, env) : null;
      if (!identity) {
        return jsonWithCors(req, env, { error: 'UNAUTHORIZED' }, 401);
      }
      if (identity.tier !== 'user') {
        return jsonWithCors(
          req,
          env,
          {
            error: 'ACCOUNT_REQUIRED',
            message: 'Ranked mode requires an account (100% Human-Only).',
          },
          403,
        );
      }

      let raw: unknown = {};
      try {
        raw = await req.json();
      } catch {
        // Defaults allowed
      }
      const parsed = RankedMatchSchema.safeParse(raw);
      if (!parsed.success) {
        return jsonWithCors(req, env, { error: 'INVALID_BODY' }, 400);
      }

      const catalog = getGameById(parsed.data.gameId);
      if (!catalog || !catalog.rankedEnabled) {
        return jsonWithCors(
          req,
          env,
          {
            error: 'GAME_NOT_RANKED',
            message: 'This game does not support Ranked mode.',
          },
          400,
        );
      }

      const lobby = getLobbyStub(env, region);
      const lookupRes = await lobby.fetch(
        `https://internal/ranked-match?gameId=${encodeURIComponent(catalog.id)}&locale=${encodeURIComponent(parsed.data.locale)}`,
      );
      const { room } = (await lookupRes.json()) as { room: PublicRoomSummary | null };
      if (room) {
        return jsonWithCors(req, env, {
          code: room.code,
          roomId: room.roomId,
          mode: 'ranked',
          matchedExisting: true,
        });
      }
      const created = await createAllocatedRoom(env, identity, {
        gameId: catalog.id,
        visibility: 'public',
        mode: 'ranked',
        locale: parsed.data.locale,
      });
      return jsonWithCors(req, env, { ...created, matchedExisting: false }, 201);
    }

    // WebSocket Upgrade to PartyRoomDO
    if (req.method === 'GET' && url.pathname.startsWith('/ws/room/')) {
      const code = url.pathname.slice('/ws/room/'.length).toUpperCase();
      if (!/^[A-Z0-9]{6}$/.test(code)) {
        return jsonWithCors(req, env, { error: 'INVALID_CODE' }, 400);
      }
      const token = url.searchParams.get('token') ?? '';
      const fallbackLocale = url.searchParams.get('locale') === 'en' ? 'en' : 'id';
      const identity = await verifyAnyToken(token, env, {
        nickname: url.searchParams.get('nickname') ?? undefined,
        avatarConfig: url.searchParams.get('avatarConfig') ?? undefined,
        locale: fallbackLocale,
      });
      if (!identity) {
        return jsonWithCors(req, env, { error: 'UNAUTHORIZED' }, 401);
      }

      const forwardUrl = new URL(req.url);
      forwardUrl.searchParams.set('code', code);

      const headers = new Headers(req.headers);
      headers.set('x-player-id', identity.playerId);
      headers.set('x-nickname', identity.nickname);
      headers.set('x-avatar', identity.avatarConfig);
      headers.set('x-locale', identity.locale);
      headers.set('x-tier', identity.tier);

      const stub = getRoomStub(env, code);
      return stub.fetch(new Request(forwardUrl.toString(), { method: 'GET', headers }));
    }

    // Juragan Meja: Sync player café snapshot (authenticated guest or user)
    if (req.method === 'POST' && url.pathname === '/api/cafe/sync') {
      const token = extractBearerToken(req);
      const identity = token ? await verifyAnyToken(token, env) : null;
      if (!identity) {
        return jsonWithCors(req, env, { error: 'UNAUTHORIZED' }, 401);
      }
      let raw: unknown;
      try {
        raw = await req.json();
      } catch {
        return jsonWithCors(req, env, { error: 'BAD_JSON' }, 400);
      }
      const parsed = CafeSyncSchema.safeParse(raw);
      if (!parsed.success) {
        return jsonWithCors(req, env, { error: 'INVALID_BODY' }, 400);
      }
      const safeCafeName =
        censorProfanity(parsed.data.cafeName.replace(/[\u0000-\u001f\u007f]/g, '').trim()).slice(0, 40) ||
        'Warkop Arena';
      const lobby = getLobbyStub(env, region);
      const res = await lobby.fetch('https://internal/cafe/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cafeCode: parsed.data.cafeCode,
          ownerId: identity.playerId,
          ownerNickname: sanitizeNickname(identity.nickname, 'Juragan'),
          cafeName: safeCafeName,
          day: Math.max(1, Math.min(9999, Math.floor(parsed.data.day))),
          tier: Math.max(1, Math.min(4, Math.floor(parsed.data.tier))),
          activeBranchId: parsed.data.activeBranchId,
          branchCount: Math.max(1, Math.min(4, Math.floor(parsed.data.branchCount))),
          assetCount: Math.max(0, Math.min(6, Math.floor(parsed.data.assetCount))),
          unlockedGamesCount: Math.max(0, Math.min(18, Math.floor(parsed.data.unlockedGamesCount))),
          netWorth: Math.max(0, Math.min(100_000_000_000, Math.floor(parsed.data.netWorth))),
          cash: Math.max(-100_000_000, Math.min(100_000_000_000, Math.floor(parsed.data.cash))),
          rating: Math.max(1, Math.min(5, Math.round(parsed.data.rating * 100) / 100)),
          duelsWon: Math.max(0, Math.min(1_000_000, Math.floor(parsed.data.duelsWon))),
          enabledCosmetics: parsed.data.enabledCosmetics ?? [],
        }),
      });
      const data = await res.json();
      return jsonWithCors(req, env, data, res.status);
    }

    // Juragan Meja: Public top 30 cafés leaderboard
    if (req.method === 'GET' && url.pathname === '/api/cafe/leaderboard') {
      const lobby = getLobbyStub(env, region);
      const res = await lobby.fetch('https://internal/cafe/leaderboard');
      const data = await res.json();
      return jsonWithCors(req, env, data, res.status);
    }

    // Juragan Meja: Public Saweria Wall of Fame (never exposes donor email)
    if (req.method === 'GET' && url.pathname === '/api/cafe/wall-of-fame') {
      const lobby = getLobbyStub(env, region);
      const res = await lobby.fetch('https://internal/cafe/wall-of-fame');
      const data = await res.json();
      return jsonWithCors(req, env, data, res.status);
    }

    // Juragan Meja: Friend visit & guestbook review (authenticated)
    if (req.method === 'POST' && CAFE_API_VISIT_REGEX.test(url.pathname)) {
      const token = extractBearerToken(req);
      const identity = token ? await verifyAnyToken(token, env) : null;
      if (!identity) {
        return jsonWithCors(req, env, { error: 'UNAUTHORIZED' }, 401);
      }
      const code = CAFE_API_VISIT_REGEX.exec(url.pathname)![1].toUpperCase();
      if (!CAFE_CODE_REGEX.test(code)) {
        return jsonWithCors(req, env, { error: 'INVALID_CAFE_CODE' }, 400);
      }
      let raw: unknown = {};
      try {
        raw = await req.json();
      } catch {
        return jsonWithCors(req, env, { error: 'BAD_JSON' }, 400);
      }
      const parsed = CafeVisitSchema.safeParse(raw);
      if (!parsed.success) {
        return jsonWithCors(req, env, { error: 'INVALID_BODY' }, 400);
      }
      const lobby = getLobbyStub(env, region);
      const res = await lobby.fetch(`https://internal/cafe/${code}/visit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          visitorId: identity.playerId,
          visitorName: sanitizeNickname(identity.nickname, 'Tamu'),
          stars: Math.max(1, Math.min(5, Math.round(parsed.data.stars))),
          text: censorProfanity(parsed.data.text.replace(/[\u0000-\u001f\u007f]/g, '').trim()).slice(0, 160),
          tip: Math.max(0, Math.min(JURAGAN_FRIEND_TIP_AMOUNT, Math.floor(parsed.data.tip))),
        }),
      });
      const data = await res.json();
      return jsonWithCors(req, env, data, res.status);
    }

    // Juragan Meja: Public café profile snapshot + latest friend reviews
    if (req.method === 'GET' && CAFE_API_DETAIL_REGEX.test(url.pathname)) {
      const code = CAFE_API_DETAIL_REGEX.exec(url.pathname)![1].toUpperCase();
      if (!CAFE_CODE_REGEX.test(code)) {
        return jsonWithCors(req, env, { error: 'INVALID_CAFE_CODE' }, 400);
      }
      const lobby = getLobbyStub(env, region);
      const res = await lobby.fetch(`https://internal/cafe/${code}`);
      const data = await res.json();
      return jsonWithCors(req, env, data, res.status);
    }

    // Supporter entitlement status (authenticated)
    if (req.method === 'GET' && url.pathname === '/api/supporter/status') {
      const token = extractBearerToken(req);
      const identity = token ? await verifyAnyToken(token, env) : null;
      if (!identity) {
        return jsonWithCors(req, env, { error: 'UNAUTHORIZED' }, 401);
      }
      const q = new URLSearchParams({ playerId: identity.playerId });
      const rawCafeCode = url.searchParams.get('cafeCode')?.trim().toUpperCase() ?? '';
      if (rawCafeCode && CAFE_CODE_REGEX.test(rawCafeCode)) {
        q.set('cafeCode', rawCafeCode);
      }
      const lobby = getLobbyStub(env, region);
      const res = await lobby.fetch(`https://internal/supporter/status?${q.toString()}`);
      const data = await res.json();
      return jsonWithCors(req, env, data, res.status);
    }

    // Supporter voucher / test code redemption (authenticated)
    if (req.method === 'POST' && url.pathname === '/api/supporter/redeem') {
      const token = extractBearerToken(req);
      const identity = token ? await verifyAnyToken(token, env) : null;
      if (!identity) {
        return jsonWithCors(req, env, { error: 'UNAUTHORIZED' }, 401);
      }
      let raw: unknown;
      try {
        raw = await req.json();
      } catch {
        return jsonWithCors(req, env, { error: 'BAD_JSON' }, 400);
      }
      const parsed = SupporterRedeemSchema.safeParse(raw);
      if (!parsed.success) {
        return jsonWithCors(req, env, { error: 'INVALID_BODY' }, 400);
      }

      const configuredCodes = (env.SAWERIA_REDEEM_CODES ?? '')
        .split(',')
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean);
      const allowedCodes = new Set(
        configuredCodes.length > 0
          ? configuredCodes
          : env.SAWERIA_STREAM_KEY
            ? []
            : ['ARENACAFE2026', 'SAWERIA-TEST'],
      );

      const submitted = parsed.data.code.trim().toUpperCase();
      if (!allowedCodes.has(submitted)) {
        return jsonWithCors(req, env, { error: 'INVALID_CODE' }, 400);
      }

      const lobby = getLobbyStub(env, region);
      const res = await lobby.fetch('https://internal/supporter/grant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          playerId: identity.playerId,
          cafeCode: parsed.data.cafeCode,
          donorName: sanitizeNickname(identity.nickname, 'Supporter'),
          source: 'redeem',
        }),
      });
      const data = await res.json();
      return jsonWithCors(req, env, data, res.status);
    }

    // Saweria webhook (HMAC-SHA256 verified when SAWERIA_STREAM_KEY is configured)
    if (req.method === 'POST' && url.pathname === '/api/webhooks/saweria') {
      const rawBody = await req.text();
      if (env.SAWERIA_STREAM_KEY) {
        const sig =
          req.headers.get('Saweria-Callback-Signature') ??
          req.headers.get('x-saweria-signature') ??
          '';
        const valid = await verifySaweriaSignature(rawBody, sig, env.SAWERIA_STREAM_KEY);
        if (!valid) {
          return jsonWithCors(req, env, { error: 'INVALID_SIGNATURE' }, 401);
        }
      }
      let raw: unknown;
      try {
        raw = JSON.parse(rawBody);
      } catch {
        return jsonWithCors(req, env, { error: 'BAD_JSON' }, 400);
      }
      const parsed = SaweriaWebhookSchema.safeParse(raw);
      if (!parsed.success) {
        return jsonWithCors(req, env, { error: 'INVALID_BODY' }, 400);
      }
      const donationId = parsed.data.id ?? crypto.randomUUID();
      const message = censorProfanity(
        (parsed.data.message ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim(),
      ).slice(0, 240);
      const codeMatch = CAFE_CODE_EXTRACT_REGEX.exec(parsed.data.message ?? '');
      const cafeCode = codeMatch ? codeMatch[1].toUpperCase() : undefined;
      const donorName =
        censorProfanity(
          (parsed.data.donator_name ?? 'Anonim').replace(/[\u0000-\u001f\u007f]/g, '').trim(),
        ).slice(0, 40) || 'Anonim';
      const amountRaw = Math.max(0, Math.min(1_000_000_000, Math.floor(parsed.data.amount_raw ?? 0)));

      const lobby = getLobbyStub(env, region);
      const res = await lobby.fetch('https://internal/supporter/grant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          donationId,
          donorName,
          donatorEmail: parsed.data.donator_email ?? null,
          amountRaw,
          message,
          cafeCode,
          source: 'saweria',
        }),
      });
      if (!res.ok) {
        const errData = await res.json();
        return jsonWithCors(req, env, errData, res.status);
      }
      return jsonWithCors(req, env, {
        ok: true,
        donationId,
        cafeCode: cafeCode ?? null,
        granted: Boolean(cafeCode),
      });
    }

    return jsonWithCors(req, env, { error: 'NOT_FOUND' }, 404);
  },
};
