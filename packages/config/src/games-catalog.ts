import type { SupportedLocale } from './brand';

export type GameCategory = 'card' | 'board' | 'party' | '3d';
export type GameProfile = 'turn-based' | 'realtime-tick';
export type GameReleaseStatus = 'playable' | 'coming_m2' | 'coming_m3' | 'coming_m4' | 'coming_m5';

export interface GameCatalogEntry {
  id: string;
  title: Record<SupportedLocale, string>;
  subtitle: Record<SupportedLocale, string>;
  category: GameCategory;
  profile: GameProfile;
  status: GameReleaseStatus;
  minPlayers: number;
  maxPlayers: number;
  publicMaxPlayers?: number;
  rankedEnabled: boolean;
  soloSupported: boolean;
  art: string;
  accentHex: string;
  estimatedMinutes: string;
}

export const GAMES_CATALOG: readonly GameCatalogEntry[] = [
  {
    id: 'warmup-blitz',
    title: { id: 'Reflex Blitz', en: 'Reflex Blitz' },
    subtitle: {
      id: 'Uji kecepatan klik dengan target bonus rahasia per pemain — aktif sekarang!',
      en: 'Fast-paced target pad showdown with a secret bonus color per player — live now!',
    },
    category: 'party',
    profile: 'realtime-tick',
    status: 'playable',
    minPlayers: 1,
    maxPlayers: 8,
    publicMaxPlayers: 8,
    rankedEnabled: false,
    soloSupported: true,
    art: '/art/warmup-blitz.png',
    accentHex: '#00C2FF',
    estimatedMinutes: '1 min',
  },
  {
    id: 'color-clash',
    title: { id: 'Color Clash', en: 'Color Clash' },
    subtitle: {
      id: 'Permainan kartu warna cepat dengan kartu aksi, house rules, & teriak CLASH!',
      en: 'Fast color-matching card game with action stacks, house rules & CLASH calls.',
    },
    category: 'card',
    profile: 'turn-based',
    status: 'playable',
    minPlayers: 2,
    maxPlayers: 8,
    publicMaxPlayers: 8,
    rankedEnabled: true,
    soloSupported: true,
    art: '/art/color-clash.png',
    accentHex: '#FF4D6D',
    estimatedMinutes: '5-8 min',
  },
  {
    id: 'ludo-classic',
    title: { id: 'Ludo Klasik', en: 'Ludo Classic' },
    subtitle: {
      id: 'Balap 4 bidak klasik dengan petak bintang aman & rotasi spectator otomatis.',
      en: 'Classic 4-token dice race with safe stars and automatic spectator rotation.',
    },
    category: 'board',
    profile: 'turn-based',
    status: 'playable',
    minPlayers: 2,
    maxPlayers: 4,
    publicMaxPlayers: 4,
    rankedEnabled: true,
    soloSupported: true,
    art: '/art/ludo-classic.png',
    accentHex: '#10D9A0',
    estimatedMinutes: '8-12 min',
  },
  {
    id: 'draw-guess',
    title: { id: 'Tebak Gambar', en: 'Draw & Guess' },
    subtitle: {
      id: 'Gambar & tebak kata ID/EN real-time lengkap dengan bot penggambar vektor.',
      en: 'Real-time ID/EN canvas guessing party with vector-stroke drawing bots.',
    },
    category: 'party',
    profile: 'realtime-tick',
    status: 'playable',
    minPlayers: 2,
    maxPlayers: 8,
    publicMaxPlayers: 8,
    rankedEnabled: false,
    soloSupported: true,
    art: '/art/draw-guess.png',
    accentHex: '#FFB703',
    estimatedMinutes: '6-10 min',
  },
  {
    id: 'mini-golf-3d',
    title: { id: '3D Mini Golf', en: '3D Mini Golf' },
    subtitle: {
      id: '6 lintasan 3D stylized low-poly simultan dengan kontrol tarik-bidik mulus.',
      en: '6 handcrafted low-poly 3D holes played simultaneously with ghost opponents.',
    },
    category: '3d',
    profile: 'realtime-tick',
    status: 'playable',
    minPlayers: 1,
    maxPlayers: 8,
    publicMaxPlayers: 8,
    rankedEnabled: true,
    soloSupported: true,
    art: '/art/mini-golf-3d.png',
    accentHex: '#10D9A0',
    estimatedMinutes: '5-8 min',
  },
  {
    id: 'knockout-arena-3d',
    title: { id: '3D Knockout Arena', en: '3D Knockout Arena' },
    subtitle: {
      id: 'Bertahan di Hex Drop & Bumper Ring — 20Hz otoritatif & virtual joystick HP.',
      en: 'Survive Hex Drop & Bumper Ring at 20Hz with mobile virtual joystick.',
    },
    category: '3d',
    profile: 'realtime-tick',
    status: 'playable',
    minPlayers: 2,
    maxPlayers: 8,
    publicMaxPlayers: 12,
    rankedEnabled: true,
    soloSupported: true,
    art: '/art/knockout-arena-3d.png',
    accentHex: '#FF6B00',
    estimatedMinutes: '3-5 min',
  },
  {
    id: 'undercover',
    title: { id: 'Undercover', en: 'Undercover' },
    subtitle: {
      id: 'Siapa mata-mata di antara kita? Beri petunjuk, diskusi & tebak Mr. White!',
      en: 'Social deduction party game: drop subtle clues, spot the spy & Mr. White!',
    },
    category: 'party',
    profile: 'turn-based',
    status: 'playable',
    minPlayers: 3,
    maxPlayers: 8,
    publicMaxPlayers: 8,
    rankedEnabled: false,
    soloSupported: true,
    art: '/art/undercover.png',
    accentHex: '#F43F5E',
    estimatedMinutes: '6-10 min',
  },
  {
    id: 'connect-four',
    title: { id: 'Connect 4 & Gomoku', en: 'Connect 4 & Gomoku' },
    subtitle: {
      id: 'Jatuhkan 4 keping berurutan (7×6) atau susun 5 batu (Gomoku 15×15)!',
      en: 'Gravity 4-in-a-row (7×6) or switch to classic 5-in-a-row Gomoku (15×15)!',
    },
    category: 'board',
    profile: 'turn-based',
    status: 'playable',
    minPlayers: 2,
    maxPlayers: 2,
    publicMaxPlayers: 2,
    rankedEnabled: true,
    soloSupported: true,
    art: '/art/connect-four.png',
    accentHex: '#3B82F6',
    estimatedMinutes: '3-6 min',
  },
  {
    id: 'trivia-arena',
    title: { id: 'Trivia Arena', en: 'Trivia Arena' },
    subtitle: {
      id: '100 soal kuis cepat ID/EN di 5 kategori dengan bonus kecepatan & streak!',
      en: '100 fast bilingual quiz questions across 5 categories with speed & streak bonuses!',
    },
    category: 'party',
    profile: 'realtime-tick',
    status: 'playable',
    minPlayers: 1,
    maxPlayers: 8,
    publicMaxPlayers: 8,
    rankedEnabled: false,
    soloSupported: true,
    art: '/art/trivia-arena.png',
    accentHex: '#FACC15',
    estimatedMinutes: '3-5 min',
  },
  {
    id: 'capsa-banting',
    title: { id: 'Capsa Banting', en: 'Capsa Banting' },
    subtitle: {
      id: 'Big Two khas Indonesia: 3♦ mulai, ♦<♣<♥<♠, 2♠ tertinggi — adu combo poker!',
      en: 'Indonesian Big Two: 3♦ leads, ♦<♣<♥<♠, 2♠ reigns — clash 5-card poker combos!',
    },
    category: 'card',
    profile: 'turn-based',
    status: 'playable',
    minPlayers: 2,
    maxPlayers: 4,
    publicMaxPlayers: 4,
    rankedEnabled: true,
    soloSupported: true,
    art: '/art/capsa-banting.png',
    accentHex: '#10D9A0',
    estimatedMinutes: '6-10 min',
  },
  {
    id: 'chess-classic',
    title: { id: 'Catur Klasik', en: 'Chess Classic' },
    subtitle: {
      id: 'Catur FIDE lengkap (rokade, en passant, promosi) dengan jam Blitz 3+2 & Rapid 10+0.',
      en: 'Full FIDE chess (castling, en passant, promotion) with Blitz 3+2 & Rapid 10+0 clocks.',
    },
    category: 'board',
    profile: 'turn-based',
    status: 'playable',
    minPlayers: 2,
    maxPlayers: 2,
    publicMaxPlayers: 2,
    rankedEnabled: true,
    soloSupported: true,
    art: '/art/chess-classic.png',
    accentHex: '#F59E0B',
    estimatedMinutes: '6-20 min',
  },
  {
    id: 'air-hockey-3d',
    title: { id: '3D Air Hockey', en: '3D Air Hockey' },
    subtitle: {
      id: 'Duel neon 20Hz sampai 7 gol dengan kontrol geser sentuh & fallback 2D SVG!',
      en: 'Fast 20Hz first-to-7 neon duel with smooth touch drag & 2D SVG fallback!',
    },
    category: '3d',
    profile: 'realtime-tick',
    status: 'playable',
    minPlayers: 2,
    maxPlayers: 2,
    publicMaxPlayers: 2,
    rankedEnabled: true,
    soloSupported: true,
    art: '/art/air-hockey-3d.png',
    accentHex: '#00C2FF',
    estimatedMinutes: '2-4 min',
  },
  {
    id: 'domino-gaple',
    title: { id: 'Domino Gaple', en: 'Domino Gaple' },
    subtitle: {
      id: 'Gaple klasik Indonesia di meja mahoni 3D — dukung mode 2v2, Habis Kartu & Palang!',
      en: 'Indonesian double-six domino on a 3D mahogany table — supports 2v2 & deadlock!',
    },
    category: 'card',
    profile: 'turn-based',
    status: 'playable',
    minPlayers: 2,
    maxPlayers: 4,
    publicMaxPlayers: 4,
    rankedEnabled: true,
    soloSupported: true,
    art: '/art/domino-gaple.png',
    accentHex: '#F59E0B',
    estimatedMinutes: '5-10 min',
  },
  {
    id: 'congklak',
    title: { id: 'Congklak', en: 'Congklak' },
    subtitle: {
      id: 'Dakonan Nusantara di papan kayu jati ukir 3D — 98 biji, multi-lap & nembak!',
      en: 'Classic Nusantara mancala on a 3D carved teak board — 98 seeds & opposite captures!',
    },
    category: 'board',
    profile: 'turn-based',
    status: 'playable',
    minPlayers: 2,
    maxPlayers: 2,
    publicMaxPlayers: 2,
    rankedEnabled: true,
    soloSupported: true,
    art: '/art/congklak.png',
    accentHex: '#10D9A0',
    estimatedMinutes: '5-12 min',
  },
  {
    id: 'karambol-3d',
    title: { id: 'Karambol 3D', en: 'Carrom 3D' },
    subtitle: {
      id: 'Sentil striker 20Hz di papan birchwood 3D — buru Ratu Merah (+30) & hindari foul!',
      en: '20Hz physics 3D birchwood carrom — pocket the Red Queen (+30) & avoid fouls!',
    },
    category: '3d',
    profile: 'realtime-tick',
    status: 'playable',
    minPlayers: 2,
    maxPlayers: 4,
    publicMaxPlayers: 4,
    rankedEnabled: true,
    soloSupported: true,
    art: '/art/karambol-3d.png',
    accentHex: '#FF4D6D',
    estimatedMinutes: '4-8 min',
  },
];

export function getGameById(gameId: string): GameCatalogEntry | undefined {
  return GAMES_CATALOG.find((g) => g.id === gameId);
}

export function getMaxPlayersForRoom(gameId: string, visibility: 'private' | 'public'): number {
  const entry = getGameById(gameId);
  if (!entry) return 8;
  return visibility === 'public' ? (entry.publicMaxPlayers ?? entry.maxPlayers) : entry.maxPlayers;
}
