import type { Env, VerifiedIdentity } from './env';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export interface TokenFallbackMeta {
  nickname?: string;
  avatarConfig?: string;
  locale?: 'id' | 'en';
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(str: string): Uint8Array {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

const JWKS_CACHE_TTL_MS = 10 * 60 * 1000;

interface JwksKey extends JsonWebKey {
  kid?: string;
  alg?: string;
  use?: string;
}

const jwksCache = new Map<string, { keys: JwksKey[]; fetchedAt: number }>();

function decodeJwtParts(token: string): {
  headerB64: string;
  bodyB64: string;
  sigB64: string;
  header: { alg?: string; kid?: string };
} | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [headerB64, bodyB64, sigB64] = parts;
  try {
    const header = JSON.parse(decoder.decode(fromBase64Url(headerB64))) as {
      alg?: string;
      kid?: string;
    };
    return { headerB64, bodyB64, sigB64, header };
  } catch {
    return null;
  }
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
    'verify',
  ]);
}

async function verifyHs256Payload(token: string, secret: string): Promise<Record<string, unknown> | null> {
  if (!token || !secret) return null;
  const parts = decodeJwtParts(token);
  if (!parts || parts.header.alg !== 'HS256') return null;
  const { headerB64, bodyB64, sigB64 } = parts;

  try {
    const key = await importHmacKey(secret);
    const sigBytes = fromBase64Url(sigB64);
    const signingInput = `${headerB64}.${bodyB64}`;
    const valid = await crypto.subtle.verify('HMAC', key, sigBytes, encoder.encode(signingInput));
    if (!valid) return null;

    const payload = JSON.parse(decoder.decode(fromBase64Url(bodyB64))) as Record<string, unknown>;
    const nowSec = Math.floor(Date.now() / 1000);
    if (typeof payload.exp !== 'number' || payload.exp < nowSec) return null;
    return payload;
  } catch {
    return null;
  }
}

async function getJwksKeys(supabaseUrl: string): Promise<JwksKey[]> {
  const base = supabaseUrl.replace(/\/$/, '');
  const nowMs = Date.now();
  const cached = jwksCache.get(base);
  if (cached && nowMs - cached.fetchedAt < JWKS_CACHE_TTL_MS) {
    return cached.keys;
  }
  const res = await fetch(`${base}/auth/v1/.well-known/jwks.json`);
  if (!res.ok) return cached?.keys ?? [];
  const data = (await res.json()) as { keys?: unknown };
  const keys = Array.isArray(data.keys) ? (data.keys as JwksKey[]) : [];
  jwksCache.set(base, { keys, fetchedAt: nowMs });
  return keys;
}

async function verifyJwksPayload(
  token: string,
  supabaseUrl: string,
): Promise<Record<string, unknown> | null> {
  const parts = decodeJwtParts(token);
  if (!parts) return null;
  const { headerB64, bodyB64, sigB64, header } = parts;
  if (header.alg !== 'ES256' && header.alg !== 'RS256') return null;

  try {
    const keys = await getJwksKeys(supabaseUrl);
    if (keys.length === 0) return null;

    const expectedKty = header.alg === 'ES256' ? 'EC' : 'RSA';
    const candidates = keys.filter((k) => {
      if (k.kty !== expectedKty) return false;
      if (k.use && k.use !== 'sig') return false;
      if (k.alg && k.alg !== header.alg) return false;
      if (header.kid && k.kid && k.kid !== header.kid) return false;
      return true;
    });

    const sigBytes = fromBase64Url(sigB64);
    const signingInput = encoder.encode(`${headerB64}.${bodyB64}`);
    let valid = false;

    for (const jwk of candidates) {
      try {
        if (header.alg === 'ES256') {
          const key = await crypto.subtle.importKey(
            'jwk',
            jwk,
            { name: 'ECDSA', namedCurve: 'P-256' },
            false,
            ['verify'],
          );
          valid = await crypto.subtle.verify(
            { name: 'ECDSA', hash: 'SHA-256' },
            key,
            sigBytes,
            signingInput,
          );
        } else {
          const key = await crypto.subtle.importKey(
            'jwk',
            jwk,
            { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
            false,
            ['verify'],
          );
          valid = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, sigBytes, signingInput);
        }
        if (valid) break;
      } catch {
        // Try next candidate JWK
      }
    }

    if (!valid) return null;

    const payload = JSON.parse(decoder.decode(fromBase64Url(bodyB64))) as Record<string, unknown>;
    const nowSec = Math.floor(Date.now() / 1000);
    if (typeof payload.exp !== 'number' || payload.exp < nowSec) return null;
    return payload;
  } catch {
    return null;
  }
}

export async function signGuestToken(
  payload: Omit<VerifiedIdentity, 'iat' | 'exp'>,
  secret: string,
  ttlSeconds = 60 * 60 * 24 * 7,
): Promise<string> {
  const nowSec = Math.floor(Date.now() / 1000);
  const fullPayload: VerifiedIdentity = {
    ...payload,
    tier: 'guest',
    iat: nowSec,
    exp: nowSec + ttlSeconds,
  };
  const headerB64 = toBase64Url(encoder.encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })));
  const bodyB64 = toBase64Url(encoder.encode(JSON.stringify(fullPayload)));
  const signingInput = `${headerB64}.${bodyB64}`;

  const key = await importHmacKey(secret);
  const sigBuffer = await crypto.subtle.sign('HMAC', key, encoder.encode(signingInput));
  const sigB64 = toBase64Url(new Uint8Array(sigBuffer));
  return `${signingInput}.${sigB64}`;
}

/**
 * Verifies ArenaVerse Guest HMAC-SHA256 JWT.
 * Always forces tier = 'guest' so a Guest secret can never mint a Ranked user identity.
 */
export async function verifyToken(token: string, secret: string): Promise<VerifiedIdentity | null> {
  const payload = await verifyHs256Payload(token, secret);
  if (!payload) return null;
  if (typeof payload.playerId !== 'string' || typeof payload.nickname !== 'string') return null;

  const nowSec = Math.floor(Date.now() / 1000);
  return {
    playerId: payload.playerId,
    nickname: payload.nickname,
    avatarConfig: typeof payload.avatarConfig === 'string' ? payload.avatarConfig : '{}',
    locale: payload.locale === 'en' ? 'en' : 'id',
    tier: 'guest',
    iat: typeof payload.iat === 'number' ? payload.iat : nowSec,
    exp: payload.exp as number,
  };
}

/**
 * Verifies a Supabase Auth JWT (HS256 via secret, or ES256/RS256 via JWKS when SUPABASE_URL is set)
 * and promotes the identity to tier = 'user'.
 */
export async function verifySupabaseJwt(
  token: string,
  jwtSecret?: string,
  fallback?: TokenFallbackMeta,
  supabaseUrl?: string,
): Promise<VerifiedIdentity | null> {
  const parts = decodeJwtParts(token);
  if (!parts) return null;

  let payload: Record<string, unknown> | null = null;
  if (parts.header.alg === 'HS256' && jwtSecret) {
    payload = await verifyHs256Payload(token, jwtSecret);
  } else if ((parts.header.alg === 'ES256' || parts.header.alg === 'RS256') && supabaseUrl) {
    payload = await verifyJwksPayload(token, supabaseUrl);
  }
  if (!payload) return null;
  if (typeof payload.sub !== 'string' || !payload.sub) return null;

  const userMeta =
    payload.user_metadata && typeof payload.user_metadata === 'object'
      ? (payload.user_metadata as Record<string, unknown>)
      : {};
  const email = typeof payload.email === 'string' ? payload.email : '';
  const emailPrefix = email.includes('@') ? email.split('@')[0] : '';

  const rawNick =
    (fallback?.nickname && fallback.nickname.trim()) ||
    (typeof userMeta.nickname === 'string' && userMeta.nickname.trim()) ||
    emailPrefix ||
    'Player';

  const avatarConfig =
    (fallback?.avatarConfig && fallback.avatarConfig.trim()) ||
    (userMeta.avatar_config ? JSON.stringify(userMeta.avatar_config) : '{}');

  const locale: 'id' | 'en' =
    userMeta.locale === 'en' || fallback?.locale === 'en' ? 'en' : 'id';

  const nowSec = Math.floor(Date.now() / 1000);
  return {
    playerId: payload.sub,
    nickname: rawNick.slice(0, 24),
    avatarConfig,
    locale,
    tier: 'user',
    iat: typeof payload.iat === 'number' ? payload.iat : nowSec,
    exp: payload.exp as number,
  };
}

export async function verifyAnyToken(
  token: string,
  env: Pick<Env, 'GUEST_JWT_SECRET' | 'SUPABASE_JWT_SECRET' | 'SUPABASE_URL'>,
  fallback?: TokenFallbackMeta,
): Promise<VerifiedIdentity | null> {
  const guest = await verifyToken(token, env.GUEST_JWT_SECRET);
  if (guest) return guest;
  if (env.SUPABASE_JWT_SECRET || env.SUPABASE_URL) {
    return verifySupabaseJwt(token, env.SUPABASE_JWT_SECRET, fallback, env.SUPABASE_URL);
  }
  return null;
}

export function extractBearerToken(req: Request): string | null {
  const auth = req.headers.get('Authorization');
  if (!auth?.startsWith('Bearer ')) return null;
  return auth.slice(7).trim() || null;
}
