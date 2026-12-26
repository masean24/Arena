import { DurableObject } from 'cloudflare:workers';
import {
  BRAND,
  JURAGAN_FRIEND_TIP_AMOUNT,
  censorProfanity,
  sanitizeNickname,
  type CafeDistrictId,
  type CafePublicSnapshot,
  type CafeReview,
  type SupporterCosmeticId,
} from '@arenaverse/config';
import { CURRENT_SEASON_ID, DEFAULT_MMR, getRankTier, type LeaderboardEntry } from '@arenaverse/db';
import type { PublicRoomSummary } from '@arenaverse/game-sdk';
import type { Env } from './env';

const STALE_ROOM_MS = 5 * 60 * 1000;
const ALL_SUPPORTER_COSMETICS: SupporterCosmeticId[] = [
  'kucing-oren',
  'espresso-emas',
  'gelar-supporter',
  'wall-of-fame',
];
const ALL_SUPPORTER_COSMETICS_JSON = JSON.stringify(ALL_SUPPORTER_COSMETICS);
const SUPPORTER_COSMETIC_SET: ReadonlySet<string> = new Set(ALL_SUPPORTER_COSMETICS);
const CAFE_DISTRICT_SET: ReadonlySet<string> = new Set<CafeDistrictId>([
  'kampus',
  'alun-alun',
  'scbd',
  'pantai',
]);
const CAFE_CODE_PATH_REGEX = /^\/cafe\/(JM-[A-Z0-9]{5})$/;
const CAFE_VISIT_PATH_REGEX = /^\/cafe\/(JM-[A-Z0-9]{5})\/visit$/;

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
    this.ctx.storage.sql.exec(`
      CREATE TABLE IF NOT EXISTS cafe_profiles (
        cafe_code TEXT PRIMARY KEY,
        owner_id TEXT NOT NULL,
        owner_nickname TEXT NOT NULL,
        cafe_name TEXT NOT NULL,
        day INTEGER NOT NULL,
        tier INTEGER NOT NULL,
        active_branch_id TEXT NOT NULL,
        branch_count INTEGER NOT NULL,
        asset_count INTEGER NOT NULL,
        unlocked_games_count INTEGER NOT NULL,
        net_worth INTEGER NOT NULL,
        cash INTEGER NOT NULL,
        rating REAL NOT NULL,
        duels_won INTEGER NOT NULL,
        is_supporter INTEGER NOT NULL DEFAULT 0,
        enabled_cosmetics TEXT NOT NULL DEFAULT '[]',
        updated_at INTEGER NOT NULL
      )
    `);
    this.ctx.storage.sql.exec(`
      CREATE INDEX IF NOT EXISTS cafe_profiles_lb_idx ON cafe_profiles (net_worth DESC, rating DESC, day DESC)
    `);
    this.ctx.storage.sql.exec(`
      CREATE INDEX IF NOT EXISTS cafe_profiles_owner_idx ON cafe_profiles (owner_id)
    `);
    this.ctx.storage.sql.exec(`
      CREATE TABLE IF NOT EXISTS cafe_visits (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        cafe_code TEXT NOT NULL,
        visitor_id TEXT NOT NULL,
        visitor_name TEXT NOT NULL,
        stars INTEGER NOT NULL,
        text TEXT NOT NULL,
        tip INTEGER NOT NULL,
        visit_day TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        UNIQUE (cafe_code, visitor_id, visit_day)
      )
    `);
    this.ctx.storage.sql.exec(`
      CREATE TABLE IF NOT EXISTS saweria_donations (
        id TEXT PRIMARY KEY,
        donator_name TEXT NOT NULL,
        donator_email TEXT,
        amount_raw INTEGER NOT NULL,
        message TEXT NOT NULL,
        cafe_code TEXT,
        created_at INTEGER NOT NULL
      )
    `);
    this.ctx.storage.sql.exec(`
      CREATE TABLE IF NOT EXISTS supporter_entitlements (
        player_id TEXT PRIMARY KEY,
        cafe_code TEXT,
        donor_name TEXT NOT NULL,
        source TEXT NOT NULL,
        total_amount INTEGER NOT NULL DEFAULT 0,
        unlocked_cosmetics TEXT NOT NULL DEFAULT '["kucing-oren","espresso-emas","gelar-supporter","wall-of-fame"]',
        updated_at INTEGER NOT NULL
      )
    `);
    this.ctx.storage.sql.exec(`
      CREATE INDEX IF NOT EXISTS supporter_entitlements_cafe_idx ON supporter_entitlements (cafe_code)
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

  private parseCosmetics(raw: unknown): SupporterCosmeticId[] {
    let arr: unknown[] = [];
    if (Array.isArray(raw)) {
      arr = raw;
    } else if (typeof raw === 'string' && raw.trim()) {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) arr = parsed;
      } catch {
        arr = [];
      }
    }
    const seen = new Set<SupporterCosmeticId>();
    for (const item of arr) {
      if (typeof item === 'string' && SUPPORTER_COSMETIC_SET.has(item)) {
        seen.add(item as SupporterCosmeticId);
      }
    }
    return [...seen];
  }

  private rowToCafeSnapshot(row: Record<string, SqlStorageValue>): CafePublicSnapshot {
    const tierRaw = Math.max(1, Math.min(4, Math.floor(Number(row.tier)))) as 1 | 2 | 3 | 4;
    const branchRaw = String(row.active_branch_id);
    const activeBranchId: CafeDistrictId = CAFE_DISTRICT_SET.has(branchRaw)
      ? (branchRaw as CafeDistrictId)
      : 'kampus';
    const isSupporter = Number(row.is_supporter) === 1;
    return {
      cafeCode: String(row.cafe_code),
      cafeName: String(row.cafe_name),
      ownerNickname: String(row.owner_nickname),
      day: Number(row.day),
      tier: tierRaw,
      activeBranchId,
      branchCount: Number(row.branch_count),
      assetCount: Number(row.asset_count),
      unlockedGamesCount: Number(row.unlocked_games_count),
      netWorth: Number(row.net_worth),
      cash: Number(row.cash),
      rating: Number(row.rating),
      duelsWon: Number(row.duels_won),
      isSupporter,
      enabledCosmetics: isSupporter ? this.parseCosmetics(row.enabled_cosmetics) : [],
      updatedAt: Number(row.updated_at),
    };
  }

  private getSupporterEntitlement(
    playerId?: string,
    cafeCode?: string,
  ): { isSupporter: boolean; donorName?: string; unlockedCosmetics: SupporterCosmeticId[] } {
    const clauses: string[] = [];
    const params: string[] = [];
    if (playerId) {
      clauses.push(`player_id = ?`);
      params.push(playerId);
    }
    if (cafeCode) {
      clauses.push(`cafe_code = ?`);
      params.push(cafeCode);
    }
    if (clauses.length === 0) {
      return { isSupporter: false, unlockedCosmetics: [] };
    }
    const rows = this.ctx.storage.sql
      .exec(
        `SELECT donor_name, unlocked_cosmetics FROM supporter_entitlements WHERE ${clauses.join(' OR ')} ORDER BY updated_at DESC LIMIT 1`,
        ...params,
      )
      .toArray();
    if (rows.length === 0) {
      return { isSupporter: false, unlockedCosmetics: [] };
    }
    const unlocked = this.parseCosmetics(rows[0].unlocked_cosmetics);
    return {
      isSupporter: true,
      donorName: String(rows[0].donor_name),
      unlockedCosmetics: unlocked.length > 0 ? unlocked : [...ALL_SUPPORTER_COSMETICS],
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

    if (req.method === 'POST' && url.pathname === '/cafe/sync') {
      const body = (await req.json()) as {
        cafeCode: string;
        ownerId: string;
        ownerNickname: string;
        cafeName: string;
        day: number;
        tier: number;
        activeBranchId: CafeDistrictId;
        branchCount: number;
        assetCount: number;
        unlockedGamesCount: number;
        netWorth: number;
        cash: number;
        rating: number;
        duelsWon: number;
        enabledCosmetics?: string[];
      };
      const cafeCode = String(body.cafeCode ?? '').trim().toUpperCase();
      if (!/^JM-[A-Z0-9]{5}$/.test(cafeCode)) {
        return Response.json({ error: 'INVALID_CAFE_CODE' }, { status: 400 });
      }
      const existingOwner = this.ctx.storage.sql
        .exec(`SELECT owner_id FROM cafe_profiles WHERE cafe_code = ?`, cafeCode)
        .toArray();
      if (existingOwner.length > 0 && String(existingOwner[0].owner_id) !== body.ownerId) {
        return Response.json({ error: 'CAFE_CODE_TAKEN' }, { status: 409 });
      }

      const entitlement = this.getSupporterEntitlement(body.ownerId, cafeCode);
      const isSupporter = entitlement.isSupporter ? 1 : 0;
      const enabledCosmetics = entitlement.isSupporter ? this.parseCosmetics(body.enabledCosmetics) : [];
      const activeBranchId: CafeDistrictId = CAFE_DISTRICT_SET.has(body.activeBranchId)
        ? body.activeBranchId
        : 'kampus';
      const cafeName = censorProfanity(String(body.cafeName ?? '').trim()).slice(0, 40) || 'Warkop Arena';
      const ownerNickname = sanitizeNickname(String(body.ownerNickname ?? 'Juragan'), 'Juragan');
      const day = Math.max(1, Math.min(9999, Math.floor(Number(body.day) || 1)));
      const tier = Math.max(1, Math.min(4, Math.floor(Number(body.tier) || 1)));
      const branchCount = Math.max(1, Math.min(4, Math.floor(Number(body.branchCount) || 1)));
      const assetCount = Math.max(0, Math.min(6, Math.floor(Number(body.assetCount) || 0)));
      const unlockedGamesCount = Math.max(0, Math.min(18, Math.floor(Number(body.unlockedGamesCount) || 0)));
      const netWorth = Math.max(0, Math.min(100_000_000_000, Math.floor(Number(body.netWorth) || 0)));
      const cash = Math.max(-100_000_000, Math.min(100_000_000_000, Math.floor(Number(body.cash) || 0)));
      const rating = Math.max(1, Math.min(5, Math.round((Number(body.rating) || 4) * 100) / 100));
      const duelsWon = Math.max(0, Math.min(1_000_000, Math.floor(Number(body.duelsWon) || 0)));

      this.ctx.storage.sql.exec(
        `INSERT INTO cafe_profiles (
           cafe_code, owner_id, owner_nickname, cafe_name, day, tier, active_branch_id,
           branch_count, asset_count, unlocked_games_count, net_worth, cash, rating,
           duels_won, is_supporter, enabled_cosmetics, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(cafe_code) DO UPDATE SET
           owner_id = excluded.owner_id,
           owner_nickname = excluded.owner_nickname,
           cafe_name = excluded.cafe_name,
           day = excluded.day,
           tier = excluded.tier,
           active_branch_id = excluded.active_branch_id,
           branch_count = excluded.branch_count,
           asset_count = excluded.asset_count,
           unlocked_games_count = excluded.unlocked_games_count,
           net_worth = excluded.net_worth,
           cash = excluded.cash,
           rating = excluded.rating,
           duels_won = excluded.duels_won,
           is_supporter = excluded.is_supporter,
           enabled_cosmetics = excluded.enabled_cosmetics,
           updated_at = excluded.updated_at`,
        cafeCode,
        body.ownerId,
        ownerNickname,
        cafeName,
        day,
        tier,
        activeBranchId,
        branchCount,
        assetCount,
        unlockedGamesCount,
        netWorth,
        cash,
        rating,
        duelsWon,
        isSupporter,
        JSON.stringify(enabledCosmetics),
        nowMs,
      );

      if (entitlement.isSupporter) {
        this.ctx.storage.sql.exec(
          `UPDATE supporter_entitlements SET cafe_code = COALESCE(cafe_code, ?) WHERE player_id = ?`,
          cafeCode,
          body.ownerId,
        );
      }

      const savedRows = this.ctx.storage.sql
        .exec(`SELECT * FROM cafe_profiles WHERE cafe_code = ?`, cafeCode)
        .toArray();
      return Response.json({
        ok: true,
        cafe: this.rowToCafeSnapshot(savedRows[0]),
        supporter: entitlement,
      });
    }

    if (req.method === 'GET' && url.pathname === '/cafe/leaderboard') {
      const rows = this.ctx.storage.sql
        .exec(
          `SELECT * FROM cafe_profiles ORDER BY net_worth DESC, rating DESC, day DESC LIMIT 30`,
        )
        .toArray();
      return Response.json({ cafes: rows.map((r) => this.rowToCafeSnapshot(r)) });
    }

    if (req.method === 'GET' && url.pathname === '/cafe/wall-of-fame') {
      const rows = this.ctx.storage.sql
        .exec(
          `SELECT id, donator_name, amount_raw, message, created_at
           FROM saweria_donations
           ORDER BY created_at DESC
           LIMIT 30`,
        )
        .toArray();
      const donations = rows.map((r) => ({
        id: String(r.id),
        donatorName: String(r.donator_name),
        amountRaw: Number(r.amount_raw),
        message: String(r.message),
        createdAt: Number(r.created_at),
      }));
      return Response.json({ donations });
    }

    if (req.method === 'GET' && CAFE_CODE_PATH_REGEX.test(url.pathname)) {
      const cafeCode = CAFE_CODE_PATH_REGEX.exec(url.pathname)![1];
      const cafeRows = this.ctx.storage.sql
        .exec(`SELECT * FROM cafe_profiles WHERE cafe_code = ?`, cafeCode)
        .toArray();
      if (cafeRows.length === 0) {
        return Response.json({ error: 'CAFE_NOT_FOUND' }, { status: 404 });
      }
      const snapshot = this.rowToCafeSnapshot(cafeRows[0]);
      const visitRows = this.ctx.storage.sql
        .exec(
          `SELECT id, visitor_name, stars, text, tip, created_at
           FROM cafe_visits
           WHERE cafe_code = ?
           ORDER BY created_at DESC
           LIMIT 12`,
          cafeCode,
        )
        .toArray();
      const reviews: CafeReview[] = visitRows.map((v) => ({
        id: `visit-${Number(v.id)}`,
        author: String(v.visitor_name),
        stars: Number(v.stars),
        text: String(v.text),
        day: snapshot.day,
        source: 'friend',
        tip: Number(v.tip),
      }));
      return Response.json({ cafe: { ...snapshot, reviews } });
    }

    if (req.method === 'POST' && CAFE_VISIT_PATH_REGEX.test(url.pathname)) {
      const cafeCode = CAFE_VISIT_PATH_REGEX.exec(url.pathname)![1];
      const cafeRows = this.ctx.storage.sql
        .exec(`SELECT owner_id, day FROM cafe_profiles WHERE cafe_code = ?`, cafeCode)
        .toArray();
      if (cafeRows.length === 0) {
        return Response.json({ error: 'CAFE_NOT_FOUND' }, { status: 404 });
      }
      const body = (await req.json()) as {
        visitorId: string;
        visitorName: string;
        stars?: number;
        text?: string;
        tip?: number;
      };
      if (String(cafeRows[0].owner_id) === body.visitorId) {
        return Response.json({ error: 'SELF_VISIT' }, { status: 400 });
      }

      const visitDay = new Date(nowMs).toISOString().slice(0, 10);
      const existingVisit = this.ctx.storage.sql
        .exec(
          `SELECT id FROM cafe_visits WHERE cafe_code = ? AND visitor_id = ? AND visit_day = ?`,
          cafeCode,
          body.visitorId,
          visitDay,
        )
        .toArray();
      if (existingVisit.length > 0) {
        return Response.json({ error: 'ALREADY_VISITED_TODAY' }, { status: 409 });
      }

      const visitorName = sanitizeNickname(String(body.visitorName ?? 'Tamu'), 'Tamu');
      const stars = Math.max(1, Math.min(5, Math.round(Number(body.stars) || 5)));
      const tip = Math.max(0, Math.min(JURAGAN_FRIEND_TIP_AMOUNT, Math.floor(Number(body.tip ?? 0) || 0)));
      const cleanedText = censorProfanity(
        String(body.text ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim(),
      ).slice(0, 160);
      const text = cleanedText || 'Mantap kafenya!';

      try {
        this.ctx.storage.sql.exec(
          `INSERT INTO cafe_visits (cafe_code, visitor_id, visitor_name, stars, text, tip, visit_day, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          cafeCode,
          body.visitorId,
          visitorName,
          stars,
          text,
          tip,
          visitDay,
          nowMs,
        );
      } catch {
        return Response.json({ error: 'ALREADY_VISITED_TODAY' }, { status: 409 });
      }

      const inserted = this.ctx.storage.sql
        .exec(
          `SELECT id FROM cafe_visits WHERE cafe_code = ? AND visitor_id = ? AND visit_day = ?`,
          cafeCode,
          body.visitorId,
          visitDay,
        )
        .toArray();
      const review: CafeReview = {
        id: `visit-${inserted.length > 0 ? Number(inserted[0].id) : nowMs}`,
        author: visitorName,
        stars,
        text,
        day: Number(cafeRows[0].day),
        source: 'friend',
        tip,
      };
      return Response.json({ ok: true, review });
    }

    if (req.method === 'GET' && url.pathname === '/supporter/status') {
      const playerId = url.searchParams.get('playerId')?.trim() || undefined;
      const rawCafeCode = url.searchParams.get('cafeCode')?.trim().toUpperCase() || '';
      const cafeCode = /^JM-[A-Z0-9]{5}$/.test(rawCafeCode) ? rawCafeCode : undefined;
      let resolvedCafeCode = cafeCode;
      if (!resolvedCafeCode && playerId) {
        const owned = this.ctx.storage.sql
          .exec(
            `SELECT cafe_code FROM cafe_profiles WHERE owner_id = ? ORDER BY updated_at DESC LIMIT 1`,
            playerId,
          )
          .toArray();
        if (owned.length > 0) {
          resolvedCafeCode = String(owned[0].cafe_code);
        }
      }
      const status = this.getSupporterEntitlement(playerId, resolvedCafeCode);
      return Response.json(status);
    }

    if (req.method === 'POST' && url.pathname === '/supporter/grant') {
      const body = (await req.json()) as {
        playerId?: string;
        cafeCode?: string;
        donorName: string;
        source: string;
        amountRaw?: number;
        donationId?: string;
        donatorEmail?: string | null;
        message?: string;
      };
      const rawCafeCode = body.cafeCode ? String(body.cafeCode).trim().toUpperCase() : '';
      const cafeCode = /^JM-[A-Z0-9]{5}$/.test(rawCafeCode) ? rawCafeCode : undefined;
      const donorName =
        censorProfanity(String(body.donorName ?? 'Supporter').replace(/[\u0000-\u001f\u007f]/g, '').trim()).slice(
          0,
          40,
        ) || 'Supporter';
      const source = String(body.source ?? 'saweria').slice(0, 32);
      const amountRaw = Math.max(0, Math.min(1_000_000_000, Math.floor(Number(body.amountRaw) || 0)));

      let shouldAddAmount = true;
      if (body.donationId) {
        const donationId = String(body.donationId).slice(0, 128);
        const existingDonation = this.ctx.storage.sql
          .exec(`SELECT id FROM saweria_donations WHERE id = ?`, donationId)
          .toArray();
        if (existingDonation.length > 0) {
          shouldAddAmount = false;
        } else {
          const message = censorProfanity(
            String(body.message ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim(),
          ).slice(0, 240);
          this.ctx.storage.sql.exec(
            `INSERT OR IGNORE INTO saweria_donations (id, donator_name, donator_email, amount_raw, message, cafe_code, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            donationId,
            donorName,
            body.donatorEmail ? String(body.donatorEmail).slice(0, 160) : null,
            amountRaw,
            message,
            cafeCode ?? null,
            nowMs,
          );
        }
      }

      let targetPlayerId = body.playerId?.trim() || undefined;
      let resolvedCafeCode = cafeCode;

      if (!targetPlayerId && resolvedCafeCode) {
        const ownerRows = this.ctx.storage.sql
          .exec(`SELECT owner_id FROM cafe_profiles WHERE cafe_code = ?`, resolvedCafeCode)
          .toArray();
        if (ownerRows.length > 0) {
          targetPlayerId = String(ownerRows[0].owner_id);
        } else {
          targetPlayerId = `cafe:${resolvedCafeCode}`;
        }
      } else if (targetPlayerId && !resolvedCafeCode) {
        const cafeRows = this.ctx.storage.sql
          .exec(
            `SELECT cafe_code FROM cafe_profiles WHERE owner_id = ? ORDER BY updated_at DESC LIMIT 1`,
            targetPlayerId,
          )
          .toArray();
        if (cafeRows.length > 0) {
          resolvedCafeCode = String(cafeRows[0].cafe_code);
        }
      }

      if (targetPlayerId) {
        const amountDelta = shouldAddAmount ? amountRaw : 0;
        this.ctx.storage.sql.exec(
          `INSERT INTO supporter_entitlements (player_id, cafe_code, donor_name, source, total_amount, unlocked_cosmetics, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(player_id) DO UPDATE SET
             cafe_code = COALESCE(excluded.cafe_code, supporter_entitlements.cafe_code),
             donor_name = excluded.donor_name,
             source = excluded.source,
             total_amount = supporter_entitlements.total_amount + excluded.total_amount,
             unlocked_cosmetics = excluded.unlocked_cosmetics,
             updated_at = excluded.updated_at`,
          targetPlayerId,
          resolvedCafeCode ?? null,
          donorName,
          source,
          amountDelta,
          ALL_SUPPORTER_COSMETICS_JSON,
          nowMs,
        );

        const updateClauses: string[] = [];
        const updateParams: (string | number)[] = [nowMs];
        if (!targetPlayerId.startsWith('cafe:')) {
          updateClauses.push(`owner_id = ?`);
          updateParams.push(targetPlayerId);
        }
        if (resolvedCafeCode) {
          updateClauses.push(`cafe_code = ?`);
          updateParams.push(resolvedCafeCode);
        }
        if (updateClauses.length > 0) {
          this.ctx.storage.sql.exec(
            `UPDATE cafe_profiles SET is_supporter = 1, updated_at = ? WHERE ${updateClauses.join(' OR ')}`,
            ...updateParams,
          );
        }
      }

      return Response.json({
        ok: true,
        isSupporter: Boolean(targetPlayerId),
        donorName,
        unlockedCosmetics: targetPlayerId ? [...ALL_SUPPORTER_COSMETICS] : [],
      });
    }

    return Response.json({ error: 'NOT_FOUND' }, { status: 404 });
  }
}
