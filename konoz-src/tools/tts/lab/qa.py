"""فحص جودة عيّنة من المقاطع المولّدة بـ Whisper: python qa.py <narration_root> <corpus.json> <n>"""
import json, os, random, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from eval import norm, cer
from faster_whisper import WhisperModel
root, corpus, n = sys.argv[1], json.load(open(sys.argv[2], encoding='utf-8')), int(sys.argv[3])
man = json.load(open(os.path.join(root, 'manifest.json'), encoding='utf-8'))['files']
units = [u for u in corpus if u['key'] in man and len(u['text']) > 12]; random.seed(1); pick = random.sample(units, min(n, len(units)))
m = WhisperModel('large-v3', device='cpu', compute_type='int8'); res = []
for u in pick:
    segs, _ = m.transcribe(os.path.join(root, '..', man[u['key']]), language='ar', beam_size=5)
    hyp = ' '.join(s.text for s in segs); c = cer(norm(u['text']), norm(hyp)); res.append({'text': u['text'], 'heard': hyp.strip(), 'cer': round(c, 3)})
    print(round(c, 3), '|', u['text'][:60], '|', hyp.strip()[:60], flush=True)
acc = round(100 * (1 - sum(r['cer'] for r in res) / max(1, len(res))))
json.dump({'accuracy': acc, 'checked': len(res), 'samples': res}, open(os.path.join(root, 'qa.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('ACCURACY', acc, '%')
