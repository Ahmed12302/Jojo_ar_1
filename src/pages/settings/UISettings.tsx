import React, { useState, useEffect } from 'react';
import { User } from 'firebase/auth';
import { ChevronRight, Smartphone, MessageSquare, PlusCircle, CheckCircle2, LayoutTemplate, Square, AppWindow, Bell, CheckCheck, CheckCircle, Heart, Star, ShieldCheck, Gamepad2, Ghost } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useTheme } from '../../ThemeContext';
import { motion, AnimatePresence } from 'framer-motion';
import { notificationService } from '../../services/notificationService';
import { auth, messaging } from '../../firebase';

const HOME_STYLES = [
  { id: 'default', name: 'الافتراضي المتطور' },
  { id: 'delta-new', name: 'دلتا الجديد (iOS)' },
  { id: 'delta-old', name: 'دلتا الكلاسيكي' },
  { id: 'delta-ultra', name: 'الترا (Delta Ultra)' }
];

const HEADER_STYLES = [
  { id: 'default', name: 'الافتراضي' },
  { id: 'ios', name: 'آيفون (iOS)' },
  { id: 'floating', name: 'عائم (Floating)' },
  { id: 'rounded', name: 'منحني (Rounded)' },
  { id: 'minimal', name: 'بسيط (Minimal)' }
];

const CHAT_HEADER_STYLES = [
  { id: 'default', name: 'الافتراضي' },
  { id: 'ios', name: 'آيفون (iOS)' },
  { id: 'floating', name: 'عائم (Floating)' },
  { id: 'rounded', name: 'منحني (Rounded)' },
  { id: 'minimal', name: 'بسيط (Minimal)' }
];

const BUBBLE_STYLES = [
  { id: 'default', name: 'الافتراضي' },
  { id: 'ios', name: 'آيفون (iOS)' },
  { id: '3d', name: 'ثلاثي الأبعاد (3D)' },
  { id: 'rounded', name: 'منحني (Delta)' }
];

const INPUT_STYLES = [
  { id: 'default', name: 'الافتراضي' },
  { id: 'ios', name: 'آيفون (شريطي)' },
  { id: 'bubble', name: 'عائم (فقاعة)' }
];

const STORY_STYLES = [
  { id: 'whatsapp', name: 'واتساب (دوائر)' },
  { id: 'instagram', name: 'انستجرام (دوائر أنيقة)' },
  { id: 'cards', name: 'بطاقات (Cards)' },
  { id: 'circular', name: 'دائري عائم' }
];

const STORY_CARD_STYLES = [
  { id: 'default', name: 'الافتراضي' },
  { id: 'rounded', name: 'منحني' },
  { id: 'glass', name: 'زجاجي (Glass)' },
  { id: 'floating', name: 'عائم' }
];

const TICK_STYLES = [
  { id: 'default', name: 'واتساب (صحين)' },
  { id: 'ios', name: 'ماسنجر (دوائر)' },
  { id: 'hearts', name: 'قلوب (Hearts)' },
  { id: 'stars', name: 'نجوم (Stars)' },
  { id: 'shields', name: 'دروع الأمان' },
  { id: 'traffic', name: 'نقاط المرور' },
  { id: 'pacman', name: 'ألعاب (Pacman)' },
  { id: 'alien', name: 'أشكال (Ghost)' }
];

const TestNotifications = () => {
  const [token, setToken] = useState('');
  const [logs, setLogs] = useState<string[]>([]);

  const addLog = (msg: string) => setLogs(prev => [...prev, `${new Date().toLocaleTimeString('ar-EG', { hour12: true })}: ${msg}`]);

  const getToken = async () => {
    if ((window as any).Android && typeof (window as any).Android.getFCMToken === 'function') {
      const t = (window as any).Android.getFCMToken();
      setToken(t);
      addLog(`Token (Android): ${t || 'غير متوفر'}`);
    } else {
      try {
        if (messaging) {
          addLog('جاري محاولة جلب التوكن من متصفح الويب...');
          const { getToken } = await import('firebase/messaging');
          const currentToken = await getToken(messaging, {
            // Note: need a VAPID key to get a token on pure web without FCM error 
            // vapidKey: "YOUR_PUBLIC_VAPID_KEY_HERE"
          });
          if (currentToken) {
            setToken(currentToken);
            addLog(`Token (Web): ${currentToken}`);
            
            // Save it
            localStorage.setItem('fcm_token', currentToken);
            if (auth.currentUser) notificationService.registerToken(auth.currentUser.uid, currentToken);
          } else {
            addLog('لا توجد صلاحية أو تعذر استخراج Web FCM Token');
          }
        } else {
          const savedTokenLocal = localStorage.getItem('fcm_token') || '';
          setToken(savedTokenLocal);
          addLog(`Token (Web Local): ${savedTokenLocal || 'لا يوجد'}`);
        }
      } catch (err: any) {
        addLog(`خطأ في جلب التوكن: ${err.message || err}`);
        const savedTokenLocal = localStorage.getItem('fcm_token') || '';
        setToken(savedTokenLocal);
      }
    }
  };

  const requestToken = async () => {
    if ((window as any).Android?.requestFCMToken) {
      (window as any).Android.requestFCMToken();
      addLog('طلب توكن جديد من FCM...');
    } else {
      addLog('طلب صلاحية الإشعارات لمتصفح الويب...');
      try {
        const permission = await Notification.requestPermission();
        if (permission === 'granted') {
          addLog('تم منح صلاحية الإشعارات للمتصفح. اضغط على عرض التوكن مرة أخرى.');
        } else {
          addLog(`إذن المتصفح مرفوض: ${permission}`);
        }
      } catch (err: any) {
        addLog(`خطأ في طلب الصلاحية: ${err.message || err}`);
      }
    }
  };

  const sendTest = async () => {
    if (!token) {
      addLog('لا يوجد توكن');
      return;
    }
    addLog('جاري إرسال إشعار تجريبي...');
    try {
      if ((window as any).Android?.sendTestNotification) {
        (window as any).Android.sendTestNotification();
      } else {
        // use notificationService
        await notificationService.sendGenericNotification(
          auth.currentUser?.uid!,
          '🔔 اختبار الإشعارات',
          'هذا إشعار تجريبي من داخل التطبيق',
          { type: 'test', timestamp: Date.now() }
        );
      }
      addLog('تم إرسال الإشعار');
    } catch (e: any) {
      addLog(`خطأ: ${e.message || e}`);
    }
  };

  useEffect(() => {
    // Listen for notifications
    (window as any).onFCMDataReceived = (data: any) => {
      addLog(`📩 إشعار وارد: ${JSON.stringify(data)}`);
    };
    (window as any).onFCMTokenReceived = (t: string) => {
      setToken(t);
      addLog(`🔄 تم استلام توكن جديد: ${t}`);
    };
  }, []);

  return (
    <div className="bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-[2rem] p-5 shadow-sm space-y-4 mb-6">
      <div className="flex items-center gap-3 border-b border-[var(--border-color)] pb-3">
        <div className="w-8 h-8 rounded-full bg-[var(--brand-500)]/10 text-[var(--brand-500)] flex items-center justify-center">
            <Bell className="w-4 h-4" />
        </div>
        <h3 className="text-lg font-bold">اختبار الإشعارات</h3>
      </div>
      <div className="bg-[var(--bg-tertiary)] p-3 rounded-lg border border-[var(--border-color)]">
        <p className="text-xs font-mono break-all text-[var(--text-secondary)]">التوكن: {token || 'غير متوفر'}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button onClick={getToken} className="bg-blue-500 text-white px-4 py-2 rounded-xl text-sm font-bold flex-1 text-center">عرض التوكن</button>
        <button onClick={requestToken} className="bg-emerald-500 text-white px-4 py-2 rounded-xl text-sm font-bold flex-1 text-center">طلب توكن جديد</button>
        <button onClick={sendTest} className="bg-purple-500 text-white px-4 py-2 rounded-xl text-sm font-bold flex-1 text-center">إرسال إشعار تجريبي</button>
      </div>
      <div className="bg-black/60 p-3 rounded-xl h-40 overflow-y-auto w-full custom-scrollbar border border-white/5">
        {logs.length === 0 ? <div className="text-xs text-white/30 text-center mt-10">سجلات الإشعارات ستظهر هنا...</div> : null}
        {logs.map((log, i) => <div key={i} className="text-xs text-emerald-400 font-mono mb-1">{log}</div>)}
      </div>
    </div>
  );
};

export default function InterfaceSettings({ user }: { user: User }) {
  const navigate = useNavigate();
  const { uiPrefs, setUIPrefs } = useTheme();
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle');

  const updatePref = (key: keyof typeof uiPrefs, value: any) => {
    setSaveStatus('saving');
    setUIPrefs({ [key]: value });
    setTimeout(() => {
      setSaveStatus('saved');
      setTimeout(() => setSaveStatus('idle'), 2000);
    }, 400);
  };

  const Section = ({ title, options, currentId, prefKey, icon: Icon }: any) => (
    <div className="bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-[2rem] p-5 shadow-sm space-y-4 relative overflow-hidden">
        <div className="flex items-center gap-3 border-b border-[var(--border-color)] pb-3">
          <div className="w-8 h-8 rounded-full bg-[var(--brand-500)]/10 text-[var(--brand-500)] flex items-center justify-center">
             <Icon className="w-4 h-4" />
          </div>
          <h2 className="text-lg font-bold text-[var(--text-primary)]">{title}</h2>
        </div>
        <div className="grid grid-cols-2 gap-3 pt-2">
            {options.map((opt: any) => (
               <button
                 key={opt.id}
                 onClick={() => updatePref(prefKey, opt.id)}
                 className={`flex items-center gap-3 p-3 rounded-2xl transition-all border-2 text-sm ${
                   currentId === opt.id 
                     ? 'border-[var(--brand-500)] bg-[var(--brand-500)]/10 text-[var(--brand-500)] font-bold'
                     : 'border-[var(--border-color)] hover:border-[var(--text-secondary)] bg-[var(--bg-tertiary)] text-[var(--text-secondary)]'
                 }`}
               >
                 <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${currentId === opt.id ? 'border-[var(--brand-500)]' : 'border-[var(--text-secondary)]'}`}>
                   {currentId === opt.id && <div className="w-2 h-2 rounded-full bg-[var(--brand-500)]" />}
                 </div>
                 {opt.name}
               </button>
            ))}
        </div>
    </div>
  );

  return (
    <div className="flex-1 overflow-y-auto mb-20 md:mb-0 relative">
      <div className="sticky top-0 z-40 bg-[var(--bg-primary)]/80 backdrop-blur-xl border-b border-[var(--border-color)] px-4 py-4 flex items-center gap-4">
        <button onClick={() => navigate(-1)} className="p-2 bg-[var(--bg-secondary)] rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors">
          <ChevronRight className="w-5 h-5" />
        </button>
        <h1 className="text-xl font-black text-[var(--text-primary)]">واجهات التطبيق</h1>
        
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

      <div className="max-w-2xl mx-auto p-4 space-y-6 mt-2">
         {/* Descriptions */}
         <div className="bg-indigo-500/10 text-indigo-400 p-4 rounded-2xl text-sm border border-indigo-500/20 font-bold leading-relaxed mb-6">
           تحكم كامل في شكل التطبيق والأزرار العائمة والمحادثات لتعطيك تجربة مطابقة لتطبيقات البلس المتقدمة.
         </div>

         {/* Live Preview */}
         <div className="bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-[2rem] overflow-hidden shadow-sm relative mb-6">
           <div className="bg-[var(--bg-primary)] p-3 border-b border-[var(--border-color)] flex items-center justify-between">
             <div className="text-[10px] font-bold text-[var(--text-secondary)] tracking-widest uppercase">معاينة حية</div>
           </div>
           
           <div className="p-4 space-y-6 bg-[var(--bg-primary)] relative">
             {/* Main Header Preview */}
             <div className="space-y-2">
               <div className="text-[10px] text-[var(--text-secondary)]">هيدر الرئيسية</div>
               <div className={`w-full flex items-center justify-between p-3 ${
                 uiPrefs.headerStyle === 'ios' ? 'bg-[var(--bg-secondary)] border-b border-[var(--border-color)]' :
                 uiPrefs.headerStyle === 'floating' ? 'bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-2xl shadow-lg mt-2 mx-2 w-[calc(100%-16px)]' :
                 uiPrefs.headerStyle === 'rounded' ? 'bg-[var(--bg-secondary)] rounded-b-3xl shadow-sm' :
                 uiPrefs.headerStyle === 'minimal' ? 'bg-transparent border-b border-[var(--border-color)]' :
                 'bg-[var(--bg-secondary)] border-b border-[var(--border-color)]'
               }`}>
                 <div className="font-bold">WhatsApp</div>
                 <div className="flex gap-2">
                   <div className="w-5 h-5 rounded-full bg-[var(--text-secondary)]/20" />
                   <div className="w-5 h-5 rounded-full bg-[var(--text-secondary)]/20" />
                 </div>
               </div>
             </div>

             {/* Chat Header Preview */}
             <div className="space-y-2">
               <div className="text-[10px] text-[var(--text-secondary)]">هيدر الدردشة</div>
               <div className={`w-full flex items-center gap-3 p-3 ${
                 uiPrefs.chatHeaderStyle === 'ios' ? 'bg-[var(--bg-secondary)] border-b border-[var(--border-color)]' :
                 uiPrefs.chatHeaderStyle === 'floating' ? 'bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-2xl shadow-lg mx-2 w-[calc(100%-16px)] mt-2' :
                 uiPrefs.chatHeaderStyle === 'rounded' ? 'bg-[var(--bg-secondary)] rounded-b-3xl shadow-sm' :
                 uiPrefs.chatHeaderStyle === 'minimal' ? 'bg-transparent border-b border-[var(--border-color)]' :
                 'bg-[var(--bg-secondary)] border-b border-[var(--border-color)] pb-3'
               }`}>
                 <div className="w-6 h-6 rounded-full bg-[var(--text-secondary)]/20" />
                 <div className="w-8 h-8 rounded-full bg-[var(--color-brand-500)]" />
                 <div className="font-bold text-sm">أحمد</div>
               </div>
             </div>

             {/* Story Cards Preview */}
             <div className="space-y-2">
               <div className="text-[10px] text-[var(--text-secondary)]">بطاقة الحالة</div>
               <div className={`w-32 h-44 relative overflow-hidden flex items-end p-3 ${
                 uiPrefs.storyCardStyle === 'rounded' ? 'rounded-[2rem]' :
                 uiPrefs.storyCardStyle === 'glass' ? 'rounded-2xl border border-white/20 backdrop-blur-md bg-white/5' :
                 uiPrefs.storyCardStyle === 'floating' ? 'rounded-xl shadow-xl -translate-y-1' :
                 'rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-color)]'
               }`}>
                 <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
                 <div className="relative z-10 text-white font-bold text-xs">حالة جديدة</div>
               </div>
             </div>

             {/* Chat Bubbles Preview */}
             <div className="flex flex-col gap-3">
               {/* Received Message */}
               <div className="flex items-end gap-2">
                 <div className="w-8 h-8 rounded-full bg-[var(--color-brand-500)] text-white flex items-center justify-center text-xs font-bold shrink-0">B</div>
                 <div className={`px-4 py-2.5 text-sm max-w-[80%] ${
                   uiPrefs.bubbleStyle === 'ios' ? "rounded-[20px] rounded-br-[4px]" : 
                   uiPrefs.bubbleStyle === 'rounded' ? "rounded-[30px] rounded-br-md" : "rounded-[22px] rounded-bl-md"
                 } ${
                   uiPrefs.bubbleStyle === '3d' ? "shadow-[inset_-2px_-2px_4px_rgba(0,0,0,0.1),inset_2px_2px_4px_rgba(255,255,255,0.05)] bg-[var(--bg-secondary)] border border-[var(--border-color)]" :
                   "bg-[var(--bg-secondary)] border border-[var(--border-color)] shadow-sm"
                 }`}>
                   <p className="mb-1">مرحباً، كيف حالك؟</p>
                   <span className="text-[10px] text-gray-400 opacity-80 block text-left">10:00 ص</span>
                 </div>
               </div>

               {/* Sent Message */}
               <div className="flex items-end gap-2 flex-row-reverse">
                 <div className="w-8 h-8 rounded-full bg-slate-500 flex items-center justify-center text-white text-xs font-bold shrink-0">أنت</div>
                 <div className={`px-4 py-2.5 text-sm max-w-[80%] text-white ${
                   uiPrefs.bubbleStyle === 'ios' ? "rounded-[20px] rounded-bl-[4px]" : 
                   uiPrefs.bubbleStyle === 'rounded' ? "rounded-[30px] rounded-bl-md" : "rounded-[22px] rounded-br-md"
                 } ${
                   uiPrefs.bubbleStyle === '3d' ? "shadow-[inset_-2px_-2px_4px_rgba(0,0,0,0.2),inset_2px_2px_4px_rgba(255,255,255,0.3)] bg-[var(--color-brand-500)]" :
                   "bg-[var(--color-brand-500)] shadow-md text-white"
                 }`}>
                   <p className="mb-1">أنا بخير، بانتظار التحديثات!</p>
                   <div className="flex items-center justify-end gap-1 opacity-80 mt-1 text-[var(--color-brand-100)]">
                      <span className="text-[10px]">10:01 ص</span>
                      {uiPrefs.tickStyle === 'ios' && <CheckCircle className="w-3.5 h-3.5 fill-current text-white/20" />}
                      {uiPrefs.tickStyle === 'hearts' && <Heart className="w-3.5 h-3.5 fill-current text-current" />}
                      {uiPrefs.tickStyle === 'stars' && <Star className="w-3.5 h-3.5 fill-current text-current" />}
                      {uiPrefs.tickStyle === 'shields' && <ShieldCheck className="w-3.5 h-3.5 text-current" />}
                      {uiPrefs.tickStyle === 'traffic' && <div className="flex gap-0.5"><div className="w-1.5 h-1.5 rounded-full bg-emerald-400" /><div className="w-1.5 h-1.5 rounded-full bg-emerald-400" /></div>}
                      {uiPrefs.tickStyle === 'pacman' && <Gamepad2 className="w-3.5 h-3.5" />}
                      {uiPrefs.tickStyle === 'alien' && <Ghost className="w-3.5 h-3.5 fill-current" />}
                      {(uiPrefs.tickStyle === 'default' || !uiPrefs.tickStyle) && <CheckCheck className="w-3.5 h-3.5" />}
                   </div>
                 </div>
               </div>
             </div>

             {/* Input Preview */}
             <div className={`flex items-center gap-2 mt-4 w-full ${
               uiPrefs.inputStyle === 'ios' ? "p-2 bg-[var(--bg-secondary)] border-t border-[var(--border-color)] -mx-4 -mb-4 w-[calc(100%+32px)]" :
               uiPrefs.inputStyle === 'bubble' ? "p-2 bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-full shadow-md" :
               "p-2 bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-[24px] shadow-sm"
             }`}>
               <div className="w-6 h-6 rounded-full bg-[var(--text-secondary)]/20 shrink-0" />
               <div className={`h-8 flex-1 bg-[var(--bg-primary)] border border-[var(--border-color)] ${uiPrefs.inputStyle === 'ios' ? 'rounded-full' : 'rounded-[20px]'} opacity-50`} />
               <div className="w-8 h-8 rounded-full bg-[var(--color-brand-500)] shrink-0" />
             </div>
           </div>
         </div>

         <TestNotifications />

         <Section title="واجهة الرئيسية" options={HOME_STYLES} currentId={uiPrefs.homeStyle} prefKey="homeStyle" icon={Smartphone} />
         <Section title="هيدر الشاشة الرئيسية" options={HEADER_STYLES} currentId={uiPrefs.headerStyle} prefKey="headerStyle" icon={LayoutTemplate} />
         <Section title="هيدر شاشة الدردشة" options={CHAT_HEADER_STYLES} currentId={uiPrefs.chatHeaderStyle} prefKey="chatHeaderStyle" icon={AppWindow} />
         <Section title="أشكال علامات الصح (القراءة)" options={TICK_STYLES} currentId={uiPrefs.tickStyle || 'default'} prefKey="tickStyle" icon={CheckCheck} />
         <Section title="فقاعات الدردشة" options={BUBBLE_STYLES} currentId={uiPrefs.bubbleStyle} prefKey="bubbleStyle" icon={MessageSquare} />
         <Section title="مربع الإدخال (الرسائل)" options={INPUT_STYLES} currentId={uiPrefs.inputStyle} prefKey="inputStyle" icon={PlusCircle} />
         <Section title="شكل شريط الحالات" options={STORY_STYLES} currentId={uiPrefs.storyStyle} prefKey="storyStyle" icon={Smartphone} />
         <Section title="بطاقات الحالات (صفحة الحالات)" options={STORY_CARD_STYLES} currentId={uiPrefs.storyCardStyle} prefKey="storyCardStyle" icon={Square} />

      </div>
    </div>
  );
}
