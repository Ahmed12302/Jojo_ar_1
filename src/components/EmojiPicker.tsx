import React from 'react';
import EmojiPickerReact, { EmojiClickData, Theme, SuggestionMode } from 'emoji-picker-react';
import { motion } from 'motion/react';
import { X, Smile } from 'lucide-react';

interface EmojiPickerProps {
  onEmojiClick: (emojiData: EmojiClickData) => void;
  onStickerClick?: (stickerUrl: string, type: 'lottie' | 'static') => void;
  onClose: () => void;
}

export default function EmojiPicker({ onEmojiClick, onClose }: EmojiPickerProps) {
  return (
    <motion.div 
      initial={{ height: 0, opacity: 0 }}
      animate={{ height: 350, opacity: 1 }}
      exit={{ height: 0, opacity: 0 }}
      transition={{ type: 'spring', damping: 25, stiffness: 200 }}
      className="w-full bg-slate-900 border-t border-white/10 flex flex-col overflow-hidden z-20"
    >
      <div className="bg-slate-800 px-3 py-2 flex justify-between items-center border-b border-white/5">
        <div className="flex items-center gap-2">
          <span className="text-xs font-black text-slate-400 uppercase tracking-widest">الايموجي</span>
        </div>
        <button 
          onClick={onClose} 
          className="flex items-center gap-2 px-4 py-1.5 bg-emerald-500/10 text-emerald-500 rounded-full text-xs font-black hover:bg-emerald-500/20 transition-colors"
        >
          <Smile className="w-4 h-4" /> العودة للوحة المفاتيح
        </button>
      </div>
      <div className="flex-1 overflow-hidden">
        <EmojiPickerReact 
          onEmojiClick={onEmojiClick}
          theme={Theme.DARK}
          lazyLoadEmojis={true}
          suggestedEmojisMode={SuggestionMode.RECENT}
          width="100%"
          height="100%"
          searchDisabled={true}
          skinTonesDisabled={true}
          previewConfig={{ showPreview: false }}
        />
      </div>
    </motion.div>
  );
}
