'use client';

import React from 'react';
import { getGameById, getGameGuide } from '@arenaverse/config';
import { ArcadeButton } from '@arenaverse/ui';
import { BookOpen, Monitor, Smartphone, Sparkles, X } from 'lucide-react';
import { useSession } from '@/lib/session';

export interface HowToPlayModalProps {
  gameId: string | null;
  onClose: () => void;
}

export function HowToPlayModal({ gameId, onClose }: HowToPlayModalProps) {
  const { locale, t } = useSession();

  if (!gameId) return null;
  const guide = getGameGuide(gameId);
  const catalog = getGameById(gameId);
  if (!guide) return null;

  return (
    <div
      className="av-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="guide-modal-title"
      onClick={onClose}
    >
      <div className="av-modal" onClick={(e) => e.stopPropagation()}>
        <div className="av-modal-head">
          <h2 id="guide-modal-title" style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <BookOpen size={20} color="#00c2ff" />
            {t('guide.title')}: {catalog?.title[locale] ?? gameId}
          </h2>
          <button
            id="guide-modal-close-icon"
            type="button"
            className="av-icon-btn"
            onClick={onClose}
            aria-label={t('account.close')}
          >
            <X size={18} />
          </button>
        </div>

        <div className="av-guide-section">
          <div className="av-guide-label">{t('guide.objective')}</div>
          <p style={{ margin: 0, fontSize: '0.92rem', lineHeight: 1.5, color: 'var(--av-text)' }}>
            {guide.objective[locale]}
          </p>
        </div>

        <div className="av-guide-controls-grid">
          <div className="av-guide-control-box">
            <div className="av-guide-label" style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
              <Monitor size={13} />
              {t('guide.controlsDesktop')}
            </div>
            <p style={{ margin: 0, fontSize: '0.82rem', lineHeight: 1.45, color: 'var(--av-text-muted)' }}>
              {guide.controlsDesktop[locale]}
            </p>
          </div>
          <div className="av-guide-control-box">
            <div className="av-guide-label" style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
              <Smartphone size={13} />
              {t('guide.controlsMobile')}
            </div>
            <p style={{ margin: 0, fontSize: '0.82rem', lineHeight: 1.45, color: 'var(--av-text-muted)' }}>
              {guide.controlsMobile[locale]}
            </p>
          </div>
        </div>

        <div className="av-guide-section">
          <div className="av-guide-label">{t('guide.rules')}</div>
          <ul className="av-guide-list">
            {guide.rules[locale].map((rule, idx) => (
              <li key={idx}>{rule}</li>
            ))}
          </ul>
        </div>

        <div className="av-info-box av-info-box-emerald" style={{ alignItems: 'flex-start' }}>
          <Sparkles size={16} style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            <strong style={{ fontSize: '0.8rem', display: 'block', marginBottom: 2 }}>
              {t('guide.proTip')}
            </strong>
            <span style={{ fontSize: '0.84rem', lineHeight: 1.45 }}>{guide.tip[locale]}</span>
          </div>
        </div>

        <div className="av-modal-footer">
          <ArcadeButton id="guide-modal-got-it-btn" type="button" variant="primary" onClick={onClose}>
            {t('guide.gotIt')}
          </ArcadeButton>
        </div>
      </div>
    </div>
  );
}
