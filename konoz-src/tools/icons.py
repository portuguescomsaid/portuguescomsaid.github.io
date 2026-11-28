import sys
from playwright.sync_api import sync_playwright
svg=open('src/icons/icon.svg').read()
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome')
    for s in (192,512):
        pg=b.new_page(viewport={'width':s,'height':s})
        pg.set_content(f'<html><body style="margin:0">{svg.replace("<svg ",f"<svg width=\"{s}\" height=\"{s}\" ")}</body></html>')
        pg.screenshot(path=f'src/icons/icon-{s}.png',omit_background=True)
    b.close()
