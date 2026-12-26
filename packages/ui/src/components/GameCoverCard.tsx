import React from 'react';

export interface GameCoverCardProps {
  title: string;
  subtitle: string;
  categoryLabel: string;
  statusLabel: string;
  isLive: boolean;
  playersLabel: string;
  estimatedMinutes: string;
  art: string;
  extraTags?: string[];
  actions: React.ReactNode;
}

export function GameCoverCard({
  title,
  subtitle,
  categoryLabel,
  statusLabel,
  isLive,
  playersLabel,
  estimatedMinutes,
  art,
  extraTags = [],
  actions,
}: GameCoverCardProps) {
  return (
    <article className="av-game-card" data-live={isLive ? 'true' : 'false'}>
      <div className="av-game-card-media">
        <img src={art} alt={title} loading="eager" />
        <div className="av-game-card-scrim" />
        <div className="av-game-card-badges">
          <span className={`av-badge ${isLive ? 'av-badge-live' : 'av-badge-soon'}`}>{statusLabel}</span>
          <span className="av-badge av-badge-cat">{categoryLabel}</span>
        </div>
      </div>
      <div className="av-game-card-body">
        <div className="av-game-card-title-row">
          <h3 className="av-game-card-title">{title}</h3>
          <span className="av-game-card-meta tabular">{playersLabel}</span>
        </div>
        <p className="av-game-card-desc">{subtitle}</p>
        <div className="av-game-card-tags">
          <span>{estimatedMinutes}</span>
          {extraTags.map((tag) => (
            <span key={tag}>{tag}</span>
          ))}
        </div>
        <div className="av-game-card-actions">{actions}</div>
      </div>
    </article>
  );
}
