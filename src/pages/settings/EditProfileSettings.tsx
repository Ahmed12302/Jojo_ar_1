import React, { useState, useEffect, useRef } from 'react';
import { User } from 'firebase/auth';
import { doc, getDoc, updateDoc } from 'firebase/firestore';
import { updateProfile } from 'firebase/auth';
import { db } from '../../firebase';
import { ChevronRight, Save, Camera, Image as ImageIcon, User as UserIcon, Type, Briefcase, Phone, Check } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useUpload } from '../../UploadContext';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';

export default function EditProfileSettings({ user }: { user: User }) {
  const navigate = useNavigate();
  const { processImage } = useUpload();
  
  const [profile, setProfile] = useState<any>(null);
  const [uploadingState, setUploadingState] = useState<'idle' | 'photoURL' | 'coverURL'>('idle');
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [showSuccessAnim, setShowSuccessAnim] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);

  const [editForm, setEditForm] = useState({
    displayName: '',
    bio: '',
    title: '',
    phone: '',
    visibility: 'public',
    neumorphicText1: '',
    neumorphicText2: ''
  });

  useEffect(() => {
    const fetchProfile = async () => {
      const docSnap = await getDoc(doc(db, 'users', user.uid));
      if (docSnap.exists()) {
        const data = docSnap.data();
        setProfile(data);
        setEditForm({
          displayName: data.displayName || '',
          bio: data.bio || '',
          title: data.title || '',
          phone: data.phone || '',
          visibility: data.visibility || 'public',
          neumorphicText1: data.neumorphicText1 || 'MORPHISM',
          neumorphicText2: data.neumorphicText2 || 'DesigN'
        });
      }
    };
    fetchProfile();
  }, [user.uid]);

  const handleImageUpload = async (event: React.ChangeEvent<HTMLInputElement>, type: 'photoURL' | 'coverURL') => {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      setUploadingState(type);
      toast.loading('جاري رفع الصورة...');
      const url = await processImage(file);
      await updateDoc(doc(db, 'users', user.uid), { [type]: url });
      if (type === 'photoURL') {
        await updateProfile(user, { photoURL: url });
      }
      setProfile((prev: any) => ({ ...prev, [type]: url }));
      toast.dismiss();
      toast.success('تم التحديث بنجاح!');
    } catch (error) {
      toast.dismiss();
      toast.error('حدث خطأ أثناء الرفع!');
    } finally {
      setUploadingState('idle');
    }
  };

  const handleSave = async () => {
    if (!editForm.displayName.trim()) {
       toast.error('الاسم مطلوب!');
       return;
    }
    setSaveStatus('saving');
    try {
      await updateDoc(doc(db, 'users', user.uid), editForm);
      if (editForm.displayName !== user.displayName) {
         await updateProfile(user, { displayName: editForm.displayName });
      }
      setProfile((prev: any) => ({ ...prev, ...editForm }));
      setSaveStatus('saved');
      setShowSuccessAnim(true);
      
      // Delay to let the animation play out
      setTimeout(() => {
        setShowSuccessAnim(false);
        navigate(-1);
      }, 1500);
      
    } catch (error) {
      toast.error('حدث خطأ أثناء الحفظ!');
      setSaveStatus('idle');
    }
  };

  if (!profile) return <div className="p-8 text-center text-slate-500">جاري التحميل...</div>;

  return (
    <div className="flex-1 overflow-y-auto mb-20 md:mb-0 relative">
      <div className="sticky top-0 z-40 bg-[var(--bg-primary)]/80 backdrop-blur-xl border-b border-[var(--border-color)] px-4 py-4 flex items-center justify-between">
        <div className="flex-1 flex justify-start">
          <button onClick={() => navigate(-1)} className="p-2 bg-[var(--bg-secondary)] rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors">
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>
        <h1 className="text-xl font-black text-[var(--text-primary)]">تعديل الملف الشخصي</h1>
        
        <div className="flex-1 flex justify-end">
          <button 
            onClick={handleSave} 
            disabled={saveStatus === 'saving' || showSuccessAnim}
            className={`px-4 py-2 rounded-full font-bold text-sm flex items-center gap-2 transition-colors ${saveStatus === 'saving' ? 'bg-slate-500/10 text-slate-500' : 'bg-brand-500 text-white'}`}
          >
             {saveStatus === 'saving' ? <div className="w-4 h-4 border-2 border-current border-t-transparent flex items-center justify-center rounded-full animate-spin" /> : <Save className="w-4 h-4" />}
             حفظ
          </button>
        </div>
      </div>

      <div className="max-w-2xl mx-auto p-4 space-y-8 mt-2">

        {/* Cover & Avatar Header */}
         <div className="relative mb-16">
           <div className="relative h-48 md:h-64 rounded-3xl overflow-hidden bg-[var(--bg-secondary)] border border-[var(--border-color)] group shadow-sm w-full">
              {profile?.coverURL ? (
                <img src={profile.coverURL} alt="Cover" className={`w-full h-full object-cover transition-all duration-700 ${uploadingState === 'coverURL' ? 'opacity-50 scale-100' : 'group-hover:scale-105 opacity-100'}`} referrerPolicy="no-referrer" />
              ) : (
                <div className="w-full h-full bg-gradient-to-br from-[var(--brand-500)]/20 to-transparent" />
              )}
              
              {uploadingState === 'coverURL' && (
                <div className="absolute inset-0 flex items-center justify-center">
                  <div className="w-10 h-10 border-4 border-[var(--brand-500)] border-t-transparent rounded-full animate-spin shadow-lg"></div>
                </div>
              )}
              
              <button 
                onClick={() => uploadingState === 'idle' && coverInputRef.current?.click()}
                disabled={uploadingState !== 'idle'}
                className="absolute top-4 left-4 p-2.5 bg-black/50 backdrop-blur-md rounded-xl text-white hover:bg-black/70 transition-all font-bold text-xs flex items-center gap-2 border border-white/10 shadow-lg active:scale-95 disabled:opacity-0"
              >
                <ImageIcon className="w-4 h-4" /> تغيير الغلاف
              </button>
              <input 
                type="file" 
                ref={coverInputRef} 
                onChange={(e) => handleImageUpload(e, 'coverURL')} 
                accept="image/*" 
                className="hidden" 
              />
           </div>

            {/* Avatar */}
            <div className="absolute -bottom-12 right-8 z-10">
              <div className="relative group/avatar shrink-0">
                <img
                  src={profile?.photoURL || user.photoURL || `https://ui-avatars.com/api/?name=${encodeURIComponent(profile?.displayName || user.displayName || 'User')}&background=e2e8f0&color=0f172a`}
                  alt={profile?.displayName || user.displayName || 'User'}
                  className={`w-28 h-28 md:w-32 md:h-32 rounded-full border-4 border-[var(--bg-primary)] object-cover shadow-xl bg-[var(--bg-secondary)] shrink-0 transition-opacity flex items-center justify-center text-xs ${uploadingState === 'photoURL' ? 'opacity-50' : 'opacity-100'}`}
                  referrerPolicy="no-referrer"
                />
                
                {uploadingState === 'photoURL' && (
                  <div className="absolute inset-0 flex items-center justify-center">
                    <div className="w-8 h-8 md:w-10 md:h-10 border-4 border-[var(--brand-500)] border-t-transparent rounded-full animate-spin shadow-lg"></div>
                  </div>
                )}
                
                <button
                  onClick={() => uploadingState === 'idle' && fileInputRef.current?.click()}
                  disabled={uploadingState !== 'idle'}
                  className="absolute inset-0 bg-black/60 flex items-center justify-center opacity-0 group-hover/avatar:opacity-100 transition-all rounded-full text-white active:scale-95 disabled:hover:opacity-0 cursor-pointer"
                >
                  <Camera className="w-8 h-8 md:w-10 md:h-10" />
                </button>
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={(e) => handleImageUpload(e, 'photoURL')}
                  accept="image/*"
                  className="hidden"
                />
              </div>
            </div>
         </div>

         {/* Form Fields */}
         <div className="bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-3xl overflow-hidden shadow-sm flex flex-col">
             
             <div className="flex items-start px-4 py-3 border-b border-[var(--border-color)] focus-within:bg-[var(--bg-tertiary)]/50 transition-colors group">
                 <div className="w-10 pt-2 shrink-0 text-[var(--text-secondary)] group-focus-within:text-[var(--brand-500)] transition-colors flex justify-center">
                   <UserIcon className="w-5 h-5"/>
                 </div>
                 <div className="flex-1 space-y-1">
                   <label className="text-[11px] font-black uppercase text-[var(--text-secondary)] px-1">الاسم</label>
                   <input 
                     type="text" 
                     value={editForm.displayName}
                     onChange={e => setEditForm({...editForm, displayName: e.target.value})}
                     className="w-full bg-transparent text-[var(--text-primary)] outline-none transition-all text-sm font-bold px-1"
                   />
                 </div>
             </div>
             
             <div className="flex items-start px-4 py-3 border-b border-[var(--border-color)] focus-within:bg-[var(--bg-tertiary)]/50 transition-colors group">
                 <div className="w-10 pt-2 shrink-0 text-[var(--text-secondary)] group-focus-within:text-[var(--brand-500)] transition-colors flex justify-center">
                   <Type className="w-5 h-5"/>
                 </div>
                 <div className="flex-1 space-y-1">
                   <label className="text-[11px] font-black uppercase text-[var(--text-secondary)] px-1">النبذة (البايو)</label>
                   <textarea 
                     value={editForm.bio}
                     onChange={e => setEditForm({...editForm, bio: e.target.value})}
                     className="w-full bg-transparent text-[var(--text-primary)] outline-none transition-all resize-none text-sm font-medium px-1 leading-relaxed"
                     rows={2}
                   />
                 </div>
             </div>

             <div className="flex items-start px-4 py-3 border-b border-[var(--border-color)] focus-within:bg-[var(--bg-tertiary)]/50 transition-colors group">
                 <div className="w-10 pt-2 shrink-0 text-[var(--text-secondary)] group-focus-within:text-[var(--brand-500)] transition-colors flex justify-center">
                   <Briefcase className="w-5 h-5"/>
                 </div>
                 <div className="flex-1 space-y-1">
                   <label className="text-[11px] font-black uppercase text-[var(--text-secondary)] px-1">المسمى الوظيفي</label>
                   <input 
                     type="text" 
                     value={editForm.title}
                     onChange={e => setEditForm({...editForm, title: e.target.value})}
                     className="w-full bg-transparent text-[var(--text-primary)] outline-none transition-all text-sm font-medium px-1"
                   />
                 </div>
             </div>
             
             <div className="flex items-start px-4 py-3 focus-within:bg-[var(--bg-tertiary)]/50 transition-colors group">
                 <div className="w-10 pt-2 shrink-0 text-[var(--text-secondary)] group-focus-within:text-[var(--brand-500)] transition-colors flex justify-center">
                   <Phone className="w-5 h-5"/>
                 </div>
                 <div className="flex-1 space-y-1">
                   <label className="text-[11px] font-black uppercase text-[var(--text-secondary)] px-1">رقم الهاتف</label>
                   <input 
                     type="tel" 
                     value={editForm.phone}
                     onChange={e => setEditForm({...editForm, phone: e.target.value})}
                     dir="ltr"
                     className="w-full bg-transparent text-left text-[var(--text-primary)] outline-none transition-all text-sm font-medium px-1"
                   />
                 </div>
             </div>
             
         </div>

      </div>

      <AnimatePresence>
        {showSuccessAnim && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
          >
            <motion.div
              initial={{ scale: 0.5, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.8, opacity: 0, y: -20 }}
              transition={{ type: "spring", stiffness: 300, damping: 25 }}
              className="bg-[var(--bg-secondary)] p-8 rounded-[32px] flex flex-col items-center gap-6 shadow-2xl border border-[var(--border-color)] mx-4 w-full max-w-sm"
            >
              <motion.div
                 initial={{ scale: 0 }}
                 animate={{ scale: 1 }}
                 transition={{ type: "spring", stiffness: 200, damping: 15, delay: 0.1 }}
                 className="w-24 h-24 bg-emerald-500 rounded-full flex items-center justify-center text-white shadow-[0_0_40px_rgba(16,185,129,0.4)]"
              >
                <Check className="w-12 h-12" strokeWidth={3} />
              </motion.div>
              <div className="text-center space-y-2">
                <h2 className="text-2xl font-black text-[var(--text-primary)]">مكتمل!</h2>
                <p className="text-[var(--text-secondary)] font-bold">تم حفظ التغييرات بنجاح</p>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
