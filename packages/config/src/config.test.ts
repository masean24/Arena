import { describe, expect, it } from 'vitest';
import { censorProfanity, containsProfanity, sanitizeNickname } from './profanity';
import { getMessages } from './i18n';
import { GAMES_CATALOG, getMaxPlayersForRoom } from './games-catalog';
import { GAME_GUIDES, getGameGuide } from './game-guides';
import {
  ACHIEVEMENTS,
  evaluateAchievements,
  evaluateDailyChallengeProgress,
  getDailyChallenges,
} from './achievements';

function flattenKeys(obj: Record<string, unknown>, prefix = ''): string[] {
  const out: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      out.push(...flattenKeys(v as Record<string, unknown>, key));
    } else {
      out.push(key);
    }
  }
  return out.sort();
}

describe('@arenaverse/config', () => {
  it('censors ID and EN profanity without harming normal words', () => {
    expect(containsProfanity('Halo teman semua, gas main!')).toBe(false);
    expect(censorProfanity('Jangan goblok dong shit')).toBe('Jangan ****** dong ****');
    expect(censorProfanity('Classic class assignment')).toBe('Classic class assignment');
    expect(sanitizeNickname('  a  ')).toBe('Player');
    expect(sanitizeNickname('Budi   Santoso')).toBe('Budi Santoso');
  });

  it('maintains 100% i18n key parity between ID and EN', () => {
    const idKeys = flattenKeys(getMessages('id') as unknown as Record<string, unknown>);
    const enKeys = flattenKeys(getMessages('en') as unknown as Record<string, unknown>);
    expect(enKeys).toEqual(idKeys);
  });

  it('defines catalog capacities accurately for Party vs Public rooms', () => {
    expect(GAMES_CATALOG.length).toBe(18);
    expect(GAMES_CATALOG.filter((g) => g.status === 'playable').length).toBe(18);
    expect(GAMES_CATALOG.filter((g) => g.rankedEnabled).length).toBe(11);
    expect(getMaxPlayersForRoom('ludo-classic', 'private')).toBe(4);
    expect(getMaxPlayersForRoom('connect-four', 'private')).toBe(2);
    expect(getMaxPlayersForRoom('chess-classic', 'private')).toBe(2);
    expect(getMaxPlayersForRoom('air-hockey-3d', 'private')).toBe(2);
    expect(getMaxPlayersForRoom('congklak', 'private')).toBe(2);
    expect(getMaxPlayersForRoom('domino-gaple', 'private')).toBe(4);
    expect(getMaxPlayersForRoom('karambol-3d', 'private')).toBe(4);
    expect(getMaxPlayersForRoom('capsa-banting', 'private')).toBe(4);
    expect(getMaxPlayersForRoom('werewolf-mini', 'private')).toBe(10);
    expect(getMaxPlayersForRoom('codenames', 'private')).toBe(8);
    expect(getMaxPlayersForRoom('sambung-kata', 'private')).toBe(8);
    expect(getMaxPlayersForRoom('knockout-arena-3d', 'private')).toBe(8);
    expect(getMaxPlayersForRoom('knockout-arena-3d', 'public')).toBe(12);
  });

  it('provides bilingual guides for all 18 games', () => {
    const expectedIds = [
      'warmup-blitz',
      'color-clash',
      'ludo-classic',
      'draw-guess',
      'mini-golf-3d',
      'knockout-arena-3d',
      'undercover',
      'connect-four',
      'trivia-arena',
      'capsa-banting',
      'chess-classic',
      'air-hockey-3d',
      'domino-gaple',
      'werewolf-mini',
      'sambung-kata',
      'codenames',
      'congklak',
      'karambol-3d',
    ];
    expect(Object.keys(GAME_GUIDES).sort()).toEqual([...expectedIds].sort());
    for (const id of expectedIds) {
      const guide = getGameGuide(id);
      expect(guide).toBeDefined();
      expect(guide!.objective.id.length).toBeGreaterThan(0);
      expect(guide!.objective.en.length).toBeGreaterThan(0);
      expect(guide!.controlsDesktop.id.length).toBeGreaterThan(0);
      expect(guide!.controlsDesktop.en.length).toBeGreaterThan(0);
      expect(guide!.controlsMobile.id.length).toBeGreaterThan(0);
      expect(guide!.controlsMobile.en.length).toBeGreaterThan(0);
      expect(guide!.rules.id.length).toBeGreaterThanOrEqual(3);
      expect(guide!.rules.en.length).toBeGreaterThanOrEqual(3);
      expect(guide!.tip.id.length).toBeGreaterThan(0);
      expect(guide!.tip.en.length).toBeGreaterThan(0);
    }
    expect(getGameGuide('nonexistent-game')).toBeUndefined();
  });

  it('evaluates all 16 bilingual achievements accurately', () => {
    expect(ACHIEVEMENTS.length).toBe(16);
    for (const a of ACHIEVEMENTS) {
      expect(a.name.id.length).toBeGreaterThan(0);
      expect(a.name.en.length).toBeGreaterThan(0);
      expect(a.title.id.length).toBeGreaterThan(0);
      expect(a.title.en.length).toBeGreaterThan(0);
    }

    const records = [
      { gameId: 'capsa-banting', won: true, score: 100, playedAt: '2026-12-26T05:00:00Z' },
      { gameId: 'chess-classic', won: true, score: 1, playedAt: '2026-12-26T05:10:00Z' },
      { gameId: 'mini-golf-3d', won: false, score: 18, playedAt: '2026-12-26T05:20:00Z' },
      { gameId: 'undercover', won: true, score: 50, playedAt: '2026-12-26T05:30:00Z' },
      { gameId: 'domino-gaple', won: true, score: 40, playedAt: '2026-12-26T05:40:00Z' },
      { gameId: 'congklak', won: true, score: 45, playedAt: '2026-12-26T05:50:00Z' },
    ];
    const results = evaluateAchievements(records, { streakDays: 3, tournamentWins: 1 });
    const byId = Object.fromEntries(results.map((r) => [r.id, r]));

    expect(byId['first-match'].unlocked).toBe(true);
    expect(byId['first-win'].unlocked).toBe(true);
    expect(byId['five-wins'].unlocked).toBe(true);
    expect(byId['capsa-king'].unlocked).toBe(true);
    expect(byId['chess-gm'].unlocked).toBe(true);
    expect(byId['golf-ace'].unlocked).toBe(false);
    expect(byId['undercover-spy'].unlocked).toBe(true);
    expect(byId['gaple-king'].unlocked).toBe(true);
    expect(byId['congklak-master'].unlocked).toBe(true);
    expect(byId['karambol-striker'].unlocked).toBe(false);
    expect(byId['explorer-6'].unlocked).toBe(true);
    expect(byId['streak-3'].unlocked).toBe(true);
    expect(byId['tourney-champ'].unlocked).toBe(true);
  });

  it('generates deterministic daily challenges and evaluates progress', () => {
    const dayA1 = getDailyChallenges('2026-12-26');
    const dayA2 = getDailyChallenges('2026-12-26');
    expect(dayA1).toEqual(dayA2);
    expect(dayA1.length).toBe(3);

    const featuredGameId = dayA1[0].gameId!;
    const records = [
      { gameId: featuredGameId, won: false, score: 10, playedAt: '2026-12-26T01:00:00Z' },
      { gameId: 'warmup-blitz', won: true, score: 200, playedAt: '2026-12-26T02:00:00Z' },
      { gameId: 'chess-classic', won: true, score: 1, playedAt: '2026-12-25T23:59:00Z' },
    ];
    const progress = evaluateDailyChallengeProgress(dayA1, records, '2026-12-26');
    expect(progress[0].completed).toBe(true);
    expect(progress[1].completed).toBe(true);
    expect(progress[2].completed).toBe(true);
    expect(progress[2].progress).toBe(2);

    const emptyProgress = evaluateDailyChallengeProgress(dayA1, records, '2026-12-27');
    expect(emptyProgress.every((p) => !p.completed && p.progress === 0)).toBe(true);
  });
});
