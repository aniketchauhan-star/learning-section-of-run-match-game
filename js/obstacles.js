/* Rune Match 3D: the walking lane and everything on it, built from a chamber's `path` in
   js/levels.js: pits, blocks, high ledges, low slabs, floors that break, stones that carry her,
   ice, fire jets, the Wind Rune and the checkpoint stones. A chamber only supplies the materials
   (its `style`), so the rules are the same everywhere and js/main.js handles one kind of ground.

     ch.ground     [{ x0, x1, y, off, mover, tile }]   what she can stand on (off: gone for now)
     ch.solids     [{ x0, x1, y0, y1 }]                walls she cannot walk through
     ch.overheads  [{ x0, x1, y }]                     low things to slide under
     ch.ice        [{ x0, x1 }]                        slippery stretches
     ch.hazards    [{ x, hw, h, on }]                  fire: it pushes her back, never more
     ch.spots      [{ x0, x1, teach, cue, ... }]       where a move is needed (for the prompts)
   step() runs before she moves, so a stone can carry her; reset() puts everything back. */
(function () {
  'use strict';
  var RM = window.RM, U = RM.util, E = RM.ease;
  var O = RM.obstacles = {};
  var BZ = -0.2;                        // obstacles stand on the lane's middle line, a little back

  // the prompt that belongs to each kind of obstacle
  var NEED = { gap: 'jump', block: 'jump', slab: 'slide', crumble: 'crumble', mover: 'mover', ice: 'ice', flame: 'flame', ledge: 'ledge' };

  function add(ch, geo, m, x, y, z, o) {
    o = o || {};
    var me = new THREE.Mesh(geo, m);
    me.position.set(x, y, z);
    if (o.rx) me.rotation.x = o.rx; if (o.ry) me.rotation.y = o.ry; if (o.rz) me.rotation.z = o.rz;
    if (o.s) me.scale.set(o.s[0], o.s[1], o.s[2]);
    me.castShadow = o.cast !== false; me.receiveShadow = true;
    (o.parent || ch.group).add(me);
    if (o.live) me.userData.live = true;       // moves, so the world must not merge it into the scenery
    return me;
  }
  function rbox(w, h, d, r) { return new THREE.RoundedBoxGeometry(w, h, d, 2, r || 0.07); }

  /* A carved block with a bright rim along its top edge and an emblem on the front, in colours that
     stand out from the chamber behind it. */
  function carved(ch, S, w, h, d, x, y, z, parent) {
    add(ch, rbox(w, h, d), S.block, x, y, z, { parent: parent });
    add(ch, rbox(w + 0.1, 0.12, d + 0.08, 0.04), S.trim, x, y + h / 2 - 0.056, z, { parent: parent });      // (level with the top: a rim that stands up would cut into her soles)
    add(ch, rbox(w + 0.06, 0.1, d + 0.06, 0.04), S.trim, x, y - h / 2 + 0.05, z, { parent: parent });
    if (S.emblem) {
      var e = Math.min(w, h) * 0.74;
      add(ch, new THREE.PlaneGeometry(e, e), S.emblem, x, y, z + d / 2 + 0.012, { cast: false, parent: parent });
    }
  }

  function chain(ch, S, x, y0, y1, z) {
    var pts = [], n = Math.max(2, Math.round((y1 - y0) / 0.17));
    for (var i = 0; i < n; i++) pts.push(i);
    var geo = new THREE.TorusGeometry(0.09, 0.026, 5, 9), im = new THREE.InstancedMesh(geo, S.metal, n), m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(1, 1.4, 1), e = new THREE.Euler();
    pts.forEach(function (i) { e.set(0, i % 2 ? Math.PI / 2 : 0, 0); q.setFromEuler(e); m.compose(new THREE.Vector3(x, y0 + i * 0.17, z), q, s); im.setMatrixAt(i, m); });
    im.castShadow = false; im.frustumCulled = false; ch.group.add(im);
  }

  var B = {};       // one builder per obstacle type

  B.gap = function (ch, S, p) {
    (p.stones || []).forEach(function (s, i) {
      var w = s[1] - s[0], x = (s[0] + s[1]) / 2;
      if (S.stone) S.stone(s[0], s[1], i);
      else { carved(ch, S, w, 0.6, 2.2, x, -0.3, BZ); add(ch, new THREE.BoxGeometry(w * 0.72, 5, 1.5), S.side, x, -3.05, BZ); }
      ch.ground.push({ x0: s[0], x1: s[1], y: 0 });
    });
    if (S.pit) S.pit(p.x0, p.x1, p);
  };

  B.block = function (ch, S, p) {
    var w = p.x1 - p.x0;
    carved(ch, S, w, p.h, 2.3, (p.x0 + p.x1) / 2, p.h / 2, BZ);
    ch.solids.push({ x0: p.x0, x1: p.x1, y0: 0, y1: p.h });
    ch.ground.push({ x0: p.x0, x1: p.x1, y: p.h });
  };

  /* Two courses of stone with a runner of teal light, too high for one jump. */
  B.ledge = function (ch, S, p) {
    var w = p.x1 - p.x0, x = (p.x0 + p.x1) / 2, n = Math.max(1, Math.round(w / 1.4));
    for (var i = 0; i < n; i++) {
      var bw = w / n, bx = p.x0 + (i + 0.5) * bw;
      add(ch, rbox(bw - 0.03, p.h * 0.5 - 0.02, 2.4), S.block, bx, p.h * 0.25, BZ);
      add(ch, rbox(bw - 0.03, p.h * 0.5 - 0.02, 2.4), S.block2 || S.block, bx, p.h * 0.75, BZ);
      if (S.emblem) add(ch, new THREE.PlaneGeometry(0.7, 0.7), S.emblem, bx, p.h * 0.74, BZ + 1.215, { cast: false });
    }
    add(ch, rbox(w + 0.12, 0.13, 2.5, 0.04), S.trim, x, p.h - 0.061, BZ);
    add(ch, rbox(w + 0.06, 0.09, 2.46, 0.03), S.trim, x, p.h * 0.5, BZ);
    ch.solids.push({ x0: p.x0, x1: p.x1, y0: 0, y1: p.h });
    ch.ground.push({ x0: p.x0, x1: p.x1, y: p.h });
  };

  B.slab = function (ch, S, p) {
    var w = p.x1 - p.x0, x = (p.x0 + p.x1) / 2, h = S.slabH || 1.5;
    if (S.slab) S.slab(p.x0, p.x1, p.y);
    else {
      carved(ch, S, w, h, 2.4, x, p.y + h / 2, BZ);
      [-0.36, 0.36].forEach(function (k) { chain(ch, S, x + k * w, p.y + h + 0.08, S.ceiling || 9, BZ); });
    }
    // a row of blunt stone teeth shows how low it hangs
    var n = Math.round(w / 0.34), tooth = new THREE.ConeGeometry(0.13, 0.24, 4);
    for (var i = 0; i < n; i++) add(ch, tooth, S.tooth || S.trim, p.x0 + (i + 0.5) * w / n, p.y + 0.02, BZ + 0.95, { rx: Math.PI, ry: Math.PI / 4 });
    ch.overheads.push({ x0: p.x0, x1: p.x1, y: p.y });
  };

  /* A floor of cracked tiles over a pit: each one shakes when she stands on it, then drops.
     With `ice` they are slabs of ice, with a few icicles under the front edge. */
  B.crumble = function (ch, S, p) {
    var n = p.n, w = (p.x1 - p.x0) / n, ice = !!p.ice, cracks = crackMat(ice), cone = new THREE.ConeGeometry(0.09, 1, 6), rnd = U.mulberry32(Math.floor(p.x0 * 7));
    for (var i = 0; i < n; i++) {
      var x = p.x0 + (i + 0.5) * w, g = new THREE.Group(); g.position.set(x, 0, BZ); ch.group.add(g);
      add(ch, rbox(w - 0.07, 0.34, 2.3, 0.05), ice ? iceSlab() : S.tile, 0, -0.17, 0, { parent: g, live: true });
      add(ch, new THREE.PlaneGeometry(w - 0.16, 2.1), cracks, 0, 0.012, 0, { parent: g, rx: -Math.PI / 2, cast: false, live: true });
      add(ch, new THREE.PlaneGeometry(w - 0.12, 0.3), cracks, 0, -0.17, 1.165, { parent: g, cast: false, live: true });
      if (ice) for (var k = 0; k < 2; k++) { var h = 0.25 + rnd() * 0.45; add(ch, cone, icicleMat(), (k ? 0.3 : -0.3) * w + (rnd() - 0.5) * 0.3, -0.32 - h / 2, 1.05, { parent: g, rx: Math.PI, s: [1.2, h, 1], cast: false, live: true }); }
      var t = { g: g, x: x, t: 0, state: 'on', vy: 0, spin: (i % 2 ? 1 : -1) * 1.6, ice: ice };
      t.ground = { x0: x - w / 2, x1: x + w / 2, y: 0, tile: t };
      ch.ground.push(t.ground); ch.tiles.push(t);
    }
    if (S.pit) S.pit(p.x0, p.x1, p);
  };

  /* A stone that glides across a pit and back; it slows at each end, where she steps on and off. */
  B.mover = function (ch, S, p) {
    var g = new THREE.Group(); ch.group.add(g);
    add(ch, rbox(p.w, 0.42, 2.2), S.mover || S.block, 0, -0.21, 0, { parent: g, live: true });
    add(ch, rbox(p.w + 0.1, 0.12, 2.28, 0.04), S.trim, 0, -0.056, 0, { parent: g, live: true });
    add(ch, new THREE.CylinderGeometry(0.5 * p.w * 0.6, 0.16, 0.7, 6), S.mover || S.block, 0, -0.75, 0, { parent: g, live: true });
    var gl = RM.fx.glowSprite(S.accent || '#7ff7ea', 1, 0.75); gl.scale.set(p.w * 1.7, 1.2, 1); gl.position.set(0, -0.9, 0.6); g.add(gl);
    var a = p.x0 + p.w / 2 + 0.45, b = p.x1 - p.w / 2 - 0.45;
    var m = { g: g, a: a, b: b, s: p.s, ph: p.ph || 0, x: a, dx: 0, glow: gl };
    m.ground = { x0: a - p.w / 2, x1: a + p.w / 2, y: 0, mover: m };
    ch.ground.push(m.ground); ch.movers.push(m);
    // its track: two faint rails of light under the gap
    var rail = new THREE.MeshBasicMaterial({ color: S.accent || '#7ff7ea', transparent: true, opacity: 0.28, depthWrite: false, toneMapped: false });
    [-0.7, 0.5].forEach(function (z) { add(ch, new THREE.BoxGeometry(p.x1 - p.x0, 0.03, 0.03), rail, (p.x0 + p.x1) / 2, -1.25, BZ + z, { cast: false }); });
    if (S.pit) S.pit(p.x0, p.x1, p);
  };
  O.moverX = function (m, t) { return U.lerp(m.a, m.b, 0.5 - 0.5 * Math.cos((t / m.s + m.ph) * Math.PI * 2)); };

  /* A sheet of ice with frosted edges and little icicles over the front. */
  B.ice = function (ch, S, p) {
    var w = p.x1 - p.x0, x = (p.x0 + p.x1) / 2;
    var t = iceTex().clone(); t.needsUpdate = true; t.repeat.set(w / 4.4, 1);
    var m = iceSlab().clone(); m.map = t;
    add(ch, new THREE.BoxGeometry(w, 0.05, 3.7), m, x, -0.015, -0.35, { cast: false });
    var ic = icicleMat();
    var cone = new THREE.ConeGeometry(0.09, 1, 6), rnd = U.mulberry32(Math.floor(p.x0 * 7));
    for (var i = 0; i < w * 2.6; i++) { var h = 0.18 + rnd() * rnd() * 0.75; add(ch, cone, ic, p.x0 + 0.1 + rnd() * (w - 0.2), -0.04 - h / 2, 1.72, { rx: Math.PI, s: [1 + rnd(), h, 1], cast: false }); }
    ch.ice.push({ x0: p.x0, x1: p.x1 });
  };

  /* A fire jet from a bronze vent: quiet, then sparks as a warning, then a column of fire.
     The vent is let into the floor, for she runs over it. */
  B.flame = function (ch, S, p) {
    add(ch, new THREE.CylinderGeometry(0.62, 0.72, 0.1, 20), S.trim, p.x, -0.03, BZ);
    add(ch, new THREE.CylinderGeometry(0.46, 0.46, 0.05, 20), new THREE.MeshStandardMaterial({ color: '#170d08', roughness: 1 }), p.x, 0.0, BZ, { cast: false });
    var bar = new THREE.BoxGeometry(0.9, 0.05, 0.06);
    [-0.26, 0, 0.26].forEach(function (z) { add(ch, bar, S.metal, p.x, 0.012, BZ + z, { s: [z ? 0.82 : 1, 1, 1], cast: false }); });
    var g = new THREE.Group(); g.position.set(p.x, 0.1, BZ); ch.group.add(g);
    var tongues = [];
    // three sheets of fire: a tall one behind, a wide one, and a hot core in front
    [[1.75, 3.1, -0.16], [2.05, 2.45, 0], [1.2, 1.7, 0.16]].forEach(function (d) {
      var fl = RM.fx.flame(d[0], d[1]); fl.position.z = d[2]; fl.userData.w = d[0]; fl.userData.h = d[1]; g.add(fl); tongues.push(fl);
    });
    var gl = RM.fx.glowSprite('#ff7a2a', 1, 0); gl.position.set(0, 1.1, 0.3); g.add(gl);
    var f = { x: p.x, hw: 0.42, h: 2.3, s: p.s, ph: p.ph || 0, k: 0, on: false, g: g, tongues: tongues, glow: gl, was: 'off' };
    ch.hazards.push(f);
  };

  /* The Wind Rune: a floating gem in two turning rings. From here on she can jump twice. */
  B.wind = function (ch, S, p) {
    var g = new THREE.Group(); g.position.set(p.x, 1.25, 0.05); ch.group.add(g);
    var gm = new THREE.MeshStandardMaterial({ color: '#baffef', emissive: '#2fe0c4', emissiveIntensity: 1.5, roughness: 0.12, flatShading: true });
    add(ch, new THREE.OctahedronGeometry(0.3, 0), gm, 0, 0, 0, { parent: g, s: [0.8, 1.25, 0.8], cast: false, live: true });
    var rm = new THREE.MeshStandardMaterial({ color: '#f4d07a', emissive: '#7a5210', emissiveIntensity: 0.6, metalness: 0.5, roughness: 0.35 });
    var r1 = add(ch, new THREE.TorusGeometry(0.56, 0.035, 8, 40), rm, 0, 0, 0, { parent: g, cast: false, live: true });
    var r2 = add(ch, new THREE.TorusGeometry(0.72, 0.025, 8, 44), rm, 0, 0, 0, { parent: g, cast: false, live: true });
    var gl = RM.fx.glowSprite('#4ff0d8', 2.6, 0.6); g.add(gl);
    // the stone it floats over, let into the floor: she stands on it when she takes the rune
    add(ch, new THREE.CylinderGeometry(0.5, 0.62, 0.16, 8), S.trim, p.x, -0.055, BZ - 0.1);
    ch.pickups.push({ kind: 'wind', x: p.x, g: g, taken: false, r1: r1, r2: r2, glow: gl, gem: gm });
  };

  var ckMat = null;
  /* A waist-high marker stone behind the lane; its rune lights when she gets there. */
  function checkpoint(ch, S, x) {
    var z = (S.back === undefined ? -1.75 : S.back);
    add(ch, rbox(0.62, 0.95, 0.4, 0.09), S.post || S.block, x, 0.47, z);
    add(ch, rbox(0.76, 0.13, 0.52, 0.04), S.trim, x, 0.98, z);
    add(ch, rbox(0.8, 0.16, 0.56, 0.04), S.trim, x, 0.08, z);
    ckMat = ckMat || new THREE.OctahedronGeometry(0.2, 0);
    var m = new THREE.MeshStandardMaterial({ color: '#23403c', emissive: '#4ff0d8', emissiveIntensity: 0, roughness: 0.25 });
    var gem = add(ch, ckMat, m, x, 0.52, z + 0.2, { s: [0.75, 1.1, 0.4], cast: false, live: true });
    var gl = RM.fx.glowSprite('#4ff0d8', 0.01, 0.75); gl.position.set(x, 0.55, z + 0.4); ch.group.add(gl);
    ch.marks.push({ x: x, gem: gem, mat: m, glow: gl, lit: false, k: 0 });
  }

  /* Build the lane and its obstacles. S: { x0, x1, lane(x0, x1), block, trim, metal, ... } */
  O.build = function (ch, S) {
    var path = ch.L.path;
    ch.ground = []; ch.solids = []; ch.overheads = []; ch.ice = []; ch.hazards = [];
    ch.movers = []; ch.tiles = []; ch.pickups = []; ch.marks = []; ch.spots = []; ch.clock = 0;
    ch.checkpoints = [ch.startX];
    // solid lane between the pits
    var x = S.x0;
    ch.pits = path.filter(function (p) { return p.t === 'gap' || p.t === 'crumble' || p.t === 'mover'; }).map(function (p) { return [p.x0, p.x1]; }).sort(function (a, b) { return a[0] - b[0]; });
    ch.pits.concat([[S.x1, S.x1]]).forEach(function (pit) {
      if (pit[0] - x > 0.05) { S.lane(x, pit[0]); ch.ground.push({ x0: x, x1: pit[0], y: 0 }); }
      x = pit[1];
    });
    path.forEach(function (p) {
      if (B[p.t]) B[p.t](ch, S, p);
      if (p.cp !== undefined && ch.checkpoints.indexOf(p.cp) < 0) { ch.checkpoints.push(p.cp); checkpoint(ch, S, p.cp); }
      if (!NEED[p.t]) return;
      var a = p.x0 === undefined ? p.x - 0.7 : p.x0, b = p.x1 === undefined ? p.x + 0.7 : p.x1;
      ch.spots.push({ t: p.t, x0: a, x1: b, from: Math.max(p.cp === undefined ? a - 4.2 : p.cp, a - 4.6), h: p.h || 0, need: p.wide ? 'double' : NEED[p.t], teach: p.teach || null, misses: 0 });
    });
    ch.checkpoints.sort(function (a, b) { return a - b; });
    // colours of the marks and the fire react to where she is, so they are stepped with the lane
    O.step(ch, 0, { x: -99, y: 0 });
  };

  function near(ch, x, r) { return Math.abs((ch.px || 0) - x) < r; }

  /* Move everything on the lane. P: the explorer (P.on is the ground entry under her). */
  O.step = function (ch, dt, P) {
    ch.clock += dt; ch.px = P.x;
    var t = ch.clock;
    ch.movers.forEach(function (m) {
      var nx = O.moverX(m, t), w = m.ground.x1 - m.ground.x0;
      m.dx = nx - m.x; m.x = nx;
      m.ground.x0 = nx - w / 2; m.ground.x1 = nx + w / 2;
      m.ground.y = Math.sin(t * 2.1 + m.ph * 9) * 0.025;      // (it bobs a little, and she with it)
      m.g.position.set(nx, m.ground.y, BZ);
      m.glow.material.opacity = 0.6 + 0.2 * Math.sin(t * 4 + m.ph * 9);
    });
    ch.tiles.forEach(function (c) {
      if (c.state === 'on') {
        if (P.grounded && P.on === c.ground) { c.state = 'shake'; c.t = 0; RM.sfx('crumble', { volume: 0.55, rate: (c.ice ? 1.4 : 0.95) + Math.random() * 0.2 }); RM.fx.dust(new THREE.Vector3(c.x, -0.3, 0.9), chips(c, { count: 5, size: [0.15, 0.35], gravity: -3 })); }
      } else if (c.state === 'shake') {
        c.t += dt;
        c.g.position.x = c.x + (Math.random() - 0.5) * 0.06; c.g.rotation.z = (Math.random() - 0.5) * 0.035;
        if (c.t > 0.5) { c.state = 'fall'; c.t = 0; c.vy = 0; c.ground.off = true; RM.fx.dust(new THREE.Vector3(c.x, -0.4, 0.6), chips(c, { count: 12, size: [0.2, 0.5], gravity: -2 })); }
      } else if (c.state === 'fall') {
        c.t += dt; c.vy -= 20 * dt; c.g.position.y += c.vy * dt; c.g.rotation.z += c.spin * dt;
        if (c.t > 1.1) { c.state = 'gone'; c.t = 0; c.g.visible = false; }
      } else if (c.state === 'gone') {
        c.t += dt;
        if (c.t > 2.2 && Math.abs(P.x - c.x) > 1.4) { c.state = 'rise'; c.t = 0; c.g.visible = true; c.g.rotation.z = 0; }
      } else if (c.state === 'rise') {
        c.t += dt; var k = Math.min(1, c.t / 0.5);
        c.g.position.set(c.x, -2.2 * (1 - E.outCubic(k)), BZ);
        if (k >= 1) { c.state = 'on'; c.ground.off = false; }
      }
    });
    ch.hazards.forEach(function (f) {
      var q = (t / f.s + f.ph) % 1, st = q < 0.5 ? 'off' : q < 0.66 ? 'warn' : 'on';
      if (st !== f.was) {
        f.was = st;
        if (near(ch, f.x, 9)) { if (st === 'on') RM.sfx('flame', { volume: 0.6 }); }
      }
      f.k = U.damp(f.k, st === 'on' ? 1 : 0, st === 'on' ? 16 : 9, dt || 0.016);
      f.on = f.k > 0.45;
      if (st === 'warn' && near(ch, f.x, 14) && Math.random() < 0.55) RM.fx.sparkle(new THREE.Vector3(f.x + (Math.random() - 0.5) * 0.5, 0.2, BZ), { count: 1, spread: 0.1, speed: [1.2, 2.8], life: [0.25, 0.5], size: [0.08, 0.2], color: '#ffd27a', color2: '#ff6a1a', gravity: -3 });
      var glow = st === 'warn' ? 0.3 + 0.15 * Math.sin(t * 30) : 0;
      f.glow.material.opacity = Math.max(glow, f.k * 0.8); f.glow.scale.set(1.6 + f.k * 1.8, 1.4 + f.k * 3, 1);
      f.tongues.forEach(function (s, i) {
        s.visible = f.k > 0.03;
        s.scale.set(s.userData.w * (0.55 + 0.45 * f.k), s.userData.h * f.k * (0.95 + 0.07 * Math.sin(t * (9 + i * 3) + i)), 1);
        s.material.uniforms.uK.value = Math.min(1, f.k * 1.4);
      });
    });
    ch.pickups.forEach(function (u) {
      if (u.taken) return;
      u.g.rotation.y = t * 0.9; u.r1.rotation.set(t * 1.3, 0, 0.4); u.r2.rotation.set(0.5, t * 1.1, t * 0.7);
      u.g.position.y = 1.25 + Math.sin(t * 2) * 0.08; u.glow.material.opacity = 0.5 + 0.15 * Math.sin(t * 3);
      if (dt && Math.abs(P.x - u.x) < 0.75 && P.y < 2.2) { u.taken = true; if (ch.onPickup) ch.onPickup(u); }
    });
    ch.marks.forEach(function (c) {
      if (!c.lit && dt && P.grounded && P.x >= c.x - 0.1) {
        c.lit = true;
        RM.sfx('checkpoint', { volume: 0.45 });
        RM.fx.sparkle(new THREE.Vector3(c.x, 0.6, c.gem.position.z + 0.3), { count: 14, color: '#c8fff3', color2: '#3fe0c4', speed: [0.8, 2.2] });
      }
      c.k = U.damp(c.k, c.lit ? 1 : 0, 6, dt || 0.016);
      c.mat.emissiveIntensity = c.k * (1.5 + 0.3 * Math.sin(t * 3 + c.x));
      c.glow.scale.setScalar(0.01 + c.k * 1.15);
    });
  };

  O.onIce = function (ch, x) { return !!ch.ice && ch.ice.some(function (i) { return x > i.x0 && x < i.x1; }); };

  /* The fire that touches her now, if any. */
  O.hit = function (ch, P, half) {
    for (var i = 0; i < ch.hazards.length; i++) { var f = ch.hazards[i]; if (f.on && P.y < f.h * f.k && Math.abs(P.x - f.x) < f.hw + half) return f; }
    return null;
  };

  /* The place where a move is needed that she is at, from a little before it to its far edge. */
  O.spotAt = function (ch, x, pad) {
    var best = null;
    (ch.spots || []).forEach(function (s) { if (x >= s.from - (pad || 0) && x < s.x1 + (pad || 0) && (!best || s.x0 < best.x0 || x > best.x1)) best = s; });
    return best;
  };

  /* Put the lane back as it was (she fell, or a new game). all: also the runes and marks. */
  O.reset = function (ch, all) {
    ch.tiles.forEach(function (c) { c.state = 'on'; c.t = 0; c.vy = 0; c.ground.off = false; c.g.visible = true; c.g.position.set(c.x, 0, BZ); c.g.rotation.z = 0; });
    if (!all) return;
    ch.clock = 0;
    ch.marks.forEach(function (c) { c.lit = false; c.k = 0; });
    ch.pickups.forEach(function (u) { u.taken = false; u.g.visible = true; });
    ch.spots.forEach(function (s) { s.misses = 0; });
  };

  /* ---------------- shared textures ---------------- */
  var crackM = null, crackI = null, iceT = null;
  function crackMat(ice) {
    if (ice ? crackI : crackM) return ice ? crackI : crackM;
    var A = RM.tex.canvas(256, 256), ctx = A.ctx, rnd = U.mulberry32(5);
    ctx.lineCap = 'round';
    for (var i = 0; i < 9; i++) {
      var x = rnd() * 256, y = rnd() * 256, a = rnd() * 6.28;
      for (var k = 0; k < 7; k++) {
        ctx.strokeStyle = (ice ? 'rgba(9,58,92,' : 'rgba(18,10,6,') + (0.9 - k * 0.08) + ')'; ctx.lineWidth = 7 - k * 0.8;
        ctx.beginPath(); ctx.moveTo(x, y); a += (rnd() - 0.5) * 1.5; x += Math.cos(a) * 26; y += Math.sin(a) * 26; ctx.lineTo(x, y); ctx.stroke();
      }
    }
    var m = new THREE.MeshBasicMaterial({ map: RM.tex.toTex(A.c, { wrap: false }), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    if (ice) crackI = m; else crackM = m;
    return m;
  }
  function chips(c, o) { if (c.ice) { o.color = '#eefaff'; o.color2 = '#a9d8ee'; } return o; }       // what flies off a breaking tile
  var slabM = null, icicleM = null;
  function iceSlab() { return slabM || (slabM = new THREE.MeshStandardMaterial({ map: iceTex(), color: '#e4f4fb', emissive: '#1f6f96', emissiveIntensity: 0.16, roughness: 0.1, metalness: 0.1 })); }
  function icicleMat() { return icicleM || (icicleM = new THREE.MeshStandardMaterial({ map: iceTex(), color: '#cdeaf6', emissive: '#2a83aa', emissiveIntensity: 0.25, roughness: 0.15 })); }
  O.crackMat = crackMat;
  O.iceTex = function () { return iceTex(); };
  function iceTex() {
    if (iceT) return iceT;
    var A = RM.tex.canvas(256, 256), ctx = A.ctx, rnd = U.mulberry32(8);
    // blue ice with clouds of trapped air, long cracks and frost along both edges
    var img = ctx.createImageData(256, 256), d = img.data, N = RM.nature.pfbm2;
    for (var y = 0; y < 256; y++) for (var xx = 0; xx < 256; xx++) {
      var v = y / 256, e = Math.min(v, 1 - v), n = N(xx / 256 * 5, v * 5, 5, 5, 4, 12), f = N(xx / 256 * 16, v * 16, 16, 16, 3, 13);
      var air = U.smoothstep(0.42, 0.72, n) * 0.5, frost = U.clamp(U.smoothstep(0.2, 0.0, e + (f - 0.5) * 0.2), 0, 1), q = (y * 256 + xx) * 4;
      var r = 46 + 74 * air, g = 124 + 68 * air, b = 166 + 54 * air;
      d[q] = r + (224 - r) * frost; d[q + 1] = g + (241 - g) * frost; d[q + 2] = b + (250 - b) * frost; d[q + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    ctx.lineCap = 'round';
    function crack(x, y, a, l, w0) {
      for (var k = 0; k < l; k++) {
        var x2 = x + Math.cos(a) * 15, y2 = y + Math.sin(a) * 15; a += (rnd() - 0.5) * 0.55;
        ctx.strokeStyle = 'rgba(235,250,255,' + (0.75 - 0.5 * k / l) + ')'; ctx.lineWidth = w0 * (1 - 0.7 * k / l);
        [-256, 0, 256].forEach(function (o) { ctx.beginPath(); ctx.moveTo(x + o, y); ctx.lineTo(x2 + o, y2); ctx.stroke(); });
        if (rnd() < 0.2 && l > 4) crack(x2, y2, a + (rnd() < 0.5 ? 0.9 : -0.9), Math.floor(l * 0.4), w0 * 0.6);
        x = x2; y = y2;
      }
    }
    for (var i = 0; i < 6; i++) crack(rnd() * 256, 50 + rnd() * 156, (rnd() - 0.5) * 0.9 + (rnd() < 0.5 ? Math.PI : 0), 9 + Math.floor(rnd() * 7), 1.9);
    for (i = 0; i < 40; i++) { ctx.fillStyle = 'rgba(240,252,255,' + (0.2 + rnd() * 0.4) + ')'; ctx.beginPath(); ctx.arc(rnd() * 256, 40 + rnd() * 176, 0.6 + rnd() * 1.8, 0, 7); ctx.fill(); }
    return (iceT = RM.tex.toTex(A.c, {}));
  }

  O.carved = carved; O.rbox = rbox; O.add = add;
})();
