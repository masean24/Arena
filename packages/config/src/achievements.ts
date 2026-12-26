import type { SupportedLocale } from './brand';
import { GAMES_CATALOG } from './games-catalog';

export interface MatchRecordLike {
  gameId: string;
  won: boolean;
  score: number;
  playedAt: string;
  mode?: string;
}

export interface AchievementMeta {
  streakDays?: number;
  tournamentWins?: number;
}

export interface AchievementDef {
  id: string;
  icon: string;
  name: Record<SupportedLocale, string>;
  description: Record<SupportedLocale, string>;
  title: Record<SupportedLocale, string>;
  target: number;
}

export interface AchievementStatus {
  id: string;
  unlocked: boolean;
  progress: number;
  target: number;
  achievement: AchievementDef;
}

export const ACHIEVEMENTS: readonly AchievementDef[] = [
  {
    id: 'first-match',
    icon: '🎮',
    name: { id: 'Pemula Arena', en: 'Arena Rookie' },
    description: { id: 'Mainkan 1 pertandingan.', en: 'Play 1 match.' },
    title: { id: 'Pemula Arena', en: 'Arena Rookie' },
    target: 1,
  },
  {
    id: 'first-win',
    icon: '🏆',
    name: { id: 'Juara Perdana', en: 'First Victory' },
    description: { id: 'Menangkan 1 pertandingan.', en: 'Win 1 match.' },
    title: { id: 'Juara Perdana', en: 'First Victory' },
    target: 1,
  },
  {
    id: 'five-wins',
    icon: '⭐',
    name: { id: 'Pejuang Tangguh', en: 'Rising Star' },
    description: { id: 'Menangkan 5 pertandingan.', en: 'Win 5 matches.' },
    title: { id: 'Pejuang Tangguh', en: 'Rising Star' },
    target: 5,
  },
  {
    id: 'capsa-king',
    icon: '🃏',
    name: { id: 'Raja 2♠', en: 'Big Two Boss' },
    description: { id: 'Menang di Capsa Banting.', en: 'Win a match of Capsa Banting.' },
    title: { id: 'Raja 2♠', en: 'Big Two Boss' },
    target: 1,
  },
  {
    id: 'chess-gm',
    icon: '♟️',
    name: { id: 'Grandmaster Blitz', en: 'Blitz Tactician' },
    description: { id: 'Menang di Catur Klasik.', en: 'Win a match of Chess Classic.' },
    title: { id: 'Grandmaster Blitz', en: 'Blitz Tactician' },
    target: 1,
  },
  {
    id: 'golf-ace',
    icon: '⛳',
    name: { id: 'Raja Putting', en: 'Par Master' },
    description: { id: 'Menang di 3D Mini Golf.', en: 'Win a match of 3D Mini Golf.' },
    title: { id: 'Raja Putting', en: 'Par Master' },
    target: 1,
  },
  {
    id: 'undercover-spy',
    icon: '🕵️',
    name: { id: 'Detektif Mr. White', en: 'Spy Hunter' },
    description: { id: 'Menang di Undercover.', en: 'Win a match of Undercover.' },
    title: { id: 'Detektif Mr. White', en: 'Spy Hunter' },
    target: 1,
  },
  {
    id: 'gaple-king',
    icon: '🁣',
    name: { id: 'Raja Gaple', en: 'Domino Legend' },
    description: { id: 'Menang di Domino Gaple.', en: 'Win a match of Domino Gaple.' },
    title: { id: 'Raja Gaple', en: 'Domino Legend' },
    target: 1,
  },
  {
    id: 'congklak-master',
    icon: '🐚',
    name: { id: 'Pawang Congklak', en: 'Dakonan Master' },
    description: { id: 'Menang di Congklak.', en: 'Win a match of Congklak.' },
    title: { id: 'Pawang Congklak', en: 'Dakonan Master' },
    target: 1,
  },
  {
    id: 'karambol-striker',
    icon: '🎯',
    name: { id: 'Striker Karambol', en: 'Carrom Ace' },
    description: { id: 'Menang di Karambol 3D.', en: 'Win a match of Karambol 3D.' },
    title: { id: 'Striker Karambol', en: 'Carrom Ace' },
    target: 1,
  },
  {
    id: 'werewolf-survivor',
    icon: '🐺',
    name: { id: 'Survivor Werewolf', en: 'Village Hero' },
    description: { id: 'Menang di Werewolf Mini.', en: 'Win a match of Werewolf Mini.' },
    title: { id: 'Survivor Werewolf', en: 'Village Hero' },
    target: 1,
  },
  {
    id: 'word-wizard',
    icon: '🔤',
    name: { id: 'Raja Kata', en: 'Word Wizard' },
    description: { id: 'Menang di Sambung Kata.', en: 'Win a match of Word Chain.' },
    title: { id: 'Raja Kata', en: 'Word Wizard' },
    target: 1,
  },
  {
    id: 'codenames-chief',
    icon: '🗝️',
    name: { id: 'Master Agen', en: 'Spy Chief' },
    description: { id: 'Menang di Codenames.', en: 'Win a match of Codenames.' },
    title: { id: 'Master Agen', en: 'Spy Chief' },
    target: 1,
  },
  {
    id: 'explorer-6',
    icon: '🧭',
    name: { id: 'Kolektor 6 Game', en: 'Genre Explorer' },
    description: { id: 'Mainkan 6 game berbeda.', en: 'Play 6 distinct games.' },
    title: { id: 'Kolektor 6 Game', en: 'Genre Explorer' },
    target: 6,
  },
  {
    id: 'streak-3',
    icon: '🔥',
    name: { id: 'Streak 3 Hari', en: '3-Day Streak' },
    description: { id: 'Raih streak harian selama 3 hari.', en: 'Reach a 3-day daily streak.' },
    title: { id: 'Streak 3 Hari', en: '3-Day Streak' },
    target: 3,
  },
  {
    id: 'tourney-champ',
    icon: '👑',
    name: { id: 'Juara Turnamen', en: 'Bracket Champion' },
    description: { id: 'Menangkan 1 turnamen.', en: 'Win 1 tournament.' },
    title: { id: 'Juara Turnamen', en: 'Bracket Champion' },
    target: 1,
  },
];

const WIN_BY_GAME_ACHIEVEMENT: Record<string, string> = {
  'capsa-king': 'capsa-banting',
  'chess-gm': 'chess-classic',
  'golf-ace': 'mini-golf-3d',
  'undercover-spy': 'undercover',
  'gaple-king': 'domino-gaple',
  'congklak-master': 'congklak',
  'karambol-striker': 'karambol-3d',
  'werewolf-survivor': 'werewolf-mini',
  'word-wizard': 'sambung-kata',
  'codenames-chief': 'codenames',
};

export function evaluateAchievements(
  records: MatchRecordLike[],
  meta: AchievementMeta = {},
): AchievementStatus[] {
  const totalMatches = records.length;
  const totalWins = records.filter((r) => r.won).length;
  const distinctGames = new Set(records.map((r) => r.gameId)).size;
  const streakDays = Math.max(0, Math.floor(meta.streakDays ?? 0));
  const tournamentWins = Math.max(0, Math.floor(meta.tournamentWins ?? 0));

  const winsByGame = new Map<string, number>();
  for (const r of records) {
    if (r.won) {
      winsByGame.set(r.gameId, (winsByGame.get(r.gameId) ?? 0) + 1);
    }
  }

  return ACHIEVEMENTS.map((achievement) => {
    let rawProgress = 0;
    if (achievement.id === 'first-match') {
      rawProgress = totalMatches;
    } else if (achievement.id === 'first-win' || achievement.id === 'five-wins') {
      rawProgress = totalWins;
    } else if (achievement.id === 'explorer-6') {
      rawProgress = distinctGames;
    } else if (achievement.id === 'streak-3') {
      rawProgress = streakDays;
    } else if (achievement.id === 'tourney-champ') {
      rawProgress = tournamentWins;
    } else if (achievement.id in WIN_BY_GAME_ACHIEVEMENT) {
      const gameId = WIN_BY_GAME_ACHIEVEMENT[achievement.id];
      rawProgress = winsByGame.get(gameId) ?? 0;
    }
    const progress = Math.min(achievement.target, rawProgress);
    return {
      id: achievement.id,
      unlocked: rawProgress >= achievement.target,
      progress,
      target: achievement.target,
      achievement,
    };
  });
}

export interface DailyChallengeDef {
  id: string;
  dateKey: string;
  kind: 'featured_game' | 'win_any' | 'play_two';
  gameId?: string;
  target: number;
  title: Record<SupportedLocale, string>;
  description: Record<SupportedLocale, string>;
  rewardXp: number;
}

export interface DailyChallengeProgress {
  id: string;
  progress: number;
  target: number;
  completed: boolean;
  challenge: DailyChallengeDef;
}

/** Deterministic FNV-1a 32-bit string hash (safe in Node, Browser, and Workers). */
function hashDateKey(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

function defaultUtcDateKey(): string {
  return new Date().toISOString().slice(0, 10);
}

export function getDailyChallenges(dateKey = defaultUtcDateKey()): DailyChallengeDef[] {
  const playable = GAMES_CATALOG.filter((g) => g.status === 'playable');
  const pool = playable.length > 0 ? playable : GAMES_CATALOG;
  const featured = pool[hashDateKey(`daily-featured:${dateKey}`) % pool.length];

  return [
    {
      id: `daily-play-${dateKey}-${featured.id}`,
      dateKey,
      kind: 'featured_game',
      gameId: featured.id,
      target: 1,
      title: {
        id: `Main ${featured.title.id}`,
        en: `Play ${featured.title.en}`,
      },
      description: {
        id: `Selesaikan 1 match ${featured.title.id} hari ini.`,
        en: `Complete 1 match of ${featured.title.en} today.`,
      },
      rewardXp: 50,
    },
    {
      id: `daily-win-${dateKey}`,
      dateKey,
      kind: 'win_any',
      target: 1,
      title: {
        id: 'Raih 1 Kemenangan',
        en: 'Win 1 Match',
      },
      description: {
        id: 'Menangkan 1 match di mode apa saja (Solo atau Multiplayer).',
        en: 'Win 1 match in any mode (Solo or Multiplayer).',
      },
      rewardXp: 75,
    },
    {
      id: `daily-double-${dateKey}`,
      dateKey,
      kind: 'play_two',
      target: 2,
      title: {
        id: 'Main 2 Match Hari Ini',
        en: 'Play 2 Matches Today',
      },
      description: {
        id: 'Selesaikan total 2 pertandingan hari ini.',
        en: 'Finish 2 matches in total today.',
      },
      rewardXp: 60,
    },
  ];
}

export function evaluateDailyChallengeProgress(
  challenges: DailyChallengeDef[],
  records: MatchRecordLike[],
  dateKey = defaultUtcDateKey(),
): DailyChallengeProgress[] {
  const todayRecords = records.filter((r) => r.playedAt.slice(0, 10) === dateKey);

  return challenges.map((challenge) => {
    let raw = 0;
    if (challenge.kind === 'featured_game' && challenge.gameId) {
      raw = todayRecords.filter((r) => r.gameId === challenge.gameId).length;
    } else if (challenge.kind === 'win_any') {
      raw = todayRecords.filter((r) => r.won).length;
    } else if (challenge.kind === 'play_two') {
      raw = todayRecords.length;
    }
    const progress = Math.min(challenge.target, raw);
    return {
      id: challenge.id,
      progress,
      target: challenge.target,
      completed: raw >= challenge.target,
      challenge,
    };
  });
}
