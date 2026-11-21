// Đọc / ghi DXF (ghi theo chuẩn R12 - AC1009 để tương thích rộng)
import * as G from './geom.js';
import { DEFAULT_LTYPES, DEFAULT_DIMSTYLE, dimGeometry, transformEntity, textLayout, rgbToAci, plinePrims } from './entities.js';
import { defaultLayer } from './document.js';
import { hatchSegments } from './hatch.js';
const { M } = G;
const D2R = Math.PI / 180;

// ================= ĐỌC =================
export function decodeDxfBytes(bytes) {
  if (typeof bytes === 'string') return bytes;
  const head = new TextDecoder('latin1').decode(bytes.subarray(0, Math.min(bytes.length, 20000)));
  const ver = /\$ACADVER\s*\r?\n\s*1\s*\r?\n\s*(AC\d+)/.exec(head);
  const cp = /\$DWGCODEPAGE\s*\r?\n\s*3\s*\r?\n\s*(\S+)/.exec(head);
  const verNum = ver ? parseInt(ver[1].slice(2), 10) : 0;
  if (verNum >= 1021) return new TextDecoder('utf-8').decode(bytes);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    let enc = 'windows-1252';
    if (cp) {
      const m = /(\d{3,4})$/.exec(cp[1]);
      if (m) enc = 'windows-' + m[1];
    }
    try {
      return new TextDecoder(enc).decode(bytes);
    } catch {
      return new TextDecoder('windows-1252').decode(bytes);
    }
  }
}

export function decodeDxfText(s) {
  if (!s) return '';
  s = s.replace(/\\U\+([0-9A-Fa-f]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
  s = s.replace(/\\M\+[0-9A-Fa-f]([0-9A-Fa-f]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
  s = s.replace(/%%[cC]/g, 'Ø').replace(/%%[dD]/g, '°').replace(/%%[pP]/g, '±').replace(/%%[uUoOkK]/g, '').replace(/%%%/g, '%');
  s = s.replace(/%%(\d{3})/g, (_, n) => String.fromCharCode(parseInt(n, 10)));
  return s;
}

export function stripMText(s) {
  s = decodeDxfText(s);
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '{' || ch === '}') continue;
    if (ch !== '\\') { out += ch; continue; }
    const n = s[i + 1];
    if (n === undefined) break;
    if (n === 'P') { out += '\n'; i++; continue; }
    if (n === '~') { out += ' '; i++; continue; }
    if (n === '\\' || n === '{' || n === '}') { out += n; i++; continue; }
    if ('LlOoKkNn'.includes(n)) { i++; continue; }
    if (n === 'S') {
      const j = s.indexOf(';', i);
      const body = s.slice(i + 2, j < 0 ? s.length : j);
      out += body.replace(/[\^#]/, '/');
      i = j < 0 ? s.length : j;
      continue;
    }
    // \A1; \fArial|b0; \H2.5x; \C1; \W0.8; \Q15; \T1.1; \p...;
    const j = s.indexOf(';', i);
    i = j < 0 ? s.length : j;
  }
  return out;
}

function readPairs(text) {
  const lines = text.split(/\r\n|\n|\r/);
  const pairs = [];
  for (let i = 0; i + 1 < lines.length; i += 2) {
    const code = parseInt(lines[i].trim(), 10);
    if (Number.isNaN(code)) { i--; continue; }
    let v = lines[i + 1];
    pairs.push([code, v]);
  }
  return pairs;
}

class Rec {
  constructor(type, g) {
    this.type = type;
    this.g = g;
  }
  str(code, def = '') {
    const p = this.g.find((x) => x[0] === code);
    return p ? p[1].trim() : def;
  }
  raw(code, def = '') {
    const p = this.g.find((x) => x[0] === code);
    return p ? p[1] : def;
  }
  num(code, def = 0) {
    const p = this.g.find((x) => x[0] === code);
    if (!p) return def;
    const n = parseFloat(p[1]);
    return Number.isNaN(n) ? def : n;
  }
  has(code) {
    return this.g.some((x) => x[0] === code);
  }
  pt(cx, def = { x: 0, y: 0 }) {
    if (!this.has(cx)) return def;
    return { x: this.num(cx), y: this.num(cx + 10) };
  }
  all(code) {
    return this.g.filter((x) => x[0] === code).map((x) => x[1]);
  }
}

function splitRecords(pairs, start, endName) {
  // trả về danh sách Rec từ start đến 0/endName
  const recs = [];
  let i = start;
  let cur = null;
  for (; i < pairs.length; i++) {
    const [c, v0] = pairs[i];
    const v = c === 0 ? v0.trim() : v0;
    if (c === 0) {
      if (cur) recs.push(cur);
      if (v === endName) { cur = null; break; }
      cur = new Rec(v, []);
    } else if (cur) cur.g.push([c, v]);
  }
  return { recs, next: i + 1 };
}

function commonProps(r) {
  const o = { layer: r.str(8, '0') || '0' };
  if (r.has(420)) {
    const tc = r.num(420) | 0;
    o.color = '#' + (tc & 0xffffff).toString(16).padStart(6, '0');
  } else if (r.has(62)) {
    const c = r.num(62) | 0;
    o.color = c === 256 ? null : c;
  } else o.color = null;
  const lt = r.str(6, '');
  o.ltype = lt && lt.toUpperCase() !== 'BYLAYER' ? lt.toUpperCase() : null;
  return o;
}

function ellipseToPline(r, base) {
  const c = r.pt(10), ax = r.pt(11), ratio = r.num(40, 1);
  let t0 = r.num(41, 0), t1 = r.num(42, Math.PI * 2);
  if (t1 <= t0) t1 += Math.PI * 2;
  const bx = { x: -ax.y * ratio, y: ax.x * ratio };
  const n = Math.max(8, Math.ceil(((t1 - t0) / (Math.PI * 2)) * 72));
  const pts = [];
  const full = Math.abs(t1 - t0 - Math.PI * 2) < 1e-6;
  for (let i = 0; i <= (full ? n - 1 : n); i++) {
    const t = t0 + ((t1 - t0) * i) / n;
    pts.push({ x: c.x + ax.x * Math.cos(t) + bx.x * Math.sin(t), y: c.y + ax.y * Math.cos(t) + bx.y * Math.sin(t), b: 0 });
  }
  return { ...base, type: 'pline', closed: full, pts };
}

function splineToPline(r, base) {
  const deg = r.num(71, 3) | 0;
  const knots = r.all(40).map(parseFloat);
  const xs = r.all(10).map(parseFloat), ys = r.all(20).map(parseFloat);
  const ctrl = xs.map((x, i) => ({ x, y: ys[i] }));
  const fx = r.all(11).map(parseFloat), fy = r.all(21).map(parseFloat);
  const closed = (r.num(70) & 1) === 1;
  if (ctrl.length > deg && knots.length === ctrl.length + deg + 1) {
    const pts = [];
    const a = knots[deg], b = knots[ctrl.length];
    const n = Math.max(16, ctrl.length * 12);
    for (let i = 0; i <= n; i++) {
      const t = a + ((b - a) * i) / n;
      pts.push({ ...deBoor(t, deg, ctrl, knots), b: 0 });
    }
    return { ...base, type: 'pline', closed: false, pts };
  }
  const pts = (fx.length ? fx.map((x, i) => ({ x, y: fy[i] })) : ctrl).map((p) => ({ ...p, b: 0 }));
  if (pts.length < 2) return null;
  return { ...base, type: 'pline', closed, pts };
}

function deBoor(t, p, ctrl, U) {
  const n = ctrl.length - 1;
  let k = p;
  while (k < n && t >= U[k + 1]) k++;
  const d = [];
  for (let j = 0; j <= p; j++) d.push({ ...ctrl[j + k - p] });
  for (let r = 1; r <= p; r++) {
    for (let j = p; j >= r; j--) {
      const den = U[j + 1 + k - r] - U[j + k - p];
      const al = den === 0 ? 0 : (t - U[j + k - p]) / den;
      d[j] = { x: (1 - al) * d[j - 1].x + al * d[j].x, y: (1 - al) * d[j - 1].y + al * d[j].y };
    }
  }
  return d[p];
}

function textFromRec(r, base, isAttrib = false) {
  const h = r.num(40, 2.5);
  let rot = r.num(50, 0) * D2R;
  let ha = r.num(72, 0) | 0;
  let va = r.num(isAttrib ? 74 : 73, 0) | 0;
  let p = r.pt(10);
  const p2 = r.has(11) ? r.pt(11) : null;
  let wf = r.num(41, 1) || 1;
  if (ha === 3 || ha === 5) {
    if (p2) rot = G.angleTo(p, p2);
    ha = 0; va = 0;
  } else if ((ha !== 0 || va !== 0) && p2) p = p2;
  return { ...base, type: 'text', p, h, rot, text: decodeDxfText(r.raw(1, '')), ha, va, wf };
}

function hatchFromRec(r, base) {
  // phân tích tuần tự các group code của HATCH
  const g = r.g;
  const h = { ...base, type: 'hatch', pattern: r.str(2, 'SOLID').toUpperCase(), solid: (r.num(70) | 0) === 1, loops: [], scale: 1, angle: 0, lines: [] };
  let i = g.findIndex((x) => x[0] === 91);
  if (i < 0) return null;
  const nLoops = parseInt(g[i][1], 10);
  i++;
  const num = (k) => parseFloat(g[k][1]);
  const next = (code) => {
    while (i < g.length && g[i][0] !== code) i++;
    return i < g.length ? g[i++] : null;
  };
  for (let L = 0; L < nLoops; L++) {
    const t = next(92);
    if (!t) break;
    const flag = parseInt(t[1], 10);
    const pts = [];
    if (flag & 2) {
      const hasB = parseInt(next(72)[1], 10);
      const closed = parseInt(next(73)[1], 10);
      const nv = parseInt(next(93)[1], 10);
      for (let v = 0; v < nv; v++) {
        const x = parseFloat(next(10)[1]);
        const y = parseFloat(next(20)[1]);
        let b = 0;
        if (hasB && g[i] && g[i][0] === 42) b = num(i++);
        pts.push({ x, y, b });
      }
      void closed;
    } else {
      const ne = parseInt(next(93)[1], 10);
      for (let k = 0; k < ne; k++) {
        const et = parseInt(next(72)[1], 10);
        if (et === 1) {
          const a = { x: parseFloat(next(10)[1]), y: parseFloat(next(20)[1]) };
          next(11); next(21);
          pts.push({ ...a, b: 0 });
        } else if (et === 2) {
          const c = { x: parseFloat(next(10)[1]), y: parseFloat(next(20)[1]) };
          const rad = parseFloat(next(40)[1]);
          let a1 = parseFloat(next(50)[1]) * D2R, a2 = parseFloat(next(51)[1]) * D2R;
          const ccw = parseInt(next(73)[1], 10);
          if (!ccw) { a1 = -a1; a2 = -a2; }
          let sw = ccw ? G.normAng(a2 - a1) : -G.normAng(a1 - a2);
          if (Math.abs(sw) < 1e-9) sw = ccw ? Math.PI * 2 : -Math.PI * 2;
          if (Math.abs(Math.abs(sw) - Math.PI * 2) < 1e-9) {
            // đường tròn: chia đôi
            const p0 = G.polar(c, a1, rad), p1 = G.polar(c, a1 + sw / 2, rad);
            pts.push({ ...p0, b: Math.tan(sw / 8) }, { ...p1, b: Math.tan(sw / 8) });
          } else pts.push({ ...G.polar(c, a1, rad), b: Math.tan(sw / 4) });
        } else if (et === 3) {
          // ellipse: xấp xỉ
          const c = { x: parseFloat(next(10)[1]), y: parseFloat(next(20)[1]) };
          const ax = { x: parseFloat(next(11)[1]), y: parseFloat(next(21)[1]) };
          const ratio = parseFloat(next(40)[1]);
          let t0 = parseFloat(next(50)[1]) * D2R, t1 = parseFloat(next(51)[1]) * D2R;
          const ccw = parseInt(next(73)[1], 10);
          if (t1 <= t0) t1 += Math.PI * 2;
          const bx = { x: -ax.y * ratio, y: ax.x * ratio };
          const n = 24;
          for (let s = 0; s < n; s++) {
            const tt = ccw ? t0 + ((t1 - t0) * s) / n : -(t0 + ((t1 - t0) * s) / n);
            pts.push({ x: c.x + ax.x * Math.cos(tt) + bx.x * Math.sin(tt), y: c.y + ax.y * Math.cos(tt) + bx.y * Math.sin(tt), b: 0 });
          }
        } else if (et === 4) {
          next(94);
          const nk = parseInt(next(95)[1], 10);
          const nc = parseInt(next(96)[1], 10);
          for (let k2 = 0; k2 < nk; k2++) next(40);
          for (let k2 = 0; k2 < nc; k2++) {
            const x = parseFloat(next(10)[1]);
            const y = parseFloat(next(20)[1]);
            pts.push({ x, y, b: 0 });
          }
        }
      }
    }
    if (pts.length >= 2) h.loops.push(pts);
  }
  // định nghĩa mẫu
  const ip = g.findIndex((x, k) => k >= i && x[0] === 78);
  if (r.has(52)) h.angle = r.num(52) * D2R;
  if (r.has(41)) h.scale = r.num(41) || 1;
  if (ip >= 0) {
    i = ip + 1;
    const nl = parseInt(g[ip][1], 10);
    for (let k = 0; k < nl; k++) {
      const a = parseFloat(next(53)[1]) * D2R;
      const bx = parseFloat(next(43)[1]), by = parseFloat(next(44)[1]);
      const ox = parseFloat(next(45)[1]), oy = parseFloat(next(46)[1]);
      const nd = parseInt(next(79)[1], 10);
      const dashes = [];
      for (let d = 0; d < nd; d++) dashes.push(parseFloat(next(49)[1]));
      h.lines.push({ a, base: { x: bx, y: by }, off: { x: ox, y: oy }, dashes });
    }
    h.abs = true; // các đường mẫu đã ở toạ độ thực
  }
  if (!h.loops.length) return null;
  return h;
}

export function parseDxf(input) {
  const text = decodeDxfBytes(input);
  const pairs = readPairs(text);
  const out = {
    entities: [],
    layers: [],
    blocks: {},
    ltypes: JSON.parse(JSON.stringify(DEFAULT_LTYPES)),
    header: {},
    dimstyle: { ...DEFAULT_DIMSTYLE },
  };
  let i = 0;
  while (i < pairs.length) {
    const [c, v] = pairs[i];
    if (c === 0 && v.trim() === 'SECTION') {
      const name = pairs[i + 1][1].trim();
      i += 2;
      if (name === 'HEADER') i = parseHeader(pairs, i, out);
      else if (name === 'TABLES') {
        const { recs, next } = splitRecords(pairs, i, 'ENDSEC');
        parseTables(recs, out);
        i = next;
      } else if (name === 'BLOCKS') {
        const { recs, next } = splitRecords(pairs, i, 'ENDSEC');
        parseBlocks(recs, out);
        i = next;
      } else if (name === 'ENTITIES') {
        const { recs, next } = splitRecords(pairs, i, 'ENDSEC');
        out.entities = convertRecords(recs, out);
        i = next;
      } else {
        while (i < pairs.length && !(pairs[i][0] === 0 && pairs[i][1].trim() === 'ENDSEC')) i++;
        i++;
      }
    } else i++;
  }
  if (!out.layers.find((l) => l.name === '0')) out.layers.unshift(defaultLayer('0'));
  // tạo layer còn thiếu
  const names = new Set(out.layers.map((l) => l.name.toUpperCase()));
  const visit = (list) => {
    for (const e of list) {
      if (!names.has(String(e.layer).toUpperCase())) {
        names.add(String(e.layer).toUpperCase());
        out.layers.push(defaultLayer(e.layer));
      }
    }
  };
  visit(out.entities);
  for (const b of Object.values(out.blocks)) visit(b.entities);
  // header -> dimstyle
  const hd = out.header;
  if (hd.$DIMSCALE) out.dimstyle.scale = hd.$DIMSCALE || 1;
  if (hd.$DIMTXT) out.dimstyle.txt = hd.$DIMTXT;
  if (hd.$DIMASZ) out.dimstyle.asz = hd.$DIMASZ;
  if (hd.$DIMTSZ > 0) { out.dimstyle.arrow = 'tick'; out.dimstyle.asz = hd.$DIMTSZ * 2; }
  else if (hd.$DIMTSZ === 0) out.dimstyle.arrow = 'closed';
  if (hd.$DIMEXO != null) out.dimstyle.exo = hd.$DIMEXO;
  if (hd.$DIMEXE != null) out.dimstyle.exe = hd.$DIMEXE;
  if (hd.$DIMGAP != null) out.dimstyle.gap = Math.abs(hd.$DIMGAP);
  if (hd.$DIMDEC != null) out.dimstyle.dec = hd.$DIMDEC;
  return out;
}

function parseHeader(pairs, i, out) {
  let cur = null;
  for (; i < pairs.length; i++) {
    const [c, v] = pairs[i];
    if (c === 0 && v.trim() === 'ENDSEC') return i + 1;
    if (c === 9) cur = v.trim();
    else if (cur && out.header[cur] === undefined) {
      const n = parseFloat(v);
      out.header[cur] = Number.isNaN(n) || c < 10 ? v.trim() : n;
    }
  }
  return i;
}

function parseTables(recs, out) {
  for (const r of recs) {
    if (r.type === 'LAYER') {
      const name = r.str(2);
      if (!name) continue;
      const color = r.num(62, 7) | 0;
      const flags = r.num(70, 0) | 0;
      const lw = r.has(370) ? r.num(370) : -3;
      out.layers.push({
        name,
        color: Math.abs(color) || 7,
        ltype: (r.str(6, 'CONTINUOUS') || 'CONTINUOUS').toUpperCase(),
        lw: lw >= 0 ? lw / 100 : -3,
        on: color >= 0,
        frozen: (flags & 1) === 1,
        locked: (flags & 4) === 4,
      });
    } else if (r.type === 'LTYPE') {
      const name = r.str(2).toUpperCase();
      if (!name || name === 'BYBLOCK' || name === 'BYLAYER') continue;
      const pat = r.all(49).map(parseFloat);
      out.ltypes[name] = { desc: r.str(3), pat };
    }
  }
}

function parseBlocks(recs, out) {
  let cur = null;
  let buf = [];
  for (const r of recs) {
    if (r.type === 'BLOCK') {
      cur = { name: r.str(2), base: r.pt(10), flags: r.num(70) | 0 };
      buf = [];
    } else if (r.type === 'ENDBLK') {
      if (cur && cur.name && !/^\*(MODEL|PAPER)_SPACE/i.test(cur.name)) {
        out.blocks[cur.name] = { name: cur.name, base: cur.base, entities: convertRecords(buf, out) };
      }
      cur = null;
    } else if (cur) buf.push(r);
  }
}

function convertRecords(recs, out) {
  const ents = [];
  for (let k = 0; k < recs.length; k++) {
    const r = recs[k];
    const base = commonProps(r);
    // bỏ đối tượng trong paper space
    if (r.num(67, 0) === 1) {
      if (r.type === 'POLYLINE' || (r.type === 'INSERT' && r.num(66) === 1)) {
        while (k < recs.length && recs[k].type !== 'SEQEND') k++;
      }
      continue;
    }
    let e = null;
    const z = r.has(230) ? r.num(230) : 1;
    switch (r.type) {
      case 'LINE':
        e = { ...base, type: 'line', p1: r.pt(10), p2: r.pt(11) };
        break;
      case 'CIRCLE':
        e = { ...base, type: 'circle', c: r.pt(10), r: r.num(40) };
        break;
      case 'ARC':
        e = { ...base, type: 'arc', c: r.pt(10), r: r.num(40), a1: G.normAng(r.num(50) * D2R), a2: G.normAng(r.num(51) * D2R) };
        break;
      case 'POINT':
        e = { ...base, type: 'point', p: r.pt(10) };
        break;
      case 'LWPOLYLINE': {
        const pts = [];
        for (const [c, v] of r.g) {
          if (c === 10) pts.push({ x: parseFloat(v), y: 0, b: 0 });
          else if (c === 20 && pts.length) pts[pts.length - 1].y = parseFloat(v);
          else if (c === 42 && pts.length) pts[pts.length - 1].b = parseFloat(v);
        }
        if (pts.length >= 2) e = { ...base, type: 'pline', closed: (r.num(70) & 1) === 1, pts };
        else if (pts.length === 1) e = { ...base, type: 'point', p: { x: pts[0].x, y: pts[0].y } };
        break;
      }
      case 'POLYLINE': {
        const flags = r.num(70) | 0;
        const pts = [];
        k++;
        while (k < recs.length && recs[k].type !== 'SEQEND') {
          const v = recs[k];
          if (v.type === 'VERTEX') {
            const vf = v.num(70) | 0;
            if (!(vf & 16) && !(vf & 128 && !(vf & 64))) pts.push({ ...v.pt(10), b: v.num(42, 0) });
          }
          k++;
        }
        if (flags & (16 | 64)) break; // lưới 3D / polyface
        if (pts.length >= 2) e = { ...base, type: 'pline', closed: (flags & 1) === 1, pts };
        break;
      }
      case 'TEXT':
        e = textFromRec(r, base);
        break;
      case 'ATTRIB':
        if (!(r.num(70) & 1)) e = textFromRec(r, base, true);
        break;
      case 'MTEXT': {
        const raw = r.all(3).join('') + r.raw(1, '');
        const att = r.num(71, 1) | 0;
        const col = (att - 1) % 3, row = Math.floor((att - 1) / 3);
        let rot = r.num(50, 0) * D2R;
        if (r.has(11)) rot = Math.atan2(r.num(21), r.num(11));
        e = { ...base, type: 'text', p: r.pt(10), h: r.num(40, 2.5), rot, text: stripMText(raw), ha: col, va: [3, 2, 1][row] ?? 3, wf: 1 };
        break;
      }
      case 'INSERT': {
        const name = r.str(2);
        e = { ...base, type: 'insert', name, p: r.pt(10), sx: r.num(41, 1), sy: r.num(42, 1), rot: r.num(50, 0) * D2R };
        if (r.num(66) === 1) {
          const atts = [];
          k++;
          while (k < recs.length && recs[k].type !== 'SEQEND') {
            if (recs[k].type === 'ATTRIB' && !(recs[k].num(70) & 1)) atts.push(textFromRec(recs[k], commonProps(recs[k]), true));
            k++;
          }
          if (z < 0) {
            ents.push(transformEntity(e, M.scale({ x: 0, y: 0 }, -1, 1)));
            e = null;
          }
          ents.push(...atts);
        }
        break;
      }
      case 'DIMENSION': {
        const t = (r.num(70) | 0) & 7;
        const blk = r.str(2);
        const p1 = r.pt(13), p2 = r.pt(14), d = r.pt(10);
        let txt = decodeDxfText(r.raw(1, ''));
        if (txt === '' || txt === '<>') txt = null;
        if ((t === 0 || t === 1) && r.has(13) && r.has(14)) {
          const angle = t === 1 ? G.angleTo(p1, p2) : r.num(50, 0) * D2R;
          e = { ...base, type: 'dim', kind: t === 1 ? 'aligned' : 'linear', p1, p2, d, angle, text: txt };
        } else if (blk) {
          e = { ...base, type: 'insert', name: blk, p: { x: 0, y: 0 }, sx: 1, sy: 1, rot: 0, dimBlock: true };
        }
        break;
      }
      case 'SOLID':
      case 'TRACE':
      case '3DFACE': {
        const a = r.pt(10), b = r.pt(11), c = r.pt(12), d = r.has(13) ? r.pt(13) : c;
        const pts = r.type === '3DFACE' ? [a, b, c, d] : [a, b, d, c];
        const uniq = pts.filter((p, idx) => idx === 0 || !G.samePt(p, pts[idx - 1]));
        e = { ...base, type: 'pline', closed: true, fill: r.type !== '3DFACE', pts: uniq.map((p) => ({ ...p, b: 0 })) };
        break;
      }
      case 'ELLIPSE':
        e = ellipseToPline(r, base);
        break;
      case 'SPLINE':
        e = splineToPline(r, base);
        break;
      case 'HATCH':
        e = hatchFromRec(r, base);
        break;
    }
    if (!e) continue;
    if (z < 0 && e.type !== 'dim' && e.type !== 'hatch') transformEntity(e, M.scale({ x: 0, y: 0 }, -1, 1));
    ents.push(e);
  }
  return ents;
}

// ================= GHI (R12) =================
function num(v) {
  if (!isFinite(v)) return '0';
  let s = (Math.abs(v) < 1e-12 ? 0 : v).toFixed(8);
  s = s.replace(/\.?0+$/, '');
  return s === '-0' ? '0' : s;
}

export function encodeDxfText(s) {
  let out = '';
  for (const ch of String(s)) {
    const c = ch.codePointAt(0);
    if (ch === 'Ø') out += '%%c';
    else if (ch === '°') out += '%%d';
    else if (ch === '±') out += '%%p';
    else if (c > 126) {
      if (c > 0xffff) out += '?';
      else out += '\\U+' + c.toString(16).toUpperCase().padStart(4, '0');
    } else out += ch;
  }
  return out;
}

class Writer {
  constructor() {
    this.parts = [];
  }
  g(code, v) {
    this.parts.push(String(code).padStart(3, ' '), typeof v === 'number' ? num(v) : String(v));
  }
  pt(code, p) {
    this.g(code, p.x);
    this.g(code + 10, p.y);
    this.g(code + 20, 0);
  }
  toString() {
    return this.parts.join('\r\n') + '\r\n';
  }
}

function aciForExport(c) {
  if (c == null) return null;
  if (typeof c === 'string') return rgbToAci(c);
  return c;
}

function writeCommon(w, e, type, layerOverride) {
  w.g(0, type);
  w.g(8, encodeDxfText(layerOverride ?? e.layer ?? '0'));
  if (e.ltype) w.g(6, e.ltype);
  const c = aciForExport(e.color);
  if (c != null) w.g(62, c);
}

function textEntities(e) {
  const lines = String(e.text).split('\n');
  if (lines.length === 1) return [e];
  const lay = textLayout(e);
  const m = M.mult(M.translate(e.p.x, e.p.y), M.rotate({ x: 0, y: 0 }, e.rot || 0));
  const ha = e.ha === 4 ? 1 : e.ha || 0;
  return lay.rows.map((row) => {
    const ax = ha === 1 ? row.x + row.w / 2 : ha === 2 ? row.x + row.w : row.x;
    return { ...e, text: row.text, p: M.apply(m, { x: ax, y: row.y }), ha, va: 0 };
  });
}

function writeEntity(w, e, doc, ctx) {
  switch (e.type) {
    case 'line':
      writeCommon(w, e, 'LINE');
      w.pt(10, e.p1);
      w.pt(11, e.p2);
      break;
    case 'circle':
      writeCommon(w, e, 'CIRCLE');
      w.pt(10, e.c);
      w.g(40, e.r);
      break;
    case 'arc':
      writeCommon(w, e, 'ARC');
      w.pt(10, e.c);
      w.g(40, e.r);
      w.g(50, G.deg(G.normAng(e.a1)));
      w.g(51, G.deg(G.normAng(e.a2)));
      break;
    case 'point':
      writeCommon(w, e, 'POINT');
      w.pt(10, e.p);
      break;
    case 'pline': {
      if (e.fill && e.closed && (e.pts.length === 3 || e.pts.length === 4) && e.pts.every((p) => !p.b)) {
        writeCommon(w, e, 'SOLID');
        const p = e.pts;
        w.pt(10, p[0]);
        w.pt(11, p[1]);
        w.pt(12, p.length === 4 ? p[3] : p[2]);
        w.pt(13, p[2]);
        break;
      }
      writeCommon(w, e, 'POLYLINE');
      w.g(66, 1);
      w.pt(10, { x: 0, y: 0 });
      w.g(70, e.closed ? 1 : 0);
      for (const p of e.pts) {
        w.g(0, 'VERTEX');
        w.g(8, encodeDxfText(e.layer || '0'));
        w.pt(10, p);
        if (p.b) w.g(42, p.b);
      }
      w.g(0, 'SEQEND');
      w.g(8, encodeDxfText(e.layer || '0'));
      break;
    }
    case 'text':
      for (const t of textEntities(e)) {
        writeCommon(w, t, 'TEXT');
        w.pt(10, t.p);
        w.g(40, t.h);
        w.g(1, encodeDxfText(t.text));
        if (t.rot) w.g(50, G.deg(G.normAng(t.rot)));
        if (t.wf && t.wf !== 1) w.g(41, t.wf);
        const ha = t.ha || 0, va = t.ha === 4 ? 0 : t.va || 0;
        if (ha) w.g(72, ha);
        if (ha || va) w.pt(11, t.p);
        if (va) w.g(73, va);
      }
      break;
    case 'insert':
      writeCommon(w, e, 'INSERT');
      w.g(2, encodeDxfText(ctx.blockName(e.name)));
      w.pt(10, e.p);
      if ((e.sx ?? 1) !== 1) w.g(41, e.sx);
      if ((e.sy ?? 1) !== 1) w.g(42, e.sy);
      if (e.rot) w.g(50, G.deg(G.normAng(e.rot)));
      break;
    case 'dim': {
      const name = ctx.dimBlock(e);
      const g = dimGeometry(e, doc);
      writeCommon(w, e, 'DIMENSION');
      w.g(2, name);
      w.pt(10, g.q2);
      w.pt(11, g.text.p);
      const aligned = Math.abs(Math.sin(e.angle - G.angleTo(e.p1, e.p2))) < 1e-9 && e.kind === 'aligned';
      w.g(70, (aligned ? 1 : 0) | 32);
      w.g(1, e.text ? encodeDxfText(e.text) : '');
      w.pt(13, e.p1);
      w.pt(14, e.p2);
      if (!aligned) w.g(50, G.deg(e.angle));
      break;
    }
    case 'hatch': {
      const name = ctx.hatchBlock(e);
      writeCommon(w, e, 'INSERT');
      w.g(2, name);
      w.pt(10, { x: 0, y: 0 });
      break;
    }
  }
}

// tam giác hoá đa giác đơn (ear clipping) để xuất hatch SOLID
function triangulate(pts) {
  const P = pts.slice();
  if (G.polyArea(P.map((p) => ({ ...p, b: 0 }))) < 0) P.reverse();
  const tris = [];
  const idx = P.map((_, i) => i);
  let guard = 0;
  while (idx.length > 3 && guard++ < 10000) {
    let cut = false;
    for (let i = 0; i < idx.length; i++) {
      const a = P[idx[(i - 1 + idx.length) % idx.length]], b = P[idx[i]], c = P[idx[(i + 1) % idx.length]];
      if (G.cross(G.sub(b, a), G.sub(c, b)) <= 0) continue;
      let inside = false;
      for (const j of idx) {
        const p = P[j];
        if (p === a || p === b || p === c) continue;
        const d1 = G.cross(G.sub(b, a), G.sub(p, a)), d2 = G.cross(G.sub(c, b), G.sub(p, b)), d3 = G.cross(G.sub(a, c), G.sub(p, c));
        if (d1 >= 0 && d2 >= 0 && d3 >= 0) { inside = true; break; }
      }
      if (inside) continue;
      tris.push([a, b, c]);
      idx.splice(i, 1);
      cut = true;
      break;
    }
    if (!cut) break;
  }
  if (idx.length === 3) tris.push(idx.map((i) => P[i]));
  return tris;
}

function loopToPoints(loop) {
  const ps = plinePrims({ pts: loop, closed: true });
  const out = [];
  for (const pr of ps) {
    if (pr.k === 'L') out.push(pr.a);
    else {
      const n = Math.max(4, Math.ceil(Math.abs(pr.sw) / (Math.PI / 16)));
      for (let i = 0; i < n; i++) out.push(G.primPoint(pr, i / n));
    }
  }
  return out;
}

export function writeDxf(doc) {
  const w = new Writer();
  const extraBlocks = [];
  const usedNames = new Set(Object.keys(doc.blocks));
  const renamed = {};
  const ctx = {
    blockName(n) {
      if (!n.startsWith('*')) return n;
      if (!renamed[n]) {
        let k = 1, nn;
        do nn = 'A$' + n.slice(1) + (k > 1 ? '_' + k : ''); while (usedNames.has(nn) && ++k);
        usedNames.add(nn);
        renamed[n] = nn;
      }
      return renamed[n];
    },
    dimN: 0,
    dimBlock(e) {
      const name = '*D' + ++this.dimN;
      const g = dimGeometry(e, doc);
      const ents = g.lines.map(([a, b]) => ({ type: 'line', layer: '0', color: 0, p1: a, p2: b }));
      for (const poly of g.polys) ents.push({ type: 'pline', layer: '0', color: 0, closed: true, fill: true, pts: poly.map((p) => ({ ...p, b: 0 })) });
      ents.push({ ...g.text, layer: '0', color: 0 });
      ents.push({ type: 'point', layer: 'DEFPOINTS', color: null, p: e.p1 }, { type: 'point', layer: 'DEFPOINTS', color: null, p: e.p2 });
      extraBlocks.push({ name, flags: 1, base: { x: 0, y: 0 }, entities: ents });
      return name;
    },
    hatchN: 0,
    hatchBlock(h) {
      let name;
      do name = 'HATCH$' + ++this.hatchN; while (usedNames.has(name));
      usedNames.add(name);
      const ents = [];
      if (h.solid || h.pattern === 'SOLID') {
        for (const loop of h.loops) {
          for (const t of triangulate(loopToPoints(loop))) {
            ents.push({ type: 'pline', layer: '0', color: 0, closed: true, fill: true, pts: t.map((p) => ({ ...p, b: 0 })) });
          }
        }
      } else {
        for (const [a, b] of hatchSegments(h)) ents.push({ type: 'line', layer: '0', color: 0, p1: a, p2: b });
      }
      extraBlocks.push({ name, flags: 0, base: { x: 0, y: 0 }, entities: ents });
      return name;
    },
  };

  // dựng block phụ trước để ghi vào BLOCKS
  const entW = new Writer();
  for (const e of doc.entities) writeEntity(entW, e, doc, ctx);
  const blkW = new Writer();
  const writeBlock = (name, flags, base, ents) => {
    blkW.g(0, 'BLOCK');
    blkW.g(8, '0');
    blkW.g(2, encodeDxfText(name));
    blkW.g(70, flags);
    blkW.pt(10, base);
    blkW.g(3, encodeDxfText(name));
    for (const e of ents) writeEntity(blkW, e, doc, ctx);
    blkW.g(0, 'ENDBLK');
    blkW.g(8, '0');
  };
  for (const b of Object.values(doc.blocks)) writeBlock(ctx.blockName(b.name), 0, b.base, b.entities);
  for (let i = 0; i < extraBlocks.length; i++) {
    const b = extraBlocks[i];
    writeBlock(b.name, b.flags, b.base, b.entities);
  }

  // HEADER
  const ds = doc.dimstyle;
  w.g(0, 'SECTION');
  w.g(2, 'HEADER');
  w.g(9, '$ACADVER');
  w.g(1, 'AC1009');
  w.g(9, '$INSBASE');
  w.pt(10, { x: 0, y: 0 });
  w.g(9, '$LTSCALE');
  w.g(40, doc.settings.ltscale || 1);
  w.g(9, '$DIMSCALE');
  w.g(40, ds.scale || 1);
  w.g(9, '$DIMTXT');
  w.g(40, ds.txt);
  w.g(9, '$DIMASZ');
  w.g(40, ds.asz);
  w.g(9, '$DIMTSZ');
  w.g(40, ds.arrow === 'tick' ? ds.asz / 2 : 0);
  w.g(9, '$DIMEXO');
  w.g(40, ds.exo);
  w.g(9, '$DIMEXE');
  w.g(40, ds.exe);
  w.g(9, '$DIMGAP');
  w.g(40, ds.gap);
  w.g(9, '$DIMTAD');
  w.g(70, 1);
  w.g(9, '$DIMTIH');
  w.g(70, 0);
  w.g(9, '$DIMTOH');
  w.g(70, 0);
  w.g(0, 'ENDSEC');

  // TABLES
  w.g(0, 'SECTION');
  w.g(2, 'TABLES');
  const ltNames = Object.keys(doc.ltypes).filter((n) => n !== 'BYLAYER' && n !== 'BYBLOCK');
  w.g(0, 'TABLE');
  w.g(2, 'LTYPE');
  w.g(70, ltNames.length);
  for (const n of ltNames) {
    const lt = doc.ltypes[n];
    w.g(0, 'LTYPE');
    w.g(2, n);
    w.g(70, 0);
    w.g(3, lt.desc || '');
    w.g(72, 65);
    w.g(73, lt.pat.length);
    w.g(40, lt.pat.reduce((s, x) => s + Math.abs(x), 0));
    for (const d of lt.pat) w.g(49, d);
  }
  w.g(0, 'ENDTAB');
  const layers = [...doc.layers];
  if (!layers.find((l) => l.name.toUpperCase() === 'DEFPOINTS') && ctx.dimN) layers.push({ ...defaultLayer('DEFPOINTS') });
  w.g(0, 'TABLE');
  w.g(2, 'LAYER');
  w.g(70, layers.length);
  for (const l of layers) {
    w.g(0, 'LAYER');
    w.g(2, encodeDxfText(l.name));
    w.g(70, (l.frozen ? 1 : 0) | (l.locked ? 4 : 0));
    w.g(62, (l.on ? 1 : -1) * (l.color || 7));
    w.g(6, ltNames.includes(String(l.ltype).toUpperCase()) ? String(l.ltype).toUpperCase() : 'CONTINUOUS');
  }
  w.g(0, 'ENDTAB');
  w.g(0, 'TABLE');
  w.g(2, 'STYLE');
  w.g(70, 1);
  w.g(0, 'STYLE');
  w.g(2, 'STANDARD');
  w.g(70, 0);
  w.g(40, 0);
  w.g(41, 1);
  w.g(50, 0);
  w.g(71, 0);
  w.g(42, 2.5);
  w.g(3, 'txt');
  w.g(4, '');
  w.g(0, 'ENDTAB');
  w.g(0, 'ENDSEC');

  w.g(0, 'SECTION');
  w.g(2, 'BLOCKS');
  w.parts.push(...blkW.parts);
  w.g(0, 'ENDSEC');

  w.g(0, 'SECTION');
  w.g(2, 'ENTITIES');
  w.parts.push(...entW.parts);
  w.g(0, 'ENDSEC');
  w.g(0, 'EOF');
  return w.toString();
}
