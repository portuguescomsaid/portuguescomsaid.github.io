# يتحقق أن كل جملة ينطقها التطبيق فعليًا موجودة في قائمة التوليد (corpus.json) حتى لا يبقى نص دون صوت مسجّل
import subprocess, time, sys, json
from playwright.sync_api import sync_playwright
srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8126', '-d', 'dist'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
corpus = {u['key'] for u in json.load(open('tools/tts/corpus.json'))}
MOCK = open('tests/audio_e2e.py').read().split('MOCK = """')[1].split('"""')[0].replace('30 + u.text.length * 2', '3')
HOOK = "window.__units = []; setInterval(() => { if (window.K && K.audio && !K.audio._onUnit) { K.audio._onUnit = (u) => window.__units.push(u); const P = K.audio.play; K.audio.play = (items, o) => P((items || []).map((x) => x && Object.assign({}, x, { pause: 0 })), o); } }, 5);"
AUTO = open('tests/e2e.py').read().split('AUTO = """')[1].split('"""')[0]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome'); ctx = b.new_context(viewport={'width': 390, 'height': 844})
    ctx.add_init_script(MOCK); ctx.add_init_script(HOOK)
    pg = ctx.new_page(); pg.add_init_script('window.__KONOZ_TEST__=1'); pg.goto('http://localhost:8126/'); pg.wait_for_timeout(300)
    pg.click('text=لنبدأ المغامرة'); pg.wait_for_timeout(300); pg.click('.bubble .speak'); pg.wait_for_timeout(800)
    pg.fill('#nm', 'سمسم'); pg.click('#nx'); pg.wait_for_timeout(200); pg.click('.bubble .speak'); pg.wait_for_timeout(600)
    pg.click('[data-a="6"]'); pg.click('.bubble .speak'); pg.wait_for_timeout(600); pg.click('[data-v="🦁"]'); pg.wait_for_timeout(300)
    pg.click('.bubble .speak'); pg.wait_for_timeout(1500); pg.click('#go')
    for _ in range(30):
        if pg.query_selector('#h'): break
        if pg.query_selector('.feedback.show button'): pg.click('.feedback.show button')
        else: pg.evaluate(AUTO)
        pg.wait_for_timeout(120)
    pg.click('.bubble .speak'); pg.wait_for_timeout(1500); pg.click('#h'); pg.wait_for_timeout(3000)
    def drain(ms=20000):
        pg.wait_for_timeout(150)
        try: pg.wait_for_function("!K.audio.state().speaking", timeout=ms)
        except Exception: pass
    ids = pg.evaluate("K.content.lessons.map(l => l.id)")
    for n, lid in enumerate(ids):
        L = pg.evaluate(f"(() => {{ const L = K.content.byId['{lid}']; return {{ story: !!L.story, n: L.story ? L.story.pages.length : L.cards.length + 1 }}; }})()")
        if L['story']:
            pg.evaluate(f"K.app.go('story', {{id:'{lid}'}})"); drain()
            for i in range(L['n']):
                pg.evaluate(f"K.app.go('story', {{id:'{lid}', st:{{i:{i}, pts:0}}}})"); pg.click('[data-n=play]'); drain()
            pg.evaluate(f"K.app.go('story', {{id:'{lid}', st:{{i:{L['n']}, pts:0, listen:true}}}})"); drain()
        else:
            pg.evaluate(f"K.app.go('lesson', {{id:'{lid}'}})"); drain()
            for i in range(L['n']):
                pg.evaluate(f"K.app.go('lesson', {{id:'{lid}', st:{{phase:'cards', i:{i}, pts:0}}}})")
                if pg.query_selector('[data-n=play]'): pg.click('[data-n=play]'); drain()
        pg.evaluate(f"K.app.go('lesson', {{id:'{lid}', st:{{phase:'quiz', i:0, pts:0}}}})")
        for _ in range(30):
            if not pg.query_selector('.q-card'): break
            if pg.query_selector('.feedback.show'):
                pg.click('[data-act=hear]'); drain(); pg.click('.feedback.show [data-act=next]')
            else:
                pg.click('[data-aq=read]'); drain(); pg.evaluate(AUTO)
            pg.wait_for_timeout(30)
        pg.wait_for_timeout(1800); drain()
        print('lesson', n + 1, lid, flush=True)
    for th in ['capitals', 'flags', 'pattern', 'math']:
        pg.evaluate(f"K.app.go('session',{{kind:'quiz',theme:'{th}',label:'x'}})")
        for _ in range(20):
            if not pg.query_selector('.q-card'): break
            if pg.query_selector('.feedback.show'): pg.click('[data-act=hear]'); drain(); pg.click('.feedback.show [data-act=next]')
            else: pg.click('[data-aq=read]'); drain(); pg.evaluate(AUTO)
            pg.wait_for_timeout(30)
    for scr in ['learn', 'knowledge', 'map']: pg.evaluate(f"K.app.go('{scr}')"); pg.wait_for_timeout(200); [pg.evaluate("document.querySelector('.bubble .speak') && document.querySelector('.bubble .speak').click()"), drain()]
    for sid in pg.evaluate("K.content.sections.map(s=>s.id)"): pg.evaluate(f"K.app.go('section',{{s:'{sid}'}})"); drain()
    for g in ['memory', 'maze']: pg.evaluate(f"K.app.go('game',{{g:'{g}'}})"); drain()
    pg.evaluate("K.app.go('family',{mode:'vs'})"); pg.evaluate("document.querySelector('.bubble .speak').click()"); drain()
    pg.evaluate("K.app.go('settings',{parent:true})"); [pg.click(s) or drain() for s in ['#tt', '#ts']]
    units = pg.evaluate("window.__units"); b.close()
srv.terminate()
seen = {}
for u in units: seen[u['key']] = u
missing = [u for k, u in seen.items() if k not in corpus and 'سمسم' not in u['text']]
print('spoken units:', len(seen), ' covered:', len(seen) - len(missing), ' missing:', len(missing))
for u in missing[:40]: print('  ✗', u['role'], u['text'])
sys.exit(1 if missing else 0)
