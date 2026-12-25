import type { BotDifficulty } from '@arenaverse/game-sdk';
import {
  GENERIC_MR_WHITE_CLUES,
  WORD_PAIRS,
  normalizeWord,
  type UndercoverWordPair,
} from './word-pairs';
import {
  createUndercoverDefinition,
  type UndercoverAction,
  type UndercoverPlayerView,
} from './core';

interface SecretMatch {
  pair: UndercoverWordPair;
  side: 'civilian' | 'undercover';
}

function findSecretMatch(secretWord: string, locale: 'id' | 'en'): SecretMatch | null {
  const norm = normalizeWord(secretWord);
  for (const pair of WORD_PAIRS) {
    if (normalizeWord(pair.civilian[locale]) === norm) {
      return { pair, side: 'civilian' };
    }
    if (normalizeWord(pair.undercover[locale]) === norm) {
      return { pair, side: 'undercover' };
    }
  }
  return null;
}

function pickRandom<T>(items: readonly T[], rng: () => number): T {
  return items[Math.floor(rng() * items.length)];
}

function tokenize(text: string): Set<string> {
  return new Set(
    normalizeWord(text)
      .split(' ')
      .filter((t) => t.length >= 3),
  );
}

function pickClueForBot(
  view: UndercoverPlayerView,
  rng: () => number,
): string {
  const used = new Set(view.clues.map((c) => normalizeWord(c.text)));
  const locale = view.locale;

  if (view.isMrWhite) {
    const generic = GENERIC_MR_WHITE_CLUES[locale];
    const unused = generic.filter((c) => !used.has(normalizeWord(c)));
    return unused.length > 0 ? pickRandom(unused, rng) : pickRandom(generic, rng);
  }

  if (view.mySecretWord) {
    const match = findSecretMatch(view.mySecretWord, locale);
    if (match) {
      const pool =
        match.side === 'civilian'
          ? match.pair.cluesCivilian[locale]
          : match.pair.cluesUndercover[locale];
      const unused = pool.filter((c) => !used.has(normalizeWord(c)));
      if (unused.length > 0) return pickRandom(unused, rng);
      if (pool.length > 0) return pickRandom(pool, rng);
    }
  }

  const fallback = GENERIC_MR_WHITE_CLUES[locale];
  return pickRandom(fallback, rng);
}

function pickVoteTarget(
  view: UndercoverPlayerView,
  botId: string,
  difficulty: BotDifficulty,
  rng: () => number,
): string | null {
  const candidates = view.players.filter((p) => p.alive && p.playerId !== botId);
  if (candidates.length === 0) return null;

  if (difficulty === 'easy') {
    // Easy bot still slightly dislikes skipped clues
    const skipped = candidates.filter((c) =>
      view.clues.some((cl) => cl.playerId === c.playerId && cl.skipped),
    );
    if (skipped.length > 0 && rng() < 0.45) {
      return pickRandom(skipped, rng).playerId;
    }
    return pickRandom(candidates, rng).playerId;
  }

  const locale = view.locale;
  const genericSet = new Set(GENERIC_MR_WHITE_CLUES[locale].map((c) => normalizeWord(c)));
  const match = view.mySecretWord ? findSecretMatch(view.mySecretWord, locale) : null;
  const sameSideSet = match
    ? new Set(
        (match.side === 'civilian'
          ? match.pair.cluesCivilian[locale]
          : match.pair.cluesUndercover[locale]
        ).map((c) => normalizeWord(c)),
      )
    : null;
  const otherSideSet = match
    ? new Set(
        (match.side === 'civilian'
          ? match.pair.cluesUndercover[locale]
          : match.pair.cluesCivilian[locale]
        ).map((c) => normalizeWord(c)),
      )
    : null;

  const clueFreq = new Map<string, number>();
  for (const cl of view.clues) {
    if (cl.skipped) continue;
    const norm = normalizeWord(cl.text);
    clueFreq.set(norm, (clueFreq.get(norm) ?? 0) + 1);
  }

  const scored = candidates.map((cand) => {
    let suspicion = rng() * (difficulty === 'hard' ? 0.8 : 2.2);
    const playerClues = view.clues.filter((cl) => cl.playerId === cand.playerId);

    for (const cl of playerClues) {
      const norm = normalizeWord(cl.text);
      if (cl.skipped || norm.length === 0) {
        suspicion += difficulty === 'hard' ? 3.5 : 2.0;
        continue;
      }
      // Repeated clue copied from someone else looks suspicious
      if ((clueFreq.get(norm) ?? 0) > 1) {
        suspicion += difficulty === 'hard' ? 2.5 : 1.5;
      }
      if (genericSet.has(norm)) {
        suspicion += difficulty === 'hard' ? 3.0 : 1.8;
      }
      if (otherSideSet?.has(norm)) {
        suspicion += difficulty === 'hard' ? 4.5 : 2.4;
      } else if (sameSideSet?.has(norm)) {
        suspicion -= difficulty === 'hard' ? 2.5 : 1.2;
      }
    }

    // Small bandwagon awareness on hard
    if (difficulty === 'hard' && cand.votesReceived > 0) {
      suspicion += Math.min(1.5, cand.votesReceived * 0.45);
    }

    return { playerId: cand.playerId, suspicion };
  });

  scored.sort((a, b) => b.suspicion - a.suspicion);
  return scored[0].playerId;
}

function pickMrWhiteGuess(
  view: UndercoverPlayerView,
  botId: string,
  difficulty: BotDifficulty,
  rng: () => number,
): string {
  const locale = view.locale;
  const categoryNorm = normalizeWord(view.category);
  const categoryMatches = WORD_PAIRS.filter(
    (p) => normalizeWord(p.category[locale]) === categoryNorm,
  );
  const pool = categoryMatches.length > 0 ? categoryMatches : WORD_PAIRS;

  if (difficulty === 'easy') {
    return pickRandom(pool, rng).civilian[locale];
  }

  const otherClues = view.clues.filter((c) => c.playerId !== botId && !c.skipped);
  const spokenNorms = new Set(otherClues.map((c) => normalizeWord(c.text)));
  const spokenTokens = new Set<string>();
  for (const cl of otherClues) {
    for (const tok of tokenize(cl.text)) {
      spokenTokens.add(tok);
    }
  }

  const scored = pool.map((pair) => {
    let score = rng() * 0.4;
    for (const clue of pair.cluesCivilian[locale]) {
      const norm = normalizeWord(clue);
      if (spokenNorms.has(norm)) {
        score += 5;
      } else {
        for (const tok of tokenize(clue)) {
          if (spokenTokens.has(tok)) score += 0.6;
        }
      }
    }
    return { word: pair.civilian[locale], score };
  });

  scored.sort((a, b) => b.score - a.score);
  if (difficulty === 'medium' && scored.length > 1) {
    const topSlice = scored.slice(0, Math.min(3, scored.length));
    return pickRandom(topSlice, rng).word;
  }
  return scored[0].word;
}

export function computeUndercoverBotAction(
  view: UndercoverPlayerView,
  botId: string,
  difficulty: BotDifficulty,
  rng: () => number,
): UndercoverAction | null {
  if (view.phase === 'finished' || view.phase === 'round_reveal') return null;

  const me = view.players.find((p) => p.playerId === botId);
  if (!me) return null;

  if (view.phase === 'clue') {
    if (!me.alive || view.currentTurnPlayerId !== botId) return null;
    return {
      type: 'SUBMIT_CLUE',
      text: pickClueForBot(view, rng),
    };
  }

  if (view.phase === 'voting') {
    if (!me.alive || me.hasVoted) return null;
    const targetPlayerId = pickVoteTarget(view, botId, difficulty, rng);
    if (!targetPlayerId) return null;
    return { type: 'CAST_VOTE', targetPlayerId };
  }

  if (view.phase === 'mr_white_guess') {
    if (view.mrWhitePlayerId !== botId) return null;
    return {
      type: 'MR_WHITE_GUESS',
      text: pickMrWhiteGuess(view, botId, difficulty, rng),
    };
  }

  return null;
}

export const undercoverGame = createUndercoverDefinition(computeUndercoverBotAction);
