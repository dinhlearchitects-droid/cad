// node test/io.test.cjs [file.dwg|file.dxf ...]  Kiểm lõi: ghi rồi đọc lại DWG/DXF, hatch, cắt, offset, chữ TCVN3/VNI
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const root = path.join(__dirname, '..');
for (const f of ['vendor/acad-ts.js', 'src/cad.js']) vm.runInThisContext(fs.readFileSync(path.join(root, f), 'utf8'));
const count = a => a.reduce((o, e) => (o[e.t] = (o[e.t] || 0) + 1, o), {});
const sq = [[0, 0], [600, 0], [600, 400], [0, 400]];
const doc = { scale: 10, lts: {}, layers: { '0': { c: 7 }, HATCH: { c: 8 } }, blocks: { GHE: [{ t: 'p', L: '0', c: 0, z: 1, v: sq }] }, ents: [
  { t: 'l', L: '0', p: [0, 0, 600, 0] }, { t: 'a', L: '0', x: 0, y: 0, r: 100, a: 0, b: 90 }, { t: 'c', L: '0', x: 9, y: 9, r: 50 }, { t: 'p', L: '0', z: 1, v: sq },
  { t: 't', L: '0', x: 0, y: 0, h: 25, s: 'Phòng ngủ', a: 0, ha: 1, va: 2 }, { t: 'i', L: '0', n: 'GHE', x: 5, y: 5, sx: 1, sy: -1, a: 30 },
  { t: 'h', L: 'HATCH', pat: 'GACH', loops: [sq], lines: CAD.patLines('GACH', 10, 0, [0, 0]) }, { t: 'd', L: '0', p1: [0, 0], p2: [600, 0], dl: [600, -80], a: 0, h: 25 }] };
for (const x of ['dwg', 'dxf']) {
  const b = CAD.write(doc, x), bytes = x === 'dwg' ? new Uint8Array(b) : new TextEncoder().encode(b);
  const o = CAD.convert(CAD.read(bytes, 'a.' + x));
  assert.deepStrictEqual(count(o.ents), count(doc.ents)); assert.strictEqual(o.ents.find(e => e.t === 't').s, 'Phòng ngủ');
}
const seg = [[0, 0, 600, 0], [600, 0, 600, 400], [600, 400, 0, 400], [0, 400, 0, 0], [200, 100, 300, 100], [300, 100, 250, 200], [250, 200, 200, 100]];
const r = CAD.trace(seg, [50, 50]); assert.strictEqual(r.length, 2); assert.strictEqual(Math.abs(CAD.area(r[0])), 240000);
assert.deepStrictEqual(CAD.trim({ t: 'l', L: '0', p: [0, 0, 100, 0] }, [80, 0], [[50, -9, 50, 9]])[0].p, [0, 0, 50, 0]);
assert.strictEqual(CAD.offset({ t: 'c', L: '0', x: 0, y: 0, r: 50 }, 10, [200, 0]).r, 60);
assert.strictEqual(CAD.viet('Phßng kh¸ch', '.VnTime'), 'Phòng khách'); assert.strictEqual(CAD.viet('Phoøng khaùch', 'VNI-Times'), 'Phòng khách');
/* layout: khổ A3 ghi đứng xoay 90, lề lệch, khung nhìn 1:100 xoay 90 độ có đóng băng layer, một khung cắt tròn */
for (const x of ['dwg', 'dxf']) {
  const A = ACAD, d = new A.CadDocument(); d.header.version = A.ACadVersion.AC1032;
  const ly = new A.Layer('AN_RIENG'); d.layers.add(ly); const kp = new A.Layer('VP'); kp.plotFlag = false; d.layers.add(kp);
  d.modelSpace.entities.add(new A.Line(new A.XYZ(1000, 2000, 0), new A.XYZ(5000, 2000, 0)));
  d.updateCollections(true, true); const l = new A.Layout('KT-01'); l.associatedBlock = [...d.blockRecords].find(b => b.name === '*Paper_Space'); l.tabOrder = 1; d.layouts.add(l); const es = l.associatedBlock.entities;
  Object.assign(l, { paperWidth: 297, paperHeight: 420, paperRotation: 1, paperUnits: 1, numeratorScale: 1, denominatorScale: 1, plotType: 5, styleSheet: 'thu.ctb', unprintableMargin: { left: 3, bottom: 5, right: 7, top: 11 } });
  const vp = o => { const v = new A.Viewport(); Object.assign(v, { width: 100, height: 50, viewHeight: 5000, viewTarget: new A.XYZ(0, 0, 0), viewDirection: new A.XYZ(0, 0, 1), layer: kp }, o); es.add(v); return v; };
  if (![...es].some(e => e.objectName === 'VIEWPORT')) vp({ center: new A.XYZ(0, 0, 0), viewCenter: new A.XY(0, 0) });
  vp({ center: new A.XYZ(100, 80, 0), viewCenter: new A.XY(-2000, 1000), twistAngle: Math.PI / 2, circleZoomPercent: Math.PI / 2, frozenLayers: [ly] }); /* acad-ts ghi DXF nhầm circleZoomPercent vào mã 51 (góc xoay) nên đặt cả hai */
  if (x === 'dwg') { const c = new A.Circle(); c.center = new A.XYZ(300, 80, 0); c.radius = 20; es.add(c); vp({ center: new A.XYZ(300, 80, 0), viewCenter: new A.XY(0, 0), boundary: c, status: 0x10000 | 0x20000 }); }
  const buf = x === 'dwg' ? new Uint8Array(A.DwgWriter.writeToBuffer(d)) : (() => { const o = []; new A.DxfWriter({ write: s => o.push(s) }, d, false).write(); return new TextEncoder().encode(o.join('')); })();
  for (const U of [1, 10]) {
    const o = CAD.convert(CAD.read(buf, 'a.' + x), U), L = o.lays[0], v = L.vps[0], p = CAD.ap(v.M, 1000 * U, 2000 * U), near = (a, b) => a.forEach((q, i) => assert(Math.abs(q - b[i]) < 1e-6, x + ' ' + a + ' / ' + b));
    assert.strictEqual(o.lays.length, 1); near([L.w, L.h], [420, 297]); assert.strictEqual(L.css, 'thu.ctb');
    near(p, [100 + 11, 80 + 3]); near(CAD.ap(v.M, 5000 * U, 2000 * U), [111, 123]); near([v.k * U], [.01]); near(v.clip[0], [61, 58]);
    assert.deepStrictEqual(v.fr, ['AN_RIENG']); assert.strictEqual(o.layers.VP.np, 1); assert(!o.skip.VIEWPORT);
    if (x === 'dwg') { assert(L.vps[1].off && L.vps[1].clip.length > 20); near([Math.max(...L.vps[1].clip.map(q => q[0]))], [331]); }
  }
}
console.log('OK lõi');
/* PDF vector và bảng nét CTB */
(async () => {
  for (const f of ['vendor/fonts.js', 'src/pdf.js']) vm.runInThisContext(fs.readFileSync(path.join(root, f), 'utf8'));
  const zlib = require('zlib'), ctb = (txt, kind = 'CTB') => { const z = zlib.deflateSync(Buffer.from(txt)), h = Buffer.alloc(60); h.write(`PIAFILEVERSION_2.0,${kind}VER1,compress\r\npmzlibcodec`, 'latin1'); h.writeUInt32LE(z.length, 56); return new Uint8Array(Buffer.concat([h, z])); };
  const st = (i, o) => ` ${i}{\n  name="Color_${i + 1}\n${Object.entries({ color: -1, color_policy: 1, screen: 100, lineweight: 0, ...o }).map(([k, v]) => `  ${k}=${v}\n`).join('')} }\n`;
  const src = 'description="\naci_table_available=TRUE\nscale_factor=1.0\napply_factor=FALSE\nplot_style{\n' + st(0, { lineweight: 2 }) + st(1, {}) + st(6, { lineweight: 1, color: -16777216, mode_color: -16777216, screen: 50 }) + '}\ncustom_lineweight_table{\n 0=0.0\n 1=0.25\n 2=0.1800000000 (+x)\n}\n\0';
  assert.deepStrictEqual(await DPDF.ctb(ctb(src)), { 1: { w: .18 }, 7: { w: .25, c: '#000000', s: 50 } });
  await assert.rejects(DPDF.ctb(ctb(src, 'STB')), /STB/); await assert.rejects(DPDF.ctb(new Uint8Array(80)), /không phải/);
  const g = new DPDF.Ctx(4960, 3508); g.font = '40px Arial'; g.fillText('Phòng ngủ ⌀20', 100, 100); g.lineWidth = 3; g.beginPath(); g.moveTo(0, 0); g.lineTo(1000, 0); g.moveTo(9000, 0); g.lineTo(9500, 0); g.stroke();
  const b = Buffer.from(await (await DPDF.blob([g], 'Thử')).arrayBuffer()), t = b.toString('latin1'), at = +/startxref\n(\d+)/.exec(t)[1]; assert.strictEqual(t.slice(at, at + 4), 'xref');
  t.slice(at).match(/^\d{10} 00000 n/gm).forEach((l, i) => assert(t.slice(+l.slice(0, 10)).startsWith(`${i + 1} 0 obj`)));
  assert(!/Subtype\/Image/.test(t) && !g.miss.size); assert.strictEqual(g.o.join().match(/ l/g).length, 1); console.log('OK PDF, CTB');
})().catch(e => { console.error(e); process.exit(1); });
for (const f of process.argv.slice(2)) { const o = CAD.convert(CAD.read(new Uint8Array(fs.readFileSync(f)), f)); console.log(path.basename(f), o.ver, count(o.ents), 'layer', Object.keys(o.layers).length, 'block', Object.keys(o.blocks).length, 'bỏ qua', o.skip); }
