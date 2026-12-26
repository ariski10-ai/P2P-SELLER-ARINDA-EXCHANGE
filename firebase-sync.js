import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged }
  from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { getFirestore, doc, getDoc, setDoc, onSnapshot }
  from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyDbrhwgRjsSXQ3S1I5vE6GalcLB6EGbACs",
  authDomain: "p2p-arindaexchange.firebaseapp.com",
  projectId: "p2p-arindaexchange",
  storageBucket: "p2p-arindaexchange.firebasestorage.app",
  messagingSenderId: "255432256626",
  appId: "1:255432256626:web:b9e7bd6798e1f0e1f8a6eb",
  measurementId: "G-0XF15VLZ2B"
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
   await setDoc(doc(db, 'shared', 'arindaexchange'), window.__getState(), { merge: true });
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
  const ref = doc(db, 'shared', 'arindaexchange');
  const snap = await getDoc(ref);
   const local = window.__getState();
  if (snap.exists() && (snap.data().ledgerData || []).length > 0) {
    window.__applyState(snap.data());
  } else if (local.ledgerData.length > 0) {
    await setDoc(ref, local);
  }
   onSnapshot(ref, (s) => {
    if (s.exists() && !s.metadata.hasPendingWrites && (s.data().ledgerData || []).length > 0) window.__applyState(s.data());
  });
  status.textContent = 'Login sebagai ' + user.email;
});