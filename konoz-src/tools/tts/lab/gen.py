"""التوليد الشامل: python gen.py <narrator_vid> <siraj_vid> <shard> <shards> <corpus.json> <manifest.json> <out_dir>
يولّد فقط المقاطع غير الموجودة في manifest، ويوزّعها على شرائح متوازية."""
import json, os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from engines import VOICES, synth_for, numbers_to_words, to_mp3
nar, sir, shard, shards, corpus_f, man_f, out = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), sys.argv[5], sys.argv[6], sys.argv[7]
units = json.load(open(corpus_f, encoding='utf-8'))
have = (json.load(open(man_f, encoding='utf-8')).get('files', {}) if os.path.exists(man_f) else {})
todo = [u for u in units if u['key'] not in have]
todo.sort(key=lambda u: u['key']); mine = todo[shard::shards]
print(f'shard {shard}/{shards}: {len(mine)} of {len(todo)} new units', flush=True)
done = {}; t0 = time.time()
for i, u in enumerate(mine):
    vid = sir if u['role'] == 'siraj' else nar
    rel = f"narration/{u['pack']}/{u['key']}.mp3"; dst = os.path.join(out, rel); os.makedirs(os.path.dirname(dst), exist_ok=True)
    text = numbers_to_words(u['text'])
    if len(text.strip()) < 4: text = text.strip() + '.'  # الكلمات القصيرة جدًا تُستقر أفضل مع علامة نهاية
    for attempt in range(2):
        try:
            synth_for(vid)(text, dst + '.wav'); to_mp3(dst + '.wav', dst, VOICES[vid]['pitch']); os.remove(dst + '.wav'); done[u['key']] = rel; break
        except Exception as e: print('✗', u['key'], repr(e)[:200], flush=True)
    if i % 25 == 0: print(f'{i}/{len(mine)} {time.time() - t0:.0f}s', flush=True)
json.dump(done, open(os.path.join(out, f'part-{shard}.json'), 'w', encoding='utf-8'))
print('shard done', len(done), flush=True)
