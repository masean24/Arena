import type { BotDifficulty } from '@arenaverse/game-sdk';
import {
  HEX_SPACING,
  createKnockoutArenaDefinition,
  type KnockoutAction,
  type KnockoutPlayerView,
} from './core';

export function computeKnockoutBotAction(
  view: KnockoutPlayerView,
  botId: string,
  difficulty: BotDifficulty,
  rng: () => number,
): KnockoutAction | null {
  if (view.phase !== 'playing') return null;
  const me = view.players.find((p) => p.playerId === botId);
  if (!me || !me.alive) return null;

  if (view.stage === 'hex_drop') {
    const intact = view.hexTiles.filter((t) => !t.fallen);
    if (intact.length === 0) {
      return { type: 'INPUT', moveX: 0, moveZ: 0 };
    }

    // Score tiles: strongly prefer non-cracking tiles with intact neighbors nearby
    const scored = intact.map((t) => {
      const dist = Math.hypot(t.x - me.x, t.z - me.z);
      let neighbors = 0;
      if (difficulty !== 'easy') {
        for (const o of intact) {
          if (o.id !== t.id && Math.hypot(o.x - t.x, o.z - t.z) <= HEX_SPACING * 1.2) {
            neighbors += 1;
          }
        }
      }
      const score =
        (t.cracking ? -2.4 : 3.2) +
        neighbors * (difficulty === 'hard' ? 0.55 : 0.25) -
        dist * 0.85 +
        (rng() - 0.5) * (difficulty === 'easy' ? 1.8 : 0.35);
      return { t, dist, score };
    });

    scored.sort((a, b) => b.score - a.score);
    const target = scored[0];
    const dx = target.t.x - me.x;
    const dz = target.t.z - me.z;
    const len = Math.hypot(dx, dz) || 1;
    const standingTile = view.hexTiles.find(
      (t) => !t.fallen && Math.hypot(t.x - me.x, t.z - me.z) <= 0.9,
    );
    const shouldJump =
      me.grounded &&
      ((target.dist > 1.4 && len > 0.2) || Boolean(standingTile?.cracking && standingTile.crackMs < 320));

    return {
      type: 'INPUT',
      moveX: dx / len,
      moveZ: dz / len,
      jump: shouldJump && (difficulty !== 'easy' || rng() < 0.65),
    };
  }

  // Stage 2: Bumper Ring steering + sweeper jump + opportunistic edge dash
  const distFromCenter = Math.hypot(me.x, me.z);
  const safeLimit = view.arenaRadius * 0.68;
  let moveX = 0;
  let moveZ = 0;

  if (distFromCenter > safeLimit) {
    moveX = -me.x / (distFromCenter || 1);
    moveZ = -me.z / (distFromCenter || 1);
  } else {
    // Orbit softly or press toward nearby rival
    const nearestRival = view.players
      .filter((p) => p.playerId !== botId && p.alive)
      .sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z))[0];
    if (nearestRival && difficulty !== 'easy') {
      const dx = nearestRival.x - me.x;
      const dz = nearestRival.z - me.z;
      const d = Math.hypot(dx, dz) || 1;
      moveX = dx / d;
      moveZ = dz / d;
    } else {
      const a = Math.atan2(me.z, me.x) + 1.2;
      moveX = Math.cos(a) * 0.6;
      moveZ = Math.sin(a) * 0.6;
    }
  }

  // Jump over approaching rotating sweeper bar
  const sx = Math.cos(view.sweeperAngle);
  const sz = Math.sin(view.sweeperAngle);
  const perpX = -sz;
  const perpZ = sx;
  const distToBar = Math.abs(me.x * perpX + me.z * perpZ);
  const shouldJump =
    me.grounded &&
    distToBar < 1.35 &&
    (difficulty === 'hard' || (difficulty === 'medium' && rng() < 0.72) || (difficulty === 'easy' && rng() < 0.35));

  // Opportunistic Dash bump against close rival near the rim
  const rivalClose = view.players.some(
    (p) =>
      p.playerId !== botId &&
      p.alive &&
      Math.hypot(p.x - me.x, p.z - me.z) < 1.8 &&
      Math.hypot(p.x, p.z) > view.arenaRadius * 0.42,
  );
  const shouldDash = difficulty !== 'easy' && me.dashCooldownMs === 0 && rivalClose && distFromCenter < view.arenaRadius * 0.75;

  return {
    type: 'INPUT',
    moveX,
    moveZ,
    jump: shouldJump,
    dash: shouldDash,
  };
}

export const knockoutArena3dGame = createKnockoutArenaDefinition(computeKnockoutBotAction);
