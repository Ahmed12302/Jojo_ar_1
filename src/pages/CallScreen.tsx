import React, { useEffect } from 'react';
import { useParams, useLocation, useNavigate } from 'react-router-dom';
import { useCall } from '../CallContext';
import { useCallStore } from '../store/callStore';
import { Phone, Video, PhoneOff } from 'lucide-react';
import { useTheme } from '../ThemeContext';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

// Helper function equivalent to cn() in lib/utils
function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export default function CallScreen() {
  const { roomId } = useParams<{ roomId: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const state = location.state as any;
  const { callUser, answerCall, rejectCall, callState, callInfo } = useCall();
  const { incomingCall, clearIncomingCall } = useCallStore();
  const { theme } = useTheme();
  const isNeumorphic = theme?.startsWith('neumorphic');

  // عند الدخول إلى الشاشة، أوقف أي رنين نشط
  useEffect(() => {
    if (window.Android) {
      window.Android.stopSound('incoming');
      window.Android.stopSound('outgoing');
    }

    return () => {
      if (window.Android) {
        window.Android.stopAllSounds();
      }
    };
  }, []);

  useEffect(() => {
    // تحديد بيانات المكالمة: إما من location.state أو من incomingCall (Zustand)
    const callData = state || incomingCall;
    
    if (callData?.isIncoming) {
      // إذا كانت مكالمة واردة، ننتظر المستخدم
    } else if (callData?.callerId && callState === 'idle') {
      // بدء مكالمة صادرة
      callUser(
        callData.callerId,
        callData.callType === 'video',
        callData.callerName || 'مستخدم',
        callData.callerAvatar || '',
        roomId
      );
    }

    // تنظيف: إذا تم رفض المكالمة أو إنهاؤها، نعود للخلف
    if (callState === 'ended' || (callState === 'idle' && !callData?.isIncoming && !incomingCall)) {
      const timer = setTimeout(() => {
        clearIncomingCall();
        navigate(-1);
      }, 1500);
      return () => clearTimeout(timer);
    }
  }, [roomId, state, incomingCall, callState, callUser, navigate, clearIncomingCall]);

  // استخراج البيانات للعرض
  const displayName = state?.callerName || incomingCall?.callerName || callInfo?.name || 'مكالمة';
  const isVideo = state?.callType === 'video' || incomingCall?.callType === 'video' || callInfo?.isVideo;
  const avatarUrl = state?.callerAvatar || incomingCall?.callerAvatar || callInfo?.avatar;
  const isIncoming = state?.isIncoming || !!incomingCall;

  const handleAnswer = () => {
    // أوقف الرنين فوراً
    if (window.Android) {
      window.Android.stopSound('incoming');
    }
    answerCall();
  };

  const handleReject = () => {
    // أوقف الرنين فوراً
    if (window.Android) {
      window.Android.stopSound('incoming');
    }
    rejectCall();
  };

  return (
    <div className={`flex-1 flex flex-col items-center justify-center min-h-screen relative p-6 text-center ${isNeumorphic ? 'bg-[var(--bg-primary)] text-[var(--text-primary)]' : 'bg-slate-950 text-white'}`} dir="rtl">
      
      {/* خلفية متحركة */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className={`absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[200%] h-[200%] animate-pulse ${isNeumorphic ? "bg-[radial-gradient(circle,var(--color-brand-500)_0%,transparent_50%)] opacity-10" : "bg-[radial-gradient(circle,rgba(56,189,248,0.15)_0%,transparent_50%)]"}`} />
        <div className={`absolute inset-0 backdrop-blur-3xl ${isNeumorphic ? "bg-[var(--bg-secondary)]/40" : "bg-[#05070a]/40"}`} />
      </div>

      <div className={`z-10 w-32 h-32 md:w-40 md:h-40 rounded-full flex items-center justify-center mb-8 overflow-hidden transition-transform duration-700 animate-pulse ${isNeumorphic ? 'bg-[var(--bg-secondary)] border-4 border-[var(--bg-primary)] shadow-[8px_8px_16px_var(--neu-shadow-dark),-8px_-8px_16px_var(--neu-shadow-light)]' : 'bg-slate-900 border-4 border-slate-950 shadow-[0_0_50px_rgba(14,165,233,0.3)]'}`}>
        {avatarUrl ? (
          <img src={avatarUrl} alt="" className="w-full h-full object-cover" />
        ) : isVideo ? (
          <Video className={`w-12 h-12 md:w-16 md:h-16 ${isNeumorphic ? 'text-[var(--text-secondary)]' : 'text-slate-600'}`} />
        ) : (
          <Phone className={`w-12 h-12 md:w-16 md:h-16 ${isNeumorphic ? 'text-[var(--text-secondary)]' : 'text-slate-600'}`} />
        )}
      </div>
      
      <h1 className={`z-10 text-2xl md:text-3xl font-black mb-2 px-4 whitespace-nowrap overflow-hidden text-ellipsis w-full max-w-xs text-center ${isNeumorphic ? 'text-[var(--text-primary)]' : 'text-white'}`}>
        {displayName}
      </h1>
      
      <p className={`z-10 font-bold mb-10 text-sm md:text-base tracking-wide ${isNeumorphic ? 'text-[var(--color-brand-500)]' : 'text-slate-400'}`}>
        {callState === 'idle' ? 'تجهيز المكالمة...' : 
         callState === 'ringing' || callState === 'incoming' ? 'مكالمة واردة...' : 
         callState === 'calling' ? 'جاري الاتصال...' : 
         callState === 'connecting' ? 'جاري التوصيل...' : 
         callState === 'active' ? 'جارية' : 'تم الإنهاء'}
      </p>

      {/* أزرار الرد والرفض للمكالمات الواردة */}
      {isIncoming && callState === 'incoming' && (
        <div className="flex gap-4 sm:gap-6 w-full max-w-xs mx-auto z-10 
absolute bottom-12 sm:bottom-16 px-6">
          <button 
            onClick={handleAnswer} 
            className={`flex-1 h-16 sm:h-20 rounded-[24px] sm:rounded-full font-black flex items-center justify-center transition-all active:scale-95 text-lg sm:text-xl gap-2 ${isNeumorphic ? 'bg-emerald-500 text-slate-950 shadow-[4px_4px_10px_var(--neu-shadow-dark),-4px_-4px_10px_var(--neu-shadow-light)]' : 'bg-emerald-500 hover:bg-emerald-600 text-white shadow-lg shadow-emerald-500/20'}`}
          >
            <Phone className="w-5 h-5 sm:w-6 sm:h-6" /> رد
          </button>
          <button 
            onClick={handleReject} 
            className={`w-16 h-16 sm:w-20 sm:h-20 rounded-[24px] sm:rounded-full flex items-center justify-center flex-shrink-0 transition-all active:scale-95 ${isNeumorphic ? 'bg-rose-500 text-white shadow-[4px_4px_10px_var(--neu-shadow-dark),-4px_-4px_10px_var(--neu-shadow-light)]' : 'bg-rose-500 hover:bg-rose-600 text-white shadow-lg shadow-rose-500/20'}`}
          >
            <PhoneOff className="w-7 h-7 sm:w-8 sm:h-8" />
          </button>
        </div>
      )}
    </div>
  );
}
