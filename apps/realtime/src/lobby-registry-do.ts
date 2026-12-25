import { DurableObject } from 'cloudflare:workers';
import { BRAND } from '@arenaverse/config';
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
    this.ctx.storage.sql.exec(`
      CREATE INDEX IF NOT EXISTS rooms_visibility_idx ON rooms (visibility, status, updated_at DESC)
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
    return {
      code: String(row.code),
      roomId: String(row.room_id),
      gameId: String(row.game_id),
      visibility: row.visibility === 'public' ? 'public' : 'private',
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
        locale: 'id' | 'en';
        region: string;
        hostNickname: string;
        maxPlayers: number;
      };
      const roomId = `room:${code}`;
      this.ctx.storage.sql.exec(
        `INSERT INTO rooms (code, room_id, game_id, visibility, locale, region, host_nickname, player_count, spectator_count, max_players, status, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0, ?, 'waiting', ?)`,
        code,
        roomId,
        body.gameId,
        body.visibility,
        body.locale,
        body.region,
        body.hostNickname,
        body.maxPlayers,
        nowMs,
      );
      await this.scheduleCleanup();
      return Response.json({ code, roomId });
    }

    if (req.method === 'POST' && url.pathname === '/register') {
      const summary = (await req.json()) as PublicRoomSummary;
      this.ctx.storage.sql.exec(
        `INSERT INTO rooms (code, room_id, game_id, visibility, locale, region, host_nickname, player_count, spectator_count, max_players, status, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(code) DO UPDATE SET
           game_id = excluded.game_id,
           visibility = excluded.visibility,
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
      const clauses = [`visibility = 'public'`];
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
           WHERE visibility = 'public' AND status = 'waiting' AND game_id = ? AND player_count < max_players ${localeSql}
           ORDER BY player_count DESC, updated_at DESC LIMIT 1`,
          ...params,
        )
        .toArray();
      if (rows.length === 0) {
        return Response.json({ room: null });
      }
      return Response.json({ room: this.rowToSummary(rows[0]) });
    }

    return Response.json({ error: 'NOT_FOUND' }, { status: 404 });
  }
}
