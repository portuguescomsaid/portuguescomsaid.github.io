"""يفتح صفحات تلاوات مجمع الملك فهد في متصفح حقيقي (الموقع يحمّل الروابط بجافاسكربت) ويستخرج روابط ملفات التحميل.
الناتج: /tmp/kfgqpc-links.json  [{url, text, context}]"""
import json, re
from playwright.sync_api import sync_playwright
PAGES = ['https://audio.qurancomplex.gov.sa/site/reader.php?Lang=ar', 'https://audio.qurancomplex.gov.sa/site/index.php?Lang=ar',
         'https://audio.qurancomplex.gov.sa/site/reader.php?Lang=en', 'https://qurancomplex.gov.sa/']
FILE = re.compile(r'\.(zip|rar|7z|mp3)(\?|$)', re.I)
out, seen, details = [], set(), []
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(user_agent='Mozilla/5.0 (X11; Linux x86_64) Chrome/130 Safari/537.36')
    net = []; pg.on('response', lambda r: net.append(r.url))
    def harvest(url):
        try: pg.goto(url, wait_until='networkidle', timeout=90000)
        except Exception as e: print('timeout', url, e)
        pg.wait_for_timeout(4000)
        try: pg.mouse.wheel(0, 4000); pg.wait_for_timeout(1500)
        except Exception: pass
        print('== PAGE', url, '| title:', pg.title(), '| anchors:', len(pg.query_selector_all('a')))
        for el in pg.query_selector_all('a[href]')[:150]:
            try: print('   A:', el.get_attribute('href'), '|', (el.inner_text() or '').strip()[:50])
            except Exception: pass
        print('   TEXT:', pg.inner_text('body')[:900].replace('\n', ' / '))
        for el in pg.query_selector_all('text=تحميل')[:8]:
            try: print('   تحميل →', el.evaluate('(e) => e.closest("a,button,div").outerHTML.slice(0, 400)'))
            except Exception as e: print('   err', e)
        for a in pg.query_selector_all('a[href]'):
            h = a.get_attribute('href') or ''; full = pg.evaluate('(h) => new URL(h, location.href).href', h)
            ctx = pg.evaluate('(el) => { let n = el; for (let i = 0; i < 6 && n.parentElement; i++) n = n.parentElement; return n.innerText.slice(0, 300); }', a)
            if FILE.search(full) and full not in seen: seen.add(full); out.append({'url': full, 'text': (a.inner_text() or '').strip(), 'context': ctx.replace('\n', ' '), 'page': url})
            elif re.search(r'qurancomplex\.gov\.sa/(en/)?(\?p=\d+|[^/?#]*(huth|hudh|reading|recit|sheikh|audio)[^/?#]*/?$)', full, re.I) and full not in details: details.append(full)
    for u in PAGES: harvest(u)
    print('details:', details[:20])
    for d in details[:25]: harvest(d)
    print('NETWORK:', '\n  '.join(sorted(set(x for x in net if '_next/static' not in x and not x.endswith(('.woff2', '.png', '.svg', '.jpg', '.webp', '.css'))))[:80]))
    for u in net:
        if FILE.search(u) and u not in seen: seen.add(u); out.append({'url': u, 'text': '(network)', 'context': '', 'page': ''})
    b.close()
for o in out: print('•', o['url'], '|', o['text'], '|', o['context'][:160])
json.dump(out, open('/tmp/kfgqpc-links.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(len(out), 'links')

# فحص الأرشيف: هل توجد نسخ محفوظة من ملفات المجمع الرسمية؟
import urllib.request
for q in ['audio.qurancomplex.gov.sa/*', 'download.qurancomplex.gov.sa/*', 'qurancomplex.gov.sa/*', 'dm.qurancomplex.gov.sa/*', 'qsound.qurancomplex.gov.sa/*']:
    for mt in ['mimetype:audio/mpeg', 'mimetype:application/zip', 'original:.*\\.(mp3|zip|rar)$']:
        u = 'https://web.archive.org/cdx/search/cdx?url=' + q + '&filter=' + mt + '&limit=40&collapse=urlkey'
        try:
            r = urllib.request.urlopen(u, timeout=60).read().decode('utf-8', 'replace')
            print('CDX', q, mt, '→', len(r.splitlines()))
            for l in r.splitlines()[:40]: print('  C:', l[:220])
        except Exception as e: print('CDX err', q, mt, e)
