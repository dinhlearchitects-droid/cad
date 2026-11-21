// Tài liệu bản vẽ + undo/redo
import { DEFAULT_LTYPES, DEFAULT_DIMSTYLE, invalidateBlock, aciToRgb } from './entities.js';

export function defaultLayer(name = '0') {
  return { name, color: 7, ltype: 'CONTINUOUS', lw: -3, on: true, frozen: false, locked: false };
}

export class Doc {
  constructor() {
    this.reset();
  }

  reset() {
    this.entities = [];
    this.layers = [defaultLayer('0')];
    this.blocks = {};
    this.ltypes = JSON.parse(JSON.stringify(DEFAULT_LTYPES));
    this.dimstyle = { ...DEFAULT_DIMSTYLE };
    this.settings = { ltscale: 1, textHeight: 250, pdmode: 0 };
    this.currentLayer = '0';
    this.nextId = 1;
    this.undoStack = [];
    this.redoStack = [];
    this.dirty = false;
    this.version = 0;
  }

  newId() {
    return this.nextId++;
  }

  add(e) {
    if (!e.id) e.id = this.newId();
    if (!e.layer) e.layer = this.currentLayer;
    if (e.color === undefined) e.color = null;
    if (e.ltype === undefined) e.ltype = null;
    this.entities.push(e);
    this.touch();
    return e;
  }

  remove(ids) {
    const set = new Set(ids);
    this.entities = this.entities.filter((e) => !set.has(e.id));
    this.touch();
  }

  replace(e, list) {
    const i = this.entities.indexOf(e);
    for (const n of list) {
      n.id = this.newId();
      if (!n.layer) n.layer = e.layer;
    }
    if (i >= 0) this.entities.splice(i, 1, ...list);
    else this.entities.push(...list);
    this.touch();
    return list;
  }

  byId(id) {
    return this.entities.find((e) => e.id === id);
  }

  touch() {
    this.dirty = true;
    this.version++;
  }

  layer(name) {
    return this.layers.find((l) => l.name.toUpperCase() === String(name).toUpperCase());
  }

  ensureLayer(name) {
    let l = this.layer(name);
    if (!l) {
      l = defaultLayer(name);
      this.layers.push(l);
    }
    return l;
  }

  layerOf(e) {
    return this.layer(e.layer) || this.layers[0];
  }

  isVisible(e) {
    const l = this.layer(e.layer);
    return !l || (l.on && !l.frozen);
  }

  isEditable(e) {
    const l = this.layer(e.layer);
    return !l || (l.on && !l.frozen && !l.locked);
  }

  // màu hiển thị của đối tượng (ACI -> hex)
  colorOf(e, parentColor = null) {
    let c = e.color;
    if (c === 0) c = parentColor ?? 7;
    if (c == null || c === 256) {
      const l = this.layer(e.layer);
      c = l ? l.color : 7;
      if (e.layer === '0' && parentColor != null) c = parentColor;
    }
    return typeof c === 'string' ? c : aciToRgb(Math.abs(c));
  }

  aciOf(e, parentColor = null) {
    let c = e.color;
    if (c === 0) c = parentColor ?? 7;
    if (c == null || c === 256) {
      const l = this.layer(e.layer);
      c = l ? l.color : 7;
      if (e.layer === '0' && parentColor != null) c = parentColor;
    }
    return typeof c === 'string' ? 7 : Math.abs(c);
  }

  ltypeOf(e, parentLt = null) {
    let lt = e.ltype;
    if (lt && lt.toUpperCase() === 'BYBLOCK') lt = parentLt;
    if (!lt || lt.toUpperCase() === 'BYLAYER') {
      const l = this.layer(e.layer);
      lt = l ? l.ltype : 'CONTINUOUS';
    }
    return (lt || 'CONTINUOUS').toUpperCase();
  }

  // ---- Undo ----
  snapshot() {
    return JSON.stringify({
      entities: this.entities,
      layers: this.layers,
      blocks: this.blocks,
      currentLayer: this.currentLayer,
      dimstyle: this.dimstyle,
      settings: this.settings,
    });
  }

  restore(s) {
    const o = JSON.parse(s);
    this.entities = o.entities;
    this.layers = o.layers;
    for (const b of Object.values(this.blocks)) invalidateBlock(b);
    this.blocks = o.blocks;
    this.currentLayer = o.currentLayer;
    this.dimstyle = o.dimstyle;
    this.settings = o.settings;
    this.touch();
  }

  beginUndo(label) {
    this.undoStack.push({ label, state: this.snapshot() });
    if (this.undoStack.length > 200) this.undoStack.shift();
    this.redoStack = [];
  }

  // huỷ mốc undo nếu lệnh không làm thay đổi gì
  dropUndoIfUnchanged() {
    const top = this.undoStack[this.undoStack.length - 1];
    if (top && top.state === this.snapshot()) this.undoStack.pop();
  }

  undo() {
    const top = this.undoStack.pop();
    if (!top) return null;
    this.redoStack.push({ label: top.label, state: this.snapshot() });
    this.restore(top.state);
    return top.label;
  }

  redo() {
    const top = this.redoStack.pop();
    if (!top) return null;
    this.undoStack.push({ label: top.label, state: this.snapshot() });
    this.restore(top.state);
    return top.label;
  }
}
