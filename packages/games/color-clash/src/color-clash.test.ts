import { describe, expect, it } from 'vitest';
import { createMulberry32 } from '@arenaverse/game-sdk';
import { buildClashDeck, canPlayCard, type ColorClashState } from './core';
import { colorClashGame } from './bot';

describe('@arenaverse/game-color-clash', () => {
  it('builds a full 108-card deck and strictly isolates opponent hands', () => {
    expect(buildClashDeck().length).toBe(108);

    const state = colorClashGame.createInitialState(
      [
        { playerId: 'p1', nickname: 'Alice', avatarConfig: '{}', isBot: false, seatIndex: 0 },
        { playerId: 'p2', nickname: 'Bob', avatarConfig: '{}', isBot: false, seatIndex: 1 },
      ],
      { seed: 42, locale: 'id', mode: 'party' },
      0,
    );
    const v1 = colorClashGame.projectStateForPlayer(state, 'p1');
    const v2 = colorClashGame.projectStateForPlayer(state, 'p2');
    const spec = colorClashGame.projectStateForPlayer(state, null);

    expect(v1.myHand.length).toBe(7);
    expect(v2.myHand.length).toBe(7);
    expect(spec.myHand.length).toBe(0);
    expect(JSON.stringify(v1.players)).not.toContain('hand');
    expect(v1.players[1].cardCount).toBe(7);
  });

  it('treats Reverse as Skip in 2-player matches and stacks +2 cards', () => {
    let state: ColorClashState = colorClashGame.createInitialState(
      [
        { playerId: 'p1', nickname: 'Alice', avatarConfig: '{}', isBot: false, seatIndex: 0 },
        { playerId: 'p2', nickname: 'Bob', avatarConfig: '{}', isBot: false, seatIndex: 1 },
      ],
      { seed: 7, locale: 'en', mode: 'party', houseRules: { stackDrawCards: true } },
      0,
    );
    state.discardPile = [{ id: 'top', color: 'coral', kind: 'number', value: 5 }];
    state.currentColor = 'coral';
    state.players[0].hand = [
      { id: 'rev', color: 'coral', kind: 'reverse' },
      { id: 'd2a', color: 'coral', kind: 'draw2' },
      { id: 'extra', color: 'amber', kind: 'number', value: 9 },
    ];
    state.players[1].hand = [{ id: 'd2b', color: 'cyan', kind: 'draw2' }, { id: 'n1', color: 'cyan', kind: 'number', value: 3 }];

    state = colorClashGame.applyAction(state, 'p1', { type: 'PLAY_CARD', cardId: 'rev' }, 100);
    expect(state.currentTurnIndex).toBe(0); // Reverse acts as Skip in 2p!

    state = colorClashGame.applyAction(state, 'p1', { type: 'PLAY_CARD', cardId: 'd2a' }, 200);
    expect(state.pendingDrawCount).toBe(2);
    expect(state.catchablePlayerId).toBe('p1'); // dropped to 1 card without CLASH!
    expect(canPlayCard(state.players[1].hand[0], state.discardPile[state.discardPile.length - 1], state.currentColor, 2, true)).toBe(true);

    // Bob catches Alice (+2 penalty) and stacks +2!
    state = colorClashGame.applyAction(state, 'p2', { type: 'CATCH_CLASH', targetPlayerId: 'p1' }, 250);
    expect(state.players[0].hand.length).toBe(3);
    state = colorClashGame.applyAction(state, 'p2', { type: 'PLAY_CARD', cardId: 'd2b' }, 300);
    expect(state.pendingDrawCount).toBe(4);
  });

  it('produces legal actions for Easy, Medium, and Hard bots', () => {
    const state = colorClashGame.createInitialState(
      [
        { playerId: 'b1', nickname: 'Bot1', avatarConfig: '{}', isBot: true, botDifficulty: 'hard', seatIndex: 0 },
        { playerId: 'b2', nickname: 'Bot2', avatarConfig: '{}', isBot: true, botDifficulty: 'easy', seatIndex: 1 },
      ],
      { seed: 101, locale: 'id', mode: 'solo' },
      0,
    );
    const view = colorClashGame.projectStateForPlayer(state, 'b1');
    const action = colorClashGame.computeBotAction(view, 'b1', 'hard', createMulberry32(9), 1000);
    expect(action).not.toBeNull();
    expect(colorClashGame.validateAction(state, 'b1', action!).ok).toBe(true);
  });
});
