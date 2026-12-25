import { describe, expect, it } from 'vitest';
import { createMulberry32, type PlayerSlot } from '@arenaverse/game-sdk';
import {
  TRIVIA_CATEGORIES,
  TRIVIA_QUESTIONS,
  findQuestionById,
} from './questions';
import {
  TRIVIA_QUESTION_COUNT,
  TRIVIA_QUESTION_DURATION_MS,
  TRIVIA_REVEAL_DURATION_MS,
  calculateTriviaScore,
} from './core';
import { triviaArenaGame } from './bot';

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

describe('@arenaverse/game-trivia-arena', () => {
  it('contains 100 unique bilingual questions (20 per category) with valid varied correctIndex', () => {
    expect(TRIVIA_QUESTIONS.length).toBe(100);

    const ids = new Set<string>();
    const countsByCategory: Record<string, number> = {};
    const countsByCorrect: Record<number, number> = { 0: 0, 1: 0, 2: 0, 3: 0 };

    for (const q of TRIVIA_QUESTIONS) {
      expect(ids.has(q.id)).toBe(false);
      ids.add(q.id);

      expect(TRIVIA_CATEGORIES).toContain(q.category);
      countsByCategory[q.category] = (countsByCategory[q.category] ?? 0) + 1;

      expect(q.question.id.trim().length).toBeGreaterThan(0);
      expect(q.question.en.trim().length).toBeGreaterThan(0);
      expect(q.options.id.length).toBe(4);
      expect(q.options.en.length).toBe(4);
      for (const opt of [...q.options.id, ...q.options.en]) {
        expect(opt.trim().length).toBeGreaterThan(0);
      }

      expect([0, 1, 2, 3]).toContain(q.correctIndex);
      countsByCorrect[q.correctIndex] += 1;
    }

    for (const cat of TRIVIA_CATEGORIES) {
      expect(countsByCategory[cat]).toBe(20);
    }

    expect(countsByCorrect[0]).toBe(25);
    expect(countsByCorrect[1]).toBe(25);
    expect(countsByCorrect[2]).toBe(25);
    expect(countsByCorrect[3]).toBe(25);
  });

  it('strictly isolates correctIndex and botHintCorrectIndex during question phase', () => {
    const players = makePlayers([
      { playerId: 'human1', nickname: 'Human', isBot: false },
      { playerId: 'bot1', nickname: 'Bot', isBot: true, botDifficulty: 'medium' },
    ]);
    let state = triviaArenaGame.createInitialState(
      players,
      { seed: 42, locale: 'id', mode: 'party', houseRules: { category: 'science' } },
      1000,
    );

    expect(state.questionIds.length).toBe(TRIVIA_QUESTION_COUNT);
    expect(new Set(state.questionIds).size).toBe(TRIVIA_QUESTION_COUNT);
    for (const qid of state.questionIds) {
      expect(findQuestionById(qid)?.category).toBe('science');
    }

    const humanView = triviaArenaGame.projectStateForPlayer(state, 'human1');
    const spectatorView = triviaArenaGame.projectStateForPlayer(state, null);
    const botView = triviaArenaGame.projectStateForPlayer(state, 'bot1');

    const activeQuestion = findQuestionById(state.questionIds[0])!;

    expect(humanView.correctIndex).toBeNull();
    expect(humanView.botHintCorrectIndex).toBeUndefined();
    expect('botHintCorrectIndex' in humanView).toBe(false);

    expect(spectatorView.correctIndex).toBeNull();
    expect(spectatorView.botHintCorrectIndex).toBeUndefined();
    expect('botHintCorrectIndex' in spectatorView).toBe(false);

    expect(botView.correctIndex).toBeNull();
    expect(botView.botHintCorrectIndex).toBe(activeQuestion.correctIndex);

    // Even after human answers while waiting for bot, correctness stays hidden!
    state = triviaArenaGame.applyAction(
      state,
      'human1',
      { type: 'ANSWER', optionIndex: activeQuestion.correctIndex },
      2000,
    );
    expect(state.phase).toBe('question');
    const waitingHuman = triviaArenaGame.projectStateForPlayer(state, 'human1');
    expect(waitingHuman.correctIndex).toBeNull();
    expect(waitingHuman.botHintCorrectIndex).toBeUndefined();
    expect(waitingHuman.myAnswerIndex).toBe(activeQuestion.correctIndex);
    expect(waitingHuman.players[0].score).toBe(0);
    expect(waitingHuman.players[0].lastAnswerCorrect).toBeNull();
    expect(waitingHuman.players[0].lastPointsDelta).toBe(0);

    // Once all players answer, phase switches to 'reveal' and botHintCorrectIndex disappears
    const wrongIdx = ((activeQuestion.correctIndex + 1) % 4) as 0 | 1 | 2 | 3;
    state = triviaArenaGame.applyAction(
      state,
      'bot1',
      { type: 'ANSWER', optionIndex: wrongIdx },
      3000,
    );
    expect(state.phase).toBe('reveal');

    const revealHuman = triviaArenaGame.projectStateForPlayer(state, 'human1');
    const revealBot = triviaArenaGame.projectStateForPlayer(state, 'bot1');
    const revealSpec = triviaArenaGame.projectStateForPlayer(state, null);

    expect(revealHuman.correctIndex).toBe(activeQuestion.correctIndex);
    expect(revealSpec.correctIndex).toBe(activeQuestion.correctIndex);
    expect(revealBot.correctIndex).toBe(activeQuestion.correctIndex);
    expect(revealBot.botHintCorrectIndex).toBeUndefined();
    expect(revealHuman.players[0].lastAnswerCorrect).toBe(true);
    expect(revealHuman.players[0].lastPointsDelta).toBeGreaterThan(100);
    expect(revealHuman.players[1].lastAnswerCorrect).toBe(false);
    expect(revealHuman.players[1].lastPointsDelta).toBe(0);
  });

  it('computes speed + streak scoring accurately and caps streak bonus at +100', () => {
    expect(calculateTriviaScore(15_000, 1)).toBe(200);
    expect(calculateTriviaScore(7_500, 1)).toBe(150);
    expect(calculateTriviaScore(0, 1)).toBe(100);
    expect(calculateTriviaScore(15_000, 2)).toBe(225);
    expect(calculateTriviaScore(15_000, 3)).toBe(250);
    expect(calculateTriviaScore(15_000, 5)).toBe(300);
    expect(calculateTriviaScore(15_000, 8)).toBe(300);
  });

  it('throttles tick on 1s boundaries and completes a full 8-question match with bots', () => {
    const players = makePlayers([
      { playerId: 'p1', nickname: 'Rina', isBot: false },
      { playerId: 'b1', nickname: 'BotEasy', isBot: true, botDifficulty: 'easy' },
      { playerId: 'b2', nickname: 'BotHard', isBot: true, botDifficulty: 'hard' },
    ]);
    let now = 10_000;
    let state = triviaArenaGame.createInitialState(
      players,
      { seed: 2026, locale: 'en', mode: 'solo' },
      now,
    );

    // Tick within same second returns identical state object reference
    expect(triviaArenaGame.tick!(state, 250, now + 250)).toBe(state);
    // Tick crossing 1s boundary returns new object
    const nextSec = triviaArenaGame.tick!(state, 250, now + 1100);
    expect(nextSec).not.toBe(state);
    expect(nextSec.phaseRemainingMs).toBe(TRIVIA_QUESTION_DURATION_MS - 1100);

    // Synthetic dtMs fallback triggers reveal immediately
    const forcedReveal = triviaArenaGame.tick!(state, TRIVIA_QUESTION_DURATION_MS, now);
    expect(forcedReveal.phase).toBe('reveal');

    // Full 8-question match simulation
    const rng = createMulberry32(99);
    const seenQuestions = new Set<string>();
    let expectedTotalP1 = 0;
    let expectedStreakP1 = 0;

    for (let qIdx = 0; qIdx < TRIVIA_QUESTION_COUNT; qIdx += 1) {
      expect(state.phase).toBe('question');
      expect(state.questionIndex).toBe(qIdx);
      const qid = state.questionIds[qIdx];
      expect(seenQuestions.has(qid)).toBe(false);
      seenQuestions.add(qid);

      const q = findQuestionById(qid)!;

      // Bots wait before natural reaction time
      const earlyHard = triviaArenaGame.computeBotAction(
        triviaArenaGame.projectStateForPlayer(state, 'b2'),
        'b2',
        'hard',
        rng,
        now + 500,
      );
      expect(earlyHard).toBeNull();

      // Human answers at +3000ms (remaining 12000ms)
      now += 3000;
      const pickCorrect = qIdx !== 5; // Test streak reset on Q6!
      const p1Option = pickCorrect
        ? q.correctIndex
        : (((q.correctIndex + 1) % 4) as 0 | 1 | 2 | 3);

      state = triviaArenaGame.applyAction(state, 'p1', { type: 'ANSWER', optionIndex: p1Option }, now);
      if (pickCorrect) {
        expectedStreakP1 += 1;
        expectedTotalP1 += calculateTriviaScore(12_000, expectedStreakP1);
      } else {
        expectedStreakP1 = 0;
      }

      // Advance past bot reaction delays so both bots answer
      now += 2500;
      state = triviaArenaGame.tick!(state, 2500, now);

      for (const botId of ['b1', 'b2'] as const) {
        const diff = botId === 'b1' ? 'easy' : 'hard';
        const botAct = triviaArenaGame.computeBotAction(
          triviaArenaGame.projectStateForPlayer(state, botId),
          botId,
          diff,
          rng,
          now,
        );
        expect(botAct).not.toBeNull();
        state = triviaArenaGame.applyAction(state, botId, botAct!, now);
      }

      // All 3 players answered -> transitioned early to 'reveal'
      expect(state.phase).toBe('reveal');

      // Advance through reveal timer
      now += TRIVIA_REVEAL_DURATION_MS;
      state = triviaArenaGame.tick!(state, TRIVIA_REVEAL_DURATION_MS, now);
    }

    expect(state.phase).toBe('finished');
    expect(seenQuestions.size).toBe(TRIVIA_QUESTION_COUNT);

    const p1 = state.players.find((p) => p.playerId === 'p1')!;
    expect(p1.score).toBe(expectedTotalP1);
    expect(p1.correctCount).toBe(7);
    expect(p1.bestStreak).toBe(5);

    const outcome = triviaArenaGame.getOutcome(state);
    expect(outcome).not.toBeNull();
    expect(outcome!.rankings.length).toBe(3);
    expect(outcome!.rankings[0].rank).toBe(1);
    expect(outcome!.matchSummary.totalQuestions).toBe(8);
  });
});
