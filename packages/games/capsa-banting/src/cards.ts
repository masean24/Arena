/**
 * Capsa Banting (Indonesian Big Two) card model, combo evaluation, and move hints.
 *
 * Exact ranking rules implemented:
 * 1. Rank order (lowest -> highest):
 *    3 (0) < 4 (1) < 5 (2) < 6 (3) < 7 (4) < 8 (5) < 9 (6) < 10 (7) < J (8) < Q (9) < K (10) < A (11) < 2 (12)
 * 2. Suit order (Indonesian Capsa Banting, lowest -> highest):
 *    diamonds ♦ (0) < clubs ♣ (1) < hearts ♥ (2) < spades ♠ (3)
 *    Card strength = rankValue * 4 + suitValue, so 3♦ = 0 (lowest) and 2♠ = 51 (highest).
 * 3. Combo kinds (must match kind/size to beat an active trick):
 *    - single (1 card): compared by rank, then suit (i.e. card strength 0..51).
 *    - pair (2 same rank): compared by rank, then highest suit within the pair.
 *    - triple (3 same rank): compared by rank (unique in a single 52-card deck).
 *    - five (5-card poker hands): straight (1) < flush (2) < full-house (3) < four-of-a-kind (4) < straight-flush (5).
 * 4. Five-card tie-breaking rules:
 *    - straight: valid straights are A-2-3-4-5 (5-high, primaryRank 2), 2-3-4-5-6 (6-high, primaryRank 3),
 *      and 3-4-5-6-7 through 10-J-Q-K-A (7-high primaryRank 4 through A-high primaryRank 11).
 *      Wrap-arounds J-Q-K-A-2, Q-K-A-2-3, and K-A-2-3-4 are invalid.
 *      Ties on straight high rank break by the suit of the straight's high card (5, 6, 7, ..., A).
 *    - flush: compared by highest Big Two rank card first (so 2-high flush beats A-high flush),
 *      then by suit (♦ < ♣ < ♥ < ♠). Because no two cards share rank+suit in one deck, this is strictly unique.
 *    - full-house: compared strictly by the triple's rank (secondarySuit = highest suit in the triple).
 *    - four-of-a-kind: compared strictly by the quad's rank (secondarySuit = 3).
 *    - straight-flush: compared using the same straight high-rank rule, then by suit of the straight flush.
 */

export const RANKS = ['3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A', '2'] as const;
export type CardRank = (typeof RANKS)[number];

export const SUITS = ['diamonds', 'clubs', 'hearts', 'spades'] as const;
export type CardSuit = (typeof SUITS)[number];

export const SUIT_SYMBOLS: Record<CardSuit, string> = {
  diamonds: '♦',
  clubs: '♣',
  hearts: '♥',
  spades: '♠',
};

const SUIT_CODES: Record<CardSuit, string> = {
  diamonds: 'D',
  clubs: 'C',
  hearts: 'H',
  spades: 'S',
};

export const THREE_DIAMOND_ID = '3D';
export const TWO_SPADE_ID = '2S';

export interface PlayingCard {
  id: string;
  rank: CardRank;
  suit: CardSuit;
  rankValue: number;
  suitValue: number;
  strength: number;
}

export type ComboKind = 'single' | 'pair' | 'triple' | 'five';
export type FiveCardRank =
  | 'straight'
  | 'flush'
  | 'full-house'
  | 'four-of-a-kind'
  | 'straight-flush';

export interface ClassifiedCombo {
  kind: ComboKind;
  fiveRank?: FiveCardRank;
  /** 0 for single/pair/triple; 1=straight, 2=flush, 3=full-house, 4=four-of-a-kind, 5=straight-flush */
  categoryOrder: number;
  primaryRank: number;
  secondarySuit: number;
  tiebreakStrength: number;
  cards: PlayingCard[];
  labelEn: string;
  labelId: string;
}

export type SortMode = 'rank' | 'suit';

const FIVE_LABELS: Record<FiveCardRank, { en: string; id: string; order: number }> = {
  straight: { en: 'Straight', id: 'Straight', order: 1 },
  flush: { en: 'Flush', id: 'Flush', order: 2 },
  'full-house': { en: 'Full House', id: 'Full House', order: 3 },
  'four-of-a-kind': { en: 'Four of a Kind', id: 'Four of a Kind', order: 4 },
  'straight-flush': { en: 'Straight Flush', id: 'Straight Flush', order: 5 },
};

/**
 * Valid 5-card straight patterns expressed as Capsa Banting rankValues (0=3 .. 11=A, 12=2).
 * `highRankValue` is the poker sequence top card (5=2, 6=3, 7=4, ..., A=11).
 */
const STRAIGHT_PATTERNS: ReadonlyArray<{ ranks: readonly number[]; highRankValue: number }> = [
  { ranks: [11, 12, 0, 1, 2], highRankValue: 2 }, // A-2-3-4-5 (5-high wheel)
  { ranks: [12, 0, 1, 2, 3], highRankValue: 3 }, // 2-3-4-5-6 (6-high wheel)
  { ranks: [0, 1, 2, 3, 4], highRankValue: 4 }, // 3-4-5-6-7
  { ranks: [1, 2, 3, 4, 5], highRankValue: 5 }, // 4-5-6-7-8
  { ranks: [2, 3, 4, 5, 6], highRankValue: 6 }, // 5-6-7-8-9
  { ranks: [3, 4, 5, 6, 7], highRankValue: 7 }, // 6-7-8-9-10
  { ranks: [4, 5, 6, 7, 8], highRankValue: 8 }, // 7-8-9-10-J
  { ranks: [5, 6, 7, 8, 9], highRankValue: 9 }, // 8-9-10-J-Q
  { ranks: [6, 7, 8, 9, 10], highRankValue: 10 }, // 9-10-J-Q-K
  { ranks: [7, 8, 9, 10, 11], highRankValue: 11 }, // 10-J-Q-K-A
];

export function buildDeck(): PlayingCard[] {
  const deck: PlayingCard[] = [];
  for (let rankValue = 0; rankValue < RANKS.length; rankValue += 1) {
    const rank = RANKS[rankValue];
    for (let suitValue = 0; suitValue < SUITS.length; suitValue += 1) {
      const suit = SUITS[suitValue];
      deck.push({
        id: `${rank}${SUIT_CODES[suit]}`,
        rank,
        suit,
        rankValue,
        suitValue,
        strength: rankValue * 4 + suitValue,
      });
    }
  }
  return deck;
}

export function isRedSuit(suit: CardSuit): boolean {
  return suit === 'diamonds' || suit === 'hearts';
}

export function cardLabel(card: PlayingCard): string {
  return `${card.rank}${SUIT_SYMBOLS[card.suit]}`;
}

export function sortCards(cards: readonly PlayingCard[], mode: SortMode = 'rank'): PlayingCard[] {
  const copy = [...cards];
  if (mode === 'suit') {
    copy.sort((a, b) => (a.suitValue !== b.suitValue ? a.suitValue - b.suitValue : a.rankValue - b.rankValue));
  } else {
    copy.sort((a, b) => a.strength - b.strength);
  }
  return copy;
}

function detectStraightHigh(sorted: readonly PlayingCard[]): { primaryRank: number; secondarySuit: number } | null {
  if (sorted.length !== 5) return null;
  const r0 = sorted[0].rankValue;
  const r1 = sorted[1].rankValue;
  const r2 = sorted[2].rankValue;
  const r3 = sorted[3].rankValue;
  const r4 = sorted[4].rankValue;

  // All 5 ranks must be distinct
  if (r0 === r1 || r1 === r2 || r2 === r3 || r3 === r4) return null;

  for (const pattern of STRAIGHT_PATTERNS) {
    const pr = pattern.ranks;
    const matches =
      sorted.every((c) => pr.includes(c.rankValue));
    if (matches) {
      const highCard = sorted.find((c) => c.rankValue === pattern.highRankValue)!;
      return { primaryRank: pattern.highRankValue, secondarySuit: highCard.suitValue };
    }
  }
  return null;
}

function groupByRank(cards: readonly PlayingCard[]): Map<number, PlayingCard[]> {
  const groups = new Map<number, PlayingCard[]>();
  for (const card of cards) {
    const list = groups.get(card.rankValue);
    if (list) list.push(card);
    else groups.set(card.rankValue, [card]);
  }
  for (const list of groups.values()) {
    list.sort((a, b) => a.suitValue - b.suitValue);
  }
  return groups;
}

function groupBySuit(cards: readonly PlayingCard[]): Map<number, PlayingCard[]> {
  const groups = new Map<number, PlayingCard[]>();
  for (const card of cards) {
    const list = groups.get(card.suitValue);
    if (list) list.push(card);
    else groups.set(card.suitValue, [card]);
  }
  for (const list of groups.values()) {
    list.sort((a, b) => a.rankValue - b.rankValue);
  }
  return groups;
}

export function classifyCombo(cards: readonly PlayingCard[]): ClassifiedCombo | null {
  const len = cards.length;
  if (len !== 1 && len !== 2 && len !== 3 && len !== 5) return null;

  // Reject duplicate card IDs
  const ids = new Set<string>();
  for (const card of cards) {
    if (ids.has(card.id)) return null;
    ids.add(card.id);
  }

  const sorted = sortCards(cards, 'rank');

  if (len === 1) {
    const c = sorted[0];
    return {
      kind: 'single',
      categoryOrder: 0,
      primaryRank: c.rankValue,
      secondarySuit: c.suitValue,
      tiebreakStrength: c.strength,
      cards: sorted,
      labelEn: `Single ${cardLabel(c)}`,
      labelId: `Single ${cardLabel(c)}`,
    };
  }

  if (len === 2) {
    if (sorted[0].rankValue !== sorted[1].rankValue) return null;
    const high = sorted[1];
    return {
      kind: 'pair',
      categoryOrder: 0,
      primaryRank: high.rankValue,
      secondarySuit: high.suitValue,
      tiebreakStrength: high.strength,
      cards: sorted,
      labelEn: `Pair ${high.rank}`,
      labelId: `Pair ${high.rank}`,
    };
  }

  if (len === 3) {
    if (sorted[0].rankValue !== sorted[1].rankValue || sorted[1].rankValue !== sorted[2].rankValue) {
      return null;
    }
    const high = sorted[2];
    return {
      kind: 'triple',
      categoryOrder: 0,
      primaryRank: high.rankValue,
      secondarySuit: high.suitValue,
      tiebreakStrength: high.strength,
      cards: sorted,
      labelEn: `Triple ${high.rank}`,
      labelId: `Triple ${high.rank}`,
    };
  }

  // 5-card poker hand
  const isFlush = sorted.every((c) => c.suitValue === sorted[0].suitValue);
  const straightHigh = detectStraightHigh(sorted);

  if (isFlush && straightHigh) {
    const meta = FIVE_LABELS['straight-flush'];
    return {
      kind: 'five',
      fiveRank: 'straight-flush',
      categoryOrder: meta.order,
      primaryRank: straightHigh.primaryRank,
      secondarySuit: straightHigh.secondarySuit,
      tiebreakStrength: straightHigh.primaryRank * 4 + straightHigh.secondarySuit,
      cards: sorted,
      labelEn: `${meta.en}`,
      labelId: `${meta.id}`,
    };
  }

  const byRank = groupByRank(sorted);
  const entries = [...byRank.entries()].sort((a, b) => b[1].length - a[1].length);

  if (entries.length === 2 && entries[0][1].length === 4) {
    const quadRank = entries[0][0];
    const meta = FIVE_LABELS['four-of-a-kind'];
    return {
      kind: 'five',
      fiveRank: 'four-of-a-kind',
      categoryOrder: meta.order,
      primaryRank: quadRank,
      secondarySuit: 3,
      tiebreakStrength: quadRank * 4 + 3,
      cards: sorted,
      labelEn: `${meta.en} (${RANKS[quadRank]})`,
      labelId: `${meta.id} (${RANKS[quadRank]})`,
    };
  }

  if (entries.length === 2 && entries[0][1].length === 3 && entries[1][1].length === 2) {
    const tripleRank = entries[0][0];
    const tripleCards = entries[0][1];
    const highSuit = tripleCards[tripleCards.length - 1].suitValue;
    const meta = FIVE_LABELS['full-house'];
    return {
      kind: 'five',
      fiveRank: 'full-house',
      categoryOrder: meta.order,
      primaryRank: tripleRank,
      secondarySuit: highSuit,
      tiebreakStrength: tripleRank * 4 + highSuit,
      cards: sorted,
      labelEn: `${meta.en} (${RANKS[tripleRank]})`,
      labelId: `${meta.id} (${RANKS[tripleRank]})`,
    };
  }

  if (isFlush) {
    const high = sorted[4];
    const meta = FIVE_LABELS.flush;
    return {
      kind: 'five',
      fiveRank: 'flush',
      categoryOrder: meta.order,
      primaryRank: high.rankValue,
      secondarySuit: high.suitValue,
      tiebreakStrength: high.strength,
      cards: sorted,
      labelEn: `${meta.en} ${SUIT_SYMBOLS[high.suit]}`,
      labelId: `${meta.id} ${SUIT_SYMBOLS[high.suit]}`,
    };
  }

  if (straightHigh) {
    const meta = FIVE_LABELS.straight;
    return {
      kind: 'five',
      fiveRank: 'straight',
      categoryOrder: meta.order,
      primaryRank: straightHigh.primaryRank,
      secondarySuit: straightHigh.secondarySuit,
      tiebreakStrength: straightHigh.primaryRank * 4 + straightHigh.secondarySuit,
      cards: sorted,
      labelEn: `${meta.en} (${RANKS[straightHigh.primaryRank]}-high)`,
      labelId: `${meta.id} (${RANKS[straightHigh.primaryRank]})`,
    };
  }

  return null;
}

export function compareCombos(a: ClassifiedCombo, b: ClassifiedCombo): number {
  if (a.categoryOrder !== b.categoryOrder) return a.categoryOrder - b.categoryOrder;
  if (a.primaryRank !== b.primaryRank) return a.primaryRank - b.primaryRank;
  return a.secondarySuit - b.secondarySuit;
}

export function canBeatCombo(candidate: ClassifiedCombo, current: ClassifiedCombo | null): boolean {
  if (!current) return true;
  if (candidate.kind !== current.kind) return false;
  return compareCombos(candidate, current) > 0;
}

function comboKey(combo: ClassifiedCombo): string {
  return combo.cards.map((c) => c.id).join(',');
}

/**
 * Structurally builds candidate valid combos from a hand (fast even for 17-card 3p hands).
 * When `requiredCardId` is provided, every returned combo contains that card.
 */
export function findAllCombos(hand: readonly PlayingCard[], requiredCardId?: string): ClassifiedCombo[] {
  const sorted = sortCards(hand, 'rank');
  const requiredCard = requiredCardId ? sorted.find((c) => c.id === requiredCardId) : undefined;
  if (requiredCardId && !requiredCard) return [];

  const seen = new Set<string>();
  const results: ClassifiedCombo[] = [];

  const pushCards = (cards: PlayingCard[]) => {
    if (requiredCard && !cards.some((c) => c.id === requiredCard.id)) return;
    const combo = classifyCombo(cards);
    if (!combo) return;
    const key = comboKey(combo);
    if (seen.has(key)) return;
    seen.add(key);
    results.push(combo);
  };

  // Singles
  for (const c of sorted) {
    pushCards([c]);
  }

  const byRank = groupByRank(sorted);
  const bySuit = groupBySuit(sorted);

  // Pairs
  for (const group of byRank.values()) {
    if (group.length < 2) continue;
    for (let i = 0; i < group.length; i += 1) {
      for (let j = i + 1; j < group.length; j += 1) {
        pushCards([group[i], group[j]]);
      }
    }
  }

  // Triples
  for (const group of byRank.values()) {
    if (group.length < 3) continue;
    for (let i = 0; i < group.length; i += 1) {
      for (let j = i + 1; j < group.length; j += 1) {
        for (let k = j + 1; k < group.length; k += 1) {
          pushCards([group[i], group[j], group[k]]);
        }
      }
    }
  }

  // Straights (lowest-suit and highest-suit high-card variants)
  for (const pattern of STRAIGHT_PATTERNS) {
    if (!pattern.ranks.every((r) => (byRank.get(r)?.length ?? 0) > 0)) continue;
    const lowPick: PlayingCard[] = pattern.ranks.map((r) => {
      if (requiredCard && requiredCard.rankValue === r) return requiredCard;
      return byRank.get(r)![0];
    });
    pushCards(lowPick);

    // Also include highest-suit variant on the straight's high card for tie-breaking
    const highList = byRank.get(pattern.highRankValue)!;
    if (highList.length > 1) {
      const highPick = pattern.ranks.map((r) => {
        if (requiredCard && requiredCard.rankValue === r) return requiredCard;
        if (r === pattern.highRankValue) return highList[highList.length - 1];
        return byRank.get(r)![0];
      });
      pushCards(highPick);
    }
  }

  // Flushes (including straight flushes naturally classified by classifyCombo)
  for (const group of bySuit.values()) {
    if (group.length < 5) continue;
    for (let topIdx = 4; topIdx < group.length; topIdx += 1) {
      const topCard = group[topIdx];
      const below = group.slice(0, topIdx);
      let support: PlayingCard[];
      if (requiredCard && requiredCard.suitValue === topCard.suitValue && requiredCard.id !== topCard.id) {
        const idx = below.findIndex((c) => c.id === requiredCard.id);
        if (idx === -1) continue;
        support = [requiredCard, ...below.filter((c) => c.id !== requiredCard.id).slice(0, 3)];
      } else {
        support = below.slice(0, 4);
      }
      if (support.length === 4) {
        pushCards([...support, topCard]);
      }
    }
  }

  // Straight flushes (all exact matches within a suit)
  for (const group of bySuit.values()) {
    if (group.length < 5) continue;
    const rankMap = new Map(group.map((c) => [c.rankValue, c]));
    for (const pattern of STRAIGHT_PATTERNS) {
      if (pattern.ranks.every((r) => rankMap.has(r))) {
        pushCards(pattern.ranks.map((r) => rankMap.get(r)!));
      }
    }
  }

  // Full houses
  const tripleRanks = [...byRank.entries()].filter(([, cards]) => cards.length >= 3);
  const pairRanks = [...byRank.entries()].filter(([, cards]) => cards.length >= 2);
  for (const [tRank, tCards] of tripleRanks) {
    let triplePick: PlayingCard[];
    if (requiredCard && requiredCard.rankValue === tRank) {
      triplePick = [requiredCard, ...tCards.filter((c) => c.id !== requiredCard.id).slice(0, 2)];
    } else {
      triplePick = tCards.slice(0, 3);
    }
    for (const [pRank, pCards] of pairRanks) {
      if (pRank === tRank) continue;
      let pairPick: PlayingCard[];
      if (requiredCard && requiredCard.rankValue === pRank) {
        pairPick = [requiredCard, ...pCards.filter((c) => c.id !== requiredCard.id).slice(0, 1)];
      } else {
        pairPick = pCards.slice(0, 2);
      }
      pushCards([...triplePick, ...pairPick]);
    }
  }

  // Four of a kind
  for (const [qRank, qCards] of byRank.entries()) {
    if (qCards.length !== 4) continue;
    const kickers = sorted.filter((c) => c.rankValue !== qRank);
    if (kickers.length === 0) continue;
    const kicker =
      requiredCard && requiredCard.rankValue !== qRank
        ? requiredCard
        : kickers[0];
    pushCards([...qCards, kicker]);
  }

  return results;
}

export function findBeatingCombos(
  hand: readonly PlayingCard[],
  currentTrick: ClassifiedCombo | null,
  mustPlayThreeDiamond = false,
): ClassifiedCombo[] {
  const requiredCardId = mustPlayThreeDiamond ? THREE_DIAMOND_ID : undefined;
  const all = findAllCombos(hand, requiredCardId);
  return all.filter((c) => canBeatCombo(c, currentTrick));
}

/**
 * Selects a helpful legal combo to highlight/select for the player's Hint button:
 * - On opening / free lead: prefers shedding more cards efficiently (non-bomb 5-card > triple > pair > single), lowest strength first.
 * - When following: returns the lowest strictly beating combo.
 */
export function findWinningHint(
  hand: readonly PlayingCard[],
  currentTrick: ClassifiedCombo | null,
  mustPlayThreeDiamond = false,
): ClassifiedCombo | null {
  const legal = findBeatingCombos(hand, currentTrick, mustPlayThreeDiamond);
  if (legal.length === 0) return null;

  if (!currentTrick) {
    const priority = (combo: ClassifiedCombo): number => {
      if (combo.kind === 'five') {
        if (combo.fiveRank === 'four-of-a-kind' || combo.fiveRank === 'straight-flush') return 2;
        return 5;
      }
      if (combo.kind === 'triple') return 4;
      if (combo.kind === 'pair') return 3;
      return 1;
    };
    const sorted = [...legal].sort((a, b) => {
      const pDiff = priority(b) - priority(a);
      if (pDiff !== 0) return pDiff;
      return compareCombos(a, b);
    });
    return sorted[0];
  }

  const sorted = [...legal].sort(compareCombos);
  return sorted[0];
}
