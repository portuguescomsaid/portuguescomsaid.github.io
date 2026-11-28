"""مختبر أصوات كنوز: يولّد العينات الست لكل نموذج مفتوح المصدر مسموح الترخيص، على CPU (GitHub Actions).
الاستخدام: python run.py <piper|silma|chatterbox> <out_dir>"""
import json, os, re, subprocess, sys, time, urllib.request
ENGINE, OUT = sys.argv[1], sys.argv[2]
HERE = os.path.dirname(os.path.abspath(__file__))
SCRIPTS = json.load(open(os.path.join(HERE, 'scripts.json'), encoding='utf-8'))
os.makedirs(OUT, exist_ok=True)

def numbers_to_words(t):
    """الأرقام تُكتب كلمات قبل التوليد، لأن النماذج قد تقرأ الأرقام خطأً"""
    from num2words import num2words
    return re.sub(r'\d+', lambda m: num2words(int(m.group()), lang='ar'), t)

def to_mp3(wav, mp3, pitch=1.0):
    af = 'loudnorm=I=-17:TP=-1.5:LRA=11'
    if pitch != 1.0:  # رفع النبرة لصوت سراج مع الحفاظ على السرعة
        af = f'asetrate=24000*{pitch},aresample=24000,atempo={1/pitch:.4f},' + af
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, '-af', af, '-ar', '24000', '-ac', '1', '-b:a', '64k', mp3], check=True)

VOICES = []  # [{id, title, desc, license, clips}]
def produce(vid, title, desc, lic, synth, pitch=1.0, only=None):
    d = os.path.join(OUT, vid); os.makedirs(d, exist_ok=True); clips = []; t0 = time.time()
    for s in SCRIPTS:
        if only == 'siraj' and not s.get('siraj'): continue
        wav = os.path.join(d, s['id'] + '.wav'); mp3 = os.path.join(d, s['id'] + '.mp3')
        try:
            synth(numbers_to_words(s['text']), wav, s)
            to_mp3(wav, mp3, pitch); os.remove(wav)
            clips.append({'id': s['id'], 'label': s['label'], 'src': f'samples/{ENGINE}/{vid}/{s["id"]}.mp3'})
            print('✓', vid, s['id'], flush=True)
        except Exception as e:
            print('✗', vid, s['id'], repr(e)[:300], flush=True)
    VOICES.append({'id': f'{ENGINE}/{vid}', 'engine': ENGINE, 'title': title, 'desc': desc, 'license': lic, 'seconds': round(time.time() - t0), 'clips': clips})

if ENGINE == 'piper':
    base = 'https://huggingface.co/rhasspy/piper-voices/resolve/main/ar/ar_JO/kareem/medium/'
    for f in ['ar_JO-kareem-medium.onnx', 'ar_JO-kareem-medium.onnx.json']: urllib.request.urlretrieve(base + f, f)
    def syn(text, wav, s):
        subprocess.run(['piper', '-m', 'ar_JO-kareem-medium.onnx', '-f', wav], input=text.encode('utf-8'), check=True)
    produce('kareem', 'Piper — كريم', 'نموذج صغير وسريع جدًا، صوت رجالي أردني فصيح', 'صوت MIT', syn)
    produce('kareem-siraj', 'Piper — كريم بنبرة مرفوعة (لسراج)', 'نفس الصوت مع رفع النبرة', 'صوت MIT', syn, pitch=1.18, only='siraj')

elif ENGINE == 'silma':
    import silma_tts
    from silma_tts.api import SilmaTTS
    ref = os.path.join(os.path.dirname(silma_tts.__file__), 'infer', 'ref_audio_samples', 'ar.ref.24k.wav')
    ref_text = 'ويدقق النظر في القرآن الكريم وسائر الكتب السماوية ويتبع مسالك الرسل العظام عليهم الصلاة والسلام.'
    m = SilmaTTS()
    def mk(speed):
        def syn(text, wav, s): m.infer(ref_file=ref, ref_text=ref_text, gen_text=text, file_wave=wav, seed=7, speed=speed)
        return syn
    produce('ref', 'SILMA TTS — الصوت المرجعي', 'نموذج عربي فصيح يدعم التشكيل، صوت رجالي هادئ', 'أوزان Apache-2.0 وكود MIT', mk(0.95))
    produce('ref-siraj', 'SILMA TTS — بنبرة مرفوعة وأسرع قليلًا (لسراج)', 'نفس الصوت مع رفع النبرة', 'أوزان Apache-2.0 وكود MIT', mk(1.05), pitch=1.2, only='siraj')

elif ENGINE == 'chatterbox':
    import torch, torchaudio as ta
    _load = torch.load
    torch.load = lambda *a, **k: _load(*a, **{**k, 'map_location': 'cpu'})
    from chatterbox.mtl_tts import ChatterboxMultilingualTTS
    m = ChatterboxMultilingualTTS.from_pretrained(device='cpu')
    def mk(exag, cfg):
        def syn(text, wav, s):
            w = m.generate(text, language_id='ar', exaggeration=exag, cfg_weight=cfg)
            ta.save(wav, w, m.sr)
        return syn
    produce('default', 'Chatterbox — الصوت الافتراضي', 'نموذج متعدد اللغات معبّر، صوت نسائي', 'MIT (مع علامة مائية صوتية غير مسموعة)', mk(0.5, 0.5))
    produce('lively', 'Chatterbox — أسلوب حيوي (لسراج)', 'نفس الصوت بتعبير أكثر حماسًا', 'MIT (مع علامة مائية صوتية غير مسموعة)', mk(0.85, 0.3), only='siraj')

json.dump({'voices': VOICES}, open(os.path.join(OUT, 'manifest.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('done', ENGINE, sum(len(v['clips']) for v in VOICES), 'clips')
