// تنزيل تلاوات مجمع الملك فهد الرسمية (آية بآية) من خادم المجمع download.qurancomplex.gov.sa،
// ومن نسخة أرشيف الإنترنت المحفوظة لنفس الملفات الرسمية إذا كان خادم المجمع متوقفًا (الموقع في مرحلة إطلاق تجريبي).
// لا يوجد أي نطق آلي: الملفات تسجيلات القرّاء المعتمدين لدى المجمع كما هي، مع تحويلها إلى mp3 أحادي 64k فقط.
// الاستخدام: node tools/quran/archive.mjs   (متغيرات اختيارية: KONOZ_SURAHS=1,108,112  KONOZ_RECITERS=huthaify,akhdar)
import fs from 'node:fs'; import path from 'node:path'; import { execSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(ROOT, 'src/audio/quran');
const SURAHS = (process.env.KONOZ_SURAHS || '1,108,112,113,114').split(',').map((x) => +x);
const AYAT = { 1: 7, 108: 3, 112: 4, 113: 5, 114: 6 };
const NAMES = { huthaify: 'الشيخ علي الحذيفي', hudhaify: 'الشيخ علي الحذيفي', huthifi: 'الشيخ علي الحذيفي', hothaifi: 'الشيخ علي الحذيفي', huzaifi: 'الشيخ علي الحذيفي', hudhaifi: 'الشيخ علي الحذيفي', huthaifi: 'الشيخ علي الحذيفي', alhuthaify: 'الشيخ علي الحذيفي', akhdar: 'الشيخ إبراهيم الأخضر', basfar: 'الشيخ عبدالله بصفر', ayyub: 'الشيخ محمد أيوب', ayoub: 'الشيخ محمد أيوب', ayub: 'الشيخ محمد أيوب', imad: 'الشيخ عماد زهير حافظ' };
const CANDS = (process.env.KONOZ_RECITERS || Object.keys(NAMES).join(',')).split(',');
const HOST = 'download.qurancomplex.gov.sa';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function cdx(prefix) {
  const u = `https://web.archive.org/cdx/search/cdx?url=${HOST}/${prefix}&matchType=prefix&filter=statuscode:200&collapse=urlkey&fl=original,timestamp,mimetype&limit=20000`;
  for (let i = 0; i < 7; i++) {
    try { const r = await fetch(u, { signal: AbortSignal.timeout(90000) }); if (r.ok) return (await r.text()).trim().split('\n').filter(Boolean).map((l) => { const [o, t, m] = l.split(' '); return { o, t, m }; }); console.log('  CDX', r.status, '— إعادة المحاولة'); }
    catch (e) { console.log('  CDX خطأ', e.message, '— إعادة المحاولة'); }
    await sleep(8000 * (i + 1));
  }
  return null;
}
function fetchTo(url, file) { try { execSync(`curl -sS -L --fail --retry 3 --retry-delay 5 -m 120 -A "Mozilla/5.0" -o "${file}" "${url}"`, { stdio: 'pipe' }); return fs.statSync(file).size > 2000; } catch (e) { return false; } }
async function main() {
  const tmp = '/tmp/kfgqpc-ar'; fs.rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp, { recursive: true });
  let chosen = null;
  for (const rec of CANDS) {
    const rows = await cdx(`new-sounds/${rec}/`);
    if (!rows) { console.log('⚠️ تعذّر الاستعلام عن', rec); continue; }
    const mp3 = rows.filter((r) => /\.mp3$/i.test(r.o) && /\/hafs\//i.test(r.o));
    console.log(`القارئ ${rec}: ${rows.length} رابط، منها ${mp3.length} mp3 برواية حفص`, mp3.slice(0, 2).map((r) => r.o).join(' , '));
    if (!mp3.length) continue;
    const idx = {};
    for (const r of mp3) { const m = path.basename(r.o).match(/^0*(\d{1,3})-0*(\d{1,3})D00/i); if (m) { const k = String(+m[1]).padStart(3, '0') + String(+m[2]).padStart(3, '0'); if (!idx[k] || r.t > idx[k].t) idx[k] = r; } }
    const ok = SURAHS.filter((s) => { for (let a = 1; a <= (AYAT[s] || 0); a++) if (!idx[String(s).padStart(3, '0') + String(a).padStart(3, '0')]) return false; return !!AYAT[s]; });
    console.log('  سور مكتملة في الأرشيف:', ok.join('، ') || 'لا شيء');
    if (!chosen || ok.length > chosen.ok.length) chosen = { rec, idx, ok };
    if (ok.length === SURAHS.length) break;
  }
  if (!chosen || !chosen.ok.length) throw new Error('لم أجد آيات السور المطلوبة لدى أي قارئ من قرّاء المجمع.');
  const { rec, idx, ok } = chosen; const dir = path.join(OUT, 'kfgqpc'); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  const man = { reciter: 'kfgqpc', name: (NAMES[rec] || rec) + ' — رواية حفص عن عاصم', source: 'تسجيلات مجمع الملك فهد لطباعة المصحف الشريف الرسمية (' + HOST + ') — يسمح المجمع باستخدامها مجانًا في التطبيقات', files: {} };
  let live = 0, arch = 0;
  for (const s of ok) for (let a = 1; a <= AYAT[s]; a++) {
    const k = String(s).padStart(3, '0') + String(a).padStart(3, '0'); const r = idx[k]; const raw = path.join(tmp, k + '.src.mp3');
    let got = fetchTo(r.o, raw) && ++live;
    if (!got) { got = fetchTo(`https://web.archive.org/web/${r.t}id_/${r.o}`, raw) && ++arch; }
    if (!got) throw new Error('تعذّر تنزيل ' + r.o);
    execSync(`ffmpeg -y -loglevel error -i "${raw}" -ac 1 -b:a 64k "${path.join(dir, k + '.mp3')}"`);
    man.files[k] = 'quran/kfgqpc/' + k + '.mp3';
  }
  fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify(man, null, 1));
  console.log(`✅ ثُبّتت ${Object.keys(man.files).length} آية (${man.name}) من السور: ${ok.join('، ')} — من خادم المجمع: ${live}، من الأرشيف: ${arch}`);
  if (ok.length < SURAHS.length) console.log('⚠️ سور ناقصة:', SURAHS.filter((s) => !ok.includes(s)).join('، '));
}
main().catch((e) => { console.error('❌', e.message); process.exit(1); });
