import { z } from 'zod';
import {
  BRAND,
  getGameById,
  getMaxPlayersForRoom,
  sanitizeNickname,
} from '@arenaverse/config';
import type { PublicRoomSummary } from '@arenaverse/game-sdk';
import { extractBearerToken, signGuestToken, verifyToken } from './auth';
import type { Env } from './env';
import { LobbyRegistryDO } from './lobby-registry-do';
import { PartyRoomDO } from './party-room-do';

export { LobbyRegistryDO, PartyRoomDO };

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

function corsHeaders(req: Request, env: Env): Headers {
  const origin = req.headers.get('Origin') ?? '';
  const allowed = env.ALLOWED_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean);
  const allowOrigin =
    allowed.includes('*') || allowed.includes(origin) || origin.startsWith('http://localhost:') || origin.startsWith('http://127.0.0.1:')
      ? origin || '*'
      : allowed[0] ?? '*';

  const headers = new Headers();
  headers.set('Access-Control-Allow-Origin', allowOrigin);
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
  params: { gameId: string; visibility: 'private' | 'public'; locale: 'id' | 'en' },
): Promise<{ code: string; roomId: string }> {
  const catalog = getGameById(params.gameId);
  const safeGameId = catalog ? catalog.id : 'warmup-blitz';
  const maxPlayers = getMaxPlayersForRoom(safeGameId, params.visibility);
  const lobby = getLobbyStub(env, env.REGION || BRAND.defaultRegion);

  const allocRes = await lobby.fetch('https://internal/allocate-code', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      gameId: safeGameId,
      visibility: params.visibility,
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
      locale: params.locale,
      region: env.REGION || BRAND.defaultRegion,
      hostPlayerId: host.playerId,
      hostNickname: host.nickname,
    }),
  });

  return { code, roomId };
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

    // Public Room Browser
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

    // Create Room
    if (req.method === 'POST' && url.pathname === '/api/rooms') {
      const token = extractBearerToken(req);
      const identity = token ? await verifyToken(token, env.GUEST_JWT_SECRET) : null;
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
        const created = await createAllocatedRoom(env, identity, parsed.data);
        return jsonWithCors(req, env, created, 201);
      } catch {
        return jsonWithCors(req, env, { error: 'ROOM_CREATE_FAILED' }, 503);
      }
    }

    // Quick Match
    if (req.method === 'POST' && url.pathname === '/api/matchmaking/quick') {
      const token = extractBearerToken(req);
      const identity = token ? await verifyToken(token, env.GUEST_JWT_SECRET) : null;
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
      const identity = await verifyToken(token, env.GUEST_JWT_SECRET);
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

    return jsonWithCors(req, env, { error: 'NOT_FOUND' }, 404);
  },
};
