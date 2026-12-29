/* Rune Match 3D: the passage behind a gate. She runs through it with the camera at her back and
   comes out in the next chamber: no cut and no black screen.
   One passage is one piece of scenery that stands in two places. It is first set behind the gate
   (going in, away from us); while the camera is inside it, where nothing else can be seen, the
   chambers are exchanged and the same passage is set at the start of the next lane, turned so that
   it leads out along it. She and the camera keep their places in it, so nothing jumps.
   Its walls carry their light in their colours (torches, the glow at the far end), so they look
   the same whatever the light of the chamber around them.

   Local space: the back of the door is at z = 0, she runs towards -z; an entry hall as wide as
   the door, then a vaulted tunnel, then the way out at z = -total. */
(function () {
  'use strict';
  var RM = window.RM, U = RM.util;
  var N = RM.passage = {};
  var HW = 1.7, SPRING = 1.95, RISE = 1.6;               // half width, where the vault starts, its height
  N.HW = HW; N.TOP = SPRING + RISE; N.EXIT_X = -5.2;      // where the tunnel opens onto the next lane

  /* The tunnel's outline from the left foot over the vault to the right foot. */
  function profile(n, grow) {
    var g = grow || 0, pts = [[-HW - g, 0]], i;
    for (i = 1; i <= 4; i++) pts.push([-HW - g, SPRING * i / 4]);
    for (i = 1; i < n; i++) { var a = Math.PI * (1 - i / n); pts.push([Math.cos(a) * (HW + g), SPRING + Math.sin(a) * (RISE + g)]); }
    for (i = 4; i >= 0; i--) pts.push([HW + g, SPRING * i / 4]);
    return pts;
  }
  N.profile = profile;
  function inside(x, y, g) {
    if (Math.abs(x) > HW + g) return false;
    if (y < SPRING) return true;
    return Math.pow(x / (HW + g), 2) + Math.pow((y - SPRING) / (RISE + g), 2) < 1;
  }
  N.inside = inside;
  /* The outline as a hole for a wall (THREE.Path), centred on cx. */
  N.hole = function (cx, grow) {
    var h = new THREE.Path();
    profile(18, grow).forEach(function (p, i) { h[i ? 'lineTo' : 'moveTo'](cx + p[0], p[1]); });
    h.closePath();
    return h;
  };

  function Geo() { this.p = []; this.u = []; this.c = []; this.i = []; }
  Geo.prototype.quads = function (nu, nv, at, uv, light, keep) {
    var b = this.p.length / 3;
    for (var v = 0; v <= nv; v++) for (var u = 0; u <= nu; u++) {
      var q = at(u / nu, v / nv), t = uv(u / nu, v / nv, q), c = light(q[0], q[1], q[2]);
      this.p.push(q[0], q[1], q[2]); this.u.push(t[0], t[1]); this.c.push(c[0], c[1], c[2]);
    }
    for (var j = 0; j < nv; j++) for (var i = 0; i < nu; i++) {
      if (keep && !keep((i + 0.5) / nu, (j + 0.5) / nv)) continue;
      var a = b + j * (nu + 1) + i, d = a + nu + 1;
      this.i.push(a, a + 1, d, a + 1, d + 1, d);
    }
  };
  Geo.prototype.done = function () {
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.i);
    return g;
  };

  var wallTex = null, floorTex = null, glowTex = null;
  function textures() {
    if (wallTex) return;
    wallTex = RM.tex.stone({ w: 512, h: 512, rows: 6, cols: 3, base: '#d8d2c6', seed: 91, mortar: '#6b655c', mortarW: 4, bevel: 7, vary: 0.2, cracks: 8 }).map;
    floorTex = RM.tex.stone({ w: 512, h: 512, rows: 3, cols: 3, base: '#cfc8ba', seed: 92, mortar: '#5d574e', stagger: true, mortarW: 4, bevel: 6 }).map;
    var A = RM.tex.canvas(256, 256), ctx = A.ctx, g = ctx.createRadialGradient(128, 150, 6, 128, 140, 170);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, '#f4f4f4'); g.addColorStop(0.75, '#c9c9c9'); g.addColorStop(1, '#8d8d8d');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 256);
    glowTex = RM.tex.toTex(A.c, { wrap: false });
  }

  /* o: { doorW, doorH, hall (length of the entry hall), len (of the tunnel), a and b (stone
     colours at the two ends), glow (light at the far end), day (light that falls in by the door) } */
  N.build = function (o) {
    textures();
    var hall = o.hall, len = o.len || 12.6, total = hall + len, W2 = o.doorW / 2, H = o.doorH;
    var group = new THREE.Group(); group.name = 'passage'; group.visible = false;
    var ca = new THREE.Color(o.a), cb = new THREE.Color(o.b), cg = new THREE.Color(o.glow), cd = new THREE.Color(o.day || '#5a4a38'), fire = new THREE.Color('#ff9a45'), tc = new THREE.Color();

    // torches in pairs, first just past the entry hall
    var torches = [], tz = hall + 1.6;
    for (; tz < total - 1.5; tz += 3.3) [-1, 1].forEach(function (s) { torches.push([s * (HW - 0.16), 1.85, -tz]); });
    if (o.hallTorch !== false) [-1, 1].forEach(function (s) { torches.push([s * (HW + 0.62), 2.1, -hall + 0.3]); });

    function light(x, y, z) {
      var d = -z / total;
      tc.copy(ca).lerp(cb, U.smoothstep(0.25, 0.85, d));
      var r = 0.13, g = 0.13, b = 0.15;
      for (var i = 0; i < torches.length; i++) {
        var t = torches[i], q = (x - t[0]) * (x - t[0]) + (y - t[1]) * (y - t[1]) + (z - t[2]) * (z - t[2]);
        var k = 0.95 / (0.55 + q);
        r += fire.r * k; g += fire.g * k; b += fire.b * k;
      }
      var e = Math.exp(-(total + z) / 2.6) * 1.5, f = Math.exp(z / 1.9) * 0.85;
      r += cg.r * e + cd.r * f; g += cg.g * e + cd.g * f; b += cg.b * e + cd.b * f;
      var ao = y < 0.35 ? 0.7 + 0.3 * y / 0.35 : 1;           // darker along the foot of the walls
      return [Math.min(1.25, r) * tc.r * ao, Math.min(1.25, g) * tc.g * ao, Math.min(1.25, b) * tc.b * ao];
    }

    var wall = new Geo(), floor = new Geo(), rib = new Geo(), T = 1.9;
    // the tunnel
    var pr = profile(16), cum = [0], i;
    for (i = 1; i < pr.length; i++) cum.push(cum[i - 1] + Math.hypot(pr[i][0] - pr[i - 1][0], pr[i][1] - pr[i - 1][1]));
    wall.quads(pr.length - 1, Math.round(len / 0.45), function (u, v) { var k = Math.round(u * (pr.length - 1)); return [pr[k][0], pr[k][1], -hall - v * len]; },
      function (u, v) { return [v * len / T, cum[Math.round(u * (pr.length - 1))] / T]; }, light);
    floor.quads(10, Math.round(total / 0.45), function (u, v) { return [(u - 0.5) * 2 * HW, 0.012, -v * total]; }, function (u, v) { return [u * 1.8, v * total / 1.9]; }, light);
    // the entry hall: side walls, ceiling, floor beside the tunnel's floor, and the wall with the arch
    [-1, 1].forEach(function (s) {
      wall.quads(6, 12, function (u, v) { return [s * W2, v * H, -(s < 0 ? u : 1 - u) * hall]; }, function (u, v) { return [u * hall / T, v * H / T]; }, light);
      floor.quads(6, 6, function (u, v) { return [s < 0 ? -W2 + u * (W2 - HW) : HW + u * (W2 - HW), 0.01, -v * hall]; }, function (u, v, q) { return [q[0] / 1.9, v * hall / 1.9]; }, light);
    });
    wall.quads(10, 6, function (u, v) { return [(u - 0.5) * o.doorW, H, -v * hall]; }, function (u, v) { return [u * o.doorW / T, v * hall / T]; }, light);
    // (a grid with the arch cut out of it; the points beside the cut are moved onto the outline)
    var nx = Math.round(o.doorW / 0.12), ny = Math.round(H / 0.12);
    wall.quads(nx, ny, function (u, v) {
      var x = (u - 0.5) * o.doorW, y = v * H, k;
      if (y <= SPRING) { if (Math.abs(Math.abs(x) - HW) < 0.095) x = x < 0 ? -HW : HW; }
      else { k = Math.hypot(x / HW, (y - SPRING) / RISE); if (Math.abs(k - 1) < 0.062) { x /= k; y = SPRING + (y - SPRING) / k; } }
      return [x, y, -hall];
    }, function (u, v, q) { return [q[0] / T, q[1] / T]; }, light, function (u, v) { return !inside((u - 0.5) * o.doorW, v * H, 0); });
    // ribs along the vault, and the arch where the hall narrows
    function arch(z, r, wide, bright) {
      var a = profile(16, -r * 0.5), n = a.length - 1, sec = [[-wide, 0.02], [-wide, -r], [wide, -r], [wide, 0.02]];
      rib.quads(3, n, function (u, v) {
        var k = Math.round(v * n), s = sec[Math.round(u * 3)], p = a[k], q0 = a[Math.max(0, k - 1)], q1 = a[Math.min(n, k + 1)];
        var tx = q1[0] - q0[0], ty = q1[1] - q0[1], l = Math.hypot(tx, ty) || 1;
        return [p[0] - ty / l * (s[1] + r * 0.5), p[1] + tx / l * (s[1] + r * 0.5), z + s[0]];
      }, function (u, v) { return [u * 0.5, v * 5]; }, function (x, y, zz) { var c = light(x * 0.94, y * 0.97, zz); return [c[0] * bright, c[1] * bright, c[2] * bright]; });
    }
    for (var rz = hall + 0.05; rz < total - 0.3; rz += 3.3) arch(-rz - 0.16, 0.2, 0.2, 1.2);

    function mat(map, side) { return new THREE.MeshBasicMaterial({ map: map, vertexColors: true, side: side || THREE.DoubleSide, fog: false, toneMapped: false }); }
    group.add(new THREE.Mesh(wall.done(), mat(wallTex)), new THREE.Mesh(floor.done(), mat(floorTex)), new THREE.Mesh(rib.done(), mat(wallTex)));

    var flames = [];
    var bowl = new THREE.CylinderGeometry(0.15, 0.07, 0.2, 8), bowlM = new THREE.MeshBasicMaterial({ color: '#3a2a1a', fog: false, toneMapped: false });
    torches.forEach(function (t) {
      var b = new THREE.Mesh(bowl, bowlM); b.position.set(t[0], t[1] - 0.22, t[2]); group.add(b);
      var s = RM.fx.flame(0.5, 0.78); s.position.set(t[0], t[1] - 0.16, t[2]); group.add(s);
      var g = RM.fx.glowSprite('#ff9a3c', 1.7, 0.42); g.material.fog = false; g.position.set(t[0] * 0.96, t[1] + 0.1, t[2]); group.add(g);
      flames.push({ s: s, g: g, ph: Math.random() * 10 });
    });

    // the light at the end: it hides what is beyond until the next chamber is there, then clears
    var gs = new THREE.Shape(); profile(18).forEach(function (p, k) { gs[k ? 'lineTo' : 'moveTo'](p[0], p[1]); });
    var gg = new THREE.ShapeGeometry(gs), gp = gg.attributes.position, gu = gg.attributes.uv;
    for (i = 0; i < gp.count; i++) gu.setXY(i, gp.getX(i) / (2 * HW) + 0.5, gp.getY(i) / N.TOP);
    var gm = new THREE.MeshBasicMaterial({ map: glowTex, color: cg, transparent: true, side: THREE.DoubleSide, fog: false, toneMapped: false, depthWrite: false });
    var end = new THREE.Mesh(gg, gm); end.position.set(0, 0, -total + 0.05); end.renderOrder = 3; group.add(end);
    var halo = RM.fx.glowSprite(o.glow, 6.5, 0.7); halo.material.fog = false; halo.position.set(0, 1.7, -total + 0.5); group.add(halo);

    var pg = {
      group: group, hall: hall, total: total, o: o,
      /* Stand behind a chamber's gate, leading away from us. */
      atGate: function (ch) { group.position.set(ch.L.gateX, 0, ch.gate.group.position.z - 0.2); group.rotation.y = 0; group.visible = true; pg.where = 'gate'; group.updateMatrixWorld(true); },
      /* Stand at the start of a lane, leading out along +x. */
      atEntry: function (x) { group.rotation.y = -Math.PI / 2; group.position.set((x === undefined ? N.EXIT_X : x) - total, 0, 0); group.visible = true; pg.where = 'entry'; pg.glow(0); group.updateMatrixWorld(true); },
      /* How strongly the light at the end hides the way out, 1 to 0. */
      glow: function (k) { gm.opacity = k; end.visible = k > 0.01; halo.material.opacity = 0.7 * k; halo.visible = k > 0.01; },
      hide: function () { group.visible = false; pg.where = null; },
      toWorld: function (v) { return group.localToWorld(v); },
      heading: function () { return group.rotation.y + Math.PI; },     // her yaw when she runs down it
      update: function (t) {
        if (!group.visible) return;
        flames.forEach(function (f) {
          var fl = 0.85 + 0.15 * Math.sin(t * 13 + f.ph) + 0.08 * Math.sin(t * 29 + f.ph * 2);
          f.s.scale.set(0.5, 0.78 * (0.94 + 0.1 * Math.sin(t * 7 + f.ph)), 1); f.g.material.opacity = 0.42 * fl;
        });
      }
    };
    pg.glow(1);
    return pg;
  };
})();
