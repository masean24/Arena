export type SupportedLocale = 'id' | 'en';
export type RegionCode = 'apac' | 'eu' | 'us';

export interface BrandConfig {
  name: string;
  shortName: string;
  tagline: Record<SupportedLocale, string>;
  defaultLocale: SupportedLocale;
  supportedLocales: readonly SupportedLocale[];
  defaultRegion: RegionCode;
  maxPartySize: number;
  roomCodeAlphabet: string;
  roomCodeLength: number;
  featureFlags: {
    monetizationEnabled: boolean;
    supporterSaweriaEnabled: boolean;
    rankedEnabled: boolean;
    voiceChatEnabled: boolean;
  };
  social: {
    quickEmotes: readonly string[];
  };
}

export const BRAND: BrandConfig = {
  name: 'ArenaVerse',
  shortName: 'AV',
  tagline: {
    id: 'Satu Web, Ratusan Keseruan Mabar & Lawan Bot.',
    en: 'One Web Arena for Parties, Bots, and Instant Play.',
  },
  defaultLocale: 'id',
  supportedLocales: ['id', 'en'],
  defaultRegion: 'apac',
  maxPartySize: 8,
  roomCodeAlphabet: 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789',
  roomCodeLength: 6,
  featureFlags: {
    monetizationEnabled: false,
    supporterSaweriaEnabled: true,
    rankedEnabled: true,
    voiceChatEnabled: true,
  },
  social: {
    quickEmotes: ['🔥', '😂', '👏', '😱', 'GG!', 'Gas!', 'Waduh!', 'Mantap!'],
  },
};
