import { describe, expect, it } from 'vitest';
import { computeMultiplayerMmrDeltas, getRankTier, MAX_MMR, MIN_MMR } from './mmr';

describe('@arenaverse/db mmr engine', () => {
  it('computes symmetric deltas for equal-MMR 2-player matches', () => {
    const result = computeMultiplayerMmrDeltas([
      { playerId: 'a', rank: 1, mmrBefore: 1200, gamesPlayed: 15, isBot: false },
      { playerId: 'b', rank: 2, mmrBefore: 1200, gamesPlayed: 15, isBot: false },
    ]);
    expect(result[0].mmrDelta).toBe(16);
    expect(result[1].mmrDelta).toBe(-16);
    expect(result[0].mmrAfter).toBe(1216);
    expect(result[1].mmrAfter).toBe(1184);
    expect(result[0].won).toBe(true);
    expect(result[1].won).toBe(false);
  });

  it('awards bigger gains for upsets and uses placement K=40 for new accounts', () => {
    const upset = computeMultiplayerMmrDeltas([
      { playerId: 'underdog', rank: 1, mmrBefore: 1000, gamesPlayed: 2, isBot: false },
      { playerId: 'fav', rank: 2, mmrBefore: 1400, gamesPlayed: 30, isBot: false },
    ]);
    expect(upset[0].mmrDelta).toBeGreaterThan(30);
    expect(upset[1].mmrDelta).toBeLessThan(-25);
  });

  it('preserves monotonic delta ordering across 4-player matches', () => {
    const result = computeMultiplayerMmrDeltas([
      { playerId: 'p1', rank: 1, mmrBefore: 1200, gamesPlayed: 20, isBot: false },
      { playerId: 'p2', rank: 2, mmrBefore: 1200, gamesPlayed: 20, isBot: false },
      { playerId: 'p3', rank: 3, mmrBefore: 1200, gamesPlayed: 20, isBot: false },
      { playerId: 'p4', rank: 4, mmrBefore: 1200, gamesPlayed: 20, isBot: false },
    ]);
    expect(result[0].mmrDelta).toBeGreaterThan(result[1].mmrDelta);
    expect(result[1].mmrDelta).toBeGreaterThan(result[2].mmrDelta);
    expect(result[2].mmrDelta).toBeGreaterThan(result[3].mmrDelta);
  });

  it('returns zero delta for tied equal-MMR players', () => {
    const result = computeMultiplayerMmrDeltas([
      { playerId: 'a', rank: 1, mmrBefore: 1300, gamesPlayed: 12, isBot: false },
      { playerId: 'b', rank: 1, mmrBefore: 1300, gamesPlayed: 12, isBot: false },
    ]);
    expect(result[0].mmrDelta).toBe(0);
    expect(result[1].mmrDelta).toBe(0);
  });

  it('returns zero delta when any bot is present or solo match', () => {
    const withBot = computeMultiplayerMmrDeltas([
      { playerId: 'human', rank: 1, mmrBefore: 1200, gamesPlayed: 12, isBot: false },
      { playerId: 'bot1', rank: 2, mmrBefore: 1200, gamesPlayed: 12, isBot: true },
    ]);
    expect(withBot.every((r) => r.mmrDelta === 0)).toBe(true);

    const solo = computeMultiplayerMmrDeltas([
      { playerId: 'human', rank: 1, mmrBefore: 1200, gamesPlayed: 12, isBot: false },
    ]);
    expect(solo[0].mmrDelta).toBe(0);
  });

  it('clamps ratings cleanly between MIN_MMR and MAX_MMR', () => {
    const floor = computeMultiplayerMmrDeltas([
      { playerId: 'low', rank: 2, mmrBefore: MIN_MMR, gamesPlayed: 15, isBot: false },
      { playerId: 'high', rank: 1, mmrBefore: MAX_MMR, gamesPlayed: 15, isBot: false },
    ]);
    expect(floor[0].mmrAfter).toBe(MIN_MMR);
    expect(floor[1].mmrAfter).toBe(MAX_MMR);
  });

  it('maps rank tier boundaries accurately', () => {
    expect(getRankTier(999).id).toBe('bronze');
    expect(getRankTier(1100).id).toBe('silver');
    expect(getRankTier(1300).id).toBe('gold');
    expect(getRankTier(1500).id).toBe('platinum');
    expect(getRankTier(1750).id).toBe('diamond');
    expect(getRankTier(2000).id).toBe('apex');
  });
});
