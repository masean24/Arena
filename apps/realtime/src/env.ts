export interface Env {
  LOBBY_REGISTRY: DurableObjectNamespace;
  PARTY_ROOM: DurableObjectNamespace;
  GUEST_JWT_SECRET: string;
  ALLOWED_ORIGINS: string;
  REGION: string;
  SUPABASE_URL?: string;
  SUPABASE_JWT_SECRET?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  SAWERIA_STREAM_KEY?: string;
  SAWERIA_REDEEM_CODES?: string;
}

export interface VerifiedIdentity {
  playerId: string;
  nickname: string;
  avatarConfig: string;
  locale: 'id' | 'en';
  tier: 'guest' | 'user';
  iat: number;
  exp: number;
}
