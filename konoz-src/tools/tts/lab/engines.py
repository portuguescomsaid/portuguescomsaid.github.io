"""محركات الصوت المفتوحة المصدر المعتمدة في كنوز. كل صوت له معرّف ثابت (engine/voice) يُستخدم في المختبر والتوليد الشامل."""
import os, re, subprocess, urllib.request
VOICES = {
  'piper/kareem':        dict(title='Piper — كريم', desc='نموذج صغير وسريع جدًا، صوت رجالي فصيح', license='صوت MIT', pitch=1.0),
  'piper/kareem-siraj':  dict(title='Piper — كريم بنبرة مرفوعة (لسراج)', desc='نفس الصوت مع رفع النبرة', license='صوت MIT', pitch=1.18, siraj=True),
  'silma/ref':           dict(title='SILMA TTS — الصوت المرجعي', desc='نموذج عربي فصيح يدعم التشكيل، صوت رجالي هادئ', license='أوزان Apache-2.0 وكود MIT', pitch=1.0, speed=0.95),
  'silma/ref-siraj':     dict(title='SILMA TTS — بنبرة مرفوعة وأسرع قليلًا (لسراج)', desc='نفس الصوت مع رفع النبرة', license='أوزان Apache-2.0 وكود MIT', pitch=1.2, speed=1.05, siraj=True),
  'chatterbox/default':  dict(title='Chatterbox — الصوت الافتراضي', desc='نموذج متعدد اللغات معبّر، صوت نسائي', license='MIT (مع علامة مائية صوتية غير مسموعة)', pitch=1.0, exag=0.5, cfg=0.5),
  'chatterbox/calm':     dict(title='Chatterbox — هادئ (للإصلاح)', desc='نفس الصوت بتعبير أهدأ لإصلاح الكلمات القصيرة', license='MIT (مع علامة مائية صوتية غير مسموعة)', pitch=1.0, exag=0.35, cfg=0.6),
  'chatterbox/lively':   dict(title='Chatterbox — أسلوب حيوي (لسراج)', desc='نفس الصوت بتعبير أكثر حماسًا', license='MIT (مع علامة مائية صوتية غير مسموعة)', pitch=1.0, exag=0.85, cfg=0.3, siraj=True),
}
def numbers_to_words(t):
    from num2words import num2words
    return re.sub(r'\d+', lambda m: num2words(int(m.group()), lang='ar'), t)
def to_mp3(wav, mp3, pitch=1.0, bitrate='48k'):
    af = 'silenceremove=start_periods=1:start_threshold=-50dB,areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse,loudnorm=I=-17:TP=-1.5:LRA=11'
    if pitch != 1.0: af = f'asetrate=24000*{pitch},aresample=24000,atempo={1/pitch:.4f},' + af
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, '-af', af, '-ar', '24000', '-ac', '1', '-b:a', bitrate, mp3], check=True)
_cache = {}
def synth_for(vid):
    """يعيد دالة synth(text, wav) للصوت المطلوب (يحمّل النموذج مرة واحدة)"""
    eng = vid.split('/')[0]; cfg = VOICES[vid]
    if eng == 'piper':
        if 'piper' not in _cache:
            base = 'https://huggingface.co/rhasspy/piper-voices/resolve/main/ar/ar_JO/kareem/medium/'
            for f in ['ar_JO-kareem-medium.onnx', 'ar_JO-kareem-medium.onnx.json']:
                if not os.path.exists(f): urllib.request.urlretrieve(base + f, f)
            _cache['piper'] = True
        return lambda text, wav: subprocess.run(['piper', '-m', 'ar_JO-kareem-medium.onnx', '-f', wav], input=text.encode('utf-8'), check=True, capture_output=True)
    if eng == 'silma':
        if 'silma' not in _cache:
            import silma_tts
            from silma_tts.api import SilmaTTS
            pkg = list(getattr(silma_tts, '__path__', []))[0] if getattr(silma_tts, '__path__', None) else os.path.dirname(silma_tts.__file__)
            ref = os.path.join(pkg, 'infer', 'ref_audio_samples', 'ar.ref.24k.wav')
            if not os.path.exists(ref):  # الصوت المرجعي المرفق مع مستودع SILMA (MIT)
                ref = 'silma-ar.ref.24k.wav'
                urllib.request.urlretrieve('https://raw.githubusercontent.com/SILMA-AI/silma-tts/main/src/silma_tts/infer/ref_audio_samples/ar.ref.24k.wav', ref)
            _cache['silma'] = (SilmaTTS(), ref, 'ويدقق النظر في القرآن الكريم وسائر الكتب السماوية ويتبع مسالك الرسل العظام عليهم الصلاة والسلام.')
        m, ref, rt = _cache['silma']
        return lambda text, wav: m.infer(ref_file=ref, ref_text=rt, gen_text=text, file_wave=wav, seed=7, speed=cfg.get('speed', 1))
    if eng == 'chatterbox':
        if 'chatterbox' not in _cache:
            import torch
            _load = torch.load; torch.load = lambda *a, **k: _load(*a, **{**k, 'map_location': 'cpu'})
            from chatterbox.mtl_tts import ChatterboxMultilingualTTS
            _cache['chatterbox'] = ChatterboxMultilingualTTS.from_pretrained(device='cpu')
        m = _cache['chatterbox']
        def syn(text, wav):
            import torchaudio as ta
            ta.save(wav, m.generate(text, language_id='ar', exaggeration=cfg['exag'], cfg_weight=cfg['cfg']), m.sr)
        return syn
    raise ValueError(vid)
