"""Focused mobile/desktop checks for grouped ingredients, editing and cooking."""
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from functools import partial
from threading import Thread
from playwright.sync_api import sync_playwright, expect
import shutil
root=Path(__file__).resolve().parents[1]/'docs'
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass
server=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(root)))
Thread(target=server.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{server.server_port}/'
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--no-sandbox'])
    p=browser.new_page(viewport={'width':390,'height':844})
    p.on('dialog',lambda dialog:dialog.accept())
    errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
    id='ONIGIRI-20261228-nori'
    p.goto(url+'#detail/'+id)
    expect(p.locator('.ingredient-purpose-group')).to_have_count(4)
    expect(p.locator('.ingredient-purpose-group').nth(0)).to_contain_text('おにぎり本体')
    expect(p.locator('.ingredient-purpose-group').nth(1)).to_contain_text('作り置き')
    expect(p.locator('[data-tick="1"]')).to_have_count(1)
    expect(p.locator('[data-tick="2"]')).to_have_count(1)
    p.locator('[data-tick="2"]').check()
    p.locator('#serv').fill('2');p.locator('#serv').press('Tab')
    expect(p.locator('[data-tick="2"]')).to_be_checked()
    expect(p.locator('[data-tick="1"]')).not_to_be_checked()
    expect(p.locator('label:has([data-tick="1"])')).to_contain_text('1枚')
    expect(p.locator('label:has([data-tick="2"])')).to_contain_text('2枚')
    before=p.evaluate('async(id)=>(await(await import("./db.mjs")).all()).recipes.find(r=>r.id===id)',id)
    p.locator('[data-act="purpose-edit"]').click()
    expect(p.locator('dialog')).to_contain_text('分量や栄養値は変更しません')
    p.locator('#purpose2').fill('佃煮用')
    p.locator('[data-act="purpose-save"]').click()
    expect(p.locator('.ingredient-purpose-group').nth(1)).to_contain_text('佃煮用')
    after=p.evaluate('async(id)=>(await(await import("./db.mjs")).all()).recipes.find(r=>r.id===id)',id)
    assert after['ingredients'][2]['purpose']=='佃煮用'
    for a,b in zip(before['ingredients'],after['ingredients']):
        assert {k:v for k,v in a.items() if k!='purpose'}=={k:v for k,v in b.items() if k!='purpose'}
    for key in ['nutrition','photoInfo','rating','steps','name','servings','tags','category']:
        assert after[key]==before[key],key
    p.reload();expect(p.locator('.ingredient-purpose-group').nth(1)).to_contain_text('佃煮用')
    p.locator('[data-act="start-cook"]').click();expect(p.locator('.ingredient-groups')).to_contain_text('佃煮用')
    # Check the particularly useful marinade / batter / fresh topping grouping.
    p.goto(url+'#detail/ONIGIRI-20261228-karaage-mayo')
    expect(p.locator('.ingredient-purpose-group h3')).to_have_text(['おにぎり本体（ご飯・海苔）','具材用（作り置き）','下味用','衣・揚げ用','食べる直前に加える'])
    assert p.locator('.ingredient-purpose-row').count()==9
    for w in [320,390,768,1440]:
        p.set_viewport_size({'width':w,'height':844})
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),w
    p.set_viewport_size({'width':390,'height':844})
    p.locator('.ingredient-groups').screenshot(path='/tmp/recipe-purpose-groups.png')
    assert not errors,errors
    print('Purpose groups, preserved original indices and quantities, custom edits, reload, cooking, responsive widths PASS')
    browser.close()
server.shutdown()
