import { useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { auth, db, rtdb } from '../firebase';
import { enableNetwork, disableNetwork } from 'firebase/firestore';
import { goOnline, goOffline } from 'firebase/database';
import { notificationService } from '../services/notificationService';

declare global {
  interface Window {
    Android?: {
      // Auth & FCM
      onUserLoggedIn: (userId: string) => void;
      onUserLoggedOut: () => void;
      getCurrentUserId: () => string;
      getFCMToken: () => string;
      
      // Calls & Background Work
      startAudioCall: () => void;
      startVideoCall: () => void;
      endCall: () => void;
      toggleMute: () => void;
      toggleSpeaker: () => void;
      startNativeCall?: (roomId: string, targetUserId: string, callerName: string, callerAvatar: string, callType: string) => void;
      sendCallNotification: (userId: string, callerName: string, roomId: string, callType: string, avatarBase64: string) => void;
      cancelCallNotification: (userId: string) => void;
      isCallActive: () => boolean;
      isVideoCall: () => boolean;
      
      // Background Service Management (Matching Java signatures: 0 args)
      startForegroundService: () => void;
      stopForegroundService: () => void;
      acquireWakeLock: () => void;
      releaseWakeLock: () => void;
      
      // Notifications
      sendNotification: (userId: string, title: string, body: string, dataJson: string) => void;
      sendMessageNotification: (userId: string, senderName: string, messageText: string, chatId: string, avatarBase64: string) => void;
      
      // Audio & Sounds
      playSound: (soundName: string) => void;
      stopSound: (soundName: string) => void;
      stopAllSounds: () => void;
      getAvailableSounds: () => string;
      routeAudioToEarpiece: () => void;
      routeAudioToSpeaker: () => void;
      toggleAudioRoute: () => void;
      isEarpieceMode: () => boolean;
      setAudioVolume: (volume: number) => void;
      getMaxAudioVolume: () => number;
      getCurrentAudioVolume: () => number;
      
      // Permissions
      hasCameraPermission: () => boolean;
      hasMicrophonePermission: () => boolean;
      hasOverlayPermission: () => boolean;
      requestPermissions: () => void;
      requestOverlayPermission: () => void;
      
      // Utilities
      showToast: (message: string) => void;
      exitApp: () => void;
      vibrate: (duration: number) => void;
      downloadAndShare: (base64Data: string, fileName: string, mimeType: string) => void;
      shareText?: (text: string, title?: string) => void;
      onWebViewReady: () => void;
      
      // Legacy/Optional
      hasLocationPermission?: () => boolean;
      openSettings?: () => void;
      signInWithGoogle?: () => void;
      
      // New additions from MainActivity.java
      togglePermanentService?: (enable: boolean) => void;
      isPermanentServiceEnabled?: () => boolean;
      setStatusBarColor?: (color: string) => void;
      setNavigationBarColor?: (color: string) => void;
      setStatusBarLightIcons?: (light: boolean) => void;
      isNetworkAvailable?: () => boolean;
      checkNotificationStatus?: () => void;
      forceReconnect?: () => void;
      reconnectFirebase?: () => void;
      isSubscribedToTopic?: () => boolean;
      isLoggedIn?: () => boolean;
    };
    
    // Callbacks from Java to JS
    onAndroidBack?: () => boolean;
    onAppResume?: () => void;
    onAppPause?: () => void;
    onPermissionsGranted?: () => void;
    onAndroidReady?: () => void;
    onFCMDataReceived?: (data: any) => void;
    onPhoneStateChanged?: (state: number) => void;
    onCallPausedBySystem?: () => void;
    onCallStarted?: (empty: string, type: string) => void;
    onCallEnded?: () => void;
    onMuteChanged?: (isMuted: boolean) => void;
    onSpeakerChanged?: (isSpeakerOn: boolean) => void;
    onFCMTokenReceived?: (token: string) => void;
    onNetworkRestored?: () => void;
    onNetworkLost?: () => void;
    onForceReconnect?: () => void;
    onGoogleSignInSuccess?: (idToken: string) => void;
    onGoogleSignInError?: (errorMessage: string) => void;
  }
}

const requestNotificationPermission = async () => {
  if (window.Android && typeof window.Android.requestPermissions === 'function') {
    console.log('Requesting permissions via Android bridge...');
    window.Android.requestPermissions();
    // انتظار رد الصلاحية
    return new Promise<string>((resolve) => {
      const originalHandler = window.onPermissionsGranted;
      window.onPermissionsGranted = () => {
        if (originalHandler) originalHandler();
        console.log('Permissions granted');
        resolve('granted');
      };
      // في حال عدم الرد بعد 5 ثواني نعتبرها مرفوضة
      setTimeout(() => {
        console.log('Permission request timed out');
        resolve('denied');
      }, 5000);
    });
  } else {
    // بيئة متصفح عادية
    if (window.Notification) {
      try {
        const permission = await Notification.requestPermission();
        return permission;
      } catch (e) {
        return 'denied';
      }
    }
    return 'denied';
  }
};

const getFCMTokenWithRetry = (maxRetries = 10, delay = 1000): Promise<string> => {
  return new Promise((resolve, reject) => {
    let attempts = 0;
    const tryGetToken = () => {
      attempts++;
      console.log(`Attempt ${attempts} to get FCM token...`);
      
      if (window.Android && window.Android.getFCMToken) {
        const token = window.Android.getFCMToken();
        if (token && token !== '') {
          console.log('FCM Token obtained:', token);
          resolve(token);
          return;
        }
      }
      
      if (attempts < maxRetries) {
        setTimeout(tryGetToken, delay);
      } else {
        console.warn('Failed to get FCM token after retries');
        reject(new Error('Token not available'));
      }
    };
    tryGetToken();
  });
};

export function useAndroidBridge() {
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const initApp = async (user: any) => {
      // طلب صلاحية الإشعارات
      const permission = await requestNotificationPermission();
      console.log('Notification permission:', permission);
      
      if (window.Android) {
        if (user) {
          // Precise Login Reporting
          console.log('[Bridge] Notifying Android of login for UID:', user.uid);
          if (typeof window.Android.onUserLoggedIn === 'function') {
            window.Android.onUserLoggedIn(user.uid);
          }
          
          if (typeof window.Android.startForegroundService === 'function') {
            window.Android.startForegroundService(); // Keep app alive for calls/messages
          }
          
          try {
            const token = await getFCMTokenWithRetry();
            console.log('Registering existing FCM token:', token);
            notificationService.registerToken(user.uid, token);
          } catch (error) {
            console.error('FCM token error:', error);
          }
        } else {
          // Precise Logout Reporting
          console.log('[Bridge] Notifying Android of logout');
          if (typeof window.Android.onUserLoggedOut === 'function') {
            window.Android.onUserLoggedOut();
          }
          
          if (typeof window.Android.stopForegroundService === 'function') {
            window.Android.stopForegroundService();
          }
        }
      }
    };

    const unsubscribe = auth.onAuthStateChanged((user) => {
      initApp(user);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    // Handle Back Button
    window.onAndroidBack = () => {
      console.log('Back button pressed at:', location.pathname);
      
      // 1. If at Home or Login -> Exit App
      if (location.pathname === '/' || location.pathname === '/login') {
        if (window.Android && typeof window.Android.exitApp === 'function') {
          window.Android.exitApp();
          return true;
        }
        return false;
      }

      // 2. Internal Sub-pages (Inside) -> Main Pages (Outside)
      if (location.pathname.startsWith('/chats/')) {
        navigate('/');
        return true;
      }
      if (location.pathname.startsWith('/groups/')) {
        navigate('/groups');
        return true;
      }
      if (location.pathname.startsWith('/join/')) {
        navigate('/groups');
        return true;
      }

      // 3. Main/Outside pages -> Home (Main Tab)
      const outerPages = [
        '/calls', 
        '/stories', 
        '/groups', 
        '/network', 
        '/profile', 
        '/admin', 
        '/complete-profile'
      ];
      
      if (outerPages.includes(location.pathname)) {
        navigate('/');
        return true;
      }

      // Default fallback
      if (window.history.length > 1) {
        navigate(-1);
        return true;
      }

      return false;
    };

    // Handle App Resume
    window.onAppResume = async () => {
      console.log('App Resumed - Re-enabling Firebase network');
      // Give system a moment to stabilize network connection
      await new Promise(resolve => setTimeout(resolve, 500));
      try {
        goOnline(rtdb);
        enableNetwork(db);
        window.onForceReconnect?.();
      } catch (e) {
        console.error('Error reconnecting Firebase on resume:', e);
      }
    };

    // Handle App Pause
    window.onAppPause = () => {
      console.log('App Paused');
      // Request background persistence if a call is active (super strong lock compared to standard foreground service)
      if (window.Android && typeof window.Android.isCallActive === 'function' && window.Android.isCallActive()) {
        if (typeof window.Android.acquireWakeLock === 'function') {
          window.Android.acquireWakeLock();
        }
      }
    };

    // Handle Network Changes - Only re-enable, never forcefully disable
    const handleOnline = async () => {
      console.log('Network Online Event Detected');
      try {
        // Allow async stabilization
        await new Promise(resolve => setTimeout(resolve, 300));
        goOnline(rtdb);
        enableNetwork(db);
        console.log('✓ Firebase re-enabled after network restore');
      } catch (e) {
        console.warn('Network re-enable error (will auto-retry):', e);
      }
    };

    // Only listen for online event, do NOT manually disable on offline
    window.addEventListener('online', handleOnline);

    window.onNetworkRestored = async () => {
      console.log('Android: Network Restored Signal');
      await handleOnline();
    };

    window.onNetworkLost = () => {
      console.log('Android: Network Lost Signal (SDK will auto-handle offline)');
      // Do NOT call disableNetwork or goOffline here
      // Firebase SDK's internal state machine handles this far better
    };

    // Handle Emergency Reconnect
    window.onForceReconnect = async () => {
      console.log('Force Reconnect Triggered');
      try {
        await new Promise(resolve => setTimeout(resolve, 300));
        goOnline(rtdb);
        enableNetwork(db);
        console.log('✓ Force reconnect complete');
      } catch (e) {
        console.error('Error in force reconnect:', e);
      }
    };

    // Handle Permissions Granted
    window.onPermissionsGranted = () => {
      console.log('Permissions Granted by User');
    };

    // Handle Android Ready
    window.onAndroidReady = () => {
      console.log('Android Bridge Ready');
      if (window.Android && typeof window.Android.onWebViewReady === 'function') {
        window.Android.onWebViewReady();
      }
    };

    // Handle FCM Data
    window.onFCMDataReceived = (data) => {
      console.log('FCM Data Received:', data);
    };

    // Handle FCM Token
    window.onFCMTokenReceived = (token) => {
      console.log('FCM Token Received:', token);
      if (auth.currentUser) {
        notificationService.registerToken(auth.currentUser.uid, token);
      }
    };

    // Handle Call Callbacks
    window.onCallStarted = (empty, type) => {
      console.log('Call Started via Native:', type);
    };

    window.onCallEnded = () => {
      console.log('Call Ended via Native');
    };

    window.onMuteChanged = (isMuted) => {
      console.log('Mute Changed via Native:', isMuted);
    };

    window.onSpeakerChanged = (isSpeakerOn) => {
      console.log('Speaker Changed via Native:', isSpeakerOn);
    };

    window.onPhoneStateChanged = (state) => {
      console.log('Phone State Changed:', state);
    };

    window.onCallPausedBySystem = () => {
      console.log('Call Paused by System (Native Call)');
    };

    return () => {
      window.removeEventListener('online', handleOnline);
      delete window.onAndroidBack;
      delete window.onAppResume;
      delete window.onAppPause;
      delete window.onNetworkRestored;
      delete window.onNetworkLost;
      delete window.onForceReconnect;
      delete window.onPermissionsGranted;
      delete window.onAndroidReady;
      delete window.onFCMDataReceived;
      delete window.onFCMTokenReceived;
      delete window.onCallStarted;
      delete window.onCallEnded;
      delete window.onMuteChanged;
      delete window.onSpeakerChanged;
      delete window.onPhoneStateChanged;
      delete window.onCallPausedBySystem;
    };
  }, [navigate, location]);

  const checkPermission = (type: 'camera' | 'microphone' | 'overlay' | 'location'): boolean => {
    if (!window.Android) return true;
    
    switch (type) {
      case 'camera': return window.Android.hasCameraPermission();
      case 'microphone': return window.Android.hasMicrophonePermission();
      case 'overlay': return window.Android.hasOverlayPermission();
      case 'location': return true; // Add native check if available
      default: return true;
    }
  };

  const requestNativePermissions = () => {
    if (window.Android && typeof window.Android.requestPermissions === 'function') {
      window.Android.requestPermissions();
    }
  };

  const requestOverlayPermission = () => {
    if (window.Android && typeof window.Android.requestOverlayPermission === 'function') {
      window.Android.requestOverlayPermission();
    }
  };

  const openNativeSettings = () => {
    if (window.Android && typeof window.Android.openSettings === 'function') {
      window.Android.openSettings();
    }
  };

  const playNativeSound = (soundName: string) => {
    if (window.Android && typeof window.Android.playSound === 'function') {
      window.Android.playSound(soundName);
    }
  };

  const stopNativeSound = (soundName: string) => {
    if (window.Android && typeof window.Android.stopSound === 'function') {
      window.Android.stopSound(soundName);
    }
  };

  const stopAllNativeSounds = () => {
    if (window.Android && typeof window.Android.stopAllSounds === 'function') {
      window.Android.stopAllSounds();
    }
  };

  const vibrate = (duration: number = 50) => {
    if (window.Android && typeof window.Android.vibrate === 'function') {
      window.Android.vibrate(duration);
    }
  };

  const showToast = (message: string) => {
    if (window.Android && typeof window.Android.showToast === 'function') {
      window.Android.showToast(message);
    } else {
      console.log('Toast:', message);
    }
  };

  const shareFile = (base64: string, name: string, mime: string) => {
    if (window.Android && typeof window.Android.downloadAndShare === 'function') {
      window.Android.downloadAndShare(base64, name, mime);
    }
  };

  const shareText = async (text: string, title: string = '') => {
    try {
      if (window.Android && typeof window.Android.shareText === 'function') {
        window.Android.shareText(text, title);
      } else if (navigator.share) {
        await navigator.share({
          title: title,
          text: text,
        });
      } else {
        await navigator.clipboard.writeText(text);
        showToast('تم نسخ النص لأن نظام المشاركة غير مدعوم');
      }
    } catch (err) {
      console.error('Error sharing:', err);
    }
  };

  const sendNativeNotification = (userId: string, title: string, body: string, data: any) => {
    if (window.Android && typeof window.Android.sendNotification === 'function') {
      window.Android.sendNotification(userId, title, body, JSON.stringify(data));
    }
  };

  const routeAudioToEarpiece = () => {
    if (window.Android && typeof window.Android.routeAudioToEarpiece === 'function') {
      window.Android.routeAudioToEarpiece();
    }
  };

  const routeAudioToSpeaker = () => {
    if (window.Android && typeof window.Android.routeAudioToSpeaker === 'function') {
      window.Android.routeAudioToSpeaker();
    }
  };

  const toggleAudioRoute = () => {
    if (window.Android && typeof window.Android.toggleAudioRoute === 'function') {
      window.Android.toggleAudioRoute();
    }
  };

  const isEarpieceMode = () => {
    if (window.Android && typeof window.Android.isEarpieceMode === 'function') {
      return window.Android.isEarpieceMode();
    }
    return false;
  };

  const startForegroundService = () => {
    if (window.Android && typeof window.Android.startForegroundService === 'function') {
      window.Android.startForegroundService();
    }
  };

  const stopForegroundService = () => {
    if (window.Android && typeof window.Android.stopForegroundService === 'function') {
      window.Android.stopForegroundService();
    }
  };

  const acquireWakeLock = () => {
    if (window.Android && typeof window.Android.acquireWakeLock === 'function') {
      window.Android.acquireWakeLock();
    }
  };

  const releaseWakeLock = () => {
    if (window.Android && typeof window.Android.releaseWakeLock === 'function') {
      window.Android.releaseWakeLock();
    }
  };

  const startAudioCall = () => {
    if (window.Android && typeof window.Android.startAudioCall === 'function') {
      window.Android.startAudioCall();
    }
  };

  const startVideoCall = () => {
    if (window.Android && typeof window.Android.startVideoCall === 'function') {
      window.Android.startVideoCall();
    }
  };

  const endNativeCall = () => {
    if (window.Android && typeof window.Android.endCall === 'function') {
      window.Android.endCall();
    }
  };

  const toggleMute = () => {
    if (window.Android && typeof window.Android.toggleMute === 'function') {
      window.Android.toggleMute();
    }
  };

  const sendCallNotification = (userId: string, callerName: string, roomId: string, callType: string, avatarBase64?: string) => {
    if (window.Android && typeof window.Android.sendCallNotification === 'function') {
      window.Android.sendCallNotification(userId, callerName, roomId, callType, avatarBase64 || '');
    }
  };

  const cancelCallNotification = (userId: string) => {
    if (window.Android && typeof window.Android.cancelCallNotification === 'function') {
      window.Android.cancelCallNotification(userId);
    }
  };

  return { 
    checkPermission, 
    requestNativePermissions, 
    requestOverlayPermission,
    openNativeSettings,
    playNativeSound,
    stopNativeSound,
    stopAllNativeSounds,
    vibrate,
    showToast,
    shareFile,
    shareText,
    sendNativeNotification,
    routeAudioToEarpiece,
    routeAudioToSpeaker,
    toggleAudioRoute,
    isEarpieceMode,
    startForegroundService,
    stopForegroundService,
    acquireWakeLock,
    releaseWakeLock,
    startAudioCall,
    startVideoCall,
    endNativeCall,
    toggleMute,
    sendCallNotification,
    cancelCallNotification,
    isAndroid: !!window.Android 
  };
}
