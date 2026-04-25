import React from 'react';

// Simplified emoji utility to use native system emojis only
export const EMOJI_MAP: Record<string, string> = {};

export const getFluentEmojiUrl = (name: string, type: 'Animated' | '3D' = 'Animated') => {
  return '';
};

export const AnimatedEmoji = ({ emoji }: { emoji: string, className?: string }) => {
  return <span className="inline-block align-middle mx-0.5">{emoji}</span>;
};

export const parseEmojis = (text: string) => {
  return text;
};
