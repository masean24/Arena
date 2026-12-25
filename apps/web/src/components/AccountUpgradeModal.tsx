'use client';

import React, { useEffect, useState } from 'react';
import { ArcadeButton, Avatar, sfx } from '@arenaverse/ui';
import { CheckCircle2, Mail, ShieldCheck, X } from 'lucide-react';
import { useSession } from '@/lib/session';

export interface AccountUpgradeModalProps {
  open: boolean;
  onClose: () => void;
}

export function AccountUpgradeModal({ open, onClose }: AccountUpgradeModalProps) {
  const {
    nickname,
    avatar,
    tier,
    email: accountEmail,
    supabaseEnabled,
    signInWithMagicLink,
    signInWithGoogle,
    t,
  } = useSession();

  const [emailInput, setEmailInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setSent(false);
      setErrorMsg(null);
      setSubmitting(false);
    }
  }, [open]);

  if (!open) return null;

  const handleMagicLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const res = await signInWithMagicLink(emailInput);
      if (res.ok) {
        sfx.join();
        setSent(true);
      } else {
        sfx.error();
        setErrorMsg(t('account.errorGeneric'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogle = async () => {
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const res = await signInWithGoogle();
      if (!res.ok) {
        sfx.error();
        setErrorMsg(t('account.errorGeneric'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="av-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="account-modal-title">
      <div className="av-modal">
        <div className="av-modal-head">
          <h2 id="account-modal-title" style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <ShieldCheck size={20} color="#10d9a0" />
            {t('account.modalTitle')}
          </h2>
          <button
            id="account-modal-close-icon"
            type="button"
            className="av-icon-btn"
            onClick={onClose}
            aria-label={t('account.close')}
          >
            <X size={18} />
          </button>
        </div>

        <p style={{ margin: '0 0 16px', fontSize: '0.9rem', lineHeight: 1.5, color: 'var(--av-text-muted)' }}>
          {t('account.modalSubtitle')}
        </p>

        <div className="av-account-preview">
          <Avatar config={avatar} size={52} />
          <div style={{ minWidth: 0 }}>
            <div style={{ fontFamily: 'var(--av-font-display)', fontWeight: 700, fontSize: '1rem' }}>
              {nickname}
            </div>
            <div style={{ fontSize: '0.79rem', color: 'var(--av-text-dim)', marginTop: 2 }}>
              {tier === 'user' && accountEmail
                ? t('account.signedInAs', { email: accountEmail })
                : t('account.preservesProfile')}
            </div>
          </div>
        </div>

        {tier === 'user' ? (
          <div className="av-info-box av-info-box-emerald">
            <CheckCircle2 size={18} />
            <span>{t('account.alreadyConnected')}</span>
          </div>
        ) : !supabaseEnabled ? (
          <div className="av-info-box" id="account-supabase-unconfigured">
            <strong>{t('account.notConfiguredTitle')}</strong>
            <p style={{ margin: '6px 0 0', fontSize: '0.84rem', lineHeight: 1.5 }}>
              {t('account.notConfiguredBody')}
            </p>
          </div>
        ) : sent ? (
          <div className="av-info-box av-info-box-emerald">
            <CheckCircle2 size={18} />
            <span>{t('account.magicLinkSent')}</span>
          </div>
        ) : (
          <form onSubmit={handleMagicLink} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="av-field" style={{ marginBottom: 0 }}>
              <label htmlFor="account-email-input">{t('account.emailLabel')}</label>
              <input
                id="account-email-input"
                type="email"
                className="av-input"
                placeholder={t('account.emailPlaceholder')}
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                required
              />
            </div>

            {errorMsg && (
              <div style={{ fontSize: '0.82rem', color: 'var(--av-coral)', fontWeight: 600 }}>
                {errorMsg}
              </div>
            )}

            <ArcadeButton id="account-magic-link-btn" type="submit" variant="primary" disabled={submitting}>
              <Mail size={16} />
              {t('account.sendMagicLink')}
            </ArcadeButton>

            <div className="av-divider-row">
              <span>{t('account.orDivider')}</span>
            </div>

            <ArcadeButton
              id="account-google-btn"
              type="button"
              variant="secondary"
              disabled={submitting}
              onClick={handleGoogle}
            >
              {t('account.continueGoogle')}
            </ArcadeButton>
          </form>
        )}

        <div className="av-modal-footer">
          <ArcadeButton id="account-modal-close-btn" type="button" variant="ghost" onClick={onClose}>
            {t('account.close')}
          </ArcadeButton>
        </div>
      </div>
    </div>
  );
}
