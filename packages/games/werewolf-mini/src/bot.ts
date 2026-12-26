import type { BotDifficulty } from '@arenaverse/game-sdk';
import {
  createWerewolfMiniDefinition,
  type WerewolfAction,
  type WerewolfPlayerView,
} from './core';

function pickRandom<T>(items: readonly T[], rng: () => number): T {
  return items[Math.floor(rng() * items.length)];
}

function pickNightTarget(
  view: WerewolfPlayerView,
  botId: string,
  difficulty: BotDifficulty,
  rng: () => number,
): string | null {
  const role = view.myRole;
  if (!role || role === 'villager') return null;

  const alive = view.players.filter((p) => p.alive);
  if (alive.length === 0) return null;

  if (role === 'werewolf') {
    const packmates = new Set(view.packmateIds);
    const valid = alive.filter((p) => p.playerId !== botId && !packmates.has(p.playerId));
    if (valid.length === 0) return null;
    if (difficulty === 'easy') return pickRandom(valid, rng).playerId;
    // Slightly prefer players who received less suspicion (likely trusted villagers/seer)
    const scored = valid.map((p) => ({
      playerId: p.playerId,
      score: -p.suspectCount * 0.4 + rng() * (difficulty === 'hard' ? 0.9 : 1.8),
    }));
    scored.sort((a, b) => b.score - a.score);
    return scored[0].playerId;
  }

  if (role === 'seer') {
    const inspected = new Set(view.seerReports.map((r) => r.playerId));
    const uninspected = alive.filter((p) => p.playerId !== botId && !inspected.has(p.playerId));
    if (uninspected.length > 0) {
      if (difficulty === 'hard') {
        const scored = uninspected.map((p) => ({
          playerId: p.playerId,
          score: p.suspectCount * 0.6 + rng() * 1.2,
        }));
        scored.sort((a, b) => b.score - a.score);
        return scored[0].playerId;
      }
      return pickRandom(uninspected, rng).playerId;
    }
    const fallback = alive.filter((p) => p.playerId !== botId);
    return fallback.length > 0 ? pickRandom(fallback, rng).playerId : null;
  }

  // Doctor rotates protection (sometimes protecting self)
  const selfChance = view.round === 1 ? 0.35 : 0.25;
  const me = alive.find((p) => p.playerId === botId);
  if (me && rng() < selfChance) {
    return me.playerId;
  }
  const others = alive.filter((p) => p.playerId !== botId);
  if (others.length > 0) {
    // Rotate by round offset + RNG so protection spreads across villagers
    const pool = [...others].sort((a, b) => a.playerId.localeCompare(b.playerId));
    const idx = (view.round + Math.floor(rng() * pool.length)) % pool.length;
    return pool[idx].playerId;
  }
  return me ? me.playerId : null;
}

function pickSuspectTarget(
  view: WerewolfPlayerView,
  botId: string,
  rng: () => number,
): string | null {
  const candidates = view.players.filter((p) => p.alive && p.playerId !== botId);
  if (candidates.length === 0) return null;

  if (view.myRole === 'seer') {
    const knownWolf = view.seerReports.find(
      (r) => r.isWerewolf && candidates.some((c) => c.playerId === r.playerId),
    );
    if (knownWolf) return knownWolf.playerId;
    const safeIds = new Set(view.seerReports.filter((r) => !r.isWerewolf).map((r) => r.playerId));
    const unknowns = candidates.filter((c) => !safeIds.has(c.playerId));
    return unknowns.length > 0 ? pickRandom(unknowns, rng).playerId : null;
  }

  if (view.myRole === 'werewolf') {
    const packmates = new Set(view.packmateIds);
    const deflectTargets = candidates.filter((c) => !packmates.has(c.playerId));
    return deflectTargets.length > 0 ? pickRandom(deflectTargets, rng).playerId : null;
  }

  return pickRandom(candidates, rng).playerId;
}

function pickDayVoteTarget(
  view: WerewolfPlayerView,
  botId: string,
  difficulty: BotDifficulty,
  rng: () => number,
): string | null {
  const candidates = view.players.filter((p) => p.alive && p.playerId !== botId);
  if (candidates.length === 0) return null;

  // Seer acts strongly on confirmed Werewolf reports
  if (view.myRole === 'seer') {
    const knownWolf = view.seerReports.find(
      (r) => r.isWerewolf && candidates.some((c) => c.playerId === r.playerId),
    );
    if (knownWolf && (difficulty !== 'easy' || rng() < 0.8)) {
      return knownWolf.playerId;
    }
    const safeIds = new Set(view.seerReports.filter((r) => !r.isWerewolf).map((r) => r.playerId));
    const unknowns = candidates.filter((c) => !safeIds.has(c.playerId));
    if (unknowns.length > 0) {
      const scored = unknowns.map((c) => ({
        playerId: c.playerId,
        score: c.suspectCount * 1.1 + c.dayVotesReceived * 0.8 + rng() * 1.5,
      }));
      scored.sort((a, b) => b.score - a.score);
      return scored[0].playerId;
    }
    return null;
  }

  // Werewolf deflects onto non-packmates, never votes packmates
  if (view.myRole === 'werewolf') {
    const packmates = new Set(view.packmateIds);
    const targets = candidates.filter((c) => !packmates.has(c.playerId));
    if (targets.length === 0) return null;
    if (difficulty === 'easy') return pickRandom(targets, rng).playerId;
    const scored = targets.map((c) => ({
      playerId: c.playerId,
      score: c.suspectCount * 1.0 + c.dayVotesReceived * 1.2 + rng() * (difficulty === 'hard' ? 0.9 : 1.7),
    }));
    scored.sort((a, b) => b.score - a.score);
    return scored[0].playerId;
  }

  // Villagers & Doctor follow suspicion badges & vote deduction
  if (difficulty === 'easy') {
    if (rng() < 0.12) return null;
    return pickRandom(candidates, rng).playerId;
  }

  const scored = candidates.map((c) => ({
    playerId: c.playerId,
    score:
      c.suspectCount * (difficulty === 'hard' ? 1.4 : 0.9) +
      c.dayVotesReceived * (difficulty === 'hard' ? 0.95 : 0.65) +
      rng() * (difficulty === 'hard' ? 1.4 : 2.1),
  }));
  scored.sort((a, b) => b.score - a.score);
  return scored[0].playerId;
}

export function computeWerewolfBotAction(
  view: WerewolfPlayerView,
  botId: string,
  difficulty: BotDifficulty,
  rng: () => number,
  _nowMs: number,
): WerewolfAction | null {
  if (view.phase === 'finished' || view.phase === 'dawn_reveal') return null;

  const me = view.players.find((p) => p.playerId === botId);
  if (!me || !me.alive) return null;

  if (view.phase === 'night') {
    if (view.myHasActedNight || !view.myRole || view.myRole === 'villager') return null;
    const targetId = pickNightTarget(view, botId, difficulty, rng);
    if (!targetId) return null;
    return { type: 'NIGHT_ACT', targetId };
  }

  if (view.phase === 'day_discuss') {
    if (view.mySuspectIds.length === 0 && rng() < 0.55) {
      const suspectId = pickSuspectTarget(view, botId, rng);
      if (suspectId) {
        return { type: 'SUSPECT', targetId: suspectId };
      }
    }
    if (!view.myReadyToVote) {
      return { type: 'SKIP_DISCUSS' };
    }
    return null;
  }

  if (view.phase === 'day_vote') {
    if (view.myHasVotedDay) return null;
    const targetId = pickDayVoteTarget(view, botId, difficulty, rng);
    return { type: 'VOTE_LYNCH', targetId };
  }

  return null;
}

export const werewolfMiniGame = createWerewolfMiniDefinition(computeWerewolfBotAction);
