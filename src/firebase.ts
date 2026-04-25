import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { getFirestore, enableIndexedDbPersistence, enableNetwork, disableNetwork } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import { getDatabase, goOnline, goOffline } from 'firebase/database';
import { getMessaging, isSupported } from 'firebase/messaging';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);

// Get Firestore instance
export const db = firebaseConfig.firestoreDatabaseId && firebaseConfig.firestoreDatabaseId !== '(default)' 
  ? getFirestore(app, firebaseConfig.firestoreDatabaseId)
  : getFirestore(app);

// Environment detection
const isBrowser = typeof window !== 'undefined' && typeof document !== 'undefined';
const isAndroidWebView = isBrowser && typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent) && typeof (window as any).Android !== 'undefined';
const supportsIndexedDB = isBrowser && typeof indexedDB !== 'undefined';

// Initialize persistence only on non-Android web browsers
if (supportsIndexedDB && !isAndroidWebView) {
  enableIndexedDbPersistence(db).catch((err: any) => {
    if (err.code === 'failed-precondition') {
      console.warn('Multiple tabs open, offline caching can only be enabled in one tab at a time.');
    } else if (err.code === 'unimplemented') {
      console.warn('The current browser does not support all of the features required to enable persistence.');
    } else {
      console.warn('Firestore persistence could not be enabled:', err);
    }
  });
} else if (isAndroidWebView) {
  console.warn('Skipping Firestore IndexedDB persistence inside Android WebView / APK build.');
} else {
  console.warn('IndexedDB not available, Firestore persistence disabled.');
}

export const storage = getStorage(app);
export const rtdb = getDatabase(app);
export const googleProvider = new GoogleAuthProvider();

export let messaging: any = null;
// Initialize messaging if supported
isSupported().then((supported) => {
  if (supported) {
    messaging = getMessaging(app);
  }
}).catch((err) => console.log('Messaging not supported', err));

// Expose Firebase utilities to window for Android Java bridge compatibility
(window as any).firebase = {
  database: () => ({
    goOnline: () => {
      try {
        goOnline(rtdb);
        console.log('✓ RTDB: Went online');
      } catch (e) {
        console.error('Error going online for RTDB:', e);
      }
    },
    goOffline: () => {
      try {
        goOffline(rtdb);
        console.log('✓ RTDB: Went offline');
      } catch (e) {
        console.error('Error going offline for RTDB:', e);
      }
    }
  }),
  firestore: () => ({
    enableNetwork: () => {
      try {
        enableNetwork(db);
        console.log('✓ Firestore: Network enabled');
      } catch (e) {
        console.error('Error enabling Firestore network:', e);
      }
    },
    disableNetwork: () => {
      try {
        disableNetwork(db);
        console.log('✓ Firestore: Network disabled');
      } catch (e) {
        console.error('Error disabling Firestore network:', e);
      }
    }
  })
};
