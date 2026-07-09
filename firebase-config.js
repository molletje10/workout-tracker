// ============================================================
// FIREBASE CONFIG — fill this in with your own project's values.
//
// Where to find these values:
// 1. Go to https://console.firebase.google.com and create a project
//    (or open an existing one).
// 2. Click the gear icon > "Project settings".
// 3. Scroll to "Your apps" and click the "</>" (web) icon to register
//    a web app (if you haven't already).
// 4. Firebase will show you a config object exactly like the one
//    below, but filled in with real values. Copy those values here.
//
// These values are NOT secret — they are meant to be public and are
// safe to commit/upload. Real security comes from Firebase
// Authentication + the Firestore security rules, not from hiding
// this config.
// ============================================================

const firebaseConfig = {
  apiKey: "YOUR_API_KEY",
  authDomain: "YOUR_PROJECT_ID.firebaseapp.com",
  projectId: "YOUR_PROJECT_ID",
  storageBucket: "YOUR_PROJECT_ID.appspot.com",
  messagingSenderId: "YOUR_SENDER_ID",
  appId: "YOUR_APP_ID",
};

firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const db = firebase.firestore();
