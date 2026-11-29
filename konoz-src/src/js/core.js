/* كنوز — النواة: التخزين، الملفات، المراجعة المتباعدة، النقاط. لا تعتمد على DOM (قابلة للاختبار في Node). */
(function (root) {
  const K = (root.K = root.K || {});
  const DAY = 86400000;

  K.VERSION = '0.5.0';
  K.config = {
    // قيم النقاط — مركزية وقابلة للتعديل
    points: {
      newFact: 5, newCorrect: 10, lessonDone: 20, showDone: 25, reviewOk: 15,
      memorized: 50, unitTest: 100, weekly: 150, levelDone: 200,
      practice: 1, practiceDailyCap: 20, coop: 30, dailyChallenge: 20
    },
    intervals: [1, 3, 7, 14, 30], // أيام
    relearnMinutes: 10,
    unitPassRatio: 0.7,
    weeklyGoal: { lessons: 5, reviews: 10 },
    levels: [
      { xp: 0, t: 'مستكشف مبتدئ' }, { xp: 100, t: 'المستكشف الصغير' }, { xp: 300, t: 'الباحث الذكي' },
      { xp: 650, t: 'بطل المعرفة' }, { xp: 1100, t: 'العالم الصغير' }, { xp: 1700, t: 'حارس الكنوز' },
      { xp: 2500, t: 'سيد الكنوز' }, { xp: 3500, t: 'أسطورة الكنوز' }
    ],
    bands: [
      { id: 1, name: 'المستكشف الصغير', min: 5, max: 7 },
      { id: 2, name: 'الباحث الصغير', min: 8, max: 10 },
      { id: 3, name: 'بطل المعرفة', min: 11, max: 12 }
    ]
  };

  K.bandForAge = function (age) {
    if (age <= 7) return 1;
    if (age <= 10) return 2;
    return 3;
  };

  K.dayKey = function (now) {
    const d = new Date(now);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  };
  K.weekKey = function (now) { // يبدأ الأسبوع يوم السبت
    const d = new Date(now); d.setHours(0, 0, 0, 0);
    const back = (d.getDay() + 1) % 7; d.setDate(d.getDate() - back);
    return 'w' + K.dayKey(d.getTime());
  };

  function uid() { return 'p_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  function cleanName(n) { return String(n || '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 20); }

  function newProfile(name, age, avatar, now) {
    return {
      id: uid(), name: cleanName(name), age: age, avatar: avatar || '🦁', createdAt: now,
      band: K.bandForAge(age), placement: null, diagDone: false,
      xp: 0, coins: 0, items: {}, lessons: {}, awarded: {}, confirmed: {}, quizzes: [],
      log: {}, timeSec: 0, owned: ['frame:none', 'theme:sunny'], equipped: { frame: 'none', theme: 'sunny' },
      daily: {}, practice: { day: '', xp: 0 }, family: { games: 0, coopWins: 0 },
      settings: K.defaultSettings(age)
    };
  }
  K.defaultSettings = function (age) {
    return { sound: true, motion: true, tts: true, autoRead: age <= 7, timer: false, rate: age <= 7 ? 0.85 : 0.95, voiceVol: 1, sfxVol: 0.6, voiceName: '', deviceFallback: true };
  };
  /* ترقية البيانات القديمة دون فقدان أي تقدم: نضيف الحقول الجديدة فقط ولا نحذف شيئًا */
  K.migrateProfile = function (p) {
    const base = newProfile(p.name || 'طفل', parseInt(p.age, 10) || 6, p.avatar, p.createdAt || Date.now());
    for (const k of Object.keys(base)) if (p[k] === undefined || p[k] === null) p[k] = base[k];
    p.settings = Object.assign(K.defaultSettings(p.age), p.settings || {});
    p.equipped = Object.assign({ frame: 'none', theme: 'sunny' }, p.equipped || {});
    p.family = Object.assign({ games: 0, coopWins: 0 }, p.family || {});
    p.badges = p.badges || {};
    return p;
  };

  K.createStore = function (storage, clock) {
    const KEY = 'konoz.v1';
    clock = clock || (() => Date.now());
    let state;
    try { state = JSON.parse(storage.getItem(KEY)); } catch (e) { state = null; }
    if (!state || typeof state !== 'object' || !state.profiles) state = { v: 1, profiles: {}, order: [], activeId: null };
    state.meta = state.meta || {};
    Object.keys(state.profiles).forEach((id) => { if (state.profiles[id]) K.migrateProfile(state.profiles[id]); });
    state.order = (state.order || []).filter((id) => state.profiles[id]);
    Object.keys(state.profiles).forEach((id) => { if (state.order.indexOf(id) < 0) state.order.push(id); });

    const S = {
      now: clock,
      get state() { return state; },
      onSave: null, // خطاف لحفظ نسخة مرآتية (IndexedDB) في المتصفح
      save() {
        let ok = true; const json = JSON.stringify(state);
        try { storage.setItem(KEY, json); } catch (e) { ok = false; }
        if (S.onSave) { try { S.onSave(json); } catch (e) {} }
        return ok;
      },
      list() { return state.order.map((id) => state.profiles[id]).filter(Boolean); },
      active() { return state.profiles[state.activeId] || null; },
      setActive(id) { if (state.profiles[id]) { state.activeId = id; S.save(); } },
      createProfile(name, age, avatar) {
        name = cleanName(name); age = parseInt(age, 10);
        if (!name) throw new Error('name');
        if (!(age >= 3 && age <= 14)) throw new Error('age');
        const p = newProfile(name, age, avatar, clock());
        state.profiles[p.id] = p; state.order.push(p.id); state.activeId = p.id; S.save();
        return p;
      },
      deleteProfile(id) {
        delete state.profiles[id];
        state.order = state.order.filter((x) => x !== id);
        if (state.activeId === id) state.activeId = state.order[0] || null;
        S.save();
      },
      replaceState(st) { // يُستخدم لاستعادة النسخة المرآتية من IndexedDB
        if (!st || !st.profiles) return false;
        state = st; state.meta = state.meta || {}; Object.keys(state.profiles).forEach((id) => K.migrateProfile(state.profiles[id])); S.save(); return true;
      },
      exportData() {
        state.meta.lastBackup = clock(); S.save();
        return JSON.stringify({ app: 'konoz', v: 1, exportedAt: new Date(clock()).toISOString(), state: state }, null, 1);
      },
      importData(text) {
        const data = JSON.parse(text);
        if (!data || data.app !== 'konoz' || !data.state || typeof data.state.profiles !== 'object') throw new Error('format');
        const st = data.state; const out = { v: 1, profiles: {}, order: [], activeId: null, meta: { lastBackup: clock() } };
        for (const id of Object.keys(st.profiles)) {
          const p = st.profiles[id];
          if (!p || typeof p.name !== 'string' || typeof p.id !== 'string') continue;
          const base = newProfile(p.name, parseInt(p.age, 10) || 6, p.avatar, clock());
          const merged = K.migrateProfile(Object.assign(base, p, { name: cleanName(p.name), id: id }));
          merged.xp = Math.max(0, +merged.xp || 0); merged.coins = Math.max(0, +merged.coins || 0);
          out.profiles[id] = merged; out.order.push(id);
        }
        if (!out.order.length) throw new Error('empty');
        out.activeId = out.profiles[st.activeId] ? st.activeId : out.order[0];
        state = out; S.save();
        return out.order.length;
      }
    };
    return S;
  };

  /* ---------------- المراجعة المتباعدة ---------------- */
  K.srs = {
    status(p, qid, now) {
      const it = p.items[qid];
      if (!it || !it.seen) return 'new';
      if (it.due != null && now >= it.due) return 'due'; // المراجعة المستحقة أولًا، حتى للمتقن
      if (it.box >= 4 && it.correct >= 4) return 'mastered';
      return 'learning';
    },
    grade(p, qid, correct, now) {
      const it = p.items[qid] || (p.items[qid] = { box: 0, seen: 0, correct: 0, wrong: 0, streak: 0, due: null, last: 0 });
      const wasDue = it.seen > 0 && it.due != null && now >= it.due;
      const firstCorrect = correct && it.correct === 0;
      it.seen++; it.last = now;
      if (correct) {
        it.correct++; it.streak++;
        // لا يتقدم الصندوق إلا إذا كانت المعلومة جديدة أو حان موعد مراجعتها (يمنع الحفظ المؤقت)
        if (it.box === 0 || wasDue) {
          it.box = Math.min(it.box + 1, K.config.intervals.length);
          let days = K.config.intervals[it.box - 1];
          if (it.wrong >= 3) days = Math.max(1, Math.round(days * 0.7)); // معلومة صعبة: مواعيد أقرب
          it.due = now + days * DAY;
        }
      } else {
        it.wrong++; it.streak = 0;
        it.box = 0; it.reteach = true;
        it.due = now + K.config.relearnMinutes * 60000;
      }
      if (correct && it.reteach && it.box > 0) it.reteach = false;
      return { wasDue: wasDue, firstCorrect: firstCorrect, item: it };
    },
    dueList(p, now, validIds) {
      return Object.keys(p.items).filter((id) => (!validIds || validIds.has(id)) && K.srs.status(p, id, now) === 'due')
        .sort((a, b) => p.items[a].due - p.items[b].due);
    },
    counts(p, now, ids) {
      const c = { new: 0, learning: 0, due: 0, mastered: 0 };
      ids.forEach((id) => c[K.srs.status(p, id, now)]++);
      return c;
    }
  };

  /* ---------------- النقاط والمكافآت ---------------- */
  function logAdd(p, now, field, n) {
    const d = K.dayKey(now);
    const L = p.log[d] || (p.log[d] = { xp: 0, sec: 0, lessons: 0, correct: 0, answers: 0, reviews: 0 });
    L[field] = (L[field] || 0) + n;
  }
  K.logAdd = logAdd;

  K.rewards = {
    award(p, key, amount, now) {
      if (!key || p.awarded[key]) return 0; // كل مكافأة تُمنح مرة واحدة فقط
      p.awarded[key] = now; p.xp += amount; p.coins += amount; logAdd(p, now, 'xp', amount);
      return amount;
    },
    practice(p, now) { // تدريب متكرر: نقطة خبرة رمزية بحد يومي، بلا رصيد
      const d = K.dayKey(now);
      if (p.practice.day !== d) p.practice = { day: d, xp: 0 };
      if (p.practice.xp >= K.config.points.practiceDailyCap) return 0;
      p.practice.xp += K.config.points.practice; p.xp += K.config.points.practice; logAdd(p, now, 'xp', K.config.points.practice);
      return K.config.points.practice;
    },
    answer(p, qid, correct, now) {
      const P = K.config.points;
      const r = K.srs.grade(p, qid, correct, now);
      logAdd(p, now, 'answers', 1);
      let pts = 0, kind = 'none';
      if (correct) {
        logAdd(p, now, 'correct', 1);
        if (r.firstCorrect) { pts = K.rewards.award(p, 'nc:' + qid, P.newCorrect, now); kind = 'new'; }
        else if (r.wasDue) { pts = K.rewards.award(p, 'rv:' + qid + ':' + K.dayKey(now), P.reviewOk, now); kind = 'review'; logAdd(p, now, 'reviews', 1); }
        else { pts = K.rewards.practice(p, now); kind = 'practice'; }
      }
      return { points: pts, kind: kind, item: r.item };
    },
    lessonDone(p, lesson, score, total, now, viaShow) {
      const P = K.config.points;
      const first = !p.lessons[lesson.id];
      const rec = p.lessons[lesson.id] || (p.lessons[lesson.id] = { firstAt: now, attempts: 0, best: 0, total: total });
      rec.attempts++; rec.best = Math.max(rec.best, score); rec.total = total; rec.lastAt = now;
      if (first) logAdd(p, now, 'lessons', 1);
      let pts = K.rewards.award(p, 'ld:' + lesson.id, P.lessonDone, now);
      if (viaShow) pts += K.rewards.award(p, 'sd:' + lesson.id, P.showDone, now);
      return pts;
    },
    confirm(p, key, label, now) {
      if (p.confirmed[key]) return 0;
      p.confirmed[key] = { at: now, label: label };
      return K.rewards.award(p, 'cf:' + key, K.config.points.memorized, now);
    },
    buy(p, item) {
      if (p.owned.indexOf(item.id) >= 0) return 'owned';
      if (p.coins < item.cost) return 'poor';
      p.coins -= item.cost; p.owned.push(item.id); // الخبرة والمستوى لا يتأثران
      return 'ok';
    },
    weekly(p, now) {
      const wk = K.weekKey(now); const start = new Date(wk.slice(1) + 'T00:00:00').getTime();
      let lessons = 0, reviews = 0;
      for (let i = 0; i < 7; i++) {
        const L = p.log[K.dayKey(start + i * DAY + 3600000 * 3)];
        if (L) { lessons += L.lessons || 0; reviews += L.reviews || 0; }
      }
      const g = K.config.weeklyGoal;
      const done = lessons >= g.lessons && reviews >= g.reviews;
      const pts = done ? K.rewards.award(p, 'wk:' + wk, K.config.points.weekly, now) : 0;
      return { lessons, reviews, goal: g, done, points: pts };
    }
  };

  K.levelInfo = function (xp) {
    const L = K.config.levels; let i = 0;
    while (i + 1 < L.length && xp >= L[i + 1].xp) i++;
    const next = L[i + 1];
    return { n: i + 1, title: L[i].t, xp: xp, from: L[i].xp, to: next ? next.xp : null,
      pct: next ? Math.round(((xp - L[i].xp) / (next.xp - L[i].xp)) * 100) : 100 };
  };
})(typeof window !== 'undefined' ? window : globalThis);
