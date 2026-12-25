import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { createMulberry32, type PlayerSlot } from '@arenaverse/game-sdk';
import {
  GOAL_HALF_WIDTH,
  GOAL_PAUSE_MS,
  KICKOFF_Z_OFFSET,
  MALLET_RADIUS,
  MAX_PUCK_SPEED,
  MIN_MALLET_CENTER_Z,
  PUCK_RADIUS,
  RINK_HALF_L,
  RINK_HALF_W,
  WIN_SCORE,
  airHockey3dGame,
  clampMalletTarget,
  getHomeMalletPosition,
  predictPuckX,
} from './index';

const TWO_PLAYERS: PlayerSlot[] = [
  { playerId: 'p0', nickname: 'CyanAce', avatarConfig: '{}', isBot: false, seatIndex: 0 },
  { playerId: 'p1', nickname: 'CoralPro', avatarConfig: '{}', isBot: true, botDifficulty: 'hard', seatIndex: 1 },
];

describe('@arenaverse/game-air-hockey-3d', () => {
  it('keeps index.ts pure TS with no React or Three imports', () => {
    const dir = dirname(fileURLToPath(import.meta.url));
    const indexSrc = readFileSync(resolve(dir, 'index.ts'), 'utf8');
    expect(indexSrc).not.toMatch(/client|react|three/i);
    expect(airHockey3dGame.id).toBe('air-hockey-3d');
    expect(airHockey3dGame.profile).toBe('realtime-tick');
    expect(airHockey3dGame.tickRateHz).toBe(20);
    expect(airHockey3dGame.minPlayers).toBe(2);
    expect(airHockey3dGame.maxPlayers).toBe(2);
  });

  it('clamps mallets strictly to their own half and side walls', () => {
    let s = airHockey3dGame.createInitialState(
      TWO_PLAYERS,
      { seed: 42, locale: 'en', mode: 'party' },
      0,
    );

    // Seat 0 tries to cross into North half & outside right wall
    s = airHockey3dGame.applyAction(s, 'p0', { type: 'MOVE_MALLET', x: 99, z: -4 }, 10);
    // Seat 1 tries to cross into South half & outside left wall
    s = airHockey3dGame.applyAction(s, 'p1', { type: 'MOVE_MALLET', x: -99, z: 4 }, 10);

    for (let i = 0; i < 30; i += 1) {
      s = airHockey3dGame.tick!(s, 50, i * 50);
    }

    const m0 = s.players.find((p) => p.seatIndex === 0)!;
    const m1 = s.players.find((p) => p.seatIndex === 1)!;

    expect(m0.x).toBeCloseTo(RINK_HALF_W - MALLET_RADIUS, 3);
    expect(m0.z).toBeGreaterThanOrEqual(MIN_MALLET_CENTER_Z);
    expect(m0.z).toBeLessThanOrEqual(RINK_HALF_L - MALLET_RADIUS);

    expect(m1.x).toBeCloseTo(-(RINK_HALF_W - MALLET_RADIUS), 3);
    expect(m1.z).toBeLessThanOrEqual(-MIN_MALLET_CENTER_Z);
    expect(m1.z).toBeGreaterThanOrEqual(-RINK_HALF_L + MALLET_RADIUS);

    // Invalid coords rejected
    expect(airHockey3dGame.validateAction(s, 'p0', { type: 'MOVE_MALLET', x: Number.NaN, z: 2 }).ok).toBe(false);
    expect(airHockey3dGame.validateAction(s, 'spectator', { type: 'MOVE_MALLET', x: 0, z: 2 }).ok).toBe(false);
  });

  it('imparts impulse on mallet-to-puck collision and reflects off side walls', () => {
    let s = airHockey3dGame.createInitialState(
      TWO_PLAYERS,
      { seed: 7, locale: 'en', mode: 'party' },
      0,
    );

    // Position puck directly ahead of Seat 0 mallet and swing hard up-table
    s.players[0].x = 0;
    s.players[0].z = 2.0;
    s.players[0].targetX = 0;
    s.players[0].targetZ = 2.0;
    s.puck = { x: 0.08, z: 1.25, vx: 0, vz: 0 };

    s = airHockey3dGame.applyAction(s, 'p0', { type: 'MOVE_MALLET', x: 0, z: 0.55 }, 0);
    for (let i = 0; i < 6; i += 1) {
      s = airHockey3dGame.tick!(s, 50, i * 50);
    }

    expect(s.hitCount).toBeGreaterThan(0);
    expect(s.puck.vz).toBeLessThan(-2);
    expect(Math.hypot(s.puck.vx, s.puck.vz)).toBeLessThanOrEqual(MAX_PUCK_SPEED + 1e-6);

    // Wall reflection test: launch puck into the right side wall
    s.puck = { x: RINK_HALF_W - PUCK_RADIUS - 0.15, z: 0, vx: 8.0, vz: 0 };
    const prevWallHits = s.wallHitCount;
    s = airHockey3dGame.tick!(s, 50, 500);
    expect(s.puck.vx).toBeLessThan(0);
    expect(s.puck.x).toBeLessThanOrEqual(RINK_HALF_W - PUCK_RADIUS + 1e-6);
    expect(s.wallHitCount).toBe(prevWallHits + 1);

    // End wall outside goal opening must bounce back instead of scoring
    s.puck = { x: GOAL_HALF_WIDTH + 0.5, z: RINK_HALF_L - PUCK_RADIUS - 0.1, vx: 0, vz: 9.0 };
    s = airHockey3dGame.tick!(s, 50, 550);
    expect(s.phase).toBe('playing');
    expect(s.scores).toEqual([0, 0]);
    expect(s.puck.vz).toBeLessThan(0);
  });

  it('detects goals, enters goal_pause, and resets kickoff toward the conceded side after 1.4s', () => {
    let s = airHockey3dGame.createInitialState(
      TWO_PLAYERS,
      { seed: 11, locale: 'en', mode: 'party' },
      0,
    );
    s.players[0].x = 1.4;
    s.players[0].targetX = 1.4;

    // Puck crosses Seat 1's (-Z) goal mouth -> Seat 0 scores
    s.puck = { x: 0.2, z: -RINK_HALF_L + 0.18, vx: 0, vz: -10.0 };
    s = airHockey3dGame.tick!(s, 50, 1234);

    expect(s.phase).toBe('goal_pause');
    expect(s.scores).toEqual([1, 0]);
    expect(s.goalCount).toBe(1);
    expect(s.lastScorerId).toBe('p0');
    expect(s.goalBurstAt).toBe(1234);
    expect(s.phaseRemainingMs).toBe(GOAL_PAUSE_MS);

    // Advance 1.4s in 50ms ticks (28 ticks)
    for (let i = 1; i <= 28; i += 1) {
      s = airHockey3dGame.tick!(s, 50, 1234 + i * 50);
    }

    expect(s.phase).toBe('playing');
    expect(s.puck.x).toBe(0);
    expect(s.puck.z).toBeCloseTo(-KICKOFF_Z_OFFSET, 3); // shifted toward Seat 1 (conceded)
    expect(s.puck.vx).toBe(0);
    expect(s.puck.vz).toBe(0);

    const home0 = getHomeMalletPosition(0);
    const home1 = getHomeMalletPosition(1);
    expect(s.players[0].x).toBe(home0.x);
    expect(s.players[0].z).toBe(home0.z);
    expect(s.players[1].x).toBe(home1.x);
    expect(s.players[1].z).toBe(home1.z);
  });

  it('finishes when reaching WIN_SCORE = 7 and ranks players accurately', () => {
    let s = airHockey3dGame.createInitialState(
      TWO_PLAYERS,
      { seed: 99, locale: 'en', mode: 'ranked' },
      0,
    );
    s.scores = [WIN_SCORE - 1, 3];
    s.players[0].score = WIN_SCORE - 1;
    s.players[1].score = 3;
    s.puck = { x: 0, z: -RINK_HALF_L + 0.1, vx: 0, vz: -10.0 };

    s = airHockey3dGame.tick!(s, 50, 5000);
    expect(s.phase).toBe('finished');
    expect(s.scores).toEqual([WIN_SCORE, 3]);

    const outcome = airHockey3dGame.getOutcome(s);
    expect(outcome).not.toBeNull();
    expect(outcome!.rankings[0]).toMatchObject({ playerId: 'p0', rank: 1, score: WIN_SCORE });
    expect(outcome!.rankings[1]).toMatchObject({ playerId: 'p1', rank: 2, score: 3 });

    // Spectator projection hides playerId and viewerSeat
    const specView = airHockey3dGame.projectStateForPlayer(s, null);
    expect(specView.viewerSeat).toBeNull();
    expect(specView.myPlayerId).toBeNull();
    expect(specView.outcome?.rankings[0].playerId).toBe('p0');
  });

  it('resolves golden goal cleanly if tied when match timer expires', () => {
    let s = airHockey3dGame.createInitialState(
      TWO_PLAYERS,
      { seed: 19, locale: 'en', mode: 'ranked' },
      0,
    );
    s.scores = [4, 4];
    s.players[0].score = 4;
    s.players[1].score = 4;
    s.matchRemainingMs = 30;
    s = airHockey3dGame.tick!(s, 50, 100);
    expect(s.phase).toBe('playing');
    expect(s.goldenGoal).toBe(true);

    // Next goal ends match immediately
    s.puck = { x: 0, z: RINK_HALF_L - 0.1, vx: 0, vz: 10.0 };
    s = airHockey3dGame.tick!(s, 50, 150);
    expect(s.phase).toBe('finished');
    expect(s.scores).toEqual([4, 5]);
    expect(airHockey3dGame.getOutcome(s)!.rankings[0].playerId).toBe('p1');
  });

  it('predicts wall-bank puck X and keeps bot actions strictly in bounds while striking', () => {
    // Bank shot off right wall should reflect back inside the rink
    const predicted = predictPuckX(1.5, 0, 5.0, -5.0, -3.5);
    expect(predicted).toBeGreaterThanOrEqual(-RINK_HALF_W + PUCK_RADIUS);
    expect(predicted).toBeLessThanOrEqual(RINK_HALF_W - PUCK_RADIUS);
    // Expected raw = 1.5 + 3.5 = 5.0 -> maxX = 2.72 -> reflected = 2.72 - (5.0 - 2.72) = 0.44
    expect(predicted).toBeCloseTo(0.44, 2);

    const rng = createMulberry32(2026);
    const s = airHockey3dGame.createInitialState(
      TWO_PLAYERS,
      { seed: 2026, locale: 'en', mode: 'party' },
      0,
    );

    // Puck enters bot (Seat 1, North) half cleanly ahead of bot mallet
    s.puck = { x: 0.3, z: -1.6, vx: 0.2, vz: -1.5 };
    s.players[1].x = 0.1;
    s.players[1].z = -3.4;

    const botView = airHockey3dGame.projectStateForPlayer(s, 'p1');
    for (const diff of ['easy', 'medium', 'hard'] as const) {
      const act = airHockey3dGame.computeBotAction(botView, 'p1', diff, rng, 100);
      expect(act).not.toBeNull();
      expect(act!.type).toBe('MOVE_MALLET');
      const legal = clampMalletTarget(1, act!.x, act!.z);
      expect(act!.x).toBeCloseTo(legal.x, 5);
      expect(act!.z).toBeCloseTo(legal.z, 5);
      // Attacking puck in its own half should advance forward (toward 0 from -3.4)
      expect(act!.z).toBeGreaterThan(s.players[1].z);
    }

    // Defensive check: puck far in opponent's half moving away -> bot stays defending near goal
    s.puck = { x: -1.2, z: 3.0, vx: -0.5, vz: 3.0 };
    const defView = airHockey3dGame.projectStateForPlayer(s, 'p1');
    const defAct = airHockey3dGame.computeBotAction(defView, 'p1', 'hard', rng, 200);
    expect(defAct!.z).toBeLessThan(-3.0);
  });
});
