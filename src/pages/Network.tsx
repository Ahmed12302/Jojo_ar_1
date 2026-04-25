import React, { useState, useEffect } from 'react';
import { User } from 'firebase/auth';
import { collection, query, where, onSnapshot, getDocs, addDoc, serverTimestamp, doc, updateDoc, setDoc, getDoc, deleteDoc } from 'firebase/firestore';
import { db, auth } from '../firebase';
import { notificationService } from '../services/notificationService';
import { UserPlus, Check, X, Search, UserCheck, ShieldAlert, MessageSquare, Clock, ArrowRight, Users, Ban } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useModal } from '../ModalContext';
import { useTheme } from '../ThemeContext';

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  }
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData.map(provider => ({
        providerId: provider.providerId,
        displayName: provider.displayName,
        email: provider.email,
        photoUrl: provider.photoURL
      })) || []
    },
    operationType,
    path
  }
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  if (errInfo.error.includes('Missing or insufficient permissions')) {
    throw new Error(JSON.stringify(errInfo));
  }
}

interface NetworkProps {
  user: User;
}

export default function Network({ user }: NetworkProps) {
  const [searchResult, setSearchResult] = useState<any | null>(null);
  const [requests, setRequests] = useState<any[]>([]);
  const [sentRequests, setSentRequests] = useState<any[]>([]);
  const [friends, setFriends] = useState<any[]>([]);
  const [friendsIds, setFriendsIds] = useState<string[]>([]);
  const [blockedUsers, setBlockedUsers] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState<'friends' | 'requests' | 'blocked'>('friends');
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const navigate = useNavigate();
  const { showAlert, showConfirm } = useModal();
  const { theme, uiPrefs } = useTheme();
  const isNeumorphic = theme?.startsWith('neumorphic');

  useEffect(() => {
    // Create Test User if it doesn't exist
    const createTestUser = async () => {
      try {
        const testUserRef = doc(db, 'users', 'test-user-id');
        const testUserSnap = await getDoc(testUserRef);
        if (!testUserSnap.exists()) {
          await setDoc(testUserRef, {
            uid: 'test-user-id',
            jojoId: 'ID:000000',
            displayName: 'حساب تجريبي',
            email: 'test@jojo.app',
            photoURL: `https://ui-avatars.com/api/?name=Test&background=10b981&color=fff`,
            bio: 'أنا حساب تجريبي لاختبار المحادثات.',
            status: 'online',
            theme: 'emerald',
            createdAt: serverTimestamp()
          });
        }
      } catch (error) {
        // Silently ignore errors for test user creation as it's a helper feature
        console.warn('Test user creation skipped:', error);
      }
    };
    createTestUser();

    // Auto-sync friends from chats if friends list is empty
    const syncFriendsFromChats = async () => {
      try {
        const q = query(collection(db, 'chats'), where('participants', 'array-contains', user.uid));
        const chatSnap = await getDocs(q);
        
        for (const chatDoc of chatSnap.docs) {
          const participants = chatDoc.data().participants || [];
          const otherId = participants.find((id: string) => id !== user.uid);
          
          if (otherId) {
            // Check if already in friends list
            const friendRef = doc(db, `friends/${user.uid}/userFriends/${otherId}`);
            const friendSnap = await getDoc(friendRef);
            
            if (!friendSnap.exists()) {
              await setDoc(friendRef, {
                friendId: otherId,
                createdAt: serverTimestamp(),
                syncedFromChat: true
              });
            }
          }
        }
      } catch (error) {
        console.warn('Error syncing friends from chats:', error);
      }
    };
    syncFriendsFromChats();

    // Listen to friends list
    const qFriends = query(collection(db, `friends/${user.uid}/userFriends`));
    const unsubscribeFriends = onSnapshot(qFriends, async (snapshot) => {
      const ids = snapshot.docs.map(doc => doc.id);
      setFriendsIds(ids);
      
      const friendsData = [];
      for (const friendId of ids) {
        try {
          const friendDoc = await getDoc(doc(db, 'users', friendId));
          if (friendDoc.exists()) {
            friendsData.push({ id: friendId, ...friendDoc.data() });
          }
        } catch (error) {
          console.error('Error fetching friend data:', error);
        }
      }
      setFriends(friendsData);
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `friends/${user.uid}/userFriends`);
    });

    // Listen to incoming friend requests
    const qReq = query(
      collection(db, 'friendRequests'),
      where('toUserId', '==', user.uid)
    );
    const unsubscribeReq = onSnapshot(qReq, async (snapshot) => {
      const reqs = [];
      for (const docSnap of snapshot.docs) {
        const reqData = docSnap.data();
        if (reqData.status !== 'pending') continue;
        try {
          const senderDoc = await getDoc(doc(db, 'users', reqData.fromUserId));
          reqs.push({
            id: docSnap.id,
            ...reqData,
            sender: senderDoc.exists() ? senderDoc.data() : null
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.GET, `users/${reqData.fromUserId}`);
        }
      }
      setRequests(reqs);
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'friendRequests');
    });

    // Listen to sent friend requests
    const qSent = query(
      collection(db, 'friendRequests'),
      where('fromUserId', '==', user.uid)
    );
    const unsubscribeSent = onSnapshot(qSent, async (snapshot) => {
      const sent = [];
      for (const docSnap of snapshot.docs) {
        const reqData = docSnap.data();
        if (reqData.status !== 'pending') continue;
        try {
          const recipientDoc = await getDoc(doc(db, 'users', reqData.toUserId));
          sent.push({
            id: docSnap.id,
            ...reqData,
            recipient: recipientDoc.exists() ? recipientDoc.data() : null
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.GET, `users/${reqData.toUserId}`);
        }
      }
      setSentRequests(sent);
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'friendRequests');
    });

    // Listen to current user doc to get blocked lists
    const unsubscribeUser = onSnapshot(doc(db, 'users', user.uid), async (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        const blockedIds = data.blockedUsers || [];
        if (blockedIds.length === 0) {
          setBlockedUsers([]);
          return;
        }
        
        try {
          const bUsers = [];
          for (const uid of blockedIds) {
            const uDoc = await getDoc(doc(db, 'users', uid));
            if (uDoc.exists()) {
              bUsers.push({ id: uDoc.id, ...uDoc.data() });
            }
          }
          setBlockedUsers(bUsers);
        } catch (err) {
          console.error('Error fetching blocked users:', err);
        }
      }
    });

    return () => {
      unsubscribeFriends();
      unsubscribeReq();
      unsubscribeSent();
      unsubscribeUser();
    };
  }, [user.uid]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    
    setIsSearching(true);
    setSearchError('');
    setSearchResult(null);

    try {
      // Clean the query: remove all spaces, "ID:" prefix if exists, and convert to uppercase
      let baseQuery = searchQuery.replace(/\s+/g, '').toUpperCase();
      if (baseQuery.startsWith('ID:')) {
        baseQuery = baseQuery.substring(3);
      }
      
      // Search for both versions (with and without ID: prefix) to support all users
      const searchTerms = [baseQuery, `ID:${baseQuery}`];

      const q = query(collection(db, 'users'), where('jojoId', 'in', searchTerms));
      const snapshot = await getDocs(q);
      
      if (snapshot.empty) {
        setSearchError('لم يتم العثور على حساب بهذا المعرف.');
      } else {
        const foundUser = snapshot.docs[0].data();
        if (foundUser.uid === user.uid) {
          setSearchError('هذا هو معرف حسابك الشخصي.');
        } else {
          setSearchResult({ id: snapshot.docs[0].id, ...foundUser });
        }
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, 'users');
      setSearchError('حدث خطأ أثناء البحث.');
    } finally {
      setIsSearching(false);
    }
  };

  const handleSendRequest = async (toUserId: string) => {
    try {
      const foundUser = searchResult;
      if (!foundUser) return;

      // Special handling for Test Account (ID:000000)
      if (foundUser.jojoId === 'ID:000000' || foundUser.jojoId === '000000') {
        // Auto-accept: add to friends list
        await setDoc(doc(db, `friends/${user.uid}/userFriends/${toUserId}`), {
          friendId: toUserId,
          createdAt: serverTimestamp()
        });

        // Create a chat immediately
        const q = query(collection(db, 'chats'), 
          where('participants', 'array-contains', user.uid),
          where('type', '==', 'direct')
        );
        const chatSnap = await getDocs(q);
        let chatRef;
        const existingChat = chatSnap.docs.find(d => d.data().participants.includes(toUserId));

        if (existingChat) {
          chatRef = existingChat.ref;
        } else {
          chatRef = await addDoc(collection(db, 'chats'), {
            participants: [user.uid, toUserId],
            type: 'direct',
            lastMessage: 'مرحباً بك! أنا الحساب التجريبي.',
            lastMessageAt: serverTimestamp(),
            lastMessageSenderId: toUserId
          });

          await addDoc(collection(db, `chats/${chatRef.id}/messages`), {
            senderId: toUserId,
            text: 'مرحباً بك! أنا الحساب التجريبي. يمكنك تجربة إرسال الرسائل هنا.',
            createdAt: serverTimestamp()
          });
        }

        showAlert('نجاح', 'تمت إضافة الحساب التجريبي بنجاح!', 'success');
        setSearchResult(null);
        setSearchQuery('');
        navigate(`/chats/${chatRef.id}`);
        return;
      }

      // Check if already friends
      if (friendsIds.includes(toUserId)) {
        showAlert('تنبيه', 'هذا المستخدم موجود بالفعل في قائمة أصدقائك.', 'info');
        return;
      }

      // Check if request already exists
      const qCheck = query(
        collection(db, 'friendRequests'),
        where('fromUserId', '==', user.uid)
      );
      const snapCheck = await getDocs(qCheck);
      const existingReq = snapCheck.docs.find(d => d.data().toUserId === toUserId && d.data().status === 'pending');
      if (existingReq) {
        showAlert('تنبيه', 'لقد قمت بإرسال طلب صداقة مسبقاً لهذا الحساب.', 'info');
        return;
      }

      await addDoc(collection(db, 'friendRequests'), {
        fromUserId: user.uid,
        toUserId,
        status: 'pending',
        createdAt: serverTimestamp()
      });

      // Send notification
      notificationService.sendFriendRequestNotification(toUserId, user.displayName || 'مستخدم jojo');

      showAlert('نجاح', 'تم إرسال طلب الصداقة بنجاح!', 'success');
      setSearchResult(null);
      setSearchQuery('');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'friendRequests');
    }
  };

  const handleAcceptRequest = async (request: any) => {
    try {
      await updateDoc(doc(db, 'friendRequests', request.id), {
        status: 'accepted'
      });

      await setDoc(doc(db, `friends/${user.uid}/userFriends/${request.fromUserId}`), {
        friendId: request.fromUserId,
        createdAt: serverTimestamp()
      });
      await setDoc(doc(db, `friends/${request.fromUserId}/userFriends/${user.uid}`), {
        friendId: user.uid,
        createdAt: serverTimestamp()
      });

      // Check if chat already exists
      const q = query(collection(db, 'chats'), 
        where('participants', 'array-contains', user.uid),
        where('type', '==', 'direct')
      );
      const snap = await getDocs(q);
      let existingChatId = null;
      snap.forEach(d => {
        if (d.data().participants.includes(request.fromUserId)) {
          existingChatId = d.id;
        }
      });

      if (!existingChatId) {
        const chatRef = await addDoc(collection(db, 'chats'), {
          participants: [user.uid, request.fromUserId],
          type: 'direct',
          lastMessage: 'أنتم الآن أصدقاء، يمكنكم بدء المحادثة!',
          lastMessageAt: serverTimestamp()
        });

        await addDoc(collection(db, `chats/${chatRef.id}/messages`), {
          senderId: request.fromUserId,
          text: 'أنتم الآن أصدقاء، يمكنكم بدء المحادثة!',
          createdAt: serverTimestamp()
        });
      }

      // Send notification
      notificationService.sendFriendAcceptNotification(request.fromUserId, user.displayName || 'مستخدم jojo');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'friendRequests');
    }
  };

  const handleRejectRequest = async (requestId: string) => {
    try {
      await updateDoc(doc(db, 'friendRequests', requestId), {
        status: 'rejected'
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `friendRequests/${requestId}`);
    }
  };

  const handleCancelRequest = async (requestId: string) => {
    try {
      await deleteDoc(doc(db, 'friendRequests', requestId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `friendRequests/${requestId}`);
    }
  };

  const handleMessageFriend = async (friendId: string) => {
    try {
      const q = query(collection(db, 'chats'), 
        where('participants', 'array-contains', user.uid),
        where('type', '==', 'direct')
      );
      const snap = await getDocs(q);
      let foundChatId = null;
      snap.forEach(d => {
        if (d.data().participants.includes(friendId)) {
          foundChatId = d.id;
        }
      });
      
      if (foundChatId) {
        navigate(`/chats/${foundChatId}`);
      } else {
        const chatRef = await addDoc(collection(db, 'chats'), {
          participants: [user.uid, friendId],
          type: 'direct',
          lastMessage: '',
          lastMessageAt: serverTimestamp()
        });
        navigate(`/chats/${chatRef.id}`);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'chats');
    }
  };

  const handleRemoveFriend = (friendId: string) => {
    showConfirm(
      'حذف صديق',
      'هل أنت متأكد من حذف هذا الصديق؟ سيتم إنهاء الصداقة ولكن ستبقى المحادثات.',
      async () => {
        try {
          await deleteDoc(doc(db, `friends/${user.uid}/userFriends/${friendId}`));
          await deleteDoc(doc(db, `friends/${friendId}/userFriends/${user.uid}`));
        } catch (error) {
          handleFirestoreError(error, OperationType.DELETE, `friends/${user.uid}/userFriends/${friendId}`);
        }
      },
      'حذف الآن',
      'warning'
    );
  };

  const handleUnblockUser = async (targetId: string) => {
    try {
      const userRef = doc(db, 'users', user.uid);
      const userDoc = await getDoc(userRef);
      if (userDoc.exists()) {
        const data = userDoc.data();
        const newBlocked = (data.blockedUsers || []).filter((id: string) => id !== targetId);
        await updateDoc(userRef, { blockedUsers: newBlocked });
        showAlert('نجاح', 'تم رفع الحظر عن هذا المستخدم.', 'success');
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${user.uid}`);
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
              src={user.photoURL || `https://ui-avatars.com/api/?name=${user.displayName || 'User'}&background=0ea5e9&color=fff`} 
              alt="Profile" 
              className={`w-10 h-10 object-cover shadow-sm group-hover:scale-105 transition-transform ${isNeumorphic ? 'rounded-full w-full h-full' : 'rounded-full border border-[var(--border-color)]'}`}
              referrerPolicy="no-referrer"
            />
            <div className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-emerald-500 rounded-full border-2 border-[var(--bg-primary)]"></div>
          </div>
          <div>
            <p className={`text-[10px] font-black uppercase tracking-widest mb-0.5 ${uiPrefs?.homeStyle === 'delta-old' ? 'text-white/80' : 'text-[var(--text-secondary)]'}`}>
              الأصدقاء والشبكة
            </p>
            <h1 className={`text-lg font-black tracking-tight ${uiPrefs?.homeStyle === 'delta-old' ? 'text-white' : 'text-[var(--text-primary)]'}`}>
              {user.displayName || 'مستخدم jojo'}
            </h1>
          </div>
        </div>
        
        <button 
          onClick={() => navigate('/')}
          className={`w-10 h-10 flex items-center justify-center rounded-full transition-all active:scale-90 shadow-sm ${uiPrefs?.homeStyle === 'delta-old' ? 'text-white hover:bg-white/10' : (isNeumorphic ? 'neu-flat text-[var(--text-secondary)] active:neu-pressed hover:text-[var(--text-primary)]' : 'bg-[var(--bg-secondary)] border border-[var(--border-color)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]')}`}
        >
          <ArrowRight className="w-5 h-5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-6 pb-32 md:pb-8 relative z-10">
        <div className="max-w-3xl mx-auto w-full py-8 space-y-10">
          
          <div className="flex bg-slate-900/50 p-1.5 rounded-2xl mb-6 shadow-inner">
            <button 
              onClick={() => setActiveTab('friends')}
              className={`flex-1 py-3 text-[10px] sm:text-xs font-black rounded-xl transition-all uppercase tracking-widest ${activeTab === 'friends' ? 'bg-indigo-500 text-white shadow-lg' : 'text-slate-500 hover:text-white'}`}
            >
              الأصدقاء
            </button>
            <button 
              onClick={() => setActiveTab('requests')}
              className={`flex-1 py-3 text-[10px] sm:text-xs font-black rounded-xl transition-all relative uppercase tracking-widest ${activeTab === 'requests' ? 'bg-brand-500 text-slate-900 shadow-lg' : 'text-slate-500 hover:text-white'}`}
            >
              الطلبات
              {requests.length > 0 && (
                <span className="absolute top-2 right-2 w-2 h-2 bg-rose-500 rounded-full animate-pulse" />
              )}
            </button>
            <button 
              onClick={() => setActiveTab('blocked')}
              className={`flex-1 py-3 text-[10px] sm:text-xs font-black rounded-xl transition-all uppercase tracking-widest ${activeTab === 'blocked' ? 'bg-rose-500 text-white shadow-lg' : 'text-slate-500 hover:text-white'}`}
            >
              قائمة الحظر
            </button>
          </div>

          {activeTab === 'friends' && (
            <div className="space-y-10 animate-in fade-in slide-in-from-bottom-4 duration-300">
              {/* 1. Add Friend Section */}
              <section className="bg-slate-900/40 backdrop-blur-sm border border-white/5 rounded-[2rem] p-6 shadow-lg relative overflow-hidden group">
                <div className="flex items-center justify-between mb-6">
                  <h2 className="text-lg font-black text-white flex items-center gap-3">
                    <div className="w-1 h-5 bg-brand-500 rounded-full shadow-lg shadow-brand-500/50"></div>
                    إضافة صديق جديد
                  </h2>
                  <button 
                    onClick={() => {
                      if (window.Android && typeof window.Android.shareText === 'function') {
                        let myId = user.uid;
                        window.Android.shareText(`مرحباً! أضفني كصديق على تطبيق جوجو. معرفي هو: ${myId}`, "دعوة صداقة");
                      } else if (navigator.share) {
                        navigator.share({
                          title: 'جوجو',
                          text: `مرحباً! أضفني كصديق على تطبيق جوجو. معرفي هو: ${user.uid}`,
                          url: window.location.origin
                        });
                      } else {
                        navigator.clipboard.writeText(user.uid);
                      }
                    }}
                    className="text-[10px] font-black uppercase tracking-widest text-[var(--color-brand-400)] hover:text-[var(--color-brand-300)]"
                  >
                    شارك معرفك
                  </button>
                </div>
                
                <form onSubmit={handleSearch} className="relative w-full">
                  <button 
                    type="submit" 
                    className="absolute left-2 top-1/2 -translate-y-1/2 w-10 h-10 bg-brand-500 text-slate-950 rounded-xl hover:bg-brand-400 transition-all shadow-xl shadow-brand-500/20 flex items-center justify-center active:scale-90"
                  >
                    <Search className="w-4 h-4" />
                  </button>
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="أدخل معرف jojo (مثال: ID:123456)"
                    className="w-full bg-slate-950/50 border border-white/10 rounded-xl py-3 pr-4 pl-14 text-white placeholder-slate-600 focus:outline-none focus:border-brand-500/30 focus:ring-4 focus:ring-brand-500/5 transition-all font-bold text-sm tracking-tight"
                    dir="ltr"
                  />
                </form>
                {searchError && <p className="text-rose-400 mt-4 text-[10px] font-black text-center uppercase tracking-widest">{searchError}</p>}

                {isSearching && (
                  <div className="flex justify-center py-12">
                    <div className="w-8 h-8 border-4 border-brand-500/20 border-t-brand-500 rounded-full animate-spin"></div>
                  </div>
                )}

                {searchResult && (
                  <div className="mt-8 bg-slate-950/50 border border-white/5 rounded-[2.5rem] p-8 flex flex-col items-center text-center animate-in fade-in slide-in-from-bottom-6 duration-500 shadow-2xl">
                    <div className="relative mb-6">
                      <div className="w-24 h-24 rounded-[32px] overflow-hidden border-4 border-slate-900 shadow-2xl">
                        <img 
                          src={searchResult.photoURL || `https://ui-avatars.com/api/?name=${searchResult.displayName}&background=0ea5e9&color=fff`} 
                          alt={searchResult.displayName}
                          className="w-full h-full object-cover"
                          referrerPolicy="no-referrer"
                        />
                      </div>
                      <div className="absolute -bottom-2 -right-2 w-9 h-9 bg-brand-500 rounded-2xl border-4 border-slate-900 flex items-center justify-center shadow-xl">
                        <UserCheck className="w-4 h-4 text-slate-950" />
                      </div>
                    </div>
                    <h3 className="text-white font-black text-xl mb-2 tracking-tight">{searchResult.displayName}</h3>
                    <span className="text-brand-500 font-black text-[10px] mb-8 bg-brand-500/10 px-5 py-2 rounded-xl border border-brand-500/20 tracking-widest uppercase">{searchResult.jojoId}</span>
                    
                    {friendsIds.includes(searchResult.id) ? (
                      <button 
                        onClick={() => handleMessageFriend(searchResult.id)}
                        className="w-full flex items-center justify-center gap-3 py-4 bg-indigo-500 text-white hover:bg-indigo-400 rounded-2xl transition-all font-black text-sm shadow-2xl shadow-indigo-500/30 active:scale-95 uppercase tracking-widest"
                      >
                        <MessageSquare className="w-5 h-5" />
                        مراسلة الصديق
                      </button>
                    ) : (
                      <button 
                        onClick={() => handleSendRequest(searchResult.id)}
                        className="w-full flex items-center justify-center gap-3 py-4 bg-brand-500 text-slate-950 hover:bg-brand-400 rounded-2xl transition-all font-black text-sm shadow-2xl shadow-brand-500/30 active:scale-95 uppercase tracking-widest"
                      >
                        <UserPlus className="w-5 h-5" />
                        إرسال طلب صداقة
                      </button>
                    )}
                  </div>
                )}
              </section>

              {/* 3. Friends List Section */}
              <section className="space-y-6">
                <h2 className="text-xl font-black text-white flex items-center gap-3 px-4">
                  <div className="w-1.5 h-6 bg-indigo-500 rounded-full shadow-lg shadow-indigo-500/50"></div>
                  قائمة الأصدقاء
                  <span className="bg-indigo-500/20 text-indigo-400 text-[10px] px-4 py-1 rounded-full ms-3 font-black tracking-widest">{friends.length}</span>
                </h2>

                {friends.length === 0 ? (
                  <div className="bg-slate-900/40 border-2 border-dashed border-white/5 rounded-[3rem] py-20 text-center">
                    <div className="w-16 h-16 bg-slate-950 border border-white/5 rounded-3xl flex items-center justify-center text-slate-700 mx-auto mb-6 shadow-inner">
                      <Users className="w-8 h-8" />
                    </div>
                    <p className="text-white font-black text-lg mb-2">لا يوجد أصدقاء بعد</p>
                    <p className="text-slate-500 font-bold text-xs">ابدأ بالبحث عن أصدقائك وإضافتهم!</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-4">
                    {friends.map(friend => (
                      <div key={friend.id} className="bg-slate-900/40 backdrop-blur-sm border border-white/5 rounded-3xl p-4 flex items-center justify-between group hover:bg-slate-800/60 transition-all shadow-sm">
                        <div className="flex items-center gap-5">
                          <div className="relative">
                            <div className="w-14 h-14 rounded-2xl overflow-hidden border-2 border-white/5 group-hover:border-indigo-500/40 transition-all shadow-xl">
                              <img 
                                src={friend.photoURL || `https://ui-avatars.com/api/?name=${friend.displayName}&background=0ea5e9&color=fff`} 
                                alt={friend.displayName}
                                className="w-full h-full object-cover"
                                referrerPolicy="no-referrer"
                              />
                            </div>
                            <div className={`absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full border-2 border-slate-950 shadow-lg ${friend.status === 'online' ? 'bg-emerald-500' : 'bg-slate-600'}`}></div>
                          </div>
                          <div>
                            <p className="text-white font-black text-base tracking-tight">{friend.displayName}</p>
                            <p className="text-[9px] text-slate-500 font-black uppercase tracking-widest mt-1">{friend.jojoId}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          <button 
                            onClick={() => handleMessageFriend(friend.id)}
                            className="w-10 h-10 bg-indigo-500/10 text-indigo-400 hover:bg-indigo-500 hover:text-white rounded-xl transition-all flex items-center justify-center active:scale-90"
                          >
                            <MessageSquare className="w-5 h-5" />
                          </button>
                          <button 
                            onClick={() => handleRemoveFriend(friend.id)}
                            className="w-10 h-10 bg-slate-950/50 border border-white/5 text-slate-600 hover:text-rose-500 rounded-xl transition-all flex items-center justify-center active:scale-90 shadow-lg"
                          >
                            <X className="w-5 h-5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Help Box */}
              <div className="bg-slate-900/40 border border-indigo-500/10 rounded-3xl p-6 flex items-start gap-5 shadow-2xl">
                <div className="w-11 h-11 bg-indigo-500/10 border border-indigo-500/20 rounded-2xl flex items-center justify-center text-indigo-400 shrink-0 shadow-lg">
                  <ShieldAlert className="w-5 h-5" />
                </div>
                <p className="text-indigo-300/60 text-[10px] font-bold leading-relaxed">
                  نصيحة: يمكنك اختبار النظام بإضافة الحساب التجريبي <strong className="text-brand-500 font-black tracking-widest">ID:000000</strong>. سيتم قبول طلبك تلقائياً وفتح محادثة فورية.
                </p>
              </div>
            </div>
          )}

          {activeTab === 'requests' && (
            <div className="space-y-10 animate-in fade-in slide-in-from-bottom-4 duration-300">
              {requests.length === 0 && sentRequests.length === 0 && (
                <div className="bg-slate-900/40 border-2 border-dashed border-white/5 rounded-[3rem] py-20 text-center">
                  <div className="w-16 h-16 bg-slate-950 border border-white/5 rounded-3xl flex items-center justify-center text-slate-700 mx-auto mb-6 shadow-inner">
                    <UserPlus className="w-8 h-8" />
                  </div>
                  <p className="text-white font-black text-lg mb-2">لا توجد طلبات</p>
                  <p className="text-slate-500 font-bold text-xs">لا يوجد أي طلبات صداقة واردة أو مرسلة حالياً.</p>
                </div>
              )}

              {/* 2. Pending Requests Section */}
              {(requests.length > 0 || sentRequests.length > 0) && (
                <section className="space-y-6">
                  <h2 className="text-xl font-black text-white flex items-center gap-3 px-4">
                    <div className="w-1.5 h-6 bg-amber-500 rounded-full shadow-lg shadow-amber-500/50"></div>
                    الطلبات المعلقة
                  </h2>
                  
                  <div className="space-y-4">
                    {requests.map(req => (
                      <div key={req.id} className="bg-slate-900/40 backdrop-blur-sm border border-amber-500/20 rounded-3xl p-4 flex items-center justify-between shadow-sm group hover:border-amber-500/40 transition-all">
                        <div className="flex items-center gap-4">
                          <div className="w-12 h-12 rounded-2xl overflow-hidden border-2 border-white/5 shadow-xl">
                            <img 
                              src={req.sender?.photoURL || `https://ui-avatars.com/api/?name=${req.sender?.displayName || 'U'}&background=0ea5e9&color=fff`} 
                              alt=""
                              className="w-full h-full object-cover"
                              referrerPolicy="no-referrer"
                            />
                          </div>
                          <div>
                            <p className="text-white font-black text-sm tracking-tight">{req.sender?.displayName || 'مستخدم'}</p>
                            <p className="text-[9px] text-amber-400 font-black uppercase tracking-widest mt-0.5">طلب وارد</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          <button 
                            onClick={() => handleAcceptRequest(req)}
                            className="w-10 h-10 bg-brand-500 text-slate-950 rounded-xl hover:bg-brand-400 transition-all shadow-lg shadow-brand-500/20 flex items-center justify-center active:scale-90"
                          >
                            <Check className="w-5 h-5" />
                          </button>
                          <button 
                            onClick={() => handleRejectRequest(req.id)}
                            className="w-10 h-10 bg-slate-950/50 border border-white/5 text-slate-400 hover:text-rose-500 rounded-xl transition-all flex items-center justify-center active:scale-90 shadow-lg"
                          >
                            <X className="w-5 h-5" />
                          </button>
                        </div>
                      </div>
                    ))}

                    {sentRequests.map(req => (
                      <div key={req.id} className="bg-white/5 border border-white/5 rounded-3xl p-4 flex items-center justify-between opacity-80 hover:opacity-100 transition-opacity">
                        <div className="flex items-center gap-4">
                          <div className="w-12 h-12 rounded-2xl overflow-hidden border-2 border-white/5 grayscale opacity-60">
                            <img 
                              src={req.recipient?.photoURL || `https://ui-avatars.com/api/?name=${req.recipient?.displayName || 'U'}&background=0ea5e9&color=fff`} 
                              alt=""
                              className="w-full h-full object-cover"
                              referrerPolicy="no-referrer"
                            />
                          </div>
                          <div>
                            <p className="text-slate-400 font-black text-sm tracking-tight">{req.recipient?.displayName || 'مستخدم'}</p>
                            <p className="text-[9px] text-slate-600 font-black uppercase tracking-widest mt-0.5">طلب مرسل</p>
                          </div>
                        </div>
                        <button 
                          onClick={() => handleCancelRequest(req.id)}
                          className="px-4 py-2 bg-slate-950/50 border border-white/5 text-rose-500/70 hover:text-rose-500 text-[9px] font-black uppercase tracking-widest rounded-xl transition-all shadow-lg"
                        >
                          إلغاء
                        </button>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}

          {activeTab === 'blocked' && (
            <div className="space-y-10 animate-in fade-in slide-in-from-bottom-4 duration-300">
              <section className="space-y-6">
                <h2 className="text-xl font-black text-white flex items-center gap-3 px-4">
                  <div className="w-1.5 h-6 bg-rose-500 rounded-full shadow-lg shadow-rose-500/50"></div>
                  قائمة الحظر
                  <span className="bg-rose-500/20 text-rose-400 text-[10px] px-4 py-1 rounded-full ms-3 font-black tracking-widest">{blockedUsers.length}</span>
                </h2>

                {blockedUsers.length === 0 ? (
                  <div className="bg-slate-900/40 border-2 border-dashed border-white/5 rounded-[3rem] py-20 text-center">
                    <div className="w-16 h-16 bg-slate-950 border border-white/5 rounded-3xl flex items-center justify-center text-slate-700 mx-auto mb-6 shadow-inner">
                      <Ban className="w-8 h-8" />
                    </div>
                    <p className="text-white font-black text-lg mb-2">قائمة الحظر فارغة</p>
                    <p className="text-slate-500 font-bold text-xs">لم تقم بحظر أي مستخدم.</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-4">
                    {blockedUsers.map(u => (
                      <div key={u.id} className="bg-slate-900/40 backdrop-blur-sm border border-rose-500/20 rounded-3xl p-4 flex items-center justify-between group hover:bg-slate-800/60 transition-all shadow-sm">
                        <div className="flex items-center gap-5">
                          <div className="w-14 h-14 rounded-2xl overflow-hidden border-2 border-white/5 grayscale opacity-70 group-hover:grayscale-0 group-hover:opacity-100 transition-all shadow-xl">
                            <img 
                              src={u.photoURL || `https://ui-avatars.com/api/?name=${u.displayName}&background=0ea5e9&color=fff`} 
                              alt={u.displayName}
                              className="w-full h-full object-cover"
                              referrerPolicy="no-referrer"
                            />
                          </div>
                          <div>
                            <p className="text-white font-black text-base tracking-tight line-through opacity-70">{u.displayName}</p>
                            <p className="text-[9px] text-slate-500 font-black uppercase tracking-widest mt-1">{u.jojoId}</p>
                          </div>
                        </div>
                        <button 
                          onClick={() => handleUnblockUser(u.id)}
                          className="px-5 py-3 bg-slate-950/50 border border-white/5 text-rose-500 hover:bg-rose-500 hover:text-white rounded-xl transition-all flex items-center gap-2 active:scale-95 shadow-lg max-w-fit"
                        >
                          <span className="text-[10px] uppercase font-black tracking-widest">رفع الحظر</span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

        </div>
      </div>
    </div>
  );

}
