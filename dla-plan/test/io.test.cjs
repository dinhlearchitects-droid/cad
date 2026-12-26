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
console.log('OK lõi');
for (const f of process.argv.slice(2)) { const o = CAD.convert(CAD.read(new Uint8Array(fs.readFileSync(f)), f)); console.log(path.basename(f), o.ver, count(o.ents), 'layer', Object.keys(o.layers).length, 'block', Object.keys(o.blocks).length, 'bỏ qua', o.skip); }
