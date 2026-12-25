export const DEFAULT_MMR = 1000;
export const CURRENT_SEASON_ID = 's1';
export const MIN_MMR = 100;
export const MAX_MMR = 5000;

export type RankTierId = 'bronze' | 'silver' | 'gold' | 'platinum' | 'diamond' | 'apex';

export interface RankTierInfo {
  id: RankTierId;
  label: string;
  color: string;
  bg: string;
  minMmr: number;
}

export interface MmrPlayerInput {
  playerId: string;
  rank: number;
  mmrBefore: number;
  gamesPlayed: number;
  isBot: boolean;
}

export interface MmrDeltaResult {
  playerId: string;
  mmrBefore: number;
  mmrDelta: number;
  mmrAfter: number;
  won: boolean;
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  nickname: string;
  avatarConfig: string;
  gameId: string;
  seasonId: string;
  mmr: number;
  wins: number;
  losses: number;
  gamesPlayed: number;
  peakMmr: number;
  tier: RankTierId;
}

export interface FriendSummary {
  id: string;
  username: string;
  nickname: string;
  avatarConfig: string;
  locale: 'id' | 'en';
}

export interface FriendshipRecord {
  id: number;
  requesterId: string;
  addresseeId: string;
  status: 'pending' | 'accepted' | 'blocked';
  createdAt: string;
  friend: FriendSummary;
}

export function getRankTier(mmr: number): RankTierInfo {
  if (mmr >= 2000) {
    return { id: 'apex', label: 'Apex', color: '#FF4D6D', bg: 'rgba(255, 77, 109, 0.16)', minMmr: 2000 };
  }
  if (mmr >= 1750) {
    return { id: 'diamond', label: 'Diamond', color: '#38BDF8', bg: 'rgba(56, 189, 248, 0.16)', minMmr: 1750 };
  }
  if (mmr >= 1500) {
    return { id: 'platinum', label: 'Platinum', color: '#10D9A0', bg: 'rgba(16, 217, 160, 0.16)', minMmr: 1500 };
  }
  if (mmr >= 1300) {
    return { id: 'gold', label: 'Gold', color: '#FACC15', bg: 'rgba(250, 204, 21, 0.16)', minMmr: 1300 };
  }
  if (mmr >= 1100) {
    return { id: 'silver', label: 'Silver', color: '#CBD5E1', bg: 'rgba(203, 213, 225, 0.14)', minMmr: 1100 };
  }
  return { id: 'bronze', label: 'Bronze', color: '#D97745', bg: 'rgba(217, 119, 69, 0.16)', minMmr: 100 };
}

function clampMmr(value: number): number {
  return Math.max(MIN_MMR, Math.min(MAX_MMR, value));
}

/**
 * Computes deterministic multiplayer Elo MMR deltas across 2+ human players.
 * Defense-in-depth: returns zero delta for everyone if fewer than 2 players
 * or if any participant is a bot.
 */
export function computeMultiplayerMmrDeltas(
  players: MmrPlayerInput[],
  baseKFactor = 32,
): MmrDeltaResult[] {
  if (players.length < 2 || players.some((p) => p.isBot)) {
    return players.map((p) => {
      const safeBefore = clampMmr(Math.round(p.mmrBefore));
      return {
        playerId: p.playerId,
        mmrBefore: safeBefore,
        mmrDelta: 0,
        mmrAfter: safeBefore,
        won: p.rank === 1,
      };
    });
  }

  const opponentCount = players.length - 1;
  return players.map((player) => {
    const ratingA = clampMmr(Math.round(player.mmrBefore));
    let expectedSum = 0;
    let actualSum = 0;

    for (const opp of players) {
      if (opp.playerId === player.playerId) continue;
      const ratingB = clampMmr(Math.round(opp.mmrBefore));
      const expected = 1 / (1 + Math.pow(10, (ratingB - ratingA) / 400));
      expectedSum += expected;

      if (player.rank < opp.rank) {
        actualSum += 1;
      } else if (player.rank === opp.rank) {
        actualSum += 0.5;
      }
    }

    const avgExpected = expectedSum / opponentCount;
    const avgActual = actualSum / opponentCount;
    const kFactor = player.gamesPlayed < 10 ? 40 : baseKFactor;
    const rawDelta = Math.round(kFactor * (avgActual - avgExpected));
    const mmrAfter = clampMmr(ratingA + rawDelta);

    return {
      playerId: player.playerId,
      mmrBefore: ratingA,
      mmrDelta: mmrAfter - ratingA,
      mmrAfter,
      won: player.rank === 1,
    };
  });
}
