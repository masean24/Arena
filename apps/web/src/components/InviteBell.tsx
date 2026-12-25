'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getGameById } from '@arenaverse/config';
import { getSupabaseBrowserClient } from '@arenaverse/db/client';
import { ArcadeButton, sfx } from '@arenaverse/ui';
import { Bell, Check, X } from 'lucide-react';
import { useSession } from '@/lib/session';

interface RoomInviteItem {
  id: number;
  room_code: string;
  game_id: string;
  status: string;
  created_at: string;
  expires_at: string;
  sender?: { nickname?: string; username?: string } | Array<{ nickname?: string; username?: string }> | null;
}

export function InviteBell() {
  const router = useRouter();
  const { playerId, tier, supabaseEnabled, locale, t } = useSession();
  const [open, setOpen] = useState(false);
  const [invites, setInvites] = useState<RoomInviteItem[]>([]);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  const loadInvites = useCallback(async () => {
    if (tier !== 'user' || !supabaseEnabled) {
      setInvites([]);
      return;
    }
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    const { data, error } = await supabase
      .from('room_invites')
      .select('id, room_code, game_id, status, created_at, expires_at, sender:profiles!room_invites_sender_id_fkey(nickname, username)')
      .eq('recipient_id', playerId)
      .eq('status', 'pending')
      .gt('expires_at', new Date().toISOString())
      .order('created_at', { ascending: false })
      .limit(10);

    if (!error && data) {
      setInvites(data as unknown as RoomInviteItem[]);
    }
  }, [playerId, supabaseEnabled, tier]);

  useEffect(() => {
    if (tier !== 'user' || !supabaseEnabled) return;
    loadInvites();
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;

    const channel = supabase
      .channel(`room_invites_${playerId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'room_invites',
          filter: `recipient_id=eq.${playerId}`,
        },
        () => {
          sfx.emote();
          loadInvites();
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel).catch(() => undefined);
    };
  }, [loadInvites, playerId, supabaseEnabled, tier]);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [open]);

  if (tier !== 'user' || !supabaseEnabled) return null;

  const handleRespond = async (invite: RoomInviteItem, status: 'accepted' | 'dismissed') => {
    const supabase = getSupabaseBrowserClient();
    if (supabase) {
      await supabase.from('room_invites').update({ status }).eq('id', invite.id);
    }
    setInvites((prev) => prev.filter((i) => i.id !== invite.id));
    if (status === 'accepted') {
      sfx.join();
      setOpen(false);
      router.push(`/room/${invite.room_code}`);
    } else {
      sfx.click();
    }
  };

  return (
    <div ref={wrapRef} style={{ position: 'relative' }}>
      <button
        id="nav-invite-bell"
        type="button"
        className="av-icon-btn"
        aria-label={t('nav.invites')}
        title={t('nav.invites')}
        onClick={() => {
          sfx.click();
          setOpen((v) => !v);
        }}
      >
        <Bell size={17} />
        {invites.length > 0 && <span className="av-bell-badge tabular">{invites.length}</span>}
      </button>

      {open && (
        <div className="av-invite-popover" role="region" aria-label={t('nav.invites')}>
          <div style={{ fontWeight: 700, fontSize: '0.84rem', marginBottom: 8 }}>{t('nav.invites')}</div>
          {invites.length === 0 ? (
            <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--av-text-dim)' }}>
              {t('nav.noInvites')}
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {invites.map((inv) => {
                const senderObj = Array.isArray(inv.sender) ? inv.sender[0] : inv.sender;
                const game = getGameById(inv.game_id);
                return (
                  <div key={inv.id} className="av-invite-item">
                    <div style={{ fontSize: '0.82rem', lineHeight: 1.4 }}>
                      <strong>{senderObj?.nickname ?? 'Friend'}</strong> {t('nav.invitedYou')}{' '}
                      <span style={{ color: 'var(--av-amber)', fontWeight: 700 }}>
                        {game?.title[locale] ?? inv.game_id}
                      </span>{' '}
                      <span className="av-mini-pill tabular">{inv.room_code}</span>
                    </div>
                    <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                      <ArcadeButton
                        variant="emerald"
                        size="sm"
                        onClick={() => handleRespond(inv, 'accepted')}
                      >
                        <Check size={13} />
                        {t('nav.acceptInvite')}
                      </ArcadeButton>
                      <ArcadeButton
                        variant="ghost"
                        size="sm"
                        onClick={() => handleRespond(inv, 'dismissed')}
                      >
                        <X size={13} />
                        {t('nav.dismissInvite')}
                      </ArcadeButton>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
