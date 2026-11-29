/* كنوز — هيكل التطبيق والشاشات */
(function () {
  const U = K.ui, C = K.content, h = U.esc, $ = U.$, $$ = U.$$;
  const storage = (function () { // تخزين محلي آمن؛ إن مُنع (بيئة مقيّدة) نستخدم ذاكرة مؤقتة وننبّه
    try { const ls = window.localStorage; ls.setItem('konoz.t', '1'); ls.removeItem('konoz.t'); return ls; }
    catch (e) { const m = {}; K.memoryOnly = true; return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } }; }
  })();
  const store = K.createStore(storage);
  /* نسخة مرآتية في IndexedDB: إن مُسح localStorage (مثل تنظيف المتصفح) نستعيد التقدم منها تلقائيًا */
  const IDB = {
    open() { return new Promise((res, rej) => { try { const r = indexedDB.open('konoz', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); } catch (e) { rej(e); } }); },
    put(json) { clearTimeout(IDB._t); IDB._t = setTimeout(() => { IDB.open().then((db) => { const tx = db.transaction('kv', 'readwrite'); tx.objectStore('kv').put(json, 'state'); }).catch(() => {}); }, 400); },
    get() { return IDB.open().then((db) => new Promise((res) => { const r = db.transaction('kv').objectStore('kv').get('state'); r.onsuccess = () => res(r.result || null); r.onerror = () => res(null); })).catch(() => null); }
  };
  if (typeof indexedDB !== 'undefined') store.onSave = (json) => IDB.put(json);
  const now = () => Date.now();
  const A = (K.app = {});
  A.idb = IDB;
  const view = () => $('#view');
  let hist = [], cur = null, tracking = false;

  const DEFAULT_SET = K.defaultSettings(8);
  A.settings = () => { const p = store.active(); return p ? p.settings : DEFAULT_SET; };
  A.store = store;
  const P = () => store.active();
  const save = () => store.save();

  /* ---------- أدوات المنهج ---------- */
  const lessonsOf = (s) => C.lessons.filter((l) => l.s === s).sort((a, b) => a.lv - b.lv);
  const sec = (id) => C.sections.find((s) => s.id === id);
  const levelIn = (p, s) => (p.placement && p.placement[s]) || p.band;
  const done = (p, id) => !!p.lessons[id];
  const ready = (p, L) => L.pre.every((x) => done(p, x)) && L.lv <= levelIn(p, L.s);
  function recommended(p, s) {
    const ls = lessonsOf(s);
    return ls.find((L) => !done(p, L.id) && ready(p, L)) || ls.find((L) => !done(p, L.id)) || null;
  }
  function lessonState(p, L) {
    if (done(p, L.id)) return 'done';
    const r = recommended(p, L.s);
    if (r && r.id === L.id) return 'next';
    return ready(p, L) ? 'open' : 'adv';
  }
  const secProgress = (p, s) => { const ls = lessonsOf(s); return ls.length ? Math.round((ls.filter((l) => done(p, l.id)).length / ls.length) * 100) : 0; };
  const lessonQids = () => new Set(Object.keys(C.qById));
  function poolFor(p, sections, n) { // أسئلة مناسبة لمستوى الطفل في كل قسم
    const qs = Object.values(C.qById).filter((q) => (!sections || sections.indexOf(q.s) >= 0) && q.lv <= levelIn(p, q.s));
    return U.shuffle(qs).slice(0, n);
  }
  A.helpers = (p) => ({
    sectionDone: (s) => lessonsOf(s).every((l) => done(p, l.id)),
    secProgress: (s) => secProgress(p, s),
    mastered: Object.keys(p.items).filter((id) => K.srs.status(p, id, now()) === 'mastered').length
  });
  function checkBadges(p) {
    p.badges = p.badges || {};
    const hp = A.helpers(p); const got = [];
    C.badges.forEach((b) => { if (!p.badges[b.id] && b.test(p, hp)) { p.badges[b.id] = now(); got.push(b); } });
    got.forEach((b, i) => setTimeout(() => { U.toast('🏅 وسام جديد: ' + b.t + ' ' + b.e); U.sfx('badge'); if (i === 0) setTimeout(() => K.audio.siraj('badge', { then: [{ text: 'وسام جديد: ' + b.t + '.', voice: 'siraj' }] }), 900); }, 1600 + i * 1600));
    const lv = K.levelInfo(p.xp).n;
    if (p.lastLevel && lv > p.lastLevel) setTimeout(() => { U.sfx('levelup'); U.confetti(); U.toast('🚀 مستوى جديد: ' + K.levelInfo(p.xp).title); setTimeout(() => K.audio.siraj('levelUp', { then: [{ text: 'مستوى جديد: ' + K.levelInfo(p.xp).title + '.', voice: 'siraj' }] }), 1200); }, 600 + got.length * 1700);
    p.lastLevel = lv;
    return got;
  }
  function checkLevelUp(p, s) { // إنهاء جميع دروس المستوى الحالي في القسم ← مكافأة 200 والانتقال للمستوى التالي
    const lvl = levelIn(p, s); const ls = lessonsOf(s).filter((l) => l.lv === lvl);
    if (ls.length && ls.every((l) => done(p, l.id))) {
      const pts = K.rewards.award(p, 'lv:' + s + ':' + lvl, K.config.points.levelDone, now());
      if (lvl < 3) { p.placement = p.placement || {}; p.placement[s] = lvl + 1; }
      return pts;
    }
    return 0;
  }

  /* ---------- التنقل ---------- */
  A.go = function (name, params, replace) {
    U.stopSpeak(); if (A._qa) { A._qa.pause(); A._qa = null; } clearTimeout(A._showT);
    if (cur && !replace) hist.push(cur);
    cur = { name: name, params: params || {} };
    render();
  };
  A.back = function () { U.stopSpeak(); if (A._qa) { A._qa.pause(); A._qa = null; } clearTimeout(A._showT); cur = hist.pop() || { name: 'home', params: {} }; render(); };
  A.home = function (tab) { U.stopSpeak(); if (A._qa) { A._qa.pause(); A._qa = null; } clearTimeout(A._showT); hist = []; cur = { name: tab || 'home', params: {} }; render(); };

  const TABS = [['home', '🏠', 'الرئيسية'], ['learn', '📚', 'التعلم'], ['play', '🎮', 'اللعب'], ['rewards', '🏆', 'الجوائز'], ['me', '🙂', 'ملفي']];
  const FULL = { voices: 1, welcome: 1, create: 1, diag: 1, lesson: 1, session: 1, game: 1, story: 1, branch: 1, who: 1 };

  function render() {
    const p = P();
    if (!p && cur.name !== 'create' && cur.name !== 'welcome' && cur.name !== 'voices') cur = { name: store.list().length ? 'who' : 'welcome', params: {} };
    const app = $('#app');
    app.className = 'theme-' + ((p && p.equipped.theme) || 'sunny') + (A.settings().motion ? '' : ' nomotion');
    const full = !!FULL[cur.name];
    $('#top').innerHTML = full || !p ? '' : topBar(p);
    $('#top').style.display = full || !p ? 'none' : '';
    $('#tabs').style.display = full ? 'none' : '';
    $('#tabs').innerHTML = TABS.map((t) => '<button class="tab' + (tabOf(cur.name) === t[0] ? ' on' : '') + '" data-tab="' + t[0] + '"><span>' + t[1] + '</span>' + t[2] + '</button>').join('');
    $$('#tabs .tab').forEach((b) => b.onclick = () => A.home(b.dataset.tab));
    tracking = { lesson: 1, session: 1, game: 1, story: 1, branch: 1 }[cur.name] === 1;
    const fn = S[cur.name] || S.home;
    view().scrollTop = 0; window.scrollTo(0, 0);
    fn(view(), cur.params);
    const tb = $('[data-act=who]'); if (tb) tb.onclick = () => A.go('who');
  }
  function tabOf(n) { return { section: 'learn', map: 'learn', review: 'home', knowledge: 'me', quizmenu: 'play', family: 'play', store: 'rewards', settings: 'me', voices: 'me' }[n] || n; }
  function topBar(p) {
    const L = K.levelInfo(p.xp);
    return '<button class="who" data-act="who">' + U.avatarHTML(p, 40) + '<span><b>' + h(p.name) + '</b><small>' + h(L.title) + '</small></span></button>' +
      '<div class="stats"><span class="chip-stat" title="نقاط الخبرة">⭐ ' + p.xp + '</span><span class="chip-stat coin" title="الرصيد">🪙 ' + p.coins + '</span></div>';
  }
  const backBtn = (label) => '<button class="btn back" data-act="back">→ ' + h(label || 'رجوع') + '</button>';
  function wire(el) {
    $$('[data-act=back]', el).forEach((b) => b.onclick = A.back);
    $$('[data-go]', el).forEach((b) => b.onclick = () => { const [n, a] = b.dataset.go.split('|'); A.go(n, a ? JSON.parse(a) : {}); });
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-say]');
    if (b && b.tagName === 'BUTTON' && !b.classList.contains('opt')) { e.stopPropagation(); const host = b.closest('.bubble') || b.parentElement; K.audio.play(K.audio.sentences(b.dataset.say).map((t) => ({ text: t, el: host, voice: b.dataset.voice, pause: 300 })), { force: true }); return; }
    const t = e.target.closest('button, .tile, [data-go]');
    if (t && !t.closest('.opt, .opt-wrap, .q-audio, .mem, .pad, .narr-bar, .speak, [data-say], .avatar-pick, .shop-i')) U.sfx('tap');
  }, true);
  ['pointerdown', 'touchstart', 'keydown'].forEach((ev) => document.addEventListener(ev, () => K.audio.unlock(), { passive: true }));
  document.addEventListener('visibilitychange', () => { if (document.hidden) K.audio.stop(); });
  /* جمل قابلة للتمييز أثناء القراءة (تزامن النص مع الصوت) */
  const sentHTML = (t) => K.audio.sentences(t).map((x) => '<span class="sent">' + h(x) + '</span>').join(' ');
  const sentItems = (box, voice) => $$('.sent', box).map((sp) => ({ text: sp.textContent, el: sp, pause: 420, voice: voice }));
  /* شريط تحكم الراوي: استمع / إيقاف مؤقت / استكمال */
  function narrBar(el, getItems, opts) {
    opts = opts || {};
    const bar = $('.narr-bar', el); if (!bar) return null;
    const ps = $('[data-n=pause]', bar), go = $('[data-n=play]', bar);
    go.onclick = () => K.audio.play(getItems(), { force: true, onDone: opts.onDone });
    ps.onclick = () => K.audio.toggle();
    const off = K.audio.onState((st) => { if (!ps.isConnected) { off(); return; } ps.disabled = !st.speaking; ps.textContent = st.paused ? '▶️ استكمل' : '⏸️ إيقاف'; });
    return () => go.onclick();
  }
  const NARR = '<div class="narr-bar"><button class="btn speak-btn" data-n="play">🔊 استمع</button><button class="btn ghost" data-n="pause" disabled>⏸️ إيقاف</button></div>';
  /* التلاوة: ملفات آية بآية من مصدر مرخّص (audio/quran/manifest.json)، بلا أي نطق آلي */
  const ayahList = (c) => { const out = []; if (!c.ayat) return out; for (let a = c.ayat.from; a <= c.ayat.to; a++) out.push(String(c.ayat.s).padStart(3, '0') + String(a).padStart(3, '0')); return out; };
  const quranReady = (c) => { const q = K.audio.quran; return !!(q && q.files && ayahList(c).length && ayahList(c).every((k) => q.files[k])); };
  const quranBox = (c) => quranReady(c)
    ? '<div class="quran-bar"><button class="btn speak-btn" data-qa="1">▶️ استمع للتلاوة</button><button class="btn ghost" data-qa="3">🔁 كل آية 3 مرات للحفظ</button></div><p class="muted tiny">🎙️ ' + h(K.audio.quran.name || '') + ' — ' + h(K.audio.quran.source || '') + '</p>'
    : '<p class="muted small">📿 نص قرآني: لا نستخدم النطق الآلي لتلاوة القرآن. ستظهر هنا التلاوة المسجّلة المرخّصة بعد تحميلها؛ وحتى ذلك الحين تُقرأ الآيات من المصحف مع أحد الوالدين.</p>';
  function wireQuran(el, c) {
    if (!c.quran || !quranReady(c)) return;
    const files = ayahList(c).map((k) => K.audio.base + K.audio.quran.files[k]);
    $$('[data-qa]', el).forEach((b) => b.onclick = () => {
      K.audio.stop(); if (A._qa) A._qa.pause();
      const rep = +b.dataset.qa; let i = 0, n = 0;
      const a = (A._qa = new Audio());
      const play = () => { a.src = files[i]; a.play().catch(() => U.toast('تعذّر تشغيل التلاوة')); };
      a.onended = () => { if (A._qa !== a) return; if (++n < rep) return setTimeout(play, 900); n = 0; if (++i < files.length) setTimeout(play, 500); };
      play();
    });
  }
  const reviewTag = (L) => L && L.s === 'deen' && L.review !== 'approved' ? '<div class="review-tag">🟡 محتوى ديني قيد المراجعة الشرعية — نسخة تجريبية للأسرة وليس محتوى معتمدًا بعد</div>' : '';
  const goAttr = (n, a) => 'data-go="' + n + (a ? '|' + h(JSON.stringify(a)) : '') + '"';

  /* ---------- تتبع وقت التعلم ---------- */
  setInterval(() => {
    const p = P(); if (!p || !tracking || document.hidden) return;
    p.timeSec++; K.logAdd(p, now(), 'sec', 1);
    if (p.timeSec % 15 === 0) save();
  }, 1000);
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });

  const S = {};

  /* ===== 1. الترحيب ===== */
  S.welcome = function (el) {
    el.innerHTML = '<div class="hero">' + U.mascot('happy', 130) + '<h1 class="logo">كنوز <small>KONOZ</small></h1><p class="slogan">كل يوم نكتشف كنزًا جديدًا ✨</p>' +
      U.say('مرحبًا! أنا سِراج، فانوسك الصغير. سأرافقك في رحلة البحث عن كنوز المعرفة!') +
      '<button class="btn primary huge" data-go="create">🚀 لنبدأ المغامرة</button>' +
      (store.list().length ? '<button class="btn ghost" data-go="who">لدي ملف بالفعل</button>' : '') +
      '<p class="muted small">لا إعلانات، لا مشتريات، ولا جمع لبياناتك. كل شيء محفوظ على هذا الجهاز فقط.</p></div>';
    wire(el);
  };

  /* ===== 2-3. إنشاء ملف الطفل: الاسم، العمر، الشخصية ===== */
  const AVATARS = ['🦁', '🐱', '🐼', '🦊', '🐰', '🐢', '🐧', '🦉', '🐨', '🐸', '🐵', '🐳'];
  S.create = function (el, prm) {
    const st = prm.st || { step: 1, name: '', age: null, avatar: null };
    const steps = '<div class="steps">' + [1, 2, 3].map((i) => '<i class="' + (i <= st.step ? 'on' : '') + '"></i>').join('') + '</div>';
    if (st.step === 1) {
      el.innerHTML = '<div class="pane">' + (store.list().length ? backBtn() : '') + steps + U.say('ما اسمك الأول؟ اكتبه هنا، أو اطلب من أحد والديك المساعدة.') +
        '<input class="input huge" id="nm" maxlength="20" placeholder="اسمك الأول" value="' + h(st.name) + '" autocomplete="off">' +
        '<p class="muted small">يكفي الاسم الأول أو اسم مستعار. لا نطلب بريدًا أو هاتفًا.</p><button class="btn primary huge" id="nx">التالي ←</button></div>';
      const inp = $('#nm', el); setTimeout(() => inp.focus(), 50);
      const go = () => { const v = inp.value.trim(); if (!v) { inp.classList.add('shake'); setTimeout(() => inp.classList.remove('shake'), 500); return; } st.name = v; st.step = 2; A.go('create', { st: st }, true); };
      $('#nx', el).onclick = go; inp.onkeydown = (e) => { if (e.key === 'Enter') go(); };
    } else if (st.step === 2) {
      el.innerHTML = '<div class="pane">' + steps + U.say('أهلًا ' + st.name + '! كم عمرك؟', null, 'أهلًا بك! كم عمرك؟') +
        '<div class="grid ages">' + [4, 5, 6, 7, 8, 9, 10, 11, 12].map((a) => '<button class="btn age' + (st.age === a ? ' on' : '') + '" data-a="' + a + '">' + a + '</button>').join('') + '</div>' +
        '<div class="row"><button class="btn ghost" id="pv">→ السابق</button></div></div>';
      $$('[data-a]', el).forEach((b) => b.onclick = () => { st.age = +b.dataset.a; st.step = 3; A.go('create', { st: st }, true); });
      $('#pv', el).onclick = () => { st.step = 1; A.go('create', { st: st }, true); };
    } else {
      el.innerHTML = '<div class="pane">' + steps + U.say('اختر صديقك الذي سيمثّلك في المغامرة!') +
        '<div class="grid avatars">' + AVATARS.map((a) => '<button class="avatar-pick" data-v="' + a + '">' + a + '</button>').join('') + '</div>' +
        '<div class="row"><button class="btn ghost" id="pv">→ السابق</button></div></div>';
      $$('[data-v]', el).forEach((b) => b.onclick = () => {
        const p = store.createProfile(st.name, st.age, b.dataset.v);
        U.sfx('open'); U.confetti(); A.home('diag'); void p;
      });
      $('#pv', el).onclick = () => { st.step = 2; A.go('create', { st: st }, true); };
    }
  };

  /* ===== 4. اختبار تحديد المستوى (تكيّفي، بلا إحراج) ===== */
  S.diag = function (el, prm) {
    const p = P();
    const st = prm.st || { area: 0, step: 0, passed: {}, started: false };
    if (!st.started) {
      el.innerHTML = '<div class="pane center">' + U.mascot('wow', 120) + '<h2>رحلة الاستكشاف الأولى 🧭</h2>' +
        U.say('سأسألك بعض الأسئلة القصيرة لأعرف من أين نبدأ رحلتك. لا تقلق، لا توجد درجات هنا!') +
        '<button class="btn primary huge" id="go">هيا بنا!</button><button class="btn ghost" id="skip">تخطّي الآن والبدء حسب العمر</button></div>';
      $('#go', el).onclick = () => { st.started = true; A.go('diag', { st: st }, true); };
      $('#skip', el).onclick = () => finishDiag(p, null);
      return;
    }
    const area = C.diag[st.area];
    if (!area) return finishDiag(p, st.passed);
    const q = C.qById[area.qs[st.step]];
    el.innerHTML = '<div class="pane"><div class="diag-top"><span class="tag">' + h(area.label) + '</span><div class="progress"><i style="width:' + Math.round((st.area / C.diag.length) * 100) + '%"></i></div></div><div class="q-card"></div><div class="feedback"></div></div>';
    K.engine.renderQuestion($('.q-card', el), q, (ok) => {
      U.sfx(ok ? 'correct' : 'select');
      const fb = $('.feedback', el); fb.className = 'feedback show good';
      fb.innerHTML = '<p><b>' + (ok ? U.praise() : 'شكرًا! هذا يساعدني أن أختار لك الأفضل 😊') + '</b></p><button class="btn primary wide">التالي ←</button>';
      $('button', fb).onclick = () => {
        if (ok) { st.passed[area.area] = st.step + 1; st.step++; if (st.step >= area.qs.length) { st.area++; st.step = 0; } }
        else { st.area++; st.step = 0; }
        A.go('diag', { st: st }, true);
      };
    });
  };
  function finishDiag(p, passed) {
    p.placement = {};
    C.diag.forEach((a) => a.sections.forEach((s) => {
      // المستوى = أعلى مستوى أجاب عنه بنجاح؛ ومن لم يُجب يبدأ بالأساسيات دون إحراج
      p.placement[s] = passed ? Math.max(1, Math.min(3, passed[a.area] || 1)) : p.band;
    }));
    p.placement.akhlaq = p.band; p.placement.qasas = Math.min(2, p.band);
    p.diagDone = true; save();
    const el = view();
    el.innerHTML = '<div class="pane center">' + U.mascot('happy', 110) + '<h2>جاهز للمغامرة! 🎉</h2>' +
      U.say('رائع يا ' + p.name + '! جهّزت لك رحلة تناسبك. ويمكنك دائمًا استكشاف كل العوالم بحرية.', null, 'رائع! جهّزت لك رحلة تناسبك. ويمكنك دائمًا استكشاف كل العوالم بحرية.') +
      '<div class="place">' + C.sections.map((s) => '<div class="place-i" style="--c:' + s.color + '"><span>' + s.icon + '</span>' + h(s.title) + '<b>مستوى ' + p.placement[s.id] + '</b></div>').join('') + '</div>' +
      '<button class="btn primary huge" id="h">🏠 إلى الصفحة الرئيسية</button></div>';
    U.confetti(); U.sfx('win');
    $('#h', el).onclick = () => A.home('home');
  }

  /* ===== 19. التبديل بين الأطفال ===== */
  S.who = function (el) {
    const list = store.list();
    el.innerHTML = '<div class="pane center">' + U.mascot('happy', 90) + '<h2>من سيلعب الآن؟</h2><div class="grid kids">' +
      list.map((p) => '<button class="kid" data-id="' + p.id + '">' + U.avatarHTML(p, 72) + '<b>' + h(p.name) + '</b><small>⭐ ' + p.xp + ' · ' + h(K.levelInfo(p.xp).title) + '</small></button>').join('') +
      '<button class="kid add" data-go="create"><span class="avatar" style="--s:72px">➕</span><b>طفل جديد</b></button></div>' +
      (P() ? '<button class="btn ghost" data-act="back">→ رجوع</button>' : '') + '</div>';
    $$('[data-id]', el).forEach((b) => b.onclick = () => { store.setActive(b.dataset.id); U.sfx('open'); const p = P(); A.home(p.diagDone ? 'home' : 'diag'); });
    wire(el);
  };

  /* ===== 5. الرئيسية + 11. مغامرة اليوم ===== */
  function dailyPlan(p) {
    const d = K.dayKey(now());
    if (p.daily[d]) return p.daily[d];
    const day = new Date().getDate();
    const items = [];
    const add = (kind, s) => { const L = recommended(p, s); if (L) items.push({ k: 'lesson', id: L.id, s: s, t: L.title, e: sec(s).icon }); };
    add('lesson', 'deen'); add('lesson', day % 2 ? 'thaqafa' : 'alam'); add('lesson', 'ulum');
    items.push(day % 2 ? { k: 'game', g: 'memory', t: 'لعبة الذاكرة', e: '🃏' } : { k: 'game', g: 'maze', t: 'متاهة الكنز', e: '🌀' });
    items.push({ k: 'review', t: 'مراجعة الكنوز', e: '🔁' });
    items.push({ k: 'qotd', t: 'سؤال اليوم', e: '❓' });
    // تنظيف السجلات القديمة لتوفير المساحة
    Object.keys(p.daily).forEach((k) => { if (k < K.dayKey(now() - 14 * 86400000)) delete p.daily[k]; });
    p.daily[d] = { items: items, done: {} }; save();
    return p.daily[d];
  }
  function markDaily(p, key) {
    const d = p.daily[K.dayKey(now())]; if (!d || d.done[key]) return;
    d.done[key] = 1; save();
    if (d.items.every((it) => isDailyDone(p, d, it)) && !d.celebrated) { d.celebrated = 1; save(); setTimeout(() => { U.sfx('daily'); U.toast('🏆 أنهيت مغامرة اليوم!'); setTimeout(() => K.audio.siraj('dailyDone'), 1200); }, 2600); }
  }
  const dkey = (it) => it.k + ':' + (it.id || it.g || '');
  function isDailyDone(p, plan, it) {
    if (plan.done[dkey(it)]) return true;
    const r = it.k === 'lesson' && p.lessons[it.id];
    return !!(r && K.dayKey(r.lastAt || r.firstAt) === K.dayKey(now()));
  }
  function qotd(p) {
    const d = K.dayKey(now()); const pool = Object.values(C.qById).filter((q) => q.lv <= p.band && q.t !== 'match' && q.t !== 'order');
    let hsh = 0; (d + p.id).split('').forEach((c) => hsh = (hsh * 31 + c.charCodeAt(0)) >>> 0);
    return pool[hsh % pool.length];
  }
  S.home = function (el) {
    const p = P(); if (!p.diagDone) return A.home('diag');
    const plan = dailyPlan(p); const due = K.srs.dueList(p, now(), lessonQids()).length;
    const L = K.levelInfo(p.xp); const wk = K.rewards.weekly(p, now()); if (wk.points) { save(); U.toast('🎯 أنجزت تحدي الأسبوع! +' + wk.points); U.confetti(); }
    const doneCount = plan.items.filter((it) => isDailyDone(p, plan, it)).length;
    const hr = new Date().getHours();
    el.innerHTML = '<div class="pane">' + U.say((hr < 12 ? 'صباح الخير' : 'مساء الخير') + ' يا ' + p.name + '! ' + (doneCount === plan.items.length ? 'أنهيت مغامرة اليوم كلها، أنت بطل! 🏆' : 'هذه مغامرتك اليوم، حوالي 10 إلى 15 دقيقة.'), null, (hr < 12 ? 'صباح الخير' : 'مساء الخير') + '! ' + (doneCount === plan.items.length ? 'أنهيت مغامرة اليوم كلها، أنت بطل! 🏆' : 'هذه مغامرتك اليوم، حوالي 10 إلى 15 دقيقة.')) +
      '<div class="lvl card"><div class="lvl-row"><b>المستوى ' + L.n + ': ' + h(L.title) + '</b><span>' + (L.to ? (L.to - p.xp) + ' نقطة للمستوى التالي' : 'أعلى مستوى!') + '</span></div><div class="progress big"><i style="width:' + L.pct + '%"></i></div></div>' +
      '<h3 class="h">🗺️ مغامرة اليوم <small>' + doneCount + ' / ' + plan.items.length + '</small></h3><div class="daily">' +
      plan.items.map((it) => {
        const ok = isDailyDone(p, plan, it); let sub = '';
        if (it.k === 'review') sub = due ? due + ' معلومة تنتظرك' : 'لا مراجعات مستحقة الآن';
        if (it.k === 'lesson') sub = sec(it.s).title;
        return '<button class="daily-i' + (ok ? ' ok' : '') + '" data-d="' + h(JSON.stringify(it)) + '"><span class="e">' + (ok ? '✅' : it.e) + '</span><span><b>' + h(it.t) + '</b><small>' + h(sub) + '</small></span><span class="go">←</span></button>';
      }).join('') + '</div>' +
      '<div class="card week"><b>🎯 تحدي الأسبوع</b><p class="small">أكمل ' + wk.goal.lessons + ' دروس و' + wk.goal.reviews + ' مراجعات هذا الأسبوع (+' + K.config.points.weekly + ')</p>' +
      '<div class="row2"><span>📘 ' + Math.min(wk.lessons, wk.goal.lessons) + '/' + wk.goal.lessons + '</span><span>🔁 ' + Math.min(wk.reviews, wk.goal.reviews) + '/' + wk.goal.reviews + '</span>' + (wk.done ? '<span class="tag ok">مكتمل ✓</span>' : '') + '</div></div>' +
      knowCard(p) + backupNag() +
      '<div class="grid two"><button class="card tile" ' + goAttr('map') + '>🗺️<b>خريطة المغامرات</b></button><button class="card tile" ' + goAttr('family') + '>👨‍👩‍👧<b>مسابقة عائلية</b></button></div></div>';
    // سراج يرحّب بالطفل بصوته مرة في كل جلسة، ويدلّه على الخطوة التالية (لمن لا يجيد القراءة)
    A._greeted = A._greeted || {};
    if (!A._greeted[p.id] && p.settings.tts !== false) {
      A._greeted[p.id] = 1;
      const nextIt = plan.items.find((it) => !isDailyDone(p, plan, it));
      const then = p.settings.autoRead && nextIt ? [{ text: 'اضغط على: ' + nextIt.t, el: el.querySelector('.daily-i:not(.ok)'), pause: 200 }] : [];
      setTimeout(() => { if (el.isConnected) K.audio.siraj('greet', { name: p.name, then: then }); }, 500);
    }
    $$('[data-d]', el).forEach((b) => b.onclick = () => {
      const it = JSON.parse(b.dataset.d);
      if (it.k === 'lesson') A.go('lesson', { id: it.id, daily: dkey(it) });
      else if (it.k === 'game') A.go('game', { g: it.g, daily: dkey(it) });
      else if (it.k === 'review') { if (!due) { markDaily(p, dkey(it)); U.toast('لا توجد مراجعات الآن، أحسنت! ✅', { say: true }); A.home('home'); } else A.go('review', { daily: dkey(it) }); }
      else if (it.k === 'qotd') A.go('session', { kind: 'qotd', daily: dkey(it) });
    });
    wire(el);
  };

  function knowCounts(p) { return K.srs.counts(p, now(), Object.keys(C.qById)); }
  function knowCard(p) {
    const c = knowCounts(p);
    return '<button class="card know" ' + goAttr('knowledge') + '><b>💎 كنوزي المعرفية</b><span class="know-row"><span class="k m">💎 ' + c.mastered + '<small>أتقنتها</small></span><span class="k l">🌱 ' + c.learning + '<small>أتعلّمها</small></span><span class="k d">🔁 ' + c.due + '<small>للمراجعة</small></span><span class="k n">🆕 ' + c.new + '<small>جديدة</small></span></span></button>';
  }
  function backupNag() {
    const last = store.state.meta && store.state.meta.lastBackup; const any = store.list().some((x) => Object.keys(x.lessons).length >= 3);
    if (!any || (last && now() - last < 7 * 86400000)) return '';
    return '<button class="card nag" ' + goAttr('settings') + '>💾 <b>للأب أو الأم:</b> احفظوا نسخة احتياطية من تقدم الأطفال (' + (last ? 'آخر نسخة منذ ' + Math.floor((now() - last) / 86400000) + ' يومًا' : 'لم تُحفظ أي نسخة بعد') + ')</button>';
  }

  /* ===== ماذا تعلّمت؟ — المعلومات المتقنة والتي تحتاج مراجعة، لكل قسم ===== */
  S.knowledge = function (el) {
    const p = P(), t = now();
    const st = (id) => K.srs.status(p, id, t);
    const labels = { mastered: ['💎', 'أتقنتها'], due: ['🔁', 'تحتاج مراجعة الآن'], learning: ['🌱', 'أتعلّمها (سأراجعها لاحقًا)'] };
    let html = '<div class="pane">' + backBtn() + '<h2>💎 كنوزي المعرفية</h2>' + U.say('هنا ترى ما أتقنته، وما تحتاج إلى مراجعته. المعلومة تصبح متقنة بعد أن تجيبها صحيحًا في عدة مراجعات متباعدة.') +
      '<div class="legend small"><span>🆕 جديدة: لم تتعلمها بعد</span><span>🌱 قيد التعلم</span><span>🔁 حان وقت مراجعتها</span><span>💎 متقنة</span></div>';
    const due = K.srs.dueList(p, t, lessonQids()).length;
    if (due) html += '<button class="btn primary wide" ' + goAttr('review') + '>🔁 راجع الآن (' + due + ')</button>';
    C.sections.forEach((s) => {
      const ids = C.lessons.filter((L) => L.s === s.id).flatMap((L) => L.q.map((q) => q.id));
      const c = K.srs.counts(p, t, ids);
      html += '<details class="card kn"' + (c.due ? ' open' : '') + '><summary><span>' + s.icon + ' ' + h(s.title) + '</span><span class="kn-chips"><i class="k m">💎 ' + c.mastered + '</i><i class="k l">🌱 ' + c.learning + '</i><i class="k d">🔁 ' + c.due + '</i><i class="k n">🆕 ' + c.new + '</i></span></summary>';
      ['due', 'learning', 'mastered'].forEach((k) => {
        const list = ids.filter((id) => st(id) === k).map((id) => C.qById[id]);
        if (!list.length) return;
        html += '<p class="kn-h">' + labels[k][0] + ' ' + labels[k][1] + ' (' + list.length + ')</p><ul class="kn-list">' + list.map((q) => '<li><span>' + h(q.q.replace('___', '…')) + '</span><b>' + h(K.engine.answerText(q)) + '</b></li>').join('') + '</ul>';
      });
      if (!c.mastered && !c.learning && !c.due) html += '<p class="muted small">لم تبدأ هذا القسم بعد.</p>';
      html += '</details>';
    });
    el.innerHTML = html + '</div>'; wire(el);
  };

  /* ===== 7-8. التعلم: الأقسام والمستويات والوحدات ===== */
  S.learn = function (el) {
    const p = P();
    el.innerHTML = '<div class="pane"><h2>📚 عوالم المعرفة</h2><button class="btn ghost wide" ' + goAttr('map') + '>🗺️ افتح خريطة المغامرات</button><div class="grid secs">' +
      C.sections.map((s) => '<button class="sec" style="--c:' + s.color + ';--soft:' + s.soft + '" ' + goAttr('section', { s: s.id }) + '><span class="sec-i">' + s.icon + '</span><b>' + h(s.title) + '</b><small>' + h(s.world) + '</small>' +
        '<div class="progress"><i style="width:' + secProgress(p, s.id) + '%"></i></div><small>' + secProgress(p, s.id) + '% · المستوى ' + levelIn(p, s.id) + '</small></button>').join('') + '</div></div>';
    wire(el);
  };
  S.section = function (el, prm) {
    const p = P(), s = sec(prm.s), ls = lessonsOf(s.id);
    const units = []; ls.forEach((L) => { let u = units.find((x) => x.n === L.unit); if (!u) units.push(u = { n: L.unit, ls: [] }); u.ls.push(L); });
    const badge = { done: '✅', next: '⭐', open: '🔓', adv: '🧗' };
    let html = '<div class="pane">' + backBtn() + '<div class="sec-head" style="--c:' + s.color + ';--soft:' + s.soft + '"><span>' + s.icon + '</span><div><h2>' + h(s.title) + '</h2><small>' + h(s.world) + ' · مستواك: ' + levelIn(p, s.id) + '</small></div></div>' + (s.id === 'deen' ? reviewTag({ s: 'deen' }) : '');
    if (s.id === 'qasas') html += C.branchStories.map((b) => '<button class="lesson-i branch" ' + goAttr('branch', { id: b.id }) + '><span class="e">' + b.emoji + '</span><span><b>' + h(b.title) + '</b><small>قصة تختار أنت أحداثها</small></span><span class="st">' + (p.awarded['br:' + b.id] ? '✅' : '🔀') + '</span></button>').join('');
    units.forEach((u) => {
      const allDone = u.ls.every((L) => done(p, L.id));
      const ukey = 'ut:' + s.id + ':' + u.n;
      html += '<h3 class="h">' + h(u.n) + '</h3>' + u.ls.map((L) => {
        const st = lessonState(p, L);
        return '<button class="lesson-i ' + st + '" ' + goAttr(L.story ? 'story' : 'lesson', { id: L.id }) + '><span class="e">' + L.emoji + '</span><span><b>' + h(L.title) + '</b><small>المستوى ' + L.lv +
          (st === 'adv' ? ' · مغامرة متقدمة' : st === 'next' ? ' · مقترح لك الآن' : '') + '</small></span><span class="st">' + badge[st] + '</span></button>';
      }).join('') + (u.ls.length >= 2 ? '<button class="btn ' + (allDone ? 'primary' : 'ghost') + ' wide unit-test" data-unit="' + h(u.n) + '">' + (p.awarded[ukey] ? '🏅 اختبار الوحدة (ناجح)' : allDone ? '📝 اختبار الوحدة (+100)' : '📝 اختبار الوحدة — أكمل الدروس أولًا') + '</button>' : '');
    });
    el.innerHTML = html + '</div>';
    if (A.settings().autoRead && A.settings().tts !== false) setTimeout(() => { if (el.isConnected) K.audio.play([{ text: s.title + '. ' + s.world + '.', el: $('.sec-head', el), pause: 300 }, { text: 'المستوى ' + levelIn(p, s.id) + '.', pause: 200 }]); }, 300);
    $$('.unit-test', el).forEach((b) => b.onclick = () => {
      const u = units.find((x) => x.n === b.dataset.unit);
      if (!u.ls.every((L) => done(p, L.id))) { U.toast('أكمل دروس هذه الوحدة أولًا 😊', { say: true }); return; }
      A.go('session', { kind: 'unit', s: s.id, unit: u.n });
    });
    $$('.lesson-i.adv', el).forEach((b) => { const g = b.dataset.go; b.removeAttribute('data-go'); b.onclick = () => {
      U.modal('<h3>🧗 مغامرة متقدمة</h3><p>ننصحك بإكمال الدروس المقترحة أولًا لتفهم هذا الدرس أفضل. لكن يمكنك استكشافه الآن إن أحببت!</p><div class="row"><button class="btn primary" id="y">استكشف الآن</button><button class="btn ghost" id="n">لاحقًا</button></div>',
        (m, close) => { $('#n', m).onclick = close; $('#y', m).onclick = () => { close(); const [n, a] = g.split('|'); A.go(n, JSON.parse(a)); }; });
    }; });
    wire(el);
  };

  /* ===== 6. خريطة المغامرات ===== */
  S.map = function (el) {
    const p = P();
    el.innerHTML = '<div class="pane">' + backBtn() + '<h2>🗺️ خريطة المغامرات</h2>' + U.say('كل جزيرة عالم جديد، وكل محطة كنز تكتشفه!') +
      '<div class="map">' + C.sections.map((s, i) => {
        const ls = lessonsOf(s.id);
        return '<div class="island ' + (i % 2 ? 'l' : 'r') + '" style="--c:' + s.color + ';--soft:' + s.soft + '"><div class="isl-head"><span>' + s.icon + '</span><b>' + h(s.world) + '</b><small>' + secProgress(p, s.id) + '%</small></div><div class="stations">' +
          ls.map((L) => { const st = lessonState(p, L); return '<button class="stn ' + st + '" title="' + h(L.title) + '" ' + goAttr(L.story ? 'story' : 'lesson', { id: L.id }) + '>' + (st === 'done' ? '💎' : st === 'next' ? L.emoji : st === 'open' ? '•' : '🔒') + '</button>'; }).join('') + '</div></div>';
      }).join('<div class="path"></div>') + '</div><p class="muted small center">💎 مكتملة · ⭐ المقترحة متوهجة · 🔒 متقدمة (يمكنك فتحها من صفحة القسم)</p></div>';
    wire(el);
  };

  /* ===== 9-10. شاشة الدرس + العرض المسموع ===== */
  S.lesson = function (el, prm) {
    const p = P(), L = C.byId[prm.id]; if (!L) return A.home('learn');
    const s = sec(L.s);
    const st = prm.st || { phase: 'intro', i: 0, show: false, pts: 0 };
    const slides = L.cards.concat([{ e: '🌟', t: 'مثال: ' + L.example, ex: true }]);
    const top = '<div class="les-top" style="--c:' + s.color + '"><button class="btn icon" data-act="back">✖</button><b>' + L.emoji + ' ' + h(L.title) + '</b><span class="pts-live">+' + st.pts + ' ⭐</span></div>';
    if (st.phase === 'intro') {
      el.innerHTML = '<div class="pane lesson">' + top + reviewTag(L) + '<div class="les-intro" style="--soft:' + s.soft + '"><div class="big-e">' + L.emoji + '</div><h2>' + h(L.title) + '</h2>' + U.say(L.intro, 'wow') +
        '<button class="btn primary huge" id="start">📖 ابدأ الدرس</button><button class="btn ghost wide" id="show">▶️ شاهد واستمع (عرض مسموع)</button>' +
        '<p class="muted small">⏱️ ' + Math.max(3, Math.min(7, Math.round(slides.length * 0.5 + L.q.length * 0.6))) + ' دقائق تقريبًا</p></div></div>';
      $('#start', el).onclick = () => { st.phase = 'cards'; A.go('lesson', { id: L.id, st: st, daily: prm.daily }, true); };
      $('#show', el).onclick = () => { st.phase = 'cards'; st.show = true; st.wasShow = true; A.go('lesson', { id: L.id, st: st, daily: prm.daily }, true); };
      if (A.settings().autoRead) setTimeout(() => { if (el.isConnected) K.audio.play([{ text: L.title, pause: 500 }, { text: L.intro, voice: 'siraj', el: $('.bubble', el) }]); }, 300);
      wire(el); return;
    }
    if (st.phase === 'cards') {
      const c = slides[st.i];
      if (!c.ex) st.pts += K.rewards.award(p, 'nf:' + L.id + ':' + st.i, K.config.points.newFact, now());
      save();
      el.innerHTML = '<div class="pane lesson">' + top + '<div class="dots">' + slides.map((_, i) => '<i class="' + (i <= st.i ? 'on' : '') + '"></i>').join('') + '</div>' +
        '<div class="slide' + (c.quran ? ' quran' : '') + '" style="--soft:' + s.soft + '"><div class="big-e">' + c.e + '</div><p class="slide-t">' + (c.quran ? h(c.t) : sentHTML(c.t)) + '</p>' +
        (c.quran ? quranBox(c) : NARR) + '</div>' +
        '<div class="row nav"><button class="btn ghost" id="pv"' + (st.i ? '' : ' disabled') + '>→ السابق</button>' +
        (st.show ? '<button class="btn ghost" id="pause">⏹️ أوقف العرض التلقائي</button>' : '') + '<button class="btn primary" id="nx">' + (st.i === slides.length - 1 ? 'هيا نتدرّب! 🎯' : 'التالي ←') + '</button></div></div>';
      const nextSlide = () => { if (st.i < slides.length - 1) { st.i++; A.go('lesson', { id: L.id, st: st, daily: prm.daily }, true); } else { st.phase = 'quiz'; A.go('lesson', { id: L.id, st: st, daily: prm.daily }, true); } };
      const box = $('.slide', el);
      const adv = () => { clearTimeout(A._showT); A._showT = setTimeout(() => { if (st.show && cur.name === 'lesson' && cur.params.st === st) nextSlide(); }, 700); };
      const playSlide = narrBar(el, () => sentItems(box), { onDone: (ok) => { if (ok && st.show) adv(); } });
      wireQuran(el, c);
      $('#nx', el).onclick = () => { st.show = false; nextSlide(); };
      $('#pv', el).onclick = () => { st.show = false; st.i--; A.go('lesson', { id: L.id, st: st, daily: prm.daily }, true); };
      if ($('#pause', el)) $('#pause', el).onclick = () => { st.show = false; K.audio.stop(); clearTimeout(A._showT); $('#pause', el).remove(); };
      if (st.show) { // عرض مسموع تلقائي: بديل الفيديو في هذه النسخة
        if (c.quran || !K.audio.canSpeak() || A.settings().tts === false) A._showT = setTimeout(adv, 6000);
        else setTimeout(() => { if (box.isConnected) playSlide(); }, 250);
      } else if (A.settings().autoRead && !c.quran) setTimeout(() => { if (box.isConnected) playSlide(); }, 250);
      wire(el); return;
    }
    if (st.phase === 'quiz') {
      const viaShow = !!st.wasShow || false;
      K.engine.session(el, {
        questions: U.shuffle(L.q), requeue: true,
        onAnswer: (q, ok) => { const r = K.rewards.answer(p, q.id, ok, now()); st.pts += r.points; save(); return r.points; },
        onQuit: () => { save(); A.back(); },
        onFinish: (res) => {
          const first = res.filter((r) => !r.retry);
          const score = first.filter((r) => r.ok).length;
          st.pts += K.rewards.lessonDone(p, L, score, L.q.length, now(), viaShow);
          st.pts += checkLevelUp(p, L.s);
          const wk = K.rewards.weekly(p, now()); st.pts += wk.points;
          if (prm.daily) markDaily(p, prm.daily);
          checkBadges(p); save();
          st.phase = 'end'; st.score = score; A.go('lesson', { id: L.id, st: st, daily: prm.daily }, true);
        }
      });
      return;
    }
    // ملخص ومكافأة
    const stars = st.score === L.q.length ? 3 : st.score >= L.q.length * 0.6 ? 2 : 1;
    U.sfx('lesson'); setTimeout(() => U.sfx('star'), 900); U.confetti();
    el.innerHTML = '<div class="pane center lesson">' + U.mascot('happy', 110) + '<h2>أكملت الدرس! 🎉</h2><div class="stars">' + '⭐'.repeat(stars) + '<span class="dim">' + '⭐'.repeat(3 - stars) + '</span></div>' +
      '<p>أجبت بشكل صحيح عن <b>' + st.score + '</b> من <b>' + L.q.length + '</b> من المحاولة الأولى</p>' +
      '<div class="reward-box">+' + st.pts + ' ⭐ نقاط خبرة · +' + st.pts + ' 🪙</div>' +
      '<div class="card summary"><b>📝 الخلاصة</b><p>' + h(L.summary) + '</p><button class="speak" data-say="' + h(L.summary) + '">🔊</button></div>' +
      '<p class="muted small">🔁 سنذكّرك بمراجعة هذه المعلومات غدًا، ثم بعد 3 أيام، ثم أسبوع... حتى تصبح كنزًا محفوظًا.</p>' +
      (L.memorize ? '<p class="muted small">📖 هل حفظتها؟ اطلب من والديك تأكيد الحفظ من صفحة «ملفي».</p>' : '') +
      '<p class="muted tiny">المرجع: ' + h(L.src) + '</p>' + reviewTag(L) +
      '<div class="row"><button class="btn primary" id="more">التالي في ' + h(s.title) + ' ←</button><button class="btn ghost" id="hm">🏠 الرئيسية</button></div></div>';
    $('#hm', el).onclick = () => A.home('home');
    $('#more', el).onclick = () => { A.home('learn'); A.go('section', { s: L.s }); };
    if (A.settings().tts !== false) setTimeout(() => { if (el.isConnected) K.audio.siraj('lessonDone', { then: A.settings().autoRead ? [{ text: 'الخلاصة: ' + L.summary, el: $('.summary', el) }] : [] }); }, 1700);
  };

  /* ===== القصص ===== */
  S.story = function (el, prm) {
    const p = P(), L = C.byId[prm.id], st = prm.st || { i: -1, pts: 0 };
    const pages = L.story.pages;
    if (st.i === -1) {
      el.innerHTML = '<div class="pane lesson"><div class="les-top"><button class="btn icon" data-act="back">✖</button><b>📚 ' + h(L.title) + '</b></div><div class="les-intro"><div class="big-e">' + L.emoji + '</div><h2>' + h(L.title) + '</h2>' + U.say(L.intro) +
        '<button class="btn primary huge" id="r">📖 اقرأ القصة</button><button class="btn ghost wide" id="l">🎧 استمع إلى القصة</button></div></div>';
      $('#r', el).onclick = () => { st.i = 0; A.go('story', { id: L.id, st: st }, true); };
      $('#l', el).onclick = () => { st.i = 0; st.listen = true; A.go('story', { id: L.id, st: st }, true); };
      wire(el); return;
    }
    if (st.i < pages.length) {
      const pg = pages[st.i];
      el.innerHTML = '<div class="pane lesson"><div class="les-top"><button class="btn icon" data-act="back">✖</button><b>📚 ' + h(L.title) + '</b><span>' + (st.i + 1) + '/' + pages.length + '</span></div>' +
        '<div class="page"><div class="scene">' + pg.e + '</div><p class="slide-t">' + sentHTML(pg.t) + '</p>' + NARR + '</div>' +
        '<div class="row nav"><button class="btn ghost" id="pv"' + (st.i ? '' : ' disabled') + '>→ السابق</button><button class="btn primary" id="nx">' + (st.i === pages.length - 1 ? 'النهاية ←' : 'الصفحة التالية ←') + '</button></div></div>';
      const nx = () => { st.i++; A.go('story', { id: L.id, st: st }, true); };
      const pbox = $('.page', el);
      const playPage = narrBar(el, () => sentItems(pbox), { onDone: (ok) => { if (ok && st.listen) setTimeout(() => { if (st.listen && cur.params.st === st) nx(); }, 900); } });
      $('#nx', el).onclick = () => { st.listen = false; nx(); };
      $('#pv', el).onclick = () => { st.listen = false; st.i--; A.go('story', { id: L.id, st: st }, true); };
      if (st.listen || A.settings().autoRead) setTimeout(() => { if (pbox.isConnected) playPage(); }, 250);
      wire(el); return;
    }
    if (st.i === pages.length) {
      el.innerHTML = '<div class="pane center">' + U.mascot('happy', 100) + '<h2>💡 العبرة من القصة</h2><div class="card summary"><p>' + h(L.story.value) + '</p><button class="speak" data-say="' + h('العبرة من القصة: ' + L.story.value) + '">🔊</button></div><button class="btn primary huge" id="q">🎯 أسئلة الفهم</button></div>';
      if (A.settings().autoRead || st.listen) setTimeout(() => { if (el.isConnected) K.audio.play([{ text: 'العبرة من القصة: ' + L.story.value, el: $('.summary', el) }]); }, 300);
      $('#q', el).onclick = () => { st.i++; A.go('story', { id: L.id, st: st }, true); };
      return;
    }
    // أسئلة الفهم: نستخدم شاشة الدرس للأسئلة والمكافأة
    A.go('lesson', { id: L.id, st: { phase: 'quiz', i: 0, pts: st.pts } }, true);
  };
  S.branch = function (el, prm) {
    const p = P(), B = C.branchStories.find((b) => b.id === prm.id), node = B.nodes[prm.n || B.start];
    el.innerHTML = '<div class="pane lesson"><div class="les-top"><button class="btn icon" id="x">✖</button><b>' + B.emoji + ' ' + h(B.title) + '</b></div><div class="page"><div class="scene">' + node.e + '</div><p class="slide-t">' + sentHTML(node.t) + '</p>' + NARR + '</div>' +
      (node.end ? '<div class="card summary ' + (node.good ? 'good' : '') + '"><b>' + (node.good ? '🏆 نهاية رائعة!' : '🤔 نهاية تجعلنا نفكر') + '</b><p>' + h(B.value) + '</p></div><div class="row"><button class="btn primary" id="again">🔁 جرّب مسارًا آخر</button><button class="btn ghost" id="x2">انتهيت</button></div>'
        : '<h3 class="h">ماذا ستفعل؟</h3><div class="opts">' + node.c.map((c, i) => '<button class="opt" data-n="' + c[1] + '">' + h(c[0]) + '</button>').join('') + '</div>') + '</div>';
    const bbox = $('.page', el);
    const playNode = narrBar(el, () => sentItems(bbox).concat(node.end ? [] : [{ text: 'ماذا ستفعل؟', pause: 500 }].concat($$('[data-n]', el).map((b, i) => ({ text: 'الخيار ' + K.audio.ordinal(i) + ': ' + b.textContent, el: b, pause: 500 })))));
    if (A.settings().autoRead) setTimeout(() => { if (bbox.isConnected) playNode(); }, 250);
    $('#x', el).onclick = () => A.home('learn');
    $$('[data-n]', el).forEach((b) => b.onclick = () => { U.sfx('select'); A.go('branch', { id: B.id, n: b.dataset.n }, true); });
    if (node.end) {
      if (node.good) { U.sfx('chest'); const pts = K.rewards.award(p, 'br:' + B.id, K.config.points.lessonDone, now()); if (pts) { U.toast('+' + pts + ' ⭐'); U.confetti(); } checkBadges(p); save(); }
      $('#again', el).onclick = () => A.go('branch', { id: B.id }, true);
      $('#x2', el).onclick = () => A.home('learn');
    }
  };

  /* ===== 12-15. جلسات: المراجعة، سؤال اليوم، تحدي اليوم، المسابقات، اختبار الوحدة ===== */
  S.review = function (el, prm) {
    const p = P(); const ids = K.srs.dueList(p, now(), lessonQids()).slice(0, 10);
    A.go('session', { kind: 'review', ids: ids, daily: prm.daily }, true);
  };
  S.session = function (el, prm) {
    const p = P(); let qs = [], title = '', grade = true, timer = 0;
    const kind = prm.kind;
    if (kind === 'review') { qs = (prm.ids || []).map((id) => C.qById[id]).filter(Boolean); title = '🔁 مراجعة الكنوز'; }
    else if (kind === 'qotd') { qs = [qotd(p)]; title = '❓ سؤال اليوم'; }
    else if (kind === 'daily') { qs = poolFor(p, null, 5); title = '🌞 تحدي اليوم'; timer = p.settings.timer ? 25 : 0; }
    else if (kind === 'unit') { qs = U.shuffle(C.lessons.filter((l) => l.s === prm.s && l.unit === prm.unit).flatMap((l) => l.q)).slice(0, 8); title = '📝 اختبار الوحدة'; }
    else if (kind === 'quiz') {
      const t = prm.theme; timer = p.settings.timer ? 20 : 0;
      if (t === 'capitals') { qs = K.games.capitalQs(8, p.band >= 2); }
      else if (t === 'flags') { qs = K.games.flagQs(8); }
      else if (t === 'math') { qs = K.games.mathQs(8, p.band); grade = false; }
      else if (t === 'pattern') { qs = K.games.patternQs(6); grade = false; }
      else { const map = { deen: ['deen'], general: ['thaqafa', 'alam'], science: ['ulum'], all: null }; qs = poolFor(p, map[t] === undefined ? null : map[t], 8); }
      title = prm.label || '🏆 مسابقة';
    }
    if (!qs.length) { el.innerHTML = '<div class="pane center">' + U.say('لا توجد أسئلة هنا بعد. جرّب قسمًا آخر!') + backBtn() + '</div>'; wire(el); return; }
    let pts = 0;
    K.engine.session(el, {
      questions: qs, requeue: kind === 'review', timer: timer,
      header: () => '<p class="sess-title">' + title + '</p>',
      onAnswer: (q, ok) => { if (!grade || q.id.indexOf('gen-') === 0) return 0; const r = K.rewards.answer(p, q.id, ok, now()); pts += r.points; save(); return r.points; },
      onQuit: () => { save(); A.back(); },
      onFinish: (res) => {
        const first = res.filter((r) => !r.retry); const score = first.filter((r) => r.ok).length;
        if (kind === 'daily' && score > 0) pts += K.rewards.award(p, 'dc:' + K.dayKey(now()), K.config.points.dailyChallenge, now());
        if (kind === 'unit') {
          const pass = score / qs.length >= K.config.unitPassRatio;
          if (pass) pts += K.rewards.award(p, 'ut:' + prm.s + ':' + prm.unit, K.config.points.unitTest, now());
          p.quizzes.push({ title: 'اختبار وحدة ' + prm.unit, score: score, total: qs.length, at: now(), pass: pass });
        } else if (kind === 'quiz' || kind === 'daily') p.quizzes.push({ title: title, score: score, total: qs.length, at: now(), pass: score / qs.length >= 0.7 });
        if (p.quizzes.length > 60) p.quizzes = p.quizzes.slice(-60);
        pts += K.rewards.weekly(p, now()).points;
        if (prm.daily) markDaily(p, prm.daily);
        checkBadges(p); save();
        A.go('result', { title: title, score: score, total: qs.length, pts: pts, kind: kind, unitPass: kind === 'unit' ? score / qs.length >= K.config.unitPassRatio : null, wrong: first.filter((r) => !r.ok).map((r) => r.q.q) }, true);
      }
    });
  };
  /* 13. نتائج الاختبار */
  S.result = function (el, prm) {
    const pct = Math.round((prm.score / prm.total) * 100);
    if (pct >= 50) { U.sfx(prm.kind === 'daily' ? 'daily' : 'win'); U.confetti(); }
    if (A.settings().tts !== false) setTimeout(() => { if (el.isConnected) K.audio.siraj(pct >= 50 ? 'contestWin' : 'wrong'); }, 1300);
    el.innerHTML = '<div class="pane center">' + U.mascot(pct >= 50 ? 'happy' : 'wow', 110) + '<h2>' + h(prm.title) + '</h2>' +
      '<div class="score-ring" style="--p:' + pct + '"><b>' + prm.score + '/' + prm.total + '</b></div>' +
      '<p>' + (pct === 100 ? 'كاملة! أنت بطل حقيقي 🏆' : pct >= 70 ? 'نتيجة رائعة! 🌟' : pct >= 40 ? 'جيد! واصل التدريب وستصبح أقوى 💪' : 'كل بطل يبدأ هكذا. سنراجعها معًا 🌱') + '</p>' +
      (prm.unitPass === false ? '<p class="muted">تحتاج 70% لاجتياز الوحدة. راجع الدروس ثم حاول مجددًا، لا يوجد أي خصم للنقاط.</p>' : '') +
      (prm.pts ? '<div class="reward-box">+' + prm.pts + ' ⭐</div>' : '<p class="muted small">النقاط تُمنح للإجابات الجديدة والمراجعات في موعدها، والتدريب المتكرر دائمًا مفيد!</p>') +
      (prm.wrong && prm.wrong.length ? '<div class="card"><b>🔁 سنراجع معًا:</b><ul class="small">' + prm.wrong.slice(0, 5).map((w) => '<li>' + h(w) + '</li>').join('') + '</ul></div>' : '') +
      '<div class="row"><button class="btn primary" id="hm">🏠 الرئيسية</button><button class="btn ghost" id="pl">🎮 اللعب</button></div></div>';
    $('#hm', el).onclick = () => A.home('home'); $('#pl', el).onclick = () => A.home('play');
  };

  /* ===== 11. اللعب: الألعاب والمسابقات ===== */
  S.play = function (el) {
    const p = P(); const dcDone = p.awarded['dc:' + K.dayKey(now())];
    const tile = (go, e, t, sub) => '<button class="card tile" ' + go + '><span class="tile-e">' + e + '</span><b>' + t + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</button>';
    el.innerHTML = '<div class="pane"><h2>🎮 مدينة اللعب</h2>' +
      '<div class="grid two">' + tile(goAttr('session', { kind: 'daily' }), '🌞', 'تحدي اليوم', dcDone ? 'أنجزته اليوم ✓' : '5 أسئلة منوّعة') + tile(goAttr('session', { kind: 'qotd' }), '❓', 'سؤال اليوم') + '</div>' +
      '<h3 class="h">🧩 ألعاب الذكاء</h3><div class="grid two">' + tile(goAttr('game', { g: 'memory' }), '🃏', 'بطاقات الذاكرة') + tile(goAttr('game', { g: 'maze' }), '🌀', 'متاهة الكنز') +
      tile(goAttr('session', { kind: 'quiz', theme: 'pattern', label: '🔴 أكمل النمط' }), '🔴', 'أكمل النمط') + tile(goAttr('session', { kind: 'quiz', theme: 'math', label: '🔢 حساب سريع' }), '🔢', 'حساب سريع') + '</div>' +
      '<h3 class="h">🏆 المسابقات</h3><div class="grid two">' +
      tile(goAttr('session', { kind: 'quiz', theme: 'general', label: '💡 مسابقة الثقافة العامة' }), '💡', 'الثقافة العامة') +
      tile(goAttr('session', { kind: 'quiz', theme: 'deen', label: '🕌 المسابقة الدينية' }), '🕌', 'المسابقة الدينية') +
      tile(goAttr('session', { kind: 'quiz', theme: 'capitals', label: '🏙️ مسابقة العواصم' }), '🏙️', 'العواصم') +
      tile(goAttr('session', { kind: 'quiz', theme: 'flags', label: '🚩 مسابقة الأعلام' }), '🚩', 'الأعلام') +
      tile(goAttr('session', { kind: 'quiz', theme: 'science', label: '🔬 مسابقة العلوم' }), '🔬', 'العلوم') +
      tile(goAttr('session', { kind: 'quiz', theme: 'all', label: '🌈 الاختبار الشامل' }), '🌈', 'الاختبار الشامل', 'من كل الأقسام') + '</div>' +
      '<h3 class="h">👨‍👩‍👧 مع العائلة</h3><div class="grid two">' + tile(goAttr('family', { mode: 'vs' }), '⚔️', 'منافسة عائلية', 'بالتناوب على الجهاز نفسه') + tile(goAttr('family', { mode: 'coop' }), '🤜🤛', 'تحدٍّ تعاوني', 'نعمل معًا كفريق') + '</div>' +
      '<p class="muted small center">⏱️ المؤقت ' + (p.settings.timer ? 'مفعّل' : 'متوقف') + ' في المسابقات — يمكن تغييره من الإعدادات.</p></div>';
    wire(el);
  };
  S.game = function (el, prm) {
    const p = P();
    const fin = (r) => {
      if (!r) return A.back();
      const pts = K.rewards.award(p, 'gm:' + prm.g + ':' + K.dayKey(now()), 15, now());
      if (prm.daily) markDaily(p, prm.daily);
      checkBadges(p); save(); U.sfx('gamewin'); U.confetti(); setTimeout(() => K.audio.siraj('gameWin'), 1300);
      el.innerHTML = '<div class="pane center">' + U.mascot('happy', 110) + '<h2>أحسنت! 🎉</h2><p>' + (r.moves ? 'وجدت كل الأزواج في ' + r.moves + ' محاولة' : 'وصلت إلى الكنز في ' + r.steps + ' خطوة') + '</p>' +
        (pts ? '<div class="reward-box">+' + pts + ' ⭐</div>' : '<p class="muted small">مكافأة اللعبة تُمنح مرة كل يوم، والعب كما تشاء!</p>') +
        '<div class="row"><button class="btn primary" id="ag">🔁 العب مرة أخرى</button><button class="btn ghost" id="hm">🏠 الرئيسية</button></div></div>';
      $('#ag', el).onclick = () => A.go('game', { g: prm.g }, true); $('#hm', el).onclick = () => A.home('home');
    };
    K.games[prm.g](el, { band: p.band, avatar: p.avatar, onFinish: fin });
  };

  /* ===== المسابقة العائلية والتحدي التعاوني (محلي، بلا إنترنت) ===== */
  S.family = function (el, prm) {
    const list = store.list(); const mode = prm.mode || 'vs';
    if (!prm.ids) {
      if (list.length < 2) {
        el.innerHTML = '<div class="pane center">' + backBtn() + U.say('المسابقة العائلية تحتاج إلى ملفين على الأقل. أضف ملفًا لأخيك أو أختك!') + '<button class="btn primary" data-go="create">➕ إضافة طفل</button></div>';
        wire(el); return;
      }
      const sel = new Set(list.slice(0, 2).map((p) => p.id));
      el.innerHTML = '<div class="pane">' + backBtn() + '<h2>' + (mode === 'vs' ? '⚔️ منافسة عائلية' : '🤜🤛 تحدٍّ تعاوني') + '</h2>' +
        U.say(mode === 'vs' ? 'كل لاعب يجيب بدوره، والأسئلة تناسب مستوى كل واحد منكم. المنافسة عادلة!' : 'اعملوا معًا! هدفكم جمع 8 إجابات صحيحة كفريق لتفتحوا صندوق الكنز.') +
        '<p><b>من سيلعب؟</b></p><div class="grid kids">' + list.map((p) => '<button class="kid' + (sel.has(p.id) ? ' on' : '') + '" data-id="' + p.id + '">' + U.avatarHTML(p, 56) + '<b>' + h(p.name) + '</b></button>').join('') + '</div>' +
        (mode === 'vs' ? '<p><b>الموضوع</b></p><div class="opts chips" id="th">' + [['all', '🌈 شامل'], ['deen', '🕌 ديني'], ['general', '💡 ثقافة'], ['science', '🔬 علوم']].map((t, i) => '<button class="opt chip' + (i ? '' : ' on') + '" data-t="' + t[0] + '">' + t[1] + '</button>').join('') + '</div>' : '') +
        '<button class="btn primary huge" id="go">🚀 ابدأ</button></div>';
      let theme = 'all';
      $$('[data-id]', el).forEach((b) => b.onclick = () => { const id = b.dataset.id; if (sel.has(id)) sel.delete(id); else sel.add(id); b.classList.toggle('on'); });
      $$('[data-t]', el).forEach((b) => b.onclick = () => { $$('[data-t]', el).forEach((x) => x.classList.remove('on')); b.classList.add('on'); theme = b.dataset.t; });
      $('#go', el).onclick = () => { if (sel.size < 2) { U.toast('اختر لاعبَين على الأقل', { say: true }); return; } A.go('family', { mode: mode, ids: Array.from(sel), theme: theme }, true); };
      wire(el); return;
    }
    // بناء الأدوار: كل لاعب يحصل على أسئلة من مستواه
    const players = prm.ids.map((id) => store.state.profiles[id]).filter(Boolean);
    const rounds = mode === 'vs' ? 4 : Math.ceil(10 / players.length);
    const secMap = { deen: ['deen'], general: ['thaqafa', 'alam'], science: ['ulum'], all: null };
    const turns = [];
    const pools = players.map((pl) => poolFor(pl, secMap[prm.theme || 'all'], rounds + 2).filter((q) => q.t !== 'match' || pl.band > 1));
    for (let r = 0; r < rounds; r++) players.forEach((pl, i) => { const q = pools[i][r]; if (q) turns.push({ pl: pl, q: q }); });
    const score = {}; players.forEach((pl) => score[pl.id] = 0); let team = 0; const goal = 8;
    const qList = turns.map((t, i) => Object.assign({}, t.q, { _turn: i }));
    K.engine.session(el, {
      questions: qList,
      header: (q) => { const pl = turns[q._turn].pl; return '<div class="turn">' + U.avatarHTML(pl, 44) + '<b>دور ' + h(pl.name) + '</b>' + (mode === 'coop' ? '<span class="team">🤝 ' + team + '/' + goal + '</span>' : '<span class="team">' + players.map((x) => h(x.name) + ': ' + score[x.id]).join(' · ') + '</span>') + '</div>'; },
      onAnswer: (q, ok) => {
        const pl = turns[q._turn].pl; let pts = 0;
        if (ok) { score[pl.id]++; team++; }
        pts = K.rewards.answer(pl, q.id, ok, now()).points;
        store.save(); return pts;
      },
      onQuit: () => A.home('play'),
      onFinish: () => {
        players.forEach((pl) => { pl.family.games++; });
        let html;
        if (mode === 'coop') {
          const win = team >= goal;
          if (win) players.forEach((pl) => { pl.family.coopWins++; K.rewards.award(pl, 'coop:' + K.dayKey(now()), K.config.points.coop, now()); });
          html = '<h2>' + (win ? '🎉 فتحتم صندوق الكنز معًا!' : '💪 اقتربتم كثيرًا!') + '</h2><div class="big-e">' + (win ? '🧰💎' : '🧰') + '</div><p>الفريق جمع ' + team + ' من ' + goal + ' إجابات صحيحة</p>' + (win ? '<div class="reward-box">+' + K.config.points.coop + ' ⭐ لكل لاعب</div>' : '<p>حاولوا مرة أخرى، العمل الجماعي يصنع المعجزات!</p>');
        } else {
          const best = Math.max.apply(null, players.map((x) => score[x.id]));
          html = '<h2>🏁 انتهت المنافسة!</h2><div class="podium">' + players.slice().sort((a, b) => score[b.id] - score[a.id]).map((x) => '<div class="pod' + (score[x.id] === best ? ' win' : '') + '">' + U.avatarHTML(x, 60) + '<b>' + h(x.name) + '</b><span>' + score[x.id] + ' / ' + rounds + '</span>' + (score[x.id] === best ? '<i>👑</i>' : '') + '</div>').join('') + '</div><p>كلكم أبطال! كل واحد أجاب على أسئلة تناسب مستواه 🌟</p>';
        }
        players.forEach((pl) => checkBadges(pl)); store.save(); U.sfx(mode === 'coop' && team >= goal ? 'chest' : 'win'); U.confetti();
        el.innerHTML = '<div class="pane center">' + html + '<div class="row"><button class="btn primary" id="ag">🔁 جولة جديدة</button><button class="btn ghost" id="hm">🏠 الرئيسية</button></div></div>';
        $('#ag', el).onclick = () => A.go('family', { mode: mode }, true); $('#hm', el).onclick = () => A.home('home');
      }
    });
  };

  /* ===== 16-17. الجوائز والمتجر ===== */
  S.rewards = function (el) {
    const p = P(); const L = K.levelInfo(p.xp); p.badges = p.badges || {};
    el.innerHTML = '<div class="pane"><h2>🏆 كنوزي وجوائزي</h2>' +
      '<div class="card lvl"><div class="lvl-row"><b>المستوى ' + L.n + ': ' + h(L.title) + '</b><span>⭐ ' + p.xp + '</span></div><div class="progress big"><i style="width:' + L.pct + '%"></i></div>' +
      '<div class="ladder">' + K.config.levels.map((l, i) => '<span class="' + (i < L.n ? 'on' : '') + '">' + h(l.t) + '</span>').join('') + '</div></div>' +
      '<button class="btn primary wide" ' + goAttr('store') + '>🛍️ متجر المكافآت — رصيدك 🪙 ' + p.coins + '</button>' +
      '<h3 class="h">🏅 الأوسمة</h3><div class="grid badges">' + C.badges.map((b) => '<div class="badge' + (p.badges[b.id] ? ' on' : '') + '"><span>' + b.e + '</span><b>' + h(b.t) + '</b><small>' + h(b.d) + '</small></div>').join('') + '</div></div>';
    wire(el);
  };
  S.store = function (el) {
    const p = P();
    const kinds = [['avatar', 'شخصيات جديدة'], ['frame', 'إطارات'], ['theme', 'ألوان التطبيق']];
    el.innerHTML = '<div class="pane">' + backBtn() + '<h2>🛍️ متجر المكافآت</h2><p class="muted">رصيدك: <b>🪙 ' + p.coins + '</b> — استخدام الرصيد لا يقلل مستواك أو نقاط خبرتك. لا توجد أموال حقيقية هنا أبدًا.</p>' +
      kinds.map((k) => '<h3 class="h">' + k[1] + '</h3><div class="grid shop">' + C.store.filter((i) => i.kind === k[0]).map((i) => {
        const owned = p.owned.indexOf(i.id) >= 0; const eq = (i.kind === 'avatar' && p.avatar === i.v) || (i.kind === 'frame' && p.equipped.frame === i.v) || (i.kind === 'theme' && p.equipped.theme === i.v);
        const prev = i.kind === 'avatar' ? i.v : i.kind === 'frame' ? '<span class="avatar frame-' + i.v + '" style="--s:48px">' + h(p.avatar) + '</span>' : '<span class="swatch t-' + i.v + '"></span>';
        return '<button class="shop-i' + (owned ? ' owned' : '') + (eq ? ' eq' : '') + '" data-id="' + h(i.id) + '"><span class="prev">' + prev + '</span><b>' + h(i.name) + '</b><small>' + (eq ? 'مستخدم ✓' : owned ? 'اضغط للاستخدام' : '🪙 ' + i.cost) + '</small></button>';
      }).join('') + (k[0] !== 'avatar' ? '<button class="shop-i owned" data-reset="' + k[0] + '"><span class="prev">↺</span><b>الافتراضي</b><small>بدون</small></button>' : '') + '</div>').join('') + '</div>';
    $$('[data-id]', el).forEach((b) => b.onclick = () => {
      const it = C.store.find((x) => x.id === b.dataset.id);
      const owned = p.owned.indexOf(it.id) >= 0;
      const equip = () => { if (it.kind === 'avatar') p.avatar = it.v; else p.equipped[it.kind] = it.v; save(); A.go('store', {}, true); };
      if (owned) return equip();
      if (p.coins < it.cost) { U.toast('تحتاج ' + (it.cost - p.coins) + ' 🪙 أخرى. تعلّم أكثر لتجمعها!'); return; }
      U.modal('<h3>' + h(it.name) + '</h3><p>هل تريد فتحه مقابل 🪙 ' + it.cost + '؟</p><div class="row"><button class="btn primary" id="y">نعم!</button><button class="btn ghost" id="n">لا</button></div>', (m, close) => {
        $('#n', m).onclick = close; $('#y', m).onclick = () => { close(); if (K.rewards.buy(p, it) === 'ok') { U.sfx('chest'); U.confetti(); equip(); } };
      });
    });
    $$('[data-reset]', el).forEach((b) => b.onclick = () => { const k = b.dataset.reset; p.equipped[k] = k === 'frame' ? 'none' : 'sunny'; save(); A.go('store', {}, true); });
    wire(el);
  };

  /* ===== 18. ملف الطفل وإحصائياته + تأكيد الأسرة ===== */
  S.me = function (el) {
    const p = P(), t = now(), L = K.levelInfo(p.xp); p.badges = p.badges || {};
    const all = Object.keys(C.qById); const cnt = K.srs.counts(p, t, all);
    const acc = C.sections.map((s) => {
      let c = 0, n = 0; Object.keys(p.items).forEach((id) => { const q = C.qById[id]; if (q && q.s === s.id) { c += p.items[id].correct; n += p.items[id].correct + p.items[id].wrong; } });
      return { s: s, pct: n ? Math.round((c / n) * 100) : null, n: n };
    });
    const tried = acc.filter((a) => a.n >= 3).sort((a, b) => b.pct - a.pct);
    const strong = tried.filter((a) => a.pct >= 80).slice(0, 2), weak = tried.filter((a) => a.pct < 70).slice(-2);
    const days = []; for (let i = 6; i >= 0; i--) { const d = K.dayKey(t - i * 86400000); days.push({ d: d, L: p.log[d] || { xp: 0, sec: 0 } }); }
    const maxXp = Math.max(10, ...days.map((x) => x.L.xp));
    const sumRange = (n) => { let xp = 0, sec = 0, les = 0; for (let i = 0; i < n; i++) { const Lg = p.log[K.dayKey(t - i * 86400000)]; if (Lg) { xp += Lg.xp; sec += Lg.sec || 0; les += Lg.lessons || 0; } } return { xp, sec, les }; };
    const w = sumRange(7), m = sumRange(30);
    const mins = (s) => Math.round(s / 60);
    const dueQ = K.srs.dueList(p, t, lessonQids()).slice(0, 6).map((id) => C.qById[id]);
    const masteredQ = all.filter((id) => K.srs.status(p, id, t) === 'mastered').slice(0, 8).map((id) => C.qById[id]);
    const verified = C.lessons.filter((Ls) => Ls.q.every((q) => K.srs.status(p, q.id, t) === 'mastered'));
    const DN = ['أحد', 'اثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'];
    el.innerHTML = '<div class="pane"><div class="me-head">' + U.avatarHTML(p, 84) + '<div><h2>' + h(p.name) + '</h2><p>' + p.age + ' سنوات · ' + h(L.title) + '</p><p>⭐ ' + p.xp + ' · 🪙 ' + p.coins + ' · 🏅 ' + Object.keys(p.badges).length + '</p></div></div>' +
      '<div class="grid four stat"><div><b>' + Object.keys(p.lessons).length + '</b><small>درس مكتمل</small></div><div><b>' + cnt.mastered + '</b><small>معلومة متقنة</small></div><div><b>' + cnt.due + '</b><small>تحتاج مراجعة</small></div><div><b>' + mins(p.timeSec) + '</b><small>دقيقة تعلّم</small></div></div>' +
      '<p class="muted small">حالة المعلومات: 🆕 لم تُتعلّم ' + cnt.new + ' · 🌱 قيد التعلّم ' + cnt.learning + ' · 🔁 للمراجعة ' + cnt.due + ' · 💎 متقنة ' + cnt.mastered + '</p>' +
      '<button class="btn ghost wide" ' + goAttr('knowledge') + '>💎 ماذا تعلّمت؟ وما الذي أحتاج إلى مراجعته؟</button>' +
      (cnt.due ? '<button class="btn primary wide" ' + goAttr('review') + '>🔁 ابدأ المراجعة (' + cnt.due + ')</button>' : '') +
      '<h3 class="h">📊 التقدم في الأقسام</h3><div class="card">' + C.sections.map((s) => '<div class="bar-row"><span>' + s.icon + ' ' + h(s.title) + '</span><div class="progress"><i style="width:' + secProgress(p, s.id) + '%;background:' + s.color + '"></i></div><small>' + secProgress(p, s.id) + '%</small></div>').join('') + '</div>' +
      '<h3 class="h">📅 سجل الإنجاز</h3><div class="card"><div class="chart">' + days.map((x) => '<div class="col"><i style="height:' + Math.round((x.L.xp / maxXp) * 100) + '%"></i><small>' + DN[new Date(x.d + 'T12:00').getDay()] + '</small></div>').join('') + '</div>' +
      '<p class="small">هذا الأسبوع: ⭐ ' + w.xp + ' · 📘 ' + w.les + ' دروس · ⏱️ ' + mins(w.sec) + ' د<br>آخر 30 يومًا: ⭐ ' + m.xp + ' · 📘 ' + m.les + ' دروس · ⏱️ ' + mins(m.sec) + ' د</p></div>' +
      '<h3 class="h">💪 نقاط القوة وما يحتاج إلى تحسين</h3><div class="card small">' +
      (tried.length ? '<p>🌟 قوي في: ' + (strong.length ? strong.map((a) => h(a.s.title) + ' (' + a.pct + '%)').join('، ') : 'نجمع معلومات أكثر...') + '</p><p>🌱 يحتاج تدريبًا في: ' + (weak.length ? weak.map((a) => h(a.s.title) + ' (' + a.pct + '%)').join('، ') : 'لا شيء الآن، رائع!') + '</p>' : '<p>ابدأ بعض الدروس لنعرف نقاط قوتك.</p>') +
      (dueQ.length ? '<p><b>معلومات تحتاج إلى مراجعة:</b></p><ul>' + dueQ.map((q) => '<li>' + h(q.q) + '</li>').join('') + '</ul>' : '') +
      (masteredQ.length ? '<p><b>معلومات أتقنها:</b></p><ul>' + masteredQ.map((q) => '<li>' + h(q.q) + ' ← ' + h(K.engine.answerText(q)) + '</li>').join('') + '</ul>' : '') + '</div>' +
      '<h3 class="h">📝 نتائج الاختبارات</h3><div class="card small">' + (p.quizzes.length ? '<ul class="quiz-list">' + p.quizzes.slice(-8).reverse().map((qz) => '<li>' + (qz.pass ? '✅' : '🔁') + ' ' + h(qz.title) + ' — ' + qz.score + '/' + qz.total + ' <small>' + K.dayKey(qz.at) + '</small></li>').join('') + '</ul>' : '<p>لا توجد اختبارات بعد.</p>') + '</div>' +
      '<h3 class="h">🏅 الإنجازات</h3><div class="card small"><p><b>🧪 تحقق منها التطبيق بالاختبارات (كل أسئلة الدرس متقنة):</b></p>' + (verified.length ? '<ul>' + verified.map((x) => '<li>' + x.emoji + ' ' + h(x.title) + '</li>').join('') + '</ul>' : '<p class="muted">تظهر هنا بعد إتقان الدروس عبر المراجعات المتباعدة.</p>') +
      '<p><b>👨‍👩‍👧 أكدتها الأسرة:</b></p><div class="confirm-list">' + C.confirmables.map((c) => '<div class="conf' + (p.confirmed[c.key] ? ' ok' : '') + '"><span>' + c.e + ' ' + h(c.label) + '</span>' + (p.confirmed[c.key] ? '<small>✅ أكدته الأسرة ' + K.dayKey(p.confirmed[c.key].at) + '</small>' : '<button class="btn small" data-conf="' + c.key + '">تأكيد (+50)</button>') + '</div>').join('') + '</div></div>' +
      '<div class="row"><button class="btn ghost" ' + goAttr('who') + '>👥 تبديل الطفل</button><button class="btn ghost" ' + goAttr('settings') + '>⚙️ الإعدادات</button></div></div>';
    $$('[data-conf]', el).forEach((b) => b.onclick = () => {
      const c = C.confirmables.find((x) => x.key === b.dataset.conf);
      U.parentGate('تأكيد: ' + c.label + ' لـ ' + p.name, () => { const pts = K.rewards.confirm(p, c.key, c.label, now()); checkBadges(p); save(); U.sfx('achieve'); U.confetti(); U.toast('تم التأكيد! +' + pts + ' ⭐'); A.go('me', {}, true); });
    });
    wire(el);
  };

  /* ===== 20. الإعدادات: الصوت، النسخ الاحتياطي، الملف ===== */
  S.settings = function (el, prm) {
    const p = P(), s = p.settings;
    if (!prm || !prm.parent) { // ما يراه الطفل: الصوت والحركة فقط؛ الباقي في ركن الوالدين
      const tgk = (k, label, sub) => '<label class="toggle"><span><b>' + label + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</span><input type="checkbox" data-k="' + k + '"' + (s[k] ? ' checked' : '') + '><i></i></label>';
      const slk = (k, label, min, max, step, l1, l2) => '<label class="slider"><b>' + label + '</b><span class="sl-row"><small>' + l1 + '</small><input type="range" data-r="' + k + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + s[k] + '"><small>' + l2 + '</small></span></label>';
      el.innerHTML = '<div class="pane">' + backBtn() + '<h2>⚙️ الإعدادات — ' + h(p.name) + '</h2>' +
        '<h3 class="h">🔊 الصوت</h3><div class="card">' + tgk('tts', '🗣️ صوت الراوي وسراج', 'قراءة الأسئلة والدروس والقصص') + tgk('autoRead', '📢 القراءة التلقائية', 'يقرأ السؤال والخيارات تلقائيًا') +
        slk('rate', '🐢 سرعة القراءة 🐇', 0.6, 1.2, 0.05, 'أبطأ', 'أسرع') + slk('voiceVol', '🎙️ مستوى صوت الراوي', 0, 1, 0.05, '🔈', '🔊') +
        tgk('sound', '🎵 المؤثرات الصوتية') + slk('sfxVol', '🎵 مستوى المؤثرات', 0, 1, 0.05, '🔈', '🔊') + '</div>' +
        '<div class="card">' + tgk('motion', '✨ الحركات والاحتفالات') + tgk('timer', '⏱️ المؤقت في المسابقات', 'متوقف افتراضيًا') + '</div>' +
        '<button class="btn ghost wide" id="pc">🔐 ركن الوالدين (النسخ الاحتياطي، الملف، الأصوات)</button></div>';
      $$('[data-k]', el).forEach((i) => i.onchange = () => { s[i.dataset.k] = i.checked; save(); if (!i.checked && i.dataset.k === 'tts') K.audio.stop(); if (i.dataset.k === 'motion') A.go('settings', {}, true); });
      $$('[data-r]', el).forEach((i) => i.onchange = () => { s[i.dataset.r] = +i.value; save(); if (i.dataset.r === 'sfxVol') U.sfx('correct'); else K.audio.say('هذه هي السرعة ومستوى الصوت الجديد.', { force: true }); });
      $('#pc', el).onclick = () => U.parentGate('ركن الوالدين: إعدادات متقدمة ونسخ احتياطي.', () => A.go('settings', { parent: true }, true));
      wire(el); return;
    }
    const tg = (k, label, sub) => '<label class="toggle"><span><b>' + label + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</span><input type="checkbox" data-k="' + k + '"' + (s[k] ? ' checked' : '') + '><i></i></label>';
    const sl = (k, label, min, max, step, l1, l2) => '<label class="slider"><b>' + label + '</b><span class="sl-row"><small>' + l1 + '</small><input type="range" data-r="' + k + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + s[k] + '"><small>' + l2 + '</small></span></label>';
    const voices = K.audio.voices(); const auto = K.audio.pickVoice();
    const last = store.state.meta.lastBackup;
    el.innerHTML = '<div class="pane">' + backBtn() + '<h2>🔐 ركن الوالدين — ' + h(p.name) + '</h2><p class="muted small">إعدادات الصوت هنا خاصة بـ ' + h(p.name) + '؛ النسخ الاحتياطي يشمل جميع الأطفال.</p>' +
      '<h3 class="h">🔊 الصوت</h3><div class="card">' +
      tg('tts', '🗣️ صوت الراوي وسراج', 'قراءة الأسئلة والدروس والقصص') + tg('autoRead', '📢 القراءة التلقائية', 'يقرأ السؤال والخيارات تلقائيًا — مهم لمن لا يجيد القراءة') +
      sl('rate', '🐢 سرعة القراءة 🐇', 0.6, 1.2, 0.05, 'أبطأ', 'أسرع') + sl('voiceVol', '🎙️ مستوى صوت الراوي', 0, 1, 0.05, '🔈', '🔊') +
      tg('sound', '🎵 المؤثرات الصوتية') + sl('sfxVol', '🎵 مستوى المؤثرات', 0, 1, 0.05, '🔈', '🔊') +
      '<label class="slider"><b>🎧 صوت الراوي على هذا الجهاز</b><select class="input" id="vc"><option value="">تلقائي (الأفضل المتاح' + (auto ? ': ' + h(auto.name) : '') + ')</option>' +
      voices.map((v) => '<option' + (s.voiceName === v.name ? ' selected' : '') + ' value="' + h(v.name) + '">' + h(v.name) + ' — ' + h(v.lang) + '</option>').join('') + '</select></label>' +
      (voices.length ? '' : '<p class="warn small">⚠️ لم نجد صوتًا عربيًا مثبتًا على هذا الجهاز. على Android: الإعدادات ← تحويل النص إلى كلام ← محرك Google ← تثبيت بيانات الصوت ← العربية. على iPhone: الإعدادات ← تسهيلات الاستخدام ← المحتوى المنطوق ← الأصوات ← العربية (ماجد).</p>') +
      '<div class="row"><button class="btn ghost" id="tt">🔊 جرّب الراوي</button><button class="btn ghost" id="ts">🏮 جرّب سراج</button><button class="btn ghost" id="tf">🎵 جرّب المؤثرات</button></div>' +
      '<button class="btn ghost wide" ' + goAttr('voices') + '>🎧 عينات الأصوات العربية (لاختيار الصوت النهائي)</button></div>' +
      tg2('motion', '✨ الحركات والاحتفالات') +
      '<div class="card">' + tg('timer', '⏱️ المؤقت في المسابقات', 'متوقف افتراضيًا، ولا يعمل أثناء قراءة السؤال') + '</div>' +
      '<h3 class="h">📦 العمل دون إنترنت</h3><div class="card small" id="packs">' + packsHTML() + '</div>' +
      cloudHTML() +
      '<h3 class="h">💾 النسخ الاحتياطي</h3><div class="card"><p class="small">احفظ تقدّم <b>جميع الأطفال</b> في ملف، واستعده على هذا الجهاز أو جهاز آخر. ' + (last ? 'آخر نسخة: ' + K.dayKey(last) : '<b>لم تُحفظ أي نسخة بعد.</b>') + '</p>' +
      '<button class="btn primary wide" id="ex">⬇️ حفظ / مشاركة نسخة احتياطية</button><button class="btn ghost wide" id="cp">📋 نسخ رمز النسخة الاحتياطية</button>' +
      '<label class="btn ghost wide file">⬆️ استعادة من ملف<input type="file" accept="application/json,.json,text/plain" id="im" hidden></label><button class="btn ghost wide" id="ps">📥 استعادة من رمز منسوخ</button>' +
      '<p class="muted tiny">💡 على iPhone احفظ الملف في «الملفات» أو أرسله لنفسك. البيانات محفوظة أيضًا تلقائيًا في نسختين داخل المتصفح.</p></div>' +
      '<h3 class="h">👤 الملف الشخصي</h3><div class="card"><button class="btn ghost wide" id="ren">✏️ تعديل الاسم أو العمر</button><button class="btn ghost wide" id="rediag">🧭 إعادة اختبار تحديد المستوى</button><button class="btn danger wide" id="del">🗑️ حذف ملف ' + h(p.name) + ' وكل بياناته</button></div>' +
      '<h3 class="h">🔒 الخصوصية</h3><div class="card small"><p>كنوز بلا إعلانات ولا تتبع ولا مشتريات. التقدّم الكامل محفوظ على هذا الجهاز. عند الاتصال بالإنترنت يُرسل ملخّص فقط لإدارة كنوز (الاسم الأول، العمر، النقاط ونسب التقدّم وآخر نشاط) لمتابعة التطبيق وتحسينه؛ لا صور ولا مواقع ولا أرقام هواتف، ولا يُشارك مع أي جهة. يمكن إيقاف ذلك من «مشاركة التقدّم» أعلاه.</p><p>🎙️ أصوات الراوي وسِراج مولَّدة بالذكاء الاصطناعي بنماذج مفتوحة المصدر مرخّصة للاستخدام المجاني، وليست أصوات أشخاص حقيقيين. تلاوة القرآن الكريم وحدها تسجيلات بشرية لقرّاء معتمدين، ولا تُولَّد آليًا أبدًا.</p><p class="muted">الإصدار ' + K.VERSION + ' — نسخة تجريبية عائلية. المحتوى الديني بانتظار مراجعة مختص قبل أي نشر عام.</p></div></div>';
    wirePacks(el); wireCloud(el);
    function tg2(k, l) { return '<div class="card">' + tg(k, l) + '</div>'; }
    $$('[data-k]', el).forEach((i) => i.onchange = () => { s[i.dataset.k] = i.checked; save(); if (!i.checked && (i.dataset.k === 'tts')) K.audio.stop(); if (i.dataset.k === 'motion') A.go('settings', {}, true); });
    $$('[data-r]', el).forEach((i) => i.onchange = () => { s[i.dataset.r] = +i.value; save(); if (i.dataset.r === 'sfxVol') U.sfx('correct'); if (i.dataset.r !== 'sfxVol') K.audio.say('هذه هي السرعة ومستوى الصوت الجديد.', { force: true }); });
    $('#vc', el).onchange = (e) => { s.voiceName = e.target.value; save(); K.audio.say('مرحبًا! هذا هو الصوت الذي اخترته.', { force: true }); };
    $('#tt', el).onclick = () => K.audio.say('كم عدد أركان الإسلام؟ الخيار الأول: ثلاثة. الخيار الثاني: خمسة.', { force: true });
    $('#ts', el).onclick = () => K.audio.siraj('greet', { name: p.name });
    $('#tf', el).onclick = () => { ['correct', 'points', 'star', 'badge'].forEach((n, i) => setTimeout(() => U.sfx(n), i * 900)); };
    const json = () => store.exportData();
    $('#ex', el).onclick = async () => {
      const name = 'konoz-backup-' + K.dayKey(now()) + '.json'; const data = json();
      try {
        const file = new File([data], name, { type: 'application/json' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: 'نسخة كنوز الاحتياطية' }); U.toast('تم تجهيز النسخة الاحتياطية ✅'); A.go('settings', {}, true); return; }
      } catch (err) { if (err && err.name === 'AbortError') return; }
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type: 'application/json' })); a.download = name;
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1500); U.toast('تم حفظ النسخة الاحتياطية ✅'); A.go('settings', {}, true);
    };
    $('#cp', el).onclick = () => { const d = json(); (navigator.clipboard ? navigator.clipboard.writeText(d) : Promise.reject()).then(() => U.toast('تم النسخ ✅ الصقه في ملاحظاتك أو أرسله لنفسك')).catch(() => U.modal('<h3>انسخ هذا الرمز</h3><textarea class="input code" readonly>' + h(d) + '</textarea>')); };
    const doImport = (txt) => U.parentGate('الاستعادة ستستبدل جميع الملفات الحالية على هذا الجهاز بما في النسخة.', () => { try { const n = store.importData(txt); U.toast('تمت استعادة ' + n + ' ملف ✅'); A.home('who'); } catch (err) { U.toast('النسخة غير صالحة ❌ لم يتغير شيء'); } });
    $('#im', el).onchange = (e) => { const f = e.target.files[0]; if (f) f.text().then(doImport); };
    $('#ps', el).onclick = () => U.modal('<h3>📥 الصق رمز النسخة الاحتياطية</h3><textarea class="input code" id="pt" placeholder="{&quot;app&quot;:&quot;konoz&quot;...}"></textarea><div class="row"><button class="btn primary" id="ok">استعادة</button></div>', (m, close) => { $('#ok', m).onclick = () => { const v = $('#pt', m).value.trim(); close(); if (v) doImport(v); }; });
    $('#ren', el).onclick = () => U.modal('<h3>تعديل الملف</h3><input class="input" id="n" maxlength="20" value="' + h(p.name) + '"><select class="input" id="a">' + [4, 5, 6, 7, 8, 9, 10, 11, 12].map((a) => '<option' + (a === p.age ? ' selected' : '') + '>' + a + '</option>').join('') + '</select><div class="row"><button class="btn primary" id="ok">حفظ</button></div>', (m, close) => {
      $('#ok', m).onclick = () => { const n = $('#n', m).value.replace(/[<>]/g, '').trim().slice(0, 20); if (n) p.name = n; p.age = +$('#a', m).value; p.band = K.bandForAge(p.age); save(); close(); A.go('settings', {}, true); };
    });
    $('#rediag', el).onclick = () => A.home('diag');
    $('#del', el).onclick = () => U.parentGate('سيُحذف ملف ' + p.name + ' وجميع نقاطه وتقدمه نهائيًا من هذا الجهاز.', () => { store.deleteProfile(p.id); U.toast('تم الحذف'); A.home(store.list().length ? 'who' : 'welcome'); });
    wire(el);
  };

  /* حزم الصوت لكل قسم: تُحمَّل إلى ذاكرة الجهاز لتعمل دون إنترنت */
  const PACK_CACHE = 'kaudio-v1';
  function packGroups() {
    const g = {}; Object.values(K.audio.manifest).forEach((f) => { const sec = (f.split('/')[1] || 'عام'); (g[sec] = g[sec] || []).push(f); });
    const q = K.audio.quran; if (q && q.files) g.quran = Object.values(q.files);
    return g;
  }
  const PACK_NAMES = Object.assign({ common: 'التعليمات وسراج', quran: 'تلاوات القرآن' }, Object.fromEntries(C.sections.map((x) => [x.id, x.title])));
  function packsHTML() {
    const n = Object.values(packGroups()).reduce((x, f) => x + f.length, 0);
    if (!n) return '<p>✅ التطبيق محفوظ على الجهاز بعد أول فتح.</p>';
    const done = (store.state.meta.audioCached || 0) >= n;
    return '<p>' + (done ? '✅ كل الأصوات (' + n + ' مقطعًا) محفوظة على الجهاز وتعمل دون إنترنت.' : '⏳ تُحفظ الأصوات تلقائيًا في الخلفية عند الاتصال بالإنترنت (' + n + ' مقطعًا).') + '</p>' +
      '<button class="btn ghost wide" id="dlall">' + (done ? '🔄 تحديث الأصوات المحفوظة' : '⬇️ حفظ كل الأصوات الآن') + '</button>' +
      '<label class="toggle"><span><b>🔇 الأصوات المسجّلة فقط</b><small>لا يُستخدم صوت الجهاز إطلاقًا؛ ما ليس له تسجيل يبقى صامتًا (مثل أسماء الأطفال والحساب السريع)</small></span><input type="checkbox" id="dfb"' + (A.settings().deviceFallback === false ? ' checked' : '') + '><i></i></label>';
  }
  /* حفظ كل مقاطع الصوت في ذاكرة الجهاز تلقائيًا (بهدوء، 4 ملفات معًا) ليعمل التطبيق دون إنترنت */
  let caching = null;
  function cacheAllAudio(onProgress) {
    if (caching) return caching;
    if (!('caches' in window) || !navigator.onLine) return Promise.resolve(false);
    const files = [].concat.apply([], Object.values(packGroups())); if (!files.length) return Promise.resolve(false);
    caching = caches.open(PACK_CACHE).then(async (c) => {
      let i = 0, done = 0, fail = 0;
      const worker = async () => { while (i < files.length) { const url = K.audio.base + files[i++];
        try { if (!(await c.match(url))) { const r = await fetch(url); if (r.ok) await c.put(url, r); else fail++; } } catch (e) { fail++; }
        done++; if (onProgress && done % 20 === 0) onProgress(done, files.length); } };
      await Promise.all([worker(), worker(), worker(), worker()]);
      if (!fail) { store.state.meta.audioCached = files.length; save(); }
      return !fail;
    }).catch(() => false).finally(() => { caching = null; });
    return caching;
  }
  function wirePacks(el) {
    const b = $('#dlall', el);
    if (b) b.onclick = () => { b.disabled = true; b.textContent = '⏳ جارٍ الحفظ…'; store.state.meta.audioCached = 0;
      cacheAllAudio((d, t) => { b.textContent = '⏳ ' + Math.round((d / t) * 100) + '%'; }).then((ok) => { b.disabled = false; b.textContent = ok ? '✅ تم الحفظ' : '⬇️ إعادة المحاولة'; if (!ok) U.toast('تعذّر الحفظ، تحقق من الإنترنت'); }); };
    const d = $('#dfb', el); if (d) d.onchange = () => { A.settings().deviceFallback = !d.checked; save(); };
  }

  /* ===== الحساب والرسائل مع الإدارة (ركن الوالدين) ===== */
  function cloudHTML() {
    const cl = K.cloud || {}, u = cl.user, off = store.state.meta.cloudOff;
    const st = off ? '⏸️ مشاركة التقدّم متوقفة' : !u ? (navigator.onLine ? '⏳ جارٍ الاتصال…' : '📴 غير متصل بالإنترنت — يعمل التطبيق عاديًا') : u.isAnonymous ? '👤 بدون حساب (التقدّم محفوظ على هذا الجهاز)' : '✅ مرتبط بالحساب: ' + h(u.email || '');
    return '<h3 class="h">☁️ الحساب والرسائل</h3><div class="card" id="cloud"><p class="small">' + st + '</p>' +
      (u && !off ? '<button class="btn primary wide" ' + goAttr('messages') + '>✉️ راسل إدارة كنوز' + (cl.unread ? ' <b class="pill">' + cl.unread + ' رد جديد</b>' : '') + '</button>' : '') +
      (u && u.isAnonymous && !off ? '<p class="muted tiny">💡 اختياري: اربط حسابًا ليُحفظ تقدّم الأطفال على الإنترنت وتستعيده على أي هاتف.</p><button class="btn ghost wide" id="lg">🔗 ربط بحساب Google</button><button class="btn ghost wide" id="le">📧 ربط بالإيميل</button><button class="btn ghost wide" id="li">🔑 لدي حساب — تسجيل الدخول</button>' : '') +
      (u && !u.isAnonymous ? '<button class="btn ghost wide" id="lo">↩️ تسجيل الخروج من الحساب (يبقى التقدّم على الجهاز)</button>' : '') +
      '<label class="toggle"><span><b>📤 مشاركة التقدّم مع إدارة كنوز</b><small>ملخّص فقط: الاسم الأول والعمر والنقاط ونسب التقدّم</small></span><input type="checkbox" id="cs"' + (off ? '' : ' checked') + '><i></i></label></div>';
  }
  function afterLogin(r) {
    if (r && r.existing) U.parentGate('وجدنا تقدّمًا محفوظًا في هذا الحساب. هل تريد استعادته؟ سيستبدل ما على هذا الجهاز.', () => { try { const n = store.importData(r.existing); U.toast('تمت استعادة ' + n + ' ملف ✅'); A.home('who'); } catch (e) { U.toast('تعذّرت الاستعادة'); } });
    else U.toast('تم ربط الحساب ✅');
    A.go('settings', { parent: true }, true);
  }
  function wireCloud(el) {
    const cl = K.cloud; const b = (id) => $('#' + id, el);
    if (b('cs')) b('cs').onchange = (e) => { store.state.meta.cloudOff = !e.target.checked; save(); if (e.target.checked && cl) { cl.start(store); cl.push(true); } U.toast(e.target.checked ? 'تم تفعيل المشاركة' : 'تم إيقاف المشاركة'); A.go('settings', { parent: true }, true); };
    if (b('lg')) b('lg').onclick = () => cl.linkGoogle().then(afterLogin).catch((e) => U.toast(cl.errText(e)));
    const emailForm = (existing) => U.modal('<h3>' + (existing ? '🔑 تسجيل الدخول' : '📧 ربط بالإيميل') + '</h3><input class="input" id="em" type="email" placeholder="الإيميل" autocomplete="email"><input class="input" id="pw" type="password" placeholder="كلمة المرور (6 أحرف على الأقل)" autocomplete="' + (existing ? 'current-password' : 'new-password') + '"><p class="muted tiny" id="er"></p><div class="row"><button class="btn primary" id="ok">' + (existing ? 'دخول' : 'ربط') + '</button></div>', (m, close) => {
      $('#ok', m).onclick = () => { const em = $('#em', m).value.trim(), pw = $('#pw', m).value; $('#er', m).textContent = 'لحظة…';
        cl.linkEmail(em, pw, existing).then((r) => { close(); afterLogin(r); }).catch((e) => { $('#er', m).textContent = cl.errText(e); }); };
    });
    if (b('le')) b('le').onclick = () => emailForm(false);
    if (b('li')) b('li').onclick = () => emailForm(true);
    if (b('lo')) b('lo').onclick = () => U.parentGate('تسجيل الخروج من الحساب؟ يبقى التقدّم على هذا الجهاز.', () => cl.signOut().then(() => { U.toast('تم تسجيل الخروج'); A.go('settings', { parent: true }, true); }));
  }
  S.messages = function (el) {
    const cl = K.cloud; if (!cl || !cl.user) { el.innerHTML = '<div class="pane">' + backBtn() + '<p>📴 الرسائل تحتاج اتصالًا بالإنترنت.</p></div>'; wire(el); return; }
    const items = (cl.inbox && cl.inbox.items) || [];
    const fmt = (t) => { try { return new Date(t).toLocaleString('ar', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } };
    el.innerHTML = '<div class="pane">' + backBtn() + '<h2>✉️ رسائل إدارة كنوز</h2><p class="muted small">اكتب اقتراحًا أو ملاحظة أو مشكلة، وسيصلك الرد هنا.</p><div class="thread">' +
      (items.length ? items.map((m) => '<div class="msg ' + (m.from === 'a' ? 'adm' : 'me') + '"><b>' + (m.from === 'a' ? '🛡️ الإدارة' : '👨‍👩‍👧 أنتم') + '</b><p>' + h(m.t) + '</p><small>' + fmt(m.at) + '</small></div>').join('') : '<p class="muted center">لا توجد رسائل بعد.</p>') +
      '</div><textarea class="input" id="mt" maxlength="1000" placeholder="اكتب رسالتك هنا…"></textarea><button class="btn primary wide" id="ms">📨 إرسال</button></div>';
    cl.markSeen();
    $('#ms', el).onclick = () => { const t = $('#mt', el).value; if (!t.trim()) return; $('#ms', el).disabled = true;
      cl.send(t).then(() => { U.toast('تم الإرسال ✅'); setTimeout(() => A.go('messages', {}, true), 600); }).catch(() => { $('#ms', el).disabled = false; U.toast('تعذّر الإرسال، تحقق من الإنترنت'); }); };
    wire(el);
  };

  /* ===== عينات الأصوات: لاختيار الصوت قبل توليد الملفات (تعمل حتى بلا ملف طفل) ===== */
  S.voices = function (el, prm) {
    if (!prm.loaded) { // عينات Google الحقيقية (إن وُلّدت) تُحمَّل أولًا
      fetch(K.audio.base + 'samples/manifest.json', { cache: 'no-cache' }).then((r) => r.ok ? r.json() : null).catch(() => null)
        .then((m) => { if (cur.name === 'voices') A.go('voices', { loaded: true, m: m }, true); });
      el.innerHTML = '<div class="pane center">' + U.mascot('wow', 90) + '<p>جارٍ تحميل العينات…</p></div>'; return;
    }
    let SM = (K.voiceSamples || []).slice();
    if (prm.m && prm.m.voices && prm.m.voices.length) {
      const ok = prm.m.voices.filter((v) => v.clips && v.clips.length);
      SM.splice(0, 0, { title: '🎙️ عينات حقيقية من نماذج مفتوحة المصدر (مجانية ومسموح بإعادة توزيعها)', note: 'اختر صوتًا للراوي وصوتًا لسراج، ثم أخبرني باسميهما. كل صوت يقرأ: سؤالًا بخياراته، ومعلومة علمية، ومعلومة دينية، وقصة، وعبارة لسراج، وأرقامًا وكلمات مشكّلة.', files: true,
        items: ok.map((v) => ({ label: (v.title || v.id) + (v.license ? ' — ' + v.license : ''), desc: v.desc, clips: v.clips.map((c) => ({ src: K.audio.base + c.src, title: c.label || '' })) })) });
    }
    const vs = K.audio.voices();
    el.innerHTML = '<div class="pane">' + (P() ? backBtn() : '') + '<h2>🎧 عينات الأصوات العربية</h2>' +
      '<p class="small">استمع إلى النصوص الأربعة بكل صوت، ثم أخبرني باختيارك. <b>الصوت المختار سيُستخدم لتوليد كل ملفات الكلام مرة واحدة</b>، ثم يعمل دون إنترنت ولكل الأطفال دون تكلفة إضافية.</p>' +
      SM.map((g) => '<div class="card vs"><h3>' + h(g.title) + '</h3><p class="small muted">' + h(g.note) + '</p>' +
        (g.files ? g.items.map((it) => '<details class="vs-row"><summary><b>🎧 ' + h(it.label) + '</b>' + (it.desc ? '<br><small>' + h(it.desc) + '</small>' : '') + '</summary>' + it.clips.map((c) => '<small>' + h(c.title) + '</small><audio controls preload="none" src="' + h(c.src) + '"></audio>').join('') + '</details>').join('') : '') +
        (g.device ? '<div class="vs-device">' + (vs.length ? '<select class="input" id="dv">' + vs.map((v) => '<option value="' + h(v.name) + '">' + h(v.name) + ' — ' + h(v.lang) + '</option>').join('') + '</select>' : '<p class="warn small">لا يوجد صوت عربي مثبت على هذا الجهاز.</p>') +
          (K.voiceScripts || []).map((t, i) => '<button class="btn ghost wide" data-ds="' + i + '">▶️ ' + h(t.label) + '</button>').join('') + '</div>' : '') +
        (g.links ? '<ul class="small">' + g.links.map((l) => '<li><a href="' + h(l[1]) + '" target="_blank" rel="noopener">' + h(l[0]) + '</a></li>').join('') + '</ul>' : '') + '</div>').join('') +
      '<div class="card"><h3>📝 النصوص المستخدمة في العينات</h3>' + (K.voiceScripts || []).map((t) => '<p><b>' + h(t.label) + ':</b> ' + h(t.text) + '</p>').join('') + '<button class="btn ghost wide" id="cpy">📋 نسخ النصوص لتجربتها في مواقع الخدمات</button></div></div>';
    $$('[data-ds]', el).forEach((b) => b.onclick = () => {
      const t = K.voiceScripts[+b.dataset.ds]; const sel = $('#dv', el);
      const p = P(); const prev = p && p.settings.voiceName; if (p && sel) p.settings.voiceName = sel.value;
      K.audio.play(K.audio.sentences(t.text).map((x) => ({ text: x, el: b, voice: t.siraj ? 'siraj' : '', pause: 380 })), { force: true, onDone: () => { if (p) p.settings.voiceName = prev; } });
    });
    $('#cpy', el).onclick = () => { const txt = (K.voiceScripts || []).map((t) => t.label + ':\n' + t.text).join('\n\n'); if (navigator.clipboard) navigator.clipboard.writeText(txt).then(() => U.toast('تم النسخ ✅')); };
    wire(el);
  };

  /* ---------- الإقلاع ---------- */
  A.start = function () {
    const boot = () => {
      const p = P();
      const want = /[?&#]voices\b/.test(location.search + location.hash) ? 'voices' : null;
      cur = { name: want || (!p ? (store.list().length ? 'who' : 'welcome') : p.diagDone ? 'home' : 'diag'), params: {} };
      render();
      if (K.memoryOnly) setTimeout(() => U.toast('⚠️ الحفظ غير متاح في هذا المتصفح، سيضيع التقدم عند الإغلاق'), 800);
    };
    K.audio.loadManifest().then(() => setTimeout(() => { const n = Object.values(packGroups()).reduce((x, f) => x + f.length, 0); if (n && (store.state.meta.audioCached || 0) < n) cacheAllAudio(); }, 4000));
    // إن كان التخزين الأساسي فارغًا نحاول الاستعادة من النسخة المرآتية
    if (!store.list().length && typeof indexedDB !== 'undefined') {
      IDB.get().then((json) => { try { if (json && store.replaceState(JSON.parse(json))) U.toast('تمت استعادة التقدم المحفوظ ✅'); } catch (e) {} boot(); });
    } else boot();
    if (K.cloud) {
      let lastUnread = 0;
      K.cloud.on((cl) => {
        if (cl.unread > lastUnread) U.toast('✉️ وصلك رد من إدارة كنوز — تجده في الإعدادات ← ركن الوالدين');
        lastUnread = cl.unread;
        if (cur && cur.name === 'messages') A.go('messages', {}, true);
        else if (cur && cur.name === 'settings' && cur.params && cur.params.parent) { const c = $('#cloud'); if (c && !c.contains(document.activeElement)) A.go('settings', { parent: true }, true); }
      });
      K.cloud.start(store);
    }
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {}
    if ('serviceWorker' in navigator && window.isSecureContext && location.protocol !== 'file:') {
      navigator.serviceWorker.register('sw.js').catch(() => { /* قد لا يُسمح في بعض الاستضافات */ });
    }
  };
  A._S = S;
})();
