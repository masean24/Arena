import React from 'react';

export interface EmoteBurstProps {
  text: string;
  nonce: number;
}

export function EmoteBurst({ text, nonce }: EmoteBurstProps) {
  return (
    <span key={nonce} className="av-emote-burst" aria-live="polite">
      {text}
    </span>
  );
}
