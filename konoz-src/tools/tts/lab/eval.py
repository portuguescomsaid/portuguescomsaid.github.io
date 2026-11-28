"""تقييم آلي لدقة النطق: يحوّل كل عينة إلى نص بـ Whisper large-v3 ويقارنه بالنص الأصلي (نسبة الأخطاء في الحروف CER)."""
import glob, json, os, re, sys
from faster_whisper import WhisperModel
from num2words import num2words
root = sys.argv[1] if __name__ == '__main__' else None
scripts = {s['id']: s['text'] for s in json.load(open(os.path.join(os.path.dirname(__file__), 'scripts.json'), encoding='utf-8'))}
def norm(t):
    t = re.sub(r'\d+', lambda m: num2words(int(m.group()), lang='ar'), t)
    t = re.sub(r'[ً-ْٰـ]', '', t)              # التشكيل والتطويل
    t = re.sub(r'[إأآا]', 'ا', t).replace('ى', 'ي').replace('ة', 'ه').replace('ؤ', 'و').replace('ئ', 'ي')
    t = re.sub(r'[^ء-ي ]', ' ', t)
    return re.sub(r'\s+', ' ', t).strip()
def cer(ref, hyp):
    r, h = ref.replace(' ', ''), hyp.replace(' ', '')
    d = list(range(len(h) + 1))
    for i in range(1, len(r) + 1):
        prev, d[0] = d[0], i
        for j in range(1, len(h) + 1):
            cur = d[j]; d[j] = min(d[j] + 1, d[j - 1] + 1, prev + (r[i - 1] != h[j - 1])); prev = cur
    return d[len(h)] / max(1, len(r))
def main():
    m = WhisperModel('large-v3', device='cpu', compute_type='int8')
    for f in glob.glob(os.path.join(root, '*', 'manifest.json')):
        man = json.load(open(f, encoding='utf-8'))
        for v in man['voices']:
            scores = []
            for c in v['clips']:
                path = os.path.join(root, c['src'].split('samples/', 1)[1])
                segs, _ = m.transcribe(path, language='ar', beam_size=5, vad_filter=False)
                hyp = ' '.join(s.text for s in segs)
                c['heard'] = hyp.strip(); c['cer'] = round(cer(norm(scripts[c['id']]), norm(hyp)), 3); scores.append(c['cer'])
                print(v['id'], c['id'], c['cer'], '|', hyp.strip()[:120], flush=True)
            v['accuracy'] = round(100 * (1 - sum(scores) / len(scores))) if scores else None
        json.dump(man, open(f, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)

if __name__ == '__main__':
    main()
