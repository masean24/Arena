import { describe, expect, it } from 'vitest';
import { signGuestToken, verifyAnyToken, verifySupabaseJwt, verifyToken } from './auth';

const GUEST_SECRET = 'test-guest-secret-key-123';
const SUPA_SECRET = 'test-supabase-jwt-secret-456';

function toBase64Url(str: string): string {
  return Buffer.from(str, 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

async function signRawHs256(payload: Record<string, unknown>, secret: string): Promise<string> {
  const headerB64 = toBase64Url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const bodyB64 = toBase64Url(JSON.stringify(payload));
  const input = `${headerB64}.${bodyB64}`;
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(input)));
  const sigB64 = Buffer.from(sig)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  return `${input}.${sigB64}`;
}

describe('realtime auth', () => {
  it('verifies guest JWT and forces tier to guest even if payload claims user', async () => {
    const token = await signRawHs256(
      {
        playerId: 'g_fake1234',
        nickname: 'SneakyGuest',
        tier: 'user',
        exp: Math.floor(Date.now() / 1000) + 3600,
      },
      GUEST_SECRET,
    );
    const verified = await verifyToken(token, GUEST_SECRET);
    expect(verified).not.toBeNull();
    expect(verified?.tier).toBe('guest');
    expect(verified?.playerId).toBe('g_fake1234');
  });

  it('signs and verifies guest token via signGuestToken', async () => {
    const token = await signGuestToken(
      { playerId: 'g_123456', nickname: 'Budi', avatarConfig: '{}', locale: 'id', tier: 'guest' },
      GUEST_SECRET,
    );
    const verified = await verifyAnyToken(token, {
      GUEST_JWT_SECRET: GUEST_SECRET,
      SUPABASE_JWT_SECRET: SUPA_SECRET,
    });
    expect(verified?.playerId).toBe('g_123456');
    expect(verified?.tier).toBe('guest');
  });

  it('verifies Supabase HS256 JWT as tier user with fallback metadata', async () => {
    const supaJwt = await signRawHs256(
      {
        sub: '11111111-2222-3333-4444-555555555555',
        email: 'sari@example.com',
        user_metadata: { locale: 'en' },
        exp: Math.floor(Date.now() / 1000) + 3600,
      },
      SUPA_SECRET,
    );
    const verified = await verifyAnyToken(
      supaJwt,
      { GUEST_JWT_SECRET: GUEST_SECRET, SUPABASE_JWT_SECRET: SUPA_SECRET },
      { nickname: 'SariPro', avatarConfig: '{"shellColor":"#10D9A0"}' },
    );
    expect(verified).not.toBeNull();
    expect(verified?.tier).toBe('user');
    expect(verified?.playerId).toBe('11111111-2222-3333-4444-555555555555');
    expect(verified?.nickname).toBe('SariPro');
    expect(verified?.locale).toBe('en');
  });

  it('rejects tampered and expired tokens', async () => {
    const expired = await signRawHs256(
      { sub: 'u1', exp: Math.floor(Date.now() / 1000) - 60 },
      SUPA_SECRET,
    );
    expect(await verifySupabaseJwt(expired, SUPA_SECRET)).toBeNull();

    const wrongSecret = await signRawHs256(
      { sub: 'u1', exp: Math.floor(Date.now() / 1000) + 3600 },
      'wrong-secret',
    );
    expect(await verifySupabaseJwt(wrongSecret, SUPA_SECRET)).toBeNull();
  });

  it('prefers non-empty fallback nickname over stale user_metadata nickname', async () => {
    const supaJwt = await signRawHs256(
      {
        sub: 'aaaa1111-2222-3333-4444-555555555555',
        email: 'budi@example.com',
        user_metadata: { nickname: 'OldNick', locale: 'id' },
        exp: Math.floor(Date.now() / 1000) + 3600,
      },
      SUPA_SECRET,
    );

    const updated = await verifyAnyToken(
      supaJwt,
      { GUEST_JWT_SECRET: GUEST_SECRET, SUPABASE_JWT_SECRET: SUPA_SECRET },
      { nickname: '  FreshNick  ' },
    );
    expect(updated?.nickname).toBe('FreshNick');

    const whitespaceFallback = await verifyAnyToken(
      supaJwt,
      { GUEST_JWT_SECRET: GUEST_SECRET, SUPABASE_JWT_SECRET: SUPA_SECRET },
      { nickname: '   ' },
    );
    expect(whitespaceFallback?.nickname).toBe('OldNick');
  });

  it('verifies Supabase ES256 JWT via cached JWKS endpoint', async () => {
    const pair = (await crypto.subtle.generateKey(
      { name: 'ECDSA', namedCurve: 'P-256' },
      true,
      ['sign', 'verify'],
    )) as CryptoKeyPair;
    const pubJwk = await crypto.subtle.exportKey('jwk', pair.publicKey);
    const headerB64 = toBase64Url(JSON.stringify({ alg: 'ES256', typ: 'JWT', kid: 'kid-1' }));
    const bodyB64 = toBase64Url(
      JSON.stringify({
        sub: 'bbbb1111-2222-3333-4444-555555555555',
        user_metadata: { nickname: 'MetaNick' },
        exp: Math.floor(Date.now() / 1000) + 3600,
      }),
    );
    const input = `${headerB64}.${bodyB64}`;
    const sig = new Uint8Array(
      await crypto.subtle.sign(
        { name: 'ECDSA', hash: 'SHA-256' },
        pair.privateKey,
        new TextEncoder().encode(input),
      ),
    );
    const sigB64 = Buffer.from(sig)
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
    const esJwt = `${input}.${sigB64}`;

    const origFetch = globalThis.fetch;
    let fetchCount = 0;
    globalThis.fetch = (async (url: string | URL | Request) => {
      if (String(url).includes('/auth/v1/.well-known/jwks.json')) {
        fetchCount += 1;
        return new Response(
          JSON.stringify({ keys: [{ ...pubJwk, kid: 'kid-1', alg: 'ES256', use: 'sig' }] }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      throw new Error(`Unexpected fetch: ${String(url)}`);
    }) as typeof fetch;

    try {
      const env = {
        GUEST_JWT_SECRET: GUEST_SECRET,
        SUPABASE_URL: 'https://jwks-test.supabase.co',
      };
      const first = await verifyAnyToken(esJwt, env, { nickname: 'LiveNick' });
      const second = await verifyAnyToken(esJwt, env);
      expect(first?.tier).toBe('user');
      expect(first?.playerId).toBe('bbbb1111-2222-3333-4444-555555555555');
      expect(first?.nickname).toBe('LiveNick');
      expect(second?.nickname).toBe('MetaNick');
      expect(fetchCount).toBe(1);
    } finally {
      globalThis.fetch = origFetch;
    }
  });
});
