import type { BotDifficulty } from '@arenaverse/game-sdk';
import { createMiniGolfDefinition, type MiniGolfAction, type MiniGolfPlayerView } from './core';

export function computeMiniGolfBotAction(
  view: MiniGolfPlayerView,
  botId: string,
  difficulty: BotDifficulty,
  rng: () => number,
): MiniGolfAction | null {
  if (view.phase !== 'playing_hole') return null;
  const me = view.players.find((p) => p.playerId === botId);
  if (!me || me.sunk || me.moving) return null;

  let targetX = view.course.cup[0];
  let targetZ = view.course.cup[1];

  if (view.course.botWaypoint) {
    const [wx, wz] = view.course.botWaypoint;
    const distToWp = Math.hypot(wx - me.x, wz - me.z);
    const cupDistFromWp = Math.hypot(view.course.cup[0] - wx, view.course.cup[1] - wz);
    const cupDistFromMe = Math.hypot(view.course.cup[0] - me.x, view.course.cup[1] - me.z);
    if (distToWp > 1.2 && cupDistFromMe > cupDistFromWp * 0.92) {
      targetX = wx;
      targetZ = wz;
    }
  }

  const dx = targetX - me.x;
  const dz = targetZ - me.z;
  const dist = Math.hypot(dx, dz);
  const baseAngle = Math.atan2(dz, dx);
  const basePower = Math.max(0.18, Math.min(0.95, dist / 9.2));

  const angleSpread = difficulty === 'easy' ? 0.24 : difficulty === 'medium' ? 0.09 : 0.025;
  const powerSpread = difficulty === 'easy' ? 0.22 : difficulty === 'medium' ? 0.1 : 0.03;

  return {
    type: 'PUTT',
    angleRad: baseAngle + (rng() * 2 - 1) * angleSpread,
    power: Math.max(0.12, Math.min(1, basePower + (rng() * 2 - 1) * powerSpread)),
  };
}

export const miniGolf3dGame = createMiniGolfDefinition(computeMiniGolfBotAction);
