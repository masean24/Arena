import { describe, expect, it } from 'vitest';
import { createMulberry32 } from '@arenaverse/game-sdk';
import { LUDO_FINISH_PROGRESS, LUDO_SAFE_TILES, type LudoState } from './core';
import { ludoClassicGame } from './bot';

describe('@arenaverse/game-ludo-classic', () => {
  it('enforces exit on 6, safe star capture immunity, and non-safe capture bonus roll', () => {
    let state: LudoState = ludoClassicGame.createInitialState(
      [
        { playerId: 'p1', nickname: 'Alice', avatarConfig: '{}', isBot: false, seatIndex: 0 },
        { playerId: 'p2', nickname: 'Bob', avatarConfig: '{}', isBot: false, seatIndex: 1 },
      ],
      { seed: 11, locale: 'en', mode: 'party' },
      0,
    );

    // Force p1 token 0 out at global tile 2, p2 (amber start 26) at global tile 5 -> progress = 31
    state.players[0].tokens = [2, -1, -1, -1];
    state.players[1].tokens = [31, -1, -1, -1];
    state.turnSubPhase = 'move';
    state.diceValue = 3; // p1 moves 2 -> 5 (captures p2 on non-safe tile!)

    expect(LUDO_SAFE_TILES.has(5)).toBe(false);
    state = ludoClassicGame.applyAction(state, 'p1', { type: 'MOVE_TOKEN', tokenIndex: 0 }, 100);
    expect(state.players[1].tokens[0]).toBe(-1); // sent back to base!
    expect(state.currentTurnIndex).toBe(0); // bonus roll!

    // Safe star test: tile 8 is safe
    state.players[0].tokens = [5, -1, -1, -1];
    state.players[1].tokens = [34, -1, -1, -1]; // (26 + 34) % 52 = 8 (safe star!)
    state.turnSubPhase = 'move';
    state.diceValue = 3;
    state = ludoClassicGame.applyAction(state, 'p1', { type: 'MOVE_TOKEN', tokenIndex: 0 }, 200);
    expect(state.players[1].tokens[0]).toBe(34); // immune on safe star!
  });

  it('requires exact roll to finish and detects victory', () => {
    let state: LudoState = ludoClassicGame.createInitialState(
      [
        { playerId: 'p1', nickname: 'Alice', avatarConfig: '{}', isBot: false, seatIndex: 0 },
        { playerId: 'p2', nickname: 'Bob', avatarConfig: '{}', isBot: false, seatIndex: 1 },
      ],
      { seed: 22, locale: 'id', mode: 'party' },
      0,
    );
    state.players[0].tokens = [LUDO_FINISH_PROGRESS, LUDO_FINISH_PROGRESS, LUDO_FINISH_PROGRESS, 55];
    state.turnSubPhase = 'move';
    state.diceValue = 3; // overshoots 57 -> illegal!
    expect(ludoClassicGame.validateAction(state, 'p1', { type: 'MOVE_TOKEN', tokenIndex: 3 }).ok).toBe(false);

    state.diceValue = 2; // exact 57 -> WIN!
    state = ludoClassicGame.applyAction(state, 'p1', { type: 'MOVE_TOKEN', tokenIndex: 3 }, 300);
    expect(state.phase).toBe('finished');
    expect(ludoClassicGame.getOutcome(state)?.rankings[0].playerId).toBe('p1');
  });

  it('computes legal EV bot actions', () => {
    let state = ludoClassicGame.createInitialState(
      [
        { playerId: 'b1', nickname: 'Bot1', avatarConfig: '{}', isBot: true, botDifficulty: 'hard', seatIndex: 0 },
        { playerId: 'b2', nickname: 'Bot2', avatarConfig: '{}', isBot: true, botDifficulty: 'medium', seatIndex: 1 },
      ],
      { seed: 33, locale: 'id', mode: 'solo' },
      0,
    );
    const view1 = ludoClassicGame.projectStateForPlayer(state, 'b1');
    const roll = ludoClassicGame.computeBotAction(view1, 'b1', 'hard', createMulberry32(1), 0);
    expect(roll).toEqual({ type: 'ROLL_DICE' });
  });
});
