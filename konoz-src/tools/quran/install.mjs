// تنزيل تلاوة آية بآية من مجمع الملك فهد لطباعة المصحف الشريف (مرخّصة للاستخدام المجاني في التطبيقات)
// واستخراج آيات السور المطلوبة فقط إلى src/audio/quran/<reciter>/SSSAAA.mp3 وكتابة manifest.json
// الاستخدام: node tools/quran/install.mjs list            ← يعرض روابط ملفات zip الموجودة في صفحات التلاوات
//            node tools/quran/install.mjs install [zipUrl] ← بدون رابط: يختار تلاوة الحذيفي (حفص) آيات تلقائيًا
import fs from 'node:fs'; import path from 'node:path'; import { execSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(ROOT, 'src/audio/quran');
const SURAHS = (process.env.KONOZ_SURAHS || '1,108,112,113,114').split(',').map((x) => +x);
const PAGES = ['https://qurancomplex.gov.sa/en/category/kfgqpc-quran-audio/', 'https://qurancomplex.gov.sa/en/category/kfgqpc-quran-audio/page/2/', 'https://qurancomplex.gov.sa/en/category/kfgqpc-quran-audio/page/3/', 'https://qurancomplex.gov.sa/category/kfgqpc-quran-audio/'];
// الموقع مبني بـ Next.js: الروابط داخل بيانات JSON مضمّنة، لذلك نبحث في النص الخام كله (مع فك الترميز)
const UA = { headers: { 'User-Agent': 'Mozilla/5.0 (konoz-installer)' } };
const unesc = (t) => t.replace(/\\u002F/gi, '/').replace(/\\\//g, '/').replace(/&amp;/g, '&');
async function get(u) { try { const r = await fetch(u, UA); return r.ok ? unesc(await r.text()) : ''; } catch (e) { return ''; } }
async function links() {
  const found = []; const seen = new Set(); const posts = new Set();
  for (const u of PAGES) {
    const html = await get(u);
    for (const m of html.matchAll(/https?:\/\/[^"'\s<>\\)]+?\.(?:zip|rar|7z)(?:\?[^"'\s<>\\]*)?/gi)) if (!seen.has(m[0])) { seen.add(m[0]); found.push({ page: u, title: around(html, m.index), url: m[0], label: '' }); }
    for (const m of html.matchAll(/["'](\/(?:en\/)?(?:\?p=\d+|[a-z0-9-]*(?:quran|recit|huth|hudh|audio|sheikh)[a-z0-9-]*\/?))["']/gi)) posts.add(new URL(m[1], 'https://qurancomplex.gov.sa').href);
  }
  console.log('صفحات تفاصيل مرشحة:', [...posts].slice(0, 30).join(' | '));
  for (const pu of [...posts].slice(0, 40)) {
    const html = await get(pu);
    for (const m of html.matchAll(/https?:\/\/[^"'\s<>\\)]+?\.(?:zip|rar|7z)(?:\?[^"'\s<>\\]*)?/gi)) if (!seen.has(m[0])) { seen.add(m[0]); found.push({ page: pu, title: around(html, m.index), url: m[0], label: '' }); }
  }
  return found;
}
function around(html, i) { return html.slice(Math.max(0, i - 400), i).replace(/<[^>]+>/g, ' ').replace(/[{}"\[\]\\]+/g, ' ').replace(/\s+/g, ' ').slice(-160); }
async function main() {
  const mode = process.argv[2] || 'list';
  let all = await links();
  try { // روابط استخرجها المتصفح (discover.py) إن وُجدت
    const ext = JSON.parse(fs.readFileSync('/tmp/kfgqpc-links.json', 'utf8')).map((l) => ({ page: l.page, title: (l.context || '') + ' ' + (l.text || ''), url: l.url, label: l.text || '' }));
    all = ext.concat(all);
  } catch (e) {}
  all = all.filter((l) => !/\.mp3(\?|$)/i.test(l.url));
  if (mode === 'list') { all.forEach((l) => console.log(`${l.title} | ${l.label} | ${l.url}`)); if (!all.length) console.log('لم يُعثر على روابط zip.'); return; }
  let url = process.argv[3]; let title = 'تلاوة مجمع الملك فهد';
  if (!url) {
    all.forEach((l) => console.log('•', l.url, '⟵', l.title));
    const pick = all.find((l) => /huth|hudh|حذيف/i.test(l.title + l.url) && /آيات|ayat|aya/i.test(l.title + l.url)) || all.find((l) => /آيات|ayat|aya/i.test(l.title + l.url)) || all.find((l) => /huth|hudh|حذيف/i.test(l.title + l.url));
    if (!pick) { all.forEach((l) => console.log(`${l.title} | ${l.label} | ${l.url}`)); throw new Error('لم أجد ملف «آيات» تلقائيًا. أعد التشغيل مع رابط من القائمة أعلاه.'); }
    url = pick.url; title = pick.title || title; console.log('الاختيار التلقائي:', title, pick.label, url);
  }
  const tmp = '/tmp/kfgqpc'; fs.rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp, { recursive: true });
  console.log('تنزيل…', url);
  execSync(`curl -L --fail --retry 3 -A "Mozilla/5.0" -o ${tmp}/a.zip "${url}"`, { stdio: 'inherit' });
  execSync(`cd ${tmp} && (unzip -q -o a.zip -d x || 7z x -y -ox a.zip)`, { stdio: 'inherit' });
  const files = execSync(`find ${tmp}/x -type f -iname '*.mp3'`).toString().trim().split('\n').filter(Boolean);
  console.log('عدد ملفات mp3 في الأرشيف:', files.length, '| مثال:', files.slice(0, 3).map((f) => path.basename(f)).join(', '));
  const reciter = 'kfgqpc'; const dir = path.join(OUT, reciter); fs.mkdirSync(dir, { recursive: true });
  const man = { reciter, name: title, source: 'مجمع الملك فهد لطباعة المصحف الشريف — qurancomplex.gov.sa (مرخّصة للاستخدام العام المجاني في التطبيقات)', zip: url, files: {} };
  for (const f of files) {
    const b = path.basename(f).toLowerCase(); let s, a;
    let m = b.match(/(\d{3})(\d{3})\.mp3$/); if (m) { s = +m[1]; a = +m[2]; }
    else if ((m = b.match(/(\d{1,3})[_\-. ](\d{1,3})\.mp3$/))) { s = +m[1]; a = +m[2]; }
    if (!s || !SURAHS.includes(s)) continue;
    const k = String(s).padStart(3, '0') + String(a).padStart(3, '0');
    execSync(`ffmpeg -y -loglevel error -i "${f}" -ac 1 -b:a 64k "${path.join(dir, k + '.mp3')}"`);
    man.files[k] = 'quran/' + reciter + '/' + k + '.mp3';
  }
  const n = Object.keys(man.files).length;
  if (!n) throw new Error('لم أتعرّف على أسماء ملفات الآيات داخل الأرشيف. راجع المثال المطبوع أعلاه.');
  // البسملة في السور غير الفاتحة تُقرأ قبل الآية الأولى في بعض الأرشيفات (الآية 0) — نحتفظ بها إن وُجدت
  fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify(man, null, 1));
  console.log('✅ ثُبّتت', n, 'آية من السور:', SURAHS.join('، '));
}
main().catch((e) => { console.error('❌', e.message); process.exit(1); });
