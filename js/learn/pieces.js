/* Rune Match learning section: what stands on the wall.
     Tile    a block of stone, of any width, whose expression is made of tokens
     Label   words on the wall                 Slot   a box that is waiting for an answer
     Rule    a line across the wall            Link   a thin line from one thing to another
   What they are made of (stone, niches, frames): js/learn/stone.js.
   Everything is an Item: named values (x, y, w, opacity ...) that glide to where they are sent
   (js/motion.js). A new target takes over from wherever the value is, so a slide can be left half way
   through, forwards or backwards, and nothing jumps. Lengths are in board units.
   While the voice speaks of one thing the others fall back (fade): whole things, or some pieces of an expression. */
(function () {
  'use strict';
  var RM = window.RM, U = RM.util, L = RM.learn, M = RM.motion, D = M.DURATION, EZ = M.EASE;
  var DEPTH = L.DEPTH, FACE_Z = L.FACE_Z, PIC = L.pictures, flat = L.flat, nine = L.nine, sizeNine = L.sizeNine;

  /* ---------------- colours ----------------
     On the blocks everything is dark, on the wall it is light. A colour says something, and always the same: gold a number,
     teal a letter and what is the same or right, coral what is different or not right yet (slide 9).
     ink: an expression; pale: a number that does not count, just now; letter: a letter that does; words, line: words and
     lines on the wall; key: a name that is to be remembered; light: what glows; teal: a tick before a rule; change: the arrow
     on an answer that can still be changed. */
  var COLOR = L.COLOR = {
    ink: '#34190b', pale: '#bda681', change: '#8a5a26', letter: '#0a7a6b', words: '#fff5de', line: '#ffe0a0', key: '#ffd66b', light: '#ffdc8c',
    teal: '#a4f7e3', right: '#10a486', wrong: '#e23c26',
    pairs: ['#0fa796', '#f09a12', '#7c5ce6', '#ea4f7c']
  };
  var MARKS = { y: { box: '#ffc640', ink: '#3a2004' }, t: { box: '#168f7e', ink: '#ffffff' }, p: { box: '#e5603f', ink: '#ffffff' }, r: { box: '#d63f28', ink: '#ffffff' } };
  L.MARKS = MARKS;

  /* ---------------- values that glide ---------------- */
  var BACK = 0.74, FADE = 0.3;             // how much of a thing is gone when it has fallen back, and how many seconds that takes
  function Item(key) { this.key = key; this.v = {}; this.g = new THREE.Group(); this.dirty = true; this.far = this.farTo = 0; }
  L.Item = Item;
  var I = Item.prototype;
  /* Send values somewhere. o: dur, delay, ease (js/motion.js: to). */
  I.to = function (vals, o) { return M.to(this, vals, o); };
  I.set = function (vals) { return M.to(this, vals, { dur: 0 }); };
  /* Forget whatever is under way or waiting. */
  I.still = function () { return M.stop(this); };
  /* Fall back (1), or stand in full light again (0). now: at once. (It is not one of the values above: whatever stops or
     moves a thing leaves this alone, so that nothing is ever left half faded.) */
  I.fade = function (to, now) { this.farTo = to; if (now || M.calm()) this.far = to; this.dirty = true; return this; };
  /* How much of it is seen: 1 in full light. */
  I.seen = function () { var f = this.far; return 1 - BACK * f * f * (3 - 2 * f); };
  I.step = function (dt) {
    if (this.far !== this.farTo) { this.far = this.farTo > this.far ? Math.min(this.farTo, this.far + dt / FADE) : Math.max(this.farTo, this.far - dt / FADE); this.dirty = true; }
    if (this.dirty) { this.dirty = false; this.draw(); }
    if (this.tick) this.tick(dt);
  };
  I.draw = function () {};
  /* A little shake of the head: no. */
  I.shakeNo = function () { return M.shake(this, 0.07); };
  I.dispose = function () {
    this.still();
    if (this.g.parent) this.g.parent.remove(this.g);
    this.g.traverse(function (o) { if (o.geometry && o.geometry !== L.plane) o.geometry.dispose(); if (o.material) o.material.dispose(); });
  };

  // how an expression comes out of the stone (the value pop, 0 to 1): it grows to its size and becomes clear. (Its ease
  // goes past that size by 2 % and no more; at the gate itself the expressions spring as they always have, js/gate.js.)
  function popAt(t) { return { s: 0.6 + 0.4 * t, o: U.clamp(t * 1.5, 0, 1) }; }

  /* ---------------- a token on a block ---------------- */
  function Tok(a, tile) {
    Item.call(this, null);
    this.a = a; this.on = tile;
    var gl = this.gl = L.glyph(a);
    this.m = flat(gl.tex, tile.ink, 4);
    this.g.add(this.m);
    this.col = new THREE.Color(tile.ink); this.want = tile.ink; this.col0 = this.col.clone(); this.col1 = this.col.clone();
    this.v = { x: a.x, y: 0, s: 1, o: 1, c: 1 };
  }
  Tok.prototype = Object.create(I);
  Tok.prototype.color = function (c, dur) {
    if (this.want === c) return;
    this.want = c; this.col0.copy(this.col); this.col1.set(c); this.v.c = 0; this.to({ c: 1 }, { dur: dur === undefined ? D.NORMAL : dur, ease: EZ.EVEN });
  };
  Tok.prototype.draw = function () {
    var v = this.v, gl = this.gl, y = v.y;
    // on its way it swings out of the row, but not over the edge of its block: there the arc becomes flatter
    if (y && gl.top) { var b = this.on.v, half = b.h / b.fs / 2 - 0.05, room = Math.max(0.06, y > 0 ? half - gl.top : half + gl.foot); y = room * Math.tanh(y / room); }
    this.m.position.set(v.x + gl.dx * 1, y + gl.dy, 0);
    this.m.scale.set(gl.w * v.s, gl.h * v.s, 1);
    this.col.copy(this.col0).lerp(this.col1, U.clamp(v.c, 0, 1));
    this.shown = v.o;
  };

  /* ---------------- a block ----------------
     o: { e: expression, w, h, fs: type size in board units, seed: which piece of stone it is (its key, if nothing
          is said), skin: 'plate' for one that only shows something (js/learn/stone.js), answer: it stands in a box }
     Values of its own: gate (1: it lies in the light of the gate, 0: in that of the lesson); out: the coloured frame
     round it, shine: how much light that has; choice: the small arrow of an answer that can still be changed, low: where that
     is (0: at the right end, 1: under the expression). */
  function Tile(key, o) {
    Item.call(this, key);
    this.kind = 'tile';
    var h = o.h || 1.4;
    this.v = { x: 0, y: 0, z: 0, w: o.w || 2, h: h, fs: o.fs || h * 0.6, s: 1, sx: 0, rz: 0, ink: 1, pop: 1, dim: 0, lit: 0, out: 0, shine: 1, sel: 0, gate: o.gate ? 1 : 0, choice: 0, low: 0 };
    this.in = new THREE.Group(); this.g.add(this.in);
    this.stone = new L.Stone(this.in, o.seed || key, o.skin);
    this.shade = nine(PIC.glow(), '#0d0501', 0); this.g.add(this.shade);          // the shadow it throws on the wall
    this.glow = nine(PIC.glow(), COLOR.light, 0); this.glow.material.blending = THREE.AdditiveBlending; this.glow.position.z = 0.03;
    this.frame = L.Frame(COLOR.right, 2);
    this.text = new THREE.Group(); this.under = new THREE.Group();
    this.in.add(this.glow, this.frame, this.under, this.text);
    this.toks = []; this.old = []; this.marks = [];
    this.outC = null; this.ink = o.skin === 'plate' ? COLOR.words : COLOR.ink;
    this.expr = ''; this.answer = !!o.answer;
    if (o.e !== undefined) this.write(o.e, { quick: true });
  }
  Tile.prototype = Object.create(I);
  var P = Tile.prototype;

  /* Change the expression. What stays glides to its new place; a piece that is needed twice comes out of
     the one that is there; anything else springs up or fades away.
     o.hold: what of it has its place, but is not seen before bring() (see L.pick). */
  P.write = function (expr, o) {
    o = o || {};
    if (expr !== this.expr || !o.hold) this.bring('all', true);
    if (expr === this.expr) return this;
    var was = this.toks, now = L.parse(expr), used = [], self = this, dur = o.quick ? 0 : o.dur || D.REVEAL;
    this.expr = expr;
    this.em = L.setRow(now);
    this.lone = this.answer && now.every(function (a) { return a.k === 'var'; });      // letters alone in a box stand in its middle, not on the digits' line
    function glyphKind(k) { return k === 'var' ? 'v' : k === 'pow' ? 'p' : 'n'; }
    function same(a, b) { return a.t === b.t && glyphKind(a.k) === glyphKind(b.k); }
    var from = now.map(function () { return null; });
    // first the piece in the same role, then any piece that looks the same
    [function (a, b) { return same(a, b) && a.k === b.k && a.term === b.term && a.side === b.side; }, function (a, b) { return same(a, b) && a.side === b.side; }, same].forEach(function (fit) {
      now.forEach(function (a, i) {
        if (from[i]) return;
        for (var j = 0; j < was.length; j++) if (used.indexOf(j) < 0 && fit(a, was[j].a)) { from[i] = was[j]; used.push(j); return; }
      });
    });
    var hold = o.hold ? L.pick(now, o.hold) : [];
    this.toks = now.map(function (a, i) {
      var t = from[i], src = null;
      if (!t && hold.indexOf(i) >= 0) {
        t = new Tok(a, self); self.text.add(t.g); t.held = true; t.v.o = 0;
        t.src = was.filter(function (w) { return same(a, w.a); })[0] || null;
        return t;
      }
      if (!t) {
        t = new Tok(a, self); self.text.add(t.g);
        if (!o.quick) {
          was.forEach(function (w) { if (!src && same(a, w.a)) src = w; });
          if (src) { t.v.x = src.v.x; t.v.y = src.v.y; t.v.o = 1; } else { t.v.o = 0; t.v.s = 0.4; t.to({ o: 1 }, { dur: D.NORMAL, delay: dur * 0.55, ease: EZ.OUT }); t.to({ s: 1 }, { dur: D.SLOW, delay: dur * 0.55, ease: EZ.POP }); }
        }
      }
      var ox = t.a.x; t.a = a;
      if (o.quick || Math.abs(t.v.x - a.x) < 1e-4) { t.set({ x: a.x }); return t; }
      t.to({ x: a.x, y: 0 }, { dur: dur });
      // two pieces that change places pass each other above and below
      var crosses = was.some(function (w) { return w !== t && now.indexOf(w.a) >= 0 && (w.v.x - t.v.x) * (w.a.x - a.x) < 0; }) || (from[i] && was.some(function (w, j) { var n = from.indexOf(w); return n >= 0 && n !== i && (w.v.x - t.v.x) * (now[n].x - a.x) < 0; }));
      if (crosses || src) {
        var up = crosses ? (a.x > ox ? 0.62 : -0.5) : 0.42;
        t.to({ y: up }, { dur: dur / 2, ease: EZ.OUT }); t.to({ y: 0 }, { dur: dur / 2, delay: dur / 2, ease: EZ.IN });
      }
      return t;
    });
    was.forEach(function (w, j) { if (used.indexOf(j) < 0) { w.to({ o: 0, s: 0.8 }, { dur: o.quick ? 0 : D.FAST, ease: EZ.IN }); w.dead = o.quick ? 0 : D.NORMAL; self.old.push(w); } });
    this.unmark(null, o.quick);
    if (this.aim) this.look(this.aim);
    return this;
  };
  /* Now the pieces come that were held back: each out of the same piece that is there already, in an arc, or it springs up.
     quick: they simply are there. */
  P.bring = function (sel, quick) {
    var toks = this.toks;
    if (!toks.some(function (t) { return t.held; })) return this;
    L.pick(toks.map(function (t) { return t.a; }), sel).forEach(function (i) {
      var t = toks[i], src = t.src; if (!t.held) return;
      t.held = false; t.src = null;
      if (quick) { t.set({ x: t.a.x, y: 0, s: 1, o: 1 }); return; }
      if (!src || toks.indexOf(src) < 0) { t.set({ s: 0.4 }); t.to({ o: 1 }, { dur: D.FAST, ease: EZ.OUT }); t.to({ s: 1 }, { dur: D.SLOW, ease: EZ.POP }); return; }
      t.set({ x: src.v.x, y: src.v.y, o: 1 }); t.to({ x: t.a.x }, { dur: D.SLOW });
      t.to({ y: 0.42 }, { dur: D.SLOW / 2, ease: EZ.OUT }); t.to({ y: 0 }, { dur: D.SLOW / 2, delay: D.SLOW / 2, ease: EZ.IN });
    });
    return this;
  };
  /* Only this part of the expression stays in full light (see L.pick; nothing: all of it). What is pale already does not
     fall back any further. */
  P.look = function (sel) {
    var ids = sel ? L.pick(this.toks.map(function (t) { return t.a; }), sel) : null, pale = {};
    if (ids && !ids.length) ids = null;                                // (there is no such part: then all of it)
    this.aim = sel || null;
    this.marks.forEach(function (m) { if (m.dead === undefined && m.style === 'pale') m.ids.forEach(function (i) { pale[i] = 1; }); });
    this.toks.forEach(function (t, i) { t.fade(ids && ids.indexOf(i) < 0 && !pale[i] ? 1 : 0); });
    return this;
  };
  /* These pieces beat once: just now they are named. */
  P.beat = function (sel) {
    var toks = this.toks;
    L.pick(toks.map(function (t) { return t.a; }), sel || 'all').forEach(function (i) { if (!toks[i].held) toks[i].to({ s: 1.18 }, { dur: D.FAST, ease: EZ.OUT }).to({ s: 1 }, { dur: D.SLOW, delay: D.FAST, ease: EZ.INOUT }); });
    return this;
  };
  /* The room its expression takes, in board units, at type size fs. */
  P.need = function (fs) { return this.em * (fs || this.v.fs); };

  /* Light up part of the expression. sel: see L.pick. style: y gold, t teal, p coral, r red; or
     "pale" (it goes quiet) or "teal" (coloured letters, no box). */
  P.mark = function (sel, style, o) {
    o = o || {};
    var ids = L.pick(this.toks.map(function (t) { return t.a; }), sel), self = this, delay = o.delay || 0;
    if (!ids.length) return this;
    var id = sel + '|' + style;
    if (this.marks.some(function (m) { return m.id === id && !m.dead; })) return this;
    var S = MARKS[style], runs = [];
    ids.forEach(function (i) { var r = runs[runs.length - 1]; if (r && r[1] === i - 1) r[1] = i; else runs.push([i, i]); });
    var mark = { id: id, ids: ids, style: style, boxes: [] }, tail = this.toks.some(function (t) { return t.a.k === 'var' && /[gjpqy]/.test(t.a.t); }) ? 0.11 : 0;      // (all of a block's fields reach down as far as the tail of its letters)
    if (S) runs.forEach(function (r) {
      var a = self.toks[r[0]].a, b = self.toks[r[1]].a, m = nine(PIC.box(), S.box, 3), it = new Item(null);
      var x0 = a.x - 0.07, x1 = b.x + b.w + 0.07 + (b.k === 'var' ? 0.03 : 0), tall = false;
      for (var q = r[0]; q <= r[1]; q++) if (self.toks[q].a.k === 'pow') tall = true;
      it.x = (x0 + x1) / 2; it.w = x1 - x0; tall = tall && r[0] === r[1]; it.h = tall ? 0.66 : 1.06 + tail; it.y = tall ? 0.36 : 0.02 - tail / 2;
      it.v = { s: 0.7, o: 0 }; it.m = m; m.position.set(it.x, it.y, 0);
      it.draw = function () { sizeNine(m.geometry, it.w * it.v.s, it.h * it.v.s, 0.13, 0.27); };
      it.to({ o: 1 }, { dur: D.FAST, delay: delay, ease: EZ.OUT }); it.to({ s: 1 }, { dur: D.SLOW, delay: delay, ease: EZ.POP });
      self.under.add(m); mark.boxes.push(it);
    });
    this.marks.push(mark);
    var c = S ? S.ink : style === 'pale' ? COLOR.pale : style === 'teal' ? COLOR.letter : style;
    ids.forEach(function (i) { var t = self.toks[i]; if (delay) { t.later = { c: c, t: delay }; } else t.color(c); if (S && !o.calm) { t.to({ s: 1.08 }, { dur: D.FAST, delay: delay, ease: EZ.INOUT }); t.to({ s: 1 }, { dur: D.NORMAL, delay: delay + D.FAST, ease: EZ.INOUT }); } });
    return this;
  };
  P.unmark = function (sel, quick) {
    var self = this;
    this.marks.forEach(function (m) {
      if (m.dead !== undefined || (sel && m.id.split('|')[0] !== sel && m.id !== sel)) return;
      m.dead = quick ? 0 : D.NORMAL;
      m.boxes.forEach(function (b) { b.still().to({ o: 0, s: 0.9 }, { dur: quick ? 0 : D.FAST, ease: EZ.IN }); });
    });
    // letters take the colour of what still lights them, or go back to ink
    this.toks.forEach(function (t, i) {
      var c = self.ink;
      self.marks.forEach(function (m) { if (m.dead === undefined && m.ids.indexOf(i) >= 0) c = MARKS[m.style] ? MARKS[m.style].ink : m.style === 'pale' ? COLOR.pale : m.style === 'teal' ? COLOR.letter : m.style; });
      t.later = null; t.color(c, quick ? 0 : undefined);
    });
    return this;
  };

  /* The marks it should have, and no others: [[what, style], ...]. */
  P.setMarks = function (list, quick, lively) {
    var self = this, want = list.map(function (m) { return m[0] + '|' + m[1]; });
    this.marks.slice().forEach(function (m) { if (m.dead === undefined && want.indexOf(m.id) < 0) self.unmark(m.id, quick); });
    list.forEach(function (m) { self.mark(m[0], m[1], { calm: !lively }); });
    if (this.aim) this.look(this.aim);
    return this;
  };
  /* A coloured frame round the block (null takes it away). */
  P.outline = function (color, o) {
    if (color) { this.outC = color; this.frame.tint(color); }
    this.to({ out: color ? 1 : 0 }, Object.assign({ dur: D.NORMAL, ease: EZ.OUT }, o || {}));
    return this;
  };
  /* Where a run of tokens lies on the wall, for a block that comes out of this one. */
  P.spanOf = function (sel) {
    var self = this, ids = L.pick(this.toks.map(function (t) { return t.a; }), sel), a = this.toks[ids[0]], b = this.toks[ids[ids.length - 1]], fs = this.v.fs;
    if (!a) return { x: this.v.x, y: this.v.y, w: this.v.w, h: this.v.h };
    var x0 = a.a.x * fs, x1 = (b.a.x + b.a.w) * fs;
    return { x: self.v.x + (x0 + x1) / 2, y: this.v.y, w: x1 - x0, h: this.v.h };
  };
  P.pop = function (delay) { this.v.pop = 0; this.dirty = true; return this.to({ pop: 1 }, { dur: D.SLOW, delay: delay || 0, ease: EZ.POP }); };

  P.draw = function () {
    var v = this.v, w = Math.max(0.3, v.w), h = Math.max(0.3, v.h);
    if (this._w !== w || this._h !== h) {
      this._w = w; this._h = h;
      sizeNine(this.glow.geometry, w + 1.0, h + 1.0, 0.85, 0.42);
    }
    var seen = this.seen();
    this.stone.size(w, h, U.clamp(v.gate, 0, 1));
    this.frame.size(w, h, this.stone.r); this.frame.paint(U.clamp(v.out, 0, 1) * seen, v.shine);
    this.g.position.set(v.x + v.sx, v.y, v.z);
    this.in.scale.set(v.s, v.s, 1); this.in.rotation.z = v.rz;
    // (its shadow stays on the wall, falls further down the higher the block is, and gets softer; in a box and at the gate it has none)
    var off = Math.max(0, v.z), dark = this.answer || this.home ? 0 : 0.8 * U.clamp(1 + v.z / 0.25, 0, 1) * U.clamp(1.5 - off, 0, 1) * (1 - 0.35 * Math.min(1, off)) * U.clamp(1 - 1.6 * v.gate, 0, 1), soft = 1.05 + 0.5 * off, size = w + ',' + h + ',' + soft.toFixed(2);
    dark *= seen * seen;
    this.shade.visible = dark > 0.01;
    if (this.shade.visible) {
      if (this._shade !== size) { this._shade = size; sizeNine(this.shade.geometry, w * v.s + soft * 0.92, h * v.s + soft * 0.92, soft * 0.87, 0.42); }
      this.shade.position.set(0.03 + 0.10 * off, -0.13 - 0.28 * off, 0.02 - v.z); this.shade.material.opacity = dark;
    }
    // (a block shows more of its edge below: the middle of its face is a little higher than its own)
    var p = popAt(Math.max(0, v.pop)), fs = v.fs * p.s, up = 0.035 + (this.lone ? 0.11 * v.fs : 0);
    this.text.position.set(0, up, FACE_Z + 0.016); this.under.position.set(0, up, FACE_Z + 0.008); this.frame.position.z = FACE_Z + 0.004;
    this.text.scale.set(fs, fs, 1); this.under.scale.set(v.fs, v.fs, 1);
    this._ink = v.ink * (v.pop > 0 ? p.o : 0) * seen;
    var g = U.clamp(v.sel, 0, 1) * seen;
    this.stone.paint(1 - 0.45 * v.dim, v.lit, seen);
    this.glow.material.opacity = 0.9 * g; this.glow.visible = g > 0.01;

    if (this.arrow) {
      var there = U.clamp(v.choice, 0, 1), a = L.choiceAt(w, h, v.low > 0.5);
      this.arrow.material.opacity = there * v.ink * seen; this.arrow.visible = this.arrow.material.opacity > 0.004;
      this.arrow.position.set(a.x, a.y, FACE_Z + 0.016); this.arrow.scale.setScalar(a.s * (0.7 + 0.3 * there) * (1 + 0.25 * v.lit));
    }
    if (!this.badge) return;
    // the tick is uncovered from the left, the way it is written
    var on = v.ok || 0, r = U.clamp(h * 0.42, 0.34, 0.52), q = Math.max(0.001, v.tick || 0), uv = this.check.geometry.attributes.uv;
    this.badge.visible = on > 0.01; this.badge.position.x = w / 2 - r * 0.16; this.badge.position.y = h / 2 - r * 0.16; this.badge.scale.setScalar(Math.max(0.001, r * on));
    uv.setX(1, q); uv.setX(3, q); uv.needsUpdate = true;
    this.check.scale.set(0.66 * q, 0.66, 1); this.check.position.x = -0.33 * (1 - q);
    this.disc.material.opacity = this.check.material.opacity = U.clamp(on * 1.4, 0, 1) * v.ink * seen;
  };
  P.tick = function (dt) {
    var self = this, ink = this._ink === undefined ? 1 : this._ink, dimmed = 1 - 0.35 * this.v.dim;
    function paint(t) {
      if (t.later && (t.later.t -= dt) <= 0) { t.color(t.later.c); t.later = null; }
      t.step(dt); t.m.material.color.copy(t.col); t.m.material.opacity = U.clamp(t.v.o, 0, 1) * ink * dimmed * t.seen(); t.m.visible = t.m.material.opacity > 0.004;
    }
    this.toks.forEach(paint);
    if (this.old.length) this.old = this.old.filter(function (t) { t.dead -= dt; paint(t); if (t.dead <= 0) { t.dispose(); return false; } return true; });
    this.marks = this.marks.filter(function (m) {
      var t = self.toks[m.ids[0]], seen = t ? t.seen() : 1;
      m.boxes.forEach(function (b) { b.step(dt); b.m.material.opacity = U.clamp(b.v.o, 0, 1) * ink * dimmed * seen; });
      if (m.dead !== undefined && (m.dead -= dt) <= 0) { m.boxes.forEach(function (b) { self.under.remove(b.m); b.m.geometry.dispose(); b.m.material.dispose(); }); return false; }
      return true;
    });
  };
  /* Blocks push out of the wall and sink back into it, like the gate's. */
  P.enter = function (o) { return M.rise(this, DEPTH + 0.1, o); };
  P.leave = function (o) { return M.sink(this, DEPTH + 0.1, o); };
  /* Right: a small badge comes to the block's corner and its tick draws itself. (off: it goes away.) */
  P.good = function (off, delay) {
    if (off) { if (this.badge && this.v.ok) this.to({ ok: 0 }, { dur: D.FAST, ease: EZ.IN }); return this; }
    if (!this.badge) {
      this.badge = new THREE.Group(); this.badge.position.z = FACE_Z + 0.03; this.in.add(this.badge);
      this.disc = flat(PIC.disc(), '#ffffff', 5); this.check = flat(PIC.icon('tick'), '#eafff9', 6); this.check.geometry = new THREE.PlaneGeometry(1, 1); this.check.position.z = 0.003;
      this.badge.add(this.disc, this.check);
      this.v.ok = this.v.tick = 0;
    }
    this.to({ ok: 0, tick: 0 }, { dur: 0 }).to({ ok: 1 }, { dur: D.NORMAL, delay: delay || 0, ease: EZ.POP });
    return this.to({ tick: 1 }, { dur: D.NORMAL, delay: (delay || 0) + D.FAST, ease: EZ.OUT });
  };
  /* An answer from a list: it can still be changed (on), or not any more. As long as it can, there is a small arrow on it.
     What is written on it stands in the middle all the same (js/learn/stage.js: inside, offer). */
  P.choice = function (on, delay) {
    if (!this.arrow) {
      if (!on) return this;
      this.arrow = flat(PIC.icon('arrow'), COLOR.change, 4); this.in.add(this.arrow);
    }
    return this.to({ choice: on ? 1 : 0 }, { dur: on ? D.NORMAL : D.FAST, delay: delay || 0, ease: on ? EZ.OUT : EZ.IN });
  };
  /* Where that arrow is on a block of w x h, at the right end or (low) under the expression: x, y: its middle, from the
     block's, s: the size of its picture (0.71 of its width and 0.43 of its height are seen), room: how far the expression may
     reach to each side, foot: how far down. */
  L.choiceAt = function (w, h, low) {
    var wide = low ? Math.min(0.36, h * 0.2, w * 0.24) : Math.min(0.36, h * 0.24, w * 0.16), s = wide / 0.71, end = low ? Math.min(0.24, h * 0.13) : Math.min(0.34, h * 0.2, w * 0.1);
    if (low) return { x: 0, y: -h / 2 + end + 0.215 * s, s: s, room: w / 2 - Math.max(0.15, w * 0.07), foot: h / 2 - end - 0.43 * s - h * 0.06 };
    return { x: w / 2 - end - wide / 2, y: 0.035, s: s, room: w / 2 - end - wide - Math.min(0.24, h * 0.14, w * 0.09), foot: h / 2 };
  };
  P.dispose = function () {
    this.toks.concat(this.old).forEach(function (t) { t.still(); });
    this.marks.forEach(function (m) { m.boxes.forEach(function (b) { b.still(); }); });
    I.dispose.call(this);
  };
  L.Tile = Tile;

  /* ---------------- words on the wall ----------------
     o: { text, size, color, align: 'c' | 'l', weight, icon } */
  function Label(key, o) {
    Item.call(this, key);
    this.kind = 'label';
    this.o = o = Object.assign({ size: 0.46, color: COLOR.words, align: 'c', weight: 600 }, o);
    this.v = { x: 0, y: 0, z: 0.03, s: 1, sx: 0, sy: 0, o: 1, size: o.size };
    this.m = flat(null, o.color, 3); this.g.add(this.m);
    this.sh = flat(null, '#240e02', 2); this.sh.position.z = -0.006; this.g.add(this.sh);
    if (o.icon) { this.ic = flat(PIC.icon(o.icon), COLOR.teal, 3); this.g.add(this.ic); }
    this.say(o.text);
  }
  Label.prototype = Object.create(I);
  var B = Label.prototype;
  B.say = function (text, weight) {
    if (this.text === text && (!weight || weight === this.o.weight)) return this;
    if (weight) this.o.weight = weight;
    var fresh = this.text === undefined;
    this.text = text; this.t = L.textTex(text, this.o.weight, !!this.o.icon);
    this.m.material.map = this.sh.material.map = this.t.tex; this.m.material.needsUpdate = this.sh.material.needsUpdate = true;
    if (!fresh) { this.v.s = 1.08; this.to({ s: 1 }, { dur: D.NORMAL, ease: EZ.OUT }); }
    this.dirty = true;
    return this;
  };
  B.tint = function (c) { this.o.color = c; this.m.material.color.set(c); return this; };
  L.labelSize = function (o) { var t = L.textTex(o.text, o.weight || 600, !!o.icon); return { w: (t.ink + (o.icon ? 1.15 : 0)) * (o.size || 0.46), h: (o.size || 0.46) * (1.3 + (t.rows - 1) * L.LINE) }; };
  B.draw = function () {
    var v = this.v, t = this.t, z = v.size * v.s, left = this.o.align === 'l', ico = this.ic ? 1.15 * z : 0, x = left ? ico + t.ink * z / 2 : ico / 2, o = U.clamp(v.o, 0, 1) * this.seen();
    this.g.position.set(v.x + v.sx, v.y + v.sy, v.z);
    this.m.scale.set(t.w * z, t.h * z, 1); this.m.position.x = x;
    this.sh.scale.copy(this.m.scale); this.sh.position.x = x + 0.03 * z; this.sh.position.y = -0.065 * z;
    if (this.ic) { this.ic.scale.set(0.95 * z, 0.95 * z, 1); this.ic.position.x = x - t.ink * z / 2 - 0.62 * z; this.ic.position.y = (0.02 + (t.rows - 1) * L.LINE / 2) * z; this.ic.material.opacity = o; }
    this.m.material.opacity = o; this.sh.material.opacity = 0.85 * o; this.g.visible = v.o > 0.004;
  };
  B.enter = function (o) { var d = (o && o.delay) || 0; this.set({ o: 0, sy: -0.12 }); return this.to({ o: 1, sy: 0 }, { dur: D.NORMAL, delay: d, ease: EZ.OUT }); };
  B.leave = function () { this.still().to({ o: 0, sy: 0.08 }, { dur: D.FAST, ease: EZ.IN }); return D.NORMAL; };
  L.Label = Label;

  /* ---------------- a box that waits for an answer ----------------
     A place in the wall where a block is missing.
     o.look: pick   a list opens from it: it has a golden button with an arrow, in its middle (o.hint: with a word before
                    it); the answer comes as a block that fills the box, with a small arrow of its own (Tile.choice)
             drop   a block is dragged into it: a dashed line round it, and a plus
     Values of its own: arrow: 1 its button is there (under its answer, if it has one), 0 it is gone (the answer is right). */
  var LOOKS = {
    pick: { box: { high: '#160a03', low: '#331b0b', line: '#f0cf86', wide: 0.052 }, icon: 'arrow' },
    drop: { box: { high: '#1a0c04', low: '#341c0c' }, dash: '#ffd98c', icon: 'plus' }
  };
  /* How deep a block lies in a box, and how much room there is round it. */
  L.SET = -0.1; L.RIM = 0.1;
  /* The button of an empty box: x: its middle, from the box's, s: its size. With a hint (word: how wide that is, in ems) both
     together stand in the middle: q: the size of the word, at: its middle. */
  L.arrowAt = function (w, h, word) {
    var s = Math.min(h - 0.24, 0.92, Math.max(0.46, w * (word ? 0.24 : 0.3))), gap = 0.22, q, all;
    if (!word) return { x: 0, s: s };
    q = Math.min(0.5, h * 0.42, (w - 0.5 - gap - s) / word); all = q * word + gap + s;
    return { x: (all - s) / 2, s: s, q: q, at: (q * word - all) / 2 };
  };
  function Slot(key, o) {
    Item.call(this, key);
    this.kind = 'slot';
    this.o = o = Object.assign({ w: 2, h: 1.2, look: 'pick' }, o);
    var k = this.look = LOOKS[o.look], top = 0.012;
    this.v = { x: 0, y: 0, z: 0, w: o.w, h: o.h, o: 1, sx: 0, call: 0, lit: 0, arrow: o.shut ? 0 : 1 };
    this.box = L.Niche(k.box); this.box.position.z = top; this.g.add(this.box);
    this.halo = nine(PIC.glow(), COLOR.light, 0); this.halo.material.blending = THREE.AdditiveBlending; this.halo.position.z = 0.008; this.g.add(this.halo);
    if (k.dash) { this.dash = flat(PIC.dash(), k.dash, 2); this.dash.geometry = new THREE.BufferGeometry(); this.dash.position.z = top + 0.004; this.g.add(this.dash); }
    else { this.knob = flat(PIC.knob(), '#ffffff', 2); this.knob.position.z = top + 0.1; this.g.add(this.knob); }
    this.ic = flat(PIC.icon(k.icon), k.dash ? k.dash : '#4a2905', 3); this.ic.position.z = top + (k.dash ? 0.006 : 0.106); this.g.add(this.ic);
    if (o.hint) { this.word = flat(L.textTex(o.hint, 600).tex, COLOR.words, 3); this.word.position.z = top + 0.006; this.g.add(this.word); }
    this.t = 0; this.calling = true; this.tile = null;
  }
  Slot.prototype = Object.create(I);
  var S = Slot.prototype;
  S.draw = function () {
    var v = this.v, w = v.w, h = v.h, o = U.clamp(v.o, 0, 1) * this.seen(), full = !!this.tile, plus = !!this.dash;
    if (this._w !== w || this._h !== h) {
      this._w = w; this._h = h;
      this.box.size(w, h);
      if (plus) { this.dash.geometry.dispose(); this.dash.geometry = L.dashes(w - 0.1, h - 0.1, L.round(w, h) - 0.03, 0.05); }
      sizeNine(this.halo.geometry, w + 0.9, h + 0.9, 0.8, 0.42);
    }
    this.g.position.set(v.x + v.sx, v.y, v.z); this.g.visible = o > 0.004;
    this.box.u.uO.value = o; this.box.u.uLit.value = v.lit;
    if (plus) this.dash.material.opacity = o * (full ? 0.35 : 1);
    var t = this.word && L.textTex(this.o.hint, 600), a = plus ? { x: 0, s: Math.min(0.5, h * 0.42) } : L.arrowAt(w, h, t && t.ink), k = plus ? 1 : 0.5 + 0.5 * v.arrow;
    if (this.knob) { this.knob.material.opacity = U.clamp(o * v.arrow * 1.3, 0, 1); this.knob.visible = this.knob.material.opacity > 0.004; this.knob.scale.setScalar(a.s * k * (1 + 0.05 * v.lit)); this.knob.position.x = a.x; }
    this.ic.material.opacity = plus ? (full ? 0 : 0.9 * o) : U.clamp(o * v.arrow * 1.3, 0, 1); this.ic.visible = this.ic.material.opacity > 0.004;
    this.ic.scale.setScalar(a.s * k * (plus ? 1 : 0.56)); this.ic.position.x = a.x; this.ic.position.y = plus ? 0 : 0.045 * a.s;
    if (t) { this.word.scale.set(t.w * a.q, t.h * a.q, 1); this.word.position.x = a.at; this.word.material.opacity = full ? 0 : 0.85 * o; }
  };
  S.tick = function (dt) {
    // an empty box that is waiting for an answer breathes softly
    this.t += dt;
    var on = this.calling && !this.tile ? 1 : 0; this.v.call = U.damp(this.v.call, on, 5, dt);
    this.halo.material.opacity = U.clamp(this.v.o, 0, 1) * this.seen() * this.v.call * (0.34 + 0.2 * Math.sin(this.t * 3.2)); this.halo.visible = this.halo.material.opacity > 0.01;
  };
  S.enter = function (o) { this.set({ o: 0 }); return this.to({ o: 1 }, { dur: D.NORMAL, delay: (o && o.delay) || 0, ease: EZ.OUT }); };
  S.leave = function () { this.still().to({ o: 0 }, { dur: D.FAST, ease: EZ.IN }); return D.SLOW; };
  L.Slot = Slot;

  /* ---------------- a line that draws itself ---------------- */
  function Rule(key, o) {
    Item.call(this, key);
    this.kind = 'rule'; this.o = o;
    this.v = { x: 0, y: 0, z: 0.02, w: o.w, k: 1, o: 1, sx: 0 };
    this.m = flat(null, COLOR.line, 1); this.g.add(this.m);
  }
  Rule.prototype = Object.create(I);
  Rule.prototype.draw = function () { var v = this.v; this.g.position.set(v.x, v.y, v.z); this.m.scale.set(Math.max(0.001, v.w * v.k), 0.04, 1); this.m.material.opacity = 0.75 * v.o * this.seen(); };
  Rule.prototype.enter = function (o) { this.set({ k: 0 }); return this.to({ k: 1 }, { dur: D.REVEAL, delay: (o && o.delay) || 0, ease: EZ.OUT }); };
  Rule.prototype.leave = function () { this.still().to({ o: 0 }, { dur: D.FAST, ease: EZ.IN }); return D.NORMAL; };
  L.Rule = Rule;

  /* ---------------- a thin line from a to b, as on slide 8 ---------------- */
  function Link(key, a, b) {
    Item.call(this, key);
    this.kind = 'link'; this.a = a; this.b = b;
    this.v = { k: 0, o: 1 };
    this.m = flat(null, COLOR.line, 1); this.g.add(this.m); this.g.position.z = 0.025;
  }
  Link.prototype = Object.create(I);
  Link.prototype.draw = function () {
    var v = this.v, a = this.a, b = this.b, dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy), k = U.clamp(v.k, 0.001, 1);
    this.m.position.set(a.x + dx * k / 2, a.y + dy * k / 2, 0); this.m.rotation.z = Math.atan2(dy, dx);
    this.m.scale.set(len * k, 0.05, 1); this.m.material.opacity = 0.95 * v.o * this.seen();
  };
  Link.prototype.enter = function (o) { return this.to({ k: 1 }, { dur: D.SLOW, delay: (o && o.delay) || 0, ease: EZ.OUT }); };
  Link.prototype.leave = function () { this.still().to({ o: 0 }, { dur: D.FAST, ease: EZ.IN }); return D.NORMAL; };
  L.Link = Link;
})();
