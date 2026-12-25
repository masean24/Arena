'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getGameById } from '@arenaverse/config';
import type { PublicRoomSummary } from '@arenaverse/game-sdk';
import { ArcadeButton, Avatar, sfx } from '@arenaverse/ui';
import { ArrowRight, ShieldCheck, Users } from 'lucide-react';
import { TopNav } from '@/components/TopNav';
import { AvatarStudioModal } from '@/components/AvatarStudioModal';
import { AccountUpgradeModal } from '@/components/AccountUpgradeModal';
import { useSession } from '@/lib/session';

export function JoinRoomClient({
  code,
  initialRoom,
}: {
  code: string;
  initialRoom: PublicRoomSummary | null;
}) {
  const router = useRouter();
  const { ready, nickname, avatar, locale, tier, updateProfile, t } = useSession();
  const [nameDraft, setNameDraft] = useState(nickname);
  const [nameInitialized, setNameInitialized] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);

  useEffect(() => {
    if (ready && !nameInitialized) {
      setNameDraft(nickname);
      setNameInitialized(true);
    }
  }, [nameInitialized, nickname, ready]);

  const game = initialRoom ? getGameById(initialRoom.gameId) : undefined;
  const isRanked = initialRoom?.mode === 'ranked';
  const rankedNeedsAuth = isRanked && tier !== 'user';

  const handleEnter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!initialRoom) return;
    if (rankedNeedsAuth) {
      sfx.click();
      setAccountOpen(true);
      return;
    }
    if (nameDraft.trim().length >= 2 && nameDraft.trim() !== nickname) {
      await updateProfile(nameDraft.trim(), avatar);
    }
    sfx.join();
    router.push(`/room/${code}`);
  };

  return (
    <div className="av-shell">
      <TopNav showTabs={false} onOpenProfile={() => setProfileOpen(true)} />
      <main className="av-join-wrap">
        <div className="av-join-card">
          <p style={{ margin: '0 0 8px', color: 'var(--av-amber)', fontSize: '0.84rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em' }}>
            {t('join.invited')}
          </p>
          <div className="av-room-code-pill" style={{ display: 'inline-block', fontSize: '1.85rem', marginBottom: 16 }}>
            {code}
          </div>

          {initialRoom ? (
            <>
              <h1 style={{ margin: '0 0 8px', fontFamily: 'var(--av-font-display)', fontSize: '1.5rem' }}>
                {game?.title[locale] ?? initialRoom.gameId}
              </h1>
              <p style={{ margin: '0 0 20px', color: 'var(--av-text-muted)', fontSize: '0.92rem' }}>
                <Users size={15} style={{ verticalAlign: '-3px', marginRight: 5 }} />
                {t('join.seats', { count: initialRoom.playerCount, max: initialRoom.maxPlayers })} ·{' '}
                {t('browser.hostBy', { name: initialRoom.hostNickname })}
              </p>
              {rankedNeedsAuth && (
                <div className="av-info-box" style={{ textAlign: 'left', marginBottom: 16 }}>
                  {t('join.rankedAccountNote')}
                </div>
              )}
            </>
          ) : (
            <p style={{ margin: '0 0 20px', color: 'var(--av-text-muted)', fontSize: '0.92rem' }}>
              {t('join.roomNotFound')}
            </p>
          )}

          <form onSubmit={handleEnter} style={{ display: 'flex', flexDirection: 'column', gap: 14, textAlign: 'left' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <Avatar config={avatar} size={56} />
              <div style={{ flex: 1 }}>
                <label htmlFor="join-nickname-input" style={{ display: 'block', fontSize: '0.8rem', color: 'var(--av-text-muted)', marginBottom: 5 }}>
                  {t('profile.nickname')}
                </label>
                <input
                  id="join-nickname-input"
                  className="av-input"
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  maxLength={18}
                  minLength={2}
                  disabled={!initialRoom}
                />
              </div>
            </div>

            {rankedNeedsAuth ? (
              <ArcadeButton id="join-upgrade-btn" type="submit" variant="primary" size="lg">
                <ShieldCheck size={18} />
                {t('ranked.upgradeNow')}
              </ArcadeButton>
            ) : (
              <ArcadeButton
                id="join-enter-room-btn"
                type="submit"
                variant="primary"
                size="lg"
                disabled={!initialRoom}
              >
                {t('join.enterRoom')}
                <ArrowRight size={18} />
              </ArcadeButton>
            )}

            <ArcadeButton type="button" variant="ghost" onClick={() => router.push('/')}>
              {t('join.backLobby')}
            </ArcadeButton>
          </form>
        </div>
      </main>
      <AvatarStudioModal open={profileOpen} onClose={() => setProfileOpen(false)} />
      <AccountUpgradeModal open={accountOpen} onClose={() => setAccountOpen(false)} />
    </div>
  );
}
