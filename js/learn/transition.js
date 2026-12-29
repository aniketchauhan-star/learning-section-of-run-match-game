/* Rune Match learning section: from the gate to the lesson's wall, and back.

   play()   The glowing block comes out of the gate, turns and flies towards us, while its neighbours go dark
            and sink back. Light spreads from it in a ring; where it has passed, the temple is out of focus and
            runes light up and fade. In front of that the lesson's place puts itself together: a wall comes up,
            the way the gate itself does, with the step before it; the pillars close in at both sides, the frieze
            comes down on them and the stone face after it; the plants grow, the block settles on the wall as the
            first thing of the lesson, and the face opens its eyes.
   back()   All that goes the way it came, the temple comes into focus again, and the lesson's last three
            blocks fly home into the gate.

   play() is one timeline (Skip: to its end at once). Where less motion is asked for, both are a short fade. */
(function () {
  'use strict';
  var RM = window.RM, H = RM.hud, L = RM.learn, M = RM.motion, D = M.DURATION, EZ = M.EASE;
  var X = L.transition = {};

  /* Where a block at height z in front of the wall covers a block of the gate exactly. r: that one's place on
     the screen, in pixels. */
  function over(O, r, z) {
    var s = O.scale(z + L.DEPTH), p = O.point(r.x + r.w / 2, r.y + r.h / 2, z + L.DEPTH);
    return { x: p.x, y: p.y, w: r.w / s, h: r.h / s, fs: r.h / s * RM.tex.commonExprSize() / 360 };
  }
  function goal(p) { return { x: p.x, y: p.y, w: p.w, h: p.h, fs: p.n.fs_ * p.k }; }
  function sound(tl, at, name, o) { tl.call(function () { RM.sfx(name, o); }, null, at); }

  /* o: { overlay, gate, cell: [row, column] of the block, expr, rect(cell): its place on the screen,
          lifted(): the block has left the gate, live(on): is the gate drawn anew from now on, frame by frame? } */
  X.play = function (o) {
    var O = o.overlay, B = O.board, at = O.at, head = O.head, stage = L.lesson.stage, end = goal(stage.plan(L.first(), 'x')), tile = new L.Tile('x', { e: o.expr, gate: true });
    RM.music(null, { fade: 1.5 });
    H.askAway(); H.hideChip(); H.el.shade.style.opacity = '0';

    function finish() {
      H.showSkip(false); H.puzzle(false); H.el.shade.style.opacity = '';
      O.set(true); B = O.board;
      tile.toks.forEach(function (t) { t.set({ x: t.a.x }); });
      tile.g.rotation.set(0, 0, 0); tile.still().set(Object.assign({ z: 0, out: 0, sel: 0, lit: 0, gate: 0 }, end));
      stage.add('x', tile);
      B.face.wake();
    }
    if (M.calm()) return H.fade(1, D.NORMAL).then(function () { o.lifted(); finish(); o.live(false); return H.fade(0, D.NORMAL); });

    return new Promise(function (ok) {
      var HIGH = 2.4, r = o.rect(o.cell), from = over(O, r, HIGH), v = tile.v, turn = { x: 0, y: 0 };
      var a = window.innerWidth / window.innerHeight, c = { x: (r.x + r.w / 2) / window.innerWidth, y: 1 - (r.y + r.h / 2) / window.innerHeight };
      var ring = { x: c.x, y: c.y, r: 0, e: 0 }, far = Math.hypot(Math.max(c.x, 1 - c.x) * a, Math.max(c.y, 1 - c.y)) + 0.12;
      var close = L.parse(o.expr), tl = M.timeline({ onUpdate: draw, onComplete: function () { finish(); ok(); } });
      function dust(t, y) { tl.call(function () { var q = O.board.D; if (!M.skipping) O.dust(y(q), q.outW / 2, 9); }, null, t); }
      function draw() { tile.dirty = true; tile.toks.forEach(function (t) { t.dirty = true; }); tile.g.rotation.set(turn.x, turn.y, 0); tile.step(0); if (O.wave) O.board.pose(); }

      // the block takes the place of the gate's own, and comes towards us; its letters move apart as it widens
      L.setRow(close, true);
      tile.toks.forEach(function (t, i) { t.v.x = close[i].x; tl.to(t.v, { x: t.a.x, duration: 1.0, ease: EZ.INOUT }, 0.5); });
      tile.set(Object.assign({ z: HIGH, out: 1, sel: 0.5 }, from)); tile.step(0);
      O.front.add(tile.g);
      o.gate.cellBlocks[o.cell[0]][o.cell[1]].group.visible = false; o.lifted();
      sound(tl, 0, 'energy', { volume: 0.5 });
      tl.to(v, { z: HIGH + 1.1, lit: 0.5, sel: 1, duration: D.REVEAL, ease: EZ.INOUT }, 0)
        .to(turn, { x: -0.16, y: 0.42, duration: D.REVEAL, ease: EZ.INOUT }, 0)
        // to the middle, where it waits for the wall (the light of the ring turns it into a stone of the lesson), and down on it
        .to(v, { x: end.x, y: end.y, w: end.w, h: end.h, fs: end.fs, duration: 1.0, ease: EZ.INOUT }, 0.5)
        .to(v, { z: 0.6, duration: 0.9, ease: EZ.INOUT }, 0.7)
        .to(turn, { x: 0, y: 0, duration: 1.0, ease: EZ.INOUT }, 0.6)
        .to(v, { gate: 0, duration: 0.8, ease: EZ.INOUT }, 1.0)
        .to(v, { z: 0, out: 0, sel: 0, lit: 0, duration: D.REVEAL, ease: EZ.INOUT }, 2.25);
      sound(tl, 2.72, 'tile_drop', { volume: 0.6 });

      // its neighbours go dark, the nearest first, and sink back into the gate
      o.gate.cellBlocks.forEach(function (row, i) {
        row.forEach(function (b, k) {
          var d = Math.hypot(i - o.cell[0], k - o.cell[1]);
          if (!d) return;
          tl.call(function () { b.dimTo = 1; }, null, d * 0.07);
          tl.to(b.group.position, { z: RM.Gate.REST_Z, duration: D.SLOW, ease: EZ.INOUT }, d * 0.07);
        });
      });

      // the ring of light: from here on the gate is a still picture
      tl.call(function () {
        for (var p in at) at[p] = 0;
        head.v.down = 0;
        O.wave = ring; O.board.pose(); O.board.g.visible = true; O.lightTo(O.scene);
        H.puzzle(false); H.el.shade.style.opacity = '';
        o.live(false);
      }, null, 0.6);
      sound(tl, 0.6, 'rune_light', { volume: 0.5 });
      tl.to(ring, { r: far, duration: 1.3, ease: EZ.INOUT }, 0.6)
        .to(ring, { e: 1, duration: D.NORMAL, ease: EZ.OUT }, 0.6)
        .to(ring, { e: 0, duration: D.REVEAL, ease: EZ.INOUT }, 1.75)
        .to(O, { z: 1, duration: 1.7, ease: EZ.INOUT }, 0.6)
      // the wall and what belongs to it: what comes to rest on stone is heard, and raises a little dust
        .to(at, { wall: 1, duration: 0.95, ease: EZ.OUT }, 1.25)
        .to(at, { step: 1, duration: D.REVEAL, ease: EZ.OUT }, 1.6)
        .to(at, { sides: 1, duration: D.REVEAL, ease: EZ.OUT }, 1.7)
        .to(at, { lintel: 1, duration: D.REVEAL, ease: EZ.OUT }, 1.92)
        .to(head.v, { down: 1, duration: D.REVEAL, ease: EZ.OUT }, 2.1)
        .to(at, { green: 1, duration: D.REVEAL, ease: EZ.OUT }, 2.25);
      sound(tl, 1.25, 'rumble', { volume: 0.4 });
      sound(tl, 1.85, 'tile_drop', { volume: 0.55, rate: 0.7 });
      sound(tl, 2.18, 'tile_drop', { volume: 0.9, rate: 0.55 });
      dust(1.85, function (q) { return q.foot; });
      dust(2.18, function (q) { return q.outH - 0.6; });
      tl.call(function () { O.board.face.wake(); }, null, 2.7);
      tl.to({}, { duration: D.NORMAL }, 2.85);             // (a breath)
      // Skip, once the gems beside it have faded: it takes their place
      tl.call(function () { H.showSkip(true, function () { M.skip(tl); }, 'btnSkip'); }, null, 0.45);
    });
  };

  /* o: { overlay, places: { key of a block on the wall: [row, column] on the gate }, rect(cell),
          landed(key, i): the block is home } The gate is drawn anew, frame by frame, all the while. */
  X.back = function (o) {
    var O = o.overlay, at = O.at, stage = L.lesson.stage, keys = Object.keys(o.places), HIGH = 0.8;      // (not so high that their shadows on the wall leave them)
    O.board.face.sleep();
    if (M.calm()) return H.fade(1, D.NORMAL).then(function () { stage.clear(); O.set(false); keys.forEach(o.landed); return H.fade(0, D.NORMAL); });
    return new Promise(function (ok) {
      var tiles = keys.map(function (k) { return stage.take(k); });
      var tl = M.timeline({ onUpdate: function () { tiles.forEach(function (t) { if (t) { t.dirty = true; t.step(0); } }); O.board.pose(); }, onComplete: function () { O.set(false); ok(); } });
      tiles.forEach(function (t, i) {
        if (!t) { tl.call(o.landed, [keys[i], i], 1); return; }
        var to = over(O, o.rect(o.places[keys[i]]), HIGH), go = 0.75 + i * 0.16;
        t.still(); O.front.add(t.g);
        tl.to(t.v, { z: HIGH, sel: 0.6, duration: D.SLOW, ease: EZ.OUT }, i * M.STAGGER.STEP)
          .to(t.v, Object.assign({ duration: D.REVEAL, ease: EZ.INOUT, gate: 1 }, to), go)
          .to(t.v, { sel: 0, duration: D.NORMAL, ease: EZ.IN }, go + D.REVEAL - D.NORMAL)
          .call(function () { tiles[i] = null; t.dispose(); o.landed(keys[i], i); }, null, go + D.REVEAL);
      });
      // the wall and what belongs to it, the way it came
      sound(tl, 0.2, 'rumble', { volume: 0.35 });
      tl.to(at, { green: 0, duration: D.NORMAL, ease: EZ.IN }, 0.05)
        .to(O.head.v, { down: 0, duration: D.SLOW, ease: EZ.IN }, 0.1)
        .to(at, { lintel: 0, duration: D.SLOW, ease: EZ.IN }, 0.24)
        .to(at, { sides: 0, duration: D.SLOW, ease: EZ.IN }, 0.34)
        .to(at, { step: 0, duration: D.SLOW, ease: EZ.IN }, 0.4)
        .to(at, { wall: 0, duration: D.REVEAL, ease: EZ.IN }, 0.4)
        .to(O, { k: 0, z: 0, duration: D.REVEAL, ease: EZ.INOUT }, 0.6);
    });
  };
})();
