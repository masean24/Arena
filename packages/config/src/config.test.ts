import { describe, expect, it } from 'vitest';
import { censorProfanity, containsProfanity, sanitizeNickname } from './profanity';
import { getMessages } from './i18n';
import { GAMES_CATALOG, getMaxPlayersForRoom } from './games-catalog';
import { GAME_GUIDES, getGameGuide } from './game-guides';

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
    expect(GAMES_CATALOG.length).toBe(12);
    expect(GAMES_CATALOG.filter((g) => g.status === 'playable').length).toBe(12);
    expect(GAMES_CATALOG.filter((g) => g.rankedEnabled).length).toBe(8);
    expect(getMaxPlayersForRoom('ludo-classic', 'private')).toBe(4);
    expect(getMaxPlayersForRoom('connect-four', 'private')).toBe(2);
    expect(getMaxPlayersForRoom('chess-classic', 'private')).toBe(2);
    expect(getMaxPlayersForRoom('air-hockey-3d', 'private')).toBe(2);
    expect(getMaxPlayersForRoom('capsa-banting', 'private')).toBe(4);
    expect(getMaxPlayersForRoom('knockout-arena-3d', 'private')).toBe(8);
    expect(getMaxPlayersForRoom('knockout-arena-3d', 'public')).toBe(12);
  });

  it('provides bilingual guides for all 12 games', () => {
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
});
