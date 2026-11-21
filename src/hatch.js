// Mẫu tô vật liệu (HATCH) và sinh đường mẫu cắt theo biên
import * as G from './geom.js';

// Định nghĩa theo dạng .pat: [góc, x0, y0, dx, dy, ...dash]
export const PATTERNS = {
  SOLID: { desc: 'Tô đặc', lines: [] },
  ANSI31: { desc: 'Gạch chéo 45° (ANSI31)', lines: [[45, 0, 0, 0, 3.175]] },
  ANSI32: { desc: 'Thép (ANSI32)', lines: [[45, 0, 0, 0, 9.525], [45, 4.49, 0, 0, 9.525]] },
  ANSI37: { desc: 'Lưới chéo (ANSI37)', lines: [[45, 0, 0, 0, 3.175], [135, 0, 0, 0, 3.175]] },
  LINE: { desc: 'Đường song song', lines: [[0, 0, 0, 0, 3.175]] },
  NET: { desc: 'Lưới vuông', lines: [[0, 0, 0, 0, 3.175], [90, 0, 0, 0, 3.175]] },
  DASH: { desc: 'Nét đứt', lines: [[0, 0, 0, 3.175, 3.175, 3.175, -3.175]] },
  BRICK: { desc: 'Gạch xây', lines: [[0, 0, 0, 0, 6.35], [90, 0, 0, 6.35, 6.35, 6.35, -6.35]] },
  'AR-B816': { desc: 'Gạch 200x400', lines: [[0, 0, 0, 0, 203.2], [90, 0, 0, 203.2, 203.2, 203.2, -203.2]] },
  SQUARE: { desc: 'Ô vuông nét đứt', lines: [[0, 0, 0, 0, 3.175, 3.175, -3.175], [90, 0, 0, 0, 3.175, 3.175, -3.175]] },
  DOTS: { desc: 'Chấm', lines: [[0, 0, 0, 0.79375, 1.5875, 0, -1.5875]] },
  EARTH: { desc: 'Đất', lines: [[0, 0, 0, 6.35, 6.35, 6.35, -6.35], [0, 0, 2.38125, 6.35, 6.35, 6.35, -6.35], [0, 0, 4.7625, 6.35, 6.35, 6.35, -6.35], [90, 0.79375, 5.55625, 6.35, 6.35, 6.35, -6.35], [90, 3.175, 5.55625, 6.35, 6.35, 6.35, -6.35], [90, 5.55625, 5.55625, 6.35, 6.35, 6.35, -6.35]] },
  HONEY: { desc: 'Tổ ong', lines: [[0, 0, 0, 4.7625, 2.74963, 3.175, -6.35], [120, 0, 0, 4.7625, 2.74963, 3.175, -6.35], [60, 3.175, 0, 4.7625, 2.74963, 3.175, -6.35]] },
};

// Chuyển định nghĩa .pat sang đường mẫu toạ độ thực
export function patternLines(name, scale = 1, angle = 0) {
  const def = PATTERNS[name];
  if (!def) return [];
  return def.lines.map(([a, x0, y0, dx, dy, ...dashes]) => {
    const la = G.rad(a) + angle;
    const base = { x: (x0 * Math.cos(angle) - y0 * Math.sin(angle)) * scale, y: (x0 * Math.sin(angle) + y0 * Math.cos(angle)) * scale };
    const off = { x: (dx * Math.cos(la) - dy * Math.sin(la)) * scale, y: (dx * Math.sin(la) + dy * Math.cos(la)) * scale };
    return { a: la, base, off, dashes: dashes.map((d) => d * scale) };
  });
}

export function loopPrims(loop) {
  const out = [];
  const n = loop.length;
  for (let i = 0; i < n; i++) {
    const p = loop[i], q = loop[(i + 1) % n];
    if (G.samePt(p, q, 1e-12)) continue;
    const b = p.b || 0;
    if (Math.abs(b) > 1e-10) {
      const a = G.bulgeArc(p, q, b);
      out.push({ k: 'A', c: a.c, r: a.r, s: a.s, sw: a.sw });
    } else out.push({ k: 'L', a: { x: p.x, y: p.y }, b: { x: q.x, y: q.y } });
  }
  return out;
}

export function hatchPrims(h) {
  const out = [];
  for (const l of h.loops) out.push(...loopPrims(l));
  return out;
}

export function hatchLines(h) {
  if (h.lines && h.lines.length) return h.lines;
  return patternLines(h.pattern, h.scale || 1, h.angle || 0);
}

const cache = new WeakMap();
const MAX_SEGS = 60000;

export function hatchSegments(h) {
  if (h.solid || h.pattern === 'SOLID') return [];
  const key = JSON.stringify([h.loops, h.lines, h.pattern, h.scale, h.angle]);
  const c = cache.get(h);
  if (c && c.key === key) return c.segs;
  const segs = computeSegments(h);
  cache.set(h, { key, segs });
  return segs;
}

function computeSegments(h) {
  const prims = hatchPrims(h);
  let bb = null;
  for (const p of prims) bb = G.bboxUnion(bb, G.primBBox(p));
  if (!bb) return [];
  const corners = [{ x: bb.minX, y: bb.minY }, { x: bb.maxX, y: bb.minY }, { x: bb.maxX, y: bb.maxY }, { x: bb.minX, y: bb.maxY }];
  const segs = [];
  for (const fam of hatchLines(h)) {
    const u = { x: Math.cos(fam.a), y: Math.sin(fam.a) };
    const n = G.perpL(u);
    const d = G.dot(fam.off, n);
    if (Math.abs(d) < 1e-9) continue;
    let vmin = Infinity, vmax = -Infinity;
    for (const c of corners) {
      const v = G.dot(G.sub(c, fam.base), n);
      vmin = Math.min(vmin, v);
      vmax = Math.max(vmax, v);
    }
    let k0 = Math.ceil(Math.min(vmin / d, vmax / d)), k1 = Math.floor(Math.max(vmin / d, vmax / d));
    if (k1 - k0 > 20000) return segs; // quá dày, bỏ qua
    const dashes = fam.dashes || [];
    const patLen = dashes.reduce((s, x) => s + Math.abs(x), 0);
    for (let k = k0; k <= k1; k++) {
      const o = G.add(fam.base, G.mul(fam.off, k));
      const line = { k: 'L', a: o, b: G.add(o, u) };
      const ts = [];
      for (const pr of prims) for (const x of G.intersectPrims(line, pr, true, false)) ts.push(x.t);
      ts.sort((a, b) => a - b);
      const uniq = [];
      for (const t of ts) if (!uniq.length || t - uniq[uniq.length - 1] > 1e-7) uniq.push(t);
      for (let i = 0; i + 1 < uniq.length; i += 2) {
        const t0 = uniq[i], t1 = uniq[i + 1];
        if (!dashes.length || patLen < 1e-9) {
          segs.push([G.add(o, G.mul(u, t0)), G.add(o, G.mul(u, t1))]);
        } else {
          let t = Math.floor(t0 / patLen) * patLen;
          let guard = 0;
          while (t < t1 && guard++ < 5000) {
            for (const dsh of dashes) {
              const L = Math.abs(dsh);
              if (dsh >= 0) {
                const a = Math.max(t, t0), b = Math.min(t + (L || 1e-3 * patLen), t1);
                if (b >= a && t + L >= t0) segs.push([G.add(o, G.mul(u, a)), G.add(o, G.mul(u, Math.max(b, a + 1e-6)))]);
              }
              t += L;
              if (t >= t1) break;
            }
          }
        }
        if (segs.length > MAX_SEGS) return segs;
      }
    }
  }
  return segs;
}

export function pointInLoops(p, loops) {
  // chẵn-lẻ với cung xấp xỉ
  let inside = false;
  for (const loop of loops) {
    const pts = [];
    for (const pr of loopPrims(loop)) {
      if (pr.k === 'L') pts.push(pr.a);
      else {
        const n = Math.max(4, Math.ceil(Math.abs(pr.sw) / (Math.PI / 12)));
        for (let i = 0; i < n; i++) pts.push(G.primPoint(pr, i / n));
      }
    }
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const a = pts[i], b = pts[j];
      if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
    }
  }
  return inside;
}

export function hatchArea(h) {
  let a = 0;
  h.loops.forEach((l, i) => {
    const others = h.loops.filter((_, j) => j !== i);
    const depth = others.filter((o) => pointInLoops(l[0], [o])).length;
    a += (depth % 2 ? -1 : 1) * Math.abs(G.polyArea(l, true));
  });
  return Math.abs(a);
}
