const DEFAULT_REALTIME_URL = 'http://localhost:8787';

export function getRealtimeHttpUrl(): string {
  if (typeof process !== 'undefined' && process.env.NEXT_PUBLIC_REALTIME_URL) {
    return process.env.NEXT_PUBLIC_REALTIME_URL.replace(/\/$/, '');
  }
  return DEFAULT_REALTIME_URL;
}

export function getRealtimeWsUrl(
  code: string,
  token: string,
  reconnectToken?: string | null,
  profile?: { nickname?: string; avatarConfig?: string; locale?: string },
): string {
  const base = getRealtimeHttpUrl().replace(/^http/, 'ws');
  const q = new URLSearchParams({ token });
  if (reconnectToken) q.set('reconnectToken', reconnectToken);
  if (profile?.nickname) q.set('nickname', profile.nickname);
  if (profile?.avatarConfig) q.set('avatarConfig', profile.avatarConfig);
  if (profile?.locale) q.set('locale', profile.locale);
  return `${base}/ws/room/${code.toUpperCase()}?${q.toString()}`;
}

export async function checkEdgeHealth(): Promise<{ ok: boolean; region: string; pingMs: number } | null> {
  const start = performance.now();
  try {
    const res = await fetch(`${getRealtimeHttpUrl()}/api/health`, { cache: 'no-store' });
    if (!res.ok) return null;
    const data = (await res.json()) as { ok: boolean; region: string };
    return {
      ok: Boolean(data.ok),
      region: data.region || 'apac',
      pingMs: Math.max(1, Math.round(performance.now() - start)),
    };
  } catch {
    return null;
  }
}
