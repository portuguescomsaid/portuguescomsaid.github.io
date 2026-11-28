"""مختبر الأصوات: يولّد العينات الست لكل صوت من أصوات المحرك المطلوب. python run.py <engine> <out_dir>"""
import json, os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from engines import VOICES, synth_for, numbers_to_words, to_mp3
ENGINE, OUT = sys.argv[1], sys.argv[2]
SCRIPTS = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'scripts.json'), encoding='utf-8'))
out = []
for vid, cfg in VOICES.items():
    if not vid.startswith(ENGINE + '/'): continue
    name = vid.split('/')[1]; d = os.path.join(OUT, name); os.makedirs(d, exist_ok=True)
    syn = synth_for(vid); clips = []; t0 = time.time()
    for s in SCRIPTS:
        if cfg.get('siraj') and not s.get('siraj'): continue
        wav, mp3 = os.path.join(d, s['id'] + '.wav'), os.path.join(d, s['id'] + '.mp3')
        try:
            syn(numbers_to_words(s['text']), wav); to_mp3(wav, mp3, cfg['pitch'], '64k'); os.remove(wav)
            clips.append({'id': s['id'], 'label': s['label'], 'src': f'samples/{ENGINE}/{name}/{s["id"]}.mp3'}); print('✓', vid, s['id'], flush=True)
        except Exception as e: print('✗', vid, s['id'], repr(e)[:300], flush=True)
    out.append({'id': vid, 'engine': ENGINE, 'title': cfg['title'], 'desc': cfg['desc'], 'license': cfg['license'], 'siraj': bool(cfg.get('siraj')), 'seconds': round(time.time() - t0), 'clips': clips})
json.dump({'voices': out}, open(os.path.join(OUT, 'manifest.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('done', ENGINE, sum(len(v['clips']) for v in out), 'clips')
