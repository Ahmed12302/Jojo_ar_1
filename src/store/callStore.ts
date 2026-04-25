import { create } from 'zustand';

interface CallState {
  incomingCall: {
    roomId: string;
    callerName: string;
    callType: 'audio' | 'video';
    callerId: string;
    callerAvatar?: string;
  } | null;
  setIncomingCall: (call: any) => void;
  clearIncomingCall: () => void;
}

export const useCallStore = create<CallState>((set) => ({
  incomingCall: null,
  setIncomingCall: (call) => set({ incomingCall: call }),
  clearIncomingCall: () => set({ incomingCall: null }),
}));
