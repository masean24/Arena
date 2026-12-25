'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  BRAND,
  sanitizeNickname,
  t as translate,
  type SupportedLocale,
} from '@arenaverse/config';
import { getSupabaseBrowserClient, isSupabaseConfigured } from '@arenaverse/db/client';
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
  tier: 'guest' | 'user';
  email: string | null;
  supabaseEnabled: boolean;
  edge: EdgeStatus;
  setLocale: (locale: SupportedLocale) => void;
  updateProfile: (nickname: string, avatar: AvatarConfig) => Promise<void>;
  ensureToken: () => Promise<string>;
  signInWithMagicLink: (email: string) => Promise<{ ok: boolean; error?: string }>;
  signInWithGoogle: () => Promise<{ ok: boolean; error?: string }>;
  signOutAccount: () => Promise<void>;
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
  const [tier, setTier] = useState<'guest' | 'user'>('guest');
  const [email, setEmail] = useState<string | null>(null);
  const [supabaseEnabled, setSupabaseEnabled] = useState(false);
  const [edge, setEdge] = useState<EdgeStatus>({ online: false, region: BRAND.defaultRegion, pingMs: null });

  const guestProfileRef = useRef<StoredProfile | null>(null);
  const nicknameRef = useRef(nickname);
  const avatarRef = useRef(avatar);
  const localeRef = useRef(locale);
  nicknameRef.current = nickname;
  avatarRef.current = avatar;
  localeRef.current = locale;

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
        setTier('guest');
        const nextGuest: StoredProfile = {
          playerId: data.playerId,
          nickname: data.nickname,
          avatar: av,
          locale: loc,
          token: data.token,
        };
        guestProfileRef.current = nextGuest;
        persist(nextGuest);
        return data.token;
      } catch {
        return null;
      }
    },
    [persist],
  );

  const syncSupabaseProfile = useCallback(
    async (userId: string, nick: string, av: AvatarConfig, loc: SupportedLocale) => {
      const supabase = getSupabaseBrowserClient();
      if (!supabase) return;
      const safeUsernameBase = nick.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 16) || 'player';
      const username = `${safeUsernameBase}_${userId.replace(/-/g, '').slice(0, 6)}`;
      try {
        const { data: existing } = await supabase
          .from('profiles')
          .select('id, nickname, avatar_config, locale')
          .eq('id', userId)
          .maybeSingle();

        if (!existing) {
          await supabase.from('profiles').insert({
            id: userId,
            username,
            nickname: sanitizeNickname(nick, 'Player'),
            avatar_config: av,
            locale: loc,
          });
        } else {
          await supabase
            .from('profiles')
            .update({
              nickname: sanitizeNickname(nick, existing.nickname || 'Player'),
              avatar_config: av,
              locale: loc,
              updated_at: new Date().toISOString(),
            })
            .eq('id', userId);
        }
      } catch {
        // Non-fatal if profile table hasn't been migrated yet
      }
    },
    [],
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

    guestProfileRef.current = loaded;
    setPlayerId(loaded.playerId);
    setNickname(loaded.nickname);
    setAvatar(loaded.avatar);
    setLocaleState(loaded.locale);
    if (loaded.token) setToken(loaded.token);
    setReady(true);

    const configured = isSupabaseConfigured();
    setSupabaseEnabled(configured);

    let unsubscribe: (() => void) | null = null;
    if (configured) {
      const supabase = getSupabaseBrowserClient();
      if (supabase) {
        const applySession = (session: { access_token: string; user: { id: string; email?: string | null } } | null) => {
          if (session?.user) {
            setTier('user');
            setEmail(session.user.email ?? null);
            setPlayerId(session.user.id);
            setToken(session.access_token);
            syncSupabaseProfile(
              session.user.id,
              nicknameRef.current,
              avatarRef.current,
              localeRef.current,
            ).catch(() => undefined);
          } else {
            setTier('guest');
            setEmail(null);
            const g = guestProfileRef.current;
            if (g) {
              setPlayerId(g.playerId);
              setNickname(g.nickname);
              setAvatar(g.avatar);
              setToken(g.token ?? null);
            }
          }
        };

        supabase.auth.getSession().then(({ data }) => {
          if (data.session) applySession(data.session);
        });
        const { data: sub } = supabase.auth.onAuthStateChange((_event, nextSession) => {
          applySession(nextSession);
        });
        unsubscribe = () => sub.subscription.unsubscribe();
      }
    }

    refreshHealth();
    const interval = window.setInterval(refreshHealth, 25_000);
    return () => {
      window.clearInterval(interval);
      unsubscribe?.();
    };
  }, [persist, refreshHealth, syncSupabaseProfile]);

  const setLocale = useCallback(
    (nextLocale: SupportedLocale) => {
      setLocaleState(nextLocale);
      if (tier === 'user') {
        syncSupabaseProfile(playerId, nickname, avatar, nextLocale).catch(() => undefined);
        return;
      }
      const nextGuest: StoredProfile = {
        playerId,
        nickname,
        avatar,
        locale: nextLocale,
        token: token ?? undefined,
      };
      guestProfileRef.current = nextGuest;
      persist(nextGuest);
      if (token) {
        mintGuestToken(playerId, nickname, avatar, nextLocale).catch(() => undefined);
      }
    },
    [avatar, mintGuestToken, nickname, persist, playerId, syncSupabaseProfile, tier, token],
  );

  const updateProfile = useCallback(
    async (rawNick: string, nextAvatar: AvatarConfig) => {
      const clean = sanitizeNickname(rawNick, nickname);
      setNickname(clean);
      setAvatar(nextAvatar);
      if (tier === 'user') {
        await syncSupabaseProfile(playerId, clean, nextAvatar, locale);
        return;
      }
      const nextGuest: StoredProfile = {
        playerId,
        nickname: clean,
        avatar: nextAvatar,
        locale,
        token: token ?? undefined,
      };
      guestProfileRef.current = nextGuest;
      persist(nextGuest);
      await mintGuestToken(playerId, clean, nextAvatar, locale);
    },
    [locale, mintGuestToken, nickname, persist, playerId, syncSupabaseProfile, tier, token],
  );

  const ensureToken = useCallback(async (): Promise<string> => {
    if (tier === 'user') {
      const supabase = getSupabaseBrowserClient();
      if (supabase) {
        const { data } = await supabase.auth.getSession();
        if (data.session?.access_token) {
          setToken(data.session.access_token);
          return data.session.access_token;
        }
      }
      if (token) return token;
    }
    if (token) return token;
    const minted = await mintGuestToken(playerId, nickname, avatar, locale);
    if (minted) return minted;
    throw new Error('REALTIME_UNAVAILABLE');
  }, [avatar, locale, mintGuestToken, nickname, playerId, tier, token]);

  const signInWithMagicLink = useCallback(async (rawEmail: string) => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return { ok: false, error: 'SUPABASE_NOT_CONFIGURED' };
    const cleanEmail = rawEmail.trim();
    if (!cleanEmail) return { ok: false, error: 'INVALID_EMAIL' };
    const { error } = await supabase.auth.signInWithOtp({
      email: cleanEmail,
      options: {
        emailRedirectTo: typeof window !== 'undefined' ? window.location.origin : undefined,
        data: {
          nickname: nicknameRef.current,
          avatar_config: avatarRef.current,
          locale: localeRef.current,
        },
      },
    });
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  }, []);

  const signInWithGoogle = useCallback(async () => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return { ok: false, error: 'SUPABASE_NOT_CONFIGURED' };
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: typeof window !== 'undefined' ? window.location.origin : undefined,
      },
    });
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  }, []);

  const signOutAccount = useCallback(async () => {
    const supabase = getSupabaseBrowserClient();
    if (supabase) {
      await supabase.auth.signOut();
    }
    setTier('guest');
    setEmail(null);
    const g = guestProfileRef.current;
    if (g) {
      setPlayerId(g.playerId);
      setNickname(g.nickname);
      setAvatar(g.avatar);
      setToken(g.token ?? null);
    } else {
      setToken(null);
    }
  }, []);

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
      tier,
      email,
      supabaseEnabled,
      edge,
      setLocale,
      updateProfile,
      ensureToken,
      signInWithMagicLink,
      signInWithGoogle,
      signOutAccount,
      t: tFn,
      refreshHealth,
    }),
    [
      avatar,
      edge,
      email,
      ensureToken,
      locale,
      nickname,
      playerId,
      ready,
      refreshHealth,
      setLocale,
      signInWithGoogle,
      signInWithMagicLink,
      signOutAccount,
      supabaseEnabled,
      tFn,
      tier,
      token,
      updateProfile,
    ],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionContextValue {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession must be used within SessionProvider');
  return ctx;
}
