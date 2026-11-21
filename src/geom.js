// Hình học 2D cơ bản: vector, góc, cung, giao điểm, ma trận biến đổi.
export const EPS = 1e-9;
export const TAU = Math.PI * 2;

export const P = (x, y) => ({ x, y });
export const add = (a, b) => ({ x: a.x + b.x, y: a.y + b.y });
export const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y });
export const mul = (a, s) => ({ x: a.x * s, y: a.y * s });
export const dot = (a, b) => a.x * b.x + a.y * b.y;
export const cross = (a, b) => a.x * b.y - a.y * b.x;
export const len = (a) => Math.hypot(a.x, a.y);
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
export const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
export const angleOf = (v) => Math.atan2(v.y, v.x);
export const angleTo = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
export const polar = (p, ang, d) => ({ x: p.x + Math.cos(ang) * d, y: p.y + Math.sin(ang) * d });
export const perpL = (v) => ({ x: -v.y, y: v.x });
export const unit = (v) => {
  const l = len(v);
  return l < EPS ? { x: 0, y: 0 } : { x: v.x / l, y: v.y / l };
};
export const samePt = (a, b, tol = 1e-6) => Math.abs(a.x - b.x) <= tol && Math.abs(a.y - b.y) <= tol;
export const clonePt = (p) => ({ x: p.x, y: p.y });

export function normAng(a) {
  a = a % TAU;
  if (a < 0) a += TAU;
  return a;
}

// Góc quét CCW từ a1 tới a2, trong (0, 2π]
export function ccwSpan(a1, a2) {
  const s = normAng(a2 - a1);
  return s < 1e-12 ? TAU : s;
}

export function angleInArc(a, a1, a2, tol = 1e-9) {
  const span = ccwSpan(a1, a2);
  const d = normAng(a - a1);
  return d <= span + tol || d >= TAU - tol;
}

// Cung từ p1 tới p2 theo bulge b (b>0: CCW)
export function bulgeArc(p1, p2, b) {
  const d = dist(p1, p2);
  const u = unit(sub(p2, p1));
  const n = perpL(u);
  const m = mid(p1, p2);
  const off = ((1 - b * b) / (4 * b)) * d;
  const c = add(m, mul(n, off));
  const r = (d * (1 + b * b)) / (4 * Math.abs(b));
  const s = angleTo(c, p1);
  const sw = 4 * Math.atan(b);
  return { c, r, s, sw };
}

export function bulgeFrom3(p1, pm, p2) {
  // bulge của cung đi qua p1 -> pm -> p2
  const c = circleFrom3(p1, pm, p2);
  if (!c) return 0;
  const a1 = angleTo(c.c, p1), am = angleTo(c.c, pm), a2 = angleTo(c.c, p2);
  let sw = normAng(a2 - a1);
  if (!(normAng(am - a1) < sw)) sw = sw - TAU; // đi CW
  return Math.tan(sw / 4);
}

export function circleFrom3(a, b, c) {
  const d = 2 * (a.x * (b.y - c.y) + b.x * (c.y - a.y) + c.x * (a.y - b.y));
  if (Math.abs(d) < EPS) return null;
  const a2 = a.x * a.x + a.y * a.y, b2 = b.x * b.x + b.y * b.y, c2 = c.x * c.x + c.y * c.y;
  const x = (a2 * (b.y - c.y) + b2 * (c.y - a.y) + c2 * (a.y - b.y)) / d;
  const y = (a2 * (c.x - b.x) + b2 * (a.x - c.x) + c2 * (b.x - a.x)) / d;
  const cc = { x, y };
  return { c: cc, r: dist(cc, a) };
}

// ---------- Primitive: đoạn thẳng L hoặc cung A (có hướng) ----------
// L: {k:'L', a, b}   A: {k:'A', c, r, s, sw}  (sw có dấu, + là CCW)
export function primPoint(pr, t) {
  if (pr.k === 'L') return lerp(pr.a, pr.b, t);
  return polar(pr.c, pr.s + pr.sw * t, pr.r);
}

export function primLength(pr) {
  return pr.k === 'L' ? dist(pr.a, pr.b) : Math.abs(pr.sw) * pr.r;
}

// tham số t của điểm p (giả định p nằm trên đường) — không giới hạn trong [0,1] đối với L
export function primParam(pr, p) {
  if (pr.k === 'L') {
    const d = sub(pr.b, pr.a);
    const l2 = dot(d, d);
    return l2 < EPS ? 0 : dot(sub(p, pr.a), d) / l2;
  }
  const ang = angleTo(pr.c, p);
  const d = pr.sw >= 0 ? normAng(ang - pr.s) : normAng(pr.s - ang);
  return d / Math.abs(pr.sw);
}

export function closestOnPrim(pr, p) {
  if (pr.k === 'L') {
    let t = primParam(pr, p);
    t = Math.max(0, Math.min(1, t));
    return { p: lerp(pr.a, pr.b, t), t };
  }
  const ang = angleTo(pr.c, p);
  let d = pr.sw >= 0 ? normAng(ang - pr.s) : normAng(pr.s - ang);
  const span = Math.abs(pr.sw);
  if (d > span) {
    // chọn đầu mút gần hơn
    const p0 = primPoint(pr, 0), p1 = primPoint(pr, 1);
    return dist(p, p0) <= dist(p, p1) ? { p: p0, t: 0 } : { p: p1, t: 1 };
  }
  const t = d / span;
  return { p: primPoint(pr, t), t };
}

export function distToPrim(pr, p) {
  return dist(p, closestOnPrim(pr, p).p);
}

export function primMid(pr) {
  return primPoint(pr, 0.5);
}

export function reversePrim(pr) {
  if (pr.k === 'L') return { k: 'L', a: pr.b, b: pr.a };
  return { k: 'A', c: pr.c, r: pr.r, s: pr.s + pr.sw, sw: -pr.sw };
}

// Giao đường thẳng vô hạn qua (a,b) với đường tròn (c,r) → các tham số t trên đường thẳng
function lineCircleT(a, b, c, r) {
  const d = sub(b, a);
  const f = sub(a, c);
  const A = dot(d, d);
  if (A < EPS) return [];
  const B = 2 * dot(f, d);
  const C = dot(f, f) - r * r;
  let disc = B * B - 4 * A * C;
  const tolDisc = 1e-9 * Math.max(1, B * B);
  if (disc < -tolDisc) return [];
  if (disc < tolDisc) return [-B / (2 * A)];
  disc = Math.sqrt(disc);
  return [(-B - disc) / (2 * A), (-B + disc) / (2 * A)];
}

function circleCirclePts(c1, r1, c2, r2) {
  const d = dist(c1, c2);
  if (d < EPS) return [];
  if (d > r1 + r2 + 1e-9 || d < Math.abs(r1 - r2) - 1e-9) return [];
  const a = (r1 * r1 - r2 * r2 + d * d) / (2 * d);
  const h2 = r1 * r1 - a * a;
  const h = h2 > 0 ? Math.sqrt(h2) : 0;
  const u = unit(sub(c2, c1));
  const m = add(c1, mul(u, a));
  if (h < 1e-9) return [m];
  const n = perpL(u);
  return [add(m, mul(n, h)), add(m, mul(n, -h))];
}

function inRange(t, ext, tol = 1e-9) {
  return ext || (t >= -tol && t <= 1 + tol);
}

// Giao 2 primitive. extP/extQ: cho phép kéo dài (đường thẳng vô hạn / cung thành đường tròn).
export function intersectPrims(P1, Q1, extP = false, extQ = false) {
  const out = [];
  if (P1.k === 'L' && Q1.k === 'L') {
    const r = sub(P1.b, P1.a), s = sub(Q1.b, Q1.a);
    const den = cross(r, s);
    if (Math.abs(den) < 1e-12 * Math.max(1, len(r) * len(s))) return out;
    const qp = sub(Q1.a, P1.a);
    const t = cross(qp, s) / den;
    const u = cross(qp, r) / den;
    if (inRange(t, extP) && inRange(u, extQ)) out.push({ p: lerp(P1.a, P1.b, t), t, u });
    return out;
  }
  if (P1.k === 'A' && Q1.k === 'L') {
    return intersectPrims(Q1, P1, extQ, extP).map((o) => ({ p: o.p, t: o.u, u: o.t }));
  }
  if (P1.k === 'L' && Q1.k === 'A') {
    for (const t of lineCircleT(P1.a, P1.b, Q1.c, Q1.r)) {
      if (!inRange(t, extP)) continue;
      const p = lerp(P1.a, P1.b, t);
      const u = arcParamExt(Q1, p);
      if (u === null && !extQ) continue;
      out.push({ p, t, u: u === null ? primParam(Q1, p) : u });
    }
    return out;
  }
  // A - A
  for (const p of circleCirclePts(P1.c, P1.r, Q1.c, Q1.r)) {
    const t = arcParamExt(P1, p);
    const u = arcParamExt(Q1, p);
    if ((t === null && !extP) || (u === null && !extQ)) continue;
    out.push({ p, t: t === null ? primParam(P1, p) : t, u: u === null ? primParam(Q1, p) : u });
  }
  return out;
}

// tham số trên cung nếu điểm nằm trong phạm vi cung, ngược lại null
function arcParamExt(pr, p) {
  const span = Math.abs(pr.sw);
  const ang = angleTo(pr.c, p);
  let d = pr.sw >= 0 ? normAng(ang - pr.s) : normAng(pr.s - ang);
  if (d > TAU - 1e-9) d = 0;
  if (span >= TAU - 1e-12) return d / span;
  if (d <= span + 1e-9) return Math.min(1, d / span);
  return null;
}

// ---------- Ma trận affine (x' = a x + c y + e, y' = b x + d y + f) ----------
export const M = {
  identity: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }),
  translate: (dx, dy) => ({ a: 1, b: 0, c: 0, d: 1, e: dx, f: dy }),
  rotate(c, ang) {
    const co = Math.cos(ang), si = Math.sin(ang);
    return { a: co, b: si, c: -si, d: co, e: c.x - co * c.x + si * c.y, f: c.y - si * c.x - co * c.y };
  },
  scale(c, s, sy = s) {
    return { a: s, b: 0, c: 0, d: sy, e: c.x - s * c.x, f: c.y - sy * c.y };
  },
  mirror(p1, p2) {
    const ang = angleTo(p1, p2);
    const co = Math.cos(2 * ang), si = Math.sin(2 * ang);
    // phản xạ qua đường đi qua gốc góc ang: [[cos2a, sin2a],[sin2a, -cos2a]]
    const L = { a: co, b: si, c: si, d: -co };
    return { ...L, e: p1.x - (L.a * p1.x + L.c * p1.y), f: p1.y - (L.b * p1.x + L.d * p1.y) };
  },
  // m1 sau m2: result(p) = m1(m2(p))
  mult(m1, m2) {
    return {
      a: m1.a * m2.a + m1.c * m2.b,
      b: m1.b * m2.a + m1.d * m2.b,
      c: m1.a * m2.c + m1.c * m2.d,
      d: m1.b * m2.c + m1.d * m2.d,
      e: m1.a * m2.e + m1.c * m2.f + m1.e,
      f: m1.b * m2.e + m1.d * m2.f + m1.f,
    };
  },
  invert(m) {
    const det = m.a * m.d - m.b * m.c;
    if (Math.abs(det) < 1e-20) return M.identity();
    const a = m.d / det, b = -m.b / det, c = -m.c / det, d = m.a / det;
    return { a, b, c, d, e: -(a * m.e + c * m.f), f: -(b * m.e + d * m.f) };
  },
  apply(m, p) {
    return { x: m.a * p.x + m.c * p.y + m.e, y: m.b * p.x + m.d * p.y + m.f };
  },
  applyVec(m, v) {
    return { x: m.a * v.x + m.c * v.y, y: m.b * v.x + m.d * v.y };
  },
  det: (m) => m.a * m.d - m.b * m.c,
  scaleOf: (m) => Math.sqrt(Math.abs(m.a * m.d - m.b * m.c)),
  isReflect: (m) => m.a * m.d - m.b * m.c < 0,
  mapAngle: (m, ang) => {
    const v = M.applyVec(m, { x: Math.cos(ang), y: Math.sin(ang) });
    return Math.atan2(v.y, v.x);
  },
  // hệ số tỉ lệ có đồng đều (similarity) không
  isUniform(m) {
    const sx = Math.hypot(m.a, m.b), sy = Math.hypot(m.c, m.d);
    return Math.abs(sx - sy) <= 1e-9 * Math.max(sx, sy) && Math.abs(m.a * m.c + m.b * m.d) <= 1e-9 * sx * sy;
  },
};

export function transformPrim(m, pr) {
  if (pr.k === 'L') return { k: 'L', a: M.apply(m, pr.a), b: M.apply(m, pr.b) };
  const c = M.apply(m, pr.c);
  const r = pr.r * M.scaleOf(m);
  const s = M.mapAngle(m, pr.s);
  const sw = M.isReflect(m) ? -pr.sw : pr.sw;
  return { k: 'A', c, r, s, sw };
}

export function bboxUnion(a, b) {
  if (!a) return b;
  if (!b) return a;
  return { minX: Math.min(a.minX, b.minX), minY: Math.min(a.minY, b.minY), maxX: Math.max(a.maxX, b.maxX), maxY: Math.max(a.maxY, b.maxY) };
}

export function bboxOfPts(pts) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return minX === Infinity ? null : { minX, minY, maxX, maxY };
}

export function primBBox(pr) {
  if (pr.k === 'L') return bboxOfPts([pr.a, pr.b]);
  const pts = [primPoint(pr, 0), primPoint(pr, 1)];
  const span = Math.abs(pr.sw);
  for (let k = 0; k < 4; k++) {
    const ang = (k * Math.PI) / 2;
    const d = pr.sw >= 0 ? normAng(ang - pr.s) : normAng(pr.s - ang);
    if (d <= span + 1e-12) pts.push(polar(pr.c, ang, pr.r));
  }
  return bboxOfPts(pts);
}

export function transformBBox(m, bb) {
  if (!bb) return null;
  return bboxOfPts([
    M.apply(m, { x: bb.minX, y: bb.minY }),
    M.apply(m, { x: bb.maxX, y: bb.minY }),
    M.apply(m, { x: bb.maxX, y: bb.maxY }),
    M.apply(m, { x: bb.minX, y: bb.maxY }),
  ]);
}

export function bboxOverlap(a, b) {
  return a.minX <= b.maxX && a.maxX >= b.minX && a.minY <= b.maxY && a.maxY >= b.minY;
}

export function bboxInside(inner, outer) {
  return inner.minX >= outer.minX && inner.maxX <= outer.maxX && inner.minY >= outer.minY && inner.maxY <= outer.maxY;
}

export function pointInRect(p, r) {
  return p.x >= r.minX && p.x <= r.maxX && p.y >= r.minY && p.y <= r.maxY;
}

// Primitive có cắt/nằm trong hình chữ nhật không
export function primTouchesRect(pr, r) {
  const p0 = primPoint(pr, 0);
  if (pointInRect(p0, r)) return true;
  const edges = [
    { k: 'L', a: { x: r.minX, y: r.minY }, b: { x: r.maxX, y: r.minY } },
    { k: 'L', a: { x: r.maxX, y: r.minY }, b: { x: r.maxX, y: r.maxY } },
    { k: 'L', a: { x: r.maxX, y: r.maxY }, b: { x: r.minX, y: r.maxY } },
    { k: 'L', a: { x: r.minX, y: r.maxY }, b: { x: r.minX, y: r.minY } },
  ];
  for (const e of edges) if (intersectPrims(pr, e).length) return true;
  return false;
}

// Diện tích có dấu của đa giác có bulge (CCW dương)
export function polyArea(pts, closed = true) {
  let a = 0;
  const n = pts.length;
  if (n < 2) return 0;
  const m = closed ? n : n - 1;
  for (let i = 0; i < m; i++) {
    const p = pts[i], q = pts[(i + 1) % n];
    a += cross(p, q) / 2;
    const b = p.b || 0;
    if (Math.abs(b) > 1e-12) {
      const arc = bulgeArc(p, q, b);
      const th = arc.sw;
      // diện tích phần viên phân
      a += (arc.r * arc.r * (th - Math.sin(th))) / 2;
    }
  }
  if (!closed && n > 2) {
    a += cross(pts[n - 1], pts[0]) / 2;
  }
  return a;
}

export function fmt(n, dec = 2) {
  if (!isFinite(n)) return String(n);
  const s = n.toFixed(dec);
  return s.includes('.') ? s.replace(/\.?0+$/, '') : s;
}

export const deg = (r) => (r * 180) / Math.PI;
export const rad = (d) => (d * Math.PI) / 180;
