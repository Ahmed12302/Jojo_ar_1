import React, { useEffect, useState, useRef } from 'react';
import { Bell, X, CheckCircle, Phone, MessageCircle, MessageSquare, UserPlus, FileWarning, ShieldAlert } from 'lucide-react';
import { toast } from '../utils/toast';

interface NotificationProps {
    id: string;
    message: string;
    type: 'success' | 'error' | 'info' | 'loading';
    index: number;
}

const Notification: React.FC<NotificationProps> = ({ id, message, type, index }) => {
    const [exiting, setExiting] = useState(false);

    useEffect(() => {
        // Disable auto-dismiss for loading
        if (type === 'loading') return;

        // 4 seconds -> Disappear.
        const timer = setTimeout(() => {
            setExiting(true);
            setTimeout(() => toast.dismiss(id), 400); // Wait for exit animation
        }, 4000);

        return () => clearTimeout(timer);
    }, [id, type]);

    const handleClose = () => {
        setExiting(true);
        setTimeout(() => toast.dismiss(id), 400);
    };

    // --- Smart Style Detection based on Message Content ---
    const getSmartStyle = () => {
        const lowerMsg = message?.toLowerCase() || '';

        // Handle Loading specially
        if (type === 'loading') {
            return {
                icon: <div className="h-5 w-5 border-2 border-slate-700 border-t-white rounded-full animate-spin" />,
                bgClass: 'bg-[#1a1a1a]/90 backdrop-blur-xl',
                textClass: 'text-white',
                borderClass: 'border-white/10',
                shadowClass: 'shadow-2xl',
                glowClass: 'bg-white',
                title: 'جاري التحميل...'
            };
        }

        // 1. New Message (رسالة جديدة) - Blue/Indigo Theme
        if (lowerMsg.includes('رسالة') || lowerMsg.includes('message') || lowerMsg.includes('أرسل')) {
            return {
                icon: <MessageCircle className="h-5 w-5 text-indigo-900" />,
                bgClass: 'bg-gradient-to-r from-indigo-300 via-blue-400 to-indigo-500',
                textClass: 'text-indigo-950',
                borderClass: 'border-indigo-300/50',
                shadowClass: 'shadow-[0_8px_30px_rgb(99,102,241,0.4)]',
                glowClass: 'bg-indigo-400',
                title: 'رسالة جديدة'
            };
        }

        // 2. Friend Request / Group Invite (طلب صداقة / دعوة) - Purple Theme
        if (lowerMsg.includes('صداقة') || lowerMsg.includes('دعوة') || lowerMsg.includes('مجموعة') || lowerMsg.includes('انضمام')) {
            return {
                icon: <UserPlus className="h-5 w-5 text-purple-100" />,
                bgClass: 'bg-gradient-to-r from-purple-500 via-fuchsia-500 to-purple-600',
                textClass: 'text-white',
                borderClass: 'border-purple-400/50',
                shadowClass: 'shadow-[0_8px_30px_rgb(168,85,247,0.4)]',
                glowClass: 'bg-purple-400',
                title: 'تواصل وتفاعل'
            };
        }

        // 3. Call (مكالمة) - Emerald Tone (Distinct from success)
        if (lowerMsg.includes('مكالمة') || lowerMsg.includes('call') || lowerMsg.includes('أتصال')) {
            return {
                icon: <Phone className="h-5 w-5 text-emerald-950 px-0.5" />,
                bgClass: 'bg-gradient-to-r from-teal-300 via-emerald-400 to-teal-500',
                textClass: 'text-teal-950',
                borderClass: 'border-teal-300/50',
                shadowClass: 'shadow-[0_8px_30px_rgb(45,212,191,0.4)]',
                glowClass: 'bg-teal-400',
                title: 'مكالمة واردة'
            };
        }

        // 4. Admin Message/Warning (إدارة / تنبيه / حظر) - Red/Rose Theme
        if (lowerMsg.includes('حظر') || lowerMsg.includes('تنبيه') || lowerMsg.includes('admin') || lowerMsg.includes('إدارة')) {
            return {
                icon: <ShieldAlert className="h-5 w-5 text-rose-100" />,
                bgClass: 'bg-gradient-to-r from-rose-500 via-red-500 to-red-600',
                textClass: 'text-white',
                borderClass: 'border-rose-400/50',
                shadowClass: 'shadow-[0_8px_30px_rgb(244,63,94,0.4)]',
                glowClass: 'bg-rose-400',
                title: 'رسالة إدارية'
            };
        }

        // 5. Success - Green Theme
        if (type === 'success') {
            return {
                icon: <CheckCircle className="h-5 w-5 text-green-900" />,
                bgClass: 'bg-gradient-to-r from-green-300 via-emerald-400 to-green-500',
                textClass: 'text-green-950',
                borderClass: 'border-green-300/50',
                shadowClass: 'shadow-[0_8px_30px_rgb(52,211,153,0.4)]',
                glowClass: 'bg-green-400',
                title: 'تم بنجاح'
            };
        }

        // 6. Error - Orange/Red Theme
        if (type === 'error') {
            return {
                icon: <X className="h-5 w-5 text-white" />,
                bgClass: 'bg-gradient-to-r from-orange-500 to-red-600',
                textClass: 'text-white',
                borderClass: 'border-orange-400/50',
                shadowClass: 'shadow-[0_8px_30px_rgb(239,68,68,0.4)]',
                glowClass: 'bg-red-500',
                title: 'حدث خطأ'
            };
        }

        // 7. Default/Info - Dark Glass Theme
        return {
            icon: <Bell className="h-5 w-5 text-white" />,
            bgClass: 'bg-[#1a1a1a]/90 backdrop-blur-xl',
            textClass: 'text-white',
            borderClass: 'border-white/10',
            shadowClass: 'shadow-2xl',
            glowClass: 'bg-white',
            title: 'إشعار'
        };
    };

    const style = getSmartStyle();
    
    // Adjust position based on index so they stack smoothly
    const topPosition = 24 + (index * 76);

    return (
        <div
            dir="rtl"
            style={{ 
                top: `${topPosition}px`,
                transform: exiting ? 'translateY(-20px)' : 'translateY(0)',
                opacity: exiting ? 0 : 1
            }}
            className="fixed left-0 right-0 mx-auto z-[9999] w-fit max-w-[92%] min-w-[320px] sm:min-w-[350px] transition-all duration-300 ease-out"
        >
            <style>{`
                @keyframes progress {
                    from { transform: scaleX(1); }
                    to { transform: scaleX(0); }
                }
                .animate-progress {
                    animation: progress linear forwards;
                }
            `}</style>

            <div className={`
                relative flex items-center justify-between gap-4 p-1.5 pr-2 rounded-full 
                ${style.bgClass} ${style.borderClass} border ${style.shadowClass}
                shadow-2xl cursor-pointer
            `}
                onClick={handleClose}
            >
                {/* Left Section: Content */}
                <div className="flex items-center gap-3 flex-1 min-w-0">
                    {/* Icon Circle */}
                    <div className="relative flex-shrink-0">
                        <div className={`w-10 h-10 rounded-full flex items-center justify-center bg-white/20 backdrop-blur-sm shadow-inner`}>
                            {style.icon}
                        </div>
                    </div>

                    {/* Text Content */}
                    <div className={`flex flex-col ${style.textClass}`}>
                        <span className="text-[10px] font-black uppercase tracking-wider opacity-80 leading-none mb-0.5">
                            {style.title}
                        </span>
                        <span className="text-sm font-bold leading-tight line-clamp-2">
                            {message}
                        </span>
                    </div>
                </div>

                {/* Right Section: Close Button */}
                <button
                    onClick={(e) => { e.stopPropagation(); handleClose(); }}
                    className={`
                        w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0
                        bg-black/10 hover:bg-black/20 transition-colors backdrop-blur-sm
                        ${style.textClass}
                    `}
                >
                    <X className="h-4 w-4" />
                </button>
            </div>

            {/* Progress Bar (Skipped for loading state) */}
            {type !== 'loading' && (
                <div className="absolute bottom-1 left-4 right-4 h-0.5 bg-white/20 rounded-full overflow-hidden">
                    <div className="h-full bg-white/80 animate-progress origin-left" style={{ animationDuration: '4s' }}></div>
                </div>
            )}
        </div>
    );
};

export default Notification;
