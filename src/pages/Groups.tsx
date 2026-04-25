import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { User } from 'firebase/auth';
import { Users, Search, ArrowRight, Plus, X, Lock, Globe, UserPlus, Camera } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { doc, setDoc, serverTimestamp, collection, onSnapshot, query, deleteDoc, updateDoc, arrayUnion } from 'firebase/firestore';
import { db } from '../firebase';
import { useUpload } from '../UploadContext';
import { useModal } from '../ModalContext';
import { useTheme } from '../ThemeContext';

interface GroupsProps {
  user: User;
}

interface Group {
  id: string;
  name: string;
  description: string;
  type: 'public' | 'private';
  createdBy: string;
  membersCount: number;
  imageUrl?: string;
  coverUrl?: string;
}

export default function Groups({ user }: GroupsProps) {
  const navigate = useNavigate();
  const { processImage } = useUpload();
  const { showConfirm, showAlert } = useModal();
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [groupName, setGroupName] = useState('');
  const [groupDescription, setGroupDescription] = useState('');
  const [groupType, setGroupType] = useState<'public' | 'private'>('public');
  const [imageUrl, setImageUrl] = useState('');
  const [coverUrl, setCoverUrl] = useState('');
  const [groups, setGroups] = useState<Group[]>([]);
  const [userRoles, setUserRoles] = useState<Record<string, string>>({});
  const [currentUserDoc, setCurrentUserDoc] = useState<any>(null);
  const { theme, uiPrefs } = useTheme();
  const isNeumorphic = theme?.startsWith('neumorphic');

  useEffect(() => {
    const unsub = onSnapshot(doc(db, 'users', user.uid), (doc) => {
      if (doc.exists()) {
        setCurrentUserDoc(doc.data());
      }
    });
    return () => unsub();
  }, [user.uid]);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>, type: 'image' | 'cover') => {
    if (e.target.files && e.target.files[0]) {
      try {
        const base64 = await processImage(e.target.files[0]);
        if (type === 'image') setImageUrl(base64);
        else setCoverUrl(base64);
      } catch (error) {
        console.error(error);
      }
    }
  };

  useEffect(() => {
    const q = query(collection(db, 'groups'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const groupsData = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Group));
      setGroups(groupsData);
      
      // Fetch user roles for these groups
      groupsData.forEach(group => {
        onSnapshot(doc(db, 'groups', group.id, 'members', user.uid), (memberDoc) => {
          if (memberDoc.exists()) {
            setUserRoles(prev => ({ ...prev, [group.id]: memberDoc.data().role }));
          }
        }, (error) => {
          console.error('Error fetching group member role:', error);
        });
      });
    }, (error) => {
      console.error('Error fetching groups:', error);
    });
    return unsubscribe;
  }, [user.uid]);

  const createGroup = async () => {
    if (!groupName) return;
    const groupId = doc(collection(db, 'groups')).id;
    await setDoc(doc(db, 'groups', groupId), {
      name: groupName,
      description: groupDescription,
      type: groupType,
      createdBy: user.uid,
      createdAt: serverTimestamp(),
      membersCount: 1,
      imageUrl,
      coverUrl
    });
    await setDoc(doc(db, 'chats', groupId), {
      participants: [user.uid],
      name: groupName,
      isGroup: true,
      imageUrl,
      lastMessage: '',
      lastMessageTime: serverTimestamp()
    });
    await setDoc(doc(db, 'groups', groupId, 'members', user.uid), {
      userId: user.uid,
      role: 'admin',
      joinedAt: serverTimestamp()
    });
    setShowCreateModal(false);
    navigate(`/chats/${groupId}`);
  };

  const joinGroup = async (groupId: string) => {
    await setDoc(doc(db, 'groups', groupId, 'members', user.uid), {
      userId: user.uid,
      role: 'member',
      joinedAt: serverTimestamp()
    });
    // Add to chat participants
    await updateDoc(doc(db, 'chats', groupId), {
      participants: arrayUnion(user.uid)
    });
  };

  const inviteUser = async (groupId: string, toUserId: string) => {
    const invitationId = doc(collection(db, 'groupInvitations')).id;
    await setDoc(doc(db, 'groupInvitations', invitationId), {
      groupId,
      fromUserId: user.uid,
      toUserId,
      status: 'pending',
      createdAt: serverTimestamp()
    });
  };

  const deleteGroup = (groupId: string) => {
    showConfirm(
      'حذف المجموعة',
      'هل أنت متأكد من حذف هذه المجموعة نهائياً؟ لا يمكن التراجع عن هذا الإجراء.',
      async () => {
        try {
          await deleteDoc(doc(db, 'groups', groupId));
          await deleteDoc(doc(db, 'chats', groupId));
        } catch (error) {
          console.error('Error deleting group:', error);
          showAlert('خطأ', 'حدث خطأ أثناء حذف المجموعة.', 'error');
        }
      },
      'حذف نهائي',
      'error'
    );
  };

  const timerRef = useRef<NodeJS.Timeout | null>(null);

  const handleTouchStart = (groupId: string) => {
    if (userRoles[groupId] === 'admin') {
      timerRef.current = setTimeout(() => {
        deleteGroup(groupId);
      }, 800); // 800ms for long press
    }
  };

  const handleTouchEnd = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
    }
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
              المجموعات
            </p>
            <h1 className={`text-lg font-black tracking-tight ${uiPrefs?.homeStyle === 'delta-old' ? 'text-white' : 'text-[var(--text-primary)]'}`}>
              {(currentUserDoc?.displayName || user.displayName) || 'مستخدم jojo'}
            </h1>
          </div>
        </div>
        
        <div className="flex gap-2">
          <button 
            onClick={() => setShowCreateModal(true)}
            className={`w-10 h-10 flex items-center justify-center rounded-full transition-all active:scale-90 shadow-sm ${uiPrefs?.homeStyle === 'delta-old' ? 'text-[var(--text-primary)] bg-white/20 hover:bg-white/30' : (isNeumorphic ? 'neu-flat text-[var(--color-brand-400)] active:neu-pressed' : 'bg-[var(--color-brand-500)] text-[var(--bg-primary)] hover:bg-[var(--color-brand-400)] shadow-xl shadow-[var(--color-brand-500)]')}`}
          >
            <Plus className="w-5 h-5" />
          </button>
          <button 
            onClick={() => navigate('/')}
            className={`w-10 h-10 flex items-center justify-center rounded-full transition-all active:scale-90 shadow-sm ${uiPrefs?.homeStyle === 'delta-old' ? 'text-white hover:bg-white/10' : (isNeumorphic ? 'neu-flat text-[var(--text-secondary)] active:neu-pressed hover:text-[var(--text-primary)]' : 'bg-[var(--bg-secondary)] border border-[var(--border-color)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]')}`}
          >
            <ArrowRight className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Create Group Modal */}
      {showCreateModal && createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
          <div className="bg-slate-900/40 backdrop-blur-sm border border-white/10 rounded-[32px] p-8 w-full max-w-md shadow-2xl">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-2xl font-black text-white">إنشاء مجموعة جديدة</h2>
              <button onClick={() => setShowCreateModal(false)} className="text-slate-500 hover:text-white">
                <X className="w-6 h-6" />
              </button>
            </div>
            <input
              type="text"
              placeholder="اسم المجموعة"
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              className="w-full bg-white/5 border border-white/10 rounded-2xl p-4 text-white mb-4"
            />
            <textarea
              placeholder="وصف المجموعة"
              value={groupDescription}
              onChange={(e) => setGroupDescription(e.target.value)}
              className="w-full bg-white/5 border border-white/10 rounded-2xl p-4 text-white mb-4"
            />
            <div className="flex gap-4 mb-4">
              <label className={`flex-1 flex flex-col items-center justify-center gap-2 p-4 rounded-2xl border cursor-pointer overflow-hidden relative ${imageUrl ? 'border-brand-500' : 'bg-white/5 border-white/10 text-slate-400'}`}>
                {imageUrl && <img src={imageUrl} alt="Preview" className="absolute inset-0 w-full h-full object-cover opacity-50" />}
                <Camera className="w-5 h-5 relative z-10" /> 
                <span className="relative z-10 text-sm font-bold">{imageUrl ? 'تم اختيار الصورة' : 'صورة المجموعة'}</span>
                <input type="file" accept="image/*" className="hidden" onChange={(e) => handleImageUpload(e, 'image')} />
              </label>
              <label className={`flex-1 flex flex-col items-center justify-center gap-2 p-4 rounded-2xl border cursor-pointer overflow-hidden relative ${coverUrl ? 'border-brand-500' : 'bg-white/5 border-white/10 text-slate-400'}`}>
                {coverUrl && <img src={coverUrl} alt="Preview" className="absolute inset-0 w-full h-full object-cover opacity-50" />}
                <Camera className="w-5 h-5 relative z-10" /> 
                <span className="relative z-10 text-sm font-bold">{coverUrl ? 'تم اختيار الغلاف' : 'غلاف المجموعة'}</span>
                <input type="file" accept="image/*" className="hidden" onChange={(e) => handleImageUpload(e, 'cover')} />
              </label>
            </div>
            <div className="flex gap-4 mb-6">
              <button
                onClick={() => setGroupType('public')}
                className={`flex-1 flex items-center justify-center gap-2 p-4 rounded-2xl border ${groupType === 'public' ? 'bg-brand-500/20 border-brand-500 text-brand-500' : 'bg-white/5 border-white/10 text-slate-400'}`}
              >
                <Globe className="w-5 h-5" /> عامة
              </button>
              <button
                onClick={() => setGroupType('private')}
                className={`flex-1 flex items-center justify-center gap-2 p-4 rounded-2xl border ${groupType === 'private' ? 'bg-brand-500/20 border-brand-500 text-brand-500' : 'bg-white/5 border-white/10 text-slate-400'}`}
              >
                <Lock className="w-5 h-5" /> خاصة
              </button>
            </div>
            <button
              onClick={createGroup}
              className="w-full bg-brand-500 text-slate-950 font-black py-4 rounded-2xl hover:bg-brand-400 transition-all"
            >
              إنشاء المجموعة
            </button>
          </div>
        </div>, document.body
      )}

      <div className="flex-1 overflow-y-auto px-6 pb-32 md:pb-8 relative z-10">
        <div className="max-w-3xl mx-auto w-full py-8 space-y-10">
          
          {/* Groups List */}
          <div className="grid grid-cols-1 gap-4">
            {groups.filter(group => group.type === 'public' || userRoles[group.id]).map(group => (
              <div 
                key={group.id} 
                className="bg-slate-900/40 backdrop-blur-sm border border-white/5 rounded-[2.5rem] p-4 flex items-center justify-between cursor-pointer hover:bg-slate-800/60 transition-all shadow-sm group"
                onTouchStart={() => handleTouchStart(group.id)}
                onTouchEnd={handleTouchEnd}
                onClick={() => navigate(`/chats/${group.id}`)}
              >
                <div className="flex items-center gap-4 flex-1 min-w-0">
                  <div className="relative flex-shrink-0">
                    <div className="w-16 h-16 rounded-[1.5rem] overflow-hidden bg-slate-800 border-2 border-white/10 shadow-xl transition-all group-hover:scale-105 group-hover:rotate-2">
                      {group.imageUrl ? (
                        <img src={group.imageUrl} alt={group.name} className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full bg-brand-500/10 flex items-center justify-center text-brand-500">
                          <Users className="w-7 h-7" />
                        </div>
                      )}
                    </div>
                    <div className="absolute -bottom-1 -right-1 w-6 h-6 bg-slate-900 rounded-lg flex items-center justify-center border-2 border-slate-950">
                      {group.type === 'private' ? <Lock className="w-3 h-3 text-amber-500" /> : <Globe className="w-3 h-3 text-emerald-500" />}
                    </div>
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-lg font-black text-white truncate px-1">{group.name}</h3>
                    <p className="text-slate-500 text-xs font-bold line-clamp-1 mt-0.5 px-1">{group.description || 'لا يوجد وصف للمجموعة'}</p>
                    <div className="flex items-center gap-2 mt-2 px-1">
                      <div className="flex items-center gap-1.5 bg-white/5 px-2 py-0.5 rounded-lg border border-white/5">
                        <Users className="w-3 h-3 text-brand-500" />
                        <span className="text-[10px] font-black text-slate-400">{group.membersCount || 0} أعضاء</span>
                      </div>
                      <span className={`text-[9px] font-black uppercase tracking-widest px-2 py-0.5 rounded-lg ${userRoles[group.id] === 'admin' ? 'bg-amber-500/10 text-amber-500 border border-amber-500/20' : 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20'}`}>
                        {userRoles[group.id] === 'admin' ? 'مسؤول' : userRoles[group.id] ? 'عضو' : 'غير مشترك'}
                      </span>
                    </div>
                  </div>
                </div>
                
                <div className="flex gap-2">
                  {userRoles[group.id] === 'admin' && (
                    <button 
                      onClick={(e) => {
                        e.stopPropagation();
                        const userId = prompt('أدخل معرف المستخدم لدعوته:');
                        if (userId) inviteUser(group.id, userId);
                      }}
                      className="w-11 h-11 bg-white/5 flex items-center justify-center rounded-xl text-indigo-400 hover:bg-indigo-500 hover:text-white transition-all active:scale-90"
                      title="دعوة مستخدم"
                    >
                      <UserPlus className="w-5 h-5" />
                    </button>
                  )}
                  {!userRoles[group.id] && (
                    <button 
                      onClick={(e) => {
                        e.stopPropagation();
                        joinGroup(group.id);
                      }}
                      className="w-11 h-11 bg-brand-500/10 flex items-center justify-center rounded-xl text-brand-500 hover:bg-brand-500 hover:text-slate-950 transition-all active:scale-90"
                      title="انضمام"
                    >
                      <Plus className="w-6 h-6" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
