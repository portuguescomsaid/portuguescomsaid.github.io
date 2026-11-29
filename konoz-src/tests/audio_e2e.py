# اختبار النظام الصوتي في Chrome مع محرك نطق وهمي يسجّل كل جملة (Safari/WebKit غير متاح في بيئة الاختبار)
import subprocess, time, sys, json
from playwright.sync_api import sync_playwright
srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8125', '-d', 'dist'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
MOCK = """
window.__utt = []; window.__overlap = 0; window.__cancels = 0;
class FakeU { constructor(t) { this.text = t; } }
window.SpeechSynthesisUtterance = FakeU;
const synth = { cur: null, onvoiceschanged: null,
  getVoices() { return [{ name: 'Mock Arabic', lang: 'ar-SA', localService: true }]; },
  speak(u) { if (!String(u.text).trim()) return; if (synth.cur) window.__overlap++;
    const hl = [...document.querySelectorAll('.reading')].map(e => e.textContent.trim().slice(0, 40));
    window.__utt.push({ t: u.text, rate: u.rate, pitch: u.pitch, vol: u.volume, hl });
    synth.cur = u; u._t = setTimeout(() => { if (synth.cur === u) { synth.cur = null; u.onend && u.onend(); } }, 30 + u.text.length * 2); },
  cancel() { window.__cancels++; if (synth.cur) { const u = synth.cur; clearTimeout(u._t); synth.cur = null; u.onerror && u.onerror({ error: 'interrupted' }); } },
  pause() {}, resume() {} };
Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
"""
errs = []
def wait_quiet(pg, ms=9000):
    pg.wait_for_timeout(200)
    pg.wait_for_function("!K.audio.state().speaking", timeout=ms)
def ok(c, m):
    print(('✓ ' if c else '✗ ') + m)
    if not c: errs.append(m)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--autoplay-policy=no-user-gesture-required'])
    ctx = b.new_context(viewport={'width': 390, 'height': 844}); ctx.add_init_script(MOCK)
    pg = ctx.new_page(); pg.add_init_script('window.__KONOZ_TEST__=1'); pg.on('pageerror', lambda e: errs.append('JS ' + str(e)))
    pg.goto('http://localhost:8125/'); pg.wait_for_timeout(400)
    # ملفان: حلا (8، قراءة تلقائية متوقفة) ويوسف (6، قراءة تلقائية مفعلة افتراضيًا)
    pg.evaluate("""() => { const S = K.app.store; const h = S.createProfile('حلا', 8, '🐱'); h.diagDone = true; h.placement = {};
      const y = S.createProfile('يوسف', 6, '🦁'); y.diagDone = true; y.placement = {}; S.save(); }""")
    pg.reload(); pg.wait_for_timeout(500)
    st = pg.evaluate("K.app.store.list().map(p => [p.name, p.settings.autoRead, p.settings.rate])")
    ok(st[0][1] is False and st[1][1] is True, 'القراءة التلقائية حسب العمر لكل طفل ' + json.dumps(st, ensure_ascii=False))
    pg.mouse.click(5, 5)
    # 1) ترتيب القراءة يطابق ترتيب الخيارات على الشاشة، مع تمييز الخيار المقروء
    bad = 0
    for qid in ['deen-02-1', 'deen-03-2', 'ul-02-2', 'deen-01-5', 'deen-03-4', 'al-04-1']:
        pg.evaluate("(id) => { K.app.store.setActive(K.app.store.list()[0].id); window.__utt = []; K.app.go('session', {kind:'quiz', theme:'deen'}); }", qid)
        pg.wait_for_timeout(150)
        pg.evaluate("(id) => { const q = K.content.qById[id]; K.engine.renderQuestion(document.querySelector('.q-card'), q, () => {}); window.__utt = []; }", qid)
        dom = pg.evaluate("""() => { const c = document.querySelector('.q-card');
          if (c.querySelector('.chip')) return [...c.querySelectorAll('.chip')].map(b => b.textContent);
          if (c.querySelector('[data-l]')) return [...c.querySelectorAll('[data-l],[data-r]')].map(b => b.textContent);
          return [...c.querySelectorAll('.opt')].map(b => b.dataset.say || b.textContent); }""")
        pg.click('[data-aq=read]'); wait_quiet(pg)
        u = pg.evaluate("window.__utt")
        texts = [x['t'] for x in u]
        # كل خيار = وحدتان صوتيتان: «الخيار الأول:» ثم نص الخيار (لتعمل مع الملفات المسجّلة)
        rest = texts[1:]; spoken_opts = []
        i = 0
        while i < len(rest):
            if rest[i].endswith(':') and i + 1 < len(rest): spoken_opts.append(rest[i] + ' ' + rest[i + 1]); i += 2
            elif rest[i].startswith('رتّب هذه'): i += 1
            else: spoken_opts.append(rest[i]); i += 1
        u = [x for x in u if not x['t'].endswith(':') and not x['t'].startswith('رتّب هذه')]
        match = len(spoken_opts) == len(dom) and all(d.strip() in s for d, s in zip(dom, spoken_opts))
        ordinal = qid not in ('deen-03-4', 'al-04-1') and all(('الخيار ' + o) in s for o, s in zip(['الأول', 'الثاني', 'الثالث', 'الرابع'], spoken_opts))
        hl = all(x['hl'] and dom[i].strip()[:20] in x['hl'][0] for i, x in enumerate(u[1:len(dom) + 1]))
        if not match or not hl: bad += 1; print('   ', qid, texts, dom)
        if qid == 'deen-02-1': ok(ordinal and texts[0].startswith('كم عدد أركان الإسلام'), 'السؤال أولًا ثم «الخيار الأول/الثاني/الثالث»: ' + ' | '.join(texts))
    ok(bad == 0, 'ترتيب قراءة الخيارات يطابق ترتيبها على الشاشة، ويُضاء الخيار المقروء (6 أنواع أسئلة، منها خلط عشوائي)')
    ok(pg.evaluate("window.__overlap") == 0, 'لا تداخل: لا تبدأ جملة قبل انتهاء السابقة')
    pg.screenshot(path='tests/shots/40-reading.png')
    # 2) التقاط لحظة التمييز
    pg.evaluate("window.__utt=[]; document.querySelector('[data-aq=read]').click()"); pg.wait_for_timeout(200)
    pg.screenshot(path='tests/shots/41-reading-highlight.png')
    # 3) الإيقاف المؤقت والاستكمال (على سؤال اختيار من متعدد)
    pg.evaluate("K.engine.renderQuestion(document.querySelector('.q-card'), K.content.qById['deen-02-1'], () => {})"); pg.wait_for_timeout(100)
    pg.evaluate("window.__utt=[]"); pg.click('[data-aq=read]'); pg.wait_for_timeout(120)
    pg.click('[data-aq=pause]'); n1 = len(pg.evaluate("window.__utt")); pg.wait_for_timeout(700); n2 = len(pg.evaluate("window.__utt"))
    ok(n1 == n2 and pg.evaluate("K.audio.state().paused"), 'الإيقاف المؤقت يوقف القراءة فعلًا')
    pg.click('[data-aq=pause]'); wait_quiet(pg); n3 = len(pg.evaluate("window.__utt"))
    ok(n3 > n2 and not pg.evaluate("K.audio.state().speaking"), 'الاستكمال يكمل من حيث توقف حتى النهاية')
    # 4) الاستماع لخيار واحد
    pg.evaluate("window.__utt=[]"); pg.click('.opt-say >> nth=1'); pg.wait_for_timeout(400)
    one = pg.evaluate("window.__utt.map(x=>x.t)"); second = pg.evaluate("document.querySelectorAll('.opt')[1].dataset.say || document.querySelectorAll('.opt')[1].textContent")
    ok(len(one) == 1 and second.strip() in one[0], 'زر 🔊 بجانب كل خيار يقرأ ذلك الخيار وحده')
    # 5) التوقف عند الانتقال
    pg.evaluate("window.__utt=[]"); pg.click('[data-aq=read]'); pg.wait_for_timeout(80)
    pg.click('[data-act=quit]'); c0 = len(pg.evaluate("window.__utt")); pg.wait_for_timeout(1500); c1 = len(pg.evaluate("window.__utt"))
    ok(c0 == c1 and not pg.evaluate("K.audio.state().speaking") and not pg.evaluate("document.querySelector('.reading')"), 'الصوت يتوقف فورًا عند مغادرة السؤال')
    # 6) لا قراءة تلقائية لحلا، وقراءة تلقائية ليوسف
    pg.evaluate("K.app.store.setActive(K.app.store.list()[0].id); window.__utt=[]; K.app.go('session',{kind:'quiz',theme:'deen'})"); pg.wait_for_timeout(1500)
    h_auto = [x['t'] for x in pg.evaluate("window.__utt")]
    pg.evaluate("K.app.store.setActive(K.app.store.list()[1].id); window.__utt=[]; K.app.go('session',{kind:'quiz',theme:'deen'})"); pg.wait_for_timeout(2500)
    y_auto = [x['t'] for x in pg.evaluate("window.__utt")]
    ok(len(h_auto) == 0 and len(y_auto) >= 3, f'إعدادات كل طفل محترمة: حلا {len(h_auto)} جملة تلقائية، يوسف {len(y_auto)}')
    rates = set(round(x['rate'], 2) for x in pg.evaluate("window.__utt") if x['pitch'] < 1.2)
    ok(rates == {0.85}, 'سرعة القراءة الخاصة بيوسف مطبقة ' + str(rates))
    # 7) بعد الإجابة: سراج يقول نفس العبارة المكتوبة، بلا تكرار غير مطلوب
    pg.evaluate("K.app.go('session',{kind:'review', ids:['deen-02-1','deen-02-2']})"); wait_quiet(pg)
    pg.evaluate("window.__utt=[]"); pg.evaluate("document.querySelector('.q-card .opt').click()"); pg.wait_for_timeout(900); wait_quiet(pg)
    fb = pg.evaluate("document.querySelector('.fb-phrase').textContent"); said = [x['t'] for x in pg.evaluate("window.__utt")]
    ok(said and ' '.join(said).startswith(fb.strip()) or fb.startswith(said[0]), 'سراج ينطق العبارة الظاهرة نفسها: ' + fb)
    ok(len(said) == len(set(said)), 'لا يتكرر الصوت دون طلب')
    pg.wait_for_timeout(1500); ok(len(pg.evaluate("window.__utt")) == len(said), 'لا يُعاد التشغيل تلقائيًا بعد الانتهاء')
    # 8) إطفاء صوت الراوي لطفل
    pg.evaluate("K.app.settings().tts=false; window.__utt=[]; K.app.go('session',{kind:'quiz',theme:'deen'})"); pg.wait_for_timeout(1200)
    ok(len(pg.evaluate("window.__utt")) == 0, 'إطفاء صوت الراوي يوقف كل القراءة التلقائية')
    pg.evaluate("K.app.settings().tts=true")
    # 9) سرد الدرس مع تمييز الجمل + العرض المسموع ينتقل تلقائيًا
    pg.evaluate("window.__utt=[]; K.app.go('lesson',{id:'ul-06',st:{phase:'cards',i:0,show:true,wasShow:true,pts:0}})"); pg.wait_for_timeout(300)
    pg.screenshot(path='tests/shots/42-lesson-sync.png')
    pg.wait_for_timeout(3500); idx = pg.evaluate("K.app && document.querySelectorAll('.dots i.on').length")
    ok(idx >= 2, f'العرض المسموع يقرأ البطاقة ثم ينتقل تلقائيًا (وصل إلى البطاقة {idx})')
    ok(pg.evaluate("window.__overlap") == 0, 'لا تداخل في سرد الدرس')
    # 10) القرآن لا يُقرأ بالنطق الآلي
    pg.evaluate("window.__utt=[]; K.app.go('lesson',{id:'deen-06',st:{phase:'cards',i:0,show:true,pts:0}})"); pg.wait_for_timeout(1500)
    q_said = [x['t'] for x in pg.evaluate("window.__utt")]
    ok(not any('الصمد' in t or 'أحد' in t for t in q_said), 'النص القرآني لا يُقرأ بالنطق الآلي')
    pg.screenshot(path='tests/shots/43-quran.png')
    # 11) المؤثرات: الملفات تُحمَّل وتُفك
    pg.evaluate("K.audio.unlock(); K.audio.preloadSfx()"); pg.wait_for_timeout(2500)
    ok(pg.evaluate("K.audio._sfxLoaded()") == 16, 'المؤثرات الصوتية الـ16 محمّلة وصالحة للتشغيل: ' + str(pg.evaluate("K.audio._sfxLoaded()")))
    # 12) دون إنترنت: المؤثرات من الذاكرة
    pg.reload(); pg.wait_for_timeout(1500); ctx.set_offline(True)
    off = pg.evaluate("Promise.all(['correct','win','badge','levelup'].map(n => fetch('audio/sfx/'+n+'.mp3').then(r => r.ok).catch(()=>false)))")
    ok(all(off), 'المؤثرات الصوتية تعمل دون إنترنت بعد التحميل الأول')
    pg.reload(); pg.wait_for_timeout(800); ok(pg.is_visible('text=مغامرة اليوم'), 'التطبيق يفتح دون إنترنت'); ctx.set_offline(False)
    # 13) شاشة الإعدادات والعينات والمعرفة
    pg.evaluate("K.app.go('settings',{parent:true})"); pg.wait_for_timeout(200); pg.screenshot(path='tests/shots/44-settings-audio.png', full_page=True)
    pg.evaluate("K.app.go('voices')"); pg.wait_for_timeout(200); pg.screenshot(path='tests/shots/45-voices.png', full_page=True)
    pg.evaluate("K.app.go('knowledge')"); pg.wait_for_timeout(200); pg.screenshot(path='tests/shots/46-knowledge.png', full_page=True)
    pg.evaluate("K.app.home('home')"); pg.wait_for_timeout(300); pg.screenshot(path='tests/shots/47-home.png', full_page=True)
    # 14) الملفات المسجّلة تُستخدم بدل صوت الجهاز، بنفس الترتيب
    pg.evaluate("K.app.store.setActive(K.app.store.list()[0].id); K.app.home('home')"); pg.wait_for_timeout(900); wait_quiet(pg)
    pg.evaluate("""() => { K.audio.stop(); window.__clips = []; const A = window.Audio; window.Audio = function (src) { const a = new A(src); window.__clips.push(String(src).split('/').slice(-2).join('/')); return a; };
      K.engine.renderQuestion(document.querySelector('#view'), K.content.qById['deen-02-1'], () => {});
      const its = []; K.engine.readItems(document.querySelector('#view'), K.content.qById['deen-02-1']).forEach(it => K.audio.sentences(it.text).forEach(u => its.push(u)));
      K.audio.manifest = {}; its.forEach((u, i) => { K.audio.manifest[K.audio.key('narrator', u)] = 'sfx/' + ['tap','select','match','points','star','correct','wrong'][i % 7] + '.mp3'; });
      window.__utt = []; window.__expect = its; }""")
    pg.click('[data-aq=read]'); wait_quiet(pg, 20000)
    clips = pg.evaluate("window.__clips"); tts = pg.evaluate("window.__utt.length"); n = pg.evaluate("window.__expect.length")
    ok(len(clips) == n and tts == 0, f'عند توفر الملفات المسجّلة: {len(clips)} مقطعًا مسجّلًا بالترتيب، و{tts} جملة من صوت الجهاز')
    b.close()
srv.terminate()
print('\nأخطاء:', len(errs)); [print(' -', e) for e in errs]; sys.exit(1 if errs else 0)
