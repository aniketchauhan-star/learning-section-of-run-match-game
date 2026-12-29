/* Rune Match 3D: a gate with its board of stone blocks.
   The blank blocks are part of the real door from the establishing shot; they turn in place to
   show expressions (no overlay, no separate grid). A match lights its blocks and dims the others
   so the player can read it, then the matched blocks break away and new ones push out of the same
   sockets: nothing falls. The runes are diamonds over the door: each socket is empty until the
   light of a match makes its diamond and sets it there.
   Openings: 'shutter' lifts the door a little (she slides under it), 'split' parts the two halves
   behind the pillars, 'grand' swings two tall leaves inward and lets the treasure light out.
   Blocks are wider than tall, so every expression, trinomials too, is set in one large size. */
(function () {
  'use strict';
  var RM = window.RM;
  var U = RM.util;
  var E = RM.ease;

  var SW = 1.42, SH = 1.0, GAP = 0.12, STEPX = SW + GAP, STEPY = SH + GAP, DEPTH = 0.34;
  var REST_Z = 0.2 + DEPTH / 2 - 0.06;        // a block at rest, in front of the door panel
  var HALO = 0.36, haloGeo = null;            // how far the hint's light reaches past a block
  var GEM_LIT = 0.55, GEM_Z = 0.58, GEM_S = new THREE.Vector3(1.0, 1.4, 0.6);      // a diamond set in its socket

  /* Each gate has colours of its own, set against its chamber: golden stone in the grey-green
     jungle wall, pale limestone in the red brick hall, bronze in the blue cave, jade in the
     golden sanctum. board: the dark panel the light blocks stand on. */
  var STYLES = {
    entrance: { stone: '#d9a24e', pillar: '#e0ad5a', trim: '#f3cf86', dark: '#6b3d12', light: '#ffe2a0', board: '#6b4526', boardDark: '#2c190b', frame: '#e7bf6a', band: '#a8431f',
      brick: '#e08a35', head: { kind: 'guardian', room: 2.65, stone: '#dfab55', trim: '#f3cf86', band: '#a8431f', gem: '#ffbf38' } },
    inner: { stone: '#e0d1af', pillar: '#e9dcc0', trim: '#cdb98e', dark: '#5d5138', light: '#ffffff', board: '#1f595c', boardDark: '#0a2628', frame: '#e8cd86', band: '#1f8f86',
      brick: '#e2d2ab', head: { kind: 'sun', room: 2.05, stone: '#e6d8b6', trim: '#d2bd8f', band: '#1f8f86', gem: '#1f8f86' } },
    vault: { stone: '#c99a5c', pillar: '#d3a565', trim: '#f4d28a', dark: '#4a2708', light: '#ffd48a', board: '#4b2c1d', boardDark: '#1a0d07', frame: '#e2a653', eyes: '#3ff7e8', band: '#7c4318', metal: 0.25,
      brick: '#cc7c38', head: { kind: 'guardian', room: 2.25, stone: '#d6a765', trim: '#f4d28a', band: '#7c4318', gem: '#3ff7e8' } },
    sanctum: { stone: '#1f7f74', pillar: '#23897d', trim: '#f0c25a', dark: '#0a3a35', light: '#8ff0de', board: '#17494d', boardDark: '#071f22', frame: '#f0c25a', band: '#f0c25a', trimMetal: 0.5,
      brick: '#1f7f74', head: { kind: 'sun', room: 2.2, stone: '#2b9c8d', trim: '#f0c25a', band: '#f7d57e', gem: '#ffbf38' } }
  };

  function Gate(o) {
    var self = this;
    this.o = o;
    this.n = o.n;
    this.pal = o.palKey;
    this.style = STYLES[o.palKey];
    var st = this.style, n = this.n;
    this.kind = o.opening;
    this.gridW = n * SW + (n - 1) * GAP;
    this.gridH = n * SH + (n - 1) * GAP;
    this.doorW = this.gridW + 0.84;
    this.doorH = Math.max(this.gridH + 0.86, 3.6);
    this.gridBottom = (this.doorH - this.gridH) / 2;           // the board sits centred on the door
    this.lintelH = o.labels ? 1.75 : 1.3;
    this.pillarW = 0.9;
    this.group = new THREE.Group();
    this.group.position.set(o.x, 0, o.z);
    this.blocks = {};          // id -> block
    this.cellBlocks = [];      // the blank blocks by cell, before the reveal
    this.gems = [];
    this.cracks = {};
    this.hint = null;
    this.selected = null;
    this.time = 0;

    // ---- clipping planes (world space; refreshed in update) ----
    this.planeTop = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0);
    this.planeNone = new THREE.Plane(new THREE.Vector3(1, 0, 0), 1e5);
    this.planeLeft = new THREE.Plane(new THREE.Vector3(1, 0, 0), 0);
    this.planeRight = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0);

    var stoneTex = RM.tex.stone({ w: 256, h: 512, rows: 2, cols: 1, base: st.pillar, seed: 40 + n, cracks: 3, stagger: false, mortarW: 3, bevel: 6, grain: 0.24, vary: 0.1 });
    var lintelTex = RM.tex.stone({ w: 512, h: 256, rows: 2, cols: 2, base: st.stone, seed: 50 + n, cracks: 4, mortarW: 3, bevel: 7, grain: 0.24, vary: 0.12 });
    var mPillar = new THREE.MeshStandardMaterial({ map: stoneTex.map, bumpMap: stoneTex.bump, bumpScale: 0.03, roughness: st.metal ? 0.55 : 0.85, metalness: st.metal || 0 });
    var mLintel = new THREE.MeshStandardMaterial({ map: lintelTex.map, bumpMap: lintelTex.bump, bumpScale: 0.03, roughness: st.metal ? 0.55 : 0.85, metalness: st.metal || 0 });
    var mTrim = new THREE.MeshStandardMaterial({ color: st.trim, roughness: st.trimMetal || st.metal ? 0.4 : 0.8, metalness: st.trimMetal || st.metal || 0 });
    this.mats = { pillar: mPillar, lintel: mLintel, trim: mTrim };

    var g = this.group;
    var dH = this.doorH, dW = this.doorW, pW = this.pillarW, lH = this.lintelH;
    var totalH = dH + lH;

    // the stones of the pillars and the lintel keep their shape whatever the size of the gate
    function stoneBox(w, h, d, uw, uh) {
      var geo = new THREE.BoxGeometry(w, h, d), uv = geo.attributes.uv;
      for (var i = 0; i < uv.count; i++) { var f = Math.floor(i / 4); uv.setXY(i, uw ? uv.getX(i) * (f < 2 ? d : w) / uw : uv.getX(i), uv.getY(i) * (f === 2 || f === 3 ? d : h) / uh); }
      return geo;
    }
    function mesh(geo, m, x, y, z, parent) {
      var me = new THREE.Mesh(geo, m); me.position.set(x, y, z); me.castShadow = true; me.receiveShadow = true;
      (parent || g).add(me); return me;
    }

    // pillars with plinth, capital and two coloured bands
    var mBand = new THREE.MeshStandardMaterial({ color: st.band, roughness: 0.6, metalness: st.trimMetal || 0 });
    [-1, 1].forEach(function (s) {
      var px = s * (dW / 2 + pW / 2);
      mesh(stoneBox(pW, totalH, 1.0, 0, totalH / Math.round(totalH / 1.8)), mPillar, px, totalH / 2, 0);
      mesh(new THREE.BoxGeometry(pW + 0.22, 0.32, 1.2), mTrim, px, 0.16, 0);
      mesh(new THREE.BoxGeometry(pW + 0.24, 0.26, 1.22), mTrim, px, dH - 0.13, 0);
      mesh(new THREE.BoxGeometry(pW + 0.04, 0.16, 1.04), mBand, px, dH * 0.82, 0);
      mesh(new THREE.BoxGeometry(pW + 0.04, 0.16, 1.04), mBand, px, 0.55, 0);
    });
    // lintel and threshold
    var lintelW = dW + 2 * pW + 0.5;
    mesh(stoneBox(lintelW, lH, 1.06, lintelW / Math.round(lintelW / (lH * 2)), lH), mLintel, 0, dH + lH / 2, 0);
    mesh(new THREE.BoxGeometry(lintelW + 0.3, 0.22, 1.24), mTrim, 0, totalH + 0.11, 0);
    mesh(new THREE.BoxGeometry(dW + 0.1, 0.12, 0.3), mTrim, 0, dH + 0.06, 0.42);
    mesh(new THREE.BoxGeometry(dW + 0.3, 0.06, 1.5), mTrim, 0, 0.03, 0.15);

    // over the lintel: a stepped wall of separate bricks, and in front of it a head carved in the round
    // (js/carve.js): a guardian who stands on the first row, or a sun that rises from behind the ledge
    var HD = st.head, top = totalH + 0.22, sunny = HD.kind === 'sun', row = 0.36, base = lintelW * 0.52;
    var shelf = sunny ? 0 : row, hs = (HD.room - shelf) / (sunny ? 2.54 : 2.62), hz = sunny ? 0.24 : 0.2, hy = top + shelf + hs * (sunny ? 0.80 : 0.89);
    var rows = [{ x: 0, w: base, d: 0.98, z: 0.06 }];
    for (var q = 1; q < Math.round((HD.room - 0.45) / row); q++) rows.push({ x: 0, w: base - q * (base - 1.5) / 4.4, d: 0.72, z: -0.08 });
    this.crest = mesh(bricks(rows, top, row, st.brick, 60 + n), brickMat(st), 0, 0, 0);
    // two short stacks at the ends of the ledge, each with a cap
    [-1, 1].forEach(function (s) {
      var x = s * (lintelW / 2 - 0.42);
      mesh(bricks([{ x: x, w: 0.86, d: 0.86, z: 0 }], top, 0.3, st.brick, 90 + n + s), self.crest.material, 0, 0, 0);
      mesh(new THREE.CylinderGeometry(0.02, 0.36, 0.36, 4), mTrim, x, top + 0.48, 0).rotation.y = Math.PI / 4;
    });
    var head = this.head = RM.carve.head(Object.assign({ metalness: st.metal || 0, roughness: st.metal ? 0.6 : 0.82 }, HD));
    head.scale.setScalar(hs); head.position.set(0, hy, hz); g.add(head);
    this.topY = top + HD.room;
    if (st.eyes) this.eyeGlows = head.userData.eyes.map(function (e) {
      var x = e[0] * hs, y = hy + e[1] * hs, z = hz + e[2] * hs;
      var ball = mesh(new THREE.SphereGeometry(0.1 * hs, 14, 10), new THREE.MeshStandardMaterial({ color: '#0b3b3a', emissive: st.eyes, emissiveIntensity: 1.8 }), x, y, z - 0.02);
      ball.scale.set(1.1, 1, 0.5); ball.castShadow = false;
      var gl = RM.fx.glowSprite(st.eyes, 0.62, 0.85); gl.position.set(x, y, z + 0.12); g.add(gl);
      return { mesh: ball, glow: gl };
    });

    // ---- door (lifts, parts or swings) ----
    var door = this.door = new THREE.Group();
    g.add(door);
    var doorTex = RM.tex.doorPanel({ w: 768, h: Math.round(768 * dH / dW), base: st.board, dark: st.boardDark, light: st.frame, seed: 70 + n });
    var doorSide = new THREE.MeshStandardMaterial({ color: new THREE.Color(st.board).multiplyScalar(0.8), roughness: 0.9 });
    var two = o.opening !== 'shutter';
    this.doorHalves = [];
    var halves = two ? [{ x: -dW / 4, w: dW / 2, u0: 0, u1: 0.5, plane: this.planeLeft }, { x: dW / 4, w: dW / 2, u0: 0.5, u1: 1, plane: this.planeRight }] : [{ x: 0, w: dW, u0: 0, u1: 1, plane: this.planeNone }];
    if (o.opening === 'grand') halves.forEach(function (h) { h.plane = self.planeNone; });
    halves.forEach(function (h) {
      // a leaf turns about its outer edge ('grand'), so its group stands there
      var hinge = o.opening === 'grand' ? (h.x < 0 ? -dW / 2 : dW / 2) : 0;
      var hg = new THREE.Group(); hg.position.x = hinge; door.add(hg);
      var t = doorTex.clone(); t.needsUpdate = true;
      t.repeat.set(h.u1 - h.u0, 1); t.offset.set(h.u0, 0);
      var front = new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: '#ffffff', emissiveIntensity: 0.3, roughness: 0.85 });
      var mats = [doorSide, doorSide, doorSide, doorSide, front, doorSide].map(function (m) {
        var c = m === doorSide ? m.clone() : m; c.clippingPlanes = [self.planeTop, h.plane]; c.clipShadows = true; return c;
      });
      var panel = new THREE.Mesh(new THREE.BoxGeometry(h.w, dH, 0.4), mats);
      panel.position.set(h.x - hinge, dH / 2, 0); panel.castShadow = true; panel.receiveShadow = true;
      hg.add(panel);
      if (two) {
        var seam = new THREE.Mesh(new THREE.BoxGeometry(0.05, dH - 0.1, 0.42), new THREE.MeshStandardMaterial({ color: new THREE.Color(st.boardDark).multiplyScalar(0.8), emissive: '#000', roughness: 0.9 }));
        seam.material.clippingPlanes = [self.planeTop, h.plane];
        seam.position.set(h.x - hinge + (h.x < 0 ? h.w / 2 - 0.025 : -h.w / 2 + 0.025), dH / 2, 0.001);
        hg.add(seam);
        (self.seam = self.seam || []).push(seam);
      }
      self.doorHalves.push({ group: hg, dir: h.x < 0 ? -1 : 1, plane: h.plane, w: h.w });
    });

    // sockets: a dark hole behind each block
    var recessMat = this.recessMat = new THREE.MeshStandardMaterial({ map: recessTexture(), roughness: 1, transparent: true, clippingPlanes: [this.planeTop, this.planeNone] });
    this.tileLayer = new THREE.Group();
    door.add(this.tileLayer);
    var recessGeo = new THREE.PlaneGeometry(SW * 1.03, SH * 1.04);
    this.recesses = [];
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) {
      var p = this.cellLocal(r, c), rm = new THREE.Mesh(recessGeo, recessMat);
      rm.position.set(p.x, p.y, 0.203);
      rm.receiveShadow = true;
      door.add(rm);
      this.recesses.push(rm);
    }

    // shared block geometry
    this.blockGeo = new THREE.RoundedBoxGeometry(SW, SH, DEPTH, 3, 0.085);
    this.faceGeo = new THREE.PlaneGeometry(SW * 0.975, SH * 0.975);
    this.blockColor = new THREE.Color(RM.tex.PAL[this.pal].block);

    // blank blocks, there from the establishing shot
    for (var r2 = 0; r2 < n; r2++) {
      this.cellBlocks.push([]);
      for (var c2 = 0; c2 < n; c2++) {
        var b = this._makeBlock('', 'blank'), lp = this.cellLocal(r2, c2);
        b.group.position.set(lp.x, lp.y, REST_Z);
        this.cellBlocks[r2].push(b);
      }
    }

    // cracked stone seals (Final Sanctum): glowing cracks over whatever block is on that spot
    (o.cracked || []).forEach(function (cell) {
      var p = self.cellLocal(cell[0], cell[1]);
      var fm = new THREE.MeshBasicMaterial({ map: RM.tex.crackFrame(), color: '#ff7a1c', transparent: true, depthWrite: false, toneMapped: false });
      var frame = new THREE.Mesh(new THREE.PlaneGeometry(SW * 1.1, SH * 1.14), fm);
      frame.position.set(p.x, p.y, REST_Z + DEPTH / 2 + 0.185);
      frame.renderOrder = 7;
      door.add(frame);
      var glow = RM.fx.glowSprite('#ff8a2a', 1, 0);
      glow.scale.set(SW * 1.9, SH * 2.1, 1); glow.position.set(p.x, p.y, REST_Z - 0.1); door.add(glow);
      var badge = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.4), new THREE.MeshBasicMaterial({ map: RM.tex.crackBadge(), transparent: true, depthWrite: false, toneMapped: false }));
      badge.position.set(p.x - SW * 0.5, p.y + SH * 0.5, REST_Z + DEPTH / 2 + 0.2);
      badge.renderOrder = 8;
      door.add(badge);
      self.cracks[cell[0] + ',' + cell[1]] = { frame: frame, badge: badge, glow: glow, cell: cell, repaired: false, pulse: 0 };
    });

    // ---- rune gems in the lintel ----
    var gemCount = o.gems || 1;
    var spacing = o.labels ? Math.min(2.3, (lintelW - 1.2) / gemCount) : 1.05;
    var gemY = dH + lH * (o.labels ? 0.64 : 0.5);
    var gemGeo = new THREE.OctahedronGeometry(0.3, 0);
    var ringGeo = new THREE.TorusGeometry(0.42, 0.065, 6, 4), holeGeo = new THREE.CircleGeometry(0.4, 4);
    var holeMat = new THREE.MeshBasicMaterial({ color: '#0d090b' });
    this.gemY = gemY;
    for (var i = 0; i < gemCount; i++) {
      var gx = (i - (gemCount - 1) / 2) * spacing;
      var ringMat = mTrim.clone(); ringMat.emissive.set('#ffc14a'); ringMat.emissiveIntensity = 0; ringMat.userData.x = gx;
      var socket = mesh(ringGeo, ringMat, gx, gemY, 0.55);
      socket.scale.set(0.95, 1.25, 1);
      var hole = mesh(holeGeo, holeMat, gx, gemY, 0.536);
      hole.scale.set(0.95, 1.25, 1); hole.castShadow = hole.receiveShadow = false;
      var gm = new THREE.MeshStandardMaterial({ color: '#ffbf38', roughness: 0.18, metalness: 0.15, emissive: '#ff9a1c', emissiveIntensity: GEM_LIT });
      var gem = mesh(gemGeo, gm, gx, gemY, GEM_Z);
      gem.scale.copy(GEM_S); gem.visible = false;
      var glow = RM.fx.glowSprite('#ffc04a', 0.01, 0.6);
      glow.position.set(gx, gemY, 0.85); g.add(glow);
      var gemObj = { mesh: gem, mat: gm, ring: ringMat, glow: glow, lit: false };
      if (o.labels) {
        var lm = new THREE.MeshStandardMaterial({ map: RM.tex.label(o.labels[i], { w: 512, h: 120, size: 60, bg: '#0a2f2c', border: '#f0c25a' }), roughness: 0.8, transparent: true });
        var lab = mesh(new THREE.PlaneGeometry(1.8, 0.42), lm, gx, gemY - 0.68, 0.535);
        lab.castShadow = false;
      }
      this.gems.push(gemObj);
    }

    // Outer extents for the walls the world builds around the gate.
    this.outerHalfW = dW / 2 + pW;
    this.update(0);
  }

  /* A wall of separate bricks with rounded edges, no two quite alike, in rows from y0 up:
     rows = [{ x (its middle), w (how wide), d (how deep), z }], each h high. */
  function bricks(rows, y0, h, tone, seed) {
    var R = U.mulberry32(seed), list = [], c = new THREE.Color();
    function paint(geo, k) {
      var P = geo.attributes.position, n = P.count, col = new Float32Array(n * 3), uv = geo.attributes.uv, u0 = R(), v0 = R();
      geo.computeBoundingBox();
      var zb = geo.boundingBox.max.z;
      c.set(tone).multiplyScalar(k); c.r *= 1 + (R() - 0.5) * 0.08; c.b *= 1 + (R() - 0.5) * 0.12;
      for (var i = 0; i < n; i++) {
        var a = P.getZ(i) > zb - 0.03 ? 1 : 0.62;                     // (dark in the joints, where the edge turns away)
        col[i * 3] = c.r * a; col[i * 3 + 1] = c.g * a; col[i * 3 + 2] = c.b * a;
        uv.setXY(i, u0 + uv.getX(i) * 0.4, v0 + uv.getY(i) * 0.3);
      }
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      return geo;
    }
    rows.forEach(function (r, k) {
      var x = r.x - r.w / 2, end = r.x + r.w / 2, y = y0 + (k + 0.5) * h, w = k % 2 ? 0.36 : 0.58;
      while (x < end - 0.01) {
        if (end - x - w < 0.3) w = end - x;
        var b = new THREE.RoundedBoxGeometry(w - 0.028, h - 0.028, r.d, 2, 0.045);
        b.translate(x + w / 2, y, r.z + (R() - 0.4) * 0.07);
        list.push(paint(b, 0.86 + R() * 0.3));
        x += w; w = 0.5 + R() * 0.24;
      }
      var back = new THREE.BoxGeometry(r.w - 0.1, h, r.d - 0.14); back.translate(r.x, y, r.z - 0.03);      // what shows in the joints
      list.push(paint(back, 0.22));
    });
    return RM.nature.merge(list);
  }
  function brickMat(st) {
    var tx = RM.carve.stoneTex();
    return new THREE.MeshStandardMaterial({ map: tx.map, bumpMap: tx.bump, bumpScale: 0.02, vertexColors: true, roughness: st.metal ? 0.6 : 0.88, metalness: st.metal || 0 });
  }

  var recessTex = null;
  function recessTexture() {
    if (recessTex) return recessTex;
    var A = RM.tex.canvas(192, 136), ctx = A.ctx;
    var gr = ctx.createRadialGradient(96, 68, 10, 96, 68, 120);
    gr.addColorStop(0, '#0c0a0a'); gr.addColorStop(0.7, '#1a1410'); gr.addColorStop(1, '#3a2a1c');
    ctx.fillStyle = gr; RM.tex.roundRect(ctx, 2, 2, 188, 132, 18); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.75)'; ctx.lineWidth = 7; RM.tex.roundRect(ctx, 4, 4, 184, 128, 16); ctx.stroke();
    return (recessTex = RM.tex.toTex(A.c, { wrap: false }));
  }

  var G = Gate.prototype;

  /* Local position (inside the door group) of a cell's centre. Row 0 is the top row. */
  G.cellLocal = function (r, c) {
    var n = this.n;
    return { x: (c - (n - 1) / 2) * STEPX, y: this.gridBottom + (n - 1 - r) * STEPY + SH / 2 };
  };
  G.cellWorld = function (r, c, out) {
    var p = this.cellLocal(r, c);
    out = out || new THREE.Vector3();
    out.set(p.x, p.y, 0.2 + DEPTH + 0.05);
    return this.door.localToWorld(out);
  };
  /* The face of the blocks: the plane the puzzle camera frames. */
  G.frontZ = function () { return this.group.position.z + REST_Z + DEPTH / 2; };
  /* The board on the door, in world units: what the puzzle view fills the screen with. */
  G.board = function () {
    return { x: this.group.position.x, y: this.doorH / 2, z: this.frontZ(), w: this.doorW, h: this.doorH };
  };

  var LIT = 0.34;       // how far the faces shine by themselves, so they read in a dark chamber too
  G._faceMat = function (tex) {
    return new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: '#ffffff', emissiveIntensity: LIT, transparent: true, roughness: 0.66,
      clippingPlanes: [this.planeTop, this.planeNone] });
  };
  G._makeBlock = function (expr, state) {
    var group = new THREE.Group();
    var bm = new THREE.MeshStandardMaterial({ color: this.blockColor, roughness: 0.8, emissive: '#ffcf70', emissiveIntensity: 0,
      clippingPlanes: [this.planeTop, this.planeNone], clipShadows: true });
    var block = new THREE.Mesh(this.blockGeo, bm);
    block.castShadow = true; block.receiveShadow = true;
    var fm = this._faceMat(RM.tex.tileFace(expr, this.pal, state || 'normal'));
    var face = new THREE.Mesh(this.faceGeo, fm);
    face.position.z = DEPTH / 2 + 0.004;
    face.receiveShadow = true;
    group.add(block); group.add(face);
    this.tileLayer.add(group);
    var b = { group: group, block: block, face: face, bm: bm, fm: fm, expr: expr, state: state || 'normal', striped: false, id: 0, dim: 0, dimTo: 0 };
    block.userData.tile = b; face.userData.tile = b;
    return b;
  };

  function setMap(m, tex) { m.map = tex; m.emissiveMap = tex; m.needsUpdate = true; }
  G._setFace = function (b, expr, state, striped) {
    b.expr = expr; b.state = state; b.striped = !!striped;
    setMap(b.fm, RM.tex.tileFace(expr, this.pal, expr ? state : 'blank', striped));
  };

  /* Paint the expressions again, after their weight has changed with the size of the board. */
  G.repaint = function () {
    for (var id in this.blocks) { var b = this.blocks[id]; if (b.expr && !b.gone) this._setFace(b, b.expr, b.state, b.striped); }
  };

  /* Turn a block in place (about its vertical axis) and change the face when it is edge-on. A
     block turning to an expression turns to its bare face, and the expression pops in on it. */
  G.flip = function (b, expr, state, delay, striped) {
    var self = this;
    return RM.wait(delay || 0).then(function () {
      RM.sfx('tile_flip', { volume: 0.5, rate: 0.92 + Math.random() * 0.16 });
      var z0 = REST_Z;
      return RM.tween(0.17, function (k) { b.group.rotation.y = k * Math.PI / 2; b.group.position.z = z0 + Math.sin(k * Math.PI / 2) * 0.16; }, E.inQuad)
        .then(function () {
          if (expr) setMap(b.fm, RM.tex.tileFace(expr, self.pal, state, striped, true));
          else self._setFace(b, expr, state, striped);
          var turned = RM.tween(0.24, function (k) { b.group.rotation.y = -Math.PI / 2 * (1 - k); b.group.position.z = z0 + Math.cos(k * Math.PI / 2) * 0.16; }, E.outBackSoft);
          if (!expr) return turned;
          return Promise.all([turned, RM.wait(0.1).then(function () { return self._popText(b, expr, state, striped); })]);
        }).then(function () { b.group.rotation.y = 0; b.group.position.z = z0; });
    });
  };

  /* The Distance Formula game's labelPop, on a block: the expression springs out of the face
     small and low, overshoots, and settles; the block gives a little push as it lands.
     Keyframes: [time, scale, rise in block heights]. */
  var POP_DUR = 0.5;
  var POP_KEYS = [[0, 0.25, -0.08], [0.45, 1.22, 0.035], [0.66, 0.94, -0.014], [0.84, 1.04, 0.007], [1, 1, 0]];
  function popAt(t) {
    var i = 1;
    while (i < POP_KEYS.length - 1 && t > POP_KEYS[i][0]) i++;
    var a = POP_KEYS[i - 1], c = POP_KEYS[i];
    var k = E.inOutSine(U.clamp((t - a[0]) / (c[0] - a[0]), 0, 1));
    return { s: U.lerp(a[1], c[1], k), y: U.lerp(a[2], c[2], k), o: E.outQuad(U.clamp(t / 0.45, 0, 1)) };
  }
  G._popText = function (b, expr, state, striped) {
    var self = this;
    var tm = this._faceMat(RM.tex.tileText(expr, this.pal, state));
    tm.opacity = 0; tm.depthWrite = false; tm.clippingPlanes = b.fm.clippingPlanes;
    var text = new THREE.Mesh(this.faceGeo, tm);
    var fz = b.face.position.z + 0.006;
    text.position.z = fz; text.receiveShadow = true;
    b.group.add(text);
    var wp = new THREE.Vector3(); b.face.getWorldPosition(wp); wp.z += 0.2;
    RM.fx.sparkle(wp, { count: 6, spread: 0.3, speed: [0.5, 1.6], life: [0.3, 0.6], size: [0.07, 0.16] });
    return RM.tween(POP_DUR, function (t) {
      var p = popAt(t);
      text.scale.set(p.s, p.s, 1);
      text.position.y = p.y;
      text.position.z = fz + Math.max(0, p.s - 1) * 0.25;
      tm.opacity = p.o;
      var bump = 1 + Math.sin(U.clamp(t / 0.6, 0, 1) * Math.PI) * 0.035;
      b.group.scale.set(bump, bump, 1);
    }, E.linear).then(function () {
      b.group.remove(text); tm.dispose();
      b.group.scale.set(1, 1, 1);
      self._setFace(b, expr, state, striped);
    });
  };

  /* Show the puzzle's expressions on the blank blocks, in a diagonal wave. */
  G.reveal = function (puzzle) {
    var n = this.n, all = [];
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) {
      var t = puzzle.grid[r][c], b = this.cellBlocks[r][c];
      b.id = t.id; this.blocks[t.id] = b; b.cell = [r, c];
      all.push(this.flip(b, t.expr, 'normal', (r + c) * 0.09 + 0.05));
    }
    return Promise.all(all);
  };

  G._dispose = function (b) {
    if (b.group.parent) b.group.parent.remove(b.group);
    b.bm.dispose(); b.fm.dispose();
  };

  G.pick = function (raycaster) {
    var meshes = [];
    for (var id in this.blocks) { var b = this.blocks[id]; if (!b.gone) meshes.push(b.block, b.face); }
    var hits = raycaster.intersectObjects(meshes, false);
    if (!hits.length) return null;
    return hits[0].object.userData.tile;
  };

  G.setSelected = function (b) {
    if (this.selected && this.selected !== b) { var o = this.selected; this._setFace(o, o.expr, 'normal', o.striped); o.lift = 0; }
    this.selected = b;
    if (b) { this._setFace(b, b.expr, 'selected', b.striped); b.lift = 1; RM.sfx('tile_select', { volume: 0.55 }); }
  };

  /* The two blocks to swap: a gold light comes up behind each of them, and they lean towards one
     another, so the move can be seen as well as the blocks. */
  G.setHint = function (pair, quiet) {
    var self = this;
    (this.hint || []).forEach(function (id) {
      var b = self.blocks[id]; if (!b) return;
      if (b.halo) { b.group.remove(b.halo); b.halo.material.dispose(); b.halo = null; }
      b.lean = null;
    });
    this.hint = pair;
    if (!pair) return;
    var a = this.blocks[pair[0]], c = this.blocks[pair[1]];
    if (!a || !c) { this.hint = null; return; }
    [[a, c], [c, a]].forEach(function (p) {
      var b = p[0], to = p[1].group.position, at = b.group.position;
      b.lean = { x: Math.sign(Math.round((to.x - at.x) * 10)), y: Math.sign(Math.round((to.y - at.y) * 10)) };
      var m = new THREE.MeshBasicMaterial({ map: RM.tex.blockGlow(SW / SH), color: '#ffc23d', transparent: true, opacity: 0, depthWrite: false,
        blending: THREE.AdditiveBlending, clippingPlanes: [self.planeTop, self.planeNone] });
      b.halo = new THREE.Mesh(haloGeo || (haloGeo = new THREE.PlaneGeometry(SW + HALO * 2, SH + HALO * 2)), m);
      b.halo.position.z = 0.02 + 0.2 - REST_Z;
      b.group.add(b.halo);
    });
    if (!quiet) RM.sfx('hint', { volume: 0.35 });
  };

  /* Swap two blocks' places with a small forward arc. */
  G.animateSwap = function (cellA, cellB, idA, idB, dur) {
    var ba = this.blocks[idA], bb = this.blocks[idB];
    var pa = this.cellLocal(cellA[0], cellA[1]), pb = this.cellLocal(cellB[0], cellB[1]);
    return RM.tween(dur || 0.24, function (k) {
      ba.group.position.set(U.lerp(pa.x, pb.x, k), U.lerp(pa.y, pb.y, k), REST_Z + Math.sin(k * Math.PI) * 0.4);
      bb.group.position.set(U.lerp(pb.x, pa.x, k), U.lerp(pb.y, pa.y, k), REST_Z + Math.sin(k * Math.PI) * 0.12);
    }, E.inOutCubic).then(function () { ba.cell = cellB.slice(); bb.cell = cellA.slice(); });
  };

  G.wobble = function (id) {
    var b = this.blocks[id]; if (!b) return Promise.resolve();
    return RM.tween(0.34, function (k) { b.group.rotation.z = Math.sin(k * Math.PI * 4) * 0.07 * (1 - k); }, E.linear);
  };

  /* Light the matched blocks one after another and let the rest of the board fall back, so there
     is time to see what matched. They stay like that until release(). */
  G.showMatched = function (ids) {
    var self = this, on = {};
    ids.forEach(function (id) { on[id] = 1; });
    for (var k in this.blocks) this.blocks[k].dimTo = on[k] ? 0 : 1;
    return Promise.all(ids.map(function (id, i) {
      var b = self.blocks[id]; if (!b) return null;
      return RM.wait(i * 0.13).then(function () {
        self._setFace(b, b.expr, 'matched', b.striped);
        b.lift = 0.6; b.held = 1;
        var wp = new THREE.Vector3(); b.group.getWorldPosition(wp); wp.z += 0.3;
        RM.fx.sparkle(wp, { count: 12, spread: 0.4 });
        return RM.tween(0.42, function (q) {
          var s = 1 + Math.sin(q * Math.PI) * 0.1;
          b.group.scale.set(s, s, 1);
          b.held = 1 + Math.sin(q * Math.PI);
        }, E.outQuad);
      });
    }));
  };
  G.release = function () { for (var k in this.blocks) this.blocks[k].dimTo = 0; };

  /* Matched blocks break away toward the player, leaving their dark sockets. */
  G.clearTiles = function (ids, collateral) {
    var self = this;
    return Promise.all(ids.map(function (id, i) {
      var b = self.blocks[id]; if (!b) return Promise.resolve();
      b.gone = true; b.dimTo = 0;
      var wp = new THREE.Vector3(); b.group.getWorldPosition(wp); wp.z += 0.25;
      return RM.wait(i * 0.05).then(function () {
        RM.fx.sparkle(wp, { count: collateral ? 10 : 20, spread: 0.45, color: collateral ? '#ffd2a0' : '#fff6c4' });
        RM.fx.dust(wp, { count: 6, spread: 0.4, color: '#d8bf98', size: [0.25, 0.5] });
        var z0 = b.group.position.z;
        return RM.tween(0.3, function (k) {
          var s = k < 0.3 ? 1 + k * 0.4 : 1.12 * (1 - (k - 0.3) / 0.7);
          b.group.scale.setScalar(Math.max(0.001, s));
          b.group.position.z = z0 + k * 0.5;
          b.group.rotation.z = k * 0.35 * (i % 2 ? -1 : 1);
        }, E.inQuad).then(function () { self._dispose(b); delete self.blocks[id]; });
      });
    }));
  };

  /* New blocks push out of the empty sockets, blank, and their expressions pop in on them. */
  G.refill = function (spawns) {
    var self = this, back = REST_Z - DEPTH - 0.06;
    return Promise.all(spawns.map(function (sp, i) {
      var b = self._makeBlock('', 'blank'), to = self.cellLocal(sp.to[0], sp.to[1]);
      b.id = sp.id; b.cell = sp.to.slice();
      self.blocks[sp.id] = b;
      b.group.position.set(to.x, to.y, back);
      return RM.wait(i * 0.09).then(function () {
        RM.sfx('tile_drop', { volume: 0.35, rate: 0.9 + Math.random() * 0.25 });
        return RM.tween(0.3, function (k) { b.group.position.z = U.lerp(back, REST_Z, k); }, E.outBackSoft);
      }).then(function () {
        b.group.position.z = REST_Z;
        if (!sp.expr) return null;
        setMap(b.fm, RM.tex.tileFace(sp.expr, self.pal, 'normal', false, true));
        return self._popText(b, sp.expr, 'normal', false);
      });
    }));
  };

  G.makeStriped = function (id) {
    var b = this.blocks[id]; if (!b) return Promise.resolve();
    this._setFace(b, b.expr, 'normal', true);
    b.lift = 0; b.held = 0;
    var wp = new THREE.Vector3(); b.group.getWorldPosition(wp); wp.z += 0.3;
    RM.fx.sparkle(wp, { count: 40, color: '#fff2a8', color2: '#ffb12e', speed: [1.5, 4] });
    RM.fx.glowBurst(wp, { count: 8, color: '#ffd166' });
    return RM.tween(0.5, function (k) {
      var s = 1 + Math.sin(k * Math.PI) * 0.18;
      b.group.scale.set(s, s, 1);
      b.group.rotation.z = Math.sin(k * Math.PI * 2) * 0.08;
    }, E.outQuad).then(function () { b.group.scale.set(1, 1, 1); b.group.rotation.z = 0; });
  };

  /* A beam sweeps along the charged rune's row. */
  G.burstRow = function (row) {
    var n = this.n, a = this.cellWorld(row, 0), z = this.cellWorld(row, n - 1);
    var beam = RM.fx.glowSprite('#ffe28a', 1.4, 1, false);
    beam.scale.set(0.6, 1.4, 1);
    RM.fx.scene.add(beam);
    return RM.tween(0.5, function (k) {
      beam.position.lerpVectors(a, z, k);
      beam.position.x = U.lerp(a.x - 0.8, z.x + 0.8, k);
      beam.scale.set(0.6 + Math.sin(k * Math.PI) * 4.4, 1.5, 1);
      if (Math.random() < 0.8) RM.fx.sparkle(beam.position, { count: 4, speed: [1, 3] });
    }, E.inOutSine).then(function () { RM.fx.scene.remove(beam); beam.material.dispose(); });
  };

  /* Where the light of a match goes: just in front of socket i, on the line to the viewer's eye
     (the camera looks up from below, so a point straight in front would seem to be above it). */
  G.gemPoint = function (i, eye) {
    var p = this.group.localToWorld(new THREE.Vector3(this.gems[i].ring.userData.x, this.gemY, GEM_Z));
    return p.add(eye.clone().sub(p).setLength(1.0));
  };
  /* The rays have met there: they turn into a diamond, which spins once and is set in its socket. */
  G.setGem = function (i, eye) {
    var gem = this.gems[i], m = gem && gem.mesh, S = GEM_S;
    if (!gem || m.visible) return Promise.resolve();
    var at = this.gemPoint(i, eye), a = this.group.worldToLocal(at.clone()), b = new THREE.Vector3(gem.ring.userData.x, this.gemY, GEM_Z), seat = this.group.localToWorld(b.clone().lerp(a, 0.35));
    m.visible = true; m.scale.setScalar(0.001);
    RM.fx.glowBurst(at, { count: 8, size: [0.5, 1.1] });
    return RM.tween(0.62, function (k) {
      var s = E.outBack(k) * 1.25;
      m.position.copy(a); m.rotation.y = (1 - E.outCubic(k)) * -Math.PI * 2;
      m.scale.set(Math.max(0.001, S.x * s), Math.max(0.001, S.y * s), Math.max(0.001, S.x * s));
      gem.mat.emissiveIntensity = U.lerp(3, 0.9, k);
      gem.glow.scale.setScalar(0.01 + k * 2);
    }, E.linear).then(function () {
      return RM.tween(0.2, function (k) {
        var s = U.lerp(1.25, 1, k);
        m.position.lerpVectors(a, b, k); m.scale.set(S.x * s, S.y * s, U.lerp(S.x * 1.25, S.z, k));
      }, E.inCubic);
    }).then(function () {
      gem.lit = true;
      RM.fx.sunburst(seat, 5.2, 1.3);
      RM.fx.sparkle(seat, { count: 40, speed: [1.8, 5], size: [0.15, 0.38] });
      RM.fx.dust(seat, { count: 8, spread: 0.35, size: [0.2, 0.5], color: '#e6cfa0' });
      RM.tween(0.9, function (k) {
        gem.mat.emissiveIntensity = U.lerp(2.2, GEM_LIT, k);
        gem.ring.emissiveIntensity = U.lerp(1.2, 0.3, k);
        gem.glow.scale.setScalar(U.lerp(3, 2.1, E.outCubic(k)));
      }, E.outQuad);
    });
  };

  /* Cracked seals still to repair. */
  G.sealCells = function () {
    var out = [];
    for (var k in this.cracks) if (!this.cracks[k].repaired) out.push(this.cracks[k].cell);
    return out;
  };
  /* Make the cracks flare while they are being explained. */
  G.pulseSeals = function (on) { for (var k in this.cracks) this.cracks[k].pulse = on ? 1 : 0; };

  G.repairSeal = function (cell) {
    var cr = this.cracks[cell[0] + ',' + cell[1]];
    if (!cr || cr.repaired) return Promise.resolve();
    cr.repaired = true;
    var wp = this.cellWorld(cell[0], cell[1]);
    RM.fx.sparkle(wp, { count: 40, spread: 0.6, color: '#d8fff4', color2: '#4fe0c4', speed: [1.5, 4] });
    RM.fx.glowBurst(wp, { count: 10, color: '#7ff0da', size: [0.6, 1.3] });
    var from = new THREE.Color('#ff7a1c'), to = new THREE.Color('#aaffea');
    return RM.tween(1.0, function (k) {
      cr.frame.material.color.copy(from).lerp(to, Math.min(1, k * 2));
      cr.frame.material.opacity = k < 0.5 ? 1 : 1 - (k - 0.5) * 2;
      cr.glow.material.opacity = 0.5 * (1 - k);
      cr.badge.scale.setScalar(1 + Math.sin(Math.min(1, k * 1.4) * Math.PI) * 0.5);
      cr.badge.material.opacity = 1 - U.smoothstep(0.5, 1, k);
    }, E.linear).then(function () { cr.frame.visible = cr.badge.visible = cr.glow.visible = false; });
  };

  /* Turn every face back to blank stone before the door opens. */
  G.blankAll = function () {
    var tasks = [], i = 0;
    for (var id in this.blocks) {
      var b = this.blocks[id];
      b.lift = 0; b.held = 0; b.dimTo = 0;
      if (b.expr || b.state !== 'blank') tasks.push(this.flip(b, '', 'blank', (i++) * 0.03));
    }
    return Promise.all(tasks);
  };

  /* The blocks stir in a wave, before any expression shows. */
  G.respond = function () {
    var self = this, list = [];
    for (var r = 0; r < this.n; r++) for (var c = 0; c < this.n; c++) list.push(this.cellBlocks[r][c]);
    return RM.tween(1.1, function (k) {
      list.forEach(function (b, i) {
        var ph = U.clamp(k * 2 - (i % self.n + Math.floor(i / self.n)) * 0.08, 0, 1);
        b.stir = Math.sin(ph * Math.PI);
        b.group.position.z = REST_Z + b.stir * 0.08;
      });
    }, E.linear);
  };

  G.shake = function (dur, amp) {
    var g = this.group, x0 = this.o.x;
    return RM.tween(dur, function (k) {
      var a = amp * (1 - k * 0.6);
      g.position.x = x0 + (Math.random() - 0.5) * a;
      g.position.y = (Math.random() - 0.5) * a * 0.5;
    }, E.linear).then(function () { g.position.x = x0; g.position.y = 0; });
  };

  /* Shutter: the whole door rises into the lintel by `lift`, less than her height. */
  G.liftShutter = function (lift, dur) {
    var d = this.door, self = this;
    this.opening = lift;
    return RM.tween(dur || 2.2, function (k) {
      d.position.y = lift * k + (k < 1 ? (Math.random() - 0.5) * 0.02 : 0);
      if (Math.random() < 0.3) {
        var p = self.group.localToWorld(new THREE.Vector3((Math.random() - 0.5) * self.doorW, 0.05, 0.4));
        RM.fx.dust(p, { count: 2, size: [0.3, 0.6] });
      }
    }, E.inOutSine);
  };

  /* Give each half of the door its own blocks, so they move with it. */
  G._divide = function () {
    var self = this, half = this.n / 2, L = this.doorHalves[0], R = this.doorHalves[1];
    this.group.updateMatrixWorld(true);
    for (var id in this.blocks) {
      var b = this.blocks[id], h = b.cell && b.cell[1] < half - 0.5 ? L : b.cell[1] > half - 0.5 ? R : null;
      if (!h) {                                    // the middle column of an odd board goes back into the stone
        b.retract = true;
        continue;
      }
      h.group.attach(b.group);
      [b.bm, b.fm].forEach(function (m) { m.clippingPlanes = [self.planeTop, h.plane]; });
    }
    this.recesses.forEach(function (rm) { rm.visible = false; });
  };
  G._retractMiddle = function (dur) {
    var self = this, mid = [];
    for (var id in this.blocks) if (this.blocks[id].retract) mid.push(this.blocks[id]);
    if (!mid.length) return Promise.resolve();
    return RM.tween(dur, function (k) { mid.forEach(function (b) { b.group.position.z = REST_Z - k * (DEPTH + 0.12); }); }, E.inOutCubic)
      .then(function () { mid.forEach(function (b) { self._dispose(b); delete self.blocks[b.id]; }); });
  };

  /* Split: the halves part behind the pillars after a glowing seam. */
  G.splitOpen = function (dur) {
    var halves = this.doorHalves, self = this;
    this._divide();
    return this._retractMiddle(0.6).then(function () {
      return RM.tween(dur || 2.4, function (k) { self._seamFade(k); halves.forEach(function (h) { h.group.position.x = h.dir * k * (h.w + 0.05); }); }, E.inOutSine);
    });
  };

  /* Grand: the middle blocks sink into the stone, then both tall leaves swing inward. */
  G.grandOpen = function (dur) {
    var halves = this.doorHalves, self = this;
    this._divide();
    return this._retractMiddle(0.9).then(function () {
      return RM.tween(dur || 3.4, function (k) {
        var a = k * 1.62 + (k < 0.12 ? (Math.random() - 0.5) * 0.004 : 0);
        self._seamFade(k);
        halves.forEach(function (h) { h.group.rotation.y = -h.dir * a; });
      }, E.inOutSine);
    });
  };

  G.seamGlow = function (dur) {
    var seams = this.seam || [];
    return RM.tween(dur || 1.2, function (k) {
      seams.forEach(function (s) { s.material.emissive.set('#ffd98a'); s.material.emissiveIntensity = k * 3; });
    }, E.inQuad);
  };

  G._seamFade = function (k) { (this.seam || []).forEach(function (s) { s.material.emissiveIntensity = 3 * (1 - U.smoothstep(0.02, 0.4, k)); }); };

  G.update = function (dt) {
    this.time += dt || 0;
    var t = this.time, id;
    // keep the clipping planes in world space
    this.group.updateMatrixWorld(true);
    var gx = this.group.position.x;
    this.planeTop.constant = this.group.position.y + this.doorH;
    this.planeLeft.constant = -(gx - this.doorW / 2);
    this.planeRight.constant = gx + this.doorW / 2;
    // selection lift, the hint's glow, blocks that are held lit and blocks that have fallen back
    var hintIds = {};
    if (this.hint) this.hint.forEach(function (h) { hintIds[h] = 1; });
    for (id in this.blocks) this._light(this.blocks[id], hintIds[id], t, dt || 0.016);
    for (var r = 0; r < this.cellBlocks.length; r++) for (var c = 0; c < this.n; c++) {
      var cb = this.cellBlocks[r][c];
      if (!cb.id) this._light(cb, 0, t, dt || 0.016);
    }
    // lit gems shimmer
    this.gems.forEach(function (gm, i) {
      if (gm.lit) {
        gm.glow.material.opacity = 0.34 + 0.1 * Math.sin(t * 3 + i);
        gm.mesh.rotation.y = Math.sin(t * 1.5 + i) * 0.25;
      }
    });
    // broken seals burn in their cracks until they are repaired
    for (id in this.cracks) {
      var cr = this.cracks[id];
      if (cr.repaired) continue;
      var p = 0.5 + 0.5 * Math.sin(t * (cr.pulse ? 6 : 3));
      cr.frame.material.color.setRGB(1, 0.16 + 0.22 * p, 0.012 + 0.03 * p);
      cr.frame.material.opacity = 0.8 + 0.2 * p;
      cr.glow.material.opacity = (cr.pulse ? 0.55 : 0.28) * (0.6 + 0.4 * p);
      cr.badge.scale.setScalar(1 + p * (cr.pulse ? 0.3 : 0.08));
    }
    if (this.eyeGlows) this.eyeGlows.forEach(function (e, i) { e.glow.material.opacity = 0.6 + 0.3 * Math.sin(t * 2.2 + i * 0.5); });
  };

  G._light = function (b, hinted, t, dt) {
    if (b.gone) return;
    b.liftCur = U.damp(b.liftCur || 0, b.lift ? 0.16 * b.lift : 0, 14, dt);
    b.block.position.z = b.liftCur; b.face.position.z = DEPTH / 2 + 0.004 + b.liftCur;
    b.dim = U.damp(b.dim, b.dimTo, 9, dt);
    var k = 1 - 0.6 * b.dim, h = hinted ? 0.5 + 0.5 * Math.sin(t * 4.6) : 0;
    b.hintCur = U.damp(b.hintCur || 0, hinted ? 1 : 0, 6, dt);
    var g = b.hintCur * (0.45 + 0.55 * h), lx = b.lean ? b.lean.x * g * 0.055 : 0, ly = b.lean ? b.lean.y * g * 0.055 : 0;
    b.block.position.x = b.face.position.x = lx; b.block.position.y = b.face.position.y = ly;
    if (b.halo) { b.halo.material.opacity = g; b.halo.position.x = lx; b.halo.position.y = ly; }
    b.bm.color.copy(this.blockColor).multiplyScalar(k);
    b.fm.color.setRGB(k, k * (1 - 0.12 * g), k * (1 - 0.55 * g)); b.fm.emissive.setRGB(1, 1 - 0.12 * g, 1 - 0.55 * g);
    b.fm.emissiveIntensity = LIT * k + h * 0.22 + (b.held ? 0.12 + 0.12 * (b.held - 1) : 0) + (b.striped ? 0.08 + 0.08 * Math.sin(t * 4) : 0) + (b.stir || 0) * 0.3;
    b.bm.emissiveIntensity = h * 0.8 + (b.held ? 0.45 * b.held : 0) + (b.striped ? 0.2 : 0) + (b.stir || 0) * 0.6;
    if (hinted) { var sc = 1 + h * 0.045; b.group.scale.set(sc, sc, 1); b.hinted = true; }
    else if (b.hinted) { b.group.scale.set(1, 1, 1); b.hinted = false; }
  };

  Gate.SW = SW; Gate.SH = SH; Gate.STEPX = STEPX; Gate.STEPY = STEPY; Gate.DEPTH = DEPTH; Gate.REST_Z = REST_Z;
  Gate.STYLES = STYLES;
  RM.Gate = Gate;
})();
