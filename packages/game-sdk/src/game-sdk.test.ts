import { describe, expect, it } from 'vitest';
import { createMulberry32, shuffleDeterministic } from './prng';
import { resolveSpherePlane, resolveSphereSphere, vec3 } from './physics-3d';
import { warmupBlitzGame } from './warmup-blitz';

describe('@arenaverse/game-sdk', () => {
  it('generates deterministic PRNG sequences and shuffles', () => {
    const a = createMulberry32(42);
    const b = createMulberry32(42);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);

    const shuffledA = shuffleDeterministic([1, 2, 3, 4, 5], createMulberry32(99));
    const shuffledB = shuffleDeterministic([1, 2, 3, 4, 5], createMulberry32(99));
    expect(shuffledA).toEqual(shuffledB);
  });

  it('resolves deterministic 3D sphere collisions', () => {
    const ball = { pos: vec3(0, 0.4, 0), vel: vec3(0, -5, 0), radius: 0.5 };
    const hitPlane = resolveSpherePlane(ball, vec3(0, 0, 0), vec3(0, 1, 0), 0.8);
    expect(hitPlane).toBe(true);
    expect(ball.pos.y).toBeCloseTo(0.5);
    expect(ball.vel.y).toBeCloseTo(4);

    const s1 = { pos: vec3(0, 0, 0), vel: vec3(3, 0, 0), radius: 1, mass: 1 };
    const s2 = { pos: vec3(1.5, 0, 0), vel: vec3(-1, 0, 0), radius: 1, mass: 1 };
    expect(resolveSphereSphere(s1, s2, 1)).toBe(true);
    expect(s1.vel.x).toBeLessThan(0);
    expect(s2.vel.x).toBeGreaterThan(0);
  });

  it('isolates secret bonus colors strictly per player in projectStateForPlayer', () => {
    const players = [
      { playerId: 'p1', nickname: 'Alice', avatarConfig: '{}', isBot: false, seatIndex: 0 },
      { playerId: 'p2', nickname: 'Bob', avatarConfig: '{}', isBot: false, seatIndex: 1 },
    ];
    let state = warmupBlitzGame.createInitialState(players, { seed: 777, locale: 'id', mode: 'party' }, 1000);
    const viewP1 = warmupBlitzGame.projectStateForPlayer(state, 'p1');
    const viewP2 = warmupBlitzGame.projectStateForPlayer(state, 'p2');
    const viewSpec = warmupBlitzGame.projectStateForPlayer(state, null);

    expect(viewP1.mySecretBonusColor).toBe(state.players[0].secretBonusColor);
    expect(viewP2.mySecretBonusColor).toBe(state.players[1].secretBonusColor);
    expect(viewSpec.mySecretBonusColor).toBeNull();

    // Ensure opponent secretBonusColor is never leaked in serialized public player list
    expect('secretBonusColor' in viewP1.players[1]).toBe(false);
    expect('secretBonusColor' in viewP2.players[0]).toBe(false);
    expect(JSON.stringify(viewSpec)).not.toContain('secretBonusColor');

    // Countdown transitions to active, hit scores and advances round
    state = warmupBlitzGame.tick!(state, 3000, 4000);
    expect(state.phase).toBe('active');
    const targetPad = state.activePadIndex;
    const beforeRound = state.roundNumber;
    state = warmupBlitzGame.applyAction(state, 'p1', { type: 'HIT_PAD', padIndex: targetPad, roundNumber: beforeRound }, 4100);
    expect(state.players[0].score).toBeGreaterThanOrEqual(100);
    expect(state.roundNumber).toBe(beforeRound + 1);

    // Finish round after remaining time elapses
    state = warmupBlitzGame.tick!(state, 20000, 24100);
    expect(state.phase).toBe('finished');
    const outcome = warmupBlitzGame.getOutcome(state);
    expect(outcome?.rankings[0].playerId).toBe('p1');
  });

  it('produces deterministic legal bot actions', () => {
    const state = warmupBlitzGame.createInitialState(
      [{ playerId: 'bot1', nickname: 'Bot', avatarConfig: '{}', isBot: true, botDifficulty: 'hard', seatIndex: 0 }],
      { seed: 123, locale: 'en', mode: 'solo' },
      0,
    );
    const active = warmupBlitzGame.tick!(state, 3000, 3000);
    const view = warmupBlitzGame.projectStateForPlayer(active, 'bot1');
    const action = warmupBlitzGame.computeBotAction(view, 'bot1', 'hard', createMulberry32(5), 3500);
    expect(action).not.toBeNull();
    expect(action!.type).toBe('HIT_PAD');
    expect(action!.roundNumber).toBe(active.roundNumber);
  });

  it('prevents bots from sniping immediately after countdown ends or round advances', () => {
    let state = warmupBlitzGame.createInitialState(
      [{ playerId: 'bot1', nickname: 'Bot', avatarConfig: '{}', isBot: true, botDifficulty: 'medium', seatIndex: 0 }],
      { seed: 321, locale: 'en', mode: 'solo' },
      1000,
    );
    state = warmupBlitzGame.tick!(state, 3000, 4000);
    let view = warmupBlitzGame.projectStateForPlayer(state, 'bot1');
    expect(view.roundStartedAt).toBe(4000);

    // At t=0 after countdown starts, all difficulties must wait
    expect(warmupBlitzGame.computeBotAction(view, 'bot1', 'easy', createMulberry32(1), 4000)).toBeNull();
    expect(warmupBlitzGame.computeBotAction(view, 'bot1', 'medium', createMulberry32(1), 4000)).toBeNull();
    expect(warmupBlitzGame.computeBotAction(view, 'bot1', 'hard', createMulberry32(1), 4000)).toBeNull();

    // Right before each threshold -> still null; at threshold -> acts
    expect(warmupBlitzGame.computeBotAction(view, 'bot1', 'hard', createMulberry32(1), 4259)).toBeNull();
    expect(warmupBlitzGame.computeBotAction(view, 'bot1', 'hard', createMulberry32(1), 4260)).not.toBeNull();
    expect(warmupBlitzGame.computeBotAction(view, 'bot1', 'medium', createMulberry32(1), 4419)).toBeNull();
    expect(warmupBlitzGame.computeBotAction(view, 'bot1', 'medium', createMulberry32(1), 4420)).not.toBeNull();
    expect(warmupBlitzGame.computeBotAction(view, 'bot1', 'easy', createMulberry32(1), 4649)).toBeNull();
    expect(warmupBlitzGame.computeBotAction(view, 'bot1', 'easy', createMulberry32(1), 4650)).not.toBeNull();

    // Round advance resets roundStartedAt
    state = warmupBlitzGame.applyAction(
      state,
      'bot1',
      { type: 'HIT_PAD', padIndex: state.activePadIndex, roundNumber: state.roundNumber },
      5000,
    );
    view = warmupBlitzGame.projectStateForPlayer(state, 'bot1');
    expect(view.roundStartedAt).toBe(5000);
    expect(warmupBlitzGame.computeBotAction(view, 'bot1', 'hard', createMulberry32(2), 5000)).toBeNull();
    expect(warmupBlitzGame.computeBotAction(view, 'bot1', 'hard', createMulberry32(2), 5260)).not.toBeNull();
  });
});
