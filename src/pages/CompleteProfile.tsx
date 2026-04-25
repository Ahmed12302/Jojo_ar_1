import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { doc, updateDoc } from 'firebase/firestore';
import { updateProfile } from 'firebase/auth';
import { db, auth } from '../firebase';
import { useUpload } from '../UploadContext';
import { Camera } from 'lucide-react';
import { notificationService } from '../services/notificationService';

export default function CompleteProfile() {
  const navigate = useNavigate();
  const { processImage } = useUpload();
  const user = auth.currentUser;
  
  const [name, setName] = useState(user?.displayName || '');
  const [bio, setBio] = useState('مرحباً! أنا أستخدم تطبيق jojo للتواصل.');
  const [photoURL, setPhotoURL] = useState(user?.photoURL || '');
  const [loading, setLoading] = useState(false);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      try {
        const base64 = await processImage(e.target.files[0]);
        setPhotoURL(base64);
      } catch (error) {
        console.error(error);
      }
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    
    if (!name.trim()) {
      alert('يرجى إدخال اسمك');
      return;
    }

    setLoading(true);
    try {
      await updateProfile(user, {
        displayName: name
      });
      await updateDoc(doc(db, 'users', user.uid), {
        displayName: name,
        bio: bio,
        photoURL: photoURL,
        profileCompleted: true
      });
      
      // Notify admins
      notificationService.sendAdminNotification(
          "🔔 مستخدم جديد",
          `تم تسجيل حساب جديد: ${name}. بانتظار التفعيل.`,
          { type: 'admin_alert', target: 'users' }
      );
      
      navigate('/');
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen-dynamic bg-[#05070a] flex flex-col justify-center py-6 sm:py-12 px-4 sm:px-6 lg:px-8 relative overflow-hidden pt-safe pb-safe" dir="rtl">
      
      <div className="sm:mx-auto sm:w-full sm:max-w-md relative z-10 fade-up">
        <h2 className="mt-6 text-center text-4xl font-black text-white tracking-tighter">
          إكمال الملف الشخصي
        </h2>
        <p className="mt-3 text-center text-sm text-slate-400 font-bold px-8 leading-relaxed">
          يرجى إكمال بياناتك للمتابعة. الاسم والنبذة سيظهران لمن تتواصل معهم.
        </p>
      </div>

      <div className="mt-8 sm:mt-10 sm:mx-auto sm:w-full sm:max-w-md relative z-10 fade-up delay-100 flex-1 flex flex-col justify-center">
        <div className="bg-slate-900/60 backdrop-blur-3xl py-6 px-5 sm:py-8 shadow-2xl rounded-3xl sm:rounded-[40px] sm:px-8 border border-white/5 relative overflow-hidden group">
          {/* Subtle Shine Effect */}
          <div className="absolute inset-0 bg-gradient-to-tr from-transparent via-white/5 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000 ease-in-out" />
          
          <form onSubmit={handleSave} className="space-y-6 relative z-10 flex flex-col">
            
            <div className="flex justify-between items-center mb-4">
               <h2 className="text-xl font-black text-white/80">ملفي</h2>
               <button
                  type="submit"
                  disabled={loading}
                  className="py-2.5 px-6 rounded-2xl shadow-xl text-sm font-black text-slate-950 bg-brand-500 hover:bg-brand-400 border border-brand-400/20 active:scale-95 transition-all disabled:opacity-50 disabled:scale-100 flex items-center justify-center min-w-[100px]"
                >
                  {loading ? <div className="animate-spin rounded-full h-4 w-4 border-t-2 border-b-2 border-slate-950"></div> : 'التالي أو حفظ'}
                </button>
            </div>
            
            <div className="flex justify-center -mt-4">
              <div className="relative group/avatar">
                <div className="w-24 h-24 sm:w-32 sm:h-32 rounded-3xl sm:rounded-[40px] bg-slate-800 border-4 border-slate-950 overflow-hidden shadow-2xl transition-all duration-500 group-hover/avatar:scale-105 group-hover/avatar:rounded-2xl group-hover/avatar:-rotate-3">
                  {photoURL ? (
                    <img src={photoURL} alt="Profile" className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-brand-500/10 text-brand-500">
                      <Camera className="w-8 h-8 sm:w-10 sm:h-10" />
                    </div>
                  )}
                </div>
                <label className="absolute -bottom-2 -right-2 w-10 h-10 sm:w-12 sm:h-12 bg-brand-500 text-slate-950 rounded-xl sm:rounded-2xl flex items-center justify-center cursor-pointer shadow-xl hover:scale-110 active:scale-95 transition-all border-4 border-slate-950">
                  <Camera className="w-4 h-4 sm:w-6 sm:h-6" />
                  <input type="file" accept="image/*" className="hidden" onChange={handleImageUpload} />
                </label>
              </div>
            </div>

            <div className="space-y-1.5 flex-1">
              <label className="text-[10px] uppercase tracking-widest font-black text-slate-500 mr-4">اسم العرض</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="اسمك"
                className="block w-full bg-slate-950/60 border border-white/5 rounded-2xl py-3 px-5 text-white text-base font-black placeholder-slate-700 focus:outline-none focus:ring-2 focus:ring-brand-500/30 focus:border-brand-500 transition-all shadow-inner"
              />
            </div>

            <div className="space-y-1.5 flex-1">
              <label className="text-[10px] uppercase tracking-widest font-black text-slate-500 mr-4">الحالة / النبذة</label>
              <textarea
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="أخبرنا عن نفسك..."
                rows={2}
                className="block w-full bg-slate-950/60 border border-white/5 rounded-2xl py-3 px-5 text-white text-sm font-bold placeholder-slate-700 focus:outline-none focus:ring-2 focus:ring-brand-500/30 focus:border-brand-500 transition-all resize-none shadow-inner leading-relaxed"
              />
            </div>

          </form>
        </div>
        
        <div className="mt-12 text-center fade-up delay-200">
          <p className="text-slate-500 text-sm font-bold flex items-center justify-center gap-2">
            <span className="w-6 h-px bg-white/5" />
            نحترم خصوصيتك وأمان بياناتك
            <span className="w-6 h-px bg-white/5" />
          </p>
          <p className="text-[10px] text-slate-600 mt-2 font-bold uppercase tracking-[0.2em] opacity-50">
            JOJO SAFE COMMUNICATION
          </p>
        </div>
      </div>
    </div>
  );
}
