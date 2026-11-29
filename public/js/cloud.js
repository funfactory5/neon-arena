// Accounts met e-mail en wachtwoord via Firebase (Authentication + Firestore).
// Je profiel (munten, level, skins, outfits, dansjes) staat in users/<jouw-id>.
import { firebaseConfig } from './firebase-config.js';

const V = '11.10.0';
let fb = null; // { auth, db, mod }

export const cloudEnabled = () => !!firebaseConfig.apiKey;

async function init() {
  if (fb || !cloudEnabled()) return fb;
  const [app, auth, store] = await Promise.all([
    import(`https://www.gstatic.com/firebasejs/${V}/firebase-app.js`),
    import(`https://www.gstatic.com/firebasejs/${V}/firebase-auth.js`),
    import(`https://www.gstatic.com/firebasejs/${V}/firebase-firestore.js`),
  ]);
  const a = app.initializeApp(firebaseConfig);
  fb = { auth: auth.getAuth(a), db: store.getFirestore(a), A: auth, S: store };
  return fb;
}

// Firebase-foutcodes naar een leesbare sleutel voor de vertalingen
export function errKey(e) {
  const c = String(e?.code || '');
  if (c.includes('email-already-in-use')) return 'errEmailUsed';
  if (c.includes('invalid-email')) return 'errEmail';
  if (c.includes('weak-password')) return 'errWeak';
  if (c.includes('invalid-credential') || c.includes('wrong-password') || c.includes('user-not-found')) return 'errLogin';
  if (c.includes('too-many-requests')) return 'errTooMany';
  if (c.includes('network')) return 'netError';
  return 'netError';
}

export async function onUser(cb) {
  const f = await init(); if (!f) return;
  f.A.onAuthStateChanged(f.auth, cb);
}
export async function register(email, pass, name, profile) {
  const f = await init();
  const cred = await f.A.createUserWithEmailAndPassword(f.auth, email, pass);
  await f.A.updateProfile(cred.user, { displayName: name });
  // lukt het opslaan niet meteen, dan probeert het spel het bij de volgende wijziging opnieuw
  try { await f.S.setDoc(f.S.doc(f.db, 'users', cred.user.uid), { name, profile: JSON.parse(JSON.stringify(profile)), updated: Date.now() }); }
  catch (e) { console.warn(e); }
  return cred.user;
}
export async function login(email, pass) {
  const f = await init();
  return (await f.A.signInWithEmailAndPassword(f.auth, email, pass)).user;
}
export async function logout() { const f = await init(); await f.A.signOut(f.auth); }
export async function resetPassword(email) { const f = await init(); await f.A.sendPasswordResetEmail(f.auth, email); }
export async function loadProfile(user) {
  const f = await init();
  const snap = await f.S.getDoc(f.S.doc(f.db, 'users', user.uid));
  return snap.exists() ? snap.data() : null;
}
export async function saveProfile(user, name, profile) {
  const f = await init();
  await f.S.setDoc(f.S.doc(f.db, 'users', user.uid), { name, profile: JSON.parse(JSON.stringify(profile)), updated: Date.now() }, { merge: true });
}
