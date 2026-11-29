/* ===== كنوز — المزامنة مع لوحة الإدارة والرسائل (اختيارية وتعمل في الخلفية) =====
   - بلا حساب: دخول مجهول تلقائي (Firebase Anonymous)؛ التقدّم يبقى على الجهاز ويُرسل ملخّصه للوحة.
   - خيار إضافي في ركن الوالدين: ربط الحساب بـ Google أو بالإيميل لحفظ التقدّم واستعادته على أي جهاز.
   - يُرسل فقط: الاسم الأول، العمر، الشخصية، النقاط ونسب التقدّم وآخر نشاط. لا صور ولا مواقع ولا أرقام.
   - لا يعمل إلا عند الاتصال بالإنترنت؛ التطبيق كله يعمل بدونه كما هو.
   - مفتاح Firebase العام ليس سرًا؛ الحماية في قواعد Firestore (firestore.rules). */
(function () {
  'use strict';
  const K = window.K, CL = (K.cloud = { ready: false, user: null, inbox: null, unread: 0 });
  const CFG = { apiKey: 'AIzaSyAo5gQN66Dzo-OmPtafmYX_dWxhYVAdHK4', authDomain: 'portugues-com-said.firebaseapp.com', projectId: 'portugues-com-said', storageBucket: 'portugues-com-said.firebasestorage.app', messagingSenderId: '1010796813043', appId: '1:1010796813043:web:e3517943625980eb4a7586' };
  const SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
  const FAM = 'konoz_families', INBOX = 'konoz_inbox', BACKUP = 'konoz_backups';
  let auth = null, db = null, store = null, pushT = null, listeners = [];
  const load = (f) => new Promise((res, rej) => { const s = document.createElement('script'); s.src = SDK + f; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
  const emit = () => listeners.forEach((fn) => { try { fn(CL); } catch (e) {} });
  CL.on = (fn) => listeners.push(fn);
  CL.enabled = () => !(store && store.state.meta.cloudOff);

  function summary() {
    const st = store.state, H = K.app.helpers;
    return st.order.map((id) => st.profiles[id]).filter(Boolean).map((p) => {
      const days = Object.keys(p.log || {}).sort();
      const sec = {}; (K.content.sections || []).forEach((s) => { try { sec[s.id] = H(p).secProgress(s.id); } catch (e) {} });
      return { id: p.id, name: String(p.name || '').slice(0, 20), age: p.age, avatar: p.avatar, xp: p.xp || 0, coins: p.coins || 0,
        level: (K.levelInfo(p.xp || 0) || {}).title || '', lessons: Object.keys(p.lessons || {}).length, badges: Object.keys(p.badges || {}).length,
        minutes: Math.round((p.timeSec || 0) / 60), lastDay: days[days.length - 1] || '', placed: !!p.diagDone, sections: sec };
    });
  }
  CL.push = function (now) {
    clearTimeout(pushT);
    const go = () => {
      if (!CL.user || !db || !CL.enabled()) return;
      const u = CL.user, kids = summary(); if (!kids.length) return;
      db.collection(FAM).doc(u.uid).set({ children: kids, kids: kids.length, provider: u.isAnonymous ? 'guest' : ((u.providerData[0] || {}).providerId || 'account'),
        email: u.email || '', app: K.VERSION, updatedAt: firebase.firestore.FieldValue.serverTimestamp() }, { merge: true }).catch(() => {});
      if (!u.isAnonymous) db.collection(BACKUP).doc(u.uid).set({ data: store.exportData(), at: firebase.firestore.FieldValue.serverTimestamp() }).catch(() => {});
    };
    if (now) go(); else pushT = setTimeout(go, 8000);
  };

  /* ---------- الرسائل: مستند واحد لكل عائلة، فيه سلسلة الرسائل والردود ---------- */
  function watchInbox() {
    db.collection(INBOX).doc(CL.user.uid).onSnapshot((d) => {
      CL.inbox = d.exists ? d.data() : { items: [] };
      CL.unread = (CL.inbox.items || []).filter((m) => m.from === 'a' && !m.seen).length; emit();
    }, () => {});
  }
  CL.send = function (text) {
    text = String(text || '').trim().slice(0, 1000); if (!text || !CL.user) return Promise.reject(new Error('empty'));
    const ref = db.collection(INBOX).doc(CL.user.uid);
    const names = summary().map((k) => k.name).join('، ');
    return db.runTransaction(async (tx) => {
      const d = await tx.get(ref); const items = (d.exists && d.data().items) || [];
      items.push({ from: 'u', t: text, at: Date.now() });
      tx.set(ref, { items: items.slice(-100), names: names, email: CL.user.email || '', open: true, lastAt: Date.now() }, { merge: true });
    });
  };
  CL.markSeen = function () {
    if (!CL.unread || !CL.user) return;
    const ref = db.collection(INBOX).doc(CL.user.uid);
    db.runTransaction(async (tx) => { const d = await tx.get(ref); if (!d.exists) return; tx.update(ref, { items: (d.data().items || []).map((m) => m.from === 'a' ? Object.assign({}, m, { seen: true }) : m) }); }).catch(() => {});
  };

  /* ---------- الحساب: ربط الدخول المجهول بـ Google أو بالإيميل (دون فقدان شيء) ---------- */
  const restoreOffer = async (uid) => {
    try { const b = await db.collection(BACKUP).doc(uid).get(); return b.exists ? b.data().data : null; } catch (e) { return null; }
  };
  CL.linkGoogle = async function () {
    const pr = new firebase.auth.GoogleAuthProvider();
    try { await auth.currentUser.linkWithPopup(pr); }
    catch (e) {
      if (e.code === 'auth/credential-already-in-use' || e.code === 'auth/email-already-in-use') { await auth.signInWithCredential(e.credential); return { existing: await restoreOffer(auth.currentUser.uid) }; }
      if (/popup|operation-not-supported/.test(e.code || '')) { await auth.currentUser.linkWithRedirect(pr); return {}; }
      throw e;
    }
    CL.push(true); return {};
  };
  CL.linkEmail = async function (email, pw, existing) {
    const cred = firebase.auth.EmailAuthProvider.credential(email, pw);
    if (existing) { await auth.signInWithEmailAndPassword(email, pw); return { existing: await restoreOffer(auth.currentUser.uid) }; }
    await auth.currentUser.linkWithCredential(cred); CL.push(true); return {};
  };
  CL.signOut = async function () { await auth.signOut(); };
  CL.errText = (e) => ({ 'auth/wrong-password': 'كلمة المرور غير صحيحة', 'auth/invalid-credential': 'الإيميل أو كلمة المرور غير صحيحة', 'auth/user-not-found': 'لا يوجد حساب بهذا الإيميل',
    'auth/email-already-in-use': 'هذا الإيميل مسجّل من قبل؛ اختر «لدي حساب»', 'auth/weak-password': 'كلمة المرور قصيرة (6 أحرف على الأقل)', 'auth/invalid-email': 'الإيميل غير صحيح',
    'auth/network-request-failed': 'لا يوجد اتصال بالإنترنت', 'auth/popup-closed-by-user': 'أُغلقت نافذة الدخول', 'auth/operation-not-allowed': 'هذا النوع من الدخول غير مفعّل بعد' })[e && e.code] || 'تعذّر الإكمال، حاول مرة أخرى';

  CL.start = function (st) {
    store = st;
    if (!CL.enabled() || typeof fetch === 'undefined' || location.protocol === 'file:' || window.__KONOZ_TEST__) return;
    const boot = () => {
      if (CL.ready || !navigator.onLine) return; CL.ready = 'loading';
      load('firebase-app-compat.js').then(() => Promise.all([load('firebase-auth-compat.js'), load('firebase-firestore-compat.js')])).then(() => {
        firebase.initializeApp(CFG); auth = firebase.auth(); db = firebase.firestore(); CL.ready = true;
        auth.onAuthStateChanged((u) => {
          if (!u) { auth.signInAnonymously().catch(() => {}); return; }
          const first = !CL.user || CL.user.uid !== u.uid; CL.user = u; emit();
          if (first) { watchInbox(); CL.push(true); }
        });
        const prevSave = store.onSave; store.onSave = (json) => { if (prevSave) prevSave(json); CL.push(); };
      }).catch(() => { CL.ready = false; });
    };
    setTimeout(boot, 2500); window.addEventListener('online', boot);
  };
})();
