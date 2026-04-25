import React, { useState, useEffect, useRef } from 'react';
import { User } from 'firebase/auth';
import { collection, query, orderBy, limit, onSnapshot, addDoc, serverTimestamp, doc, updateDoc, getDoc, getDocs, increment, arrayUnion, arrayRemove, setDoc } from 'firebase/firestore';
import { ref as rtdbRef, get, onValue, set, remove } from 'firebase/database';
import { db, auth, rtdb } from '../firebase';
import { useParams, useNavigate } from 'react-router-dom';
import { 
  ArrowRight, Send, Smile, Phone, Video, Mic, Image as ImageIcon, X, 
  Play, Pause, Check, CheckCheck, Plus, Camera, MoreVertical, 
  FileText, MapPin, User as UserIcon, BarChart2, Calendar, Wand2, Bomb, Type, Clock,
  PhoneIncoming, PhoneOutgoing, PhoneMissed, Video as VideoIcon, Trash2, Edit2, Reply, ShieldCheck, Users, Ban, Copy, CheckCircle, Heart, Star, Gamepad2, Ghost, Music 
} from 'lucide-react';
import { encryptMessage, decryptMessage } from '../utils/crypto';
import { formatDistanceToNow, format } from 'date-fns';
import { ar } from 'date-fns/locale';
import { useCall } from '../CallContext';
import { useUpload } from '../UploadContext';
import { useModal } from '../ModalContext';
import { useTheme } from '../ThemeContext';
import { getBase64FromUrl, getAvatarUrl } from '../utils/imageUtils';
import { AnimatedEmoji, parseEmojis } from '../utils/emoji';
import { motion, AnimatePresence } from 'motion/react';
import EmojiPicker from '../components/EmojiPicker';
import Lottie from 'lottie-react';
import CustomVideoPlayer from '../components/CustomVideoPlayer';
import CustomAudioPlayer from '../components/CustomAudioPlayer';

import { useAndroidBridge } from '../hooks/useAndroidBridge';
import { notificationService } from '../services/notificationService';
import { toast } from '../utils/toast';
import { startNativeCall } from '../utils/callUtils';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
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

const globalLottieCache: Record<string, any> = {};
const globalMediaCache: Record<string, string> = {};

interface ChatDetailProps {
  user: User;
}

function LottieMessage({ url }: { url: string }) {
  const [animationData, setAnimationData] = useState<any>(globalLottieCache[url] || null);

  useEffect(() => {
    if (globalLottieCache[url]) {
      setAnimationData(globalLottieCache[url]);
      return;
    }
    fetch(url)
      .then(res => {
        const contentType = res.headers.get('content-type');
        if (contentType && contentType.includes('application/json')) {
          return res.json();
        }
        throw new Error('Response is not JSON');
      })
      .then(data => {
        globalLottieCache[url] = data;
        setAnimationData(data);
      })
      .catch(err => {
        console.warn('Could not load lottie sticker:', url);
        setAnimationData('ERROR');
      });
  }, [url]);

  if (animationData === 'ERROR') return (
    <div className="w-40 h-40 bg-rose-500/10 flex items-center justify-center rounded-xl text-rose-500 text-xs">
      خطأ في تحميل الملصق
    </div>
  );

  if (!animationData) return <div className="w-40 h-40 bg-white/5 animate-pulse rounded-xl" />;

  return (
    <div className="w-40 h-40">
      <Lottie animationData={animationData} loop={true} />
    </div>
  );
}

function RtdbMedia({ mediaId, type, className, controls = true, autoPlay = false }: { mediaId: string, type: 'image' | 'video', className?: string, controls?: boolean, autoPlay?: boolean }) {
  const [data, setData] = useState<string | null>(globalMediaCache[mediaId] || null);
  const [loading, setLoading] = useState(!globalMediaCache[mediaId]);

  useEffect(() => {
    if (globalMediaCache[mediaId]) return;
    const mediaRef = rtdbRef(rtdb, `media/${mediaId}`);
    get(mediaRef).then((snapshot) => {
      if (snapshot.exists()) {
        const val = snapshot.val().data;
        globalMediaCache[mediaId] = val;
        setData(val);
      }
      setLoading(false);
    }).catch(err => {
      console.error('Error fetching RTDB media:', err);
      setLoading(false);
    });
  }, [mediaId]);

  if (loading) return <div className="w-40 h-40 bg-white/5 animate-pulse rounded-xl" />;
  if (!data) return <div className="p-2 text-rose-500 text-xs">فشل تحميل الوسائط</div>;

  if (type === 'image') {
    return (
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className={className || "mb-1 -mx-1 -mt-0.5 rounded-xl overflow-hidden max-w-[240px]"}
      >
        <img src={data} alt="" className="w-full h-auto object-cover" />
      </motion.div>
    );
  }
  return (
    <div className={className || "mb-1 -mx-1 -mt-0.5 rounded-xl overflow-hidden bg-black/20 max-w-[240px]"}>
      {controls ? (
        <CustomVideoPlayer src={data} autoPlay={autoPlay} className="w-full h-full" />
      ) : (
        <video src={data} autoPlay={autoPlay} className="w-full h-auto" playsInline />
      )}
    </div>
  );
}

function ChunkedMedia({ mediaId, type, className, controls = true, autoPlay = false, isVoiceRecord = false, fileName, msg }: { mediaId: string, type: 'image' | 'video' | 'audio', className?: string, controls?: boolean, autoPlay?: boolean, isVoiceRecord?: boolean, fileName?: string, msg?: any }) {
  const [data, setData] = useState<string | null>(globalMediaCache[mediaId] || null);
  const [loading, setLoading] = useState(!globalMediaCache[mediaId]);

  useEffect(() => {
    if (globalMediaCache[mediaId]) return;
    const fetchChunks = async () => {
      try {
        const chunksRef = collection(db, `mediaChunks/${mediaId}/chunks`);
        const snapshot = await getDocs(chunksRef);
        const chunks = snapshot.docs.map(doc => ({ index: doc.data().index, data: doc.data().data }));
        chunks.sort((a, b) => a.index - b.index);
        const fullData = chunks.map(c => c.data).join('');
        globalMediaCache[mediaId] = fullData;
        setData(fullData);
      } catch (err) {
        console.error('Error fetching chunked media:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchChunks();
  }, [mediaId]);

  if (loading) return <div className={`bg-white/5 animate-pulse ${className || (type === 'audio' ? 'w-48 h-12 rounded-xl' : 'w-48 h-48 rounded-xl')}`} />;
  if (!data) return <div className={`bg-[var(--bg-secondary)] flex items-center justify-center text-rose-500 text-xs ${className || (type === 'audio' ? 'w-48 h-12 rounded-xl' : 'w-48 h-48 rounded-xl')}`}>فشل التحميل</div>;

  if (type === 'audio') {
    if (isVoiceRecord || !fileName) {
      return (
        <div className={className || "w-full max-w-[220px] my-1"}>
          <CustomAudioPlayer src={data} />
        </div>
      );
    } else {
      return (
        <div className={cn("flex flex-col gap-1.5 p-2 w-fit max-w-[220px] bg-black/5 dark:bg-white/5 rounded-xl border border-[var(--border-color)]", className)}>
          <div className="flex flex-col flex-1 min-w-0 mb-0.5 px-1">
            <span className="text-[12px] font-bold text-[var(--text-primary)] truncate max-w-[180px]">{fileName || 'ملف صوتي'}</span>
            <span className="text-[9px] text-[var(--text-secondary)] opacity-80">Audio File</span>
          </div>
          <CustomAudioPlayer src={data} hideAvatar={true} className="!bg-transparent !border-0 !p-0 !shadow-none w-full min-w-[180px]" />
        </div>
      );
    }
  }
  if (type === 'image') {
    return <img src={data} alt="" className={className || "max-w-[240px] h-auto object-cover rounded-xl"} />;
  }
  return controls ? (
    <CustomVideoPlayer src={data} autoPlay={autoPlay} className={className || "w-full max-w-[240px] h-full rounded-xl"} />
  ) : (
    <video src={data} autoPlay={autoPlay} className={className || "max-w-[240px] h-auto rounded-xl"} playsInline />
  );
}

export default function ChatDetail({ user }: ChatDetailProps) {
  const { chatId } = useParams();
  const navigate = useNavigate();
  const [chat, setChat] = useState<any>(null);
  const { theme, uiPrefs } = useTheme();
  const isNeumorphic = theme?.startsWith('neumorphic');

  const [currentUserDoc, setCurrentUserDoc] = useState<any>(null);

  const lastReactionTimestampRef = useRef<number>(0);

  useEffect(() => {
    if (!chatId) return;
    const chatRef = doc(db, 'chats', chatId);
    const unsubscribe = onSnapshot(chatRef, (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        setChat(data);
        
        // Check for synced remote reactions
        if (data.lastReactionEvent) {
          const { emoji, timestamp, senderId } = data.lastReactionEvent;
          
          if (isInitialLoad.current) {
            // Just catch up on initial load
            lastReactionTimestampRef.current = timestamp;
          } else if (senderId !== user.uid && timestamp > lastReactionTimestampRef.current) {
            lastReactionTimestampRef.current = timestamp;
            triggerReactionEffect(emoji);
          } else if (senderId === user.uid) {
            lastReactionTimestampRef.current = Math.max(lastReactionTimestampRef.current, timestamp);
          }
        }

        if (isInitialLoad.current) {
          isInitialLoad.current = false;
        }
      }
    }, (error) => {
      console.error('Error fetching chat detail:', error);
    });
    return unsubscribe;
  }, [chatId]);

  useEffect(() => {
    const fetchMe = async () => {
      try {
        const docSnap = await getDoc(doc(db, 'users', user.uid));
        if (docSnap.exists()) setCurrentUserDoc(docSnap.data());
      } catch (err) {
        console.error('Error fetching my profile:', err);
      }
    };
    fetchMe();
  }, [user.uid]);

  const { callUser, callGroup, callState } = useCall();
  const { uploadChatMessage, activeUploads, processImage } = useUpload();
  const currentChatUploads = activeUploads.filter(u => u.chatId === chatId);
  const { showAlert, showConfirm } = useModal();
  const { checkPermission, requestNativePermissions, openNativeSettings, isAndroid } = useAndroidBridge();
  const [messages, setMessages] = useState<any[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [otherUser, setOtherUser] = useState<any>(null);
  const [isBlockedByMe, setIsBlockedByMe] = useState(false);
  const [hasBlockedMe, setHasBlockedMe] = useState(false);
  const [otherUserPresence, setOtherUserPresence] = useState<{state: string, last_changed: number} | null>(null);
  const [activeReactionMsg, setActiveReactionMsg] = useState<string | null>(null);
  const [reactionEffect, setReactionEffect] = useState<string | null>(null);

  const triggerReactionEffect = (emoji: string) => {
    setReactionEffect(emoji);
    setTimeout(() => setReactionEffect(null), 1500);
  };

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour >= 5 && hour < 12) return 'صباح الخير';
    if (hour >= 12 && hour < 17) return 'مساء الخير';
    if (hour >= 17 && hour < 21) return 'مساء الجمال';
    return 'ليلة سعيدة';
  };
  const [groupMembers, setGroupMembers] = useState<string[]>([]);
  const [memberData, setMemberData] = useState<Record<string, any>>({});
  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [isTyping, setIsTyping] = useState<string | false>(false);
  const [otherUserTyping, setOtherUserTyping] = useState<string | false>(false);
  const typingTimeoutRef = useRef<any>(null);
  const [showAttachments, setShowAttachments] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [replyingTo, setReplyingTo] = useState<any | null>(null);
  const [showChatMenu, setShowChatMenu] = useState(false);
  const chatMenuRef = useRef<HTMLDivElement>(null);
  const attachmentsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!showChatMenu) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (chatMenuRef.current && !chatMenuRef.current.contains(event.target as Node)) {
        setShowChatMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [showChatMenu]);

  // Close attachments menu when clicking outside
  useEffect(() => {
    if (!showAttachments) return;
    function handleClickOutside(event: MouseEvent) {
      if (attachmentsRef.current && !attachmentsRef.current.contains(event.target as Node)) {
        const toggleBtn = document.getElementById('attachments-toggle-btn');
        if (toggleBtn && toggleBtn.contains(event.target as Node)) return;
        setShowAttachments(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [showAttachments]);

  interface SelectedMedia {
    url?: string;
    mediaId?: string;
    isChunked?: boolean;
    isRtdb?: boolean;
    type: 'image' | 'video';
  }
  const [selectedMedia, setSelectedMedia] = useState<SelectedMedia | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<any>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const isInitialLoad = useRef(true);
  const emojiPickerRef = useRef<HTMLDivElement>(null);

  // Close emoji picker when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (emojiPickerRef.current && !emojiPickerRef.current.contains(event.target as Node)) {
        // Only close if it's not a click on the toggle button
        const toggleBtn = document.getElementById('emoji-toggle-btn');
        if (toggleBtn && toggleBtn.contains(event.target as Node)) return;
        setShowEmojiPicker(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    if (!chat || chat.type === 'group' || !currentUserDoc) return;
    const otherId = chat.participants?.find((id: string) => id !== user.uid);
    if (!otherId) return;

    setIsBlockedByMe(currentUserDoc.blockedUsers?.includes(otherId) || false);

    const unsubscribe = onSnapshot(doc(db, 'users', otherId), (doc) => {
      if (doc.exists()) {
        const data = doc.data();
        setOtherUser({ id: doc.id, ...data });
        setHasBlockedMe(data.blockedUsers?.includes(user.uid) || false);
      }
    });
    return unsubscribe;
  }, [chat, currentUserDoc, user.uid]);

  const toggleBlock = async () => {
    if (!otherUser || !chatId) return;
    const otherId = chat.participants?.find((id: string) => id !== user.uid);
    if (!otherId) return;

    try {
      const userRef = doc(db, 'users', user.uid);
      if (isBlockedByMe) {
        await updateDoc(userRef, { blockedUsers: arrayRemove(otherId) });
        toast.success('تم رفع الحظر');
      } else {
        await updateDoc(userRef, { blockedUsers: arrayUnion(otherId) });
        toast.success('تم حظر المستخدم');
      }
      // Refresh my doc local state
      const refreshedDoc = await getDoc(userRef);
      if (refreshedDoc.exists()) setCurrentUserDoc(refreshedDoc.data());
    } catch (err) {
      console.error('Error toggling block:', err);
      toast.error('حدث خطأ');
    }
  };

  const toggleAudio = (msgId: string, url: string) => {
    if (playingAudioId === msgId) {
      audioPlayerRef.current?.pause();
      setPlayingAudioId(null);
    } else {
      if (audioPlayerRef.current) {
        audioPlayerRef.current.pause();
      }
      const audio = new Audio(url);
      audioPlayerRef.current = audio;
      audio.play();
      setPlayingAudioId(msgId);
      audio.onended = () => setPlayingAudioId(null);
    }
  };

  const handleReact = async (messageId: string, emoji: string) => {
    if (!chatId) return;
    triggerReactionEffect(emoji);
    lastReactionTimestampRef.current = Date.now();
    try {
      const msgRef = doc(db, `chats/${chatId}/messages`, messageId);
      await updateDoc(msgRef, {
        [`reactions.${user.uid}`]: emoji
      });
      // Broadcast reaction event to the other participant
      await updateDoc(doc(db, 'chats', chatId), {
        lastReactionEvent: {
          emoji,
          senderId: user.uid,
          timestamp: Date.now()
        }
      });
      setActiveReactionMsg(null);
    } catch (error) {
      console.error('Error reacting:', error);
    }
  };

  const handleAcceptInvite = async (msg: any) => {
    try {
      await setDoc(doc(db, 'groups', msg.groupId, 'members', user.uid), {
        userId: user.uid,
        role: 'member',
        joinedAt: serverTimestamp()
      });
      await updateDoc(doc(db, 'chats', msg.groupId), {
        participants: arrayUnion(user.uid)
      });
      await updateDoc(doc(db, `chats/${chatId}/messages`, msg.id), {
        inviteStatus: 'accepted'
      });
      toast.success('تم الانضمام للمجموعة بنجاح');
    } catch (error) {
      console.error('Error accepting invite:', error);
      toast.error('فشل الانضمام للمجموعة');
    }
  };

  const handleRejectInvite = async (msg: any) => {
    try {
      await updateDoc(doc(db, `chats/${chatId}/messages`, msg.id), {
        inviteStatus: 'rejected'
      });
      toast.success('تم رفض الدعوة');
    } catch (error) {
      console.error('Error rejecting invite:', error);
      toast.error('فشل رفض الدعوة');
    }
  };

  const handleDeleteMessage = async (messageId: string) => {
    if (!chatId) return;
    try {
      const msgRef = doc(db, `chats/${chatId}/messages`, messageId);
      await updateDoc(msgRef, {
        isDeleted: true,
        text: 'تم حذف هذه الرسالة',
        imageUrl: null,
        videoUrl: null,
        audioUrl: null,
        stickerUrl: null
      });
      setActiveReactionMsg(null);
    } catch (error) {
       console.error('Error deleting message:', error);
    }
  };

  const handleEditMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatId || !editingMessageId || !newMessage.trim()) return;
    try {
      const encryptedText = encryptMessage(newMessage.trim(), chatId);
      const msgRef = doc(db, `chats/${chatId}/messages`, editingMessageId);
      await updateDoc(msgRef, {
        text: encryptedText,
        isEdited: true
      });
      setEditingMessageId(null);
      setNewMessage('');
    } catch (error) {
       console.error('Error editing message:', error);
    }
  };

  const handleDeleteChat = () => {
    if (!chatId) return;
    showConfirm(
      'حذف المحادثة',
      'هل أنت متأكد من حذف هذه المحادثة؟ سيتم إخفاؤها من قائمتك.',
      async () => {
        try {
          const chatRef = doc(db, 'chats', chatId);
          const chatDoc = await getDoc(chatRef);
          if (chatDoc.exists()) {
            const participants = chatDoc.data().participants || [];
            const newParticipants = participants.filter((p: string) => p !== user.uid);
            await updateDoc(chatRef, { participants: newParticipants });
            navigate('/');
          }
        } catch (error) {
           console.error('Error deleting chat:', error);
        }
      },
      'حذف الآن',
      'error'
    );
  };

  useEffect(() => {
    if (!chatId) return;

    const fetchOtherUser = async () => {
      try {
        const chatDoc = await getDoc(doc(db, 'chats', chatId));
        if (chatDoc.exists()) {
          const participants = chatDoc.data().participants || [];
          const otherId = participants.find((id: string) => id !== user.uid);
          if (otherId) {
            const userDoc = await getDoc(doc(db, 'users', otherId));
            if (userDoc.exists()) {
              setOtherUser({ id: otherId, ...userDoc.data() });
            }
          }
        }
      } catch (error) {
        console.error('Error fetching other user:', error);
      }
    };
    fetchOtherUser();

    const q = query(
      collection(db, `chats/${chatId}/messages`),
      orderBy('createdAt', 'desc'),
      limit(50)
    );

    const unsubscribe = onSnapshot(q, { includeMetadataChanges: true }, (snapshot) => {
      let msgs = snapshot.docs.map(doc => {
        const data = doc.data();
        let decryptedText = data.text;
        if (data.text && !data.isDeleted && data.type !== 'call') {
          decryptedText = decryptMessage(data.text, chatId);
        }
        return {
          id: doc.id,
          ...data,
          text: decryptedText,
          isPending: doc.metadata.hasPendingWrites
        };
      }) as any[];
      
      msgs = msgs.reverse();
      
      setMessages(msgs);
      
      if (!snapshot.metadata.hasPendingWrites) {
        let needsReadUpdate = false;
        msgs.forEach(msg => {
          if (msg.senderId !== user.uid && (!msg.readBy || !msg.readBy.includes(user.uid))) {
            needsReadUpdate = true;
          }
        });

        if (needsReadUpdate) {
          msgs.forEach(msg => {
            if (msg.senderId !== user.uid && (!msg.readBy || !msg.readBy.includes(user.uid))) {
              updateDoc(doc(db, `chats/${chatId}/messages`, msg.id), {
                readBy: arrayUnion(user.uid)
              }).catch(() => {});
            }
          });
        }

        updateDoc(doc(db, 'chats', chatId), {
          [`unreadCount_${user.uid}`]: 0
        }).catch(() => {});
      }

      if (!isInitialLoad.current) {
        setTimeout(() => {
          messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
        }, 50);
      }
      isInitialLoad.current = false;
    });

    return () => unsubscribe();
  }, [chatId, user.uid]);

  useEffect(() => {
    if (!otherUser?.id) return;
    const presenceRef = rtdbRef(rtdb, `/status/${otherUser.id}`);
    const unsubscribe = onValue(presenceRef, (snapshot) => {
      if (snapshot.exists()) {
        setOtherUserPresence(snapshot.val());
      } else {
        setOtherUserPresence(null);
      }
    });
    return () => unsubscribe();
  }, [otherUser?.id]);

  const startRecording = async () => {
    if (callState !== 'idle') {
      showAlert('تنبيه', 'لا يمكنك التسجيل أثناء وجود مكالمة نشطة.', 'warning');
      return;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      showAlert('خطأ', 'المتصفح لا يدعم التسجيل', 'error');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };

      mediaRecorder.onstop = async () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        const audioFile = new File([audioBlob], `audio_${Date.now()}.webm`, { type: 'audio/webm' });
        await uploadChatMessage(chatId!, user.uid, audioFile, 'audio', true);
        stream.getTracks().forEach(track => track.stop());
      };

      mediaRecorder.start();
      setIsRecording(true);
      setRecordingTime(0);
      timerRef.current = setInterval(() => {
        setRecordingTime(prev => prev + 1);
      }, 1000);
    } catch (err) {
      console.error('Error accessing microphone:', err);
      showAlert('خطأ', 'فشل الوصول للميكروفون', 'error');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      clearInterval(timerRef.current);
    }
  };

  const cancelRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      clearInterval(timerRef.current);
      audioChunksRef.current = [];
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !chatId) return;
    const mediaType = file.type.startsWith('image') ? 'image' : file.type.startsWith('audio') ? 'audio' : 'video';
    uploadChatMessage(chatId, user.uid, file, mediaType);
  };

  const sendMessage = async (text: string, imageUrl: string | null = null, audioUrl: string | null = null, videoUrl: string | null = null, stickerUrl: string | null = null, stickerType: 'lottie' | 'static' | null = null) => {
    if (!chatId) return;
    if (!text.trim() && !imageUrl && !audioUrl && !videoUrl && !stickerUrl) return;

    const replyData = replyingTo ? {
      id: replyingTo.id,
      text: replyingTo.text || '',
      senderId: replyingTo.senderId,
      imageUrl: replyingTo.imageUrl || null,
      stickerUrl: replyingTo.stickerUrl || null
    } : null;

    try {
      const encryptedText = text.trim() ? encryptMessage(text.trim(), chatId) : '';
      await addDoc(collection(db, `chats/${chatId}/messages`), {
        senderId: user.uid,
        text: encryptedText,
        imageUrl,
        audioUrl,
        videoUrl,
        stickerUrl,
        stickerType,
        replyTo: replyData,
        createdAt: serverTimestamp()
      });

      setReplyingTo(null);

      let lastMsgText = text.trim();
      if (imageUrl) lastMsgText = '📷 صورة';
      if (audioUrl) lastMsgText = '🎤 رسالة صوتية';
      if (videoUrl) lastMsgText = '🎥 فيديو';
      if (stickerUrl) lastMsgText = '🎨 ملصق';

      await updateDoc(doc(db, 'chats', chatId), {
        lastMessage: encryptedText || lastMsgText,
        lastMessageAt: serverTimestamp(),
        [`unreadCount_${otherUser?.id}`]: increment(1)
      });

      if (otherUser?.id) {
         import('../utils/imageUtils').then(async ({ getBase64FromUrl }) => {
            const senderName = auth.currentUser?.displayName || 'مستخدم';
            let senderAvatarBase64 = '';
            if (auth.currentUser?.photoURL) {
              try {
                senderAvatarBase64 = await getBase64FromUrl(auth.currentUser.photoURL);
              } catch (e) {
                console.error('[ChatDetail] Failed to get base64 for avatar in notification', e);
              }
            }
          
            if (window.Android && typeof window.Android.sendNotification === 'function') {
              window.Android.sendNotification(
                otherUser.id,
                senderName,
                text.trim() || lastMsgText,
                JSON.stringify({
                  type: 'new_message',
                  chatId: chatId,
                  senderId: user.uid,
                }),
                senderAvatarBase64
              );
            } else {
               notificationService.sendGenericNotification(
                 otherUser.id, user.displayName || 'رسالة جديدة', text.trim() || lastMsgText,
                 { type: 'new_message', chatId: chatId, senderId: user.uid },
                 senderAvatarBase64
               );
            }
         });
      }
    } catch (error) {
      console.error('Error sending message:', error);
    }
  };

  const handleMessageChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    setNewMessage(val);
    e.target.style.height = 'auto';
    e.target.style.height = Math.min(e.target.scrollHeight, 120) + 'px';

    if (chatId && user) {
      const typingRef = rtdbRef(rtdb, `/typing/${chatId}/${user.uid}`);
      if (val.length > 0) {
        if (!isTyping || isTyping !== 'typing') {
          setIsTyping('typing');
          set(typingRef, 'typing').catch(() => {});
        }
        if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
        typingTimeoutRef.current = setTimeout(() => {
          setIsTyping(false);
          remove(typingRef).catch(() => {});
        }, 3000);
      } else {
        if (isTyping === 'typing') {
          setIsTyping(false);
          if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
          remove(typingRef).catch(() => {});
        }
      }
    }
  };

  useEffect(() => {
    if (!chatId || !chat) return;
    
    if (chat.isGroup || chat.type === 'group') {
      const typingRef = rtdbRef(rtdb, `/typing/${chatId}`);
      const unsubscribe = onValue(typingRef, async (snapshot) => {
        if (snapshot.exists()) {
          const typingData = snapshot.val();
          let typingUserId = null;
          let typingStatus: string | boolean = false;
          for (const uid in typingData) {
            if (uid !== user.uid && typingData[uid]) {
              typingUserId = uid;
              typingStatus = typingData[uid];
              break;
            }
          }
          if (typingUserId) {
            try {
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
      return () => unsubscribe();
    } else {
      const otherId = chat.participants?.find((id: string) => id !== user.uid);
      if (!otherId) {
        setOtherUserTyping(false);
        return;
      }
      
      const typingRef = rtdbRef(rtdb, `/typing/${chatId}/${otherId}`);
      const unsubscribe = onValue(typingRef, (snapshot) => {
        const val = snapshot.val();
        setOtherUserTyping(val === 'recording' ? 'يسجل مقطعاً صوتياً...' : val === 'uploading' ? 'يرسل ملفاً...' : val === 'typing' ? 'يكتب...' : false);
      });
      
      return () => unsubscribe();
    }
  }, [chat, user.uid, chatId]);

  // Sync my activity status to RTDB
  useEffect(() => {
    if (!chatId || !user?.uid) return;
    const typingRef = rtdbRef(rtdb, `/typing/${chatId}/${user.uid}`);
    
    if (currentChatUploads.length > 0) {
      set(typingRef, 'uploading').catch(() => {});
    } else if (isRecording) {
      set(typingRef, 'recording').catch(() => {});
    } else if (isTyping === 'typing') {
      set(typingRef, 'typing').catch(() => {});
    } else {
      remove(typingRef).catch(() => {});
    }
    
    // Cleanup on unmount
    return () => {
      remove(typingRef).catch(() => {});
    };
  }, [currentChatUploads.length, isRecording, isTyping, chatId, user?.uid]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setShowEmojiPicker(false);
    if (editingMessageId) return handleEditMessage(e);
    if (!newMessage.trim()) return;
    const text = newMessage;
    setNewMessage('');
    await sendMessage(text);
  };

  useEffect(() => {
    if (chatId && chat?.isGroup) {
      const fetchMembers = async () => {
        try {
          const membersSnap = await getDocs(collection(db, 'groups', chatId, 'members'));
          const memberIds = membersSnap.docs.map(doc => doc.id);
          setGroupMembers(memberIds);
          const profiles: Record<string, any> = {};
          await Promise.all(memberIds.map(async (id) => {
            const userSnap = await getDoc(doc(db, 'users', id));
            if (userSnap.exists()) profiles[id] = { id, ...userSnap.data() };
          }));
          setMemberData(profiles);
        } catch (error) {
          console.error('Error fetching group members:', error);
        }
      };
      fetchMembers();
    }
  }, [chatId, chat?.isGroup]);

  const startCall = async (isVideo: boolean) => {
    console.log('[ChatDetail] startCall button clicked', isVideo);
    if (isBlockedByMe || hasBlockedMe) {
      toast.error('لا يمكن إجراء مكالمة مع مستخدم محظور');
      return;
    }
    if (chat?.isGroup) {
      const otherMembers = groupMembers.filter(id => id !== user.uid);
      callGroup(chatId!, chat.name || 'مجموعة', chat.imageUrl || '', otherMembers);
    } else {
      if (!otherUser?.id) {
        alert('لا يمكن بدء المكالمة، جاري تحميل بيانات المستخدم...');
        return;
      }
      try {
        await startNativeCall(otherUser.id, isVideo ? 'video' : 'audio', otherUser.displayName || 'محادثة', getAvatarUrl(otherUser.photoURL, otherUser.displayName || 'Chat', 'User', '10b981'));
      } catch (e) {
        alert('Error starting call: ' + e);
        console.error('Call start error', e);
      }
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[var(--bg-primary)] h-full overflow-hidden" dir="rtl">
      <AnimatePresence>
        {reactionEffect && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[100] flex items-center justify-center pointer-events-none">
            {[...Array(6)].map((_, i) => (
              <motion.span key={i} initial={{ x: 0, y: 100, scale: 0.5, opacity: 1 }} animate={{ x: (Math.random() - 0.5) * window.innerWidth * 0.8, y: -window.innerHeight * 0.6 - (Math.random() * 200), scale: 1 + Math.random() * 0.8, rotate: (Math.random() - 0.5) * 360, opacity: 0 }} transition={{ duration: 1.2, ease: "easeOut", delay: Math.random() * 0.2 }} style={{ willChange: "transform, opacity" }} className="absolute text-5xl sm:text-6xl drop-shadow-xl">{reactionEffect}</motion.span>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
      {/* Background layer */}
      <div className="absolute inset-0 bg-[var(--bg-primary)] z-[-2] pointer-events-none" />
      <div className="absolute inset-0 chat-bg opacity-30 z-[-1] pointer-events-none" />


      {/* Header */}
      <div className={cn("px-4 pt-safe pb-4 flex items-center justify-between sticky top-0 z-40 transition-all", 
        isNeumorphic ? "bg-[var(--bg-primary)] mb-4" : 
        uiPrefs?.chatHeaderStyle === 'ios' ? 'bg-[var(--bg-secondary)] border-b border-[var(--border-color)]' :
        uiPrefs?.chatHeaderStyle === 'floating' ? 'bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-2xl shadow-lg mt-2 mx-2' :
        uiPrefs?.chatHeaderStyle === 'minimal' ? 'bg-[var(--bg-primary)] border-b border-[var(--border-color)] shadow-none' :
        uiPrefs?.chatHeaderStyle === 'rounded' ? 'glass bg-[var(--bg-primary)] rounded-b-3xl shadow-md border-b-2 border-brand-500/10' :
        "glass bg-[var(--bg-primary)] border-b border-[var(--border-color)]",
        "shadow-xl"
      )}>
        <div className="flex items-center gap-3">
          <button onClick={() => navigate('/')} className={cn("w-10 h-10 flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-all rounded-2xl active:scale-90", isNeumorphic ? "neu-button" : "bg-[var(--bg-secondary)] border border-[var(--border-color)] shadow-xl")}><ArrowRight className="w-5 h-5" /></button>
          <div className={cn("flex items-center gap-3 p-1.5 pe-6 transition-all cursor-pointer group rounded-full", isNeumorphic ? "neu-pressed" : "bg-[var(--bg-secondary)] border border-[var(--border-color)] shadow-inner")} onClick={() => chat?.isGroup ? navigate(`/groups/${chatId}`) : navigate('/profile')}>
            <div className={cn("w-10 h-10 rounded-full flex items-center justify-center overflow-hidden transition-colors", isNeumorphic ? "neu-flat text-[var(--color-brand-500)]" : "bg-[var(--bg-tertiary)] border-2 border-[var(--color-brand-500)] shadow-2xl")}>
              {chat?.isGroup && !chat.imageUrl ? <Users className="w-5 h-5 text-[var(--text-secondary)]" /> : <img src={chat?.isGroup ? (chat.imageUrl || undefined) : getAvatarUrl(otherUser?.photoURL, otherUser?.displayName || 'Chat')} alt="Chat" referrerPolicy="no-referrer" className="w-full h-full object-cover" />}
            </div>
            <div className="flex flex-col min-w-0 text-right">
              <h2 className="font-black text-[var(--text-primary)] text-sm truncate leading-tight tracking-tight group-hover:text-[var(--color-brand-400)] transition-colors">{chat?.isGroup ? chat.name : otherUser?.displayName || 'محادثة'}</h2>
              <p className="text-[10px] text-[var(--text-secondary)] font-bold tracking-tight mt-0.5 flex items-center gap-1 opacity-90">
                {otherUserTyping ? (
                  <span className="text-brand-500 animate-pulse">{otherUserTyping}</span>
                ) : chat?.isGroup ? (
                   'مجموعة'
                ) : (
                   otherUserPresence?.state === 'online' ? 'متصل الآن' : 'غير متصل'
                )}
              </p>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 relative">
          <button onClick={() => startCall(true)} className={cn("w-10 h-10 flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--color-brand-400)] rounded-2xl active:scale-90", isNeumorphic ? "neu-button" : "bg-[var(--bg-secondary)] border border-[var(--border-color)] shadow-xl")}><Video className="w-5 h-5" /></button>
          <button onClick={() => startCall(false)} className={cn("w-10 h-10 flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--color-brand-400)] rounded-2xl active:scale-90", isNeumorphic ? "neu-button" : "bg-[var(--bg-secondary)] border border-[var(--border-color)] shadow-xl")}><Phone className="w-5 h-5" /></button>
          
          <div ref={chatMenuRef}>
            <button onClick={() => setShowChatMenu(!showChatMenu)} className={cn("w-10 h-10 flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] rounded-2xl active:scale-90", isNeumorphic ? "neu-button" : "bg-[var(--bg-secondary)] border border-[var(--border-color)] shadow-xl")}><MoreVertical className="w-5 h-5" /></button>
            <AnimatePresence>
              {showChatMenu && (
                <motion.div 
                  initial={{ opacity: 0, scale: 0.95, y: -10 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95, y: -10 }}
                  className="absolute top-12 left-0 w-48 bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-2xl shadow-xl z-50 overflow-hidden"
                >
                  <button onClick={() => { setShowChatMenu(false); chat?.isGroup ? navigate(`/groups/${chatId}`) : navigate('/profile'); }} className="w-full text-right px-4 py-3 text-sm font-bold hover:bg-[var(--bg-tertiary)] flex items-center gap-2 text-[var(--text-primary)] border-b border-[var(--border-color)]">
                     <UserIcon className="w-4 h-4 text-brand-500" />
                     {chat?.isGroup ? 'معلومات المجموعة' : 'عرض الملف الشخصي'}
                  </button>
                  <button onClick={() => { setShowChatMenu(false); toggleBlock(); }} className="w-full text-right px-4 py-3 text-sm font-bold hover:bg-[var(--bg-tertiary)] flex items-center gap-2 text-rose-500">
                     <Ban className="w-4 h-4" />
                     {isBlockedByMe ? 'رفع الحظر' : 'حظر المستخدم'}
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>

      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto px-4 py-6 z-10 custom-scrollbar relative flex flex-col-reverse">
        <div className="relative z-10 flex flex-col-reverse min-h-full pb-4">
          <div ref={messagesEndRef} className="h-px" />
          
          {currentChatUploads.slice().reverse().map((upload) => (
            <div key={upload.id} className="flex flex-col items-end relative group mb-1 mt-4">
              <div className="flex items-end gap-2 max-w-[85%] sm:max-w-[70%] flex-row-reverse">
                <div className={cn("w-7 h-7 sm:w-8 sm:h-8 rounded-full overflow-hidden flex-shrink-0 mb-0.5 border border-[var(--border-color)] ring-1 ring-[var(--color-brand-500)]/20")}>
                   <img src={getAvatarUrl(currentUserDoc?.photoURL, user.displayName, 'Me', '00d4ff')} alt="" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                </div>
                
                <motion.div 
                  initial={{ opacity: 0, scale: 0.8, y: 10 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  className={cn(
                    "relative shadow-sm z-10 p-1 min-w-[60px]", 
                    uiPrefs.bubbleStyle === 'ios' ? "rounded-2xl" : 
                    uiPrefs.bubbleStyle === 'rounded' ? "rounded-3xl" : "rounded-xl",
                    isNeumorphic 
                      ? "neu-flat text-[var(--text-primary)]" 
                      : "bg-[var(--color-brand-500)] text-[var(--bg-primary)] shadow-sm",
                    "rounded-bl-sm"
                  )}
                >
                  <div className="relative overflow-hidden rounded-lg min-w-[150px]">
                    {upload.mediaType === 'image' && upload.previewUrl && (
                       <img src={upload.previewUrl} alt="uploading" className="max-w-full min-w-[150px] w-full h-auto object-cover opacity-70 blur-[2px]" />
                    )}
                    {upload.mediaType === 'video' && upload.previewUrl && (
                       <video src={upload.previewUrl} className="max-w-full min-w-[150px] w-full h-auto object-cover opacity-70 blur-[2px]" />
                    )}
                    {upload.mediaType === 'audio' && (
                      <div className="flex flex-col gap-2 p-2 min-w-[200px]">
                        <div className="flex items-center gap-3">
                           <div className="w-10 h-10 rounded-full bg-black/10 flex items-center justify-center">
                             <Music className="w-5 h-5 text-current opacity-80" />
                           </div>
                           <div className="flex flex-col flex-1 min-w-0">
                             <span className="text-sm font-bold truncate text-current">{upload.fileName || 'ملف صوتي'}</span>
                           </div>
                        </div>
                      </div>
                    )}
                    
                    <div className="absolute inset-0 flex items-center justify-center bg-black/20">
                       <div className="w-10 h-10 rounded-full bg-black/40 flex items-center justify-center backdrop-blur-md shadow-xl border border-white/20">
                          <span className="text-white text-[10px] font-bold z-10">{Math.round(upload.progress)}%</span>
                          {upload.progress >= 0 && (
                            <svg className="absolute inset-0 w-full h-full text-white/80 animate-spin" viewBox="0 0 100 100">
                               <circle cx="50" cy="50" r="46" fill="transparent" stroke="currentColor" strokeWidth="6" strokeDasharray="289" strokeDashoffset={289 - (289 * upload.progress) / 100} className="transition-all duration-300" strokeLinecap="round" />
                            </svg>
                          )}
                       </div>
                    </div>
                  </div>
                  
                  <div className={`flex items-center justify-end gap-1.5 mt-1 px-2 pb-1 opacity-80 ${isNeumorphic ? 'text-[var(--text-secondary)]' : 'text-[var(--bg-primary)]'}`}>
                    <span className="text-[10px] font-medium animate-pulse">جاري الإرسال...</span>
                    <Clock className="w-3.5 h-3.5 animate-pulse" />
                  </div>
                </motion.div>
              </div>
            </div>
          ))}

          {messages.length === 0 ? (
            <div className="flex-1 flex items-center justify-center">
              <span className="bg-[var(--bg-secondary)] text-[var(--text-secondary)] text-[10px] px-3 py-1.5 rounded-xl shadow-sm uppercase tracking-widest font-bold">لا توجد رسائل بعد</span>
            </div>
          ) : (
            [...messages].reverse().map((msg, idx, arr) => {
              const isMe = msg.senderId === user.uid;
              const prevMsg = idx < arr.length - 1 ? arr[idx + 1] : null;
              const nextMsg = idx > 0 ? arr[idx - 1] : null;
              const showDate = idx === arr.length - 1 || (msg.createdAt?.toDate && prevMsg?.createdAt?.toDate && msg.createdAt.toDate().toDateString() !== prevMsg.createdAt.toDate().toDateString());
              const isConsecutiveWithPrev = prevMsg && (prevMsg.senderId === msg.senderId) && !showDate;
              const isConsecutiveWithNext = nextMsg && (nextMsg.senderId === msg.senderId) && !(nextMsg.createdAt?.toDate && msg.createdAt?.toDate && nextMsg.createdAt.toDate().toDateString() !== msg.createdAt.toDate().toDateString());

              return (
                <React.Fragment key={msg.id}>
                  {showDate && (
                    <div className="flex justify-center my-6">
                      <span className="bg-[var(--bg-secondary)] text-[var(--text-secondary)] border border-[var(--border-color)] text-[10px] px-3 py-1.5 rounded-xl shadow-sm font-bold tracking-widest">
                        {msg.createdAt?.toDate ? (msg.createdAt.toDate().toDateString() === new Date().toDateString() ? 'اليوم' : formatDistanceToNow(msg.createdAt.toDate(), { addSuffix: false, locale: ar })) : 'اليوم'}
                      </span>
                    </div>
                  )}
                  
                  <div className={cn(
                    "flex flex-col relative group transition-all duration-300",
                    isMe ? "items-end" : "items-start",
                    isConsecutiveWithPrev ? "mt-2" : "mt-4",
                    activeReactionMsg === msg.id ? "z-[100]" : "z-0"
                  )}>
                    {msg.type === 'call' ? (
                      <div className="flex justify-center w-full my-3">
                        <div className="bg-[var(--bg-secondary)] opacity-90 border border-[var(--border-color)] rounded-2xl px-4 py-3 flex items-center gap-3 shadow-xl max-w-[90%]">
                           <div className={`p-2.5 rounded-[14px] ${msg.callStatus === 'missed' ? 'bg-rose-500/20 text-rose-500' : 'bg-emerald-500/20 text-emerald-500'}`}>
                             {msg.callStatus === 'missed' ? <PhoneMissed className="w-4 h-4" /> : isMe ? <PhoneOutgoing className="w-4 h-4" /> : <PhoneIncoming className="w-4 h-4" />}
                           </div>
                           <div className="flex flex-col text-right">
                             <div className="flex items-center gap-2">
                               <span className="text-[var(--text-primary)] text-xs font-bold">{msg.callType === 'video' ? 'مكالمة فيديو' : 'مكالمة صوتية'}</span>
                               {msg.callStatus === 'missed' && <span className="text-rose-500 text-[9px] font-bold bg-rose-500/10 px-1.5 py-0.5 rounded">فائتة</span>}
                             </div>
                             <span className="text-[10px] text-[var(--text-secondary)] mt-0.5">{msg.createdAt?.toDate ? format(msg.createdAt.toDate(), 'h:mm a', { locale: ar }) : 'الآن'}</span>
                           </div>
                        </div>
                      </div>
                    ) : (
                      <div className={`flex items-end gap-2 max-w-[85%] sm:max-w-[70%] ${isMe ? 'flex-row-reverse' : 'flex-row'}`}>
                        <div className={cn("w-7 h-7 sm:w-8 sm:h-8 rounded-full overflow-hidden flex-shrink-0 mb-0.5 border border-[var(--border-color)]", isMe ? "ring-1 ring-[var(--color-brand-500)]/20" : "ring-1 ring-white/5")}>
                          <img src={isMe ? getAvatarUrl(currentUserDoc?.photoURL, user.displayName, 'Me', '00d4ff') : (chat?.isGroup ? getAvatarUrl(memberData[msg.senderId]?.photoURL, memberData[msg.senderId]?.name || 'User') : getAvatarUrl(otherUser?.photoURL, otherUser?.displayName))} alt="" className="w-full h-full object-cover" referrerPolicy="no-referrer" loading="lazy" />
                        </div>

                        <div className="relative flex flex-1 group/msg">
                          <div className={`absolute top-1/2 -translate-y-1/2 ${isMe ? 'right-full mr-4' : 'left-full ml-4'} opacity-0 group-active/msg:opacity-100 transition-opacity`}>
                             <div className="w-8 h-8 rounded-full glass bg-[var(--bg-secondary)] flex items-center justify-center text-[var(--color-brand-400)] border border-[var(--border-color)]"><Reply className="w-4 h-4" /></div>
                          </div>

                            <motion.div 
                              drag="x" dragConstraints={{ left: 0, right: 0 }} dragElastic={0.15}
                              onDragEnd={(_, info) => { if (Math.abs(info.offset.x) > 60) { setReplyingTo(msg); if (window.navigator.vibrate) window.navigator.vibrate(10); } }}
                              onContextMenu={(e) => { e.preventDefault(); setActiveReactionMsg(msg.id); }}
                              className={cn(
                                "relative shadow-sm cursor-pointer select-none transition-all duration-300 z-10",
                                (msg.reactions && Object.keys(msg.reactions).length > 0) ? "mb-5" : "",
                                (msg.stickerUrl && !msg.text && !msg.imageUrl && !msg.videoUrl && !msg.audioUrl && !msg.storyUrl && !msg.isRtdb) ? "bg-transparent shadow-none" :
                                cn("px-3 py-1.5 min-w-[60px]", 
                                  uiPrefs.bubbleStyle === 'ios' ? "rounded-2xl" : 
                                  uiPrefs.bubbleStyle === 'rounded' ? "rounded-3xl" : "rounded-xl",
                                  isNeumorphic 
                                    ? "neu-flat text-[var(--text-primary)]" 
                                    : (isMe ? "bg-[var(--color-brand-500)] text-[var(--bg-primary)] shadow-sm" : "bg-[var(--bg-secondary)] text-[var(--text-primary)] border border-[var(--border-color)] shadow-sm"),
                                  uiPrefs.bubbleStyle === '3d' ? (isMe ? "shadow-[inset_-1px_-1px_3px_rgba(0,0,0,0.2),inset_1px_1px_3px_rgba(255,255,255,0.3)]" : "shadow-[inset_-1px_-1px_3px_rgba(0,0,0,0.1),inset_1px_1px_3px_rgba(255,255,255,0.05)]") : "",
                                  isConsecutiveWithNext ? (isMe ? "rounded-br-sm" : "rounded-bl-sm") : "", 
                                  isConsecutiveWithPrev ? (isMe ? "rounded-tr-sm" : "rounded-tl-sm") : ""
                                )
                              )}
                            >

                            {msg.replyTo && (
                              <div className="mb-2 bg-black/20 rounded-xl overflow-hidden flex border-r-4 border-emerald-500">
                                <div className="flex-1 p-2 min-w-0 flex flex-col justify-center text-right">
                                  <p className="text-emerald-500 text-xs font-bold mb-1 truncate">{msg.replyTo.senderId === user.uid ? 'أنت' : (chat?.isGroup ? (memberData[msg.replyTo.senderId]?.displayName || 'عضو') : (otherUser?.displayName || 'الطرف الآخر'))}</p>
                                  <p className="text-white/70 text-sm truncate">{msg.replyTo.text || 'وسائط'}</p>
                                </div>
                              </div>
                            )}

                            {msg.isDeleted ? (
                              <span className="italic text-[var(--text-secondary)] text-xs flex items-center justify-end gap-1"><Trash2 className="w-3 h-3" /> تم حذف هذه الرسالة</span>
                            ) : msg.isStoryReply ? (
                              <div 
                                className="flex flex-col gap-2 cursor-pointer w-[280px] max-w-full"
                                onClick={() => navigate('/stories', { state: { initialUserId: isMe ? (msg.replyTo?.senderId || chat?.participants?.find((p: string) => p !== user.uid)) : user.uid } })}
                              >
                                <div className="h-48 rounded-xl overflow-hidden relative shadow-lg group bg-[var(--bg-secondary)] border border-[var(--border-color)]">
                                  {msg.storyIsRtdb ? (
                                    <RtdbMedia mediaId={msg.storyUrl} type={msg.storyType} className="w-full h-full object-cover opacity-80 group-hover:scale-105 transition-transform" />
                                  ) : msg.storyType === 'video' ? (
                                    <video src={msg.storyUrl} className="w-full h-full object-cover opacity-80 group-hover:scale-105 transition-transform" muted playsInline />
                                  ) : msg.storyType === 'audio' ? (
                                     <div className="w-full h-full flex items-center justify-center bg-[var(--bg-tertiary)] opacity-80"><Mic className="w-8 h-8 text-[var(--color-emerald-500)]" /></div>
                                  ) : msg.storyType === 'text' ? (
                                     <div className="w-full h-full flex items-center justify-center p-4 bg-gradient-to-br from-indigo-500 to-purple-600 opacity-80">
                                       <span className="text-[10px] text-white/50 text-center line-clamp-4 font-bold">{msg.storyCaption}</span>
                                     </div>
                                  ) : (
                                    <img src={msg.storyUrl} className="w-full h-full object-cover opacity-80 group-hover:scale-105 transition-transform" />
                                  )}
                                  <div className="absolute inset-0 bg-gradient-to-t from-[var(--bg-primary)] to-transparent" />
                                  <div className="absolute bottom-2 right-2 left-2 flex items-center justify-between">
                                     <div className="flex items-center gap-2">
                                       <div className="w-6 h-6 rounded-full overflow-hidden border border-white/20">
                                         <img src={isMe ? getAvatarUrl(otherUser?.photoURL, otherUser?.displayName) : getAvatarUrl(currentUserDoc?.photoURL, user.displayName || 'Me')} alt="" className="w-full h-full object-cover" />
                                       </div>
                                       <span className="text-[10px] text-white font-bold">{isMe ? 'حالة ' + (otherUser?.displayName || '') : 'حالتك'}</span>
                                     </div>
                                  </div>
                                </div>
                                <p className="text-sm leading-relaxed whitespace-pre-wrap break-words text-right mt-1 font-bold">{msg.text}</p>
                              </div>
                            ) : (
                              <>
                                {msg.isChunked && msg.mediaId ? (
                                  <ChunkedMedia mediaId={msg.mediaId} type={msg.type || (msg.audioUrl ? 'audio' : msg.videoUrl ? 'video' : 'image')} isVoiceRecord={msg.isVoiceRecord} fileName={msg.fileName} msg={msg} />
                                ) : (
                                  <>
                                    {msg.imageUrl && <div className={cn("rounded-lg overflow-hidden cursor-pointer shadow-sm border border-black/5 dark:border-white/5", msg.text ? "mb-2" : "mb-0")} onClick={() => setSelectedMedia({ url: msg.imageUrl, type: 'image' })}><img src={msg.imageUrl} alt="" className="max-w-full min-w-[150px] w-full h-auto object-cover" loading="lazy" /></div>}
                                    {msg.videoUrl && <div className={cn("rounded-lg overflow-hidden bg-black/20 shadow-sm border border-black/5 dark:border-white/5", msg.text ? "mb-2" : "mb-0")}><CustomVideoPlayer src={msg.videoUrl} /></div>}
                                    {msg.audioUrl && (
                                      <div className={cn("relative my-1", msg.text ? "mb-2" : "mb-0")}>
                                        {msg.isVoiceRecord || !msg.fileName ? (
                                          <CustomAudioPlayer 
                                            src={msg.audioUrl} 
                                            isMe={isMe} 
                                            avatarUrl={isMe ? getAvatarUrl(currentUserDoc?.photoURL, user.displayName, 'Me', '00d4ff') : (chat?.isGroup ? getAvatarUrl(memberData[msg.senderId]?.photoURL, memberData[msg.senderId]?.name || 'User') : getAvatarUrl(otherUser?.photoURL, otherUser?.displayName))}
                                            className="bg-transparent !p-0" 
                                          />
                                        ) : (
                                          <div className="flex flex-col gap-1 w-fit max-w-[220px]">
                                            <div className="flex flex-col flex-1 min-w-0 px-1">
                                              <span className="text-[12px] font-bold truncate max-w-[180px]">{msg.fileName || 'ملف صوتي'}</span>
                                              <span className="text-[9px] opacity-80">Audio File</span>
                                            </div>
                                            <CustomAudioPlayer src={msg.audioUrl} isMe={isMe} hideAvatar={true} className="!bg-transparent !border-0 !p-0 !shadow-none w-full min-w-[180px]" />
                                          </div>
                                        )}
                                      </div>
                                    )}
                                  </>
                                )}
                                {msg.text && <p className="text-sm leading-relaxed whitespace-pre-wrap break-words text-right">{msg.text}</p>}
                                {msg.stickerUrl && <div className="p-1 flex justify-center">{msg.stickerType === 'lottie' ? <LottieMessage url={msg.stickerUrl} /> : <img src={msg.stickerUrl} alt="" className="w-32 h-32 object-contain" />}</div>}
                              </>
                            )}

                            <div className={`flex items-center justify-end gap-1.5 mt-1 opacity-80 ${isMe && !isNeumorphic ? 'text-[var(--bg-primary)]' : 'text-[var(--text-secondary)]'}`}>
                              {msg.isEdited && <span className="text-[9px] font-medium opacity-70">معدلة</span>}
                              <span className="text-[10px] font-medium">{msg.createdAt?.toDate ? format(msg.createdAt.toDate(), 'h:mm a', { locale: ar }) : 'الآن'}</span>
                              {isMe && !msg.isDeleted && (
                                <span className="flex items-center">
                                  {msg.isPending ? (
                                    <Clock className="w-3 h-3 text-current opacity-60 mx-0.5" />
                                  ) : uiPrefs.tickStyle === 'ios' ? (
                                    msg.read ? <CheckCircle className={cn("w-3.5 h-3.5", isNeumorphic ? "text-[var(--color-brand-600)]" : "text-blue-500 fill-blue-500/20")} /> : <CheckCircle className="w-3.5 h-3.5 text-current opacity-40" />
                                  ) : uiPrefs.tickStyle === 'hearts' ? (
                                    <Heart className={cn("w-3.5 h-3.5", msg.read ? "fill-rose-500 text-rose-500" : "text-current opacity-40")} />
                                  ) : uiPrefs.tickStyle === 'stars' ? (
                                    <Star className={cn("w-3.5 h-3.5", msg.read ? "fill-amber-400 text-amber-400" : "text-current opacity-40")} />
                                  ) : uiPrefs.tickStyle === 'shields' ? (
                                    <ShieldCheck className={cn("w-3.5 h-3.5", msg.read ? "text-emerald-400" : "text-current opacity-40")} />
                                  ) : uiPrefs.tickStyle === 'traffic' ? (
                                    <div className="flex gap-0.5"><div className={cn("w-1.5 h-1.5 rounded-full", msg.read ? "bg-emerald-400" : "bg-current opacity-40")} /><div className={cn("w-1.5 h-1.5 rounded-full", msg.read ? "bg-emerald-400" : "bg-current opacity-40")} /></div>
                                  ) : uiPrefs.tickStyle === 'pacman' ? (
                                    <Gamepad2 className={cn("w-3.5 h-3.5", msg.read ? "text-amber-400" : "text-current opacity-40")} />
                                  ) : uiPrefs.tickStyle === 'alien' ? (
                                    <Ghost className={cn("w-3.5 h-3.5", msg.read ? "fill-indigo-400 text-indigo-400" : "text-current opacity-40")} />
                                  ) : (
                                    msg.read ? <CheckCheck className={cn("w-4 h-4", isNeumorphic ? "text-[var(--color-brand-600)]" : "text-sky-400 drop-shadow-md")} /> 
                                    : (!chat?.isGroup && otherUserPresence?.state === 'online') ? <CheckCheck className="w-4 h-4 text-current opacity-40" />
                                    : <Check className="w-3.5 h-3.5 text-current opacity-40" />
                                  )}
                                </span>
                              )}
                            </div>

                            {msg.reactions && Object.keys(msg.reactions).length > 0 && (
                              <div className={`absolute -bottom-4 ${isMe ? 'right-0' : 'left-0'} flex gap-0.5 z-20`}>
                                {Array.from(new Set(Object.values(msg.reactions))).map((emoji: any, i) => (
                                  <div key={i} className="bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-full px-1.5 py-0.5 flex items-center gap-1 shadow-lg scale-90"><span className="text-xs">{emoji}</span></div>
                                ))}
                              </div>
                            )}
                          </motion.div>
                          
                          <AnimatePresence>
                            {activeReactionMsg === msg.id && (
                              <React.Fragment>
                                {/* Fixed overlay outside of the transform */}
                                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[60] bg-black/40 backdrop-blur-sm" onClick={(e) => { e.stopPropagation(); setActiveReactionMsg(null); }} style={{ position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh' }} />
                                <motion.div initial={{ opacity: 0, scale: 0.9, y: 10 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.9, y: 10 }}
                                  className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-[24px] p-2 flex flex-col gap-1 shadow-2xl z-[110] w-[280px]"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <div className="flex items-center justify-between px-3 py-2 bg-[var(--bg-tertiary)] rounded-full mb-2">
                                    {['❤️', '👍', '😂', '😮', '😢', '🙏'].map(emoji => (
                                      <button key={emoji} onClick={(e) => { e.stopPropagation(); handleReact(msg.id, emoji); setActiveReactionMsg(null); }} className="hover:scale-125 transition-transform active:scale-90 p-1"><AnimatedEmoji emoji={emoji} className="w-7 h-7" /></button>
                                    ))}
                                  </div>
                                  <div className="grid grid-cols-1 gap-1">
                                    <button onClick={(e) => { e.stopPropagation(); setReplyingTo(msg); setActiveReactionMsg(null); }} className="flex items-center gap-3 text-xs text-[var(--text-primary)] hover:bg-[var(--bg-tertiary)] px-4 py-3 rounded-xl transition-all font-bold"><Reply className="w-4 h-4 text-[var(--color-brand-500)]" /> رد</button>
                                    {isMe && !msg.isDeleted && (
                                      <React.Fragment>
                                        {msg.text && <button onClick={(e) => { e.stopPropagation(); setEditingMessageId(msg.id); setNewMessage(msg.text); setActiveReactionMsg(null); }} className="flex items-center gap-3 text-xs text-[var(--text-primary)] hover:bg-[var(--bg-tertiary)] px-4 py-3 rounded-xl transition-all font-bold"><Edit2 className="w-4 h-4 text-indigo-400" /> تعديل</button>}
                                        <button onClick={(e) => { e.stopPropagation(); showConfirm('حذف للجميع', 'هل أنت متأكد من حذف هذه الرسالة؟ لن يستطيع الطرف الآخر رؤيتها.', () => handleDeleteMessage(msg.id), 'حذف', 'error'); setActiveReactionMsg(null); }} className="flex items-center gap-3 text-xs text-rose-500 hover:bg-rose-500/10 px-4 py-3 rounded-xl transition-all font-bold"><Trash2 className="w-4 h-4" /> حذف للجميع</button>
                                      </React.Fragment>
                                    )}
                                    <button onClick={(e) => { e.stopPropagation(); navigator.clipboard.writeText(msg.text || ''); toast.success('تم النسخ'); setActiveReactionMsg(null); }} className="flex items-center gap-3 text-xs text-[var(--text-primary)] hover:bg-[var(--bg-tertiary)] px-4 py-3 rounded-xl transition-all font-bold"><Copy className="w-4 h-4 text-emerald-500" /> نسخ النص</button>
                                  </div>
                                </motion.div>
                              </React.Fragment>
                            )}
                          </AnimatePresence>
                          
                        </div>
                      </div>
                    )}
                  </div>
                </React.Fragment>
              );
            })
          )}
          <div className="flex justify-center mb-6"><div className="bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-2xl px-4 py-2 flex items-center gap-2 shadow-lg"><ShieldCheck className="w-4 h-4 text-[var(--color-brand-500)]" /><span className="text-[10px] text-[var(--text-secondary)] font-medium">الرسائل مشفرة تماماً.</span></div></div>
        </div>
      </div>

      {/* Input Area */}
      <div className={cn("z-40 relative transition-colors pb-safe", 
        isNeumorphic ? "bg-transparent border-t-0 px-2 py-2" : 
        uiPrefs.inputStyle === 'ios' ? "bg-[var(--bg-secondary)] border-t border-[var(--border-color)]" : "bg-[var(--bg-secondary)] border-t border-[var(--border-color)] px-2 py-2"
      )}>
        <div className="flex flex-col gap-2 max-w-5xl mx-auto w-full">
          <AnimatePresence>
            {showAttachments && (
              <motion.div 
                ref={attachmentsRef}
                initial={{ opacity: 0, y: 20, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 20, scale: 0.95 }}
                className="absolute bottom-full right-4 mb-2 bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-[24px] p-2 flex flex-col gap-2 shadow-2xl z-50 min-w-[200px]"
              >
                <button onClick={() => { fileInputRef.current?.setAttribute('accept', 'image/*,video/*'); fileInputRef.current?.click(); setShowAttachments(false); }} className="flex items-center gap-3 w-full p-3 hover:bg-[var(--bg-tertiary)] rounded-xl transition-colors">
                  <div className="w-10 h-10 rounded-full bg-indigo-500/10 text-indigo-500 flex items-center justify-center"><ImageIcon className="w-5 h-5" /></div>
                  <span className="text-[var(--text-primary)] font-bold text-sm">صورة / فيديو</span>
                </button>
                <button onClick={() => { fileInputRef.current?.setAttribute('accept', 'audio/*'); fileInputRef.current?.click(); setShowAttachments(false); }} className="flex items-center gap-3 w-full p-3 hover:bg-[var(--bg-tertiary)] rounded-xl transition-colors">
                  <div className="w-10 h-10 rounded-full bg-emerald-500/10 text-emerald-500 flex items-center justify-center"><Mic className="w-5 h-5" /></div>
                  <span className="text-[var(--text-primary)] font-bold text-sm">مقطع صوتي</span>
                </button>
              </motion.div>
            )}
          </AnimatePresence>
          
          {isBlockedByMe || hasBlockedMe ? (
            <div className="p-4 text-center bg-rose-500/10 rounded-2xl"><p className="text-rose-500 text-sm font-bold">{isBlockedByMe ? 'لقد قمت بحظر هذا المستخدم.' : 'لا يمكنك المراسلة حالياً.'}</p></div>
          ) : (
            <>
              {(replyingTo || editingMessageId) && (
                <div className="bg-[var(--bg-secondary)] rounded-[22px] p-3 mx-1 border border-[var(--border-color)] shadow-lg flex items-center justify-between border-r-4 border-[var(--color-brand-500)] overflow-hidden">
                  <div className="flex flex-col text-right min-w-0 pr-2">
                    <p className="text-[var(--color-brand-500)] text-[11px] font-black">
                      {editingMessageId ? 'تعديل الرسالة' : (replyingTo?.senderId === user.uid ? 'الرد على نفسك' : `الرد على ${otherUser?.displayName || 'عضو'}`)}
                    </p>
                    <p className="text-[var(--text-primary)] text-xs truncate mt-0.5">
                      {editingMessageId ? 'اضغط إرسال لحفظ التعديل' : (replyingTo?.text || 'الوسائط')}
                    </p>
                  </div>
                  <button onClick={() => { setReplyingTo(null); setEditingMessageId(null); if(editingMessageId) setNewMessage(''); }} className="w-8 h-8 flex items-center justify-center rounded-full bg-[var(--bg-tertiary)] text-[var(--text-secondary)] hover:text-rose-400 transition-colors"><X className="w-4 h-4" /></button>
                </div>
              )}
              
              <div className={cn("flex items-end transition-shadow max-w-full", 
                uiPrefs.inputStyle === 'ios' ? "bg-[var(--bg-secondary)] p-2 shadow-sm rounded-none w-full" :
                uiPrefs.inputStyle === 'bubble' ? "bg-[var(--bg-secondary)] border border-[var(--border-color)] shadow-[0_8px_30px_rgba(0,0,0,0.12)] rounded-[32px] p-1.5 focus-within:ring-2 mb-2 w-full mx-auto" :
                isNeumorphic ? "neu-pressed rounded-[32px] p-1.5 focus-within:ring-2 focus-within:ring-[var(--border-color)] w-full" : "bg-[var(--bg-secondary)] border border-[var(--border-color)] shadow-[0_8px_30px_rgba(0,0,0,0.12)] rounded-[32px] p-1.5 focus-within:ring-2 focus-within:ring-brand-500/30 w-full",
                uiPrefs.inputStyle === 'ios' ? 'focus-within:bg-[var(--bg-tertiary)]' : ''
              )}>
                <div className="flex items-center self-end mb-1 mr-1 gap-0.5">
                  <button id="emoji-toggle-btn" onClick={() => setShowEmojiPicker(!showEmojiPicker)} className={cn("p-2.5 flex-shrink-0 rounded-full hover:bg-[var(--bg-tertiary)] transition-colors", showEmojiPicker ? "text-[var(--color-brand-500)] bg-[var(--color-brand-500)]" : "text-[var(--text-secondary)]")}><Smile className="w-5 h-5" /></button>
                  <button id="attachments-toggle-btn" onClick={() => setShowAttachments(!showAttachments)} className={cn("p-2.5 flex-shrink-0 rounded-full hover:bg-[var(--bg-tertiary)] transition-colors", showAttachments ? "bg-[var(--color-brand-500)] text-[var(--bg-primary)]" : "text-[var(--text-secondary)]")}><Plus className={cn("w-5 h-5 transition-transform", showAttachments && "rotate-45")} /></button>
                </div>
                
                <textarea 
                  value={newMessage} 
                  onChange={handleMessageChange} 
                  placeholder={editingMessageId ? "تعديل..." : "اكتب رسالتك..."} 
                  className={cn("flex-1 bg-transparent text-[var(--text-primary)] py-3.5 px-3 resize-none focus:outline-none text-[15px] min-h-[46px] max-h-[120px] placeholder-[var(--text-secondary)] font-medium leading-relaxed", uiPrefs.inputStyle === 'ios' ? "bg-[var(--bg-primary)] border border-[var(--border-color)] rounded-[20px] my-1 mx-1 px-4" : "")} 
                  rows={1} 
                  onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(e as any); } }} 
                />
                
                <div className="self-end mb-0.5 ml-0.5">
                  <button onClick={newMessage.trim() ? handleSend : (isRecording ? stopRecording : startRecording)} className={cn("w-11 h-11 flex-shrink-0 rounded-full flex items-center justify-center transition-transform active:scale-95 border border-[var(--border-color)]", isRecording ? "bg-rose-500 text-white animate-pulse shadow-md" : (isNeumorphic ? "neu-button text-[var(--color-brand-500)]" : "bg-[var(--color-brand-500)] text-[var(--bg-primary)] hover:opacity-90 shadow-md"))}>
                    {newMessage.trim() ? <Send className={cn("w-5 h-5 rtl:rotate-180", isNeumorphic ? "text-[var(--color-brand-500)]" : "text-[var(--bg-primary)]")} /> : <Mic className={cn("w-5 h-5", isNeumorphic ? "text-[var(--color-brand-500)]" : "text-[var(--bg-primary)]", isRecording && "scale-110 !text-white")} />}
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      <AnimatePresence>
        {showEmojiPicker && (
          <div ref={emojiPickerRef} className="z-50"><EmojiPicker onEmojiClick={(emoji) => setNewMessage(p => p + emoji.emoji)} onStickerClick={(url, type) => { sendMessage('', null, null, null, url, type); setShowEmojiPicker(false); }} onClose={() => setShowEmojiPicker(false)} /></div>
        )}
      </AnimatePresence>

      {/* Media Overlay */}
      <AnimatePresence>
        {selectedMedia && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[100] bg-black/95 flex items-center justify-center p-4" onClick={() => setSelectedMedia(null)}>
            <button className="absolute top-6 right-6 p-3 bg-white/10 rounded-full text-white"><X className="w-6 h-6" /></button>
            {selectedMedia.type === 'image' ? <img src={selectedMedia.url} className="max-w-full max-h-[90vh] object-contain rounded-2xl" /> : <CustomVideoPlayer src={selectedMedia.url} className="w-full h-full max-h-[80vh]" autoPlay />}
          </motion.div>
        )}
      </AnimatePresence>

      <input type="file" className="hidden" ref={fileInputRef} onChange={handleFileUpload} />
    </div>
  );
}
