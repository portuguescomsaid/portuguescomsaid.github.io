// مولّد الصوت المسجّل لكنوز عبر Google Cloud Text-to-Speech (أصوات Chirp 3 HD).
// المفتاح يُقرأ من متغير البيئة GOOGLE_TTS_API_KEY فقط (سرّ في GitHub Actions) ولا يُكتب في أي ملف.
// الأوضاع:
//   node tools/tts/generate.mjs plan                      ← يحسب ما سيُولَّد وعدد الأحرف، دون أي اتصال
//   node tools/tts/generate.mjs samples "Aoede,Kore,..."  ← عينات النصوص الأربعة لكل صوت (للاختيار)
//   node tools/tts/generate.mjs generate                  ← يولّد الجديد فقط حسب tools/tts/voices.json
// الحماية من تجاوز الحصة: سجل شهري في src/audio/usage.json؛ يرفض أي تشغيل يتجاوز الحد (افتراضيًا 800,000 من أصل مليون حرف مجاني).
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { buildCorpus } from './corpus.mjs';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const AUDIO = path.join(ROOT, 'src/audio');
const NARR = path.join(AUDIO, 'narration');
const MAN = path.join(NARR, 'manifest.json');
const USAGE = path.join(AUDIO, 'usage.json');
const VOICES = path.join(ROOT, 'tools/tts/voices.json');
const LIMIT = +(process.env.KONOZ_TTS_MONTHLY_LIMIT || 800000);   // حد أمان أقل من الحصة المجانية
const RUN_LIMIT = +(process.env.KONOZ_TTS_RUN_LIMIT || 150000);   // حد التشغيل الواحد
const month = new Date().toISOString().slice(0, 7);
const readJSON = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } };
const len = (t) => [...t].length;

const mode = process.argv[2] || 'plan';
const usage = readJSON(USAGE, {});
const used = (usage[month] && usage[month].chars) || 0;
function guard(need) {
  console.log(`أحرف هذا التشغيل: ${need.toLocaleString()} | المستخدم هذا الشهر: ${used.toLocaleString()} | الحد الشهري: ${LIMIT.toLocaleString()} | حد التشغيل: ${RUN_LIMIT.toLocaleString()}`);
  if (need > RUN_LIMIT) throw new Error('⛔ أكبر من حد التشغيل الواحد. لم يُرسل أي طلب.');
  if (used + need > LIMIT) throw new Error('⛔ سيتجاوز الحد الشهري الآمن. لم يُرسل أي طلب. انتظر الشهر القادم أو ارفع الحد بوعي.');
}
function record(chars, calls) {
  const u = readJSON(USAGE, {}); u[month] = u[month] || { chars: 0, calls: 0 };
  u[month].chars += chars; u[month].calls += calls; fs.writeFileSync(USAGE, JSON.stringify(u, null, 1));
}
async function synth(text, voice) {
  const key = process.env.GOOGLE_TTS_API_KEY; if (!key) throw new Error('GOOGLE_TTS_API_KEY غير موجود');
  const body = { input: { text }, voice: { languageCode: 'ar-XA', name: voice }, audioConfig: { audioEncoding: 'MP3', sampleRateHertz: 24000 } };
  for (let attempt = 1; attempt <= 4; attempt++) {
    const r = await fetch('https://texttospeech.googleapis.com/v1/text:synthesize', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key }, body: JSON.stringify(body) });
    if (r.ok) return Buffer.from((await r.json()).audioContent, 'base64');
    const msg = await r.text();
    if (r.status === 429 || r.status >= 500) { await sleep(2000 * attempt); continue; }
    throw new Error(`Google TTS ${r.status}: ${msg.slice(0, 300)}`);
  }
  throw new Error('فشل بعد عدة محاولات');
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const { units, chars, K } = buildCorpus();
  const voices = readJSON(VOICES, null);
  if (mode === 'samples') {
    const list = (process.argv[3] || 'Aoede,Kore,Leda,Callirrhoe,Charon,Puck,Orus,Achird').split(',').map((s) => s.trim()).filter(Boolean);
    const texts = K.voiceScripts.map((s) => s.text);
    const need = list.length * texts.reduce((a, t) => a + len(t), 0); guard(need);
    const out = { voices: [] }; let calls = 0;
    for (const v of list) {
      const name = v.startsWith('ar-XA') ? v : 'ar-XA-Chirp3-HD-' + v; const dir = path.join(AUDIO, 'samples', v); fs.mkdirSync(dir, { recursive: true });
      const clips = [];
      for (let i = 0; i < texts.length; i++) { fs.writeFileSync(path.join(dir, (i + 1) + '.mp3'), await synth(texts[i], name)); calls++; clips.push('samples/' + v + '/' + (i + 1) + '.mp3'); await sleep(350); }
      out.voices.push({ id: v, name, clips }); console.log('✓', name);
    }
    fs.writeFileSync(path.join(AUDIO, 'samples', 'manifest.json'), JSON.stringify(out, null, 1));
    record(need, calls); return;
  }
  const manifest = readJSON(MAN, {}); const files = manifest.files || {};
  // تغيير الصوت = إعادة توليد كل شيء بالصوت الجديد (مرة واحدة)، وإلا نولّد الجديد فقط
  const sameVoices = voices && manifest.voices && manifest.voices.narrator === voices.narrator && manifest.voices.siraj === voices.siraj;
  if (mode === 'generate' && manifest.voices && !sameVoices) { console.log('⚠️ تغيّر الصوت: سيُعاد توليد كل المقاطع.'); for (const k of Object.keys(files)) delete files[k]; }
  const todo = units.filter((u) => !files[u.key]);
  const need = todo.reduce((a, u) => a + len(u.text), 0);
  console.log(`إجمالي المقاطع: ${units.length} (${chars.toLocaleString()} حرفًا) | الموجود: ${units.length - todo.length} | الجديد: ${todo.length}`);
  if (mode === 'plan') { guard(need); console.log('✅ الخطة ضمن الحدود. لم يُرسل أي طلب.'); return; }
  if (mode !== 'generate') throw new Error('وضع غير معروف: ' + mode);
  if (!voices || !voices.narrator || !voices.siraj) throw new Error('اختر الأصوات أولًا في tools/tts/voices.json');
  guard(need);
  let done = 0, sent = 0;
  try {
    for (const u of todo) {
      const v = u.role === 'siraj' ? voices.siraj : voices.narrator;
      const rel = 'narration/' + u.pack + '/' + u.key + '.mp3';
      fs.mkdirSync(path.join(AUDIO, 'narration', u.pack), { recursive: true });
      fs.writeFileSync(path.join(AUDIO, rel), await synth(u.text, v));
      files[u.key] = rel; done++; sent += len(u.text);
      if (done % 50 === 0) { fs.writeFileSync(MAN, JSON.stringify({ voices, files })); console.log(`… ${done}/${todo.length}`); }
      await sleep(320); // أقل من حد 200 طلب في الدقيقة
    }
  } finally {
    // نحفظ ما تم حتى لو توقف التشغيل، فلا يُعاد توليده ولا يُحتسب مرتين
    fs.writeFileSync(MAN, JSON.stringify({ voices, files })); record(sent, done);
    console.log(`تم توليد ${done} مقطعًا (${sent.toLocaleString()} حرفًا).`);
  }
}
main().catch((e) => { console.error(e.message); process.exit(1); });
