// يستخرج كل الجمل المنطوقة في التطبيق (محتوى + واجهة + سراج) بنفس قواعد التقسيم والتطبيع في audio.js.
// الناتج: tools/tts/corpus.json  [{key, role, text, pack}]
import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SRC = path.join(ROOT, 'src');
export function loadK() {
  const ctx = { console }; ctx.globalThis = ctx; vm.createContext(ctx);
  vm.runInContext('var K = {}; globalThis.K = K;', ctx);
  const html = fs.readFileSync(path.join(SRC, 'index.html'), 'utf8');
  const files = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map((m) => m[1]).filter((f) => !/js\/(ui|engine|games|app)\.js$/.test(f));
  for (const f of files) vm.runInContext(fs.readFileSync(path.join(SRC, f), 'utf8'), ctx, { filename: f });
  return ctx.K;
}
export function buildCorpus() {
  const K = loadK(); const AU = K.audio; const C = K.content;
  const map = new Map();
  const add = (role, text, pack) => {
    if (text == null) return;
    for (const u of AU.sentences(String(text))) {
      const t = AU.clean(u); if (!t || !/[\u0621-\u064A0-9]/.test(t) || AU.quranOf(u)) continue; // القرآن لا يُولَّد آليًا أبدًا
      const key = AU.key(role, u);
      if (!map.has(key)) map.set(key, { key, role, text: t, pack: pack || 'common' });
    }
  };
  const N = (t, p) => add('narrator', t, p), Sj = (t, p) => add('siraj', t, p);
  const ORD = ['الأول', 'الثاني', 'الثالث', 'الرابع', 'الخامس', 'السادس', 'السابع', 'الثامن'];
  // ---- عبارات ثابتة في الواجهة
  ORD.forEach((o) => { N('الخيار ' + o + ':'); N('العنصر ' + o + ':'); });
  ['الإجابة الصحيحة:', 'رتّب هذه العناصر.', 'في الجهة الأولى:', 'وفي الجهة الثانية:', 'ماذا ستفعل؟', 'صح', 'خطأ', 'الخلاصة:', 'العبرة من القصة:', 'اضغط على:', 'لعبة الذاكرة', 'متاهة الكنز', 'مراجعة الكنوز', 'سؤال اليوم', 'المستوى 1.', 'المستوى 2.', 'المستوى 3.', 'زائد', 'ناقص', 'ضرب', 'تقسيم', 'يساوي', 'كم؟']
    .forEach((t) => N(t));
  for (let n = 0; n <= 160; n++) N(String(n));
  // ---- نصوص فقاعات سراج والتنبيهات الحرفية في الكود
  const js = ['app.js', 'games.js'].map((f) => fs.readFileSync(path.join(SRC, 'js', f), 'utf8')).join('\n');
  const lit = "'((?:[^'\\\\]|\\\\.)*)'";
  for (const m of js.matchAll(new RegExp("U\\.say\\(\\s*" + lit + "(?:\\s*,\\s*(?:null|'[a-z]+'))?(?:\\s*,\\s*" + lit + ")?\\s*\\)", 'g'))) Sj(m[2] || m[1]);
  for (const m of js.matchAll(new RegExp(",\\s*null\\s*,\\s*" + lit + "\\s*\\)", 'g'))) Sj(m[1]); // نص النطق البديل دون اسم الطفل
  for (const m of js.matchAll(new RegExp("U\\.say\\(\\s*mode === 'vs' \\?\\s*" + lit + "\\s*:\\s*" + lit, 'g'))) { Sj(m[1]); Sj(m[2]); }
  for (const m of js.matchAll(new RegExp("K\\.audio\\.say\\(\\s*" + lit, 'g'))) N(m[1]);
  for (const m of js.matchAll(new RegExp("U\\.toast\\(\\s*" + lit + "\\s*,\\s*\\{\\s*say:\\s*true", 'g'))) Sj(m[1]);
  // نص التحية دون اسم
  ['صباح الخير', 'مساء الخير'].forEach((g) => { Sj(g + '! أنهيت مغامرة اليوم كلها، أنت بطل! 🏆'); Sj(g + '! هذه مغامرتك اليوم، حوالي 10 إلى 15 دقيقة.'); });
  // ---- سراج
  Object.entries(AU.phrases).forEach(([cat, list]) => { if (!/Name$/.test(cat)) list.forEach((p) => Sj(p)); });
  K.config.levels.forEach((l) => Sj('مستوى جديد: ' + l.t + '.'));
  C.badges.forEach((b) => Sj('وسام جديد: ' + b.t + '.'));
  // ---- الأقسام
  C.sections.forEach((s) => N(s.title + '. ' + s.world + '.', s.id));
  // ---- الدروس والقصص والأسئلة
  const spokenAnswer = (q) => q.t === 'pic' && q.lab ? q.lab[q.a] : q.t === 'order' ? q.o.join('، ثم ') : q.t === 'match' ? q.o.map((p) => p[0] + ': ' + p[1]).join('، ') : q.t === 'tf' ? (q.a ? 'صح' : 'خطأ') : q.o[q.a];
  const question = (q, pk) => {
    N(q.q.replace('___', '...'), pk);
    if (q.t === 'match') q.o.forEach((p) => { N(p[0], pk); N(p[1], pk); });
    else if (q.t === 'pic') q.o.forEach((o, i) => N((q.lab && q.lab[i]) || o, pk));
    else if (q.t !== 'tf') q.o.forEach((o) => N(o, pk));
    N(spokenAnswer(q), pk); if (q.e) N(q.e, pk); (q.fb || []).forEach((f) => N(f, pk));
  };
  C.lessons.forEach((L) => {
    const pk = L.s; N(L.title, pk); Sj(L.intro, pk);
    L.cards.forEach((c) => { if (!c.quran) N(c.t, pk); });
    if (L.example) N('مثال: ' + L.example, pk);
    if (L.summary) N('الخلاصة: ' + L.summary, pk);
    if (L.story) { L.story.pages.forEach((p) => N(p.t, pk)); N('العبرة من القصة: ' + L.story.value, pk); }
    L.q.forEach((q) => question(q, pk));
  });
  C.branchStories.forEach((B) => Object.values(B.nodes).forEach((n) => { N(n.t, 'qasas'); (n.c || []).forEach((c) => N(c[0], 'qasas')); }));
  // ---- الأسئلة المولّدة ذات العدد المحدود: العواصم والأعلام والأنماط
  const all = C.data.arab.concat(C.data.world);
  all.forEach((c) => { N('ما عاصمة ' + c[0] + ' ' + c[2] + '؟', 'alam'); N(c[1], 'alam'); N('عاصمة ' + c[0] + ' هي ' + c[1] + '.', 'alam'); N('أين علم ' + c[0] + '؟', 'alam'); N(c[0], 'alam'); N('هذا علم ' + c[0] + '.', 'alam'); });
  N('ماذا بعد؟', 'thaka'); N('النمط يتكرر:', 'thaka');
  const NAMES = { '🔴': 'أحمر', '🔵': 'أزرق', '🟢': 'أخضر', '🍎': 'تفاحة', '🍌': 'موزة', '🍇': 'عنب', '⭐': 'نجمة', '🌙': 'قمر', '☀️': 'شمس', '🐱': 'قطة', '🐶': 'كلب', '🐰': 'أرنب', '🔺': 'مثلث', '⬛': 'مربع', '⚪': 'دائرة' };
  [['🔴', '🔵', '🟢'], ['🍎', '🍌', '🍇'], ['⭐', '🌙', '☀️'], ['🐱', '🐶', '🐰'], ['🔺', '⬛', '⚪']].forEach((s) => {
    s.forEach((x) => N(NAMES[x], 'thaka'));
    [[s[0], s[1]], [s[0], s[1], s[2]], [s[0], s[0], s[1]]].forEach((u) => N('النمط يتكرر: ' + u.map((x) => NAMES[x]).join('، '), 'thaka'));
  });
  const units = [...map.values()];
  const chars = units.reduce((a, u) => a + [...u.text].length, 0);
  return { units, chars, K };
}
if (process.argv[1] && process.argv[1].endsWith('corpus.mjs')) {
  const { units, chars } = buildCorpus();
  fs.writeFileSync(path.join(ROOT, 'tools/tts/corpus.json'), JSON.stringify(units, null, 0).replace(/\},\{/g, '},\n{'));
  const by = {}; units.forEach((u) => { const k = u.pack + '/' + u.role; by[k] = by[k] || { n: 0, c: 0 }; by[k].n++; by[k].c += [...u.text].length; });
  console.log('units', units.length, 'chars', chars); console.table(by);
}
