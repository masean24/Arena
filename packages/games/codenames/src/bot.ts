import type { BotDifficulty } from '@arenaverse/game-sdk';
import {
  SEMANTIC_TAGS,
  TAG_CLUES,
  findClueMatchingTags,
  getWordTags,
  isSingleAlphabeticWord,
  normalizeCodenamesWord,
  type SemanticTag,
} from './words';
import {
  createCodenamesDefinition,
  getOtherTeam,
  type CodenamesAction,
  type CodenamesPlayerView,
  type CodenamesTeam,
} from './core';

function pickRandom<T>(items: readonly T[], rng: () => number): T {
  return items[Math.floor(rng() * items.length)];
}

interface TagCandidate {
  tag: SemanticTag;
  score: number;
  friendlyMatches: number;
  opponentMatches: number;
  neutralMatches: number;
  assassinHits: number;
  clueWord: string;
}

function pickBestSpymasterClue(
  view: CodenamesPlayerView,
  myTeam: CodenamesTeam,
  difficulty: BotDifficulty,
  rng: () => number,
): CodenamesAction | null {
  const otherTeam = getOtherTeam(myTeam);
  const unrevealed = view.cards.filter((c) => !c.revealed);
  if (unrevealed.length === 0) return null;

  const boardWords = new Set(unrevealed.map((c) => normalizeCodenamesWord(c.word)));
  const usedClues = new Set(view.clueHistory.map((h) => normalizeCodenamesWord(h.word)));
  const fallbackPool = view.locale === 'id' ? ['SINYAL', 'SANDI', 'AGENT', 'MISI', 'KODE'] : ['SIGNAL', 'VECTOR', 'CIPHER', 'ASSET', 'TRACE'];

  const candidates: TagCandidate[] = [];

  for (const tag of SEMANTIC_TAGS) {
    let friendlyMatches = 0;
    let opponentMatches = 0;
    let neutralMatches = 0;
    let assassinHits = 0;

    for (const card of unrevealed) {
      const tags = getWordTags(card.word);
      if (!tags.includes(tag)) continue;

      if (card.role === myTeam) friendlyMatches += 1;
      else if (card.role === otherTeam) opponentMatches += 1;
      else if (card.role === 'neutral') neutralMatches += 1;
      else if (card.role === 'assassin') assassinHits += 1;
    }

    if (friendlyMatches === 0) continue;

    const validClues = TAG_CLUES[tag][view.locale].filter(
      (word) => isSingleAlphabeticWord(word) && !boardWords.has(normalizeCodenamesWord(word)),
    );
    if (validClues.length === 0) continue;

    const unusedClues = validClues.filter((w) => !usedClues.has(normalizeCodenamesWord(w)));
    const clueWord =
      unusedClues.length > 0 ? pickRandom(unusedClues, rng) : pickRandom(validClues, rng);

    const multiBonus = friendlyMatches >= 2 && assassinHits === 0 && opponentMatches === 0 ? 5 : 0;
    const score =
      friendlyMatches * 12 +
      multiBonus -
      assassinHits * 1000 -
      opponentMatches * 18 -
      neutralMatches * 6;

    candidates.push({
      tag,
      score,
      friendlyMatches,
      opponentMatches,
      neutralMatches,
      assassinHits,
      clueWord,
    });
  }

  // Always prefer assassin-free tags if any exist
  const safeCandidates = candidates.filter((c) => c.assassinHits === 0);
  const pool = safeCandidates.length > 0 ? safeCandidates : candidates;

  if (pool.length === 0) {
    const safeFallback =
      fallbackPool.find((w) => isSingleAlphabeticWord(w) && !boardWords.has(normalizeCodenamesWord(w))) ??
      'ALPHA';
    return { type: 'GIVE_CLUE', word: safeFallback, count: 1 };
  }

  pool.sort((a, b) => b.score - a.score || b.friendlyMatches - a.friendlyMatches);

  let chosen: TagCandidate;
  if (difficulty === 'hard') {
    chosen = pool[0];
  } else if (difficulty === 'medium') {
    const topSlice = pool.slice(0, Math.min(2, pool.length));
    chosen = pickRandom(topSlice, rng);
  } else {
    const topSlice = pool.slice(0, Math.min(3, pool.length));
    chosen = pickRandom(topSlice, rng);
  }

  const maxUsefulCount = view.cards.filter((c) => !c.revealed && c.role === myTeam).length;
  let count = Math.min(chosen.friendlyMatches, maxUsefulCount, 9);
  if (chosen.opponentMatches > 0 || chosen.neutralMatches >= 2) {
    count = Math.min(count, Math.max(1, chosen.friendlyMatches - 1));
  }
  if (difficulty === 'easy' && count > 2 && rng() < 0.45) {
    count = 2;
  }

  return {
    type: 'GIVE_CLUE',
    word: chosen.clueWord,
    count: Math.max(1, count),
  };
}

function pickBestOperativeAction(
  view: CodenamesPlayerView,
  difficulty: BotDifficulty,
  rng: () => number,
): CodenamesAction | null {
  const unrevealed = view.cards.filter((c) => !c.revealed);
  if (unrevealed.length === 0) return { type: 'END_TURN' };
  if (!view.activeClue || view.guessesRemaining <= 0) return { type: 'END_TURN' };

  const clueTags = findClueMatchingTags(view.activeClue.word, view.locale);
  const scored = unrevealed.map((card) => {
    const cardTags = getWordTags(card.word);
    let overlap = 0;
    for (const tag of clueTags) {
      if (cardTags.includes(tag)) overlap += 1;
    }
    return { index: card.index, overlap, tie: rng() };
  });

  scored.sort((a, b) => b.overlap - a.overlap || b.tie - a.tie);

  const matching = scored.filter((s) => s.overlap > 0);
  const onBonusGuess = view.guessesUsedThisTurn >= view.activeClue.count;

  // On the bonus (+1) guess, stop safely unless a clear tag match still remains
  if (onBonusGuess) {
    if (matching.length === 0) return { type: 'END_TURN' };
    if (difficulty === 'hard') return { type: 'END_TURN' };
    if (difficulty === 'medium' && rng() < 0.75) return { type: 'END_TURN' };
    if (difficulty === 'easy' && rng() < 0.5) return { type: 'END_TURN' };
  }

  if (matching.length > 0) {
    if (difficulty === 'easy' && rng() < 0.3) {
      return { type: 'GUESS_CARD', index: pickRandom(unrevealed, rng).index };
    }
    const bestOverlap = matching[0].overlap;
    const topMatches = matching.filter((m) => m.overlap === bestOverlap);
    return { type: 'GUESS_CARD', index: pickRandom(topMatches, rng).index };
  }

  // No matching tags left: end turn if we already guessed at least once, else make a cautious pick
  if (view.guessesUsedThisTurn >= 1) {
    return { type: 'END_TURN' };
  }

  return { type: 'GUESS_CARD', index: pickRandom(unrevealed, rng).index };
}

export function computeCodenamesBotAction(
  view: CodenamesPlayerView,
  botId: string,
  difficulty: BotDifficulty,
  rng: () => number,
  _nowMs: number,
): CodenamesAction | null {
  if (view.phase === 'finished') return null;

  const me = view.players.find((p) => p.playerId === botId);
  if (!me || me.team !== view.activeTeam) return null;

  if (view.phase === 'clue') {
    if (me.role !== 'spymaster') return null;
    return pickBestSpymasterClue(view, me.team, difficulty, rng);
  }

  if (view.phase === 'guess') {
    if (me.role !== 'operative') return null;
    return pickBestOperativeAction(view, difficulty, rng);
  }

  return null;
}

export const codenamesGame = createCodenamesDefinition(computeCodenamesBotAction);
