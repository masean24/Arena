'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getSupabaseBrowserClient } from '@arenaverse/db/client';
import type { FriendshipRecord } from '@arenaverse/db';
import { ArcadeButton, Avatar, sfx } from '@arenaverse/ui';
import {
  Check,
  Copy,
  Link2,
  LogOut,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useSession } from '@/lib/session';

export interface FriendsPanelProps {
  onOpenAccountModal: () => void;
  onCreateInviteRoom: () => Promise<string | null>;
  onToast: (msg: string) => void;
}

interface RawFriendshipRow {
  id: number;
  requester_id: string;
  addressee_id: string;
  status: 'pending' | 'accepted' | 'blocked';
  created_at: string;
  requester: {
    id: string;
    username: string;
    nickname: string;
    avatar_config: unknown;
    locale: 'id' | 'en';
  } | null;
  addressee: {
    id: string;
    username: string;
    nickname: string;
    avatar_config: unknown;
    locale: 'id' | 'en';
  } | null;
}

export function FriendsPanel({
  onOpenAccountModal,
  onCreateInviteRoom,
  onToast,
}: FriendsPanelProps) {
  const router = useRouter();
  const { playerId, username, nickname, avatar, tier, email, supabaseEnabled, signOutAccount, t } = useSession();

  const [friends, setFriends] = useState<FriendshipRecord[]>([]);
  const [pending, setPending] = useState<FriendshipRecord[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [busy, setBusy] = useState(false);

  const loadFriends = useCallback(async () => {
    if (tier !== 'user' || !supabaseEnabled) {
      setFriends([]);
      setPending([]);
      return;
    }
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;

    const { data, error } = await supabase
      .from('friendships')
      .select(
        'id, requester_id, addressee_id, status, created_at, requester:profiles!friendships_requester_id_fkey(id,username,nickname,avatar_config,locale), addressee:profiles!friendships_addressee_id_fkey(id,username,nickname,avatar_config,locale)',
      )
      .or(`requester_id.eq.${playerId},addressee_id.eq.${playerId}`)
      .order('created_at', { ascending: false });

    if (error || !data) return;

    const rows = data as unknown as RawFriendshipRow[];
    const mapped: FriendshipRecord[] = rows
      .map((row) => {
        const other = row.requester_id === playerId ? row.addressee : row.requester;
        if (!other) return null;
        return {
          id: row.id,
          requesterId: row.requester_id,
          addresseeId: row.addressee_id,
          status: row.status,
          createdAt: row.created_at,
          friend: {
            id: other.id,
            username: other.username,
            nickname: other.nickname,
            avatarConfig:
              typeof other.avatar_config === 'string'
                ? other.avatar_config
                : JSON.stringify(other.avatar_config ?? {}),
            locale: other.locale === 'en' ? 'en' : 'id',
          },
        };
      })
      .filter((x): x is FriendshipRecord => x !== null);

    setFriends(mapped.filter((m) => m.status === 'accepted'));
    setPending(mapped.filter((m) => m.status === 'pending'));
  }, [playerId, supabaseEnabled, tier]);

  useEffect(() => {
    loadFriends();
  }, [loadFriends]);

  const handleAddFriend = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = searchQuery.trim().replace(/^@/, '').toLowerCase();
    if (!clean) return;
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;

    setBusy(true);
    try {
      const { data: target, error: lookupErr } = await supabase
        .from('profiles')
        .select('id, username')
        .eq('username', clean)
        .maybeSingle();
      if (lookupErr || !target || target.id === playerId) {
        sfx.error();
        onToast(t('friends.notFound'));
        return;
      }
      const { error } = await supabase.from('friendships').insert({
        requester_id: playerId,
        addressee_id: target.id,
        status: 'pending',
      });
      if (error) {
        sfx.error();
        onToast(error.code === '23505' ? t('friends.duplicateRequest') : t('account.errorGeneric'));
        return;
      }
      sfx.join();
      setSearchQuery('');
      onToast(t('friends.requestSent'));
      await loadFriends();
    } finally {
      setBusy(false);
    }
  };

  const handleAccept = async (id: number) => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    const { error } = await supabase
      .from('friendships')
      .update({ status: 'accepted', updated_at: new Date().toISOString() })
      .eq('id', id);
    if (error) {
      sfx.error();
      onToast(t('account.errorGeneric'));
      return;
    }
    sfx.join();
    await loadFriends();
  };

  const handleDelete = async (id: number) => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    const { error } = await supabase.from('friendships').delete().eq('id', id);
    if (error) {
      sfx.error();
      onToast(t('account.errorGeneric'));
      return;
    }
    await loadFriends();
  };

  const handleCreateAndCopyInvite = async (friendId?: string) => {
    setBusy(true);
    try {
      const code = await onCreateInviteRoom();
      if (!code) return;
      const link = `${window.location.origin}/join/${code}`;
      try {
        await navigator.clipboard.writeText(link);
      } catch {
        // Ignore clipboard errors in headless mode
      }
      if (friendId && tier === 'user' && supabaseEnabled) {
        const supabase = getSupabaseBrowserClient();
        if (supabase) {
          await supabase.from('room_invites').insert({
            sender_id: playerId,
            recipient_id: friendId,
            room_code: code,
            game_id: 'warmup-blitz',
            status: 'pending',
          });
        }
      }
      sfx.join();
      onToast(t('friends.inviteCopied'));
      router.push(`/room/${code}`);
    } finally {
      setBusy(false);
    }
  };

  const handleCopyIdentity = async () => {
    const val = username ? `@${username}` : playerId;
    try {
      await navigator.clipboard.writeText(val);
    } catch {
      // Ignore clipboard errors
    }
    sfx.click();
    onToast(t('room.copied'));
  };

  return (
    <section className="av-section" style={{ paddingTop: 28 }}>
      <div className="av-section-head">
        <div>
          <h1 className="av-section-title" style={{ fontSize: '1.85rem', display: 'flex', alignItems: 'center', gap: 10 }}>
            <Users size={26} color="#00c2ff" />
            {t('friends.title')}
          </h1>
          <p style={{ margin: '6px 0 0', color: 'var(--av-text-muted)', fontSize: '0.94rem' }}>
            {t('friends.subtitle')}
          </p>
        </div>
      </div>

      {/* Account Status Card */}
      <div className="av-account-banner">
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, minWidth: 0 }}>
          <Avatar config={avatar} size={56} />
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <strong style={{ fontFamily: 'var(--av-font-display)', fontSize: '1.1rem' }}>
                {nickname}
              </strong>
              <span className={tier === 'user' ? 'av-mini-pill av-mini-pill-emerald' : 'av-mini-pill'}>
                {tier === 'user' ? t('nav.accountUser') : t('nav.accountGuest')}
              </span>
            </div>
            {username && (
              <div style={{ fontSize: '0.82rem', color: 'var(--av-cyan)', fontWeight: 700, marginTop: 2 }}>
                {t('friends.yourUsername')}: @{username}
              </div>
            )}
            <p style={{ margin: '4px 0 0', color: 'var(--av-text-muted)', fontSize: '0.86rem', lineHeight: 1.45 }}>
              {tier === 'user' && email
                ? t('account.signedInAs', { email })
                : t('friends.guestBannerBody')}
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <ArcadeButton
            id="friends-profile-btn"
            variant="secondary"
            size="sm"
            onClick={() => router.push('/profile')}
          >
            {t('profilePage.viewProfile')}
          </ArcadeButton>
          {tier === 'user' ? (
            <ArcadeButton id="friends-signout-btn" variant="secondary" size="sm" onClick={signOutAccount}>
              <LogOut size={14} />
              {t('friends.signOut')}
            </ArcadeButton>
          ) : (
            <ArcadeButton id="friends-upgrade-btn" variant="primary" size="sm" onClick={onOpenAccountModal}>
              <ShieldCheck size={15} />
              {t('friends.upgradeCta')}
            </ArcadeButton>
          )}
        </div>
      </div>

      {/* Instant Party Invite (always works for Guests & Users) */}
      <div className="av-friends-grid">
        <div className="av-surface-card">
          <h3 style={{ margin: '0 0 6px', fontFamily: 'var(--av-font-display)', fontSize: '1.08rem' }}>
            {t('friends.quickInviteTitle')}
          </h3>
          <p style={{ margin: '0 0 14px', fontSize: '0.86rem', color: 'var(--av-text-muted)', lineHeight: 1.5 }}>
            {t('friends.quickInviteDesc')}
          </p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <ArcadeButton
              id="friends-create-invite-btn"
              variant="cyan"
              size="sm"
              disabled={busy}
              onClick={() => handleCreateAndCopyInvite()}
            >
              <Link2 size={15} />
              {t('friends.createAndCopy')}
            </ArcadeButton>
            <ArcadeButton
              id="friends-copy-id-btn"
              variant="secondary"
              size="sm"
              onClick={handleCopyIdentity}
            >
              <Copy size={14} />
              {username ? t('friends.copyUsername') : t('friends.copyMyId')}
            </ArcadeButton>
          </div>
        </div>

        {/* Friend Search & Management */}
        <div className="av-surface-card">
          <h3 style={{ margin: '0 0 10px', fontFamily: 'var(--av-font-display)', fontSize: '1.08rem' }}>
            {t('friends.friendsTitle')}
          </h3>

          {tier === 'user' && supabaseEnabled ? (
            <>
              <form onSubmit={handleAddFriend} style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
                <input
                  id="friends-search-input"
                  className="av-input"
                  placeholder={t('friends.searchPlaceholder')}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
                <ArcadeButton id="friends-add-btn" type="submit" variant="emerald" size="sm" disabled={busy}>
                  <UserPlus size={15} />
                  {t('friends.addFriend')}
                </ArcadeButton>
              </form>

              {pending.length > 0 && (
                <div style={{ marginBottom: 14 }}>
                  <div style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--av-amber)', marginBottom: 6 }}>
                    {t('friends.pendingTitle')}
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {pending.map((item) => (
                      <div key={item.id} className="av-friend-row">
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                          <Avatar config={item.friend.avatarConfig} size={30} />
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>{item.friend.nickname}</div>
                            <div style={{ fontSize: '0.74rem', color: 'var(--av-text-dim)' }}>@{item.friend.username}</div>
                          </div>
                        </div>
                        <div style={{ display: 'flex', gap: 6 }}>
                          {item.addresseeId === playerId && (
                            <ArcadeButton variant="emerald" size="sm" onClick={() => handleAccept(item.id)}>
                              <Check size={14} />
                              {t('friends.accept')}
                            </ArcadeButton>
                          )}
                          <ArcadeButton variant="ghost" size="sm" onClick={() => handleDelete(item.id)}>
                            <X size={14} />
                          </ArcadeButton>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {friends.length === 0 ? (
                <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--av-text-dim)' }}>
                  {t('friends.emptyFriends')}
                </p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {friends.map((item) => (
                    <div key={item.id} className="av-friend-row">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                        <Avatar config={item.friend.avatarConfig} size={32} />
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>{item.friend.nickname}</div>
                          <div style={{ fontSize: '0.74rem', color: 'var(--av-text-dim)' }}>@{item.friend.username}</div>
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <ArcadeButton
                          variant="cyan"
                          size="sm"
                          disabled={busy}
                          onClick={() => handleCreateAndCopyInvite(item.friend.id)}
                        >
                          {t('friends.inviteRoom')}
                        </ArcadeButton>
                        <ArcadeButton
                          variant="ghost"
                          size="sm"
                          aria-label={t('friends.remove')}
                          onClick={() => handleDelete(item.id)}
                        >
                          <Trash2 size={14} />
                        </ArcadeButton>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : (
            <div style={{ fontSize: '0.86rem', color: 'var(--av-text-muted)', lineHeight: 1.5 }}>
              <p style={{ margin: '0 0 12px' }}>{t('friends.emptyFriends')}</p>
              <ArcadeButton variant="secondary" size="sm" onClick={onOpenAccountModal}>
                <ShieldCheck size={14} />
                {t('friends.upgradeCta')}
              </ArcadeButton>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
