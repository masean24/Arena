import { DurableObject } from 'cloudflare:workers';
import { BRAND } from '@arenaverse/config';
import { CURRENT_SEASON_ID, DEFAULT_MMR, getRankTier, type LeaderboardEntry } from '@arenaverse/db';
import type { PublicRoomSummary } from '@arenaverse/game-sdk';
import type { Env } from './env';

const STALE_ROOM_MS = 5 * 60 * 1000;

export class LobbyRegistryDO extends DurableObject<Env> {
  private initialized = false;

  private ensureSchema(): void {
    if (this.initialized) return;
    this.ctx.storage.sql.exec(`
      CREATE TABLE IF NOT EXISTS rooms (
        code TEXT PRIMARY KEY,
        room_id TEXT NOT NULL,
        game_id TEXT NOT NULL,
        visibility TEXT NOT NULL,
        mode TEXT NOT NULL DEFAULT 'party',
        locale TEXT NOT NULL,
        region TEXT NOT NULL,
        host_nickname TEXT NOT NULL,
        player_count INTEGER NOT NULL,
        spectator_count INTEGER NOT NULL,
        max_players INTEGER NOT NULL,
        status TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      )
    `);
    try {
      this.ctx.storage.sql.exec(`ALTER TABLE rooms ADD COLUMN mode TEXT NOT NULL DEFAULT 'party'`);
    } catch {
      // Column already exists on upgraded SQLite DB
    }
    this.ctx.storage.sql.exec(`
      CREATE INDEX IF NOT EXISTS rooms_visibility_idx ON rooms (visibility, status, updated_at DESC)
    `);
    this.ctx.storage.sql.exec(`
      CREATE TABLE IF NOT EXISTS local_ratings (
        user_id TEXT NOT NULL,
        nickname TEXT NOT NULL,
        avatar_config TEXT NOT NULL DEFAULT '{}',
        game_id TEXT NOT NULL,
        season_id TEXT NOT NULL,
        mmr INTEGER NOT NULL DEFAULT 1000,
        wins INTEGER NOT NULL DEFAULT 0,
        losses INTEGER NOT NULL DEFAULT 0,
        games_played INTEGER NOT NULL DEFAULT 0,
        peak_mmr INTEGER NOT NULL DEFAULT 1000,
        updated_at INTEGER NOT NULL,
        PRIMARY KEY (user_id, game_id, season_id)
      )
    `);
    this.ctx.storage.sql.exec(`
      CREATE INDEX IF NOT EXISTS local_ratings_lb_idx ON local_ratings (game_id, season_id, mmr DESC)
    `);
    this.initialized = true;
  }

  private generateCode(): string {
    const alpha = BRAND.roomCodeAlphabet;
    const len = BRAND.roomCodeLength;
    const bytes = new Uint8Array(len);
    crypto.getRandomValues(bytes);
    let code = '';
    for (let i = 0; i < len; i += 1) {
      code += alpha[bytes[i] % alpha.length];
    }
    return code;
  }

  private rowToSummary(row: Record<string, SqlStorageValue>): PublicRoomSummary {
    const modeRaw = String(row.mode ?? (row.visibility === 'public' ? 'public' : 'party'));
    const mode: 'party' | 'public' | 'ranked' =
      modeRaw === 'ranked' ? 'ranked' : modeRaw === 'public' ? 'public' : 'party';
    return {
      code: String(row.code),
      roomId: String(row.room_id),
      gameId: String(row.game_id),
      visibility: row.visibility === 'public' ? 'public' : 'private',
      mode,
      locale: row.locale === 'en' ? 'en' : 'id',
      region: String(row.region),
      hostNickname: String(row.host_nickname),
      playerCount: Number(row.player_count),
      spectatorCount: Number(row.spectator_count),
      maxPlayers: Number(row.max_players),
      status: row.status === 'playing' ? 'playing' : 'waiting',
      updatedAt: Number(row.updated_at),
    };
  }

  private pruneStale(nowMs: number): void {
    this.ctx.storage.sql.exec(`DELETE FROM rooms WHERE updated_at < ?`, nowMs - STALE_ROOM_MS);
  }

  private async scheduleCleanup(): Promise<void> {
    const existing = await this.ctx.storage.getAlarm();
    if (existing === null) {
      await this.ctx.storage.setAlarm(Date.now() + 60_000);
    }
  }

  async alarm(): Promise<void> {
    this.ensureSchema();
    this.pruneStale(Date.now());
    const countRow = this.ctx.storage.sql.exec(`SELECT COUNT(*) AS cnt FROM rooms`).one();
    if (Number(countRow.cnt) > 0) {
      await this.ctx.storage.setAlarm(Date.now() + 60_000);
    }
  }

  async fetch(req: Request): Promise<Response> {
    this.ensureSchema();
    const url = new URL(req.url);
    const nowMs = Date.now();
    this.pruneStale(nowMs);

    if (req.method === 'POST' && url.pathname === '/allocate-code') {
      let code = '';
      for (let attempt = 0; attempt < 20; attempt += 1) {
        const candidate = this.generateCode();
        const existing = this.ctx.storage.sql
          .exec(`SELECT code FROM rooms WHERE code = ?`, candidate)
          .toArray();
        if (existing.length === 0) {
          code = candidate;
          break;
        }
      }
      if (!code) {
        return Response.json({ error: 'CODE_ALLOCATION_FAILED' }, { status: 503 });
      }
      const body = (await req.json()) as {
        gameId: string;
        visibility: 'private' | 'public';
        mode?: 'party' | 'public' | 'ranked';
        locale: 'id' | 'en';
        region: string;
        hostNickname: string;
        maxPlayers: number;
      };
      const mode = body.mode ?? (body.visibility === 'public' ? 'public' : 'party');
      const roomId = `room:${code}`;
      this.ctx.storage.sql.exec(
        `INSERT INTO rooms (code, room_id, game_id, visibility, mode, locale, region, host_nickname, player_count, spectator_count, max_players, status, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, 'waiting', ?)`,
        code,
        roomId,
        body.gameId,
        body.visibility,
        mode,
        body.locale,
        body.region,
        body.hostNickname,
        body.maxPlayers,
        nowMs,
      );
      await this.scheduleCleanup();
      return Response.json({ code, roomId, mode });
    }

    if (req.method === 'POST' && url.pathname === '/register') {
      const summary = (await req.json()) as PublicRoomSummary;
      const mode = summary.mode ?? (summary.visibility === 'public' ? 'public' : 'party');
      this.ctx.storage.sql.exec(
        `INSERT INTO rooms (code, room_id, game_id, visibility, mode, locale, region, host_nickname, player_count, spectator_count, max_players, status, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(code) DO UPDATE SET
           game_id = excluded.game_id,
           visibility = excluded.visibility,
           mode = excluded.mode,
           locale = excluded.locale,
           host_nickname = excluded.host_nickname,
           player_count = excluded.player_count,
           spectator_count = excluded.spectator_count,
           max_players = excluded.max_players,
           status = excluded.status,
           updated_at = excluded.updated_at`,
        summary.code.toUpperCase(),
        summary.roomId,
        summary.gameId,
        summary.visibility,
        mode,
        summary.locale,
        summary.region,
        summary.hostNickname,
        summary.playerCount,
        summary.spectatorCount,
        summary.maxPlayers,
        summary.status,
        nowMs,
      );
      await this.scheduleCleanup();
      return Response.json({ ok: true });
    }

    if (req.method === 'DELETE' && url.pathname.startsWith('/room/')) {
      const code = url.pathname.slice('/room/'.length).toUpperCase();
      this.ctx.storage.sql.exec(`DELETE FROM rooms WHERE code = ?`, code);
      return Response.json({ ok: true });
    }

    if (req.method === 'GET' && url.pathname === '/rooms') {
      const gameId = url.searchParams.get('gameId');
      const locale = url.searchParams.get('locale');
      const clauses = [`visibility = 'public'`, `mode != 'ranked'`];
      const params: (string | number)[] = [];

      if (gameId && gameId !== 'all') {
        clauses.push(`game_id = ?`);
        params.push(gameId);
      }
      if (locale === 'id' || locale === 'en') {
        clauses.push(`locale = ?`);
        params.push(locale);
      }

      const rows = this.ctx.storage.sql
        .exec(
          `SELECT * FROM rooms WHERE ${clauses.join(' AND ')} ORDER BY CASE status WHEN 'waiting' THEN 0 ELSE 1 END, updated_at DESC LIMIT 60`,
          ...params,
        )
        .toArray();
      return Response.json({ rooms: rows.map((r) => this.rowToSummary(r)) });
    }

    if (req.method === 'GET' && url.pathname.startsWith('/room/')) {
      const code = url.pathname.slice('/room/'.length).toUpperCase();
      const rows = this.ctx.storage.sql.exec(`SELECT * FROM rooms WHERE code = ?`, code).toArray();
      if (rows.length === 0) {
        return Response.json({ error: 'ROOM_NOT_FOUND' }, { status: 404 });
      }
      return Response.json({ room: this.rowToSummary(rows[0]) });
    }

    if (req.method === 'GET' && url.pathname === '/quick-match') {
      const gameId = url.searchParams.get('gameId') ?? 'warmup-blitz';
      const locale = url.searchParams.get('locale');
      const params: (string | number)[] = [gameId];
      let localeSql = '';
      if (locale === 'id' || locale === 'en') {
        localeSql = ` AND locale = ?`;
        params.push(locale);
      }
      const rows = this.ctx.storage.sql
        .exec(
          `SELECT * FROM rooms
           WHERE visibility = 'public' AND mode != 'ranked' AND status = 'waiting' AND game_id = ? AND player_count < max_players ${localeSql}
           ORDER BY player_count DESC, updated_at DESC LIMIT 1`,
          ...params,
        )
        .toArray();
      if (rows.length === 0) {
        return Response.json({ room: null });
      }
      return Response.json({ room: this.rowToSummary(rows[0]) });
    }

    if (req.method === 'GET' && url.pathname === '/ranked-match') {
      const gameId = url.searchParams.get('gameId') ?? 'color-clash';
      const locale = url.searchParams.get('locale');
      const params: (string | number)[] = [gameId];
      let localeSql = '';
      if (locale === 'id' || locale === 'en') {
        localeSql = ` AND locale = ?`;
        params.push(locale);
      }
      const rows = this.ctx.storage.sql
        .exec(
          `SELECT * FROM rooms
           WHERE visibility = 'public' AND mode = 'ranked' AND status = 'waiting' AND game_id = ? AND player_count < max_players ${localeSql}
           ORDER BY player_count DESC, updated_at DESC LIMIT 1`,
          ...params,
        )
        .toArray();
      if (rows.length === 0) {
        return Response.json({ room: null });
      }
      return Response.json({ room: this.rowToSummary(rows[0]) });
    }

    if (req.method === 'GET' && url.pathname === '/ratings/lookup') {
      const gameId = url.searchParams.get('gameId') ?? 'color-clash';
      const seasonId = url.searchParams.get('seasonId') ?? CURRENT_SEASON_ID;
      const userIdsRaw = url.searchParams.get('userIds') ?? '';
      const userIds = userIdsRaw.split(',').map((s) => s.trim()).filter(Boolean);
      const ratings: Record<string, { mmr: number; gamesPlayed: number; wins: number; losses: number; peakMmr: number }> = {};

      for (const uid of userIds) {
        const rows = this.ctx.storage.sql
          .exec(
            `SELECT mmr, games_played, wins, losses, peak_mmr FROM local_ratings WHERE user_id = ? AND game_id = ? AND season_id = ?`,
            uid,
            gameId,
            seasonId,
          )
          .toArray();
        if (rows.length > 0) {
          ratings[uid] = {
            mmr: Number(rows[0].mmr),
            gamesPlayed: Number(rows[0].games_played),
            wins: Number(rows[0].wins),
            losses: Number(rows[0].losses),
            peakMmr: Number(rows[0].peak_mmr),
          };
        } else {
          ratings[uid] = {
            mmr: DEFAULT_MMR,
            gamesPlayed: 0,
            wins: 0,
            losses: 0,
            peakMmr: DEFAULT_MMR,
          };
        }
      }
      return Response.json({ ratings });
    }

    if (req.method === 'POST' && url.pathname === '/ratings/record') {
      const body = (await req.json()) as {
        gameId: string;
        seasonId: string;
        updates: Array<{
          userId: string;
          nickname: string;
          avatarConfig: string;
          mmrAfter: number;
          won: boolean;
        }>;
      };
      for (const u of body.updates) {
        const existing = this.ctx.storage.sql
          .exec(
            `SELECT wins, losses, games_played, peak_mmr FROM local_ratings WHERE user_id = ? AND game_id = ? AND season_id = ?`,
            u.userId,
            body.gameId,
            body.seasonId,
          )
          .toArray();
        const prevWins = existing.length > 0 ? Number(existing[0].wins) : 0;
        const prevLosses = existing.length > 0 ? Number(existing[0].losses) : 0;
        const prevGames = existing.length > 0 ? Number(existing[0].games_played) : 0;
        const prevPeak = existing.length > 0 ? Number(existing[0].peak_mmr) : DEFAULT_MMR;

        const wins = prevWins + (u.won ? 1 : 0);
        const losses = prevLosses + (u.won ? 0 : 1);
        const gamesPlayed = prevGames + 1;
        const peakMmr = Math.max(prevPeak, u.mmrAfter);

        this.ctx.storage.sql.exec(
          `INSERT INTO local_ratings (user_id, nickname, avatar_config, game_id, season_id, mmr, wins, losses, games_played, peak_mmr, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(user_id, game_id, season_id) DO UPDATE SET
             nickname = excluded.nickname,
             avatar_config = excluded.avatar_config,
             mmr = excluded.mmr,
             wins = excluded.wins,
             losses = excluded.losses,
             games_played = excluded.games_played,
             peak_mmr = excluded.peak_mmr,
             updated_at = excluded.updated_at`,
          u.userId,
          u.nickname,
          u.avatarConfig || '{}',
          body.gameId,
          body.seasonId,
          u.mmrAfter,
          wins,
          losses,
          gamesPlayed,
          peakMmr,
          nowMs,
        );
      }
      return Response.json({ ok: true });
    }

    if (req.method === 'GET' && url.pathname === '/leaderboard') {
      const gameId = url.searchParams.get('gameId') ?? 'color-clash';
      const seasonId = url.searchParams.get('seasonId') ?? CURRENT_SEASON_ID;
      const rows = this.ctx.storage.sql
        .exec(
          `SELECT user_id, nickname, avatar_config, game_id, season_id, mmr, wins, losses, games_played, peak_mmr
           FROM local_ratings
           WHERE game_id = ? AND season_id = ?
           ORDER BY mmr DESC, wins DESC, updated_at ASC
           LIMIT 50`,
          gameId,
          seasonId,
        )
        .toArray();
      const entries: LeaderboardEntry[] = rows.map((r, idx) => {
        const mmr = Number(r.mmr);
        return {
          rank: idx + 1,
          userId: String(r.user_id),
          nickname: String(r.nickname),
          avatarConfig: String(r.avatar_config || '{}'),
          gameId: String(r.game_id),
          seasonId: String(r.season_id),
          mmr,
          wins: Number(r.wins),
          losses: Number(r.losses),
          gamesPlayed: Number(r.games_played),
          peakMmr: Number(r.peak_mmr),
          tier: getRankTier(mmr).id,
        };
      });
      return Response.json({ entries });
    }

    return Response.json({ error: 'NOT_FOUND' }, { status: 404 });
  }
}
