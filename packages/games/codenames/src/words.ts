export const SEMANTIC_TAGS = [
  'ocean',
  'animal',
  'food',
  'tech',
  'space',
  'city',
  'sport',
  'music',
  'royal',
  'nature',
  'fire',
  'cold',
  'war',
  'art',
  'magic',
  'school',
  'travel',
  'time',
  'body',
  'home',
  'metal',
  'sky',
  'light',
  'mystery',
] as const;

export type SemanticTag = (typeof SEMANTIC_TAGS)[number];

export interface CodenamesWordEntry {
  id: string;
  word: {
    id: string;
    en: string;
  };
  tags: readonly [SemanticTag, SemanticTag] | readonly [SemanticTag, SemanticTag, SemanticTag];
}

export const TAG_CLUES: Record<SemanticTag, { id: readonly string[]; en: readonly string[] }> = {
  ocean: {
    id: ['SAMUDRA', 'BAHARI', 'PESISIR', 'OMBAK'],
    en: ['MARINE', 'NAUTICAL', 'TIDAL', 'COASTAL'],
  },
  animal: {
    id: ['SATWA', 'FAUNA', 'LIAR', 'MAKHLUK'],
    en: ['BEAST', 'CREATURE', 'WILDLIFE', 'FAUNA'],
  },
  food: {
    id: ['KULINER', 'LEZAT', 'HIDANGAN', 'DAPUR'],
    en: ['CUISINE', 'EDIBLE', 'FEAST', 'SAVORY'],
  },
  tech: {
    id: ['DIGITAL', 'SIRKUIT', 'SIBER', 'GIZMO'],
    en: ['DIGITAL', 'CIRCUIT', 'CYBER', 'DEVICE'],
  },
  space: {
    id: ['KOSMOS', 'ORBIT', 'GALAKSI', 'ASTRAL'],
    en: ['COSMIC', 'ORBIT', 'GALAXY', 'STELLAR'],
  },
  city: {
    id: ['KOTA', 'URBAN', 'METROPOLIS', 'JALAN'],
    en: ['URBAN', 'METRO', 'AVENUE', 'CIVIC'],
  },
  sport: {
    id: ['ATLET', 'ARENA', 'LAGA', 'SKOR'],
    en: ['ATHLETE', 'MATCH', 'TROPHY', 'LEAGUE'],
  },
  music: {
    id: ['MELODI', 'IRAMA', 'NADA', 'HARMONI'],
    en: ['MELODY', 'RHYTHM', 'TEMPO', 'CHORD'],
  },
  royal: {
    id: ['ISTANA', 'TAHTA', 'MEGAH', 'NINGRAT'],
    en: ['THRONE', 'PALACE', 'IMPERIAL', 'NOBLE'],
  },
  nature: {
    id: ['ALAM', 'HIJAU', 'RIMBA', 'FLORA'],
    en: ['WILD', 'BOTANIC', 'FOREST', 'EARTH'],
  },
  fire: {
    id: ['PANAS', 'BARA', 'PIJAR', 'MEMBARA'],
    en: ['BLAZE', 'EMBER', 'SCORCH', 'FLAME'],
  },
  cold: {
    id: ['BEKU', 'DINGIN', 'SEJUK', 'GIGIL'],
    en: ['FROST', 'CHILL', 'ARCTIC', 'FRIGID'],
  },
  war: {
    id: ['TEMPUR', 'MEDAN', 'TAKTIK', 'MILITER'],
    en: ['COMBAT', 'BATTLE', 'TACTIC', 'STRIKE'],
  },
  art: {
    id: ['KARYA', 'KREASI', 'GALERI', 'ESTETIK'],
    en: ['CRAFT', 'GALLERY', 'STUDIO', 'VISUAL'],
  },
  magic: {
    id: ['SIHIR', 'MISTIS', 'MANTRA', 'GAIB'],
    en: ['MYSTIC', 'ARCANE', 'SPELL', 'ENCHANT'],
  },
  school: {
    id: ['KELAS', 'ILMU', 'KAMPUS', 'BELAJAR'],
    en: ['STUDY', 'LESSON', 'CAMPUS', 'ACADEMIC'],
  },
  travel: {
    id: ['WISATA', 'RUTE', 'EKSPEDISI', 'TURIS'],
    en: ['VOYAGE', 'JOURNEY', 'ROUTE', 'TRANSIT'],
  },
  time: {
    id: ['WAKTU', 'MASA', 'ZAMAN', 'DETIK'],
    en: ['EPOCH', 'CHRONO', 'MOMENT', 'ETERNAL'],
  },
  body: {
    id: ['TUBUH', 'RAGA', 'ORGAN', 'INDRA'],
    en: ['ANATOMY', 'VITAL', 'FLESH', 'PULSE'],
  },
  home: {
    id: ['RUMAH', 'HUNIAN', 'PERABOT', 'DOMESTIK'],
    en: ['DOMESTIC', 'INDOOR', 'PARLOR', 'COZY'],
  },
  metal: {
    id: ['LOGAM', 'BAJA', 'PADAT', 'TEMPA'],
    en: ['ALLOY', 'FORGED', 'STEEL', 'METALLIC'],
  },
  sky: {
    id: ['ANGKASA', 'UDARA', 'TERBANG', 'CAKRAWALA'],
    en: ['AERIAL', 'CLOUDY', 'ALTITUDE', 'BREEZE'],
  },
  light: {
    id: ['CAHAYA', 'SINAR', 'TERANG', 'KILAU'],
    en: ['GLOW', 'RADIANT', 'BRIGHT', 'BEACON'],
  },
  mystery: {
    id: ['RAHASIA', 'TEKA', 'BAYANG', 'SANDI'],
    en: ['ENIGMA', 'SECRET', 'CRYPTIC', 'SHADOW'],
  },
};

export const CODENAMES_WORDS: readonly CodenamesWordEntry[] = [
  // Ocean & Maritime
  { id: 'whale', word: { id: 'PAUS', en: 'WHALE' }, tags: ['ocean', 'animal', 'nature'] },
  { id: 'shark', word: { id: 'HIU', en: 'SHARK' }, tags: ['ocean', 'animal', 'war'] },
  { id: 'coral', word: { id: 'KARANG', en: 'CORAL' }, tags: ['ocean', 'nature', 'art'] },
  { id: 'anchor', word: { id: 'JANGKAR', en: 'ANCHOR' }, tags: ['ocean', 'metal', 'travel'] },
  { id: 'pearl', word: { id: 'MUTIARA', en: 'PEARL' }, tags: ['ocean', 'royal', 'light'] },
  { id: 'lighthouse', word: { id: 'MERCUSUAR', en: 'LIGHTHOUSE' }, tags: ['ocean', 'light', 'travel'] },
  { id: 'submarine', word: { id: 'KAPALSELAM', en: 'SUBMARINE' }, tags: ['ocean', 'war', 'tech'] },
  { id: 'octopus', word: { id: 'GURITA', en: 'OCTOPUS' }, tags: ['ocean', 'animal', 'mystery'] },
  { id: 'pirate', word: { id: 'BAJAKLAUT', en: 'PIRATE' }, tags: ['ocean', 'war', 'travel'] },
  { id: 'island', word: { id: 'PULAU', en: 'ISLAND' }, tags: ['ocean', 'nature', 'travel'] },
  { id: 'glacier', word: { id: 'GLETSER', en: 'GLACIER' }, tags: ['ocean', 'cold', 'nature'] },
  { id: 'dolphin', word: { id: 'LUMBALUMBA', en: 'DOLPHIN' }, tags: ['ocean', 'animal', 'sport'] },
  { id: 'squid', word: { id: 'CUMI', en: 'SQUID' }, tags: ['ocean', 'food', 'animal'] },
  { id: 'crab', word: { id: 'KEPITING', en: 'CRAB' }, tags: ['ocean', 'food', 'animal'] },

  // Animals & Wildlife
  { id: 'tiger', word: { id: 'HARIMAU', en: 'TIGER' }, tags: ['animal', 'nature', 'war'] },
  { id: 'eagle', word: { id: 'ELANG', en: 'EAGLE' }, tags: ['animal', 'sky', 'royal'] },
  { id: 'wolf', word: { id: 'SERIGALA', en: 'WOLF' }, tags: ['animal', 'cold', 'mystery'] },
  { id: 'penguin', word: { id: 'PENGUIN', en: 'PENGUIN' }, tags: ['animal', 'cold', 'ocean'] },
  { id: 'dragon', word: { id: 'NAGA', en: 'DRAGON' }, tags: ['magic', 'fire', 'animal'] },
  { id: 'phoenix', word: { id: 'PHOENIX', en: 'PHOENIX' }, tags: ['magic', 'fire', 'sky'] },
  { id: 'horse', word: { id: 'KUDA', en: 'HORSE' }, tags: ['animal', 'sport', 'royal'] },
  { id: 'elephant', word: { id: 'GAJAH', en: 'ELEPHANT' }, tags: ['animal', 'nature', 'royal'] },
  { id: 'owl', word: { id: 'BURUNGHANTU', en: 'OWL' }, tags: ['animal', 'sky', 'mystery'] },
  { id: 'spider', word: { id: 'LABA', en: 'SPIDER' }, tags: ['animal', 'mystery', 'home'] },
  { id: 'cobra', word: { id: 'KOBRA', en: 'COBRA' }, tags: ['animal', 'mystery', 'royal'] },
  { id: 'falcon', word: { id: 'ALAP', en: 'FALCON' }, tags: ['animal', 'sky', 'sport'] },
  { id: 'unicorn', word: { id: 'UNIKORN', en: 'UNICORN' }, tags: ['magic', 'animal', 'royal'] },
  { id: 'mammoth', word: { id: 'MAMUT', en: 'MAMMOTH' }, tags: ['animal', 'cold', 'time'] },

  // Food & Culinary
  { id: 'pizza', word: { id: 'PIZA', en: 'PIZZA' }, tags: ['food', 'fire', 'city'] },
  { id: 'sushi', word: { id: 'SUSHI', en: 'SUSHI' }, tags: ['food', 'ocean', 'art'] },
  { id: 'coffee', word: { id: 'KOPI', en: 'COFFEE' }, tags: ['food', 'home', 'time'] },
  { id: 'chocolate', word: { id: 'COKELAT', en: 'CHOCOLATE' }, tags: ['food', 'home', 'royal'] },
  { id: 'icecream', word: { id: 'ESKRIM', en: 'GELATO' }, tags: ['food', 'cold', 'city'] },
  { id: 'chili', word: { id: 'CABAI', en: 'CHILI' }, tags: ['food', 'fire', 'nature'] },
  { id: 'bread', word: { id: 'ROTI', en: 'BREAD' }, tags: ['food', 'home', 'fire'] },
  { id: 'apple', word: { id: 'APEL', en: 'APPLE' }, tags: ['food', 'nature', 'school'] },
  { id: 'honey', word: { id: 'MADU', en: 'HONEY' }, tags: ['food', 'nature', 'light'] },
  { id: 'saffron', word: { id: 'SAFRON', en: 'SAFFRON' }, tags: ['food', 'royal', 'fire'] },
  { id: 'ramen', word: { id: 'RAMEN', en: 'RAMEN' }, tags: ['food', 'fire', 'city'] },
  { id: 'cheese', word: { id: 'KEJU', en: 'CHEESE' }, tags: ['food', 'home', 'time'] },

  // Tech & Science
  { id: 'robot', word: { id: 'ROBOT', en: 'ROBOT' }, tags: ['tech', 'metal', 'school'] },
  { id: 'satellite', word: { id: 'SATELIT', en: 'SATELLITE' }, tags: ['tech', 'space', 'sky'] },
  { id: 'laser', word: { id: 'LASER', en: 'LASER' }, tags: ['tech', 'light', 'war'] },
  { id: 'drone', word: { id: 'DRONE', en: 'DRONE' }, tags: ['tech', 'sky', 'war'] },
  { id: 'laptop', word: { id: 'LAPTOP', en: 'LAPTOP' }, tags: ['tech', 'school', 'home'] },
  { id: 'battery', word: { id: 'BATERAI', en: 'BATTERY' }, tags: ['tech', 'metal', 'light'] },
  { id: 'radar', word: { id: 'RADAR', en: 'RADAR' }, tags: ['tech', 'war', 'sky'] },
  { id: 'cipher', word: { id: 'KODE', en: 'CIPHER' }, tags: ['tech', 'mystery', 'school'] },
  { id: 'microscope', word: { id: 'MIKROSKOP', en: 'MICROSCOPE' }, tags: ['tech', 'school', 'body'] },
  { id: 'server', word: { id: 'SERVER', en: 'SERVER' }, tags: ['tech', 'city', 'cold'] },
  { id: 'cable', word: { id: 'KABEL', en: 'CABLE' }, tags: ['tech', 'metal', 'home'] },
  { id: 'magnet', word: { id: 'MAGNET', en: 'MAGNET' }, tags: ['tech', 'metal', 'magic'] },

  // Space & Sky
  { id: 'comet', word: { id: 'KOMET', en: 'COMET' }, tags: ['space', 'cold', 'sky'] },
  { id: 'meteor', word: { id: 'METEOR', en: 'METEOR' }, tags: ['space', 'fire', 'sky'] },
  { id: 'rocket', word: { id: 'ROKET', en: 'ROCKET' }, tags: ['space', 'tech', 'fire'] },
  { id: 'moon', word: { id: 'BULAN', en: 'MOON' }, tags: ['space', 'light', 'time'] },
  { id: 'planet', word: { id: 'PLANET', en: 'PLANET' }, tags: ['space', 'nature', 'sky'] },
  { id: 'eclipse', word: { id: 'GERHANA', en: 'ECLIPSE' }, tags: ['space', 'mystery', 'time'] },
  { id: 'astronaut', word: { id: 'ASTRONAUT', en: 'ASTRONAUT' }, tags: ['space', 'travel', 'tech'] },
  { id: 'star', word: { id: 'BINTANG', en: 'STAR' }, tags: ['space', 'light', 'royal'] },
  { id: 'nebula', word: { id: 'NEBULA', en: 'NEBULA' }, tags: ['space', 'art', 'light'] },
  { id: 'parachute', word: { id: 'PARASUT', en: 'PARACHUTE' }, tags: ['sky', 'travel', 'sport'] },
  { id: 'balloon', word: { id: 'BALON', en: 'BALLOON' }, tags: ['sky', 'travel', 'art'] },
  { id: 'aurora', word: { id: 'AURORA', en: 'AURORA' }, tags: ['sky', 'cold', 'light'] },

  // City & Architecture
  { id: 'bridge', word: { id: 'JEMBATAN', en: 'BRIDGE' }, tags: ['city', 'travel', 'metal'] },
  { id: 'subway', word: { id: 'METRO', en: 'SUBWAY' }, tags: ['city', 'travel', 'mystery'] },
  { id: 'castle', word: { id: 'KASTEL', en: 'CASTLE' }, tags: ['royal', 'war', 'time'] },
  { id: 'museum', word: { id: 'MUSEUM', en: 'MUSEUM' }, tags: ['city', 'art', 'time'] },
  { id: 'stadium', word: { id: 'STADION', en: 'STADIUM' }, tags: ['city', 'sport', 'light'] },
  { id: 'tower', word: { id: 'MENARA', en: 'TOWER' }, tags: ['city', 'royal', 'sky'] },
  { id: 'market', word: { id: 'PASAR', en: 'MARKET' }, tags: ['city', 'food', 'travel'] },
  { id: 'theater', word: { id: 'TEATER', en: 'THEATER' }, tags: ['city', 'art', 'music'] },
  { id: 'library', word: { id: 'PUSTAKA', en: 'LIBRARY' }, tags: ['school', 'city', 'time'] },
  { id: 'bank', word: { id: 'BRANKAS', en: 'VAULT' }, tags: ['city', 'metal', 'mystery'] },
  { id: 'palace', word: { id: 'KRATON', en: 'PALACE' }, tags: ['royal', 'home', 'art'] },
  { id: 'lantern', word: { id: 'LENTERA', en: 'LANTERN' }, tags: ['light', 'home', 'travel'] },

  // Sport & Competition
  { id: 'chess', word: { id: 'CATUR', en: 'CHESS' }, tags: ['sport', 'royal', 'war'] },
  { id: 'archery', word: { id: 'PANAH', en: 'ARCHERY' }, tags: ['sport', 'war', 'nature'] },
  { id: 'ski', word: { id: 'SKI', en: 'SKI' }, tags: ['sport', 'cold', 'travel'] },
  { id: 'surfboard', word: { id: 'SELANCAR', en: 'SURF' }, tags: ['sport', 'ocean', 'travel'] },
  { id: 'boxing', word: { id: 'TINJU', en: 'BOXING' }, tags: ['sport', 'body', 'war'] },
  { id: 'medal', word: { id: 'MEDALI', en: 'MEDAL' }, tags: ['sport', 'metal', 'royal'] },
  { id: 'racket', word: { id: 'RAKET', en: 'RACKET' }, tags: ['sport', 'home', 'body'] },
  { id: 'fencing', word: { id: 'ANGGAR', en: 'FENCING' }, tags: ['sport', 'metal', 'royal'] },
  { id: 'marathon', word: { id: 'MARATON', en: 'MARATHON' }, tags: ['sport', 'body', 'city'] },
  { id: 'whistle', word: { id: 'PELUIT', en: 'WHISTLE' }, tags: ['sport', 'music', 'school'] },
  { id: 'kayak', word: { id: 'KAYAK', en: 'KAYAK' }, tags: ['sport', 'ocean', 'travel'] },

  // Music & Art
  { id: 'piano', word: { id: 'PIANO', en: 'PIANO' }, tags: ['music', 'home', 'art'] },
  { id: 'violin', word: { id: 'BIOLA', en: 'VIOLIN' }, tags: ['music', 'art', 'royal'] },
  { id: 'drum', word: { id: 'DRUM', en: 'DRUM' }, tags: ['music', 'war', 'body'] },
  { id: 'guitar', word: { id: 'GITAR', en: 'GUITAR' }, tags: ['music', 'art', 'travel'] },
  { id: 'trumpet', word: { id: 'TEROMPET', en: 'TRUMPET' }, tags: ['music', 'metal', 'royal'] },
  { id: 'canvas', word: { id: 'KANVAS', en: 'CANVAS' }, tags: ['art', 'school', 'home'] },
  { id: 'statue', word: { id: 'PATUNG', en: 'STATUE' }, tags: ['art', 'city', 'time'] },
  { id: 'mask', word: { id: 'TOPENG', en: 'MASK' }, tags: ['art', 'mystery', 'body'] },
  { id: 'harp', word: { id: 'HARPA', en: 'HARP' }, tags: ['music', 'magic', 'royal'] },
  { id: 'flute', word: { id: 'SERULING', en: 'FLUTE' }, tags: ['music', 'nature', 'magic'] },
  { id: 'brush', word: { id: 'KUAS', en: 'BRUSH' }, tags: ['art', 'school', 'home'] },
  { id: 'cinema', word: { id: 'BIOSKOP', en: 'CINEMA' }, tags: ['art', 'city', 'light'] },

  // Royal, War & History
  { id: 'crown', word: { id: 'MAHKOTA', en: 'CROWN' }, tags: ['royal', 'metal', 'body'] },
  { id: 'sword', word: { id: 'PEDANG', en: 'SWORD' }, tags: ['war', 'metal', 'royal'] },
  { id: 'shield', word: { id: 'PERISAI', en: 'SHIELD' }, tags: ['war', 'metal', 'body'] },
  { id: 'knight', word: { id: 'KESATRIA', en: 'KNIGHT' }, tags: ['royal', 'war', 'metal'] },
  { id: 'cannon', word: { id: 'MERIAM', en: 'CANNON' }, tags: ['war', 'fire', 'metal'] },
  { id: 'helmet', word: { id: 'HELM', en: 'HELMET' }, tags: ['war', 'body', 'sport'] },
  { id: 'tank', word: { id: 'TANK', en: 'TANK' }, tags: ['war', 'metal', 'tech'] },
  { id: 'throne', word: { id: 'SINGGASANA', en: 'SCEPTER' }, tags: ['royal', 'magic', 'metal'] },
  { id: 'ninja', word: { id: 'NINJA', en: 'NINJA' }, tags: ['war', 'mystery', 'body'] },
  { id: 'pyramid', word: { id: 'PIRAMIDA', en: 'PYRAMID' }, tags: ['royal', 'time', 'mystery'] },
  { id: 'diamond', word: { id: 'BERLIAN', en: 'DIAMOND' }, tags: ['royal', 'light', 'cold'] },
  { id: 'bunker', word: { id: 'BUNKER', en: 'BUNKER' }, tags: ['war', 'home', 'mystery'] },

  // Nature, Fire & Cold
  { id: 'volcano', word: { id: 'GUNUNGAPI', en: 'VOLCANO' }, tags: ['nature', 'fire', 'mystery'] },
  { id: 'lightning', word: { id: 'PETIR', en: 'LIGHTNING' }, tags: ['sky', 'light', 'fire'] },
  { id: 'forest', word: { id: 'HUTAN', en: 'FOREST' }, tags: ['nature', 'animal', 'mystery'] },
  { id: 'snowflake', word: { id: 'SALJU', en: 'SNOWFLAKE' }, tags: ['cold', 'sky', 'nature'] },
  { id: 'cactus', word: { id: 'KAKTUS', en: 'CACTUS' }, tags: ['nature', 'fire', 'home'] },
  { id: 'bamboo', word: { id: 'BAMBU', en: 'BAMBOO' }, tags: ['nature', 'home', 'music'] },
  { id: 'river', word: { id: 'SUNGAI', en: 'RIVER' }, tags: ['nature', 'travel', 'ocean'] },
  { id: 'crystal', word: { id: 'KRISTAL', en: 'CRYSTAL' }, tags: ['cold', 'magic', 'light'] },
  { id: 'campfire', word: { id: 'APIUNGGUN', en: 'BONFIRE' }, tags: ['fire', 'nature', 'light'] },
  { id: 'desert', word: { id: 'GURUN', en: 'DESERT' }, tags: ['nature', 'fire', 'travel'] },

  // Magic & Mystery
  { id: 'wizard', word: { id: 'PENYIHIR', en: 'WIZARD' }, tags: ['magic', 'school', 'mystery'] },
  { id: 'potion', word: { id: 'RAMUAN', en: 'POTION' }, tags: ['magic', 'food', 'body'] },
  { id: 'ghost', word: { id: 'HANTU', en: 'GHOST' }, tags: ['mystery', 'magic', 'cold'] },
  { id: 'portal', word: { id: 'PORTAL', en: 'PORTAL' }, tags: ['magic', 'space', 'travel'] },
  { id: 'oracle', word: { id: 'PERAMAL', en: 'ORACLE' }, tags: ['magic', 'time', 'mystery'] },
  { id: 'wand', word: { id: 'TONGKAT', en: 'WAND' }, tags: ['magic', 'light', 'art'] },
  { id: 'shadow', word: { id: 'BAYANGAN', en: 'SHADOW' }, tags: ['mystery', 'light', 'body'] },
  { id: 'mirror', word: { id: 'CERMIN', en: 'MIRROR' }, tags: ['home', 'light', 'magic'] },

  // School, Time, Body, Home & Travel
  { id: 'compass', word: { id: 'KOMPAS', en: 'COMPASS' }, tags: ['travel', 'metal', 'school'] },
  { id: 'atlas', word: { id: 'ATLAS', en: 'ATLAS' }, tags: ['school', 'travel', 'time'] },
  { id: 'hourglass', word: { id: 'JAMPASIR', en: 'HOURGLASS' }, tags: ['time', 'school', 'mystery'] },
  { id: 'calendar', word: { id: 'KALENDER', en: 'CALENDAR' }, tags: ['time', 'school', 'home'] },
  { id: 'chalk', word: { id: 'KAPUR', en: 'CHALK' }, tags: ['school', 'art', 'home'] },
  { id: 'passport', word: { id: 'PASPOR', en: 'PASSPORT' }, tags: ['travel', 'city', 'school'] },
  { id: 'train', word: { id: 'KERETA', en: 'TRAIN' }, tags: ['travel', 'metal', 'city'] },
  { id: 'heart', word: { id: 'JANTUNG', en: 'HEART' }, tags: ['body', 'time', 'fire'] },
  { id: 'brain', word: { id: 'OTAK', en: 'BRAIN' }, tags: ['body', 'school', 'tech'] },
  { id: 'skeleton', word: { id: 'KERANGKA', en: 'SKELETON' }, tags: ['body', 'mystery', 'time'] },
  { id: 'candle', word: { id: 'LILIN', en: 'CANDLE' }, tags: ['home', 'light', 'fire'] },
  { id: 'sofa', word: { id: 'SOFA', en: 'SOFA' }, tags: ['home', 'city', 'art'] },
  { id: 'key', word: { id: 'KUNCI', en: 'KEY' }, tags: ['home', 'metal', 'mystery'] },
  { id: 'clock', word: { id: 'ARLOJI', en: 'WATCH' }, tags: ['time', 'metal', 'body'] },
  { id: 'telescope', word: { id: 'TELESKOP', en: 'TELESCOPE' }, tags: ['space', 'school', 'light'] },
];

export function normalizeCodenamesWord(raw: string): string {
  return raw
    .trim()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function isSingleAlphabeticWord(raw: string): boolean {
  const trimmed = raw.trim();
  return /^[A-Za-z]{2,20}$/.test(trimmed);
}

const WORD_TAG_LOOKUP = new Map<string, readonly SemanticTag[]>();
for (const entry of CODENAMES_WORDS) {
  WORD_TAG_LOOKUP.set(normalizeCodenamesWord(entry.word.id), entry.tags);
  WORD_TAG_LOOKUP.set(normalizeCodenamesWord(entry.word.en), entry.tags);
}

export function getWordTags(word: string): readonly SemanticTag[] {
  return WORD_TAG_LOOKUP.get(normalizeCodenamesWord(word)) ?? [];
}

export function findClueMatchingTags(clue: string, locale: 'id' | 'en'): SemanticTag[] {
  const norm = normalizeCodenamesWord(clue);
  const matches: SemanticTag[] = [];
  for (const tag of SEMANTIC_TAGS) {
    const pool = TAG_CLUES[tag][locale];
    if (pool.some((candidate) => normalizeCodenamesWord(candidate) === norm)) {
      matches.push(tag);
    }
  }
  if (matches.length > 0) return matches;

  // Fallback check across the alternate locale in case a player enters a bilingual clue word
  const altLocale: 'id' | 'en' = locale === 'id' ? 'en' : 'id';
  for (const tag of SEMANTIC_TAGS) {
    const pool = TAG_CLUES[tag][altLocale];
    if (pool.some((candidate) => normalizeCodenamesWord(candidate) === norm)) {
      matches.push(tag);
    }
  }
  return matches;
}
