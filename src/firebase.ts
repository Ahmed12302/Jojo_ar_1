import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { getFirestore, enableIndexedDbPersistence, enableNetwork, disableNetwork } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import { getDatabase, goOnline, goOffline } from 'firebase/database';
import { getMessaging, isSupported } from 'firebase/messaging';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);

// Use standard getFirestore and enableIndexedDbPersistence for offline caching & instant loads
export const db = firebaseConfig.firestoreDatabaseId && firebaseConfig.firestoreDatabaseId !== '(default)' 
  ? getFirestore(app, firebaseConfig.firestoreDatabaseId)
  : getFirestore(app);

// Enable offline caching to make data available instantly on load
enableIndexedDbPersistence(db).catch((err) => {
  if (err.code === 'failed-precondition') {
    console.warn('Multiple tabs open, offline caching can only be enabled in one tab at a time.');
  } else if (err.code === 'unimplemented') {
    console.warn('The current browser does not support all of the features required to enable persistence.');
  }
});

export const storage = getStorage(app);
export const rtdb = getDatabase(app);
export const googleProvider = new GoogleAuthProvider();

export let messaging: any = null;
isSupported().then((supported) => {
  if (supported) {
    messaging = getMessaging(app);
  }
}).catch((err) => console.log('Messaging not supported', err));

// Expose to window for Android Java bridge compatibility
(window as any).firebase = {
  database: () => ({
    goOnline: () => goOnline(rtdb),
    goOffline: () => {
      console.log('Intercepted Android request to goOffline for RTDB. Ignoring to let Firebase SDK handle it natively.');
      // goOffline(rtdb) 
    }
  }),
  firestore: () => ({
    enableNetwork: () => enableNetwork(db),
    disableNetwork: () => {
      console.log('Intercepted Android request to disableNetwork for Firestore. Ignoring to let Firebase SDK handle it natively.');
      // disableNetwork(db)
    }
  })
};
