export interface LocalMatchRecord {
  id: string;
  gameId: string;
  mode: 'solo' | 'party' | 'public' | 'ranked';
  rank: number;
  totalPlayers: number;
  score: number;
  won: boolean;
  mmrDelta?: number;
  playedAt: string;
}

export interface MatchStatsSummary {
  totalMatches: number;
  wins: number;
  winRatePct: number;
  favoriteGameId: string | null;
}

const HISTORY_KEY = 'arenaverse_match_history_v1';
const MAX_HISTORY = 60;

export function getLocalMatchHistory(): LocalMatchRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as LocalMatchRecord[]) : [];
  } catch {
    return [];
  }
}

export function recordLocalMatch(entry: LocalMatchRecord): void {
  if (typeof window === 'undefined') return;
  try {
    const existing = getLocalMatchHistory();
    if (existing.some((r) => r.id === entry.id)) return;
    const next = [entry, ...existing].slice(0, MAX_HISTORY);
    window.localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota issues
  }
}

export function computeStats(records: LocalMatchRecord[]): MatchStatsSummary {
  if (records.length === 0) {
    return { totalMatches: 0, wins: 0, winRatePct: 0, favoriteGameId: null };
  }
  const wins = records.filter((r) => r.won).length;
  const counts = new Map<string, number>();
  for (const r of records) {
    counts.set(r.gameId, (counts.get(r.gameId) ?? 0) + 1);
  }
  let favoriteGameId: string | null = null;
  let best = 0;
  for (const [gid, count] of counts.entries()) {
    if (count > best) {
      best = count;
      favoriteGameId = gid;
    }
  }
  return {
    totalMatches: records.length,
    wins,
    winRatePct: Math.round((wins / records.length) * 100),
    favoriteGameId,
  };
}
