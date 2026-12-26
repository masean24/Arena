import {
  BRANCH_MANAGER_DAILY_WAGE,
  BRANCH_MANAGER_HIRE_COST,
  BRANCH_MANAGER_PASSIVE_MULT,
  CAFE_TIERS,
  CENTRAL_KITCHEN_LEVELS,
  CENTRAL_KITCHEN_PACK_COST,
  CENTRAL_KITCHEN_PACK_UNITS,
  CITY_ASSETS,
  CITY_DISTRICTS,
  CITY_REGIONS,
  DRAMA_EVENTS,
  JURAGAN_SHIFT_DURATION_SEC,
  MARKET_CONDITIONS,
  NPC_ARCHETYPES,
  SECOND_FLOOR_MAINTAIN_COST,
  SECOND_FLOOR_ROOM_DEFS,
  SECOND_FLOOR_UNLOCK_COST,
  SUPPORTER_COSMETICS,
  TENANT_NAMES,
  formatRupiah,
  generateCafeCode,
  getCafeCityDef,
  getCafeDistrictDef,
  getCafeGameShelfDef,
  getCafeMenuItemDef,
  getCafeStaffRoleDef,
  getCafeTierDef,
  getCentralKitchenLevelDef,
  getCityAssetDef,
  getMarketConditionDef,
  getNpcArchetype,
  getSecondFloorRoomDef,
  type ActiveGuest,
  type BrewOrder,
  type CafeAssetId,
  type CafeBranchState,
  type CafeCityId,
  type CafeDistrictId,
  type CafeEmpireState,
  type CafePublicSnapshot,
  type CafeReview,
  type CafeStaffRole,
  type CafeStaffState,
  type CentralKitchenState,
  type DailySummary,
  type DramaEventInstance,
  type DuelChallenge,
  type LocalizedText,
  type MarketConditionId,
  type SecondFloorRoomState,
  type SecondFloorRoomType,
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

const VALID_CITY_IDS = new Set<CafeCityId>(CITY_REGIONS.map((c) => c.id));
const VALID_MARKET_IDS = new Set<MarketConditionId>(MARKET_CONDITIONS.map((m) => m.id));
const VALID_ROOM_TYPES = new Set<SecondFloorRoomType>(SECOND_FLOOR_ROOM_DEFS.map((r) => r.type));

function createDefaultCentralKitchen(): CentralKitchenState {
  return { level: 0, pantryStock: 0, autoDistribute: true };
}

function createDefaultSecondFloor() {
  return { unlocked: false, rooms: [] as SecondFloorRoomState[] };
}

function rollMarketCondition(rng: () => number): MarketConditionId {
  const roll = rng();
  if (roll < 0.36) return 'normal';
  if (roll < 0.52) return 'beans_sale';
  if (roll < 0.68) return 'noodle_surge';
  if (roll < 0.84) return 'bulk_promo';
  return 'festival_rush';
}

function calculateOrderBill(
  menuId: string,
  gameId: string,
  districtId: CafeDistrictId,
  marketConditionId: MarketConditionId = 'normal',
): number {
  const menu = getCafeMenuItemDef(menuId);
  const game = getCafeGameShelfDef(gameId);
  const district = getCafeDistrictDef(districtId);
  const city = getCafeCityDef(district.cityId);
  const market = getMarketConditionDef(marketConditionId);
  const base = (menu?.sellPrice ?? 10000) + (game?.tableFee ?? 6000);
  return Math.round(
    base * district.revenueMultiplier * city.cafeRevenueMultiplier * market.revenueMultiplier,
  );
}

function calculateOrderTip(
  guest: ActiveGuest,
  districtId: CafeDistrictId,
  affinity: number,
  marketConditionId: MarketConditionId = 'normal',
): number {
  const district = getCafeDistrictDef(districtId);
  const city = getCafeCityDef(district.cityId);
  const market = getMarketConditionDef(marketConditionId);
  const patienceFactor = 0.5 + 0.5 * (Math.max(0, Math.min(100, guest.patience)) / 100);
  const affinityBonus = Math.max(0, affinity) * 1500;
  return Math.round(
    (guest.tipBonus * patienceFactor + affinityBonus) *
      district.tipMultiplier *
      city.cafeRevenueMultiplier *
      market.revenueMultiplier,
  );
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
  const totalBill = calculateOrderBill(
    menuId,
    gameId,
    state.activeBranchId,
    state.marketConditionId,
  );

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
  const tip = calculateOrderTip(guest, state.activeBranchId, affinity, state.marketConditionId);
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

export function migrateEmpireState(raw: CafeEmpireState): CafeEmpireState {
  const activeCityId: CafeCityId =
    raw.activeCityId && VALID_CITY_IDS.has(raw.activeCityId)
      ? raw.activeCityId
      : 'nusantara';

  const rawCities = Array.isArray(raw.unlockedCityIds) ? raw.unlockedCityIds : [];
  const citySet = new Set<CafeCityId>(['nusantara']);
  for (const cid of rawCities) {
    if (VALID_CITY_IDS.has(cid)) citySet.add(cid);
  }
  const unlockedCityIds = [...citySet];

  const rawKitchen = raw.centralKitchen as Partial<CentralKitchenState> | undefined;
  const rawLevel =
    rawKitchen && typeof rawKitchen.level === 'number'
      ? Math.max(0, Math.min(3, Math.floor(rawKitchen.level)))
      : 0;
  const centralKitchen: CentralKitchenState = {
    level: rawLevel as 0 | 1 | 2 | 3,
    pantryStock:
      rawKitchen && typeof rawKitchen.pantryStock === 'number' && Number.isFinite(rawKitchen.pantryStock)
        ? Math.max(0, Math.floor(rawKitchen.pantryStock))
        : 0,
    autoDistribute:
      rawKitchen && typeof rawKitchen.autoDistribute === 'boolean'
        ? rawKitchen.autoDistribute
        : true,
  };

  const marketConditionId: MarketConditionId =
    raw.marketConditionId && VALID_MARKET_IDS.has(raw.marketConditionId)
      ? raw.marketConditionId
      : 'normal';

  const branches: CafeBranchState[] = raw.branches.map((b) => {
    const rawSf = (b as Partial<CafeBranchState>).secondFloor;
    const rawRooms = rawSf && Array.isArray(rawSf.rooms) ? rawSf.rooms : [];
    const normalizedRooms: SecondFloorRoomState[] = rawRooms
      .filter((r) => r && VALID_ROOM_TYPES.has(r.type) && r.slot >= 0 && r.slot <= 3)
      .map((r) => {
        const def = getSecondFloorRoomDef(r.type);
        return {
          slot: r.slot,
          type: r.type,
          tenantName: typeof r.tenantName === 'string' && r.tenantName ? r.tenantName : TENANT_NAMES[r.slot % TENANT_NAMES.length].name,
          tenantRole: typeof r.tenantRole === 'string' && r.tenantRole ? r.tenantRole : TENANT_NAMES[r.slot % TENANT_NAMES.length].role,
          condition: typeof r.condition === 'number' && Number.isFinite(r.condition) ? Math.max(0, Math.min(100, r.condition)) : 100,
          rentPerDay: typeof r.rentPerDay === 'number' && r.rentPerDay > 0 ? r.rentPerDay : def.dailyRent,
        };
      });

    return {
      ...b,
      hasManager: typeof b.hasManager === 'boolean' ? b.hasManager : false,
      secondFloor: {
        unlocked: Boolean(rawSf?.unlocked),
        rooms: normalizedRooms,
      },
    };
  });

  const normalizedActiveCity: CafeCityId = unlockedCityIds.includes(activeCityId)
    ? activeCityId
    : 'nusantara';

  return {
    ...raw,
    activeCityId: normalizedActiveCity,
    unlockedCityIds,
    centralKitchen,
    marketConditionId,
    branches,
    assets: Array.isArray(raw.assets) ? raw.assets : [],
    recentReviews: Array.isArray(raw.recentReviews) ? raw.recentReviews : [],
    eventHistoryIds: Array.isArray(raw.eventHistoryIds) ? raw.eventHistoryIds : [],
    npcAffinity: raw.npcAffinity && typeof raw.npcAffinity === 'object' ? raw.npcAffinity : {},
    activeGuests: Array.isArray(raw.activeGuests) ? raw.activeGuests : [],
    brewQueue: Array.isArray(raw.brewQueue) ? raw.brewQueue : [],
    dirtyTableIds: Array.isArray(raw.dirtyTableIds) ? raw.dirtyTableIds : [],
  };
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
    hasManager: false,
    secondFloor: createDefaultSecondFloor(),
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
    activeCityId: 'nusantara',
    unlockedCityIds: ['nusantara'],
    activeBranchId: 'kampus',
    branches: [starterBranch],
    assets: [],
    centralKitchen: createDefaultCentralKitchen(),
    marketConditionId: 'normal',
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
  const roasteryMult = hasAsset(state, 'mesin-roastery') ? 0.75 : 1.0;
  const marketMult = getMarketConditionDef(state.marketConditionId).restockMultiplier;
  return Math.round(item.restockCost * roasteryMult * marketMult);
}

export function getEffectivePantryPackCost(state: CafeEmpireState): number {
  const vanMult = hasAsset(state, 'mobil-box') ? 0.8 : 1.0;
  const marketMult = getMarketConditionDef(state.marketConditionId).restockMultiplier;
  return Math.round(CENTRAL_KITCHEN_PACK_COST * vanMult * marketMult);
}

export function getEffectiveGameUnlockCost(state: CafeEmpireState, gameId: string): number {
  const game = getCafeGameShelfDef(gameId);
  if (!game) return 0;
  return hasAsset(state, 'ruko-gudang')
    ? Math.round(game.unlockCost * 0.8)
    : game.unlockCost;
}

export function getBranchSecondFloorRent(
  _state: CafeEmpireState,
  branch: CafeBranchState,
): number {
  if (!branch.secondFloor?.unlocked || branch.secondFloor.rooms.length === 0) {
    return 0;
  }
  const district = getCafeDistrictDef(branch.id);
  const city = getCafeCityDef(district.cityId);
  const total = branch.secondFloor.rooms.reduce((sum, room) => {
    const condFactor = Math.max(0.4, Math.min(1, room.condition / 100));
    return sum + room.rentPerDay * city.kosRentMultiplier * condFactor;
  }, 0);
  return Math.round(total);
}

export function getTotalSecondFloorRent(state: CafeEmpireState): number {
  return state.branches.reduce((sum, b) => sum + getBranchSecondFloorRent(state, b), 0);
}

function getBranchPassiveProfit(branch: CafeBranchState): number {
  const district = getCafeDistrictDef(branch.id);
  const city = getCafeCityDef(district.cityId);
  const factor = TIER_PASSIVE_FACTOR[branch.tier];
  const base = Math.max(0, district.passiveBaseProfit * factor - district.dailyRent * 0.45);
  const managerMult = branch.hasManager ? BRANCH_MANAGER_PASSIVE_MULT : 1.0;
  return Math.max(0, Math.round(base * city.cafeRevenueMultiplier * managerMult));
}

export function getTotalDailyPassiveIncome(state: CafeEmpireState): number {
  const branchPassive = state.branches
    .filter((b) => b.id !== state.activeBranchId)
    .reduce((sum, b) => sum + getBranchPassiveProfit(b), 0);
  const secondFloorRent = getTotalSecondFloorRent(state);
  const assetPassive = state.assets.reduce(
    (sum, a) => sum + (getCityAssetDef(a.id)?.dailyIncome ?? 0),
    0,
  );
  return branchPassive + secondFloorRent + assetPassive;
}

export function computeNetWorth(state: CafeEmpireState): number {
  let total = state.cash;

  for (const cityId of state.unlockedCityIds) {
    total += getCafeCityDef(cityId).unlockCost;
  }

  for (const levelDef of CENTRAL_KITCHEN_LEVELS) {
    if (levelDef.level > 0 && levelDef.level <= state.centralKitchen.level) {
      total += levelDef.upgradeCost;
    }
  }

  for (const branch of state.branches) {
    const district = getCafeDistrictDef(branch.id);
    total += district.unlockCost;
    for (const tierDef of CAFE_TIERS) {
      if (tierDef.tier > 1 && tierDef.tier <= branch.tier) {
        total += tierDef.upgradeCost;
      }
    }
    if (branch.hasManager) {
      total += BRANCH_MANAGER_HIRE_COST;
    }
    if (branch.secondFloor?.unlocked) {
      total += SECOND_FLOOR_UNLOCK_COST;
      for (const room of branch.secondFloor.rooms) {
        total += getSecondFloorRoomDef(room.type).buildCost;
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

  const secondFloorRentIncome = getTotalSecondFloorRent(state);

  let assetPassiveIncome = 0;
  let assetRatingBonus = 0;
  for (const owned of state.assets) {
    const def = getCityAssetDef(owned.id);
    if (!def) continue;
    assetPassiveIncome += def.dailyIncome;
    assetRatingBonus += def.dailyRatingBonus;
  }

  const centralKitchenUpkeep = getCentralKitchenLevelDef(state.centralKitchen.level).dailyUpkeep;
  const rentExpense = activeDistrict.dailyRent + activeTier.dailyMaintenance + centralKitchenUpkeep;
  const wageExpense = state.branches.reduce((total, branch) => {
    const staffWages = branch.staff.reduce(
      (bTotal, staff) =>
        bTotal + getCafeStaffRoleDef(staff.role).dailyWageByLevel[staff.level - 1],
      0,
    );
    const managerWage = branch.hasManager ? BRANCH_MANAGER_DAILY_WAGE : 0;
    return total + staffWages + managerWage;
  }, 0);

  const duelBonus = state.dayDuelBonus;
  const netProfit =
    activeRevenue +
    branchPassiveIncome +
    secondFloorRentIncome +
    assetPassiveIncome +
    duelBonus -
    rentExpense -
    wageExpense;

  // activeRevenue and duelBonus were already settled into cash during the shift.
  const endOfDayCashDelta =
    branchPassiveIncome +
    secondFloorRentIncome +
    assetPassiveIncome -
    rentExpense -
    wageExpense;
  const nextCash = Math.max(0, Math.round(state.cash + endOfDayCashDelta));
  const nextReputation = clampRating(state.reputation + assetRatingBonus);
  const ratingDelta = Math.round((state.dayRatingDeltaAccum + assetRatingBonus) * 100) / 100;

  const newReviews = buildDailyReviews(state, activeBranch, netProfit, rng);
  const summary: DailySummary = {
    day: state.day,
    activeBranchName: { ...activeDistrict.name },
    activeRevenue,
    branchPassiveIncome,
    secondFloorRentIncome,
    assetPassiveIncome,
    duelBonus,
    rentExpense,
    wageExpense,
    netProfit,
    ordersServed: activeBranch.dayOrdersServed,
    lostGuests: activeBranch.dayLostGuests,
    ratingDelta,
    marketConditionId: state.marketConditionId,
    newReviews,
  };

  let nextReviews = state.recentReviews;
  for (const rev of [...newReviews].reverse()) {
    nextReviews = appendReview(nextReviews, rev);
  }

  // Degrade second floor room conditions by 8..12% per day (floor at 35%).
  const nextBranches = state.branches.map((b) => {
    if (!b.secondFloor?.unlocked || b.secondFloor.rooms.length === 0) {
      return b;
    }
    return {
      ...b,
      secondFloor: {
        ...b.secondFloor,
        rooms: b.secondFloor.rooms.map((room) => ({
          ...room,
          condition: Math.max(35, room.condition - Math.round(8 + rng() * 4)),
        })),
      },
    };
  });

  return {
    ...state,
    phase: 'night',
    shiftElapsedSec: state.shiftDurationSec,
    cash: nextCash,
    reputation: nextReputation,
    branches: nextBranches,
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

export function startNextDay(
  state: CafeEmpireState,
  rng: () => number = Math.random,
): CafeEmpireState {
  const nextDay = state.day + 1;
  const resetBranches = state.branches.map((b) => ({
    ...b,
    dayRevenue: 0,
    dayOrdersServed: 0,
    dayLostGuests: 0,
  }));
  const nextMarketConditionId = rollMarketCondition(rng);

  const reopened: CafeEmpireState = {
    ...state,
    day: nextDay,
    phase: 'open',
    shiftElapsedSec: 0,
    dayDuelBonus: 0,
    dayRatingDeltaAccum: 0,
    marketConditionId: nextMarketConditionId,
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
    centralKitchen: { ...state.centralKitchen },
    branches: state.branches.map((b) => ({ ...b, menuStock: { ...b.menuStock } })),
  };

  // 0. Central Kitchen auto-distribute low menu items in active branch.
  if (
    next.centralKitchen.level >= 1 &&
    next.centralKitchen.autoDistribute &&
    next.centralKitchen.pantryStock > 0
  ) {
    let pantryLeft = next.centralKitchen.pantryStock;
    const branch = getActiveBranch(next);
    const updatedStock = { ...branch.menuStock };
    let refilled = false;
    for (const menuId of next.unlockedMenuIds) {
      if (pantryLeft <= 0) break;
      const current = updatedStock[menuId] ?? 0;
      if (current <= 1) {
        updatedStock[menuId] = current + 4;
        pantryLeft -= 1;
        refilled = true;
      }
    }
    if (refilled) {
      next.centralKitchen = { ...next.centralKitchen, pantryStock: pantryLeft };
      next.branches = updateBranch(next.branches, next.activeBranchId, (b) => ({
        ...b,
        menuStock: updatedStock,
      }));
    }
  }

  const activeBranch = getActiveBranch(next);
  const district = getCafeDistrictDef(activeBranch.id);
  const city = getCafeCityDef(district.cityId);
  const market = getMarketConditionDef(next.marketConditionId);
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
        extraBonusCash += Math.round(
          (3000 + guest.tipBonus * 0.25) *
            district.tipMultiplier *
            city.cafeRevenueMultiplier *
            market.revenueMultiplier,
        );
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
  if (!state.unlockedCityIds.includes(district.cityId)) {
    const cityDef = getCafeCityDef(district.cityId);
    return {
      state,
      ok: false,
      error: `Buka kota ${cityDef.name.id} terlebih dahulu.`,
    };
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
    hasManager: false,
    secondFloor: createDefaultSecondFloor(),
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
  const district = getCafeDistrictDef(districtId);
  if (state.activeBranchId === districtId && state.activeCityId === district.cityId) {
    return { state, ok: true };
  }

  const switched: CafeEmpireState = {
    ...state,
    activeCityId: district.cityId,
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

export function unlockCity(state: CafeEmpireState, cityId: CafeCityId): ActionResult {
  const city = CITY_REGIONS.find((c) => c.id === cityId);
  if (!city) {
    return { state, ok: false, error: 'Kota tidak ditemukan.' };
  }
  if (state.unlockedCityIds.includes(cityId)) {
    return { state, ok: false, error: 'Kota ini sudah dibuka.' };
  }
  if (state.branches.length < city.requiredBranches) {
    return {
      state,
      ok: false,
      error: `Butuh minimal ${city.requiredBranches} cabang untuk membuka ${city.name.id}.`,
    };
  }
  if (state.cash < city.unlockCost) {
    return {
      state,
      ok: false,
      error: `Kas tidak cukup (butuh ${formatRupiah(city.unlockCost)}).`,
    };
  }

  const hasStarter = state.branches.some((b) => b.id === city.starterDistrictId);
  const starterBranch: CafeBranchState = {
    id: city.starterDistrictId,
    tier: 1,
    staff: [],
    menuStock: makeStarterStock(),
    dayRevenue: 0,
    dayOrdersServed: 0,
    dayLostGuests: 0,
    unlockedAtDay: state.day,
    hasManager: false,
    secondFloor: createDefaultSecondFloor(),
  };

  const nextState: CafeEmpireState = {
    ...state,
    cash: state.cash - city.unlockCost,
    activeCityId: cityId,
    unlockedCityIds: [...state.unlockedCityIds, cityId],
    activeBranchId: city.starterDistrictId,
    branches: hasStarter ? state.branches : [...state.branches, starterBranch],
    activeGuests: [],
    brewQueue: [],
    dirtyTableIds: [],
    pendingEvent: null,
    pendingDuel: null,
    nextSpawnInSec: 4.5,
    lastSavedAt: nowIso(),
  };

  if (nextState.phase === 'open') {
    const welcomeGuest = spawnGuest(nextState, () => 0.2, { tableId: 0 });
    return {
      ok: true,
      state: {
        ...nextState,
        activeGuests: welcomeGuest ? [welcomeGuest] : [],
      },
    };
  }

  return { ok: true, state: nextState };
}

export function switchActiveCity(state: CafeEmpireState, cityId: CafeCityId): ActionResult {
  const city = CITY_REGIONS.find((c) => c.id === cityId);
  if (!city) {
    return { state, ok: false, error: 'Kota tidak ditemukan.' };
  }
  if (!state.unlockedCityIds.includes(cityId)) {
    return { state, ok: false, error: `Kota ${city.name.id} belum dibuka.` };
  }
  const branchInCity = state.branches.find((b) => getCafeDistrictDef(b.id).cityId === cityId);
  if (
    state.activeCityId === cityId &&
    (!branchInCity || getCafeDistrictDef(state.activeBranchId).cityId === cityId)
  ) {
    return { state, ok: true };
  }

  if (!branchInCity) {
    return {
      ok: true,
      state: {
        ...state,
        activeCityId: cityId,
        lastSavedAt: nowIso(),
      },
    };
  }

  const switched: CafeEmpireState = {
    ...state,
    activeCityId: cityId,
    activeBranchId: branchInCity.id,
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

export function hireBranchManager(
  state: CafeEmpireState,
  branchId?: CafeDistrictId,
): ActionResult {
  const targetId = branchId ?? state.activeBranchId;
  const branch = state.branches.find((b) => b.id === targetId);
  if (!branch) {
    return { state, ok: false, error: 'Cabang belum dimiliki.' };
  }
  if (branch.hasManager) {
    return { state, ok: false, error: 'Cabang ini sudah memiliki Manajer.' };
  }
  if (state.cash < BRANCH_MANAGER_HIRE_COST) {
    return {
      state,
      ok: false,
      error: `Kas tidak cukup (butuh ${formatRupiah(BRANCH_MANAGER_HIRE_COST)}).`,
    };
  }

  return {
    ok: true,
    state: {
      ...state,
      cash: state.cash - BRANCH_MANAGER_HIRE_COST,
      branches: updateBranch(state.branches, targetId, (b) => ({
        ...b,
        hasManager: true,
      })),
      lastSavedAt: nowIso(),
    },
  };
}

export function unlockSecondFloor(
  state: CafeEmpireState,
  branchId?: CafeDistrictId,
): ActionResult {
  const targetId = branchId ?? state.activeBranchId;
  const branch = state.branches.find((b) => b.id === targetId);
  if (!branch) {
    return { state, ok: false, error: 'Cabang belum dimiliki.' };
  }
  if (branch.tier < 2) {
    return { state, ok: false, error: 'Butuh cabang minimal Tier 2 untuk membuka Lantai 2.' };
  }
  if (branch.secondFloor?.unlocked) {
    return { state, ok: false, error: 'Lantai 2 cabang ini sudah terbuka.' };
  }
  if (state.cash < SECOND_FLOOR_UNLOCK_COST) {
    return {
      state,
      ok: false,
      error: `Kas tidak cukup (butuh ${formatRupiah(SECOND_FLOOR_UNLOCK_COST)}).`,
    };
  }

  return {
    ok: true,
    state: {
      ...state,
      cash: state.cash - SECOND_FLOOR_UNLOCK_COST,
      branches: updateBranch(state.branches, targetId, (b) => ({
        ...b,
        secondFloor: { unlocked: true, rooms: [] },
      })),
      lastSavedAt: nowIso(),
    },
  };
}

export function buildSecondFloorRoom(
  state: CafeEmpireState,
  slot: 0 | 1 | 2 | 3,
  roomType: SecondFloorRoomType,
  branchId?: CafeDistrictId,
): ActionResult {
  const targetId = branchId ?? state.activeBranchId;
  const branchIdx = state.branches.findIndex((b) => b.id === targetId);
  if (branchIdx === -1) {
    return { state, ok: false, error: 'Cabang belum dimiliki.' };
  }
  const branch = state.branches[branchIdx];
  if (!branch.secondFloor?.unlocked) {
    return { state, ok: false, error: 'Lantai 2 cabang ini belum dibuka.' };
  }
  const def = SECOND_FLOOR_ROOM_DEFS.find((r) => r.type === roomType);
  if (!def) {
    return { state, ok: false, error: 'Tipe ruangan tidak ditemukan.' };
  }

  const existing = branch.secondFloor.rooms.find((r) => r.slot === slot);
  if (existing) {
    const existingDef = getSecondFloorRoomDef(existing.type);
    if (def.buildCost <= existingDef.buildCost) {
      return {
        state,
        ok: false,
        error: 'Tidak dapat mengganti ke tipe kamar yang sama atau lebih murah.',
      };
    }
  }

  if (state.cash < def.buildCost) {
    return {
      state,
      ok: false,
      error: `Kas tidak cukup (butuh ${formatRupiah(def.buildCost)}).`,
    };
  }

  const pickedTenant = TENANT_NAMES[(state.day + slot + branchIdx) % TENANT_NAMES.length];
  const nextRoom: SecondFloorRoomState = {
    slot,
    type: roomType,
    tenantName: existing ? existing.tenantName : pickedTenant.name,
    tenantRole: existing ? existing.tenantRole : pickedTenant.role,
    condition: 100,
    rentPerDay: def.dailyRent,
  };

  const nextRooms = [
    ...branch.secondFloor.rooms.filter((r) => r.slot !== slot),
    nextRoom,
  ].sort((a, b) => a.slot - b.slot);

  return {
    ok: true,
    state: {
      ...state,
      cash: state.cash - def.buildCost,
      branches: updateBranch(state.branches, targetId, (b) => ({
        ...b,
        secondFloor: { ...b.secondFloor, rooms: nextRooms },
      })),
      lastSavedAt: nowIso(),
    },
  };
}

export function maintainSecondFloorRoom(
  state: CafeEmpireState,
  slot: 0 | 1 | 2 | 3,
  branchId?: CafeDistrictId,
): ActionResult {
  const targetId = branchId ?? state.activeBranchId;
  const branch = state.branches.find((b) => b.id === targetId);
  if (!branch || !branch.secondFloor?.unlocked) {
    return { state, ok: false, error: 'Lantai 2 cabang ini belum dibuka.' };
  }
  const room = branch.secondFloor.rooms.find((r) => r.slot === slot);
  if (!room) {
    return { state, ok: false, error: 'Slot kamar masih kosong.' };
  }
  if (room.condition >= 100) {
    return { state, ok: false, error: 'Kondisi kamar sudah 100% prima.' };
  }
  if (state.cash < SECOND_FLOOR_MAINTAIN_COST) {
    return {
      state,
      ok: false,
      error: `Kas tidak cukup (butuh ${formatRupiah(SECOND_FLOOR_MAINTAIN_COST)}).`,
    };
  }

  return {
    ok: true,
    state: {
      ...state,
      cash: state.cash - SECOND_FLOOR_MAINTAIN_COST,
      branches: updateBranch(state.branches, targetId, (b) => ({
        ...b,
        secondFloor: {
          ...b.secondFloor,
          rooms: b.secondFloor.rooms.map((r) =>
            r.slot === slot ? { ...r, condition: 100 } : r,
          ),
        },
      })),
      lastSavedAt: nowIso(),
    },
  };
}

export function upgradeCentralKitchen(state: CafeEmpireState): ActionResult {
  if (state.centralKitchen.level >= 3) {
    return { state, ok: false, error: 'Central Kitchen sudah mencapai level maksimal.' };
  }
  const nextLevel = (state.centralKitchen.level + 1) as 1 | 2 | 3;
  const nextDef = getCentralKitchenLevelDef(nextLevel);
  if (state.cash < nextDef.upgradeCost) {
    return {
      state,
      ok: false,
      error: `Kas tidak cukup (butuh ${formatRupiah(nextDef.upgradeCost)}).`,
    };
  }

  const bonusStarterStock = state.centralKitchen.level === 0 ? 10 : 0;
  const nextStock = Math.min(nextDef.capacity, state.centralKitchen.pantryStock + bonusStarterStock);

  return {
    ok: true,
    state: {
      ...state,
      cash: state.cash - nextDef.upgradeCost,
      centralKitchen: {
        ...state.centralKitchen,
        level: nextLevel,
        pantryStock: nextStock,
      },
      lastSavedAt: nowIso(),
    },
  };
}

export function buyPantryBulkStock(state: CafeEmpireState, packs = 1): ActionResult {
  if (state.centralKitchen.level < 1) {
    return { state, ok: false, error: 'Bangun Central Kitchen terlebih dahulu.' };
  }
  const count = Math.floor(packs);
  if (!Number.isFinite(count) || count < 1) {
    return { state, ok: false, error: 'Jumlah paket kulakan tidak valid.' };
  }
  const levelDef = getCentralKitchenLevelDef(state.centralKitchen.level);
  if (state.centralKitchen.pantryStock >= levelDef.capacity) {
    return { state, ok: false, error: 'Kapasitas pantry Central Kitchen sudah penuh.' };
  }
  const cost = getEffectivePantryPackCost(state) * count;
  if (state.cash < cost) {
    return {
      state,
      ok: false,
      error: `Kas tidak cukup (butuh ${formatRupiah(cost)}).`,
    };
  }

  const nextStock = Math.min(
    levelDef.capacity,
    state.centralKitchen.pantryStock + CENTRAL_KITCHEN_PACK_UNITS * count,
  );

  return {
    ok: true,
    state: {
      ...state,
      cash: state.cash - cost,
      centralKitchen: {
        ...state.centralKitchen,
        pantryStock: nextStock,
      },
      lastSavedAt: nowIso(),
    },
  };
}

export function toggleCentralKitchenAuto(state: CafeEmpireState): ActionResult {
  return {
    ok: true,
    state: {
      ...state,
      centralKitchen: {
        ...state.centralKitchen,
        autoDistribute: !state.centralKitchen.autoDistribute,
      },
      lastSavedAt: nowIso(),
    },
  };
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
