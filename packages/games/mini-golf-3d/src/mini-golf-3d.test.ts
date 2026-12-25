import { describe, expect, it } from 'vitest';
import { createMulberry32 } from '@arenaverse/game-sdk';
import { GOLF_COURSES } from './courses';
import { miniGolf3dGame } from './bot';

describe('@arenaverse/game-mini-golf-3d', () => {
  it('defines 6 valid courses with tee & cup inside bounds', () => {
    expect(GOLF_COURSES.length).toBe(6);
    for (const c of GOLF_COURSES) {
      expect(c.tee[0]).toBeGreaterThanOrEqual(c.bounds.minX);
      expect(c.tee[0]).toBeLessThanOrEqual(c.bounds.maxX);
      expect(c.tee[1]).toBeGreaterThanOrEqual(c.bounds.minZ);
      expect(c.tee[1]).toBeLessThanOrEqual(c.bounds.maxZ);
      expect(c.cup[0]).toBeGreaterThanOrEqual(c.bounds.minX);
      expect(c.cup[0]).toBeLessThanOrEqual(c.bounds.maxX);
      expect(c.cup[1]).toBeGreaterThanOrEqual(c.bounds.minZ);
      expect(c.cup[1]).toBeLessThanOrEqual(c.bounds.maxZ);
    }
  });

  it('produces bit-identical deterministic physics for identical putts', () => {
    const players = [{ playerId: 'p1', nickname: 'Alice', avatarConfig: '{}', isBot: false, seatIndex: 0 }];
    let s1 = miniGolf3dGame.createInitialState(players, { seed: 42, locale: 'id', mode: 'solo' }, 0);
    let s2 = miniGolf3dGame.createInitialState(players, { seed: 42, locale: 'id', mode: 'solo' }, 0);

    s1 = miniGolf3dGame.applyAction(s1, 'p1', { type: 'PUTT', angleRad: -1.45, power: 0.72 }, 0);
    s2 = miniGolf3dGame.applyAction(s2, 'p1', { type: 'PUTT', angleRad: -1.45, power: 0.72 }, 0);

    for (let i = 0; i < 40; i += 1) {
      s1 = miniGolf3dGame.tick!(s1, 50, i * 50);
      s2 = miniGolf3dGame.tick!(s2, 50, i * 50);
    }
    expect(s1.players[0].x).toBe(s2.players[0].x);
    expect(s1.players[0].z).toBe(s2.players[0].z);
  });

  it('sinks ball into cup and handles water hazard penalty reset', () => {
    // Cup sink test
    let s = miniGolf3dGame.createInitialState(
      [{ playerId: 'p1', nickname: 'Ace', avatarConfig: '{}', isBot: false, seatIndex: 0 }],
      { seed: 1, locale: 'en', mode: 'solo' },
      0,
    );
    s.players[0].x = 0;
    s.players[0].z = -4.2;
    s = miniGolf3dGame.applyAction(s, 'p1', { type: 'PUTT', angleRad: -Math.PI / 2, power: 0.14 }, 0);
    for (let i = 0; i < 30; i += 1) {
      s = miniGolf3dGame.tick!(s, 50, i * 50);
    }
    expect(s.players[0].sunk).toBe(true);

    // Water hazard test on hole 5 (index 4)
    let w = miniGolf3dGame.createInitialState(
      [{ playerId: 'p1', nickname: 'Splash', avatarConfig: '{}', isBot: false, seatIndex: 0 }],
      { seed: 2, locale: 'en', mode: 'solo' },
      0,
    );
    w.holeIndex = 4;
    w.players[0].x = 2.8;
    w.players[0].z = 0.8;
    w = miniGolf3dGame.applyAction(w, 'p1', { type: 'PUTT', angleRad: Math.PI / 2, power: 0.4 }, 0);
    for (let i = 0; i < 20; i += 1) {
      w = miniGolf3dGame.tick!(w, 50, i * 50);
    }
    expect(w.players[0].strokesOnHole).toBe(2); // 1 putt + 1 water penalty
    expect(w.players[0].moving).toBe(false);
    expect(w.players[0].z).toBeCloseTo(0.8);
  });

  it('computes bot putts only when stationary', () => {
    let s = miniGolf3dGame.createInitialState(
      [{ playerId: 'b1', nickname: 'GolfBot', avatarConfig: '{}', isBot: true, botDifficulty: 'hard', seatIndex: 0 }],
      { seed: 7, locale: 'id', mode: 'solo' },
      0,
    );
    const v1 = miniGolf3dGame.projectStateForPlayer(s, 'b1');
    const act = miniGolf3dGame.computeBotAction(v1, 'b1', 'hard', createMulberry32(3), 0);
    expect(act?.type).toBe('PUTT');
    s = miniGolf3dGame.applyAction(s, 'b1', act!, 0);
    expect(miniGolf3dGame.computeBotAction(miniGolf3dGame.projectStateForPlayer(s, 'b1'), 'b1', 'hard', createMulberry32(4), 100)).toBeNull();
  });

  it('wakes a resting ball when hit by the moving gate', () => {
    let s = miniGolf3dGame.createInitialState(
      [{ playerId: 'p1', nickname: 'GateTest', avatarConfig: '{}', isBot: false, seatIndex: 0 }],
      { seed: 12, locale: 'en', mode: 'solo' },
      0,
    );
    s.holeIndex = 3; // Windmill Crossing has movingGate at cz=-0.6, w=1.8, d=0.45, axis='x'
    s.elapsedMs = 0;
    s.players[0].x = 1.1; // just to the right of the gate (right edge at 0.9 + radius 0.22 = 1.12)
    s.players[0].z = -0.6;
    s.players[0].vx = 0;
    s.players[0].vz = 0;
    s.players[0].moving = false;

    s = miniGolf3dGame.tick!(s, 50, 50);
    expect(s.players[0].moving).toBe(true);
    expect(s.players[0].vx).toBeGreaterThan(0);
  });
});
