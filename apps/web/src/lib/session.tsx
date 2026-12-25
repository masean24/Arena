'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  BRAND,
  sanitizeNickname,
  t as translate,
  type SupportedLocale,
} from '@arenaverse/config';
import type { AvatarConfig, GuestAuthResponse } from '@arenaverse/game-sdk';
import { DEFAULT_AVATAR, parseAvatar, serializeAvatar } from '@arenaverse/ui';
import { checkEdgeHealth, getRealtimeHttpUrl } from './realtime-client';

const STORAGE_KEY = 'arenaverse_profile_v1';

interface StoredProfile {
  playerId: string;
  nickname: string;
  avatar: AvatarConfig;
  locale: SupportedLocale;
  token?: string;
}

export interface EdgeStatus {
  online: boolean;
  region: string;
  pingMs: number | null;
}

interface SessionContextValue {
  ready: boolean;
  playerId: string;
  nickname: string;
  avatar: AvatarConfig;
  avatarSerialized: string;
  locale: SupportedLocale;
  token: string | null;
  edge: EdgeStatus;
  setLocale: (locale: SupportedLocale) => void;
  updateProfile: (nickname: string, avatar: AvatarConfig) => Promise<void>;
  ensureToken: () => Promise<string>;
  t: (path: string, vars?: Record<string, string | number>) => string;
  refreshHealth: () => Promise<void>;
}

const SessionContext = createContext<SessionContextValue | null>(null);

function makeLocalId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `g_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
  }
  return `g_${Math.random().toString(36).slice(2, 18)}`;
}

function makeDefaultNickname(): string {
  const num = Math.floor(100 + Math.random() * 899);
  return `Player${num}`;
}

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [playerId, setPlayerId] = useState('g_pending');
  const [nickname, setNickname] = useState('Player');
  const [avatar, setAvatar] = useState<AvatarConfig>(DEFAULT_AVATAR);
  const [locale, setLocaleState] = useState<SupportedLocale>(BRAND.defaultLocale);
  const [token, setToken] = useState<string | null>(null);
  const [edge, setEdge] = useState<EdgeStatus>({ online: false, region: BRAND.defaultRegion, pingMs: null });

  const persist = useCallback((next: StoredProfile) => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
  }, []);

  const refreshHealth = useCallback(async () => {
    const res = await checkEdgeHealth();
    if (res) {
      setEdge({ online: true, region: res.region, pingMs: res.pingMs });
    } else {
      setEdge((prev) => ({ ...prev, online: false, pingMs: null }));
    }
  }, []);

  const mintGuestToken = useCallback(
    async (pid: string, nick: string, av: AvatarConfig, loc: SupportedLocale): Promise<string | null> => {
      try {
        const res = await fetch(`${getRealtimeHttpUrl()}/api/auth/guest`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            playerId: pid,
            nickname: nick,
            avatarConfig: serializeAvatar(av),
            locale: loc,
          }),
        });
        if (!res.ok) return null;
        const data = (await res.json()) as GuestAuthResponse;
        setToken(data.token);
        setPlayerId(data.playerId);
        setNickname(data.nickname);
        persist({
          playerId: data.playerId,
          nickname: data.nickname,
          avatar: av,
          locale: loc,
          token: data.token,
        });
        return data.token;
      } catch {
        return null;
      }
    },
    [persist],
  );

  useEffect(() => {
    let loaded: StoredProfile | null = null;
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const obj = JSON.parse(raw) as Partial<StoredProfile>;
        if (typeof obj.playerId === 'string' && typeof obj.nickname === 'string') {
          loaded = {
            playerId: obj.playerId,
            nickname: sanitizeNickname(obj.nickname, 'Player'),
            avatar: obj.avatar ? parseAvatar(JSON.stringify(obj.avatar)) : DEFAULT_AVATAR,
            locale: obj.locale === 'en' ? 'en' : 'id',
            token: typeof obj.token === 'string' ? obj.token : undefined,
          };
        }
      }
    } catch {
      loaded = null;
    }

    if (!loaded) {
      const browserLang = navigator.language?.toLowerCase().startsWith('en') ? 'en' : BRAND.defaultLocale;
      loaded = {
        playerId: makeLocalId(),
        nickname: makeDefaultNickname(),
        avatar: DEFAULT_AVATAR,
        locale: browserLang,
      };
      persist(loaded);
    }

    setPlayerId(loaded.playerId);
    setNickname(loaded.nickname);
    setAvatar(loaded.avatar);
    setLocaleState(loaded.locale);
    if (loaded.token) setToken(loaded.token);
    setReady(true);

    refreshHealth();
    const interval = window.setInterval(refreshHealth, 25_000);
    return () => window.clearInterval(interval);
  }, [persist, refreshHealth]);

  const setLocale = useCallback(
    (nextLocale: SupportedLocale) => {
      setLocaleState(nextLocale);
      persist({ playerId, nickname, avatar, locale: nextLocale, token: token ?? undefined });
      if (token) {
        mintGuestToken(playerId, nickname, avatar, nextLocale).catch(() => undefined);
      }
    },
    [avatar, mintGuestToken, nickname, persist, playerId, token],
  );

  const updateProfile = useCallback(
    async (rawNick: string, nextAvatar: AvatarConfig) => {
      const clean = sanitizeNickname(rawNick, nickname);
      setNickname(clean);
      setAvatar(nextAvatar);
      persist({ playerId, nickname: clean, avatar: nextAvatar, locale, token: token ?? undefined });
      await mintGuestToken(playerId, clean, nextAvatar, locale);
    },
    [locale, mintGuestToken, nickname, persist, playerId, token],
  );

  const ensureToken = useCallback(async (): Promise<string> => {
    if (token) return token;
    const minted = await mintGuestToken(playerId, nickname, avatar, locale);
    if (minted) return minted;
    throw new Error('REALTIME_UNAVAILABLE');
  }, [avatar, locale, mintGuestToken, nickname, playerId, token]);

  const tFn = useCallback(
    (path: string, vars?: Record<string, string | number>) => translate(locale, path, vars),
    [locale],
  );

  const value = useMemo<SessionContextValue>(
    () => ({
      ready,
      playerId,
      nickname,
      avatar,
      avatarSerialized: serializeAvatar(avatar),
      locale,
      token,
      edge,
      setLocale,
      updateProfile,
      ensureToken,
      t: tFn,
      refreshHealth,
    }),
    [avatar, edge, ensureToken, locale, nickname, playerId, ready, refreshHealth, setLocale, tFn, token, updateProfile],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionContextValue {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession must be used within SessionProvider');
  return ctx;
}
