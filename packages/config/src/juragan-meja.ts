import type { SupportedLocale } from './brand';

export type LocalizedText = Record<SupportedLocale, string>;

export type CafeCityId = 'nusantara' | 'jogja' | 'bali';

export type CafeDistrictId =
  | 'kampus'
  | 'alun-alun'
  | 'scbd'
  | 'pantai'
  | 'pogung'
  | 'malioboro'
  | 'tugu'
  | 'kaliurang'
  | 'canggu'
  | 'ubud'
  | 'kuta'
  | 'sanur';

export const ALL_CAFE_DISTRICT_IDS: readonly CafeDistrictId[] = [
  'kampus',
  'alun-alun',
  'scbd',
  'pantai',
  'pogung',
  'malioboro',
  'tugu',
  'kaliurang',
  'canggu',
  'ubud',
  'kuta',
  'sanur',
] as const;

export type CafeAssetId =
  | 'motor-kurir'
  | 'genset-senyap'
  | 'mesin-roastery'
  | 'booth-cfd'
  | 'ruko-gudang'
  | 'saham-kopi'
  | 'mobil-box'
  | 'kontrakan-3pintu'
  | 'ruko-sewa'
  | 'villa-boardgame';

export type SecondFloorRoomType =
  | 'kos-mahasiswa'
  | 'kos-ac'
  | 'vip-boardgame'
  | 'gaming-booth';

export type MarketConditionId =
  | 'normal'
  | 'beans_sale'
  | 'noodle_surge'
  | 'bulk_promo'
  | 'festival_rush';

export type CafeStaffRole = 'barista' | 'pelayan' | 'jagoan';
export type SupporterCosmeticId =
  | 'kucing-oren'
  | 'espresso-emas'
  | 'gelar-supporter'
  | 'wall-of-fame';
export type CafeMenuCategory = 'drink' | 'food';
export type CafePhase = 'open' | 'night';

export interface CafeCityDef {
  id: CafeCityId;
  name: LocalizedText;
  subtitle: LocalizedText;
  unlockCost: number;
  requiredBranches: number;
  starterDistrictId: CafeDistrictId;
  kosRentMultiplier: number;
  cafeRevenueMultiplier: number;
  bonusTag: LocalizedText;
  emoji: string;
  theme: {
    skyTop: string;
    skyBottom: string;
    ground: string;
    road: string;
    accent: string;
    water: string;
  };
}

export interface CafeTierDef {
  tier: 1 | 2 | 3 | 4;
  name: LocalizedText;
  subtitle: LocalizedText;
  tableCount: number;
  upgradeCost: number;
  appealBonus: number;
  baseTrafficSec: number;
  dailyMaintenance: number;
  maxStaffPerRole: number;
}

export interface CafeDistrictDef {
  id: CafeDistrictId;
  cityId: CafeCityId;
  lotSlot: 0 | 1 | 2 | 3;
  name: LocalizedText;
  tagline: LocalizedText;
  unlockCost: number;
  requiredBranchesOrTier: number;
  dailyRent: number;
  revenueMultiplier: number;
  tipMultiplier: number;
  passiveBaseProfit: number;
  crowdTag: LocalizedText;
  mapPos: { x: number; y: number };
  backdropAccent: string;
}

export interface CityAssetDef {
  id: CafeAssetId;
  name: LocalizedText;
  description: LocalizedText;
  cost: number;
  dailyIncome: number;
  dailyRatingBonus: number;
  perkTag: LocalizedText;
  emoji: string;
}

export interface SecondFloorRoomDef {
  type: SecondFloorRoomType;
  name: LocalizedText;
  description: LocalizedText;
  buildCost: number;
  dailyRent: number;
  ratingBonus: number;
  snackSynergy: number;
  emoji: string;
}

export interface SecondFloorRoomState {
  slot: 0 | 1 | 2 | 3;
  type: SecondFloorRoomType;
  tenantName: string;
  tenantRole: string;
  condition: number; // 0..100
  rentPerDay: number;
}

export interface BranchSecondFloorState {
  unlocked: boolean;
  rooms: SecondFloorRoomState[];
}

export interface CentralKitchenLevelDef {
  level: 0 | 1 | 2 | 3;
  name: LocalizedText;
  upgradeCost: number;
  capacity: number;
  dailyUpkeep: number;
}

export interface CentralKitchenState {
  level: 0 | 1 | 2 | 3;
  pantryStock: number;
  autoDistribute: boolean;
}

export interface MarketConditionDef {
  id: MarketConditionId;
  name: LocalizedText;
  description: LocalizedText;
  restockMultiplier: number;
  revenueMultiplier: number;
  emoji: string;
  tone: 'emerald' | 'amber' | 'coral' | 'brass';
}

export interface CafeGameShelfDef {
  gameId: string;
  title: LocalizedText;
  unlockCost: number;
  tableFee: number;
  appealBonus: number;
  duelSupported: boolean;
  duelStakeBase: number;
  minTier: 1 | 2 | 3 | 4;
  category: 'card' | 'board' | 'party' | '3d';
}

export interface CafeMenuItemDef {
  id: string;
  name: LocalizedText;
  category: CafeMenuCategory;
  unlockCost: number;
  sellPrice: number;
  restockCost: number;
  restockBatch: number;
  brewTimeSec: number;
  minTier: 1 | 2 | 3 | 4;
  emoji: string;
}

export interface CafeStaffRoleDef {
  role: CafeStaffRole;
  name: LocalizedText;
  description: LocalizedText;
  hireCost: number;
  upgradeCosts: readonly [number, number]; // lv1->2, lv2->3
  dailyWageByLevel: readonly [number, number, number];
  maxLevel: 3;
  emoji: string;
}

export interface SupporterCosmeticDef {
  id: SupporterCosmeticId;
  name: LocalizedText;
  description: LocalizedText;
  emoji: string;
}

export interface NpcArchetypeDef {
  id: string;
  name: string;
  roleLabel: LocalizedText;
  preferredGameIds: string[];
  preferredMenuIds: string[];
  shellColor: string;
  shirtColor: string;
  accentColor: string;
  tipBonus: number;
  patienceSec: number;
  duelChance: number;
  greeting: LocalizedText;
}

export interface DramaChoiceEffect {
  cashDelta?: number;
  reputationDelta?: number;
  npcId?: string;
  affinityDelta?: number;
  summary: LocalizedText;
}

export interface DramaChoiceDef {
  id: string;
  label: LocalizedText;
  hint: LocalizedText;
  effect: DramaChoiceEffect;
  requiresAssetId?: CafeAssetId;
}

export interface DramaEventDef {
  id: string;
  npcId: string;
  speaker: string;
  title: LocalizedText;
  dialogue: LocalizedText;
  emoji: string;
  minDay?: number;
  minTier?: 1 | 2 | 3 | 4;
  choices: DramaChoiceDef[];
}

export interface CafeStaffState {
  role: CafeStaffRole;
  name: string;
  level: 1 | 2 | 3;
}

export interface CafeBranchState {
  id: CafeDistrictId;
  tier: 1 | 2 | 3 | 4;
  staff: CafeStaffState[];
  menuStock: Record<string, number>;
  dayRevenue: number;
  dayOrdersServed: number;
  dayLostGuests: number;
  unlockedAtDay: number;
  hasManager: boolean;
  secondFloor: BranchSecondFloorState;
}

export interface OwnedAssetState {
  id: CafeAssetId;
  purchasedAtDay: number;
}

export interface ActiveGuest {
  id: string;
  tableId: number;
  npcId: string;
  name: string;
  shellColor: string;
  shirtColor: string;
  accentColor: string;
  menuId: string;
  gameId: string;
  status: 'waiting_order' | 'brewing' | 'ready' | 'playing' | 'leaving';
  patience: number; // 0..100
  maxPatienceSec: number;
  playTimeRemainingSec: number;
  totalBill: number;
  tipBonus: number;
  wantsDuel: boolean;
  duelOffered: boolean;
}

export interface BrewOrder {
  id: string;
  guestId: string;
  tableId: number;
  menuId: string;
  elapsedSec: number;
  durationSec: number;
  ready: boolean;
}

export interface DramaEventInstance {
  eventId: string;
  speaker: string;
  npcId: string;
  emoji: string;
  title: LocalizedText;
  dialogue: LocalizedText;
  choices: DramaChoiceDef[];
}

export interface DuelChallenge {
  id: string;
  npcId: string;
  challengerName: string;
  challengerColor: string;
  gameId: string;
  stakeCash: number;
  rewardCash: number;
  rewardRep: number;
  difficulty: 'easy' | 'medium' | 'hard';
  taunt: LocalizedText;
}

export interface CafeReview {
  id: string;
  author: string;
  stars: number; // 1..5
  text: string;
  day: number;
  source: 'npc' | 'friend';
  tip?: number;
}

export interface DailySummary {
  day: number;
  activeBranchName: LocalizedText;
  activeRevenue: number;
  branchPassiveIncome: number;
  secondFloorRentIncome: number;
  assetPassiveIncome: number;
  duelBonus: number;
  rentExpense: number;
  wageExpense: number;
  netProfit: number;
  ordersServed: number;
  lostGuests: number;
  ratingDelta: number;
  marketConditionId: MarketConditionId;
  newReviews: CafeReview[];
}

export interface SupporterEntitlement {
  isSupporter: boolean;
  donorName?: string;
  unlockedCosmetics: SupporterCosmeticId[];
  enabledCosmetics: SupporterCosmeticId[];
  lastSyncedAt?: string;
}

export interface CafeEmpireState {
  version: 1;
  cafeCode: string;
  cafeName: string;
  day: number;
  phase: CafePhase;
  shiftElapsedSec: number;
  shiftDurationSec: number;
  cash: number;
  reputation: number; // 1.0..5.0
  totalRevenue: number;
  duelsWon: number;
  duelsPlayed: number;
  dayDuelBonus: number;
  dayRatingDeltaAccum: number;
  activeCityId: CafeCityId;
  unlockedCityIds: CafeCityId[];
  activeBranchId: CafeDistrictId;
  branches: CafeBranchState[];
  assets: OwnedAssetState[];
  centralKitchen: CentralKitchenState;
  marketConditionId: MarketConditionId;
  unlockedGameIds: string[];
  unlockedMenuIds: string[];
  supporter: SupporterEntitlement;
  recentReviews: CafeReview[];
  dailySummary: DailySummary | null;
  pendingEvent: DramaEventInstance | null;
  pendingDuel: DuelChallenge | null;
  eventHistoryIds: string[];
  npcAffinity: Record<string, number>;
  activeGuests: ActiveGuest[];
  brewQueue: BrewOrder[];
  dirtyTableIds: number[];
  dayDramaTriggered: boolean;
  dayDuelTriggered: boolean;
  nextSpawnInSec: number;
  lastSavedAt: string;
}

export interface CafePublicSnapshot {
  cafeCode: string;
  cafeName: string;
  ownerNickname: string;
  day: number;
  tier: 1 | 2 | 3 | 4;
  activeBranchId: CafeDistrictId;
  branchCount: number;
  assetCount: number;
  unlockedGamesCount: number;
  netWorth: number;
  cash: number;
  rating: number;
  duelsWon: number;
  isSupporter: boolean;
  enabledCosmetics: SupporterCosmeticId[];
  updatedAt: number;
  reviews?: CafeReview[];
}

export const JURAGAN_SHIFT_DURATION_SEC = 120;
export const JURAGAN_FRIEND_TIP_AMOUNT = 15000;

export const CAFE_TIERS: readonly CafeTierDef[] = [
  {
    tier: 1,
    name: { id: 'Warkop Teras', en: 'Porch Warkop' },
    subtitle: { id: '2 meja kayu & papan domino sederhana', en: '2 wooden tables & starter domino board' },
    tableCount: 2,
    upgradeCost: 0,
    appealBonus: 0,
    baseTrafficSec: 9.5,
    dailyMaintenance: 0,
    maxStaffPerRole: 1,
  },
  {
    tier: 2,
    name: { id: 'Kedai Kopi & Domino', en: 'Domino Coffeehouse' },
    subtitle: { id: '4 meja hangat, dinding bata & rak board game', en: '4 cozy tables, brick walls & game shelf' },
    tableCount: 4,
    upgradeCost: 180000,
    appealBonus: 0.25,
    baseTrafficSec: 7.4,
    dailyMaintenance: 18000,
    maxStaffPerRole: 1,
  },
  {
    tier: 3,
    name: { id: 'Board Game Lounge', en: 'Board Game Lounge' },
    subtitle: { id: '6 meja felt emerald, lis brass & bar espresso', en: '6 emerald felt tables, brass rails & espresso bar' },
    tableCount: 6,
    upgradeCost: 520000,
    appealBonus: 0.5,
    baseTrafficSec: 5.8,
    dailyMaintenance: 45000,
    maxStaffPerRole: 2,
  },
  {
    tier: 4,
    name: { id: 'Grand Arena Café', en: 'Grand Arena Café' },
    subtitle: { id: '8 meja flagship, panggung turnamen & Wall of Fame', en: '8 flagship tables, tourney dais & Wall of Fame' },
    tableCount: 8,
    upgradeCost: 1350000,
    appealBonus: 0.85,
    baseTrafficSec: 4.5,
    dailyMaintenance: 95000,
    maxStaffPerRole: 2,
  },
] as const;

export const CITY_REGIONS: readonly CafeCityDef[] = [
  {
    id: 'nusantara',
    name: { id: 'Kota Nusantara', en: 'Nusantara City' },
    subtitle: { id: 'Kota awal hangat dengan kampus, alun-alun & distrik bisnis', en: 'Warm starter city with campus, town square & business hub' },
    unlockCost: 0,
    requiredBranches: 0,
    starterDistrictId: 'kampus',
    kosRentMultiplier: 1.0,
    cafeRevenueMultiplier: 1.0,
    bonusTag: { id: 'Kota Awal', en: 'Starter City' },
    emoji: '🏙️',
    theme: {
      skyTop: '#161114',
      skyBottom: '#2A1D18',
      ground: '#2E3A2D',
      road: '#3B3431',
      accent: '#E2B45A',
      water: '#1F4B52',
    },
  },
  {
    id: 'jogja',
    name: { id: 'Kota Pelajar (Jogja)', en: 'Student City (Jogja)' },
    subtitle: { id: 'Surga kos mahasiswa & angkringan klasik (+25% sewa Lantai 2)', en: 'Student dorm haven & heritage cafés (+25% 2nd floor rent)' },
    unlockCost: 1450000,
    requiredBranches: 2,
    starterDistrictId: 'pogung',
    kosRentMultiplier: 1.25,
    cafeRevenueMultiplier: 1.15,
    bonusTag: { id: 'Sewa Kos +25%', en: 'Dorm Rent +25%' },
    emoji: '🏛️',
    theme: {
      skyTop: '#1A1312',
      skyBottom: '#352219',
      ground: '#36442C',
      road: '#463A32',
      accent: '#D98E4B',
      water: '#244A47',
    },
  },
  {
    id: 'bali',
    name: { id: 'Kota Dewata (Bali)', en: 'Island City (Bali)' },
    subtitle: { id: 'Kafe pantai & wisatawan global (+35% omzet & tip kafe)', en: 'Coastal cafés & global travelers (+35% café revenue & tips)' },
    unlockCost: 3400000,
    requiredBranches: 4,
    starterDistrictId: 'canggu',
    kosRentMultiplier: 1.2,
    cafeRevenueMultiplier: 1.35,
    bonusTag: { id: 'Omzet Kafe +35%', en: 'Café Rev +35%' },
    emoji: '🌴',
    theme: {
      skyTop: '#1C1524',
      skyBottom: '#4A2B26',
      ground: '#314D34',
      road: '#4B4036',
      accent: '#3CB8B0',
      water: '#1E5F74',
    },
  },
] as const;

export const CITY_DISTRICTS: readonly CafeDistrictDef[] = [
  // ── Kota Nusantara ──
  {
    id: 'kampus',
    cityId: 'nusantara',
    lotSlot: 0,
    name: { id: 'Teras Kampus', en: 'Campus Terrace' },
    tagline: { id: 'Ramai mahasiswa, anak skripsi & jagoan gaple malam', en: 'Bustling students, late-night thesis squads & gaple pros' },
    unlockCost: 0,
    requiredBranchesOrTier: 1,
    dailyRent: 25000,
    revenueMultiplier: 1.0,
    tipMultiplier: 1.0,
    passiveBaseProfit: 35000,
    crowdTag: { id: 'Mahasiswa', en: 'Students' },
    mapPos: { x: 22, y: 60 },
    backdropAccent: '#3CB8B0',
  },
  {
    id: 'alun-alun',
    cityId: 'nusantara',
    lotSlot: 1,
    name: { id: 'Alun-Alun Kota', en: 'City Town Square' },
    tagline: { id: 'Tongkrongan keluarga, pensiunan catur & karambol', en: 'Family hangout, chess masters & carrom fans' },
    unlockCost: 420000,
    requiredBranchesOrTier: 2,
    dailyRent: 55000,
    revenueMultiplier: 1.25,
    tipMultiplier: 1.35,
    passiveBaseProfit: 78000,
    crowdTag: { id: 'Keluarga & Komunitas', en: 'Families & Clubs' },
    mapPos: { x: 48, y: 42 },
    backdropAccent: '#E2B45A',
  },
  {
    id: 'scbd',
    cityId: 'nusantara',
    lotSlot: 2,
    name: { id: 'Distrik Perkantoran', en: 'Business District' },
    tagline: { id: 'Pekerja lepas & eksekutif penyuka espresso dan strategi', en: 'Executives & remote workers craving espresso and strategy' },
    unlockCost: 1150000,
    requiredBranchesOrTier: 3,
    dailyRent: 115000,
    revenueMultiplier: 1.75,
    tipMultiplier: 1.5,
    passiveBaseProfit: 165000,
    crowdTag: { id: 'Eksekutif', en: 'Professionals' },
    mapPos: { x: 70, y: 28 },
    backdropAccent: '#94A3B8',
  },
  {
    id: 'pantai',
    cityId: 'nusantara',
    lotSlot: 3,
    name: { id: 'Tepi Pantai Wisata', en: 'Sunset Beachfront' },
    tagline: { id: 'Wisatawan & turnamen malam minggu beromzet tertinggi', en: 'Tourists & weekend tournaments with peak revenue' },
    unlockCost: 2400000,
    requiredBranchesOrTier: 3,
    dailyRent: 185000,
    revenueMultiplier: 2.25,
    tipMultiplier: 1.85,
    passiveBaseProfit: 310000,
    crowdTag: { id: 'Wisatawan', en: 'Tourists' },
    mapPos: { x: 80, y: 70 },
    backdropAccent: '#E5534B',
  },
  // ── Kota Pelajar (Jogja) ──
  {
    id: 'pogung',
    cityId: 'jogja',
    lotSlot: 0,
    name: { id: 'Kampung Kos Pogung', en: 'Pogung Dorm Alley' },
    tagline: { id: 'Ratusan kos mahasiswa haus kopi & turnamen gaple', en: 'Hundreds of dorms hungry for coffee & gaple nights' },
    unlockCost: 0,
    requiredBranchesOrTier: 1,
    dailyRent: 45000,
    revenueMultiplier: 1.35,
    tipMultiplier: 1.25,
    passiveBaseProfit: 95000,
    crowdTag: { id: 'Anak Kos', en: 'Dorm Students' },
    mapPos: { x: 24, y: 58 },
    backdropAccent: '#D98E4B',
  },
  {
    id: 'malioboro',
    cityId: 'jogja',
    lotSlot: 1,
    name: { id: 'Lorong Malioboro', en: 'Malioboro Lane' },
    tagline: { id: 'Kawasan wisata malam penuh pejalan kaki & kuliner', en: 'Vibrant night walk crowded with travelers & snacks' },
    unlockCost: 850000,
    requiredBranchesOrTier: 2,
    dailyRent: 88000,
    revenueMultiplier: 1.65,
    tipMultiplier: 1.55,
    passiveBaseProfit: 175000,
    crowdTag: { id: 'Wisatawan Malam', en: 'Night Visitors' },
    mapPos: { x: 52, y: 40 },
    backdropAccent: '#E2B45A',
  },
  {
    id: 'tugu',
    cityId: 'jogja',
    lotSlot: 2,
    name: { id: 'Simpang Tugu Jogja', en: 'Tugu Landmark Plaza' },
    tagline: { id: 'Ikon kota yang tak pernah tidur — ramai sampai subuh', en: 'Iconic crossroads bustling until dawn' },
    unlockCost: 1650000,
    requiredBranchesOrTier: 3,
    dailyRent: 135000,
    revenueMultiplier: 2.05,
    tipMultiplier: 1.75,
    passiveBaseProfit: 265000,
    crowdTag: { id: 'Komunitas Kota', en: 'City Clubs' },
    mapPos: { x: 70, y: 30 },
    backdropAccent: '#E5534B',
  },
  {
    id: 'kaliurang',
    cityId: 'jogja',
    lotSlot: 3,
    name: { id: 'Bukit Kaliurang', en: 'Kaliurang Highlands' },
    tagline: { id: 'Kafe sejuk berkabut cocok untuk board game marathon', en: 'Misty cool retreat ideal for board game marathons' },
    unlockCost: 2650000,
    requiredBranchesOrTier: 3,
    dailyRent: 165000,
    revenueMultiplier: 2.35,
    tipMultiplier: 1.9,
    passiveBaseProfit: 345000,
    crowdTag: { id: 'Staycation', en: 'Retreat Guests' },
    mapPos: { x: 78, y: 66 },
    backdropAccent: '#1EA876',
  },
  // ── Kota Dewata (Bali) ──
  {
    id: 'canggu',
    cityId: 'bali',
    lotSlot: 0,
    name: { id: 'Batu Bolong Canggu', en: 'Canggu Digital Hub' },
    tagline: { id: 'Nomad digital, kopi specialty & board game sore', en: 'Digital nomads, specialty coffee & sunset board games' },
    unlockCost: 0,
    requiredBranchesOrTier: 1,
    dailyRent: 120000,
    revenueMultiplier: 2.15,
    tipMultiplier: 1.85,
    passiveBaseProfit: 290000,
    crowdTag: { id: 'Digital Nomad', en: 'Digital Nomads' },
    mapPos: { x: 24, y: 58 },
    backdropAccent: '#3CB8B0',
  },
  {
    id: 'ubud',
    cityId: 'bali',
    lotSlot: 1,
    name: { id: 'Teras Sawah Ubud', en: 'Ubud Rice Terrace' },
    tagline: { id: 'Kafe kayu tenang di tengah sawah hijau berundak', en: 'Serene timber café overlooking emerald rice terraces' },
    unlockCost: 1950000,
    requiredBranchesOrTier: 2,
    dailyRent: 165000,
    revenueMultiplier: 2.55,
    tipMultiplier: 2.1,
    passiveBaseProfit: 410000,
    crowdTag: { id: 'Art & Retreat', en: 'Art & Retreat' },
    mapPos: { x: 52, y: 36 },
    backdropAccent: '#1EA876',
  },
  {
    id: 'kuta',
    cityId: 'bali',
    lotSlot: 2,
    name: { id: 'Sunset Strip Kuta', en: 'Kuta Sunset Strip' },
    tagline: { id: 'Keramaian pantai penuh turis & pesta Werewolf malam', en: 'Bustling beach strip packed with late-night party squads' },
    unlockCost: 2950000,
    requiredBranchesOrTier: 3,
    dailyRent: 220000,
    revenueMultiplier: 2.9,
    tipMultiplier: 2.25,
    passiveBaseProfit: 520000,
    crowdTag: { id: 'Pesta Turis', en: 'Beach Crowd' },
    mapPos: { x: 72, y: 66 },
    backdropAccent: '#E5534B',
  },
  {
    id: 'sanur',
    cityId: 'bali',
    lotSlot: 3,
    name: { id: 'Boardwalk Sanur', en: 'Sanur Boardwalk' },
    tagline: { id: 'Flagship tepi laut dengan turnamen internasional', en: 'Oceanfront flagship hosting international tournaments' },
    unlockCost: 4200000,
    requiredBranchesOrTier: 3,
    dailyRent: 275000,
    revenueMultiplier: 3.3,
    tipMultiplier: 2.5,
    passiveBaseProfit: 680000,
    crowdTag: { id: 'VIP Global', en: 'Global VIP' },
    mapPos: { x: 80, y: 32 },
    backdropAccent: '#E2B45A',
  },
] as const;

export const CITY_ASSETS: readonly CityAssetDef[] = [
  {
    id: 'motor-kurir',
    name: { id: 'Motor Kurir Kopi', en: 'Coffee Delivery Bike' },
    description: { id: 'Antar es kopi & gorengan ke kos sekitar tiap hari.', en: 'Delivers iced coffee & snacks to nearby dorms daily.' },
    cost: 160000,
    dailyIncome: 18000,
    dailyRatingBonus: 0,
    perkTag: { id: '+Rp18rb/hari', en: '+Rp18k/day' },
    emoji: '🛵',
  },
  {
    id: 'genset-senyap',
    name: { id: 'Genset Senyap Pro', en: 'Silent Pro Generator' },
    description: { id: 'Kebal drama mati lampu hujan deras + sewa darurat.', en: 'Immune to blackout drama + small emergency rental.' },
    cost: 230000,
    dailyIncome: 12000,
    dailyRatingBonus: 0.01,
    perkTag: { id: 'Kebal Mati Lampu', en: 'No Blackout' },
    emoji: '⚡',
  },
  {
    id: 'mesin-roastery',
    name: { id: 'Mesin Roastery Sendiri', en: 'In-House Roastery' },
    description: { id: 'Diskon 25% biaya kulakan stok menu + jual biji kopi.', en: '25% cheaper menu restock + wholesale bean sales.' },
    cost: 480000,
    dailyIncome: 35000,
    dailyRatingBonus: 0.02,
    perkTag: { id: 'Restock -25%', en: 'Restock -25%' },
    emoji: '🫘',
  },
  {
    id: 'booth-cfd',
    name: { id: 'Booth Board Game CFD', en: 'Weekend Pop-Up Booth' },
    description: { id: 'Lapak minggu pagi bikin nama kafe makin viral.', en: 'Sunday pop-up booth boosts passive cash & rating.' },
    cost: 650000,
    dailyIncome: 55000,
    dailyRatingBonus: 0.05,
    perkTag: { id: '+Rating/hari', en: '+Rating/day' },
    emoji: '🎪',
  },
  {
    id: 'mobil-box',
    name: { id: 'Mobil Box Logistik', en: 'Logistics Supply Van' },
    description: { id: 'Kirim bahan dari Central Kitchen ke seluruh kota (-20% kulak pantry).', en: 'Supplies Central Kitchen stock city-wide (-20% pantry bulk cost).' },
    cost: 780000,
    dailyIncome: 65000,
    dailyRatingBonus: 0.01,
    perkTag: { id: 'Pantry -20%', en: 'Pantry -20%' },
    emoji: '🚚',
  },
  {
    id: 'ruko-gudang',
    name: { id: 'Ruko Gudang Board Game', en: 'Board Game Warehouse' },
    description: { id: 'Diskon 20% beli koleksi rak 18 game + sewa box.', en: '20% off shelf game unlocks + party box rentals.' },
    cost: 1350000,
    dailyIncome: 110000,
    dailyRatingBonus: 0.02,
    perkTag: { id: 'Rak Game -20%', en: 'Games -20%' },
    emoji: '🏬',
  },
  {
    id: 'kontrakan-3pintu',
    name: { id: 'Kontrakan 3 Pintu', en: '3-Door Townhouse' },
    description: { id: 'Properti sewa lokal dekat kampus yang cair tiap malam.', en: 'Local rental rowhouse generating steady nightly rent.' },
    cost: 1650000,
    dailyIncome: 155000,
    dailyRatingBonus: 0,
    perkTag: { id: 'Properti Sewa', en: 'Rental Property' },
    emoji: '🏘️',
  },
  {
    id: 'saham-kopi',
    name: { id: 'Saham Koperasi Kopi', en: 'Coffee Co-op Shares' },
    description: { id: 'Dividen harian mantap dari rantai pasok biji kopi.', en: 'Strong daily dividend from regional coffee supply.' },
    cost: 2100000,
    dailyIncome: 190000,
    dailyRatingBonus: 0,
    perkTag: { id: 'Dividen Tinggi', en: 'High Dividend' },
    emoji: '📈',
  },
  {
    id: 'ruko-sewa',
    name: { id: 'Ruko Sewa Tetangga', en: 'Commercial Shophouse' },
    description: { id: 'Disewakan ke toko roti & laundry samping cabang utama.', en: 'Leased to bakery & laundry tenants beside your main shop.' },
    cost: 3100000,
    dailyIncome: 285000,
    dailyRatingBonus: 0.03,
    perkTag: { id: 'Sewa Komersial', en: 'Commercial Lease' },
    emoji: '🏢',
  },
  {
    id: 'villa-boardgame',
    name: { id: 'Villa Board Game Retreat', en: 'Board Game Retreat Villa' },
    description: { id: 'Villa liburan komunitas board game dengan sewa premium.', en: 'Premium retreat villa booked by board game clubs.' },
    cost: 5400000,
    dailyIncome: 520000,
    dailyRatingBonus: 0.05,
    perkTag: { id: 'Aset Sultan', en: 'Flagship Asset' },
    emoji: '🏡',
  },
] as const;

export const SECOND_FLOOR_UNLOCK_COST = 260000;
export const SECOND_FLOOR_MAINTAIN_COST = 8000;

export const SECOND_FLOOR_ROOM_DEFS: readonly SecondFloorRoomDef[] = [
  {
    type: 'kos-mahasiswa',
    name: { id: 'Kos Mahasiswa', en: 'Student Dorm Room' },
    description: { id: 'Kamar kasur + meja belajar nyaman, sewa harian stabil.', en: 'Cozy bed & study desk with steady nightly rent.' },
    buildCost: 110000,
    dailyRent: 34000,
    ratingBonus: 0.01,
    snackSynergy: 6000,
    emoji: '🛏️',
  },
  {
    type: 'kos-ac',
    name: { id: 'Kos AC + WiFi', en: 'AC + Fiber Dorm' },
    description: { id: 'Kamar dingin favorit pekerja remote & anak magang.', en: 'Air-conditioned room loved by remote workers.' },
    buildCost: 230000,
    dailyRent: 68000,
    ratingBonus: 0.02,
    snackSynergy: 12000,
    emoji: '❄️',
  },
  {
    type: 'vip-boardgame',
    name: { id: 'VIP Board Game Suite', en: 'VIP Board Game Suite' },
    description: { id: 'Ruang privat meja kayu besar untuk skuad Werewolf/Catan.', en: 'Private timber room for squad board game nights.' },
    buildCost: 390000,
    dailyRent: 112000,
    ratingBonus: 0.04,
    snackSynergy: 24000,
    emoji: '👑',
  },
  {
    type: 'gaming-booth',
    name: { id: 'Private Gaming Booth', en: 'Private Gaming Booth' },
    description: { id: 'Bilik akustik RGB hangat favorit streamer & mabar tim.', en: 'Acoustic warm-lit booth for streamers & squad matches.' },
    buildCost: 540000,
    dailyRent: 158000,
    ratingBonus: 0.05,
    snackSynergy: 32000,
    emoji: '🎮',
  },
] as const;

export const TENANT_NAMES: readonly { name: string; role: string }[] = [
  { name: 'Mas Galih', role: 'Anak IT' },
  { name: 'Mbak Nadia', role: 'Desainer DKV' },
  { name: 'Bang Rio', role: 'Streamer' },
  { name: 'Kak Dika', role: 'Akuntansi' },
  { name: 'Teh Rara', role: 'Arsitek' },
  { name: 'Mas Bagas', role: 'Editor Video' },
  { name: 'Mbak Sinta', role: 'Mahasiswa S2' },
  { name: 'Bang Arif', role: 'Barista Freelance' },
  { name: 'Kak Vira', role: 'Copywriter' },
  { name: 'Mas Yoga', role: 'Game Dev' },
  { name: 'Teh Lala', role: 'Content Creator' },
  { name: 'Bang Fikri', role: 'Sound Engineer' },
  { name: 'Mbak Dewi', role: 'Apoteker' },
  { name: 'Mas Kevin', role: 'Trader Santai' },
  { name: 'Kak Aurel', role: 'Ilustrator' },
  { name: 'Bang Danu', role: 'Fotografer' },
] as const;

export const CENTRAL_KITCHEN_PACK_UNITS = 20;
export const CENTRAL_KITCHEN_PACK_COST = 42000;

export const CENTRAL_KITCHEN_LEVELS: readonly CentralKitchenLevelDef[] = [
  { level: 0, name: { id: 'Belum Dibangun', en: 'Not Built' }, upgradeCost: 0, capacity: 0, dailyUpkeep: 0 },
  { level: 1, name: { id: 'Gudang Dapur Kecil', en: 'Small Pantry Hub' }, upgradeCost: 220000, capacity: 50, dailyUpkeep: 14000 },
  { level: 2, name: { id: 'Central Kitchen Kota', en: 'City Central Kitchen' }, upgradeCost: 480000, capacity: 120, dailyUpkeep: 28000 },
  { level: 3, name: { id: 'Hub Logistik Regional', en: 'Regional Logistics Hub' }, upgradeCost: 980000, capacity: 250, dailyUpkeep: 52000 },
] as const;

export const BRANCH_MANAGER_HIRE_COST = 190000;
export const BRANCH_MANAGER_DAILY_WAGE = 35000;
export const BRANCH_MANAGER_PASSIVE_MULT = 1.65;

export const MARKET_CONDITIONS: readonly MarketConditionDef[] = [
  {
    id: 'normal',
    name: { id: 'Pasar Stabil', en: 'Steady Market' },
    description: { id: 'Harga bahan & keramaian kota berjalan normal hari ini.', en: 'Supply prices and city traffic are balanced today.' },
    restockMultiplier: 1.0,
    revenueMultiplier: 1.0,
    emoji: '⚖️',
    tone: 'brass',
  },
  {
    id: 'beans_sale',
    name: { id: 'Panen Raya Kopi', en: 'Coffee Harvest Sale' },
    description: { id: 'Restock & kulakan pantry diskon 30% hari ini!', en: 'Menu restock & pantry packs are 30% off today!' },
    restockMultiplier: 0.7,
    revenueMultiplier: 1.05,
    emoji: '📉',
    tone: 'emerald',
  },
  {
    id: 'noodle_surge',
    name: { id: 'Ongkos Bahan Naik', en: 'Supply Price Surge' },
    description: { id: 'Harga bahan naik 25% — pakai stok Central Kitchen!', en: 'Supply prices up 25% — rely on Central Kitchen stock!' },
    restockMultiplier: 1.25,
    revenueMultiplier: 1.1,
    emoji: '📈',
    tone: 'coral',
  },
  {
    id: 'bulk_promo',
    name: { id: 'Promo Grosir Pasar', en: 'Wholesale Promo' },
    description: { id: 'Bursa bahan grosir turun 20%, cocok nyetok penuh.', en: 'Wholesale market drops 20% — great day to stock up.' },
    restockMultiplier: 0.8,
    revenueMultiplier: 1.0,
    emoji: '🏷️',
    tone: 'emerald',
  },
  {
    id: 'festival_rush',
    name: { id: 'Festival Board Game Kota', en: 'City Board Game Fest' },
    description: { id: 'Kota super ramai! Omzet & tip kafe +25% seharian!', en: 'Packed city! Café revenue & tips +25% all day!' },
    restockMultiplier: 1.05,
    revenueMultiplier: 1.25,
    emoji: '🎉',
    tone: 'amber',
  },
] as const;

export const CAFE_GAME_SHELF: readonly CafeGameShelfDef[] = [
  { gameId: 'domino-gaple', title: { id: 'Domino Gaple', en: 'Domino Gaple' }, unlockCost: 0, tableFee: 8000, appealBonus: 0.08, duelSupported: true, duelStakeBase: 25000, minTier: 1, category: 'board' },
  { gameId: 'warmup-blitz', title: { id: 'Reflex Blitz', en: 'Reflex Blitz' }, unlockCost: 0, tableFee: 6000, appealBonus: 0.05, duelSupported: false, duelStakeBase: 0, minTier: 1, category: 'party' },
  { gameId: 'congklak', title: { id: 'Congklak', en: 'Congklak' }, unlockCost: 45000, tableFee: 10000, appealBonus: 0.08, duelSupported: true, duelStakeBase: 30000, minTier: 1, category: 'board' },
  { gameId: 'color-clash', title: { id: 'Color Clash', en: 'Color Clash' }, unlockCost: 55000, tableFee: 11000, appealBonus: 0.09, duelSupported: true, duelStakeBase: 32000, minTier: 1, category: 'card' },
  { gameId: 'ludo-classic', title: { id: 'Ludo Klasik', en: 'Ludo Classic' }, unlockCost: 65000, tableFee: 12000, appealBonus: 0.09, duelSupported: true, duelStakeBase: 35000, minTier: 1, category: 'board' },
  { gameId: 'connect-four', title: { id: 'Connect 4 & Gomoku', en: 'Connect 4 & Gomoku' }, unlockCost: 75000, tableFee: 13000, appealBonus: 0.1, duelSupported: true, duelStakeBase: 38000, minTier: 1, category: 'board' },
  { gameId: 'sambung-kata', title: { id: 'Sambung Kata', en: 'Word Chain Blitz' }, unlockCost: 85000, tableFee: 14000, appealBonus: 0.09, duelSupported: false, duelStakeBase: 0, minTier: 2, category: 'party' },
  { gameId: 'capsa-banting', title: { id: 'Capsa Banting', en: 'Capsa Banting' }, unlockCost: 110000, tableFee: 16000, appealBonus: 0.12, duelSupported: true, duelStakeBase: 48000, minTier: 2, category: 'card' },
  { gameId: 'chess-classic', title: { id: 'Catur Klasik', en: 'Chess Classic' }, unlockCost: 125000, tableFee: 18000, appealBonus: 0.14, duelSupported: true, duelStakeBase: 55000, minTier: 2, category: 'board' },
  { gameId: 'draw-guess', title: { id: 'Tebak Gambar', en: 'Draw & Guess' }, unlockCost: 130000, tableFee: 17000, appealBonus: 0.11, duelSupported: false, duelStakeBase: 0, minTier: 2, category: 'party' },
  { gameId: 'karambol-3d', title: { id: 'Karambol 3D', en: 'Carrom 3D' }, unlockCost: 145000, tableFee: 20000, appealBonus: 0.15, duelSupported: true, duelStakeBase: 60000, minTier: 2, category: '3d' },
  { gameId: 'trivia-arena', title: { id: 'Trivia Arena', en: 'Trivia Arena' }, unlockCost: 155000, tableFee: 19000, appealBonus: 0.12, duelSupported: false, duelStakeBase: 0, minTier: 2, category: 'party' },
  { gameId: 'undercover', title: { id: 'Undercover', en: 'Undercover' }, unlockCost: 190000, tableFee: 24000, appealBonus: 0.14, duelSupported: false, duelStakeBase: 0, minTier: 3, category: 'party' },
  { gameId: 'codenames', title: { id: 'Codenames Spygrid', en: 'Codenames Spygrid' }, unlockCost: 220000, tableFee: 26000, appealBonus: 0.15, duelSupported: false, duelStakeBase: 0, minTier: 3, category: 'party' },
  { gameId: 'werewolf-mini', title: { id: 'Werewolf Mini', en: 'Werewolf Mini' }, unlockCost: 240000, tableFee: 28000, appealBonus: 0.16, duelSupported: false, duelStakeBase: 0, minTier: 3, category: 'party' },
  { gameId: 'air-hockey-3d', title: { id: '3D Air Hockey', en: '3D Air Hockey' }, unlockCost: 310000, tableFee: 32000, appealBonus: 0.18, duelSupported: false, duelStakeBase: 0, minTier: 3, category: '3d' },
  { gameId: 'mini-golf-3d', title: { id: '3D Mini Golf', en: '3D Mini Golf' }, unlockCost: 380000, tableFee: 36000, appealBonus: 0.2, duelSupported: false, duelStakeBase: 0, minTier: 4, category: '3d' },
  { gameId: 'knockout-arena-3d', title: { id: '3D Knockout Arena', en: '3D Knockout Arena' }, unlockCost: 460000, tableFee: 42000, appealBonus: 0.24, duelSupported: false, duelStakeBase: 0, minTier: 4, category: '3d' },
] as const;

export const CAFE_MENU_ITEMS: readonly CafeMenuItemDef[] = [
  { id: 'kopi-tubruk', name: { id: 'Kopi Tubruk', en: 'Classic Tubruk' }, category: 'drink', unlockCost: 0, sellPrice: 12000, restockCost: 24000, restockBatch: 8, brewTimeSec: 2.2, minTier: 1, emoji: '☕' },
  { id: 'es-teh', name: { id: 'Es Teh Manis', en: 'Sweet Iced Tea' }, category: 'drink', unlockCost: 0, sellPrice: 8000, restockCost: 16000, restockBatch: 10, brewTimeSec: 1.6, minTier: 1, emoji: '🧋' },
  { id: 'indomie-telor', name: { id: 'Indomie Telor', en: 'Indomie & Egg' }, category: 'food', unlockCost: 0, sellPrice: 18000, restockCost: 32000, restockBatch: 6, brewTimeSec: 3.4, minTier: 1, emoji: '🍜' },
  { id: 'gorengan', name: { id: 'Gorengan Hangat', en: 'Crispy Fritters' }, category: 'food', unlockCost: 45000, sellPrice: 15000, restockCost: 26000, restockBatch: 8, brewTimeSec: 2.4, minTier: 1, emoji: '🥟' },
  { id: 'espresso-brass', name: { id: 'Espresso Brass', en: 'Brass Espresso' }, category: 'drink', unlockCost: 95000, sellPrice: 26000, restockCost: 44000, restockBatch: 8, brewTimeSec: 2.6, minTier: 2, emoji: '🥃' },
  { id: 'matcha-latte', name: { id: 'Matcha Latte', en: 'Matcha Latte' }, category: 'drink', unlockCost: 135000, sellPrice: 32000, restockCost: 52000, restockBatch: 8, brewTimeSec: 2.8, minTier: 2, emoji: '🍵' },
  { id: 'croffle-caramel', name: { id: 'Croffle Karamel', en: 'Caramel Croffle' }, category: 'food', unlockCost: 175000, sellPrice: 35000, restockCost: 58000, restockBatch: 6, brewTimeSec: 3.5, minTier: 3, emoji: '🧇' },
  { id: 'sharing-platter', name: { id: 'Sharing Platter', en: 'Party Platter' }, category: 'food', unlockCost: 260000, sellPrice: 58000, restockCost: 96000, restockBatch: 6, brewTimeSec: 4.0, minTier: 3, emoji: '🍟' },
] as const;

export const CAFE_STAFF_ROLES: readonly CafeStaffRoleDef[] = [
  {
    role: 'barista',
    name: { id: 'Barista', en: 'Barista' },
    description: { id: 'Otomatis meracik pesanan kopi & dapur lebih cepat.', en: 'Automatically brews incoming drink & food orders faster.' },
    hireCost: 95000,
    upgradeCosts: [140000, 290000],
    dailyWageByLevel: [24000, 38000, 56000],
    maxLevel: 3,
    emoji: '👨‍🍳',
  },
  {
    role: 'pelayan',
    name: { id: 'Pelayan', en: 'Server' },
    description: { id: 'Antar pesanan siap & bereskan meja kotor otomatis.', en: 'Delivers ready orders & cleans dirty tables automatically.' },
    hireCost: 85000,
    upgradeCosts: [125000, 260000],
    dailyWageByLevel: [20000, 32000, 48000],
    maxLevel: 3,
    emoji: '🧑‍💼',
  },
  {
    role: 'jagoan',
    name: { id: 'Jagoan Meja', en: 'Table Pro' },
    description: { id: 'Wakili duel tamu VIP (Menang 55% / 72% / 88%).', en: 'Fights VIP duels for you (Win rate 55% / 72% / 88%).' },
    hireCost: 135000,
    upgradeCosts: [200000, 410000],
    dailyWageByLevel: [30000, 48000, 72000],
    maxLevel: 3,
    emoji: '🏆',
  },
] as const;

export const SUPPORTER_COSMETICS: readonly SupporterCosmeticDef[] = [
  {
    id: 'kucing-oren',
    name: { id: 'Kucing Oren Kafe (Si Oyeng)', en: 'Cafe Orange Cat (Oyeng)' },
    description: { id: 'Kucing gemoy tidur & jalan santai di sudut diorama 2.5D & 3D.', en: 'Sleepy orange tabby lounging inside your 2.5D & 3D café diorama.' },
    emoji: '🐈',
  },
  {
    id: 'espresso-emas',
    name: { id: 'Mesin Espresso Emas', en: 'Golden Espresso Machine' },
    description: { id: 'Skin mesin kopi kuningan-emas berkilau di meja bar.', en: 'Gleaming solid-brass & gold espresso machine on your bar.' },
    emoji: '✨',
  },
  {
    id: 'gelar-supporter',
    name: { id: 'Gelar "Juragan Supporter"', en: '"Patron Supporter" Title' },
    description: { id: 'Lencana khusus di profil, kartu kafe & leaderboard.', en: 'Special badge displayed on your café card & leaderboard.' },
    emoji: '🏅',
  },
  {
    id: 'wall-of-fame',
    name: { id: 'Wall of Fame Kafe', en: 'Café Wall of Fame' },
    description: { id: 'Bingkai nama donatur Saweria terpajang elegan di dinding kafe.', en: 'Framed Saweria supporter plaque mounted on your café wall.' },
    emoji: '🖼️',
  },
] as const;

export const NPC_ARCHETYPES: readonly NpcArchetypeDef[] = [
  { id: 'pak-rt', name: 'Pak RT Slamet', roleLabel: { id: 'Sesepuh Gaple', en: 'Gaple Elder' }, preferredGameIds: ['domino-gaple', 'chess-classic'], preferredMenuIds: ['kopi-tubruk', 'gorengan'], shellColor: '#C87D4B', shirtColor: '#1E6F5C', accentColor: '#E2B45A', tipBonus: 8000, patienceSec: 36, duelChance: 0.45, greeting: { id: 'Gas gaple dulu sebelum ronda!', en: 'One gaple match before patrol!' } },
  { id: 'anak-skripsi', name: 'Rina Skripsi', roleLabel: { id: 'Pejuang Bab 4', en: 'Thesis Camper' }, preferredGameIds: ['connect-four', 'warmup-blitz', 'sambung-kata'], preferredMenuIds: ['es-teh', 'matcha-latte'], shellColor: '#E8C39E', shirtColor: '#3CB8B0', accentColor: '#F7EFE4', tipBonus: 3000, patienceSec: 42, duelChance: 0.2, greeting: { id: 'WiFi kenceng kan? Numpang revisi bentar ya.', en: 'Good WiFi right? Quick thesis edits!' } },
  { id: 'bang-jago', name: 'Bang Jago Dedi', roleLabel: { id: 'Jagoan Karambol', en: 'Carrom Hustler' }, preferredGameIds: ['karambol-3d', 'capsa-banting', 'domino-gaple'], preferredMenuIds: ['indomie-telor', 'kopi-tubruk'], shellColor: '#D9A077', shirtColor: '#B83B35', accentColor: '#E2B45A', tipBonus: 12000, patienceSec: 30, duelChance: 0.55, greeting: { id: 'Ada yang berani lawan raja karambol?', en: 'Anyone dare face the carrom king?' } },
  { id: 'food-vlogger', name: 'Cici Foodie', roleLabel: { id: 'Reviewer Hits', en: 'Food Vlogger' }, preferredGameIds: ['draw-guess', 'color-clash', 'trivia-arena'], preferredMenuIds: ['matcha-latte', 'croffle-caramel', 'sharing-platter'], shellColor: '#F0CEB5', shirtColor: '#D97B93', accentColor: '#F3D999', tipBonus: 15000, patienceSec: 26, duelChance: 0.15, greeting: { id: 'Aku review jujur ya, lighting-nya cakep nih!', en: 'Honest review incoming, love the lighting!' } },
  { id: 'mas-dimas', name: 'Mas Dimas', roleLabel: { id: 'Grandmaster Kos', en: 'Dorm Chess Pro' }, preferredGameIds: ['chess-classic', 'connect-four'], preferredMenuIds: ['espresso-brass', 'kopi-tubruk'], shellColor: '#C99870', shirtColor: '#374151', accentColor: '#E2B45A', tipBonus: 10000, patienceSec: 35, duelChance: 0.5, greeting: { id: 'Blitz 3 menit, berani?', en: '3-minute blitz, up for it?' } },
  { id: 'mbak-sari', name: 'Mbak Sari', roleLabel: { id: 'Ratu Congklak', en: 'Congklak Queen' }, preferredGameIds: ['congklak', 'ludo-classic', 'color-clash'], preferredMenuIds: ['es-teh', 'gorengan', 'croffle-caramel'], shellColor: '#E6BFA0', shirtColor: '#7C5A8C', accentColor: '#F7EFE4', tipBonus: 9000, patienceSec: 38, duelChance: 0.4, greeting: { id: 'Cari yang bisa ngitung lubang cepat nih.', en: 'Looking for someone who can count fast.' } },
  { id: 'bocil-dadu', name: 'Dito Bocil', roleLabel: { id: 'Collector Ludo', en: 'Ludo Chaos Kid' }, preferredGameIds: ['ludo-classic', 'warmup-blitz', 'air-hockey-3d'], preferredMenuIds: ['es-teh', 'indomie-telor'], shellColor: '#ECC5A6', shirtColor: '#E59A34', accentColor: '#3CB8B0', tipBonus: 4000, patienceSec: 28, duelChance: 0.25, greeting: { id: 'Kak! Jangan sampai dadunya jatuh ya!', en: 'Hey! Watch out for my flying dice!' } },
  { id: 'mas-kripto', name: 'Kevin Web3', roleLabel: { id: 'Investor Santai', en: 'Chill Investor' }, preferredGameIds: ['capsa-banting', 'codenames', 'werewolf-mini'], preferredMenuIds: ['espresso-brass', 'sharing-platter'], shellColor: '#DEB492', shirtColor: '#1E3A5F', accentColor: '#E2B45A', tipBonus: 18000, patienceSec: 30, duelChance: 0.35, greeting: { id: 'Bulish nih, sekalian main capsa yuk.', en: 'Feeling bullish, time for some capsa.' } },
  { id: 'ibu-warung', name: 'Bu Tini', roleLabel: { id: 'Tetangga Sebelah', en: 'Next-Door Auntie' }, preferredGameIds: ['congklak', 'domino-gaple'], preferredMenuIds: ['kopi-tubruk', 'gorengan'], shellColor: '#D6A882', shirtColor: '#5B7F5E', accentColor: '#F7EFE4', tipBonus: 6000, patienceSec: 40, duelChance: 0.2, greeting: { id: 'Rame terus ya, titip salam buat pelanggan!', en: 'Business looks lively today!' } },
  { id: 'turis-maya', name: 'Maya Backpacker', roleLabel: { id: 'Turis Nusantara', en: 'Traveler' }, preferredGameIds: ['mini-golf-3d', 'knockout-arena-3d', 'undercover'], preferredMenuIds: ['matcha-latte', 'croffle-caramel', 'espresso-brass'], shellColor: '#EBC7AE', shirtColor: '#D66853', accentColor: '#E2B45A', tipBonus: 20000, patienceSec: 34, duelChance: 0.3, greeting: { id: 'Coolest board game café in town!', en: 'Coolest board game café in town!' } },
] as const;

export const DRAMA_EVENTS: readonly DramaEventDef[] = [
  {
    id: 'skripsi-6-jam',
    npcId: 'anak-skripsi',
    speaker: 'Rina Skripsi',
    emoji: '💻',
    title: { id: '1 Es Teh, Duduk 6 Jam', en: '1 Iced Tea, 6-Hour Camp' },
    dialogue: {
      id: 'Rina dan 3 temannya sudah buka 12 tab jurnal sejak jam 10 pagi sambil memesan satu Es Teh Manis dibagi bertiga.',
      en: 'Rina and 3 friends opened 12 journal tabs since 10 AM sharing one Sweet Iced Tea.',
    },
    choices: [
      { id: 'kasih-wifi', label: { id: 'Kasih promo refil + colokan', en: 'Offer refill combo & outlet' }, hint: { id: '+Rating, -Rp10rb', en: '+Rating, -Rp10k' }, effect: { cashDelta: -10000, reputationDelta: 0.14, npcId: 'anak-skripsi', affinityDelta: 2, summary: { id: 'Rina bikin thread pujian kafe kamu di medsos!', en: 'Rina praised your café in a viral thread!' } } },
      { id: 'minimal-order', label: { id: 'Terapkan min. order Rp15rb/jam', en: 'Enforce Rp15k minimum order' }, hint: { id: '+Rp45rb, -Rating tipis', en: '+Rp45k, -tiny Rating' }, effect: { cashDelta: 45000, reputationDelta: -0.08, npcId: 'anak-skripsi', affinityDelta: -1, summary: { id: 'Meja cepat muter, tapi mahasiswa agak cemberut.', en: 'Tables turned faster, students pouted slightly.' } } },
    ],
  },
  {
    id: 'mati-lampu-hujan',
    npcId: 'pak-rt',
    speaker: 'Pak RT Slamet',
    emoji: '🌧️',
    title: { id: 'Hujan Deras & Mati Lampu!', en: 'Storm & Sudden Blackout!' },
    dialogue: {
      id: 'Petir menyambar tiang depan gang! Lampu kafe padam mendadak padahal meja domino sedang seru-serunya.',
      en: 'Lightning knocked out the street power right in the middle of an intense domino round!',
    },
    choices: [
      { id: 'nyalakan-genset', label: { id: 'Nyalakan Genset Senyap Pro!', en: 'Fire up Silent Pro Generator!' }, hint: { id: 'Wajib aset Genset (+Rating besar)', en: 'Requires Generator (+Huge Rating)' }, requiresAssetId: 'genset-senyap', effect: { cashDelta: 55000, reputationDelta: 0.22, summary: { id: 'Satu-satunya kafe terang di kelurahan! Pelanggan membludak.', en: 'Only lit café on the block! Guests cheered!' } } },
      { id: 'lilin-akustik', label: { id: 'Nyalakan lilin + ajak main Werewolf', en: 'Light candles & start Werewolf' }, hint: { id: '+Rp25rb, +Rating', en: '+Rp25k, +Rating' }, effect: { cashDelta: 25000, reputationDelta: 0.1, summary: { id: 'Suasana makin syahdu, semua tamu ketagihan!', en: 'Mood turned magical, guests loved it!' } } },
      { id: 'tutup-cepat', label: { id: 'Gratiskan pesanan & tutup sebentar', en: 'Comp orders & pause briefly' }, hint: { id: '-Rp28rb, rating aman', en: '-Rp28k, rating safe' }, effect: { cashDelta: -28000, reputationDelta: 0.04, summary: { id: 'Pelanggan menghargai kejujuranmu.', en: 'Guests appreciated your fairness.' } } },
    ],
  },
  {
    id: 'food-vlogger-review',
    npcId: 'food-vlogger',
    speaker: 'Cici Foodie',
    emoji: '📸',
    title: { id: 'Food Vlogger Minta Endorse', en: 'Vlogger Asks for a Freebie' },
    dialogue: {
      id: 'Cici datang bawa ring light mini: "Halo Kak, kalau gratisin kopi & platter nanti aku masukin FYP nih!"',
      en: 'Cici whips out a ring light: "Free platter and coffee for a shoutout on my feed!"',
    },
    choices: [
      { id: 'endorse', label: { id: 'Layani spesial gratis', en: 'Treat her to VIP service' }, hint: { id: '-Rp35rb, peluang viral +Rating', en: '-Rp35k, viral +Rating' }, effect: { cashDelta: -35000, reputationDelta: 0.18, npcId: 'food-vlogger', affinityDelta: 2, summary: { id: 'Videonya tembus 120rb views! Besok makin ramai.', en: 'Her reel hit 120k views! Huge buzz!' } } },
      { id: 'diskon-wajar', label: { id: 'Kasih diskon 20% saja', en: 'Offer a fair 20% discount' }, hint: { id: '+Rp22rb, aman', en: '+Rp22k, steady' }, effect: { cashDelta: 22000, reputationDelta: 0.03, summary: { id: 'Cici tetap bikin review sopan bintang 4.', en: 'She left a polite 4-star review.' } } },
    ],
  },
  {
    id: 'bocil-dadu-nyasar',
    npcId: 'bocil-dadu',
    speaker: 'Dito Bocil',
    emoji: '🎲',
    title: { id: 'Dadu Masuk Panci Kuah!', en: 'Dice Fell Into Soup!' },
    dialogue: {
      id: 'Dito melempar dadu Ludo terlalu semangat sampai mental lurus ke arah meja Indomie pelanggan sebelah.',
      en: 'Dito rolled a Ludo die so hard it bounced right toward a neighbor’s noodle bowl.',
    },
    choices: [
      { id: 'ganti-mangkok', label: { id: 'Ganti Indomie baru + lap gratis', en: 'Replace the bowl warmly' }, hint: { id: '-Rp18rb, +Rating', en: '-Rp18k, +Rating' }, effect: { cashDelta: -18000, reputationDelta: 0.12, summary: { id: 'Semua ketawa ngakak & tamu makin betah!', en: 'Everyone laughed it off & tipped kindly.' } } },
      { id: 'denda-dadu', label: { id: 'Bikin aturan denda dadu terbang', en: 'Add playful flying-die jar' }, hint: { id: '+Rp25rb, rating netral', en: '+Rp25k, neutral' }, effect: { cashDelta: 25000, reputationDelta: 0.02, summary: { id: 'Toples denda lucu jadi hiburan baru kafe.', en: 'The fine jar became a hilarious house tradition.' } } },
    ],
  },
  {
    id: 'kasbon-tetangga',
    npcId: 'ibu-warung',
    speaker: 'Bu Tini',
    emoji: '📒',
    title: { id: 'Kasbon Arisan RT', en: 'Neighborhood Tab Request' },
    dialogue: {
      id: 'Bu Tini pesan 6 kopi tubruk & gorengan untuk rapat arisan: "Nanti Jumat dibayar pas iuran cair ya!"',
      en: 'Bu Tini ordered 6 coffees and fritters for the block meeting: "Put it on the Friday tab!"',
    },
    choices: [
      { id: 'boleh-kasbon', label: { id: 'Boleh, demi silaturahmi!', en: 'Sure, neighbors first!' }, hint: { id: '+Rp15rb DP, +Rating', en: '+Rp15k deposit, +Rating' }, effect: { cashDelta: 15000, reputationDelta: 0.14, npcId: 'ibu-warung', affinityDelta: 2, summary: { id: 'Ibu-ibu arisan janji bikin acara rutin di kafemu!', en: 'The club promised weekly meetups!' } } },
      { id: 'bayar-tunai', label: { id: 'Minta bayar di depan sopan', en: 'Politely ask upfront payment' }, hint: { id: '+Rp68rb tunai', en: '+Rp68k upfront' }, effect: { cashDelta: 68000, reputationDelta: -0.04, summary: { id: 'Kas aman hari ini tanpa piutang.', en: 'Clean cash flow with zero tabs.' } } },
    ],
  },
  {
    id: 'kripto-mentraktir',
    npcId: 'mas-kripto',
    speaker: 'Kevin Web3',
    emoji: '🚀',
    title: { id: 'Porto Hijau, Traktir Satu Meja?', en: 'Green Portfolio Celebration!' },
    dialogue: {
      id: 'Kevin baru take profit: "Woi Juragan! Aku traktir satu meja kopi tubruk kalau kamu tebak tren kopi kafe!"',
      en: 'Kevin just cashed out gains: "Pick the café vibe and I’ll cover a round!"',
    },
    choices: [
      { id: 'traktir-klasik', label: { id: 'Pilih Kopi Tubruk Legendaris', en: 'Pick Classic Tubruk Round' }, hint: { id: '+Rp85rb tip besar', en: '+Rp85k big tip' }, effect: { cashDelta: 85000, reputationDelta: 0.08, summary: { id: 'Satu kafe bersorak "HIDUP KEVIN!"', en: 'Whole café cheered for Kevin!' } } },
      { id: 'ajak-turnamen', label: { id: 'Ajak sponsori hadiah duel malam', en: 'Co-sponsor tonight’s duel pot' }, hint: { id: '+Rp60rb, +Rating besar', en: '+Rp60k, +big Rating' }, effect: { cashDelta: 60000, reputationDelta: 0.18, summary: { id: 'Makin banyak jagoan mampir buat turnamen!', en: 'Word spread about the sponsored duel night!' } } },
    ],
  },
  {
    id: 'pengamen-akustik',
    npcId: 'pak-rt',
    speaker: 'Pak RT Slamet',
    emoji: '🎸',
    title: { id: 'Duo Akustik Lokal Mampir', en: 'Local Acoustic Duo Visits' },
    dialogue: {
      id: 'Musisi indie kampus menawarkan live musik santai selama 1 jam tanpa tarif mahal, cuma minta kopi & gorengan.',
      en: 'Two campus musicians offer a cozy 1-hour acoustic set just for coffee and fritters.',
    },
    choices: [
      { id: 'terima-musik', label: { id: 'Undang tampil di sudut kafe', en: 'Host their cozy acoustic set' }, hint: { id: '-Rp20rb, +Rating & viral', en: '-Rp20k, +Rating & buzz' }, effect: { cashDelta: -20000, reputationDelta: 0.16, summary: { id: 'Suasana kafe hangat banget, tamu nambah pesanan!', en: 'Magical vibe — guests ordered extra rounds!' } } },
      { id: 'fokus-boardgame', label: { id: 'Tolak halus biar fokus catur', en: 'Keep it quiet for chess players' }, hint: { id: '+Rp15rb, fokus pemain', en: '+Rp15k, quiet focus' }, effect: { cashDelta: 15000, reputationDelta: 0.05, summary: { id: 'Pecinta catur mengapresiasi ketenangan kafe.', en: 'Chess regulars loved the peaceful room.' } } },
    ],
  },
  {
    id: 'pak-parkir-ramai',
    npcId: 'bang-jago',
    speaker: 'Bang Jago Dedi',
    emoji: '🅿️',
    title: { id: 'Parkiran Motor Meluber', en: 'Motorbike Parking Overflow' },
    dialogue: {
      id: 'Pelanggan makin ramai sampai motor parkir memanjang di depan ruko sebelah yang mulai melirik.',
      en: 'Guests packed the curb so tightly the neighboring shop started eyeing the bikes.',
    },
    choices: [
      { id: 'sewa-parkir', label: { id: 'Kerja sama juru parkir ramah', en: 'Partner with a friendly attendant' }, hint: { id: '-Rp25rb, +Rating aman', en: '-Rp25k, +safe Rating' }, effect: { cashDelta: -25000, reputationDelta: 0.12, summary: { id: 'Motor tersusun rapi, tetangga ikut ngopi!', en: 'Tidy parking — even the neighbor stopped by!' } } },
      { id: 'stiker-promo', label: { id: 'Taruh papan petunjuk parkir gang', en: 'Place a neat alley parking sign' }, hint: { id: '-Rp10rb, +Rp20rb', en: '-Rp10k, +Rp20k' }, effect: { cashDelta: 10000, reputationDelta: 0.04, summary: { id: 'Lancar jaya tanpa macet.', en: 'Smooth traffic all evening.' } } },
    ],
  },
  {
    id: 'turis-review-pantai',
    npcId: 'turis-maya',
    speaker: 'Maya Backpacker',
    emoji: '🗺️',
    title: { id: 'Masuk Rekomendasi Maps Wisata', en: 'Featured on Travel Maps!' },
    dialogue: {
      id: 'Maya bertanya apakah boleh menandai kafemu di daftar "Hidden Gem Board Game Café" untuk wisatawan asing.',
      en: 'Maya asks to feature your café in her "Hidden Gem Board Game Café" travel guide.',
    },
    choices: [
      { id: 'bilingual-menu', label: { id: 'Cetak kartu menu ID/EN rapi', en: 'Print neat bilingual menus' }, hint: { id: '-Rp22rb, +Rating tinggi', en: '-Rp22k, +High Rating' }, effect: { cashDelta: -22000, reputationDelta: 0.2, summary: { id: 'Bintang 5 masuk beruntun di ulasan!', en: '5-star traveler reviews rolled in!' } } },
      { id: 'langsung-gas', label: { id: 'Gas langsung gratis!', en: 'Sure, feature us right away!' }, hint: { id: '+Rp35rb, +Rating', en: '+Rp35k, +Rating' }, effect: { cashDelta: 35000, reputationDelta: 0.09, summary: { id: 'Rombongan wisatawan langsung datang sore ini!', en: 'Travelers showed up the very same afternoon!' } } },
    ],
  },
  {
    id: 'biji-kopi-langka',
    npcId: 'mas-dimas',
    speaker: 'Mas Dimas',
    emoji: '☕',
    title: { id: 'Suplier Biji Kopi Gayo Promo', en: 'Flash Deal: Gayo Beans' },
    dialogue: {
      id: 'Petani langganan menawarkan 1 karung biji kopi Arabika Gayo harga miring khusus hari ini saja.',
      en: 'A local roaster offers a fresh sack of Gayo Arabica at a deep discount today only.',
    },
    choices: [
      { id: 'borong-kopi', label: { id: 'Borong! Bikin menu makin wangi', en: 'Stock up for signature aroma' }, hint: { id: '-Rp45rb, +Rating besar', en: '-Rp45k, +big Rating' }, effect: { cashDelta: -45000, reputationDelta: 0.19, summary: { id: 'Aroma kopimu tercium sampai perempatan!', en: 'Guests raved about the rich Gayo roast!' } } },
      { id: 'ambil-sampel', label: { id: 'Ambil sampel kecil dulu', en: 'Take a small tester bag' }, hint: { id: '+Rp12rb hemat', en: '+Rp12k saved' }, effect: { cashDelta: 12000, reputationDelta: 0.03, summary: { id: 'Aman terkendali sambil pantau stok.', en: 'Smart budgeting while testing quality.' } } },
    ],
  },
  {
    id: 'turnamen-dadakan',
    npcId: 'mbak-sari',
    speaker: 'Mbak Sari',
    emoji: '🏅',
    title: { id: 'Turnamen Dadakan Akhir Pekan', en: 'Pop-Up Weekend Cup' },
    dialogue: {
      id: 'Komunitas kampung sebelah mau patungan menggelar piala mini malam ini di kafemu!',
      en: 'A neighboring club wants to chip in for a pop-up mini cup tonight!',
    },
    minDay: 2,
    choices: [
      { id: 'gelar-resmi', label: { id: 'Siapkan meja & hadiah snack', en: 'Host it with snack prizes' }, hint: { id: '+Rp95rb, +Rating', en: '+Rp95k, +Rating' }, effect: { cashDelta: 95000, reputationDelta: 0.15, summary: { id: 'Malam paling meriah minggu ini!', en: 'Loudest, happiest night of the week!' } } },
      { id: 'sewa-tempat', label: { id: 'Cukup sewa tempat saja', en: 'Just rent the tables out' }, hint: { id: '+Rp130rb tunai', en: '+Rp130k cash' }, effect: { cashDelta: 130000, reputationDelta: 0.03, summary: { id: 'Omzet langsung tembus target!', en: 'Revenue crushed today’s goal!' } } },
    ],
  },
  {
    id: 'kucing-numpang',
    npcId: 'ibu-warung',
    speaker: 'Bu Tini',
    emoji: '🐾',
    title: { id: 'Kucing Kampung Minta Elus', en: 'Stray Cat Enters the Porch' },
    dialogue: {
      id: 'Seekor kucing belang lucu duduk manis di depan pintu kafe menatap tamu sambil mengeong pelan.',
      en: 'A sweet stray cat sits politely by the doorway purring at arriving guests.',
    },
    choices: [
      { id: 'beri-makan', label: { id: 'Kasih cemilan ikan kecil', en: 'Give it a little snack' }, hint: { id: '-Rp10rb, +Rating imut', en: '-Rp10k, +cute Rating' }, effect: { cashDelta: -10000, reputationDelta: 0.13, summary: { id: 'Semua tamu langsung foto bareng kucing!', en: 'Everyone snapped adorable photos!' } } },
      { id: 'pindah-teras', label: { id: 'Siapkan kardus hangat di luar', en: 'Make a cozy porch box' }, hint: { id: '+Rating tipis, gratis', en: '+small Rating, free' }, effect: { cashDelta: 0, reputationDelta: 0.06, summary: { id: 'Kucingnya tidur nyenyak di teras.', en: 'The cat napped peacefully outside.' } } },
    ],
  },
  {
    id: 'listrik-naik-daya',
    npcId: 'mas-kripto',
    speaker: 'Kevin Web3',
    emoji: '💡',
    title: { id: 'Request Stopkontak VIP', en: 'Power Strip Upgrade Request' },
    dialogue: {
      id: 'Tamu pekerja remote mengeluh colokan di meja pojok kurang buat laptop dan charger HP.',
      en: 'Remote workers ask for more power strips near the corner booths.',
    },
    minTier: 2,
    choices: [
      { id: 'pasang-brass', label: { id: 'Pasang colokan kuningan rapi', en: 'Install neat brass outlets' }, hint: { id: '-Rp40rb, +Rating', en: '-Rp40k, +Rating' }, effect: { cashDelta: -40000, reputationDelta: 0.14, summary: { id: 'Makin banyak pelanggan WFC betah belanja!', en: 'WFC regulars started spending more!' } } },
      { id: 'pinjam-roll', label: { id: 'Pinjamkan kabel rol seadanya', en: 'Lend a quick extension cord' }, hint: { id: 'Gratis, rating aman', en: 'Free, steady' }, effect: { cashDelta: 0, reputationDelta: 0.03, summary: { id: 'Masalah selesai sementara.', en: 'Solved for today.' } } },
    ],
  },
  {
    id: 'review-nyasar',
    npcId: 'food-vlogger',
    speaker: 'Cici Foodie',
    emoji: '⭐',
    title: { id: 'Salah Kirim Bintang 1?', en: 'Accidental 1-Star Review?' },
    dialogue: {
      id: 'Ada akun anonim kasih bintang 1 padahal tulisannya: "Kopinya enak banget cuma lupa foto!"',
      en: 'An anonymous guest left 1 star saying: "Coffee was amazing, just forgot to snap a pic!"',
    },
    choices: [
      { id: 'balas-kocak', label: { id: 'Balas sopan & kocak', en: 'Reply warmly with humor' }, hint: { id: '+Rating balik + viral', en: '+Rating bounce + buzz' }, effect: { cashDelta: 20000, reputationDelta: 0.14, summary: { id: 'Netizen ngakak & rating langsung direvisi jadi 5!', en: 'Netizens laughed & they edited it to 5 stars!' } } },
      { id: 'cuekin', label: { id: 'Biarin aja, fokus layanan', en: 'Ignore and stay focused' }, hint: { id: 'Netral', en: 'Neutral' }, effect: { cashDelta: 0, reputationDelta: -0.02, summary: { id: 'Untung tamu tetap tahu kualitas kopimu.', en: 'Regulars still know your quality.' } } },
    ],
  },
  {
    id: 'grup-ulang-tahun',
    npcId: 'mbak-sari',
    speaker: 'Mbak Sari',
    emoji: '🎂',
    title: { id: 'Rombongan Ultah Kejutan', en: 'Surprise Birthday Squad' },
    dialogue: {
      id: 'Sekelompok sahabat mau sewa 2 meja buat tiup lilin sambil main Undercover & Color Clash!',
      en: 'A squad wants 2 tables for a surprise cake and rounds of Undercover & Color Clash!',
    },
    minTier: 2,
    choices: [
      { id: 'dekor-simpel', label: { id: 'Bantu siapkan kejutan gratis', en: 'Help stage the surprise' }, hint: { id: '+Rp120rb, +Rating', en: '+Rp120k, +Rating' }, effect: { cashDelta: 120000, reputationDelta: 0.16, summary: { id: 'Pesta sukses besar, besok pada ajak teman lagi!', en: 'Huge hit — they promised to come back!' } } },
      { id: 'paket-meja', label: { id: 'Tawarkan paket platter ultah', en: 'Upsell birthday platter pack' }, hint: { id: '+Rp175rb omzet', en: '+Rp175k revenue' }, effect: { cashDelta: 175000, reputationDelta: 0.08, summary: { id: 'Omzet malam ini meledak!', en: 'Tonight’s sales skyrocketed!' } } },
    ],
  },
  {
    id: 'kartu-hilang-1',
    npcId: 'bocil-dadu',
    speaker: 'Dito Bocil',
    emoji: '🃏',
    title: { id: 'Kartu As Sekop Nyelip', en: 'Missing Ace of Spades' },
    dialogue: {
      id: 'Satu kartu Capsa Banting terselip entah di bawah sofa atau kantong jaket tamu sebelumnya.',
      en: 'One card from the Capsa deck vanished under a booth or inside a jacket.',
    },
    choices: [
      { id: 'beli-deck', label: { id: 'Ganti deck baru langsung', en: 'Open a fresh deck right away' }, hint: { id: '-Rp25rb, +Rating', en: '-Rp25k, +Rating' }, effect: { cashDelta: -25000, reputationDelta: 0.1, summary: { id: 'Tamu senang kartunya licin & lengkap.', en: 'Guests loved the crisp new deck!' } } },
      { id: 'cari-bareng', label: { id: 'Ajak tamu bantu cari berhadiah teh', en: 'Fun treasure hunt for free tea' }, hint: { id: '-Rp8rb, +Rating seru', en: '-Rp8k, +fun Rating' }, effect: { cashDelta: -8000, reputationDelta: 0.12, summary: { id: 'Ketemu di bawah kursi! Semua tepuk tangan.', en: 'Found under a chair! Cheers all around.' } } },
    ],
  },
  {
    id: 'lampu-neon-kuning',
    npcId: 'mas-dimas',
    speaker: 'Mas Dimas',
    emoji: '✨',
    title: { id: 'Sudut Foto Estetik', en: 'Golden Photo Corner Idea' },
    dialogue: {
      id: 'Tamu menyarankan lampu dinding kuning hangat di rak papan agar makin estetik difoto.',
      en: 'Guests suggest warm brass wall lamps beside the game shelf for cozy photos.',
    },
    choices: [
      { id: 'pasang-lampu', label: { id: 'Pasang sekarang', en: 'Install warm sconces now' }, hint: { id: '-Rp55rb, +Rating tinggi', en: '-Rp55k, +High Rating' }, effect: { cashDelta: -55000, reputationDelta: 0.2, summary: { id: 'Feed IG penuh foto sudut kafe kamu!', en: 'Instagram is flooded with cozy snaps!' } } },
      { id: 'nanti-dulu', label: { id: 'Simpan dulu buat tabungan cabang', en: 'Save cash for next branch' }, hint: { id: 'Kas aman', en: 'Cash preserved' }, effect: { cashDelta: 0, reputationDelta: 0.02, summary: { id: 'Disiplin nabung demi ekspansi kota!', en: 'Disciplined saving for expansion!' } } },
    ],
  },
  {
    id: 'es-batu-habis',
    npcId: 'anak-skripsi',
    speaker: 'Rina Skripsi',
    emoji: '🧊',
    title: { id: 'Es Batu Menipis Jam Sibuk!', en: 'Low Ice During Rush Hour!' },
    dialogue: {
      id: 'Pesan Es Teh & Matcha membludak sampai stok es batu tinggal seperempat baki.',
      en: 'Iced Tea and Matcha orders surged and ice is nearly gone.',
    },
    choices: [
      { id: 'ojol-es', label: { id: 'Pesan es batu instan via kurir', en: 'Order instant ice delivery' }, hint: { id: '-Rp15rb, pesanan lancar', en: '-Rp15k, smooth rush' }, effect: { cashDelta: -15000, reputationDelta: 0.08, summary: { id: 'Semua minuman dingin tersaji tepat waktu!', en: 'Every chilled drink arrived on time!' } } },
      { id: 'promo-hangat', label: { id: 'Tawarkan varian hangat diskon', en: 'Push cozy hot drinks promo' }, hint: { id: '+Rp32rb, hemat es', en: '+Rp32k, saves ice' }, effect: { cashDelta: 32000, reputationDelta: 0.05, summary: { id: 'Kopi Tubruk hangat justru laris manis!', en: 'Hot Tubruk became tonight’s bestseller!' } } },
    ],
  },
] as const;

export function getCafeTierDef(tier: number): CafeTierDef {
  return CAFE_TIERS.find((t) => t.tier === tier) ?? CAFE_TIERS[0];
}

export function getCafeCityDef(id: CafeCityId): CafeCityDef {
  return CITY_REGIONS.find((c) => c.id === id) ?? CITY_REGIONS[0];
}

export function getDistrictsForCity(cityId: CafeCityId): CafeDistrictDef[] {
  return CITY_DISTRICTS.filter((d) => d.cityId === cityId);
}

export function getCafeDistrictDef(id: CafeDistrictId): CafeDistrictDef {
  return CITY_DISTRICTS.find((d) => d.id === id) ?? CITY_DISTRICTS[0];
}

export function getSecondFloorRoomDef(type: SecondFloorRoomType): SecondFloorRoomDef {
  return SECOND_FLOOR_ROOM_DEFS.find((r) => r.type === type) ?? SECOND_FLOOR_ROOM_DEFS[0];
}

export function getCentralKitchenLevelDef(level: number): CentralKitchenLevelDef {
  return CENTRAL_KITCHEN_LEVELS.find((l) => l.level === level) ?? CENTRAL_KITCHEN_LEVELS[0];
}

export function getMarketConditionDef(id: MarketConditionId): MarketConditionDef {
  return MARKET_CONDITIONS.find((m) => m.id === id) ?? MARKET_CONDITIONS[0];
}

export function getCityAssetDef(id: CafeAssetId): CityAssetDef | undefined {
  return CITY_ASSETS.find((a) => a.id === id);
}

export function getCafeGameShelfDef(gameId: string): CafeGameShelfDef | undefined {
  return CAFE_GAME_SHELF.find((g) => g.gameId === gameId);
}

export function getCafeMenuItemDef(id: string): CafeMenuItemDef | undefined {
  return CAFE_MENU_ITEMS.find((m) => m.id === id);
}

export function getCafeStaffRoleDef(role: CafeStaffRole): CafeStaffRoleDef {
  return CAFE_STAFF_ROLES.find((r) => r.role === role) ?? CAFE_STAFF_ROLES[0];
}

export function getNpcArchetype(id: string): NpcArchetypeDef {
  return NPC_ARCHETYPES.find((n) => n.id === id) ?? NPC_ARCHETYPES[0];
}

export function formatRupiah(amount: number): string {
  const rounded = Math.round(amount);
  const abs = Math.abs(rounded).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return rounded < 0 ? `-Rp ${abs}` : `Rp ${abs}`;
}

export function generateCafeCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = 'JM-';
  for (let i = 0; i < 5; i += 1) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}
