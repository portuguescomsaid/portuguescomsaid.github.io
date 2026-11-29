"""تحقق شامل من كل مقطع مولَّد + إصلاح تلقائي:
python verify.py <narrator_vid> <siraj_vid> <shard> <shards> <corpus.json> <candidates.json> <audio_root> <out_dir>
لكل جملة: Whisper يستمع إلى المقطع ويقارنه بالنص. إن كان في آخره كلام زائد (هلوسة) يُقصّ عند نهاية آخر كلمة صحيحة؛
وإن كان خاطئًا يُعاد توليده حتى 4 مرات ببذور مختلفة ويُختار الأفضل؛ وما لا ينجح يُحذف (فيُقرأ بصوت الجهاز بدل صوت خاطئ)."""
import json, os, random, subprocess, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from eval import norm, cer
from engines import VOICES, synth_for, numbers_to_words, to_mp3
from faster_whisper import WhisperModel
nar, sir, shard, shards, corpus_f, cand_f, root, out = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), sys.argv[5], sys.argv[6], sys.argv[7], sys.argv[8]
units = sorted(json.load(open(corpus_f, encoding='utf-8')), key=lambda u: u['key'])
ONLY = os.environ.get('KONOZ_ONLY')
if ONLY: only = set(json.load(open(ONLY))); units = [u for u in units if u['key'] in only]
units = units[shard::shards]
TRIES = int(os.environ.get('KONOZ_TRIES', '4'))
cand = json.load(open(cand_f, encoding='utf-8')).get('files', {}) if os.path.exists(cand_f) else {}
W = WhisperModel('large-v3', device='cpu', compute_type='int8')
def dur(p):
    try: return float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', p]).decode().strip())
    except Exception: return 0.0
def score(ref_n, path):
    segs, _ = W.transcribe(path, language='ar', beam_size=5, word_timestamps=True, condition_on_previous_text=False, vad_filter=False)
    words = [w for s in segs for w in (s.words or [])]
    full = ''.join(w.word for w in words).strip()
    best = (cer(ref_n, norm(full)), None, full)
    acc = ''
    for w in words[:-1]:  # أفضل بداية للمقطع = قصّ الذيل الزائد
        acc += w.word; c = cer(ref_n, norm(acc))
        if c + 0.05 < best[0]: best = (c, w.end, acc.strip())
    return best
def ok(c, ref_n, d):
    n = len(ref_n.replace(' ', ''))
    if d > 3.5 + 0.25 * n: return False  # أطول بكثير من المتوقع: غالبًا كلام زائد غير مفهوم
    return c <= 0.15 or (n <= 8 and c <= 0.34)
def trim(src, end, dst):
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', src, '-t', f'{end + 0.3:.2f}', '-af', f'afade=t=out:st={max(0, end + 0.18):.2f}:d=0.12', '-ac', '1', '-b:a', '48k', dst], check=True)
def evaluate(ref_n, path, tmp):
    c, cut, heard = score(ref_n, path)
    if cut is not None: trim(path, cut, tmp); path = tmp
    return c, heard, path
res = {}; t0 = time.time(); stats = {'kept': 0, 'trimmed': 0, 'regen': 0, 'dropped': 0}
os.makedirs('/tmp/vf', exist_ok=True)
for i, u in enumerate(units):
    key, ref_n = u['key'], norm(u['text']); rel = cand.get(key) or f"narration/{u['pack']}/{key}.mp3"
    dst = os.path.join(out, rel); os.makedirs(os.path.dirname(dst), exist_ok=True)
    best = None
    src = os.path.join(root, cand[key]) if key in cand else None
    if src and os.path.exists(src):
        c, heard, p = evaluate(ref_n, src, f'/tmp/vf/{key}.t0.mp3'); best = (c, heard, p, 'orig' if p == src else 'trim')
    if not best or not ok(best[0], ref_n, dur(best[2])):
        vid = sir if u['role'] == 'siraj' else nar
        text = numbers_to_words(u['text']); text = text.strip() + ('.' if len(text.strip()) < 4 else '')
        plan = [(vid, 11), (vid, 23), (vid, 37), (nar, 51)] if TRIES <= 4 else [([vid, 'chatterbox/calm', nar][j % 3], 11 + 13 * j) for j in range(TRIES)]
        for a, (v, seed) in enumerate(plan):
            try:
                import torch; torch.manual_seed(seed); random.seed(seed)
                try:
                    import numpy as np; np.random.seed(seed)
                except Exception: pass
                w, m = f'/tmp/vf/{key}.{a}.wav', f'/tmp/vf/{key}.{a}.mp3'
                synth_for(v)(text if a % 2 == 0 else text.rstrip('.!؟?:') + '.', w); to_mp3(w, m, VOICES[v]['pitch'])
                c, heard, p = evaluate(ref_n, m, f'/tmp/vf/{key}.{a}.t.mp3')
                if not best or c < best[0] or (best[3] in ('orig', 'trim') and not ok(best[0], ref_n, dur(best[2])) and ok(c, ref_n, dur(p))): best = (c, heard, p, 'regen')
                if ok(c, ref_n, dur(p)): break
            except Exception as e: print('✗', key, repr(e)[:160], flush=True)
    good = best and ok(best[0], ref_n, dur(best[2]))
    if good:
        if best[2] != dst: subprocess.run(['cp', best[2], dst], check=True)
        stats['kept' if best[3] == 'orig' else ('trimmed' if best[3] == 'trim' else 'regen')] += 1
        res[key] = {'rel': rel, 'cer': round(best[0], 3), 'how': best[3]}
    else:
        stats['dropped'] += 1; res[key] = {'rel': None, 'cer': round(best[0], 3) if best else None, 'text': u['text'], 'heard': best[1] if best else ''}
        print('⛔', key, u['text'][:50], '| heard:', (best[1] if best else '')[:60], flush=True)
    if i % 20 == 0: print(f'{i}/{len(units)} {time.time() - t0:.0f}s {stats}', flush=True)
json.dump(res, open(os.path.join(out, f'verify-{shard}.json'), 'w', encoding='utf-8'), ensure_ascii=False)
print('shard done', stats, flush=True)
