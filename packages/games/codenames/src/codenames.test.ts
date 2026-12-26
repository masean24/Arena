import { describe, expect, it } from 'vitest';
import { createMulberry32, type BotDifficulty, type PlayerSlot } from '@arenaverse/game-sdk';
import {
  CODENAMES_WORDS,
  SEMANTIC_TAGS,
  TAG_CLUES,
  isSingleAlphabeticWord,
  normalizeCodenamesWord,
} from './words';
import {
  ASSASSIN_CARD_COUNT,
  BLUE_CARD_COUNT,
  BOARD_SIZE,
  CLUE_DURATION_MS,
  GUESS_DURATION_MS,
  NEUTRAL_CARD_COUNT,
  RED_CARD_COUNT,
  type CodenamesState,
} from './core';
import { codenamesGame, computeCodenamesBotAction } from './bot';
import * as pureIndex from './index';

function makePlayers(count: number, isBot = false, difficulty: BotDifficulty = 'medium'): PlayerSlot[] {
  return Array.from({ length: count }, (_, idx) => ({
    playerId: `p${idx + 1}`,
    nickname: `Agent${idx + 1}`,
    avatarConfig: '{}',
    isBot,
    botDifficulty: isBot ? difficulty : undefined,
    seatIndex: idx,
  }));
}

function findSafeClue(state: CodenamesState): string {
  const board = new Set(state.cards.filter((c) => !c.revealed).map((c) => normalizeCodenamesWord(c.word)));
  const candidates = ['SIGNAL', 'COSMIC', 'BEACON', 'ORBIT', 'VOYAGE', 'PULSE', 'CIPHER', 'ENIGMA'];
  for (const w of candidates) {
    if (!board.has(normalizeCodenamesWord(w))) return w;
  }
  return 'ZEBRA';
}

describe('@arenaverse/game-codenames', () => {
  it('exports pure TS modules only and never re-exports client', () => {
    expect(pureIndex.codenamesGame.id).toBe('codenames');
    expect('CodenamesStage' in pureIndex).toBe(false);
    expect('CodenamesStageProps' in pureIndex).toBe(false);
    expect(pureIndex.codenamesGame.profile).toBe('turn-based');
    expect(pureIndex.codenamesGame.tickRateHz).toBe(2);
    expect(pureIndex.codenamesGame.minPlayers).toBe(4);
    expect(pureIndex.codenamesGame.maxPlayers).toBe(8);
    expect(pureIndex.codenamesGame.publicMaxPlayers).toBe(8);
    expect(pureIndex.codenamesGame.rankedEnabled).toBe(false);
    expect(pureIndex.codenamesGame.overflowPolicy).toBe('spectate-rotate');
  });

  it('provides 120+ distinct bilingual tagged words and valid TAG_CLUES', () => {
    expect(CODENAMES_WORDS.length).toBeGreaterThanOrEqual(120);

    const ids = new Set<string>();
    const enWords = new Set<string>();
    const idWords = new Set<string>();
    const validTagSet = new Set<string>(SEMANTIC_TAGS);

    for (const entry of CODENAMES_WORDS) {
      expect(ids.has(entry.id)).toBe(false);
      ids.add(entry.id);

      const enNorm = normalizeCodenamesWord(entry.word.en);
      const idNorm = normalizeCodenamesWord(entry.word.id);
      expect(enWords.has(enNorm)).toBe(false);
      expect(idWords.has(idNorm)).toBe(false);
      enWords.add(enNorm);
      idWords.add(idNorm);

      expect(entry.tags.length).toBeGreaterThanOrEqual(2);
      expect(entry.tags.length).toBeLessThanOrEqual(3);
      for (const tag of entry.tags) {
        expect(validTagSet.has(tag)).toBe(true);
      }
      expect(new Set(entry.tags).size).toBe(entry.tags.length);
    }

    for (const tag of SEMANTIC_TAGS) {
      expect(TAG_CLUES[tag].en.length).toBeGreaterThanOrEqual(3);
      expect(TAG_CLUES[tag].id.length).toBeGreaterThanOrEqual(3);
      for (const clue of [...TAG_CLUES[tag].en, ...TAG_CLUES[tag].id]) {
        expect(isSingleAlphabeticWord(clue)).toBe(true);
      }
    }
  });

  it('creates a 25-card board with 9 red / 8 blue / 7 neutral / 1 assassin and proper team roles', () => {
    const mpState = codenamesGame.createInitialState(
      makePlayers(6),
      { seed: 42, locale: 'en', mode: 'party' },
      1000,
    );

    expect(mpState.cards.length).toBe(BOARD_SIZE);
    expect(mpState.cards.filter((c) => c.role === 'red').length).toBe(RED_CARD_COUNT);
    expect(mpState.cards.filter((c) => c.role === 'blue').length).toBe(BLUE_CARD_COUNT);
    expect(mpState.cards.filter((c) => c.role === 'neutral').length).toBe(NEUTRAL_CARD_COUNT);
    expect(mpState.cards.filter((c) => c.role === 'assassin').length).toBe(ASSASSIN_CARD_COUNT);
    expect(mpState.activeTeam).toBe('red');
    expect(mpState.phase).toBe('clue');
    expect(mpState.redRemaining).toBe(9);
    expect(mpState.blueRemaining).toBe(8);

    // Multiplayer seat assignment
    expect(mpState.players[0]).toMatchObject({ team: 'red', role: 'spymaster' });
    expect(mpState.players[1]).toMatchObject({ team: 'blue', role: 'spymaster' });
    expect(mpState.players[2]).toMatchObject({ team: 'red', role: 'operative' });
    expect(mpState.players[3]).toMatchObject({ team: 'blue', role: 'operative' });
    expect(mpState.players[4]).toMatchObject({ team: 'red', role: 'operative' });
    expect(mpState.players[5]).toMatchObject({ team: 'blue', role: 'operative' });

    // Solo default ('operative')
    const soloOp = codenamesGame.createInitialState(
      makePlayers(4),
      { seed: 42, locale: 'id', mode: 'solo' },
      1000,
    );
    expect(soloOp.players[0]).toMatchObject({ team: 'red', role: 'operative' });
    expect(soloOp.players[1]).toMatchObject({ team: 'red', role: 'spymaster' });
    expect(soloOp.players[2]).toMatchObject({ team: 'blue', role: 'spymaster' });
    expect(soloOp.players[3]).toMatchObject({ team: 'blue', role: 'operative' });

    // Solo spymaster mode
    const soloSpy = codenamesGame.createInitialState(
      makePlayers(4),
      { seed: 42, locale: 'id', mode: 'solo', houseRules: { humanRole: 'spymaster' } },
      1000,
    );
    expect(soloSpy.players[0]).toMatchObject({ team: 'red', role: 'spymaster' });
    expect(soloSpy.players[1]).toMatchObject({ team: 'blue', role: 'spymaster' });
    expect(soloSpy.players[2]).toMatchObject({ team: 'red', role: 'operative' });
    expect(soloSpy.players[3]).toMatchObject({ team: 'blue', role: 'operative' });
  });

  it('strictly isolates the keycard to Spymasters until the game finishes', () => {
    let state = codenamesGame.createInitialState(
      makePlayers(4),
      { seed: 101, locale: 'en', mode: 'party' },
      1000,
    );

    const redSpyView = codenamesGame.projectStateForPlayer(state, 'p1');
    const blueSpyView = codenamesGame.projectStateForPlayer(state, 'p2');
    const redOpView = codenamesGame.projectStateForPlayer(state, 'p3');
    const blueOpView = codenamesGame.projectStateForPlayer(state, 'p4');
    const specView = codenamesGame.projectStateForPlayer(state, null);

    // Spymasters see all 25 roles
    expect(redSpyView.cards.every((c) => c.role !== 'hidden')).toBe(true);
    expect(blueSpyView.cards.every((c) => c.role !== 'hidden')).toBe(true);
    expect(redSpyView.cards.filter((c) => c.role === 'assassin').length).toBe(1);

    // Operatives and Spectators MUST see 'hidden' for ALL unrevealed cards
    expect(redOpView.cards.every((c) => c.role === 'hidden')).toBe(true);
    expect(blueOpView.cards.every((c) => c.role === 'hidden')).toBe(true);
    expect(specView.cards.every((c) => c.role === 'hidden')).toBe(true);
    expect(specView.myPlayerId).toBeNull();
    expect(specView.myRole).toBeNull();

    // Trigger finish via assassin and verify all roles become visible to everyone
    const clue = findSafeClue(state);
    state = codenamesGame.applyAction(state, 'p1', { type: 'GIVE_CLUE', word: clue, count: 1 }, 2000);
    const assassinIdx = state.cards.findIndex((c) => c.role === 'assassin');
    state = codenamesGame.applyAction(state, 'p3', { type: 'GUESS_CARD', index: assassinIdx }, 3000);

    expect(state.phase).toBe('finished');
    const postOpView = codenamesGame.projectStateForPlayer(state, 'p3');
    const postSpecView = codenamesGame.projectStateForPlayer(state, null);
    expect(postOpView.cards.every((c) => c.role !== 'hidden')).toBe(true);
    expect(postSpecView.cards.every((c) => c.role !== 'hidden')).toBe(true);
  });

  it('validates GIVE_CLUE rules strictly including rejecting board words', () => {
    const state = codenamesGame.createInitialState(
      makePlayers(4),
      { seed: 77, locale: 'en', mode: 'party' },
      1000,
    );

    const boardWord = state.cards[0].word;

    // Operative cannot give clue
    expect(
      codenamesGame.validateAction(state, 'p3', { type: 'GIVE_CLUE', word: 'SIGNAL', count: 2 }).ok,
    ).toBe(false);
    // Blue spymaster cannot act on Red's turn
    expect(
      codenamesGame.validateAction(state, 'p2', { type: 'GIVE_CLUE', word: 'SIGNAL', count: 2 }).ok,
    ).toBe(false);
    // Reject literal board word (case-insensitive)
    expect(
      codenamesGame.validateAction(state, 'p1', { type: 'GIVE_CLUE', word: boardWord.toLowerCase(), count: 2 }).ok,
    ).toBe(false);
    // Reject multi-word, digits, and out-of-range counts
    expect(
      codenamesGame.validateAction(state, 'p1', { type: 'GIVE_CLUE', word: 'TWO WORDS', count: 2 }).ok,
    ).toBe(false);
    expect(
      codenamesGame.validateAction(state, 'p1', { type: 'GIVE_CLUE', word: 'CODE9', count: 2 }).ok,
    ).toBe(false);
    expect(
      codenamesGame.validateAction(state, 'p1', { type: 'GIVE_CLUE', word: 'SIGNAL', count: 0 }).ok,
    ).toBe(false);
    expect(
      codenamesGame.validateAction(state, 'p1', { type: 'GIVE_CLUE', word: 'SIGNAL', count: 10 }).ok,
    ).toBe(false);

    // Valid clue transitions to 'guess' with count + 1 guesses
    const clue = findSafeClue(state);
    expect(codenamesGame.validateAction(state, 'p1', { type: 'GIVE_CLUE', word: clue, count: 2 }).ok).toBe(true);
    const next = codenamesGame.applyAction(state, 'p1', { type: 'GIVE_CLUE', word: clue, count: 2 }, 2000);
    expect(next.phase).toBe('guess');
    expect(next.activeClue?.word).toBe(clue.toUpperCase());
    expect(next.activeClue?.count).toBe(2);
    expect(next.guessesRemaining).toBe(3);
    expect(next.phaseDurationMs).toBe(GUESS_DURATION_MS);
  });

  it('handles own-team, neutral, opponent, and assassin guesses accurately', () => {
    let state = codenamesGame.createInitialState(
      makePlayers(4),
      { seed: 202, locale: 'en', mode: 'party' },
      1000,
    );

    const redCards = state.cards.filter((c) => c.role === 'red').map((c) => c.index);
    const blueCards = state.cards.filter((c) => c.role === 'blue').map((c) => c.index);
    const neutralCards = state.cards.filter((c) => c.role === 'neutral').map((c) => c.index);
    const assassinIdx = state.cards.findIndex((c) => c.role === 'assassin');

    // Red gives clue count 2 (3 guesses allowed)
    state = codenamesGame.applyAction(state, 'p1', { type: 'GIVE_CLUE', word: findSafeClue(state), count: 2 }, 2000);

    // Own team card -> stays Red's turn, decrements redRemaining and guessesRemaining
    state = codenamesGame.applyAction(state, 'p3', { type: 'GUESS_CARD', index: redCards[0] }, 3000);
    expect(state.phase).toBe('guess');
    expect(state.activeTeam).toBe('red');
    expect(state.redRemaining).toBe(8);
    expect(state.guessesRemaining).toBe(2);

    // Neutral card -> ends turn immediately, switches to Blue clue phase
    state = codenamesGame.applyAction(state, 'p3', { type: 'GUESS_CARD', index: neutralCards[0] }, 4000);
    expect(state.phase).toBe('clue');
    expect(state.activeTeam).toBe('blue');

    // Blue gives clue and accidentally picks a Red card -> decrements redRemaining & passes back to Red
    state = codenamesGame.applyAction(state, 'p2', { type: 'GIVE_CLUE', word: findSafeClue(state), count: 1 }, 5000);
    state = codenamesGame.applyAction(state, 'p4', { type: 'GUESS_CARD', index: redCards[1] }, 6000);
    expect(state.redRemaining).toBe(7);
    expect(state.phase).toBe('clue');
    expect(state.activeTeam).toBe('red');

    // Blue card guess on Red's turn decrements blueRemaining and ends turn
    state = codenamesGame.applyAction(state, 'p1', { type: 'GIVE_CLUE', word: findSafeClue(state), count: 1 }, 7000);
    state = codenamesGame.applyAction(state, 'p3', { type: 'GUESS_CARD', index: blueCards[0] }, 8000);
    expect(state.blueRemaining).toBe(7);
    expect(state.activeTeam).toBe('blue');
    expect(state.phase).toBe('clue');

    // Assassin hit -> instant loss for Blue, Red wins immediately
    state = codenamesGame.applyAction(state, 'p2', { type: 'GIVE_CLUE', word: findSafeClue(state), count: 1 }, 9000);
    state = codenamesGame.applyAction(state, 'p4', { type: 'GUESS_CARD', index: assassinIdx }, 10000);
    expect(state.phase).toBe('finished');
    expect(state.winnerTeam).toBe('red');
    expect(state.winReason).toBe('assassin');

    const outcome = codenamesGame.getOutcome(state)!;
    expect(outcome.rankings.filter((r) => r.rank === 1).every((r) => r.score === 100)).toBe(true);
    expect(outcome.rankings.filter((r) => r.rank === 2).every((r) => r.score === 0)).toBe(true);
  });

  it('supports END_TURN and auto-passes when count + 1 guesses are exhausted', () => {
    let state = codenamesGame.createInitialState(
      makePlayers(4),
      { seed: 303, locale: 'en', mode: 'party' },
      1000,
    );
    const redCards = state.cards.filter((c) => c.role === 'red').map((c) => c.index);

    // Count 1 => 2 guesses max
    state = codenamesGame.applyAction(state, 'p1', { type: 'GIVE_CLUE', word: findSafeClue(state), count: 1 }, 2000);
    expect(state.guessesRemaining).toBe(2);
    state = codenamesGame.applyAction(state, 'p3', { type: 'GUESS_CARD', index: redCards[0] }, 3000);
    expect(state.phase).toBe('guess');
    expect(state.guessesRemaining).toBe(1);
    state = codenamesGame.applyAction(state, 'p3', { type: 'GUESS_CARD', index: redCards[1] }, 4000);
    expect(state.phase).toBe('clue');
    expect(state.activeTeam).toBe('blue');

    // Manual END_TURN during guess phase
    state = codenamesGame.applyAction(state, 'p2', { type: 'GIVE_CLUE', word: findSafeClue(state), count: 2 }, 5000);
    expect(codenamesGame.validateAction(state, 'p4', { type: 'END_TURN' }).ok).toBe(true);
    expect(codenamesGame.validateAction(state, 'p2', { type: 'END_TURN' }).ok).toBe(false); // spymaster cannot end turn
    state = codenamesGame.applyAction(state, 'p4', { type: 'END_TURN' }, 6000);
    expect(state.phase).toBe('clue');
    expect(state.activeTeam).toBe('red');
  });

  it('throttles tick updates to 1Hz and passes turn on phase timeout', () => {
    let state = codenamesGame.createInitialState(
      makePlayers(4),
      { seed: 404, locale: 'en', mode: 'party' },
      1000,
    );
    expect(state.phaseDurationMs).toBe(CLUE_DURATION_MS);

    // Sub-second tick returns exact same state reference
    const sameRef = codenamesGame.tick!(state, 200, 1200);
    expect(sameRef).toBe(state);

    // Crossing a 1-second boundary returns updated state
    const ticked = codenamesGame.tick!(state, 1000, 2000);
    expect(ticked).not.toBe(state);
    expect(ticked.phaseRemainingMs).toBe(CLUE_DURATION_MS - 1000);

    // Timeout advances clue turn to Blue team
    const timedOut = codenamesGame.tick!(ticked, CLUE_DURATION_MS, 1000 + CLUE_DURATION_MS);
    expect(timedOut.phase).toBe('clue');
    expect(timedOut.activeTeam).toBe('blue');
    expect(timedOut.phaseRemainingMs).toBe(CLUE_DURATION_MS);
  });

  it('wins immediately when a team uncovers its final remaining card', () => {
    let state = codenamesGame.createInitialState(
      makePlayers(4),
      { seed: 505, locale: 'en', mode: 'party' },
      1000,
    );
    const redCards = state.cards.filter((c) => c.role === 'red').map((c) => c.index);

    state = codenamesGame.applyAction(state, 'p1', { type: 'GIVE_CLUE', word: findSafeClue(state), count: 9 }, 2000);
    for (const idx of redCards) {
      state = codenamesGame.applyAction(state, 'p3', { type: 'GUESS_CARD', index: idx }, 3000 + idx * 100);
    }

    expect(state.phase).toBe('finished');
    expect(state.winnerTeam).toBe('red');
    expect(state.winReason).toBe('all_cards');
    expect(state.redRemaining).toBe(0);
    expect(codenamesGame.getOutcome(state)?.matchSummary.winReason).toBe('all_cards');
  });

  it('completes full deterministic bot-vs-bot matches in EN and ID across seeds', () => {
    const configs: Array<{ seed: number; locale: 'id' | 'en'; players: number; diff: BotDifficulty }> = [
      { seed: 11, locale: 'en', players: 4, diff: 'hard' },
      { seed: 22, locale: 'id', players: 4, diff: 'medium' },
      { seed: 33, locale: 'en', players: 8, diff: 'easy' },
      { seed: 44, locale: 'id', players: 6, diff: 'hard' },
    ];

    for (const cfg of configs) {
      const rng = createMulberry32(cfg.seed * 97);
      let nowMs = 10_000;
      let state = codenamesGame.createInitialState(
        makePlayers(cfg.players, true, cfg.diff),
        { seed: cfg.seed, locale: cfg.locale, mode: 'party' },
        nowMs,
      );

      let steps = 0;
      while (state.phase !== 'finished' && steps < 220) {
        steps += 1;
        nowMs += 1500;
        let acted = false;

        for (const p of state.players) {
          const view = codenamesGame.projectStateForPlayer(state, p.playerId);
          const action = computeCodenamesBotAction(view, p.playerId, cfg.diff, rng, nowMs);
          if (!action) continue;

          const valid = codenamesGame.validateAction(state, p.playerId, action);
          expect(valid.ok).toBe(true);
          state = codenamesGame.applyAction(state, p.playerId, action, nowMs);
          acted = true;
          break;
        }

        expect(acted).toBe(true);
      }

      expect(state.phase).toBe('finished');
      const outcome = codenamesGame.getOutcome(state);
      expect(outcome).not.toBeNull();
      expect(outcome!.rankings.length).toBe(cfg.players);
      expect(outcome!.rankings.some((r) => r.rank === 1 && r.score === 100)).toBe(true);
      expect(outcome!.rankings.some((r) => r.rank === 2 && r.score === 0)).toBe(true);
    }
  });
});
