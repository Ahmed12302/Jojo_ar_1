import React, { useState, useEffect } from 'react';
import { User } from 'firebase/auth';
import { doc, getDoc, updateDoc } from 'firebase/firestore';
import { db } from '../../firebase';
import { ChevronRight, Palette, Upload, CheckCircle2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useTheme } from '../../ThemeContext';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';

const CACHED_THEMES = [
  { id: 'slate', name: 'رمادي ليلي', color: 'bg-slate-500' },
  { id: 'dark', name: 'أسود داكن', color: 'bg-black' },
  { id: 'emerald', name: 'زمردي', color: 'bg-emerald-500' },
  { id: 'rose', name: 'وردي', color: 'bg-rose-500' },
  { id: 'violet', name: 'بنفسجي', color: 'bg-violet-500' },
  { id: 'blue', name: 'أزرق', color: 'bg-blue-500' },
  { id: 'amber', name: 'كهرماني', color: 'bg-amber-500' },
  { id: 'indigo', name: 'نيلي', color: 'bg-indigo-500' },
  { id: 'cyan', name: 'سماوي', color: 'bg-cyan-500' },
  { id: 'teal', name: 'فيروزي', color: 'bg-teal-500' },
  { id: 'fuchsia', name: 'فوشيا', color: 'bg-fuchsia-500' },
  { id: 'light', name: 'فضي فاتح', color: 'bg-slate-200' },
  { id: 'neumorphic-light', name: 'بارز فاتح', color: 'bg-[#e0e5ec]' },
  { id: 'neumorphic-dark', name: 'بارز داكن', color: 'bg-[#1a1b1e]' },
  { id: 'whatsapp-aero', name: 'واتساب إيرو', color: 'bg-[#128C7E]' },
  { id: 'gb-whatsapp', name: 'جي بي واتساب', color: 'bg-[#075E54]' },
  { id: 'whatsapp-delta-dark', name: 'ثيم متقدم مظلم', color: 'bg-[#0a0a0a]' },
  { id: 'whatsapp-delta-light', name: 'ثيم متقدم فاتح', color: 'bg-[#f2f2f7]' },
  { id: 'delta-ultra', name: 'دلتا ألترا', color: 'bg-[#1d0e26]' }
];

export default function ThemeSettings({ user }: { user: User }) {
  const navigate = useNavigate();
  const { theme, setTheme } = useTheme();
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle');

  return (
    <div className="flex-1 overflow-y-auto mb-20 md:mb-0 relative">
      {/* Header */}
      <div className="sticky top-0 z-40 bg-[var(--bg-primary)]/80 backdrop-blur-xl border-b border-[var(--border-color)] px-4 py-4 flex items-center gap-4">
        <button onClick={() => navigate(-1)} className="p-2 bg-[var(--bg-secondary)] rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors">
          <ChevronRight className="w-5 h-5" />
        </button>
        <h1 className="text-xl font-black text-[var(--text-primary)]">الثيمات والمظهر</h1>
        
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

      <div className="max-w-3xl mx-auto p-4 space-y-8 mt-4">
        
        {/* Upload Custom Theme Box */}
        <div className="bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-[2rem] p-6 text-center shadow-sm relative overflow-hidden">
           <div className="absolute inset-0 bg-gradient-to-tr from-[var(--brand-500)]/10 to-transparent pointer-events-none" />
           <div className="w-16 h-16 mx-auto bg-[var(--brand-500)]/20 text-[var(--brand-500)] rounded-full flex items-center justify-center mb-4 relative z-10">
              <Palette className="w-8 h-8" />
           </div>
           <h2 className="text-lg font-bold text-[var(--text-primary)] mb-2 relative z-10">ثيمات احترافية متقدمة</h2>
           <p className="text-sm text-[var(--text-secondary)] mb-6 relative z-10">
             اختر واجهة تعبر عنك. يمكنك أيضاً رفع ملفات الثيم للحصول على تخصيص عالي الدقة.
           </p>

           <input 
             type="file" 
             id="themeUploadInput" 
             className="hidden" 
             accept=".xml" 
             onChange={async (e) => {
               const file = e.target.files?.[0];
               if (!file) return;
               try {
                 setSaveStatus('saving');
                 const text = await file.text();
                 const { parseXmlTheme } = await import('../../utils/themeParser');
                 const parsedTheme = parseXmlTheme(text);
                 
                 localStorage.setItem('jojo-custom-colors', JSON.stringify(parsedTheme.colors));
                 
                 try {
                   const { ref, set } = await import('firebase/database');
                   const { rtdb } = await import('../../firebase');
                   await set(ref(rtdb, `users/${user.uid}/theme`), 'whatsapp-aero');
                 } catch(err) {
                    console.log("Could not sync fallback theme, continuing locally");
                 }
                 
                 setTheme('custom-delta' as any, parsedTheme.colors);
                 
                 setSaveStatus('saved');
                 toast.success('تم تطبيق الثيم المخصص بنجاح!');
                 setTimeout(() => setSaveStatus('idle'), 3000);
               } catch (err: any) {
                 setSaveStatus('idle');
                 toast.error(err.message || 'حدث خطأ أثناء تحميل ملف الثيم');
               }
               e.target.value = '';
             }}
           />
           <button 
             onClick={() => document.getElementById('themeUploadInput')?.click()}
             className="w-full relative z-10 flex items-center justify-center gap-2 p-4 bg-[var(--brand-500)] text-white hover:opacity-90 rounded-2xl transition-all font-bold text-sm shadow-xl shadow-[var(--brand-500)]/20"
           >
             <Upload className="w-5 h-5" />
             رفع ملف ثيم مخصص (XML)
           </button>
        </div>

        {/* Theme List */}
        <div>
          <h3 className="text-[var(--text-secondary)] font-bold mb-4 px-2 tracking-widest text-sm uppercase">مكتبة الثيمات</h3>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            {CACHED_THEMES.map((t) => (
              <button
                key={t.id}
                onClick={async () => {
                  const isDelta = t.id.includes('delta') && t.id !== 'delta-ultra';
                  const backendThemeId = isDelta ? 'whatsapp-aero' : t.id;
                  setTheme(t.id as any);
                  setSaveStatus('saving');
                  try {
                    const { ref, set } = await import('firebase/database');
                    const { rtdb } = await import('../../firebase');
                    await set(ref(rtdb, `users/${user.uid}/theme`), backendThemeId);
                    // Also update locally to avoid sync resets
                    localStorage.setItem('jojo-theme', t.id);
                    setSaveStatus('saved');
                    setTimeout(() => setSaveStatus('idle'), 3000);
                  } catch (error) {
                    setSaveStatus('saved');
                    setTimeout(() => setSaveStatus('idle'), 3000);
                  }
                }}
                className={`flex flex-col items-center gap-3 p-4 rounded-[1.5rem] border-2 transition-all duration-300 active:scale-95 ${
                  theme === t.id 
                    ? 'border-[var(--brand-500)] bg-[var(--brand-500)]/10' 
                    : 'border-[var(--border-color)] hover:border-[var(--text-secondary)] bg-[var(--bg-secondary)]'
                }`}
              >
                <div className={`w-12 h-12 rounded-full ${t.color} shadow-lg border-2 border-white/10`} />
                <span className={`text-xs font-black uppercase tracking-widest text-center ${theme === t.id ? 'text-[var(--brand-500)]' : 'text-[var(--text-secondary)]'}`}>
                  {t.name}
                </span>
              </button>
            ))}
          </div>
        </div>

      </div>
    </div>
  );
}
