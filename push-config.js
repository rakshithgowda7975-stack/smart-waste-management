// Public Firebase Web App & FCM Web Push configuration (safe for client side).
// NEVER place Firebase Admin SDK private keys or service-account JSON here.
// Populate apiKey, messagingSenderId, appId, and vapidKey from Firebase Console -> Project Settings -> Cloud Messaging.
window.ECOPULSE_PUSH_CONFIG = {
  firebaseConfig: {
    apiKey: "",
    authDomain: "smart-dustbin-demo.firebaseapp.com",
    databaseURL: "https://smart-dustbin-demo-default-rtdb.firebaseio.com",
    projectId: "smart-dustbin-demo",
    messagingSenderId: "",
    appId: ""
  },
  vapidKey: ""
};
