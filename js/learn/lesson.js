/* Rune Match learning section: the lesson.
   Plays the slides of js/learn/slides.js on the board, one after the other. A slide says its line, and
   things come, one after the other, on the words that name them. What the voice speaks of stands in full
   light, all else falls back (look); when the line is over everything is in full light again. Where the
   slide asks something it waits for the answer. When it has been said the next slide follows by itself.
   Back, Pause, Skip and the list of all slides are always there.

   A slide's play(S) gets the run it belongs to. Leaving a slide ends its run: its waits are taken off
   the clock, and whatever it was still waiting for never comes, so nothing of it can reach into the
   next one. */
(function () {
  'use strict';
  var RM = window.RM, L = RM.learn, C = L.COLOR, V = RM.voice, M = RM.motion, D = M.DURATION, EZ = M.EASE;
  var X = L.lesson = {}, P = L.page, O, G, stage;
  var run = null, at = 0, finish = null, shown = false, turn = null;
  var REST = 1.0, LONGER = 1.4;          // the breath between two slides, when everything is seen again, and after a line that names something new
  var SOON = 0.18;                       // so long before its word a thing sets out, so that it is there when it is named
  var HOLD = RM.CONFIG.debug && /[?&]hold/.test(window.location.search);        // (for tests: a slide stays when it is over)

  /* ---------------- the run of one slide ---------------- */
  function Run(s) { this.s = s; this.dead = false; this.waits = []; this.demo = null; this.idle = 0; }
  var R = Run.prototype;
  R.live = function (p) { var me = this; return new Promise(function (ok) { p.then(function (v) { if (!me.dead) ok(v); }); }); };
  R.wait = function (sec) { var me = this; return new Promise(function (ok) { me.waits.push(M.later(sec, ok)); }); };
  /* One after the other: f(thing, i) for each thing of the list, gap seconds apart. */
  R.each = function (list, gap, f) {
    var me = this;
    return list.reduce(function (before, q, i) { return before.then(function () { f(q, i); return me.wait(gap); }); }, Promise.resolve());
  };
  R.sfx = function (name, o) { RM.sfx(name, o); };
  Object.defineProperty(R, 'tall', { get: function () { return O.board.D.tall; } });          // the screen is higher than wide
  Object.defineProperty(R, 'long', { get: function () { return !!O.board.D.long; } });        // it is a phone held upright
  Object.defineProperty(R, 'high', { get: function () { return !!O.board.D.high; } });        // so much higher that things stand one under the other
  Object.defineProperty(R, 'face', { get: function () { return O.board.face; } });

  /* A line goes up on the scroll (null: none): this opens as wide as the line needs, with the face at its end, or large in
     the middle for a line that stands alone (js/learn/overlay.js: header); for the next line it changes its width. */
  function line(key, o) {
    var q = key ? sheet(key) : null, t = O.header(!key ? 'none' : q.big ? 'center' : 'line', false, q);
    if (key && P.said && P.said !== key && !t) O.turn();
    if (q) P.place(q.at.x, q.at.y, q.m);
    P.say(key, Object.assign({ wait: t }, o));
  }
  /* The sheet for a line, and where its words stand on the screen. */
  function sheet(key) {
    var B = O.board.D, u = O.unit, big = !!(run && run.s && run.s.center), tall = B.tall, Q = L.Board;
    var m = P.measure(key, { size: u * (big ? (tall ? 0.66 : 1.0) : tall ? (B.long ? 0.46 : 0.42) : 0.424 * RM.util.clamp(50 / u, 1, 1.25)), room: Q.room(B, big) * u, one: big ? 0.9 : tall ? 1 : 0.94, rows: big ? 3 : tall ? 3 : 2 });
    var h = m.h / u, q = Q.sheet(B, m.w / u, big ? h : Math.max(tall ? 0.9 : 1.0, h + (tall ? 0.28 : 0.42)), big);
    q.big = big; q.m = m; q.at = O.px(q.t, q.y - B.cy);
    return q;
  }
  /* A line, spoken (its key). o: { yes, no } for the answer's colour. */
  R.say = function (key, o) { line(key, o); return this.live(V.say(key)); };
  /* A heading only. */
  R.title = function (key) { line(key); };
  /* Spoken, while the line at the top stays what it is. */
  R.speak = function (key) { return this.live(V.say(key)); };
  /* The n-th mark | of the line being said (early: so many seconds before it). */
  R.at = function (n, early) { return this.live(V.at(n, early)); };
  R.over = function () { return this.live(V.over()); };

  /* ---------------- the picture ---------------- */
  R.scene = function (tree, o) { return this.wait(stage.set(tree, o)); };
  /* All of the picture is new, and nothing of it is seen yet: it comes by show(), or on its word by come(). */
  R.fresh = function (tree) { stage.set(tree, { wait: true }); };
  R.show = function (keys, gap) { stage.show(keys, gap); };
  /* They come on the n-th mark, one after the other. The promise resolves when the last one is there. */
  R.come = function (n, keys, gap) {
    var me = this, all = [].concat(keys);
    return this.at(n, SOON).then(function () { stage.show(all, gap); RM.sfx('tile_select', { volume: 0.22, rate: 0.9 }); return me.wait((all.length - 1) * (gap || 0) + D.SLOW); });
  };
  /* What is on the wall is over and done with, but it stays, far back, until on the n-th mark (0: at once) the new picture
     takes its place. Of that come: keys (none: everything), one after the other. */
  R.instead = function (n, tree, keys, gap) {
    var me = this, all = [].concat(keys || L.B.names(tree));
    if (n) stage.look([]);
    return (n ? this.at(n, 0.3) : Promise.resolve()).then(function () { me.fresh(tree); stage.show(all, gap); RM.sfx('tile_select', { volume: 0.22, rate: 0.9 }); return me.wait((all.length - 1) * (gap || 0) + D.SLOW); });
  };
  /* What the voice speaks of now: it stands in full light, all else falls back. keys: 'l', or 'l/coef' for a part of what is on
     it (js/learn/stage.js: look); more: these too. Without keys everything is in full light. */
  R.look = function (keys, more) { stage.look(keys || null, more); };
  /* In a question: on its n-th mark it names these. They come forward a little and stand in full light until it has been
     asked, or until the player answers. */
  R.point = function (n, keys, gap) {
    var me = this, now = this.pointing = {};
    this.at(n).then(function () {
      if (me.pointing !== now) return;
      me.look(keys); me.hop(keys, gap);
      Promise.all([me.over(), me.wait(0.9)]).then(function () { if (me.pointing === now) me.look(null); });
    });
  };
  /* The pieces of an expression that were held back (hold) come. */
  R.bring = function (key, sel) { var t = this.tileOf(key); if (t) t.bring(sel); RM.sfx('tile_select', { volume: 0.26, rate: 1.15 }); };
  /* These pieces are named now: they beat once. */
  R.beat = function (keys, sel) { var me = this; [].concat(keys).forEach(function (k) { var t = me.tileOf(k); if (t) t.beat(sel); }); };
  R.item = function (key) { return stage.items[key]; };
  R.tileOf = function (key) { var it = stage.items[key]; return it && it.kind === 'slot' ? it.tile : it; };
  /* Light up what a block should show, and nothing else. list: [[what, style], ...] */
  R.marks = function (keys, list, quiet) {
    var me = this;
    [].concat(keys).forEach(function (k) { var t = me.tileOf(k); if (t) t.setMarks(list, false, true); });
    if (!quiet) RM.sfx('tile_select', { volume: 0.32, rate: 1.1 });
  };
  /* The voice names a part of several blocks: that part stays in full light on all of them, the rest falls back, and it lights
     up on one after the other. list: as for marks, or what gives it (key, i). with: what else stays in full light. */
  R.light = function (keys, list, gap, with_) { return this.steps([].concat(keys).map(function (k, i) { return [k, typeof list === 'function' ? list(k, i) : list]; }), gap, with_); };
  /* The same, but every mark of the list for itself: first all of the first block, then those of the next. */
  R.trace = function (keys, list, gap, with_) {
    var out = [];
    [].concat(keys).forEach(function (k, i) {
      var all = typeof list === 'function' ? list(k, i) : list, lit = all.filter(bright), rest = all.filter(function (m) { return !bright(m); });
      lit.forEach(function (m, j) { out.push([k, rest.concat(lit.slice(0, j + 1))]); });
    });
    return this.steps(out, gap, with_);
  };
  function bright(m) { return m[1] !== 'pale'; }
  /* steps: [[block, its marks], ...] */
  R.steps = function (steps, gap, with_) {
    var me = this;
    this.look([].concat.apply(with_ || [], steps.map(function (q) { return q[1].filter(bright).map(function (m) { return q[0] + '/' + m[0]; }); })));
    return this.each(steps, gap === undefined ? 0.3 : gap, function (q, i) { me.marks(q[0], q[1], true); RM.sfx('tile_select', { volume: 0.3, rate: 1.05 + 0.08 * i }); });
  };
  /* When the line is over: what was lit up to go with a word is quiet again, everything is in full light, frames and ticks go,
     and the blocks look as on the storyboard's page (list: the marks they keep). */
  R.calm = function (keys, list) { var me = this; return this.over().then(function () { return me.wait(0.25); }).then(function () { me.look(null); me.marks(keys, list || [], true); [].concat(keys).forEach(function (k) { var t = me.tileOf(k); if (t) t.outline(null).good(true); }); return me.wait(D.NORMAL); }); };
  R.write = function (key, expr, dur) { var t = this.tileOf(key); if (t) { t.write(expr, { dur: dur }); if (t.node && t.node.e !== undefined) t.node.e = expr; } };
  R.ring = function (keys, color) { [].concat(keys).forEach(function (k) { var it = stage.items[k]; if (!it) return; if (it.kind === 'slot') stage.ring(k, color); else it.outline(color); }); };
  R.dim = function (keys, k) { var me = this; [].concat(keys).forEach(function (key) { var t = me.tileOf(key); if (t) t.to({ dim: k }, { dur: D.NORMAL }); }); };
  R.link = function (from, to) { stage.link(from, to); RM.sfx('energy', { volume: 0.3 }); };
  /* The two blocks l and r go together until they nearly touch, and light up (they belong together), or away from each
     other; and back. What stands under a block goes with it. */
  R.join = function (on) {
    var l = stage.items.l, r = stage.items.r; if (!l || !r) return;
    var a = l.goal, b = r.goal, w = Math.abs(a.x - b.x) > Math.abs(a.y - b.y) ? 'x' : 'y', gap = Math.abs(a[w] - b[w]) - (w === 'x' ? a.w + b.w : a.h + b.h) / 2;
    var free = w === 'x' || !Object.keys(stage.items).some(function (k) { var g = stage.items[k].goal; return g && g !== a && g !== b && (g.y - a.y) * (g.y - b.y) < 0; });      // (one under the other, with words between them: only a little)
    var by = on ? free ? Math.max(0, gap / 2 - 0.07) : 0.1 : -Math.max(0.04, w === 'x' ? Math.min(0.34, O.board.D.x1 + 0.2 - Math.abs(a.x) - a.w / 2) : 0.1);
    [a, b].forEach(function (p, i) {
      for (var k in stage.items) (function (t) {
        var g = t.goal, to = {}, home = {}, d = (i ? b[w] - a[w] : a[w] - b[w]) > 0 ? -by : by;
        if (!g || t.off || (w === 'x' ? Math.abs(g.x - p.x) > p.w / 2 || g.y > p.y : g !== p)) return;
        to[w] = g[w] + d; home[w] = g[w];
        t.to(to, { dur: D.SLOW, ease: EZ.INOUT }).to(home, { dur: D.SLOW, delay: 1.35, ease: EZ.INOUT });
      })(stage.items[k]);
    });
    if (on) [l, r].forEach(function (t) { t.outline(C.right, { delay: D.NORMAL }).to({ out: 0 }, { dur: D.SLOW, delay: 1.45, ease: EZ.INOUT }); });
  };
  /* "This one": a block comes forward a little and goes back. */
  R.hop = function (keys, gap) { var me = this; [].concat(keys).forEach(function (k, i) { var t = me.tileOf(k); if (t && t.kind === 'tile') M.hop(t, { delay: i * (gap || 0) }); }); };

  /* ---------------- right and wrong ---------------- */
  /* A mint frame and a small tick that draws itself. color: the frame's (a pair keeps its own). */
  R.tick = function (keys, gap, color) {
    var me = this;
    [].concat(keys).forEach(function (k, i) {
      var t = me.tileOf(k); if (!t || !t.good) return;
      t.outline(color || C.right, { delay: i * (gap || 0) }); t.good(false, i * (gap || 0));
    });
  };
  /* Right: the face is glad, one soft chime, and the ticks. */
  R.right = function (keys) { this.face.mood('glad'); RM.sfx('match', { volume: 0.5 }); if (keys) this.tick(keys, M.STAGGER.STEP); };
  /* Not right yet: a short shake, a low tone, and what to look at: as long as that is said, everything else falls back (or
     until the player goes on). look: what stays in full light with the wrong ones. */
  R.wrong = function (key, keys, look) {
    var me = this, all = [].concat(keys || []);
    this.face.mood('think'); RM.sfx('swap_invalid', { volume: 0.5 });
    all.forEach(function (k) { var t = me.tileOf(k) || stage.items[k]; if (t) t.shakeNo(); });
    if (look) this.look(all.concat(look));
    return this.say(key, { no: true }).then(function () { if (me.asking) me.look(null); });
  };
  /* Everything of a part has been found: a soft light behind it all, once, and one chime. */
  R.bloom = function () { stage.bloom(); RM.sfx('all_runes', { volume: 0.45 }); };
  /* The question stands at the top again (the player has read what was wrong and goes on). */
  R.again = function () { if (P.said !== this.asked) { line(this.asked); this.face.mood('ask'); } };
  R.ask = function () { this.asked = P.said || this.s.say; this.face.mood('ask'); this.asking = true; this.idle = 0; };
  R.done = function () { this.asking = false; this.showHow(null); P.clearHits(); };
  R.touched = function () { this.idle = 0; this.showHow(null); this.pointing = null; this.look(null); };
  /* The pointing hand (js/motion.js: tapHand, dragHand) after a moment, or null: away with it. */
  R.showHow = function (make, after) {
    if (this.demo) { this.demo.kill(); this.demo = null; }
    P.hand(null);
    if (!make) return;
    var me = this;
    this.demo = M.later(after, function () { me.demo = make(P.hand); });
  };

  /* ---------------- boxes with a list ----------------
     o.boxes: { key: { of: [answers], right: answer, name: how it is called aloud } }
     o.wrong(key, answer): what to say, or { say, mark: [block, what], look: what stays in full light while that is said }
     The answers are looked at when every box has one. The right ones stay; the others ask again. */
  R.fill = function (o) {
    this.task = { kind: 'fill', o: o };
    var me = this, keys = Object.keys(o.boxes), got = {}, ok = {}, bad = {}, hits = {}, marked = null;
    stage.offer(o.boxes);
    this.ask();
    function text(e) { return e.charAt(0) === '"' ? e.slice(1) : '{' + e + '}'; }
    function name(k) { return L.plain(o.boxes[k].name); }
    return new Promise(function (done) {
      keys.forEach(function (k) {
        hits[k] = P.hit({ id: k, label: T('aChoose', { name: name(k) }), rect: function () { return stage.rect(k); }, tap: function () { open(k); }, hover: function (on) { light(k, on); } });
      });
      function light(k, on) { var s = stage.items[k]; [s, s && s.tile].forEach(function (q) { if (q) q.to({ lit: on ? 0.4 : 0 }, { dur: D.INSTANT }); }); }
      function open(k) {
        if (P.list && P.list.key === k) { P.closeList(); return; }
        me.touched(); me.again(); clear();
        RM.sfx('ui_click', { volume: 0.5 });
        if (bad[k]) stage.ring(k, null);
        P.openList({ key: k, rect: stage.rect(k), options: o.boxes[k].of.map(text), label: name(k), unit: O.unit * stage.items[k].goal.k,
          pick: function (i) { choose(k, o.boxes[k].of[i]); }, close: function () { if (bad[k]) stage.ring(k, C.wrong); } });
      }
      function clear() { if (marked) { var t = me.tileOf(marked[0]); if (t) t.unmark(marked[1]); marked = null; } }
      function choose(k, e) {
        got[k] = e; delete bad[k]; stage.fill(k, e); RM.sfx('tile_drop', { volume: 0.5 });
        hits[k].label(T('aChosen', { name: name(k), answer: L.spoken(e) }));
        hits[k].b.focus({ preventScroll: true });
        if (keys.every(function (q) { return got[q] !== undefined && !bad[q]; })) me.wait(0.45).then(check);
      }
      function check() {
        var wrong = [];
        keys.forEach(function (k) {
          if (ok[k]) return;
          if (got[k] === o.boxes[k].right) { ok[k] = true; hits[k].remove(); stage.lock(k); me.tick(k); } else { bad[k] = true; wrong.push(k); stage.ring(k, C.wrong); }
        });
        if (!wrong.length) { me.done(); me.right(); done(); return; }
        var w = o.wrong(wrong[0], got[wrong[0]]);
        if (typeof w === 'string') w = { say: w };
        me.wrong(w.say, wrong[0], w.look || (w.mark ? w.mark.join('/') : null));
        wrong.slice(1).forEach(function (k) { var t = me.tileOf(k); if (t) t.shakeNo(); });
        if (w.mark) { var t = me.tileOf(w.mark[0]); if (t) t.mark(w.mark[1], 'r'); marked = [w.mark[0], w.mark[1]]; }
      }
    });
  };

  /* ---------------- counting terms by tapping them ----------------
     o.sets: { block: { n: how many terms, out: the block that shows the count } } */
  R.count = function (o) {
    this.task = { kind: 'count', o: o };
    var me = this, left = 0, all = [];
    this.ask();
    return new Promise(function (done) {
      Object.keys(o.sets).forEach(function (k) {
        var set = o.sets[k], had = 0;
        left += set.n;
        for (var i = 0; i < set.n; i++) (function (i) {
          var h = P.hit({ id: k + i, label: T('aTermOf', { n: i + 1, term: L.spoken(stage.items[k].expr) }), rect: function () { var r = stage.rect(k, 'term:' + i, 0.12), a = stage.rect(k), want = Math.min(a.w / set.n, Math.max(r.w, 46)); return { x: r.x + (r.w - want) / 2, y: a.y, w: want, h: a.h }; },
            tap: function () {
              me.touched(); h.remove(); had++; left--;
              me.tileOf(k).mark('term:' + i, 'y');
              RM.sfx('tile_select', { volume: 0.55, rate: 0.9 + had * 0.14 });
              me.write(set.out, o.text(had));
              if (had === set.n) { me.tick(set.out); RM.sfx('match', { volume: 0.35 }); }
              if (!left) { me.done(); me.face.mood('glad'); me.wait(0.7).then(done); }
            } });
          all.push(h);
        })(i);
      });
      function next() { var h = all.filter(function (q) { return P.hits.indexOf(q) >= 0; })[0], a = h && h.o.rect(); return a ? { x: a.x + a.w * 0.6, y: a.y + a.h * 0.8 } : null; }
      me.showHow(function (hand) { return M.tapHand(next, hand); }, 1.6);
    });
  };

  /* ---------------- two blocks that go together ----------------
     o: { blocks: [keys], pair(a, b): true, or what to say, matched(n) } */
  R.pairs = function (o) {
    this.task = { kind: 'pairs', o: o };
    var me = this, first = null, n = 0, hits = {}, busy = false;
    this.ask();
    return new Promise(function (done) {
      o.blocks.forEach(function (k) {
        hits[k] = P.hit({ id: k, label: L.spoken(stage.items[k].expr), rect: function () { return stage.rect(k); }, tap: function () { tap(k); }, hover: function (on) { var t = stage.items[k]; if (t && first !== k) t.to({ lit: on ? 0.35 : 0 }, { dur: D.INSTANT }); } });
      });
      function lift(k, on) { stage.items[k].to({ z: on ? 0.3 : 0, sel: on ? 1 : 0, lit: on ? 0.4 : 0 }, { dur: D.FAST, ease: EZ.OUT }); }
      function tap(k) {
        if (busy) return;
        me.touched(); me.again();
        if (first === k) { lift(k, false); first = null; RM.sfx('tile_select', { volume: 0.4, rate: 0.85 }); return; }
        RM.sfx('tile_select', { volume: 0.55 });
        lift(k, true);
        if (!first) { first = k; return; }
        var a = first, r = o.pair(a, k);
        first = null; busy = true;
        me.wait(D.NORMAL).then(function () {
          busy = false; lift(a, false); lift(k, false);
          if (r !== true) { me.wrong(r, [a, k], []); return; }
          var c = C.pairs[n % C.pairs.length]; n++;
          me.tick([a, k], 0, c); RM.sfx('match', { volume: 0.5, rate: 0.94 + n * 0.05 });
          me.face.mood('glad'); hits[a].remove(); hits[k].remove(); o.matched(n);
          if (n * 2 === o.blocks.length) { me.done(); me.wait(0.7).then(done); }
        });
      }
    });
  };

  /* ---------------- blocks that are dragged into boxes ----------------
     With a finger or the mouse, or: tap a block, then tap a box.
     o: { blocks: [keys], boxes: [keys], group(box): boxes that stand for the same thing, need: how many,
          name(box), fits(block, box): true, or what to say, look(block, box): what stays in full light while that is said,
          miss(block, box): what happens then } */
  R.drag = function (o) {
    this.task = { kind: 'drag', o: o };
    var me = this, held = null, hits = {}, put = 0, off = { x: 0, y: 0 }, over = null, busy = false, red = null;
    this.ask();
    /* The one that was wrong has its red frame as long as the hint is said, or until the player goes on. */
    function forget() { if (red) { red.outline(null); red = null; } }
    function touched() { me.touched(); forget(); }
    function full(b) { return !!stage.items[b].tile; }
    function free(b) { return (o.group ? o.group(b) : [b]).filter(function (q) { return !full(q); })[0]; }
    function rim(b, on) { if (b) stage.items[b].to({ lit: on ? 1 : 0 }, { dur: D.INSTANT }); }
    return new Promise(function (done) {
      function choose(k) {
        if (held && stage.items[held] && !stage.items[held].home) stage.sendHome(held);
        held = k;
        if (k) { stage.items[k].to({ z: 0.45, sel: 1, s: 1.03 }, { dur: D.FAST, ease: EZ.OUT }); RM.sfx('tile_select', { volume: 0.55 }); }
        o.boxes.forEach(function (b) { stage.items[b].calling = !!k; if (hits[b]) hits[b].enable(!!k); });
      }
      function drop(k, b) {
        held = null; rim(over, false); over = null;
        o.boxes.forEach(function (q) { stage.items[q].calling = false; hits[q].enable(false); });
        var r = o.fits(k, b);
        if (r === true) {
          stage.put(k, free(b)); hits[k].remove(); put++;
          RM.sfx('tile_drop', { volume: 0.6 }); me.face.mood('glad');
          me.wait(D.NORMAL).then(function () { me.tick(k); RM.sfx('match', { volume: 0.35, rate: 0.94 + put * 0.04 }); });
          if (put === o.need) { me.done(); me.wait(0.9).then(done); }
          return;
        }
        if (o.miss) { busy = true; o.miss(k, b, r).then(function () { busy = false; }); return; }
        var t = red = stage.items[k]; t.to({ z: 0.45 }, { dur: D.INSTANT }); t.outline(C.wrong);
        me.wrong(r, k, o.look ? o.look(k, b) : null).then(forget); me.wait(D.REVEAL).then(function () { stage.sendHome(k); if (red !== t) t.outline(null); });
      }
      function under(x, y) {
        var best = null, far = 1e9;
        o.boxes.forEach(function (b) {
          var r = stage.rect(b), m = Math.max(16, r.h * 0.45), dx = Math.max(0, Math.abs(x - r.x - r.w / 2) - r.w / 2), dy = Math.max(0, Math.abs(y - r.y - r.h / 2) - r.h / 2), d = Math.hypot(dx, dy);
          if (d < m && d < far && free(b)) { best = b; far = d; }
        });
        return best;
      }
      o.blocks.forEach(function (k) {
        var it = stage.items[k];
        hits[k] = P.hit({ id: k, cls: 'grab', label: T('aDrag', { term: L.spoken(it.expr) }), rect: function () { return stage.rect(k); },
          hover: function (on) { if (held !== k && !it.home) it.to({ lit: on ? 0.35 : 0 }, { dur: D.INSTANT }); },
          tap: function () { if (busy) return; touched(); me.again(); if (held === k) choose(null); else choose(k); },
          drag: {      // the block keeps to the finger, without a tween
            start: function (x, y) { if (busy) return; touched(); me.again(); choose(k); it.still().set({ z: 1.0, sel: 0.7 }); it.to({ s: 1.03 }, { dur: D.INSTANT }); var p = O.point(x, y, it.v.z + L.DEPTH); off = { x: it.v.x - p.x, y: it.v.y - p.y }; },
            move: function (x, y) { if (held !== k) return; var p = O.point(x, y, it.v.z + L.DEPTH), b = under(x, y); it.set({ x: p.x + off.x, y: p.y + off.y }); if (b !== over) { rim(over, false); rim(b, true); over = b; } },
            end: function (x, y, lost) { if (held !== k) return; var b = lost ? null : under(x, y); if (b) drop(k, b); else { choose(null); stage.sendHome(k); RM.sfx('tile_swap', { volume: 0.35 }); } }
          } });
      });
      o.boxes.forEach(function (b) {
        stage.items[b].calling = false;
        hits[b] = P.hit({ id: b, label: T('aEmpty', { name: o.name(b) }), rect: function () { return stage.rect(b); }, tap: function () { if (!held || busy) return; touched(); if (!free(b)) return; drop(held, b); } });
        hits[b].enable(false);
      });
      // the hand shows how it is done, twice
      var first = o.blocks.filter(function (k) { return o.boxes.some(function (b) { return o.fits(k, b) === true; }); })[0];
      function from() { var r = stage.rect(first); return { x: r.x + r.w * 0.6, y: r.y + r.h * 0.7 }; }
      function to() { var r = stage.rect(o.boxes.filter(function (b) { return o.fits(first, b) === true && !full(b); })[0] || o.boxes[0]); return { x: r.x + r.w * 0.55, y: r.y + r.h * 0.6 }; }
      me.showHow(function (hand) { return M.dragHand(from, to, hand, { repeat: 1, repeatDelay: 0.2, onComplete: function () { me.showHow(null); } }); }, 1.4);
    });
  };

  /* Slide 98: a rune was put in the wrong group. It comes to the middle and is taken apart, its terms
     are counted, that gives its group, and it goes back to where it was. */
  R.aside = function (k, expr, kind) {
    var me = this, n = L.termCount(expr), t = stage.items[k];
    function hits(on) { P.hits.forEach(function (h) { h.b.style.visibility = on ? '' : 'hidden'; }); }
    t.outline(C.wrong); t.shakeNo();
    this.face.mood('think'); RM.sfx('swap_invalid', { volume: 0.5 });
    hits(false);
    var said = this.say('fbUnlike', { no: true });
    return this.wait(0.45).then(function () {
      t.outline(null);
      stage.aside(L.apart(k, expr, kind), k);
      return me.wait(0.75);
    }).then(function () { me.sfx('energy', { volume: 0.35 }); return me.each(Array.apply(null, Array(n)), 0.4, function (q, i) { me.look([k + '/term:' + i, 'q' + i], i); me.show('q' + i); }); })
      .then(function () { return me.wait(0.4); })
      .then(function () { me.show('qn'); return me.wait(0.75); })
      .then(function () { me.look(null); me.show('qk'); me.sfx('rune_light', { volume: 0.25 }); return said; })
      .then(function () { return me.wait(1.3); })
      .then(function () { stage.aside(null); stage.sendHome(k); return me.wait(0.6); })
      .then(function () { hits(true); me.again(); });
  };

  /* ---------------- from slide to slide ---------------- */
  function halt() {
    if (run) { run.dead = true; run.showHow(null); run.waits.forEach(function (w) { w.kill(); }); run.waits = []; }
    run = null; V.stop(); P.clearHits(); P.hand(null);
  }
  function start(n) {
    halt();
    if (G.paused) pause(false);
    var s = L.slides[n], r = run = new Run(s);
    at = n;
    P.el.backBtn.disabled = n === L.order[0];
    if (stage.links.length) stage.clearLinks();
    r.face.mood(null);
    place();
    var i = L.order.indexOf(n);
    V.soon([s.say].concat(L.order.slice(i + 1, i + 3).map(function (k) { return L.slides[k].say; })).filter(Boolean));
    if (s.say) { if (P.said === s.say) P.said = null; r.say(s.say); } else line(null);
    s.play(r).then(function () { return r.over(); }).then(function () { r.look(null); return HOLD ? new Promise(function () { X.held = n; }) : r.wait(s.rest !== undefined ? s.rest : /\*/.test(s.say ? T(s.say) : '') ? LONGER : REST); }).then(function () { if (run === r) onward(); })['catch'](function (e) { console.error('slide ' + n, e); if (run === r) r.wait(1.5).then(function () { onward(); }); });
  }
  /* On to the next slide; after the last one the lesson is over. */
  function onward() { var n = L.order[L.order.indexOf(at) + 1]; if (n === undefined) end(); else start(n); }
  function back() { var i = L.order.indexOf(at); start(L.order[Math.max(0, i - 1)]); }
  function next() { if (run) onward(); }

  /* The last slide is over: its three blocks turn into the gate's, and go home to it (js/learn/transition.js). */
  function end() {
    halt();
    var f = finish; finish = null;
    var r = run = new Run({});
    line(null); closeMenu(); hide();
    r.wait(Math.max(1.15, stage.set(L.last()))).then(function () { halt(); if (f) f(); });
  }
  function pause(on) {
    if (on === G.paused) return;
    G.paused = on; P.paused(on); V.pause(on);
    if (on) P.closeList();
  }
  X.go = function (n) { if (shown && L.slides[n]) { closeMenu(); start(n); } };

  /* ---------------- the parts of the lesson ---------------- */
  X.partOf = function (n) { var p = 0; L.PARTS.forEach(function (q, i) { if (n >= q.from) p = i; }); return p; };

  /* ---------------- where everything lies on the screen ---------------- */
  function place() {
    var B = O.board.D, half = B.outW / 2 - B.edge, t = O.px(-half, B.low - B.cy), b = O.px(half, B.low - B.cy - B.bar);
    // Back, Pause and Next below on the right; sound and the list of slides beside the scroll (or below on the left)
    var size = P.ledge(t.y, b.y - t.y, t.x, b.x);
    P.corner(O.px(0, B.round - B.cy).y, t.x, size * (B.tall ? 1 : L.Board.SMALL), B.tall);
    tapFace();
  }
  /* The place of the face, for whoever wants to hear the line again. */
  function tapFace() {
    var B = O.board.D, f = O.board.head.at, p = O.px(f.x - f.w / 2, f.y - B.cy + f.h / 2), q = O.px(f.x + f.w / 2, f.y - B.cy - f.h / 2), e = P.el.faceBtn.style;
    e.left = p.x + 'px'; e.top = Math.max(0, p.y) + 'px'; e.width = (q.x - p.x) + 'px'; e.height = (q.y - Math.max(0, p.y)) + 'px';
  }
  /* The lesson's things on the page come in, or go. */
  function reveal() {
    P.el.lesson.classList.add('in'); P.el.menuBtn.hidden = false; shown = true; RM.input.off = true;
    M.enter([P.el.bar, P.el.topRight]);
  }
  function hide() { P.el.lesson.classList.remove('in'); P.el.menuBtn.hidden = true; shown = false; RM.input.off = false; M.enter(P.el.topRight); }

  /* ---------------- the list of all slides ---------------- */
  function menuOpen() { return P.el.menu.classList.contains('in'); }
  function closeMenu() { if (!menuOpen()) return; P.el.menu.classList.remove('in'); P.el.menuBtn.setAttribute('aria-expanded', 'false'); M.closeModal(P.el.menu); }
  function openMenu() {
    var m = P.el.menu, now = null;
    m.textContent = '';
    L.order.forEach(function (n) {
      var s = L.slides[n], p = X.partOf(n), b = document.createElement('button');
      if (L.PARTS[p].from === n) { var h = document.createElement('h2'); h.textContent = (p + 1) + '. ' + T(L.PARTS[p].name); m.appendChild(h); }
      b.type = 'button'; b.setAttribute('role', 'menuitem');
      b.innerHTML = '<b>' + n + '</b><span>' + L.html(L.line(s.name ? T(s.name, s.fill) : T(s.say)).replace(/\*/g, '')) + '</span>' + (s.task ? '<i class="q"></i>' : '');
      if (s.task) b.lastChild.textContent = T('mTask');
      if (n === at) { b.className = 'now'; now = b; }
      b.onclick = function () { RM.sfx('ui_click', { volume: 0.5 }); X.go(n); };
      m.appendChild(b);
    });
    m.classList.add('in'); P.el.menuBtn.setAttribute('aria-expanded', 'true');
    M.openModal(m, { transformOrigin: O.board.D.tall ? '0% 100%' : '100% 0%' });
    if (now) { m.scrollTop = now.offsetTop - m.clientHeight / 2; now.focus({ preventScroll: true }); }
  }

  /* ---------------- buttons and keys ---------------- */
  function wire() {
    function click(b, f) { P.el[b].onclick = function () { RM.sfx('ui_click', { volume: 0.5 }); f(); }; }
    click('backBtn', back); click('nextBtn', next);
    click('pauseBtn', function () { pause(!G.paused); });
    P.el.paused.onclick = function () { pause(false); };
    click('menuBtn', function () { if (menuOpen()) closeMenu(); else openMenu(); });
    P.el.faceBtn.onclick = function () { if (!run || G.paused) return; var t = P.said || run.s.say; if (t && !V.speaking()) run.speak(t); };
    window.addEventListener('pointerdown', function (e) {
      if (P.list && !P.el.list.contains(e.target) && !(e.target.classList && e.target.classList.contains('hit'))) P.closeList();
      if (menuOpen() && !P.el.menu.contains(e.target) && !P.el.menuBtn.contains(e.target)) closeMenu();
    });
    window.addEventListener('keydown', function (e) {
      if (!shown || e.ctrlKey || e.metaKey || e.altKey) return;
      if (P.listKey(e)) { e.preventDefault(); return; }
      var on = document.activeElement, free = !on || on === document.body;
      if (menuOpen()) {
        var all = Array.prototype.slice.call(P.el.menu.querySelectorAll('button')), i = all.indexOf(on);
        if (e.key === 'Escape') { closeMenu(); P.el.menuBtn.focus(); } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); (all[i + (e.key === 'ArrowDown' ? 1 : -1)] || on).focus(); }
        return;
      }
      if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); next(); }
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); back(); }
      else if (e.key === 'p' || e.key === 'P' || (e.key === ' ' && free)) { e.preventDefault(); pause(!G.paused); }
    });
  }

  /* ---------------- for the director (js/main.js) and the transition ---------------- */
  X.init = function (o) { O = o.overlay; G = o.G; stage = X.stage = new L.Stage(O); O.onHead = tapFace; P.init(); wire(); };
  /* Play from a slide on. The promise resolves after the last one. */
  X.play = function (from) {
    O.board.face.wake();
    reveal();
    return new Promise(function (ok) { finish = ok; start(L.slides[from] ? from : L.order.filter(function (n) { return n >= from; })[0] || L.order[0]); });
  };
  /* Off the board, whatever is on it. */
  X.empty = function () { halt(); stage.clear(); P.say(null); };
  X.shut = function () {
    if (G.paused) pause(false);
    halt(); closeMenu(); finish = null; hide();
    if (O.board) O.board.face.sleep();
  };
  /* The board is a new one (the first, or for a new size of the screen). */
  X.fit = function (first) {
    var B = O.board.D, shape = ['tall', 'long', 'high', 'square'].filter(function (k) { return B[k]; }).join(), turned = !first && turn !== shape; turn = shape;
    if (!first) { stage.move(); P.closeList(); }
    if (shown) O.board.face.wake();
    if (P.said && shown) { var q = sheet(P.said); O.header(q.big ? 'center' : 'line', true, q); P.place(q.at.x, q.at.y, q.m); }
    place();
    // the screen has another shape (it has been turned): its slide is set anew, as it is laid out for that one
    if (turned && shown && run && run.s.n) start(at);
  };
  X.update = function (dt) {
    var r = run;
    if (r && r.asking && dt > 0 && !r.demo && !V.speaking()) { r.idle += dt; if (r.idle > 14 && !P.list) { r.idle = 0; RM.sfx('hint', { volume: 0.3 }); } }
    stage.update(dt);
    if (O.board) O.board.face.mouth = shown ? V.level() : 0;
    P.hits.forEach(P.track);
  };
  Object.defineProperty(X, 'at', { get: function () { return at; } });
  Object.defineProperty(X, 'run', { get: function () { return run; } });
  X.next = next; X.back = back; X.pause = pause; X.sheet = sheet;
})();
