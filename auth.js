// ============================================================
// Authentication + cloud sync for Workout Tracker.
//
// Uses Firebase Authentication (email/password, Google, Apple, phone)
// and Firestore to sync the `sessions` data across devices once a
// user is signed in. When signed out, the app behaves exactly as
// before: everything stays local (localStorage) on this device only.
// ============================================================

let currentUser = null;
let syncInProgress = false;

const accountLoadingEl = document.getElementById('account-loading');
const accountLoggedOutEl = document.getElementById('account-logged-out');
const accountLoggedInEl = document.getElementById('account-logged-in');
const accountIdentityEl = document.getElementById('account-identity');
const authErrorEl = document.getElementById('auth-error');

function showAuthError(error) {
  authErrorEl.textContent = error && error.message ? error.message : String(error);
  authErrorEl.style.display = 'block';
}

function clearAuthError() {
  authErrorEl.style.display = 'none';
  authErrorEl.textContent = '';
}

// ---------- Auth state ----------
auth.onAuthStateChanged(async (user) => {
  currentUser = user;
  accountLoadingEl.style.display = 'none';

  if (user) {
    accountLoggedOutEl.style.display = 'none';
    accountLoggedInEl.style.display = 'block';
    accountIdentityEl.textContent = user.email || user.phoneNumber || user.displayName || 'Signed in';
    await pullSessionsFromCloud();
  } else {
    accountLoggedOutEl.style.display = 'block';
    accountLoggedInEl.style.display = 'none';
  }
});

// ---------- Cloud sync ----------
async function pullSessionsFromCloud() {
  if (!currentUser) return;
  syncInProgress = true;
  try {
    const doc = await db.collection('users').doc(currentUser.uid).get();
    if (doc.exists && Array.isArray(doc.data().sessions)) {
      window.setSessions(doc.data().sessions);
    } else {
      // No cloud data yet for this account: push up whatever is local.
      await db.collection('users').doc(currentUser.uid).set(
        { sessions: window.getSessions() },
        { merge: true }
      );
    }
  } catch (err) {
    console.error('Failed to sync from cloud:', err);
  } finally {
    syncInProgress = false;
  }
}

window.syncSessionsToCloud = function (sessions) {
  if (!currentUser || syncInProgress) return;
  db.collection('users').doc(currentUser.uid).set({ sessions }, { merge: true }).catch((err) => {
    console.error('Failed to sync to cloud:', err);
  });
};

// ---------- Google sign-in ----------
document.getElementById('google-signin-btn').addEventListener('click', () => {
  clearAuthError();
  const provider = new firebase.auth.GoogleAuthProvider();
  auth.signInWithPopup(provider).catch(showAuthError);
});

// ---------- Apple sign-in ----------
document.getElementById('apple-signin-btn').addEventListener('click', () => {
  clearAuthError();
  const provider = new firebase.auth.OAuthProvider('apple.com');
  auth.signInWithPopup(provider).catch(showAuthError);
});

// ---------- Email/password sign-in & sign-up ----------
const emailAuthForm = document.getElementById('email-auth-form');
const emailInput = document.getElementById('email-input');
const passwordInput = document.getElementById('password-input');

emailAuthForm.addEventListener('submit', (e) => {
  e.preventDefault();
  clearAuthError();
  auth.signInWithEmailAndPassword(emailInput.value.trim(), passwordInput.value).catch(showAuthError);
});

document.getElementById('email-signup-btn').addEventListener('click', () => {
  clearAuthError();
  if (!emailInput.value.trim() || !passwordInput.value) {
    showAuthError({ message: 'Enter an email and password first.' });
    return;
  }
  auth.createUserWithEmailAndPassword(emailInput.value.trim(), passwordInput.value).catch(showAuthError);
});

// ---------- Phone sign-in ----------
const phoneAuthForm = document.getElementById('phone-auth-form');
const phoneInput = document.getElementById('phone-input');
const phoneCodeForm = document.getElementById('phone-code-form');
const phoneCodeInput = document.getElementById('phone-code-input');
let confirmationResult = null;

phoneAuthForm.addEventListener('submit', (e) => {
  e.preventDefault();
  clearAuthError();

  if (!window.recaptchaVerifier) {
    window.recaptchaVerifier = new firebase.auth.RecaptchaVerifier('recaptcha-container', {
      size: 'invisible',
    });
  }

  auth
    .signInWithPhoneNumber(phoneInput.value.trim(), window.recaptchaVerifier)
    .then((result) => {
      confirmationResult = result;
      phoneAuthForm.style.display = 'none';
      phoneCodeForm.style.display = 'block';
    })
    .catch(showAuthError);
});

phoneCodeForm.addEventListener('submit', (e) => {
  e.preventDefault();
  clearAuthError();
  if (!confirmationResult) return;
  confirmationResult.confirm(phoneCodeInput.value.trim()).catch(showAuthError);
});

// ---------- Sign out ----------
document.getElementById('sign-out-btn').addEventListener('click', () => {
  auth.signOut();
});
