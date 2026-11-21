import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../src/geom.js';
import * as E from '../src/entities.js';
import { Doc } from '../src/document.js';
import { parseDxf, writeDxf } from '../src/dxf.js';
import { hatchSegments, patternLines, hatchArea } from '../src/hatch.js';

const close = (a, b, t = 1e-6) => assert.ok(Math.abs(a - b) <= t, `${a} != ${b}`);

test('giao 2 đoạn thẳng', () => {
  const r = G.intersectPrims({ k: 'L', a: G.P(0, 0), b: G.P(10, 10) }, { k: 'L', a: G.P(0, 10), b: G.P(10, 0) });
  assert.equal(r.length, 1);
  close(r[0].p.x, 5);
  close(r[0].p.y, 5);
});

test('giao đường thẳng - cung', () => {
  const arc = { k: 'A', c: G.P(0, 0), r: 5, s: 0, sw: Math.PI };
  const r = G.intersectPrims({ k: 'L', a: G.P(-10, 3), b: G.P(10, 3) }, arc);
  assert.equal(r.length, 2);
  const r2 = G.intersectPrims({ k: 'L', a: G.P(-10, -3), b: G.P(10, -3) }, arc);
  assert.equal(r2.length, 0);
});

test('bulge nửa đường tròn', () => {
  const a = G.bulgeArc(G.P(0, 0), G.P(10, 0), 1);
  close(a.r, 5);
  close(a.c.x, 5);
  close(a.c.y, 0);
  // CCW từ (0,0) tới (10,0) đi qua phía dưới
  const m = G.primPoint({ k: 'A', ...a }, 0.5);
  close(m.y, -5);
});

test('diện tích polyline có cung', () => {
  const pts = [{ x: 0, y: 0, b: 0 }, { x: 10, y: 0, b: 0 }, { x: 10, y: 10, b: 0 }, { x: 0, y: 10, b: 0 }];
  close(Math.abs(G.polyArea(pts)), 100);
  // hình tròn từ 2 cung bulge 1
  const c = [{ x: -5, y: 0, b: 1 }, { x: 5, y: 0, b: 1 }];
  close(Math.abs(G.polyArea(c)), Math.PI * 25, 1e-6);
});

test('mirror cung đảo chiều đúng', () => {
  const doc = new Doc();
  const arc = { type: 'arc', c: G.P(0, 0), r: 10, a1: 0, a2: Math.PI / 2 };
  E.transformEntity(arc, G.M.mirror(G.P(0, 0), G.P(0, 1)), doc);
  close(arc.a1, Math.PI / 2);
  close(arc.a2, Math.PI);
});

test('offset polyline chữ nhật ra ngoài', () => {
  const doc = new Doc();
  const pl = { type: 'pline', closed: true, pts: [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 50 }, { x: 0, y: 50 }] };
  const o = E.offsetEntity(pl, 10, G.P(-20, 25), doc);
  const bb = E.bbox(o, doc);
  close(bb.minX, -10);
  close(bb.maxX, 110);
  close(bb.minY, -10);
  close(bb.maxY, 60);
  const i = E.offsetEntity(pl, 10, G.P(50, 25), doc);
  const bi = E.bbox(i, doc);
  close(bi.minX, 10);
  close(bi.maxY, 40);
});

test('subCurve của pline và tham số giao', () => {
  const doc = new Doc();
  const pl = { type: 'pline', closed: false, pts: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }] };
  const cut = { type: 'line', p1: G.P(5, -5), p2: G.P(5, 5) };
  const xs = E.intersectionParams(pl, [cut], doc);
  assert.equal(xs.length, 1);
  close(xs[0].s, 0.5);
  const sub = E.subCurve(pl, 0.5, 2, doc);
  assert.equal(sub.pts.length, 3);
  close(sub.pts[0].x, 5);
});

test('kích thước: đo đúng', () => {
  const dim = { type: 'dim', p1: G.P(0, 0), p2: G.P(3000, 400), d: G.P(0, -500), angle: 0 };
  close(E.dimMeasure(dim), 3000);
  assert.equal(E.dimText(dim, { dec: 0 }), '3000');
});

test('DXF: ghi rồi đọc lại', () => {
  const doc = new Doc();
  doc.ensureLayer('TUONG').color = 1;
  doc.add({ type: 'line', layer: 'TUONG', p1: G.P(0, 0), p2: G.P(1000, 0) });
  doc.add({ type: 'circle', c: G.P(500, 500), r: 250 });
  doc.add({ type: 'arc', c: G.P(0, 0), r: 900, a1: 0, a2: Math.PI / 2 });
  doc.add({ type: 'pline', closed: true, pts: [{ x: 0, y: 0, b: 0 }, { x: 100, y: 0, b: 0.5 }, { x: 100, y: 100, b: 0 }] });
  doc.add({ type: 'text', p: G.P(10, 10), h: 250, rot: 0, text: 'Phòng khách', ha: 0, va: 0 });
  doc.add({ type: 'dim', kind: 'linear', p1: G.P(0, 0), p2: G.P(1000, 0), d: G.P(0, -600), angle: 0, text: null });
  doc.blocks['CUA'] = { name: 'CUA', base: G.P(0, 0), entities: [{ type: 'line', layer: '0', color: null, p1: G.P(0, 0), p2: G.P(900, 0) }] };
  doc.add({ type: 'insert', name: 'CUA', p: G.P(2000, 0), sx: 1, sy: -1, rot: Math.PI / 2 });
  doc.add({ type: 'hatch', pattern: 'ANSI31', solid: false, scale: 10, angle: 0, loops: [[{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 }]] });
  const txt = writeDxf(doc);
  assert.match(txt, /AC1009/);
  assert.match(txt, /Ph\\U\+00F2ng kh\\U\+00E1ch/);
  const back = parseDxf(txt);
  const types = back.entities.map((e) => e.type).sort();
  assert.deepEqual(types, ['arc', 'circle', 'dim', 'insert', 'insert', 'line', 'pline', 'text'].sort());
  const t = back.entities.find((e) => e.type === 'text');
  assert.equal(t.text, 'Phòng khách');
  const l = back.entities.find((e) => e.type === 'line');
  assert.equal(l.layer, 'TUONG');
  assert.equal(back.layers.find((x) => x.name === 'TUONG').color, 1);
  const pl = back.entities.find((e) => e.type === 'pline');
  close(pl.pts[1].b, 0.5);
  const ins = back.entities.find((e) => e.type === 'insert' && e.name === 'CUA');
  close(ins.sy, -1);
  assert.ok(back.blocks['CUA']);
});

test('DXF: đọc LWPOLYLINE, MTEXT, extrusion âm', () => {
  const dxf = [
    '0', 'SECTION', '2', 'ENTITIES',
    '0', 'LWPOLYLINE', '8', 'A', '90', '3', '70', '1', '10', '0', '20', '0', '10', '10', '20', '0', '42', '1', '10', '10', '20', '10',
    '0', 'MTEXT', '8', 'T', '10', '5', '20', '5', '40', '2', '71', '1', '1', '{\\fArial|b0;Dòng 1\\PDòng 2}',
    '0', 'ARC', '8', '0', '10', '10', '20', '0', '40', '5', '50', '0', '51', '90', '230', '-1',
    '0', 'ENDSEC', '0', 'EOF',
  ].join('\n');
  const r = parseDxf(dxf);
  assert.equal(r.entities.length, 3);
  const [pl, mt, arc] = r.entities;
  assert.equal(pl.closed, true);
  close(pl.pts[1].b, 1);
  assert.equal(mt.text, 'Dòng 1\nDòng 2');
  assert.equal(mt.va, 3);
  close(arc.c.x, -10);
  close(arc.a1, Math.PI / 2);
  close(arc.a2, Math.PI);
});

test('hatch ANSI31 sinh đường trong biên', () => {
  const h = { type: 'hatch', pattern: 'ANSI31', scale: 2, angle: 0, loops: [[{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 }]] };
  const segs = hatchSegments(h);
  assert.ok(segs.length > 5);
  for (const [a, b] of segs) {
    for (const p of [a, b]) assert.ok(p.x >= -1e-6 && p.x <= 100 + 1e-6 && p.y >= -1e-6 && p.y <= 100 + 1e-6);
  }
  close(hatchArea(h), 10000);
  assert.equal(patternLines('NET').length, 2);
});

test('insert: hit test và explode', () => {
  const doc = new Doc();
  doc.blocks['B'] = { name: 'B', base: G.P(0, 0), entities: [{ type: 'circle', layer: '0', color: null, c: G.P(0, 0), r: 10 }] };
  const ins = { type: 'insert', layer: 'X', name: 'B', p: G.P(100, 100), sx: 2, sy: 2, rot: 0 };
  assert.ok(E.hit(ins, G.P(120, 100), 0.5, doc));
  assert.ok(!E.hit(ins, G.P(100, 100), 0.5, doc));
  const ex = E.explode(ins, doc);
  assert.equal(ex[0].type, 'circle');
  close(ex[0].r, 20);
  assert.equal(ex[0].layer, 'X');
});

test('undo / redo', () => {
  const doc = new Doc();
  doc.beginUndo('LINE');
  doc.add({ type: 'line', p1: G.P(0, 0), p2: G.P(1, 1) });
  assert.equal(doc.entities.length, 1);
  doc.undo();
  assert.equal(doc.entities.length, 0);
  doc.redo();
  assert.equal(doc.entities.length, 1);
});
