export interface Env {
  LOBBY_REGISTRY: DurableObjectNamespace;
  PARTY_ROOM: DurableObjectNamespace;
  GUEST_JWT_SECRET: string;
  ALLOWED_ORIGINS: string;
  REGION: string;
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
