import React, { useState, useEffect } from 'react';
import { User, signOut } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { auth, db } from '../../firebase';
import { ChevronLeft, User as UserIcon, Palette, Type, Shield, Bell, LogOut, Camera, Smartphone, Copy } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { toast } from '../../utils/toast';

export default function SettingsHub({ user }: { user: User }) {
  const navigate = useNavigate();
  const [profile, setProfile] = useState<any>(null);

  useEffect(() => {
    const unsubscribe = onSnapshot(doc(db, 'users', user.uid), (docSnap) => {
      if (docSnap.exists()) {
        setProfile(docSnap.data());
      }
    });
    return () => unsubscribe();
  }, [user.uid]);

  const handleLogout = async () => {
    try {
      await signOut(auth);
      navigate('/login');
    } catch (error) {
      console.error('Error signing out:', error);
    }
  };

  const handleSoundTest = () => {
    if (window.Android && typeof window.Android.playSound === 'function') {
      window.Android.playSound('message');
      toast.success('تم إرسال أمر الصوت لـ Android');
    } else {
      toast.error('أنت لست على تطبيق Android');
    }
  };

  const menuItems = [
    { icon: UserIcon, label: 'تعديل الملف الشخصي', path: '/settings/profile', color: 'text-blue-500', bg: 'bg-blue-500/10' },
    { icon: Palette, label: 'الثيمات والمظهر', path: '/settings/themes', color: 'text-purple-500', bg: 'bg-purple-500/10' },
    { icon: Type, label: 'خط التطبيق', path: '/settings/fonts', color: 'text-amber-500', bg: 'bg-amber-500/10' },
    { icon: Smartphone, label: 'واجهات التطبيق والرسائل', path: '/settings/interfaces', color: 'text-indigo-500', bg: 'bg-indigo-500/10' },
    { icon: Shield, label: 'الخصوصية والأمان', path: '/settings/privacy', color: 'text-emerald-500', bg: 'bg-emerald-500/10' },
    { icon: Bell, label: 'الإشعارات', path: '/settings/notifications', color: 'text-rose-500', bg: 'bg-rose-500/10' },
  ];

  const handleCopyId = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const idToCopy = profile?.jojoId || user.uid;
    navigator.clipboard.writeText(idToCopy);
    toast.success('تم نسخ المعرف بنجاح');
  };

  return (
    <div className="flex-1 overflow-y-auto mb-20 md:mb-0">
      {/* Header */}
      <div className="sticky top-0 z-40 bg-[var(--bg-primary)]/80 backdrop-blur-xl border-b border-[var(--border-color)] px-6 py-4 flex items-center justify-between">
        <h1 className="text-2xl font-black text-[var(--brand-500)] tracking-tight">الإعدادات</h1>
      </div>

      <div className="max-w-3xl mx-auto p-4 space-y-6 mt-4">
        
        {/* Profile Card Summary */}
        <div className="bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-3xl p-6 flex items-center gap-4 shadow-sm active:scale-[0.98] transition-transform">
          <div className="relative shrink-0">
            <img 
              src={profile?.photoURL || user.photoURL || `https://ui-avatars.com/api/?name=${encodeURIComponent(profile?.displayName || user.displayName || 'User')}&background=e2e8f0&color=0f172a`} 
              alt={profile?.displayName || user.displayName || 'User'} 
              className="w-20 h-20 rounded-full border-2 border-[var(--brand-500)] object-cover"
              referrerPolicy="no-referrer"
            />
            <Link to="/settings/profile" className="absolute bottom-0 right-0 p-1.5 bg-[var(--brand-500)] text-white rounded-full shadow-lg active:scale-90 transition-transform">
              <Camera className="w-4 h-4" />
            </Link>
          </div>
          <div className="flex-1 text-right flex flex-col justify-center">
            <h2 className="text-xl font-bold text-[var(--text-primary)]">{profile?.displayName || user.displayName}</h2>
            <p className="text-[var(--text-secondary)] text-sm mb-2">{user.email}</p>
            <div className="flex items-center gap-2 justify-end">
              <button 
                onClick={handleCopyId}
                className="w-6 h-6 flex items-center justify-center bg-[var(--bg-primary)] hover:bg-[var(--brand-500)]/10 text-[var(--text-secondary)] hover:text-[var(--brand-500)] border border-[var(--border-color)] hover:border-[var(--brand-500)]/30 rounded-md transition-all active:scale-90"
                title="نسخ المعرف"
              >
                <Copy className="w-3 h-3" />
              </button>
              <span className="text-[10px] font-mono select-all bg-[var(--bg-primary)] border border-[var(--border-color)] text-[var(--text-secondary)] px-2 py-1 rounded-md">{profile?.jojoId || user.uid}</span>
            </div>
          </div>
        </div>

        {/* Settings Menu */}
        <div className="bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-3xl overflow-hidden shadow-sm">
          {menuItems.map((item, index) => (
            <Link 
              key={item.path} 
              to={item.path}
              className={`flex flex-row-reverse items-center gap-4 p-4 hover:bg-[var(--bg-tertiary)] active:bg-[var(--bg-tertiary)] transition-colors active:scale-[0.99] ${index !== menuItems.length - 1 ? 'border-b border-[var(--border-color)]' : ''}`}
            >
              <div className={`w-10 h-10 rounded-xl flex shrink-0 items-center justify-center ${item.bg} ${item.color}`}>
                <item.icon className="w-5 h-5" />
              </div>
              <span className="flex-1 text-right font-bold text-[var(--text-primary)]">{item.label}</span>
              <ChevronLeft className="w-5 h-5 text-[var(--text-secondary)] opacity-50 shrink-0" />
            </Link>
          ))}
        </div>

        {/* Action List */}
        <div className="bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-3xl overflow-hidden shadow-sm">
          <button 
            onClick={handleLogout}
            className="w-full flex items-center gap-4 p-4 hover:bg-rose-500/10 active:bg-rose-500/10 transition-colors active:scale-[0.99] border-b border-[var(--border-color)]"
          >
            <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-rose-500/10 text-rose-500 shrink-0">
              <LogOut className="w-5 h-5" />
            </div>
            <span className="flex-1 text-right font-bold text-rose-500">تسجيل الخروج</span>
          </button>
          
          <button 
            onClick={handleSoundTest}
            className="w-full flex items-center gap-4 p-4 hover:bg-amber-500/10 active:bg-amber-500/10 transition-colors active:scale-[0.99]"
          >
            <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-amber-500/10 text-amber-500 shrink-0">
              <Bell className="w-5 h-5" />
            </div>
            <span className="flex-1 text-right font-bold text-amber-500">فحص صوت الأندرويد</span>
          </button>
        </div>

      </div>
    </div>
  );
}
