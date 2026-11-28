// اختبارات منطق النواة والمحتوى في Node (بدون متصفح)
import fs from 'node:fs'; import vm from 'node:vm'; import assert from 'node:assert/strict';
const ctx = { console }; ctx.globalThis = ctx; vm.createContext(ctx);
ctx.window = undefined;
for (const f of ['js/core.js', 'content/_registry.js', 'content/deen.js', 'content/thaqafa.js', 'content/alam.js', 'content/ulum.js', 'content/thaka.js', 'content/akhlaq.js', 'content/qasas.js', 'content/meta.js', 'content/voices.js', 'js/audio.js'])
  vm.runInContext(fs.readFileSync('src/' + f, 'utf8'), ctx, { filename: f });
const K = ctx.K; const C = K.content; let n = 0; const t = (name, fn) => { fn(); n++; console.log('✓', name); };
const mem = () => { const m = {}; return { getItem: (k) => m[k] ?? null, setItem: (k, v) => { m[k] = v; } }; };
const DAY = 86400000; let clock = Date.UTC(2026, 10, 28, 12);

t('صحة بنية المحتوى', () => {
  for (const q of Object.values(C.qById)) {
    assert.ok(q.q && q.t, q.id);
    if (['mcq', 'fill', 'pic'].includes(q.t)) { assert.ok(Array.isArray(q.o) && q.o.length >= 2, q.id); assert.ok(q.a >= 0 && q.a < q.o.length, q.id); assert.equal(new Set(q.o).size, q.o.length, 'خيارات مكررة ' + q.id); }
    if (q.t === 'fill') assert.ok(q.q.includes('___'), 'fill بلا فراغ ' + q.id);
    if (q.t === 'tf') assert.equal(typeof q.a, 'boolean', q.id);
    if (q.t === 'order') assert.ok(q.o.length >= 3 && new Set(q.o).size === q.o.length, q.id);
    if (q.t === 'match') { assert.ok(q.o.every((p) => p.length === 2), q.id); assert.equal(new Set(q.o.map((p) => p[1])).size, q.o.length, 'مطابقة مكررة ' + q.id); }
    if (q.fb) assert.equal(q.fb.length, q.o.length, q.id);
    if (q.lab) assert.equal(q.lab.length, q.o.length, q.id);
    assert.ok(q.e, 'بلا تفسير ' + q.id);
  }
  for (const L of C.lessons) { assert.ok(L.src, 'بلا مرجع ' + L.id); assert.ok(C.sections.find((s) => s.id === L.s), L.id); L.pre.forEach((p) => assert.ok(C.byId[p], 'متطلب مفقود ' + p)); assert.ok(L.story || L.cards.length, L.id); }
  C.diag.forEach((a) => a.qs.forEach((id) => assert.ok(C.qById[id], 'سؤال تشخيصي مفقود ' + id)));
  C.lessons.filter((l) => l.s === 'deen').forEach((l) => assert.match(l.src, /القرآن|صحيح|سورة|حديث|التوبة|البقرة|المائدة|هود/, 'مرجع ديني ' + l.id));
  assert.equal(C.data.arab.length, 22, 'عدد الدول العربية');
});

t('الملفات مستقلة: نقاط وتقدم كل طفل منفصلة', () => {
  const S = K.createStore(mem(), () => clock);
  const hala = S.createProfile('حلا', 8, '🐱'), yousef = S.createProfile('يوسف', 6, '🦁');
  assert.equal(hala.band, 2); assert.equal(yousef.band, 1);
  K.rewards.answer(hala, 'deen-01-1', true, clock); K.rewards.lessonDone(hala, C.byId['deen-01'], 5, 5, clock);
  assert.equal(hala.xp, 30); assert.equal(yousef.xp, 0);
  assert.ok(!yousef.items['deen-01-1']); assert.ok(!yousef.lessons['deen-01']);
  assert.equal(S.active().id, yousef.id); S.setActive(hala.id); assert.equal(S.active().name, 'حلا');
});

t('إعادة فتح التطبيق: لا حاجة لكتابة الاسم من جديد', () => {
  const st = mem(); const S1 = K.createStore(st, () => clock); const p = S1.createProfile('حلا', 8, '🐱'); K.rewards.award(p, 'x', 7, clock); S1.save();
  const S2 = K.createStore(st, () => clock); assert.equal(S2.active().name, 'حلا'); assert.equal(S2.active().xp, 7);
});

t('منع تكرار المكافآت عند إعادة الدرس أو السؤال', () => {
  const S = K.createStore(mem(), () => clock); const p = S.createProfile('حلا', 8, '🐱');
  const L = C.byId['deen-02'];
  const first = K.rewards.lessonDone(p, L, 5, 5, clock); const again = K.rewards.lessonDone(p, L, 5, 5, clock);
  assert.equal(first, 20); assert.equal(again, 0);
  assert.equal(K.rewards.answer(p, 'deen-02-1', true, clock).points, 10);
  let farm = 0; for (let i = 0; i < 100; i++) farm += K.rewards.answer(p, 'deen-02-1', true, clock).points;
  assert.ok(farm <= K.config.points.practiceDailyCap, 'التدريب محدود يوميًا: ' + farm);
  assert.equal(p.coins, 30, 'الرصيد لا يزيد بالتدريب المتكرر');
});

t('لا خصم للنقاط عند الخطأ', () => {
  const S = K.createStore(mem(), () => clock); const p = S.createProfile('يوسف', 6, '🦁');
  K.rewards.award(p, 'k', 50, clock); const r = K.rewards.answer(p, 'th-01-1', false, clock);
  assert.equal(r.points, 0); assert.equal(p.xp, 50);
});

t('المراجعة المتباعدة: 1، 3، 7، 14، 30 يومًا، والإتقان يحتاج مراجعات متباعدة', () => {
  const S = K.createStore(mem(), () => clock); const p = S.createProfile('حلا', 8, '🐱'); const id = 'ul-06-1';
  let tm = clock; assert.equal(K.srs.status(p, id, tm), 'new');
  K.rewards.answer(p, id, true, tm); assert.equal(K.srs.status(p, id, tm), 'learning'); assert.equal(p.items[id].due - tm, 1 * DAY);
  for (let i = 0; i < 5; i++) K.rewards.answer(p, id, true, tm + 1000);
  assert.equal(p.items[id].box, 1, 'الإجابة المتكررة في اليوم نفسه لا تعني الإتقان');
  const steps = [1, 3, 7, 14];
  for (const d of steps) { tm = p.items[id].due; assert.equal(K.srs.status(p, id, tm), 'due'); const r = K.rewards.answer(p, id, true, tm); assert.equal(r.kind, 'review'); assert.equal(r.points, 15); }
  assert.equal(p.items[id].due - tm, 30 * DAY); assert.equal(K.srs.status(p, id, tm), 'mastered');
});

t('الخطأ يعيد المعلومة للتعلم ويُختبر لاحقًا', () => {
  const S = K.createStore(mem(), () => clock); const p = S.createProfile('حلا', 8, '🐱'); const id = 'al-02-1';
  K.rewards.answer(p, id, true, clock); const tm = p.items[id].due; K.rewards.answer(p, id, false, tm);
  assert.equal(p.items[id].box, 0); assert.ok(p.items[id].reteach); assert.equal(p.items[id].due - tm, 10 * 60000);
  assert.equal(K.srs.status(p, id, tm + 11 * 60000), 'due');
});

t('مكافأة المراجعة لا تتكرر في اليوم نفسه', () => {
  const S = K.createStore(mem(), () => clock); const p = S.createProfile('حلا', 8, '🐱'); const id = 'al-02-2';
  K.rewards.answer(p, id, true, clock); const tm = p.items[id].due;
  assert.equal(K.rewards.answer(p, id, true, tm).points, 15); assert.notEqual(K.rewards.answer(p, id, true, tm).kind, 'review');
});

t('الشراء يخصم الرصيد فقط ولا يقلل المستوى', () => {
  const S = K.createStore(mem(), () => clock); const p = S.createProfile('حلا', 8, '🐱'); K.rewards.award(p, 'k', 120, clock);
  const lv = K.levelInfo(p.xp).n; assert.equal(K.rewards.buy(p, { id: 'av:🦄', cost: 60 }), 'ok');
  assert.equal(p.coins, 60); assert.equal(p.xp, 120); assert.equal(K.levelInfo(p.xp).n, lv);
  assert.equal(K.rewards.buy(p, { id: 'av:🦄', cost: 60 }), 'owned'); assert.equal(K.rewards.buy(p, { id: 'x', cost: 999 }), 'poor');
});

t('تأكيد الأسرة يمنح 50 نقطة مرة واحدة', () => {
  const S = K.createStore(mem(), () => clock); const p = S.createProfile('حلا', 8, '🐱');
  assert.equal(K.rewards.confirm(p, 'surah-ikhlas', 'x', clock), 50); assert.equal(K.rewards.confirm(p, 'surah-ikhlas', 'x', clock), 0);
});

t('النسخ الاحتياطي والاستعادة', () => {
  const S = K.createStore(mem(), () => clock); const a = S.createProfile('حلا', 8, '🐱'); S.createProfile('يوسف', 6, '🦁');
  K.rewards.lessonDone(a, C.byId['ul-01'], 4, 4, clock); const dump = S.exportData();
  const S2 = K.createStore(mem(), () => clock); assert.equal(S2.importData(dump), 2);
  const h = S2.list().find((p) => p.name === 'حلا'); assert.ok(h.lessons['ul-01']); assert.equal(h.xp, 20);
  assert.throws(() => S2.importData('{"bad":1}')); assert.throws(() => S2.importData('not json'));
  assert.equal(S2.list().length, 2, 'الملف غير الصالح لا يمسح البيانات');
});

t('حذف الملف يحذف بياناته فقط', () => {
  const S = K.createStore(mem(), () => clock); const a = S.createProfile('حلا', 8, '🐱'); const b = S.createProfile('يوسف', 6, '🦁');
  S.deleteProfile(a.id); assert.equal(S.list().length, 1); assert.equal(S.active().id, b.id); assert.ok(!S.state.profiles[a.id]);
});

t('الاسم يُنظَّف ولا يقبل وسوم HTML', () => {
  const S = K.createStore(mem(), () => clock); const p = S.createProfile('  <b>حلا</b>  ', 8, '🐱'); assert.equal(p.name, 'bحلا/b');
  assert.throws(() => S.createProfile('   ', 8)); assert.throws(() => S.createProfile('سامي', 40));
});

t('تحدي الأسبوع يُمنح مرة واحدة عند تحقق الهدف', () => {
  const S = K.createStore(mem(), () => clock); const p = S.createProfile('حلا', 8, '🐱');
  const d = K.dayKey(clock); p.log[d] = { xp: 0, sec: 0, lessons: 5, correct: 0, answers: 0, reviews: 10 };
  assert.equal(K.rewards.weekly(p, clock).points, 150); assert.equal(K.rewards.weekly(p, clock).points, 0);
});

t('ترقية بيانات النسخة السابقة دون فقدان التقدم', () => {
  const old = { v: 1, activeId: 'p_a', order: ['p_a'], profiles: { p_a: { id: 'p_a', name: 'حلا', age: 8, avatar: '🐱', xp: 345, coins: 120, items: { 'deen-01-1': { box: 2, seen: 3, correct: 3, wrong: 0, due: 1, last: 1 } }, lessons: { 'deen-01': { firstAt: 1, attempts: 1, best: 5 } }, awarded: { 'ld:deen-01': 1 }, settings: { sound: true, motion: true, tts: true, autoRead: false, timer: false } } } };
  const m = mem(); m.setItem('konoz.v1', JSON.stringify(old)); const S = K.createStore(m, () => clock); const p = S.active();
  assert.equal(p.xp, 345); assert.equal(p.coins, 120); assert.ok(p.lessons['deen-01']); assert.equal(p.items['deen-01-1'].box, 2);
  assert.equal(p.settings.autoRead, false, 'لا يغيّر الإعدادات التي اختارها الطفل'); assert.equal(typeof p.settings.rate, 'number'); assert.equal(typeof p.settings.sfxVol, 'number');
  assert.ok(p.family && p.badges && p.daily && p.practice);
});

t('تطبيع النص للنطق وتقسيم الجمل وتنويع عبارات سراج', () => {
  const AU = K.audio;
  assert.equal(AU.clean('3 × 2 = ؟'), '3 ضرب 2 يساوي؟'); assert.equal(JSON.stringify(AU.mathUnits('3 × 2 = ؟')), JSON.stringify(['3','ضرب','2','يساوي','كم؟'])); assert.equal(AU.clean('5 − 2 = 3'), '5 ناقص 2 يساوي 3');
  assert.match(AU.clean('محمد ﷺ'), /صلى الله عليه وسلم/); assert.equal(AU.clean('🍎🍎 تفاحتان'), 'تفاحتان');
  assert.equal(JSON.stringify(AU.sentences('جملة أولى. جملة ثانية؟ ثالثة!')), JSON.stringify(['جملة أولى.', 'جملة ثانية؟', 'ثالثة!']));
  assert.equal(AU.ordinal(0), 'الأول'); assert.equal(AU.ordinal(3), 'الرابع');
  const seen = new Set(); let prev = ''; for (let i = 0; i < 30; i++) { const p = AU.phrase('correct'); assert.notEqual(p, prev, 'لا تتكرر العبارة نفسها مرتين متتاليتين'); prev = p; seen.add(p); }
  assert.ok(seen.size >= 8, 'تنوع العبارات: ' + seen.size);
  assert.match(AU.phrase('greet', 'يوسف'), /./); assert.equal(AU.hash('نص'), AU.hash('نص'));
  const n = Object.values(AU.phrases).reduce((a, l) => a + l.length, 0); assert.ok(n >= 60, 'عدد عبارات سراج ' + n);
});

const qs = Object.values(C.qById);
console.log(`\n${n} اختبارًا ناجحًا. المحتوى: ${C.lessons.length} درسًا/قصة، ${qs.length} سؤالًا ثابتًا، ${C.lessons.filter((l) => l.story).length + C.branchStories.length} قصص، ${Object.keys(qs.reduce((a, q) => (a[q.t] = 1, a), {})).length} أنواع أسئلة.`);
console.log('حسب القسم:', C.sections.map((s) => s.title + ' ' + C.lessons.filter((l) => l.s === s.id).length).join(' | '));
