import React, { createContext, useContext, useEffect, useState, useRef } from 'react';
import Peer, { MediaConnection } from 'peerjs';
import { User } from 'firebase/auth';
import { collection, addDoc, serverTimestamp, doc, updateDoc, getDoc } from 'firebase/firestore';
import { ref as rtdbRef, get } from 'firebase/database';
import { db, rtdb } from './firebase';
import { motion, AnimatePresence } from 'motion/react';
import { Phone, Video, Mic, MicOff, VideoOff, PhoneOff, Bell, Volume2, VolumeX, ShieldCheck, RotateCcw, Monitor, MonitorOff, User as UserIcon, Ban } from 'lucide-react';
import { toast } from './utils/toast';
import { useModal } from './ModalContext';
import { useAndroidBridge } from './hooks/useAndroidBridge';
import { notificationService } from './services/notificationService';
import { SOUNDS, playSound, stopAllSounds } from './utils/sounds';
import { getBase64FromUrl } from './utils/imageUtils';
import { useTheme } from './ThemeContext';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

type CallType = 'audio' | 'video';

type CallState = 
  | 'idle' 
  | 'calling' 
  | 'incoming' 
  | 'ringing' 
  | 'connecting' 
  | 'active' 
  | 'reconnecting' 
  | 'ended' 
  | 'missed' 
  | 'busy';

interface CallInfo {
  name: string;
  avatar: string;
  isVideo: boolean;
  chatId?: string;
  targetId?: string;
  isGroup?: boolean;
  groupId?: string;
  participants?: string[];
  callLogId?: string;
  senderId?: string;
  startTime?: number;
}

interface CallContextType {
  callUser: (targetId: string, isVideo: boolean, targetName: string, targetAvatar: string, chatId?: string) => void;
  callGroup: (groupId: string, groupName: string, groupAvatar: string, memberIds: string[]) => void;
  answerCall: () => void;
  rejectCall: () => void;
  endCall: () => void;
  callState: CallState;
  callInfo: CallInfo | null;
  activeCalls: Map<string, MediaConnection>;
  toggleMute: () => void;
  toggleVideo: () => void;
  toggleSpeaker: () => void;
  toggleScreenShare: () => Promise<void>;
  switchCamera: () => void;
  isMuted: boolean;
  isVideoOff: boolean;
  isSpeaker: boolean;
  isScreenSharing: boolean;
  duration: number;
}

const CallContext = createContext<CallContextType | undefined>(undefined);

// Proximity Handler Component
const ProximityShield = ({ active, isVideo, isSpeaker }: { active: boolean, isVideo: boolean, isSpeaker: boolean }) => {
  const [isNear, setIsNear] = useState(false);

  useEffect(() => {
    if (!active || isVideo || isSpeaker) {
      setIsNear(false);
      return;
    }

    let proximitySensor: any = null;
    
    // 1. Try Native Proximity Sensor API (Generic Sensor API)
    if ('ProximitySensor' in window) {
      try {
        // @ts-ignore
        proximitySensor = new window.ProximitySensor();
        proximitySensor.onreading = () => {
          setIsNear(proximitySensor.near);
        };
        proximitySensor.onerror = (event: any) => {
          console.warn('ProximitySensor error:', event.error.name);
        };
        proximitySensor.start();
      } catch (e) {
        console.warn('ProximitySensor init failed:', e);
      }
    }

    // 2. Fallback: Device Orientation (Detecting phone at ear verticality)
    const handleOrientation = (event: DeviceOrientationEvent) => {
      if (isVideo || isSpeaker) return;
      
      const { beta, gamma } = event; // beta: -180 to 180 (front/back), gamma: -90 to 90 (left/right)
      
      // If phone is near vertical (beta > 70 or beta < -70) and roughly flat against ear (gamma near 0)
      const isVertical = beta !== null && (Math.abs(beta) > 75);
      const isSideWay = gamma !== null && (Math.abs(gamma) < 20);
      
      if (isVertical && isSideWay) {
        // Note: This is an approximation. Reliable proximity needs native support.
        // We'll only use this if native ProximitySensor is missing.
        if (!proximitySensor) {
          setIsNear(true);
        }
      } else if (!proximitySensor) {
        setIsNear(false);
      }
    };

    if (!proximitySensor) {
      window.addEventListener('deviceorientation', handleOrientation);
    }

    return () => {
      if (proximitySensor) {
        try { proximitySensor.stop(); } catch(e) {}
      }
      window.removeEventListener('deviceorientation', handleOrientation);
    };
  }, [active, isVideo, isSpeaker]);

  return (
    <AnimatePresence>
      {isNear && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          style={{ zIndex: 99999 }}
          className="fixed inset-0 bg-black flex flex-col items-center justify-center p-6 text-center"
        >
          <div className="w-16 h-1 w-16 bg-slate-800 rounded-full mb-4 animate-pulse" />
          <p className="text-slate-500 text-sm font-medium">المكالمة جارية عبر السماعة الداخلية</p>
          <p className="text-slate-600 text-xs mt-2">أبعد الهاتف عن أذنك لتشغيل الشاشة</p>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export function CallProvider({ children, user }: { children: React.ReactNode, user: User }) {
  const { theme, uiPrefs } = useTheme();
  const isNeumorphic = theme?.startsWith('neumorphic');

  const [peer, setPeer] = useState<Peer | null>(null);
  const peerRef = useRef<Peer | null>(null);
  const { showAlert } = useModal();
  const { 
    checkPermission, 
    requestNativePermissions, 
    isAndroid,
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
    toggleMute: toggleNativeMute,
    sendCallNotification,
    cancelCallNotification,
    playNativeSound,
    stopNativeSound,
    stopAllNativeSounds,
    vibrate
  } = useAndroidBridge();

  const [incomingCall, setIncomingCall] = useState<MediaConnection | null>(null);
  const [activeCalls, setActiveCalls] = useState<Map<string, MediaConnection>>(new Map());
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStreams, setRemoteStreams] = useState<Map<string, MediaStream>>(new Map());
  const [remotePeerIds, setRemotePeerIds] = useState<Set<string>>(new Set());
  
  const [isMuted, setIsMuted] = useState(false);
  const [isVideoOff, setIsVideoOff] = useState(false);
  const [isSpeaker, setIsSpeaker] = useState(false);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [earpieceId, setEarpieceId] = useState<string | null>(null);
  const [showControls, setShowControls] = useState(true);
  const controlsTimeoutRef = useRef<any>(null);
  
  const [callState, setCallState] = useState<CallState>('idle');
  const [callInfo, setCallInfo] = useState<CallInfo | null>(null);
  const [currentCallLogId, setCurrentCallLogId] = useState<string | null>(null);
  const [duration, setDuration] = useState(0);
  const isTargetOfflineRef = useRef(false);
  const isInitializing = useRef(false);
  const retryCount = useRef(0);
  const maxRetries = 100; // Increased massively for mobile sleep/wake resilience

  const [isTargetOffline, setIsTargetOffline] = useState(false);
  const durationIntervalRef = useRef<any>(null);
  const ringtoneRef = useRef<HTMLAudioElement | null>(null);
  const callInfoRef = useRef<CallInfo | null>(null);
  const callTimeoutRef = useRef<any>(null);

  useEffect(() => {
    if (callState === 'active' && isAndroid) {
      startForegroundService();
      acquireWakeLock();
    } else if (callState === 'idle' && isAndroid) {
      stopForegroundService();
      releaseWakeLock();
    }
  }, [callState, isAndroid]);

  useEffect(() => {
    callInfoRef.current = callInfo;
  }, [callInfo]);

  const logCall = async (type: 'voice' | 'video', status: CallState | 'started' | 'completed' | 'missed' | 'busy' | 'ended', callDuration?: number, infoOverride?: any) => {
    const info = infoOverride || callInfoRef.current;
    if (!info?.chatId || !user) return null;
    try {
      let text = '';
      if (status === 'started') {
        text = type === 'video' ? 'بدأ مكالمة فيديو' : 'بدأ مكالمة صوتية';
      } else if (status === 'missed') {
        text = type === 'video' ? 'مكالمة فيديو فائتة' : 'مكالمة صوتية فائتة';
      } else if (status === 'busy') {
        text = 'المستقبل مشغول حالياً';
      } else if (status === 'ended' || status === 'completed') {
        text = `${type === 'video' ? 'مكالمة فيديو' : 'مكالمة صوتية'} (${formatDuration(callDuration || 0)})`;
      } else {
        text = 'تم إنهاء المكالمة';
      }

      // 1. Log to chat messages
      await addDoc(collection(db, `chats/${info.chatId}/messages`), {
        senderId: user.uid,
        text,
        type: 'call',
        callType: type,
        callStatus: status,
        duration: callDuration || 0,
        createdAt: serverTimestamp()
      });

      // 2. Log to root 'calls' collection for unified history
      if (status === 'started') {
        const callDoc = await addDoc(collection(db, 'calls'), {
          participants: info.participants || [user.uid, info.targetId].filter(Boolean),
          senderId: user.uid,
          receiverId: info.targetId || null,
          chatId: info.chatId,
          isGroup: info.isGroup || false,
          groupId: info.groupId || null,
          callType: type,
          callStatus: 'ongoing',
          duration: 0,
          isVideo: type === 'video',
          createdAt: serverTimestamp()
        });
        setCurrentCallLogId(callDoc.id);
        return callDoc.id;
      } else {
        const logId = currentCallLogId || info.callLogId;
        if (logId) {
          // Update existing call log
          await updateDoc(doc(db, 'calls', logId), {
            callStatus: status,
            duration: callDuration || 0,
            endedAt: serverTimestamp()
          });
        } else if (status === 'missed') {
          // Log missed call directly if it's an incoming one that was missed
          await addDoc(collection(db, 'calls'), {
            participants: info.participants || [user.uid, info.targetId].filter(Boolean),
            senderId: info.senderId || info.targetId || null,
            receiverId: user.uid,
            chatId: info.chatId,
            isGroup: info.isGroup || false,
            groupId: info.groupId || null,
            callType: type,
            callStatus: 'missed',
            duration: 0,
            isVideo: type === 'video',
            createdAt: serverTimestamp()
          });
        }
      }
    } catch (err) {
      console.error('Error logging call:', err);
    }
    return null;
  };

  const playCallEndedSound = () => {
    playSound(SOUNDS.callEnded);
  };

  useEffect(() => {
    // Try to find earpiece device
    const findEarpiece = async () => {
      try {
        if (navigator.mediaDevices && navigator.mediaDevices.enumerateDevices) {
          const devices = await navigator.mediaDevices.enumerateDevices();
          const audioOutputs = devices.filter(device => device.kind === 'audiooutput');
          const earpiece = audioOutputs.find(d => 
            d.label.toLowerCase().includes('earpiece') || 
            d.label.toLowerCase().includes('internal') ||
            d.label.toLowerCase().includes('receiver')
          );
          if (earpiece) {
            setEarpieceId(earpiece.deviceId);
          }
        }
      } catch (err) {
        console.warn('Error enumerating devices:', err);
      }
    };
    findEarpiece();
  }, []);

  const currentSoundSigRef = useRef<string>('');

  useEffect(() => {
    // 1. Audio Routing - Separated from Sound Playback
    if (isAndroid) {
      if (callState === 'idle') {
        routeAudioToSpeaker();
      } else {
        if (isSpeaker) {
          routeAudioToSpeaker();
        } else {
          routeAudioToEarpiece();
        }
      }
    }
  }, [callState, isSpeaker, isAndroid]);

  useEffect(() => {
    // 2. Sound Playback - Prevent re-triggering for the same sound state
    if (callState === 'incoming' || callState === 'calling') {
      let audioUrl = '';
      let nativeSound = '';
      
      if (callState === 'incoming') {
        audioUrl = SOUNDS.incomingCall;
        nativeSound = 'incoming';
      } else {
        audioUrl = isTargetOffline ? SOUNDS.offlineCall : SOUNDS.outgoingCall;
        nativeSound = isTargetOffline ? 'offline' : 'outgoing';
      }
      
      if (isAndroid) {
        if (currentSoundSigRef.current !== nativeSound) {
          stopAllNativeSounds();
          stopNativeSound('incoming');
          stopNativeSound('outgoing');
          stopNativeSound('offline');
          playNativeSound(nativeSound);
          currentSoundSigRef.current = nativeSound;
        }
      } else {
        const sinkId = (callState === 'calling' && !isSpeaker) ? (earpieceId || 'default') : 'default';
        const signature = `${audioUrl}_${sinkId}`;
        
        if (currentSoundSigRef.current !== signature) {
          if (ringtoneRef.current) {
            try {
              ringtoneRef.current.pause();
              ringtoneRef.current.src = "";
            } catch (e) {}
            ringtoneRef.current = null;
          }
          ringtoneRef.current = playSound(audioUrl, true, sinkId);
          currentSoundSigRef.current = signature;
        }
      }
    } else {
      // Stopped states
      if (currentSoundSigRef.current !== '') {
        if (isAndroid) {
          stopAllNativeSounds();
          stopNativeSound('incoming');
          stopNativeSound('outgoing');
          stopNativeSound('offline');
        }
        if (ringtoneRef.current) {
          try {
            ringtoneRef.current.pause();
            ringtoneRef.current.src = "";
          } catch (e) {}
          ringtoneRef.current = null;
        }
        currentSoundSigRef.current = '';
      }
    }
  }, [callState, isTargetOffline, isSpeaker, isAndroid, earpieceId]);

  useEffect(() => {
    if (isAndroid) {
      window.onCallStarted = (isVideo) => {
        console.log('Native Call Started:', isVideo);
        setCallState('active');
      };
      window.onCallEnded = () => {
        console.log('Native Call Ended');
        endCall(false);
      };
      window.onMuteChanged = (muted) => {
        setIsMuted(muted);
      };
      window.onSpeakerChanged = (speakerOn) => {
        setIsSpeaker(speakerOn);
      };
      window.onCallPausedBySystem = () => {
        console.log('Call paused by system');
        if (localStream) {
          localStream.getTracks().forEach(t => t.enabled = false);
        }
      };
    }

    return () => {
      delete window.onCallStarted;
      delete window.onCallEnded;
      delete window.onMuteChanged;
      delete window.onSpeakerChanged;
      delete window.onCallPausedBySystem;
    };
  }, [isAndroid, localStream]);

  const localVideoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (callState === 'active') {
      setDuration(0);
      durationIntervalRef.current = setInterval(() => {
        setDuration(prev => prev + 1);
      }, 1000);
      
      if (callInfo?.isVideo) {
        resetControlsTimeout();
      }
    } else {
      if (durationIntervalRef.current) {
        clearInterval(durationIntervalRef.current);
      }
      if (controlsTimeoutRef.current) {
        clearTimeout(controlsTimeoutRef.current);
      }
      setShowControls(true);
    }
    return () => {
      if (durationIntervalRef.current) clearInterval(durationIntervalRef.current);
      if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
    };
  }, [callState, callInfo?.isVideo]);

  const resetControlsTimeout = () => {
    if (!callInfo?.isVideo) return;
    setShowControls(true);
    if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
    controlsTimeoutRef.current = setTimeout(() => {
      if (callState === 'active') {
        setShowControls(false);
      }
    }, 5000);
  };

  const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  useEffect(() => {
    if (!user?.uid) return;
    
    let isMounted = true;
    let peerInitTimeout: any = null;
    let heartbeatInterval: any = null;
    const sessionId = Math.random().toString(36).substring(2, 8);
    const peerId = `${user.uid}_${sessionId}`;

    // Reset retry count on user change
    retryCount.current = 0;

    const initPeer = async () => {
      if (!isMounted || !user?.uid) return;
      if (isInitializing.current) return;
      
      // Stop any existing heartbeat and timeouts
      if (heartbeatInterval) clearInterval(heartbeatInterval);
      if (peerInitTimeout) clearTimeout(peerInitTimeout);

      if (peerRef.current && !peerRef.current.destroyed) {
        try {
          peerRef.current.destroy();
        } catch (e) {}
        peerRef.current = null;
      }

      isInitializing.current = true;
      console.log('Initializing PeerJS for ID:', peerId);
      
      try {
        const newPeer = new Peer(peerId, {
          debug: 0, // Disable internal debug logging to prevent overlays for expected fallbacks
          pingInterval: 5000,
          config: {
            iceServers: [
              { urls: "stun:stun.l.google.com:19302" },
              { urls: "stun:stun1.l.google.com:19302" },
              { urls: "stun:stun2.l.google.com:19302" },
              { urls: "stun:stun3.l.google.com:19302" },
              { urls: "stun:stun4.l.google.com:19302" }
            ],
            iceCandidatePoolSize: 10
          }
        });

        newPeer.on('open', async (id) => {
          if (!isMounted) {
            newPeer.destroy();
            return;
          }
          console.log('PeerJS connected with ID:', id);
          isInitializing.current = false;
          setPeer(newPeer);
          peerRef.current = newPeer;
          retryCount.current = 0; // Reset retries on success

          try {
            await updateDoc(doc(db, 'users', user.uid), {
              activePeerId: id,
              lastSeen: serverTimestamp()
            });
          } catch (error) {
            console.error('Error updating activePeerId:', error);
          }
        });

        newPeer.on('error', (err) => {
          const isSignalingError = ['network', 'socket-error', 'socket-closed', 'disconnected', 'server-error'].includes(err.type);
          if (!(isSignalingError || err.message?.includes('Lost connection to server') || err.message?.includes('Lost connection'))) {
            console.warn('PeerJS event:', err.type, err.message);
          }
          
          // DO NOT show generic UI errors for unavailable peers; we handle them with background pushes!
          if (err.type === 'peer-unavailable') {
            // We DO NOT disconnect immediately anymore! 
            // The FCM push notification might wake up the user.
            // If they wake up and connect, they will establish a new connection.
            // We just let the global timeout handle it (20s for offline).
            if (!callInfoRef.current) return;
            
            // Optionally play the offline/ringing tone
            setIsTargetOffline(true);
            return; // Exit early to prevent other error catching mechanisms!
          } else if (err.type === 'unavailable-id') {
            console.warn('Peer ID already taken. Retrying with fresh ID...');
            if (isMounted) {
              const backoff = Math.min(1000 * Math.pow(2, retryCount.current), 10000);
              peerInitTimeout = setTimeout(() => {
                retryCount.current++;
                isInitializing.current = false;
                initPeer();
              }, backoff);
            }
          } else if (isSignalingError || err.message?.includes('Lost connection to server') || err.message?.includes('Lost connection')) {
            // We do not treat this as a failure worth logging or alerting users
            if (isMounted) {
              // Cap backoff at 60 seconds max to prevent incredibly long waits.
              const backoff = Math.min(2000 * Math.pow(1.2, retryCount.current), 60000);
              retryCount.current++;
              if (peerInitTimeout) clearTimeout(peerInitTimeout);
              peerInitTimeout = setTimeout(() => {
                if (isMounted && (!peerRef.current || peerRef.current.disconnected || peerRef.current.destroyed)) {
                  isInitializing.current = false;
                  initPeer();
                }
              }, backoff);
            }
          }
        });

        newPeer.on('disconnected', () => {
          if (!newPeer.destroyed && isMounted) {
            // Attempt built-in reconnect first (preserves ID session)
            newPeer.reconnect();
            
            // Fallback to full re-init if reconnect fails to establish 'open' within 5s
            if (peerInitTimeout) clearTimeout(peerInitTimeout);
            peerInitTimeout = setTimeout(() => {
              if (isMounted && (!peerRef.current || peerRef.current.disconnected)) {
                isInitializing.current = false;
                initPeer();
              }
            }, 5000);
          }
        });

        // Heartbeat to keep connection alive
        heartbeatInterval = setInterval(() => {
          if (newPeer && !newPeer.disconnected && !newPeer.destroyed) {
            // @ts-ignore - Internal API but useful for keeping socket alive in some environments
            if (newPeer.socket && newPeer.socket._socket && newPeer.socket._socket.readyState === WebSocket.OPEN) {
              // @ts-ignore
              newPeer.socket.send({ type: 'HEARTBEAT' });
            }
          }
        }, 15000);

        window.onForceReconnect = () => {
          console.log('CallContext: Force Reconnect Event Received');
          retryCount.current = 0; // Reset retries on manual force
          isInitializing.current = false;
          initPeer();
        };

        newPeer.on('call', (call) => {
          console.log('Incoming call received from:', call.peer);
          const metadata = call.metadata || {};
          
          if (callState !== 'idle' && !metadata.isGroup && !callInfo?.isGroup) {
            console.log('User is busy. Rejecting incoming call.');
            try {
              const conn = newPeer.connect(call.peer);
              conn.on('open', () => {
                conn.send({ type: 'BUSY' });
                setTimeout(() => conn.close(), 500);
              });
              call.close();
            } catch (e) {}
            return;
          }

          if (callState === 'active' && (metadata.isGroup || callInfo?.isGroup)) {
            startMedia(callInfo?.isVideo || false).then(stream => {
              if (stream) {
                call.answer(stream);
                setupCallEvents(call, stream);
              }
            });
            return;
          }

          call.on('close', () => {
            setCallState(prev => {
              if (prev === 'incoming') {
                logCall(metadata.isVideo ? 'video' : 'voice', 'missed', 0, {
                  targetId: metadata.callerId,
                  senderId: metadata.callerId,
                  receiverId: user.uid,
                  chatId: metadata.chatId,
                  isGroup: metadata.isGroup,
                  groupId: metadata.groupId,
                  participants: [user.uid, metadata.callerId],
                  callLogId: metadata.callLogId
                });
                setIncomingCall(null);
                return 'idle';
              }
              return prev;
            });
          });

          setIncomingCall(call);
          setRemotePeerIds(new Set([call.peer]));
          setCallState('incoming');
          setCurrentCallLogId(metadata.callLogId || null);
          setCallInfo({
            name: metadata.callerName || 'مكالمة واردة',
            avatar: metadata.callerAvatar || undefined,
            isVideo: metadata.isVideo || false,
            chatId: metadata.chatId,
            targetId: metadata.callerId || call.peer,
            isGroup: metadata.isGroup || false,
            groupId: metadata.groupId,
            callLogId: metadata.callLogId
          });

          // Fetch fresh user or group data to ensure name and avatar are correct
          if (metadata.isGroup && metadata.groupId) {
            getDoc(doc(db, 'groups', metadata.groupId)).then(groupDoc => {
              if (groupDoc.exists()) {
                const groupData = groupDoc.data();
                setCallInfo(prev => prev ? {
                  ...prev,
                  name: groupData.name || prev.name,
                  avatar: groupData.imageUrl || prev.avatar
                } : prev);
              }
            }).catch(console.error);
          } else if (metadata.callerId) {
            getDoc(doc(db, 'users', metadata.callerId)).then(userDoc => {
              if (userDoc.exists()) {
                const userData = userDoc.data();
                setCallInfo(prev => prev ? {
                  ...prev,
                  name: userData.displayName || prev.name,
                  avatar: userData.photoURL || prev.avatar
                } : prev);
              }
            }).catch(console.error);
          }

          if (isAndroid) {
            vibrate(1000);
          }
        });

        newPeer.on('connection', (conn) => {
          conn.on('data', (data: any) => {
            if (data === 'END_CALL' || data?.type === 'END_CALL') {
              console.log('Received END_CALL signal');
              endCall(false);
            } else if (data?.type === 'BUSY') {
              console.log('Received BUSY signal');
              setCallState('busy');
              logCall(callInfoRef.current?.isVideo ? 'video' : 'voice', 'busy');
              if (isAndroid) playNativeSound('busy');
              else playSound(SOUNDS.offlineCall); 
              setTimeout(() => endCall(false), 3000);
            }
          });
        });

      } catch (err) {
        console.error('PeerJS constructor error:', err);
      } finally {
        isInitializing.current = false;
      }
    };

    initPeer();

    return () => {
      isMounted = false;
      delete window.onForceReconnect;
      if (peerInitTimeout) clearTimeout(peerInitTimeout);
      if (heartbeatInterval) clearInterval(heartbeatInterval);
      if (peerRef.current) {
        peerRef.current.destroy();
        peerRef.current = null;
      }
      setPeer(null);
    };
  }, [user?.uid]);

  useEffect(() => {
    if (localVideoRef.current && localStream) {
      localVideoRef.current.srcObject = localStream;
    }
  }, [localStream, callState]);

  const startMedia = async (video: boolean, currentFacingMode: 'user' | 'environment' = 'user') => {
    // If we have a stream, check if tracks are alive
    if (localStream && localStream.getTracks().every(t => t.readyState === 'live')) {
      return localStream;
    }
    
    if (isAndroid) {
      const hasMic = checkPermission('microphone');
      const hasCam = video ? checkPermission('camera') : true;
      
      if (!hasMic || !hasCam) {
        requestNativePermissions();
        // Check once more after a short delay or just return null for now
        return null;
      }
    }

    try {
      const audioConstraints = {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        sampleRate: 48000,
        channelCount: 1
      };

      const constraints = { 
        video: video ? { 
          facingMode: currentFacingMode,
          width: { ideal: 1280 },
          height: { ideal: 720 },
          frameRate: { ideal: 30, max: 30 }
        } : false, 
        audio: audioConstraints
      };
      
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      setLocalStream(stream);
      return stream;
    } catch (err: any) {
      console.warn('Failed to get local stream', err);
      // Fallback for some Android devices that fail on HD or specific constraints
      if (video) {
        try {
          const fallbackStream = await navigator.mediaDevices.getUserMedia({ 
            video: true, 
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true
            }
          });
          setLocalStream(fallbackStream);
          return fallbackStream;
        } catch (e) {}
      }
      showAlert('إذن الوسائط', 'فشل الوصول للكاميرا أو الميكروفون. يرجى التأكد من منح الأذونات.', 'warning');
      return null;
    }
  };

  const stopMedia = () => {
    if (localStream) {
      localStream.getTracks().forEach(track => track.stop());
      setLocalStream(null);
    }
  };

  const callUser = async (targetId: string, isVideo: boolean, targetName: string, targetAvatar: string, chatId?: string) => {
    if (!peer || peer.disconnected) return;
    
    let targetPeerId = targetId;
    let isTargetOffline = false;
    try {
      const userDoc = await getDoc(doc(db, 'users', targetId));
      if (userDoc.exists()) {
        const data = userDoc.data();
        if (data.activePeerId) {
          targetPeerId = data.activePeerId;
        } else {
          isTargetOffline = true;
        }
      } else {
        isTargetOffline = true;
      }
    } catch (error) {
      console.warn('Error fetching target activePeerId:', error);
      isTargetOffline = true;
    }
    
    const stream = await startMedia(isVideo);
    if (!stream) return;

    setCallState('calling');
    setCallInfo({ 
      name: targetName, 
      avatar: targetAvatar, 
      isVideo, 
      chatId, 
      targetId,
      startTime: Date.now(),
      participants: [user.uid, targetId] 
    });
    setRemotePeerIds(new Set([targetPeerId]));

    const callLogId = await logCall(isVideo ? 'video' : 'voice', 'started');

    // Simulate Signal exchange states
    setTimeout(() => {
      setCallState(prev => prev === 'calling' ? 'ringing' : prev);
    }, 1500);

    const call = peer.call(targetPeerId, stream, {
      metadata: {
        callerName: user.displayName,
        callerAvatar: user.photoURL,
        callerId: user.uid,
        isVideo,
        chatId,
        callLogId
      }
    });

    if (isAndroid) {
      const avatarBase64 = user.photoURL ? await getBase64FromUrl(user.photoURL) : '';
      sendCallNotification(targetId, user.displayName || 'مستخدم jojo', chatId || 'direct', isVideo ? 'video' : 'audio', avatarBase64);
      // Notify native app that we are starting an outgoing call
      if (isVideo) startVideoCall();
      else startAudioCall();
    }
    
    // Always call the Vercel notification service to reach the user via FCM topic
    const avatarBase64ForFcm = user.photoURL ? await getBase64FromUrl(user.photoURL) : '';
    notificationService.sendCallNotification(
      targetId, 
      user.displayName || 'مستخدم jojo', 
      user.uid, 
      chatId || 'direct', 
      isVideo ? 'video' : 'audio', 
      avatarBase64ForFcm
    );
    
    // Check if user is offline via peer connection status
    // PeerJS doesn't have a sync way to check, but we'll monitor the error event
    
    setupCallEvents(call, stream);

    // Setup timeouts based on target online status
    const timeoutDuration = isTargetOffline ? 20000 : 60000;
    
    if (callTimeoutRef.current) clearTimeout(callTimeoutRef.current);
    callTimeoutRef.current = setTimeout(() => {
      if (callState === 'calling' || callState === 'ringing') {
        endCall(true); // Treat as missed
        toast.info('لم يتم الرد');
      }
    }, timeoutDuration);
  };

  const callGroup = async (groupId: string, groupName: string, groupAvatar: string, memberIds: string[]) => {
    if (!peer || peer.disconnected) return;
    
    const stream = await startMedia(false); // Default to voice for group
    if (!stream) return;

    setCallState('active');
    setCallInfo({ 
      name: groupName, 
      avatar: groupAvatar, 
      isVideo: false, 
      chatId: groupId, 
      isGroup: true, 
      groupId,
      participants: memberIds 
    });

    memberIds.filter(id => id !== user.uid).forEach(async (memberId) => {
      try {
        const userDoc = await getDoc(doc(db, 'users', memberId));
        if (userDoc.exists() && userDoc.data().activePeerId) {
          const targetPeerId = userDoc.data().activePeerId;
          const call = peer.call(targetPeerId, stream, {
            metadata: {
              callerName: groupName,
              callerAvatar: groupAvatar,
              callerId: user.uid,
              isVideo: false,
              chatId: groupId,
              isGroup: true,
              groupId
            }
          });

        if (isAndroid) {
          const avatarBase64 = groupAvatar ? await getBase64FromUrl(groupAvatar) : '';
          sendCallNotification(memberId, groupName, groupId, 'audio', avatarBase64);
        }
        
        // Always call Vercel for remote group notification
        const avatarBase64ForFcm = groupAvatar ? await getBase64FromUrl(groupAvatar) : '';
        notificationService.sendCallNotification(
          memberId, 
          groupName, 
          user.uid, 
          groupId, 
          'audio', 
          avatarBase64ForFcm
        );

        setupCallEvents(call, stream);
        }
      } catch (err) {
        console.warn('Error calling group member:', memberId, err);
      }
    });
  };

  const answerCall = async () => {
    if (!incomingCall || !callInfo) return;
    
    // Stop ringing instantly if on Android
    if (window.Android) {
      if (typeof window.Android.stopSound === 'function') {
        window.Android.stopSound('incoming');
      }
    }

    // Clear ring timeout when answering
    if (callTimeoutRef.current) {
      clearTimeout(callTimeoutRef.current);
      callTimeoutRef.current = null;
    }

    const stream = await startMedia(callInfo.isVideo);
    if (!stream) return;

    incomingCall.answer(stream);
    setupCallEvents(incomingCall, stream);
    setCallState('active');
    setIncomingCall(null);

    if (isAndroid) {
      if (callInfo.isVideo) startVideoCall();
      else startAudioCall();
    }
  };

  const rejectCall = () => {
    if (incomingCall) {
      incomingCall.close();
      setIncomingCall(null);
    }
    endCall(true);
  };

  const endCall = (sendSignal = true) => {
    // 1. Clear any active timeouts
    if (callTimeoutRef.current) {
      clearTimeout(callTimeoutRef.current);
      callTimeoutRef.current = null;
    }

    // 2. Instantly stop all ongoing sounds
    try {
      stopAllSounds();
      if (ringtoneRef.current) {
        ringtoneRef.current.pause();
        ringtoneRef.current.src = "";
        ringtoneRef.current.load(); // Force release
        ringtoneRef.current = null;
      }
    } catch (e) {
      console.warn('Error cleaning up sounds:', e);
    }

    // Capture state before resetting
    const prevCallState = callState;
    const info = callInfo;

    try {
      if (prevCallState === 'active') {
        logCall(info?.isVideo ? 'video' : 'voice', 'completed', duration);
      } else if (prevCallState === 'calling' || prevCallState === 'incoming' || prevCallState === 'ringing') {
        logCall(info?.isVideo ? 'video' : 'voice', 'missed', 0);
      }
    } catch (e) {
      console.warn('Logging error:', e);
    }

    if (sendSignal && peer) {
      remotePeerIds.forEach(id => {
        try {
          const conn = peer.connect(id);
          conn.on('open', () => {
            conn.send('END_CALL');
            setTimeout(() => {
              try { conn.close(); } catch(e) {}
            }, 500);
          });
        } catch (err) {}
      });
    }

    activeCalls.forEach(call => {
      try { call.close(); } catch(e) {}
    });
    
    if (isAndroid) {
      try {
        endNativeCall();
        if (info?.targetId) {
          cancelCallNotification(info.targetId);
        }
        playNativeSound('ended');
      } catch (e) {
        console.error('Android bridge endCall error:', e);
      }
    } else {
      playSound(SOUNDS.callEnded);
    }
    
    // Always call Vercel to cancel the remote notification via FCM
    if (info?.targetId) {
      notificationService.cancelCall(info.targetId);
    }

    try {
      stopMedia();
    } catch (e) {}

    setIsTargetOffline(false);
    setActiveCalls(new Map());
    setRemoteStreams(new Map());
    setCallState('idle');
    setCallInfo(null);
    setCurrentCallLogId(null);
    setRemotePeerIds(new Set());
  };

  const setupCallEvents = (call: MediaConnection, stream: MediaStream) => {
    setActiveCalls(prev => new Map(prev).set(call.peer, call));
    setRemotePeerIds(prev => new Set(prev).add(call.peer));
    
    // Aligned with 'connecting' state in spec
    setCallState('connecting');

    call.on('stream', (userVideoStream) => {
      setRemoteStreams(prev => new Map(prev).set(call.peer, userVideoStream));
      // Aligned with 'active' state in spec
      setCallState('active');
      if (isAndroid) {
        if (callInfo?.isVideo) startVideoCall();
        else startAudioCall();
      }
    });

    call.on('error', (err) => {
      console.warn('Call specific error:', err.message);
      // Let global tracking or timeout handle the state
    });

    call.on('close', () => {
      setActiveCalls(prev => {
        const next = new Map(prev);
        next.delete(call.peer);
        if (next.size === 0) endCall(false);
        return next;
      });
      setRemoteStreams(prev => {
        const next = new Map(prev);
        next.delete(call.peer);
        return next;
      });
    });
  };

  const toggleMute = () => {
    if (isAndroid) {
      toggleNativeMute();
      return;
    }
    if (localStream) {
      localStream.getAudioTracks().forEach(track => track.enabled = !track.enabled);
      setIsMuted(!isMuted);
    }
  };

  const toggleVideo = () => {
    if (localStream) {
      localStream.getVideoTracks().forEach(track => track.enabled = !track.enabled);
      setIsVideoOff(!isVideoOff);
    }
  };

  const switchCamera = async () => {
    if (!localStream || !callInfo?.isVideo) return;
    const newFacingMode = facingMode === 'user' ? 'environment' : 'user';
    setFacingMode(newFacingMode);
    const newStream = await startMedia(true, newFacingMode);
    if (!newStream) return;
    
    activeCalls.forEach(call => {
      if (call.peerConnection) {
        const videoTrack = newStream.getVideoTracks()[0];
        const videoSender = call.peerConnection.getSenders().find(s => s.track?.kind === 'video');
        if (videoSender) videoSender.replaceTrack(videoTrack);
      }
    });
  };

  const toggleSpeaker = async () => {
    if (isAndroid) {
      toggleAudioRoute();
      setIsSpeaker(!isEarpieceMode());
      return;
    }
    setIsSpeaker(!isSpeaker);
  };

  const toggleScreenShare = async () => {
    try {
      if (isScreenSharing) {
        // Stop screen sharing
        if (screenStreamRef.current) {
          screenStreamRef.current.getTracks().forEach(track => track.stop());
          screenStreamRef.current = null;
        }
        
        // Revert to camera if was in video call
        if (callInfo?.isVideo) {
          const stream = await startMedia(true, facingMode);
          if (stream) {
            const videoTrack = stream.getVideoTracks()[0];
            activeCalls.forEach(call => {
              const sender = call.peerConnection.getSenders().find(s => s.track?.kind === 'video');
              if (sender) sender.replaceTrack(videoTrack);
            });
          }
        } else {
          // just stop video track in audio call
          activeCalls.forEach(call => {
            const sender = call.peerConnection.getSenders().find(s => s.track?.kind === 'video');
            if (sender) sender.replaceTrack(null as any);
          });
        }
        setIsScreenSharing(false);
      } else {
        // Start screen sharing
        if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
          throw new Error('Screen sharing is not supported in this browser or environment.');
        }

        let screenStream: MediaStream;
        try {
          // Attempt full share (video + audio)
          screenStream = await navigator.mediaDevices.getDisplayMedia({ 
            video: true, 
            audio: true 
          });
        } catch (audioErr: any) {
          if (audioErr.name === 'NotAllowedError') {
             throw audioErr;
          }
          console.warn('Screen share with audio failed, falling back to video only', audioErr);
          // Fallback to video only (many mobile browsers/WebViews don't support audio capture)
          screenStream = await navigator.mediaDevices.getDisplayMedia({ 
            video: true, 
            audio: false 
          });
        }
        
        screenStreamRef.current = screenStream;
        
        const videoTrack = screenStream.getVideoTracks()[0];
        
        videoTrack.onended = () => {
          toggleScreenShare(); // recursive call to stop
        };

        activeCalls.forEach(call => {
          const sender = call.peerConnection.getSenders().find(s => s.track?.kind === 'video');
          if (sender) {
            sender.replaceTrack(videoTrack);
          } else if (call.peerConnection.addTrack) {
            // If it's an audio only call, we might need to add the track
            // Note: PeerJS handles this via addStream but replaceTrack on sender is cleaner if it exists
            call.peerConnection.addTrack(videoTrack, screenStream);
          }
        });
        
        setIsScreenSharing(true);
      }
    } catch (err: any) {
      console.error('Screen share error:', err);
      if (err instanceof Error && err.message.includes('not supported')) {
        toast.error('مشاركة الشاشة غير مدعومة في هذا المتصفح');
      } else {
        toast.error('فشل مشاركة الشاشة');
      }
    }
  };

  return (
    <CallContext.Provider value={{ 
      callUser, 
      callGroup, 
      answerCall,
      rejectCall,
      endCall, 
      callState, 
      callInfo,
      activeCalls, 
      toggleMute,
      toggleVideo,
      toggleSpeaker,
      toggleScreenShare, 
      switchCamera,
      isMuted,
      isVideoOff,
      isSpeaker,
      isScreenSharing,
      duration
    }}>
      {children}
      <ProximityShield 
        active={callState === 'active'} 
        isVideo={callInfo?.isVideo || false} 
        isSpeaker={isSpeaker} 
      />
      
      <AnimatePresence>
        {callState !== 'idle' && (
          callState === 'incoming' ? (
            <motion.div 
              initial={{ opacity: 0, y: -50, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -50, scale: 0.9 }}
              className={cn("fixed top-4 left-4 right-4 md:left-auto md:right-4 md:w-96 z-[200] backdrop-blur-3xl p-4 flex flex-col gap-4 rounded-3xl overflow-hidden font-sans", isNeumorphic ? "bg-[var(--bg-secondary)] shadow-[8px_8px_16px_var(--neu-shadow-dark),-8px_-8px_16px_var(--neu-shadow-light)] border border-[var(--neu-shadow-dark)]" : "shadow-[0_20px_50px_rgba(0,0,0,0.5)] bg-slate-900/95 border border-white/10")}
              dir="rtl"
            >
              <div className={cn("absolute inset-0 pointer-events-none", isNeumorphic ? "bg-gradient-to-r from-[var(--color-brand-500)]/10 to-transparent" : "bg-gradient-to-r from-brand-500/10 to-transparent")} />
              <div className="flex items-center gap-4 relative z-10">
                <div className="relative">
                  <div className={cn("absolute inset-0 rounded-full blur-md animate-pulse", isNeumorphic ? "bg-[var(--color-brand-500)]/20" : "bg-brand-500/20")} />
                  <div className={cn("w-14 h-14 rounded-[20px] overflow-hidden shadow-xl relative z-10 flex-shrink-0 flex items-center justify-center", isNeumorphic ? "border-2 border-[var(--neu-shadow-dark)] bg-[var(--bg-primary)]" : "border-2 border-slate-800 bg-slate-800")}>
                    {callInfo?.avatar ? (
                      <img src={callInfo.avatar} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <UserIcon className={cn("w-8 h-8", isNeumorphic ? "text-[var(--text-secondary)]" : "text-slate-600")} />
                    )}
                  </div>
                </div>
                <div className="flex flex-col min-w-0">
                  <h2 className={cn("text-lg font-black tracking-tight truncate", isNeumorphic ? "text-[var(--text-primary)]" : "text-white")}>{callInfo?.name}</h2>
                  <p className={cn("text-xs font-bold tracking-wide flex items-center gap-1.5", isNeumorphic ? "text-[var(--color-brand-500)]" : "text-brand-400")}>
                    {callInfo?.isVideo ? <Video className="w-3.5 h-3.5" /> : <Phone className="w-3.5 h-3.5" />}
                    مكالمة {callInfo?.isVideo ? 'فيديو' : 'صوتية'}...
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3 relative z-10 pt-2 border-t border-white/5 mt-1">
                <button 
                  onClick={rejectCall}
                  className="flex-1 h-12 rounded-[18px] bg-rose-500/10 text-rose-500 border border-rose-500/20 flex items-center justify-center hover:bg-rose-500 hover:text-white transition-all active:scale-95 font-bold gap-2 text-sm"
                >
                  <PhoneOff className="w-4 h-4" /> رفض
                </button>
                <button 
                  onClick={answerCall}
                  className="flex-1 h-12 rounded-[18px] bg-brand-500 text-slate-950 shadow-xl shadow-brand-500/20 flex items-center justify-center hover:bg-brand-400 transition-all active:scale-95 font-bold gap-2 text-sm animate-pulse"
                >
                  <Phone className="w-4 h-4" /> رد
                </button>
              </div>
            </motion.div>
          ) : (
            <div className={cn("fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden font-sans", isNeumorphic ? "bg-[var(--bg-primary)] text-[var(--text-primary)]" : "bg-slate-950 text-white")} dir="rtl" onClick={resetControlsTimeout}>
              {/* Animated Background Pulse */}
            <div className="absolute inset-0 overflow-hidden pointer-events-none">
              <div className={cn("absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[200%] h-[200%] animate-pulse", isNeumorphic ? "bg-[radial-gradient(circle,var(--color-brand-500)_0%,transparent_50%)] opacity-10" : "bg-[radial-gradient(circle,rgba(56,189,248,0.15)_0%,transparent_50%)]")} />
              <div className={cn("absolute inset-0 backdrop-blur-3xl", isNeumorphic ? "bg-[var(--bg-secondary)]/40" : "bg-[#05070a]/40")} />
            </div>

            <div className="relative w-full h-full flex flex-col z-10">
              {/* Always visible minimal active state indicator when controls are hidden */}
              <AnimatePresence>
                {!showControls && callState === 'active' && (
                  <motion.div 
                    initial={{ opacity: 0, y: -20 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -20 }}
                    className={cn("absolute top-12 left-1/2 -translate-x-1/2 backdrop-blur-md text-xs font-black px-4 py-1.5 rounded-full shadow-lg z-50 flex items-center gap-2 pointer-events-none", isNeumorphic ? "bg-[var(--bg-secondary)]/80 text-[var(--color-brand-500)] border-[var(--neu-shadow-dark)]" : "bg-slate-900/80 text-brand-400 border-brand-500/20")}
                  >
                    <div className={cn("w-1.5 h-1.5 rounded-full animate-pulse", isNeumorphic ? "bg-[var(--color-brand-500)]" : "bg-brand-500")} />
                    {formatDuration(duration)}
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Header / Info */}
              <AnimatePresence>
                {(showControls || callState !== 'active') && (
                  <motion.div 
                    initial={{ opacity: 0, y: -20 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -20 }}
                    className={cn("absolute top-0 inset-x-0 p-8 pt-16 flex flex-col items-center text-center pointer-events-none", isNeumorphic ? "bg-gradient-to-b from-[var(--bg-secondary)]/80 to-transparent" : "bg-gradient-to-b from-slate-950/80 to-transparent")}
                  >
                    <div className="relative mb-6">
                      <motion.div 
                        animate={callState !== 'active' ? { scale: [1, 1.1, 1], opacity: [0.5, 0.8, 0.5] } : {}}
                        transition={{ duration: 2, repeat: Infinity }}
                        className={cn("absolute inset-0 rounded-full blur-2xl", isNeumorphic ? "bg-[var(--color-brand-500)]/20" : "bg-brand-500/20")} 
                      />
                      <div className={cn("w-32 h-32 md:w-40 md:h-40 rounded-[40px] overflow-hidden border-4 relative z-10 mx-auto group-hover:scale-110 transition-transform duration-700", isNeumorphic ? "border-[var(--bg-primary)] shadow-[8px_8px_16px_var(--neu-shadow-dark),-8px_-8px_16px_var(--neu-shadow-light)]" : "border-slate-950 shadow-[0_0_50px_rgba(14,165,233,0.3)]")}>
                        {callInfo?.avatar ? (
                          <img src={callInfo.avatar} alt="" className="w-full h-full object-cover" />
                        ) : (
                          <div className={cn("w-full h-full flex items-center justify-center", isNeumorphic ? "bg-[var(--bg-secondary)]" : "bg-slate-800")}>
                            <UserIcon className={cn("w-14 h-14", isNeumorphic ? "text-[var(--text-secondary)]" : "text-slate-600")} />
                          </div>
                        )}
                      </div>
                      {callState === 'active' && (
                        <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 bg-brand-500 text-slate-950 text-[10px] font-black px-2 py-0.5 rounded-full shadow-lg">
                          {formatDuration(duration)}
                        </div>
                      )}
                    </div>
                    
                    <h2 className={cn("text-2xl md:text-3xl font-black mb-2 tracking-tight", isNeumorphic ? "text-[var(--text-primary)]" : "text-white")}>{callInfo?.name}</h2>
                    <p className={cn("text-sm md:text-base font-bold tracking-wide", isNeumorphic ? "text-[var(--color-brand-500)]" : "text-slate-400")}>
                      {callState === 'calling' ? 'جاري الاتصال...' : 
                       callState === 'ringing' ? 'يرن...' :
                       callState === 'connecting' ? 'جاري الربط...' :
                       callState === 'busy' ? 'المستخدم مشغول' :
                       'مكالمة نشطة'}
                    </p>
                  </motion.div>
                )}
              </AnimatePresence>

            {/* Main Content Area */}
            <div className="flex-1 w-full relative group">
              {/* Participants Grid */}
              <div className={cn(
                "w-full h-full p-4 transition-all duration-500",
                remoteStreams.size > 1 ? "grid grid-cols-2 gap-4" : "flex items-center justify-center"
              )}>
                {/* Remote Streams */}
                {Array.from(remoteStreams.entries()).map(([peerId, stream]) => (
                  <div key={peerId} className={cn("relative w-full h-full max-h-[80vh] aspect-[3/4] rounded-[2.5rem] overflow-hidden shadow-2xl group/stream", isNeumorphic ? "bg-[var(--bg-secondary)] border-[var(--neu-shadow-dark)] neu-flat" : "bg-slate-900 border border-white/5")}>
                    <video 
                      autoPlay 
                      playsInline 
                      ref={el => { if (el) el.srcObject = stream; }}
                      className={cn("w-full h-full object-cover", !callInfo?.isVideo && !isScreenSharing && "hidden")}
                    />
                    {(!callInfo?.isVideo && !isScreenSharing) && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center gap-6">
                        <div className={cn("w-32 h-32 rounded-full flex items-center justify-center relative", isNeumorphic ? "bg-[var(--color-brand-500)]/5" : "bg-brand-500/10")}>
                          <div className={cn("absolute inset-0 rounded-full border-2 animate-ping", isNeumorphic ? "border-[var(--color-brand-500)]/20" : "border-brand-500/20")} />
                          <div className={cn("w-24 h-24 rounded-full flex items-center justify-center border", isNeumorphic ? "bg-[var(--color-brand-500)]/10 border-[var(--color-brand-500)]/30" : "bg-brand-500/20 border-brand-500/50")}>
                            <Phone className={cn("w-10 h-10", isNeumorphic ? "text-[var(--color-brand-500)]" : "text-brand-500")} />
                          </div>
                        </div>
                        <span className={cn("text-xs font-black uppercase tracking-widest", isNeumorphic ? "text-[var(--text-secondary)]" : "text-slate-500")}>مكالمة صوتية</span>
                      </div>
                    )}
                    
                    {/* Share Screen Label */}
                    {isScreenSharing && (
                      <div className="absolute top-4 left-4 bg-slate-950/60 backdrop-blur-md px-3 py-1.5 rounded-full flex items-center gap-2 border border-white/5">
                        <Monitor className="w-3.5 h-3.5 text-brand-400" />
                        <span className="text-[10px] font-black text-white uppercase tracking-wider">مشاركة الشاشة</span>
                      </div>
                    )}
                  </div>
                ))}
                
                {/* Empty State / Offline */}
                {callState === 'calling' && remoteStreams.size === 0 && (
                  <div className="flex flex-col items-center justify-center text-center opacity-50 pb-20">
                    <div className={cn("w-20 h-20 rounded-full flex items-center justify-center mb-4", isNeumorphic ? "bg-[var(--bg-secondary)] shadow-[inset_4px_4px_8px_var(--neu-shadow-dark),inset_-4px_-4px_8px_var(--neu-shadow-light)]" : "bg-slate-800")}>
                      <Phone className={cn("w-8 h-8", isNeumorphic ? "text-[var(--text-secondary)]" : "text-slate-600")} />
                    </div>
                    <p className={cn("text-sm font-bold italic", isNeumorphic ? "text-[var(--text-secondary)]" : "text-slate-500")}>بانتظار الرد...</p>
                  </div>
                )}
              </div>

              {/* Float Local Video */}
              <AnimatePresence>
                {((callInfo?.isVideo || isScreenSharing) && localStream) && (
                  <motion.div 
                    drag
                    dragConstraints={{ left: -100, right: 100, top: -200, bottom: 100 }}
                    initial={{ opacity: 0, scale: 0.8, x: 20 }}
                    animate={{ opacity: 1, scale: 1, x: 0 }}
                    className={cn(
                      "absolute rounded-3xl overflow-hidden shadow-2xl transition-all duration-500 z-50 cursor-grab active:cursor-grabbing",
                      isNeumorphic ? "bg-[var(--bg-secondary)] border-2 border-[var(--bg-primary)] shadow-[4px_4px_10px_var(--neu-shadow-dark),-4px_-4px_10px_var(--neu-shadow-light)]" : "bg-slate-900 border-2 border-slate-950",
                      callState === 'active' && remoteStreams.size > 0 
                        ? "top-6 right-6 w-28 h-40 sm:w-36 sm:h-52 md:w-48 md:h-64" 
                        : "w-[80vw] max-w-sm aspect-[3/4] top-[10vh] left-1/2 -translate-x-1/2"
                    )}
                  >
                    <video ref={localVideoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
                    {isVideoOff && (
                      <div className={cn("absolute inset-0 flex flex-col items-center justify-center", isNeumorphic ? "bg-[var(--bg-secondary)]" : "bg-slate-950")}>
                        <VideoOff className={cn("w-8 h-8", isNeumorphic ? "text-[var(--text-secondary)]" : "text-slate-800")} />
                      </div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Professional Bottom Controls */}
            <AnimatePresence>
              {(showControls || callState !== 'active') && (
                <motion.div 
                  initial={{ opacity: 0, y: 40 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 40 }}
                  className={cn("p-8 pb-12 flex flex-col items-center gap-8", isNeumorphic ? "bg-gradient-to-t from-[var(--bg-secondary)]/90 to-transparent" : "bg-gradient-to-t from-slate-950/90 to-transparent")}
                >
                  {/* Action Buttons */}
                  <div className="flex items-center gap-3 sm:gap-4 flex-wrap justify-center w-full max-w-sm">
                    <button 
                      onClick={toggleMute} 
                      className={cn(
                        "w-12 h-12 sm:w-14 sm:h-14 rounded-2xl sm:rounded-3xl flex items-center justify-center border transition-all active:scale-95 text-lg",
                        isMuted 
                          ? "bg-rose-500/10 border-rose-500/20 text-rose-500 shadow-inner" 
                          : isNeumorphic ? "neu-button text-[var(--text-secondary)] border-[var(--neu-shadow-dark)]" : "bg-slate-900/60 border-white/5 text-slate-400 hover:text-white"
                      )}
                    >
                      {isMuted ? <MicOff className="w-5 h-5 sm:w-6 sm:h-6" /> : <Mic className="w-5 h-5 sm:w-6 sm:h-6" />}
                    </button>

                    <button 
                      onClick={toggleSpeaker} 
                      className={cn(
                        "w-12 h-12 sm:w-14 sm:h-14 rounded-2xl sm:rounded-3xl flex items-center justify-center border transition-all active:scale-95 text-lg",
                        isSpeaker 
                          ? isNeumorphic ? "neu-pressed text-[var(--color-brand-500)] border-[var(--color-brand-500)]/20 shadow-inner" : "bg-brand-500/10 border-brand-500/20 text-brand-500" 
                          : isNeumorphic ? "neu-button text-[var(--text-secondary)] border-[var(--neu-shadow-dark)]" : "bg-slate-900/60 border-white/5 text-slate-400 hover:text-white"
                      )}
                    >
                      {isSpeaker ? <Volume2 className="w-5 h-5 sm:w-6 sm:h-6" /> : <VolumeX className="w-5 h-5 sm:w-6 sm:h-6" />}
                    </button>

                    <button 
                      onClick={toggleScreenShare} 
                      className={cn(
                        "w-12 h-12 sm:w-14 sm:h-14 rounded-2xl sm:rounded-3xl flex items-center justify-center border transition-all active:scale-95 text-lg",
                        isScreenSharing 
                          ? "bg-indigo-500/10 border-indigo-500/20 text-indigo-400 shadow-inner" 
                          : isNeumorphic ? "neu-button text-[var(--text-secondary)] border-[var(--neu-shadow-dark)]" : "bg-slate-900/60 border-white/5 text-slate-400 hover:text-white"
                      )}
                    >
                      {isScreenSharing ? <MonitorOff className="w-5 h-5 sm:w-6 sm:h-6" /> : <Monitor className="w-5 h-5 sm:w-6 sm:h-6" />}
                    </button>

                    <button 
                      onClick={() => endCall()} 
                      className="w-16 h-16 sm:w-20 sm:h-16 rounded-[24px] bg-rose-500 text-white flex items-center justify-center hover:bg-rose-600 transition-all shadow-xl shadow-rose-500/20 active:scale-95 mx-1"
                    >
                      <PhoneOff className="w-7 h-7 sm:w-8 sm:h-8" />
                    </button>

                    {callInfo?.isVideo && (
                      <>
                        <button 
                          onClick={switchCamera} 
                          className={cn("w-12 h-12 sm:w-14 sm:h-14 rounded-2xl sm:rounded-3xl flex items-center justify-center border transition-all active:scale-95", isNeumorphic ? "neu-button text-[var(--text-secondary)] border-[var(--neu-shadow-dark)]" : "bg-slate-900/60 border-white/5 text-slate-400 hover:text-white")}
                        >
                          <RotateCcw className="w-5 h-5 sm:w-6 sm:h-6" />
                        </button>
                        <button 
                          onClick={toggleVideo} 
                          className={cn(
                            "w-12 h-12 sm:w-14 sm:h-14 rounded-2xl sm:rounded-3xl flex items-center justify-center border transition-all active:scale-95",
                            isVideoOff 
                              ? "bg-rose-500/10 border-rose-500/20 text-rose-500 shadow-inner" 
                              : isNeumorphic ? "neu-button text-[var(--text-secondary)] border-[var(--neu-shadow-dark)]" : "bg-slate-900/60 border-white/5 text-slate-400 hover:text-white"
                          )}
                        >
                          {isVideoOff ? <VideoOff className="w-5 h-5 sm:w-6 sm:h-6" /> : <Video className="w-5 h-5 sm:w-6 sm:h-6" />}
                        </button>
                      </>
                    )}
                  </div>
                  
                  {callState === 'active' && (
                    <div className={cn("flex items-center gap-2 px-4 py-2 rounded-2xl", isNeumorphic ? "neu-flat border border-[var(--neu-shadow-dark)]" : "bg-slate-900/40 border-white/5 border")}>
                      <ShieldCheck className="w-3 h-3 text-emerald-500" />
                      <span className={cn("text-[10px] font-black uppercase tracking-widest", isNeumorphic ? "text-[var(--text-secondary)]" : "text-slate-500")}>مكالمة مشفرة بالكامل</span>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
            </div>
          </div>
        )
      )}
    </AnimatePresence>
  </CallContext.Provider>
);
};

export function useCall() {
  const context = useContext(CallContext);
  if (context === undefined) {
    throw new Error('useCall must be used within a CallProvider');
  }
  return context;
}
