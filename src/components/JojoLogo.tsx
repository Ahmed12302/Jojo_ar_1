import React from 'react';

export const JojoLogo = ({ className = "w-10 h-10" }: { className?: string }) => (
  <div className={`${className} flex items-center justify-center bg-gradient-to-br from-brand-400 to-brand-600 rounded-xl shadow-lg shadow-brand-500/20`}>
    <span className="text-white font-logo text-xs tracking-tighter leading-none select-none">JOJO</span>
  </div>
);
