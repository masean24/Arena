import { describe, expect, it } from 'vitest';
import { createMulberry32, type PlayerSlot } from '@arenaverse/game-sdk';
import * as rootExports from './index';
import {
  EN_WORDS,
  ID_WORDS,
  getBotWordCandidates,
  getRequiredPrefix,
  isProfaneWord,
  normalizeWord,
  pickStarterWord,
} from './dictionary';
import {
  SAMBUNG_KATA_BASE_FUSE_MS,
  SAMBUNG_KATA_INITIAL_HEARTS,
  SAMBUNG_KATA_MAX_HISTORY,
  SAMBUNG_KATA_MIN_FUSE_MS,
  calculateSambungKataPoints,
  computeSambungKataFuseMs,
} from './core';
import { computeSambungKataBotAction, sambungKataGame } from './bot';

function makePlayers(slots: Array<Partial<PlayerSlot> & { playerId: string }>): PlayerSlot[] {
  return slots.map((s, idx) => ({
    nickname: s.nickname ?? `Player${idx + 1}`,
    avatarConfig: s.avatarConfig ?? '{}',
    isBot: s.isBot ?? false,
    botDifficulty: s.botDifficulty,
    seatIndex: s.seatIndex ?? idx,
    playerId: s.playerId,
  }));
}

describe('@arenaverse/game-sambung-kata', () => {
  it('exports pure TypeScript modules only from index.ts (never client UI)', () => {
    expect('sambungKataGame' in rootExports).toBe(true);
    expect('computeSambungKataBotAction' in rootExports).toBe(true);
    expect('ID_WORDS' in rootExports).toBe(true);
    expect('EN_WORDS' in rootExports).toBe(true);
    expect('SambungKataStage' in rootExports).toBe(false);
    expect('SambungKataStageProps' in rootExports).toBe(false);
  });

  it('has curated unique, clean, lowercase alphabetic bilingual dictionaries', () => {
    expect(ID_WORDS.length).toBeGreaterThanOrEqual(350);
    expect(EN_WORDS.length).toBeGreaterThanOrEqual(350);

    expect(new Set(ID_WORDS).size).toBe(ID_WORDS.length);
    expect(new Set(EN_WORDS).size).toBe(EN_WORDS.length);

    for (const word of [...ID_WORDS, ...EN_WORDS]) {
      expect(word).toMatch(/^[a-z]{3,}$/);
      expect(isProfaneWord(word)).toBe(false);
    }

    // English covers every letter a-z; Indonesian gracefully omits rare letters q/x only
    const alphabet = 'abcdefghijklmnopqrstuvwxyz'.split('');
    for (const letter of alphabet) {
      expect(EN_WORDS.some((w) => w.startsWith(letter))).toBe(true);
      if (letter !== 'q' && letter !== 'x') {
        expect(ID_WORDS.some((w) => w.startsWith(letter))).toBe(true);
      }
    }

    expect(normalizeWord('  MAKAN  ')).toBe('makan');
    expect(getRequiredPrefix('makan', 1)).toBe('n');
    expect(getRequiredPrefix('makan', 2)).toBe('an');

    const rng = createMulberry32(12345);
    const idStarter = pickStarterWord('id', rng, 1);
    const enStarter = pickStarterWord('en', rng, 2);
    expect(ID_WORDS).toContain(idStarter);
    expect(EN_WORDS).toContain(enStarter);
    expect(getBotWordCandidates(getRequiredPrefix(idStarter, 1), new Set([idStarter]), 'id').length).toBeGreaterThan(0);
  });

  it('enforces 1-letter and 2-letter prefix rules and accepts creative clean words', () => {
    const players = makePlayers([
      { playerId: 'p1', nickname: 'Ani' },
      { playerId: 'p2', nickname: 'Budi' },
    ]);

    // 1-letter default mode
    let state1 = sambungKataGame.createInitialState(
      players,
      { seed: 7, locale: 'id', mode: 'party' },
      1000,
    );
    expect(state1.matchLetters).toBe(1);
    expect(state1.requiredPrefix.length).toBe(1);
    const creative1 = `${state1.requiredPrefix}xyzabc`;
    expect(sambungKataGame.validateAction(state1, 'p1', { type: 'SUBMIT_WORD', word: creative1 })).toEqual({
      ok: true,
    });
    state1 = sambungKataGame.applyAction(state1, 'p1', { type: 'SUBMIT_WORD', word: creative1 }, 2000);
    expect(state1.currentWord).toBe(creative1);
    expect(state1.chainLength).toBe(1);
    expect(state1.activePlayerId).toBe('p2');
    expect(state1.players[0]?.score).toBe(calculateSambungKataPoints(creative1));
    expect(state1.players[0]?.score).toBe(10 + Math.min(20, creative1.length * 2));
    expect(state1.lastError).toBeNull();

    // 2-letter intense mode
    let state2 = sambungKataGame.createInitialState(
      players,
      { seed: 11, locale: 'en', mode: 'party', houseRules: { matchLetters: 2 } },
      1000,
    );
    expect(state2.matchLetters).toBe(2);
    expect(state2.requiredPrefix.length).toBe(2);
    const wrong2 = `${state2.requiredPrefix[1]}zz`;
    expect(sambungKataGame.validateAction(state2, 'p1', { type: 'SUBMIT_WORD', word: wrong2 })).toEqual({
      ok: false,
      reason: 'WRONG_PREFIX',
    });
    const valid2 = `${state2.requiredPrefix}orama`;
    expect(sambungKataGame.validateAction(state2, 'p1', { type: 'SUBMIT_WORD', word: valid2 })).toEqual({
      ok: true,
    });
    state2 = sambungKataGame.applyAction(state2, 'p1', { type: 'SUBMIT_WORD', word: valid2 }, 2200);
    expect(state2.currentWord).toBe(valid2);
    expect(state2.requiredPrefix).toBe('ma');
    expect(state2.activePlayerId).toBe('p2');
  });

  it('rejects duplicate, short, non-alphabetic, and profane words with inline lastError without ending turn', () => {
    const players = makePlayers([
      { playerId: 'p1', nickname: 'Rina' },
      { playerId: 'p2', nickname: 'Dika' },
    ]);
    let state = sambungKataGame.createInitialState(
      players,
      { seed: 99, locale: 'en', mode: 'party' },
      1000,
    );

    const starter = state.currentWord;
    const prefix = state.requiredPrefix;

    // Non-alpha
    expect(sambungKataGame.validateAction(state, 'p1', { type: 'SUBMIT_WORD', word: `${prefix}a1!` })).toEqual({
      ok: false,
      reason: 'ALPHA_ONLY',
    });
    state = sambungKataGame.applyAction(state, 'p1', { type: 'SUBMIT_WORD', word: `${prefix}a1!` }, 1200);
    expect(state.activePlayerId).toBe('p1');
    expect(state.lastError?.code).toBe('ALPHA_ONLY');
    expect(state.players[0]?.hearts).toBe(SAMBUNG_KATA_INITIAL_HEARTS);

    // Too short
    expect(sambungKataGame.validateAction(state, 'p1', { type: 'SUBMIT_WORD', word: `${prefix}a` })).toEqual({
      ok: false,
      reason: 'TOO_SHORT',
    });
    state = sambungKataGame.applyAction(state, 'p1', { type: 'SUBMIT_WORD', word: `${prefix}a` }, 1300);
    expect(state.activePlayerId).toBe('p1');
    expect(state.lastError?.code).toBe('TOO_SHORT');

    // Wrong prefix
    const badPrefixLetter = prefix === 'z' ? 'a' : 'z';
    state = sambungKataGame.applyAction(
      state,
      'p1',
      { type: 'SUBMIT_WORD', word: `${badPrefixLetter}ebra` },
      1400,
    );
    expect(state.activePlayerId).toBe('p1');
    expect(state.lastError?.code).toBe('WRONG_PREFIX');

    // Already used (starter word when prefix matches, or use valid word then repeat it)
    const validWord = getBotWordCandidates(prefix, new Set([starter]), 'en')[0]!;
    state = sambungKataGame.applyAction(state, 'p1', { type: 'SUBMIT_WORD', word: validWord }, 1500);
    expect(state.activePlayerId).toBe('p2');
    expect(state.lastError).toBeNull();

    // Force a state where validWord starts with current requiredPrefix to test duplicate check directly
    const dupState = { ...state, requiredPrefix: validWord[0]! };
    expect(
      sambungKataGame.validateAction(dupState, 'p2', { type: 'SUBMIT_WORD', word: validWord }),
    ).toEqual({
      ok: false,
      reason: 'ALREADY_USED',
    });
    const afterDup = sambungKataGame.applyAction(
      dupState,
      'p2',
      { type: 'SUBMIT_WORD', word: validWord },
      1700,
    );
    expect(afterDup.activePlayerId).toBe('p2');
    expect(afterDup.lastError?.code).toBe('ALREADY_USED');

    // Profanity check
    const profState = { ...state, requiredPrefix: 'd' };
    expect(sambungKataGame.validateAction(profState, 'p2', { type: 'SUBMIT_WORD', word: 'damn' })).toEqual({
      ok: false,
      reason: 'INAPPROPRIATE_WORD',
    });

    // Wrong turn rejection
    expect(sambungKataGame.validateAction(state, 'p1', { type: 'SUBMIT_WORD', word: 'apple' })).toEqual({
      ok: false,
      reason: 'NOT_YOUR_TURN',
    });
  });

  it('handles bomb explosion, heart loss, stuck-prefix reset, elimination, and last-survivor win', () => {
    const players = makePlayers([
      { playerId: 'p1', nickname: 'Alpha' },
      { playerId: 'p2', nickname: 'Beta' },
    ]);
    let state = sambungKataGame.createInitialState(
      players,
      { seed: 2026, locale: 'id', mode: 'party', houseRules: { matchLetters: 2 } },
      0,
    );

    // Force a stuck 2-letter prefix so explosion resets the starter word
    state = { ...state, currentWord: 'qxqx', requiredPrefix: 'qx' };
    const afterFirstBoom = sambungKataGame.tick!(state, 1000, state.turnEndsAt + 10);
    expect(afterFirstBoom.explosionCount).toBe(1);
    expect(afterFirstBoom.players[0]?.hearts).toBe(2);
    expect(afterFirstBoom.players[0]?.alive).toBe(true);
    expect(afterFirstBoom.activePlayerId).toBe('p2');
    expect(afterFirstBoom.currentWord).not.toBe('qxqx');
    expect(afterFirstBoom.lastExplosion?.resetStarterWord).toBe(afterFirstBoom.currentWord);

    // Burn remaining hearts until only one survivor remains
    let current = afterFirstBoom;
    let safety = 0;
    while (current.phase === 'playing' && safety < 10) {
      safety += 1;
      current = sambungKataGame.tick!(current, 500, current.turnEndsAt + 1);
    }

    expect(current.phase).toBe('finished');
    expect(current.players.filter((p) => p.alive).length).toBe(1);
    const outcome = sambungKataGame.getOutcome(current);
    expect(outcome).not.toBeNull();
    expect(outcome?.rankings.length).toBe(2);
    expect(outcome?.rankings[0]?.playerId).toBe(current.players.find((p) => p.alive)?.playerId);
    expect(outcome?.rankings[0]?.rank).toBe(1);
    expect(outcome?.rankings[1]?.rank).toBe(2);
  });

  it('shrinks bomb fuse per chain length down to 6500ms floor and caps history at 18', () => {
    expect(computeSambungKataFuseMs(0)).toBe(SAMBUNG_KATA_BASE_FUSE_MS);
    expect(computeSambungKataFuseMs(1)).toBe(13_550);
    expect(computeSambungKataFuseMs(10)).toBe(9_500);
    expect(computeSambungKataFuseMs(17)).toBe(SAMBUNG_KATA_MIN_FUSE_MS);
    expect(computeSambungKataFuseMs(99)).toBe(SAMBUNG_KATA_MIN_FUSE_MS);

    const players = makePlayers([
      { playerId: 'p1', nickname: 'One' },
      { playerId: 'p2', nickname: 'Two' },
    ]);
    let state = sambungKataGame.createInitialState(
      players,
      { seed: 55, locale: 'en', mode: 'party' },
      0,
    );
    let now = 0;
    for (let i = 0; i < 24; i += 1) {
      now += 500;
      const actorId = state.activePlayerId!;
      const usedSet = new Set(state.usedWords);
      const word = getBotWordCandidates(state.requiredPrefix, usedSet, 'en')[0]!;
      state = sambungKataGame.applyAction(state, actorId, { type: 'SUBMIT_WORD', word }, now);
    }

    expect(state.chainLength).toBe(24);
    expect(state.turnDurationMs).toBe(SAMBUNG_KATA_MIN_FUSE_MS);
    expect(state.history.length).toBe(SAMBUNG_KATA_MAX_HISTORY);
  });

  it('throttles tick updates to 1Hz while within the same whole second', () => {
    const players = makePlayers([
      { playerId: 'p1', nickname: 'One' },
      { playerId: 'p2', nickname: 'Two' },
    ]);
    const initial = sambungKataGame.createInitialState(
      players,
      { seed: 3, locale: 'id', mode: 'party' },
      1000,
    );

    const sameSecond1 = sambungKataGame.tick!(initial, 250, 1250);
    const sameSecond2 = sambungKataGame.tick!(initial, 500, 1500);
    expect(sameSecond1).toBe(initial);
    expect(sameSecond2).toBe(initial);

    const nextSecond = sambungKataGame.tick!(initial, 1000, 2001);
    expect(nextSecond).not.toBe(initial);
    expect(Math.ceil(nextSecond.turnRemainingMs / 1000)).toBe(13);
  });

  it('runs a full multi-bot match deterministically to completion and projects spectator view', () => {
    const runMatch = (locale: 'id' | 'en', matchLetters: 1 | 2) => {
      const players = makePlayers([
        { playerId: 'b1', nickname: 'BotEasy', isBot: true, botDifficulty: 'easy' },
        { playerId: 'b2', nickname: 'BotMed', isBot: true, botDifficulty: 'medium' },
        { playerId: 'b3', nickname: 'BotHard', isBot: true, botDifficulty: 'hard' },
      ]);
      const rng = createMulberry32(777);
      let nowMs = 0;
      let state = sambungKataGame.createInitialState(
        players,
        { seed: 777, locale, mode: 'party', houseRules: { matchLetters } },
        nowMs,
      );

      const spectatorView = sambungKataGame.projectStateForPlayer(state, null);
      expect(spectatorView.myPlayerId).toBeNull();
      expect(spectatorView.players.length).toBe(3);

      let steps = 0;
      while (state.phase === 'playing' && steps < 4000) {
        steps += 1;
        nowMs += 250;
        const activeId = state.activePlayerId;
        const activePlayer = state.players.find((p) => p.playerId === activeId);
        if (activeId && activePlayer) {
          const view = sambungKataGame.projectStateForPlayer(state, activeId);
          const action = computeSambungKataBotAction(
            view,
            activeId,
            activePlayer.botDifficulty ?? 'medium',
            rng,
            nowMs,
          );
          if (action && sambungKataGame.validateAction(state, activeId, action).ok) {
            state = sambungKataGame.applyAction(state, activeId, action, nowMs);
            continue;
          }
        }
        state = sambungKataGame.tick!(state, 250, nowMs);
      }

      // In case 1-letter mode bots play very long chains, verify they are still valid or finish cleanly
      if (matchLetters === 2) {
        expect(state.phase).toBe('finished');
        expect(sambungKataGame.getOutcome(state)).not.toBeNull();
      }
      expect(state.chainLength).toBeGreaterThan(0);
      return {
        phase: state.phase,
        chainLength: state.chainLength,
        currentWord: state.currentWord,
        scores: state.players.map((p) => p.score),
      };
    };

    const enRun1 = runMatch('en', 2);
    const enRun2 = runMatch('en', 2);
    expect(enRun1).toEqual(enRun2);

    const idRun = runMatch('id', 2);
    expect(idRun.phase).toBe('finished');
    expect(idRun.chainLength).toBeGreaterThan(0);
  });

  it('falls back to a 1-letter word in bot when 2-letter prefix is absent from bank', () => {
    const players = makePlayers([
      { playerId: 'b1', nickname: 'Bot1', isBot: true, botDifficulty: 'medium' },
      { playerId: 'b2', nickname: 'Bot2', isBot: true, botDifficulty: 'medium' },
    ]);
    let state = sambungKataGame.createInitialState(
      players,
      { seed: 42, locale: 'en', mode: 'party', houseRules: { matchLetters: 2 } },
      0,
    );
    state = { ...state, currentWord: 'along', requiredPrefix: 'ng' };
    const view = sambungKataGame.projectStateForPlayer(state, 'b1');
    const action = computeSambungKataBotAction(view, 'b1', 'medium', createMulberry32(1), 10_000);
    expect(action).not.toBeNull();
    expect(action?.word.startsWith('g')).toBe(true);
  });
});
