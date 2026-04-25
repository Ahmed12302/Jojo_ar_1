import React, { useState, useEffect, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { User } from 'firebase/auth';
import { collection, query, onSnapshot, addDoc, serverTimestamp, getDocs, where, doc, updateDoc, arrayUnion, deleteDoc, getDoc, collectionGroup, Timestamp, increment } from 'firebase/firestore';
import { ref as rtdbRef, get, remove } from 'firebase/database';
import { db, auth, rtdb } from '../firebase';
import { Plus, X, Clock, CircleDashed, Send, Heart, ChevronRight, ChevronLeft, Video, Image as ImageIcon, Trash2, CheckCircle2, Mic, Type, Palette, Music, Eye, ArrowRight } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { ar } from 'date-fns/locale';
import { useNavigate, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import { useDropzone } from 'react-dropzone';
import { useUpload } from '../UploadContext';
import { useModal } from '../ModalContext';
import { useTheme } from '../ThemeContext';
import { trimAudioToBuffer } from '../utils/audioTrimmer';
import { getAvatarUrl } from '../utils/imageUtils';
import CustomVideoPlayer from '../components/CustomVideoPlayer';
import CustomAudioPlayer from '../components/CustomAudioPlayer';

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

interface StoriesProps {
  user: User;
}

interface Story {
  id: string;
  userId: string;
  mediaUrl: string;
  mediaId?: string;
  isChunked?: boolean;
  mediaType: 'image' | 'video' | 'audio' | 'text';
  thumbnailUrl?: string;
  textBg?: string;
  textFont?: string;
  textContent?: string;
  isRtdb?: boolean;
  caption?: string;
  createdAt: any;
  expiresAt: any;
  viewerIds: string[];
  viewedBy?: string[];
  likes?: number;
  reactions?: Record<string, string>;
  userProfile?: any;
}

function RtdbStoryMedia({ mediaId, type, className, autoPlay, onEnded, onLoadedMetadata }: { mediaId: string, type: 'image' | 'video' | 'audio' | 'text', className?: string, autoPlay?: boolean, onEnded?: () => void, onLoadedMetadata?: (e: any) => void }) {
  const [data, setData] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (type === 'text') return; // RTDB does not store text mode
    const mediaRef = rtdbRef(rtdb, `media/${mediaId}`);
    get(mediaRef).then((snapshot) => {
      if (snapshot.exists()) {
        setData(snapshot.val().data);
      }
      setLoading(false);
    }).catch(err => {
      console.error('Error fetching RTDB media:', err);
      setLoading(false);
    });
  }, [mediaId]);

  if (loading) return <div className={`bg-white/5 animate-pulse ${className}`} />;
  if (!data) return <div className={`bg-slate-900 flex items-center justify-center text-rose-500 text-xs ${className}`}>فشل التحميل</div>;

  if (type === 'image') {
    return <img src={data} alt="" className={className} />;
  }
  if (type === 'audio') {
    return (
      <div className={`flex flex-col items-center justify-center bg-gradient-to-br from-emerald-500/20 to-teal-500/20 ${className}`}>
        <Mic className="w-16 h-16 text-emerald-500 mb-4 animate-pulse" />
        <audio src={data} autoPlay={autoPlay} onEnded={onEnded} onLoadedMetadata={onLoadedMetadata} />
        <p className="text-white font-black text-sm uppercase tracking-widest">حالة صوتية</p>
      </div>
    );
  }
  return <video src={data} className={className} autoPlay={autoPlay} playsInline onEnded={onEnded} onLoadedMetadata={onLoadedMetadata} />;
}

function ChunkedStoryMedia({ mediaId, type, className, autoPlay, onEnded, onLoadedMetadata }: { mediaId: string, type: 'image' | 'video' | 'audio' | 'text', className?: string, autoPlay?: boolean, onEnded?: () => void, onLoadedMetadata?: (e: any) => void }) {
  const [data, setData] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (type === 'text') return; // RTDB does not store text mode
    const fetchChunks = async () => {
      try {
        const chunksRef = collection(db, `mediaChunks/${mediaId}/chunks`);
        const snapshot = await getDocs(chunksRef);
        const chunks = snapshot.docs.map(doc => ({ index: doc.data().index, data: doc.data().data }));
        chunks.sort((a, b) => a.index - b.index);
        const fullData = chunks.map(c => c.data).join('');
        setData(fullData);
      } catch (err) {
        console.error('Error fetching chunked media:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchChunks();
  }, [mediaId]);

  if (loading) return <div className={`bg-white/5 animate-pulse ${className}`} />;
  if (!data) return <div className={`bg-slate-900 flex items-center justify-center text-rose-500 text-xs ${className}`}>فشل التحميل</div>;

  if (type === 'image') {
    return <img src={data} alt="" className={className} />;
  }
  if (type === 'audio') {
    return (
      <div className={`flex flex-col items-center justify-center bg-gradient-to-br from-emerald-500/20 to-teal-500/20 ${className}`}>
        <Mic className="w-16 h-16 text-emerald-500 mb-4 animate-pulse" />
        <audio src={data} autoPlay={autoPlay} onEnded={onEnded} onLoadedMetadata={onLoadedMetadata} />
        <p className="text-white font-black text-sm uppercase tracking-widest">حالة صوتية</p>
      </div>
    );
  }
  return <video src={data} className={className} autoPlay={autoPlay} playsInline onEnded={onEnded} onLoadedMetadata={onLoadedMetadata} />;
}

interface UserStoryGroup {
  userId: string;
  userProfile: any;
  stories: Story[];
  hasUnviewed: boolean;
  latestUpdate: number;
}

export default function Stories({ user }: StoriesProps) {
  const location = useLocation();
  const [stories, setStories] = useState<Story[]>(location.state?.initialStories || []);
  const [currentUserDoc, setCurrentUserDoc] = useState<any>(null);
  const { uploadStory, activeUploads } = useUpload();
  const { showAlert, showConfirm } = useModal();
  const { theme, uiPrefs } = useTheme();
  const isNeumorphic = theme?.startsWith('neumorphic');
  const navigate = useNavigate();

  const hasHandledNavigation = useRef(false);

  useEffect(() => {
    const unsub = onSnapshot(doc(db, 'users', user.uid), (doc) => {
      if (doc.exists()) {
        setCurrentUserDoc(doc.data());
      }
    });
    return () => unsub();
  }, [user.uid]);

  useEffect(() => {
    if (hasHandledNavigation.current || !location.state) return;

    if (location.state.openCreate) {
      setShowStoryTypeModal(true);
      hasHandledNavigation.current = true;
      navigate(location.pathname, { replace: true, state: { ...location.state, openCreate: false } });
    }

    if (location.state.incomingFile && location.state.mediaType) {
      setSelectedFile(location.state.incomingFile);
      setFilePreview(URL.createObjectURL(location.state.incomingFile));
      setShowCreateModal(true);
      hasHandledNavigation.current = true;
      navigate(location.pathname, { replace: true, state: { ...location.state, incomingFile: null } });
    }

    if (location.state.openText) {
      setShowTextStoryModal(true);
      hasHandledNavigation.current = true;
      navigate(location.pathname, { replace: true, state: { ...location.state, openText: false } });
    }
  }, [location.state, location.pathname, navigate]);
  
  const currentUserUploads = activeUploads.filter(u => u.type === 'story' && u.userId === user.uid);

  // Create Story State
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showStoryTypeModal, setShowStoryTypeModal] = useState(false);
  const [showTextStoryModal, setShowTextStoryModal] = useState(false);
  const [textStoryContent, setTextStoryContent] = useState('');
  const [textStoryBg, setTextStoryBg] = useState('from-indigo-500 to-purple-600');
  const [textStoryFont, setTextStoryFont] = useState('font-sans');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [filePreview, setFilePreview] = useState<string | null>(null);
  const [caption, setCaption] = useState('');
  const [audioDuration, setAudioDuration] = useState<number>(0);
  const [audioTrimStart, setAudioTrimStart] = useState<number>(0);
  const [audioTrimEnd, setAudioTrimEnd] = useState<number>(0);
  const [isProcessingAudio, setIsProcessingAudio] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  // Viewer State
  const [activeGroupIndex, setActiveGroupIndex] = useState<number | null>(null);
  const [activeStoryIndex, setActiveStoryIndex] = useState(0);
  const [replyText, setReplyText] = useState('');
  const [showViewers, setShowViewers] = useState(false);
  const [viewersData, setViewersData] = useState<any[]>([]);
  const [currentStoryDuration, setCurrentStoryDuration] = useState(15);
  const [reactionEffect, setReactionEffect] = useState<string | null>(null);
  const [showReplySheet, setShowReplySheet] = useState(false);
  const [interactionToast, setInteractionToast] = useState<{show: boolean, message: string, emoji: string}>({show: false, message: '', emoji: ''});
  
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (showReplySheet && videoRef.current) {
      videoRef.current.pause();
    } else if (!showReplySheet && videoRef.current) {
      videoRef.current.play().catch(e => console.warn(e));
    }
  }, [showReplySheet, activeStoryIndex]);

  const triggerReactionEffect = (emoji: string) => {
    setReactionEffect(emoji);
    setTimeout(() => setReactionEffect(null), 1500);
  };

  const [privacy, setPrivacy] = useState<'all' | 'selected'>('all');
  const [selectedFriendIds, setSelectedFriendIds] = useState<string[]>([]);
  const [friendsList, setFriendsList] = useState<any[]>([]);
  
  // Deletion Confirmation State
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [storyToDelete, setStoryToDelete] = useState<string | null>(null);

  const groupedStories = useMemo(() => {
    const groups: Record<string, UserStoryGroup> = {};
    stories.forEach(story => {
      if (!groups[story.userId]) {
        groups[story.userId] = {
          userId: story.userId,
          userProfile: story.userProfile,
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
    
    Object.values(groups).forEach(g => {
      g.stories.sort((a, b) => {
        const timeA = a.createdAt?.toMillis ? a.createdAt.toMillis() : (a.createdAt instanceof Date ? a.createdAt.getTime() : Date.now());
        const timeB = b.createdAt?.toMillis ? b.createdAt.toMillis() : (b.createdAt instanceof Date ? b.createdAt.getTime() : Date.now());
        return timeA - timeB;
      });
    });

    return Object.values(groups).sort((a, b) => {
      if (a.hasUnviewed !== b.hasUnviewed) return a.hasUnviewed ? -1 : 1;
      return b.latestUpdate - a.latestUpdate;
    });
  }, [stories, user.uid]);

  const hasOpenedInitialUserId = useRef(false);
  const isClosing = useRef(false);

  useEffect(() => {
    if (!hasOpenedInitialUserId.current && location.state?.initialUserId && groupedStories.length > 0 && activeGroupIndex === null) {
      hasOpenedInitialUserId.current = true;
      const idx = groupedStories.findIndex(g => g.userId === location.state.initialUserId);
      if (idx !== -1) {
        setActiveGroupIndex(idx);
        const group = groupedStories[idx];
        const firstUnviewed = group.stories.findIndex(s => !s.viewedBy?.includes(user.uid));
        setActiveStoryIndex(firstUnviewed !== -1 ? firstUnviewed : 0);
        
        // Update router state properly
        const newState = { ...location.state };
        delete newState.initialUserId;
        navigate(location.pathname, { replace: true, state: newState });
      }
    }
  }, [location.state, groupedStories, user.uid, activeGroupIndex, navigate]);
  useEffect(() => {
    if (showViewers && activeGroupIndex !== null) {
      const currentStory = groupedStories[activeGroupIndex].stories[activeStoryIndex];
      const fetchViewers = async () => {
        const viewerDetails = [];
        const viewedBy = currentStory.viewedBy || [];
        for (const vid of viewedBy) {
          try {
            const uDoc = await getDoc(doc(db, 'users', vid));
            if (uDoc.exists()) {
              viewerDetails.push({ id: vid, ...uDoc.data() });
            }
          } catch (e) { console.error(e); }
        }
        setViewersData(viewerDetails);
      };
      fetchViewers();
    }
  }, [showViewers, activeGroupIndex, activeStoryIndex]);

  const REACTIONS = ['❤️', '😂', '😮', '😢', '🙏', '🔥', '👏', '💯'];

  const sendReaction = async (emoji: string) => {
    await sendInteraction('reaction', emoji);
  };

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
    // Use collectionGroup to find all stories across all users
    // This satisfies "each account has its own story part"
    const q = query(
      collection(db, 'stories'),
      where('viewerIds', 'array-contains', user.uid)
    );

    const unsubscribe = onSnapshot(q, async (snapshot) => {
      const now = new Date();
      
      const promises = snapshot.docs.map(async (docSnap) => {
        const data = docSnap.data();
        const expiresAtData = data.expiresAt;
        if (!expiresAtData) return null;

        const expiresAt = expiresAtData.toDate ? expiresAtData.toDate() : 
                         (expiresAtData instanceof Date ? expiresAtData : 
                         (typeof expiresAtData === 'string' || typeof expiresAtData === 'number' ? new Date(expiresAtData) : null));
        
        if (!expiresAt || isNaN(expiresAt.getTime())) return null;
        
        if (expiresAt > now) {
          try {
            const userDoc = await getDocs(query(collection(db, 'users'), where('uid', '==', data.userId)));
            const storyUser = userDoc.docs[0]?.data();
            
            return {
              id: docSnap.id,
              ...data,
              userProfile: storyUser
            } as Story;
          } catch (error) {
            console.error('Error fetching user for story:', error);
            return null;
          }
        }
        return null;
      });

      const resolvedStories = await Promise.all(promises);
      const validStories = resolvedStories.filter((s): s is Story => s !== null);
      
      // Fetch any missing profiles in bulk or cached
      const missingUserIds = [...new Set(validStories.filter(s => !s.userProfile).map(s => s.userId))];
      if (missingUserIds.length > 0) {
        const storiesWithProfiles = await Promise.all(validStories.map(async (story) => {
          if (story.userProfile) return story;
          const uDoc = await getDoc(doc(db, 'users', story.userId));
          return { ...story, userProfile: uDoc.data() };
        }));
        setStories(storiesWithProfiles);
      } else {
        setStories(validStories);
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'stories');
    });

    return () => unsubscribe();
  }, [user.uid]);

  const triggerFilePicker = (type: 'image' | 'video' | 'audio') => {
    if (fileInputRef.current) {
      fileInputRef.current.accept = type === 'image' ? 'image/*' : type === 'video' ? 'video/*' : 'audio/*';
      fileInputRef.current.click();
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSelectedFile(file);
    setFilePreview(URL.createObjectURL(file));
    setShowStoryTypeModal(false);
    setShowCreateModal(true);
  };

  // Handle auto-advance and view tracking
  useEffect(() => {
    if (activeGroupIndex === null) return;
    
    const currentGroup = groupedStories[activeGroupIndex];
    if (!currentGroup) {
      closeViewer();
      return;
    }

    const currentStory = currentGroup.stories[activeStoryIndex];
    if (currentStory && !currentStory.viewedBy?.includes(user.uid) && currentStory.userId !== user.uid) {
      const storyRef = doc(db, 'stories', currentStory.id);
      updateDoc(storyRef, {
        viewedBy: arrayUnion(user.uid)
      }).catch(error => {
        const oldRef = doc(db, 'users', currentStory.userId, 'stories', currentStory.id);
        updateDoc(oldRef, {
          viewedBy: arrayUnion(user.uid)
        }).catch(e => console.warn('Old story update failed', e));
      });
    }

    // For chunked video, we might not have videoRef immediately, so we default to 15s
    let duration = 5;
    if (currentStory?.mediaType === 'video') {
      duration = videoRef.current?.duration || 15;
    } else if (currentStory?.mediaType === 'audio') {
      duration = 15; // Standard audio story duration fallback
    }
    
    setCurrentStoryDuration(Math.max(duration, 3));
  }, [activeGroupIndex, activeStoryIndex, groupedStories, user.uid]);

  const isAdvancingRef = useRef(false);

  const handleNextStory = () => {
    if (activeGroupIndex === null || isAdvancingRef.current) return;
    
    isAdvancingRef.current = true;
    setTimeout(() => { isAdvancingRef.current = false; }, 300); // Debounce duration

    const currentGroup = groupedStories[activeGroupIndex];
    
    if (activeStoryIndex < currentGroup.stories.length - 1) {
      setActiveStoryIndex(prev => prev + 1);
    } else if (activeGroupIndex < groupedStories.length - 1) {
      setActiveGroupIndex(prev => prev! + 1);
      setActiveStoryIndex(0);
    } else {
      closeViewer();
    }
  };

  const handlePrevStory = () => {
    if (activeGroupIndex === null) return;
    
    if (activeStoryIndex > 0) {
      setActiveStoryIndex(prev => prev - 1);
    } else if (activeGroupIndex > 0) {
      setActiveGroupIndex(prev => prev! - 1);
      const prevGroup = groupedStories[activeGroupIndex - 1];
      setActiveStoryIndex(prevGroup.stories.length - 1);
    }
  };

  useEffect(() => {
    // Sync state with URL to hide bottom navigation correctly
    const isAnyModalOpen = activeGroupIndex !== null || showStoryTypeModal || showCreateModal || showTextStoryModal;
    if (isAnyModalOpen) {
      if (!location.search.includes('view=1')) {
        navigate(`${location.pathname}?view=1`, { replace: true, state: location.state });
      }
    } else {
      if (location.search.includes('view=1')) {
        navigate(location.pathname, { replace: true, state: location.state });
      }
    }
  }, [activeGroupIndex, showStoryTypeModal, showCreateModal, showTextStoryModal, location.search, location.pathname, navigate]);

  const closeViewer = () => {
    isClosing.current = true;
    setActiveGroupIndex(null);
    setActiveStoryIndex(0);
    setReplyText('');
    if (location.state?.returnTo) {
      setTimeout(() => {
        navigate(location.state.returnTo, { replace: true });
      }, 300);
    }
  };

  const openViewer = (groupIndex: number) => {
    const group = groupedStories[groupIndex];
    if (!group) return;
    const firstUnviewed = group.stories.findIndex(s => !s.viewedBy?.includes(user.uid));
    setActiveStoryIndex(firstUnviewed !== -1 ? firstUnviewed : 0);
    setActiveGroupIndex(groupIndex);
  };

  const onDrop = (acceptedFiles: File[]) => {
    const file = acceptedFiles[0];
    if (!file) return;

    // Firestore limit is 1MB.
    const MAX_SIZE = 30 * 1024 * 1024; // Allow up to 30MB for initial selection, we will compress it

    if (file.size > MAX_SIZE) {
      showAlert('حجم الملف كبير', 'حجم الملف كبير جداً. الحد الأقصى للاختيار هو 30 ميجابايت.', 'warning');
      return;
    }

    // Check duration for video/audio
    if (file.type.startsWith('video') || file.type.startsWith('audio')) {
      const isAudio = file.type.startsWith('audio');
      const element = document.createElement(isAudio ? 'audio' : 'video');
      element.src = URL.createObjectURL(file);
      element.onloadedmetadata = () => {
        URL.revokeObjectURL(element.src);
        setAudioDuration(element.duration);
        if (isAudio && element.duration > 60) {
          setAudioTrimStart(0);
          setAudioTrimEnd(60);
        } else if (!isAudio && element.duration > 120) { // 2 minutes
          showAlert('مدة طويلة', 'لا يمكن رفع حالات أطول من دقيقتين.', 'warning');
          setSelectedFile(null);
          setFilePreview(null);
          return;
        }
      };
    } else {
      setAudioDuration(0);
    }

    setSelectedFile(file);
    const reader = new FileReader();
    reader.onload = () => {
      setFilePreview(reader.result as string);
    };
    reader.readAsDataURL(file);
  };

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'image/*': [] as string[],
      'video/*': [] as string[],
      'audio/*': [] as string[]
    },
    multiple: false
  } as any);

  const compressImage = (base64Str: string): Promise<string> => {
    return new Promise((resolve) => {
      const img = new Image();
      img.src = base64Str;
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let width = img.width;
        let height = img.height;

        // Max dimensions for stories - increased for Storage
        const MAX_WIDTH = 1280;
        const MAX_HEIGHT = 2275;

        if (width > height) {
          if (width > MAX_WIDTH) {
            height *= MAX_WIDTH / width;
            width = MAX_WIDTH;
          }
        } else {
          if (height > MAX_HEIGHT) {
            width *= MAX_HEIGHT / height;
            height = MAX_HEIGHT;
          }
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(img, 0, 0, width, height);
        
        // Higher quality since we are using Storage (bypassing 1MB limit)
        const result = canvas.toDataURL('image/jpeg', 0.9);
        resolve(result);
      };
    });
  };

  const compressVideo = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const video = document.createElement('video');
      const videoUrl = URL.createObjectURL(file);
      
      // Basic setup
      video.muted = true;
      video.playsInline = true;
      video.preload = 'auto';
      
      // Add to DOM temporarily to ensure some browsers process it
      video.style.position = 'fixed';
      video.style.top = '-10000px';
      video.style.left = '-10000px';
      video.style.visibility = 'hidden';
      document.body.appendChild(video);

      const cleanup = () => {
        if (video.parentNode) {
          document.body.removeChild(video);
        }
        URL.revokeObjectURL(videoUrl);
      };

      video.onloadedmetadata = () => {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        
        // Higher resolution since we are using Storage
        const duration = video.duration || 15;
        const targetWidth = 480; // Better quality
        const targetHeight = Math.round((video.videoHeight / video.videoWidth) * targetWidth);
        
        canvas.width = targetWidth;
        canvas.height = targetHeight;

        const stream = canvas.captureStream(30); // 30 FPS
        
        try {
          const videoStream = (video as any).captureStream ? (video as any).captureStream() : (video as any).mozCaptureStream ? (video as any).mozCaptureStream() : null;
          if (videoStream) {
            const audioTracks = videoStream.getAudioTracks();
            if (audioTracks.length > 0) {
              stream.addTrack(audioTracks[0]);
            }
          }
        } catch (e) {
          console.warn('Could not capture audio track:', e);
        }
        
        // Higher bitrate for Storage (bypassing 1MB limit)
        const bitrate = 2500000; // 2.5 Mbps for good quality

        // Check for supported mime types for recording
        const supportedMimeTypes = [
          'video/webm;codecs=vp9,opus',
          'video/webm;codecs=vp8,opus',
          'video/webm',
          'video/mp4;codecs=avc1',
          'video/mp4',
          'video/ogg'
        ];
        
        let mimeType = '';
        for (const type of supportedMimeTypes) {
          if (MediaRecorder.isTypeSupported(type)) {
            mimeType = type;
            break;
          }
        }

        if (!mimeType) {
          cleanup();
          reject(new Error('المتصفح لا يدعم تسجيل الفيديو'));
          return;
        }

        const mediaRecorder = new MediaRecorder(stream, {
          mimeType,
          videoBitsPerSecond: bitrate
        });

        const chunks: Blob[] = [];
        mediaRecorder.ondataavailable = (e) => chunks.push(e.data);

        video.play().catch(err => {
          console.error('Video play error:', err);
          cleanup();
          reject(new Error('فشل تشغيل الفيديو للضغط'));
        });
        mediaRecorder.start();

        const drawFrame = () => {
          if (video.paused || video.ended || mediaRecorder.state === 'inactive') {
            if (mediaRecorder.state === 'recording') mediaRecorder.stop();
            return;
          }
          ctx?.drawImage(video, 0, 0, targetWidth, targetHeight);
          requestAnimationFrame(drawFrame);
        };

        drawFrame();
        
        mediaRecorder.onstop = () => {
          const blob = new Blob(chunks, { type: mimeType });
          const reader = new FileReader();
          reader.onloadend = () => {
            cleanup();
            resolve(reader.result as string);
          };
          reader.onerror = () => {
            cleanup();
            reject(new Error('فشل قراءة ملف الفيديو المضغوط'));
          };
          reader.readAsDataURL(blob);
        };
      };

      video.onerror = (e) => {
        console.error('Video Error Event:', e);
        console.error('Video Element Error:', video.error);
        cleanup();
        let errorMsg = 'خطأ في تحميل الفيديو';
        if (video.error) {
          switch (video.error.code) {
            case 1: errorMsg += ' (تم إيقاف التحميل)'; break;
            case 2: errorMsg += ' (خطأ في الشبكة)'; break;
            case 3: errorMsg += ' (خطأ في فك التشفير/تنسيق غير مدعوم)'; break;
            case 4: errorMsg += ' (الفيديو غير مدعوم في هذا المتصفح)'; break;
            default: errorMsg += ` (${video.error.message})`;
          }
        }
        reject(new Error(errorMsg));
      };

      // Set source after listeners
      video.src = videoUrl;
    });
  };

  const handleUploadStory = async () => {
    if (!selectedFile || !filePreview) return;

    const privacyValue = privacy === 'all' ? 'all' : 'friends';
    const viewerIds = privacy === 'all' 
      ? [user.uid, ...friendsList.map(f => f.id)]
      : [user.uid, ...selectedFriendIds];

    // Video Segmenting Logic
    if (selectedFile.type.startsWith('video')) {
      const video = document.createElement('video');
      video.src = URL.createObjectURL(selectedFile);
      
      video.onloadedmetadata = async () => {
        const duration = video.duration;
        if (duration > 65) { // Split if more than ~1 min
          showAlert('جاري التقسيم', 'الفيديو طويل، سيتم تقسيمه ونشره كأجزاء متتالية...', 'success');
        }
        uploadStory(user.uid, selectedFile, privacyValue, viewerIds);
      };
    } else if (selectedFile.type.startsWith('audio')) {
      if (audioTrimEnd > 0 && Math.floor(audioTrimEnd - audioTrimStart) < Math.floor(audioDuration)) {
        setIsProcessingAudio(true);
        try {
          const trimmedFile = await trimAudioToBuffer(selectedFile, audioTrimStart, audioTrimEnd);
          uploadStory(user.uid, trimmedFile, privacyValue, viewerIds);
        } catch (err) {
          console.error("Error trimming audio:", err);
          showAlert("خطأ في القص", "حدث خطأ أثناء قص المقطع، سيتم رفع المقطع كاملاً.", "warning");
          uploadStory(user.uid, selectedFile, privacyValue, viewerIds);
        }
        setIsProcessingAudio(false);
      } else {
        uploadStory(user.uid, selectedFile, privacyValue, viewerIds);
      }
    } else {
      uploadStory(user.uid, selectedFile, privacyValue, viewerIds);
    }
    
    setShowCreateModal(false);
    setSelectedFile(null);
    setFilePreview(null);
    setCaption('');
    setAudioDuration(0);
    setAudioTrimStart(0);
    setAudioTrimEnd(0);
  };

  const handleDeleteStory = (storyId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setStoryToDelete(storyId);
    setShowDeleteConfirm(true);
  };

  const confirmDelete = async () => {
    if (!storyToDelete) return;

    try {
      const storyRef = doc(db, 'stories', storyToDelete);
      const storySnap = await getDoc(storyRef);
      
      if (storySnap.exists()) {
        const storyData = storySnap.data();
        if (storyData.isRtdb && storyData.mediaUrl) {
          try {
            const mediaRef = rtdbRef(rtdb, `media/${storyData.mediaUrl}`);
            await remove(mediaRef);
          } catch (e) {
            console.warn('Could not delete from RTDB:', e);
          }
        }
        await deleteDoc(storyRef);
      } else {
        // Fallback for old subcollection stories
        const oldRef = doc(db, 'users', user.uid, 'stories', storyToDelete);
        const oldSnap = await getDoc(oldRef);
        if (oldSnap.exists()) {
          const oldData = oldSnap.data();
          if (oldData.isRtdb && oldData.mediaUrl) {
            try {
              const mediaRef = rtdbRef(rtdb, `media/${oldData.mediaUrl}`);
              await remove(mediaRef);
            } catch (e) {
              console.warn('Could not delete from RTDB:', e);
            }
          }
          await deleteDoc(oldRef);
        }
      }
      setShowDeleteConfirm(false);
      setStoryToDelete(null);
      // If we are in the viewer, we might need to close it or move to next
      if (activeGroupIndex !== null) {
        const currentGroup = groupedStories[activeGroupIndex];
        if (currentGroup.stories.length === 1) {
          closeViewer();
        } else {
          handleNextStory();
        }
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `stories/${storyToDelete}`);
    }
  };

  const sendInteraction = async (type: 'reply' | 'like' | 'reaction', text?: string) => {
    if (activeGroupIndex === null) return;
    const currentGroup = groupedStories[activeGroupIndex];
    const currentStory = currentGroup.stories[activeStoryIndex];
    
    if (currentStory.userId === user.uid) return;

    if (type === 'like' || type === 'reaction') {
      if (currentStory.reactions && currentStory.reactions[user.uid]) {
        const emoji = text || '❤️';
        triggerReactionEffect(emoji);
        setInteractionToast({ show: true, message: `تفاعلت مسبقاً!`, emoji });
        setTimeout(() => setInteractionToast({ show: false, message: '', emoji: '' }), 2000);
        return;
      }
    }

    try {
      const q = query(collection(db, 'chats'), where('participants', 'array-contains', user.uid));
      let snap;
      try {
        snap = await getDocs(q);
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, 'chats');
        return;
      }

      let foundChatId = null;
      snap.forEach(d => {
        if (d.data().participants.includes(currentStory.userId)) {
          foundChatId = d.id;
        }
      });

      let chatId = foundChatId;
      if (!chatId) {
        try {
          const chatRef = await addDoc(collection(db, 'chats'), {
            participants: [user.uid, currentStory.userId],
            type: 'direct',
            lastMessage: '',
            lastMessageAt: serverTimestamp()
          });
          chatId = chatRef.id;
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, 'chats');
          return;
        }
      }

      let messageText = '';
      if (type === 'like') messageText = '❤️ تفاعل مع حالتك';
      else if (type === 'reaction') messageText = `${text} تفاعل مع حالتك`;
      else messageText = `رد على حالتك: ${text}`;

      try {
        await addDoc(collection(db, `chats/${chatId}/messages`), {
          senderId: user.uid,
          text: messageText,
          isStoryReply: true,
          storyUrl: currentStory.mediaUrl || null,
          storyType: currentStory.mediaType || 'image',
          storyIsRtdb: currentStory.isRtdb || false,
          storyIsChunked: currentStory.isChunked || false,
          storyCaption: currentStory.caption || null,
          createdAt: serverTimestamp()
        });

        await updateDoc(doc(db, 'chats', chatId), {
          lastMessage: messageText,
          lastMessageAt: serverTimestamp(),
          [`unreadCount_${currentStory.userId}`]: increment(1)
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `chats/${chatId}`);
      }

      if (type === 'reply') {
        setReplyText('');
        showAlert('تم الإرسال', 'تم إرسال الرد بنجاح!', 'success');
      } else {
        const emoji = text || '❤️';
        try {
          await updateDoc(doc(db, 'stories', currentStory.id), {
            [`reactions.${user.uid}`]: emoji
          });
        } catch (error) {
          console.warn('Could not update story reactions:', error);
        }
        triggerReactionEffect(emoji);
        setInteractionToast({ show: true, message: `تم إرسال التفاعل`, emoji });
        setTimeout(() => setInteractionToast({ show: false, message: '', emoji: '' }), 3000);
      }

    } catch (error) {
      console.error('Error sending interaction:', error);
    }
  };

  return (
    <>
    <div className={`flex-1 flex flex-col h-full bg-transparent relative overflow-hidden ${(activeGroupIndex !== null || (!hasOpenedInitialUserId.current && !!location.state?.initialUserId) || (isClosing.current && location.state?.returnTo)) ? 'hidden' : ''}`} dir="rtl">
      {/* Background Glows */}

      {/* Header */}
      <div className={`px-5 pt-safe pb-4 sticky top-0 z-30 flex items-center justify-between transition-all ${
        isNeumorphic ? 'bg-[var(--bg-primary)] mb-4' : 
        uiPrefs?.headerStyle === 'ios' ? 'bg-[var(--bg-secondary)] border-b border-[var(--border-color)]' :
        uiPrefs?.headerStyle === 'floating' ? 'bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-2xl shadow-lg mt-2 mx-2 w-[calc(100%-16px)]' :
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
              src={getAvatarUrl(currentUserDoc?.photoURL || user.photoURL, currentUserDoc?.displayName || user.displayName)} 
              alt="Profile" 
              className={`w-10 h-10 object-cover shadow-sm group-hover:scale-105 transition-transform ${isNeumorphic ? 'rounded-full w-full h-full' : 'rounded-full border border-[var(--border-color)]'}`}
              referrerPolicy="no-referrer"
            />
            <div className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-emerald-500 rounded-full border-2 border-[var(--bg-primary)]"></div>
          </div>
          <div>
            <p className={`text-[10px] font-black uppercase tracking-widest mb-0.5 ${uiPrefs?.homeStyle === 'delta-old' ? 'text-white/80' : 'text-[var(--text-secondary)]'}`}>
              حالات الأصدقاء
            </p>
            <h1 className={`text-lg font-black tracking-tight ${uiPrefs?.homeStyle === 'delta-old' ? 'text-white' : 'text-[var(--text-primary)]'}`}>
              {(currentUserDoc?.displayName || user.displayName) || 'مستخدم jojo'}
            </h1>
          </div>
        </div>
        
        <div className="flex gap-2">
          <button 
            onClick={() => setShowStoryTypeModal(true)}
            className={`w-10 h-10 flex items-center justify-center rounded-full transition-all active:scale-90 shadow-sm ${uiPrefs?.homeStyle === 'delta-old' ? 'text-[var(--text-primary)] bg-white/20 hover:bg-white/30' : (isNeumorphic ? 'neu-flat text-[var(--color-brand-400)] active:neu-pressed group font-black text-[10px] md:text-xs' : 'bg-[var(--color-brand-500)] text-[var(--bg-primary)] hover:bg-[var(--color-brand-400)] shadow-xl shadow-[var(--color-brand-500)] group font-black text-[10px] md:text-xs')}`}
          >
            <Plus className="w-5 h-5 group-hover:rotate-90 transition-transform duration-500" />
          </button>
          <button 
            onClick={() => navigate('/')}
            className={`w-10 h-10 flex items-center justify-center rounded-full transition-all active:scale-90 shadow-sm ${uiPrefs?.homeStyle === 'delta-old' ? 'text-white hover:bg-white/10' : (isNeumorphic ? 'neu-flat text-[var(--text-secondary)] active:neu-pressed hover:text-[var(--text-primary)]' : 'bg-[var(--bg-secondary)] border border-[var(--border-color)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]')}`}
          >
            <ArrowRight className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto px-3 md:px-6 pb-24 md:pb-6 relative z-10">
        <div className="max-w-6xl mx-auto w-full pt-4">
          
          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-3 md:gap-5">
            {/* My Story Node */}
            {(() => {
              const myGroupIndex = groupedStories.findIndex(g => g.userId === user.uid);
              const myGroup = myGroupIndex !== -1 ? groupedStories[myGroupIndex] : null;

              if (currentUserUploads.length > 0) return null;

              return (
                <motion.div 
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  whileHover={{ y: -4, scale: 1.02 }}
                  onClick={() => myGroup ? openViewer(myGroupIndex) : setShowStoryTypeModal(true)}
                  className={`aspect-[9/16] ${
                    uiPrefs?.storyCardStyle === 'rounded' ? 'rounded-[3rem]' : 
                    uiPrefs?.storyCardStyle === 'glass' ? 'rounded-2xl border border-white/20 backdrop-blur-md bg-white/5' : 
                    uiPrefs?.storyCardStyle === 'floating' ? 'rounded-2xl shadow-[0_20px_40px_-15px_rgba(0,0,0,0.3)] hover:-translate-y-2' : 
                    'rounded-2xl md:rounded-[32px]'
                  } overflow-hidden relative group cursor-pointer transition-all duration-300 shadow-xl ${
                    myGroup 
                      ? (myGroup.hasUnviewed ? 'border-2 border-brand-500 shadow-brand-500/20' : 'border border-white/5 opacity-80 hover:opacity-100')
                      : 'bg-slate-900 border border-white/5'
                  }`}
                >
                  {myGroup ? (
                    <>
                      {myGroup.stories[myGroup.stories.length - 1].isRtdb ? (
                        <RtdbStoryMedia mediaId={myGroup.stories[myGroup.stories.length - 1].mediaUrl} type={myGroup.stories[myGroup.stories.length - 1].mediaType} className="w-full h-full object-cover opacity-60" autoPlay />
                      ) : myGroup.stories[myGroup.stories.length - 1].mediaType === 'video' ? (
                        myGroup.stories[myGroup.stories.length - 1].thumbnailUrl ? (
                          <img src={myGroup.stories[myGroup.stories.length - 1].thumbnailUrl} className="w-full h-full object-cover opacity-60 group-hover:scale-105 transition-transform duration-700" alt="Video Thumbnail" />
                        ) : (
                          <video src={myGroup.stories[myGroup.stories.length - 1].mediaUrl || undefined} className="w-full h-full object-cover opacity-60" muted autoPlay loop playsInline />
                        )
                      ) : myGroup.stories[myGroup.stories.length - 1].mediaType === 'text' ? (
                         <div className={`w-full h-full bg-gradient-to-br ${myGroup.stories[myGroup.stories.length - 1].textBg || 'from-indigo-500 to-purple-600'} opacity-60`} />
                      ) : myGroup.stories[myGroup.stories.length - 1].mediaType === 'audio' ? (
                         <div className="w-full h-full bg-slate-800 flex items-center justify-center opacity-60"><Mic className="w-8 h-8 text-emerald-500" /></div>
                      ) : (
                        <img src={myGroup.stories[myGroup.stories.length - 1].mediaUrl || undefined} alt="" className="w-full h-full object-cover opacity-60 group-hover:scale-105 transition-transform duration-700" />
                      )}
                      
                      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/20 to-transparent z-10" />
                      
                      <div className="absolute inset-x-0 bottom-0 z-20 flex flex-col items-center justify-end px-2 pb-5 pt-8 bg-gradient-to-t from-slate-950/90 to-transparent">
                        <div className="w-12 h-12 rounded-[1.2rem] border-2 border-white/40 overflow-hidden shadow-2xl relative mb-1.5">
                          <img src={getAvatarUrl(currentUserDoc?.photoURL || user.photoURL, currentUserDoc?.displayName || user.displayName, 'U')} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                        </div>
                        <h3 className="text-white text-[11px] font-bold truncate tracking-tight">قصتي</h3>
                      </div>
                      
                      <button onClick={(e) => { e.stopPropagation(); setShowStoryTypeModal(true); }} className="absolute top-3 left-3 w-8 h-8 bg-brand-500 text-slate-950 rounded-xl flex items-center justify-center shadow-lg hover:scale-110 active:scale-95 transition-all z-30">
                        <Plus className="w-5 h-5" />
                      </button>
                    </>
                  ) : (
                    <>
                      <div className="absolute inset-0 z-0">
                        <img src={getAvatarUrl(currentUserDoc?.photoURL || user.photoURL, currentUserDoc?.displayName || user.displayName, 'U')} alt="" className="w-full h-full object-cover opacity-50" referrerPolicy="no-referrer" />
                        <div className="absolute inset-0 bg-black/40 backdrop-blur-sm group-hover:backdrop-blur-0 transition-all duration-500"></div>
                      </div>
                      
                      <div className="absolute inset-x-0 bottom-0 z-20 flex flex-col items-center justify-end px-2 pb-5 pt-8 bg-gradient-to-t from-slate-950/90 to-transparent">
                        <div className="w-12 h-12 rounded-[1.2rem] border-2 border-white/40 overflow-hidden shadow-2xl relative mb-1.5">
                          <img src={getAvatarUrl(currentUserDoc?.photoURL || user.photoURL, currentUserDoc?.displayName || user.displayName, 'U')} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                        </div>
                        <h3 className="text-white text-[11px] font-bold truncate tracking-tight">إضافة حالة</h3>
                      </div>

                      <button onClick={(e) => { e.stopPropagation(); setShowStoryTypeModal(true); }} className="absolute top-3 left-3 w-8 h-8 bg-brand-500 text-slate-950 rounded-xl flex items-center justify-center shadow-lg hover:scale-110 active:scale-95 transition-all z-30">
                        <Plus className="w-5 h-5" />
                      </button>
                    </>
                  )}
                </motion.div>
              );
            })()}

            {/* Active Uploads */}
            {currentUserUploads.map((upload) => (
              <motion.div 
                key={upload.id}
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                className={`aspect-[9/16] ${
                  uiPrefs?.storyCardStyle === 'rounded' ? 'rounded-[3rem]' : 
                  uiPrefs?.storyCardStyle === 'glass' ? 'rounded-2xl border border-white/20 backdrop-blur-md bg-white/5' : 
                  uiPrefs?.storyCardStyle === 'floating' ? 'rounded-2xl shadow-[0_20px_40px_-15px_rgba(0,0,0,0.3)]' : 
                  'rounded-3xl md:rounded-[40px] bg-white/5 border border-white/10'
                } relative overflow-hidden shadow-2xl`}
              >
                {upload.previewUrl && (
                  <>
                    <img src={upload.previewUrl} alt="" className="w-full h-full object-cover opacity-40" />
                  </>
                )}
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-950/40 backdrop-blur-sm">
                  <div className="relative w-10 h-10">
                    <svg className="w-full h-full transform -rotate-90">
                      <circle cx="20" cy="20" r="16" stroke="currentColor" strokeWidth="3" fill="transparent" className="text-white/10" />
                      <circle
                        cx="20"
                        cy="20"
                        r="16"
                        stroke="currentColor"
                        strokeWidth="3"
                        fill="transparent"
                        strokeDasharray={100.5}
                        strokeDashoffset={100.5 - (100.5 * upload.progress) / 100}
                        className="text-[#0ea5e9] transition-all duration-300"
                      />
                    </svg>
                    <div className="absolute inset-0 flex items-center justify-center">
                      <span className="text-[10px] font-bold text-white">{upload.progress}%</span>
                    </div>
                  </div>
                  <span className="text-[10px] font-bold text-white bg-[#0ea5e9]/20 border border-[#0ea5e9]/30 px-2 py-0.5 rounded-md">جاري الرفع</span>
                </div>
              </motion.div>
            ))}

            {groupedStories.filter(g => g.userId !== user.uid).map((group, index) => {
              const isViewed = !group.hasUnviewed;
              const latestStory = group.stories[group.stories.length - 1];
              
              // We need to pass the real index in groupedStories to openViewer
              const realIndex = groupedStories.findIndex(g => g.userId === group.userId);

              return (
                <motion.div 
                  key={group.userId} 
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.05 }}
                  whileHover={{ y: -4, scale: 1.02 }}
                  onClick={() => openViewer(realIndex)}
                  className={`aspect-[9/16] ${
                    uiPrefs?.storyCardStyle === 'rounded' ? 'rounded-[3rem]' : 
                    uiPrefs?.storyCardStyle === 'glass' ? 'rounded-2xl border border-white/20 backdrop-blur-md bg-white/5' : 
                    uiPrefs?.storyCardStyle === 'floating' ? 'rounded-2xl shadow-[0_20px_40px_-15px_rgba(0,0,0,0.3)] hover:-translate-y-2' : 
                    'rounded-2xl md:rounded-[32px] bg-slate-900/40'
                  } relative overflow-hidden group cursor-pointer transition-all duration-300 shadow-xl ${
                    isViewed 
                      ? 'opacity-70 hover:opacity-100 border border-white/5' 
                      : 'border-2 border-brand-500 shadow-xl shadow-brand-500/20'
                  }`}
                >
                  {latestStory.isRtdb ? (
                    <RtdbStoryMedia mediaId={latestStory.mediaUrl} type={latestStory.mediaType} className="w-full h-full object-cover" autoPlay />
                  ) : latestStory.mediaType === 'video' ? (
                    latestStory.thumbnailUrl ? (
                      <img src={latestStory.thumbnailUrl} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700" alt="Video Thumbnail" />
                    ) : (
                      <video 
                        src={latestStory.mediaUrl || undefined} 
                        className="w-full h-full object-cover"
                        muted
                        autoPlay
                        loop
                        playsInline
                      />
                    )
                  ) : latestStory.mediaType === 'text' ? (
                    <div className={`w-full h-full flex items-center justify-center bg-gradient-to-br ${latestStory.textBg || 'from-indigo-500 to-purple-600'} p-4`}>
                      <p className={`text-white text-center font-bold text-sm ${latestStory.textFont || 'font-sans'} line-clamp-6`} dir="auto">
                        {latestStory.textContent}
                      </p>
                    </div>
                  ) : latestStory.mediaType === 'audio' ? (
                    <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-emerald-500/30 to-teal-500/30">
                      <div className="relative">
                        <div className="absolute inset-0 bg-brand-500/20 blur-xl animate-pulse rounded-full" />
                        <Music className="w-10 h-10 text-emerald-400 mb-2 relative z-10 animate-bounce" />
                      </div>
                      <span className="text-[10px] font-bold text-white/90 bg-black/20 px-2 py-0.5 rounded-full backdrop-blur-sm">حالة موسيقية</span>
                    </div>
                  ) : (
                    <img 
                      src={latestStory.mediaUrl || undefined} 
                      alt="Story" 
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
                    />
                  )}
                  
                  {/* Overlay Gradient */}
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/20 to-transparent opacity-70 group-hover:opacity-90 transition-opacity"></div>
                  
                  {/* User Info Overlay */}
                  <div className="absolute bottom-0 left-0 right-0 p-3 flex items-center gap-2">
                    <div className={`w-8 h-8 rounded-xl border-2 overflow-hidden flex-shrink-0 shadow-lg ${isViewed ? 'border-white/20' : 'border-[#0ea5e9]'}`}>
                      <img 
                        src={getAvatarUrl(group.userProfile?.photoURL, group.userProfile?.displayName, 'U')} 
                        alt="" 
                        className="w-full h-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-white text-xs font-bold truncate">{group.userProfile?.displayName}</p>
                      <p className="text-[10px] text-slate-400 font-medium">
                        {formatDistanceToNow(latestStory.createdAt?.toDate ? latestStory.createdAt.toDate() : (latestStory.createdAt instanceof Date ? latestStory.createdAt : new Date()), { addSuffix: true, locale: ar })}
                      </p>
                    </div>
                  </div>

                  {!isViewed && (
                    <div className="absolute top-3 right-3 w-2.5 h-2.5 bg-[#0ea5e9] rounded-full shadow-lg shadow-[#0ea5e9]/50 animate-pulse" />
                  )}
                </motion.div>
              );
            })}
          </div>

          {stories.length === 0 && currentUserUploads.length === 0 && (
            <div className="flex flex-col items-center justify-center h-[60vh] text-center space-y-4">
              <div className="w-20 h-20 bg-slate-900 rounded-full flex items-center justify-center border border-white/5 shadow-inner">
                <CircleDashed className="w-10 h-10 text-slate-600" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-white mb-1">لا توجد حالات</h3>
                <p className="text-sm text-slate-400">كن أول من يشارك حالة مع أصدقائك</p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Hidden File Input */}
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
            <div className="fixed inset-0 z-[1000] flex items-end sm:items-center justify-center p-0 sm:p-4">
              <motion.div 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setShowStoryTypeModal(false)}
                className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm"
              />
              <motion.div 
                initial={{ opacity: 0, y: 100 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 100 }}
                className="relative w-full sm:max-w-sm glass-card border-t sm:border border-white/10 rounded-t-[32px] sm:rounded-[32px] p-6 shadow-2xl pb-10 sm:pb-6"
              >
                <div className="w-12 h-1.5 bg-white/20 rounded-full mx-auto mb-6 sm:hidden" />
                <div className="text-center mb-8 sm:mb-6">
                  <h3 className="text-xl font-black text-white tracking-tight drop-shadow-md">إضافة حالة جديدة</h3>
                  <p className="text-slate-400 text-[10px] font-bold uppercase tracking-widest mt-2">اختر نوع المحتوى الذي تريد مشاركته</p>
                </div>

                <div className="grid grid-cols-4 gap-3 sm:gap-2">
                  <button 
                    onClick={() => triggerFilePicker('image')}
                    className="flex flex-col items-center gap-3 p-3 sm:p-2 bg-white/5 hover:bg-brand-500/10 rounded-2xl sm:rounded-[24px] transition-all group"
                  >
                    <div className="w-14 h-14 sm:w-12 sm:h-12 rounded-[20px] sm:rounded-xl bg-brand-500/20 flex items-center justify-center text-brand-500 group-hover:scale-110 group-active:scale-95 transition-transform">
                      <ImageIcon className="w-7 h-7 sm:w-6 sm:h-6" />
                    </div>
                    <span className="text-[10px] sm:text-[9px] font-black text-white uppercase tracking-widest">صورة</span>
                  </button>

                  <button 
                    onClick={() => triggerFilePicker('video')}
                    className="flex flex-col items-center gap-3 p-3 sm:p-2 bg-white/5 hover:bg-indigo-500/10 rounded-2xl sm:rounded-[24px] transition-all group"
                  >
                    <div className="w-14 h-14 sm:w-12 sm:h-12 rounded-[20px] sm:rounded-xl bg-indigo-500/20 flex items-center justify-center text-indigo-500 group-hover:scale-110 group-active:scale-95 transition-transform">
                      <Video className="w-7 h-7 sm:w-6 sm:h-6" />
                    </div>
                    <span className="text-[10px] sm:text-[9px] font-black text-white uppercase tracking-widest">فيديو</span>
                  </button>

                  <button 
                    onClick={() => triggerFilePicker('audio')}
                    className="flex flex-col items-center gap-3 p-3 sm:p-2 bg-white/5 hover:bg-emerald-500/10 rounded-2xl sm:rounded-[24px] transition-all group"
                  >
                    <div className="w-14 h-14 sm:w-12 sm:h-12 rounded-[20px] sm:rounded-xl bg-emerald-500/20 flex items-center justify-center text-emerald-500 group-hover:scale-110 group-active:scale-95 transition-transform">
                      <Mic className="w-7 h-7 sm:w-6 sm:h-6" />
                    </div>
                    <span className="text-[10px] sm:text-[9px] font-black text-white uppercase tracking-widest">صوت</span>
                  </button>

                  <button 
                    onClick={() => {
                      setShowStoryTypeModal(false);
                      setShowTextStoryModal(true);
                    }}
                    className="flex flex-col items-center gap-3 p-3 sm:p-2 bg-white/5 hover:bg-amber-500/10 rounded-2xl sm:rounded-[24px] transition-all group"
                  >
                    <div className="w-14 h-14 sm:w-12 sm:h-12 rounded-[20px] sm:rounded-xl bg-amber-500/20 flex items-center justify-center text-amber-500 group-hover:scale-110 group-active:scale-95 transition-transform">
                      <Type className="w-7 h-7 sm:w-6 sm:h-6" />
                    </div>
                    <span className="text-[10px] sm:text-[9px] font-black text-white uppercase tracking-widest">نص</span>
                  </button>
                </div>

                <button 
                  onClick={() => setShowStoryTypeModal(false)}
                  className="w-full mt-6 sm:mt-6 py-4 sm:py-3 bg-white/5 text-slate-300 font-black text-xs sm:text-[10px] uppercase tracking-widest rounded-2xl hover:bg-white/10 active:scale-95 transition-all"
                >
                  إلغاء
                </button>
              </motion.div>
            </div>
          )}
        </AnimatePresence>,
        document.body
      )}

      {/* Text Story Modal */}
      {createPortal(
        <AnimatePresence>
          {showTextStoryModal && (
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-[1000] bg-slate-950 flex items-center justify-center sm:p-4"
            >
              <motion.div 
                initial={{ scale: 0.9, y: 40 }}
                animate={{ scale: 1, y: 0 }}
                exit={{ scale: 0.9, y: 40 }}
                className={`bg-slate-950 sm:bg-slate-900 w-full h-[100dvh] sm:h-auto sm:max-h-[85vh] max-w-lg sm:rounded-[32px] overflow-hidden sm:border sm:border-white/10 sm:shadow-2xl flex flex-col relative`}
              >
                <div className={`absolute inset-0 bg-gradient-to-br ${textStoryBg} opacity-100 sm:opacity-80 z-0`} />
                <div className="absolute top-0 inset-x-0 h-24 bg-gradient-to-b from-black/40 to-transparent z-10 pointer-events-none" />
                
                <div className="p-4 sm:p-6 flex items-center justify-between z-20 relative pt-8 sm:pt-6">
                  <div className="flex gap-2">
                    <button 
                      onClick={() => {
                        const colors = [
                          'from-indigo-500 to-purple-600',
                          'from-rose-500 to-orange-500',
                          'from-emerald-500 to-teal-500',
                          'from-blue-600 to-cyan-500',
                          'from-slate-800 to-slate-900',
                          'from-yellow-400 to-orange-500',
                        ];
                        const currentIndex = colors.indexOf(textStoryBg);
                        setTextStoryBg(colors[(currentIndex + 1) % colors.length]);
                      }}
                      className="w-10 h-10 glass flex items-center justify-center text-white rounded-full hover:bg-white/20 transition-all shadow-sm"
                    >
                      <Palette className="w-5 h-5" />
                    </button>
                    <button 
                      onClick={() => {
                        const fonts = ['font-sans', 'font-serif', 'font-mono'];
                        const currentIndex = fonts.indexOf(textStoryFont);
                        setTextStoryFont(fonts[(currentIndex + 1) % fonts.length]);
                      }}
                      className="w-10 h-10 glass flex items-center justify-center text-white rounded-full hover:bg-white/20 transition-all font-bold shadow-sm"
                    >
                      Tt
                    </button>
                  </div>
                  <button 
                    onClick={() => {
                      setShowTextStoryModal(false);
                      setTextStoryContent('');
                    }}
                    className="w-10 h-10 glass flex items-center justify-center text-white rounded-full hover:bg-white/20 transition-all shadow-sm"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto px-6 sm:px-8 flex items-center justify-center z-10 pb-48">
                  <textarea
                    value={textStoryContent}
                    onChange={(e) => setTextStoryContent(e.target.value)}
                    placeholder="اكتب حالتك هنا..."
                    className={`w-full max-w-sm bg-transparent border-none text-center text-white placeholder-white/60 focus:ring-0 resize-none text-3xl sm:text-4xl font-bold leading-relaxed drop-shadow-md ${textStoryFont} py-10`}
                    rows={4}
                    autoFocus
                    dir="auto"
                  />
                </div>

                <div className="absolute bottom-0 inset-x-0 p-4 sm:p-6 bg-black/40 backdrop-blur-md z-20">
                  <div className="flex gap-3 max-w-sm mx-auto w-full relative">
                    <div className="flex-1">
                      <label className="block text-[10px] uppercase font-black text-white/70 tracking-widest mb-2 px-1">من يمكنه رؤية الحالة؟</label>
                      {privacy === 'selected' && (
                        <div className="absolute bottom-full mb-4 left-0 right-0 bg-slate-900/95 backdrop-blur-xl border border-white/10 rounded-[24px] p-4 shadow-2xl">
                          <h4 className="text-white font-bold text-sm mb-3 px-1 border-b border-white/5 pb-2">حدد الأصدقاء</h4>
                          <div className="max-h-48 overflow-y-auto space-y-1 custom-scrollbar">
                            {friendsList.map(friend => (
                              <label key={friend.id} className="flex items-center justify-between cursor-pointer group p-3 rounded-xl hover:bg-white/5 transition-all">
                                <div className="flex items-center gap-3">
                                  <img src={getAvatarUrl(friend.photoURL, friend.displayName, 'U', '10b981')} className="w-10 h-10 rounded-full object-cover shadow-sm" />
                                  <span className="text-sm font-bold text-slate-200 group-hover:text-white transition-colors">{friend.displayName}</span>
                                </div>
                                <div className="relative flex items-center justify-center">
                                  <input 
                                    type="checkbox"
                                    checked={selectedFriendIds.includes(friend.id)}
                                    onChange={(e) => {
                                      if (e.target.checked) {
                                        setSelectedFriendIds(prev => [...prev, friend.id]);
                                      } else {
                                        setSelectedFriendIds(prev => prev.filter(id => id !== friend.id));
                                      }
                                    }}
                                    className="w-5 h-5 rounded-lg border-white/20 text-brand-500 focus:ring-brand-500/50 bg-slate-800 transition-all cursor-pointer"
                                  />
                                </div>
                              </label>
                            ))}
                            {friendsList.length === 0 && <p className="text-xs text-slate-500 text-center py-6 font-bold">لا يوجد أصدقاء لتحديدهم</p>}
                          </div>
                        </div>
                      )}
                      <div className="flex gap-2">
                        <button 
                          onClick={() => setPrivacy('all')}
                          className={`flex-1 py-3 px-3 rounded-[16px] font-bold text-xs transition-all ${
                            privacy === 'all' 
                              ? 'bg-white text-slate-950 shadow-md shadow-white/10' 
                              : 'bg-white/10 text-white hover:bg-white/20'
                          }`}
                        >
                          الجميع
                        </button>
                        <button 
                          onClick={() => setPrivacy('selected')}
                          className={`flex-1 py-3 px-3 rounded-[16px] font-bold text-xs transition-all ${
                            privacy === 'selected' 
                              ? 'bg-white text-slate-950 shadow-md shadow-white/10' 
                              : 'bg-white/10 text-white hover:bg-white/20'
                          }`}
                        >
                          تحديد
                        </button>
                      </div>
                    </div>
                    <div className="flex items-end pb-[2px]">
                      <button 
                        onClick={async () => {
                          if (!textStoryContent.trim()) return;
                          const privacyValue = privacy === 'all' ? 'all' : 'friends';
                          const viewerIds = privacy === 'all' 
                            ? [user.uid, ...friendsList.map(f => f.id)]
                            : [user.uid, ...selectedFriendIds];

                          setShowTextStoryModal(false);
                          
                          try {
                            await addDoc(collection(db, 'stories'), {
                              userId: user.uid,
                              textContent: textStoryContent,
                              textBg: textStoryBg,
                              textFont: textStoryFont,
                              mediaType: 'text',
                              privacy: privacyValue,
                              viewerIds: viewerIds,
                              viewedBy: [],
                              createdAt: serverTimestamp(),
                              expiresAt: Timestamp.fromDate(new Date(Date.now() + 24 * 60 * 60 * 1000))
                            });
                            setTextStoryContent('');
                          } catch (error) {
                            console.error("Error adding text story", error);
                          }
                        }}
                        disabled={!textStoryContent.trim()}
                        className="w-14 h-14 bg-white text-slate-950 rounded-[16px] font-black flex items-center justify-center hover:bg-white/90 transition-all shadow-lg active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <Send className="w-6 h-6 rotate-180" />
                      </button>
                    </div>
                  </div>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}

      {/* Create Story Modal */}
      {createPortal(
        <AnimatePresence>
          {showCreateModal && (
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-[1000] bg-slate-950 flex items-center justify-center sm:p-4"
            >
              <motion.div 
                initial={{ scale: 0.9, y: 40 }}
                animate={{ scale: 1, y: 0 }}
                exit={{ scale: 0.9, y: 40 }}
                className="bg-slate-950 sm:bg-slate-900 w-full h-[100dvh] sm:h-auto sm:max-h-[85vh] max-w-lg sm:rounded-[32px] overflow-hidden sm:border sm:border-white/10 sm:shadow-2xl flex flex-col relative"
              >
                <div className="absolute top-0 inset-x-0 h-24 bg-gradient-to-b from-black/80 to-transparent z-10 pointer-events-none" />
                
                <div className="p-4 sm:p-6 flex items-center justify-between z-20 relative pt-12 sm:pt-6">
                  <button 
                    onClick={() => {
                      setShowCreateModal(false);
                      setSelectedFile(null);
                      setFilePreview(null);
                      setCaption('');
                    }}
                    className="w-10 h-10 glass flex items-center justify-center text-slate-400 rounded-full hover:bg-white/10 hover:text-white transition-all pointer-events-auto shrink-0"
                  >
                    <X className="w-5 h-5" />
                  </button>
                  <h2 className="text-lg font-black text-white tracking-tight drop-shadow-md absolute left-1/2 -translate-x-1/2 w-max">إضافة حالة جديدة</h2>
                  <button 
                    disabled={!selectedFile || isProcessingAudio}
                    onClick={handleUploadStory}
                    className="px-4 py-1.5 bg-brand-500 text-slate-950 rounded-full font-black text-xs hover:bg-brand-400 active:scale-95 transition-all shadow-lg shadow-brand-500/20 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-1.5 relative overflow-hidden shrink-0"
                  >
                    {isProcessingAudio ? (
                      <div className="w-3 h-3 border-2 border-slate-950 border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <>
                        <span>نشر</span>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      </>
                    )}
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto px-4 sm:px-8 pb-8 pt-2 custom-scrollbar z-0 relative">
                  {!filePreview ? (
                    <div 
                      {...getRootProps()} 
                      className={`border-2 border-dashed rounded-[32px] p-12 sm:p-16 h-full flex flex-col items-center justify-center gap-6 transition-all cursor-pointer ${
                        isDragActive ? 'border-brand-500 bg-brand-500/10' : 'border-white/10 hover:border-white/20 hover:bg-slate-900/50'
                      }`}
                    >
                      <input {...getInputProps()} />
                      <div className="w-20 h-20 sm:w-24 sm:h-24 glass rounded-[32px] flex items-center justify-center">
                        <Plus className="w-10 h-10 sm:w-12 sm:h-12 text-brand-500" />
                      </div>
                      <div className="text-center">
                        <p className="text-white font-black text-xl">اسحب الملف هنا</p>
                        <p className="text-slate-500 font-bold mt-2 text-xs sm:text-sm">صور أو فيديوهات (سيتم ضغطها تلقائياً)</p>
                      </div>
                      <div className="flex gap-4 mt-2">
                        <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-slate-400 bg-white/5 px-4 py-2 rounded-full border border-white/5">
                          <ImageIcon className="w-4 h-4" />
                          صور
                        </div>
                        <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-slate-400 bg-white/5 px-4 py-2 rounded-full border border-white/5">
                          <Video className="w-4 h-4" />
                          فيديو
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-6 flex flex-col h-full justify-between sm:justify-start">
                      <div className="relative group mx-auto w-full max-w-[280px] sm:max-w-none">
                        <div className="aspect-[9/16] bg-black rounded-[24px] sm:rounded-[32px] overflow-hidden relative shadow-2xl border border-white/10">
                          {selectedFile?.type.startsWith('video') ? (
                            <CustomVideoPlayer 
                              src={filePreview || undefined} 
                              className="w-full h-full object-contain" 
                              autoPlay
                            />
                          ) : selectedFile?.type.startsWith('audio') ? (
                            <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-emerald-500/20 to-teal-500/20 p-6 text-center">
                              <Mic className="w-16 h-16 text-emerald-500 mb-4 animate-[pulse_2s_infinite]" />
                              <h4 className="text-2xl font-black text-white tracking-tight">حالة صوتية</h4>
                              {(audioDuration > 60 || audioDuration === 0) && (
                                <div className="w-full mt-6 bg-slate-950/80 p-4 rounded-xl border border-white/5 shadow-xl glass text-right text-xs">
                                  <p className="text-emerald-400 mb-3 font-bold uppercase tracking-widest text-[10px]">تعديل مدة المقطع (الحد الأقصى للقص 60 ثانية)</p>
                                  <div className="flex items-center justify-center gap-4 text-white font-bold font-mono">
                                    <div className="flex flex-col items-center">
                                      <label className="text-[10px] text-slate-400 mb-1">النهاية</label>
                                      <input 
                                        type="number" 
                                        value={Math.floor(audioTrimEnd)} 
                                        max={Math.floor(audioDuration)}
                                        min={Math.floor(audioTrimStart + 1)}
                                        onChange={(e) => {
                                          const val = parseInt(e.target.value) || Number(audioDuration);
                                          setAudioTrimEnd(Math.min(audioDuration, val));
                                          if (val - audioTrimStart > 60) setAudioTrimStart(val - 60);
                                        }} 
                                        className="w-14 bg-white/5 border border-white/10 p-2 rounded-lg text-center" 
                                      />
                                    </div>
                                    <span className="text-slate-500 mt-4">-</span>
                                    <div className="flex flex-col items-center">
                                      <label className="text-[10px] text-slate-400 mb-1">البداية</label>
                                      <input 
                                        type="number" 
                                        value={Math.floor(audioTrimStart)} 
                                        min={0}
                                        onChange={(e) => {
                                          let val = parseInt(e.target.value) || 0;
                                          if (val < 0) val = 0;
                                          setAudioTrimStart(val);
                                          if (audioTrimEnd - val > 60) setAudioTrimEnd(Math.min(audioDuration, val + 60));
                                        }} 
                                        className="w-14 bg-white/5 border border-white/10 p-2 rounded-lg text-center" 
                                      />
                                    </div>
                                  </div>
                                  <p className="text-slate-400 text-center mt-3 text-[10px]">المدة المختارة: {Math.floor(audioTrimEnd - audioTrimStart)} ثانية</p>
                                </div>
                              )}
                              <div className="w-full max-w-[320px] mt-8">
                                <CustomAudioPlayer src={filePreview || undefined} autoPlay />
                              </div>
                            </div>
                          ) : (
                            <img 
                              src={filePreview || undefined} 
                              alt="Preview" 
                              className="w-full h-full object-cover" 
                            />
                          )}
                          <button 
                            onClick={() => {
                              setSelectedFile(null);
                              setFilePreview(null);
                            }}
                            className="absolute top-4 left-4 w-10 h-10 glass flex items-center justify-center text-rose-500 rounded-full opacity-100 sm:opacity-0 group-hover:opacity-100 transition-all hover:bg-rose-500/20 shadow-md"
                          >
                            <Trash2 className="w-5 h-5" />
                          </button>
                        </div>
                      </div>

                      <div className="space-y-4 w-full flex-1">
                        {selectedFile && (selectedFile.type.startsWith('video') || selectedFile.type.startsWith('audio') || selectedFile.name.match(/\.(mp3|wav|m4a|mp4|mov|avi)$/i)) && (
                          <div className="bg-brand-500/10 border border-brand-500/20 rounded-xl p-3 flex gap-3 items-center">
                            <div className="w-8 h-8 rounded-full bg-brand-500/20 flex items-center justify-center flex-shrink-0">
                              <Clock className="w-4 h-4 text-brand-500" />
                            </div>
                            <p className="text-[10px] sm:text-[11px] text-brand-400 font-bold leading-relaxed">
                              { (selectedFile.type.startsWith('video') || selectedFile.name.match(/\.(mp4|mov|avi)$/i)) 
                                ? 'سيتم تقسيم الفيديو تلقائياً إلى أجزاء دقيقة ونشرها بالتساوي.' 
                                : 'سيتم قص أول دقيقتين فقط من الملف الصوتي ونشرها كحالة.'}
                            </p>
                          </div>
                        )}

                        <div className="space-y-2">
                          <textarea 
                            value={caption}
                            onChange={(e) => setCaption(e.target.value)}
                            placeholder="اكتب تعليقاً على الحالة..."
                            className="w-full bg-white/5 border border-white/10 rounded-2xl p-4 text-white text-sm placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-brand-500/50 transition-all resize-none h-24 font-medium"
                            maxLength={150}
                          />
                          <div className="flex items-center justify-between px-2">
                            <div className="flex gap-2">
                              <button 
                                onClick={() => setPrivacy('all')}
                                className={`px-3 py-1.5 rounded-lg text-[10px] font-black transition-all ${privacy === 'all' ? 'bg-brand-500 text-slate-950' : 'bg-white/5 text-slate-400 border border-white/10'}`}
                              >
                                الجميع
                              </button>
                              <button 
                                onClick={() => setPrivacy('selected')}
                                className={`px-3 py-1.5 rounded-lg text-[10px] font-black transition-all ${privacy === 'selected' ? 'bg-brand-500 text-slate-950' : 'bg-white/5 text-slate-400 border border-white/10'}`}
                              >
                                مخصص
                              </button>
                            </div>
                            <span className={`text-[10px] font-black ${caption.length >= 140 ? 'text-amber-500' : 'text-slate-600'}`}>
                              {caption.length}/150
                            </span>
                          </div>
                          
                          {privacy === 'selected' && (
                            <div className="bg-white/5 rounded-2xl p-3 border border-white/10 max-h-32 overflow-y-auto space-y-2 custom-scrollbar mt-2">
                              {friendsList.map(friend => (
                                <label key={friend.id} className="flex items-center gap-3 cursor-pointer group p-1.5 rounded-lg hover:bg-white/5 transition-all">
                                  <div className="relative">
                                    <input 
                                      type="checkbox"
                                      checked={selectedFriendIds.includes(friend.id)}
                                      onChange={(e) => {
                                        if (e.target.checked) {
                                          setSelectedFriendIds(prev => [...prev, friend.id]);
                                        } else {
                                          setSelectedFriendIds(prev => prev.filter(id => id !== friend.id));
                                        }
                                      }}
                                      className="w-4 h-4 rounded-md border-white/20 text-brand-500 focus:ring-brand-500/50 bg-slate-900 transition-all"
                                    />
                                  </div>
                                  <img src={getAvatarUrl(friend.photoURL, friend.displayName, 'U', '10b981')} className="w-6 h-6 rounded-lg object-cover" />
                                  <span className="text-xs font-bold text-slate-300 group-hover:text-white transition-colors">{friend.displayName}</span>
                                </label>
                              ))}
                              {friendsList.length === 0 && <p className="text-[10px] text-slate-500 text-center py-2 font-bold">لا يوجد أصدقاء</p>}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>

              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}
      </div>

      {/* Story Viewer */}
      <AnimatePresence>
        {activeGroupIndex !== null && groupedStories[activeGroupIndex] && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={(e) => {
              if (e.target === e.currentTarget) closeViewer();
            }}
            className="fixed inset-0 z-[1000] bg-black flex flex-col items-center justify-center p-0 sm:p-4 pointer-events-auto"
          >
            {(() => {
              const currentGroup = groupedStories[activeGroupIndex];
              const currentStory = currentGroup.stories[activeStoryIndex];
              
              if (!currentStory) {
                // Safely close if story is missing
                setTimeout(closeViewer, 0);
                return null;
              }

              return (
                <div className="relative w-full h-[100dvh] max-w-lg sm:max-h-[850px] bg-black sm:rounded-[40px] overflow-hidden sm:shadow-2xl flex flex-col sm:border sm:border-white/5">
                  
                  {/* Progress Bars */}
                  <div 
                    className="absolute left-4 right-4 flex gap-1.5 z-[300]"
                    style={{ top: 'max(env(safe-area-inset-top, 40px), 64px)' }}
                  >
                    {currentGroup.stories.map((_, i) => (
                      <div key={i} className="flex-1 h-1.5 bg-white/30 rounded-full overflow-hidden shadow-sm">
                        <motion.div 
                          key={`${i}-${i === activeStoryIndex ? currentStoryDuration : ''}`}
                          className="h-full bg-white shadow-[0_0_8px_rgba(255,255,255,0.8)]"
                          initial={{ width: i < activeStoryIndex ? '100%' : '0%' }}
                          animate={{ 
                            width: i === activeStoryIndex ? '100%' : (i < activeStoryIndex ? '100%' : '0%') 
                          }}
                          transition={{ 
                            duration: i === activeStoryIndex ? currentStoryDuration : 0, 
                            ease: 'linear' 
                          }}
                          onAnimationComplete={() => {
                            if (i === activeStoryIndex && !showReplySheet) {
                              if (currentStory.mediaType !== 'video' && currentStory.mediaType !== 'audio') {
                                handleNextStory();
                              }
                            }
                          }}
                        />
                      </div>
                    ))}
                  </div>

                  {/* Navigation Areas Overlay */}
                  <div className="absolute inset-y-0 inset-x-0 flex z-[150]">
                    <div className="w-1/3 cursor-pointer" onClick={(e) => { e.stopPropagation(); handlePrevStory(); }}></div>
                    <div className="w-2/3 cursor-pointer" onClick={(e) => { e.stopPropagation(); handleNextStory(); }}></div>
                  </div>

                  {/* Header */}
                  <div 
                    onClick={(e) => e.stopPropagation()}
                    className="absolute left-4 right-4 flex items-center justify-between z-[300]"
                    style={{ top: 'max(env(safe-area-inset-top, 50px), 80px)' }}
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-11 h-11 rounded-[14px] border-2 border-white/20 overflow-hidden shadow-xl">
                        <img 
                          src={getAvatarUrl(currentGroup.userId === user.uid ? (currentUserDoc?.photoURL || user.photoURL) : currentGroup.userProfile?.photoURL, currentGroup.userProfile?.displayName || user.displayName, 'U', '10b981')} 
                          alt="" 
                          className="w-full h-full object-cover"
                          referrerPolicy="no-referrer"
                        />
                      </div>
                      <div className="text-right">
                        <p className="text-white text-sm font-black tracking-tight">{currentGroup.userId === user.uid ? (currentUserDoc?.displayName || user.displayName) : currentGroup.userProfile?.displayName}</p>
                        <p className="text-[10px] text-white/60 font-bold">
                          {formatDistanceToNow(currentStory.createdAt?.toDate ? currentStory.createdAt.toDate() : (currentStory.createdAt instanceof Date ? currentStory.createdAt : new Date()), { addSuffix: true, locale: ar })}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {currentGroup.userId === user.uid && (
                        <button 
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteStory(currentStory.id, e);
                          }}
                          className="w-11 h-11 bg-rose-500/20 backdrop-blur-md flex items-center justify-center text-rose-500 rounded-xl hover:bg-rose-500/30 transition-all active:scale-95 border border-rose-500/20"
                        >
                          <Trash2 className="w-5 h-5" />
                        </button>
                      )}
                      <button 
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          closeViewer();
                        }}
                        className="w-12 h-12 bg-white/20 backdrop-blur-md flex items-center justify-center text-white rounded-xl hover:bg-white/30 transition-all active:scale-95 border border-white/10 shadow-lg pointer-events-auto"
                      >
                        <X className="w-7 h-7" />
                      </button>
                    </div>
                  </div>

                  {/* Media Content */}
                  <div className="flex-1 relative flex items-center justify-center bg-black">
                    {/* Interaction Toast */}
                    <AnimatePresence>
                      {interactionToast.show && (
                        <motion.div
                          initial={{ opacity: 0, y: -50, scale: 0.9 }}
                          animate={{ opacity: 1, y: 100, scale: 1 }}
                          exit={{ opacity: 0, scale: 0.9, y: 80 }}
                          className="absolute top-10 left-1/2 -translate-x-1/2 z-[300] bg-white text-slate-900 px-6 py-3 rounded-full shadow-2xl flex items-center gap-3 border-2 border-white pointer-events-none"
                        >
                          <span className="text-2xl animate-bounce">{interactionToast.emoji}</span>
                          <span className="font-bold text-sm">{interactionToast.message}</span>
                        </motion.div>
                      )}
                    </AnimatePresence>

                    {/* Reaction Overlay */}
                    <AnimatePresence>
                      {reactionEffect && (
                        <motion.div 
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          exit={{ opacity: 0 }}
                          className="reaction-overlay z-[200]"
                        >
                          {[...Array(15)].map((_, i) => (
                            <motion.span
                              key={i}
                              initial={{ 
                                x: 0, 
                                y: 100, 
                                scale: 0.5, 
                                opacity: 1 
                              }}
                              animate={{ 
                                x: (Math.random() - 0.5) * window.innerWidth * 0.8,
                                y: -window.innerHeight * 0.6 - (Math.random() * 200),
                                scale: 1 + Math.random() * 2,
                                rotate: (Math.random() - 0.5) * 360,
                                opacity: 0
                              }}
                              transition={{ 
                                duration: 1.5, 
                                ease: "easeOut",
                                delay: Math.random() * 0.2
                              }}
                              className="absolute text-6xl pointer-events-none filter drop-shadow-2xl"
                            >
                              {reactionEffect}
                            </motion.span>
                          ))}
                        </motion.div>
                      )}
                    </AnimatePresence>

                    <AnimatePresence mode="wait">
                      <motion.div
                        key={`${activeGroupIndex}-${activeStoryIndex}`}
                        initial={{ opacity: 0, scale: 1.1 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.9 }}
                        transition={{ duration: 0.4 }}
                        className="w-full h-full"
                      >
                        {currentStory.isRtdb ? (
                          <RtdbStoryMedia 
                            mediaId={currentStory.mediaUrl} 
                            type={currentStory.mediaType} 
                            className="w-full h-full object-contain"
                            autoPlay
                            onEnded={handleNextStory}
                            onLoadedMetadata={(e) => {
                              if (currentStory.mediaType === 'video' || currentStory.mediaType === 'audio') {
                                setCurrentStoryDuration((e.target.duration && e.target.duration !== Infinity) ? e.target.duration : 15);
                              }
                            }}
                          />
                        ) : currentStory.isChunked ? (
                          <ChunkedStoryMedia 
                            mediaId={currentStory.mediaId!} 
                            type={currentStory.mediaType} 
                            className="w-full h-full object-contain"
                            autoPlay
                            onEnded={handleNextStory}
                            onLoadedMetadata={(e) => {
                              if (currentStory.mediaType === 'video' || currentStory.mediaType === 'audio') {
                                setCurrentStoryDuration((e.target.duration && e.target.duration !== Infinity) ? e.target.duration : 15);
                              }
                            }}
                          />
                        ) : currentStory.mediaType === 'text' ? (
                          <div className={`w-full h-full flex items-center justify-center bg-gradient-to-br ${currentStory.textBg || 'from-indigo-500 to-purple-600'} p-8 sm:p-12 relative overflow-hidden`}>
                            {/* Decorative background elements for text stories */}
                            <div className="absolute -top-32 -right-32 w-64 h-64 bg-white/10 blur-3xl rounded-full pointer-events-none" />
                            <div className="absolute -bottom-32 -left-32 w-64 h-64 bg-black/10 blur-3xl rounded-full pointer-events-none" />
                            
                            <p className={`text-white text-center font-bold text-3xl sm:text-4xl leading-relaxed sm:leading-loose ${currentStory.textFont || 'font-sans'} z-10 filter drop-shadow-lg break-words w-full px-4`} dir="auto">
                              {currentStory.textContent}
                            </p>
                          </div>
                        ) : currentStory.mediaType === 'video' ? (
                          <video 
                            ref={videoRef}
                            src={currentStory.mediaUrl || undefined} 
                            className="w-full h-full object-contain"
                            autoPlay
                            playsInline
                            onEnded={handleNextStory}
                            onLoadedMetadata={(e: any) => setCurrentStoryDuration((e.target.duration && e.target.duration !== Infinity) ? e.target.duration : 15)}
                          />
                        ) : currentStory.mediaType === 'audio' ? (
                          <div className="w-full h-full flex flex-col items-center justify-center bg-slate-900">
                             <div className="relative w-64 h-64 flex items-center justify-center">
                                {/* Visualizer Rings */}
                                <motion.div 
                                  animate={{ scale: [1, 1.4, 1], opacity: [0.3, 0.1, 0.3] }}
                                  transition={{ repeat: Infinity, duration: 2 }}
                                  className="absolute inset-0 border-2 border-emerald-500/30 rounded-full"
                                />
                                <motion.div 
                                  animate={{ scale: [1, 1.2, 1], opacity: [0.5, 0.2, 0.5] }}
                                  transition={{ repeat: Infinity, duration: 2, delay: 0.5 }}
                                  className="absolute inset-10 border-2 border-emerald-500/50 rounded-full"
                                />
                                <motion.div
                                  animate={{ scale: [1, 1.1, 1] }}
                                  transition={{ repeat: Infinity, duration: 2 }}
                                  className="w-40 h-40 rounded-full bg-emerald-500/20 flex items-center justify-center text-emerald-500 relative z-10 overflow-hidden shadow-2xl shadow-emerald-500/20"
                                >
                                  <Mic className="w-16 h-16" />
                                  <div className="absolute bottom-0 left-0 right-0 h-1/3 bg-emerald-500/20 flex items-end justify-around px-4 pb-2">
                                     {[...Array(8)].map((_, i) => (
                                       <motion.div
                                         key={i}
                                         animate={{ height: ['20%', '80%', '20%'] }}
                                         transition={{ repeat: Infinity, duration: 0.5 + Math.random() * 0.5, delay: i * 0.1 }}
                                         className="w-1 bg-emerald-500 rounded-full"
                                       />
                                     ))}
                                  </div>
                                </motion.div>
                             </div>
                             
                             <audio 
                               src={currentStory.mediaUrl || undefined} 
                               autoPlay 
                               onEnded={handleNextStory}
                               onLoadedMetadata={(e: any) => setCurrentStoryDuration((e.target.duration && e.target.duration !== Infinity) ? e.target.duration : 15)}
                             />
                             <div className="mt-12 text-center">
                               <h4 className="text-3xl font-black text-white tracking-widest uppercase">حالة صوتية</h4>
                               <div className="mt-4 flex items-center gap-2 justify-center">
                                  <div className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse" />
                                  <p className="text-emerald-500 font-black text-xs uppercase tracking-widest">جاري التشغيل الآن</p>
                               </div>
                             </div>
                          </div>
                        ) : (
                          <img 
                            src={currentStory.mediaUrl || undefined} 
                            alt="" 
                            className="w-full h-full object-contain"
                            referrerPolicy="no-referrer"
                          />
                        )}
                      </motion.div>
                    </AnimatePresence>

                    {/* Caption */}
                    {currentStory.caption && (
                      <div className="absolute bottom-24 left-6 right-6 text-center">
                        <p className="text-white text-lg font-bold drop-shadow-2xl bg-black/20 backdrop-blur-md px-6 py-3 rounded-2xl inline-block border border-white/5">
                          {currentStory.caption}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Footer / Reply */}
                  <div 
                    onClick={(e) => e.stopPropagation()} 
                    className={`p-4 sm:p-6 pb-[calc(env(safe-area-inset-bottom,20px)+16px)] sm:pb-8 bg-gradient-to-t from-black via-black/80 to-transparent relative z-[200] mt-auto transition-all`}
                  >
                    {currentGroup.userId !== user.uid ? (
                      <div className="flex flex-col items-center w-full">
                        <AnimatePresence>
                          {showReplySheet && (
                            <motion.div 
                               initial={{ opacity: 0, y: 100 }}
                               animate={{ opacity: 1, y: 0 }}
                               exit={{ opacity: 0, y: 100 }}
                               className="w-full bg-slate-900/95 backdrop-blur-xl rounded-t-3xl p-4 sm:p-6 pb-[calc(env(safe-area-inset-bottom,20px)+16px)] flex flex-col gap-6 shadow-[0_-10px_40px_rgba(0,0,0,0.5)] pointer-events-auto border-t border-white/10 absolute bottom-0 left-0 right-0 z-[300]"
                               onClick={(e) => e.stopPropagation()}
                            >
                               {/* Quick Reactions */}
                               <div className="flex justify-between items-center px-1">
                                  {REACTIONS.map((emoji) => (
                                      <button 
                                          key={emoji}
                                          onClick={(e) => { e.stopPropagation(); sendReaction(emoji); setShowReplySheet(false); }}
                                          className="text-3xl sm:text-4xl hover:scale-125 transition-transform active:scale-90"
                                      >
                                          {emoji}
                                      </button>
                                  ))}
                               </div>
                               
                               {/* Input Bar inside sheet */}
                               <div className="flex items-center gap-3">
                                  <div className="flex-1 bg-white/10 rounded-full px-5 py-3 flex items-center gap-3 border border-white/10">
                                    <input 
                                      type="text"
                                      value={replyText}
                                      autoFocus
                                      onChange={(e) => setReplyText(e.target.value)}
                                      placeholder="رد..."
                                      className="flex-1 bg-transparent text-white placeholder-white/40 focus:outline-none font-bold text-sm"
                                      onKeyDown={(e) => {
                                         if (e.key === 'Enter' && replyText.trim()) {
                                            sendInteraction('reply', replyText);
                                            setShowReplySheet(false);
                                         }
                                      }}
                                    />
                                  </div>
                                  {replyText.trim() ? (
                                    <button 
                                      onClick={(e) => { e.stopPropagation(); sendInteraction('reply', replyText); setShowReplySheet(false); }}
                                      className="w-12 h-12 bg-brand-500 text-slate-950 flex items-center justify-center rounded-full shadow-xl shadow-brand-500/20 active:scale-90 transition-all"
                                    >
                                      <Send className="w-5 h-5 rotate-180 ml-1" />
                                    </button>
                                  ) : (
                                    <button 
                                      onClick={(e) => { e.stopPropagation(); setShowReplySheet(false); }} 
                                      className="w-12 h-12 flex items-center justify-center bg-white/10 rounded-full text-white hover:bg-white/20 transition-all"
                                    >
                                      <X className="w-5 h-5"/>
                                    </button>
                                  )}
                               </div>
                            </motion.div>
                          )}
                        </AnimatePresence>

                        {/* Default Pill Bar when sheet is closed */}
                        {!showReplySheet && (
                          <div className="w-full flex flex-col items-center group">
                            <svg 
                               onClick={(e) => { e.stopPropagation(); setShowReplySheet(true); }}
                               className="w-5 h-5 text-white/70 mb-2 cursor-pointer group-hover:-translate-y-1 transition-transform animate-bounce" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 15l7-7 7 7" /></svg>
                            <div className="w-full max-w-sm flex items-center gap-3 px-2">
                               <div 
                                 onClick={(e) => { e.stopPropagation(); setShowReplySheet(true); }}
                                 className="flex-1 cursor-pointer bg-transparent border border-white/40 hover:bg-white/5 transition-all rounded-full px-5 py-3 flex items-center shadow-lg backdrop-blur-md"
                               >
                                 <span className="text-white/80 text-sm font-bold flex-1 text-center">رد...</span>
                               </div>
                               <button 
                                 onClick={(e) => {
                                   e.stopPropagation();
                                   sendInteraction('like');
                                 }}
                                 className={`w-12 h-12 flex items-center justify-center shrink-0 cursor-pointer ${currentStory.reactions && currentStory.reactions[user.uid] ? 'bg-rose-500 text-white shadow-[0_0_20px_rgba(244,63,94,0.4)]' : 'bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 border border-rose-500/30'} active:scale-90 transition-all rounded-full shadow-lg backdrop-blur-md`}
                               >
                                 <Heart className={`w-6 h-6 ${currentStory.reactions && currentStory.reactions[user.uid] ? 'fill-white' : 'fill-rose-500'}`} />
                               </button>
                            </div>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="flex items-center justify-center">
                        {/* Eye Viewer Count */}
                        <button 
                          onClick={(e) => { e.stopPropagation(); setShowViewers(true); }}
                          className="flex flex-col items-center gap-1.5 group"
                        >
                          <div className="w-14 h-14 glass flex items-center justify-center text-white rounded-2xl group-hover:bg-white/10 transition-all border border-white/10 shadow-lg">
                            <Eye className="w-7 h-7" />
                          </div>
                          <span className="text-xs text-white/80 font-black uppercase tracking-widest drop-shadow-md">
                            {(currentStory.viewedBy?.length || 0)} مشاهدة
                          </span>
                        </button>
                      </div>
                    )}
                  </div>
                  {/* Viewers Sliding Panel Inside Viewer */}
                  <AnimatePresence>
                    {showViewers && (
                      <motion.div 
                        initial={{ y: '100%' }}
                        animate={{ y: 0 }}
                        exit={{ y: '100%' }}
                        transition={{ type: 'spring', damping: 25, stiffness: 200 }}
                        className="absolute bottom-0 left-0 right-0 z-[400] bg-slate-900/95 backdrop-blur-xl rounded-t-[2.5rem] h-[70%] max-h-[70%] flex flex-col p-6 pb-safe shadow-[0_-20px_50px_rgba(0,0,0,0.5)] border-t border-white/10"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="w-12 h-1.5 bg-slate-600 rounded-full mx-auto mb-6 flex-shrink-0 cursor-pointer" onClick={() => setShowViewers(false)}></div>
                        <div className="flex items-center justify-between mb-6 flex-shrink-0">
                          <h3 className="text-xl font-black text-white tracking-tight">من شاهد الحالة</h3>
                          <span className="px-3 py-1 bg-white/10 rounded-full text-xs font-black text-white">{viewersData.length}</span>
                        </div>
                        
                        <div className="flex-1 overflow-y-auto space-y-3 custom-scrollbar pr-2 pb-10">
                          {(() => {
                            const currentStory = activeGroupIndex !== null ? groupedStories[activeGroupIndex]?.stories[activeStoryIndex] : null;
                            return viewersData.length > 0 ? viewersData.map(viewer => (
                              <div key={viewer.id} className="flex items-center gap-4 group p-3 rounded-2xl bg-white/5 hover:bg-white/10 transition-all border border-white/5">
                                <img 
                                  src={getAvatarUrl(viewer.photoURL, viewer.displayName)} 
                                  className="w-12 h-12 rounded-[18px] object-cover shadow-lg" 
                                  alt="" 
                                />
                                <div className="flex-1">
                                  <p className="text-sm font-black text-white tracking-tight">{viewer.displayName}</p>
                                  <p className="text-[10px] text-brand-400 font-bold uppercase tracking-widest mt-0.5">{viewer.status === 'online' ? 'متصل الآن' : 'شاهد الحالة'}</p>
                                </div>
                                {currentStory?.reactions?.[viewer.id] && (
                                  <div className="text-2xl animate-bounce bg-white/5 p-2 rounded-xl border border-white/10">
                                    {currentStory.reactions[viewer.id]}
                                  </div>
                                )}
                              </div>
                            )) : (
                              <div className="flex flex-col items-center justify-center py-12 text-center h-full">
                                <div className="w-16 h-16 bg-white/5 rounded-full flex items-center justify-center mb-4 border border-white/10 shadow-xl">
                                  <Clock className="w-8 h-8 text-slate-500" />
                                </div>
                                <p className="text-white font-bold">لا يوجد مشاهدات بعد</p>
                                <p className="text-[10px] text-slate-400 uppercase tracking-widest mt-1">سيظهر هنا الأشخاص الذين يشاهدون القصة</p>
                              </div>
                            );
                          })()}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>

                </div>
              );
            })()}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Delete Confirmation Modal */}
      <AnimatePresence>
        {showDeleteConfirm && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[2000] bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-4 pointer-events-auto"
          >
            <motion.div 
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.9, y: 20 }}
              className="bg-slate-900 w-full max-w-sm rounded-[2rem] overflow-hidden border border-slate-800 shadow-2xl p-8 text-center"
            >
              <div className="w-20 h-20 bg-rose-500/10 rounded-full flex items-center justify-center mx-auto mb-6">
                <Trash2 className="w-10 h-10 text-rose-500" />
              </div>
              <h3 className="text-xl font-bold text-white mb-2">حذف الحالة؟</h3>
              <p className="text-slate-400 mb-8">هل أنت متأكد من رغبتك في حذف هذه الحالة؟ لا يمكن التراجع عن هذا الإجراء.</p>
              <div className="flex gap-3">
                <button 
                  onClick={() => {
                    setShowDeleteConfirm(false);
                    setStoryToDelete(null);
                  }}
                  className="flex-1 py-3 bg-slate-800 text-white rounded-xl font-bold hover:bg-slate-700 transition-colors"
                >
                  إلغاء
                </button>
                <button 
                  onClick={confirmDelete}
                  className="flex-1 py-3 bg-rose-500 text-white rounded-xl font-bold hover:bg-rose-600 transition-colors shadow-lg shadow-rose-500/20"
                >
                  حذف
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
