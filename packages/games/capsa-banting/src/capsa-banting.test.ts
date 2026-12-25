import { describe, expect, it } from 'vitest';
import { createMulberry32 } from '@arenaverse/game-sdk';
import * as rootExports from './index';
import {
  buildDeck,
  canBeatCombo,
  classifyCombo,
  findWinningHint,
  sortCards,
  THREE_DIAMOND_ID,
  TWO_SPADE_ID,
  type PlayingCard,
} from './cards';
import { capsaBantingGame } from './bot';
import { CAPSA_TURN_MS, computeHandPenalty, type CapsaBantingState } from './core';

function makeCards(ids: string[]): PlayingCard[] {
  const map = new Map(buildDeck().map((c) => [c.id, c]));
  return ids.map((id) => {
    const found = map.get(id);
    if (!found) throw new Error(`Unknown card id: ${id}`);
    return found;
  });
}

describe('@arenaverse/game-capsa-banting', () => {
  it('keeps src/index.ts pure with zero React/client exports', () => {
    expect('CapsaBantingStage' in rootExports).toBe(false);
    expect('capsaBantingGame' in rootExports).toBe(true);
    expect('classifyCombo' in rootExports).toBe(true);
    expect('buildDeck' in rootExports).toBe(true);
  });

  it('orders ranks and Indonesian suits strictly from 3♦ (0) to 2♠ (51)', () => {
    const deck = buildDeck();
    expect(deck.length).toBe(52);
    expect(deck[0].id).toBe(THREE_DIAMOND_ID);
    expect(deck[0].strength).toBe(0);
    expect(deck[1].id).toBe('3C');
    expect(deck[2].id).toBe('3H');
    expect(deck[3].id).toBe('3S');
    expect(deck[48].id).toBe('2D');
    expect(deck[49].id).toBe('2C');
    expect(deck[50].id).toBe('2H');
    expect(deck[51].id).toBe(TWO_SPADE_ID);
    expect(deck[51].strength).toBe(51);

    const shuffled = makeCards(['2S', '3D', '3S', '3H', '3C', '2D', 'AH']);
    expect(sortCards(shuffled, 'rank').map((c) => c.id)).toEqual([
      '3D',
      '3C',
      '3H',
      '3S',
      'AH',
      '2D',
      '2S',
    ]);
    expect(sortCards(shuffled, 'suit').map((c) => c.id)).toEqual([
      '3D',
      '2D',
      '3C',
      '3H',
      'AH',
      '3S',
      '2S',
    ]);
  });

  it('classifies and compares singles, pairs, triples, and all five-card hands', () => {
    // Singles
    const s3d = classifyCombo(makeCards(['3D']))!;
    const s3c = classifyCombo(makeCards(['3C']))!;
    const s2s = classifyCombo(makeCards(['2S']))!;
    expect(s3d.kind).toBe('single');
    expect(canBeatCombo(s3c, s3d)).toBe(true);
    expect(canBeatCombo(s3d, s3c)).toBe(false);
    expect(canBeatCombo(s2s, s3c)).toBe(true);

    // Pairs (rank then highest suit)
    const p3Low = classifyCombo(makeCards(['3D', '3C']))!;
    const p3High = classifyCombo(makeCards(['3H', '3S']))!;
    const p4Low = classifyCombo(makeCards(['4D', '4C']))!;
    expect(p3Low.kind).toBe('pair');
    expect(canBeatCombo(p3High, p3Low)).toBe(true);
    expect(canBeatCombo(p3Low, p3High)).toBe(false);
    expect(canBeatCombo(p4Low, p3High)).toBe(true);
    expect(canBeatCombo(p4Low, s3d)).toBe(false); // size mismatch

    // Invalid pair & invalid 4-card hand
    expect(classifyCombo(makeCards(['3D', '4D']))).toBeNull();
    expect(classifyCombo(makeCards(['3D', '3C', '3H', '3S']))).toBeNull();

    // Triples
    const t5 = classifyCombo(makeCards(['5D', '5C', '5H']))!;
    const tK = classifyCombo(makeCards(['KD', 'KC', 'KS']))!;
    expect(t5.kind).toBe('triple');
    expect(canBeatCombo(tK, t5)).toBe(true);
    expect(canBeatCombo(t5, tK)).toBe(false);

    // 5-card hands: straight < flush < full-house < four-of-a-kind < straight-flush
    const wheelA = classifyCombo(makeCards(['AD', '2C', '3H', '4S', '5D']))!; // 5-high wheel
    const wheel2 = classifyCombo(makeCards(['2D', '3C', '4H', '5S', '6D']))!; // 6-high wheel
    const st7Low = classifyCombo(makeCards(['3D', '4C', '5H', '6S', '7H']))!;
    const st7High = classifyCombo(makeCards(['3C', '4D', '5C', '6H', '7S']))!;
    const broadway = classifyCombo(makeCards(['10D', 'JC', 'QH', 'KS', 'AD']))!;
    const invalidWrap = classifyCombo(makeCards(['JD', 'QC', 'KH', 'AS', '2D']));
    expect(invalidWrap).toBeNull();

    expect(wheelA.fiveRank).toBe('straight');
    expect(wheel2.fiveRank).toBe('straight');
    expect(canBeatCombo(wheel2, wheelA)).toBe(true);
    expect(canBeatCombo(st7Low, wheel2)).toBe(true);
    expect(canBeatCombo(st7High, st7Low)).toBe(true);
    expect(canBeatCombo(broadway, st7High)).toBe(true);

    const flushLow = classifyCombo(makeCards(['3D', '5D', '7D', '9D', 'AD']))!;
    const flushTwo = classifyCombo(makeCards(['3C', '4C', '6C', '8C', '2C']))!;
    expect(flushLow.fiveRank).toBe('flush');
    expect(canBeatCombo(flushLow, broadway)).toBe(true);
    expect(canBeatCombo(flushTwo, flushLow)).toBe(true);

    const fh3 = classifyCombo(makeCards(['3D', '3C', '3H', '2D', '2S']))!;
    const fh4 = classifyCombo(makeCards(['4D', '4C', '4H', '3S', '5S'].slice(0, 3).concat(['5D', '5C'])))!;
    expect(fh3.fiveRank).toBe('full-house');
    expect(canBeatCombo(fh3, flushTwo)).toBe(true);
    expect(canBeatCombo(fh4, fh3)).toBe(true); // compared by triple rank, not pair rank!

    const quad3 = classifyCombo(makeCards(['3D', '3C', '3H', '3S', 'AD']))!;
    const quad9 = classifyCombo(makeCards(['9D', '9C', '9H', '9S', '4D']))!;
    expect(quad3.fiveRank).toBe('four-of-a-kind');
    expect(canBeatCombo(quad3, fh4)).toBe(true);
    expect(canBeatCombo(quad9, quad3)).toBe(true);

    const sfWheel = classifyCombo(makeCards(['AD', '2D', '3D', '4D', '5D']))!;
    const royalSpades = classifyCombo(makeCards(['10S', 'JS', 'QS', 'KS', 'AS']))!;
    expect(sfWheel.fiveRank).toBe('straight-flush');
    expect(royalSpades.fiveRank).toBe('straight-flush');
    expect(canBeatCombo(sfWheel, quad9)).toBe(true);
    expect(canBeatCombo(royalSpades, sfWheel)).toBe(true);
  });

  it('guarantees 3♦ is dealt and required to open across 2p, 3p, and 4p matches', () => {
    for (const count of [2, 3, 4]) {
      const players = Array.from({ length: count }, (_, idx) => ({
        playerId: `p${idx + 1}`,
        nickname: `P${idx + 1}`,
        avatarConfig: '{}',
        isBot: false,
        seatIndex: idx,
      }));
      const state = capsaBantingGame.createInitialState(
        players,
        { seed: 100 + count, locale: 'id', mode: 'party' },
        0,
      );

      const expectedHandSize = count === 3 ? 17 : 13;
      for (const p of state.players) {
        expect(p.hand.length).toBe(expectedHandSize);
      }

      const starter = state.players[state.currentTurnIndex];
      expect(starter.hand.some((c) => c.id === THREE_DIAMOND_ID)).toBe(true);
      expect(state.mustPlayThreeDiamond).toBe(true);

      // Cannot PASS on opening lead
      expect(capsaBantingGame.validateAction(state, starter.playerId, { type: 'PASS' })).toEqual({
        ok: false,
        reason: 'CANNOT_PASS_ON_LEAD',
      });

      // Cannot play a card other than 3♦ on opening lead
      const otherCard = starter.hand.find((c) => c.id !== THREE_DIAMOND_ID)!;
      expect(
        capsaBantingGame.validateAction(state, starter.playerId, {
          type: 'PLAY_CARDS',
          cardIds: [otherCard.id],
        }),
      ).toEqual({
        ok: false,
        reason: 'MUST_PLAY_THREE_DIAMOND',
      });

      // Playing 3♦ succeeds and clears mustPlayThreeDiamond
      const next = capsaBantingGame.applyAction(
        state,
        starter.playerId,
        { type: 'PLAY_CARDS', cardIds: [THREE_DIAMOND_ID] },
        500,
      );
      expect(next.mustPlayThreeDiamond).toBe(false);
      expect(next.currentTrick?.combo.cards[0].id).toBe(THREE_DIAMOND_ID);
    }
  });

  it('clears the trick when all other players pass and forbids passing on free lead', () => {
    const players = ['p1', 'p2', 'p3'].map((id, idx) => ({
      playerId: id,
      nickname: id.toUpperCase(),
      avatarConfig: '{}',
      isBot: false,
      seatIndex: idx,
    }));
    let state = capsaBantingGame.createInitialState(
      players,
      { seed: 77, locale: 'en', mode: 'party' },
      0,
    );
    const starterId = state.players[state.currentTurnIndex].playerId;
    const starterIdx = state.currentTurnIndex;
    const p2Id = state.players[(starterIdx + 1) % 3].playerId;
    const p3Id = state.players[(starterIdx + 2) % 3].playerId;

    state = capsaBantingGame.applyAction(state, starterId, { type: 'PLAY_CARDS', cardIds: [THREE_DIAMOND_ID] }, 100);
    expect(state.currentTrick).not.toBeNull();

    state = capsaBantingGame.applyAction(state, p2Id, { type: 'PASS' }, 200);
    expect(state.consecutivePasses).toBe(1);
    expect(state.currentTrick).not.toBeNull();

    // Everyone else passed -> trick clears, starter gets free lead again!
    state = capsaBantingGame.applyAction(state, p3Id, { type: 'PASS' }, 300);
    expect(state.currentTrick).toBeNull();
    expect(state.consecutivePasses).toBe(0);
    expect(state.players[state.currentTurnIndex].playerId).toBe(starterId);
    expect(capsaBantingGame.validateAction(state, starterId, { type: 'PASS' }).ok).toBe(false);
  });

  it('strictly isolates hidden hands from opponents and spectators', () => {
    const players = ['p1', 'p2', 'p3', 'p4'].map((id, idx) => ({
      playerId: id,
      nickname: `Player ${idx + 1}`,
      avatarConfig: '{}',
      isBot: false,
      seatIndex: idx,
    }));
    const state = capsaBantingGame.createInitialState(
      players,
      { seed: 999, locale: 'id', mode: 'public' },
      0,
    );
    const v1 = capsaBantingGame.projectStateForPlayer(state, 'p1');
    const spec = capsaBantingGame.projectStateForPlayer(state, null);

    expect(v1.myHand.length).toBe(13);
    expect(spec.myHand.length).toBe(0);
    expect(spec.myPlayerId).toBeNull();

    const p2Ids = state.players[1].hand.map((c) => c.id);
    const serializedPlayers = JSON.stringify(v1.players);
    expect(serializedPlayers).not.toContain('hand":');
    expect(serializedPlayers).not.toContain('cardIds');
    for (const id of p2Ids) {
      expect(v1.myHand.some((c) => c.id === id)).toBe(false);
      expect(serializedPlayers).not.toContain(`"${id}"`);
    }
    expect(v1.players[1].handCount).toBe(13);
  });

  it('throttles turn timer ticks to 1Hz and auto-plays on timeout', () => {
    const players = ['p1', 'p2'].map((id, idx) => ({
      playerId: id,
      nickname: id.toUpperCase(),
      avatarConfig: '{}',
      isBot: false,
      seatIndex: idx,
    }));
    let state: CapsaBantingState = capsaBantingGame.createInitialState(
      players,
      { seed: 55, locale: 'en', mode: 'party' },
      1000,
    );

    // Sub-second tick returns identical object reference
    const sameRef = capsaBantingGame.tick!(state, 250, 1250);
    expect(sameRef).toBe(state);

    // Crossing a second boundary emits updated turnRemainingMs
    const ticked = capsaBantingGame.tick!(state, 500, 2100);
    expect(ticked).not.toBe(state);
    expect(ticked.turnRemainingMs).toBe(CAPSA_TURN_MS - 1100);

    // Timeout on forced opening auto-plays 3♦
    const starterId = state.players[state.currentTurnIndex].playerId;
    const afterOpenTimeout = capsaBantingGame.tick!(state, CAPSA_TURN_MS + 100, 1000 + CAPSA_TURN_MS + 100);
    expect(afterOpenTimeout.mustPlayThreeDiamond).toBe(false);
    expect(afterOpenTimeout.currentTrick?.ownerId).toBe(starterId);
    expect(afterOpenTimeout.currentTrick?.combo.cards[0].id).toBe(THREE_DIAMOND_ID);

    // Timeout when following auto-PASSes (clearing the trick in 2p!)
    const afterFollowTimeout = capsaBantingGame.tick!(
      afterOpenTimeout,
      CAPSA_TURN_MS + 100,
      1000 + CAPSA_TURN_MS * 2 + 200,
    );
    expect(afterFollowTimeout.currentTrick).toBeNull();
    expect(afterFollowTimeout.players[afterFollowTimeout.currentTurnIndex].playerId).toBe(starterId);

    // Timeout on free lead auto-plays lowest single card
    const lowestExpected = sortCards(afterFollowTimeout.players[afterFollowTimeout.currentTurnIndex].hand, 'rank')[0].id;
    const afterFreeLeadTimeout = capsaBantingGame.tick!(
      afterFollowTimeout,
      CAPSA_TURN_MS + 100,
      1000 + CAPSA_TURN_MS * 3 + 300,
    );
    expect(afterFreeLeadTimeout.currentTrick?.combo.cards[0].id).toBe(lowestExpected);
  });

  it('finds optimal winning hints for opening, free lead, and following', () => {
    const hand = makeCards(['3D', '4C', '5H', '6S', '7D', '9C', '9H', '2S']);
    const openingHint = findWinningHint(hand, null, true);
    expect(openingHint).not.toBeNull();
    expect(openingHint!.cards.some((c) => c.id === THREE_DIAMOND_ID)).toBe(true);
    expect(openingHint!.kind).toBe('five'); // straight sheds 5 cards at once!

    const targetPair = classifyCombo(makeCards(['8D', '8C']))!;
    const pairHint = findWinningHint(hand, targetPair, false);
    expect(pairHint?.kind).toBe('pair');
    expect(pairHint?.primaryRank).toBe(6); // Pair 9

    const unbeatablePair = classifyCombo(makeCards(['AD', 'AS']))!;
    expect(findWinningHint(hand, unbeatablePair, false)).toBeNull();
  });

  it('completes a full 4-bot match cleanly with valid podium rankings and penalty multiplier', () => {
    expect(computeHandPenalty(makeCards(['3D', '4D', '5D', '6D', '7D']))).toBe(5);
    expect(computeHandPenalty(makeCards(['3D', '4D', '5D', '6D', '7D', '8D', '9D', '10D', 'JD', 'QD']))).toBe(20);
    expect(computeHandPenalty(makeCards(['3D', '4D', '5D', '6D', '7D', '8D', '9D', '10D', 'JD', 'QD', 'KD', 'AD', '2D']))).toBe(39);

    const players = [
      { playerId: 'b1', nickname: 'Bot Easy', avatarConfig: '{}', isBot: true, botDifficulty: 'easy' as const, seatIndex: 0 },
      { playerId: 'b2', nickname: 'Bot Med', avatarConfig: '{}', isBot: true, botDifficulty: 'medium' as const, seatIndex: 1 },
      { playerId: 'b3', nickname: 'Bot Hard A', avatarConfig: '{}', isBot: true, botDifficulty: 'hard' as const, seatIndex: 2 },
      { playerId: 'b4', nickname: 'Bot Hard B', avatarConfig: '{}', isBot: true, botDifficulty: 'hard' as const, seatIndex: 3 },
    ];

    let state = capsaBantingGame.createInitialState(
      players,
      { seed: 20261225, locale: 'id', mode: 'solo' },
      0,
    );
    const rng = createMulberry32(424242);

    let steps = 0;
    while (state.phase === 'playing' && steps < 400) {
      const active = state.players[state.currentTurnIndex];
      const view = capsaBantingGame.projectStateForPlayer(state, active.playerId);
      const action = capsaBantingGame.computeBotAction(
        view,
        active.playerId,
        active.botDifficulty ?? 'medium',
        rng,
        steps * 1000,
      );
      expect(action).not.toBeNull();
      const validation = capsaBantingGame.validateAction(state, active.playerId, action!);
      expect(validation.ok).toBe(true);
      state = capsaBantingGame.applyAction(state, active.playerId, action!, steps * 1000);
      steps += 1;
    }

    expect(state.phase).toBe('finished');
    expect(steps).toBeLessThan(400);

    const outcome = capsaBantingGame.getOutcome(state);
    expect(outcome).not.toBeNull();
    expect(outcome!.rankings.length).toBe(4);
    expect(outcome!.rankings[0].rank).toBe(1);
    expect(outcome!.rankings[0].score).toBe(100);
    expect(outcome!.rankings.map((r) => r.rank)).toEqual([1, 2, 3, 4]);
    const winner = state.players.find((p) => p.playerId === outcome!.rankings[0].playerId)!;
    expect(winner.hand.length).toBe(0);
    // Remaining scores are monotonically non-increasing
    expect(outcome!.rankings[0].score).toBeGreaterThan(outcome!.rankings[1].score);
    expect(outcome!.rankings[1].score).toBeGreaterThanOrEqual(outcome!.rankings[2].score);
    expect(outcome!.rankings[2].score).toBeGreaterThanOrEqual(outcome!.rankings[3].score);
  });
});
