const TITLE_KEY = 'arenaverse_title_v1';
const STREAK_KEY = 'arenaverse_streak_v1';
const TOURNEY_WINS_KEY = 'arenaverse_tourney_wins_v1';

export interface DailyStreakState {
  days: number;
  lastDateKey: string | null;
}

/**
 * Formats a Date into `YYYY-MM-DD` using the browser's local timezone.
 */
export function getTodayDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getPreviousDateKey(dateKey: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const prev = new Date(year, month - 1, day - 1);
  return getTodayDateKey(prev);
}

export function getEquippedTitle(): string {
  if (typeof window === 'undefined') return '';
  try {
    return (window.localStorage.getItem(TITLE_KEY) ?? '').trim();
  } catch {
    return '';
  }
}

export function setEquippedTitle(title: string): void {
  if (typeof window === 'undefined') return;
  try {
    const clean = title.trim().slice(0, 40);
    if (!clean) {
      window.localStorage.removeItem(TITLE_KEY);
    } else {
      window.localStorage.setItem(TITLE_KEY, clean);
    }
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function getDailyStreak(): DailyStreakState {
  if (typeof window === 'undefined') return { days: 0, lastDateKey: null };
  try {
    const raw = window.localStorage.getItem(STREAK_KEY);
    if (!raw) return { days: 0, lastDateKey: null };
    const parsed = JSON.parse(raw) as Partial<DailyStreakState>;
    const days = typeof parsed.days === 'number' && Number.isFinite(parsed.days) && parsed.days > 0
      ? Math.floor(parsed.days)
      : 0;
    const lastDateKey = typeof parsed.lastDateKey === 'string' && parsed.lastDateKey.length === 10
      ? parsed.lastDateKey
      : null;
    return { days, lastDateKey };
  } catch {
    return { days: 0, lastDateKey: null };
  }
}

export function recordDailyActivity(dateKey?: string): { days: number; lastDateKey: string } {
  const targetKey = dateKey ?? getTodayDateKey();
  if (typeof window === 'undefined') {
    return { days: 1, lastDateKey: targetKey };
  }
  const current = getDailyStreak();
  let nextDays = 1;
  if (current.lastDateKey === targetKey) {
    nextDays = Math.max(1, current.days);
  } else if (current.lastDateKey && current.lastDateKey === getPreviousDateKey(targetKey)) {
    nextDays = current.days + 1;
  } else {
    nextDays = 1;
  }
  const next = { days: nextDays, lastDateKey: targetKey };
  try {
    window.localStorage.setItem(STREAK_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
  return next;
}

export function getTournamentWins(): number {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = window.localStorage.getItem(TOURNEY_WINS_KEY);
    const num = Number(raw);
    return Number.isFinite(num) && num > 0 ? Math.floor(num) : 0;
  } catch {
    return 0;
  }
}

export function incrementTournamentWins(): number {
  const next = getTournamentWins() + 1;
  if (typeof window === 'undefined') return next;
  try {
    window.localStorage.setItem(TOURNEY_WINS_KEY, String(next));
  } catch {
    // Ignore storage errors
  }
  return next;
}
