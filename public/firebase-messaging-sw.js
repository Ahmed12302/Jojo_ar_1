importScripts('https://www.gstatic.com/firebasejs/10.9.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.9.0/firebase-messaging-compat.js');

const firebaseConfig = {
  projectId: "gen-lang-client-0450684743",
  appId: "1:620167080875:web:db4f09dbc7cb62723800ee",
  apiKey: "AIzaSyAEepf9evkJeV4fmUanstJwOs7KoHLqHVA",
  authDomain: "gen-lang-client-0450684743.firebaseapp.com",
  databaseURL: "https://gen-lang-client-0450684743-default-rtdb.firebaseio.com",
  storageBucket: "gen-lang-client-0450684743.firebasestorage.app",
  messagingSenderId: "620167080875"
};

firebase.initializeApp(firebaseConfig);
const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  console.log('[firebase-messaging-sw.js] Received background message ', payload);
  // Customize notification here
});
