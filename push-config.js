// Public Firebase Web App & FCM Web Push configuration (safe for client side).
// NEVER place Firebase Admin SDK private keys or service-account JSON here.
// Populate vapidKey from Firebase Console -> Project Settings -> Cloud Messaging if enabling FCM Web Push.
window.ECOPULSE_PUSH_CONFIG = {
  firebaseConfig: {
    apiKey: "AIzaSyBk3SGUBHMyrphrfzMqE00f1-BoKVvCR0o",
    authDomain: "smart-dustbin-demo.firebaseapp.com",
    databaseURL: "https://smart-dustbin-demo-default-rtdb.firebaseio.com",
    projectId: "smart-dustbin-demo",
    storageBucket: "smart-dustbin-demo.firebasestorage.app",
    messagingSenderId: "264697639963",
    appId: "1:264697639963:web:6a3f6ae1328d2951b834be"
  },
  vapidKey: ""
};
