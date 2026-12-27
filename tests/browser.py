"""Isolated Chromium acceptance checks. Requires Playwright and Chromium."""
import json, shutil, tempfile, time, threading, os
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from functools import partial
from playwright.sync_api import sync_playwright, expect
ROOT=Path(__file__).resolve().parents[1]
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
    site=Path(tmp)/'recipe-lab'
    shutil.copytree(ROOT/'docs',site)
    server=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=tmp))
    threading.Thread(target=server.serve_forever,daemon=True).start()
    url=f'http://127.0.0.1:{server.server_port}/recipe-lab/'
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH') or shutil.which('chromium'),args=['--no-sandbox'])
    ctx=browser.new_context(viewport={'width':390,'height':844})
    p=ctx.new_page(); p.set_default_timeout(5000)
    errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.on('dialog',lambda d:d.accept())
    act=lambda a:p.locator('[data-act="'+a+'"]').first.click()
    def route(s):
        p.evaluate('(s)=>location.hash=s',s)
        p.wait_for_function('(s)=>location.hash.slice(1)===s',arg=s)
        p.wait_for_timeout(70)
    def db(expr):
        return p.evaluate('async()=>{const d=await import("./db.mjs");const data=await d.all();return '+expr+'}')
    def data(s):return db('data.'+s)
    def has(text):expect(p.locator('#app')).to_contain_text(text)
    p.goto(url);has('最近追加したレシピ')
    assert len(data('recipes'))==48
    p.reload();has('最近追加したレシピ')
    route('add');p.locator('[data-act=mode][data-id=json]').click()
    seed=(site/'assets/seed.json').read_text()
    p.locator('#raw').fill(seed);act('preview');expect(p.locator('dialog')).to_contain_text('重複 1件')
    act('save-import');has('レシピ一覧');assert len(data('recipes'))==48
    print('T01 初回・再起動・重複スキップ PASS',flush=True)
    genre=lambda name:p.locator('[data-act=genre-select][data-id="'+name+'"]')
    expect(genre('おにぎり').first).to_contain_text('47')
    expect(p.locator('.genre-section')).to_have_count(2)
    p.locator('[data-act=genre-toggle][data-id="おにぎり"]').click()
    expect(p.locator('[data-act=genre-toggle][data-id="おにぎり"]')).to_have_attribute('aria-expanded','false')
    genre('おにぎり').first.click()
    expect(p.locator('.card')).to_have_count(24)
    act('more');expect(p.locator('.card')).to_have_count(47)
    assert len(set(p.locator('.card .name a').all_text_contents()))==47
    genre('').first.click()
    expect(p.locator('.genre-section')).to_have_count(2)
    print('ジャンル別一覧・件数・折りたたみ・選択・ページ追加 PASS',flush=True)
    p.locator('#query').fill('きむち');p.locator('#sort').select_option('protein:desc')
    p.locator('.name a').first.click();has('栄養成分');p.locator('#serv').fill('2');p.locator('#serv').press('Tab')
    p.locator('[data-act=basis][data-id=all]').click();has('560')
    act('trial');p.locator('#trial2').fill('50');act('trial-show');has('574');assert next(x for x in data('recipes') if x['id']=='R001')['nutrition']['kcal']==280
    act('reset-trial');act('favorite');route('recipes')
    assert p.locator('#query').input_value()=='きむち' and p.locator('#sort').input_value()=='protein:desc'
    print('T04/T05/T06 条件復帰・人数・試算 PASS',flush=True)
    route('add');p.locator('[data-act=mode][data-id=manual]').click()
    p.locator('#ename').fill('テスト料理 <b>安全</b>');p.locator('#in0').fill('米');p.locator('#ia0').fill('30');p.locator('#step0').fill('混ぜる')
    route('home');route('add');assert p.locator('#ename').input_value().startswith('テスト料理')
    p.locator('summary',has_text='栄養・原価・評価').click();p.locator('#ratetaste').select_option('4')
    p.locator('#epic').set_input_files(str(site/'assets/icon192.png'));expect(p.locator('#picstatus')).to_contain_text('選択済み')
    act('preview');act('save-import');has('レシピ一覧')
    p.reload();has('レシピ一覧');assert len(data('images'))==1
    new=next(x for x in data('recipes') if x['name']=='テスト料理 <b>安全</b>');assert new['rating']['taste']==4
    route('detail/'+new['id']);has('<b>安全</b>');p.locator('summary',has_text='出典・編集・管理').click();act('edit');p.locator('#ename').fill('更新した料理');act('preview');act('save-import');has('レシピ一覧')
    route('detail/'+new['id']);has('更新した料理');p.locator('summary',has_text='出典・編集・管理').click();act('trash');has('レシピ一覧')
    route('settings');act('untrash');assert not next(x for x in data('recipes') if x['id']==new['id'])['deletedAt']
    print('T08/T10/T11 登録・写真・評価・編集・ゴミ箱復元 PASS',flush=True)
    route('plan')
    for slot in ['朝食','昼食']:
        act('plan-new');p.locator('#p-recipe').select_option('R001');p.locator('#p-slot').select_option(slot);act('plan-save')
    has('560');has('51.6');act('plan-delete');has('280')
    act('shop');expect(p.locator('dialog')).to_contain_text('白菜キムチ');act('close')
    route('detail/R001');act('start-cook');act('step-next');act('timer-start');act('timer-pause');expect(p.locator('#timers')).to_contain_text('停止中');act('timer-start');expect(p.locator('#timers')).to_contain_text('計測中');p.reload();has('工程 2');expect(p.locator('#timers')).to_contain_text('計測中')
    act('step-next');act('step-next');act('cook-finish');act('log-save');has('調理履歴');assert len(data('cookLogs'))==1
    print('T16/T18/T19 タイマー・履歴・献立・買い物 PASS',flush=True)
    route('settings');act('backup')
    with p.expect_download() as dl:act('backup-save')
    filename=Path(tmp)/'backup.json';dl.value.save_as(filename)
    backed=json.loads(filename.read_text());assert backed['data']['images'][0]['data'].startswith('data:image/jpeg')
    ctx2=browser.new_context();other=ctx2.new_page();other.on('dialog',lambda d:d.accept());other.goto(url+'#settings');other.locator('#restore-file').set_input_files(str(filename))
    other.locator('[data-act=restore][data-id=replace]').click();expect(other.locator('#notice')).to_contain_text('復元しました')
    restored=other.evaluate('async()=>(await(await import("./db.mjs")).backup()).data')
    assert restored==backed['data']
    bad=Path(tmp)/'invalid.json';broken=json.loads(filename.read_text());broken['data']['recipes'][0]['servings']=-1;bad.write_text(json.dumps(broken));other.locator('#restore-file').set_input_files(str(bad));expect(other.locator('#notice')).to_contain_text('servings')
    assert other.evaluate('async()=>(await(await import("./db.mjs")).backup()).data')==restored;ctx2.close()
    print('T12 新規DBへ全10ストア完全一致・破損拒否 PASS',flush=True)
    p.evaluate('async()=>await navigator.serviceWorker.ready.then(()=>true)');p.reload();has('バックアップ')
    ctx.set_offline(True);p.reload();has('バックアップ');route('recipes');p.locator('#query').fill('ツナ');has('リゾット');route('detail/R001');act('start-cook');has('工程 1');route('plan');act('plan-new');p.locator('#p-recipe').select_option('R001');act('plan-save');has('560')
    route('add');p.locator('[data-act=mode][data-id=json]').click();dup=json.loads(seed);dup['recipes'][0].update(id='offline',name='オフライン登録');p.locator('#raw').fill(json.dumps(dup,ensure_ascii=False));act('preview');act('save-import');has('レシピ一覧');route('detail/offline');p.locator('summary',has_text='出典・編集・管理').click();act('edit');p.locator('#ename').fill('オフライン編集');act('preview');act('save-import');has('レシピ一覧')
    ctx.set_offline(False)
    print('T13 オフライン再読込・検索・登録・編集・調理・献立 PASS',flush=True)
    before=db('data.recipes');sw=site/'sw.js';sw.write_text(sw.read_text().replace('cache=prefix+','cache=prefix+"test-"+'))
    p.evaluate('async()=>await (await navigator.serviceWorker.ready).update().then(()=>true)');p.locator('[data-act=update]').wait_for();
    with p.expect_navigation():act('update')
    p.locator('#app .mast').wait_for();p.wait_for_function('async()=>(await caches.keys()).some(x=>x.includes("test-"))');p.wait_for_timeout(150);assert db('data.recipes')==before
    print('T14 SW更新・既存レシピ保持 PASS',flush=True)
    for w in [320,390,430,768,1024,1440]:
        p.set_viewport_size({'width':w,'height':844})
        for path in ['home','recipes','detail/R001','add','plan','settings']:
            route(path);assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),(w,path)
    p.locator('#theme').select_option('dark');p.wait_for_function('document.documentElement.dataset.theme==="dark"');p.keyboard.press('Tab')
    print('T15 6幅×6画面・ダーク切替・Tab操作 PASS',flush=True)
    route('detail/'+new['id']);p.locator('summary',has_text='出典・編集・管理').click();act('remove-photo');assert len(data('images'))==0
    route('detail/R001');p.evaluate("Object.defineProperty(navigator,'clipboard',{value:{writeText:()=>Promise.reject(Error('test'))},configurable:true})");act('calcopy');expect(p.locator('#fallback')).to_contain_text('280 kcal');act('close')
    assert not errors,errors
    print('T09 コピー拒否代替・T10 写真削除 PASS',flush=True)
    browser.close();server.shutdown()
