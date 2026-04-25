import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { collection, query, where, getDocs, doc, setDoc, serverTimestamp, updateDoc, arrayUnion } from 'firebase/firestore';
import { db } from '../firebase';
import { User } from 'firebase/auth';
import { Users, ArrowRight, Check, ShieldCheck, Globe, Lock } from 'lucide-react';
import { toast } from '../utils/toast';

interface JoinGroupProps {
  user: User;
}

export default function JoinGroup({ user }: JoinGroupProps) {
  const { inviteCode } = useParams<{ inviteCode: string }>();
  const navigate = useNavigate();
  const [group, setGroup] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [joining, setJoining] = useState(false);

  useEffect(() => {
    const fetchGroup = async () => {
      if (!inviteCode) return;
      try {
        const q = query(collection(db, 'groups'), where('inviteCode', '==', inviteCode));
        const snapshot = await getDocs(q);
        if (!snapshot.empty) {
          setGroup({ id: snapshot.docs[0].id, ...snapshot.docs[0].data() });
        }
      } catch (error) {
        console.error('Error fetching group:', error);
      } finally {
        setLoading(false);
      }
    };
    fetchGroup();
  }, [inviteCode]);

  const handleJoin = async () => {
    if (!group || !user) return;
    setJoining(true);
    try {
      // Check if already a member
      const memberRef = doc(db, 'groups', group.id, 'members', user.uid);
      await setDoc(memberRef, {
        userId: user.uid,
        role: 'member',
        joinedAt: serverTimestamp()
      });

      // Add to chat participants
      await updateDoc(doc(db, 'chats', group.id), {
        participants: arrayUnion(user.uid)
      });

      toast.success('تم الانضمام للمجموعة بنجاح');
      navigate(`/chats/${group.id}`);
    } catch (error) {
      console.error('Error joining group:', error);
      toast.error('فشل الانضمام للمجموعة');
    } finally {
      setJoining(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center text-white">
        <div className="w-12 h-12 border-4 border-brand-500/20 border-t-brand-500 rounded-full animate-spin" />
      </div>
    );
  }

  if (!group) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center text-white p-6" dir="rtl">
        <div className="w-20 h-20 bg-rose-500/10 rounded-full flex items-center justify-center mb-6">
          <Users className="w-10 h-10 text-rose-500" />
        </div>
        <h1 className="text-2xl font-black mb-2">رابط غير صالح</h1>
        <p className="text-slate-400 text-center mb-8">عذراً، يبدو أن رابط الدعوة هذا غير صالح أو قد انتهت صلاحيته.</p>
        <button 
          onClick={() => navigate('/groups')}
          className="px-8 py-3 bg-white/5 hover:bg-white/10 rounded-2xl font-bold transition-all"
        >
          العودة للمجموعات
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center p-6" dir="rtl">
      
      <div className="w-full max-w-md bg-slate-900/40 backdrop-blur-sm border border-white/10 rounded-[40px] p-8 shadow-2xl relative z-10">
        <div className="flex flex-col items-center text-center">
          <div className="relative mb-6">
            <div className="w-32 h-32 rounded-full overflow-hidden border-4 border-slate-800 shadow-2xl bg-slate-800">
              {group.imageUrl ? (
                <img src={group.imageUrl} alt={group.name} className="w-full h-full object-cover" />
              ) : (
                <Users className="w-full h-full p-8 text-slate-600" />
              )}
            </div>
            <div className="absolute -bottom-2 -right-2 w-10 h-10 bg-brand-500 rounded-full flex items-center justify-center border-4 border-slate-900 shadow-lg">
              <ShieldCheck className="w-5 h-5 text-slate-950" />
            </div>
          </div>

          <h1 className="text-3xl font-black text-white mb-2">{group.name}</h1>
          <p className="text-slate-400 mb-6 line-clamp-2">{group.description}</p>

          <div className="flex gap-4 mb-8 w-full">
            <div className="flex-1 bg-white/5 rounded-2xl p-4 border border-white/5">
              <div className="flex items-center justify-center gap-2 text-brand-400 mb-1">
                <Users className="w-4 h-4" />
                <span className="text-lg font-black">{group.membersCount || 0}</span>
              </div>
              <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest">عضو</p>
            </div>
            <div className="flex-1 bg-white/5 rounded-2xl p-4 border border-white/5">
              <div className="flex items-center justify-center gap-2 text-indigo-400 mb-1">
                {group.type === 'public' ? <Globe className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                <span className="text-sm font-black">{group.type === 'public' ? 'عامة' : 'خاصة'}</span>
              </div>
              <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest">نوع المجموعة</p>
            </div>
          </div>

          <button 
            onClick={handleJoin}
            disabled={joining}
            className="w-full py-4 bg-brand-500 text-slate-950 font-black rounded-2xl hover:bg-brand-400 transition-all shadow-xl shadow-brand-500/20 active:scale-95 disabled:opacity-50 flex items-center justify-center gap-3"
          >
            {joining ? (
              <div className="w-6 h-6 border-2 border-slate-950/20 border-t-slate-950 rounded-full animate-spin" />
            ) : (
              <>
                انضم الآن
                <ArrowRight className="w-5 h-5 rotate-180" />
              </>
            )}
          </button>

          <button 
            onClick={() => navigate('/groups')}
            className="mt-4 text-slate-500 hover:text-white text-sm font-bold transition-colors"
          >
            ليس الآن
          </button>
        </div>
      </div>
    </div>
  );
}
