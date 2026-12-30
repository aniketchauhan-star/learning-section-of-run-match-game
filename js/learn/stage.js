/* Rune Match learning section: the stage, that is, how a picture is put on the wall.
   A slide does not move things about; it says what stands on the wall and how it is arranged (rows
   and columns of blocks and words), and the stage finds the difference: a block with the same name
   as one that is there glides to its new place, size and expression, new ones push out of the wall,
   and the rest sink back. So any slide can follow any other, forwards, backwards or after a jump.

   The building stones of a picture (L.B):
     T(key, expression, o)   a block          W(key, text, o)    words on the wall
     P(key, o)               a box to fill from a list             D(key, o)   a place to drop a block
     R(key, o)               a line           X(w, h)            room
     V(gap, things, o)       a column         H(gap, things, o)  a row
   Nothing says where it stands. The picture is made as large as there is room for, and what is left of the room is
   shared out among its blocks, so that it fills the wall and the expressions are what is seen (layout).
   Everything has its place from the start, but it need not be seen yet: show() brings it, one thing after the other.
   What the voice speaks of stands in full light, and all else falls back (look).

   o: size   one of the sizes below              m     marks: [[what, style], ...], see Tile.mark
      out    colour of the frame round a block   dim   0 to 1, how far it falls back
      fine   that frame is only a line, without light
      min, h, fs   a size of its own: its least width, its height, its type size
      hide   it has its place, but show() brings it later
      hold   (block) the same for a part of its expression (see L.pick): the block brings it later (js/learn/pieces.js)
      from   [key, what]: it comes out of that part of another block
      was    the block it was before: another key, or a box, whose answer it then is
      under  (words) [key, what]: they stand right under that part of a block
      has    (box) its answer, already in it     shut   (box) it has no arrow any more
      skin   (block) 'plate': a dark one, that only shows something
      eq     all as wide as the widest           s      size of words
      full   (row, in a column with eq) together as wide as the block they stand under
      left   (column) lined up on the left       tight  (column) its gaps stay as they are
      phone  { } what is different on a screen that is higher than wide (see layout);
             a row or a column: tgap  another gap there, tall  'v' or 'h': the other way there
   and for the whole picture (also in phone: { }, or at a row or a column that the picture is made of):
      most   how much larger than its own size it may be made
      wider, higher   how much its blocks may then still be stretched, to fill the room
      air    how much of the height it may take up by that
      clear  it stays above the buttons, wherever it is
      beside its last line may be beside the buttons, even if everything has to be a little smaller for that */
(function () {
  'use strict';
  var RM = window.RM, U = RM.util, L = RM.learn, C = L.COLOR, D = RM.motion.DURATION, EZ = RM.motion.EASE, STEP = RM.motion.STAGGER.STEP;

  function node(t) { return function (key, a, o) { return Object.assign({ t: t, key: key }, typeof a === 'object' && a !== null ? a : { e: a }, o || {}); }; }
  L.B = {
    T: node('tile'), W: node('label'),
    P: function (key, o) { return Object.assign({ t: 'slot', look: 'pick', key: key }, o || {}); },
    D: function (key, o) { return Object.assign({ t: 'slot', look: 'drop', key: key }, o || {}); },
    R: function (key, o) { return Object.assign({ t: 'rule', key: key }, o || {}); },
    X: function (w, h) { return { t: 'room', w: w, h: h }; },
    /* The names of all that stands in a picture, in the order in which it is read. */
    names: function names(n) { return n.key ? [n.key] : [].concat.apply([], (n.list || []).map(names)); },
    V: function (gap, list, o) { return Object.assign({ t: 'v', gap: gap, list: list }, o || {}); },
    H: function (gap, list, o) { return Object.assign({ t: 'h', gap: gap, list: list }, o || {}); }
  };

  /* h: height, fs: type size, min: least width, pad: room on both sides of the expression. */
  var SIZES = {
    big:   { h: 2.1, fs: 1.5, min: 2.9, pad: 0.72 },
    main:  { h: 1.76, fs: 1.2, min: 3.0, pad: 0.66 },
    pair:  { h: 1.9, fs: 1.36, min: 2.9, pad: 0.55 },
    three: { h: 1.8, fs: 1.08, min: 2.4, pad: 0.28 },
    part:  { h: 1.54, fs: 0.93, min: 1.62, pad: 0.28 },
    box:   { h: 1.2, fs: 0.8, min: 2.7, pad: 0.4 },
    four:  { h: 1.45, fs: 0.88, min: 2.3, pad: 0.36 },
    bit:   { h: 1.15, fs: 0.7, min: 1.2, pad: 0.18 },
    cell:  { h: 1.05, fs: 0.7, min: 3.0, pad: 0.4 },
    piece: { h: 1.3, fs: 0.84, min: 1.4, pad: 0.32 },
    chip:  { h: 1.05, fs: 0.62, min: 2.3, pad: 0.4 }
  };
  var TALL = {
    big:   { h: 1.75, fs: 1.2, min: 3.0, pad: 0.4 },
    main:  { h: 1.5, fs: 1.04, min: 3.4, pad: 0.42 },
    pair:  { h: 1.5, fs: 0.84, min: 2.8, pad: 0.16 },
    three: { h: 1.4, fs: 0.92, min: 3.2, pad: 0.35 },
    part:  { h: 1.2, fs: 0.8, min: 1.95, pad: 0.18 },
    box:   { h: 1.05, fs: 0.64, min: 2.0, pad: 0.2 },
    four:  { h: 1.12, fs: 0.7, min: 2.9, pad: 0.2 },
    bit:   { h: 0.9, fs: 0.56, min: 1.05, pad: 0.12 },
    cell:  { h: 0.9, fs: 0.56, min: 1.95, pad: 0.1 },
    piece: { h: 0.98, fs: 0.62, min: 0.92, pad: 0.14 },
    chip:  { h: 0.86, fs: 0.5, min: 1.95, pad: 0.12 }
  };
  var WORDS = 0.42;                      // the usual size of words on the wall
  // how much larger than its own size a picture is made at most, how much its blocks are then stretched, and until it has how much of the height, on a wide and on a tall screen; how much wider its gaps may get
  var FILL = { most: 2.0, wider: 1.2, higher: 1.25, air: 0.94 }, FILL_TALL = { most: 1.6, wider: 1.7, higher: 1.5, air: 0.94 }, SPREAD = 0.1;
  var FULL = 0.84;                       // of the width of a block, how much its expression may take when it is made larger
  var ABOVE = 0.41;                      // of the height that is left over, how much is above the picture (the scroll already weighs there)
  L.words = WORDS;

  function Stage(overlay) { this.ov = overlay; this.items = {}; this.gone = []; this.links = []; this.lit = null; this.up = false; this.wk = this.sx = this.sy = this.ex = this.wide = 1; }
  var S = Stage.prototype;

  /* ---------------- measuring ----------------
     wk: how much larger words are than their own size; sx, sy: how much blocks are stretched, ex: how much larger the
     expressions on them are then; wide: what makes up for a small wide screen, on which words would be hard to read. */
  /* What is said of it, for this arrangement (up: the one for a screen that is higher than wide). */
  S.own = function (n) { return this.up && n.phone ? Object.assign({}, n, n.phone) : n; };
  S.measure = function (n) {
    var self = this, q = this.own(n);
    if (n.t === 'tile' || n.t === 'slot') {
      var z = (this.up ? TALL : SIZES)[q.size || (n.t === 'slot' ? 'box' : 'part')], fs = q.fs || z.fs, min = q.min === undefined ? z.min : q.min, e = n.t === 'slot' ? 0 : L.exprWidth(n.e);
      n.fs_ = fs * this.ex; n.h_ = (q.h || z.h) * this.sy;
      n.w_ = Math.max(Math.max(min, e * fs + 2 * z.pad) * this.sx, this.ex > 1 ? e * n.fs_ / FULL : 0);
    } else if (n.t === 'label') {
      n.s_ = (q.s || WORDS) * (this.up ? 1 : 0.84 * this.wide) * this.wk;
      var s = L.labelSize({ text: n.e, size: n.s_, weight: n.weight, icon: n.icon }); n.w_ = s.w; n.h_ = s.h;
    } else if (n.t === 'rule') { n.w_ = (q.w || 9) * this.sx; n.h_ = 0.12; }
    else if (n.t === 'room') { n.w_ = n.w || 0; n.h_ = n.h || 0; }
    else {
      var row = n.t === 'h'; if (this.up && n.tall) row = n.tall === 'h';
      n.row = row; var gap = (this.up && n.tgap !== undefined ? n.tgap : n.gap) * (row ? this.sx : this.sy); n.gap_ = gap;
      n.list.forEach(function (c) { self.measure(c); });
      if (n.eq) {                                  // (rows under each other: every block in them, so that they stand in columns)
        var rows = !row && n.list.every(function (c) { return c.row; }), all = rows ? [].concat.apply([], n.list.map(function (c) { return c.list; })) : n.list, most = Math.max.apply(null, all.map(function (c) { return c.w_; }));
        all.forEach(function (c) { self.widen(c, most); });
        if (rows) n.list.forEach(function (c) { c.w_ = c.len_ = c.list.length * most + (c.list.length - 1) * c.gap_; });
      }
      var along = n.list.reduce(function (a, c) { return a + (row ? c.w_ : c.h_); }, 0) + gap * Math.max(0, n.list.length - 1);
      var across = Math.max.apply(null, [0].concat(n.list.map(function (c) { return row ? c.h_ : c.w_; })));
      n.w_ = row ? along : across; n.h_ = row ? across : along; n.len_ = along;
    }
    return n;
  };
  S.widen = function (n, w) {
    var self = this;
    if (n.t === 'tile' || n.t === 'slot') n.w_ = w;
    else if (n.list && !n.row) { n.list.forEach(function (c) { if (c.t !== 'label') self.widen(c, w); }); n.w_ = w; }
    else if (n.full) { var one = (w - n.gap_ * (n.list.length - 1)) / n.list.length; n.list.forEach(function (c) { self.widen(c, one); }); n.w_ = n.len_ = w; }
    else if (n.t !== 'label') n.w_ = Math.max(n.w_, w);
  };
  /* Everything in its place, at its own size, round cx and cy. */
  S.place = function (n, cx, cy, out) {
    var self = this;
    if (n.key) { out.push({ n: n, x: cx, y: cy, w: n.w_, h: n.h_ }); return; }
    if (!n.list) return;
    var along = n.row ? cx - n.len_ / 2 : cy + n.len_ / 2;
    n.list.forEach(function (c) {
      if (n.row) { self.place(c, along + c.w_ / 2, cy, out); along += c.w_ + n.gap_; return; }
      self.place(c, n.left ? cx - (n.w_ - c.w_) / 2 : cx, along - c.h_ / 2, out); along -= c.h_ + n.gap_;
    });
  };

  /* Work out where everything of a picture goes. It is made as large as there is room for (at most `most` times its own
     size), and then its blocks are stretched a little, first in width and then in height, towards the edges of the room.
     Their expressions grow as much as their height does, as long as a margin is left beside them (FULL).
     What belongs together stands close together; the height that is still left over is round it, a little more below than
     above. It may reach down beside the buttons, but not behind them.
     Words follow that size only a little: on every slide they are read at about the same one, smaller than what is said on
     the scroll and much smaller than the expressions.
     A screen that is only a little higher than wide has no room for three things one under the other: whatever is turned
     on a phone or a tablet (tall: 'v') is laid out there as on a wide screen, only smaller. */
  S.layout = function (tree) {
    var B = this.ov.board.D;
    function turned(n) { return n.tall === 'v' || !!n.list && n.list.some(turned); }
    return tree ? this.fit(tree, B.tall && (B.high || !turned(tree))) : [];
  };
  /* The same for one of the two arrangements (up: the one for a screen that is higher than wide). */
  S.fit = function (tree, up) {
    var self = this, B = this.ov.board.D, W = 2 * B.x1, k, fill = Object.assign({}, up ? FILL_TALL : FILL);
    this.up = up;
    this.wide = B.tall ? 1 : U.clamp(50 / this.ov.unit, 1, 1.2);
    (function asked(n) { (n.list || []).forEach(asked); [n, up && n.phone || {}].forEach(function (o) { for (var p in fill) if (o[p]) fill[p] = o[p]; }); })(tree);
    /* Measure it for the room above y0, and how much larger it can be made there. */
    function size(y0) {
      k = 1; self.sx = self.sy = self.ex = 1;
      for (var i = 0; i < 5; i++) {
        self.wk = i ? Math.pow(k, B.tall ? -0.45 : -0.6) : 1;
        self.measure(tree);
        k = Math.min(fill.most, W / tree.w_, (B.y1 - y0) / tree.h_);
      }
    }
    /* Stretch it (sx or sy) as far as fits() allows, at most by `most`. */
    function stretch(way, most, fits) {
      var a = 1, b = most, m = most;
      for (var i = 0; i < 9 && a < most; i++) { self[way] = m; self.measure(tree); if (fits()) a = m; else b = m; m = (a + b) / 2; }
      self[way] = a; self.measure(tree);
    }
    function put(y0) {
      var out = [], free = (B.y1 - y0) / k - tree.h_, n, more;
      if (tree.list && !tree.row && !tree.tight && tree.list.length > 1) {
        n = tree.list.length - 1; more = Math.max(0, Math.min(self.up ? 0.25 : SPREAD, free / (n + (self.up ? 3 : 1.6))));
        tree.gap_ += more; tree.h_ += n * more; tree.len_ += n * more; free -= n * more;
      }
      self.place(tree, 0, 0, out);
      var to = B.y1 - ABOVE * free * k - tree.h_ * k / 2;
      out.forEach(function (p) { p.x *= k; p.y = to + p.y * k; p.w *= k; p.h *= k; p.k = k; });
      out.forEach(function (p) { if (p.n.under) p.x = U.clamp(part(out, p.n.under), p.w / 2 - B.x1, B.x1 - p.w / 2); });
      return out;
    }
    /* The middle of a part of a block's expression: at: [its key, what]. */
    function part(out, at) {
      var q = out.filter(function (p) { return p.n.key === at[0]; })[0], toks = L.parse(q.n.e), ids, last;
      L.setRow(toks); ids = L.pick(toks, at[1]); last = toks[ids[ids.length - 1]];
      return q.x + (toks[ids[0]].x + last.x + last.w) / 2 * q.n.fs_ * q.k;
    }
    /* Is something of it behind the buttons? */
    function under(out) { return !B.tall && out.some(function (p) { return p.y - p.h / 2 < B.y0b && p.x + p.w / 2 > B.barX; }); }
    function lay(y0) {
      var low = y0 < B.y0b, H = B.y1 - y0, whole;
      size(y0); less = 0;
      while (low && under(put(y0))) { if (!tree.beside || ++less > 6) return null; k *= 0.96; }
      function fits(most) { return tree.w_ * k <= W + 1e-6 && tree.h_ * k <= most + 1e-6 && !(low && under(put(y0))); }
      self.measure(tree); whole = tree.h_ * k;
      stretch('sx', fill.wider, function () { return fits(H); });
      stretch('sy', fill.higher, function () { return fits(Math.max(whole, H * fill.air)); });
      stretch('ex', self.sy, function () { return fits(H); });
      return put(y0);
    }
    // (what would be behind the buttons goes above them; or beside them and a little smaller, if the expressions are larger that way)
    var less = 0, a = !tree.clear && lay(B.y0), as = k * this.ex, b;
    if (a && !less) return a;
    b = lay(B.y0b);
    return a && as > k * this.ex ? lay(B.y0) : b;
  };
  S.plan = function (tree, key) { return this.layout(tree).filter(function (p) { return p.n.key === key; })[0]; };

  /* ---------------- putting it up ----------------
     tree: the picture; o: { dur, quick, keep: it is the same picture on a new board, wait: all of it is new, and nothing is
     seen before show(), gap: seconds from one new thing to the next } */
  S.set = function (tree, o) {
    o = o || {};
    var self = this, out = this.layout(tree), here = {}, nth = 0, dur = o.quick ? 0 : o.dur || D.REVEAL, moved = false, gap = o.gap || STEP;
    this.tree = tree; if (!o.keep) this.asked = null;
    if (o.wait) out.forEach(function (p) { p.n.hide = true; });
    if (!o.keep) this.clearLinks();
    out.forEach(function (p) { if (RM.CONFIG.debug && here[p.n.key]) console.error('two things on the wall are called ' + p.n.key); here[p.n.key] = p; });
    this.now = here;
    if (!o.keep) this.settle();
    out.forEach(function (p) {
      var n = p.n, q = n.was && !self.items[n.key] ? self.items[n.was] : null, t = q && (q.kind === 'slot' ? q.tile : q);
      if (!t) return;
      if (q.kind === 'slot') q.tile = null; else delete self.items[n.was];
      t.key = n.key; self.items[n.key] = t;
    });
    // (what was seen and is to wait for show() now, or the other way round, is not the same thing: it comes anew)
    Object.keys(this.items).forEach(function (key) { var it = self.items[key], p = here[key]; if (!p || p.n.t !== it.kind || (p.n.t === 'slot' && p.n.look !== it.o.look) || (!p.n.hide !== !it.off && !o.keep)) { moved = moved || !it.off; self.drop(key, o.quick); } });
    if (!o.keep) this.look(null);
    out.forEach(function (p) { if (self.items[p.n.key] && !self.items[p.n.key].off) moved = true; });
    out.forEach(function (p) {
      var it = self.items[p.n.key];
      if (it) self.adjust(it, p, dur, o.keep);
      else {
        it = self.make(p);
        if (p.n.hide) { it.off = true; it.g.visible = false; }
        else if (o.quick) { /* it simply stands there */ }
        else if (it.tile) { it.enter({ delay: (moved ? D.NORMAL : 0.05) + nth * gap }); it.tile.enter({ z: L.SET, delay: (moved ? D.NORMAL : 0.05) + nth++ * gap }); }
        else if (p.n.from) self.emerge(it, p, (moved ? D.FAST : 0.05) + nth++ * gap);
        else it.enter({ delay: (moved ? D.NORMAL : 0.05) + nth++ * gap });
      }
    });
    return dur + (nth ? D.SLOW + nth * gap : 0);
  };
  S.make = function (p) {
    var n = p.n, it;
    if (n.t === 'tile') { it = new L.Tile(n.key, { e: n.e, w: p.w, h: p.h, fs: n.fs_ * p.k, skin: n.skin }); it.set({ x: p.x, y: p.y, dim: n.dim || 0 }); this.dress(it, n, true); }
    else if (n.t === 'label') { it = new L.Label(n.key, { text: n.e, size: n.s_ * p.k, color: n.color || C.words, weight: n.weight || 600, icon: n.icon }); it.set({ x: p.x, y: p.y }); it.size0 = p.k; }
    else if (n.t === 'slot') { it = new L.Slot(n.key, { w: p.w, h: p.h, look: n.look, hint: n.hint, shut: n.shut }); it.set({ x: p.x, y: p.y }); }
    else if (n.t === 'rule') { it = new L.Rule(n.key, { w: p.w }); it.set({ x: p.x, y: p.y }); }
    this.items[n.key] = it; it.node = n; it.goal = p;
    this.ov.board.stage.add(it.g);
    if (n.has) this.fill(n.key, n.has, true);
    return it;
  };
  S.adjust = function (it, p, dur, keep) {
    var n = p.n, o = { dur: dur };
    it.node = n; it.goal = p;
    if (it.off) {                                    // it waits for show(), in its new place
      it.still().set({ x: p.x, y: p.y });
      if (n.t === 'tile') { it.set({ w: p.w, h: p.h, fs: n.fs_ * p.k }); if (!keep) { it.write(n.e, { quick: true }); this.dress(it, n, true); } }
      else if (n.t === 'label') { it.set({ size: n.s_ * p.k }); it.say(n.e, n.weight || 600); it.still().set({ s: 1 }); }
      else it.set(n.t === 'slot' ? { w: p.w, h: p.h } : { w: p.w });
      return;
    }
    if (n.t === 'tile') {
      var home = keep && it.home ? this.now[it.home] : null;           // (it has been put in a box)
      if (home) { it.to(this.inside(it.expr, home), o); return; }
      it.to({ x: p.x, y: p.y, z: 0, w: p.w, h: p.h, fs: n.fs_ * p.k, s: 1, sel: 0, rz: 0, pop: 1, dim: keep ? it.v.dim : n.dim || 0, ink: 1 }, o);
      if (keep) return;
      it.write(n.e, { dur: dur, quick: dur === 0, hold: n.hold }); this.dress(it, n, dur === 0);
    } else if (n.t === 'label') { it.to({ x: p.x, y: p.y, size: n.s_ * p.k }, o); it.say(n.e, n.weight || 600); it.tint(n.color || C.words); }
    else if (n.t === 'slot') {
      it.to({ x: p.x, y: p.y, w: p.w, h: p.h }, o);
      if (!keep) {
        it.to({ arrow: n.shut ? 0 : 1 }, { dur: D.NORMAL });
        if (it.tile && it.tile.expr !== n.has) { this.gone.push({ it: it.tile, t: it.tile.leave() }); it.tile = null; }      // (an old answer: this box asks something new)
        if (n.has) this.fill(n.key, n.has).good(true);
      }
      if (it.tile && it.tile !== this.items[it.tile.key]) it.tile.to(this.inside(it.tile.expr, p), o);
    } else it.to({ x: p.x, y: p.y, w: p.w }, o);
  };
  S.dress = function (it, n, quick) { it.setMarks(n.m || [], quick); it.outline(n.out || null, quick ? { dur: 0 } : null).to({ shine: n.fine ? 0 : 1 }, { dur: quick ? 0 : D.NORMAL }); it.good(true).choice(false); };
  S.drop = function (key, quick) {
    var it = this.items[key], a = it.kind === 'slot' ? it.tile : null;
    delete this.items[key];
    if (a) { it.tile = null; if (quick) a.dispose(); else this.gone.push({ it: a, t: a.leave() }); }
    if (it.off || quick) { it.dispose(); return; }
    this.gone.push({ it: it, t: it.leave() });
  };

  /* ---------------- boxes ----------------
     A box holds one block: an answer chosen from its list (fill), or a block that was dragged there (put). */
  /* How large an expression can be written on a block with an arrow (at: L.choiceAt), at most fs. */
  function fitting(expr, fs, at) { return Math.min(fs, 2 * at.room / Math.max(0.1, L.exprWidth(expr)), (at.foot + 0.035) / L.foot(expr)); }
  /* The place and size of what is in a box: p is the box's place. The block fills it, and what is written on it stands in the
     middle, also while there is an arrow beside it (Tile.choice): just as much is then left free on the other side.
     The block's face is a little nearer to the eye than the box. It is put where, as it is seen, it lies in the box's middle
     (near: how much smaller, and nearer to the middle of the screen, it is for that). */
  S.inside = function (expr, p) {
    var n = p.n, k = p.k, rim = L.RIM * k, w = p.w - 2 * rim, h = p.h - 2 * rim, fs = n.fs_ * k;
    var near = 1 - (L.SET + L.FACE_Z) / this.ov.dist, mid = this.ov.board.D.mid;
    return { x: p.x * near, y: (p.y + mid) * near - mid, z: L.SET, w: w * near, h: h * near, low: n.low ? 1 : 0,
      fs: n.look === 'drop' || n.shut ? Math.min(fs, (w - 0.3 * k) / Math.max(0.1, L.exprWidth(expr))) : fitting(expr, fs, L.choiceAt(w, h, n.low)) };
  };
  /* The boxes of a question and the answers they offer: { key: { of: [answers] } }. The arrow on an answer is at its right end.
     In a narrow box the answers would have to be smaller for that: if they can be larger with the arrow under them, it is
     there, and in all boxes of the question at the same place. */
  S.offer = function (boxes) {
    var self = this, keys = Object.keys(boxes);
    /* How large the smallest answer is then, compared with its full size. */
    function least(low) {
      return Math.min.apply(null, keys.map(function (key) {
        var p = self.items[key].goal, fs = p.n.fs_ * p.k, at = L.choiceAt(p.w - 2 * L.RIM * p.k, p.h - 2 * L.RIM * p.k, low);
        return Math.min.apply(null, boxes[key].of.map(function (e) { return fitting(e, fs, at) / fs; }));
      }));
    }
    var low = least(true) > least(false) + 0.06;
    this.asked = boxes;
    keys.forEach(function (key) { var s = self.items[key]; s.goal.n.low = low; if (s.tile) s.tile.set(self.inside(s.tile.expr, s.goal)); });
  };
  /* An answer: its block drops into the box. It can be changed until the box is shut. quick: it is there already. */
  S.fill = function (key, expr, quick) {
    var s = this.items[key], g = this.inside(expr, s.goal), t = s.tile, open = !s.goal.n.shut;
    if (t) { t.outline(null).choice(open).to(g, { dur: D.NORMAL, ease: EZ.OUT }); if (t.expr !== expr) { t.write(expr); t.pop(); } return t; }
    t = s.tile = new L.Tile(key + '=', { e: expr, w: g.w, h: g.h, fs: g.fs, answer: true, seed: key });
    t.set({ x: g.x, y: g.y, z: g.z, low: g.low }).choice(open, D.FAST);
    s.dirty = true; this.ov.board.stage.add(t.g);
    if (!quick) t.set({ z: 0.55, s: 0.82 }).to({ s: 1 }, { dur: D.FAST, ease: EZ.OUT }).to({ z: g.z }, { dur: D.NORMAL, ease: EZ.IN });
    return t;
  };
  /* The answer is right: the box does not ask any more, and the arrow goes. */
  S.lock = function (key) {
    var s = this.items[key], p = s.goal;
    p.n.shut = true; s.calling = false; s.to({ arrow: 0 }, { dur: D.NORMAL, ease: EZ.OUT });
    if (s.tile) s.tile.choice(false).to(this.inside(s.tile.expr, p), { dur: D.SLOW, ease: EZ.INOUT });
  };
  S.put = function (key, into) {
    var t = this.items[key], s = this.items[into];
    t.home = into; s.tile = t; t.still().to(Object.assign(this.inside(t.expr, s.goal), { s: 1, sel: 0, pop: 1, rz: 0 }), { dur: D.NORMAL, ease: EZ.SNAP });
    return t;
  };
  /* Blocks that were put in boxes are free again. */
  S.settle = function () { for (var k in this.items) { var it = this.items[k]; if (it.home) { var s = this.items[it.home]; if (s && s.tile === it) s.tile = null; it.home = null; } } };
  /* Back to where it stands in the picture. */
  S.sendHome = function (key) { var it = this.items[key], p = it.goal; it.still().to({ x: p.x, y: p.y, w: p.w, h: p.h, fs: p.n.fs_ * p.k, s: 1, sel: 0, pop: 1, rz: 0 }, { dur: D.SLOW, ease: EZ.OUT }).to({ z: 0 }, { dur: D.NORMAL, delay: D.NORMAL, ease: EZ.INOUT }); };
  /* For a moment something else: all but one block sink into the wall, and the picture `tree` stands
     there with it. Then (tree null) everything is back as it was. */
  S.aside = function (tree, key) {
    var self = this, k, it, a, nth = 0;
    for (k in this.items) {
      it = this.items[k]; a = it.kind === 'slot' && it.tile !== this.items[it.tile && it.tile.key] ? it.tile : null;
      if (it.extra) { delete this.items[k]; this.gone.push({ it: it, t: it.leave() }); continue; }
      if (it.off || k === key) continue;
      [it, a].forEach(function (q) { if (q) q.to(q.kind === 'tile' ? { z: tree ? -L.DEPTH - 0.1 : q.home ? L.SET : 0 } : { o: tree ? 0 : 1 }, { dur: D.NORMAL, delay: tree ? 0 : D.FAST, ease: tree ? EZ.IN : EZ.OUT }); });
    }
    if (!tree) return;
    this.layout(tree).forEach(function (p) {
      if (p.n.key === key) { self.items[key].to({ x: p.x, y: p.y, w: p.w, h: p.h, fs: p.n.fs_ * p.k, z: 0, s: 1, sel: 0, rz: 0 }, { dur: D.REVEAL }); return; }
      it = self.make(p); it.extra = true;
      if (p.n.hide) { it.off = true; it.g.visible = false; } else it.enter({ delay: D.NORMAL + nth++ * STEP });
    });
  };
  /* The colour round the answer in a box (null: none). */
  S.ring = function (key, color) { var t = this.items[key].tile; if (t) t.outline(color); };

  /* A block comes out of a part of another one: at first it lies over that part, at its size. */
  S.emerge = function (it, p, delay) {
    var from = p.n.from, src = this.items[from[0]], b = src && src.kind === 'tile' ? src.spanOf(from[1] || 'all') : null;
    if (!b) { it.enter({ delay: delay }); return; }
    var v = it.v, fs = v.fs, fs0 = src.v.fs, w0 = Math.max(b.w + 0.24 * fs0, 0.4), h0 = Math.min(src.v.h * 0.94, fs0 * 1.45);
    it.g.visible = delay <= 0; it.set({ x: b.x, y: b.y, w: w0, h: h0, fs: Math.min(fs0, 0.95 * w0 / L.exprWidth(it.expr)), z: L.DEPTH + 0.02, pop: 1 });
    it.wakeAt = delay;
    it.to({ z: L.DEPTH + 0.75 }, { dur: D.NORMAL, delay: delay, ease: EZ.OUT }).to({ x: p.x, y: p.y, w: p.w, h: p.h, fs: fs }, { dur: D.REVEAL, delay: delay + D.FAST }).to({ z: 0 }, { dur: D.NORMAL, delay: delay + D.REVEAL, ease: EZ.IN });
  };

  /* Bring what was hidden. Several come one after the other. What comes is in full light. */
  S.show = function (keys, gap) {
    var self = this, room = this.gone.length ? D.FAST : 0;              // (first what is just leaving makes room)
    [].concat(keys).forEach(function (key, i) {
      var it = self.items[key]; if (!it || !it.off) return;
      it.off = false; var d = room + i * (gap === undefined ? STEP : gap);
      if (self.lit) self.lit[key] = self.lit[key] || true;
      self.light(key, true);
      if (it.node.from) self.emerge(it, it.goal, d); else { it.g.visible = true; it.enter({ delay: d }); }
    });
  };

  /* What the voice speaks of now stands in full light, and everything else on the wall falls back. keys: names of things,
     or 'l/coef': only that part of what is on the block l (see L.pick; it may also be a box with its answer). more: these
     too, not only these. No keys (null): everything is in full light again. */
  S.look = function (keys, more) {
    if (keys && more && !this.lit) return;                             // (everything is in full light already)
    var lit = keys ? more ? this.lit : {} : null;                      // { key: true, or the parts of its expression }
    if (keys) [].concat(keys).forEach(function (k) {
      var i = k.indexOf('/'), key = i < 0 ? k : k.slice(0, i);
      if (i < 0) lit[key] = true; else if (lit[key] !== true) (lit[key] = lit[key] || []).push(k.slice(i + 1));
    });
    this.lit = lit;
    for (var key in this.items) this.light(key);
    this.links.forEach(function (l) { l.fade(!lit || lit[l.ends[1]] ? 0 : 1); });
  };
  /* The same for one thing. now: at once. */
  S.light = function (key, now) {
    var it = this.items[key], parts = !this.lit || this.lit[key], back = parts ? 0 : 1, t = it.kind === 'slot' ? it.tile : it;
    it.fade(back, now);
    if (!t || t.kind !== 'tile' || (t !== it && t === this.items[t.key])) return;
    t.fade(back, now); t.look(parts && parts !== true ? parts.join(',') : null);
  };

  /* Thin lines from several things to one. */
  S.link = function (froms, to) {
    var self = this, b = this.items[to];
    [].concat(froms).forEach(function (key, i) {
      if (!self.items[key] || !b) return;
      var e = self.ends(key, to), l = new L.Link('link' + i, e[0], e[1]);
      l.ends = [key, to]; self.ov.board.stage.add(l.g); l.enter({ delay: i * STEP }); self.links.push(l);
    });
  };
  S.ends = function (from, to) {
    var a = this.items[from].goal, b = this.items[to].goal, up = a.y < b.y;
    return [{ x: a.x, y: a.y + (up ? 1 : -1) * (a.h / 2 + 0.06) }, { x: b.x, y: b.y + (up ? -1 : 1) * (b.h / 2 + 0.04) }];
  };
  /* A soft light behind everything, once. */
  S.bloom = function () { this.ov.board.bloom(); };
  S.clearLinks = function () { var self = this; this.links.forEach(function (l) { self.gone.push({ it: l, t: l.leave() }); }); this.links = []; };

  /* A block comes from somewhere else (from the gate), or goes away from the board. */
  S.add = function (key, it) { this.items[key] = it; it.key = key; it.goal = { x: it.v.x, y: it.v.y, w: it.v.w, h: it.v.h, k: 1, n: {} }; it.node = { key: key }; this.ov.board.stage.add(it.g); return it; };
  S.take = function (key) { var it = this.items[key]; delete this.items[key]; return it; };
  S.clear = function () {
    var self = this;
    this.clearLinks();
    Object.keys(this.items).forEach(function (k) { self.drop(k, true); });
    this.gone.forEach(function (g) { g.it.dispose(); }); this.gone = []; this.now = {}; this.tree = this.asked = null;
  };
  /* The board is a new one (the screen has changed): everything moves over to it. */
  S.move = function () {
    var st = this.ov.board.stage, q = this;
    for (var k in this.items) { st.add(this.items[k].g); if (this.items[k].tile) st.add(this.items[k].tile.g); }
    this.gone.forEach(function (g) { st.add(g.it.g); }); this.links.forEach(function (l) { st.add(l.g); });
    if (this.tree) this.set(this.tree, { quick: true, keep: true });
    if (this.asked) this.offer(this.asked);
    this.links.forEach(function (l) { if (l.ends) { var e = q.ends(l.ends[0], l.ends[1]); l.a = e[0]; l.b = e[1]; l.dirty = true; } });
  };

  S.update = function (dt) {
    for (var k in this.items) {
      var it = this.items[k];
      if (it.wakeAt !== undefined && (it.wakeAt -= dt) <= 0) { it.g.visible = true; delete it.wakeAt; }
      if (!it.off) it.step(dt);
      if (it.kind === 'slot' && it.tile && it.tile !== this.items[it.tile.key]) it.tile.step(dt);
    }
    this.links.forEach(function (l) { l.step(dt); });
    if (this.gone.length) this.gone = this.gone.filter(function (g) { g.it.step(dt); g.t -= dt; if (g.t > 0) return true; g.it.dispose(); return false; });
  };

  /* Where a block (or a part of its expression) is on the screen, in pixels, with a little room round it. */
  S.rect = function (key, sel, more) {
    var it = typeof key === 'string' ? this.items[key] : key, m = more || 0;
    if (!it) return { x: -99, y: -99, w: 1, h: 1 };
    var b = sel ? it.spanOf(sel) : { x: it.v.x, y: it.v.y, w: it.v.w, h: it.v.h }, z = it.kind === 'tile' ? it.v.z + L.DEPTH : 0;
    var p = this.ov.px(b.x - b.w / 2 - m, b.y + b.h / 2 + m, z), q = this.ov.px(b.x + b.w / 2 + m, b.y - b.h / 2 - m, z);
    return { x: p.x, y: p.y, w: q.x - p.x, h: q.y - p.y };
  };
  L.Stage = Stage;
})();
