import { DurableObject } from 'cloudflare:workers';
import {
  BRAND,
  censorProfanity,
  getGameById,
  getMaxPlayersForRoom,
  sanitizeNickname,
  type GameCatalogEntry,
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
  type TournamentMatchSlot,
  type TournamentState,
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
const SPECTATOR_CHEER_COOLDOWN_MS = 1_500;
const MAX_CHAT_HISTORY = 60;
const STATE_SAVE_INTERVAL_MS = 5_000;
const LOBBY_HEARTBEAT_INTERVAL_MS = 90_000;
const RANKED_READY_COUNTDOWN_MS = 3_000;
const RANKED_DEFAULT_COUNTDOWN_MS = 10_000;
const HIGH_FREQ_GAMES = new Set(['knockout-arena-3d', 'mini-golf-3d', 'draw-guess']);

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

interface TournamentParticipantProfile {
  playerId: string;
  nickname: string;
  avatarConfig: string;
  isBot: boolean;
  botDifficulty?: BotDifficulty;
  team?: 'A' | 'B' | null;
  title?: string;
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
  departedMidMatchIds: string[];
  abandonedRankedIds: string[];
  matchStartedAt: number | null;
  matchPlayerMeta: Record<string, { nickname: string; avatarConfig: string }>;
  rankedCountdownEndsAt: number | null;
  nextGameVotes: Record<string, string>;
  rematchReadyIds: string[];
  tournament: TournamentState | null;
  tournamentParticipants: Record<string, TournamentParticipantProfile>;
  spectatorPredictions: Record<string, string>;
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
  private lastCheerAt = new Map<string, number>();
  private lastTickAt = 0;
  private lastSavedAt = 0;
  private lastLobbySyncAt = 0;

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
    const loaded = JSON.parse(String(rows[0].value)) as Partial<PersistedRoomState>;
    this.state = {
      ...(loaded as PersistedRoomState),
      departedMidMatchIds: Array.isArray(loaded.departedMidMatchIds) ? loaded.departedMidMatchIds : [],
      abandonedRankedIds: Array.isArray(loaded.abandonedRankedIds) ? loaded.abandonedRankedIds : [],
      matchStartedAt: typeof loaded.matchStartedAt === 'number' ? loaded.matchStartedAt : null,
      matchPlayerMeta:
        loaded.matchPlayerMeta && typeof loaded.matchPlayerMeta === 'object'
          ? loaded.matchPlayerMeta
          : {},
      rankedCountdownEndsAt:
        typeof loaded.rankedCountdownEndsAt === 'number' ? loaded.rankedCountdownEndsAt : null,
      nextGameVotes:
        loaded.nextGameVotes &&
        typeof loaded.nextGameVotes === 'object' &&
        !Array.isArray(loaded.nextGameVotes)
          ? loaded.nextGameVotes
          : {},
      rematchReadyIds: Array.isArray(loaded.rematchReadyIds) ? loaded.rematchReadyIds : [],
      tournament:
        loaded.tournament && typeof loaded.tournament === 'object' && !Array.isArray(loaded.tournament)
          ? loaded.tournament
          : null,
      tournamentParticipants:
        loaded.tournamentParticipants &&
        typeof loaded.tournamentParticipants === 'object' &&
        !Array.isArray(loaded.tournamentParticipants)
          ? loaded.tournamentParticipants
          : {},
      spectatorPredictions:
        loaded.spectatorPredictions &&
        typeof loaded.spectatorPredictions === 'object' &&
        !Array.isArray(loaded.spectatorPredictions)
          ? loaded.spectatorPredictions
          : {},
    };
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
    this.lastSavedAt = Date.now();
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
      rankedCountdownEndsAt: state.rankedCountdownEndsAt ?? null,
      nextGameVotes: state.nextGameVotes ?? {},
      rematchReadyIds: state.rematchReadyIds ?? [],
      tournament: state.tournament ?? null,
      spectatorPredictions: state.spectatorPredictions ?? {},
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

  private findSocketByPlayerId(playerId: string, excludeWs?: WebSocket): WebSocket | null {
    for (const ws of this.ctx.getWebSockets()) {
      if (excludeWs && ws === excludeWs) continue;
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

  private checkChatRateLimit(playerId: string, nowMs: number): boolean {
    const history = (this.chatTimestamps.get(playerId) ?? []).filter(
      (t) => nowMs - t < CHAT_WINDOW_MS,
    );
    if (history.length >= CHAT_LIMIT_COUNT) {
      return false;
    }
    history.push(nowMs);
    this.chatTimestamps.set(playerId, history);
    return true;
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
      this.lastLobbySyncAt = Date.now();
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
    this.lastLobbySyncAt = Date.now();
  }

  private reassignHostIfNeeded(state: PersistedRoomState): void {
    if (
      state.tournament?.status === 'active' &&
      state.spectators.some((s) => s.playerId === state.hostPlayerId)
    ) {
      state.players = state.players.map((p) => ({ ...p, isHost: false }));
      return;
    }
    const inactiveIds = new Set([...state.departedMidMatchIds, ...state.abandonedRankedIds]);
    const activeHost = state.players.find(
      (p) => p.playerId === state.hostPlayerId && !p.isBot && !inactiveIds.has(p.playerId),
    );
    if (activeHost) {
      state.players = state.players.map((p) => ({ ...p, isHost: p.playerId === activeHost.playerId }));
      return;
    }
    const nextHuman =
      state.players.find((p) => !p.isBot && !inactiveIds.has(p.playerId) && p.connectionStatus === 'online') ??
      state.players.find((p) => !p.isBot && !inactiveIds.has(p.playerId)) ??
      state.players.find((p) => !p.isBot);
    if (nextHuman) {
      state.hostPlayerId = nextHuman.playerId;
      state.players = state.players.map((p) => ({ ...p, isHost: p.playerId === nextHuman.playerId }));
      this.pushSystemChat(`${nextHuman.nickname} is now the Host`);
      return;
    }
    // Never promote a spectator into player seats mid-match
    if (state.status !== 'playing' && state.spectators.length > 0) {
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

  private async scheduleNextAlarm(state: PersistedRoomState): Promise<void> {
    const candidates: number[] = Object.values(state.disconnects).map((e) => e.deadlineMs);
    if (
      state.mode === 'ranked' &&
      state.status === 'waiting' &&
      typeof state.rankedCountdownEndsAt === 'number'
    ) {
      candidates.push(state.rankedCountdownEndsAt);
    }
    if (candidates.length === 0) return;
    const earliest = Math.min(...candidates);
    await this.ctx.storage.setAlarm(Math.max(Date.now() + 250, earliest));
  }

  private async updateRankedCountdown(state: PersistedRoomState): Promise<void> {
    if (state.mode !== 'ranked' || state.status !== 'waiting') {
      state.rankedCountdownEndsAt = null;
      return;
    }
    const def = getRegisteredGame(state.gameId);
    if (!def) {
      state.rankedCountdownEndsAt = null;
      return;
    }
    const minRequired = Math.max(2, def.minPlayers);
    const onlineHumans = state.players.filter(
      (p) => !p.isBot && p.connectionStatus === 'online',
    );
    if (onlineHumans.length < minRequired) {
      state.rankedCountdownEndsAt = null;
      return;
    }
    const nowMs = Date.now();
    const allReady = onlineHumans.every((p) => p.ready);
    if (allReady) {
      state.rankedCountdownEndsAt = Math.min(
        state.rankedCountdownEndsAt ?? Infinity,
        nowMs + RANKED_READY_COUNTDOWN_MS,
      );
    } else if (!state.rankedCountdownEndsAt) {
      state.rankedCountdownEndsAt = nowMs + RANKED_DEFAULT_COUNTDOWN_MS;
    }
    await this.scheduleNextAlarm(state);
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

  private ensureTickLoopRunning(state: PersistedRoomState): void {
    if (state.status !== 'playing' || !state.gameState || this.tickTimer !== null) return;
    const def = getRegisteredGame(state.gameId);
    if (!def) return;
    this.startTickLoop(def.tickRateHz ?? 4);
  }

  private cleanupPlayerPartyQol(state: PersistedRoomState, playerId: string): void {
    if (state.nextGameVotes && playerId in state.nextGameVotes) {
      delete state.nextGameVotes[playerId];
    }
    if (state.spectatorPredictions && playerId in state.spectatorPredictions) {
      delete state.spectatorPredictions[playerId];
    }
    if (Array.isArray(state.rematchReadyIds)) {
      state.rematchReadyIds = state.rematchReadyIds.filter((id) => id !== playerId);
    } else {
      state.rematchReadyIds = [];
    }
  }

  private buildTournamentBracket(
    gameId: string,
    participants: TournamentParticipantProfile[],
  ): TournamentState {
    const bracketSize = participants.length <= 4 ? 4 : 8;
    const totalRounds = Math.log2(bracketSize);
    const matchCount = bracketSize / 2;
    const rounds: TournamentMatchSlot[][] = [];

    const round0: TournamentMatchSlot[] = [];
    for (let i = 0; i < matchCount; i += 1) {
      const a = participants[i] ?? null;
      const b = participants[bracketSize - 1 - i] ?? null;
      const isBye = Boolean(a && !b);
      round0.push({
        id: `r0-m${i}`,
        playerAId: a?.playerId ?? null,
        playerANickname: a?.nickname ?? null,
        playerBId: b?.playerId ?? null,
        playerBNickname: b?.nickname ?? null,
        winnerId: isBye ? (a?.playerId ?? null) : null,
        winnerNickname: isBye ? (a?.nickname ?? null) : null,
        isBye: isBye ? true : undefined,
        completed: isBye,
      });
    }
    rounds.push(round0);

    for (let r = 1; r < totalRounds; r += 1) {
      const slotsInRound = bracketSize / 2 ** (r + 1);
      const roundSlots: TournamentMatchSlot[] = [];
      for (let m = 0; m < slotsInRound; m += 1) {
        roundSlots.push({
          id: `r${r}-m${m}`,
          playerAId: null,
          playerANickname: null,
          playerBId: null,
          playerBNickname: null,
          winnerId: null,
          winnerNickname: null,
          completed: false,
        });
      }
      rounds.push(roundSlots);
    }

    // Propagate Round 0 BYE winners immediately into Round 1
    if (rounds.length > 1) {
      for (let i = 0; i < rounds[0].length; i += 1) {
        const slot = rounds[0][i];
        if (slot.isBye && slot.winnerId) {
          const nextSlot = rounds[1][Math.floor(i / 2)];
          if (i % 2 === 0) {
            nextSlot.playerAId = slot.winnerId;
            nextSlot.playerANickname = slot.winnerNickname;
          } else {
            nextSlot.playerBId = slot.winnerId;
            nextSlot.playerBNickname = slot.winnerNickname;
          }
        }
      }
    }

    const next = this.findNextPlayableTournamentSlot(rounds);
    return {
      id: `tourney-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      gameId,
      status: 'active',
      rounds,
      currentRoundIndex: next?.roundIndex ?? 0,
      currentMatchIndex: next?.matchIndex ?? 0,
      championId: null,
      championNickname: null,
      participantIds: participants.map((p) => p.playerId),
    };
  }

  private findNextPlayableTournamentSlot(
    rounds: TournamentMatchSlot[][],
  ): { roundIndex: number; matchIndex: number } | null {
    for (let r = 0; r < rounds.length; r += 1) {
      for (let m = 0; m < rounds[r].length; m += 1) {
        const slot = rounds[r][m];
        if (!slot.completed && !slot.isBye && slot.playerAId && slot.playerBId) {
          return { roundIndex: r, matchIndex: m };
        }
      }
    }
    return null;
  }

  private seatTournamentMatch(
    state: PersistedRoomState,
    roundIndex: number,
    matchIndex: number,
  ): boolean {
    if (!state.tournament) return false;
    const slot = state.tournament.rounds[roundIndex]?.[matchIndex];
    if (!slot || !slot.playerAId || !slot.playerBId) return false;

    const livePlayerById = new Map<string, RoomPlayer>();
    for (const p of state.players) {
      livePlayerById.set(p.playerId, p);
    }
    const liveSpecById = new Map<string, RoomSpectator>();
    for (const s of state.spectators) {
      liveSpecById.set(s.playerId, s);
    }

    const makeSeatedPlayer = (pid: string, seatIndex: number): RoomPlayer => {
      const liveP = livePlayerById.get(pid);
      const liveS = liveSpecById.get(pid);
      const meta = state.tournamentParticipants[pid];
      const nickname = liveP?.nickname ?? liveS?.nickname ?? meta?.nickname ?? 'Player';
      const avatarConfig = liveP?.avatarConfig ?? liveS?.avatarConfig ?? meta?.avatarConfig ?? '{}';
      const isBot = liveP?.isBot ?? meta?.isBot ?? false;
      return {
        playerId: pid,
        nickname,
        avatarConfig,
        seatIndex,
        isHost: !isBot && pid === state.hostPlayerId,
        isBot,
        botDifficulty: liveP?.botDifficulty ?? meta?.botDifficulty,
        ready: true,
        connectionStatus: liveP?.connectionStatus ?? liveS?.connectionStatus ?? (isBot ? 'online' : 'online'),
        standInActive: false,
        inVoice: liveP?.inVoice ?? liveS?.inVoice ?? false,
        voiceMuted: liveP?.voiceMuted ?? liveS?.voiceMuted ?? isBot,
        team: liveP?.team ?? meta?.team ?? null,
        title: liveP?.title ?? meta?.title,
      };
    };

    const activeIds = new Set([slot.playerAId, slot.playerBId]);
    const seatedA = makeSeatedPlayer(slot.playerAId, 0);
    const seatedB = makeSeatedPlayer(slot.playerBId, 1);

    // Move all other human members into spectators so they can watch, cheer & predict
    const newSpectators: RoomSpectator[] = [];
    const seenSpecIds = new Set<string>();
    const addSpectator = (spec: RoomSpectator) => {
      if (activeIds.has(spec.playerId) || seenSpecIds.has(spec.playerId)) return;
      seenSpecIds.add(spec.playerId);
      newSpectators.push(spec);
    };

    for (const s of state.spectators) {
      addSpectator(s);
    }
    for (const p of state.players) {
      if (p.isBot) continue;
      addSpectator({
        playerId: p.playerId,
        nickname: p.nickname,
        avatarConfig: p.avatarConfig,
        connectionStatus: p.connectionStatus,
        joinedAt: Date.now(),
        inVoice: p.inVoice,
        voiceMuted: p.voiceMuted,
      });
    }

    state.players = [seatedA, seatedB];
    state.spectators = newSpectators;
    this.reindexSeats(state);
    return true;
  }

  private switchGameInternal(state: PersistedRoomState, catalogEntry: GameCatalogEntry): void {
    this.resetMatchToWaiting(state);
    state.gameId = catalogEntry.id;
    state.lastOutcome = null;
    state.nextGameVotes = {};
    state.rematchReadyIds = [];
    state.tournament = null;
    state.tournamentParticipants = {};
    state.spectatorPredictions = {};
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
  }

  private resetMatchToWaiting(state: PersistedRoomState): void {
    this.stopTickLoop();
    state.status = 'waiting';
    state.gameState = null;
    state.botNextActAt = {};
    state.matchStartedAt = null;
    state.matchPlayerMeta = {};
    state.rankedCountdownEndsAt = null;
    state.nextGameVotes = {};
    state.rematchReadyIds = [];
    if (state.departedMidMatchIds.length > 0) {
      const departed = new Set(state.departedMidMatchIds);
      state.players = state.players.filter((p) => !departed.has(p.playerId));
      state.departedMidMatchIds = [];
    }
    if (state.abandonedRankedIds.length > 0) {
      const abandoned = new Set(state.abandonedRankedIds);
      state.players = state.players.filter((p) => !abandoned.has(p.playerId));
      state.abandonedRankedIds = [];
    }
    this.reindexSeats(state);
    this.reassignHostIfNeeded(state);
  }

  private async startMatchInternal(state: PersistedRoomState): Promise<boolean> {
    if (state.status === 'playing') return false;
    const def = getRegisteredGame(state.gameId);
    if (!def) return false;
    if (state.mode === 'ranked' && state.players.some((p) => p.isBot)) return false;

    const minRequired = state.mode === 'ranked' ? Math.max(2, def.minPlayers) : def.minPlayers;
    if (state.players.length < minRequired) return false;

    const nowMs = Date.now();
    const seedBytes = new Uint32Array(1);
    crypto.getRandomValues(seedBytes);
    const seed = seedBytes[0];
    const matchPlayerMeta: Record<string, { nickname: string; avatarConfig: string }> = {};
    for (const p of state.players) {
      matchPlayerMeta[p.playerId] = { nickname: p.nickname, avatarConfig: p.avatarConfig };
    }

    state.status = 'playing';
    state.lastOutcome = null;
    state.matchSeed = seed;
    state.botNextActAt = {};
    state.departedMidMatchIds = [];
    state.abandonedRankedIds = [];
    state.matchStartedAt = nowMs;
    state.matchPlayerMeta = matchPlayerMeta;
    state.rankedCountdownEndsAt = null;
    state.nextGameVotes = {};
    state.rematchReadyIds = [];
    state.spectatorPredictions = {};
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
    return true;
  }

  private applyRankedAbandonmentOrder(
    outcome: GameOutcome,
    abandonedIds: string[],
  ): GameOutcome {
    if (abandonedIds.length === 0) return outcome;
    const abandonedSet = new Set(abandonedIds);
    const sorted = [...outcome.rankings].sort((a, b) => {
      const aAb = abandonedSet.has(a.playerId) ? 1 : 0;
      const bAb = abandonedSet.has(b.playerId) ? 1 : 0;
      if (aAb !== bAb) return aAb - bAb;
      if (aAb === 1 && abandonedIds.indexOf(a.playerId) !== abandonedIds.indexOf(b.playerId)) {
        return abandonedIds.indexOf(b.playerId) - abandonedIds.indexOf(a.playerId);
      }
      if (a.rank !== b.rank) return a.rank - b.rank;
      return b.score - a.score;
    });
    return {
      ...outcome,
      rankings: sorted.map((r, idx) => ({
        ...r,
        rank: idx + 1,
      })),
      matchSummary: {
        ...outcome.matchSummary,
        abandonedPlayerIds: [...abandonedIds],
      },
    };
  }

  private buildRankedForfeitOutcome(state: PersistedRoomState): GameOutcome {
    const abandonedSet = new Set(state.abandonedRankedIds);
    const sorted = [...state.players].sort((a, b) => {
      const aAb = abandonedSet.has(a.playerId) ? 1 : 0;
      const bAb = abandonedSet.has(b.playerId) ? 1 : 0;
      if (aAb !== bAb) return aAb - bAb;
      if (aAb === 1) {
        return (
          state.abandonedRankedIds.indexOf(b.playerId) -
          state.abandonedRankedIds.indexOf(a.playerId)
        );
      }
      return a.seatIndex - b.seatIndex;
    });
    return {
      rankings: sorted.map((p, idx) => ({
        playerId: p.playerId,
        nickname: p.nickname,
        rank: idx + 1,
        score: 0,
        isBot: p.isBot,
      })),
      matchSummary: {
        endedByForfeit: true,
        abandonedPlayerIds: [...state.abandonedRankedIds],
      },
    };
  }

  private async persistRankedOutcome(
    state: PersistedRoomState,
    rawOutcome: GameOutcome,
  ): Promise<MmrDeltaResult[]> {
    const outcome = this.applyRankedAbandonmentOrder(rawOutcome, state.abandonedRankedIds);
    const seasonId = CURRENT_SEASON_ID;
    const playerIds = outcome.rankings.map((r) => r.playerId);
    const id = this.env.LOBBY_REGISTRY.idFromName(`lobby:${state.region}`);
    const lobby = this.env.LOBBY_REGISTRY.get(id, { locationHint: 'apac' });

    const ratingMap: Record<
      string,
      { mmr: number; gamesPlayed: number; wins: number; losses: number; peakMmr: number }
    > = {};

    const hasSupabase = Boolean(this.env.SUPABASE_URL && this.env.SUPABASE_SERVICE_ROLE_KEY);
    let supabaseLookupOk = false;
    if (hasSupabase) {
      try {
        const base = this.env.SUPABASE_URL!.replace(/\/$/, '');
        const key = this.env.SUPABASE_SERVICE_ROLE_KEY!;
        const inList = playerIds.map((pid) => encodeURIComponent(pid)).join(',');
        const res = await fetch(
          `${base}/rest/v1/game_ratings?select=user_id,mmr,wins,losses,games_played,peak_mmr&game_id=eq.${encodeURIComponent(state.gameId)}&season_id=eq.${encodeURIComponent(seasonId)}&user_id=in.(${inList})`,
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
          supabaseLookupOk = true;
        } else {
          console.error('Supabase game_ratings lookup failed', res.status);
        }
      } catch (err) {
        console.error('Supabase game_ratings lookup error', err);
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
      const meta = state.matchPlayerMeta?.[d.playerId];
      const ranking = outcome.rankings.find((r) => r.playerId === d.playerId);
      return {
        userId: d.playerId,
        nickname: player?.nickname ?? meta?.nickname ?? ranking?.nickname ?? 'Player',
        avatarConfig: player?.avatarConfig ?? meta?.avatarConfig ?? '{}',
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
            started_at: new Date(state.matchStartedAt ?? Date.now()).toISOString(),
            ended_at: new Date().toISOString(),
            summary: { ...outcome.matchSummary, ranked: true, mmrChanges: deltas },
          }),
        });
        if (!matchRes.ok) {
          console.error('Supabase matches insert failed', matchRes.status);
        } else {
          const inserted = (await matchRes.json()) as Array<{ id: number }>;
          const matchId = inserted[0]?.id;
          if (matchId) {
            const partRes = await fetch(`${base}/rest/v1/match_participants`, {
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
            if (!partRes.ok) {
              console.error('Supabase match_participants insert failed', partRes.status);
            }
          }
        }

        // Only upsert Supabase ratings when read succeeded so we never clobber real stats to 0
        if (supabaseLookupOk) {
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
          const upsertRes = await fetch(
            `${base}/rest/v1/game_ratings?on_conflict=user_id,game_id,season_id`,
            {
              method: 'POST',
              headers: { ...headers, Prefer: 'resolution=merge-duplicates' },
              body: JSON.stringify(upsertRows),
            },
          );
          if (!upsertRes.ok) {
            console.error('Supabase game_ratings upsert failed', upsertRes.status);
          }
        }
      } catch (err) {
        console.error('Supabase ranked persistence error', err);
      }
    }

    return deltas;
  }

  private async finishMatchIfEnded(
    state: PersistedRoomState,
    forceRankedForfeit = false,
  ): Promise<boolean> {
    if (!state.gameState) return false;
    const def = getRegisteredGame(state.gameId);
    if (!def) return false;
    let outcome = def.getOutcome(state.gameState);
    if (!outcome && forceRankedForfeit && state.mode === 'ranked') {
      outcome = this.buildRankedForfeitOutcome(state);
    }
    if (!outcome) return false;

    if (state.mode === 'ranked') {
      outcome = this.applyRankedAbandonmentOrder(outcome, state.abandonedRankedIds);
    }

    this.stopTickLoop();
    let finalOutcome: GameOutcome = outcome;

    // Team Mode standings summary when enabled and both teams have >= 1 seated player
    if (state.houseRules?.teamMode === true) {
      const teamByPlayer = new Map<string, 'A' | 'B'>();
      let hasA = false;
      let hasB = false;
      for (const p of state.players) {
        if (p.team === 'A') {
          teamByPlayer.set(p.playerId, 'A');
          hasA = true;
        } else if (p.team === 'B') {
          teamByPlayer.set(p.playerId, 'B');
          hasB = true;
        }
      }
      if (hasA && hasB) {
        let scoreA = 0;
        let scoreB = 0;
        let bestRankA = Infinity;
        let bestRankB = Infinity;
        for (const r of outcome.rankings) {
          const team = teamByPlayer.get(r.playerId);
          if (team === 'A') {
            scoreA += r.score;
            bestRankA = Math.min(bestRankA, r.rank);
          } else if (team === 'B') {
            scoreB += r.score;
            bestRankB = Math.min(bestRankB, r.rank);
          }
        }
        let wonA = false;
        let wonB = false;
        if (scoreA > scoreB) {
          wonA = true;
        } else if (scoreB > scoreA) {
          wonB = true;
        } else if (bestRankA < bestRankB) {
          wonA = true;
        } else if (bestRankB < bestRankA) {
          wonB = true;
        }
        finalOutcome = {
          ...finalOutcome,
          matchSummary: {
            ...finalOutcome.matchSummary,
            teamStandings: [
              { team: 'A', totalScore: scoreA, won: wonA },
              { team: 'B', totalScore: scoreB, won: wonB },
            ],
          },
        };
      }
    }

    if (
      state.mode === 'ranked' &&
      outcome.rankings.length >= 2 &&
      !outcome.rankings.some((r) => r.isBot)
    ) {
      try {
        const mmrChanges = await this.persistRankedOutcome(state, outcome);
        finalOutcome = {
          ...finalOutcome,
          matchSummary: {
            ...finalOutcome.matchSummary,
            ranked: true,
            seasonId: CURRENT_SEASON_ID,
            mmrChanges,
          },
        };
      } catch {
        // Do not block match completion if persistence fails
      }
    }

    // Announce accurate spectator predictions before clearing them
    const predictions = state.spectatorPredictions ?? {};
    const predictionEntries = Object.entries(predictions);
    if (predictionEntries.length > 0 && finalOutcome.rankings.length > 0) {
      const winnerIds = new Set(
        finalOutcome.rankings.filter((r) => r.rank === 1).map((r) => r.playerId),
      );
      const correctPredictors: string[] = [];
      for (const [predictorId, targetId] of predictionEntries) {
        if (!winnerIds.has(targetId)) continue;
        const spec = state.spectators.find((s) => s.playerId === predictorId);
        const player = state.players.find((p) => p.playerId === predictorId);
        const meta = state.tournamentParticipants?.[predictorId];
        const nick = spec?.nickname ?? player?.nickname ?? meta?.nickname;
        if (nick) correctPredictors.push(nick);
      }
      if (correctPredictors.length > 0) {
        const names = correctPredictors.join(', ');
        this.pushSystemChat(
          state.locale === 'id'
            ? `Tebakan tepat: ${names}!`
            : `Accurate prediction: ${names}!`,
        );
      }
    }
    state.spectatorPredictions = {};

    // Advance active tournament bracket if a tournament match just ended
    const wasInTournament = state.tournament?.status === 'active';
    if (state.tournament?.status === 'active') {
      const curR = state.tournament.currentRoundIndex;
      const curM = state.tournament.currentMatchIndex;
      const slot = state.tournament.rounds[curR]?.[curM];
      if (slot) {
        const top = finalOutcome.rankings.find(
          (r) => r.playerId === slot.playerAId || r.playerId === slot.playerBId,
        );
        const winnerId = top?.playerId ?? slot.playerAId ?? null;
        const winnerNickname =
          top?.nickname ??
          (winnerId === slot.playerAId ? slot.playerANickname : slot.playerBNickname) ??
          null;
        slot.winnerId = winnerId;
        slot.winnerNickname = winnerNickname;
        slot.completed = true;

        const nextRoundIdx = curR + 1;
        if (nextRoundIdx < state.tournament.rounds.length) {
          const nextSlot = state.tournament.rounds[nextRoundIdx][Math.floor(curM / 2)];
          if (curM % 2 === 0) {
            nextSlot.playerAId = winnerId;
            nextSlot.playerANickname = winnerNickname;
          } else {
            nextSlot.playerBId = winnerId;
            nextSlot.playerBNickname = winnerNickname;
          }
          const nextPlayable = this.findNextPlayableTournamentSlot(state.tournament.rounds);
          if (nextPlayable) {
            state.tournament.currentRoundIndex = nextPlayable.roundIndex;
            state.tournament.currentMatchIndex = nextPlayable.matchIndex;
          }
        } else {
          state.tournament.status = 'finished';
          state.tournament.championId = winnerId;
          state.tournament.championNickname = winnerNickname;
          if (winnerNickname) {
            this.pushSystemChat(
              state.locale === 'id'
                ? `👑 Juara Turnamen: ${winnerNickname}!`
                : `👑 Tournament Champion: ${winnerNickname}!`,
            );
          }
        }
      }
    }

    state.lastOutcome = finalOutcome;
    this.resetMatchToWaiting(state);
    if (!wasInTournament) {
      this.rotateSpectatorsAfterMatch(state);
    }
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

    if (nowMs - this.lastLobbySyncAt >= LOBBY_HEARTBEAT_INTERVAL_MS) {
      this.lastLobbySyncAt = nowMs;
      void this.syncLobbyRegistry().catch(() => undefined);
    }

    if (gState !== prevState) {
      if (nowMs - this.lastSavedAt >= STATE_SAVE_INTERVAL_MS) {
        this.saveState();
      }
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
          if (state.status === 'playing') {
            state.players[pIdx].connectionStatus = 'reconnecting';
            state.players[pIdx].inVoice = false;
            if (state.mode === 'ranked') {
              state.players[pIdx].standInActive = false;
              if (!state.abandonedRankedIds.includes(pid)) {
                state.abandonedRankedIds.push(pid);
              }
              this.pushSystemChat(
                `${state.players[pIdx].nickname} abandoned the ranked match (timeout)`,
              );
            } else {
              state.players[pIdx].standInActive = true;
              if (!state.departedMidMatchIds.includes(pid)) {
                state.departedMidMatchIds.push(pid);
              }
              this.pushSystemChat(
                `${state.players[pIdx].nickname} disconnected (timeout) — Stand-in Bot active`,
              );
            }
          } else {
            const [removed] = state.players.splice(pIdx, 1);
            this.pushSystemChat(`${removed.nickname} disconnected (timeout)`);
          }
        }
        const sIdx = state.spectators.findIndex((s) => s.playerId === pid);
        if (sIdx >= 0) {
          state.spectators.splice(sIdx, 1);
        }
        this.cleanupPlayerPartyQol(state, pid);
        this.reassignHostIfNeeded(state);
        if (state.status !== 'playing') {
          this.reindexSeats(state);
        }
        changed = true;
      }
    }

    let matchFinished = false;
    if (state.status === 'playing' && state.mode === 'ranked' && changed) {
      const remainingHumans = state.players.filter(
        (p) => !p.isBot && !state.abandonedRankedIds.includes(p.playerId),
      );
      if (remainingHumans.length < 2) {
        matchFinished = await this.finishMatchIfEnded(state, true);
      }
    }

    if (this.ctx.getWebSockets().length === 0 && Object.keys(state.disconnects).length === 0) {
      if (
        state.status === 'playing' ||
        state.gameState !== null ||
        state.departedMidMatchIds.length > 0 ||
        state.abandonedRankedIds.length > 0 ||
        state.rankedCountdownEndsAt !== null
      ) {
        this.resetMatchToWaiting(state);
        changed = true;
      }
    }

    if (!matchFinished && state.mode === 'ranked' && state.status === 'waiting') {
      const prevCountdown = state.rankedCountdownEndsAt;
      if (prevCountdown !== null && nowMs >= prevCountdown) {
        const def = getRegisteredGame(state.gameId);
        const minRequired = def ? Math.max(2, def.minPlayers) : 2;
        const onlineHumans = state.players.filter(
          (p) => !p.isBot && p.connectionStatus === 'online',
        );
        const hasBots = state.players.some((p) => p.isBot);
        if (def && !hasBots && onlineHumans.length >= minRequired) {
          await this.startMatchInternal(state);
          return;
        }
        state.rankedCountdownEndsAt = null;
        changed = true;
      } else {
        await this.updateRankedCountdown(state);
        if (state.rankedCountdownEndsAt !== prevCountdown) {
          changed = true;
        }
      }
    }

    if (changed && !matchFinished) {
      this.saveState();
      this.broadcastRoomState();
      await this.syncLobbyRegistry();
    }
    this.ensureTickLoopRunning(state);
    await this.scheduleNextAlarm(state);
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
        departedMidMatchIds: [],
        abandonedRankedIds: [],
        matchStartedAt: null,
        matchPlayerMeta: {},
        rankedCountdownEndsAt: null,
        nextGameVotes: {},
        rematchReadyIds: [],
        tournament: null,
        tournamentParticipants: {},
        spectatorPredictions: {},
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

    const state = this.loadState();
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
      if (state.departedMidMatchIds.includes(playerId)) {
        state.departedMidMatchIds = state.departedMidMatchIds.filter((id) => id !== playerId);
      }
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

    if (state.mode === 'ranked' && state.status === 'waiting') {
      await this.updateRankedCountdown(state);
    }

    this.saveState();
    this.ensureTickLoopRunning(state);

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

    this.ensureTickLoopRunning(state);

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
        if (state.mode === 'ranked' && state.status === 'waiting') {
          await this.updateRankedCountdown(state);
        }
        this.saveState();
        this.broadcastRoomState();
      }
      return;
    }

    if (msg.type === 'UPDATE_PROFILE') {
      const cleanName = sanitizeNickname(msg.nickname, att.nickname);
      const hasTitle = typeof msg.title === 'string';
      const cleanTitle = hasTitle
        ? censorProfanity(msg.title!.trim()).slice(0, 32) || undefined
        : undefined;
      att.nickname = cleanName;
      att.avatarConfig = msg.avatarConfig;
      ws.serializeAttachment(att);

      const p = state.players.find((pl) => pl.playerId === att.playerId);
      if (p) {
        p.nickname = cleanName;
        p.avatarConfig = msg.avatarConfig;
        if (hasTitle) {
          p.title = cleanTitle;
        }
      }
      const s = state.spectators.find((sp) => sp.playerId === att.playerId);
      if (s) {
        s.nickname = cleanName;
        s.avatarConfig = msg.avatarConfig;
      }
      if (state.tournamentParticipants?.[att.playerId]) {
        state.tournamentParticipants[att.playerId] = {
          ...state.tournamentParticipants[att.playerId],
          nickname: cleanName,
          avatarConfig: msg.avatarConfig,
          ...(hasTitle ? { title: cleanTitle } : {}),
        };
      }
      if (state.matchPlayerMeta[att.playerId]) {
        state.matchPlayerMeta[att.playerId] = {
          nickname: cleanName,
          avatarConfig: msg.avatarConfig,
        };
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
      if (state.mode === 'ranked') {
        this.sendToSocket(ws, {
          type: 'ERROR',
          code: 'RANKED_GAME_NOT_ALLOWED',
          message: 'Game cannot be changed in Ranked mode.',
        });
        return;
      }
      if (state.status === 'playing') {
        this.sendToSocket(ws, {
          type: 'ERROR',
          code: 'MATCH_IN_PROGRESS',
          message: 'Cannot switch games while a match is in progress.',
        });
        return;
      }
      const catalogEntry = getGameById(msg.gameId);
      if (!catalogEntry) {
        this.sendToSocket(ws, { type: 'ERROR', code: 'UNKNOWN_GAME', message: 'Game not found' });
        return;
      }
      this.switchGameInternal(state, catalogEntry);
      this.pushSystemChat(`Game switched to ${catalogEntry.title[state.locale]}`);
      this.saveState();
      this.broadcastRoomState();
      await this.syncLobbyRegistry();
      return;
    }

    if (msg.type === 'VOTE_NEXT_GAME') {
      if (state.mode === 'ranked' || state.status === 'playing') return;
      const isSeatedHuman = state.players.some((p) => p.playerId === att.playerId && !p.isBot);
      if (!isSeatedHuman) return;

      const catalogEntry = getGameById(msg.gameId);
      if (!catalogEntry) {
        this.sendToSocket(ws, { type: 'ERROR', code: 'UNKNOWN_GAME', message: 'Game not found' });
        return;
      }

      state.nextGameVotes = state.nextGameVotes ?? {};
      state.nextGameVotes[att.playerId] = catalogEntry.id;

      const onlineHumanIds = new Set(
        state.players
          .filter((p) => !p.isBot && p.connectionStatus === 'online')
          .map((p) => p.playerId),
      );
      const onlineHumans = onlineHumanIds.size;
      const votesForGame = Object.entries(state.nextGameVotes).filter(
        ([pid, gid]) => onlineHumanIds.has(pid) && gid === catalogEntry.id,
      ).length;
      const thresholdMet =
        onlineHumans === 1 ? votesForGame >= 1 : onlineHumans > 1 && votesForGame > onlineHumans / 2;

      if (thresholdMet) {
        this.switchGameInternal(state, catalogEntry);
        this.pushSystemChat(`Game switched to ${catalogEntry.title[state.locale]} (vote passed)`);
        this.saveState();
        this.broadcastRoomState();
        await this.syncLobbyRegistry();
        return;
      }

      this.saveState();
      this.broadcastRoomState();
      return;
    }

    if (msg.type === 'REMATCH_READY') {
      if (state.mode === 'ranked' || state.status === 'playing') return;
      const isSeatedHuman = state.players.some((p) => p.playerId === att.playerId && !p.isBot);
      if (!isSeatedHuman) return;

      const readySet = new Set(Array.isArray(state.rematchReadyIds) ? state.rematchReadyIds : []);
      if (msg.ready) {
        readySet.add(att.playerId);
      } else {
        readySet.delete(att.playerId);
      }
      state.rematchReadyIds = Array.from(readySet);

      const onlineHumans = state.players.filter(
        (p) => !p.isBot && p.connectionStatus === 'online',
      );
      const def = getRegisteredGame(state.gameId);
      if (
        def &&
        onlineHumans.length >= 2 &&
        onlineHumans.every((p) => readySet.has(p.playerId)) &&
        state.players.length >= def.minPlayers
      ) {
        const started = await this.startMatchInternal(state);
        if (started) return;
      }

      this.saveState();
      this.broadcastRoomState();
      return;
    }

    if (msg.type === 'SET_VISIBILITY') {
      if (!isHost) return;
      if (state.mode === 'ranked') {
        this.sendToSocket(ws, {
          type: 'ERROR',
          code: 'RANKED_ACTION_LOCKED',
          message: 'Room visibility is locked in Ranked mode.',
        });
        return;
      }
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
      if (!isHost) return;
      if (state.mode === 'ranked') {
        this.sendToSocket(ws, {
          type: 'ERROR',
          code: 'RANKED_ACTION_LOCKED',
          message: 'House rules are locked in Ranked mode.',
        });
        return;
      }
      if (state.status === 'playing') return;
      state.houseRules = { ...(state.houseRules ?? {}), ...msg.houseRules };
      this.saveState();
      this.broadcastRoomState();
      return;
    }

    if (msg.type === 'SET_TEAM') {
      if (state.mode === 'ranked') {
        this.sendToSocket(ws, {
          type: 'ERROR',
          code: 'RANKED_ACTION_LOCKED',
          message: 'Teams are disabled in Ranked mode.',
        });
        return;
      }
      const targetId = msg.playerId ?? att.playerId;
      if (targetId !== att.playerId && !isHost) {
        this.sendToSocket(ws, {
          type: 'ERROR',
          code: 'HOST_ONLY',
          message: 'Only the Host can assign another player’s team.',
        });
        return;
      }
      const targetPlayer = state.players.find((pl) => pl.playerId === targetId);
      if (!targetPlayer) return;
      targetPlayer.team = msg.team;
      if (state.tournamentParticipants?.[targetId]) {
        state.tournamentParticipants[targetId].team = msg.team;
      }
      this.saveState();
      this.broadcastRoomState();
      return;
    }

    if (msg.type === 'START_TOURNAMENT') {
      if (!isHost) {
        this.sendToSocket(ws, {
          type: 'ERROR',
          code: 'HOST_ONLY',
          message: 'Only the Host can start a tournament.',
        });
        return;
      }
      if (state.mode === 'ranked') {
        this.sendToSocket(ws, {
          type: 'ERROR',
          code: 'RANKED_ACTION_LOCKED',
          message: 'Tournaments are available in casual rooms only.',
        });
        return;
      }
      if (state.status === 'playing') {
        this.sendToSocket(ws, {
          type: 'ERROR',
          code: 'MATCH_IN_PROGRESS',
          message: 'Cannot start a tournament while a match is in progress.',
        });
        return;
      }
      const def = getRegisteredGame(state.gameId);
      if (!def || def.maxPlayers !== 2) {
        this.sendToSocket(ws, {
          type: 'ERROR',
          code: 'TOURNAMENT_UNSUPPORTED',
          message: 'Tournaments are only supported for 1v1 games (max 2 players).',
        });
        return;
      }

      const seen = new Set<string>();
      const participants: TournamentParticipantProfile[] = [];
      for (const p of state.players) {
        if (seen.has(p.playerId)) continue;
        seen.add(p.playerId);
        participants.push({
          playerId: p.playerId,
          nickname: p.nickname,
          avatarConfig: p.avatarConfig,
          isBot: p.isBot,
          botDifficulty: p.botDifficulty,
          team: p.team ?? null,
          title: p.title,
        });
      }
      for (const s of state.spectators) {
        if (seen.has(s.playerId)) continue;
        seen.add(s.playerId);
        participants.push({
          playerId: s.playerId,
          nickname: s.nickname,
          avatarConfig: s.avatarConfig,
          isBot: false,
        });
      }
      const capped = participants.slice(0, 8);
      if (capped.length < 3 || capped.length > 8) {
        this.sendToSocket(ws, {
          type: 'ERROR',
          code: 'TOURNAMENT_PLAYERS',
          message: 'Tournaments require 3 to 8 participants.',
        });
        return;
      }

      const profileMap: Record<string, TournamentParticipantProfile> = {};
      for (const entry of capped) {
        profileMap[entry.playerId] = entry;
      }
      state.tournamentParticipants = profileMap;
      state.tournament = this.buildTournamentBracket(state.gameId, capped);
      state.spectatorPredictions = {};

      const curR = state.tournament.currentRoundIndex;
      const curM = state.tournament.currentMatchIndex;
      const seated = this.seatTournamentMatch(state, curR, curM);
      const slot = state.tournament.rounds[curR]?.[curM];
      if (slot) {
        this.pushSystemChat(
          state.locale === 'id'
            ? `🏆 Turnamen dimulai! ${slot.playerANickname} VS ${slot.playerBNickname}`
            : `🏆 Tournament started! ${slot.playerANickname} VS ${slot.playerBNickname}`,
        );
      }
      if (seated) {
        const started = await this.startMatchInternal(state);
        if (started) return;
      }
      this.saveState();
      this.broadcastRoomState();
      await this.syncLobbyRegistry();
      return;
    }

    if (msg.type === 'ADVANCE_TOURNAMENT') {
      if (!isHost) {
        this.sendToSocket(ws, {
          type: 'ERROR',
          code: 'HOST_ONLY',
          message: 'Only the Host can advance the tournament.',
        });
        return;
      }
      if (state.mode === 'ranked') {
        this.sendToSocket(ws, {
          type: 'ERROR',
          code: 'RANKED_ACTION_LOCKED',
          message: 'Tournaments are available in casual rooms only.',
        });
        return;
      }
      if (state.status === 'playing' || !state.tournament || state.tournament.status !== 'active') {
        return;
      }
      const next = this.findNextPlayableTournamentSlot(state.tournament.rounds);
      if (!next) {
        this.sendToSocket(ws, {
          type: 'ERROR',
          code: 'NO_NEXT_MATCH',
          message: 'No playable tournament match remaining.',
        });
        return;
      }
      state.tournament.currentRoundIndex = next.roundIndex;
      state.tournament.currentMatchIndex = next.matchIndex;
      const slot = state.tournament.rounds[next.roundIndex][next.matchIndex];
      const seated = this.seatTournamentMatch(state, next.roundIndex, next.matchIndex);
      if (!seated) return;
      this.pushSystemChat(
        state.locale === 'id'
          ? `Match berikutnya: ${slot.playerANickname} VS ${slot.playerBNickname}`
          : `Next match: ${slot.playerANickname} VS ${slot.playerBNickname}`,
      );
      const started = await this.startMatchInternal(state);
      if (!started) {
        this.saveState();
        this.broadcastRoomState();
        await this.syncLobbyRegistry();
      }
      return;
    }

    if (msg.type === 'STOP_TOURNAMENT') {
      if (!isHost) return;
      if (state.mode === 'ranked') {
        this.sendToSocket(ws, {
          type: 'ERROR',
          code: 'RANKED_ACTION_LOCKED',
          message: 'Tournaments are available in casual rooms only.',
        });
        return;
      }
      if (state.status === 'playing') {
        this.sendToSocket(ws, {
          type: 'ERROR',
          code: 'MATCH_IN_PROGRESS',
          message: 'Stop the current match before ending the tournament.',
        });
        return;
      }
      state.tournament = null;
      state.tournamentParticipants = {};
      state.spectatorPredictions = {};
      const hostSpecIdx = state.spectators.findIndex((s) => s.playerId === state.hostPlayerId);
      if (hostSpecIdx >= 0) {
        const [hostSpec] = state.spectators.splice(hostSpecIdx, 1);
        const hostPlayer: RoomPlayer = {
          playerId: hostSpec.playerId,
          nickname: hostSpec.nickname,
          avatarConfig: hostSpec.avatarConfig,
          seatIndex: 0,
          isHost: true,
          isBot: false,
          ready: true,
          connectionStatus: hostSpec.connectionStatus,
          standInActive: false,
          inVoice: hostSpec.inVoice,
          voiceMuted: hostSpec.voiceMuted,
        };
        const maxPlayers = getMaxPlayersForRoom(state.gameId, state.visibility);
        if (state.players.length >= maxPlayers && state.players.length > 0) {
          const evictIdx = state.players.findIndex((p) => p.isBot) >= 0
            ? state.players.findIndex((p) => p.isBot)
            : state.players.length - 1;
          const [evicted] = state.players.splice(evictIdx, 1);
          if (evicted && !evicted.isBot) {
            state.spectators.unshift({
              playerId: evicted.playerId,
              nickname: evicted.nickname,
              avatarConfig: evicted.avatarConfig,
              connectionStatus: evicted.connectionStatus,
              joinedAt: Date.now(),
              inVoice: evicted.inVoice,
              voiceMuted: evicted.voiceMuted,
            });
          }
        }
        state.players.unshift(hostPlayer);
        this.reindexSeats(state);
      }
      this.reassignHostIfNeeded(state);
      this.saveState();
      this.broadcastRoomState();
      await this.syncLobbyRegistry();
      return;
    }

    if (msg.type === 'SPECTATOR_PREDICT') {
      const isRoomMember =
        state.spectators.some((s) => s.playerId === att.playerId) ||
        state.players.some((p) => p.playerId === att.playerId);
      if (!isRoomMember) return;

      const isActiveCombatant =
        state.tournament?.status === 'active'
          ? (() => {
              const slot =
                state.tournament.rounds[state.tournament.currentRoundIndex]?.[
                  state.tournament.currentMatchIndex
                ];
              return slot
                ? slot.playerAId === att.playerId || slot.playerBId === att.playerId
                : state.players.some((p) => p.playerId === att.playerId);
            })()
          : state.players.some((p) => p.playerId === att.playerId);

      if (isActiveCombatant) {
        this.sendToSocket(ws, {
          type: 'ERROR',
          code: 'SPECTATOR_ONLY',
          message: 'Active match players cannot submit predictions.',
        });
        return;
      }

      const validTarget = state.players.some((p) => p.playerId === msg.targetPlayerId);
      if (!validTarget) {
        this.sendToSocket(ws, {
          type: 'ERROR',
          code: 'INVALID_TARGET',
          message: 'Prediction target must be an active player in this match.',
        });
        return;
      }

      state.spectatorPredictions = state.spectatorPredictions ?? {};
      state.spectatorPredictions[att.playerId] = msg.targetPlayerId;
      this.saveState();
      this.broadcastRoomState();
      return;
    }

    if (msg.type === 'SPECTATOR_CHEER') {
      const nowMs = Date.now();
      const last = this.lastCheerAt.get(att.playerId) ?? 0;
      if (nowMs - last < SPECTATOR_CHEER_COOLDOWN_MS) {
        this.sendToSocket(ws, {
          type: 'ERROR',
          code: 'RATE_LIMITED',
          message: 'Please wait a moment before cheering again.',
        });
        return;
      }
      this.lastCheerAt.set(att.playerId, nowMs);
      this.broadcast({
        type: 'SPECTATOR_CHEER_EVENT',
        playerId: att.playerId,
        nickname: att.nickname,
        kind: msg.kind,
        at: nowMs,
      });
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
      if (state.mode === 'ranked') {
        this.sendToSocket(ws, {
          type: 'ERROR',
          code: 'RANKED_ACTION_LOCKED',
          message: 'Cannot remove players in Ranked mode.',
        });
        return;
      }
      if (state.status === 'playing') {
        this.sendToSocket(ws, {
          type: 'ERROR',
          code: 'MATCH_IN_PROGRESS',
          message: 'Cannot remove players while a match is in progress.',
        });
        return;
      }
      state.players = state.players.filter((p) => p.playerId !== msg.playerId);
      state.spectators = state.spectators.filter((s) => s.playerId !== msg.playerId);
      delete state.disconnects[msg.playerId];
      delete state.reconnectTokens[msg.playerId];
      this.cleanupPlayerPartyQol(state, msg.playerId);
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
      const minRequired = state.mode === 'ranked' ? Math.max(2, def.minPlayers) : def.minPlayers;
      if (state.mode === 'ranked') {
        const onlineHumans = state.players.filter(
          (p) => !p.isBot && p.connectionStatus === 'online',
        ).length;
        if (onlineHumans < minRequired) {
          this.sendToSocket(ws, {
            type: 'ERROR',
            code: 'NOT_ENOUGH_PLAYERS',
            message: `Need at least ${minRequired} online players for Ranked.`,
          });
          return;
        }
      } else if (state.players.length < minRequired) {
        this.sendToSocket(ws, {
          type: 'ERROR',
          code: 'NOT_ENOUGH_PLAYERS',
          message: `Need at least ${minRequired} players (add a Bot or invite friends).`,
        });
        return;
      }
      await this.startMatchInternal(state);
      return;
    }

    if (msg.type === 'STOP_MATCH') {
      if (!isHost) return;
      if (state.mode === 'ranked') {
        this.sendToSocket(ws, {
          type: 'ERROR',
          code: 'RANKED_ACTION_LOCKED',
          message: 'Ranked matches cannot be stopped early.',
        });
        return;
      }
      this.resetMatchToWaiting(state);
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
      const nowMs = Date.now();
      state.gameState = def.applyAction(state.gameState, att.playerId, msg.action, nowMs);
      if (await this.finishMatchIfEnded(state)) {
        return;
      }
      if (!HIGH_FREQ_GAMES.has(state.gameId) || nowMs - this.lastSavedAt >= STATE_SAVE_INTERVAL_MS) {
        this.saveState();
      }
      this.broadcastGameViews();
      return;
    }

    if (msg.type === 'CHAT_SEND') {
      const nowMs = Date.now();
      if (!this.checkChatRateLimit(att.playerId, nowMs)) {
        this.sendToSocket(ws, { type: 'ERROR', code: 'RATE_LIMITED', message: 'Too many messages' });
        return;
      }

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
      const nowMs = Date.now();
      if (!this.checkChatRateLimit(att.playerId, nowMs)) {
        this.sendToSocket(ws, { type: 'ERROR', code: 'RATE_LIMITED', message: 'Too many messages' });
        return;
      }
      const cleanEmote = censorProfanity(msg.text.trim().slice(0, 16));
      if (!cleanEmote) return;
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
    if (code === 4000) return;
    await this.handleSocketDrop(ws, code === 1000 || code === 4001);
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    await this.handleSocketDrop(ws, false);
  }

  private async handleSocketDrop(ws: WebSocket, intentionalLeave: boolean): Promise<void> {
    const state = this.loadState();
    const att = ws.deserializeAttachment() as SocketAttachment | null;
    if (!state || !att) return;

    // Ignore close event from a superseded socket
    const current = this.findSocketByPlayerId(att.playerId, ws);
    if (current) return;

    const pIdx = state.players.findIndex((p) => p.playerId === att.playerId);
    const sIdx = state.spectators.findIndex((s) => s.playerId === att.playerId);

    if (intentionalLeave) {
      if (pIdx >= 0) {
        if (state.status === 'playing') {
          const player = state.players[pIdx];
          player.connectionStatus = 'reconnecting';
          player.inVoice = false;
          if (state.mode === 'ranked') {
            player.standInActive = false;
            if (!state.abandonedRankedIds.includes(att.playerId)) {
              state.abandonedRankedIds.push(att.playerId);
            }
            this.pushSystemChat(`${player.nickname} abandoned the ranked match`);
          } else {
            player.standInActive = true;
            if (!state.departedMidMatchIds.includes(att.playerId)) {
              state.departedMidMatchIds.push(att.playerId);
            }
            this.pushSystemChat(`${player.nickname} left the room — Stand-in Bot active`);
          }
        } else {
          const [removed] = state.players.splice(pIdx, 1);
          this.pushSystemChat(`${removed.nickname} left the room`);
        }
      }
      if (sIdx >= 0) {
        state.spectators.splice(sIdx, 1);
      }
      delete state.disconnects[att.playerId];
      delete state.reconnectTokens[att.playerId];
      this.cleanupPlayerPartyQol(state, att.playerId);
      this.reassignHostIfNeeded(state);
      if (state.status !== 'playing') {
        this.reindexSeats(state);
      }
    } else {
      // Unexpected drop: 45s grace window + immediate Stand-in Bot during casual active match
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
      await this.scheduleNextAlarm(state);
    }

    let matchFinished = false;
    if (state.status === 'playing' && state.mode === 'ranked' && intentionalLeave) {
      const remainingHumans = state.players.filter(
        (p) => !p.isBot && !state.abandonedRankedIds.includes(p.playerId),
      );
      if (remainingHumans.length < 2) {
        matchFinished = await this.finishMatchIfEnded(state, true);
      }
    }

    const remainingSockets = this.ctx.getWebSockets().filter((s) => s !== ws);
    if (remainingSockets.length === 0 && Object.keys(state.disconnects).length === 0) {
      this.resetMatchToWaiting(state);
      this.saveState();
      await this.syncLobbyRegistry();
      return;
    }

    if (matchFinished) {
      return;
    }

    if (state.mode === 'ranked' && state.status === 'waiting') {
      await this.updateRankedCountdown(state);
    }

    this.saveState();
    this.broadcastRoomState();
    await this.syncLobbyRegistry();
  }
}
