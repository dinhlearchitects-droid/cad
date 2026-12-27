# pip install playwright && playwright install chromium ; python test/ui_test.py   (chạy node build.mjs trước)
import base64, pathlib, re, zlib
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
    # PDF vector: không có ảnh, chữ có font nhúng, bề dày nét đúng bảng CTB
    def pdf(): return base64.b64decode(ev("(async()=>{const b=new Uint8Array(await(await __t.pdf()).arrayBuffer());let s='';for(const c of b)s+=String.fromCharCode(c);return btoa(s)})()"))
    def widths(b): return {round(float(w) * 25.4 / 72, 2) for w in re.findall(rb'^([\d.]+) w$', zlib.decompress(re.search(rb'4 0 obj\n<<.*?>>stream\n(.*?)\nendstream', b, re.S)[1]), re.M)}
    b0 = pdf(); assert b'/Subtype/Image' not in b0 and b'Arimo-Regular' in b0; assert widths(b0) == {.09, .18, .25, .5}, widths(b0)
    pg.click('#dp summary'); pg.select_option('[data-pen="7"]', '0.7'); assert .7 in widths(pdf()); pg.click('#undo'); assert widths(pdf()) == widths(b0)
    with pg.expect_download() as d: pg.click('#pdf')
    assert pathlib.Path(d.value.path()).read_bytes()[:5] == b'%PDF-'
    # layout: thẻ, khóa vẽ, in đúng khổ, hoàn tác
    ev('''(()=>{const D=__t.D,v={clip:[[10,10],[200,10],[200,280],[10,280]],k:.1,a:0,M:[.1,0,0,.1,60,60],L:'0',fr:['HATCH']};
      D.lays=[{n:'KT-01',w:594,h:420,lt:1,ents:[{t:'t',L:'0',x:300,y:20,h:5,s:'Khung tên',a:0,ha:0,va:0}],vps:[v]},{n:'KT <02>',w:210,h:297,lt:1,ents:[],vps:[{...v,off:1}]}];__t.goS(0)})()''')
    assert pg.inner_text('#pdf') == 'Xuất PDF A2' and pg.locator('#tabs button').count() == 3; n = len(ev('__t.D.ents'))
    cmd('L'); assert pg.get_attribute('[data-t=pl]', 'aria-pressed') == 'false'; pg.mouse.click(box['x'] + 300, box['y'] + 300); assert len(ev('__t.D.ents')) == n
    b1 = pdf(); assert re.findall(rb'MediaBox\[0 0 ([\d.]+) ([\d.]+)', b1) == [(b'1683.78', b'1190.551')]
    with pg.expect_download() as d: pg.click('[data-a=pall]')
    assert pathlib.Path(d.value.path()).read_bytes().count(b'/Type/Page/') == 2
    pg.click('#tabs button >> nth=0'); assert pg.inner_text('#pdf') == 'Xuất PDF A3'
    pg.click('#new'); pg.click('button[value=plan]'); assert pg.locator('#tabs button').count() == 0; pg.click('#undo'); assert pg.locator('#tabs button').count() == 3
    assert not errs, errs; print('OK giao diện')
