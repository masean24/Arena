'use client';

import React, { useEffect, useState } from 'react';
import {
  AVATAR_ACCESSORIES,
  AVATAR_BACKDROPS,
  AVATAR_SHELL_COLORS,
  AVATAR_VISORS,
  ArcadeButton,
  Avatar,
  createRandomAvatar,
} from '@arenaverse/ui';
import type { AvatarConfig } from '@arenaverse/game-sdk';
import { Dices, X } from 'lucide-react';
import { useSession } from '@/lib/session';

export interface AvatarStudioModalProps {
  open: boolean;
  onClose: () => void;
  onSaved?: (nickname: string, avatar: AvatarConfig) => void;
}

export function AvatarStudioModal({ open, onClose, onSaved }: AvatarStudioModalProps) {
  const { nickname, avatar, updateProfile, t } = useSession();
  const [draftName, setDraftName] = useState(nickname);
  const [draftAvatar, setDraftAvatar] = useState<AvatarConfig>(avatar);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setDraftName(nickname);
      setDraftAvatar(avatar);
    }
  }, [open, nickname, avatar]);

  if (!open) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateProfile(draftName, draftAvatar);
      onSaved?.(draftName, draftAvatar);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="av-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="profile-modal-title">
      <div className="av-modal">
        <div className="av-modal-head">
          <h2 id="profile-modal-title">{t('profile.title')}</h2>
          <button type="button" className="av-icon-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSave}>
          <div className="av-avatar-preview-box">
            <Avatar config={draftAvatar} size={84} />
            <div style={{ flex: 1 }}>
              <label htmlFor="profile-nickname-input" style={{ display: 'block', fontSize: '0.82rem', color: 'var(--av-text-muted)', marginBottom: 6 }}>
                {t('profile.nickname')}
              </label>
              <input
                id="profile-nickname-input"
                className="av-input"
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                minLength={2}
                maxLength={18}
                required
              />
              <p style={{ margin: '6px 0 0', fontSize: '0.76rem', color: 'var(--av-text-dim)' }}>
                {t('profile.nicknameHint')}
              </p>
            </div>
          </div>

          <div className="av-field">
            <label>{t('profile.shellColor')}</label>
            <div className="av-swatch-row">
              {AVATAR_SHELL_COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  className="av-swatch"
                  data-active={draftAvatar.shellColor === color}
                  style={{ backgroundColor: color }}
                  aria-label={color}
                  onClick={() => setDraftAvatar({ ...draftAvatar, shellColor: color })}
                />
              ))}
            </div>
          </div>

          <div className="av-field">
            <label>{t('profile.visorStyle')}</label>
            <div className="av-filter-bar">
              {AVATAR_VISORS.map((visor) => (
                <button
                  key={visor}
                  type="button"
                  className="av-chip"
                  data-active={draftAvatar.visorStyle === visor}
                  onClick={() => setDraftAvatar({ ...draftAvatar, visorStyle: visor })}
                >
                  {t(`profile.visor${visor[0].toUpperCase()}${visor.slice(1)}`)}
                </button>
              ))}
            </div>
          </div>

          <div className="av-field">
            <label>{t('profile.accessory')}</label>
            <div className="av-filter-bar">
              {AVATAR_ACCESSORIES.map((acc) => (
                <button
                  key={acc}
                  type="button"
                  className="av-chip"
                  data-active={draftAvatar.accessory === acc}
                  onClick={() => setDraftAvatar({ ...draftAvatar, accessory: acc })}
                >
                  {t(`profile.acc${acc[0].toUpperCase()}${acc.slice(1)}`)}
                </button>
              ))}
            </div>
          </div>

          <div className="av-field">
            <label>{t('profile.backdrop')}</label>
            <div className="av-swatch-row">
              {AVATAR_BACKDROPS.map((color) => (
                <button
                  key={color}
                  type="button"
                  className="av-swatch"
                  data-active={draftAvatar.backdrop === color}
                  style={{ backgroundColor: color }}
                  aria-label={color}
                  onClick={() => setDraftAvatar({ ...draftAvatar, backdrop: color })}
                />
              ))}
            </div>
          </div>

          <div className="av-modal-footer" style={{ flexWrap: 'wrap', justifyContent: 'space-between' }}>
            <a
              href="/profile"
              className="av-btn av-btn-ghost av-btn-sm"
              style={{ textDecoration: 'none' }}
            >
              {t('profilePage.viewProfile')}
            </a>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <ArcadeButton
                type="button"
                variant="secondary"
                onClick={() => setDraftAvatar(createRandomAvatar())}
              >
                <Dices size={16} />
                {t('profile.randomize')}
              </ArcadeButton>
              <ArcadeButton type="button" variant="ghost" onClick={onClose}>
                {t('profile.cancel')}
              </ArcadeButton>
              <ArcadeButton id="profile-save-btn" type="submit" variant="primary" disabled={saving}>
                {t('profile.save')}
              </ArcadeButton>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
