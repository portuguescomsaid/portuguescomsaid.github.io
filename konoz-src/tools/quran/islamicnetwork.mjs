// تنزيل تلاوة بشرية آية بآية من شبكة Islamic Network (alquran.cloud) — مجانية بلا مفتاح ولا حساب.
// شروطها: «يجوز بث التلاوات وتضمينها وتنزيلها للاستخدام الشخصي والتعليمي»، وتطلب تخزين الملفات لدى التطبيق (cache) بدل تكرار طلبها.
// حقوق التلاوة تبقى للقارئ؛ كنوز تطبيق تعليمي مجاني بلا إعلانات ولا بيع. لا يوجد أي نطق آلي للقرآن.
// الاستخدام: node tools/quran/islamicnetwork.mjs   (اختياري: KONOZ_SURAHS=1,108  KONOZ_EDITION=ar.hudhaify)
import fs from 'node:fs'; import path from 'node:path'; import { execSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(ROOT, 'src/audio/quran');
const SURAHS = (process.env.KONOZ_SURAHS || '1,108,112,113,114').split(',').map((x) => +x);
const EDITIONS = (process.env.KONOZ_EDITION || 'ar.hudhaify,ar.husary,ar.minshawi').split(',');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function json(u) { for (let i = 0; i < 5; i++) { try { const r = await fetch(u, { signal: AbortSignal.timeout(60000) }); if (r.ok) return r.json(); } catch (e) {} await sleep(3000 * (i + 1)); } return null; }
function get(url, file) { try { execSync(`curl -sS -L --fail --retry 4 --retry-delay 3 -m 120 -o "${file}" "${url}"`, { stdio: 'pipe' }); return fs.statSync(file).size > 2000; } catch (e) { return false; } }
async function main() {
  const tmp = '/tmp/inet-quran'; fs.rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp, { recursive: true });
  for (const ed of EDITIONS) {
    const info = await json('https://api.alquran.cloud/v1/edition?format=audio&language=ar');
    const meta = info && info.data && info.data.find((e) => e.identifier === ed);
    console.log('الإصدار', ed, '→', meta ? meta.name + ' / ' + meta.englishName : 'غير معروف');
    const dir = path.join(OUT, 'kfgqpc'); const files = {}; let fail = false;
    for (const s of SURAHS) {
      const d = await json(`https://api.alquran.cloud/v1/surah/${s}/${ed}`);
      if (!d || !d.data || !d.data.ayahs) { console.log('  ⚠️ تعذّر جلب السورة', s); fail = true; break; }
      for (const a of d.data.ayahs) {
        const k = String(s).padStart(3, '0') + String(a.numberInSurah).padStart(3, '0'); const raw = path.join(tmp, k + '.src.mp3');
        const urls = [a.audio].concat(a.audioSecondary || []).filter(Boolean);
        if (!urls.some((u) => get(u, raw))) { console.log('  ⚠️ تعذّر تنزيل', k, urls[0]); fail = true; break; }
        files[k] = raw;
      }
      if (fail) break;
      console.log('  ✓ سورة', s, d.data.name, '—', d.data.ayahs.length, 'آيات');
    }
    if (fail) continue;
    fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
    const man = { reciter: 'kfgqpc', edition: ed, name: (meta ? meta.name : ed) + ' — رواية حفص عن عاصم', source: 'تلاوة بشرية مسجّلة عبر Islamic Network (alquran.cloud) — مسموح تنزيلها للاستخدام الشخصي والتعليمي، وحقوقها للقارئ', files: {} };
    for (const [k, raw] of Object.entries(files)) { execSync(`ffmpeg -y -loglevel error -i "${raw}" -ac 1 -b:a 64k "${path.join(dir, k + '.mp3')}"`); man.files[k] = 'quran/kfgqpc/' + k + '.mp3'; }
    fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify(man, null, 1));
    console.log(`✅ ثُبّتت ${Object.keys(man.files).length} آية بصوت ${man.name}`);
    return;
  }
  throw new Error('تعذّر تنزيل التلاوات من كل الإصدارات المجرّبة.');
}
main().catch((e) => { console.error('❌', e.message); process.exit(1); });
