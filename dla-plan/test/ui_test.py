# pip install playwright && playwright install chromium ; python test/ui_test.py   (chạy node build.mjs trước)
import pathlib
from playwright.sync_api import sync_playwright
page = (pathlib.Path(__file__).parent.parent / 'dist/DLA-Plan.html').resolve().as_uri()
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width': 1360, 'height': 860}); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.goto(page); pg.wait_for_timeout(1200)
    ev = pg.evaluate; box = pg.locator('#c').bounding_box()
    def click(x, y):
        s = ev(f'__t.S({x},{y})'); pg.mouse.move(box['x'] + s[0], box['y'] + s[1]); pg.mouse.click(box['x'] + s[0], box['y'] + s[1])
    def cmd(k): pg.locator('#c').focus(); pg.keyboard.type(k); pg.keyboard.press('Enter')
    rooms = dict(ev('__t.geo().rooms.map(r=>[r.name,r.area/1e6])')); assert abs(rooms['Phòng khách'] - 28.386) < .001, rooms
    cmd('H'); pg.select_option('#o_pat', 'G600'); click(2500, 4600); assert ev('__t.D.ents.at(-1).pat') == 'G600'
    for f in ('dwg', 'dxf'):
        with pg.expect_download() as d: pg.click('#' + f)
        out = pathlib.Path(d.value.path()).with_suffix('.' + f); d.value.save_as(out)
        pg.set_input_files('#file', str(out)); pg.wait_for_selector('#ask:not([hidden])'); pg.click('#ask button[value=new]'); pg.wait_for_timeout(300)
        assert ev("__t.D.ents.filter(e=>e.t=='h').length") > 0; pg.click('#undo')
    pg.click('#new'); pg.click('button[value=sam]'); pg.wait_for_timeout(300); assert len(ev('__t.D.ents')) > 20
    assert not errs, errs; print('OK giao diện')
