import React, { useState, useEffect } from 'react';
import { User } from 'firebase/auth';
import { collection, query, where, onSnapshot, doc, getDoc, deleteDoc, writeBatch } from 'firebase/firestore';
import { db } from '../firebase';
import { Phone, Video, PhoneIncoming, PhoneOutgoing, PhoneMissed, Clock, MessageSquare, Trash2, MoreVertical, X, ArrowRight, User as UserIcon, Ban } from 'lucide-react';
import { format } from 'date-fns';
import { ar } from 'date-fns/locale';
import { useNavigate } from 'react-router-dom';
import { useModal } from '../ModalContext';
import { motion, AnimatePresence } from 'motion/react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

interface CallsProps {
  user: User;
}

interface CallLog {
  id: string;
  participants?: string[];
  senderId?: string;
  receiverId?: string;
  callStatus?: string;
  callType?: string;
  duration?: number;
  chatId?: string;
  createdAt?: any;
  isGroup?: boolean;
  groupId?: string;
}

import { useTheme } from '../ThemeContext';

export default function Calls({ user }: CallsProps) {
  const [calls, setCalls] = useState<CallLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [cache, setCache] = useState<Record<string, any>>({});
  const [currentUserDoc, setCurrentUserDoc] = useState<any>(null);
  const [showDeleteMenu, setShowDeleteMenu] = useState<string | null>(null);
  const { showAlert, showConfirm } = useModal();
  const navigate = useNavigate();
  const { theme, uiPrefs } = useTheme();
  const isNeumorphic = theme?.startsWith('neumorphic');

  useEffect(() => {
    if (!showDeleteMenu) return;
    const handleClickOutside = () => setShowDeleteMenu(null);
    document.addEventListener('click', handleClickOutside);
    return () => document.removeEventListener('click', handleClickOutside);
  }, [showDeleteMenu]);

  useEffect(() => {
    // Current user profile listener
    const unsubUser = onSnapshot(doc(db, 'users', user.uid), (docSnap) => {
      if (docSnap.exists()) {
        setCurrentUserDoc(docSnap.data());
      }
    });

    const q = query(
      collection(db, 'calls'),
      where('participants', 'array-contains', user.uid)
    );

    const unsubscribe = onSnapshot(q, async (snapshot) => {
      const callLogs: CallLog[] = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      } as CallLog));
      
      callLogs.sort((a: any, b: any) => {
        const timeA = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
        const timeB = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
        return timeB - timeA;
      });
      
      // Fetch info for participants and groups
      const newCache = { ...cache };
      let cacheUpdated = false;

      for (const call of callLogs) {
        if (call.isGroup && call.groupId && !newCache[call.groupId]) {
          try {
            const groupDoc = await getDoc(doc(db, 'groups', call.groupId));
            if (groupDoc.exists()) {
              newCache[call.groupId] = { ...groupDoc.data(), isGroup: true };
              cacheUpdated = true;
            }
          } catch (e) {
            console.error("Error fetching group info", e);
          }
        }

        const otherUserId = call.participants?.find((p: string) => p !== user.uid);
        if (otherUserId && !newCache[otherUserId]) {
          try {
            const userDoc = await getDoc(doc(db, 'users', otherUserId));
            if (userDoc.exists()) {
              newCache[otherUserId] = userDoc.data();
              cacheUpdated = true;
            }
          } catch (e) {
            console.error("Error fetching user info", e);
          }
        }
      }

      if (cacheUpdated) {
        setCache(newCache);
      }

      setCalls(callLogs.slice(0, 50));
      setLoading(false);
    }, (error) => {
      console.error("Error fetching calls:", error);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [user.uid]);

  const handleDeleteCall = async (callId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await deleteDoc(doc(db, 'calls', callId));
      setShowDeleteMenu(null);
    } catch (error) {
      console.error("Error deleting call:", error);
    }
  };

  const handleDeleteAllCalls = () => {
    showConfirm(
      'حذف السجل',
      'هل أنت متأكد من حذف جميع المكالمات؟ لا يمكن التراجع عن هذا الإجراء.',
      async () => {
        try {
          const batch = writeBatch(db);
          calls.forEach(call => {
            batch.delete(doc(db, 'calls', call.id));
          });
          await batch.commit();
          setShowDeleteMenu(null);
        } catch (error) {
          console.error("Error deleting all calls:", error);
        }
      },
      'حذف الكل',
      'error'
    );
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-transparent relative overflow-hidden" dir="rtl">
      {/* Background Glows */}

      {/* Header */}
      <div className={`px-5 pt-safe pb-4 sticky top-0 z-30 flex items-center justify-between transition-all ${
        isNeumorphic ? 'bg-[var(--bg-primary)] mb-4' : 
        uiPrefs?.headerStyle === 'ios' ? 'bg-[var(--bg-secondary)] border-b border-[var(--border-color)]' :
        uiPrefs?.headerStyle === 'floating' ? 'bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-2xl shadow-lg mt-2 mx-2' :
        uiPrefs?.headerStyle === 'minimal' ? 'bg-[var(--bg-primary)] border-b border-[var(--border-color)] shadow-none' :
        uiPrefs?.headerStyle === 'rounded' ? 'glass bg-[var(--bg-primary)] rounded-b-3xl shadow-md border-b-2 border-brand-500/10' :
        'border-b border-[var(--border-color)] glass bg-[var(--bg-primary)]'
      } ${uiPrefs?.homeStyle === 'delta-old' ? 'bg-[var(--color-brand-500)]' : ''}`}>
        <div className="flex items-center gap-3">
          <div 
            className={`relative cursor-pointer group flex-shrink-0 ${isNeumorphic ? 'w-12 h-12 rounded-full shadow-[inset_2px_2px_5px_var(--neu-shadow-dark),inset_-2px_-2px_5px_var(--neu-shadow-light)] p-1 bg-[var(--bg-primary)] flex justify-center items-center' : ''}`}
            onClick={() => navigate('/profile')}
          >
            <img 
              src={(currentUserDoc?.photoURL || user.photoURL) || `https://ui-avatars.com/api/?name=${(currentUserDoc?.displayName || user.displayName) || 'User'}&background=0ea5e9&color=fff`} 
              alt="Profile" 
              className={`w-10 h-10 object-cover shadow-sm group-hover:scale-105 transition-transform ${isNeumorphic ? 'rounded-full w-full h-full' : 'rounded-full border border-[var(--border-color)]'}`}
              referrerPolicy="no-referrer"
            />
            <div className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-emerald-500 rounded-full border-2 border-[var(--bg-primary)]"></div>
          </div>
          <div>
            <p className={`text-[10px] font-black uppercase tracking-widest mb-0.5 ${uiPrefs?.homeStyle === 'delta-old' ? 'text-white/80' : 'text-[var(--text-secondary)]'}`}>
              سجل المكالمات
            </p>
            <h1 className={`text-lg font-black tracking-tight ${uiPrefs?.homeStyle === 'delta-old' ? 'text-white' : 'text-[var(--text-primary)]'}`}>
              {(currentUserDoc?.displayName || user.displayName) || 'مستخدم jojo'}
            </h1>
          </div>
        </div>

        <div className="flex gap-2">
          {calls.length > 0 && (
            <button 
              onClick={handleDeleteAllCalls}
              className={`w-10 h-10 flex items-center justify-center rounded-full transition-all active:scale-90 border border-rose-500/20 text-rose-500 hover:bg-rose-500/10 ${isNeumorphic ? 'neu-flat text-rose-500/80 shadow-none' : 'bg-[var(--bg-secondary)] text-rose-500'}`}
            >
              <Trash2 className="w-5 h-5" />
            </button>
          )}
          <button 
            onClick={() => navigate('/')}
            className={`w-10 h-10 flex items-center justify-center rounded-full transition-all active:scale-90 shadow-sm ${uiPrefs?.homeStyle === 'delta-old' ? 'text-white hover:bg-white/10' : (isNeumorphic ? 'neu-flat text-[var(--text-secondary)]' : 'bg-[var(--bg-secondary)] border border-[var(--border-color)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]')}`}
          >
            <ArrowRight className="w-5 h-5" />
          </button>
        </div>
      </div>

      <div className={`flex-1 overflow-y-auto px-6 pb-[env(safe-area-inset-bottom,20px)] relative z-10 custom-scrollbar ${isNeumorphic ? 'm-4 rounded-[2rem] shadow-[0_0_20px_10px_rgba(0,0,0,0.1)] border-[0.5px] border-white/5 neu-flat bg-[var(--bg-primary)]' : ''}`}>
        <div className="max-w-3xl mx-auto w-full py-8 pb-32">
          {loading ? (
            <div className="flex justify-center py-24">
              <div className="w-12 h-12 border-4 border-brand-500/20 border-t-brand-500 rounded-full animate-spin"></div>
            </div>
          ) : calls.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-32 text-center">
              <div className="w-24 h-24 bg-slate-900 border-2 border-dashed border-white/10 rounded-[40px] flex items-center justify-center text-slate-700 mb-8 shadow-inner">
                <Phone className="w-12 h-12" />
              </div>
              <h2 className="text-2xl font-black text-white mb-2 tracking-tight">لا توجد مكالمات</h2>
              <p className="text-slate-500 font-bold">سجل مكالماتك سيظهر هنا بمجرد البدء.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {calls.map((call) => {
                const isMe = call.senderId === user.uid;
                const otherUserId = call.participants?.find((p: string) => p !== user.uid);
                
                // For group calls, use group info, otherwise use user info
                const displayInfo = call.isGroup && call.groupId 
                  ? cache[call.groupId] 
                  : (otherUserId ? cache[otherUserId] : null);

                return (
                  <motion.div 
                    layout
                    key={call.id}
                    onClick={() => call.chatId && navigate(`/chats/${call.chatId}`)}
                    className="group relative bg-[#0f1115]/60 backdrop-blur-xl border border-white/5 rounded-[2rem] p-4 flex items-center justify-between hover:bg-slate-900/80 transition-all duration-300 shadow-xl overflow-hidden"
                  >
                    <div className="absolute inset-0 bg-gradient-to-r from-brand-500/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none" />

                    <div className="flex items-center gap-4 flex-1 min-w-0 relative z-10">
                      <div className="relative flex-shrink-0">
                        <div className={cn(
                          "w-14 h-14 rounded-full overflow-hidden border-2 border-slate-800 shadow-2xl transition-all duration-500 group-hover:scale-105 ring-1 ring-white/5",
                          call.isGroup ? "rounded-[18px]" : ""
                        )}>
                          <img 
                            src={displayInfo?.photoURL || displayInfo?.avatar || `https://ui-avatars.com/api/?name=${displayInfo?.displayName || displayInfo?.name || 'U'}&background=10b981&color=fff`} 
                            alt="" 
                            className="w-full h-full object-cover"
                            referrerPolicy="no-referrer"
                          />
                        </div>
                        <div className={cn(
                          "absolute -bottom-1 -right-1 w-6 h-6 rounded-lg flex items-center justify-center shadow-lg border-2 border-slate-950 transition-transform duration-300 group-hover:scale-110",
                          call.callStatus === 'missed' ? 'bg-rose-500 text-white' : 
                          call.callStatus === 'busy' ? 'bg-amber-500 text-white' :
                          isMe ? 'bg-brand-500 text-slate-950' : 'bg-emerald-500 text-white'
                        )}>
                          {call.callStatus === 'missed' ? (
                            <PhoneMissed className="w-3.5 h-3.5" />
                          ) : call.callStatus === 'busy' ? (
                            <Ban className="w-3.5 h-3.5" />
                          ) : isMe ? (
                            <PhoneOutgoing className="w-3.5 h-3.5" />
                          ) : (
                            <PhoneIncoming className="w-3.5 h-3.5" />
                          )}
                        </div>
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <h3 className="text-white font-black text-base tracking-tight truncate">
                            {displayInfo?.displayName || displayInfo?.name || 'مستخدم غير معروف'}
                          </h3>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-0.5">
                          <div className="flex items-center gap-1.5 bg-white/5 px-2 py-0.5 rounded-lg border border-white/5">
                            <span className={`text-[10px] font-black uppercase tracking-widest ${(call.callStatus === 'missed' || call.callStatus === 'ongoing' || call.callStatus === 'busy') && !isMe ? 'text-rose-400' : 'text-slate-500'}`}>
                              {isMe ? (
                                call.callStatus === 'missed' ? 'لم يتم الرد' :
                                call.callStatus === 'busy' ? 'مشغول' :
                                call.callStatus === 'ongoing' ? 'جارية' : 'صادرة'
                              ) : (
                                call.callStatus === 'missed' ? 'فائتة' : 
                                call.callStatus === 'busy' ? 'مشغول' : 
                                call.callStatus === 'ongoing' ? 'جارية' : 'مستلمة'
                              )}
                            </span>
                            <div className="w-1 h-1 rounded-full bg-slate-700" />
                            <span className="text-[10px] text-slate-500 font-black uppercase tracking-widest">
                              {call.callType === 'video' ? 'فيديو' : 'صوتية'}
                            </span>
                          </div>
                          
                          <div className="flex items-center gap-1 text-slate-500">
                            <Clock className="w-3 h-3" />
                            <span className="text-[10px] font-bold">
                              {call.createdAt?.toDate ? format(call.createdAt.toDate(), 'h:mm a', { locale: ar }) : 'الآن'}
                            </span>
                          </div>

                          {call.duration && call.duration > 0 && (
                            <div className="flex items-center gap-1 text-slate-600 border-r border-white/5 pr-2">
                              <span className="text-[10px] font-black tracking-tighter">
                                {Math.floor(call.duration / 60)}:{(call.duration % 60).toString().padStart(2, '0')}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-2 relative z-10">
                      <span className="text-[10px] text-[var(--text-secondary)] font-bold tracking-widest uppercase mt-2">
                        {call.createdAt ? format(call.createdAt.toDate(), 'h:mm a', { locale: ar }) : ''}
                      </span>
                      <div className="flex items-center gap-2">
                        {call.duration && call.duration > 0 ? (
                          <div className={`flex items-center gap-1 ${isNeumorphic ? 'bg-[var(--bg-primary)] border border-[var(--neu-shadow-dark)] text-[var(--text-secondary)]' : 'bg-[var(--border-color)] text-[var(--text-secondary)]'} px-2 py-1 rounded truncate`}>
                            <Clock className="w-3 h-3" />
                            <span className="text-[10px] font-bold font-mono">
                              {Math.floor(call.duration / 60)}:{(call.duration % 60).toString().padStart(2, '0')}
                            </span>
                          </div>
                        ) : null}
                        
                        <div className="relative">
                          <button 
                            onClick={(e) => {
                              e.stopPropagation();
                              setShowDeleteMenu(showDeleteMenu === call.id ? null : call.id);
                            }}
                            className={`w-8 h-8 rounded-xl flex items-center justify-center transition-colors ${isNeumorphic ? 'neu-flat text-[var(--text-secondary)] active:neu-pressed' : 'hover:bg-[var(--bg-tertiary)] text-[var(--text-secondary)]'}`}
                          >
                            <MoreVertical className="w-4 h-4" />
                          </button>

                          <AnimatePresence>
                            {showDeleteMenu === call.id && (
                              <motion.div 
                                initial={{ opacity: 0, scale: 0.9, y: 10 }}
                                animate={{ opacity: 1, scale: 1, y: 0 }}
                                exit={{ opacity: 0, scale: 0.9, y: 10 }}
                                className={`absolute left-0 top-full mt-2 w-36 rounded-2xl shadow-xl overflow-hidden z-50 border p-1 ${isNeumorphic ? 'bg-[var(--bg-primary)] border-[var(--neu-shadow-dark)]' : 'bg-[var(--bg-secondary)] border-[var(--border-color)]'}`}
                              >
                                <button 
                                  onClick={(e) => {
                                    handleDeleteCall(call.id, e);
                                  }}
                                  className="w-full flex items-center gap-2 px-3 py-2 text-rose-500 hover:bg-rose-500/10 rounded-xl transition-colors text-xs font-bold"
                                >
                                  <Trash2 className="w-4 h-4" />
                                  حذف السجل
                                </button>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
