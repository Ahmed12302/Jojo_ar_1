import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { User } from 'firebase/auth';
import { collection, query, where, onSnapshot, getDocs, doc, getDoc, updateDoc, setDoc, addDoc, serverTimestamp, deleteDoc } from 'firebase/firestore';
import { db, auth, rtdb } from '../firebase';
import { ref, onValue, ref as rtdbRef, get } from 'firebase/database';
import { useNavigate } from 'react-router-dom';
import { Search, UserPlus, MessageSquare, Users, Check, CheckCheck, X, Clock, Trash2, ShieldCheck, Plus, Image as ImageIcon, Video, Mic, Type, MoreVertical } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { decryptMessage } from '../utils/crypto';
import { useUpload } from '../UploadContext';
import { useModal } from '../ModalContext';
import { parseEmojis } from '../utils/emoji';
import { useTheme } from '../ThemeContext';
import { getAvatarUrl } from '../utils/imageUtils';

interface Story {
  id: string;
  userId: string;
  mediaUrl: string;
  mediaType: 'image' | 'video' | 'audio' | 'text';
  textBg?: string;
  textFont?: string;
  textContent?: string;
  createdAt: any;
  expiresAt: any;
  viewerIds: string[];
  viewedBy?: string[];
  userProfile?: any;
  isChunked?: boolean;
  isRtdb?: boolean;
}

interface UserStoryGroup {
  userId: string;
  userProfile: any;
  stories: Story[];
  hasUnviewed: boolean;
  latestUpdate: number;
}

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

interface ChatsProps {
  user: User;
}

interface ChatItemProps {
  chat: any;
  currentUser: User;
  onClick: () => void;
  onDelete: (chatId: string) => void;
  hasStory?: boolean;
  hasUnviewedStory?: boolean;
  isNeumorphic?: boolean;
  isDeltaUltra?: boolean;
}

function RtdbStoryThumbnail({ mediaId, type }: { mediaId: string, type: 'image' | 'video' }) {
  const [data, setData] = useState<string | null>(null);
  useEffect(() => {
    get(rtdbRef(rtdb, `media/${mediaId}`)).then(s => {
      if (s.exists()) setData(s.val().data);
    });
  }, [mediaId]);
  if (!data) return <div className="w-full h-full bg-slate-800 animate-pulse" />;
  if (type === 'video') return <video src={data} className="w-full h-full object-cover" muted autoPlay playsInline loop />;
  return <img src={data} className="w-full h-full object-cover" />;
}

function ChunkedStoryThumbnail({ mediaId, type }: { mediaId: string, type: 'image' | 'video' }) {
  const [data, setData] = useState<string | null>(null);
  useEffect(() => {
    getDocs(collection(db, `mediaChunks/${mediaId}/chunks`)).then(s => {
      setData(s.docs.map(d => ({i: d.data().index, d: d.data().data})).sort((a,b) => a.i - b.i).map(c => c.d).join(''));
    });
  }, [mediaId]);
  if (!data) return <div className="w-full h-full bg-slate-800 animate-pulse" />;
  if (type === 'video') return <video src={data} className="w-full h-full object-cover" muted autoPlay playsInline loop />;
  return <img src={data} className="w-full h-full object-cover" />;
}

function StoryThumbnail({ story, photo, name, isSmall = false }: { story: Story, photo: string, name: string, isSmall?: boolean }) {
  if (story.mediaType === 'text') {
    return <div className={`w-full h-full flex items-center justify-center bg-gradient-to-br ${story.textBg || 'from-indigo-500 to-purple-600'}`}>
      <span className="text-[6px] text-white/50 text-center px-1 font-bold line-clamp-2">{story.textContent}</span>
    </div>;
  }
  
  if (story.mediaType === 'audio') {
    return (
      <div className="w-full h-full bg-slate-800 flex items-center justify-center">
        <Mic className="w-6 h-6 text-brand-500" />
      </div>
    );
  }

  if (story.isRtdb) return <RtdbStoryThumbnail mediaId={story.mediaUrl} type={story.mediaType as any} />;
  if (story.isChunked) return <ChunkedStoryThumbnail mediaId={story.mediaUrl} type={story.mediaType as any} />;

  if (story.mediaType === 'video') {
    return (
      <video src={story.mediaUrl} className="w-full h-full object-cover" muted autoPlay playsInline loop />
    );
  }

  return (
    <img 
      src={story.mediaUrl || photo} 
      alt={name} 
      className="w-full h-full object-cover" 
      referrerPolicy="no-referrer" 
    />
  );
}

function ChatItem({ chat, currentUser, onClick, onDelete, hasStory, hasUnviewedStory, isNeumorphic, isDeltaUltra }: ChatItemProps) {
  const [otherUser, setOtherUser] = useState<any>(null);
  const [showDelete, setShowDelete] = useState(false);
  const [isOnline, setIsOnline] = useState(false);
  const [otherUserTyping, setOtherUserTyping] = useState<string | false>(false);
  const pressTimer = useRef<any>(null);

  const itemRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!showDelete) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (itemRef.current && !itemRef.current.contains(event.target as Node)) {
        setShowDelete(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [showDelete]);

  useEffect(() => {
    if (chat.type === 'direct' && chat.participants) {
      const otherId = chat.participants.find((p: string) => p !== currentUser.uid);
      if (otherId) {
        const unsubscribe = onSnapshot(doc(db, 'users', otherId), (docSnap) => {
          if (docSnap.exists()) {
            setOtherUser(docSnap.data());
          }
        }, (error) => {
          handleFirestoreError(error, OperationType.GET, `users/${otherId}`);
        });
        
        // Listen to RTDB status for accurate online indicator
        const statusRef = ref(rtdb, `/status/${otherId}`);
        const unsubscribeRTDB = onValue(statusRef, (snapshot) => {
          const val = snapshot.val();
          setIsOnline(val?.state === 'online');
        });

        // Listen to typing status
        const typingRef = ref(rtdb, `/typing/${chat.id}/${otherId}`);
        const unsubscribeTyping = onValue(typingRef, (snapshot) => {
          if (snapshot.exists()) {
            const status = snapshot.val();
            setOtherUserTyping(status === 'recording' ? 'يسجل مقطعاً صوتياً...' : status === 'uploading' ? 'يرسل ملفاً...' : 'يكتب...');
          } else {
            setOtherUserTyping(false);
          }
        });

        return () => {
          unsubscribe();
          unsubscribeRTDB();
          unsubscribeTyping();
        };
      }
    } else if (chat.type === 'group') {
      const typingRef = ref(rtdb, `/typing/${chat.id}`);
      const unsubscribeTyping = onValue(typingRef, async (snapshot) => {
        if (snapshot.exists()) {
          const typingData = snapshot.val();
          let typingUserId = null;
          let typingStatus: string | boolean = false;
          for (const uid in typingData) {
            if (uid !== currentUser.uid && typingData[uid]) {
              typingUserId = uid;
              typingStatus = typingData[uid];
              break;
            }
          }
          
          if (typingUserId) {
            try {
              const { getDoc } = await import('firebase/firestore');
              const userDoc = await getDoc(doc(db, 'users', typingUserId));
              const userName = userDoc.exists() ? String(userDoc.data().displayName).split(' ')[0] : 'عضو';
              setOtherUserTyping(`${userName} ${typingStatus === 'recording' ? 'يسجل...' : typingStatus === 'uploading' ? 'يرسل...' : 'يكتب...'}`);
            } catch (e) {
              setOtherUserTyping(false);
            }
          } else {
            setOtherUserTyping(false);
          }
        } else {
          setOtherUserTyping(false);
        }
      });
      return () => unsubscribeTyping();
    }
  }, [chat.participants, chat.type, chat.id, currentUser.uid]);

  const displayName = chat.type === 'group' ? (chat.name || 'مجموعة') : (otherUser?.displayName || 'محادثة');
  const photoURL = chat.type === 'group' ? chat.imageUrl : otherUser?.photoURL;
  const unreadCount = chat[`unreadCount_${currentUser.uid}`] || 0;

  // Decrypt last message if it's encrypted
  const lastMessage = decryptMessage(chat.lastMessage || 'لا توجد رسائل', chat.id);
  const otherId = chat.participants?.find((p: string) => p !== currentUser.uid);
  const isMe = chat.lastMessageSenderId === currentUser.uid;
  const otherUnreadCount = otherId ? (chat[`unreadCount_${otherId}`] || 0) : 0;

  const renderStatusIcon = () => {
    if (!isMe || !chat.lastMessageSenderId) return null;
    
    if (chat.type !== 'direct') {
      return <Check className="w-3.5 h-3.5 shrink-0 opacity-60" />;
    }
    
    if (otherUnreadCount === 0) {
      // Read
      return <CheckCheck className="w-4 h-4 shrink-0 text-blue-500" />;
    } else if (isOnline) {
      // Delivered
      return <CheckCheck className="w-4 h-4 shrink-0 opacity-50" />;
    } else {
      // Sent
      return <Check className="w-3.5 h-3.5 shrink-0 opacity-50" />;
    }
  };

  const handlePressStart = () => {
    pressTimer.current = setTimeout(() => {
      setShowDelete(true);
    }, 600);
  };

  const handlePressEnd = () => {
    if (pressTimer.current) {
      clearTimeout(pressTimer.current);
    }
  };

  return (
    <div className={`relative group ${isNeumorphic ? 'mx-1 mb-2' : ''}`} ref={itemRef}>
      <div
        onClick={() => {
          if (!showDelete) onClick();
          setShowDelete(false);
        }}
        onMouseDown={handlePressStart}
        onMouseUp={handlePressEnd}
        onMouseLeave={handlePressEnd}
        onTouchStart={handlePressStart}
        onTouchEnd={handlePressEnd}
        className={`${isNeumorphic ? 'neu-pressed p-3 rounded-2xl flex items-center gap-4 transition-all duration-300 active:scale-[0.98]' : isDeltaUltra ? 'bg-transparent border-b border-white/5 py-4 flex items-center gap-4 cursor-pointer transition-all duration-300 active:scale-[0.98]' : 'bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-[2rem] p-3 flex items-center gap-3 hover:bg-[var(--bg-tertiary)] cursor-pointer transition-all duration-300 active:scale-[0.98] shadow-sm'}`}
      >
        <div className="relative flex-shrink-0">
          <div className={`${isNeumorphic ? 'w-14 h-14 rounded-full border-4 border-transparent shadow-[inset_2px_2px_5px_var(--neu-shadow-dark),inset_-2px_-2px_5px_var(--neu-shadow-light)] p-1 bg-[var(--bg-primary)] flex justify-center items-center overflow-hidden' : isDeltaUltra ? 'w-[52px] h-[52px] rounded-full overflow-hidden transition-all duration-500' : 'w-12 h-12 rounded-[1.25rem] border-[var(--border-color)] overflow-hidden border transition-all duration-500'} ${
            !isNeumorphic && hasStory 
              ? hasUnviewedStory 
                ? 'p-[2px] border-2 border-[var(--color-brand-500)] shadow-[0_0_15px_rgba(14,165,233,0.3)]' 
                : 'p-[1px]'
              : ''
          }`}>
            <div className={`w-full h-full ${isNeumorphic || isDeltaUltra ? 'rounded-full' : 'rounded-[1.1rem]'} overflow-hidden bg-[var(--bg-tertiary)]`}>
              <img 
                src={getAvatarUrl(photoURL, displayName)} 
                alt={displayName} 
                className="w-full h-full object-cover"
                referrerPolicy="no-referrer"
              />
            </div>
          </div>
          {isOnline && !isNeumorphic && (
            <div className={`absolute ${isDeltaUltra ? 'bottom-0 right-0 w-3.5 h-3.5 border-2 border-[var(--bg-primary)]' : '-bottom-0.5 -left-0.5 w-3 h-3 border-2 border-[var(--bg-primary)]'} bg-[#25D366] rounded-full shadow-sm`} />
          )}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex justify-between items-baseline mb-1">
            <h3 className={`${isNeumorphic ? 'font-mono uppercase tracking-[0.2em] text-[var(--color-brand-400)] text-sm font-bold truncate drop-shadow-md' : isDeltaUltra ? 'text-[var(--text-primary)] font-bold text-[15px] truncate' : 'text-[var(--text-primary)] font-bold text-sm tracking-tight'} truncate`}>
              {displayName}
            </h3>
            <span className={`${isNeumorphic ? 'text-[var(--text-primary)] tracking-widest' : 'text-[var(--text-secondary)]'} text-[10px] font-mono font-black`}>
              {chat.lastMessageAt?.toDate ? chat.lastMessageAt.toDate().toLocaleTimeString('ar-EG', { hour12: true, hour: '2-digit', minute: '2-digit' }) : ''}
            </span>
          </div>
          <div className="flex justify-between items-center text-xs">
            <div className={`${isNeumorphic ? 'text-[var(--text-primary)] opacity-80 font-mono tracking-widest' : 'text-[var(--text-secondary)]'} truncate flex items-center gap-1.5 font-bold`}>
              {renderStatusIcon()}
              {otherUserTyping ? (
                <span className="text-brand-500 animate-pulse font-bold truncate">
                  {otherUserTyping}
                </span>
              ) : (
                <span className="truncate">{parseEmojis(lastMessage)}</span>
              )}
            </div>
            {unreadCount > 0 && (
              <span className={`${isNeumorphic ? 'bg-[var(--text-primary)] text-[var(--bg-primary)]' : 'bg-[var(--color-brand-500)] text-[var(--bg-primary)] shadow-[var(--color-brand-500)]'} text-[9px] font-black px-1.5 py-0.5 rounded-md min-w-[18px] text-center shadow-lg ml-2`}>
                {unreadCount}
              </span>
            )}
            {unreadCount === 0 && isNeumorphic && (
              <span className="text-[10px] opacity-50 ml-2">🔕</span>
            )}
          </div>
        </div>
      </div>


      <AnimatePresence>
        {showDelete && (
          <motion.div 
            initial={{ opacity: 0, scale: 0.9, x: 20 }}
            animate={{ opacity: 1, scale: 1, x: 0 }}
            exit={{ opacity: 0, scale: 0.9, x: 20 }}
            className="absolute top-1/2 left-4 -translate-y-1/2 z-10"
          >
            <button 
              onClick={(e) => {
                e.stopPropagation();
                onDelete(chat.id);
                setShowDelete(false);
              }}
              className="bg-rose-500 hover:bg-rose-600 text-white p-4 rounded-2xl shadow-2xl flex items-center gap-2 active:scale-90 transition-transform"
            >
              <Trash2 className="w-5 h-5" />
              <span className="text-sm font-black">حذف</span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function Chats({ user }: ChatsProps) {
  const [currentUserData, setCurrentUserData] = useState<any>(null);
  const [chats, setChats] = useState<any[]>([]);
  const [stories, setStories] = useState<Story[]>([]);
  const [storyUsers, setStoryUsers] = useState<Record<string, any>>({});
  const [friendsList, setFriendsList] = useState<any[]>([]);
  
  const navigate = useNavigate();
  const { uploadStory } = useUpload();
  const { showAlert } = useModal();
  const [showStoryTypeModal, setShowStoryTypeModal] = useState(false);
  const [selectedMediaType, setSelectedMediaType] = useState<'image' | 'video' | 'audio' | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [showOptionsMenu, setShowOptionsMenu] = useState(false);
  const optionsMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!showOptionsMenu) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (optionsMenuRef.current && !optionsMenuRef.current.contains(event.target as Node)) {
        setShowOptionsMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [showOptionsMenu]);

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedMediaType) return;
    
    // Navigate to Stories with the selected file for the preview/edit stage
    navigate('/stories', { 
      state: { 
        incomingFile: file, 
        mediaType: selectedMediaType 
      } 
    });
    
    setShowStoryTypeModal(false);
    setSelectedMediaType(null);
  };

  const triggerFilePicker = (type: 'image' | 'video' | 'audio') => {
    setSelectedMediaType(type);
    if (fileInputRef.current) {
      fileInputRef.current.accept = type === 'image' ? 'image/*' : type === 'video' ? 'video/*' : 'audio/*';
      fileInputRef.current.click();
    }
  };

  useEffect(() => {
    // Listen to current user document for live avatar updates
    const unsubscribeUser = onSnapshot(doc(db, 'users', user.uid), (doc) => {
      if (doc.exists()) {
        setCurrentUserData(doc.data());
      }
    });
    return () => unsubscribeUser();
  }, [user.uid]);

  useEffect(() => {
    const fetchFriends = async () => {
      const friendsSnap = await getDocs(collection(db, `friends/${user.uid}/userFriends`));
      const list = [];
      for (const d of friendsSnap.docs) {
        const uDoc = await getDoc(doc(db, 'users', d.id));
        if (uDoc.exists()) {
          list.push({ id: d.id, ...uDoc.data() });
        }
      }
      setFriendsList(list);
    };
    fetchFriends();
  }, [user.uid]);

  useEffect(() => {
    const q = query(
      collection(db, 'stories'),
      where('viewerIds', 'array-contains', user.uid)
    );

    const unsubscribe = onSnapshot(q, async (snapshot) => {
      const now = new Date();
      const validStories: Story[] = [];
      const userIds = new Set<string>();
      
      for (const docSnap of snapshot.docs) {
        const data = docSnap.data();
        const expiresAt = data.expiresAt?.toDate ? data.expiresAt.toDate() : (data.expiresAt instanceof Date ? data.expiresAt : new Date(data.expiresAt));
        
        if (expiresAt > now) {
          validStories.push({ id: docSnap.id, ...data } as Story);
          userIds.add(data.userId);
        }
      }

      setStories(validStories);

      // Fetch user profiles in a more optimized way
      const missingIds = Array.from(userIds).filter(id => !storyUsers[id]);
      if (missingIds.length > 0) {
        const newProfiles: Record<string, any> = {};
        await Promise.all(missingIds.map(async (id) => {
          const uDoc = await getDoc(doc(db, 'users', id));
          if (uDoc.exists()) {
             newProfiles[id] = uDoc.data();
          }
        }));
        if (Object.keys(newProfiles).length > 0) {
          setStoryUsers(prev => ({ ...prev, ...newProfiles }));
        }
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'stories');
    });

    return () => unsubscribe();
  }, [user.uid, storyUsers]);

  const groupedStories = React.useMemo(() => {
    const groups: Record<string, UserStoryGroup> = {};
    stories.forEach(story => {
      if (!groups[story.userId]) {
        groups[story.userId] = {
          userId: story.userId,
          userProfile: null, // Will be fetched or handled in UI
          stories: [],
          hasUnviewed: false,
          latestUpdate: 0
        };
      }
      groups[story.userId].stories.push(story);
      if (!story.viewedBy?.includes(user.uid)) {
        groups[story.userId].hasUnviewed = true;
      }
      const time = story.createdAt?.toMillis ? story.createdAt.toMillis() : (story.createdAt instanceof Date ? story.createdAt.getTime() : Date.now());
      if (time > groups[story.userId].latestUpdate) {
        groups[story.userId].latestUpdate = time;
      }
    });
    
    // Sort stories within each group to ensure the latest is at the end
    Object.values(groups).forEach(g => {
      g.stories.sort((a, b) => {
        const timeA = a.createdAt?.toMillis ? a.createdAt.toMillis() : (a.createdAt instanceof Date ? a.createdAt.getTime() : 0);
        const timeB = b.createdAt?.toMillis ? b.createdAt.toMillis() : (b.createdAt instanceof Date ? b.createdAt.getTime() : 0);
        return timeA - timeB;
      });
    });
    
    return Object.values(groups).sort((a, b) => {
      if (a.hasUnviewed !== b.hasUnviewed) return a.hasUnviewed ? -1 : 1;
      return b.latestUpdate - a.latestUpdate;
    });
  }, [stories, user.uid]);

  useEffect(() => {
    const q = query(
      collection(db, 'chats'),
      where('participants', 'array-contains', user.uid)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const chatsData = snapshot.docs
        .map(doc => ({
          id: doc.id,
          ...doc.data()
        }));
      
      chatsData.sort((a: any, b: any) => {
        const timeA = a.lastMessageAt?.toMillis() || 0;
        const timeB = b.lastMessageAt?.toMillis() || 0;
        return timeB - timeA;
      });
      setChats(chatsData);
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'chats');
    });

    return () => unsubscribe();
  }, [user.uid]);

  const handleDeleteChat = async (chatId: string) => {
    try {
      await deleteDoc(doc(db, 'chats', chatId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `chats/${chatId}`);
    }
  };

  const getGreetingData = () => {
    const hour = new Date().getHours();
    if (hour >= 5 && hour < 12) return { text: 'صباح الخير', icon: '🌅' };
    if (hour >= 12 && hour < 17) return { text: 'طاب مساؤك', icon: '☀️' };
    if (hour >= 17 && hour < 20) return { text: 'مساء الخير', icon: '🌆' };
    return { text: 'تصبح على خير', icon: '🌙' };
  };

  const greetingData = getGreetingData();
  const { theme, uiPrefs } = useTheme();
  const isNeumorphic = theme?.startsWith('neumorphic');
  const isDeltaUltra = theme === 'delta-ultra' || uiPrefs?.homeStyle === 'delta-ultra';

  return (
    <div className="flex-1 flex flex-col h-full relative overflow-hidden bg-[var(--bg-primary)]" dir="rtl">
      {/* Background Glow */}
      
      {/* App Header */}
      <header className={`px-5 pt-safe pb-4 sticky top-0 z-40 transition-all ${
        isNeumorphic ? 'bg-[var(--bg-primary)] mb-4' : 
        isDeltaUltra ? 'bg-transparent text-white pt-6' : 
        uiPrefs?.headerStyle === 'ios' ? 'bg-[var(--bg-secondary)] border-b border-[var(--border-color)]' :
        uiPrefs?.headerStyle === 'floating' ? 'bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-2xl shadow-lg mt-2 mx-2' :
        uiPrefs?.headerStyle === 'minimal' ? 'bg-[var(--bg-primary)] border-b border-[var(--border-color)] shadow-none' :
        uiPrefs?.headerStyle === 'rounded' ? 'glass bg-[var(--bg-primary)] rounded-b-3xl shadow-md border-b-2 border-brand-500/10' :
        'glass bg-[var(--bg-primary)] border-b border-[var(--border-color)]'
      } ${uiPrefs?.homeStyle === 'delta-old' ? 'bg-[var(--color-brand-500)]' : ''}`}>
        <div className="flex items-center justify-between mb-4 relative z-10">
          <div className="flex items-center gap-3">
            <div 
              className={`relative cursor-pointer group flex-shrink-0 ${isNeumorphic ? 'w-12 h-12 rounded-full shadow-[inset_2px_2px_5px_var(--neu-shadow-dark),inset_-2px_-2px_5px_var(--neu-shadow-light)] p-1 bg-[var(--bg-primary)] flex justify-center items-center' : ''}`}
              onClick={() => navigate('/profile')}
            >
              <img 
                src={getAvatarUrl(currentUserData?.photoURL || user.photoURL, currentUserData?.displayName || user.displayName)} 
                alt="Profile" 
                className={`w-10 h-10 object-cover shadow-sm group-hover:scale-105 transition-transform ${isNeumorphic ? 'rounded-full w-full h-full' : 'rounded-full border border-[var(--border-color)]'}`}
                referrerPolicy="no-referrer"
              />
              <div className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-emerald-500 rounded-full border-2 border-[var(--bg-primary)]"></div>
            </div>
            <div>
              <p className={`text-[10px] font-black uppercase tracking-widest mb-0.5 flex items-center gap-1 ${uiPrefs?.homeStyle === 'delta-old' || isDeltaUltra ? 'text-white/80' : 'text-[var(--text-secondary)]'}`}>
                المحادثات {greetingData.icon}
              </p>
              <h1 className={`text-lg font-black tracking-tight ${uiPrefs?.homeStyle === 'delta-old' || isDeltaUltra ? 'text-white' : 'text-[var(--text-primary)]'}`}>
                {currentUserData?.displayName || user.displayName || 'مستخدم jojo'}
              </h1>
            </div>
          </div>
          <div className="flex gap-2 relative" ref={optionsMenuRef}>
             {/* Dropdown Menu for Options */}
             <button 
               onClick={() => setShowOptionsMenu(!showOptionsMenu)}
               className={`w-10 h-10 flex items-center justify-center rounded-full transition-colors ${uiPrefs?.homeStyle === 'delta-old' || isDeltaUltra ? 'text-white hover:bg-white/10' : (isNeumorphic ? 'neu-flat text-[var(--text-primary)] active:neu-pressed' : 'hover:bg-[var(--bg-secondary)] text-[var(--text-primary)]')}`}
             >
               <MoreVertical className="w-5 h-5" />
             </button>
             {showOptionsMenu && (
               <div className="absolute top-12 left-0 w-48 bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-2xl shadow-xl z-50 overflow-hidden">
                  <button onClick={() => { navigate('/network'); setShowOptionsMenu(false); }} className="w-full text-right px-4 py-3 text-sm font-bold hover:bg-[var(--bg-tertiary)] flex items-center gap-2 text-[var(--text-primary)] border-b border-[var(--border-color)]">
                     <UserPlus className="w-4 h-4 text-emerald-500" />
                     الشبكة و جهات الاتصال
                  </button>
                  <button onClick={() => { navigate('/groups'); setShowOptionsMenu(false); }} className="w-full text-right px-4 py-3 text-sm font-bold hover:bg-[var(--bg-tertiary)] flex items-center gap-2 text-[var(--text-primary)] border-b border-[var(--border-color)]">
                     <Users className="w-4 h-4 text-indigo-500" />
                     مجموعة جديدة
                  </button>
                  <button onClick={() => { navigate('/profile'); setShowOptionsMenu(false); }} className="w-full text-right px-4 py-3 text-sm font-bold hover:bg-[var(--bg-tertiary)] flex items-center gap-2 text-[var(--text-primary)]">
                     <ShieldCheck className="w-4 h-4 text-[var(--brand-500)]" />
                     الإعدادات المتقدمة
                  </button>
               </div>
             )}
          </div>
        </div>
        
        {/* Integrated Search Input directly in header */}
        <div className="relative group z-10">
          <Search className={`absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 transition-colors ${uiPrefs?.homeStyle === 'delta-old' || isDeltaUltra ? 'text-white/60' : 'text-[var(--text-secondary)]'} group-focus-within:text-[var(--color-brand-500)]`} />
          <input
            type="text"
            placeholder="ابحث في المحادثات..."
            className={`w-full py-2.5 pr-10 pl-4 focus:outline-none transition-all font-bold text-xs rounded-[20px] ${uiPrefs?.homeStyle === 'delta-old' ? 'bg-white/20 text-white placeholder-white/60 border border-white/30' : isDeltaUltra ? 'bg-black/20 text-white placeholder-white/60 border border-white/10 backdrop-blur-md' : (isNeumorphic ? 'text-[var(--text-primary)] placeholder-[var(--text-secondary)] bg-[var(--bg-primary)] shadow-[inset_3px_3px_6px_var(--neu-shadow-dark),inset_-3px_-3px_6px_var(--neu-shadow-light)] border-none' : 'text-[var(--text-primary)] placeholder-[var(--text-secondary)] bg-[var(--bg-secondary)] border border-[var(--border-color)] focus:border-[var(--color-brand-500)] focus:ring-2 focus:ring-[var(--color-brand-500)] shadow-inner')}`}
          />
        </div>
      </header>

      {/* Stories Bar */}
      <div className={`px-5 mb-2 mt-2 relative z-30 ${isNeumorphic ? 'pt-1' : ''}`}>
        <div className="flex gap-4 overflow-x-auto pb-2 no-scrollbar">
          {/* You Story / Add Story */}
          {(() => {
            const myGroup = groupedStories.find(g => g.userId === user.uid);
            const name = "قصتك";
            const photo = getAvatarUrl(currentUserData?.photoURL || user.photoURL, currentUserData?.displayName || user.displayName);
            
            // Interpret storyStyle
            const sStyle = uiPrefs?.storyStyle || 'whatsapp';
            const widthClass = sStyle === 'cards' ? 'w-20' : 'w-14';
            const heightClass = sStyle === 'cards' ? 'h-28' : 'h-14';
            const isRoundedStr = sStyle === 'instagram' ? 'rounded-2xl' : sStyle === 'cards' ? 'rounded-xl' : 'rounded-full';
            const innerRoundedStr = sStyle === 'instagram' ? 'rounded-[13px]' : sStyle === 'cards' ? 'rounded-[10px]' : 'rounded-full';

            return (
              <div 
                onClick={() => setShowStoryTypeModal(true)}
                className="flex flex-col items-center gap-2 flex-shrink-0 cursor-pointer group"
              >
                <div className="relative">
                  <div className={`${widthClass} ${heightClass} ${isRoundedStr} transition-all duration-500 flex items-center justify-center ${
                    myGroup?.hasUnviewed 
                      ? (isNeumorphic ? 'neu-flat p-[3px] shadow-[inset_0_0_15px_rgba(14,165,233,0.3)] border-2 border-[var(--color-brand-500)]' : 'bg-[var(--color-brand-500)] p-[2px] shadow-[0_0_15px_rgba(14,165,233,0.3)]') 
                      : myGroup 
                        ? (isNeumorphic ? 'neu-pressed p-[3px]' : 'bg-[var(--bg-tertiary)] p-[2px] border border-[var(--border-color)]')
                        : (isNeumorphic ? 'neu-flat p-[3px]' : 'bg-[var(--bg-tertiary)] p-[2px] border border-[var(--border-color)]')
                  } ${sStyle === 'circular' ? 'bg-gradient-to-tr from-brand-500 to-indigo-500 p-[3px] shadow-xl rotate-[5deg] hover:rotate-0 hover:scale-110' : ''}`}>
                    <div className={`w-full h-full overflow-hidden bg-[var(--bg-secondary)] flex items-center justify-center relative ${innerRoundedStr}`}>
                      {myGroup ? (
                        <>
                          <StoryThumbnail 
                            story={myGroup.stories[myGroup.stories.length-1]} 
                            photo={photo} 
                            name={name} 
                          />
                          <div className="absolute inset-0 bg-black/20" />
                          <img 
                            src={photo} 
                            alt="" 
                            className="absolute bottom-1 right-1 w-5 h-5 rounded-full border border-white/20 shadow-lg object-cover" 
                            referrerPolicy="no-referrer"
                          />
                        </>
                      ) : (
                        <>
                          <img src={photo} alt="" className="w-full h-full object-cover opacity-60" referrerPolicy="no-referrer" />
                          <div className="absolute inset-0 bg-black/20" />
                        </>
                      )}
                    </div>
                  </div>
                  {!myGroup && (
                    <div className={`absolute -bottom-1 -left-1 w-5 h-5 bg-[var(--color-brand-500)] rounded-full border-2 ${isDeltaUltra ? 'border-transparent' : 'border-[var(--bg-primary)]'} flex items-center justify-center shadow-[0_4px_10px_rgba(0,0,0,0.3)]`}>
                      <Plus className="w-3 h-3 text-[var(--bg-primary)]" strokeWidth={3} />
                    </div>
                  )}
                </div>
                <span className={`text-[9px] font-bold uppercase tracking-widest ${isDeltaUltra ? 'text-white drop-shadow-md' : 'text-slate-500'}`}>قصتك</span>
              </div>
            );
          })()}

          {/* Friend Stories */}
          {groupedStories.filter(g => g.userId !== user.uid).map((group) => {
            const profile = storyUsers[group.userId];
            const name = profile?.displayName || group.userId.substring(0, 6);
            const photo = getAvatarUrl(profile?.photoURL, name);
            const latestStory = group.stories[group.stories.length - 1];
            
            const sStyle = uiPrefs?.storyStyle || 'whatsapp';
            const widthClass = sStyle === 'cards' ? 'w-20' : 'w-14';
            const heightClass = sStyle === 'cards' ? 'h-28' : 'h-14';
            const isRoundedStr = sStyle === 'instagram' ? 'rounded-2xl' : sStyle === 'cards' ? 'rounded-xl' : 'rounded-full';
            const innerRoundedStr = sStyle === 'instagram' ? 'rounded-[13px]' : sStyle === 'cards' ? 'rounded-[10px]' : 'rounded-full';

            return (
              <div 
                key={group.userId}
                onClick={() => navigate('/stories', { 
                  state: { 
                    initialUserId: group.userId,
                    initialStories: stories,
                    returnTo: '/'
                  } 
                })}
                className="flex flex-col items-center gap-2 flex-shrink-0 cursor-pointer group"
              >
                <div className="relative">
                  <div className={`${widthClass} ${heightClass} ${isRoundedStr} transition-all duration-500 flex items-center justify-center ${
                    group.hasUnviewed 
                      ? (isNeumorphic ? 'neu-flat p-[3px] shadow-[inset_0_0_15px_rgba(14,165,233,0.3)] border-2 border-[var(--color-brand-500)]' : 'bg-[var(--color-brand-500)] p-[2px] shadow-[0_0_15px_rgba(14,165,233,0.3)]') 
                      : (isNeumorphic ? 'neu-pressed p-[3px]' : isDeltaUltra ? 'bg-white/20 p-[2px] border border-white/30 backdrop-blur-sm' : 'bg-[var(--bg-tertiary)] p-[2px] border border-[var(--border-color)]')
                  } ${sStyle === 'circular' ? 'bg-gradient-to-tr from-brand-500 to-indigo-500 p-[3px] shadow-xl rotate-[5deg] hover:rotate-0 hover:scale-110' : ''}`}>
                    <div className={`w-full h-full overflow-hidden bg-[var(--bg-secondary)] relative flex items-center justify-center ${innerRoundedStr}`}>
                      <StoryThumbnail 
                        story={latestStory} 
                        photo={photo} 
                        name={name} 
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 to-transparent opacity-60" />
                      
                      <div className="absolute bottom-1 right-1 w-5 h-5 rounded-full border border-white/20 shadow-lg overflow-hidden shrink-0">
                        <img 
                          src={photo} 
                          alt="" 
                          className="w-full h-full object-cover" 
                          referrerPolicy="no-referrer"
                        />
                      </div>
                    </div>
                  </div>
                </div>
                <span className={`text-[9px] font-bold ${isDeltaUltra ? 'text-white drop-shadow-md' : 'text-slate-400'} uppercase tracking-widest truncate w-14 text-center`}>
                  {name.split(' ')[0]}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      <div className={`flex-1 overflow-y-auto pb-32 md:pb-6 relative z-10 custom-scrollbar ${isNeumorphic ? 'neu-flat mx-4 mb-4 mt-0 pt-4 px-2 rounded-[2rem] shadow-[0_0_20px_10px_rgba(0,0,0,0.1)] border-[0.5px] border-white/5' : isDeltaUltra ? 'px-4 pt-6 mt-4 bg-[var(--bg-primary)] rounded-t-[32px] shadow-[0_-10px_40px_rgba(0,0,0,0.3)]' : 'px-6'}`}>
        {isNeumorphic && (
           <div className="absolute top-4 left-6 right-6 hidden items-center justify-between opacity-30 select-none pointer-events-none">
             <div className="flex gap-2"><div className="w-2.5 h-2.5 rotate-45 bg-[var(--text-secondary)]"/><div className="w-2.5 h-2.5 rotate-45 bg-[var(--text-secondary)]"/></div>
             <div className="flex gap-2"><div className="w-2.5 h-2.5 rotate-45 bg-[var(--text-secondary)]"/><div className="w-2.5 h-2.5 rotate-45 bg-[var(--text-secondary)]"/></div>
           </div>
        )}
        
        {chats.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-[var(--text-secondary)] space-y-6 pb-20 fade-up">
            <div className="w-24 h-24 bg-[var(--bg-secondary)] rounded-full flex items-center justify-center">
              <MessageSquare className="w-12 h-12 opacity-40" />
            </div>
            <p className="text-lg font-bold tracking-tight">لا توجد محادثات حتى الآن</p>
          </div>
        ) : (
          <div className="space-y-4 fade-up">
            {chats.map((chat) => {
              const isDirect = chat.type === 'direct';
              const otherId = isDirect ? chat.participants?.find((p: string) => p !== user.uid) : null;
              const group = otherId ? groupedStories.find(g => g.userId === otherId) : null;
              
              return (
                <ChatItem 
                  key={chat.id} 
                  chat={chat} 
                  currentUser={user} 
                  onClick={() => navigate(`/chats/${chat.id}`)} 
                  onDelete={handleDeleteChat}
                  hasStory={!!group}
                  hasUnviewedStory={group?.hasUnviewed}
                  isNeumorphic={isNeumorphic}
                  isDeltaUltra={isDeltaUltra}
                />
              );
            })}
          </div>
        )}
      </div>

      {(!theme?.includes('delta') && uiPrefs?.homeStyle !== 'delta-new' && uiPrefs?.homeStyle !== 'delta-old' && !isDeltaUltra) && (
        <button 
          onClick={() => navigate('/network')}
          className={`fixed bottom-[115px] lg:bottom-10 z-[60] w-14 h-14 ${isNeumorphic ? 'left-6 md:left-10 neu-flat text-[var(--color-brand-400)] active:neu-pressed' : 'left-6 bg-[var(--color-brand-500)] text-[var(--bg-primary)] border-none hover:opacity-90 shadow-[0_10px_30px_rgba(14,165,233,0.4)] active:scale-90'} rounded-full flex items-center justify-center transition-all`}
        >
          <Plus className="w-6 h-6" />
        </button>
      )}

      <input 
        type="file" 
        ref={fileInputRef} 
        onChange={handleFileSelect} 
        className="hidden" 
      />

      {/* Story Type Selection Modal */}
      {createPortal(
        <AnimatePresence>
          {showStoryTypeModal && (
            <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-4">
              <motion.div 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setShowStoryTypeModal(false)}
                className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm"
              />
              <motion.div 
                initial={{ opacity: 0, y: 100, scale: 0.9 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 100, scale: 0.9 }}
                className="relative w-full max-w-sm glass-card border border-white/10 rounded-[32px] p-6 shadow-2xl pb-10"
              >
                <div className="text-center mb-6">
                  <h3 className="text-xl font-black text-white tracking-tight">إضافة حالة جديدة</h3>
                  <p className="text-slate-500 text-[10px] font-bold uppercase tracking-widest mt-1">اختر نوع المحتوى الذي تريد مشاركته</p>
                </div>

                <div className="grid grid-cols-4 gap-2">
                  <button 
                    onClick={() => triggerFilePicker('image')}
                    className="flex flex-col items-center gap-2 p-2 bg-white/5 hover:bg-brand-500/10 rounded-2xl transition-all group"
                  >
                    <div className="w-12 h-12 rounded-xl bg-brand-500/20 flex items-center justify-center text-brand-500 group-hover:scale-110 transition-transform">
                      <ImageIcon className="w-6 h-6" />
                    </div>
                    <span className="text-[9px] font-black text-white uppercase tracking-widest">صورة</span>
                  </button>

                  <button 
                    onClick={() => triggerFilePicker('video')}
                    className="flex flex-col items-center gap-2 p-2 bg-white/5 hover:bg-indigo-500/10 rounded-2xl transition-all group"
                  >
                    <div className="w-12 h-12 rounded-xl bg-indigo-500/20 flex items-center justify-center text-indigo-500 group-hover:scale-110 transition-transform">
                      <Video className="w-6 h-6" />
                    </div>
                    <span className="text-[9px] font-black text-white uppercase tracking-widest">فيديو</span>
                  </button>

                  <button 
                    onClick={() => triggerFilePicker('audio')}
                    className="flex flex-col items-center gap-2 p-2 bg-white/5 hover:bg-emerald-500/10 rounded-2xl transition-all group"
                  >
                    <div className="w-12 h-12 rounded-xl bg-emerald-500/20 flex items-center justify-center text-emerald-500 group-hover:scale-110 transition-transform">
                      <Mic className="w-6 h-6" />
                    </div>
                    <span className="text-[9px] font-black text-white uppercase tracking-widest">صوت</span>
                  </button>

                  <button 
                    onClick={() => {
                      setShowStoryTypeModal(false);
                      navigate('/stories', { state: { openText: true } });
                    }}
                    className="flex flex-col items-center gap-2 p-2 bg-white/5 hover:bg-amber-500/10 rounded-2xl transition-all group"
                  >
                    <div className="w-12 h-12 rounded-xl bg-amber-500/20 flex items-center justify-center text-amber-500 group-hover:scale-110 transition-transform">
                      <Type className="w-6 h-6" />
                    </div>
                    <span className="text-[9px] font-black text-white uppercase tracking-widest">نص</span>
                  </button>
                </div>

                {groupedStories.find(g => g.userId === user.uid) && (
                  <button 
                    onClick={() => {
                      const myGroup = groupedStories.find(g => g.userId === user.uid);
                      navigate('/stories', { 
                        state: { 
                          initialUserId: user.uid,
                          initialStories: stories,
                          returnTo: '/'
                        } 
                      });
                      setShowStoryTypeModal(false);
                    }}
                    className="w-full mt-4 py-3 bg-indigo-500/20 text-indigo-400 font-black text-[10px] uppercase tracking-widest rounded-xl hover:bg-indigo-500/30 transition-all border border-indigo-500/30"
                  >
                    مشاهدة حالاتي الحالية
                  </button>
                )}

                <button 
                  onClick={() => setShowStoryTypeModal(false)}
                  className="w-full mt-2 py-3 bg-white/5 text-slate-400 font-black text-[10px] uppercase tracking-widest rounded-xl hover:bg-white/10 transition-all"
                >
                  إلغاء
                </button>
              </motion.div>
            </div>
          )}
        </AnimatePresence>,
        document.body
      )}
    </div>
  );
}
