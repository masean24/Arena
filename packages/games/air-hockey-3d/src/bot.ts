import type { BotDifficulty } from '@arenaverse/game-sdk';
import {
  GOAL_HALF_WIDTH,
  MALLET_RADIUS,
  MIN_MALLET_CENTER_Z,
  PUCK_RADIUS,
  RINK_HALF_L,
  RINK_HALF_W,
  clampMalletTarget,
  createAirHockeyDefinition,
  type AirHockeyAction,
  type AirHockeyPlayerView,
} from './core';

/**
 * Predicts puck X coordinate at targetZ, accounting for side-wall reflections.
 */
export function predictPuckX(
  puckX: number,
  puckZ: number,
  puckVx: number,
  puckVz: number,
  targetZ: number,
): number {
  if (Math.abs(puckVz) < 0.05) return puckX;
  const t = (targetZ - puckZ) / puckVz;
  if (t <= 0 || t > 3.5) return puckX;

  const minX = -RINK_HALF_W + PUCK_RADIUS;
  const maxX = RINK_HALF_W - PUCK_RADIUS;
  const span = maxX - minX;
  const period = span * 2;
  const raw = puckX + puckVx * t;
  let shifted = (raw - minX) % period;
  if (shifted < 0) shifted += period;
  return shifted <= span ? minX + shifted : maxX - (shifted - span);
}

export function computeAirHockeyBotAction(
  view: AirHockeyPlayerView,
  botId: string,
  difficulty: BotDifficulty,
  rng: () => number,
): AirHockeyAction | null {
  if (view.phase !== 'playing') return null;
  const me = view.mallets.find((m) => m.playerId === botId);
  if (!me) return null;

  const opp = view.mallets.find((m) => m.playerId !== botId);
  const { puck } = view;
  const seat = me.seatIndex;
  // dir = +1 for Seat 0 (defends +Z, attacks -Z); dir = -1 for Seat 1 (defends -Z, attacks +Z)
  const dir = seat === 0 ? 1 : -1;
  const oppGoalZ = -dir * RINK_HALF_L;

  const defendZ =
    dir * (difficulty === 'hard' ? 3.8 : difficulty === 'medium' ? 3.65 : 3.9);
  const puckInMyHalf = dir > 0 ? puck.z >= -0.05 : puck.z <= 0.05;
  const puckComing = dir > 0 ? puck.vz > 0.3 : puck.vz < -0.3;
  const puckBehindMe = dir > 0 ? puck.z > me.z + 0.14 : puck.z < me.z - 0.14;
  const puckSpeed = Math.hypot(puck.vx, puck.vz);

  let targetX = 0;
  let targetZ = defendZ;

  const shouldCharge =
    puckInMyHalf &&
    !puckBehindMe &&
    (difficulty === 'hard'
      ? puckSpeed < 12.2 || Math.abs(puck.z - me.z) < 2.2
      : difficulty === 'medium'
        ? puckSpeed < 9.5 || Math.abs(puck.z - me.z) < 1.8
        : puckSpeed < 6.5);

  if (puckInMyHalf && puckBehindMe) {
    // Reposition cleanly around the puck laterally to avoid an own-goal
    const side = puck.x >= 0 ? -1 : 1;
    targetX = puck.x + side * (MALLET_RADIUS + PUCK_RADIUS + 0.35);
    targetZ = dir * Math.min(RINK_HALF_L - MALLET_RADIUS - 0.12, Math.abs(puck.z) + 0.9);
  } else if (shouldCharge) {
    // Aim toward an opponent goal corner (or center-ish for easier bots)
    let aimGoalX = 0;
    if (difficulty === 'hard') {
      const oppX = opp ? opp.x : 0;
      aimGoalX = oppX >= 0 ? -(GOAL_HALF_WIDTH * 0.72) : GOAL_HALF_WIDTH * 0.72;
      aimGoalX += (rng() * 2 - 1) * 0.16;
    } else if (difficulty === 'medium') {
      aimGoalX = (rng() * 2 - 1) * (GOAL_HALF_WIDTH * 0.55);
    } else {
      aimGoalX = (rng() * 2 - 1) * 0.9;
    }

    const toGoalX = aimGoalX - puck.x;
    const toGoalZ = oppGoalZ - puck.z;
    const toGoalLen = Math.hypot(toGoalX, toGoalZ) || 1;
    const gx = toGoalX / toGoalLen;
    const gz = toGoalZ / toGoalLen;

    const distToPuck = Math.hypot(puck.x - me.x, puck.z - me.z);
    const strikeLead = distToPuck < 1.35 ? -0.32 : MALLET_RADIUS + PUCK_RADIUS * 0.48;

    targetX = puck.x - gx * strikeLead;
    targetZ = puck.z - gz * strikeLead;

    // For easy bots, inject slight aim wobble so strikes feel human
    if (difficulty === 'easy') {
      targetX += (rng() * 2 - 1) * 0.42;
      targetZ += (rng() * 2 - 1) * 0.25;
    } else if (difficulty === 'medium') {
      targetX += (rng() * 2 - 1) * 0.14;
    }

    // Never chase forward past the legal mallet midline zone
    if (Math.abs(targetZ) < MIN_MALLET_CENTER_Z) {
      targetZ = dir * MIN_MALLET_CENTER_Z;
    }
  } else {
    // Defensive tracking along goal crease
    if (puckComing) {
      const predicted = predictPuckX(puck.x, puck.z, puck.vx, puck.vz, defendZ);
      if (difficulty === 'hard') {
        targetX = predicted;
      } else if (difficulty === 'medium') {
        targetX = puck.x * 0.35 + predicted * 0.65 + (rng() * 2 - 1) * 0.18;
      } else {
        targetX = puck.x + (rng() * 2 - 1) * 0.55;
      }
    } else {
      const shadowRatio = difficulty === 'hard' ? 0.6 : difficulty === 'medium' ? 0.48 : 0.35;
      targetX = puck.x * shadowRatio;
    }

    const coverLimit = puckInMyHalf ? GOAL_HALF_WIDTH * 1.45 : GOAL_HALF_WIDTH * 1.08;
    targetX = Math.max(-coverLimit, Math.min(coverLimit, targetX));
    targetZ = defendZ;
  }

  // Easy & medium bots blend toward target slightly so they feel naturally paced
  if (difficulty === 'easy') {
    targetX = me.x + (targetX - me.x) * 0.52;
    targetZ = me.z + (targetZ - me.z) * 0.52;
  } else if (difficulty === 'medium') {
    targetX = me.x + (targetX - me.x) * 0.82;
    targetZ = me.z + (targetZ - me.z) * 0.82;
  }

  const clamped = clampMalletTarget(seat, targetX, targetZ);
  return {
    type: 'MOVE_MALLET',
    x: clamped.x,
    z: clamped.z,
  };
}

export const airHockey3dGame = createAirHockeyDefinition(computeAirHockeyBotAction);
