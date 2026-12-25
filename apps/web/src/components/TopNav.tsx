'use client';

import React, { useEffect, useState } from 'react';
import { BRAND } from '@arenaverse/config';
import { Avatar, sfx } from '@arenaverse/ui';
import { Volume2, VolumeX, Gamepad2 } from 'lucide-react';
import { useSession } from '@/lib/session';

export type NavTab = 'lobby' | 'public' | 'leaderboard' | 'friends';

export interface TopNavProps {
  activeTab?: NavTab;
  onTabChange?: (tab: NavTab) => void;
  onOpenProfile: () => void;
  showTabs?: boolean;
}

export function TopNav({ activeTab = 'lobby', onTabChange, onOpenProfile, showTabs = true }: TopNavProps) {
  const { nickname, avatar, locale, tier, setLocale, t } = useSession();
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    setMuted(sfx.isMuted());
  }, []);

  const handleToggleMute = () => {
    setMuted(sfx.toggleMute());
  };

  return (
    <header className="av-nav">
      <div className="av-container av-nav-inner">
        <a href="/" className="av-brand" id="nav-brand-home">
          <span className="av-brand-mark" aria-hidden="true">
            <Gamepad2 size={20} strokeWidth={2.4} />
          </span>
          <span>{BRAND.name}</span>
        </a>

        {showTabs && onTabChange && (
          <nav className="av-nav-tabs" aria-label="Main navigation">
            <button
              id="nav-tab-lobby"
              type="button"
              className="av-nav-tab"
              data-active={activeTab === 'lobby'}
              onClick={() => {
                sfx.click();
                onTabChange('lobby');
              }}
            >
              {t('nav.lobby')}
            </button>
            <button
              id="nav-tab-public"
              type="button"
              className="av-nav-tab"
              data-active={activeTab === 'public'}
              onClick={() => {
                sfx.click();
                onTabChange('public');
              }}
            >
              {t('nav.publicRooms')}
            </button>
            <button
              id="nav-tab-leaderboard"
              type="button"
              className="av-nav-tab"
              data-active={activeTab === 'leaderboard'}
              onClick={() => {
                sfx.click();
                onTabChange('leaderboard');
              }}
            >
              {t('nav.leaderboard')}
            </button>
            <button
              id="nav-tab-friends"
              type="button"
              className="av-nav-tab"
              data-active={activeTab === 'friends'}
              onClick={() => {
                sfx.click();
                onTabChange('friends');
              }}
            >
              {t('nav.friends')}
            </button>
          </nav>
        )}

        <div className="av-nav-right">
          <div className="av-lang-toggle" role="group" aria-label="Language">
            <button
              id="lang-btn-id"
              type="button"
              className="av-lang-btn"
              data-active={locale === 'id'}
              onClick={() => {
                sfx.click();
                setLocale('id');
              }}
            >
              ID
            </button>
            <button
              id="lang-btn-en"
              type="button"
              className="av-lang-btn"
              data-active={locale === 'en'}
              onClick={() => {
                sfx.click();
                setLocale('en');
              }}
            >
              EN
            </button>
          </div>

          <button
            id="nav-mute-toggle"
            type="button"
            className="av-icon-btn"
            aria-label={muted ? t('nav.soundOff') : t('nav.soundOn')}
            title={muted ? t('nav.soundOff') : t('nav.soundOn')}
            onClick={handleToggleMute}
          >
            {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
          </button>

          <button
            id="nav-profile-btn"
            type="button"
            className="av-profile-chip"
            aria-label={t('nav.editProfile')}
            title={tier === 'user' ? t('nav.accountUser') : t('nav.accountGuest')}
            onClick={() => {
              sfx.click();
              onOpenProfile();
            }}
          >
            <span style={{ position: 'relative', display: 'inline-flex' }}>
              <Avatar config={avatar} size={30} />
              {tier === 'user' && (
                <span
                  aria-hidden="true"
                  style={{
                    position: 'absolute',
                    right: -1,
                    bottom: -1,
                    width: 9,
                    height: 9,
                    borderRadius: '50%',
                    background: 'var(--av-emerald)',
                    border: '2px solid #101726',
                  }}
                />
              )}
            </span>
            <span className="av-profile-name">{nickname}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
