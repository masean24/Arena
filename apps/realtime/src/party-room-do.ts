import { DurableObject } from 'cloudflare:workers';
import {
  BRAND,
  censorProfanity,
  getGameById,
  getMaxPlayersForRoom,
  sanitizeNickname,
} from '@arenaverse/config';
import {
  ClientMessageSchema,
  createMulberry32,
  scheduleNextBotActionDelay,
  type BotDifficulty,
  type GameOutcome,
  type PublicRoomSummary,
  type RoomChatMessage,
  type RoomPlayer,
  type RoomSnapshot,
  type RoomSpectator,
  type ServerMessage,
} from '@arenaverse/game-sdk';
import {
  CURRENT_SEASON_ID,
  DEFAULT_MMR,
  computeMultiplayerMmrDeltas,
  type MmrDeltaResult,
} from '@arenaverse/db';
import type { Env } from './env';
import { getRegisteredGame } from './game-registry';

const RECONNECT_GRACE_MS = 45_000;
const CHAT_LIMIT_COUNT = 5;
const CHAT_WINDOW_MS = 5_000;
const MAX_CHAT_HISTORY = 60;

interface SocketAttachment {
  playerId: string;
  nickname: string;
  avatarConfig: string;
  locale: 'id' | 'en';
  tier: 'guest' | 'user';
}

interface DisconnectEntry {
  playerId: string;
  deadlineMs: number;
}

interface PersistedRoomState {
  code: string;
  gameId: string;
  visibility: 'private' | 'public';
  mode: 'party' | 'public' | 'ranked';
  locale: 'id' | 'en';
  region: string;
  status: 'waiting' | 'playing';
  hostPlayerId: string;
  houseRules: Record<string, boolean | number | string>;
  players: RoomPlayer[];
  spectators: RoomSpectator[];
  chat: RoomChatMessage[];
  lastOutcome: GameOutcome | null;
  reconnectTokens: Record<string, string>; // playerId -> secret token
  disconnects: Record<string, DisconnectEntry>;
  gameState: unknown | null;
  botNextActAt: Record<string, number>;
  matchSeed: number;
  rotationOffset: number;
}

function generateSecretToken(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function createBotAvatar(index: number): string {
  const colors = ['#FF4D6D', '#FF9F1C', '#10D9A0', '#00C2FF', '#FACC15', '#38BDF8'];
  const visors = ['dots', 'happy', 'shades', 'cyclops'];
  const accessories = ['antenna', 'headphones', 'cap', 'none'];
  return JSON.stringify({
    shellColor: colors[index % colors.length],
    visorStyle: visors[index % visors.length],
    accessory: accessories[index % accessories.length],
    backdrop: '#1E293B',
  });
}

export class PartyRoomDO extends DurableObject<Env> {
  private initialized = false;
  private state: PersistedRoomState | null = null;
  private tickTimer: ReturnType<typeof setInterval> | null = null;
  private chatTimestamps = new Map<string, number[]>();
  private lastTickAt = 0;

  private ensureSchema(): void {
    if (this.initialized) return;
    this.ctx.storage.sql.exec(`
      CREATE TABLE IF NOT EXISTS room_kv (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      )
    `);
    this.initialized = true;
  }

  private loadState(): PersistedRoomState | null {
    this.ensureSchema();
    if (this.state) return this.state;
    const rows = this.ctx.storage.sql.exec(`SELECT value FROM room_kv WHERE key = 'state'`).toArray();
    if (rows.length === 0) return null;
    this.state = JSON.parse(String(rows[0].value)) as PersistedRoomState;
    return this.state;
  }

  private saveState(): void {
    if (!this.state) return;
    this.ensureSchema();
    this.ctx.storage.sql.exec(
      `INSERT INTO room_kv (key, value) VALUES ('state', ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
      JSON.stringify(this.state),
    );
  }

  private getMaxPlayers(state: PersistedRoomState): number {
    return getMaxPlayersForRoom(state.gameId, state.visibility);
  }

  private toSnapshot(state: PersistedRoomState): RoomSnapshot {
    return {
      code: state.code,
      gameId: state.gameId,
      visibility: state.visibility,
      mode: state.mode ?? (state.visibility === 'public' ? 'public' : 'party'),
      locale: state.locale,
      region: state.region,
      status: state.status,
      maxPlayers: this.getMaxPlayers(state),
      hostPlayerId: state.hostPlayerId,
      houseRules: state.houseRules ?? {},
      players: state.players,
      spectators: state.spectators,
      chat: state.chat.slice(-MAX_CHAT_HISTORY),
      lastOutcome: state.lastOutcome,
    };
  }

  private sendToSocket(ws: WebSocket, msg: ServerMessage): void {
    try {
      ws.send(JSON.stringify(msg));
    } catch {
      // Socket already closing
    }
  }

  private broadcast(msg: ServerMessage, excludePlayerId?: string): void {
    const encoded = JSON.stringify(msg);
    for (const ws of this.ctx.getWebSockets()) {
      const att = ws.deserializeAttachment() as SocketAttachment | null;
      if (excludePlayerId && att?.playerId === excludePlayerId) continue;
      try {
        ws.send(encoded);
      } catch {
        // Ignore closed socket
      }
    }
  }

  private findSocketByPlayerId(playerId: string): WebSocket | null {
    for (const ws of this.ctx.getWebSockets()) {
      const att = ws.deserializeAttachment() as SocketAttachment | null;
      if (att?.playerId === playerId) return ws;
    }
    return null;
  }

  private broadcastRoomState(): void {
    const state = this.loadState();
    if (!state) return;
    this.broadcast({ type: 'ROOM_STATE', room: this.toSnapshot(state) });
  }

  private broadcastGameViews(): void {
    const state = this.loadState();
    if (!state || !state.gameState) return;
    const def = getRegisteredGame(state.gameId);
    if (!def) return;
    for (const ws of this.ctx.getWebSockets()) {
      const att = ws.deserializeAttachment() as SocketAttachment | null;
      if (!att) continue;
      const isPlayer = state.players.some((p) => p.playerId === att.playerId);
      const projected = def.projectStateForPlayer(state.gameState, isPlayer ? att.playerId : null);
      this.sendToSocket(ws, {
        type: 'GAME_STATE',
        gameId: state.gameId,
        view: projected,
        isSpectator: !isPlayer,
      });
    }
  }

  private pushSystemChat(text: string): void {
    const state = this.loadState();
    if (!state) return;
    const message: RoomChatMessage = {
      id: `sys-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      playerId: 'system',
      nickname: BRAND.name,
      text,
      kind: 'system',
      createdAt: Date.now(),
    };
    state.chat.push(message);
    if (state.chat.length > MAX_CHAT_HISTORY) {
      state.chat = state.chat.slice(-MAX_CHAT_HISTORY);
    }
    this.broadcast({ type: 'CHAT_MESSAGE', message });
  }

  private async syncLobbyRegistry(): Promise<void> {
    const state = this.loadState();
    if (!state) return;
    const id = this.env.LOBBY_REGISTRY.idFromName(`lobby:${state.region}`);
    const stub = this.env.LOBBY_REGISTRY.get(id, { locationHint: 'apac' });

    const humanCount =
      state.players.filter((p) => !p.isBot).length + state.spectators.length;
    if (humanCount === 0 && Object.keys(state.disconnects).length === 0) {
      await stub.fetch(`https://internal/room/${state.code}`, { method: 'DELETE' });
      return;
    }

    const host = state.players.find((p) => p.isHost) ?? state.players[0];
    const summary: PublicRoomSummary = {
      code: state.code,
      roomId: `room:${state.code}`,
      gameId: state.gameId,
      visibility: state.visibility,
      mode: state.mode ?? (state.visibility === 'public' ? 'public' : 'party'),
      locale: state.locale,
      region: state.region,
      hostNickname: host?.nickname ?? 'Host',
      playerCount: state.players.length,
      spectatorCount: state.spectators.length,
      maxPlayers: this.getMaxPlayers(state),
      status: state.status,
      updatedAt: Date.now(),
    };
    await stub.fetch('https://internal/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(summary),
    });
  }

  private reassignHostIfNeeded(state: PersistedRoomState): void {
    const activeHost = state.players.find((p) => p.playerId === state.hostPlayerId && !p.isBot);
    if (activeHost) {
      state.players = state.players.map((p) => ({ ...p, isHost: p.playerId === activeHost.playerId }));
      return;
    }
    const nextHuman =
      state.players.find((p) => !p.isBot && p.connectionStatus === 'online') ??
      state.players.find((p) => !p.isBot);
    if (nextHuman) {
      state.hostPlayerId = nextHuman.playerId;
      state.players = state.players.map((p) => ({ ...p, isHost: p.playerId === nextHuman.playerId }));
      this.pushSystemChat(`${nextHuman.nickname} is now the Host`);
      return;
    }
    if (state.spectators.length > 0) {
      const promoted = state.spectators.shift()!;
      state.hostPlayerId = promoted.playerId;
      state.players.push({
        playerId: promoted.playerId,
        nickname: promoted.nickname,
        avatarConfig: promoted.avatarConfig,
        seatIndex: state.players.length,
        isHost: true,
        isBot: false,
        ready: false,
        connectionStatus: promoted.connectionStatus,
        standInActive: false,
        inVoice: promoted.inVoice,
        voiceMuted: promoted.voiceMuted,
      });
      this.reindexSeats(state);
      this.pushSystemChat(`${promoted.nickname} is now the Host`);
    }
  }

  private reindexSeats(state: PersistedRoomState): void {
    state.players = state.players.map((p, idx) => ({ ...p, seatIndex: idx }));
  }

  private rebalanceOverflowToSpectators(state: PersistedRoomState): void {
    const max = this.getMaxPlayers(state);
    while (state.players.length > max) {
      // Remove bots first if shrinking capacity
      const botIdx = state.players.map((p) => p.isBot).lastIndexOf(true);
      if (botIdx >= 0) {
        state.players.splice(botIdx, 1);
        continue;
      }
      // Move last non-host human to spectator bench
      let moveIdx = -1;
      for (let i = state.players.length - 1; i >= 0; i -= 1) {
        if (!state.players[i].isHost) {
          moveIdx = i;
          break;
        }
      }
      if (moveIdx < 0) break;
      const moved = state.players.splice(moveIdx, 1)[0];
      state.spectators.push({
        playerId: moved.playerId,
        nickname: moved.nickname,
        avatarConfig: moved.avatarConfig,
        connectionStatus: moved.connectionStatus,
        joinedAt: Date.now(),
        inVoice: moved.inVoice,
        voiceMuted: moved.voiceMuted,
      });
    }
    this.reindexSeats(state);
  }

  private rotateSpectatorsAfterMatch(state: PersistedRoomState): void {
    if (state.spectators.length === 0) return;
    const max = this.getMaxPlayers(state);
    // First fill any open seats
    while (state.players.length < max && state.spectators.length > 0) {
      const spec = state.spectators.shift()!;
      state.players.push({
        playerId: spec.playerId,
        nickname: spec.nickname,
        avatarConfig: spec.avatarConfig,
        seatIndex: state.players.length,
        isHost: false,
        isBot: false,
        ready: false,
        connectionStatus: spec.connectionStatus,
        standInActive: false,
        inVoice: spec.inVoice,
        voiceMuted: spec.voiceMuted,
      });
    }
    // Fairly rotate 1 waiting spectator into a non-host human seat if full
    if (state.spectators.length > 0) {
      const nonHostIndices = state.players
        .map((p, idx) => (!p.isHost && !p.isBot ? idx : -1))
        .filter((idx) => idx >= 0);
      if (nonHostIndices.length > 0) {
        const swapIdx = nonHostIndices[state.rotationOffset % nonHostIndices.length];
        state.rotationOffset += 1;
        const outgoing = state.players[swapIdx];
        const incoming = state.spectators.shift()!;
        state.players[swapIdx] = {
          playerId: incoming.playerId,
          nickname: incoming.nickname,
          avatarConfig: incoming.avatarConfig,
          seatIndex: swapIdx,
          isHost: false,
          isBot: false,
          ready: false,
          connectionStatus: incoming.connectionStatus,
          standInActive: false,
          inVoice: incoming.inVoice,
          voiceMuted: incoming.voiceMuted,
        };
        state.spectators.push({
          playerId: outgoing.playerId,
          nickname: outgoing.nickname,
          avatarConfig: outgoing.avatarConfig,
          connectionStatus: outgoing.connectionStatus,
          joinedAt: Date.now(),
          inVoice: outgoing.inVoice,
          voiceMuted: outgoing.voiceMuted,
        });
      }
    }
    this.reindexSeats(state);
  }

  private async scheduleDisconnectAlarm(state: PersistedRoomState): Promise<void> {
    const entries = Object.values(state.disconnects);
    if (entries.length === 0) return;
    const earliest = Math.min(...entries.map((e) => e.deadlineMs));
    await this.ctx.storage.setAlarm(Math.max(Date.now() + 500, earliest));
  }

  private stopTickLoop(): void {
    if (this.tickTimer !== null) {
      clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
  }

  private startTickLoop(tickRateHz = 10): void {
    this.stopTickLoop();
    const intervalMs = Math.max(50, Math.round(1000 / Math.max(1, tickRateHz)));
    this.lastTickAt = Date.now();
    this.tickTimer = setInterval(() => {
      this.stepGameLoop().catch(() => undefined);
    }, intervalMs);
  }

  private async persistRankedOutcome(
    state: PersistedRoomState,
    outcome: GameOutcome,
  ): Promise<MmrDeltaResult[]> {
    const seasonId = CURRENT_SEASON_ID;
    const playerIds = outcome.rankings.map((r) => r.playerId);
    const id = this.env.LOBBY_REGISTRY.idFromName(`lobby:${state.region}`);
    const lobby = this.env.LOBBY_REGISTRY.get(id, { locationHint: 'apac' });

    const ratingMap: Record<
      string,
      { mmr: number; gamesPlayed: number; wins: number; losses: number; peakMmr: number }
    > = {};

    const hasSupabase = Boolean(this.env.SUPABASE_URL && this.env.SUPABASE_SERVICE_ROLE_KEY);
    if (hasSupabase) {
      try {
        const base = this.env.SUPABASE_URL!.replace(/\/$/, '');
        const key = this.env.SUPABASE_SERVICE_ROLE_KEY!;
        const inList = playerIds.map((pid) => `"${pid.replace(/"/g, '')}"`).join(',');
        const res = await fetch(
          `${base}/rest/v1/game_ratings?select=user_id,mmr,wins,losses,games_played,peak_mmr&game_id=eq.${encodeURIComponent(state.gameId)}&season_id=eq.${encodeURIComponent(seasonId)}&user_id=in.(${encodeURIComponent(inList)})`,
          {
            headers: { apikey: key, Authorization: `Bearer ${key}` },
          },
        );
        if (res.ok) {
          const rows = (await res.json()) as Array<{
            user_id: string;
            mmr: number;
            wins: number;
            losses: number;
            games_played: number;
            peak_mmr: number;
          }>;
          for (const row of rows) {
            ratingMap[row.user_id] = {
              mmr: Number(row.mmr),
              gamesPlayed: Number(row.games_played),
              wins: Number(row.wins),
              losses: Number(row.losses),
              peakMmr: Number(row.peak_mmr),
            };
          }
        }
      } catch {
        // Fall back to edge SQLite lookup below
      }
    }

    if (Object.keys(ratingMap).length < playerIds.length) {
      try {
        const lookupRes = await lobby.fetch(
          `https://internal/ratings/lookup?gameId=${encodeURIComponent(state.gameId)}&seasonId=${encodeURIComponent(seasonId)}&userIds=${encodeURIComponent(playerIds.join(','))}`,
        );
        if (lookupRes.ok) {
          const data = (await lookupRes.json()) as {
            ratings: Record<
              string,
              { mmr: number; gamesPlayed: number; wins: number; losses: number; peakMmr: number }
            >;
          };
          for (const pid of playerIds) {
            if (!ratingMap[pid] && data.ratings[pid]) {
              ratingMap[pid] = data.ratings[pid];
            }
          }
        }
      } catch {
        // Use defaults
      }
    }

    const deltas = computeMultiplayerMmrDeltas(
      outcome.rankings.map((r) => ({
        playerId: r.playerId,
        rank: r.rank,
        mmrBefore: ratingMap[r.playerId]?.mmr ?? DEFAULT_MMR,
        gamesPlayed: ratingMap[r.playerId]?.gamesPlayed ?? 0,
        isBot: r.isBot,
      })),
    );

    const updates = deltas.map((d) => {
      const player = state.players.find((p) => p.playerId === d.playerId);
      const ranking = outcome.rankings.find((r) => r.playerId === d.playerId);
      return {
        userId: d.playerId,
        nickname: player?.nickname ?? ranking?.nickname ?? 'Player',
        avatarConfig: player?.avatarConfig ?? '{}',
        mmrAfter: d.mmrAfter,
        won: d.won,
      };
    });

    await lobby.fetch('https://internal/ratings/record', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        gameId: state.gameId,
        seasonId,
        updates,
      }),
    });

    if (hasSupabase) {
      try {
        const base = this.env.SUPABASE_URL!.replace(/\/$/, '');
        const key = this.env.SUPABASE_SERVICE_ROLE_KEY!;
        const headers = {
          apikey: key,
          Authorization: `Bearer ${key}`,
          'Content-Type': 'application/json',
        };
        const matchRes = await fetch(`${base}/rest/v1/matches`, {
          method: 'POST',
          headers: { ...headers, Prefer: 'return=representation' },
          body: JSON.stringify({
            room_code: state.code,
            game_id: state.gameId,
            mode: 'ranked',
            season_id: seasonId,
            ended_at: new Date().toISOString(),
            summary: { ...outcome.matchSummary, ranked: true, mmrChanges: deltas },
          }),
        });
        if (matchRes.ok) {
          const inserted = (await matchRes.json()) as Array<{ id: number }>;
          const matchId = inserted[0]?.id;
          if (matchId) {
            await fetch(`${base}/rest/v1/match_participants`, {
              method: 'POST',
              headers,
              body: JSON.stringify(
                outcome.rankings.map((r) => {
                  const delta = deltas.find((d) => d.playerId === r.playerId);
                  return {
                    match_id: matchId,
                    user_id: r.playerId,
                    nickname: r.nickname,
                    is_bot: r.isBot,
                    rank: r.rank,
                    score: r.score,
                    mmr_before: delta?.mmrBefore ?? DEFAULT_MMR,
                    mmr_delta: delta?.mmrDelta ?? 0,
                  };
                }),
              ),
            });
          }
        }

        const upsertRows = deltas.map((d) => {
          const prev = ratingMap[d.playerId] ?? {
            mmr: DEFAULT_MMR,
            gamesPlayed: 0,
            wins: 0,
            losses: 0,
            peakMmr: DEFAULT_MMR,
          };
          return {
            user_id: d.playerId,
            game_id: state.gameId,
            season_id: seasonId,
            mmr: d.mmrAfter,
            wins: prev.wins + (d.won ? 1 : 0),
            losses: prev.losses + (d.won ? 0 : 1),
            games_played: prev.gamesPlayed + 1,
            peak_mmr: Math.max(prev.peakMmr, d.mmrAfter),
            updated_at: new Date().toISOString(),
          };
        });
        await fetch(`${base}/rest/v1/game_ratings?on_conflict=user_id,game_id,season_id`, {
          method: 'POST',
          headers: { ...headers, Prefer: 'resolution=merge-duplicates' },
          body: JSON.stringify(upsertRows),
        });
      } catch {
        // Keep edge ratings update even if Supabase REST is temporarily unreachable
      }
    }

    return deltas;
  }

  private async finishMatchIfEnded(state: PersistedRoomState): Promise<boolean> {
    if (!state.gameState) return false;
    const def = getRegisteredGame(state.gameId);
    if (!def) return false;
    const outcome = def.getOutcome(state.gameState);
    if (!outcome) return false;

    this.stopTickLoop();
    let finalOutcome: GameOutcome = outcome;

    if (
      state.mode === 'ranked' &&
      outcome.rankings.length >= 2 &&
      !outcome.rankings.some((r) => r.isBot)
    ) {
      try {
        const mmrChanges = await this.persistRankedOutcome(state, outcome);
        finalOutcome = {
          ...outcome,
          matchSummary: {
            ...outcome.matchSummary,
            ranked: true,
            seasonId: CURRENT_SEASON_ID,
            mmrChanges,
          },
        };
      } catch {
        // Do not block match completion if persistence fails
      }
    }

    state.status = 'waiting';
    state.lastOutcome = finalOutcome;
    state.gameState = null;
    state.botNextActAt = {};
    this.rotateSpectatorsAfterMatch(state);
    this.saveState();
    this.broadcast({
      type: 'MATCH_ENDED',
      gameId: state.gameId,
      outcome: finalOutcome,
      room: this.toSnapshot(state),
    });
    await this.syncLobbyRegistry();
    return true;
  }

  private async stepGameLoop(): Promise<void> {
    const state = this.loadState();
    if (!state || state.status !== 'playing' || !state.gameState) {
      this.stopTickLoop();
      return;
    }
    const def = getRegisteredGame(state.gameId);
    if (!def) {
      this.stopTickLoop();
      return;
    }

    const nowMs = Date.now();
    const dtMs = Math.min(400, Math.max(20, nowMs - this.lastTickAt));
    this.lastTickAt = nowMs;

    const prevState = state.gameState;
    let gState = def.tick ? def.tick(prevState, dtMs, nowMs) : prevState;
    state.botNextActAt = state.botNextActAt ?? {};

    // Run Hybrid Bot & Stand-in Bot turns using projected view only
    const rng = createMulberry32(((state.matchSeed ?? 1) ^ nowMs) >>> 0);
    for (const p of state.players) {
      const isControlledByBot = p.isBot || p.standInActive;
      if (!isControlledByBot) continue;
      const dueAt = state.botNextActAt[p.playerId] ?? 0;
      if (nowMs >= dueAt) {
        const difficulty: BotDifficulty = p.botDifficulty ?? 'medium';
        const view = def.projectStateForPlayer(gState, p.playerId);
        const action = def.computeBotAction(view, p.playerId, difficulty, rng, nowMs);
        if (action) {
          gState = def.applyAction(gState, p.playerId, action, nowMs);
        }
        const delay = def.botCadenceMs
          ? def.botCadenceMs(difficulty, rng)
          : scheduleNextBotActionDelay(difficulty, rng);
        state.botNextActAt[p.playerId] = nowMs + delay;
      }
    }

    state.gameState = gState;

    if (await this.finishMatchIfEnded(state)) {
      return;
    }

    if (gState !== prevState) {
      this.saveState();
      this.broadcastGameViews();
    }
  }

  async alarm(): Promise<void> {
    const state = this.loadState();
    if (!state) return;
    const nowMs = Date.now();
    let changed = false;

    for (const [pid, entry] of Object.entries(state.disconnects)) {
      if (nowMs >= entry.deadlineMs) {
        delete state.disconnects[pid];
        delete state.reconnectTokens[pid];
        const pIdx = state.players.findIndex((p) => p.playerId === pid);
        if (pIdx >= 0) {
          const [removed] = state.players.splice(pIdx, 1);
          this.pushSystemChat(`${removed.nickname} disconnected (timeout)`);
        }
        const sIdx = state.spectators.findIndex((s) => s.playerId === pid);
        if (sIdx >= 0) {
          state.spectators.splice(sIdx, 1);
        }
        this.reassignHostIfNeeded(state);
        this.reindexSeats(state);
        changed = true;
      }
    }

    if (changed) {
      this.saveState();
      this.broadcastRoomState();
      await this.syncLobbyRegistry();
    }
    await this.scheduleDisconnectAlarm(state);
  }

  async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url);

    if (req.method === 'POST' && url.pathname === '/init') {
      const body = (await req.json()) as {
        code: string;
        gameId: string;
        visibility: 'private' | 'public';
        mode?: 'party' | 'public' | 'ranked';
        locale: 'id' | 'en';
        region: string;
        hostPlayerId: string;
        hostNickname: string;
      };
      this.state = {
        code: body.code.toUpperCase(),
        gameId: body.gameId,
        visibility: body.visibility,
        mode: body.mode ?? (body.visibility === 'public' ? 'public' : 'party'),
        locale: body.locale,
        region: body.region,
        status: 'waiting',
        hostPlayerId: body.hostPlayerId,
        houseRules: { stackDrawCards: true },
        players: [],
        spectators: [],
        chat: [],
        lastOutcome: null,
        reconnectTokens: {},
        disconnects: {},
        gameState: null,
        botNextActAt: {},
        matchSeed: 1,
        rotationOffset: 0,
      };
      this.saveState();
      return Response.json({ ok: true });
    }

    if (req.method === 'GET' && url.pathname === '/snapshot') {
      const state = this.loadState();
      if (!state) return Response.json({ error: 'ROOM_NOT_FOUND' }, { status: 404 });
      return Response.json({ room: this.toSnapshot(state) });
    }

    if (req.headers.get('Upgrade') !== 'websocket') {
      return Response.json({ error: 'EXPECTED_WEBSOCKET' }, { status: 426 });
    }

    let state = this.loadState();
    const roomCode = (url.searchParams.get('code') ?? '').toUpperCase();
    if (!state) {
      return Response.json({ error: 'ROOM_NOT_FOUND', code: roomCode }, { status: 404 });
    }

    const playerId = req.headers.get('x-player-id') ?? '';
    const nickname = sanitizeNickname(req.headers.get('x-nickname') ?? 'Player');
    const avatarConfig = req.headers.get('x-avatar') ?? '{}';
    const locale = req.headers.get('x-locale') === 'en' ? 'en' : 'id';
    const tier = req.headers.get('x-tier') === 'user' ? 'user' : 'guest';
    const reconnectToken = url.searchParams.get('reconnectToken') ?? '';

    if (!playerId) {
      return Response.json({ error: 'UNAUTHORIZED' }, { status: 401 });
    }

    if (state.mode === 'ranked' && tier !== 'user') {
      return Response.json(
        { error: 'ACCOUNT_REQUIRED', message: 'Ranked rooms require a signed-in account.' },
        { status: 403 },
      );
    }

    // Disconnect previous duplicate socket for same player if still attached
    const existingWs = this.findSocketByPlayerId(playerId);
    if (existingWs) {
      try {
        existingWs.close(4000, 'REPLACED_BY_NEW_SESSION');
      } catch {
        // Ignore
      }
    }

    const existingPlayer = state.players.find((p) => p.playerId === playerId);
    const existingSpec = state.spectators.find((s) => s.playerId === playerId);
    const tokenMatches =
      Boolean(reconnectToken) && state.reconnectTokens[playerId] === reconnectToken;

    let isSpectator = false;
    if (existingPlayer) {
      existingPlayer.connectionStatus = 'online';
      existingPlayer.standInActive = false;
      existingPlayer.nickname = nickname;
      existingPlayer.avatarConfig = avatarConfig;
      delete state.disconnects[playerId];
      if (tokenMatches) {
        this.pushSystemChat(`${nickname} reconnected`);
      }
    } else if (existingSpec) {
      existingSpec.connectionStatus = 'online';
      existingSpec.nickname = nickname;
      existingSpec.avatarConfig = avatarConfig;
      delete state.disconnects[playerId];
      isSpectator = true;
    } else {
      const maxPlayers = this.getMaxPlayers(state);
      const isRoomEmpty = state.players.filter((p) => !p.isBot).length === 0 && state.spectators.length === 0;
      const shouldJoinAsPlayer = state.status === 'waiting' && state.players.length < maxPlayers;

      if (shouldJoinAsPlayer || isRoomEmpty) {
        const becomesHost = isRoomEmpty || !state.players.some((p) => p.playerId === state.hostPlayerId && !p.isBot);
        if (becomesHost) {
          state.hostPlayerId = playerId;
          state.players = state.players.map((p) => ({ ...p, isHost: false }));
        }
        state.players.push({
          playerId,
          nickname,
          avatarConfig,
          seatIndex: state.players.length,
          isHost: becomesHost,
          isBot: false,
          ready: becomesHost,
          connectionStatus: 'online',
          standInActive: false,
          inVoice: false,
          voiceMuted: false,
        });
        this.reindexSeats(state);
        this.pushSystemChat(`${nickname} joined the room`);
      } else {
        state.spectators.push({
          playerId,
          nickname,
          avatarConfig,
          connectionStatus: 'online',
          joinedAt: Date.now(),
          inVoice: false,
          voiceMuted: false,
        });
        isSpectator = true;
        this.pushSystemChat(`${nickname} joined as spectator`);
      }
    }

    const sessionToken = tokenMatches ? reconnectToken : generateSecretToken();
    state.reconnectTokens[playerId] = sessionToken;

    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    const attachment: SocketAttachment = { playerId, nickname, avatarConfig, locale, tier };
    server.serializeAttachment(attachment);
    this.ctx.acceptWebSocket(server);

    this.saveState();

    const def = getRegisteredGame(state.gameId);
    const projectedView =
      state.gameState && def
        ? def.projectStateForPlayer(state.gameState, isSpectator ? null : playerId)
        : null;

    this.sendToSocket(server, {
      type: 'WELCOME',
      playerId,
      reconnectToken: sessionToken,
      room: this.toSnapshot(state),
      gameView: projectedView,
      isSpectator,
    });

    this.broadcastRoomState();
    await this.syncLobbyRegistry();

    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, rawMessage: string | ArrayBuffer): Promise<void> {
    const state = this.loadState();
    const att = ws.deserializeAttachment() as SocketAttachment | null;
    if (!state || !att) return;

    const text = typeof rawMessage === 'string' ? rawMessage : new TextDecoder().decode(rawMessage);
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(text);
    } catch {
      this.sendToSocket(ws, { type: 'ERROR', code: 'BAD_JSON', message: 'Invalid JSON payload' });
      return;
    }

    const parsed = ClientMessageSchema.safeParse(parsedJson);
    if (!parsed.success) {
      this.sendToSocket(ws, { type: 'ERROR', code: 'INVALID_MESSAGE', message: 'Malformed message' });
      return;
    }

    const msg = parsed.data;
    const isHost = state.hostPlayerId === att.playerId;

    if (msg.type === 'PING') {
      this.sendToSocket(ws, { type: 'PONG', ts: msg.ts, serverTs: Date.now() });
      return;
    }

    if (msg.type === 'READY') {
      const p = state.players.find((pl) => pl.playerId === att.playerId);
      if (p) {
        p.ready = msg.ready;
        this.saveState();
        this.broadcastRoomState();
      }
      return;
    }

    if (msg.type === 'UPDATE_PROFILE') {
      const cleanName = sanitizeNickname(msg.nickname, att.nickname);
      att.nickname = cleanName;
      att.avatarConfig = msg.avatarConfig;
      ws.serializeAttachment(att);

      const p = state.players.find((pl) => pl.playerId === att.playerId);
      if (p) {
        p.nickname = cleanName;
        p.avatarConfig = msg.avatarConfig;
      }
      const s = state.spectators.find((sp) => sp.playerId === att.playerId);
      if (s) {
        s.nickname = cleanName;
        s.avatarConfig = msg.avatarConfig;
      }
      this.saveState();
      this.broadcastRoomState();
      await this.syncLobbyRegistry();
      return;
    }

    if (msg.type === 'SWITCH_GAME') {
      if (!isHost) {
        this.sendToSocket(ws, { type: 'ERROR', code: 'HOST_ONLY', message: 'Only Host can switch games' });
        return;
      }
      const catalogEntry = getGameById(msg.gameId);
      if (!catalogEntry) {
        this.sendToSocket(ws, { type: 'ERROR', code: 'UNKNOWN_GAME', message: 'Game not found' });
        return;
      }
      if (state.mode === 'ranked' && !catalogEntry.rankedEnabled) {
        this.sendToSocket(ws, {
          type: 'ERROR',
          code: 'RANKED_GAME_NOT_ALLOWED',
          message: 'This game does not support Ranked mode.',
        });
        return;
      }
      this.stopTickLoop();
      state.status = 'waiting';
      state.gameState = null;
      state.gameId = catalogEntry.id;
      state.lastOutcome = null;
      this.rebalanceOverflowToSpectators(state);
      // Fill open slots from spectator bench if switching to larger game
      while (state.players.length < this.getMaxPlayers(state) && state.spectators.length > 0) {
        const promoted = state.spectators.shift()!;
        state.players.push({
          playerId: promoted.playerId,
          nickname: promoted.nickname,
          avatarConfig: promoted.avatarConfig,
          seatIndex: state.players.length,
          isHost: false,
          isBot: false,
          ready: false,
          connectionStatus: promoted.connectionStatus,
          standInActive: false,
          inVoice: promoted.inVoice,
          voiceMuted: promoted.voiceMuted,
        });
      }
      this.reindexSeats(state);
      this.saveState();
      this.pushSystemChat(`Game switched to ${catalogEntry.title[state.locale]}`);
      this.broadcastRoomState();
      await this.syncLobbyRegistry();
      return;
    }

    if (msg.type === 'SET_VISIBILITY') {
      if (!isHost || state.mode === 'ranked') return;
      state.visibility = msg.visibility;
      this.rebalanceOverflowToSpectators(state);
      this.saveState();
      this.broadcastRoomState();
      await this.syncLobbyRegistry();
      return;
    }

    if (msg.type === 'SET_LOCALE') {
      if (!isHost) return;
      state.locale = msg.locale;
      this.saveState();
      this.broadcastRoomState();
      await this.syncLobbyRegistry();
      return;
    }

    if (msg.type === 'SET_HOUSE_RULES') {
      if (!isHost || state.status === 'playing') return;
      state.houseRules = { ...(state.houseRules ?? {}), ...msg.houseRules };
      this.saveState();
      this.broadcastRoomState();
      return;
    }

    if (msg.type === 'ADD_BOT') {
      if (!isHost || state.status === 'playing') return;
      if (state.mode === 'ranked') {
        this.sendToSocket(ws, {
          type: 'ERROR',
          code: 'RANKED_NO_BOTS',
          message: 'Bots are disabled in Ranked mode (100% Human-Only).',
        });
        return;
      }
      if (state.players.length >= this.getMaxPlayers(state)) {
        this.sendToSocket(ws, { type: 'ERROR', code: 'ROOM_FULL', message: 'Room is full' });
        return;
      }
      const existingBots = state.players.filter((p) => p.isBot).length;
      const botNumber = existingBots + 1;
      const botId = `bot-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      state.players.push({
        playerId: botId,
        nickname: `Bot ${botNumber} (${msg.difficulty[0].toUpperCase()}${msg.difficulty.slice(1)})`,
        avatarConfig: createBotAvatar(botNumber),
        seatIndex: state.players.length,
        isHost: false,
        isBot: true,
        botDifficulty: msg.difficulty,
        ready: true,
        connectionStatus: 'online',
        standInActive: false,
        inVoice: false,
        voiceMuted: true,
      });
      this.reindexSeats(state);
      this.saveState();
      this.broadcastRoomState();
      await this.syncLobbyRegistry();
      return;
    }

    if (msg.type === 'REMOVE_MEMBER') {
      if (!isHost || msg.playerId === att.playerId) return;
      state.players = state.players.filter((p) => p.playerId !== msg.playerId);
      state.spectators = state.spectators.filter((s) => s.playerId !== msg.playerId);
      delete state.disconnects[msg.playerId];
      delete state.reconnectTokens[msg.playerId];
      this.reindexSeats(state);

      const targetWs = this.findSocketByPlayerId(msg.playerId);
      if (targetWs) {
        try {
          targetWs.close(4001, 'REMOVED_BY_HOST');
        } catch {
          // Ignore
        }
      }
      this.saveState();
      this.broadcastRoomState();
      await this.syncLobbyRegistry();
      return;
    }

    if (msg.type === 'START_MATCH') {
      if (!isHost) return;
      const def = getRegisteredGame(state.gameId);
      if (!def) {
        this.sendToSocket(ws, {
          type: 'ERROR',
          code: 'GAME_NOT_READY',
          message: 'This game is not yet available.',
        });
        return;
      }
      if (state.mode === 'ranked' && state.players.some((p) => p.isBot)) {
        this.sendToSocket(ws, {
          type: 'ERROR',
          code: 'RANKED_NO_BOTS',
          message: 'Bots are disabled in Ranked mode (100% Human-Only).',
        });
        return;
      }
      if (state.players.length < def.minPlayers) {
        this.sendToSocket(ws, {
          type: 'ERROR',
          code: 'NOT_ENOUGH_PLAYERS',
          message: `Need at least ${def.minPlayers} players (add a Bot or invite friends).`,
        });
        return;
      }
      const nowMs = Date.now();
      const seedBytes = new Uint32Array(1);
      crypto.getRandomValues(seedBytes);
      const seed = seedBytes[0];

      state.status = 'playing';
      state.lastOutcome = null;
      state.matchSeed = seed;
      state.botNextActAt = {};
      state.gameState = def.createInitialState(
        state.players.map((p) => ({
          playerId: p.playerId,
          nickname: p.nickname,
          avatarConfig: p.avatarConfig,
          isBot: p.isBot,
          botDifficulty: p.botDifficulty,
          seatIndex: p.seatIndex,
        })),
        {
          seed,
          locale: state.locale,
          mode: state.mode ?? (state.visibility === 'public' ? 'public' : 'party'),
          houseRules: state.houseRules ?? {},
        },
        nowMs,
      );
      this.saveState();
      this.broadcastRoomState();
      this.broadcastGameViews();
      this.startTickLoop(def.tickRateHz ?? 4);
      await this.syncLobbyRegistry();
      return;
    }

    if (msg.type === 'STOP_MATCH') {
      if (!isHost) return;
      this.stopTickLoop();
      state.status = 'waiting';
      state.gameState = null;
      state.botNextActAt = {};
      this.saveState();
      this.broadcastRoomState();
      await this.syncLobbyRegistry();
      return;
    }

    if (msg.type === 'GAME_ACTION') {
      if (state.status !== 'playing' || !state.gameState) return;
      const isPlayer = state.players.some((p) => p.playerId === att.playerId);
      if (!isPlayer) return;
      const def = getRegisteredGame(state.gameId);
      if (!def) return;
      const check = def.validateAction(state.gameState, att.playerId, msg.action);
      if (!check.ok) return;
      state.gameState = def.applyAction(state.gameState, att.playerId, msg.action, Date.now());
      if (await this.finishMatchIfEnded(state)) {
        return;
      }
      this.saveState();
      this.broadcastGameViews();
      return;
    }

    if (msg.type === 'CHAT_SEND') {
      const nowMs = Date.now();
      const history = (this.chatTimestamps.get(att.playerId) ?? []).filter((t) => nowMs - t < CHAT_WINDOW_MS);
      if (history.length >= CHAT_LIMIT_COUNT) {
        this.sendToSocket(ws, { type: 'ERROR', code: 'RATE_LIMITED', message: 'Too many messages' });
        return;
      }
      history.push(nowMs);
      this.chatTimestamps.set(att.playerId, history);

      const cleanText = censorProfanity(msg.text.trim().slice(0, 200));
      if (!cleanText) return;

      const chatMsg: RoomChatMessage = {
        id: `m-${nowMs}-${Math.random().toString(36).slice(2, 6)}`,
        playerId: att.playerId,
        nickname: att.nickname,
        text: cleanText,
        kind: 'chat',
        createdAt: nowMs,
      };
      state.chat.push(chatMsg);
      if (state.chat.length > MAX_CHAT_HISTORY) {
        state.chat = state.chat.slice(-MAX_CHAT_HISTORY);
      }
      this.saveState();
      this.broadcast({ type: 'CHAT_MESSAGE', message: chatMsg });
      return;
    }

    if (msg.type === 'EMOTE') {
      const cleanEmote = censorProfanity(msg.text.trim().slice(0, 16));
      const nowMs = Date.now();
      const p = state.players.find((pl) => pl.playerId === att.playerId);
      if (p) {
        p.lastEmote = { text: cleanEmote, at: nowMs };
      }
      const chatMsg: RoomChatMessage = {
        id: `e-${nowMs}-${Math.random().toString(36).slice(2, 6)}`,
        playerId: att.playerId,
        nickname: att.nickname,
        text: cleanEmote,
        kind: 'emote',
        createdAt: nowMs,
      };
      state.chat.push(chatMsg);
      if (state.chat.length > MAX_CHAT_HISTORY) {
        state.chat = state.chat.slice(-MAX_CHAT_HISTORY);
      }
      this.saveState();
      this.broadcast({ type: 'EMOTE_EVENT', playerId: att.playerId, nickname: att.nickname, text: cleanEmote, at: nowMs });
      this.broadcast({ type: 'CHAT_MESSAGE', message: chatMsg });
      return;
    }

    if (msg.type === 'VOICE_JOIN' || msg.type === 'VOICE_LEAVE' || msg.type === 'VOICE_MUTE') {
      const p = state.players.find((pl) => pl.playerId === att.playerId);
      if (p) {
        if (msg.type === 'VOICE_JOIN') {
          p.inVoice = true;
          p.voiceMuted = false;
        } else if (msg.type === 'VOICE_LEAVE') {
          p.inVoice = false;
        } else {
          p.voiceMuted = msg.muted;
        }
      }
      const s = state.spectators.find((sp) => sp.playerId === att.playerId);
      if (s) {
        if (msg.type === 'VOICE_JOIN') {
          s.inVoice = true;
          s.voiceMuted = false;
        } else if (msg.type === 'VOICE_LEAVE') {
          s.inVoice = false;
        } else {
          s.voiceMuted = msg.muted;
        }
      }
      this.saveState();
      this.broadcastRoomState();
      return;
    }

    if (msg.type === 'VOICE_SIGNAL') {
      const targetWs = this.findSocketByPlayerId(msg.toPlayerId);
      if (targetWs) {
        this.sendToSocket(targetWs, {
          type: 'VOICE_SIGNAL',
          fromPlayerId: att.playerId,
          payload: msg.payload,
        });
      }
    }
  }

  async webSocketClose(ws: WebSocket, code: number): Promise<void> {
    await this.handleSocketDrop(ws, code === 1000 || code === 4000 || code === 4001);
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    await this.handleSocketDrop(ws, false);
  }

  private async handleSocketDrop(ws: WebSocket, intentionalLeave: boolean): Promise<void> {
    const state = this.loadState();
    const att = ws.deserializeAttachment() as SocketAttachment | null;
    if (!state || !att) return;

    // Ignore close event from a superseded socket
    const current = this.findSocketByPlayerId(att.playerId);
    if (current && current !== ws) return;

    const pIdx = state.players.findIndex((p) => p.playerId === att.playerId);
    const sIdx = state.spectators.findIndex((s) => s.playerId === att.playerId);

    if (intentionalLeave) {
      if (pIdx >= 0) {
        const [removed] = state.players.splice(pIdx, 1);
        this.pushSystemChat(`${removed.nickname} left the room`);
      }
      if (sIdx >= 0) {
        state.spectators.splice(sIdx, 1);
      }
      delete state.disconnects[att.playerId];
      delete state.reconnectTokens[att.playerId];
      this.reassignHostIfNeeded(state);
      this.reindexSeats(state);
    } else {
      // Unexpected drop: 45s grace window + immediate Stand-in Bot during active match
      const deadlineMs = Date.now() + RECONNECT_GRACE_MS;
      state.disconnects[att.playerId] = { playerId: att.playerId, deadlineMs };
      if (pIdx >= 0) {
        state.players[pIdx].connectionStatus = 'reconnecting';
        state.players[pIdx].inVoice = false;
        if (state.status === 'playing') {
          if (state.mode === 'ranked') {
            state.players[pIdx].standInActive = false;
            this.pushSystemChat(
              `${state.players[pIdx].nickname} lost connection — 45s reconnect window (Ranked: no Stand-in Bot)`,
            );
          } else {
            state.players[pIdx].standInActive = true;
            this.pushSystemChat(`${state.players[pIdx].nickname} lost connection — Stand-in Bot active`);
          }
        }
      }
      if (sIdx >= 0) {
        state.spectators[sIdx].connectionStatus = 'reconnecting';
        state.spectators[sIdx].inVoice = false;
      }
      await this.scheduleDisconnectAlarm(state);
    }

    if (this.ctx.getWebSockets().length === 0 && state.status !== 'playing') {
      this.stopTickLoop();
    }

    this.saveState();
    this.broadcastRoomState();
    await this.syncLobbyRegistry();
  }
}
