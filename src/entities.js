// Đối tượng bản vẽ: line, circle, arc, pline, text, point, dim, insert
import * as G from './geom.js';
import { hatchPrims, hatchSegments, pointInLoops } from './hatch.js';
const { M, TAU } = G;

// ---------- Màu ACI ----------
const ACI_BASE = {
  1: '#ff0000', 2: '#ffff00', 3: '#00ff00', 4: '#00ffff', 5: '#0000ff', 6: '#ff00ff', 7: '#ffffff', 8: '#808080', 9: '#c0c0c0',
  250: '#333333', 251: '#505050', 252: '#696969', 253: '#828282', 254: '#bebebe', 255: '#ffffff',
};
function hsv(h, s, v) {
  const f = (n) => {
    const k = (n + h / 60) % 6;
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
  };
  const to = (x) => Math.round(x * 255).toString(16).padStart(2, '0');
  return '#' + to(f(5)) + to(f(3)) + to(f(1));
}
const ACI_CACHE = [];
export function aciToRgb(i) {
  if (ACI_CACHE[i]) return ACI_CACHE[i];
  let c;
  if (ACI_BASE[i]) c = ACI_BASE[i];
  else if (i >= 10 && i <= 249) {
    const h = Math.floor((i - 10) / 10) * 15;
    const sub = (i - 10) % 10;
    const v = [1, 0.8, 0.6, 0.5, 0.3][Math.floor(sub / 2)];
    const s = sub % 2 ? 0.5 : 1;
    c = hsv(h, s, v);
  } else c = '#ffffff';
  ACI_CACHE[i] = c;
  return c;
}
export function rgbToAci(hex) {
  const p = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const t = p(hex);
  let best = 7, bd = Infinity;
  for (let i = 1; i <= 255; i++) {
    const c = p(aciToRgb(i));
    const d = (c[0] - t[0]) ** 2 + (c[1] - t[1]) ** 2 + (c[2] - t[2]) ** 2;
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}

// ---------- Kiểu đường (theo acadiso.lin, đơn vị mm) ----------
export const DEFAULT_LTYPES = {
  CONTINUOUS: { desc: 'Solid line', pat: [] },
  DASHED: { desc: '__ __ __ __', pat: [12.7, -6.35] },
  HIDDEN: { desc: '_ _ _ _ _ _', pat: [6.35, -3.175] },
  CENTER: { desc: '____ _ ____ _', pat: [31.75, -6.35, 6.35, -6.35] },
  DASHDOT: { desc: '__ . __ . __', pat: [12.7, -6.35, 0, -6.35] },
  DOT: { desc: '. . . . . .', pat: [0, -6.35] },
  PHANTOM: { desc: '_____ _ _ _____', pat: [31.75, -6.35, 6.35, -6.35, 6.35, -6.35] },
};

// ---------- Đo chữ ----------
let measureFn = (text) => text.length * 0.62;
export function setTextMeasure(fn) {
  measureFn = fn;
}
export const LINE_SPACING = 1.6667;

export function textLines(e) {
  return String(e.text).split('\n');
}

// Khung chữ trong toạ độ cục bộ (trước khi xoay, gốc tại điểm chèn)
export function textLayout(e) {
  const lines = textLines(e);
  const h = e.h;
  const wf = e.wf || 1;
  const widths = lines.map((l) => measureFn(l) * h * wf);
  const w = Math.max(0, ...widths);
  const ls = LINE_SPACING * h;
  const H = h + (lines.length - 1) * ls;
  const va = e.ha === 4 ? 2 : e.va || 0;
  let top;
  if (va === 3) top = 0;
  else if (va === 2) top = H / 2;
  else if (va === 1) top = H + 0.3 * h;
  else top = H;
  const ha = e.ha === 4 ? 1 : e.ha || 0;
  const rows = lines.map((l, i) => {
    const lw = widths[i];
    const x = ha === 1 ? -lw / 2 : ha === 2 ? -lw : 0;
    return { text: l, x, y: top - h - i * ls, w: lw };
  });
  let x0 = ha === 1 ? -w / 2 : ha === 2 ? -w : 0;
  return { rows, box: { x0, x1: x0 + w, y0: top - H, y1: top } };
}

function textMatrix(e) {
  return M.mult(M.translate(e.p.x, e.p.y), M.rotate({ x: 0, y: 0 }, e.rot || 0));
}

export function textCorners(e) {
  const { box } = textLayout(e);
  const m = textMatrix(e);
  return [
    M.apply(m, { x: box.x0, y: box.y0 }),
    M.apply(m, { x: box.x1, y: box.y0 }),
    M.apply(m, { x: box.x1, y: box.y1 }),
    M.apply(m, { x: box.x0, y: box.y1 }),
  ];
}

// ---------- Khối (block) ----------
export function insertMatrix(e, doc) {
  const blk = doc.blocks[e.name];
  const base = blk ? blk.base : { x: 0, y: 0 };
  let m = M.translate(-base.x, -base.y);
  m = M.mult(M.scale({ x: 0, y: 0 }, e.sx ?? 1, e.sy ?? 1), m);
  m = M.mult(M.rotate({ x: 0, y: 0 }, e.rot || 0), m);
  m = M.mult(M.translate(e.p.x, e.p.y), m);
  return m;
}

const blockBBoxCache = new WeakMap();
export function blockBBox(blk, doc, depth = 0) {
  if (!blk) return null;
  if (blockBBoxCache.has(blk)) return blockBBoxCache.get(blk);
  let bb = null;
  if (depth < 20) for (const c of blk.entities) bb = G.bboxUnion(bb, bbox(c, doc, depth + 1));
  blockBBoxCache.set(blk, bb);
  return bb;
}
export function invalidateBlock(blk) {
  blockBBoxCache.delete(blk);
}

// ---------- Kích thước (dimension) ----------
export const DEFAULT_DIMSTYLE = { scale: 100, txt: 2.5, asz: 1.5, exo: 1.5, exe: 1.5, gap: 1, arrow: 'tick', dec: 0 };

export function dimMeasure(e) {
  const u = { x: Math.cos(e.angle), y: Math.sin(e.angle) };
  return Math.abs(G.dot(G.sub(e.p2, e.p1), u));
}

export function dimText(e, ds) {
  const val = G.fmt(dimMeasure(e), ds.dec ?? 0);
  if (e.text == null || e.text === '') return val;
  return e.text.replace('<>', val);
}

export function dimGeometry(e, doc) {
  const ds = { ...DEFAULT_DIMSTYLE, ...(doc.dimstyle || {}) };
  const k = ds.scale || 1;
  const u = { x: Math.cos(e.angle), y: Math.sin(e.angle) };
  const n = G.perpL(u);
  const q1 = G.add(e.p1, G.mul(n, G.dot(G.sub(e.d, e.p1), n)));
  const q2 = G.add(e.p2, G.mul(n, G.dot(G.sub(e.d, e.p2), n)));
  const lines = [];
  const polys = [];
  for (const [p, q] of [[e.p1, q1], [e.p2, q2]]) {
    const v = G.sub(q, p);
    const L = G.len(v);
    if (L < 1e-9) continue;
    const dir = G.mul(v, 1 / L);
    if (L > ds.exo * k) lines.push([G.add(p, G.mul(dir, ds.exo * k)), G.add(q, G.mul(dir, ds.exe * k))]);
  }
  lines.push([q1, q2]);
  const a = ds.asz * k;
  if (ds.arrow === 'tick') {
    const t = G.unit(G.add(u, n));
    for (const q of [q1, q2]) lines.push([G.add(q, G.mul(t, -a / 2)), G.add(q, G.mul(t, a / 2))]);
  } else {
    const dd = G.unit(G.sub(q2, q1));
    if (G.len(dd) > 0) {
      for (const [q, s] of [[q1, 1], [q2, -1]]) {
        const tip = q, back = G.add(q, G.mul(dd, s * a)), w = G.mul(G.perpL(dd), a / 6);
        polys.push([tip, G.add(back, w), G.sub(back, w)]);
      }
    }
  }
  // chữ luôn đọc được (góc trong (-90°, 90°])
  let ta = Math.atan2(u.y, u.x);
  while (ta > Math.PI / 2 + 1e-9) ta -= Math.PI;
  while (ta <= -Math.PI / 2 + 1e-9) ta += Math.PI;
  const up = { x: -Math.sin(ta), y: Math.cos(ta) };
  const tp = G.add(G.mid(q1, q2), G.mul(up, ds.gap * k));
  const text = { type: 'text', p: tp, h: ds.txt * k, rot: ta, text: dimText(e, ds), ha: 1, va: 0 };
  return { lines, polys, text, q1, q2 };
}

// ---------- Primitive của đối tượng ----------
export function plinePrims(e) {
  const out = [];
  const n = e.pts.length;
  const m = e.closed ? n : n - 1;
  for (let i = 0; i < m; i++) {
    const p = e.pts[i], q = e.pts[(i + 1) % n];
    const b = p.b || 0;
    if (Math.abs(b) > 1e-10 && !G.samePt(p, q, 1e-12)) {
      const a = G.bulgeArc(p, q, b);
      out.push({ k: 'A', c: a.c, r: a.r, s: a.s, sw: a.sw, seg: i });
    } else out.push({ k: 'L', a: { x: p.x, y: p.y }, b: { x: q.x, y: q.y }, seg: i });
  }
  return out;
}

function arcToSegs(pr, n = 24) {
  const out = [];
  const steps = Math.max(4, Math.ceil((n * Math.abs(pr.sw)) / TAU));
  let prev = G.primPoint(pr, 0);
  for (let i = 1; i <= steps; i++) {
    const q = G.primPoint(pr, i / steps);
    out.push({ k: 'L', a: prev, b: q });
    prev = q;
  }
  return out;
}

function transformPrims(list, m) {
  const uni = M.isUniform(m);
  const out = [];
  for (const pr of list) {
    if (pr.k === 'A' && !uni) for (const s of arcToSegs(pr)) out.push(G.transformPrim(m, s));
    else out.push(G.transformPrim(m, pr));
  }
  return out;
}

export function prims(e, doc, depth = 0) {
  switch (e.type) {
    case 'line':
      return [{ k: 'L', a: e.p1, b: e.p2 }];
    case 'circle':
      return [{ k: 'A', c: e.c, r: e.r, s: 0, sw: TAU }];
    case 'arc':
      return [{ k: 'A', c: e.c, r: e.r, s: e.a1, sw: G.ccwSpan(e.a1, e.a2) }];
    case 'pline':
      return plinePrims(e);
    case 'dim': {
      const g = dimGeometry(e, doc);
      return g.lines.map(([a, b]) => ({ k: 'L', a, b }));
    }
    case 'insert': {
      const blk = doc.blocks[e.name];
      if (!blk || depth > 20) return [];
      const m = insertMatrix(e, doc);
      const all = [];
      for (const c of blk.entities) all.push(...prims(c, doc, depth + 1));
      return transformPrims(all, m);
    }
    case 'hatch':
      return hatchPrims(e);
    default:
      return [];
  }
}

// primitive dùng để chọn bằng cửa sổ (bao gồm khung chữ)
export function selPrims(e, doc, depth = 0) {
  if (e.type === 'text') {
    const c = textCorners(e);
    return [0, 1, 2, 3].map((i) => ({ k: 'L', a: c[i], b: c[(i + 1) % 4] }));
  }
  if (e.type === 'point') return [{ k: 'L', a: e.p, b: e.p }];
  if (e.type === 'dim') {
    const g = dimGeometry(e, doc);
    return [...g.lines.map(([a, b]) => ({ k: 'L', a, b })), ...selPrims(g.text, doc)];
  }
  if (e.type === 'insert') {
    const blk = doc.blocks[e.name];
    if (!blk || depth > 20) return [];
    const m = insertMatrix(e, doc);
    const all = [];
    for (const c of blk.entities) all.push(...selPrims(c, doc, depth + 1));
    return transformPrims(all, m);
  }
  return prims(e, doc, depth);
}

// ---------- BBox ----------
export function bbox(e, doc, depth = 0) {
  switch (e.type) {
    case 'point':
      return { minX: e.p.x, minY: e.p.y, maxX: e.p.x, maxY: e.p.y };
    case 'text':
      return G.bboxOfPts(textCorners(e));
    case 'circle':
      return { minX: e.c.x - e.r, minY: e.c.y - e.r, maxX: e.c.x + e.r, maxY: e.c.y + e.r };
    case 'line':
      return G.bboxOfPts([e.p1, e.p2]);
    case 'insert': {
      const blk = doc.blocks[e.name];
      if (!blk || depth > 20) return { minX: e.p.x, minY: e.p.y, maxX: e.p.x, maxY: e.p.y };
      const bb = blockBBox(blk, doc, depth);
      return bb ? G.transformBBox(insertMatrix(e, doc), bb) : { minX: e.p.x, minY: e.p.y, maxX: e.p.x, maxY: e.p.y };
    }
    case 'dim': {
      const g = dimGeometry(e, doc);
      let bb = G.bboxOfPts(g.lines.flat());
      return G.bboxUnion(bb, bbox(g.text, doc));
    }
    default: {
      let bb = null;
      for (const pr of prims(e, doc, depth)) bb = G.bboxUnion(bb, G.primBBox(pr));
      return bb;
    }
  }
}

// ---------- Hit test ----------
function pointInPoly(p, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

export function hit(e, p, tol, doc, depth = 0) {
  const bb = bbox(e, doc, depth);
  if (!bb || p.x < bb.minX - tol || p.x > bb.maxX + tol || p.y < bb.minY - tol || p.y > bb.maxY + tol) return false;
  switch (e.type) {
    case 'point':
      return G.dist(p, e.p) <= tol;
    case 'text': {
      const c = textCorners(e);
      if (pointInPoly(p, c)) return true;
      return [0, 1, 2, 3].some((i) => G.distToPrim({ k: 'L', a: c[i], b: c[(i + 1) % 4] }, p) <= tol);
    }
    case 'insert': {
      const blk = doc.blocks[e.name];
      if (!blk || depth > 20) return false;
      const m = insertMatrix(e, doc);
      const inv = M.invert(m);
      const lp = M.apply(inv, p);
      const sc = Math.max(1e-12, Math.min(Math.abs(e.sx ?? 1), Math.abs(e.sy ?? 1)));
      return blk.entities.some((c) => hit(c, lp, tol / sc, doc, depth + 1));
    }
    case 'hatch':
      return pointInLoops(p, e.loops) || hatchPrims(e).some((pr) => G.distToPrim(pr, p) <= tol);
    case 'dim': {
      const g = dimGeometry(e, doc);
      if (hit(g.text, p, tol, doc)) return true;
      return g.lines.some(([a, b]) => G.distToPrim({ k: 'L', a, b }, p) <= tol);
    }
    default:
      return prims(e, doc, depth).some((pr) => G.distToPrim(pr, p) <= tol);
  }
}

export function distTo(e, p, doc) {
  if (e.type === 'text' || e.type === 'point') return G.dist(p, e.p);
  const ps = prims(e, doc);
  let best = Infinity;
  for (const pr of ps) best = Math.min(best, G.distToPrim(pr, p));
  return best;
}

export function inWindow(e, r, doc) {
  const bb = bbox(e, doc);
  return !!bb && G.bboxInside(bb, r);
}

export function crossesWindow(e, r, doc) {
  const bb = bbox(e, doc);
  if (!bb || !G.bboxOverlap(bb, r)) return false;
  if (G.bboxInside(bb, r)) return true;
  if (e.type === 'text' && pointInPoly({ x: r.minX, y: r.minY }, textCorners(e))) return true;
  return selPrims(e, doc).some((pr) => G.primTouchesRect(pr, r));
}

// ---------- Điểm bắt (OSNAP) ----------
export function snapPoints(e, doc, depth = 0) {
  const out = [];
  const add = (p, kind) => out.push({ p, kind });
  switch (e.type) {
    case 'line':
      add(e.p1, 'end'); add(e.p2, 'end'); add(G.mid(e.p1, e.p2), 'mid');
      break;
    case 'circle':
      add(e.c, 'cen');
      for (let k = 0; k < 4; k++) add(G.polar(e.c, (k * Math.PI) / 2, e.r), 'quad');
      break;
    case 'arc': {
      const pr = prims(e, doc)[0];
      add(G.primPoint(pr, 0), 'end'); add(G.primPoint(pr, 1), 'end'); add(G.primPoint(pr, 0.5), 'mid'); add(e.c, 'cen');
      for (let k = 0; k < 4; k++) {
        const a = (k * Math.PI) / 2;
        if (G.angleInArc(a, e.a1, e.a2)) add(G.polar(e.c, a, e.r), 'quad');
      }
      break;
    }
    case 'pline': {
      e.pts.forEach((p) => add({ x: p.x, y: p.y }, 'end'));
      for (const pr of plinePrims(e)) {
        add(G.primMid(pr), 'mid');
        if (pr.k === 'A') add(pr.c, 'cen');
      }
      break;
    }
    case 'point':
      add(e.p, 'node');
      break;
    case 'text':
      add(e.p, 'ins');
      break;
    case 'dim': {
      const g = dimGeometry(e, doc);
      add(e.p1, 'node'); add(e.p2, 'node'); add(g.q1, 'end'); add(g.q2, 'end'); add(G.mid(g.q1, g.q2), 'mid');
      break;
    }
    case 'insert': {
      add(e.p, 'ins');
      const blk = doc.blocks[e.name];
      if (blk && depth < 20) {
        const m = insertMatrix(e, doc);
        const uni = M.isUniform(m);
        for (const c of blk.entities) {
          for (const s of snapPoints(c, doc, depth + 1)) {
            if (!uni && (s.kind === 'cen' || s.kind === 'quad')) continue;
            out.push({ p: M.apply(m, s.p), kind: s.kind });
          }
        }
      }
      break;
    }
  }
  return out;
}

// ---------- Biến đổi ----------
export function transformEntity(e, m, doc) {
  const ap = (p) => M.apply(m, p);
  const s = M.scaleOf(m);
  const refl = M.isReflect(m);
  switch (e.type) {
    case 'line':
      e.p1 = ap(e.p1); e.p2 = ap(e.p2);
      break;
    case 'circle':
      e.c = ap(e.c); e.r *= s;
      break;
    case 'arc': {
      const a1 = M.mapAngle(m, e.a1), a2 = M.mapAngle(m, e.a2);
      e.c = ap(e.c); e.r *= s;
      if (refl) { e.a1 = G.normAng(a2); e.a2 = G.normAng(a1); }
      else { e.a1 = G.normAng(a1); e.a2 = G.normAng(a2); }
      break;
    }
    case 'pline':
      e.pts = e.pts.map((p) => ({ ...ap(p), b: refl ? -(p.b || 0) : p.b || 0 }));
      break;
    case 'point':
      e.p = ap(e.p);
      break;
    case 'text': {
      if (!refl) {
        e.p = ap(e.p);
        e.rot = M.mapAngle(m, e.rot || 0);
        e.h *= s;
      } else {
        // MIRRTEXT = 0: giữ chữ đọc được, lấy đối xứng tâm khung chữ
        const { box } = textLayout(e);
        const lc = { x: (box.x0 + box.x1) / 2, y: (box.y0 + box.y1) / 2 };
        const wc = M.apply(textMatrix(e), lc);
        const wc2 = ap(wc);
        let rot = M.mapAngle(m, e.rot || 0);
        if (Math.cos(rot) < -1e-9 || (Math.abs(Math.cos(rot)) <= 1e-9 && Math.sin(rot) < 0)) rot += Math.PI;
        e.rot = G.normAng(rot);
        e.h *= s;
        const { box: b2 } = textLayout(e);
        const lc2 = { x: (b2.x0 + b2.x1) / 2, y: (b2.y0 + b2.y1) / 2 };
        const off = M.applyVec(M.rotate({ x: 0, y: 0 }, e.rot), lc2);
        e.p = G.sub(wc2, off);
      }
      break;
    }
    case 'dim':
      e.p1 = ap(e.p1); e.p2 = ap(e.p2); e.d = ap(e.d);
      e.angle = M.mapAngle(m, e.angle);
      break;
    case 'hatch':
      e.loops = e.loops.map((l) => l.map((p) => ({ ...ap(p), b: refl ? -(p.b || 0) : p.b || 0 })));
      if (e.lines && e.lines.length) {
        e.lines = e.lines.map((f) => ({ a: M.mapAngle(m, f.a), base: ap(f.base), off: M.applyVec(m, f.off), dashes: f.dashes.map((d) => d * s) }));
      } else {
        e.scale = (e.scale || 1) * s;
        e.angle = M.mapAngle(m, e.angle || 0);
        if (e.origin) e.origin = ap(e.origin);
      }
      break;
    case 'insert': {
      const alpha = Math.atan2(m.b, m.a);
      e.p = ap(e.p);
      if (!refl) {
        e.rot = (e.rot || 0) + alpha;
        e.sx = (e.sx ?? 1) * s; e.sy = (e.sy ?? 1) * s;
      } else {
        e.rot = alpha - (e.rot || 0);
        e.sx = (e.sx ?? 1) * s; e.sy = -(e.sy ?? 1) * s;
      }
      e.rot = G.normAng(e.rot);
      break;
    }
  }
  return e;
}

export function cloneEntity(e) {
  return JSON.parse(JSON.stringify(e));
}

// ---------- Explode ----------
function primToEntity(pr, base) {
  if (pr.k === 'L') return { ...base, type: 'line', p1: G.clonePt(pr.a), p2: G.clonePt(pr.b) };
  if (Math.abs(pr.sw) >= TAU - 1e-9) return { ...base, type: 'circle', c: G.clonePt(pr.c), r: pr.r };
  const a1 = pr.sw > 0 ? pr.s : pr.s + pr.sw;
  return { ...base, type: 'arc', c: G.clonePt(pr.c), r: pr.r, a1: G.normAng(a1), a2: G.normAng(a1 + Math.abs(pr.sw)) };
}

export function explode(e, doc) {
  const base = { layer: e.layer, color: e.color ?? null, ltype: e.ltype ?? null };
  switch (e.type) {
    case 'pline':
      return plinePrims(e).map((pr) => primToEntity(pr, base));
    case 'hatch': {
      if (e.solid || e.pattern === 'SOLID') return e.loops.map((l) => ({ ...base, type: 'pline', closed: true, fill: true, pts: l.map((p) => ({ ...p })) }));
      return hatchSegments(e).map(([a, b]) => ({ ...base, type: 'line', p1: a, p2: b }));
    }
    case 'dim': {
      const g = dimGeometry(e, doc);
      const out = g.lines.map(([a, b]) => ({ ...base, type: 'line', p1: a, p2: b }));
      for (const poly of g.polys) out.push({ ...base, type: 'pline', closed: true, pts: poly.map((p) => ({ ...p, b: 0 })) });
      out.push({ ...base, ...g.text });
      return out;
    }
    case 'insert': {
      const blk = doc.blocks[e.name];
      if (!blk) return [];
      const m = insertMatrix(e, doc);
      const uni = M.isUniform(m);
      const out = [];
      for (const c0 of blk.entities) {
        const c = cloneEntity(c0);
        delete c.id;
        if (c.layer === '0') c.layer = e.layer;
        if (c.color === 0) c.color = e.color ?? null;
        if (!uni && (c.type === 'circle' || c.type === 'arc' || (c.type === 'pline' && c.pts.some((p) => p.b)))) {
          const segs = [];
          for (const pr of prims(c, doc)) segs.push(...(pr.k === 'A' ? arcToSegs(pr, 48) : [pr]));
          const pts = segs.map((s) => ({ ...M.apply(m, s.a), b: 0 }));
          const last = segs[segs.length - 1];
          const closed = c.type === 'circle' || (c.type === 'pline' && c.closed);
          if (!closed) pts.push({ ...M.apply(m, last.b), b: 0 });
          out.push({ type: 'pline', layer: c.layer, color: c.color ?? null, ltype: c.ltype ?? null, closed, pts });
          continue;
        }
        if (!uni && c.type === 'text') {
          const sx = Math.hypot(m.a, m.b), sy = Math.hypot(m.c, m.d);
          c.p = M.apply(m, c.p);
          c.rot = M.mapAngle(m, c.rot || 0);
          c.h *= sy;
          c.wf = (c.wf || 1) * (sx / sy);
          out.push(c);
          continue;
        }
        out.push(transformEntity(c, m, doc));
      }
      return out;
    }
    default:
      return null;
  }
}

// ---------- Grip ----------
export function grips(e, doc) {
  switch (e.type) {
    case 'line':
      return [e.p1, G.mid(e.p1, e.p2), e.p2];
    case 'circle':
      return [e.c, ...[0, 1, 2, 3].map((k) => G.polar(e.c, (k * Math.PI) / 2, e.r))];
    case 'arc': {
      const pr = prims(e, doc)[0];
      return [G.primPoint(pr, 0), G.primPoint(pr, 0.5), G.primPoint(pr, 1), e.c];
    }
    case 'pline':
      return e.pts.map((p) => ({ x: p.x, y: p.y }));
    case 'text':
    case 'point':
    case 'insert':
      return [e.p];
    case 'dim':
      return [e.p1, e.p2, e.d];
  }
  return [];
}

export function moveGrip(e, i, p, doc) {
  const g = grips(e, doc);
  switch (e.type) {
    case 'line':
      if (i === 0) e.p1 = p;
      else if (i === 2) e.p2 = p;
      else {
        const d = G.sub(p, g[1]);
        e.p1 = G.add(e.p1, d); e.p2 = G.add(e.p2, d);
      }
      break;
    case 'circle':
      if (i === 0) e.c = p;
      else e.r = Math.max(1e-6, G.dist(e.c, p));
      break;
    case 'arc': {
      if (i === 3) { e.c = p; break; }
      let [s, mdl, en] = g;
      if (i === 0) s = p;
      else if (i === 1) mdl = p;
      else en = p;
      const c = G.circleFrom3(s, mdl, en);
      if (!c) break;
      e.c = c.c; e.r = c.r;
      const b = G.bulgeFrom3(s, mdl, en);
      const a1 = G.angleTo(c.c, s), a2 = G.angleTo(c.c, en);
      if (b >= 0) { e.a1 = G.normAng(a1); e.a2 = G.normAng(a2); }
      else { e.a1 = G.normAng(a2); e.a2 = G.normAng(a1); }
      break;
    }
    case 'pline':
      e.pts[i] = { ...e.pts[i], x: p.x, y: p.y };
      break;
    case 'text':
    case 'point':
    case 'insert':
      e.p = p;
      break;
    case 'dim':
      if (i === 0) e.p1 = p;
      else if (i === 1) e.p2 = p;
      else e.d = p;
      break;
  }
}

// ---------- Offset ----------
function offsetPrim(pr, d) {
  // d > 0: lệch sang trái theo hướng đi
  if (pr.k === 'L') {
    const n = G.perpL(G.unit(G.sub(pr.b, pr.a)));
    return { k: 'L', a: G.add(pr.a, G.mul(n, d)), b: G.add(pr.b, G.mul(n, d)) };
  }
  const r = pr.sw > 0 ? pr.r - d : pr.r + d;
  if (r <= 1e-9) return null;
  return { k: 'A', c: pr.c, r, s: pr.s, sw: pr.sw };
}

function sideOfPrim(pr, p) {
  if (pr.k === 'L') return G.cross(G.sub(pr.b, pr.a), G.sub(p, pr.a)) >= 0 ? 1 : -1;
  const inside = G.dist(p, pr.c) < pr.r;
  return inside === pr.sw > 0 ? 1 : -1;
}

export function offsetEntity(e, dist, sidePt, doc) {
  const base = { type: e.type, layer: e.layer, color: e.color ?? null, ltype: e.ltype ?? null };
  switch (e.type) {
    case 'line': {
      const pr = prims(e, doc)[0];
      const o = offsetPrim(pr, dist * sideOfPrim(pr, sidePt));
      return { ...base, p1: o.a, p2: o.b };
    }
    case 'circle':
    case 'arc': {
      const inside = G.dist(sidePt, e.c) < e.r;
      const r = inside ? e.r - dist : e.r + dist;
      if (r <= 1e-9) return null;
      return e.type === 'circle' ? { ...base, c: { ...e.c }, r } : { ...base, c: { ...e.c }, r, a1: e.a1, a2: e.a2 };
    }
    case 'pline': {
      const ps = plinePrims(e);
      if (!ps.length) return null;
      let bi = 0, bd = Infinity;
      ps.forEach((pr, i) => {
        const dd = G.distToPrim(pr, sidePt);
        if (dd < bd) { bd = dd; bi = i; }
      });
      const sd = dist * sideOfPrim(ps[bi], sidePt);
      const os = ps.map((pr) => offsetPrim(pr, sd));
      if (os.some((o) => !o)) return null;
      const n = os.length;
      const joint = (a, b, orig) => {
        const pe = G.primPoint(a, 1);
        const xs = G.intersectPrims(a, b, true, true);
        if (!xs.length) return pe;
        let best = xs[0].p, bdist = Infinity;
        for (const x of xs) {
          const dd = G.dist(x.p, orig);
          if (dd < bdist) { bdist = dd; best = x.p; }
        }
        return best;
      };
      const verts = [];
      if (e.closed) {
        for (let i = 0; i < n; i++) verts.push(joint(os[(i - 1 + n) % n], os[i], G.primPoint(ps[i], 0)));
      } else {
        verts.push(G.primPoint(os[0], 0));
        for (let i = 1; i < n; i++) verts.push(joint(os[i - 1], os[i], G.primPoint(ps[i], 0)));
        verts.push(G.primPoint(os[n - 1], 1));
      }
      const pts = verts.map((v, i) => {
        const pr = os[i];
        let b = 0;
        if (pr && pr.k === 'A') {
          const nx = verts[(i + 1) % verts.length];
          const a1 = G.angleTo(pr.c, v), a2 = G.angleTo(pr.c, nx);
          let sw = pr.sw > 0 ? G.normAng(a2 - a1) : -G.normAng(a1 - a2);
          if (Math.abs(sw) < 1e-12) sw = pr.sw;
          b = Math.tan(sw / 4);
        }
        return { x: v.x, y: v.y, b };
      });
      return { ...base, closed: !!e.closed, pts };
    }
  }
  return null;
}

// ---------- Đường cong con theo tham số (dùng cho TRIM/BREAK) ----------
// tham số toàn cục s: với pline = chỉ số đoạn + t, với circle = góc/2π, line/arc = t
export function curveParam(e, p, doc) {
  const ps = prims(e, doc);
  let best = null;
  ps.forEach((pr, i) => {
    const c = G.closestOnPrim(pr, p);
    const d = G.dist(c.p, p);
    if (!best || d < best.d) best = { d, s: i + c.t };
  });
  return best ? best.s : 0;
}

export function curveLength(e) {
  if (e.type === 'pline') return e.closed ? e.pts.length : e.pts.length - 1;
  return 1;
}

export function isClosedCurve(e) {
  return e.type === 'circle' || (e.type === 'pline' && e.closed);
}

// Tạo đối tượng con từ s0 đến s1 (s0 < s1; với đường khép kín cho phép s1 > len để quấn vòng)
export function subCurve(e, s0, s1, doc) {
  const base = { layer: e.layer, color: e.color ?? null, ltype: e.ltype ?? null };
  if (s1 - s0 < 1e-9) return null;
  if (e.type === 'line') {
    const a = G.lerp(e.p1, e.p2, s0), b = G.lerp(e.p1, e.p2, s1);
    if (G.dist(a, b) < 1e-9) return null;
    return { ...base, type: 'line', p1: a, p2: b };
  }
  if (e.type === 'arc' || e.type === 'circle') {
    const s = e.type === 'arc' ? e.a1 : 0;
    const sw = e.type === 'arc' ? G.ccwSpan(e.a1, e.a2) : TAU;
    return { ...base, type: 'arc', c: { ...e.c }, r: e.r, a1: G.normAng(s + sw * s0), a2: G.normAng(s + sw * s1) };
  }
  if (e.type === 'pline') {
    const ps = plinePrims(e);
    const n = ps.length;
    const pts = [];
    const segPiece = (k, t0, t1) => {
      const pr = ps[((k % n) + n) % n];
      const a = G.primPoint(pr, t0);
      let b = 0;
      if (pr.k === 'A') b = Math.tan((pr.sw * (t1 - t0)) / 4);
      return { x: a.x, y: a.y, b };
    };
    let s = s0;
    while (s < s1 - 1e-9) {
      const k = Math.floor(s + 1e-12);
      const t0 = s - k;
      const end = Math.min(s1, k + 1);
      const t1 = end - k;
      if (t1 - t0 > 1e-9) pts.push(segPiece(k, t0, t1));
      s = end;
    }
    const kEnd = Math.ceil(s1 - 1e-12) - 1;
    const prE = ps[((kEnd % n) + n) % n];
    const tEnd = s1 - kEnd;
    const pe = G.primPoint(prE, tEnd);
    pts.push({ x: pe.x, y: pe.y, b: 0 });
    if (pts.length < 2) return null;
    return { ...base, type: 'pline', closed: false, pts };
  }
  return null;
}

// Giao của đối tượng e với tập đối tượng biên → danh sách tham số s
export function intersectionParams(e, edges, doc, extend = false) {
  const ps = prims(e, doc);
  const out = [];
  for (const ed of edges) {
    if (ed === e) continue;
    const eps = prims(ed, doc);
    ps.forEach((pr, i) => {
      for (const q of eps) {
        for (const x of G.intersectPrims(pr, q, extend, false)) out.push({ s: i + x.t, p: x.p });
      }
    });
  }
  // tự cắt của pline
  if (e.type === 'pline') {
    for (let i = 0; i < ps.length; i++)
      for (let j = i + 2; j < ps.length; j++) {
        if (e.closed && i === 0 && j === ps.length - 1) continue;
        for (const x of G.intersectPrims(ps[i], ps[j])) {
          out.push({ s: i + x.t, p: x.p });
          out.push({ s: j + x.u, p: x.p });
        }
      }
  }
  return out;
}

export function entityLength(e, doc) {
  return prims(e, doc).reduce((s, pr) => s + G.primLength(pr), 0);
}

export const TYPE_NAMES = {
  line: 'Line', circle: 'Circle', arc: 'Arc', pline: 'Polyline', text: 'Text', point: 'Point', dim: 'Dimension', insert: 'Block', hatch: 'Hatch',
};
