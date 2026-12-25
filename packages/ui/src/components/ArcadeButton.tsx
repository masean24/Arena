import React from 'react';
import { sfx } from '../sound/sfx';

export type ArcadeButtonVariant = 'primary' | 'cyan' | 'emerald' | 'danger' | 'secondary' | 'ghost';
export type ArcadeButtonSize = 'sm' | 'md' | 'lg';

export interface ArcadeButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ArcadeButtonVariant;
  size?: ArcadeButtonSize;
  silent?: boolean;
}

export function ArcadeButton({
  variant = 'primary',
  size = 'md',
  silent = false,
  className = '',
  onClick,
  ...rest
}: ArcadeButtonProps) {
  const sizeClass = size === 'sm' ? 'av-btn-sm' : size === 'lg' ? 'av-btn-lg' : '';
  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (!silent && !rest.disabled) sfx.click();
    onClick?.(e);
  };

  return (
    <button
      type={rest.type ?? 'button'}
      className={`av-btn av-btn-${variant} ${sizeClass} ${className}`.trim()}
      onClick={handleClick}
      {...rest}
    />
  );
}
