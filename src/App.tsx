/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState, useRef, Suspense, lazy } from 'react';
import { HashRouter as Router, Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { onAuthStateChanged, User } from 'firebase/auth';
import { doc, getDoc, collection, query, where, onSnapshot, orderBy, limit } from 'firebase/firestore';
import { ref, onValue, onDisconnect, set, serverTimestamp as rtdbServerTimestamp } from 'firebase/database';
import { auth, db, rtdb } from './firebase';
import { ThemeProvider, useTheme } from './ThemeContext';
import { CallProvider } from './CallContext';
import { UploadProvider } from './UploadContext';
import { ModalProvider } from './ModalContext';
import Layout from './components/Layout';
import { ErrorBoundary } from './components/ErrorBoundary';
import { useAndroidBridge } from './hooks/useAndroidBridge';
import NotificationManager from './components/NotificationManager';
import { toast } from './utils/toast';
import { SOUNDS, playSound } from './utils/sounds';
import { Shield, Clock, LogOut } from 'lucide-react';
import { useCallStore } from './store/callStore';

// Lazy loading pages for Code Splitting
const Login = lazy(() => import('./pages/Login'));
const Chats = lazy(() => import('./pages/Chats'));
const ChatDetail = lazy(() => import('./pages/ChatDetail'));
const Network = lazy(() => import('./pages/Network'));
const Groups = lazy(() => import('./pages/Groups'));
const GroupDetail = lazy(() => import('./pages/GroupDetail'));
const JoinGroup = lazy(() => import('./pages/JoinGroup'));
const Stories = lazy(() => import('./pages/Stories'));
const Calls = lazy(() => import('./pages/Calls'));
const CallScreen = lazy(() => import('./pages/CallScreen'));
const CompleteProfile = lazy(() => import('./pages/CompleteProfile'));
const AdminDashboard = lazy(() => import('./pages/AdminDashboard'));
const SettingsHub = lazy(() => import('./pages/settings/SettingsHub'));
const EditProfileSettings = lazy(() => import('./pages/settings/EditProfileSettings'));
const ThemeSettings = lazy(() => import('./pages/settings/ThemeSettings'));
const FontSettings = lazy(() => import('./pages/settings/FontSettings'));
const PrivacySettings = lazy(() => import('./pages/settings/PrivacySettings'));
const UISettings = lazy(() => import('./pages/settings/UISettings'));

function PageLoader() {
  return (
    <div className="flex-1 flex flex-col items-center justify-center min-h-[50vh] bg-transparent">
      <div className="w-8 h-8 rounded-full border-t-2 border-r-2 border-brand-500 animate-spin"></div>
    </div>
  );
}

function WaitingApproval({ user }: { user: User }) {
  return (
    <div className="min-h-screen-dynamic bg-[#05070a] flex flex-col items-center justify-center p-6 text-center" dir="rtl">
      <div className="w-24 h-24 bg-amber-500/10 rounded-full flex items-center justify-center mb-8 animate-pulse border border-amber-500/20">
        <Clock className="w-12 h-12 text-amber-500" />
      </div>
      <h1 className="text-3xl font-black text-white mb-4">حسابك قيد المراجعة</h1>
      <p className="text-slate-400 max-w-md mb-8 leading-relaxed">
        شكراً لانضمامك إلينا! حسابك حالياً بانتظار موافقة المسؤول. سنقوم بتفعيل حسابك في أقرب وقت ممكن. يرجى المحاولة لاحقاً.
      </p>
      <div className="flex flex-col gap-4 w-full max-w-xs">
        <button 
          onClick={() => window.location.reload()}
          className="w-full py-4 bg-brand-500 text-slate-950 rounded-2xl font-black hover:bg-brand-400 transition-all"
        >
          تحديث الحالة
        </button>
        <button 
          onClick={() => auth.signOut()}
          className="w-full py-4 bg-slate-900 text-slate-400 border border-white/5 rounded-2xl font-bold hover:bg-slate-800 transition-all flex items-center justify-center gap-2"
        >
          <LogOut className="w-5 h-5" />
          تسجيل الخروج
        </button>
      </div>
    </div>
  );
}

function Presence({ user }: { user: User | null }) {
  useEffect(() => {
    if (!user) return;

    const userStatusDatabaseRef = ref(rtdb, `/status/${user.uid}`);
    const connectedRef = ref(rtdb, '.info/connected');

    const unsubscribe = onValue(connectedRef, (snapshot) => {
      if (snapshot.val() === false) {
        return;
      }

      onDisconnect(userStatusDatabaseRef).set({
        state: 'offline',
        last_changed: rtdbServerTimestamp(),
      }).then(() => {
        set(userStatusDatabaseRef, {
          state: 'online',
          last_changed: rtdbServerTimestamp(),
        });
      });
    });

    return () => unsubscribe();
  }, [user]);

  return null;
}

function BackgroundSync({ user, isApproved }: { user: User | null, isApproved?: boolean }) {
  useEffect(() => {
    if (!user || !isApproved) return;

    // By attaching listeners here at the root level, Firestore caches the results in IndexedDB.
    // When inner pages try to fetch the identical query, it loads instantly from cache.

    // 1. Sync Friends List
    const qFriends = query(collection(db, `friends/${user.uid}/userFriends`));
    const unsubFriends = onSnapshot(qFriends, () => {}, (e) => console.log('BgSync friends error', e));

    // 2. Sync Incoming Friend Requests
    const qReq = query(
      collection(db, 'friendRequests'),
      where('toUserId', '==', user.uid)
    );
    const unsubReq = onSnapshot(qReq, () => {}, (e) => console.log('BgSync req error', e));

    // 3. Sync Sent Friend Requests
    const qSent = query(
      collection(db, 'friendRequests'),
      where('fromUserId', '==', user.uid)
    );
    const unsubSent = onSnapshot(qSent, () => {}, (e) => console.log('BgSync sent error', e));

    // 4. Sync Stories
    const qStories = query(
      collection(db, 'stories'),
      where('viewerIds', 'array-contains', user.uid)
    );
    const unsubStories = onSnapshot(qStories, () => {}, (e) => console.log('BgSync stories error', e));

    // 5. Sync Calls collection for the Calls page
    const qCalls = query(
      collection(db, 'calls'), // Matches Calls.tsx query
      where('participants', 'array-contains', user.uid)
      // Note: Ordering in client (in Calls.tsx) rather than via index to match their query
    );
    const unsubCalls = onSnapshot(qCalls, () => {}, (e) => console.log('BgSync calls error', e));

    return () => {
      unsubFriends();
      unsubReq();
      unsubSent();
      unsubStories();
      unsubCalls();
    };
  }, [user, isApproved]);

  return null;
}

function NotificationListener({ user, isApproved }: { user: User | null, isApproved?: boolean }) {
  const location = useLocation();
  const initialLoadRef = useRef(true);
  const previousChatsRef = useRef<Record<string, any>>({});

  useEffect(() => {
    try {
      if (user && typeof window !== 'undefined' && 'Notification' in window && window.Notification && Notification.permission === 'default') {
        Notification.requestPermission().catch(() => {});
      }
    } catch (e) {
      console.warn("Notification error:", e);
    }
  }, [user]);

  useEffect(() => {
    if (!user || !isApproved) return;

    const q = query(
      collection(db, 'chats'),
      where('participants', 'array-contains', user.uid)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      if (initialLoadRef.current) {
        snapshot.docs.forEach(doc => {
          previousChatsRef.current[doc.id] = doc.data();
        });
        initialLoadRef.current = false;
        return;
      }

      snapshot.docChanges().forEach((change) => {
        if (change.type === 'modified') {
          const chatData = change.doc.data();
          const prevData = previousChatsRef.current[change.doc.id];
          
          // Check if there's a new message and it's not from the current user
          if (
            chatData.lastMessageTime?.toMillis() !== prevData?.lastMessageTime?.toMillis() &&
            chatData.lastMessageSenderId !== user.uid
          ) {
            // Check if we are currently in this chat
            const isCurrentlyInChat = location.pathname === `/chats/${change.doc.id}`;
            
            if (!isCurrentlyInChat) {
              // Play notification sound
              if (window.Android && typeof window.Android.playSound === 'function') {
                window.Android.playSound('message');
              } else {
                playSound(SOUNDS.newMessage);
              }
              
              // Show native notification if hidden
              if (document.visibilityState === 'hidden' && Notification.permission === 'granted') {
                new Notification('رسالة جديدة', {
                  body: chatData.lastMessage || 'مرفق',
                  icon: '/logo.png' // Assuming there is a logo
                });
              }

              // Show toast
              toast.success(`رسالة جديدة: ${chatData.lastMessage || 'مرفق'}`, {
                position: 'top-center',
                style: {
                  background: '#1e293b',
                  color: '#fff',
                  borderRadius: '16px',
                  border: '1px solid rgba(255,255,255,0.1)',
                  direction: 'rtl'
                },
                icon: '💬'
              });
            }
          }
          previousChatsRef.current[change.doc.id] = chatData;
        } else if (change.type === 'added') {
          previousChatsRef.current[change.doc.id] = change.doc.data();
        }
      });
    }, (error) => {
      console.error('NotificationListener Firestore error:', error);
    });

    return () => unsubscribe();
  }, [user, location.pathname, isApproved]);

  return null;
}

function ThemeLoader({ user }: { user: User | null }) {
  const { setTheme } = useTheme();

  useEffect(() => {
    if (user) {
      const fetchTheme = async () => {
        try {
          const { get, ref } = await import('firebase/database');
          const snapshot = await get(ref(rtdb, `users/${user.uid}/theme`));
          
          if (snapshot.exists()) {
            const dbTheme = snapshot.val();
            const localTheme = localStorage.getItem('jojo-theme');
            if (localTheme && localTheme.includes('delta') && (dbTheme === 'dark' || dbTheme === 'whatsapp-aero')) {
              setTheme(localTheme as any);
            } else {
              setTheme(dbTheme);
            }
          } else {
            // Fallback: check Firestore if RTDB doesn't have it (migration)
            const docRef = doc(db, 'users', user.uid);
            const docSnap = await getDoc(docRef);
            if (docSnap.exists()) {
              const data = docSnap.data();
              if (data.theme) {
                const { set: rtdbSet } = await import('firebase/database');
                rtdbSet(ref(rtdb, `users/${user.uid}/theme`), data.theme); // Migrate it
                
                const localTheme = localStorage.getItem('jojo-theme');
                if (localTheme && localTheme.includes('delta') && (data.theme === 'dark' || data.theme === 'whatsapp-aero')) {
                  setTheme(localTheme as any);
                } else {
                  setTheme(data.theme);
                }
              }
            }
          }
        } catch (error) {
          console.error('Error fetching theme:', error);
        }
      };
      fetchTheme();
    }
  }, [user, setTheme]);

  return null;
}

function FCMListenerWrapper() {
  const navigate = useNavigate();
  const location = useLocation();
  const pendingDataRef = useRef<any>(null);
  const setIncomingCall = useCallStore((state) => state.setIncomingCall);
  const clearIncomingCall = useCallStore((state) => state.clearIncomingCall);

  useEffect(() => {
    // @ts-ignore
    window.onFCMDataReceived = (data: any) => {
      console.log('[React] FCM Data received:', data);
      
      if (!navigate) {
        pendingDataRef.current = data;
        return;
      }
      handleFCMData(data);
    };

    if (pendingDataRef.current) {
      handleFCMData(pendingDataRef.current);
      pendingDataRef.current = null;
    }

    return () => {
      // @ts-ignore
      delete window.onFCMDataReceived;
    };
  }, [navigate, location.pathname]);

  const handleFCMData = (data: any) => {
    const currentPath = location.pathname;

    switch (data.type) {
      // تم إلغاء توجيه المكالمات لأن Java ستفتح CallActivity تلقائياً

      case 'message':
      case 'new_message':
      case 'quick_reply': {
        const chatId = data.chatId || data.chat_id;
        if (!chatId) return;
        if (currentPath === `/chats/${chatId}`) return;
        navigate(`/chats/${chatId}`, { replace: true });
        break;
      }

      case 'cancel_call': {
        // يمكن استخدامه لإغلاق أي مؤشرات في الواجهة
        break;
      }

      default:
        console.log('[React] Unknown FCM data type:', data.type);
    }
  };

  return null;
}

function AndroidBridgeInitializer() {
  useAndroidBridge();
  return null;
}

function ViewportFixer() {
  useEffect(() => {
    const handleFocusOut = () => {
      // Small timeout to allow keyboard to fully close before checking
      setTimeout(() => {
        if (
          document.activeElement?.tagName !== 'INPUT' && 
          document.activeElement?.tagName !== 'TEXTAREA'
        ) {
          window.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
          if (document.body) document.body.scrollTop = 0;
          if (document.documentElement) document.documentElement.scrollTop = 0;
        }
      }, 150);
    };

    window.addEventListener('focusout', handleFocusOut);
    return () => {
      window.removeEventListener('focusout', handleFocusOut);
    };
  }, []);
  return null;
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [userDoc, setUserDoc] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (window.Android) {
      document.body.classList.add('is-android');
    }
  }, []);

  useEffect(() => {
    let unsubDoc: (() => void) | undefined;
    
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      console.log("Auth state changed:", currentUser?.uid);
      
      if (currentUser) {
        setUser(currentUser);
        
        // Start listening to user document
        unsubDoc = onSnapshot(doc(db, 'users', currentUser.uid), (docSnap) => {
          if (docSnap.exists()) {
            const data = docSnap.data();
            setUserDoc(data);
            
            if (data.status === 'blocked') {
                auth.signOut();
                toast.error('تم حظر حسابك بقرار من الإدارة.');
                return;
            }
          } else {
            console.warn("User document does not exist for:", currentUser.uid);
            setUserDoc({ 
              uid: currentUser.uid,
              email: currentUser.email,
              profileCompleted: false,
              approved: false
            });
          }
          setLoading(false);
        }, (error) => {
          console.error("Firestore snapshot error:", error);
          if (error.code === 'permission-denied') {
            setLoading(false);
          }
        });
      } else {
        // Only clear user if we are actually online and auth says no user
        // This prevents flickering to login during a tunnel/network drop
        if (navigator.onLine) {
          setUser(null);
          setUserDoc(null);
          setLoading(false);
        }
        if (unsubDoc) unsubDoc();
      }
    });
    
    return () => {
      unsubscribe();
      if (unsubDoc) unsubDoc();
    };
  }, []);

  const isAdminEmail = (email: string | null | undefined) => {
    return email === 'goonow0123@gmail.com' || email === 'aar55036@gmail.com' || email === 'admin@jojo.app';
  };

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-950 text-slate-50 loading-screen">
        <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-brand-500"></div>
      </div>
    );
  }

  const isUserApproved = userDoc?.approved === true || userDoc?.role === 'admin' || isAdminEmail(user?.email);

  return (
    <ErrorBoundary>
      <ThemeProvider>
        <ModalProvider>
          <UploadProvider>
            <Presence user={user} />
            <ThemeLoader user={user} />
            <ViewportFixer />
            <Router>
              <AndroidBridgeInitializer />
              <FCMListenerWrapper />
              <NotificationListener user={user} isApproved={isUserApproved} />
              <BackgroundSync user={user} isApproved={isUserApproved} />
              <NotificationManager />
              <Suspense fallback={<PageLoader />}>
                <Routes>
                  <Route path="/login" element={!user ? <Login /> : <Navigate to="/" />} />
                  <Route path="/complete-profile" element={user && userDoc?.profileCompleted === false ? <CompleteProfile /> : <Navigate to="/" />} />
                  <Route path="/admin" element={isUserApproved && (userDoc?.role === 'admin' || isAdminEmail(user?.email)) ? <AdminDashboard /> : <Navigate to="/login" />} />
                  
                  {/* Protected Routes */}
                  <Route element={user ? (
                    !userDoc ? (
                      <PageLoader />
                    ) : (
                      (!isUserApproved) ? <WaitingApproval user={user} /> :
                      userDoc?.profileCompleted === false ? <Navigate to="/complete-profile" /> :
                      <CallProvider user={user}>
                        <Layout user={user} />
                      </CallProvider>
                    )
                  ) : <Navigate to="/login" />}>
                    <Route path="/" element={<Chats user={user!} />} />
                    <Route path="/calls" element={<Calls user={user!} />} />
                    <Route path="/call/:roomId" element={<CallScreen />} />
                    <Route path="/stories" element={<Stories user={user!} />} />
                    <Route path="/chats/:chatId" element={<ChatDetail user={user!} />} />
                    <Route path="/groups" element={<Groups user={user!} />} />
                    <Route path="/groups/:groupId" element={<GroupDetail user={user!} />} />
                    <Route path="/join/:inviteCode" element={<JoinGroup user={user!} />} />
                    <Route path="/network" element={<Network user={user!} />} />
                    
                    {/* Settings Routes */}
                    <Route path="/profile" element={<SettingsHub user={user!} />} />
                    <Route path="/settings/profile" element={<EditProfileSettings user={user!} />} />
                    <Route path="/settings/themes" element={<ThemeSettings user={user!} />} />
                    <Route path="/settings/fonts" element={<FontSettings user={user!} />} />
                    <Route path="/settings/interfaces" element={<UISettings user={user!} />} />
                    <Route path="/settings/privacy" element={<PrivacySettings user={user!} />} />
                  </Route>
                </Routes>
              </Suspense>
            </Router>
          </UploadProvider>
        </ModalProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
