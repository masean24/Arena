import { describe, expect, it } from 'vitest';
import { createMulberry32 } from '@arenaverse/game-sdk';
import { knockoutArena3dGame } from './bot';
import type { KnockoutState } from './core';

function advance(state: KnockoutState, totalMs: number, stepMs = 100): KnockoutState {
  let cur = state;
  const steps = Math.ceil(totalMs / stepMs);
  for (let i = 0; i < steps; i += 1) {
    cur = knockoutArena3dGame.tick!(cur, stepMs, (i + 1) * stepMs);
  }
  return cur;
}

describe('@arenaverse/game-knockout-arena-3d', () => {
  it('spawns 37 hex tiles and cracks/drops tiles under grounded players', () => {
    let state = knockoutArena3dGame.createInitialState(
      [
        { playerId: 'p1', nickname: 'Alice', avatarConfig: '{}', isBot: false, seatIndex: 0 },
        { playerId: 'p2', nickname: 'Bob', avatarConfig: '{}', isBot: false, seatIndex: 1 },
      ],
      { seed: 10, locale: 'id', mode: 'party' },
      0,
    );
    expect(state.hexTiles.length).toBe(37);
    state = advance(state, 3100);
    expect(state.phase).toBe('playing');

    // Place p1 squarely on center hex (0,0) and tick past crackMs (680ms)
    state.players[0].x = 0;
    state.players[0].z = 0;
    state.players[0].y = 0;
    state.players[0].vy = 0;
    state = advance(state, 1000, 50);
    const center = state.hexTiles.find((t) => t.id === '0,0')!;
    expect(center.cracking).toBe(true);
    expect(center.fallen).toBe(true);
  });

  it('clamps anti-speed-hack inputs and eliminates fallen players into Stage 2 Bumper Ring', () => {
    let state = knockoutArena3dGame.createInitialState(
      [
        { playerId: 'p1', nickname: 'Alice', avatarConfig: '{}', isBot: false, seatIndex: 0 },
        { playerId: 'p2', nickname: 'Bob', avatarConfig: '{}', isBot: false, seatIndex: 1 },
      ],
      { seed: 20, locale: 'en', mode: 'public' },
      0,
    );
    state = advance(state, 3100);
    state = knockoutArena3dGame.applyAction(state, 'p1', { type: 'INPUT', moveX: 999, moveZ: 999 }, 3150);
    expect(Math.hypot(state.players[0].input.moveX, state.players[0].input.moveZ)).toBeCloseTo(1);

    // Drop p2 below elimination plane
    state.players[1].y = -5;
    state = knockoutArena3dGame.tick!(state, 50, 3200);
    expect(state.players[1].alive).toBe(false);
    expect(state.phase).toBe('round_summary');

    // Advance past summary into Stage 2 Bumper Ring
    state = advance(state, 3800);
    expect(state.stage).toBe('bumper_ring');
    expect(state.stageNumber).toBe(2);
    const startR = state.arenaRadius;
    state = advance(state, 5000);
    expect(state.arenaRadius).toBeLessThan(startR);
  });

  it('produces valid normalized steering bot actions in both stages', () => {
    let state = knockoutArena3dGame.createInitialState(
      [
        { playerId: 'b1', nickname: 'Bot1', avatarConfig: '{}', isBot: true, botDifficulty: 'hard', seatIndex: 0 },
        { playerId: 'b2', nickname: 'Bot2', avatarConfig: '{}', isBot: true, botDifficulty: 'medium', seatIndex: 1 },
      ],
      { seed: 30, locale: 'id', mode: 'solo' },
      0,
    );
    state = advance(state, 3100);
    const a1 = knockoutArena3dGame.computeBotAction(
      knockoutArena3dGame.projectStateForPlayer(state, 'b1'),
      'b1',
      'hard',
      createMulberry32(5),
      3200,
    );
    expect(a1?.type).toBe('INPUT');
    expect(Math.hypot(a1!.moveX, a1!.moveZ)).toBeLessThanOrEqual(1.01);
  });

  it('prevents high-speed downward landing from tunneling through intact ground', () => {
    let state = knockoutArena3dGame.createInitialState(
      [
        { playerId: 'p1', nickname: 'Alice', avatarConfig: '{}', isBot: false, seatIndex: 0 },
        { playerId: 'p2', nickname: 'Bob', avatarConfig: '{}', isBot: false, seatIndex: 1 },
      ],
      { seed: 40, locale: 'en', mode: 'party' },
      0,
    );
    state = advance(state, 3100);

    // High-speed fall from y = 0.6 with vy = -30 over 50ms would pass to y = -0.9 without prevY check
    state.players[0].x = 0;
    state.players[0].z = 0;
    state.players[0].y = 0.6;
    state.players[0].vy = -30;
    state.players[0].grounded = false;

    state = knockoutArena3dGame.tick!(state, 50, 3200);
    expect(state.players[0].y).toBe(0);
    expect(state.players[0].vy).toBe(0);
    expect(state.players[0].grounded).toBe(true);
    expect(state.players[0].alive).toBe(true);
  });
});
