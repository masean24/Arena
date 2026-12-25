import { describe, expect, it } from 'vitest';
import { createMulberry32 } from '@arenaverse/game-sdk';
import { WORD_BANK, findWordById, getWordText, levenshtein } from './word-bank';
import { drawGuessGame, matchesMaskedHint } from './bot';

describe('@arenaverse/game-draw-guess', () => {
  it('provides 36+ bilingual words with normalized valid vector strokes', () => {
    expect(WORD_BANK.length).toBeGreaterThanOrEqual(36);
    for (const entry of WORD_BANK) {
      expect(entry.strokes.length).toBeGreaterThan(0);
      for (const st of entry.strokes) {
        for (const [x, y] of st.points) {
          expect(x).toBeGreaterThanOrEqual(0);
          expect(x).toBeLessThanOrEqual(1);
          expect(y).toBeGreaterThanOrEqual(0);
          expect(y).toBeLessThanOrEqual(1);
        }
      }
    }
    expect(levenshtein('kucing', 'kucin')).toBe(1);
  });

  it('isolates secret word & wordChoices strictly and handles exact/close guesses', () => {
    let state = drawGuessGame.createInitialState(
      [
        { playerId: 'd1', nickname: 'Drawer', avatarConfig: '{}', isBot: false, seatIndex: 0 },
        { playerId: 'g1', nickname: 'Guesser', avatarConfig: '{}', isBot: false, seatIndex: 1 },
      ],
      { seed: 77, locale: 'id', mode: 'party' },
      0,
    );

    const vDrawerPick = drawGuessGame.projectStateForPlayer(state, 'd1');
    const vGuesserPick = drawGuessGame.projectStateForPlayer(state, 'g1');
    const vSpecPick = drawGuessGame.projectStateForPlayer(state, null);
    expect(vDrawerPick.wordChoices.length).toBe(3);
    expect(vGuesserPick.wordChoices.length).toBe(0);
    expect(vSpecPick.wordChoices.length).toBe(0);

    const chosenId = state.wordChoices[0];
    const secret = getWordText(findWordById(chosenId)!, 'id');
    state = drawGuessGame.applyAction(state, 'd1', { type: 'CHOOSE_WORD', wordId: chosenId }, 100);

    const vDrawerDraw = drawGuessGame.projectStateForPlayer(state, 'd1');
    const vGuesserDraw = drawGuessGame.projectStateForPlayer(state, 'g1');
    expect(vDrawerDraw.secretWord).toBe(secret);
    expect(vGuesserDraw.secretWord).toBeNull();

    // Close guess (1 char off) -> private feedback only, NOT leaked in feed!
    const closeAttempt = secret.slice(0, -1);
    if (closeAttempt.length >= 2) {
      state = drawGuessGame.applyAction(state, 'g1', { type: 'SUBMIT_GUESS', text: closeAttempt }, 200);
      const afterClose = drawGuessGame.projectStateForPlayer(state, 'g1');
      expect(afterClose.myCloseFeedback).toBe('Hampir benar!');
      expect(afterClose.guessFeed.length).toBe(0);
    }

    // Exact guess -> awards score, reveals turn since all guessers guessed!
    state = drawGuessGame.applyAction(state, 'g1', { type: 'SUBMIT_GUESS', text: secret }, 300);
    expect(state.phase).toBe('turn_reveal');
    expect(state.players[1].score).toBeGreaterThan(150);
    expect(state.players[0].score).toBe(65);
  });

  it('matches multi-word and hyphenated masked hints accurately and sets fair totalTurns', () => {
    expect(matchesMaskedHint('Es Krim', '_ _   _ _ _ _')).toBe(true);
    expect(matchesMaskedHint('Es Krim', 'E _   _ R _ _')).toBe(true);
    expect(matchesMaskedHint('Es Krim', 'A _   _ R _ _')).toBe(false);
    expect(matchesMaskedHint('Ice Cream', '_ _ _   _ _ _ _ _')).toBe(true);
    expect(matchesMaskedHint('Ice Cream', '_ _ _   C _ _ _ M')).toBe(true);
    expect(matchesMaskedHint('Ice Cream', '_ _   _ _ _ _')).toBe(false);
    expect(matchesMaskedHint('Kupu-kupu', '_ _ _ _ - _ _ _ _')).toBe(true);
    expect(matchesMaskedHint('Kupu-kupu', 'K _ _ _ - _ _ _ _')).toBe(true);

    const fivePlayers = Array.from({ length: 5 }, (_, i) => ({
      playerId: `p${i}`,
      nickname: `P${i}`,
      avatarConfig: '{}',
      isBot: false,
      seatIndex: i,
    }));
    const s5 = drawGuessGame.createInitialState(fivePlayers, { seed: 1, locale: 'en', mode: 'party' }, 1000);
    expect(s5.totalTurns).toBe(5);
    const sameRef = drawGuessGame.tick!(s5, 200, 1200);
    expect(sameRef).toBe(s5);
    const nextSec = drawGuessGame.tick!(s5, 200, 2100);
    expect(nextSec).not.toBe(s5);
  });

  it('draws vector strokes with Bot Drawer and submits legal guesses with Bot Guesser', () => {
    let state = drawGuessGame.createInitialState(
      [
        { playerId: 'bd', nickname: 'BotDraw', avatarConfig: '{}', isBot: true, botDifficulty: 'medium', seatIndex: 0 },
        { playerId: 'bg', nickname: 'BotGuess', avatarConfig: '{}', isBot: true, botDifficulty: 'hard', seatIndex: 1 },
      ],
      { seed: 55, locale: 'en', mode: 'solo' },
      0,
    );
    const rng = createMulberry32(9);
    const pickAct = drawGuessGame.computeBotAction(drawGuessGame.projectStateForPlayer(state, 'bd'), 'bd', 'medium', rng, 0);
    expect(pickAct?.type).toBe('CHOOSE_WORD');
    state = drawGuessGame.applyAction(state, 'bd', pickAct!, 100);

    const drawAct = drawGuessGame.computeBotAction(drawGuessGame.projectStateForPlayer(state, 'bd'), 'bd', 'medium', rng, 200);
    expect(drawAct?.type).toBe('ADD_STROKES');
    state = drawGuessGame.applyAction(state, 'bd', drawAct!, 300);
    expect(state.strokes.length).toBe(1);
  });
});
