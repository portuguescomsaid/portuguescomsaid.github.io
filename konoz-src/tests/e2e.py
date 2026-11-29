# اختبار شامل في متصفح حقيقي (Chrome بلا واجهة): المسار الكامل من إنشاء الملف حتى المراجعة والعمل دون إنترنت
import subprocess, time, json, os, sys
from playwright.sync_api import sync_playwright
os.makedirs('tests/shots', exist_ok=True)
srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8123', '-d', 'dist'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
errors = []
AUTO = """() => {
  const q = document.querySelector('.q-card'); if (!q) return 'noq';
  const fb = document.querySelector('.feedback.show [data-act=next]'); if (fb) { fb.click(); return 'next'; }
  const L = [...q.querySelectorAll('[data-l]')];
  if (L.length) { for (const l of L) { if (l.classList.contains('right')) continue; for (const r of q.querySelectorAll('[data-r]')) { l.click(); r.click(); if (l.classList.contains('right')) break; } } return 'match'; }
  const chips = [...q.querySelectorAll('.chip')];
  if (chips.length) { chips.forEach(c => !c.disabled && c.click()); return 'order'; }
  const o = q.querySelector('.opt:not(:disabled)'); if (o) { o.click(); return 'opt'; }
  return 'none'; }"""
def answer_all(pg, maxn=40):
    for _ in range(maxn):
        if not pg.query_selector('.q-card'): return
        pg.evaluate(AUTO); pg.wait_for_timeout(60)
def ok(cond, msg):
    print(('✓ ' if cond else '✗ ') + msg)
    if not cond: errors.append(msg)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, locale='ar')
    pg = ctx.new_page(); pg.add_init_script('window.__KONOZ_TEST__=1')
    pg.on('pageerror', lambda e: errors.append('JS: ' + str(e)))
    pg.on('console', lambda m: m.type == 'error' and errors.append('console: ' + m.text))
    pg.goto('http://localhost:8123/'); pg.wait_for_timeout(500)
    pg.screenshot(path='tests/shots/01-welcome.png')
    ok(pg.is_visible('text=لنبدأ المغامرة'), 'شاشة الترحيب')
    # إنشاء ملف حلا
    pg.click('text=لنبدأ المغامرة'); pg.fill('#nm', 'حلا'); pg.screenshot(path='tests/shots/02-name.png'); pg.click('#nx')
    pg.click('[data-a="8"]'); pg.screenshot(path='tests/shots/03-avatar.png'); pg.click('[data-v="🐱"]'); pg.wait_for_timeout(300)
    ok(pg.is_visible('text=رحلة الاستكشاف الأولى'), 'بدء الاختبار التشخيصي')
    pg.click('#go')
    for _ in range(30):
        if pg.query_selector('#h'): break
        if pg.query_selector('.feedback.show button'): pg.click('.feedback.show button')
        else: pg.evaluate(AUTO)
        pg.wait_for_timeout(80)
    pg.screenshot(path='tests/shots/04-placement.png')
    ok(pg.query_selector('#h') is not None, 'نتيجة تحديد المستوى')
    pg.click('#h'); pg.wait_for_timeout(300); pg.screenshot(path='tests/shots/05-home.png', full_page=True)
    ok(pg.is_visible('text=مغامرة اليوم'), 'الصفحة الرئيسية ومغامرة اليوم')
    # درس كامل
    pg.click('.tab[data-tab=learn]'); pg.screenshot(path='tests/shots/06-learn.png', full_page=True)
    pg.click('.sec >> nth=0'); pg.screenshot(path='tests/shots/07-section.png', full_page=True)
    pg.evaluate("K.app.go('lesson',{id:'deen-03'})"); pg.wait_for_timeout(200); pg.screenshot(path='tests/shots/08-lesson-intro.png')
    pg.click('#start')
    for i in range(20):
        if not pg.query_selector('#nx'): break
        if i == 1: pg.screenshot(path='tests/shots/09-lesson-card.png')
        pg.click('#nx'); pg.wait_for_timeout(60)
    pg.wait_for_timeout(200); pg.screenshot(path='tests/shots/10-question.png')
    pg.evaluate(AUTO); pg.wait_for_timeout(150); pg.screenshot(path='tests/shots/11-feedback.png')
    answer_all(pg); pg.wait_for_timeout(300); pg.screenshot(path='tests/shots/12-lesson-done.png', full_page=True)
    ok(pg.is_visible('text=أكملت الدرس'), 'إكمال الدرس')
    st = pg.evaluate("(()=>{const p=K.app.store.active();return {xp:p.xp, done:!!p.lessons['deen-03'], items:Object.keys(p.items).length, coins:p.coins}})()")
    ok(st['done'] and st['xp'] > 0 and st['items'] >= 6, 'حفظ النتيجة والنقاط وجدولة المراجعة ' + json.dumps(st))
    # إعادة الدرس لا تمنح مكافأة الإكمال مرة ثانية
    a1 = pg.evaluate("K.app.store.active().awarded['ld:deen-03']"); pg.evaluate("K.app.go('lesson',{id:'deen-03',st:{phase:'quiz',i:0,pts:0}})"); answer_all(pg); pg.wait_for_timeout(200)
    r = pg.evaluate("(()=>{const p=K.app.store.active();return [p.awarded['ld:deen-03'], p.lessons['deen-03'].attempts]})()")
    ok(r[0] == a1 and r[1] == 2, f'إعادة الدرس مسموحة ولا تكرر مكافأة الإكمال {r}')
    # المراجعة بعد يوم: نُقدّم الوقت عبر تعديل المواعيد
    pg.evaluate("(()=>{const p=K.app.store.active();Object.values(p.items).forEach(i=>i.due=Date.now()-1000);K.app.store.save();})()")
    pg.evaluate("K.app.home('home')"); pg.wait_for_timeout(200)
    ok(pg.is_visible('text=معلومة تنتظرك'), 'ظهور المراجعات المستحقة في الرئيسية')
    pg.evaluate("K.app.go('review')"); pg.wait_for_timeout(200); pg.screenshot(path='tests/shots/13-review.png')
    answer_all(pg); pg.wait_for_timeout(300); pg.screenshot(path='tests/shots/14-result.png')
    ok(pg.is_visible('text=مراجعة الكنوز'), 'شاشة نتيجة المراجعة')
    # الألعاب
    pg.evaluate("K.app.go('game',{g:'memory'})"); pg.wait_for_timeout(200); pg.screenshot(path='tests/shots/15-memory.png')
    pg.evaluate("""(async()=>{const cs=[...document.querySelectorAll('.mem')];const by={};cs.forEach(c=>{const v=c.querySelector('.b').textContent;(by[v]=by[v]||[]).push(c)});for(const v in by){by[v][0].click();by[v][1].click();await new Promise(r=>setTimeout(r,50));}})()""")
    pg.wait_for_timeout(1200); ok(pg.is_visible('text=وجدت كل الأزواج'), 'لعبة الذاكرة تعمل حتى النهاية')
    pg.evaluate("K.app.go('game',{g:'maze'})"); pg.wait_for_timeout(200); pg.screenshot(path='tests/shots/16-maze.png')
    ok(pg.query_selector('.maze .cell') is not None, 'المتاهة تُرسم')
    for th in ['capitals', 'flags', 'math', 'pattern', 'deen', 'all']:
        pg.evaluate(f"K.app.go('session',{{kind:'quiz',theme:'{th}',label:'t'}})"); pg.wait_for_timeout(100)
        if th == 'flags': pg.screenshot(path='tests/shots/17-flags.png')
        answer_all(pg); pg.wait_for_timeout(150)
        ok(pg.query_selector('.score-ring') is not None, 'مسابقة ' + th)
    pg.evaluate("K.app.go('branch',{id:'br-01'})"); pg.click('[data-n=b]'); pg.click('[data-n=d]'); pg.click('[data-n=f]'); pg.wait_for_timeout(200)
    pg.screenshot(path='tests/shots/18-branch.png'); ok(pg.is_visible('text=نهاية رائعة'), 'القصة التفاعلية متعددة المسارات')
    pg.evaluate("K.app.go('story',{id:'qs-02'})"); pg.click('#r')
    for _ in range(10):
        if pg.query_selector('#nx'): pg.click('#nx')
    pg.click('#q'); answer_all(pg); pg.wait_for_timeout(200); ok(pg.is_visible('text=أكملت الدرس'), 'قصة + أسئلة الفهم')
    # ملف يوسف والتبديل
    pg.evaluate("K.app.go('create')"); pg.fill('#nm', 'يوسف'); pg.click('#nx'); pg.click('[data-a="6"]'); pg.click('[data-v="🦁"]'); pg.wait_for_timeout(200); pg.click('#skip'); pg.wait_for_timeout(200); pg.click('#h')
    s2 = pg.evaluate("(()=>{const l=K.app.store.list();return l.map(p=>({n:p.name,xp:p.xp,les:Object.keys(p.lessons).length,band:p.band}))})()")
    ok(len(s2) == 2 and s2[1]['xp'] == 0 and s2[1]['les'] == 0 and s2[0]['les'] >= 2, 'استقلال بيانات الطفلين ' + json.dumps(s2, ensure_ascii=False))
    pg.evaluate("K.app.go('who')"); pg.screenshot(path='tests/shots/19-who.png')
    # المنافسة العائلية
    pg.evaluate("K.app.go('family',{mode:'vs'})"); pg.screenshot(path='tests/shots/20-family-setup.png'); pg.click('#go'); pg.wait_for_timeout(200)
    pg.screenshot(path='tests/shots/21-family-turn.png'); answer_all(pg, 60); pg.wait_for_timeout(300); pg.screenshot(path='tests/shots/22-family-end.png')
    ok(pg.is_visible('text=انتهت المنافسة'), 'المنافسة العائلية بالتناوب')
    pg.evaluate("K.app.go('family',{mode:'coop'})"); pg.click('#go'); answer_all(pg, 60); pg.wait_for_timeout(300); ok(pg.query_selector('.big-e') is not None, 'التحدي التعاوني')
    # الملف والإحصاءات والتأكيد والمتجر
    pg.evaluate("(()=>{const l=K.app.store.list();K.app.store.setActive(l[0].id);K.app.home('me')})()"); pg.wait_for_timeout(200)
    pg.screenshot(path='tests/shots/23-profile.png', full_page=True)
    pg.click('[data-conf=surah-ikhlas]'); txt = pg.inner_text('.modal-card'); import re
    a, bb = map(int, re.findall(r'(\d+) × (\d+)', txt)[0]); pg.fill('#pg', str(a * bb)); pg.click('#pgok'); pg.wait_for_timeout(200)
    ok(pg.evaluate("!!K.app.store.active().confirmed['surah-ikhlas']"), 'تأكيد الأسرة عبر بوابة الكبار')
    pg.evaluate("K.app.home('rewards')"); pg.screenshot(path='tests/shots/24-rewards.png', full_page=True)
    pg.evaluate("K.app.go('store')"); pg.screenshot(path='tests/shots/25-store.png', full_page=True)
    before = pg.evaluate("(()=>{const p=K.app.store.active();return [p.xp,p.coins]})()")
    pg.click('[data-id="frame:gold"]'); pg.click('#y'); pg.wait_for_timeout(200)
    after = pg.evaluate("(()=>{const p=K.app.store.active();return [p.xp,p.coins,p.equipped.frame]})()")
    ok(after[0] == before[0] and after[1] == before[1] - 50 and after[2] == 'gold', f'الشراء يخصم الرصيد فقط {before}→{after}')
    pg.evaluate("K.app.go('map')"); pg.screenshot(path='tests/shots/26-map.png', full_page=True)
    pg.evaluate("K.app.go('settings',{parent:true})"); pg.screenshot(path='tests/shots/27-settings.png', full_page=True)
    with pg.expect_download() as d: pg.click('#ex')
    path = d.value.path(); dump = open(path).read(); ok('"app": "konoz"' in dump, 'تصدير نسخة احتياطية')
    # الاستعادة بعد مسح البيانات
    ctx2 = b.new_context(viewport={'width': 390, 'height': 844}); pg2 = ctx2.new_page(); pg2.add_init_script('window.__KONOZ_TEST__=1'); pg2.goto('http://localhost:8123/'); pg2.wait_for_timeout(300)
    ok(pg2.is_visible('text=لنبدأ المغامرة'), 'جهاز جديد بلا بيانات يبدأ بالترحيب')
    pg2.evaluate("(t)=>{K.app.store.importData(t);K.app.home('who')}", dump); pg2.wait_for_timeout(200)
    ok(pg2.evaluate("K.app.store.list().length") == 2, 'استعادة التقدم على جهاز آخر'); pg2.screenshot(path='tests/shots/28-restored.png'); ctx2.close()
    # العمل دون إنترنت
    pg.reload(); pg.wait_for_timeout(1500)
    ctx.set_offline(True); pg.reload(); pg.wait_for_timeout(800)
    ok(pg.is_visible('text=من سيلعب الآن') or pg.is_visible('text=مغامرة اليوم'), 'يعمل دون إنترنت بعد أول تحميل')
    ctx.set_offline(False)
    # أحجام شاشات مختلفة
    for name, w, h in [('small-320', 320, 640), ('tablet-768', 768, 1024), ('tablet-land', 1180, 820)]:
        pg.set_viewport_size({'width': w, 'height': h}); pg.evaluate("(()=>{const l=K.app.store.list();K.app.store.setActive(l[0].id);K.app.home('home')})()"); pg.wait_for_timeout(200)
        over = pg.evaluate("document.documentElement.scrollWidth > window.innerWidth + 1")
        ok(not over, f'لا تمرير أفقي على {name}'); pg.screenshot(path=f'tests/shots/30-{name}.png')
    b.close()
srv.terminate()
print('\nأخطاء:', len(errors)); [print(' -', e) for e in errors]
sys.exit(1 if errors else 0)
