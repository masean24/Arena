import { describe, expect, it } from 'vitest';
import { createMulberry32, type PlayerSlot } from '@arenaverse/game-sdk';
import * as congklakEntry from './index';
import {
  CONGKLAK_P0_LUMBUNG,
  CONGKLAK_P1_LUMBUNG,
  CONGKLAK_TOTAL_SEEDS,
  CONGKLAK_TURN_MS,
  MAX_SOW_STEPS,
  simulateSow,
  totalSeeds,
  type CongklakState,
} from './core';
import { congklakGame } from './bot';

const PLAYERS: PlayerSlot[] = [
  { playerId: 'p0', nickname: 'Sari', avatarConfig: '{}', isBot: false, seatIndex: 0 },
  { playerId: 'p1', nickname: 'Budi', avatarConfig: '{}', isBot: false, seatIndex: 1 },
];

describe('@arenaverse/game-congklak', () => {
  it('exports only pure TypeScript core and bot symbols from src/index.ts', () => {
    const keys = Object.keys(congklakEntry);
    expect(keys).toContain('congklakGame');
    expect(keys).toContain('computeCongklakBotAction');
    expect(keys).toContain('simulateSow');
    expect(keys).not.toContain('CongklakStage');
    expect(keys).not.toContain('CongklakScene3D');

    expect(congklakGame.id).toBe('congklak');
    expect(congklakGame.profile).toBe('turn-based');
    expect(congklakGame.tickRateHz).toBe(2);
    expect(congklakGame.minPlayers).toBe(2);
    expect(congklakGame.maxPlayers).toBe(2);
    expect(congklakGame.publicMaxPlayers).toBe(2);
    expect(congklakGame.rankedEnabled).toBe(true);
    expect(congklakGame.overflowPolicy).toBe('spectate-rotate');
  });

  it('initializes 7 seeds per small pit (98 total) and grants extra turn on own lumbung', () => {
    let state = congklakGame.createInitialState(PLAYERS, { seed: 42, locale: 'id', mode: 'party' }, 1000);
    expect(state.pits).toEqual([7, 7, 7, 7, 7, 7, 7, 0, 7, 7, 7, 7, 7, 7, 7, 0]);
    expect(totalSeeds(state.pits)).toBe(CONGKLAK_TOTAL_SEEDS);

    // Classic opening: P0 sows pit 0 (7 seeds -> drops into 1,2,3,4,5,6,7 -> lands in own lumbung!)
    state = congklakGame.applyAction(state, 'p0', { type: 'SOW', pitIndex: 0 }, 1500);
    expect(totalSeeds(state.pits)).toBe(CONGKLAK_TOTAL_SEEDS);
    expect(state.pits[0]).toBe(0);
    expect(state.pits[CONGKLAK_P0_LUMBUNG]).toBe(1);
    expect(state.currentTurnIndex).toBe(0); // extra turn!
    expect(state.lastEvent?.extraTurn).toBe(true);
    expect(state.lastEvent?.laps).toBe(1);
  });

  it('skips opponent lumbung and continues multi-lap Dakonan sowing', () => {
    // Test direct skip of P1 lumbung (15): P0 sows pit 6 with 9 seeds -> 7,8,9,10,11,12,13,14,0 (skips 15!)
    // Since landing on empty own pit 0 faces pit 14 (which just received 1 seed), it also triggers NEMBAK (+2 into P0 lumbung).
    const pits = new Array(16).fill(0);
    pits[6] = 9;
    pits[1] = 1; // keep game active on P0 side
    const res = simulateSow(pits, 0, 6);
    expect(res.pits[CONGKLAK_P1_LUMBUNG]).toBe(0); // MUST skip opponent store!
    expect(res.capturedCount).toBe(2); // landed on 0, captured 14 (1) + landing seed (1)
    expect(res.pits[CONGKLAK_P0_LUMBUNG]).toBe(3); // 1 sown + 2 captured
    expect(res.pits[0]).toBe(0);
    expect(res.pits[14]).toBe(0);
    expect(totalSeeds(res.pits)).toBe(10);

    // Multi-lap continuation: P0 starts pit 5 with 1 seed -> drops into 6 (now 3) -> scoops 3 -> drops into 7,8,9 (stops!)
    const multiPits = new Array(16).fill(0);
    multiPits[5] = 1;
    multiPits[6] = 2;
    multiPits[0] = 5;
    const multiRes = simulateSow(multiPits, 0, 5);
    expect(multiRes.laps).toBe(2);
    expect(multiRes.pits[5]).toBe(0);
    expect(multiRes.pits[6]).toBe(0);
    expect(multiRes.pits[CONGKLAK_P0_LUMBUNG]).toBe(1);
    expect(multiRes.pits[8]).toBe(1);
    expect(multiRes.pits[9]).toBe(1);
    expect(multiRes.extraTurn).toBe(false);
    expect(totalSeeds(multiRes.pits)).toBe(8);
  });

  it('executes NEMBAK opposite capture when landing in empty own small pit', () => {
    let state: CongklakState = congklakGame.createInitialState(PLAYERS, { seed: 7, locale: 'en', mode: 'ranked' }, 0);
    state.pits = [1, 1, 0, 0, 0, 0, 0, 10, 0, 0, 0, 0, 6, 0, 1, 10];
    const expectedTotal = totalSeeds(state.pits);

    state = congklakGame.applyAction(state, 'p0', { type: 'SOW', pitIndex: 1 }, 500);
    expect(state.phase).toBe('playing');
    expect(state.lastEvent?.capturedCount).toBe(7); // 6 opponent + 1 landing seed
    expect(state.lastEvent?.capturedPit).toBe(12);
    expect(state.lastEvent?.landingPit).toBe(2);
    expect(state.pits[2]).toBe(0);
    expect(state.pits[12]).toBe(0);
    expect(state.pits[CONGKLAK_P0_LUMBUNG]).toBe(17); // 10 + 7
    expect(state.currentTurnIndex).toBe(1); // turn passes after nembak
    expect(totalSeeds(state.pits)).toBe(expectedTotal);

    // No capture if landing in empty opponent pit
    const noCapPits = [1, 0, 0, 0, 0, 0, 2, 5, 0, 0, 0, 0, 4, 0, 1, 5];
    // P0 sows pit 6 (2 seeds -> drops into 7 and 8 (opponent empty pit)) -> NO capture!
    const noCap = simulateSow(noCapPits, 0, 6);
    expect(noCap.swept).toBe(false);
    expect(noCap.capturedCount).toBe(0);
    expect(noCap.pits[8]).toBe(1);
    expect(totalSeeds(noCap.pits)).toBe(18);
  });

  it('sweeps remaining seeds when a side empties and supports both wins and 49-49 ties', () => {
    // Win case (> 49)
    let winState = congklakGame.createInitialState(PLAYERS, { seed: 9, locale: 'en', mode: 'ranked' }, 0);
    winState.pits = [0, 0, 0, 0, 0, 0, 1, 52, 4, 3, 2, 1, 0, 0, 0, 35];
    expect(totalSeeds(winState.pits)).toBe(CONGKLAK_TOTAL_SEEDS);
    winState = congklakGame.applyAction(winState, 'p0', { type: 'SOW', pitIndex: 6 }, 100);
    expect(winState.phase).toBe('finished');
    expect(winState.pits[CONGKLAK_P0_LUMBUNG]).toBe(53);
    expect(winState.pits[CONGKLAK_P1_LUMBUNG]).toBe(45);
    expect(winState.lastEvent?.extraTurn).toBe(false); // game ended, no extra turn
    expect(totalSeeds(winState.pits)).toBe(CONGKLAK_TOTAL_SEEDS);
    const winOutcome = congklakGame.getOutcome(winState);
    expect(winOutcome?.rankings[0].playerId).toBe('p0');
    expect(winOutcome?.rankings[0].rank).toBe(1);
    expect(winOutcome?.rankings[1].rank).toBe(2);

    // Exact 49-49 tie case
    let tieState = congklakGame.createInitialState(PLAYERS, { seed: 10, locale: 'id', mode: 'party' }, 0);
    tieState.pits = [0, 0, 0, 0, 0, 0, 1, 48, 2, 0, 0, 0, 0, 0, 0, 47];
    expect(totalSeeds(tieState.pits)).toBe(CONGKLAK_TOTAL_SEEDS);
    tieState = congklakGame.applyAction(tieState, 'p0', { type: 'SOW', pitIndex: 6 }, 100);
    expect(tieState.phase).toBe('finished');
    expect(tieState.pits[CONGKLAK_P0_LUMBUNG]).toBe(49);
    expect(tieState.pits[CONGKLAK_P1_LUMBUNG]).toBe(49);
    const tieOutcome = congklakGame.getOutcome(tieState);
    expect(tieOutcome?.matchSummary.isTie).toBe(true);
    expect(tieOutcome?.rankings[0].rank).toBe(1);
    expect(tieOutcome?.rankings[1].rank).toBe(1);
  });

  it('rejects illegal moves (wrong turn, empty pit, out of range)', () => {
    const state = congklakGame.createInitialState(PLAYERS, { seed: 5, locale: 'en', mode: 'party' }, 0);
    state.pits[3] = 0;

    expect(congklakGame.validateAction(state, 'p1', { type: 'SOW', pitIndex: 0 }).ok).toBe(false);
    expect(congklakGame.validateAction(state, 'p0', { type: 'SOW', pitIndex: 3 }).ok).toBe(false);
    expect(congklakGame.validateAction(state, 'p0', { type: 'SOW', pitIndex: -1 }).ok).toBe(false);
    expect(congklakGame.validateAction(state, 'p0', { type: 'SOW', pitIndex: 7 }).ok).toBe(false);
    expect(congklakGame.validateAction(state, 'p0', { type: 'SOW', pitIndex: 0 }).ok).toBe(true);
  });

  it('throttles turn timer updates at 1Hz and auto-sows first non-empty pit on timeout', () => {
    let state = congklakGame.createInitialState(PLAYERS, { seed: 12, locale: 'en', mode: 'party' }, 10_000);
    // Move seeds from pits 0 & 1 into P0 lumbung to keep 98-seed invariant while forcing pit 2 as first legal move
    state.pits[CONGKLAK_P0_LUMBUNG] += state.pits[0] + state.pits[1];
    state.pits[0] = 0;
    state.pits[1] = 0;

    // Within same second (25.0s -> 24.7s still ceil=25s) -> exact same reference!
    const sameRef = congklakGame.tick!(state, 300, 10_300);
    expect(sameRef).toBe(state);

    // Cross second boundary (25.0s -> 23.9s ceil=24s) -> updates turnRemainingMs
    const updated = congklakGame.tick!(state, 1100, 11_100);
    expect(updated).not.toBe(state);
    expect(updated.turnRemainingMs).toBe(CONGKLAK_TURN_MS - 1100);

    // Timeout triggers auto-sow on pit 2
    const afterTimeout = congklakGame.tick!(updated, 25_000, 10_000 + CONGKLAK_TURN_MS + 10);
    expect(afterTimeout.moveNumber).toBe(1);
    expect(afterTimeout.lastEvent?.fromPit).toBe(2);
    expect(totalSeeds(afterTimeout.pits)).toBe(CONGKLAK_TOTAL_SEEDS);
  });

  it('completes deterministic bot-vs-bot matches while always conserving all 98 seeds', () => {
    const bots: PlayerSlot[] = [
      { playerId: 'b0', nickname: 'Naga', avatarConfig: '{}', isBot: true, botDifficulty: 'hard', seatIndex: 0 },
      { playerId: 'b1', nickname: 'Garuda', avatarConfig: '{}', isBot: true, botDifficulty: 'easy', seatIndex: 1 },
    ];
    let state = congklakGame.createInitialState(bots, { seed: 2026, locale: 'id', mode: 'solo' }, 0);
    const rng = createMulberry32(99);
    let safety = 0;

    while (state.phase === 'playing' && safety < 300) {
      const active = state.players[state.currentTurnIndex];
      const view = congklakGame.projectStateForPlayer(state, active.playerId);
      const action = congklakGame.computeBotAction(
        view,
        active.playerId,
        active.botDifficulty ?? 'medium',
        rng,
        safety * 500,
      );
      expect(action).not.toBeNull();
      state = congklakGame.applyAction(state, active.playerId, action!, safety * 500);
      expect(totalSeeds(state.pits)).toBe(CONGKLAK_TOTAL_SEEDS);
      safety += 1;
    }

    expect(state.phase).toBe('finished');
    const outcome = congklakGame.getOutcome(state);
    expect(outcome).not.toBeNull();
    expect(Number(outcome!.matchSummary.p0Score) + Number(outcome!.matchSummary.p1Score)).toBe(CONGKLAK_TOTAL_SEEDS);
  });

  it('respects MAX_SOW_STEPS safety cap without breaking seed conservation', () => {
    const bigPits = new Array(16).fill(10);
    bigPits[0] = 500;
    bigPits[CONGKLAK_P0_LUMBUNG] = 0;
    bigPits[CONGKLAK_P1_LUMBUNG] = 0;
    const before = totalSeeds(bigPits);

    const res = simulateSow(bigPits, 0, 0, MAX_SOW_STEPS);
    expect(res.hitSafetyCap).toBe(true);
    expect(res.steps).toBe(MAX_SOW_STEPS);
    expect(totalSeeds(res.pits)).toBe(before);
  });
});
