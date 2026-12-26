import type { SupabaseClient } from '@supabase/supabase-js';
import {
  JURAGAN_FRIEND_TIP_AMOUNT,
  type CafeEmpireState,
  type CafePublicSnapshot,
  type CafeReview,
  type SupporterEntitlement,
} from '@arenaverse/config';
import { getRealtimeHttpUrl } from '@/lib/realtime-client';
import { migrateEmpireState } from './engine';

export const JURAGAN_STORAGE_KEY = 'arenaverse_juragan_meja_v1';

export interface QuickCafeSummary {
  exists: boolean;
  day: number;
  branchCount: number;
  cash: number;
  cafeName: string;
  unlockedGameIds: string[];
}

export interface WallOfFameEntry {
  donorName: string;
  cafeCode?: string;
  cafeName?: string;
  tier?: 1 | 2 | 3 | 4;
  message?: string;
  createdAt?: number | string;
}

export interface VisitCafeResponse {
  ok: boolean;
  review?: CafeReview;
  tip?: number;
  error?: string;
}

export interface SupporterStatusResponse {
  ok: boolean;
  entitlement?: Partial<SupporterEntitlement>;
  error?: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isValidEmpireState(value: unknown): value is CafeEmpireState {
  if (!isRecord(value)) return false;
  return (
    value.version === 1 &&
    typeof value.cafeCode === 'string' &&
    typeof value.cafeName === 'string' &&
    typeof value.day === 'number' &&
    (value.phase === 'open' || value.phase === 'night') &&
    typeof value.cash === 'number' &&
    Array.isArray(value.branches) &&
    value.branches.length > 0 &&
    Array.isArray(value.unlockedGameIds) &&
    Array.isArray(value.unlockedMenuIds)
  );
}

export function loadLocalEmpire(): CafeEmpireState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(JURAGAN_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isValidEmpireState(parsed) ? migrateEmpireState(parsed) : null;
  } catch {
    return null;
  }
}

export function saveLocalEmpire(state: CafeEmpireState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(JURAGAN_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota or privacy mode errors.
  }
}

export function resetLocalEmpire(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(JURAGAN_STORAGE_KEY);
  } catch {
    // Ignore storage errors.
  }
}

export function getQuickCafeSummary(): QuickCafeSummary {
  const empire = loadLocalEmpire();
  if (!empire) {
    return {
      exists: false,
      day: 0,
      branchCount: 0,
      cash: 0,
      cafeName: '',
      unlockedGameIds: [],
    };
  }
  return {
    exists: true,
    day: empire.day,
    branchCount: empire.branches.length,
    cash: empire.cash,
    cafeName: empire.cafeName,
    unlockedGameIds: [...empire.unlockedGameIds],
  };
}

function authHeaders(token?: string): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

export async function syncCafeToEdge(
  token: string,
  snapshot: CafePublicSnapshot,
): Promise<{ ok: boolean; snapshot?: CafePublicSnapshot; error?: string }> {
  try {
    const res = await fetch(`${getRealtimeHttpUrl()}/api/cafe/sync`, {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify(snapshot),
    });
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      snapshot?: CafePublicSnapshot;
      cafe?: CafePublicSnapshot;
      error?: string;
    };
    if (!res.ok) {
      return { ok: false, error: data.error ?? `HTTP ${res.status}` };
    }
    return {
      ok: data.ok ?? true,
      snapshot: data.snapshot ?? data.cafe ?? snapshot,
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
  }
}

export async function fetchCafeLeaderboard(): Promise<CafePublicSnapshot[]> {
  try {
    const res = await fetch(`${getRealtimeHttpUrl()}/api/cafe/leaderboard`, {
      cache: 'no-store',
    });
    if (!res.ok) return [];
    const data = (await res.json()) as
      | CafePublicSnapshot[]
      | { entries?: CafePublicSnapshot[]; cafes?: CafePublicSnapshot[]; leaderboard?: CafePublicSnapshot[] };
    if (Array.isArray(data)) return data;
    return data.entries ?? data.cafes ?? data.leaderboard ?? [];
  } catch {
    return [];
  }
}

export async function fetchFriendCafe(code: string): Promise<CafePublicSnapshot | null> {
  const cleanCode = code.trim().toUpperCase();
  if (!cleanCode) return null;
  try {
    const res = await fetch(
      `${getRealtimeHttpUrl()}/api/cafe/${encodeURIComponent(cleanCode)}`,
      { cache: 'no-store' },
    );
    if (!res.ok) return null;
    const data = (await res.json()) as
      | CafePublicSnapshot
      | { cafe?: CafePublicSnapshot; snapshot?: CafePublicSnapshot };
    if (isRecord(data) && 'cafe' in data && data.cafe) return data.cafe;
    if (isRecord(data) && 'snapshot' in data && data.snapshot) return data.snapshot;
    return data as CafePublicSnapshot;
  } catch {
    return null;
  }
}

export async function visitFriendCafe(
  token: string,
  code: string,
  stars: number,
  text: string,
  tip: number = JURAGAN_FRIEND_TIP_AMOUNT,
): Promise<VisitCafeResponse> {
  const cleanCode = code.trim().toUpperCase();
  if (!cleanCode) return { ok: false, error: 'Kode kafe tidak valid.' };
  try {
    const res = await fetch(
      `${getRealtimeHttpUrl()}/api/cafe/${encodeURIComponent(cleanCode)}/visit`,
      {
        method: 'POST',
        headers: authHeaders(token),
        body: JSON.stringify({
          stars: Math.max(1, Math.min(5, Math.round(stars))),
          text: text.trim().slice(0, 180),
          tip: Math.max(0, Math.round(tip)),
        }),
      },
    );
    const data = (await res.json().catch(() => ({}))) as VisitCafeResponse;
    if (!res.ok) {
      return { ok: false, error: data.error ?? `HTTP ${res.status}` };
    }
    return {
      ok: data.ok ?? true,
      review: data.review,
      tip: data.tip ?? tip,
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
  }
}

export async function fetchWallOfFame(): Promise<WallOfFameEntry[]> {
  try {
    const res = await fetch(`${getRealtimeHttpUrl()}/api/cafe/wall-of-fame`, {
      cache: 'no-store',
    });
    if (!res.ok) return [];
    const data = (await res.json()) as
      | WallOfFameEntry[]
      | { entries?: WallOfFameEntry[]; supporters?: WallOfFameEntry[] };
    if (Array.isArray(data)) return data;
    return data.entries ?? data.supporters ?? [];
  } catch {
    return [];
  }
}

export async function fetchSupporterStatus(
  token: string,
  cafeCode?: string,
): Promise<SupporterStatusResponse> {
  try {
    const qs = cafeCode ? `?cafeCode=${encodeURIComponent(cafeCode.trim().toUpperCase())}` : '';
    const res = await fetch(`${getRealtimeHttpUrl()}/api/supporter/status${qs}`, {
      headers: authHeaders(token),
      cache: 'no-store',
    });
    const data = (await res.json().catch(() => ({}))) as SupporterStatusResponse &
      Partial<SupporterEntitlement>;
    if (!res.ok) {
      return { ok: false, error: data.error ?? `HTTP ${res.status}` };
    }
    return {
      ok: data.ok ?? true,
      entitlement: data.entitlement ?? {
        isSupporter: data.isSupporter,
        donorName: data.donorName,
        unlockedCosmetics: data.unlockedCosmetics,
        enabledCosmetics: data.enabledCosmetics,
        lastSyncedAt: data.lastSyncedAt,
      },
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
  }
}

export async function redeemSupporterCode(
  token: string,
  code: string,
  cafeCode?: string,
): Promise<SupporterStatusResponse> {
  const cleanCode = code.trim();
  if (!cleanCode) {
    return { ok: false, error: 'Kode supporter wajib diisi.' };
  }
  try {
    const res = await fetch(`${getRealtimeHttpUrl()}/api/supporter/redeem`, {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({
        code: cleanCode,
        cafeCode: cafeCode?.trim().toUpperCase() || undefined,
      }),
    });
    const data = (await res.json().catch(() => ({}))) as SupporterStatusResponse &
      Partial<SupporterEntitlement>;
    if (!res.ok) {
      return { ok: false, error: data.error ?? `HTTP ${res.status}` };
    }
    return {
      ok: data.ok ?? true,
      entitlement: data.entitlement ?? {
        isSupporter: data.isSupporter,
        donorName: data.donorName,
        unlockedCosmetics: data.unlockedCosmetics,
        enabledCosmetics: data.enabledCosmetics,
        lastSyncedAt: data.lastSyncedAt,
      },
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
  }
}

const SUPABASE_CAFE_TABLE = 'juragan_meja_saves';

export async function syncCafeToSupabase(
  supabase: SupabaseClient | null | undefined,
  userId: string | null | undefined,
  state: CafeEmpireState,
): Promise<{ ok: boolean; updatedAt: string } | null> {
  if (!supabase || !userId) return null;
  const updatedAt = new Date().toISOString();
  try {
    const { error } = await supabase.from(SUPABASE_CAFE_TABLE).upsert(
      {
        user_id: userId,
        cafe_code: state.cafeCode,
        cafe_name: state.cafeName,
        day: state.day,
        cash: state.cash,
        reputation: state.reputation,
        state_json: state,
        updated_at: updatedAt,
      },
      { onConflict: 'user_id' },
    );
    if (error) return null;
    return { ok: true, updatedAt };
  } catch {
    return null;
  }
}

export async function loadCafeFromSupabase(
  supabase: SupabaseClient | null | undefined,
  userId: string | null | undefined,
): Promise<CafeEmpireState | null> {
  if (!supabase || !userId) return null;
  try {
    const { data, error } = await supabase
      .from(SUPABASE_CAFE_TABLE)
      .select('state_json')
      .eq('user_id', userId)
      .maybeSingle();
    if (error || !data || !isRecord(data)) return null;
    return isValidEmpireState(data.state_json) ? migrateEmpireState(data.state_json) : null;
  } catch {
    return null;
  }
}
