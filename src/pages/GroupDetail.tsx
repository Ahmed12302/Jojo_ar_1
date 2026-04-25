import React, { useState, useEffect } from 'react';
import { User } from 'firebase/auth';
import { useParams, useNavigate } from 'react-router-dom';
import { doc, getDoc, onSnapshot, collection, updateDoc, setDoc, deleteDoc, arrayUnion, serverTimestamp, query, where, getDocs, addDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { ArrowRight, Users, UserPlus, Shield, Settings, Camera, Trash2, Edit2, Check, X, User as UserIcon, Link as LinkIcon, Copy, Phone, Video } from 'lucide-react';
import { useModal } from '../ModalContext';
import { useUpload } from '../UploadContext';
import { toast } from '../utils/toast';
import { useCall } from '../CallContext';
import { motion, AnimatePresence } from 'motion/react';
import { useTheme } from '../ThemeContext';

interface GroupDetailProps {
  user: User;
}

interface Group {
  name: string;
  description: string;
  type: 'public' | 'private';
  imageUrl?: string;
  coverUrl?: string;
  createdBy: string;
}

export default function GroupDetail({ user }: GroupDetailProps) {
  const { groupId } = useParams<{ groupId: string }>();
  const navigate = useNavigate();
  const { showConfirm, showAlert } = useModal();
  const { processImage } = useUpload();
  const { callUser, callGroup } = useCall();
  const { theme, uiPrefs } = useTheme();
  const isNeumorphic = theme?.startsWith('neumorphic');
  const [group, setGroup] = useState<(Group & { inviteCode?: string }) | null>(null);
  const [members, setMembers] = useState<any[]>([]);
  const [userRole, setUserRole] = useState<string | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [copied, setCopied] = useState(false);
  const [showFriendPicker, setShowFriendPicker] = useState(false);
  const [friends, setFriends] = useState<any[]>([]);
  const [loadingFriends, setLoadingFriends] = useState(false);

  useEffect(() => {
    if (showFriendPicker) {
      const fetchFriends = async () => {
        setLoadingFriends(true);
        try {
          const q = query(collection(db, `friends/${user.uid}/userFriends`));
          const snapshot = await getDocs(q);
          const friendsData = [];
          for (const friendDoc of snapshot.docs) {
            const userDoc = await getDoc(doc(db, 'users', friendDoc.id));
            if (userDoc.exists()) {
              friendsData.push({ id: friendDoc.id, ...userDoc.data() });
            }
          }
          setFriends(friendsData);
        } catch (error) {
          console.error('Error fetching friends:', error);
        } finally {
          setLoadingFriends(false);
        }
      };
      fetchFriends();
    }
  }, [showFriendPicker, user.uid]);

  const sendInvite = async (friend: any) => {
    if (!groupId || !group) return;
    
    try {
      // Find or create direct chat
      const q = query(
        collection(db, 'chats'),
        where('participants', 'array-contains', user.uid),
        where('type', '==', 'direct')
      );
      const snap = await getDocs(q);
      let chatId = null;
      snap.forEach(d => {
        if (d.data().participants.includes(friend.id)) {
          chatId = d.id;
        }
      });

      if (!chatId) {
        const chatRef = await addDoc(collection(db, 'chats'), {
          participants: [user.uid, friend.id],
          type: 'direct',
          lastMessage: 'دعوة للانضمام إلى مجموعة',
          lastMessageAt: serverTimestamp()
        });
        chatId = chatRef.id;
      }

      // Send invite message
      await addDoc(collection(db, `chats/${chatId}/messages`), {
        senderId: user.uid,
        type: 'groupInvite',
        groupId: groupId,
        groupName: group.name,
        groupImageUrl: group.imageUrl || '',
        inviteStatus: 'pending',
        createdAt: serverTimestamp(),
        text: `دعوة للانضمام إلى مجموعة: ${group.name}`
      });

      await updateDoc(doc(db, 'chats', chatId), {
        lastMessage: `دعوة للانضمام إلى مجموعة: ${group.name}`,
        lastMessageAt: serverTimestamp()
      });

      toast.success(`تم إرسال الدعوة إلى ${friend.displayName}`);
      setShowFriendPicker(false);
    } catch (error) {
      console.error('Error sending invite:', error);
      toast.error('فشل إرسال الدعوة');
    }
  };

  useEffect(() => {
    if (!groupId) return;
    const groupRef = doc(db, 'groups', groupId);
    const unsubscribe = onSnapshot(groupRef, (doc) => {
      if (doc.exists()) {
        const data = doc.data() as Group & { inviteCode?: string };
        setGroup(data);
        if (!isEditing) {
          setEditName(data.name);
          setEditDesc(data.description);
        }
        // Generate invite code if missing
        if (!data.inviteCode && userRole === 'admin') {
          const code = Math.random().toString(36).substring(2, 10).toUpperCase();
          updateDoc(groupRef, { inviteCode: code });
        }
      } else {
        navigate('/groups');
      }
    }, (error) => {
      console.error('Error fetching group detail:', error);
    });
    
    const membersRef = collection(db, 'groups', groupId, 'members');
    const unsubscribeMembers = onSnapshot(membersRef, (snapshot) => {
      const membersData = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as { id: string, role: string }));
      setMembers(membersData);
      const currentUserMember = membersData.find(m => m.id === user.uid);
      if (currentUserMember) setUserRole(currentUserMember.role);
    }, (error) => {
      console.error('Error fetching group members:', error);
    });

    return () => { unsubscribe(); unsubscribeMembers(); };
  }, [groupId, user.uid, isEditing, userRole]);

  const copyInviteLink = () => {
    if (!group?.inviteCode) return;
    const link = `${window.location.origin}/join/${group.inviteCode}`;
    navigator.clipboard.writeText(link);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
    toast.success('تم نسخ رابط الدعوة');
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>, type: 'image' | 'cover') => {
    if (!groupId || userRole !== 'admin') return;
    if (e.target.files && e.target.files[0]) {
      try {
        const base64 = await processImage(e.target.files[0]);
        await updateDoc(doc(db, 'groups', groupId), {
          [type === 'image' ? 'imageUrl' : 'coverUrl']: base64
        });
        if (type === 'image') {
          await updateDoc(doc(db, 'chats', groupId), {
            imageUrl: base64
          });
        }
      } catch (error) {
        console.error(error);
        showAlert('خطأ', 'فشل رفع الصورة', 'error');
      }
    }
  };

  const saveDetails = async () => {
    if (!groupId || userRole !== 'admin') return;
    try {
      await updateDoc(doc(db, 'groups', groupId), {
        name: editName,
        description: editDesc
      });
      await updateDoc(doc(db, 'chats', groupId), {
        name: editName
      });
      setIsEditing(false);
    } catch (error) {
      console.error(error);
      showAlert('خطأ', 'فشل حفظ التعديلات', 'error');
    }
  };

  const addMember = async (userId: string) => {
    if (!groupId) return;
    await setDoc(doc(db, 'groups', groupId, 'members', userId), {
      userId,
      role: 'member',
      joinedAt: serverTimestamp()
    });
    // Add to chat participants
    await updateDoc(doc(db, 'chats', groupId), {
      participants: arrayUnion(userId)
    });
  };

  const assignAdmin = async (userId: string) => {
    if (!groupId || userRole !== 'admin') return;
    await updateDoc(doc(db, 'groups', groupId, 'members', userId), {
      role: 'admin'
    });
  };

  const handleDeleteGroup = () => {
    if (!groupId || userRole !== 'admin') return;
    showConfirm(
      'حذف المجموعة',
      'هل أنت متأكد من حذف هذه المجموعة نهائياً؟ لا يمكن التراجع عن هذا الإجراء.',
      async () => {
        try {
          await deleteDoc(doc(db, 'groups', groupId));
          await deleteDoc(doc(db, 'chats', groupId));
          navigate('/groups');
        } catch (error) {
          console.error('Error deleting group:', error);
          showAlert('خطأ', 'حدث خطأ أثناء حذف المجموعة.', 'error');
        }
      },
      'حذف نهائي',
      'error'
    );
  };

  if (!group) return <div className="min-h-screen bg-slate-950 flex items-center justify-center text-white">جاري التحميل...</div>;

  return (
    <div className="flex-1 flex flex-col h-full bg-slate-950 text-white overflow-y-auto" dir="rtl">
      <div className="relative h-48 bg-slate-900 group">
        {group.coverUrl && <img src={group.coverUrl} alt="Cover" className="w-full h-full object-cover" />}
        {userRole === 'admin' && (
          <label className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center cursor-pointer transition-opacity">
            <Camera className="w-8 h-8 text-white" />
            <input type="file" accept="image/*" className="hidden" onChange={(e) => handleImageUpload(e, 'cover')} />
          </label>
        )}
        <button onClick={() => navigate(`/chats/${groupId}`)} className="absolute top-safe mt-4 right-4 p-2 bg-black/50 backdrop-blur-md rounded-full transition-colors z-10 
          w-10 h-10 flex items-center justify-center text-white border border-white/10 hover:bg-black/70 active:scale-95 shadow-lg">
          <ArrowRight className="w-6 h-6" />
        </button>
      </div>
      
      <div className="px-6 -mt-12 relative z-10">
        <div className="flex justify-between items-end">
          <div className="relative group/avatar">
            <div className="w-24 h-24 rounded-full border-4 border-slate-950 overflow-hidden bg-slate-800 shadow-xl">
              {group.imageUrl ? <img src={group.imageUrl} alt="Group" className="w-full h-full object-cover" /> : <Users className="w-full h-full p-4 text-slate-500" />}
            </div>
            {userRole === 'admin' && (
              <label className="absolute inset-0 bg-black/40 opacity-0 group-hover/avatar:opacity-100 rounded-full flex items-center justify-center cursor-pointer transition-opacity">
                <Camera className="w-6 h-6 text-white" />
                <input type="file" accept="image/*" className="hidden" onChange={(e) => handleImageUpload(e, 'image')} />
              </label>
            )}
          </div>
          
          {userRole === 'admin' && !isEditing && (
            <button onClick={() => setIsEditing(true)} className="p-2 bg-white/10 hover:bg-white/20 rounded-xl transition-colors mb-2">
              <Edit2 className="w-5 h-5" />
            </button>
          )}
          <div className="flex gap-2 mb-2">
            <button 
              onClick={() => {
                const otherMembers = members.filter(m => m.id !== user.uid).map(m => m.id);
                if (otherMembers.length === 0) return toast.error('لا يوجد أعضاء لبدء مكالمة');
                callGroup(groupId!, group.name, group.imageUrl || undefined, otherMembers);
              }}
              className="p-2 bg-brand-500/10 text-brand-500 hover:bg-brand-500/20 rounded-xl transition-colors"
            >
              <Video className="w-5 h-5" />
            </button>
            <button 
              onClick={() => {
                const otherMembers = members.filter(m => m.id !== user.uid).map(m => m.id);
                if (otherMembers.length === 0) return toast.error('لا يوجد أعضاء لبدء مكالمة');
                callGroup(groupId!, group.name, group.imageUrl || undefined, otherMembers);
              }}
              className="p-2 bg-brand-500/10 text-brand-500 hover:bg-brand-500/20 rounded-xl transition-colors"
            >
              <Phone className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="mt-4">
          {isEditing ? (
            <div className="space-y-4 bg-white/5 p-4 rounded-2xl border border-white/10">
              <input 
                type="text" 
                value={editName}
                onChange={e => setEditName(e.target.value)}
                className="w-full bg-slate-900 border border-white/10 rounded-xl p-3 text-white font-bold"
                placeholder="اسم المجموعة"
              />
              <textarea 
                value={editDesc}
                onChange={e => setEditDesc(e.target.value)}
                className="w-full bg-slate-900 border border-white/10 rounded-xl p-3 text-white resize-none"
                placeholder="وصف المجموعة"
                rows={3}
              />
              <div className="flex gap-2">
                <button onClick={saveDetails} className="flex-1 bg-brand-500 text-slate-950 font-bold py-2 rounded-xl flex items-center justify-center gap-2">
                  <Check className="w-4 h-4" /> حفظ
                </button>
                <button onClick={() => { setIsEditing(false); setEditName(group.name); setEditDesc(group.description); }} className="flex-1 bg-slate-800 text-white font-bold py-2 rounded-xl flex items-center justify-center gap-2">
                  <X className="w-4 h-4" /> إلغاء
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              <div>
                <h1 className="text-3xl font-black">{group.name}</h1>
                <p className="text-slate-400 mt-1">{group.description}</p>
              </div>
              
              <div className="flex flex-wrap gap-2">
                <button 
                  onClick={copyInviteLink}
                  className="flex items-center gap-2 px-4 py-2 bg-white/5 hover:bg-white/10 rounded-xl border border-white/10 transition-all text-sm font-bold"
                >
                  {copied ? <Check className="w-4 h-4 text-emerald-500" /> : <LinkIcon className="w-4 h-4 text-brand-500" />}
                  رابط الدعوة: <span className="text-brand-400 font-mono">{group.inviteCode}</span>
                </button>
                
                <button 
                  onClick={() => navigate(`/chats/${groupId}`)}
                  className="flex items-center gap-2 px-4 py-2 bg-brand-500 text-slate-950 rounded-xl hover:bg-brand-400 transition-all text-sm font-black"
                >
                  فتح المحادثة
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="px-6 mt-8 pb-8">
        <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
          <Users className="w-5 h-5 text-brand-500" /> الأعضاء ({members.length})
        </h2>
        
        <div className="space-y-2">
          {members.map(member => (
            <div key={member.id} className="flex items-center justify-between p-4 bg-slate-900/40 backdrop-blur-sm border border-white/5 rounded-2xl shadow-sm">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-slate-800 flex items-center justify-center">
                  <UserIcon className="w-5 h-5 text-slate-500" />
                </div>
                <span className="font-bold">{member.id === user.uid ? 'أنت' : member.id}</span>
              </div>
              <div className="flex items-center gap-3">
                <span className={`text-xs font-black px-2 py-1 rounded-lg ${member.role === 'admin' ? 'bg-brand-500/20 text-brand-500' : 'bg-slate-800 text-slate-400'}`}>
                  {member.role === 'admin' ? 'مشرف' : 'عضو'}
                </span>
                {userRole === 'admin' && member.role !== 'admin' && (
                  <button onClick={() => assignAdmin(member.id)} className="p-2 text-brand-500 hover:bg-brand-500/20 rounded-lg transition-colors" title="ترقية لمشرف">
                    <Shield className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        {userRole === 'admin' && (
          <div className="space-y-3 mt-6 pt-6 border-t border-white/10 pb-8">
            <button 
              onClick={() => setShowFriendPicker(true)}
              className="w-full p-4 bg-brand-500/10 text-brand-500 hover:bg-brand-500/20 rounded-2xl font-bold flex items-center justify-center gap-2 transition-colors"
            >
              <UserPlus className="w-5 h-5" />
              إضافة عضو جديد
            </button>
            <button 
              onClick={handleDeleteGroup}
              className="w-full p-4 bg-rose-500/10 text-rose-500 hover:bg-rose-500/20 rounded-2xl font-bold flex items-center justify-center gap-2 transition-colors"
            >
              <Trash2 className="w-5 h-5" />
              حذف المجموعة نهائياً
            </button>
          </div>
        )}
      </div>

      {/* Friend Picker Modal */}
      <AnimatePresence>
        {showFriendPicker && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowFriendPicker(false)}
              className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="relative w-full max-w-md glass-card border border-white/10 rounded-[32px] overflow-hidden shadow-2xl"
            >
              <div className="p-6 border-b border-white/5 flex items-center justify-between">
                <h3 className="text-xl font-black">دعوة أصدقاء</h3>
                <button onClick={() => setShowFriendPicker(false)} className="p-2 hover:bg-white/5 rounded-xl transition-colors">
                  <X className="w-5 h-5" />
                </button>
              </div>
              
              <div className="p-4 max-h-[60vh] overflow-y-auto custom-scrollbar">
                {loadingFriends ? (
                  <div className="flex justify-center py-8">
                    <div className="w-8 h-8 border-4 border-brand-500/20 border-t-brand-500 rounded-full animate-spin" />
                  </div>
                ) : friends.length === 0 ? (
                  <div className="text-center py-8 text-slate-500">
                    <Users className="w-12 h-12 mx-auto mb-3 opacity-20" />
                    <p>لا يوجد أصدقاء متاحون للدعوة</p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {friends.map(friend => (
                      <button 
                        key={friend.id}
                        onClick={() => sendInvite(friend)}
                        disabled={members.some(m => m.id === friend.id)}
                        className="w-full flex items-center justify-between p-3 hover:bg-white/5 rounded-2xl transition-colors group disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-12 h-12 rounded-xl overflow-hidden border border-white/10">
                            <img src={friend.photoURL || `https://ui-avatars.com/api/?name=${friend.displayName}&background=10b981&color=fff`} alt="" className="w-full h-full object-cover" />
                          </div>
                          <div className="text-right">
                            <p className="font-bold text-white">{friend.displayName}</p>
                            <p className="text-[10px] text-slate-500 uppercase tracking-widest">{friend.jojoId}</p>
                          </div>
                        </div>
                        {members.some(m => m.id === friend.id) ? (
                          <span className="text-[10px] bg-emerald-500/10 text-emerald-500 px-2 py-1 rounded-lg font-bold">عضو بالفعل</span>
                        ) : (
                          <div className="w-8 h-8 rounded-lg bg-brand-500/10 text-brand-500 flex items-center justify-center group-hover:bg-brand-500 group-hover:text-slate-950 transition-all">
                            <UserPlus className="w-4 h-4" />
                          </div>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
