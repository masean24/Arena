import {
  CAFE_TIERS,
  CITY_ASSETS,
  CITY_DISTRICTS,
  DRAMA_EVENTS,
  JURAGAN_SHIFT_DURATION_SEC,
  NPC_ARCHETYPES,
  SUPPORTER_COSMETICS,
  formatRupiah,
  generateCafeCode,
  getCafeDistrictDef,
  getCafeGameShelfDef,
  getCafeMenuItemDef,
  getCafeStaffRoleDef,
  getCafeTierDef,
  getCityAssetDef,
  getNpcArchetype,
  type ActiveGuest,
  type BrewOrder,
  type CafeAssetId,
  type CafeBranchState,
  type CafeDistrictId,
  type CafeEmpireState,
  type CafeReview,
  type CafeStaffRole,
  type CafeStaffState,
  type CafePublicSnapshot,
  type DailySummary,
  type DramaEventInstance,
  type DuelChallenge,
  type LocalizedText,
  type SupporterCosmeticId,
  type SupporterEntitlement,
} from '@arenaverse/config';

export { formatRupiah };

export interface ActionResult {
  state: CafeEmpireState;
  ok: boolean;
  error?: string;
}

export interface BrewOrderResult extends ActionResult {
  outOfStock?: boolean;
}

export interface StaffDuelResult extends ActionResult {
  won: boolean;
  staffName?: string;
}

const STARTER_GAMES = ['domino-gaple', 'warmup-blitz'] as const;
const STARTER_MENU = ['kopi-tubruk', 'es-teh', 'indomie-telor'] as const;
const STARTER_STOCK: Record<string, number> = {
  'kopi-tubruk': 8,
  'es-teh': 10,
  'indomie-telor': 6,
};

const TIER_PASSIVE_FACTOR: Record<1 | 2 | 3 | 4, number> = {
  1: 1.0,
  2: 1.35,
  3: 1.75,
  4: 2.25,
};

const BARISTA_SPEED_BONUS: readonly [number, number, number, number] = [0, 0.55, 1.1, 1.85];
const JAGOAN_WIN_RATE: Record<1 | 2 | 3, number> = {
  1: 0.55,
  2: 0.72,
  3: 0.88,
};

const STAFF_NAME_POOL: Record<CafeStaffRole, readonly string[]> = {
  barista: ['Arif', 'Nadia', 'Bima', 'Tika'],
  pelayan: ['Salsa', 'Raka', 'Dina', 'Fajar'],
  jagoan: ['Bintang', 'Bagas', 'Laras', 'Rendra'],
};

const DUEL_TAUNTS: readonly LocalizedText[] = [
  {
    id: 'Coba kalahkan aku kalau berani! Satu ronde cepat aja.',
    en: 'Beat me if you can! One quick high-stakes round.',
  },
  {
    id: 'Kopi kamu enak, tapi skill mejamu segimana nih Juragan?',
    en: 'Great coffee, Boss — but how sharp are your table skills?',
  },
  {
    id: 'Kalau aku kalah, aku traktir tip gede buat kafe ini!',
    en: 'If I lose, I drop a fat bonus tip for your café!',
  },
];

function nowIso(): string {
  return new Date().toISOString();
}

function clampRating(val: number): number {
  return Math.max(1.0, Math.min(5.0, Math.round(val * 100) / 100));
}

function makeStarterStock(): Record<string, number> {
  return { ...STARTER_STOCK };
}

function getMaxTier(state: CafeEmpireState): 1 | 2 | 3 | 4 {
  let max: 1 | 2 | 3 | 4 = 1;
  for (const branch of state.branches) {
    if (branch.tier > max) max = branch.tier;
  }
  return max;
}

function updateBranch(
  branches: CafeBranchState[],
  branchId: CafeDistrictId,
  updater: (branch: CafeBranchState) => CafeBranchState,
): CafeBranchState[] {
  return branches.map((b) => (b.id === branchId ? updater(b) : b));
}

function getShelfAppealBonus(state: CafeEmpireState): number {
  let total = 0;
  for (const gameId of state.unlockedGameIds) {
    total += getCafeGameShelfDef(gameId)?.appealBonus ?? 0;
  }
  return total;
}

function calculateOrderBill(
  menuId: string,
  gameId: string,
  districtId: CafeDistrictId,
): number {
  const menu = getCafeMenuItemDef(menuId);
  const game = getCafeGameShelfDef(gameId);
  const district = getCafeDistrictDef(districtId);
  const base = (menu?.sellPrice ?? 10000) + (game?.tableFee ?? 6000);
  return Math.round(base * district.revenueMultiplier);
}

function calculateOrderTip(
  guest: ActiveGuest,
  districtId: CafeDistrictId,
  affinity: number,
): number {
  const district = getCafeDistrictDef(districtId);
  const patienceFactor = 0.5 + 0.5 * (Math.max(0, Math.min(100, guest.patience)) / 100);
  const affinityBonus = Math.max(0, affinity) * 1500;
  return Math.round((guest.tipBonus * patienceFactor + affinityBonus) * district.tipMultiplier);
}

function findFreeCleanTable(state: CafeEmpireState): number | null {
  const branch = getActiveBranch(state);
  const tier = getCafeTierDef(branch.tier);
  const occupied = new Set(state.activeGuests.map((g) => g.tableId));
  const dirty = new Set(state.dirtyTableIds);
  for (let tableId = 0; tableId < tier.tableCount; tableId += 1) {
    if (!occupied.has(tableId) && !dirty.has(tableId)) {
      return tableId;
    }
  }
  return null;
}

function pickFrom<T>(items: readonly T[], rng: () => number): T {
  const idx = Math.min(items.length - 1, Math.max(0, Math.floor(rng() * items.length)));
  return items[idx];
}

function makeDeterministicId(prefix: string, state: CafeEmpireState, rng: () => number): string {
  const suffix = Math.floor(rng() * 1_000_000)
    .toString(36)
    .padStart(4, '0');
  return `${prefix}-d${state.day}-${Math.round(state.shiftElapsedSec * 10)}-${suffix}`;
}

function spawnGuest(
  state: CafeEmpireState,
  rng: () => number,
  options?: { npcId?: string; tableId?: number; menuId?: string; gameId?: string },
): ActiveGuest | null {
  const branch = getActiveBranch(state);
  const tier = getCafeTierDef(branch.tier);

  let tableId: number | null = null;
  if (
    typeof options?.tableId === 'number' &&
    options.tableId >= 0 &&
    options.tableId < tier.tableCount &&
    !state.activeGuests.some((g) => g.tableId === options.tableId) &&
    !state.dirtyTableIds.includes(options.tableId)
  ) {
    tableId = options.tableId;
  } else {
    tableId = findFreeCleanTable(state);
  }
  if (tableId === null) return null;

  const archetype = options?.npcId
    ? getNpcArchetype(options.npcId)
    : pickFrom(NPC_ARCHETYPES, rng);

  const unlockedMenus = state.unlockedMenuIds.filter((id) => Boolean(getCafeMenuItemDef(id)));
  const preferredMenus = archetype.preferredMenuIds.filter((id) => unlockedMenus.includes(id));
  const stockedPreferred = preferredMenus.filter((id) => (branch.menuStock[id] ?? 0) > 0);
  const stockedAny = unlockedMenus.filter((id) => (branch.menuStock[id] ?? 0) > 0);

  let menuId = options?.menuId;
  if (!menuId || !unlockedMenus.includes(menuId)) {
    if (stockedPreferred.length > 0) {
      menuId = pickFrom(stockedPreferred, rng);
    } else if (stockedAny.length > 0) {
      menuId = pickFrom(stockedAny, rng);
    } else if (preferredMenus.length > 0) {
      menuId = pickFrom(preferredMenus, rng);
    } else {
      menuId = unlockedMenus[0] ?? 'kopi-tubruk';
    }
  }

  const unlockedGames = state.unlockedGameIds.filter((id) => Boolean(getCafeGameShelfDef(id)));
  const preferredGames = archetype.preferredGameIds.filter((id) => unlockedGames.includes(id));
  let gameId = options?.gameId;
  if (!gameId || !unlockedGames.includes(gameId)) {
    gameId = preferredGames.length > 0 ? pickFrom(preferredGames, rng) : unlockedGames[0] ?? 'domino-gaple';
  }

  const hasDuelGame = unlockedGames.some((id) => getCafeGameShelfDef(id)?.duelSupported);
  const totalBill = calculateOrderBill(menuId, gameId, state.activeBranchId);

  return {
    id: `guest-d${state.day}-t${tableId}-${Math.round(state.shiftElapsedSec * 10)}-${Math.floor(rng() * 10000)}`,
    tableId,
    npcId: archetype.id,
    name: archetype.name,
    shellColor: archetype.shellColor,
    shirtColor: archetype.shirtColor,
    accentColor: archetype.accentColor,
    menuId,
    gameId,
    status: 'waiting_order',
    patience: 100,
    maxPatienceSec: archetype.patienceSec,
    playTimeRemainingSec: Math.round((8 + rng() * 6) * 10) / 10,
    totalBill,
    tipBonus: archetype.tipBonus,
    wantsDuel: hasDuelGame && rng() < archetype.duelChance,
    duelOffered: false,
  };
}

function getNextSpawnDelaySec(state: CafeEmpireState): number {
  const branch = getActiveBranch(state);
  const tier = getCafeTierDef(branch.tier);
  const repBoost = Math.max(0, (state.reputation - 3.5) * 0.65);
  const appealBoost = Math.min(2.2, getShelfAppealBonus(state) * 0.55);
  return Math.max(2.2, Math.round((tier.baseTrafficSec - repBoost - appealBoost) * 10) / 10);
}

function pickDramaEvent(state: CafeEmpireState, rng: () => number): DramaEventInstance | null {
  const branch = getActiveBranch(state);
  const eligible = DRAMA_EVENTS.filter(
    (ev) => (ev.minDay ?? 1) <= state.day && (ev.minTier ?? 1) <= branch.tier,
  );
  if (eligible.length === 0) return null;

  const unseen = eligible.filter((ev) => !state.eventHistoryIds.includes(ev.id));
  const pool = unseen.length > 0 ? unseen : eligible;
  const chosen = pickFrom(pool, rng);

  return {
    eventId: chosen.id,
    speaker: chosen.speaker,
    npcId: chosen.npcId,
    emoji: chosen.emoji,
    title: { ...chosen.title },
    dialogue: { ...chosen.dialogue },
    choices: chosen.choices.map((c) => ({
      ...c,
      label: { ...c.label },
      hint: { ...c.hint },
      effect: { ...c.effect, summary: { ...c.effect.summary } },
    })),
  };
}

function pickDuelChallenge(state: CafeEmpireState, rng: () => number): DuelChallenge | null {
  const duelGames = state.unlockedGameIds
    .map((id) => getCafeGameShelfDef(id))
    .filter((g): g is NonNullable<typeof g> => Boolean(g && g.duelSupported));
  if (duelGames.length === 0) return null;

  const branch = getActiveBranch(state);
  const district = getCafeDistrictDef(branch.id);
  const eagerGuest = state.activeGuests.find((g) => g.wantsDuel && !g.duelOffered);
  const archetype = eagerGuest
    ? getNpcArchetype(eagerGuest.npcId)
    : pickFrom(
        NPC_ARCHETYPES.filter((n) => n.duelChance >= 0.3),
        rng,
      );

  const preferredDuel = duelGames.filter((g) => archetype.preferredGameIds.includes(g.gameId));
  const game = preferredDuel.length > 0 ? pickFrom(preferredDuel, rng) : pickFrom(duelGames, rng);

  let difficulty: DuelChallenge['difficulty'] = 'easy';
  const roll = rng();
  if (branch.tier === 1) {
    difficulty = roll < 0.75 ? 'easy' : 'medium';
  } else if (branch.tier === 2) {
    difficulty = roll < 0.4 ? 'easy' : roll < 0.85 ? 'medium' : 'hard';
  } else {
    difficulty = roll < 0.55 ? 'medium' : 'hard';
  }

  const diffMult = difficulty === 'hard' ? 1.45 : difficulty === 'medium' ? 1.2 : 1.0;
  const stakeCash = Math.round((game.duelStakeBase || 25000) * district.revenueMultiplier * diffMult);
  const rewardMult = difficulty === 'hard' ? 1.85 : difficulty === 'medium' ? 1.65 : 1.5;
  const rewardCash = Math.round(stakeCash * rewardMult);
  const rewardRep = difficulty === 'hard' ? 0.14 : difficulty === 'medium' ? 0.1 : 0.08;
  const taunt = pickFrom(DUEL_TAUNTS, rng);

  return {
    id: makeDeterministicId('duel', state, rng),
    npcId: archetype.id,
    challengerName: archetype.name,
    challengerColor: archetype.shirtColor,
    gameId: game.gameId,
    stakeCash,
    rewardCash,
    rewardRep,
    difficulty,
    taunt: { ...taunt },
  };
}

function appendReview(reviews: CafeReview[], next: CafeReview, limit = 20): CafeReview[] {
  return [next, ...reviews].slice(0, limit);
}

function applyServeToState(
  state: CafeEmpireState,
  guestId: string,
): { state: CafeEmpireState; ok: boolean; error?: string } {
  const guest = state.activeGuests.find((g) => g.id === guestId);
  if (!guest || guest.status !== 'ready') {
    return { state, ok: false, error: 'Pesanan tamu belum siap disajikan.' };
  }

  const affinity = state.npcAffinity[guest.npcId] ?? 0;
  const tip = calculateOrderTip(guest, state.activeBranchId, affinity);
  const earned = guest.totalBill + tip;

  return {
    ok: true,
    state: {
      ...state,
      cash: state.cash + earned,
      totalRevenue: state.totalRevenue + earned,
      brewQueue: state.brewQueue.filter((o) => o.guestId !== guestId),
      activeGuests: state.activeGuests.map((g) =>
        g.id === guestId ? { ...g, status: 'playing', patience: Math.min(100, g.patience + 10) } : g,
      ),
      branches: updateBranch(state.branches, state.activeBranchId, (b) => ({
        ...b,
        dayRevenue: b.dayRevenue + earned,
        dayOrdersServed: b.dayOrdersServed + 1,
      })),
      lastSavedAt: nowIso(),
    },
  };
}

function buildDailyReviews(
  state: CafeEmpireState,
  branch: CafeBranchState,
  netProfit: number,
  rng: () => number,
): CafeReview[] {
  const reviews: CafeReview[] = [];
  const district = getCafeDistrictDef(branch.id);
  const day = state.day;

  const reviewer1 = pickFrom(NPC_ARCHETYPES, rng);
  if (branch.dayLostGuests >= 2) {
    reviews.push({
      id: `rev-d${day}-svc-${Math.floor(rng() * 10000)}`,
      author: reviewer1.name,
      stars: 3,
      text: `Antre agak lama di ${district.name.id}, tapi kopinya tetap mantap.`,
      day,
      source: 'npc',
    });
  } else if (branch.dayOrdersServed >= 3) {
    reviews.push({
      id: `rev-d${day}-svc-${Math.floor(rng() * 10000)}`,
      author: reviewer1.name,
      stars: 5,
      text: `Pelayanan ngebut! ${branch.dayOrdersServed} meja terlayani mulus di ${district.name.id}.`,
      day,
      source: 'npc',
    });
  } else {
    reviews.push({
      id: `rev-d${day}-svc-${Math.floor(rng() * 10000)}`,
      author: reviewer1.name,
      stars: 4,
      text: `Suasana santai banget buat nongkrong sambil main board game.`,
      day,
      source: 'npc',
    });
  }

  const reviewer2 = pickFrom(
    NPC_ARCHETYPES.filter((n) => n.id !== reviewer1.id),
    rng,
  );
  if (state.assets.length > 0) {
    const owned = getCityAssetDef(state.assets[state.assets.length - 1].id);
    reviews.push({
      id: `rev-d${day}-ast-${Math.floor(rng() * 10000)}`,
      author: reviewer2.name,
      stars: 5,
      text: owned
        ? `Keren banget kafe sudah punya ${owned.name.id}! Makin betah.`
        : 'Kafe makin berkembang pesat!',
      day,
      source: 'npc',
    });
  } else {
    reviews.push({
      id: `rev-d${day}-ast-${Math.floor(rng() * 10000)}`,
      author: reviewer2.name,
      stars: netProfit >= 0 ? 5 : 4,
      text:
        netProfit >= 0
          ? `Untung bersih ${formatRupiah(netProfit)} hari ini — Juragan makin jago!`
          : 'Tetap semangat Juragan, besok pasti lebih ramai!',
      day,
      source: 'npc',
    });
  }

  if (rng() < 0.7 || state.duelsPlayed > 0 || state.branches.length > 1) {
    const reviewer3 = pickFrom(
      NPC_ARCHETYPES.filter((n) => n.id !== reviewer1.id && n.id !== reviewer2.id),
      rng,
    );
    const text =
      state.dayDuelBonus > 0
        ? `Duel meja malam ini pecah banget! Bonus ${formatRupiah(state.dayDuelBonus)}.`
        : state.branches.length > 1
          ? `Sekarang sudah punya ${state.branches.length} cabang di kota, mantap!`
          : `Stok board game ${state.unlockedGameIds.length} judul bikin susah pulang.`;
    reviews.push({
      id: `rev-d${day}-ext-${Math.floor(rng() * 10000)}`,
      author: reviewer3.name,
      stars: 5,
      text,
      day,
      source: 'npc',
    });
  }

  return reviews;
}

export function createInitialEmpire(cafeName?: string, cafeCode?: string): CafeEmpireState {
  const cleanName = (cafeName?.trim() || 'Warkop Arena').slice(0, 32);
  const cleanCode = (cafeCode?.trim() || generateCafeCode()).toUpperCase();

  const starterBranch: CafeBranchState = {
    id: 'kampus',
    tier: 1,
    staff: [],
    menuStock: makeStarterStock(),
    dayRevenue: 0,
    dayOrdersServed: 0,
    dayLostGuests: 0,
    unlockedAtDay: 1,
  };

  const baseState: CafeEmpireState = {
    version: 1,
    cafeCode: cleanCode,
    cafeName: cleanName,
    day: 1,
    phase: 'open',
    shiftElapsedSec: 0,
    shiftDurationSec: JURAGAN_SHIFT_DURATION_SEC,
    cash: 150000,
    reputation: 4.1,
    totalRevenue: 0,
    duelsWon: 0,
    duelsPlayed: 0,
    dayDuelBonus: 0,
    dayRatingDeltaAccum: 0,
    activeBranchId: 'kampus',
    branches: [starterBranch],
    assets: [],
    unlockedGameIds: [...STARTER_GAMES],
    unlockedMenuIds: [...STARTER_MENU],
    supporter: {
      isSupporter: false,
      unlockedCosmetics: [],
      enabledCosmetics: [],
    },
    recentReviews: [],
    dailySummary: null,
    pendingEvent: null,
    pendingDuel: null,
    eventHistoryIds: [],
    npcAffinity: {},
    activeGuests: [],
    brewQueue: [],
    dirtyTableIds: [],
    dayDramaTriggered: false,
    dayDuelTriggered: false,
    nextSpawnInSec: 6.5,
    lastSavedAt: nowIso(),
  };

  const starterGuest = spawnGuest(baseState, () => 0.1, {
    npcId: 'pak-rt',
    tableId: 0,
    menuId: 'kopi-tubruk',
    gameId: 'domino-gaple',
  });

  return {
    ...baseState,
    activeGuests: starterGuest ? [starterGuest] : [],
  };
}

export function hasAsset(state: CafeEmpireState, assetId: CafeAssetId): boolean {
  return state.assets.some((a) => a.id === assetId);
}

export function getActiveBranch(state: CafeEmpireState): CafeBranchState {
  return state.branches.find((b) => b.id === state.activeBranchId) ?? state.branches[0];
}

export function getEffectiveRestockCost(state: CafeEmpireState, menuId: string): number {
  const item = getCafeMenuItemDef(menuId);
  if (!item) return 0;
  return hasAsset(state, 'mesin-roastery')
    ? Math.round(item.restockCost * 0.75)
    : item.restockCost;
}

export function getEffectiveGameUnlockCost(state: CafeEmpireState, gameId: string): number {
  const game = getCafeGameShelfDef(gameId);
  if (!game) return 0;
  return hasAsset(state, 'ruko-gudang')
    ? Math.round(game.unlockCost * 0.8)
    : game.unlockCost;
}

function getBranchPassiveProfit(branch: CafeBranchState): number {
  const district = getCafeDistrictDef(branch.id);
  const factor = TIER_PASSIVE_FACTOR[branch.tier];
  return Math.max(0, Math.round(district.passiveBaseProfit * factor - district.dailyRent * 0.45));
}

export function getTotalDailyPassiveIncome(state: CafeEmpireState): number {
  const branchPassive = state.branches
    .filter((b) => b.id !== state.activeBranchId)
    .reduce((sum, b) => sum + getBranchPassiveProfit(b), 0);
  const assetPassive = state.assets.reduce(
    (sum, a) => sum + (getCityAssetDef(a.id)?.dailyIncome ?? 0),
    0,
  );
  return branchPassive + assetPassive;
}

export function computeNetWorth(state: CafeEmpireState): number {
  let total = state.cash;

  for (const branch of state.branches) {
    const district = getCafeDistrictDef(branch.id);
    total += district.unlockCost;
    for (const tierDef of CAFE_TIERS) {
      if (tierDef.tier > 1 && tierDef.tier <= branch.tier) {
        total += tierDef.upgradeCost;
      }
    }
  }

  for (const owned of state.assets) {
    total += getCityAssetDef(owned.id)?.cost ?? 0;
  }

  for (const gameId of state.unlockedGameIds) {
    total += getCafeGameShelfDef(gameId)?.unlockCost ?? 0;
  }

  for (const menuId of state.unlockedMenuIds) {
    total += getCafeMenuItemDef(menuId)?.unlockCost ?? 0;
  }

  return Math.round(total);
}

export function startBrewOrder(state: CafeEmpireState, guestId: string): BrewOrderResult {
  const guest = state.activeGuests.find((g) => g.id === guestId);
  if (!guest) {
    return { state, ok: false, error: 'Tamu tidak ditemukan.' };
  }
  if (guest.status !== 'waiting_order') {
    return { state, ok: false, error: 'Pesanan tamu sudah diproses.' };
  }

  const branch = getActiveBranch(state);
  const menuItem = getCafeMenuItemDef(guest.menuId);
  const stock = branch.menuStock[guest.menuId] ?? 0;
  if (!menuItem || stock <= 0) {
    const label = menuItem?.name.id ?? guest.menuId;
    return {
      state,
      ok: false,
      outOfStock: true,
      error: `Stok ${label} habis! Silakan restock dulu.`,
    };
  }

  const order: BrewOrder = {
    id: `brew-${guest.id}`,
    guestId: guest.id,
    tableId: guest.tableId,
    menuId: guest.menuId,
    elapsedSec: 0,
    durationSec: menuItem.brewTimeSec,
    ready: false,
  };

  return {
    ok: true,
    state: {
      ...state,
      brewQueue: [...state.brewQueue, order],
      activeGuests: state.activeGuests.map((g) =>
        g.id === guestId ? { ...g, status: 'brewing' } : g,
      ),
      branches: updateBranch(state.branches, state.activeBranchId, (b) => ({
        ...b,
        menuStock: { ...b.menuStock, [guest.menuId]: Math.max(0, stock - 1) },
      })),
      lastSavedAt: nowIso(),
    },
  };
}

export function serveGuest(state: CafeEmpireState, guestId: string): ActionResult {
  return applyServeToState(state, guestId);
}

export function cleanTable(state: CafeEmpireState, tableId: number): ActionResult {
  if (!state.dirtyTableIds.includes(tableId)) {
    return { state, ok: false, error: 'Meja sudah bersih.' };
  }
  const repDelta = 0.01;
  return {
    ok: true,
    state: {
      ...state,
      cash: state.cash + 2000,
      reputation: clampRating(state.reputation + repDelta),
      dayRatingDeltaAccum: Math.round((state.dayRatingDeltaAccum + repDelta) * 100) / 100,
      dirtyTableIds: state.dirtyTableIds.filter((id) => id !== tableId),
      lastSavedAt: nowIso(),
    },
  };
}

export function resolveDramaChoice(state: CafeEmpireState, choiceId: string): ActionResult {
  const event = state.pendingEvent;
  if (!event) {
    return { state, ok: false, error: 'Tidak ada event aktif.' };
  }
  const choice = event.choices.find((c) => c.id === choiceId);
  if (!choice) {
    return { state, ok: false, error: 'Pilihan event tidak valid.' };
  }
  if (choice.requiresAssetId && !hasAsset(state, choice.requiresAssetId)) {
    const assetName = getCityAssetDef(choice.requiresAssetId)?.name.id ?? choice.requiresAssetId;
    return { state, ok: false, error: `Membutuhkan aset: ${assetName}.` };
  }

  const cashDelta = choice.effect.cashDelta ?? 0;
  const repDelta = choice.effect.reputationDelta ?? 0;
  const nextNpcAffinity = { ...state.npcAffinity };
  if (choice.effect.npcId && choice.effect.affinityDelta) {
    nextNpcAffinity[choice.effect.npcId] =
      (nextNpcAffinity[choice.effect.npcId] ?? 0) + choice.effect.affinityDelta;
  }

  const review: CafeReview = {
    id: `rev-ev-${event.eventId}-d${state.day}`,
    author: event.speaker,
    stars: repDelta >= 0.1 ? 5 : repDelta >= 0 ? 4 : 3,
    text: choice.effect.summary.id,
    day: state.day,
    source: 'npc',
  };

  return {
    ok: true,
    state: {
      ...state,
      cash: Math.max(0, Math.round(state.cash + cashDelta)),
      reputation: clampRating(state.reputation + repDelta),
      dayRatingDeltaAccum: Math.round((state.dayRatingDeltaAccum + repDelta) * 100) / 100,
      npcAffinity: nextNpcAffinity,
      eventHistoryIds: state.eventHistoryIds.includes(event.eventId)
        ? state.eventHistoryIds
        : [...state.eventHistoryIds, event.eventId],
      recentReviews: appendReview(state.recentReviews, review),
      pendingEvent: null,
      lastSavedAt: nowIso(),
    },
  };
}

export function resolveDuelOutcome(state: CafeEmpireState, won: boolean): CafeEmpireState {
  const duel = state.pendingDuel;
  if (!duel) return state;

  const cashDelta = won ? duel.rewardCash : -Math.round(duel.stakeCash * 0.4);
  const repDelta = won ? duel.rewardRep : -0.03;

  const review: CafeReview = {
    id: `rev-duel-${duel.id}`,
    author: duel.challengerName,
    stars: won ? 5 : 4,
    text: won
      ? `Keren banget! Kalah telak di meja ${getCafeGameShelfDef(duel.gameId)?.title.id ?? duel.gameId}.`
      : 'Pertandingan seru! Lain kali aku tanding lagi ya Juragan.',
    day: state.day,
    source: 'npc',
  };

  return {
    ...state,
    cash: Math.max(0, Math.round(state.cash + cashDelta)),
    totalRevenue: won ? state.totalRevenue + duel.rewardCash : state.totalRevenue,
    duelsPlayed: state.duelsPlayed + 1,
    duelsWon: won ? state.duelsWon + 1 : state.duelsWon,
    dayDuelBonus: state.dayDuelBonus + cashDelta,
    reputation: clampRating(state.reputation + repDelta),
    dayRatingDeltaAccum: Math.round((state.dayRatingDeltaAccum + repDelta) * 100) / 100,
    recentReviews: appendReview(state.recentReviews, review),
    pendingDuel: null,
    lastSavedAt: nowIso(),
  };
}

export function resolveStaffDuel(
  state: CafeEmpireState,
  rng: () => number = Math.random,
): StaffDuelResult {
  if (!state.pendingDuel) {
    return { state, won: false, ok: false, error: 'Tidak ada tantangan duel aktif.' };
  }
  const branch = getActiveBranch(state);
  const pros = branch.staff
    .filter((s) => s.role === 'jagoan')
    .sort((a, b) => b.level - a.level);

  const pro = pros[0];
  if (!pro) {
    return {
      state,
      won: false,
      ok: false,
      error: 'Belum ada staf Jagoan Meja di cabang ini.',
    };
  }

  const winRate = JAGOAN_WIN_RATE[pro.level];
  const won = rng() < winRate;
  return {
    state: resolveDuelOutcome(state, won),
    won,
    staffName: pro.name,
    ok: true,
  };
}

export function declineDuel(state: CafeEmpireState): CafeEmpireState {
  if (!state.pendingDuel) return state;
  const repDelta = -0.02;
  return {
    ...state,
    reputation: clampRating(state.reputation + repDelta),
    dayRatingDeltaAccum: Math.round((state.dayRatingDeltaAccum + repDelta) * 100) / 100,
    pendingDuel: null,
    lastSavedAt: nowIso(),
  };
}

export function closeDayAndSummarize(
  state: CafeEmpireState,
  rng: () => number = Math.random,
): CafeEmpireState {
  if (state.phase === 'night') return state;

  const activeBranch = getActiveBranch(state);
  const activeDistrict = getCafeDistrictDef(activeBranch.id);
  const activeTier = getCafeTierDef(activeBranch.tier);

  const activeRevenue = activeBranch.dayRevenue;
  const branchPassiveIncome = state.branches
    .filter((b) => b.id !== state.activeBranchId)
    .reduce((sum, b) => sum + getBranchPassiveProfit(b), 0);

  let assetPassiveIncome = 0;
  let assetRatingBonus = 0;
  for (const owned of state.assets) {
    const def = getCityAssetDef(owned.id);
    if (!def) continue;
    assetPassiveIncome += def.dailyIncome;
    assetRatingBonus += def.dailyRatingBonus;
  }

  const rentExpense = activeDistrict.dailyRent + activeTier.dailyMaintenance;
  const wageExpense = state.branches.reduce(
    (total, branch) =>
      total +
      branch.staff.reduce(
        (bTotal, staff) =>
          bTotal + getCafeStaffRoleDef(staff.role).dailyWageByLevel[staff.level - 1],
        0,
      ),
    0,
  );

  const duelBonus = state.dayDuelBonus;
  const netProfit =
    activeRevenue + branchPassiveIncome + assetPassiveIncome + duelBonus - rentExpense - wageExpense;

  // activeRevenue and duelBonus were already settled into cash during the shift.
  const endOfDayCashDelta = branchPassiveIncome + assetPassiveIncome - rentExpense - wageExpense;
  const nextCash = Math.max(0, Math.round(state.cash + endOfDayCashDelta));
  const nextReputation = clampRating(state.reputation + assetRatingBonus);
  const ratingDelta = Math.round((state.dayRatingDeltaAccum + assetRatingBonus) * 100) / 100;

  const newReviews = buildDailyReviews(state, activeBranch, netProfit, rng);
  const summary: DailySummary = {
    day: state.day,
    activeBranchName: { ...activeDistrict.name },
    activeRevenue,
    branchPassiveIncome,
    assetPassiveIncome,
    duelBonus,
    rentExpense,
    wageExpense,
    netProfit,
    ordersServed: activeBranch.dayOrdersServed,
    lostGuests: activeBranch.dayLostGuests,
    ratingDelta,
    newReviews,
  };

  let nextReviews = state.recentReviews;
  for (const rev of [...newReviews].reverse()) {
    nextReviews = appendReview(nextReviews, rev);
  }

  return {
    ...state,
    phase: 'night',
    shiftElapsedSec: state.shiftDurationSec,
    cash: nextCash,
    reputation: nextReputation,
    recentReviews: nextReviews,
    dailySummary: summary,
    pendingEvent: null,
    pendingDuel: null,
    activeGuests: [],
    brewQueue: [],
    dirtyTableIds: [],
    lastSavedAt: nowIso(),
  };
}

export function startNextDay(state: CafeEmpireState): CafeEmpireState {
  const nextDay = state.day + 1;
  const resetBranches = state.branches.map((b) => ({
    ...b,
    dayRevenue: 0,
    dayOrdersServed: 0,
    dayLostGuests: 0,
  }));

  const reopened: CafeEmpireState = {
    ...state,
    day: nextDay,
    phase: 'open',
    shiftElapsedSec: 0,
    dayDuelBonus: 0,
    dayRatingDeltaAccum: 0,
    branches: resetBranches,
    dailySummary: null,
    pendingEvent: null,
    pendingDuel: null,
    activeGuests: [],
    brewQueue: [],
    dirtyTableIds: [],
    dayDramaTriggered: false,
    dayDuelTriggered: false,
    nextSpawnInSec: 6.5,
    lastSavedAt: nowIso(),
  };

  const morningGuest = spawnGuest(reopened, () => (nextDay % NPC_ARCHETYPES.length) / NPC_ARCHETYPES.length, {
    tableId: 0,
  });

  return {
    ...reopened,
    activeGuests: morningGuest ? [morningGuest] : [],
  };
}

export function tickCafeShift(
  state: CafeEmpireState,
  deltaSec: number,
  rng: () => number = Math.random,
): CafeEmpireState {
  if (state.phase !== 'open' || state.pendingEvent || state.pendingDuel || deltaSec <= 0) {
    return state;
  }

  let next: CafeEmpireState = {
    ...state,
    shiftElapsedSec: state.shiftElapsedSec + deltaSec,
    activeGuests: state.activeGuests.map((g) => ({ ...g })),
    brewQueue: state.brewQueue.map((o) => ({ ...o })),
    dirtyTableIds: [...state.dirtyTableIds],
    branches: state.branches.map((b) => ({ ...b, menuStock: { ...b.menuStock } })),
  };

  const activeBranch = getActiveBranch(next);
  const district = getCafeDistrictDef(activeBranch.id);
  const baristas = activeBranch.staff.filter((s) => s.role === 'barista');
  const pelayans = activeBranch.staff.filter((s) => s.role === 'pelayan');

  // 1. Barista auto-starts waiting orders when stock is available.
  if (baristas.length > 0) {
    for (const guest of next.activeGuests) {
      if (guest.status === 'waiting_order') {
        const res = startBrewOrder(next, guest.id);
        if (res.ok) {
          next = res.state;
        }
      }
    }
  }

  // 2. Advance brewing orders (Barista speeds up brewing).
  const brewSpeed =
    1 + baristas.reduce((acc, s) => acc + BARISTA_SPEED_BONUS[s.level], 0);
  const readyGuestIds = new Set<string>();
  next.brewQueue = next.brewQueue.map((order) => {
    if (order.ready) return order;
    const elapsedSec = order.elapsedSec + deltaSec * brewSpeed;
    const ready = elapsedSec >= order.durationSec;
    if (ready) readyGuestIds.add(order.guestId);
    return {
      ...order,
      elapsedSec: Math.min(order.durationSec, elapsedSec),
      ready,
    };
  });
  if (readyGuestIds.size > 0) {
    next.activeGuests = next.activeGuests.map((g) =>
      readyGuestIds.has(g.id)
        ? { ...g, status: 'ready', patience: Math.min(100, g.patience + 8) }
        : g,
    );
  }

  // 3. Pelayan auto-serves ready orders.
  if (pelayans.length > 0) {
    const readyIds = next.activeGuests.filter((g) => g.status === 'ready').map((g) => g.id);
    for (const guestId of readyIds) {
      const res = applyServeToState(next, guestId);
      if (res.ok) next = res.state;
    }
  }

  // 4. Update guest patience & playing timers.
  const remainingGuests: ActiveGuest[] = [];
  const lostGuestIds = new Set<string>();
  let extraLost = 0;
  let extraBonusCash = 0;
  let repDelta = 0;
  const dirtySet = new Set(next.dirtyTableIds);

  for (const guest of next.activeGuests) {
    if (guest.status === 'playing') {
      const playTimeRemainingSec = guest.playTimeRemainingSec - deltaSec;
      if (playTimeRemainingSec <= 0) {
        // Guest finishes game session, frees table, may leave it dirty & drop bonus tip.
        if (rng() < 0.45) {
          dirtySet.add(guest.tableId);
        }
        extraBonusCash += Math.round((3000 + guest.tipBonus * 0.25) * district.tipMultiplier);
      } else {
        remainingGuests.push({ ...guest, playTimeRemainingSec });
      }
      continue;
    }

    const drainFactor =
      guest.status === 'waiting_order' ? 1.0 : guest.status === 'ready' ? 0.55 : 0.28;
    const drain = (deltaSec / Math.max(10, guest.maxPatienceSec)) * 100 * drainFactor;
    const patience = Math.max(0, guest.patience - drain);
    if (patience <= 0) {
      lostGuestIds.add(guest.id);
      extraLost += 1;
      repDelta -= 0.08;
    } else {
      remainingGuests.push({ ...guest, patience });
    }
  }

  next.activeGuests = remainingGuests;
  if (lostGuestIds.size > 0) {
    next.brewQueue = next.brewQueue.filter((o) => !lostGuestIds.has(o.guestId));
  }
  next.dirtyTableIds = [...dirtySet];

  if (extraBonusCash > 0 || extraLost > 0) {
    next.cash += extraBonusCash;
    next.totalRevenue += extraBonusCash;
    next.branches = updateBranch(next.branches, next.activeBranchId, (b) => ({
      ...b,
      dayRevenue: b.dayRevenue + extraBonusCash,
      dayLostGuests: b.dayLostGuests + extraLost,
    }));
  }
  if (repDelta !== 0) {
    next.reputation = clampRating(next.reputation + repDelta);
    next.dayRatingDeltaAccum = Math.round((next.dayRatingDeltaAccum + repDelta) * 100) / 100;
  }

  // 5. Pelayan auto-cleans dirty tables.
  if (pelayans.length > 0 && next.dirtyTableIds.length > 0) {
    next.dirtyTableIds = [];
  }

  // 6. Spawn new guests if a clean free table exists.
  next.nextSpawnInSec -= deltaSec;
  if (next.nextSpawnInSec <= 0) {
    const newGuest = spawnGuest(next, rng);
    if (newGuest) {
      next.activeGuests = [...next.activeGuests, newGuest];
    }
    next.nextSpawnInSec = getNextSpawnDelaySec(next);
  }

  // 7. Close day when shift finishes.
  if (next.shiftElapsedSec >= next.shiftDurationSec) {
    return closeDayAndSummarize(next, rng);
  }

  // 8. Trigger daily drama event around ~32s.
  if (!next.dayDramaTriggered && next.shiftElapsedSec >= 32) {
    const event = pickDramaEvent(next, rng);
    next.dayDramaTriggered = true;
    if (event) {
      next.pendingEvent = event;
      next.lastSavedAt = nowIso();
      return next;
    }
  }

  // 9. Trigger daily duel challenge around ~68s.
  if (!next.dayDuelTriggered && next.shiftElapsedSec >= 68) {
    const duel = pickDuelChallenge(next, rng);
    next.dayDuelTriggered = true;
    if (duel) {
      next.pendingDuel = duel;
      next.activeGuests = next.activeGuests.map((g) =>
        g.npcId === duel.npcId ? { ...g, duelOffered: true } : g,
      );
    }
  }

  next.lastSavedAt = nowIso();
  return next;
}

export function renameCafe(state: CafeEmpireState, name: string): ActionResult {
  const clean = name.trim().replace(/\s+/g, ' ').slice(0, 32);
  if (clean.length < 2) {
    return { state, ok: false, error: 'Nama kafe minimal 2 karakter.' };
  }
  return {
    ok: true,
    state: {
      ...state,
      cafeName: clean,
      lastSavedAt: nowIso(),
    },
  };
}

export function restockMenu(state: CafeEmpireState, menuId: string): ActionResult {
  if (!state.unlockedMenuIds.includes(menuId)) {
    return { state, ok: false, error: 'Menu ini belum dibuka.' };
  }
  const item = getCafeMenuItemDef(menuId);
  if (!item) {
    return { state, ok: false, error: 'Menu tidak ditemukan.' };
  }
  const cost = getEffectiveRestockCost(state, menuId);
  if (state.cash < cost) {
    return { state, ok: false, error: `Kas tidak cukup (butuh ${formatRupiah(cost)}).` };
  }

  return {
    ok: true,
    state: {
      ...state,
      cash: state.cash - cost,
      branches: updateBranch(state.branches, state.activeBranchId, (b) => ({
        ...b,
        menuStock: {
          ...b.menuStock,
          [menuId]: (b.menuStock[menuId] ?? 0) + item.restockBatch,
        },
      })),
      lastSavedAt: nowIso(),
    },
  };
}

export function upgradeBranchTier(
  state: CafeEmpireState,
  branchId?: CafeDistrictId,
): ActionResult {
  const targetId = branchId ?? state.activeBranchId;
  const branch = state.branches.find((b) => b.id === targetId);
  if (!branch) {
    return { state, ok: false, error: 'Cabang belum dimiliki.' };
  }
  if (branch.tier >= 4) {
    return { state, ok: false, error: 'Cabang sudah mencapai Tier maksimal.' };
  }
  const nextTier = (branch.tier + 1) as 2 | 3 | 4;
  const nextTierDef = getCafeTierDef(nextTier);
  if (state.cash < nextTierDef.upgradeCost) {
    return {
      state,
      ok: false,
      error: `Kas tidak cukup (butuh ${formatRupiah(nextTierDef.upgradeCost)}).`,
    };
  }

  const repDelta = 0.08;
  return {
    ok: true,
    state: {
      ...state,
      cash: state.cash - nextTierDef.upgradeCost,
      reputation: clampRating(state.reputation + repDelta),
      dayRatingDeltaAccum: Math.round((state.dayRatingDeltaAccum + repDelta) * 100) / 100,
      branches: updateBranch(state.branches, targetId, (b) => ({
        ...b,
        tier: nextTier,
      })),
      lastSavedAt: nowIso(),
    },
  };
}

export function unlockGameOnShelf(state: CafeEmpireState, gameId: string): ActionResult {
  if (state.unlockedGameIds.includes(gameId)) {
    return { state, ok: false, error: 'Game sudah ada di rak.' };
  }
  const game = getCafeGameShelfDef(gameId);
  if (!game) {
    return { state, ok: false, error: 'Game tidak ditemukan di katalog.' };
  }
  const maxTier = getMaxTier(state);
  if (maxTier < game.minTier) {
    return { state, ok: false, error: `Butuh kafe Tier ${game.minTier} untuk membuka game ini.` };
  }
  const cost = getEffectiveGameUnlockCost(state, gameId);
  if (state.cash < cost) {
    return { state, ok: false, error: `Kas tidak cukup (butuh ${formatRupiah(cost)}).` };
  }

  const repDelta = 0.03;
  return {
    ok: true,
    state: {
      ...state,
      cash: state.cash - cost,
      reputation: clampRating(state.reputation + repDelta),
      dayRatingDeltaAccum: Math.round((state.dayRatingDeltaAccum + repDelta) * 100) / 100,
      unlockedGameIds: [...state.unlockedGameIds, gameId],
      lastSavedAt: nowIso(),
    },
  };
}

export function unlockMenuItem(state: CafeEmpireState, menuId: string): ActionResult {
  if (state.unlockedMenuIds.includes(menuId)) {
    return { state, ok: false, error: 'Menu sudah terbuka.' };
  }
  const item = getCafeMenuItemDef(menuId);
  if (!item) {
    return { state, ok: false, error: 'Menu tidak ditemukan.' };
  }
  const maxTier = getMaxTier(state);
  if (maxTier < item.minTier) {
    return { state, ok: false, error: `Butuh kafe Tier ${item.minTier} untuk membuka menu ini.` };
  }
  if (state.cash < item.unlockCost) {
    return { state, ok: false, error: `Kas tidak cukup (butuh ${formatRupiah(item.unlockCost)}).` };
  }

  return {
    ok: true,
    state: {
      ...state,
      cash: state.cash - item.unlockCost,
      unlockedMenuIds: [...state.unlockedMenuIds, menuId],
      branches: updateBranch(state.branches, state.activeBranchId, (b) => ({
        ...b,
        menuStock: {
          ...b.menuStock,
          [menuId]: (b.menuStock[menuId] ?? 0) + item.restockBatch,
        },
      })),
      lastSavedAt: nowIso(),
    },
  };
}

export function hireOrUpgradeStaff(
  state: CafeEmpireState,
  role: CafeStaffRole,
  branchId?: CafeDistrictId,
): ActionResult {
  const targetId = branchId ?? state.activeBranchId;
  const branch = state.branches.find((b) => b.id === targetId);
  if (!branch) {
    return { state, ok: false, error: 'Cabang belum dimiliki.' };
  }
  const roleDef = getCafeStaffRoleDef(role);
  const tierDef = getCafeTierDef(branch.tier);
  const existing = branch.staff.filter((s) => s.role === role);

  if (existing.length < tierDef.maxStaffPerRole) {
    if (state.cash < roleDef.hireCost) {
      return { state, ok: false, error: `Kas tidak cukup (butuh ${formatRupiah(roleDef.hireCost)}).` };
    }
    const pool = STAFF_NAME_POOL[role];
    const usedNames = new Set(branch.staff.map((s) => s.name));
    const name = pool.find((n) => !usedNames.has(n)) ?? `${roleDef.name.id} ${existing.length + 1}`;
    const newStaff: CafeStaffState = { role, name, level: 1 };

    return {
      ok: true,
      state: {
        ...state,
        cash: state.cash - roleDef.hireCost,
        branches: updateBranch(state.branches, targetId, (b) => ({
          ...b,
          staff: [...b.staff, newStaff],
        })),
        lastSavedAt: nowIso(),
      },
    };
  }

  // All slots filled for current tier; upgrade the lowest-level staff member below max level.
  let upgradeIdx = -1;
  let lowestLevel = 99;
  branch.staff.forEach((s, idx) => {
    if (s.role === role && s.level < roleDef.maxLevel && s.level < lowestLevel) {
      lowestLevel = s.level;
      upgradeIdx = idx;
    }
  });

  if (upgradeIdx === -1) {
    return { state, ok: false, error: `Staf ${roleDef.name.id} sudah mencapai level maksimal.` };
  }

  const targetStaff = branch.staff[upgradeIdx];
  const upgradeCost = roleDef.upgradeCosts[targetStaff.level - 1];
  if (state.cash < upgradeCost) {
    return { state, ok: false, error: `Kas tidak cukup (butuh ${formatRupiah(upgradeCost)}).` };
  }

  const nextLevel = (targetStaff.level + 1) as 2 | 3;
  return {
    ok: true,
    state: {
      ...state,
      cash: state.cash - upgradeCost,
      branches: updateBranch(state.branches, targetId, (b) => ({
        ...b,
        staff: b.staff.map((s, idx) => (idx === upgradeIdx ? { ...s, level: nextLevel } : s)),
      })),
      lastSavedAt: nowIso(),
    },
  };
}

export function unlockCityBranch(
  state: CafeEmpireState,
  districtId: CafeDistrictId,
): ActionResult {
  if (state.branches.some((b) => b.id === districtId)) {
    return { state, ok: false, error: 'Cabang ini sudah dibuka.' };
  }
  const district = CITY_DISTRICTS.find((d) => d.id === districtId);
  if (!district) {
    return { state, ok: false, error: 'Distrik tidak ditemukan.' };
  }
  const maxTier = getMaxTier(state);
  const meetsReq =
    state.branches.length >= district.requiredBranchesOrTier ||
    maxTier >= district.requiredBranchesOrTier;
  if (!meetsReq) {
    return {
      state,
      ok: false,
      error: `Butuh minimal ${district.requiredBranchesOrTier} cabang atau kafe Tier ${district.requiredBranchesOrTier}.`,
    };
  }
  if (state.cash < district.unlockCost) {
    return {
      state,
      ok: false,
      error: `Kas tidak cukup (butuh ${formatRupiah(district.unlockCost)}).`,
    };
  }

  const newBranch: CafeBranchState = {
    id: districtId,
    tier: 1,
    staff: [],
    menuStock: makeStarterStock(),
    dayRevenue: 0,
    dayOrdersServed: 0,
    dayLostGuests: 0,
    unlockedAtDay: state.day,
  };

  return {
    ok: true,
    state: {
      ...state,
      cash: state.cash - district.unlockCost,
      branches: [...state.branches, newBranch],
      lastSavedAt: nowIso(),
    },
  };
}

export function switchActiveBranch(
  state: CafeEmpireState,
  districtId: CafeDistrictId,
): ActionResult {
  if (!state.branches.some((b) => b.id === districtId)) {
    return { state, ok: false, error: 'Cabang ini belum dibuka.' };
  }
  if (state.activeBranchId === districtId) {
    return { state, ok: true };
  }

  const switched: CafeEmpireState = {
    ...state,
    activeBranchId: districtId,
    activeGuests: [],
    brewQueue: [],
    dirtyTableIds: [],
    pendingEvent: null,
    pendingDuel: null,
    nextSpawnInSec: 4.5,
    lastSavedAt: nowIso(),
  };

  if (switched.phase === 'open') {
    const welcomeGuest = spawnGuest(switched, () => 0.25, { tableId: 0 });
    return {
      ok: true,
      state: {
        ...switched,
        activeGuests: welcomeGuest ? [welcomeGuest] : [],
      },
    };
  }

  return { ok: true, state: switched };
}

export function purchaseCityAsset(state: CafeEmpireState, assetId: CafeAssetId): ActionResult {
  if (hasAsset(state, assetId)) {
    return { state, ok: false, error: 'Aset ini sudah dimiliki.' };
  }
  const assetDef = CITY_ASSETS.find((a) => a.id === assetId);
  if (!assetDef) {
    return { state, ok: false, error: 'Aset tidak ditemukan.' };
  }
  if (state.cash < assetDef.cost) {
    return { state, ok: false, error: `Kas tidak cukup (butuh ${formatRupiah(assetDef.cost)}).` };
  }

  return {
    ok: true,
    state: {
      ...state,
      cash: state.cash - assetDef.cost,
      assets: [...state.assets, { id: assetId, purchasedAtDay: state.day }],
      lastSavedAt: nowIso(),
    },
  };
}

export function applySupporterEntitlement(
  state: CafeEmpireState,
  entitlement: Partial<SupporterEntitlement>,
): CafeEmpireState {
  const validIds = new Set<SupporterCosmeticId>(SUPPORTER_COSMETICS.map((c) => c.id));
  const isSupporter = Boolean(entitlement.isSupporter ?? state.supporter.isSupporter);

  const incomingUnlocked = (entitlement.unlockedCosmetics ?? []).filter((id) => validIds.has(id));
  const unlockedSet = new Set<SupporterCosmeticId>([
    ...state.supporter.unlockedCosmetics,
    ...incomingUnlocked,
  ]);
  if (isSupporter && unlockedSet.size === 0) {
    for (const cosmetic of SUPPORTER_COSMETICS) {
      unlockedSet.add(cosmetic.id);
    }
  }
  const unlockedCosmetics = [...unlockedSet];

  let enabledCosmetics: SupporterCosmeticId[];
  if (entitlement.enabledCosmetics) {
    enabledCosmetics = entitlement.enabledCosmetics.filter((id) => unlockedSet.has(id));
  } else {
    const enabledSet = new Set<SupporterCosmeticId>(
      state.supporter.enabledCosmetics.filter((id) => unlockedSet.has(id)),
    );
    if (isSupporter && enabledSet.size === 0) {
      for (const id of unlockedCosmetics) {
        enabledSet.add(id);
      }
    }
    enabledCosmetics = [...enabledSet];
  }

  return {
    ...state,
    supporter: {
      isSupporter,
      donorName: entitlement.donorName ?? state.supporter.donorName,
      unlockedCosmetics,
      enabledCosmetics,
      lastSyncedAt: entitlement.lastSyncedAt ?? nowIso(),
    },
    lastSavedAt: nowIso(),
  };
}

export function toggleSupporterCosmetic(
  state: CafeEmpireState,
  cosmeticId: SupporterCosmeticId,
): ActionResult {
  if (!state.supporter.isSupporter || !state.supporter.unlockedCosmetics.includes(cosmeticId)) {
    return { state, ok: false, error: 'Kosmetik Supporter ini belum terbuka.' };
  }
  const alreadyEnabled = state.supporter.enabledCosmetics.includes(cosmeticId);
  const nextEnabled = alreadyEnabled
    ? state.supporter.enabledCosmetics.filter((id) => id !== cosmeticId)
    : [...state.supporter.enabledCosmetics, cosmeticId];

  return {
    ok: true,
    state: {
      ...state,
      supporter: {
        ...state.supporter,
        enabledCosmetics: nextEnabled,
      },
      lastSavedAt: nowIso(),
    },
  };
}

export function buildPublicSnapshot(
  state: CafeEmpireState,
  ownerNickname: string,
): CafePublicSnapshot {
  const activeBranch = getActiveBranch(state);
  return {
    cafeCode: state.cafeCode,
    cafeName: state.cafeName,
    ownerNickname: ownerNickname.trim() || 'Juragan',
    day: state.day,
    tier: activeBranch.tier,
    activeBranchId: state.activeBranchId,
    branchCount: state.branches.length,
    assetCount: state.assets.length,
    unlockedGamesCount: state.unlockedGameIds.length,
    netWorth: computeNetWorth(state),
    cash: state.cash,
    rating: state.reputation,
    duelsWon: state.duelsWon,
    isSupporter: state.supporter.isSupporter,
    enabledCosmetics: [...state.supporter.enabledCosmetics],
    updatedAt: Date.now(),
    reviews: state.recentReviews.slice(0, 6).map((r) => ({ ...r })),
  };
}
