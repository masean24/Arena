import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { createMulberry32, type PlayerSlot } from '@arenaverse/game-sdk';
import {
  BASELINE_HALF_SPAN,
  BASELINE_OFFSET,
  BOARD_HALF,
  COIN_POINTS,
  COIN_RADIUS,
  FOUL_PENALTY,
  MAX_SHOT_SPEED,
  POCKETS,
  QUEEN_POINTS,
  STRIKER_RADIUS,
  TURN_DURATION_MS,
  getStrikerPositionForBaseline,
  karambol3dGame,
} from './index';

const TWO_PLAYERS: PlayerSlot[] = [
  { playerId: 'p0', nickname: 'Raka', avatarConfig: '{}', isBot: false, seatIndex: 0 },
  { playerId: 'p1', nickname: 'Sinta', avatarConfig: '{}', isBot: true, botDifficulty: 'hard', seatIndex: 1 },
];

const FOUR_PLAYERS: PlayerSlot[] = [
  { playerId: 'p0', nickname: 'South', avatarConfig: '{}', isBot: false, seatIndex: 0 },
  { playerId: 'p1', nickname: 'North', avatarConfig: '{}', isBot: true, botDifficulty: 'medium', seatIndex: 1 },
  { playerId: 'p2', nickname: 'West', avatarConfig: '{}', isBot: true, botDifficulty: 'easy', seatIndex: 2 },
  { playerId: 'p3', nickname: 'East', avatarConfig: '{}', isBot: true, botDifficulty: 'hard', seatIndex: 3 },
];

function settleSimulation(initial: ReturnType<typeof karambol3dGame.createInitialState>) {
  let s = initial;
  let now = 1000;
  for (let i = 0; i < 120 && s.phase === 'simulating'; i += 1) {
    now += 50;
    s = karambol3dGame.tick!(s, 50, now);
  }
  return { state: s, now };
}

describe('@arenaverse/game-karambol-3d', () => {
  it('keeps index.ts pure TS with no client/scene-3d/react/three imports and valid metadata', () => {
    const dir = dirname(fileURLToPath(import.meta.url));
    const indexSrc = readFileSync(resolve(dir, 'index.ts'), 'utf8');
    expect(indexSrc).not.toMatch(/client|scene-3d|react|three/i);

    expect(karambol3dGame.id).toBe('karambol-3d');
    expect(karambol3dGame.profile).toBe('realtime-tick');
    expect(karambol3dGame.tickRateHz).toBe(20);
    expect(karambol3dGame.minPlayers).toBe(2);
    expect(karambol3dGame.maxPlayers).toBe(4);
    expect(karambol3dGame.publicMaxPlayers).toBe(4);
    expect(karambol3dGame.rankedEnabled).toBe(true);
    expect(karambol3dGame.overflowPolicy).toBe('spectate-rotate');
  });

  it('racks 19 non-overlapping center coins with 1 Red Queen + 6 inner + 12 outer', () => {
    const s = karambol3dGame.createInitialState(
      TWO_PLAYERS,
      { seed: 101, locale: 'en', mode: 'party' },
      0,
    );
    expect(s.coins).toHaveLength(19);
    const queen = s.coins.find((c) => c.kind === 'queen')!;
    expect(queen).toBeDefined();
    expect(queen.x).toBe(0);
    expect(queen.z).toBe(0);
    expect(queen.points).toBe(QUEEN_POINTS);

    const whites = s.coins.filter((c) => c.kind === 'white');
    const blacks = s.coins.filter((c) => c.kind === 'black');
    expect(whites).toHaveLength(9);
    expect(blacks).toHaveLength(9);

    for (let i = 0; i < s.coins.length; i += 1) {
      for (let j = i + 1; j < s.coins.length; j += 1) {
        const d = Math.hypot(s.coins[i].x - s.coins[j].x, s.coins[i].z - s.coins[j].z);
        expect(d).toBeGreaterThanOrEqual(COIN_RADIUS * 2 - 0.001);
      }
    }
  });

  it('clamps striker baseline positions and rotates baselines across 2-4 seats', () => {
    let s2 = karambol3dGame.createInitialState(
      TWO_PLAYERS,
      { seed: 1, locale: 'id', mode: 'party' },
      0,
    );
    expect(s2.players[0].baselineSide).toBe('south');
    expect(s2.players[1].baselineSide).toBe('north');
    expect(s2.striker.z).toBeCloseTo(BASELINE_OFFSET, 4);

    // Clamps extreme positive & negative offsets
    s2 = karambol3dGame.applyAction(s2, 'p0', { type: 'POSITION_STRIKER', offset: 99 }, 50);
    expect(s2.striker.x).toBeCloseTo(BASELINE_HALF_SPAN, 4);
    expect(s2.striker.offset).toBeCloseTo(BASELINE_HALF_SPAN, 4);

    s2 = karambol3dGame.applyAction(s2, 'p0', { type: 'POSITION_STRIKER', offset: -42 }, 60);
    expect(s2.striker.x).toBeCloseTo(-BASELINE_HALF_SPAN, 4);

    // Rejects wrong-turn and invalid values
    expect(karambol3dGame.validateAction(s2, 'p1', { type: 'POSITION_STRIKER', offset: 0 }).ok).toBe(false);
    expect(karambol3dGame.validateAction(s2, 'p0', { type: 'POSITION_STRIKER', offset: Number.NaN }).ok).toBe(false);
    expect(karambol3dGame.validateAction(s2, 'spectator', { type: 'STRIKE', angle: 0, power: 0.5 }).ok).toBe(false);

    // 4-player baselines: south, north, west, east
    const s4 = karambol3dGame.createInitialState(
      FOUR_PLAYERS,
      { seed: 2, locale: 'en', mode: 'ranked' },
      0,
    );
    expect(s4.players.map((p) => p.baselineSide)).toEqual(['south', 'north', 'west', 'east']);
    expect(getStrikerPositionForBaseline('west', 1.2)).toEqual({ x: -BASELINE_OFFSET, z: 1.2 });
    expect(getStrikerPositionForBaseline('east', 1.2)).toEqual({ x: BASELINE_OFFSET, z: -1.2 });
  });

  it('simulates striker-coin elastic collision, wall bounce, and friction stop', () => {
    let s = karambol3dGame.createInitialState(
      TWO_PLAYERS,
      { seed: 7, locale: 'en', mode: 'party' },
      0,
    );
    // Clear all coins except one directly ahead of striker
    s.coins = s.coins.slice(0, 1);
    s.coins[0].x = 0;
    s.coins[0].z = 0;

    // Strike straight north at high power (clamped above 1.0 -> 1.0)
    s = karambol3dGame.applyAction(s, 'p0', { type: 'STRIKE', angle: -Math.PI / 2, power: 1.5 }, 100);
    expect(s.phase).toBe('simulating');
    expect(Math.hypot(s.striker.vx, s.striker.vz)).toBeCloseTo(MAX_SHOT_SPEED, 3);

    const { state: end } = settleSimulation(s);
    expect(end.hitCount).toBeGreaterThan(0);
    expect(end.wallHitCount).toBeGreaterThan(0);
    expect(end.phase).toBe('aiming');
    expect(end.striker.vx).toBe(0);
    expect(end.striker.vz).toBe(0);
    // Striker and coin stayed strictly within board limits
    expect(Math.abs(end.coins[0].x)).toBeLessThanOrEqual(BOARD_HALF - COIN_RADIUS + 0.001);
    expect(Math.abs(end.coins[0].z)).toBeLessThanOrEqual(BOARD_HALF - COIN_RADIUS + 0.001);
  });

  it('scores +10 for regular coin and grants an extra turn', () => {
    let s = karambol3dGame.createInitialState(
      TWO_PLAYERS,
      { seed: 11, locale: 'en', mode: 'party' },
      0,
    );
    // Keep 2 coins so game does not finish immediately
    const c0 = { ...s.coins[1], x: -2.5, z: -2.5, pocketed: false };
    const c1 = { ...s.coins[2], x: 1.5, z: 0.5, pocketed: false };
    s.coins = [c0, c1];
    s.striker.x = -0.5;
    s.striker.z = -0.5;

    const pocket = POCKETS[0];
    const angle = Math.atan2(pocket.z - s.striker.z, pocket.x - s.striker.x);
    s = karambol3dGame.applyAction(s, 'p0', { type: 'STRIKE', angle, power: 0.48 }, 100);

    const { state: end } = settleSimulation(s);
    expect(end.coins[0].pocketed).toBe(true);
    expect(end.pocketCount).toBe(1);
    expect(end.foulCount).toBe(0);
    expect(end.players[0].score).toBe(COIN_POINTS);
    expect(end.players[0].coinsPocketed).toBe(1);
    expect(end.currentSeat).toBe(0); // extra turn granted!
    expect(end.lastEvent?.kind).toBe('pocket');
    expect(end.lastEvent?.extraTurn).toBe(true);
  });

  it('scores +30 for pocketing the Red Queen and grants an extra turn', () => {
    let s = karambol3dGame.createInitialState(
      TWO_PLAYERS,
      { seed: 12, locale: 'en', mode: 'party' },
      0,
    );
    const queen = { ...s.coins[0], x: 2.5, z: -2.5, pocketed: false };
    const other = { ...s.coins[1], x: -1.2, z: 1.2, pocketed: false };
    s.coins = [queen, other];
    s.striker.x = 0.5;
    s.striker.z = -0.5;

    const trPocket = POCKETS[1];
    const angle = Math.atan2(trPocket.z - s.striker.z, trPocket.x - s.striker.x);
    s = karambol3dGame.applyAction(s, 'p0', { type: 'STRIKE', angle, power: 0.48 }, 100);

    const { state: end } = settleSimulation(s);
    expect(end.coins[0].pocketed).toBe(true);
    expect(end.foulCount).toBe(0);
    expect(end.players[0].score).toBe(QUEEN_POINTS);
    expect(end.players[0].queenPocketed).toBe(true);
    expect(end.currentSeat).toBe(0);
    expect(end.lastEvent?.kind).toBe('queen');
  });

  it('penalizes striker foul with -10 pts and ends turn even if a coin also drops', () => {
    let s = karambol3dGame.createInitialState(
      TWO_PLAYERS,
      { seed: 13, locale: 'en', mode: 'party' },
      0,
    );
    const c0 = { ...s.coins[1], x: -3.0, z: 3.0, pocketed: false };
    const c1 = { ...s.coins[2], x: 0.5, z: -0.5, pocketed: false };
    s.coins = [c0, c1];
    s.striker.x = -2.3;
    s.striker.z = 2.3;

    const blPocket = POCKETS[2];
    const angle = Math.atan2(blPocket.z - s.striker.z, blPocket.x - s.striker.x);
    // Strong shot knocks coin in AND drives striker right into the pocket
    s = karambol3dGame.applyAction(s, 'p0', { type: 'STRIKE', angle, power: 0.9 }, 100);

    const { state: end } = settleSimulation(s);
    expect(end.foulCount).toBe(1);
    expect(end.lastEvent?.kind).toBe('foul');
    expect(end.currentSeat).toBe(1); // turn passed to seat 1!
    // Coin gave +10 and foul deducted -10 -> 0 net (or -10 if no coin dropped)
    expect(end.players[0].score).toBe(end.coins[0].pocketed ? 0 : -FOUL_PENALTY);

    // Also test pure striker foul with zero coins near pocket
    let sPure = karambol3dGame.createInitialState(
      TWO_PLAYERS,
      { seed: 14, locale: 'en', mode: 'party' },
      0,
    );
    sPure.coins = [{ ...sPure.coins[1], x: 0, z: 0, pocketed: false }];
    sPure.striker.x = -2.9;
    sPure.striker.z = 2.9;
    const pureAngle = Math.atan2(blPocket.z - sPure.striker.z, blPocket.x - sPure.striker.x);
    sPure = karambol3dGame.applyAction(sPure, 'p0', { type: 'STRIKE', angle: pureAngle, power: 0.35 }, 100);
    const { state: pureEnd } = settleSimulation(sPure);
    expect(pureEnd.foulCount).toBe(1);
    expect(pureEnd.players[0].score).toBe(-FOUL_PENALTY);
    expect(pureEnd.currentSeat).toBe(1);
  });

  it('transitions to finished when all coins are cleared and returns ranked outcome', () => {
    let s = karambol3dGame.createInitialState(
      TWO_PLAYERS,
      { seed: 15, locale: 'en', mode: 'ranked' },
      0,
    );
    // Give seat 1 a prior score of 10 so Queen (+30) makes seat 0 win
    s.players[1].score = 10;
    s.coins = [{ ...s.coins[0], x: 2.5, z: 2.5, pocketed: false }];
    s.striker.x = 0.5;
    s.striker.z = 0.5;

    const brPocket = POCKETS[3];
    const angle = Math.atan2(brPocket.z - s.striker.z, brPocket.x - s.striker.x);
    s = karambol3dGame.applyAction(s, 'p0', { type: 'STRIKE', angle, power: 0.48 }, 100);

    const { state: end } = settleSimulation(s);
    expect(end.phase).toBe('finished');
    expect(end.winnerId).toBe('p0');
    const outcome = karambol3dGame.getOutcome(end);
    expect(outcome).not.toBeNull();
    expect(outcome!.rankings[0]).toMatchObject({ playerId: 'p0', rank: 1, score: QUEEN_POINTS });
    expect(outcome!.rankings[1]).toMatchObject({ playerId: 'p1', rank: 2, score: 10 });
  });

  it('computes valid ghost-ball bot shots across easy, medium, and hard difficulties', () => {
    let s = karambol3dGame.createInitialState(
      TWO_PLAYERS,
      { seed: 99, locale: 'en', mode: 'party' },
      0,
    );
    // Make it bot p1's turn with a clean shot at the Queen toward a bottom pocket
    s.currentSeat = 1;
    s.striker = {
      ...s.striker,
      ...getStrikerPositionForBaseline('north', 0),
      offset: 0,
      baselineSide: 'north',
    };
    s.coins = [{ ...s.coins[0], x: 2.2, z: 2.2, pocketed: false }];

    for (const difficulty of ['easy', 'medium', 'hard'] as const) {
      const rng = createMulberry32(12345);
      const view = karambol3dGame.projectStateForPlayer(s, 'p1');
      const act1 = karambol3dGame.computeBotAction(view, 'p1', difficulty, rng, 100);
      expect(act1).not.toBeNull();
      expect(karambol3dGame.validateAction(s, 'p1', act1!).ok).toBe(true);

      let sNext = karambol3dGame.applyAction(s, 'p1', act1!, 100);
      if (act1!.type === 'POSITION_STRIKER') {
        const view2 = karambol3dGame.projectStateForPlayer(sNext, 'p1');
        const act2 = karambol3dGame.computeBotAction(view2, 'p1', difficulty, rng, 800);
        expect(act2).not.toBeNull();
        expect(act2!.type).toBe('STRIKE');
        expect(karambol3dGame.validateAction(sNext, 'p1', act2!).ok).toBe(true);
        if (act2 && act2.type === 'STRIKE') {
          expect(Number.isFinite(act2.angle)).toBe(true);
          expect(act2.power).toBeGreaterThanOrEqual(0.15);
          expect(act2.power).toBeLessThanOrEqual(1.0);
          sNext = karambol3dGame.applyAction(sNext, 'p1', act2, 800);
          expect(sNext.phase).toBe('simulating');
        }
      }
    }
  });

  it('auto-advances turn on 25s aiming timeout and protects projection rounding', () => {
    let s = karambol3dGame.createInitialState(
      FOUR_PLAYERS,
      { seed: 77, locale: 'id', mode: 'party' },
      1000,
    );
    expect(s.currentSeat).toBe(0);
    s = karambol3dGame.tick!(s, 50, 1000 + TURN_DURATION_MS + 10);
    expect(s.currentSeat).toBe(1);
    expect(s.lastEvent?.kind).toBe('timeout');
    expect(s.striker.baselineSide).toBe('north');
    expect(s.striker.x).toBeCloseTo(0, 3);
    expect(Math.abs(s.striker.z)).toBeLessThanOrEqual(BOARD_HALF - STRIKER_RADIUS);

    const specView = karambol3dGame.projectStateForPlayer(s, null);
    expect(specView.viewerSeat).toBeNull();
    expect(specView.remainingCoins).toBe(19);
    expect(specView.queenRemaining).toBe(true);
  });
});
