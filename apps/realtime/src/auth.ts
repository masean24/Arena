import type { VerifiedIdentity } from './env';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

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

async function importHmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
    'verify',
  ]);
}

export async function signGuestToken(
  payload: Omit<VerifiedIdentity, 'iat' | 'exp'>,
  secret: string,
  ttlSeconds = 60 * 60 * 24 * 7,
): Promise<string> {
  const nowSec = Math.floor(Date.now() / 1000);
  const fullPayload: VerifiedIdentity = {
    ...payload,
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

export async function verifyToken(token: string, secret: string): Promise<VerifiedIdentity | null> {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [headerB64, bodyB64, sigB64] = parts;

  try {
    const key = await importHmacKey(secret);
    const sigBytes = fromBase64Url(sigB64);
    const signingInput = `${headerB64}.${bodyB64}`;
    const valid = await crypto.subtle.verify(
      'HMAC',
      key,
      sigBytes,
      encoder.encode(signingInput),
    );
    if (!valid) return null;

    const payload = JSON.parse(decoder.decode(fromBase64Url(bodyB64))) as Partial<VerifiedIdentity>;
    const nowSec = Math.floor(Date.now() / 1000);
    if (typeof payload.exp !== 'number' || payload.exp < nowSec) return null;
    if (typeof payload.playerId !== 'string' || typeof payload.nickname !== 'string') return null;

    return {
      playerId: payload.playerId,
      nickname: payload.nickname,
      avatarConfig: typeof payload.avatarConfig === 'string' ? payload.avatarConfig : '{}',
      locale: payload.locale === 'en' ? 'en' : 'id',
      tier: payload.tier === 'user' ? 'user' : 'guest',
      iat: typeof payload.iat === 'number' ? payload.iat : nowSec,
      exp: payload.exp,
    };
  } catch {
    return null;
  }
}

export function extractBearerToken(req: Request): string | null {
  const auth = req.headers.get('Authorization');
  if (!auth?.startsWith('Bearer ')) return null;
  return auth.slice(7).trim() || null;
}
