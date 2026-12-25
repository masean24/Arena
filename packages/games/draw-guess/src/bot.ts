import type { BotDifficulty } from '@arenaverse/game-sdk';
import { createDrawGuessDefinition, type DrawGuessAction, type DrawGuessPlayerView } from './core';
import { WORD_BANK, findWordByText, getWordText } from './word-bank';

export function matchesMaskedHint(candidate: string, maskedHint: string): boolean {
  if (candidate.length === 0) return false;
  if (maskedHint.length !== candidate.length * 2 - 1) return false;
  for (let i = 0; i < candidate.length; i += 1) {
    const h = maskedHint[i * 2];
    const c = candidate[i].toUpperCase();
    if (i < candidate.length - 1 && maskedHint[i * 2 + 1] !== ' ') return false;
    if (c === ' ' || c === '-') {
      if (h !== c) return false;
      continue;
    }
    if (h === '_') continue;
    if (h !== c) return false;
  }
  return true;
}

export function computeDrawGuessBotAction(
  view: DrawGuessPlayerView,
  botId: string,
  difficulty: BotDifficulty,
  rng: () => number,
): DrawGuessAction | null {
  const isDrawer = view.drawerPlayerId === botId;

  // Bot Drawer: choose word & draw vector strokes progressively
  if (isDrawer) {
    if (view.phase === 'choosing_word' && view.wordChoices.length > 0) {
      const idx = Math.floor(rng() * view.wordChoices.length);
      return { type: 'CHOOSE_WORD', wordId: view.wordChoices[idx].id };
    }
    if (view.phase === 'drawing' && view.secretWord) {
      const entry = findWordByText(view.secretWord, view.locale);
      if (!entry) return null;
      const nextStrokeIdx = view.strokes.length;
      if (nextStrokeIdx >= entry.strokes.length) return null;
      return { type: 'ADD_STROKES', strokes: [entry.strokes[nextStrokeIdx]] };
    }
    return null;
  }

  // Bot Guesser: strictly operates on maskedHint + stroke count (NEVER cheats!)
  if (view.phase !== 'drawing') return null;
  const me = view.players.find((p) => p.playerId === botId);
  if (!me || me.hasGuessed) return null;

  // Wait until at least 2 strokes appear before guessing
  if (view.strokes.length < 2 && rng() < 0.75) return null;

  const patternMatches = WORD_BANK.filter((entry) =>
    matchesMaskedHint(getWordText(entry, view.locale), view.maskedHint),
  );
  if (patternMatches.length === 0) return null;

  // Throttle guess probability by difficulty & revealed hint progress
  const revealedLetters = (view.maskedHint.match(/[A-Z]/g) ?? []).length;
  const baseChance =
    difficulty === 'easy'
      ? 0.22
      : difficulty === 'medium'
        ? 0.35 + revealedLetters * 0.12
        : 0.48 + revealedLetters * 0.2;
  if (rng() > baseChance) return null;

  // Avoid repeating guesses already visible in feed
  const guessedTexts = new Set(
    view.guessFeed.filter((g) => g.playerId === botId).map((g) => g.text.toLowerCase()),
  );
  const fresh = patternMatches.filter(
    (w) => !guessedTexts.has(getWordText(w, view.locale).toLowerCase()),
  );
  const pool = fresh.length > 0 ? fresh : patternMatches;
  const pick = pool[Math.floor(rng() * pool.length)];

  return { type: 'SUBMIT_GUESS', text: getWordText(pick, view.locale) };
}

export const drawGuessGame = createDrawGuessDefinition(computeDrawGuessBotAction);
