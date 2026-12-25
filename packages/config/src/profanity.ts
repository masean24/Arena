const PROFANITY_LIST = [
  // Indonesian
  'anjing',
  'anjir',
  'bangsat',
  'bajingan',
  'kontol',
  'memek',
  'ngentot',
  'pepek',
  'jancok',
  'jancuk',
  'pantek',
  'goblok',
  'tolol',
  'bego',
  'keparat',
  'kampret',
  'asu',
  'tai',
  'puki',
  // English
  'fuck',
  'fucking',
  'fucker',
  'shit',
  'bitch',
  'asshole',
  'bastard',
  'dick',
  'pussy',
  'nigger',
  'faggot',
  'slut',
  'whore',
  'cunt',
];

const escaped = PROFANITY_LIST.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
const PROFANITY_REGEX = new RegExp(`\\b(${escaped.join('|')})\\b`, 'gi');

export function containsProfanity(input: string): boolean {
  PROFANITY_REGEX.lastIndex = 0;
  return PROFANITY_REGEX.test(input);
}

export function censorProfanity(input: string): string {
  PROFANITY_REGEX.lastIndex = 0;
  return input.replace(PROFANITY_REGEX, (match) => '*'.repeat(match.length));
}

export function sanitizeNickname(raw: string, fallback = 'Player'): string {
  const cleaned = raw.replace(/[\u0000-\u001f\u007f]/g, '').trim().replace(/\s+/g, ' ');
  const censored = censorProfanity(cleaned).slice(0, 18).trim();
  if (censored.length < 2) return fallback;
  return censored;
}
