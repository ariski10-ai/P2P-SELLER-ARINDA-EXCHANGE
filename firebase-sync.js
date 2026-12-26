import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged }
  from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { getFirestore, doc, getDoc, setDoc, onSnapshot }
  from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

const firebaseConfig = {
  apiKey: "...",
  authDomain: "...",
  projectId: "...",
  storageBucket: "...",
  messagingSenderId: "...",
  appId: "..."
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const btn = document.getElementById('btn-login');
const status = document.getElementById('sync-status');
let currentUser = null;
let timer = null;

btn.addEventListener('click', async () => {
  if (currentUser) { await signOut(auth); return; }
  await signInWithPopup(auth, new GoogleAuthProvider());
});

window.syncToCloud = () => {
  if (!currentUser || window.__applyingRemote) return;
  clearTimeout(timer);
  timer = setTimeout(async () => {
    await setDoc(doc(db, 'users', currentUser.uid), window.__getState(), { merge: true });
    status.textContent = 'Tersinkron: ' + new Date().toLocaleTimeString('id-ID');
  }, 800);
};

onAuthStateChanged(auth, async (user) => {
  currentUser = user;
  if (!user) {
    btn.textContent = 'Login Google untuk Sinkron';
    status.textContent = 'Belum login, data hanya di perangkat ini';
    return;
  }
  btn.textContent = 'Logout (' + user.email + ')';
  const ref = doc(db, 'users', user.uid);
  const snap = await getDoc(ref);
  if (snap.exists()) {
    window.__applyState(snap.data());
  } else if (window.__getState().ledgerData.length > 0) {
    await setDoc(ref, window.__getState());
  }
  onSnapshot(ref, (s) => {
    if (s.exists() && !s.metadata.hasPendingWrites) window.__applyState(s.data());
  });
  status.textContent = 'Login sebagai ' + user.email;
});