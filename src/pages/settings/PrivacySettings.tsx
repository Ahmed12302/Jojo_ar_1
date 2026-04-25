import React, { useState, useEffect } from 'react';
import { User } from 'firebase/auth';
import { ChevronRight, Shield, Lock, EyeOff, Smartphone, CheckCircle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export default function PrivacySettings({ user }: { user: User }) {
  const navigate = useNavigate();
  const [isPermanentServiceEnabled, setIsPermanentServiceEnabled] = useState(false);

  useEffect(() => {
    if (window.Android && typeof window.Android.isPermanentServiceEnabled === 'function') {
      setIsPermanentServiceEnabled(window.Android.isPermanentServiceEnabled());
    }
  }, []);

  const togglePermanentService = () => {
    if (window.Android && typeof window.Android.togglePermanentService === 'function') {
      const newValue = !isPermanentServiceEnabled;
      window.Android.togglePermanentService(newValue);
      setIsPermanentServiceEnabled(newValue);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto mb-20 md:mb-0 relative">
      <div className="sticky top-0 z-40 bg-[var(--bg-primary)]/80 backdrop-blur-xl border-b border-[var(--border-color)] px-4 py-4 flex items-center gap-4">
        <button onClick={() => navigate(-1)} className="p-2 bg-[var(--bg-secondary)] rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors">
          <ChevronRight className="w-5 h-5" />
        </button>
        <h1 className="text-xl font-black text-[var(--text-primary)]">الخصوصية والأمان</h1>
      </div>

      <div className="max-w-2xl mx-auto p-4 space-y-4 mt-4">
        <div className="bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-3xl p-6 text-center shadow-sm">
           <div className="w-16 h-16 mx-auto bg-emerald-500/20 text-emerald-500 rounded-full flex items-center justify-center mb-4">
              <Shield className="w-8 h-8" />
           </div>
           <h2 className="text-lg font-bold text-[var(--text-primary)] mb-2">إعدادات الخصوصية قريباً</h2>
           <p className="text-[var(--text-secondary)] leading-relaxed">
             ستتمكن هنا من التحكم بمن يرى صورتك وحالتك وحظر المستخدمين الآخرين بسهولة.
           </p>
        </div>
        
        {/* Android Background Service Settings */}
        {window.Android && (
          <div className="bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-3xl p-6 shadow-sm">
             <div className="flex items-start gap-4">
               <div className="w-12 h-12 bg-indigo-500/10 text-indigo-500 rounded-2xl flex items-center justify-center shrink-0">
                 <Smartphone className="w-6 h-6" />
               </div>
               <div className="flex-1 text-right">
                 <h2 className="text-lg font-bold text-[var(--text-primary)]">تشغيل دائم في الخلفية</h2>
                 <p className="text-sm text-[var(--text-secondary)] leading-relaxed mt-1">
                   هذا الخيار يبقي التطبيق متصلاً بشكل دائم ويمنع أندرويد من إيقافه. مفيد جداً لاستقبال المكالمات والرسائل فورياً، ولكنه سيظهر إشعاراً مستمراً.
                 </p>
                 <button 
                  onClick={togglePermanentService}
                  className={`mt-4 flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold transition-colors ${
                    isPermanentServiceEnabled 
                      ? 'bg-emerald-500/10 text-emerald-500 hover:bg-emerald-500/20' 
                      : 'bg-zinc-500/10 text-zinc-500 hover:bg-zinc-500/20'
                  }`}
                 >
                   {isPermanentServiceEnabled && <CheckCircle className="w-4 h-4" />}
                   {isPermanentServiceEnabled ? 'مفعل — إلغاء التفعيل' : 'إيقاف — تفعيل الآن'}
                 </button>
               </div>
             </div>
          </div>
        )}

        <div className="bg-[var(--bg-secondary)] rounded-3xl border border-[var(--border-color)] overflow-hidden">
          <div className="p-4 border-b border-[var(--border-color)] flex items-center gap-4 opacity-50 cursor-not-allowed">
            <Lock className="w-6 h-6 text-[var(--text-secondary)]" />
            <div>
              <h3 className="font-bold text-[var(--text-primary)]">آخر ظهور ومتصل الآن</h3>
              <p className="text-xs text-[var(--text-secondary)]">الجميع</p>
            </div>
          </div>
          <div className="p-4 border-b border-[var(--border-color)] flex items-center gap-4 opacity-50 cursor-not-allowed">
            <EyeOff className="w-6 h-6 text-[var(--text-secondary)]" />
            <div>
              <h3 className="font-bold text-[var(--text-primary)]">جهات الاتصال المحظورة</h3>
              <p className="text-xs text-[var(--text-secondary)]">لا يوجد</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
