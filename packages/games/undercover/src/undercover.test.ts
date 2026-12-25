import { describe, expect, it } from 'vitest';
import { createMulberry32, type PlayerSlot } from '@arenaverse/game-sdk';
import { WORD_PAIRS, normalizeWord, findWordPairById } from './word-pairs';
import {
  CLUE_DURATION_MS,
  MR_WHITE_GUESS_DURATION_MS,
  ROUND_REVEAL_DURATION_MS,
  VOTING_DURATION_MS,
  type UndercoverState,
} from './core';
import { undercoverGame } from './bot';
import * as pureIndex from './index';

function makePlayers(count: number): PlayerSlot[] {
  return Array.from({ length: count }, (_, idx) => ({
    playerId: `p${idx + 1}`,
    nickname: `Player${idx + 1}`,
    avatarConfig: '{}',
    isBot: false,
    seatIndex: idx,
  }));
}

describe('@arenaverse/game-undercover', () => {
  it('exports pure TS modules only and never re-exports client', () => {
    expect(pureIndex.undercoverGame.id).toBe('undercover');
    expect('UndercoverStage' in pureIndex).toBe(false);
  });

  it('provides 42 curated bilingual ID/EN word pairs with >=4 distinct non-spoiler clues per side', () => {
    expect(WORD_PAIRS.length).toBeGreaterThanOrEqual(42);
    const ids = new Set<string>();

    for (const pair of WORD_PAIRS) {
      expect(ids.has(pair.id)).toBe(false);
      ids.add(pair.id);
      expect(pair.category.id.trim().length).toBeGreaterThan(0);
      expect(pair.category.en.trim().length).toBeGreaterThan(0);
      expect(pair.civilian.id.trim().length).toBeGreaterThan(0);
      expect(pair.civilian.en.trim().length).toBeGreaterThan(0);
      expect(pair.undercover.id.trim().length).toBeGreaterThan(0);
      expect(pair.undercover.en.trim().length).toBeGreaterThan(0);

      for (const locale of ['id', 'en'] as const) {
        const civNorm = normalizeWord(pair.civilian[locale]);
        const undNorm = normalizeWord(pair.undercover[locale]);
        expect(civNorm).not.toBe(undNorm);

        for (const list of [pair.cluesCivilian[locale], pair.cluesUndercover[locale]]) {
          expect(list.length).toBeGreaterThanOrEqual(4);
          const unique = new Set(list.map((c) => normalizeWord(c)));
          expect(unique.size).toBe(list.length);

          for (const clue of list) {
            const clueNorm = normalizeWord(clue);
            expect(clue.trim().length).toBeGreaterThan(0);
            expect(clue.length).toBeLessThanOrEqual(40);
            expect(clueNorm.includes(civNorm)).toBe(false);
            expect(clueNorm.includes(undNorm)).toBe(false);
          }
        }
      }
    }
  });

  it('assigns roles according to player count and houseRules.enableMrWhite', () => {
    const s4 = undercoverGame.createInitialState(makePlayers(4), { seed: 11, locale: 'id', mode: 'party' }, 0);
    expect(s4.players.filter((p) => p.role === 'undercover').length).toBe(1);
    expect(s4.players.filter((p) => p.role === 'mr_white').length).toBe(0);
    expect(s4.players.filter((p) => p.role === 'civilian').length).toBe(3);

    const s5 = undercoverGame.createInitialState(makePlayers(5), { seed: 22, locale: 'en', mode: 'party' }, 0);
    expect(s5.players.filter((p) => p.role === 'undercover').length).toBe(1);
    expect(s5.players.filter((p) => p.role === 'mr_white').length).toBe(1);
    expect(s5.players.filter((p) => p.role === 'civilian').length).toBe(3);

    const s5NoWhite = undercoverGame.createInitialState(
      makePlayers(5),
      { seed: 22, locale: 'en', mode: 'party', houseRules: { enableMrWhite: false } },
      0,
    );
    expect(s5NoWhite.players.filter((p) => p.role === 'undercover').length).toBe(1);
    expect(s5NoWhite.players.filter((p) => p.role === 'mr_white').length).toBe(0);
    expect(s5NoWhite.players.filter((p) => p.role === 'civilian').length).toBe(4);

    const s8 = undercoverGame.createInitialState(makePlayers(8), { seed: 33, locale: 'id', mode: 'party' }, 0);
    expect(s8.players.filter((p) => p.role === 'undercover').length).toBe(2);
    expect(s8.players.filter((p) => p.role === 'mr_white').length).toBe(1);
    expect(s8.players.filter((p) => p.role === 'civilian').length).toBe(5);
  });

  it('strictly isolates hidden roles and secret words across Civilian, Undercover, Mr. White, and Spectator', () => {
    const state = undercoverGame.createInitialState(makePlayers(6), { seed: 42, locale: 'en', mode: 'party' }, 1000);
    const pair = findWordPairById(state.wordPairId)!;
    const civ = state.players.find((p) => p.role === 'civilian')!;
    const und = state.players.find((p) => p.role === 'undercover')!;
    const mw = state.players.find((p) => p.role === 'mr_white')!;

    const vCiv = undercoverGame.projectStateForPlayer(state, civ.playerId);
    const vUnd = undercoverGame.projectStateForPlayer(state, und.playerId);
    const vMw = undercoverGame.projectStateForPlayer(state, mw.playerId);
    const vSpec = undercoverGame.projectStateForPlayer(state, null);

    // Alive Civilian & Undercover see ONLY their word, NOT their role
    expect(vCiv.mySecretWord).toBe(pair.civilian.en);
    expect(vCiv.isMrWhite).toBe(false);
    expect('myRole' in vCiv).toBe(false);

    expect(vUnd.mySecretWord).toBe(pair.undercover.en);
    expect(vUnd.isMrWhite).toBe(false);
    expect('myRole' in vUnd).toBe(false);

    // Mr. White sees null word and isMrWhite: true
    expect(vMw.mySecretWord).toBeNull();
    expect(vMw.isMrWhite).toBe(true);

    // Spectator sees null word and isMrWhite: false
    expect(vSpec.mySecretWord).toBeNull();
    expect(vSpec.isMrWhite).toBe(false);

    // Public player list leaks zero roles or words while alive
    for (const view of [vCiv, vUnd, vMw, vSpec]) {
      expect(view.players.every((p) => p.revealedRole === null)).toBe(true);
      expect(view.players.every((p) => p.revealedWord === null)).toBe(true);
      expect(view.revealedCivilianWord).toBeNull();
      expect(view.revealedUndercoverWord).toBeNull();
      expect(JSON.stringify(view.players)).not.toContain(pair.civilian.en);
      expect(JSON.stringify(view.players)).not.toContain(pair.undercover.en);
      expect('wordPairId' in view).toBe(false);
    }
  });

  it('runs full clue -> voting -> Mr. White elimination -> correct guess immediate win flow', () => {
    let state: UndercoverState = undercoverGame.createInitialState(
      makePlayers(5),
      { seed: 77, locale: 'en', mode: 'party' },
      1000,
    );
    const pair = findWordPairById(state.wordPairId)!;
    const mw = state.players.find((p) => p.role === 'mr_white')!;
    const civ = state.players.find((p) => p.role === 'civilian')!;

    // Verify 1Hz throttle inside clue phase
    const sameRef = undercoverGame.tick!(state, 200, 1200);
    expect(sameRef).toBe(state);
    const nextSec = undercoverGame.tick!(state, 500, 2100);
    expect(nextSec).not.toBe(state);
    expect(nextSec.phaseRemainingMs).toBe(CLUE_DURATION_MS - 1100);

    // All alive players submit clues in order (sanitizing >40 chars too)
    let now = 2000;
    for (let i = 0; i < 5; i += 1) {
      const turnId = state.clueOrder[state.clueTurnIndex];
      const text = i === 0 ? `   ${'a'.repeat(55)}   ` : `clue number ${i + 1}`;
      state = undercoverGame.applyAction(state, turnId, { type: 'SUBMIT_CLUE', text }, now);
      now += 500;
    }

    expect(state.clues[0].text.length).toBe(40);
    expect(state.phase).toBe('voting');
    expect(state.phaseRemainingMs).toBe(VOTING_DURATION_MS);

    // Cannot vote self
    expect(undercoverGame.validateAction(state, mw.playerId, { type: 'CAST_VOTE', targetPlayerId: mw.playerId }).ok).toBe(false);

    // Everyone votes out Mr. White (Mr. White votes a civilian)
    for (const p of state.players) {
      const target = p.playerId === mw.playerId ? civ.playerId : mw.playerId;
      state = undercoverGame.applyAction(state, p.playerId, { type: 'CAST_VOTE', targetPlayerId: target }, now);
      now += 200;
    }

    // All alive voted -> immediately enters mr_white_guess!
    expect(state.phase).toBe('mr_white_guess');
    expect(state.mrWhitePlayerId).toBe(mw.playerId);
    expect(state.phaseRemainingMs).toBe(MR_WHITE_GUESS_DURATION_MS);
    expect(state.players.find((p) => p.playerId === mw.playerId)?.alive).toBe(false);

    // Non-Mr. White cannot guess
    expect(undercoverGame.validateAction(state, civ.playerId, { type: 'MR_WHITE_GUESS', text: 'test' }).ok).toBe(false);

    // Eliminated Mr. White sees revealedRole === 'mr_white' publicly, secret words still hidden
    const midView = undercoverGame.projectStateForPlayer(state, null);
    expect(midView.players.find((p) => p.playerId === mw.playerId)?.revealedRole).toBe('mr_white');
    expect(midView.revealedCivilianWord).toBeNull();
    expect(midView.revealedUndercoverWord).toBeNull();

    // Case-insensitive exact match wins IMMEDIATELY for Mr. White
    state = undercoverGame.applyAction(
      state,
      mw.playerId,
      { type: 'MR_WHITE_GUESS', text: `  ${pair.civilian.en.toUpperCase()}  ` },
      now + 1000,
    );
    expect(state.phase).toBe('finished');
    expect(state.winnerTeam).toBe('mr_white');
    expect(state.winnerPlayerIds).toEqual([mw.playerId]);

    // After finish, roles & words are cleanly revealed for podium
    const endView = undercoverGame.projectStateForPlayer(state, null);
    expect(endView.revealedCivilianWord).toBe(pair.civilian.en);
    expect(endView.revealedUndercoverWord).toBe(pair.undercover.en);
    expect(endView.players.every((p) => p.revealedRole !== null)).toBe(true);
    expect(endView.outcome?.rankings[0].playerId).toBe(mw.playerId);
  });

  it('handles tie votes cleanly without elimination and reaches Civilian win after removing impostors', () => {
    let state: UndercoverState = undercoverGame.createInitialState(
      makePlayers(4),
      { seed: 105, locale: 'id', mode: 'party' },
      0,
    );
    const und = state.players.find((p) => p.role === 'undercover')!;
    const civs = state.players.filter((p) => p.role === 'civilian');

    // Auto-skip all clues via tick timeout
    let now = 0;
    for (let i = 0; i < 4; i += 1) {
      now += CLUE_DURATION_MS + 100;
      state = undercoverGame.tick!(state, CLUE_DURATION_MS + 100, now);
    }
    expect(state.phase).toBe('voting');
    expect(state.clues.every((c) => c.skipped)).toBe(true);

    // Force exact 2-2 tie
    state = undercoverGame.applyAction(state, civs[0].playerId, { type: 'CAST_VOTE', targetPlayerId: und.playerId }, now + 100);
    state = undercoverGame.applyAction(state, civs[1].playerId, { type: 'CAST_VOTE', targetPlayerId: und.playerId }, now + 200);
    state = undercoverGame.applyAction(state, und.playerId, { type: 'CAST_VOTE', targetPlayerId: civs[0].playerId }, now + 300);
    state = undercoverGame.applyAction(state, civs[2].playerId, { type: 'CAST_VOTE', targetPlayerId: civs[0].playerId }, now + 400);

    expect(state.phase).toBe('round_reveal');
    expect(state.roundWasTie).toBe(true);
    expect(state.roundEliminatedPlayerId).toBeNull();
    expect(state.players.every((p) => p.alive)).toBe(true);

    // Advance past 3.5s reveal -> Round 2
    now += ROUND_REVEAL_DURATION_MS + 500;
    state = undercoverGame.tick!(state, ROUND_REVEAL_DURATION_MS + 100, now);
    expect(state.phase).toBe('clue');
    expect(state.round).toBe(2);

    // Skip clues again and vote out Undercover -> Civilians win after round_reveal
    for (let i = 0; i < 4; i += 1) {
      now += CLUE_DURATION_MS + 100;
      state = undercoverGame.tick!(state, CLUE_DURATION_MS + 100, now);
    }
    for (const p of state.players) {
      const target = p.playerId === und.playerId ? civs[0].playerId : und.playerId;
      state = undercoverGame.applyAction(state, p.playerId, { type: 'CAST_VOTE', targetPlayerId: target }, now + 100);
    }
    expect(state.phase).toBe('round_reveal');
    expect(state.roundEliminatedPlayerId).toBe(und.playerId);

    now += ROUND_REVEAL_DURATION_MS + 100;
    state = undercoverGame.tick!(state, ROUND_REVEAL_DURATION_MS + 100, now);
    expect(state.phase).toBe('finished');
    expect(state.winnerTeam).toBe('civilians');
  });

  it('produces valid bot actions across clue, voting, and mr_white_guess phases', () => {
    const botPlayers = makePlayers(5).map((p, idx) => ({
      ...p,
      isBot: true,
      botDifficulty: (['easy', 'medium', 'hard', 'medium', 'hard'] as const)[idx],
    }));

    let state = undercoverGame.createInitialState(botPlayers, { seed: 2026, locale: 'en', mode: 'solo' }, 0);
    const rng = createMulberry32(99);
    let now = 500;
    let steps = 0;

    while (state.phase !== 'finished' && steps < 200) {
      steps += 1;
      if (state.phase === 'round_reveal') {
        now += ROUND_REVEAL_DURATION_MS + 100;
        state = undercoverGame.tick!(state, ROUND_REVEAL_DURATION_MS + 100, now);
        continue;
      }

      let acted = false;
      for (const p of state.players) {
        const view = undercoverGame.projectStateForPlayer(state, p.playerId);
        const action = undercoverGame.computeBotAction(
          view,
          p.playerId,
          p.botDifficulty ?? 'medium',
          rng,
          now,
        );
        if (action) {
          expect(undercoverGame.validateAction(state, p.playerId, action).ok).toBe(true);
          state = undercoverGame.applyAction(state, p.playerId, action, now);
          now += 300;
          acted = true;
          break;
        }
      }
      if (!acted) {
        now += 1000;
        state = undercoverGame.tick!(state, 1000, now);
      }
    }

    expect(state.phase).toBe('finished');
    expect(undercoverGame.getOutcome(state)).not.toBeNull();
    expect(state.winnerTeam).not.toBeNull();
  });
});
