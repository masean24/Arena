import { describe, expect, it } from 'vitest';
import { createMulberry32, type PlayerSlot } from '@arenaverse/game-sdk';
import * as rootExports from './index';
import {
  buildDominoDeck,
  DOMINO_TURN_MS,
  handPipSum,
  isDoubleTile,
  tilePipSum,
  type DominoGapleState,
  type DominoTile,
} from './core';
import { dominoGapleGame } from './bot';

function makePlayers(count: number, allBots = false): PlayerSlot[] {
  return Array.from({ length: count }, (_, idx) => ({
    playerId: `p${idx}`,
    nickname: `Player ${idx + 1}`,
    avatarConfig: JSON.stringify({ shellColor: '#00C2FF', visorStyle: 'happy', accessory: 'none', backdrop: '#172542' }),
    isBot: allBots || idx > 0,
    botDifficulty: (['easy', 'medium', 'hard', 'hard'] as const)[idx % 4],
    seatIndex: idx,
  }));
}

function makeTile(a: number, b: number): DominoTile {
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  return { id: `d-${lo}-${hi}`, a: lo, b: hi };
}

describe('@arenaverse/game-domino-gaple', () => {
  it('keeps src/index.ts pure with zero React/client exports', () => {
    expect('DominoGapleStage' in rootExports).toBe(false);
    expect('DominoGapleScene3D' in rootExports).toBe(false);
    expect('dominoGapleGame' in rootExports).toBe(true);
    expect('buildDominoDeck' in rootExports).toBe(true);
    expect('getMatchingSides' in rootExports).toBe(true);
    expect('computeDominoBotAction' in rootExports).toBe(true);
  });

  it('builds a unique 28-tile double-six domino deck with canonical a <= b IDs', () => {
    const deck = buildDominoDeck();
    expect(deck).toHaveLength(28);
    const ids = new Set(deck.map((t) => t.id));
    expect(ids.size).toBe(28);
    for (const tile of deck) {
      expect(tile.a).toBeGreaterThanOrEqual(0);
      expect(tile.b).toBeLessThanOrEqual(6);
      expect(tile.a).toBeLessThanOrEqual(tile.b);
      expect(tile.id).toBe(`d-${tile.a}-${tile.b}`);
    }
    const doubles = deck.filter(isDoubleTile);
    expect(doubles).toHaveLength(7);
  });

  it('deals 7 tiles per player for 2p/3p/4p and puts remainder in boneyard', () => {
    for (const count of [2, 3, 4]) {
      const state = dominoGapleGame.createInitialState(
        makePlayers(count),
        { seed: 100 + count, locale: 'id', mode: 'party' },
        1000,
      );
      expect(state.players).toHaveLength(count);
      for (const p of state.players) {
        expect(p.hand).toHaveLength(7);
      }
      expect(state.boneyard).toHaveLength(28 - count * 7);

      // Total unique tiles across hands + boneyard = 28
      const allIds = new Set([
        ...state.players.flatMap((p) => p.hand.map((t) => t.id)),
        ...state.boneyard.map((t) => t.id),
      ]);
      expect(allIds.size).toBe(28);
    }
  });

  it('selects the highest double as opening lead (or highest pip sum if no double dealt)', () => {
    const state = dominoGapleGame.createInitialState(
      makePlayers(4),
      { seed: 42, locale: 'en', mode: 'ranked' },
      0,
    );
    const openingOwner = state.players[state.currentTurnIndex];
    expect(state.mustPlayOpeningTileId).toBe('d-6-6'); // In 4p, all 28 tiles dealt so 6-6 is always present
    expect(openingOwner.hand.some((t) => t.id === 'd-6-6')).toBe(true);

    // Opening player cannot pass, draw, or play a different tile
    expect(dominoGapleGame.validateAction(state, openingOwner.playerId, { type: 'PASS' }).ok).toBe(false);
    const otherTile = openingOwner.hand.find((t) => t.id !== 'd-6-6')!;
    expect(
      dominoGapleGame.validateAction(state, openingOwner.playerId, {
        type: 'PLAY_TILE',
        tileId: otherTile.id,
        side: 'right',
      }).ok,
    ).toBe(false);
    expect(
      dominoGapleGame.validateAction(state, openingOwner.playerId, {
        type: 'PLAY_TILE',
        tileId: 'd-6-6',
        side: 'right',
      }).ok,
    ).toBe(true);

    // Also test a seed in 2p where if no double were dealt, highest pip sum opens (we verify rule invariant across 50 seeds)
    for (let seed = 1; seed <= 50; seed += 1) {
      const s = dominoGapleGame.createInitialState(
        makePlayers(2),
        { seed, locale: 'en', mode: 'solo' },
        0,
      );
      const dealt = s.players.flatMap((p) => p.hand);
      const doubles = dealt.filter(isDoubleTile).sort((x, y) => y.a - x.a);
      if (doubles.length > 0) {
        expect(s.mustPlayOpeningTileId).toBe(doubles[0].id);
      } else {
        const highest = [...dealt].sort((x, y) => tilePipSum(y) - tilePipSum(x) || y.b - x.b)[0];
        expect(s.mustPlayOpeningTileId).toBe(highest.id);
      }
    }
  });

  it('orients left and right plays so matching pips always touch the chain end', () => {
    const base = dominoGapleGame.createInitialState(
      makePlayers(2),
      { seed: 7, locale: 'en', mode: 'party' },
      0,
    );
    const state: DominoGapleState = {
      ...base,
      currentTurnIndex: 0,
      mustPlayOpeningTileId: null,
      chain: [{ id: 'd-3-5', left: 3, right: 5, isDouble: false, playedBy: 'p1' }],
      leftEnd: 3,
      rightEnd: 5,
      players: [
        { ...base.players[0], hand: [makeTile(1, 3), makeTile(4, 5), makeTile(2, 6)] },
        { ...base.players[1], hand: [makeTile(0, 1)] },
      ],
      boneyard: [],
    };

    // Unmatching tile rejected
    expect(
      dominoGapleGame.validateAction(state, 'p0', { type: 'PLAY_TILE', tileId: 'd-2-6', side: 'left' }).ok,
    ).toBe(false);

    // Tile [1|3] played to LEFT (end 3) -> oriented left=1, right=3
    const afterLeft = dominoGapleGame.applyAction(
      state,
      'p0',
      { type: 'PLAY_TILE', tileId: 'd-1-3', side: 'left' },
      100,
    );
    expect(afterLeft.leftEnd).toBe(1);
    expect(afterLeft.rightEnd).toBe(5);
    expect(afterLeft.chain[0]).toMatchObject({ id: 'd-1-3', left: 1, right: 3 });

    // Tile [4|5] played to RIGHT (end 5) -> oriented left=5, right=4
    const afterRight = dominoGapleGame.applyAction(
      state,
      'p0',
      { type: 'PLAY_TILE', tileId: 'd-4-5', side: 'right' },
      100,
    );
    expect(afterRight.leftEnd).toBe(3);
    expect(afterRight.rightEnd).toBe(4);
    expect(afterRight.chain[afterRight.chain.length - 1]).toMatchObject({
      id: 'd-4-5',
      left: 5,
      right: 4,
    });
  });

  it('enforces boneyard DRAW_TILE vs PASS rules strictly', () => {
    const base = dominoGapleGame.createInitialState(
      makePlayers(2),
      { seed: 9, locale: 'id', mode: 'party' },
      0,
    );

    // Case 1: player HAS a legal play -> neither DRAW_TILE nor PASS allowed
    const playableState: DominoGapleState = {
      ...base,
      currentTurnIndex: 0,
      mustPlayOpeningTileId: null,
      chain: [{ id: 'd-6-6', left: 6, right: 6, isDouble: true, playedBy: 'p1' }],
      leftEnd: 6,
      rightEnd: 6,
      boneyard: [makeTile(0, 1)],
      players: [
        { ...base.players[0], hand: [makeTile(2, 6)] },
        { ...base.players[1], hand: [makeTile(3, 3)] },
      ],
    };
    expect(dominoGapleGame.validateAction(playableState, 'p0', { type: 'DRAW_TILE' }).ok).toBe(false);
    expect(dominoGapleGame.validateAction(playableState, 'p0', { type: 'PASS' }).ok).toBe(false);

    // Case 2: player is STUCK and boneyard is non-empty -> DRAW_TILE allowed, PASS rejected
    const drawState: DominoGapleState = {
      ...playableState,
      players: [
        { ...base.players[0], hand: [makeTile(0, 2)] },
        { ...base.players[1], hand: [makeTile(3, 3)] },
      ],
    };
    expect(dominoGapleGame.validateAction(drawState, 'p0', { type: 'PASS' }).ok).toBe(false);
    expect(dominoGapleGame.validateAction(drawState, 'p0', { type: 'DRAW_TILE' }).ok).toBe(true);
    const afterDraw = dominoGapleGame.applyAction(drawState, 'p0', { type: 'DRAW_TILE' }, 200);
    expect(afterDraw.players[0].hand).toHaveLength(2);
    expect(afterDraw.boneyard).toHaveLength(0);
    // Still player 0's turn after drawing
    expect(afterDraw.currentTurnIndex).toBe(0);

    // Case 3: now boneyard is empty and still stuck -> PASS allowed, DRAW_TILE rejected
    expect(dominoGapleGame.validateAction(afterDraw, 'p0', { type: 'DRAW_TILE' }).ok).toBe(false);
    expect(dominoGapleGame.validateAction(afterDraw, 'p0', { type: 'PASS' }).ok).toBe(true);
  });

  it('resolves Habis Kartu (empty_hand), Palang (deadlock), and 4p team mode standings', () => {
    const base = dominoGapleGame.createInitialState(
      makePlayers(4),
      { seed: 11, locale: 'id', mode: 'party', houseRules: { teamMode: true } },
      0,
    );

    // Palang / Deadlock test: p0 passes last -> all 4 passed consecutively with empty boneyard
    const deadlockSetup: DominoGapleState = {
      ...base,
      currentTurnIndex: 3,
      mustPlayOpeningTileId: null,
      consecutivePasses: 3,
      boneyard: [],
      chain: [{ id: 'd-6-6', left: 6, right: 6, isDouble: true, playedBy: 'p0' }],
      leftEnd: 6,
      rightEnd: 6,
      players: [
        { ...base.players[0], hand: [makeTile(1, 2)] }, // Seat 0 (Team A): 3 pips
        { ...base.players[1], hand: [makeTile(0, 1)] }, // Seat 1 (Team B): 1 pip -> lowest!
        { ...base.players[2], hand: [makeTile(0, 2)] }, // Seat 2 (Team A): 2 pips (Team A = 5 pips)
        { ...base.players[3], hand: [makeTile(4, 5)] }, // Seat 3 (Team B): 9 pips (Team B = 10 pips)
      ],
    };

    const deadlocked = dominoGapleGame.applyAction(deadlockSetup, 'p3', { type: 'PASS' }, 500);
    expect(deadlocked.phase).toBe('finished');
    expect(deadlocked.winReason).toBe('deadlock');
    expect(deadlocked.winnerId).toBe('p1');

    const outcome = dominoGapleGame.getOutcome(deadlocked);
    expect(outcome).not.toBeNull();
    expect(outcome?.matchSummary.winReason).toBe('deadlock');
    const standings = outcome?.matchSummary.teamStandings as Array<{ team: string; totalPips: number; won: boolean }>;
    expect(standings).toHaveLength(2);
    // Team A total pips = 3 + 2 = 5 < Team B = 1 + 9 = 10 -> Team A wins team standings
    expect(standings[0]).toMatchObject({ team: 'A', totalPips: 5, won: true });
    expect(standings[1]).toMatchObject({ team: 'B', totalPips: 10, won: false });

    // Empty hand win test
    const emptyHandSetup: DominoGapleState = {
      ...deadlockSetup,
      consecutivePasses: 0,
      currentTurnIndex: 2,
      players: [
        { ...base.players[0], hand: [makeTile(1, 2)] },
        { ...base.players[1], hand: [makeTile(0, 1)] },
        { ...base.players[2], hand: [makeTile(2, 6)] }, // matches rightEnd 6 -> finishes hand
        { ...base.players[3], hand: [makeTile(4, 5)] },
      ],
    };
    const won = dominoGapleGame.applyAction(
      emptyHandSetup,
      'p2',
      { type: 'PLAY_TILE', tileId: 'd-2-6', side: 'right' },
      600,
    );
    expect(won.phase).toBe('finished');
    expect(won.winReason).toBe('empty_hand');
    expect(won.winnerId).toBe('p2');
    expect(handPipSum(won.players[2].hand)).toBe(0);
  });

  it('strictly isolates hidden hands in projectStateForPlayer', () => {
    const state = dominoGapleGame.createInitialState(
      makePlayers(4),
      { seed: 77, locale: 'en', mode: 'ranked' },
      1000,
    );

    const p0View = dominoGapleGame.projectStateForPlayer(state, 'p0');
    expect(p0View.myPlayerId).toBe('p0');
    expect(p0View.myHand).toEqual(state.players[0].hand);

    // Ensure zero opponent tile IDs leak anywhere in serialized player view
    const oppIds = state.players.slice(1).flatMap((p) => p.hand.map((t) => t.id));
    const serialized = JSON.stringify(p0View);
    for (const oppId of oppIds) {
      expect(serialized).not.toContain(oppId);
    }

    // Spectators get empty myHand and null myPlayerId
    const specView = dominoGapleGame.projectStateForPlayer(state, null);
    expect(specView.myPlayerId).toBeNull();
    expect(specView.myHand).toEqual([]);
    for (const p of specView.players) {
      expect(p.handCount).toBe(7);
      expect('hand' in p).toBe(false);
    }
  });

  it('throttles timer ticks to 1Hz and auto-acts on timeout', () => {
    const startMs = 10_000;
    const state = dominoGapleGame.createInitialState(
      makePlayers(4),
      { seed: 123, locale: 'en', mode: 'party' },
      startMs,
    );
    expect(state.turnRemainingMs).toBe(DOMINO_TURN_MS);

    // Sub-second tick stays unchanged (exact same reference)
    const subTick = dominoGapleGame.tick!(state, 200, startMs + 200);
    expect(subTick).toBe(state);

    // Crossing 1-second boundary updates turnRemainingMs
    const oneSecTick = dominoGapleGame.tick!(state, 1000, startMs + 1000);
    expect(oneSecTick).not.toBe(state);
    expect(oneSecTick.turnRemainingMs).toBe(DOMINO_TURN_MS - 1000);

    // Timeout auto-plays the opening tile
    const timedOut = dominoGapleGame.tick!(state, DOMINO_TURN_MS, startMs + DOMINO_TURN_MS);
    expect(timedOut.mustPlayOpeningTileId).toBeNull();
    expect(timedOut.chain).toHaveLength(1);
    expect(timedOut.chain[0].id).toBe(state.mustPlayOpeningTileId);
  });

  it('completes full 4-bot (and 2p/3p) matches deterministically without stalling', () => {
    for (const [playerCount, teamMode, seed] of [
      [4, false, 1],
      [4, true, 2],
      [4, false, 3],
      [3, false, 4],
      [2, false, 5],
    ] as const) {
      let state = dominoGapleGame.createInitialState(
        makePlayers(playerCount, true),
        { seed, locale: 'id', mode: 'solo', houseRules: { teamMode } },
        0,
      );
      const rng = createMulberry32(seed * 997);
      let steps = 0;

      while (state.phase === 'playing' && steps < 200) {
        const active = state.players[state.currentTurnIndex];
        const view = dominoGapleGame.projectStateForPlayer(state, active.playerId);
        const action = dominoGapleGame.computeBotAction(
          view,
          active.playerId,
          active.botDifficulty ?? 'medium',
          rng,
          steps * 100,
        );
        expect(action).not.toBeNull();
        const check = dominoGapleGame.validateAction(state, active.playerId, action!);
        expect(check.ok).toBe(true);
        state = dominoGapleGame.applyAction(state, active.playerId, action!, steps * 100);
        steps += 1;
      }

      expect(state.phase).toBe('finished');
      expect(['empty_hand', 'deadlock']).toContain(state.winReason);
      const outcome = dominoGapleGame.getOutcome(state);
      expect(outcome).not.toBeNull();
      expect(outcome!.rankings).toHaveLength(playerCount);
      if (teamMode && playerCount === 4) {
        expect(Array.isArray(outcome!.matchSummary.teamStandings)).toBe(true);
      }
    }
  });
});
