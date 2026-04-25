import React, { useState } from 'react';
import { User } from 'firebase/auth';
import { ChevronRight, Type, CheckCircle2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useTheme } from '../../ThemeContext';
import { motion, AnimatePresence } from 'framer-motion';

const FONTS = [
  { id: 'default', name: 'الخط الافتراضي (Inter)', classStr: 'font-sans' },
  { id: 'cairo', name: 'كايرو (Cairo)', classStr: 'font-cairo' },
  { id: 'tajawal', name: 'تجوال (Tajawal)', classStr: 'font-tajawal' },
  { id: 'almarai', name: 'المراعي (Almarai)', classStr: 'font-almarai' },
  { id: 'readex', name: 'ريدكس برو (Readex)', classStr: 'font-readex' },
  { id: 'ibm-plex', name: 'اي بي ام سنس (IBM Plex)', classStr: 'font-ibm-plex' },
];

export default function FontSettings({ user }: { user: User }) {
  const navigate = useNavigate();
  const { font, setFont } = useTheme();
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle');

  const handleFontSelect = (fId: any) => {
    setSaveStatus('saving');
    setFont(fId);
    setTimeout(() => {
       setSaveStatus('saved');
       setTimeout(() => setSaveStatus('idle'), 2000);
    }, 500);
  };

  return (
    <div className="flex-1 overflow-y-auto mb-20 md:mb-0 relative">
      {/* Header */}
      <div className="sticky top-0 z-40 bg-[var(--bg-primary)]/80 backdrop-blur-xl border-b border-[var(--border-color)] px-4 py-4 flex items-center gap-4">
        <button onClick={() => navigate(-1)} className="p-2 bg-[var(--bg-secondary)] rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors">
          <ChevronRight className="w-5 h-5" />
        </button>
        <h1 className="text-xl font-black text-[var(--text-primary)]">خط التطبيق</h1>
        
        <div className="mr-auto">
          <AnimatePresence>
            {saveStatus !== 'idle' && (
              <motion.div 
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.8 }}
                className={`flex items-center gap-2 ${saveStatus === 'saving' ? 'text-[var(--brand-400)]' : 'text-emerald-500'}`}
              >
                {saveStatus === 'saving' ? (
                  <div className="w-5 h-5 border-2 border-current border-t-transparent rounded-full animate-spin" />
                ) : (
                  <CheckCircle2 className="w-5 h-5" />
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      <div className="max-w-2xl mx-auto p-4 space-y-6 mt-4">

        <div className="bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-3xl p-6 text-center shadow-sm">
           <div className="w-16 h-16 mx-auto bg-amber-500/20 text-amber-500 rounded-full flex items-center justify-center mb-4">
              <Type className="w-8 h-8" />
           </div>
           <h2 className="text-lg font-bold text-[var(--text-primary)] mb-2">معاينة الخط</h2>
           <p className="text-[var(--text-secondary)] leading-relaxed p-4 bg-[var(--bg-tertiary)] rounded-2xl mx-4">
             هذا النص لمعاينة شكل الخط المختار قبل اعتماده. التطبيق سيدعم اللغة العربية بشكل مثالي مهما كان اختيارك.
           </p>
        </div>

        <div className="space-y-3">
          {FONTS.map((f) => (
            <button
              key={f.id}
              onClick={() => handleFontSelect(f.id)}
              className={`w-full flex items-center justify-between p-5 rounded-2xl transition-all ${
                font === f.id
                  ? 'bg-[var(--brand-500)]/10 border-2 border-[var(--brand-500)]'
                  : 'bg-[var(--bg-secondary)] border-2 border-transparent hover:border-[var(--border-color)]'
              }`}
            >
              <div className="flex items-center gap-4">
                <div className={`w-6 h-6 rounded-full border-2 flex items-center justify-center ${font === f.id ? 'border-[var(--brand-500)]' : 'border-[var(--text-secondary)]'}`}>
                   {font === f.id && <div className="w-3 h-3 bg-[var(--brand-500)] rounded-full" />}
                </div>
                <span className={`text-lg ${f.classStr} ${font === f.id ? 'text-[var(--brand-500)] font-bold' : 'text-[var(--text-primary)]'}`}>
                  {f.name}
                </span>
              </div>
            </button>
          ))}
        </div>

      </div>
    </div>
  );
}
