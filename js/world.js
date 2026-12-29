/* Rune Match 3D: the four chambers, built from simple shapes and painted textures.
   Each chamber is one master scene: a walking lane along x (z = 0) with the obstacles of its path
   (js/obstacles.js), the gate at the far end set into the back wall, and layered scenery in front
   and behind for depth. Chambers 2 to 4 begin at the mouth of the passage she came through.
   Obstacles and gates are painted against the chamber: what she must act on is never the colour of
   the wall behind it. */
(function () {
  'use strict';
  var RM = window.RM;
  var U = RM.util;
  var T = RM.tex;
  var W = RM.world = {};

  function uvBox(geo, w, h, d, unit) {
    var arr = geo.attributes.uv.array;
    var dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (var f = 0; f < 6; f++) for (var v = 0; v < 4; v++) { var i = (f * 4 + v) * 2; arr[i] *= dims[f][0] / unit; arr[i + 1] *= dims[f][1] / unit; }
    geo.attributes.uv.needsUpdate = true;
    return geo;
  }

  function Kit(group) { this.g = group; }
  Kit.prototype._place = function (me, x, y, z, o) {
    o = o || {};
    me.position.set(x, y, z);
    if (o.rx) me.rotation.x = o.rx; if (o.ry) me.rotation.y = o.ry; if (o.rz) me.rotation.z = o.rz;
    if (o.s) me.scale.set(o.s[0], o.s[1], o.s[2]);
    me.castShadow = !!o.cast; me.receiveShadow = o.receive !== false;
    (o.parent || this.g).add(me);
    return me;
  };
  Kit.prototype.box = function (w, h, d, m, x, y, z, o) {
    var geo = new THREE.BoxGeometry(w, h, d);
    if (o && o.uv) uvBox(geo, w, h, d, o.uv);
    return this._place(new THREE.Mesh(geo, m), x, y, z, o);
  };
  Kit.prototype.cyl = function (rt, rb, h, seg, m, x, y, z, o) { return this._place(new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg || 12), m), x, y, z, o); };
  Kit.prototype.plane = function (w, h, m, x, y, z, o) {
    var geo = new THREE.PlaneGeometry(w, h);
    if (o && o.uvw) { var a = geo.attributes.uv.array; for (var i = 0; i < a.length; i += 2) { a[i] *= o.uvw[0]; a[i + 1] *= o.uvw[1]; } }
    return this._place(new THREE.Mesh(geo, m), x, y, z, o);
  };
  Kit.prototype.mesh = function (geo, m, x, y, z, o) { return this._place(new THREE.Mesh(geo, m), x, y, z, o); };
  W.Kit = Kit; W.uvBox = uvBox;

  function std(o) { return new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.9, metalness: 0 }, o)); }
  W.std = std;

  /* Join the scenery that never moves into one mesh per material and stretch of lane. A chamber is
     60 to 90 units long, so the parts out of sight are skipped as whole pieces. */
  var CHUNK = 26;
  W.mergeStatic = function (group) {
    var sets = {}, gone = [], c = new THREE.Vector3();
    group.children.forEach(function (m) {
      if (!m.isMesh || m.isInstancedMesh || m.children.length || m.userData.live || Array.isArray(m.material) || m.material.isShaderMaterial || m.frustumCulled === false) return;
      var a = m.geometry.attributes;
      if (!a.normal || !a.uv || a.wind || a.color) return;
      m.updateMatrix();
      m.geometry.computeBoundingBox(); m.geometry.boundingBox.getCenter(c).applyMatrix4(m.matrix);
      var key = [m.material.uuid, m.castShadow, m.receiveShadow, m.renderOrder, Math.floor(c.x / CHUNK)].join('|');
      (sets[key] = sets[key] || []).push(m);
    });
    Object.keys(sets).forEach(function (k) {
      var list = sets[k];
      if (list.length < 2) return;
      var nv = 0, ni = 0;
      list.forEach(function (m) { var g = m.geometry; nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; });
      var P = new Float32Array(nv * 3), Nn = new Float32Array(nv * 3), Uv = new Float32Array(nv * 2), I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni), v = 0, q = 0, t = new THREE.Vector3(), nm = new THREE.Matrix3();
      list.forEach(function (m) {
        var g = m.geometry, p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, flip = m.matrix.determinant() < 0;
        nm.getNormalMatrix(m.matrix);
        for (var i = 0; i < p.count; i++) {
          t.fromBufferAttribute(p, i).applyMatrix4(m.matrix); P[(v + i) * 3] = t.x; P[(v + i) * 3 + 1] = t.y; P[(v + i) * 3 + 2] = t.z;
          t.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); Nn[(v + i) * 3] = t.x; Nn[(v + i) * 3 + 1] = t.y; Nn[(v + i) * 3 + 2] = t.z;
          Uv[(v + i) * 2] = u.getX(i); Uv[(v + i) * 2 + 1] = u.getY(i);
        }
        var cnt = g.index ? g.index.count : p.count;
        for (var j = 0; j < cnt; j += 3) for (var e = 0; e < 3; e++) { var jj = j + (flip ? 2 - e : e); I[q++] = v + (g.index ? g.index.getX(jj) : jj); }
        v += p.count;
        gone.push(m);
      });
      var geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(Nn, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(Uv, 2));
      geo.setIndex(new THREE.BufferAttribute(I, 1));
      var me = new THREE.Mesh(geo, list[0].material);
      me.castShadow = list[0].castShadow; me.receiveShadow = list[0].receiveShadow; me.renderOrder = list[0].renderOrder;
      group.add(me);
    });
    var seen = {};
    gone.forEach(function (m) { group.remove(m); if (!seen[m.geometry.uuid]) { seen[m.geometry.uuid] = 1; m.geometry.dispose(); } });
  };

  /* Irregular rock: a jittered icosahedron with flat shading. */
  function rockGeo(r, detail, seed, squash) {
    var g = new THREE.IcosahedronGeometry(r, detail || 1);
    var p = g.attributes.position, rnd = U.mulberry32(seed || 1), v = new THREE.Vector3();
    var cache = {};
    for (var i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      var k = v.x.toFixed(3) + ',' + v.y.toFixed(3) + ',' + v.z.toFixed(3);
      if (!cache[k]) cache[k] = 0.78 + rnd() * 0.42;
      v.multiplyScalar(cache[k]);
      if (squash) v.y *= squash;
      p.setXYZ(i, v.x, v.y, v.z);
    }
    g.computeVertexNormals();
    return g;
  }
  W.rockGeo = rockGeo;

  /* ------------ shared scenery pieces ------------ */
  function platform(K, x0, x1, top, mats, o) {
    o = o || {};
    var depthBack = o.back === undefined ? -3.4 : o.back, front = o.front === undefined ? 1.7 : o.front, bottom = o.bottom === undefined ? -7 : o.bottom;
    var w = x1 - x0, h = top - bottom, d = front - depthBack;
    var x = (x0 + x1) / 2, z = (front + depthBack) / 2, unit = o.uv || 2.6;
    var geo = uvBox(new THREE.BoxGeometry(w, h - 0.02, d), w, h, d, unit);
    var sd = new THREE.Mesh(geo, mats.side); sd.position.set(x, bottom + (h - 0.02) / 2, z); sd.receiveShadow = true; K.g.add(sd);
    var tg = new THREE.PlaneGeometry(w, d), ua = tg.attributes.uv.array;
    for (var i = 0; i < ua.length; i += 2) { ua[i] = ua[i] * w / unit + x0 / unit; ua[i + 1] *= d / unit; }
    tg.rotateX(-Math.PI / 2);
    var me = new THREE.Mesh(tg, mats.top); me.position.set(x, top, z);
    me.receiveShadow = true; me.castShadow = false;
    K.g.add(me);
    if (mats.band) {
      var t = mats.band.map.clone(); t.needsUpdate = true; t.repeat.set(w / 2.4, 1);
      var bm = mats.band.clone(); bm.map = t;
      K.plane(w, 0.62, bm, (x0 + x1) / 2, top - 0.36, front + 0.012);
    }
    if (mats.trim) K.box(w + 0.02, 0.1, 0.22, mats.trim, (x0 + x1) / 2, top - 0.04, front - 0.06);
    return me;
  }
  W.platform = platform;

  /* A wall torch. lamp: it also lights the chamber (js/main.js gives the few real lights to the
     lamps nearest to her). */
  function torch(K, ch, x, y, z, lamp) {
    var metal = ch.mats.metal;
    K.box(0.12, 0.5, 0.35, metal, x, y - 0.3, z - 0.12);
    K.cyl(0.22, 0.12, 0.26, 10, metal, x, y, z + 0.05);
    var flame = RM.fx.flame(0.78, 1.15);
    flame.position.set(x, y + 0.02, z + 0.05);
    K.g.add(flame);
    var glow = RM.fx.glowSprite('#ff9a3c', 2.6, 0.55);
    glow.position.set(x, y + 0.35, z + 0.1); K.g.add(glow);
    var f = { s: flame, g: glow, w: 0.78, h: 1.15, ph: Math.random() * 10, flicker: 1 };
    ch.flames.push(f);
    if (lamp) ch.lamps.push({ x: x, y: y, z: z + 0.6, color: lamp.color || '#ff9a3c', intensity: lamp.intensity || 2, distance: lamp.distance || 12, flame: f });
  }
  W.torch = torch;

  /* The mouth of the passage she comes out of: an end wall with the tunnel's arch in it, and the
     face of the wall she has just run through. o: top, back, front (z of the outer face). */
  function entryWall(K, m, trim, o) {
    var PG = RM.passage, x = PG.EXIT_X, th = 0.8, shape = new THREE.Shape();
    shape.moveTo(-o.front, -0.6); shape.lineTo(-o.back, -0.6); shape.lineTo(-o.back, o.top); shape.lineTo(-o.front, o.top); shape.closePath();
    var hole = PG.hole(0, 0.01); shape.holes.push(hole);
    var g = new THREE.ExtrudeGeometry(shape, { depth: th, bevelEnabled: false }), uv = g.attributes.uv;
    for (var i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / (o.uv || 2.4), uv.getY(i) / (o.uv || 2.4));
    g.rotateY(Math.PI / 2);
    K.mesh(g, m, x - th, 0, 0, { cast: true });
    var pts = PG.profile(18, 0.16).map(function (p) { return new THREE.Vector3(0, p[1], -p[0]); });
    K.mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.05), 70, 0.17, 8), trim, x + 0.02, 0, 0, { cast: true });
    [-1, 1].forEach(function (s) { K.box(0.5, 0.3, 0.6, trim, x + 0.05, 0.15, s * (PG.HW + 0.18), { cast: true }); });
    K.box(12, o.top + 0.6, 0.35, m, x - 6, (o.top - 0.6) / 2, o.front - 0.175, { uv: o.uv || 2.4 });     // (well clear of the tunnel's own wall)
  }

  /* The wall on our side of the lane. It has only an inner face: coming out of a passage the hall
     is closed on both sides, and once the camera has swung out to her side it is not there. */
  function frontWall(K, m, x0, x1, z, y0, y1, o) {
    o = o || {};
    var w = x1 - x0, h = y1 - y0, nx = o.rough ? Math.round(w / 0.9) : 1, ny = o.rough ? 12 : 1, g = new THREE.PlaneGeometry(w, h, nx, ny), uv = g.attributes.uv, p = g.attributes.position, i;
    for (i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / (o.uv || 2.4), uv.getY(i) * h / (o.uv || 2.4));
    if (o.rough) for (i = 0; i < p.count; i++) p.setZ(i, (RM.nature.fbm3(p.getX(i) * 0.33, p.getY(i) * 0.33, 2.2, 4, 7) - 0.62) * o.rough);
    g.rotateY(Math.PI); g.computeVertexNormals();
    K.mesh(g, m, (x0 + x1) / 2, (y0 + y1) / 2, z).castShadow = false;
    if (o.dado) K.plane(w, 0.95, o.dado, (x0 + x1) / 2, 0.475, z - 0.06, { ry: Math.PI, uvw: [w / 1.6, 0.6] }).castShadow = false;
  }

  /* Plain rubble for the feet of walls and pillars. */
  function rubble(K, m, x, z, n, seed, s) {
    var r = U.mulberry32(seed);
    for (var i = 0; i < n; i++) { var k = (0.12 + r() * r() * 0.36) * (s || 1); K.mesh(rockGeo(k, 1, seed + i, 0.8), m, x + (r() - 0.5) * 1.9, k * 0.45, z + (r() - 0.5) * 0.7, { ry: r() * 6, cast: true }); }
  }

  function shaft(K, x, y, z, w, h, rot, color, op) {
    var m = new THREE.MeshBasicMaterial({ map: T.shaft(), color: color || '#fff1c8', transparent: true, opacity: op || 0.22, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false, fog: false });
    var p = K.plane(w, h, m, x, y, z, { rz: rot || 0 });
    p.castShadow = false; p.receiveShadow = false; p.renderOrder = 12;
    return p;
  }

  /* The key to press, floating over the place where it is needed. */
  function arrowCue(kind) {
    var two = kind === 'double' || kind === 'lanes', A = T.canvas(two ? 232 : 128, 128), ctx = A.ctx;
    function key(x, turn) {
      ctx.save(); ctx.translate(x, 0);
      T.roundRect(ctx, 10, 18, 108, 104, 22); ctx.fillStyle = '#7a5210'; ctx.fill();
      T.roundRect(ctx, 10, 8, 108, 104, 22);
      var g = ctx.createLinearGradient(0, 8, 0, 112); g.addColorStop(0, '#fffaf0'); g.addColorStop(1, '#f0d596'); ctx.fillStyle = g; ctx.fill();
      ctx.lineWidth = 6; ctx.strokeStyle = '#6f4d13'; ctx.stroke();
      if (turn) { ctx.translate(64, 60); ctx.rotate(turn); ctx.translate(-64, -60); }
      ctx.fillStyle = '#2a1a06'; ctx.beginPath();
      if (kind === 'slide') { ctx.moveTo(64, 96); ctx.lineTo(96, 60); ctx.lineTo(75, 60); ctx.lineTo(75, 26); ctx.lineTo(53, 26); ctx.lineTo(53, 60); ctx.lineTo(32, 60); }
      else { ctx.moveTo(64, 24); ctx.lineTo(96, 60); ctx.lineTo(75, 60); ctx.lineTo(75, 94); ctx.lineTo(53, 94); ctx.lineTo(53, 60); ctx.lineTo(32, 60); }
      ctx.closePath(); ctx.fill(); ctx.restore();
    }
    key(0, kind === 'lanes' ? -Math.PI / 2 : 0); if (two) key(104, kind === 'lanes' ? Math.PI / 2 : 0);
    var s = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.toTex(A.c, { wrap: false }), transparent: true, depthWrite: false, toneMapped: false, fog: false }));
    s.scale.set(two ? 1.45 : 0.8, 0.8, 1); s.renderOrder = 30; s.visible = false;
    return s;
  }

  function baseChamber(L, idx) {
    var group = new THREE.Group();
    group.name = 'chamber-' + L.key;
    return {
      L: L, index: idx, group: group, K: new Kit(group), flames: [], lamps: [], animated: [], motes: [], cues: {},
      ground: [], solids: [], overheads: [], killY: -3.2, startX: 0, minX: -2.5,
      mats: { metal: std({ color: '#3a3430', metalness: 0.6, roughness: 0.45 }) },
      env: {}, cameraY: 3.0, cameraDist: 9.6, lookY: 1.45
    };
  }

  function addGate(ch, L, extra) {
    var opts = Object.assign({ n: L.n, palKey: L.key, x: L.gateX, z: -0.95, opening: L.opening,
      gems: L.goals ? Object.keys(L.goals).reduce(function (s, k) { return s + (L.mode === 'all' ? 1 : L.goals[k]); }, 0) : 1,
      cracked: L.cracked }, extra || {});
    function make() {
      var gate = new RM.Gate(opts);
      ch.group.add(gate.group);
      ch.gate = gate;
      return gate;
    }
    var gate = make();
    ch.maxX = L.gateX + 2.4;
    ch.gateTouchX = L.gateX - gate.doorW / 2 + 0.55;
    // "Play again" rebuilds the gate (tiles, door, gems) without rebuilding the scenery.
    ch.rebuildGate = function () {
      var old = ch.gate;
      ch.group.remove(old.group);
      old.group.traverse(function (o) { if (o.geometry) o.geometry.dispose(); });
      make();
      ch.puzzle = null;
    };
    return gate;
  }

  function addCues(ch) {
    ['jump', 'slide', 'double'].forEach(function (k) { ch.cues[k] = arrowCue(k); ch.group.add(ch.cues[k]); });
  }

  /* A light that belongs to the scenery (js/main.js lends the four real lights to the nearest). */
  function lamp(ch, x, y, z, color, intensity, distance) { ch.lamps.push({ x: x, y: y, z: z, color: color, intensity: intensity, distance: distance || 12, flame: null }); }

  /* A seated stone guardian with a head carved in the round (js/carve.js), a gold disc on its chest and
     a stepped headdress. m.head: the head's colours; the guardians of one chamber share its shape. */
  function guardian(K, m, x, z, s) {
    function b(w, h, d, mat, bx, by, bz) { K.box(w * s, h * s, d * s, mat, x + bx * s, by * s, z + bz * s, { cast: true }); }
    b(1.8, 0.42, 1.15, m.trim, 0, 0.21, 0.02);
    b(1.42, 0.72, 0.98, m.stone, 0, 0.78, 0.02);
    [-1, 1].forEach(function (k) { b(0.42, 0.34, 0.3, m.trim, k * 0.4, 0.62, 0.56); b(0.32, 0.98, 0.8, m.stone, k * 0.66, 1.52, 0.06); b(0.36, 0.22, 0.86, m.trim, k * 0.66, 1.98, 0.06); });
    b(1.06, 0.98, 0.72, m.stone, 0, 1.58, 0);
    K.cyl(0.27 * s, 0.27 * s, 0.08 * s, 20, m.gold, x, 1.62 * s, z + 0.4 * s, { rx: Math.PI / 2, cast: true });
    b(1.0, 1.1, 0.62, m.stone, 0, 2.6, -0.2);
    var H = m.head, first = H.mesh || (H.mesh = RM.carve.head(Object.assign({ kind: 'bust', cell: 0.045 }, H)));
    K.mesh(first.geometry, first.material, x, 2.68 * s, z - 0.02 * s, { s: [0.72 * s, 0.72 * s, 0.72 * s], cast: true });
    b(1.66, 0.24, 1.0, m.trim, 0, 3.32, 0.06); b(1.24, 0.22, 0.86, m.stone, 0, 3.55, 0.02); b(0.8, 0.24, 0.72, m.gold, 0, 3.78, 0);
  }

  /* Crystal: flat facets that catch the light, a glow that rises from a dark foot to a pale tip. */
  function crystalMaterial(deep, mid, light) {
    return new THREE.ShaderMaterial({ fog: true, uniforms: Object.assign(THREE.UniformsUtils.clone(THREE.UniformsLib.fog), { uT: RM.fx.time, uDeep: { value: new THREE.Color(deep) }, uMid: { value: new THREE.Color(mid) }, uLight: { value: new THREE.Color(light) } }),
      vertexShader: ['varying vec3 vP; varying vec3 vW; varying vec2 vUv;', '#include <fog_pars_vertex>', 'void main() {', '\tvUv = uv; vec4 wp = modelMatrix * vec4( position, 1.0 ); vW = wp.xyz;', '\tvec4 mvPosition = viewMatrix * wp; vP = mvPosition.xyz; gl_Position = projectionMatrix * mvPosition;', '\t#include <fog_vertex>', '}'].join('\n'),
      fragmentShader: ['uniform float uT; uniform vec3 uDeep; uniform vec3 uMid; uniform vec3 uLight; varying vec3 vP; varying vec3 vW; varying vec2 vUv;', '#include <fog_pars_fragment>', 'void main() {',
        '\tvec3 n = normalize( cross( dFdx( vP ), dFdy( vP ) ) ); vec3 v = normalize( - vP );',
        '\tfloat key = 0.5 + 0.5 * dot( n, normalize( vec3( - 0.55, 0.7, 0.45 ) ) );',
        '\tvec3 col = mix( uDeep, uMid, smoothstep( 0.05, 0.95, vUv.y * 0.75 + ( key - 0.45 ) * 0.9 ) );',
        '\tcol = mix( col, uLight, smoothstep( 0.72, 1.0, key ) * ( 0.25 + 0.55 * vUv.y ) );',
        '\tcol += uMid * pow( 1.0 - abs( dot( n, v ) ), 2.5 ) * 0.5;',
        '\tcol += uLight * 0.10 * pow( 0.5 + 0.5 * sin( vW.y * 5.0 + vW.x * 7.0 + vUv.x * 30.0 ), 8.0 );',
        '\tcol *= ( 0.8 + 0.35 * vUv.x ) * mix( 0.5, 1.0, smoothstep( 0.0, 0.3, vUv.y ) ) * ( 0.94 + 0.1 * sin( uT * 1.4 + vUv.x * 20.0 ) );',
        '\tgl_FragColor = vec4( col, 1.0 );', '\t#include <tonemapping_fragment>', '\t#include <encodings_fragment>', '\t#include <fog_fragment>', '}'].join('\n') });
  }
  W.crystalMaterial = crystalMaterial;

  /* A clay urn with a rim and a band. */
  var urnG = null;
  function urn(K, m, trim, x, z, s) {
    urnG = urnG || new THREE.LatheGeometry([[0, 0], [0.2, 0], [0.24, 0.04], [0.36, 0.24], [0.4, 0.44], [0.34, 0.64], [0.2, 0.78], [0.18, 0.86], [0.25, 0.93], [0.21, 0.93], [0.14, 0.86]].map(function (p) { return new THREE.Vector2(p[0], p[1]); }), 18);
    K.mesh(urnG, m, x, 0, z, { s: [s, s, s], cast: true });
    K.mesh(new THREE.TorusGeometry(0.235, 0.03, 6, 20), trim, x, 0.92 * s, z, { rx: Math.PI / 2, s: [s, s, s] });
    K.mesh(new THREE.TorusGeometry(0.4, 0.022, 6, 22), trim, x, 0.44 * s, z, { rx: Math.PI / 2, s: [s, s, s] });
  }

  /* A run of back wall between two places, with a course at its foot and a frieze near the top. */
  function wallRun(K, a, b, o) {
    if (b - a < 0.2) return;
    var x = (a + b) / 2, w = b - a;
    K.box(w, o.h, 0.8, o.wall, x, o.h / 2, o.z, { uv: o.uv || 2.2 });
    if (o.dado) K.box(w, 0.95, 0.3, o.dado, x, 0.475, o.z + 0.5, { uv: 1.6 });
    (o.friezes || []).forEach(function (f) {
      var t = f.map.clone(); t.needsUpdate = true; t.repeat.set(w / (f.unit || 4), 1);
      K.plane(w, f.h, std({ map: t, roughness: f.rough || 0.85 }), x, f.y, o.z + 0.42).castShadow = false;
    });
  }

  /* What is seen down a pit: a dark back wall and the glow of something hot far below. */
  function firePit(K, ch, m, a, b, back, color) {
    var x = (a + b) / 2, w = b - a;
    K.box(w + 0.8, 7.2, 0.5, m, x, -3.62, back, { uv: 2.2 });
    var bed = new THREE.MeshBasicMaterial({ map: T.glow(true), color: color, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false });
    K.plane(w * 1.9, 6.4, bed, x, -4.9, -0.8, { rx: -Math.PI / 2 }).userData.live = true;
    var g = RM.fx.glowSprite(color, 1, 0.42); g.scale.set(w * 1.5, 4.2, 1); g.position.set(x, -3.5, -0.6); K.g.add(g);
    ch.animated.push(function (dt, t) { g.material.opacity = 0.36 + 0.1 * Math.sin(t * 2.3 + x) + 0.05 * Math.sin(t * 7.1 + x); });
    ch.motes.push(new RM.fx.Motes({ count: Math.round(w * 8), color: '#ffb45a', min: { x: a + 0.15, y: -4.4, z: -2.4 }, max: { x: b - 0.15, y: 0.4, z: 1.2 }, size: [0.05, 0.12], wander: 0.12, drift: { x: 0, y: 0.75 }, alpha: 0.85, twinkle: true }));
  }

  // (js/treasury.js builds the last room and the way out with these)
  Object.assign(W, { guardian: guardian, urn: urn, shaft: shaft, arrowCue: arrowCue, entryWall: entryWall, jungleMats: jungleMats });

  /* ================= Chamber 1: Temple Entrance (jungle) ================= */
  /* The scenery comes from the nature kit (js/nature.js): a height-field jungle floor with two
     river beds carved in, shader rivers and falls, palms, jungle trees, bushes with flowers, ferns,
     banana plants and swaying grass, two ruined aqueducts, the stepped pyramid, and painted far tree
     lines, hills and clouds. The temple wall is grey-green stone so that the golden gate in it is
     the first thing one sees; nothing grows or stands in front of the gate. */
  function jungleMats(riverY) {
    var NK = RM.nature, TX = NK.tex;
    return {
      bark: NK.solid({ map: TX.bark({}), roughness: 1 }),
      palmBark: NK.solid({ map: TX.palmBark({}), roughness: 0.95 }),
      palmBoot: NK.solid({ color: '#59552c', roughness: 1 }),
      coconut: NK.solid({ color: '#5a3f1d', roughness: 0.6 }),
      frondA: NK.foliage(TX.palmFrond({ seed: 3 }), { wind: 0.14 }),
      frondB: NK.foliage(TX.palmFrond({ seed: 4, hue: 88, light: 30 }), { wind: 0.14 }),
      frondDry: NK.foliage(TX.palmFrond({ seed: 5, hue: 40, sat: 42, light: 36 }), { wind: 0.1 }),
      crown: NK.foliage(TX.leafCluster({ seed: 6 }), { wind: 0.07 }),
      crownCore: NK.rockMaterial({ map: TX.leafMass({}), mossAmt: 0, scale: 0.35, roughness: 1 }),
      bush: NK.foliage(TX.leafCluster({ seed: 7, hue: 106, light: 26, n: 30, len: [0.17, 0.12], wid: 0.5, spread: 0.2 }), { wind: 0.06 }),
      bushCore: NK.rockMaterial({ map: TX.leafMass({ hue: 106, light: 22, seed: 13 }), mossAmt: 0, scale: 0.45, roughness: 1 }),
      fern: NK.foliage(TX.fern({ seed: 8 }), { wind: 0.09 }),
      banana: NK.foliage(TX.broadLeaf({ seed: 9 }), { wind: 0.1, alphaTest: 0.5 }),
      stem: NK.solid({ color: '#5d7a32', roughness: 0.85 }, 0.05),
      vineStem: NK.solid({ color: '#3f5a24', roughness: 0.9 }, 0.12),
      rope: NK.solid({ color: '#6b7a34', roughness: 0.95 }),
      vineLeaf: NK.foliage(TX.smallLeaf({}), { wind: 0.12 }),
      flower: NK.solid({ side: THREE.DoubleSide, roughness: 0.55 }, 0.06),
      rock: NK.rockMaterial({ map: TX.rock({ seed: 14 }), color: '#e6dfca', moss: '#56782d', mossLevel: 0.45, scale: 0.5, wetLine: riverY + 0.35 }),
      cliff: NK.rockMaterial({ map: TX.rock({ seed: 16, a: '#4f4c42', b: '#c9c2aa' }), color: '#ddd7c2', moss: '#4f7428', mossLevel: 0.42, scale: 0.4, strata: 0.22, wetLine: riverY + 0.6 }),
      ground: NK.solid({ map: TX.ground({}), roughness: 1 })
    };
  }

  function buildJungle(L, idx) {
    var ch = baseChamber(L, idx), K = ch.K, gx = L.gateX, NK = RM.nature, O = RM.obstacles, V = THREE.Vector3;
    ch.env = { sky: { top: '#5fa8de', mid: '#f3e3bd', bottom: '#d9c79a', sun: [-0.45, 0.42, 0.78], sunColor: '#fff2c4' },
      fog: { color: '#cfe2d2', density: 0.0105 }, hemi: { sky: '#cfe8ff', ground: '#8a7b4c', intensity: 0.8 },
      sun: { color: '#fff0cf', intensity: 2.2, dir: [-0.55, 0.85, 0.55] }, exposure: 1.05 };
    var sand = T.stone({ w: 512, h: 512, rows: 4, cols: 2, base: '#cf9c63', seed: 11, moss: 0.2, mossColor: '#6d8a3c' });
    var sandTop = T.stone({ w: 512, h: 512, rows: 3, cols: 3, base: '#d9b07a', seed: 12, moss: 0.1, stagger: false, mossColor: '#7d9a45' });
    var bigBlocks = T.stone({ w: 512, h: 512, rows: 5, cols: 3, base: '#a4ad96', seed: 13, moss: 0.24, mossColor: '#6f8a4e', mortar: '#656f58', vary: 0.12, cracks: 7, grain: 0.24 });
    var mSide = std({ map: sand.map, bumpMap: sand.bump, bumpScale: 0.05 });
    var mTop = std({ map: sandTop.map, bumpMap: sandTop.bump, bumpScale: 0.035 });
    var mBand = std({ map: T.meander({ bg: '#c48b55', line: '#6b3c1b', hi: '#f1c993' }) });
    var mTrim = std({ color: '#b98252' });
    var mWall = std({ map: bigBlocks.map, bumpMap: bigBlocks.bump, bumpScale: 0.055 });
    var trimT = T.stone({ w: 256, h: 256, rows: 1, cols: 1, base: '#b9c1a6', seed: 26, moss: 0.16, mossColor: '#7c9558', mortarW: 2, mortar: '#7d866c', cracks: 5 }), mWallTrim = std({ map: trimT.map, bumpMap: trimT.bump, bumpScale: 0.04, roughness: 0.95 });
    var mats = { side: mSide, top: mTop, band: mBand, trim: mTrim };

    var RIVER_Y = -2.5, BED_Y = -2.95, FRONT_Y = -2.3, RX = 13.1, POOL_Z = -21.6, RX2 = 42.8, POOL2_Z = -20.2;
    ch.waterY = RIVER_Y;
    var M = jungleMats(RIVER_Y), B = new NK.Batch({ noCast: NK.lite }), FL = new NK.Flowers(), rnd = U.mulberry32(2024), rnd2 = U.mulberry32(4711);
    var FLOWERS = ['#e8443a', '#f6c445', '#f28cb1', '#fff1dc', '#ff8a3d', '#d94f8a'];
    function cols2(r) { r = r || rnd; return [FLOWERS[Math.floor(r() * 6)], FLOWERS[Math.floor(r() * 6)]]; }
    function bbox(mat, w, h, d, x, y, z, o) {   // a box merged into the batch
      o = o || {};
      var g = new THREE.BoxGeometry(w, h, d);
      if (o.uv) uvBox(g, w, h, d, o.uv);
      if (o.rz) g.rotateZ(o.rz);
      if (o.ry) g.rotateY(o.ry);
      g.translate(x, y, z);
      B.add(mat, g, { cast: !!o.cast });
    }
    ch.animated.push(function (dt, t) { NK.time.value = t; });
    ch.flora = { M: M, mats: mats };          // (the title's ledge is built with these, js/title.js; the lesson's board borrows the leaves, js/learn/board.js)

    // ---------- the lane and its obstacles: terracotta red and gold against sand and green ----------
    var terra = T.stone({ w: 256, h: 256, rows: 2, cols: 2, base: '#c4694a', seed: 28, mortarW: 3, mortar: '#6b2f1c', cracks: 3 });
    var S = {
      x0: -16, x1: gx + 12, back: -2.55, side: mSide, metal: ch.mats.metal,
      lane: function (a, b) { platform(K, a, b, 0, mats); },
      block: std({ map: terra.map, bumpMap: terra.bump, bumpScale: 0.04 }),
      trim: std({ color: '#f0c56a', metalness: 0.25, roughness: 0.5 }),
      emblem: std({ map: T.sunEmblem({ base: '#c4694a', dark: '#6b2412', light: '#ffe0a0', bgStone: terra.canvas }) }),
      post: mWall,
      // the pillar of the old bridge that still stands in the second stream
      stone: function (a, b) {
        platform(K, a, b, 0, mats, { back: -1.9, front: 1.35, bottom: -3.4 });
        K.box(b - a + 0.5, 0.34, 3.7, mWall, (a + b) / 2, -2.2, -0.27, { uv: 1.6 });
      },
      // a carved stone hung from a branch by vines
      slab: function (a, b, y) {
        var w = b - a, x = (a + b) / 2, top = y + 1.45;
        O.carved(ch, S, w, 1.45, 2.3, x, y + 0.725, -0.2);
        function rope(p, q, sag, r) {
          var pts = [], rs = [];
          for (var i = 0; i <= 8; i++) { var t = i / 8; pts.push(new V().lerpVectors(p, q, t).add(new V(Math.sin(t * 7 + p.x * 9) * 0.02, -sag * Math.sin(Math.PI * t), Math.cos(t * 6 + p.z * 5) * 0.02))); rs.push(r); }
          B.add(M.rope, NK.tube(pts, rs, 6, { noise: 0.25, shade: function (t) { return 0.72 + 0.2 * Math.sin(t * 40); } }), { cast: true });
        }
        [[-0.6, -0.95, 31.35, 4.98, -1.45], [0.62, -0.95, 31.95, 5.08, -0.55], [-0.6, 0.6, 31.7, 5.05, -0.9], [0.62, 0.6, 32.6, 5.18, 0.12]].forEach(function (r) {
          rope(new V(x + r[0], top - 0.05, -0.2 + r[1]), new V(r[2], r[3], r[4]), 0.05, 0.05);
          rope(new V(x + r[0], top + 0.02, -0.2 + r[1]), new V(x + r[0], y + 0.1, -0.2 + (r[1] > 0 ? 1.2 : -1.2)), 0, 0.05);
        });
      }
    };
    O.build(ch, S);

    // ---------- the ground: one height field with the river beds carved in ----------
    function riverX(z) { return RX + Math.sin((z + 4) * 0.17) * 0.55 * U.smoothstep(-5, -12, z); }
    function river2X(z) { return RX2 + Math.sin((z + 3) * 0.15) * 0.8 * U.smoothstep(-5, -12, z) + Math.sin((z - 3) * 0.13) * 1.6 * U.smoothstep(4, 14, z); }
    function channel1(x, z) {
      var pool = U.smoothstep(4.3, 2.9, Math.hypot((x - RX) / 1.2, z - POOL_Z));
      if (z < POOL_Z) return pool;
      var hw = 1.75 + 0.8 * U.smoothstep(-15, -20, z);
      return Math.max(pool, U.smoothstep(hw + 1.35, hw, Math.abs(x - riverX(z))));
    }
    function channel2(x, z) {
      var pool = U.smoothstep(3.6, 2.3, Math.hypot((x - river2X(POOL2_Z)) / 1.15, z - POOL2_Z));
      if (z < POOL2_Z) return pool;
      return Math.max(pool, U.smoothstep(3.3, 1.95, Math.abs(x - river2X(z))));
    }
    function channel(x, z) { return Math.max(channel1(x, z), channel2(x, z)); }
    function backH(x, z) {
      var h = -0.72 + (NK.fbm3(x * 0.075, 0.5, z * 0.075, 4, 3) - 0.5) * 1.5 * U.smoothstep(-7, -24, z);
      h += U.smoothstep(-55, -98, z) * (6.5 + (NK.fbm3(x * 0.028, 1.5, z * 0.03, 3, 9) - 0.5) * 10);
      h += (FRONT_Y - h) * U.smoothstep(-3.6, -0.5, z);
      return h + (BED_Y - h) * channel(x, z);
    }
    function frontH(x, z) {
      var h = FRONT_Y + (NK.fbm3(x * 0.09, 2.5, z * 0.09, 3, 4) - 0.5) * 0.6 * U.smoothstep(2.5, 7, z) + U.smoothstep(16, 40, z) * 2.5;
      return h + (BED_Y - 0.05 - h) * channel(x, z);
    }
    function groundAt(x, z) { return z > -0.4 ? frontH(x, z) : backH(x, z); }
    // where plants may stand: not in the second stream, not where the passage behind the gate runs
    function free(x, z, r) { r = r || 0; return channel2(x, z) < 0.05 && !(Math.abs(x - gx) < 3.4 + r && z < 0 && z > -20) && !(Math.abs(x - RX2) < 3.4 && z > -4 && z < 2); }
    var cGrassD = new THREE.Color('#284d1e'), cGrassL = new THREE.Color('#62903a'), cLitter = new THREE.Color('#5d5a2c'), cMoss = new THREE.Color('#4b7a2a'), cDirt = new THREE.Color('#6e5334'),
      cMud = new THREE.Color('#3b3828'), cHill = new THREE.Color('#5b8048'), tc = new THREE.Color();
    function groundC(x, z) {
      var n = NK.fbm3(x * 0.11, 4.2, z * 0.11, 3, 21), n2 = NK.fbm3(x * 0.37, 7.1, z * 0.37, 2, 22);
      tc.copy(cGrassD).lerp(cGrassL, U.clamp(n * 1.4 - 0.2, 0, 1));
      tc.lerp(cMoss, U.clamp(n2 - 0.4, 0, 1) * 0.6);
      tc.lerp(cLitter, U.smoothstep(0.45, 0.7, NK.fbm3(x * 0.05, 9.3, z * 0.05, 3, 23)) * 0.45 * Math.max(U.smoothstep(-6, -16, z), U.smoothstep(2, 6, z) * 0.85));
      tc.lerp(cDirt, U.smoothstep(0.62, 0.76, n2) * 0.65);
      tc.lerp(cMud, U.smoothstep(0.04, 0.6, channel(x, z)));
      tc.lerp(cHill, U.smoothstep(-45, -85, z) * 0.6);
      var k = 0.85 + 0.3 * n2;
      return [tc.r * k, tc.g * k, tc.b * k];
    }
    [[-70, 30], [30, 130]].forEach(function (r) {
      K.g.add(NK.terrain({ x0: r[0], x1: r[1], z0: -30, z1: -0.2, nx: 122, nz: 40, height: backH, color: groundC, tile: 2.6, material: M.ground }));
      K.g.add(NK.terrain({ x0: r[0], x1: r[1], z0: -110, z1: -30, nx: 100, nz: 36, height: backH, color: groundC, tile: 2.6, material: M.ground }));
      K.g.add(NK.terrain({ x0: r[0], x1: r[1], z0: -0.6, z1: 40, nx: 100, nz: 40, height: frontH, color: groundC, tile: 2.6, material: M.ground }));
    });

    // ---------- the rivers, from their pools out past the lane ----------
    // Their width follows the real waterline (where the carved banks rise above the water).
    function waterHalf(cx, z) {
      var best = 0;
      for (var sd = -1; sd <= 1; sd += 2) {
        var d = 0.3;
        while (d < 9 && groundAt(cx + sd * d, z) < RIVER_Y + 0.02) d += 0.05;
        best = Math.max(best, d);
      }
      return best + 0.3;
    }
    function river(x, from, poolZ, foam, w) {
      var path = [], half = [];
      for (var rz = from; rz <= 38; rz += 0.7) { var rcx = x(Math.max(rz, poolZ)); path.push(new V(rcx, RIVER_Y, rz)); half.push(waterHalf(rcx, rz)); }
      var me = new THREE.Mesh(NK.riverGeo(path, function (t) { return half[Math.round(t * (path.length - 1))] * 2; }), NK.riverMaterial({ width: w, foamHead: foam }));
      me.renderOrder = 5;
      K.g.add(me);
    }
    river(function (z) { return z <= POOL_Z ? RX : riverX(z); }, -24.5, POOL_Z, 6.5, 4.6);
    river(river2X, -22.4, POOL2_Z, 4.5, 4.8);

    // ---------- the waterfall over a layered cliff ----------
    var fall = NK.waterfall({ x: RX, z: -23.25, top: 12.15, bottom: RIVER_Y, width: 2.6, spread: 0.4, out: 0.7 });
    K.g.add(fall);
    var landZ = fall.userData.base.z;
    ch.animated.push(NK.splash(K.g, new V(RX, RIVER_Y + 0.15, landZ + 0.2), { count: 9, spread: 1.7, size: [1.3, 2.6], opacity: 0.8 }));
    var mist = RM.fx.glowSprite('#ffffff', 7, 0.35); mist.position.set(RX, -0.9, landZ + 1.2); K.g.add(mist);
    ch.motes.push(new RM.fx.Motes({ count: 40, color: '#ffffff', min: { x: 10.8, y: -2.3, z: -23.5 }, max: { x: 15.4, y: 1.2, z: -19 }, size: [0.25, 0.65], drift: { x: 0, y: 0.6 }, wander: 0.6, alpha: 0.38 }));
    [
      [13.1, 4.8, -26.3, 2.9, 8.6, 2.2, 1, { strata: 7 }],
      [13.1, 11.25, -25.0, 2.5, 0.85, 1.75, 2, { amp: 0.07 }],
      [9.7, 5.2, -24.7, 2.6, 8.9, 2.6, 3, { strata: 6 }],
      [16.6, 5.7, -24.8, 2.8, 9.4, 2.7, 4, { strata: 6 }],
      [5.0, 3.2, -27.2, 4.6, 7.0, 3.6, 5, {}],
      [21.4, 3.6, -27.4, 4.9, 7.4, 3.6, 6, {}],
      [10.4, 12.2, -28.2, 4.2, 3.0, 3.7, 7, {}],
      [16.2, 12.7, -28.6, 4.4, 3.2, 3.7, 8, {}],
      [13.1, 13.1, -30.4, 4.6, 2.6, 3.6, 9, {}],
      [1.0, 0.3, -26.5, 3.2, 2.6, 2.6, 10, {}],
      [25.8, 0.6, -26.6, 3.4, 2.9, 2.7, 11, {}],
      [5.5, 9.0, -29.5, 3.6, 3.0, 3.2, 12, {}],
      [21.0, 9.6, -29.8, 3.8, 3.2, 3.2, 13, {}]
    ].forEach(function (c) {
      NK.rock(B, M.cliff, c[0], c[1], c[2], [c[3], c[4], c[5]], Object.assign({ seed: 40 + c[6], detail: NK.lite ? 7 : 9, box: 0.45, amp: 0.15, freq: 1.5, oct: 5, flat: null, ry: (c[6] % 3 - 1) * 0.15 }, c[7]));
    });
    // plants on the cliff top and ledges, vines down its face
    NK.palm(B, M, 8.6, 13.2, -28.8, 0.9, { lean: -0.1, seed: 31 });
    NK.palm(B, M, 18.8, 14.2, -29.2, 0.85, { lean: 0.12, seed: 32 });
    [[11.2, 14.6, -28.6, 1.1], [15.0, 15.2, -29.4, 1.2], [6.2, 11.6, -28.0, 1.0], [20.2, 12.4, -28.4, 1.1], [3.0, 6.6, -26.0, 0.9], [23.6, 7.4, -26.2, 0.9]].forEach(function (b, i) {
      NK.bush(B, M, b[0], b[1], b[2], b[3], { seed: 600 + i, cards: 14 });
    });
    [[9.0, 13.6, -26.4, 1.0], [17.4, 14.2, -26.8, 1.0], [4.2, 9.8, -25.4, 0.9], [22.2, 10.6, -25.6, 0.9]].forEach(function (f, i) { NK.fern(B, M, f[0], f[1], f[2], f[3], { seed: 620 + i }); });
    [[8.4, 12.4, -22.4, 4.5], [10.9, 13.0, -22.6, 3.2], [15.4, 13.4, -22.6, 3.8], [18.2, 13.2, -22.7, 5.0], [20.6, 11.6, -23.6, 3.5]].forEach(function (v, i) {
      NK.vine(B, M, new V(v[0], v[1], v[2]), v[3], { seed: 640 + i, out: 0.12, leaf: 1.4 });
    });

    // ---------- the second stream starts at a low cascade between mossy rocks ----------
    var c2 = river2X(POOL2_Z);
    var fall2 = NK.waterfall({ x: c2, z: -21.5, top: 2.55, bottom: RIVER_Y, width: 2.0, spread: 0.3, out: 0.55, ny: 24 });
    K.g.add(fall2);
    ch.animated.push(NK.splash(K.g, new V(c2, RIVER_Y + 0.12, fall2.userData.base.z + 0.15), { count: 5, spread: 1.2, size: [0.8, 1.6], opacity: 0.75 }));
    [[c2, -0.1, -23.4, 2.4, 2.9, 1.9, 21, { strata: 4 }], [c2, 2.2, -22.7, 1.9, 0.5, 1.3, 22, { amp: 0.07 }], [c2 - 2.8, 0.3, -22.2, 1.9, 3.1, 1.9, 23, { strata: 4 }], [c2 + 2.9, 0.6, -22.4, 2.1, 3.4, 2.0, 24, { strata: 4 }],
      [c2 - 5.4, -0.2, -23.6, 2.2, 1.9, 2.0, 25, {}], [c2 + 5.8, -0.1, -24.0, 2.5, 2.2, 2.1, 26, {}], [c2 + 0.8, 2.6, -25.6, 3.8, 1.5, 2.4, 27, {}]].forEach(function (c) {
      NK.rock(B, M.cliff, c[0], c[1], c[2], [c[3], c[4], c[5]], Object.assign({ seed: 40 + c[6], detail: 7, box: 0.45, amp: 0.16, freq: 1.5, oct: 5, flat: null, ry: (c[6] % 3 - 1) * 0.15 }, c[7]));
    });
    [[c2 - 2.9, 3.1, -22.6, 0.9], [c2 + 2.9, 3.7, -22.9, 1.0], [c2 + 0.4, 3.7, -25.8, 1.2]].forEach(function (b, i) { NK.bush(B, M, b[0], b[1], b[2], b[3], { seed: 830 + i, cards: 14, flowers: 5, fl: FL, colors: cols2(rnd2) }); });
    [[c2 - 1.7, 2.7, -22.0, 0.7], [c2 + 1.7, 2.8, -22.1, 0.7]].forEach(function (f, i) { NK.fern(B, M, f[0], f[1], f[2], f[3], { seed: 836 + i }); });

    // rocks in and along the rivers
    [[10.0, -2.0, -21.2, 1.5, 1.1, 1.3], [16.3, -2.0, -21.6, 1.7, 1.2, 1.4], [11.0, -2.6, -18.8, 0.8, 0.55, 0.7], [15.3, -2.55, -18.4, 0.9, 0.6, 0.75],
      [8.8, -1.5, -23.2, 1.4, 1.7, 1.3], [17.5, -1.4, -23.4, 1.5, 1.8, 1.3], [12.3, -2.62, 0.6, 0.5, 0.35, 0.45], [13.9, -2.66, -1.5, 0.6, 0.4, 0.5],
      [12.5, -2.6, -6, 0.7, 0.45, 0.6], [13.7, -2.66, 3.5, 0.55, 0.4, 0.5],
      [40.9, -2.55, 0.9, 0.55, 0.4, 0.5], [44.8, -2.6, -0.9, 0.6, 0.42, 0.5], [41.9, -2.62, 3.4, 0.6, 0.42, 0.55], [44.4, -2.6, -6.4, 0.75, 0.5, 0.6], [41.6, -2.6, -9.0, 0.6, 0.42, 0.5]].forEach(function (r, i) {
      NK.rock(B, M.rock, r[0], r[1], r[2], [r[3], r[4], r[5]], { seed: 70 + i, detail: 6, amp: 0.2, box: 0.7 });
    });
    function bankRocks(x, r, w) {
      for (var bz = -17; bz < -3.8; bz += 1.6) {
        for (var sd = -1; sd <= 1; sd += 2) {
          if (r() < 0.55) continue;
          var bxr = x(bz) + sd * (w + r() * 0.9), s0 = 0.25 + r() * r() * 0.9, bzr = bz + (r() - 0.5) * 1.2;
          NK.rock(B, M.rock, bxr, backH(bxr, bzr) + s0 * 0.1, bzr, [s0 * (1.1 + r() * 0.6), s0 * (0.6 + r() * 0.4), s0 * (0.9 + r() * 0.5)], { seed: 90 + Math.floor(bz * 3) + sd, detail: 5, amp: 0.24, box: 0.6, ry: r() * 6.28 });
        }
      }
    }
    bankRocks(riverX, rnd, 1.9);
    bankRocks(river2X, rnd2, 2.3);

    // ---------- stepped pyramid far behind, overgrown ----------
    // the shade under the edge of each step is painted on, so the flight still reads from far away
    function stepTex() {
      var A = T.canvas(128, 64), c = A.ctx, r = U.mulberry32(6), g = c.createLinearGradient(0, 0, 0, 64);
      g.addColorStop(0, '#d9b27c'); g.addColorStop(0.3, '#b98d59'); g.addColorStop(0.62, '#7b5730'); g.addColorStop(1, '#4d3419'); c.fillStyle = g; c.fillRect(0, 0, 128, 64);
      for (var i = 0; i < 5; i++) { c.fillStyle = 'rgba(50,32,14,0.5)'; c.fillRect(r() * 128, 0, 1.5, 64); }
      return T.toTex(A.c, {});
    }
    var PX = 37, pyr = new THREE.Group(); pyr.position.set(PX, -1.8, -50); K.g.add(pyr);
    var mPyr = std({ map: T.stone({ w: 512, h: 512, rows: 4, cols: 3, base: '#cf9a62', seed: 18, moss: 0.3, mossColor: '#5d7a35', mortar: '#7d5a35' }).map });
    var pale = T.stone({ w: 512, h: 512, rows: 4, cols: 3, base: '#e9d2a6', seed: 14, moss: 0.12, mossColor: '#8aa055', mortar: '#a98a5c', cracks: 5 }), mPale = std({ map: pale.map, bumpMap: pale.bump, bumpScale: 0.05 });
    for (var t = 0; t < 7; t++) {
      var w = 30 - t * 3.6, hh = 2.5;
      var tier = new THREE.Mesh(uvBox(new THREE.BoxGeometry(w, hh, w * 0.7), w, hh, w * 0.7, 5), mPyr);
      tier.position.set(0, hh / 2 + t * hh, 0); pyr.add(tier);
      // a course of pale stone along the edge of every step
      var edge = new THREE.Mesh(uvBox(new THREE.BoxGeometry(w + 0.5, 0.42, w * 0.7 + 0.5), w + 0.5, 0.42, w * 0.7 + 0.5, 5), mPale);
      edge.position.set(0, (t + 1) * hh - 0.2, 0); pyr.add(edge);
      if (t < 6) for (var pb = 0; pb < 2; pb++) NK.bush(B, M, PX + (pb ? 1 : -1) * w * (0.22 + rnd2() * 0.14), -1.8 + (t + 1) * hh, -50 + w * 0.35 - 0.55, 1.4 + rnd2() * 0.5, { seed: 660 + t * 2 + pb, cards: 10 });
    }
    // a flight of steps up its face, between two sloping side walls
    var mStep = std({ map: stepTex(), roughness: 0.95 }), mSideW = std({ map: mPyr.map, color: '#dcc3a0' }), NS = 35, rise = 17.5 / NS, run = 1.26 * 7 / NS, zFoot = 11.5;
    var steps = [];
    for (var st = 0; st < NS; st++) { var sg = new THREE.BoxGeometry(3.7, rise, 1.9); sg.translate(0, rise * (st + 0.5), zFoot - st * run); steps.push(sg); }
    var flight = new THREE.Mesh(NK.merge(steps), mStep); flight.receiveShadow = true; pyr.add(flight);
    [-1, 1].forEach(function (sd) {
      var bs = new THREE.Shape(); bs.moveTo(zFoot + 1.3, 0); bs.lineTo(zFoot + 1.3, 0.9); bs.lineTo(zFoot + 0.6 - NS * run, 18.5); bs.lineTo(zFoot - 1.4 - NS * run, 18.5); bs.lineTo(zFoot - 1.2, 0); bs.closePath();
      var bg = new THREE.ExtrudeGeometry(bs, { depth: 0.55, bevelEnabled: false }), bu = bg.attributes.uv;
      for (var bi = 0; bi < bu.count; bi++) bu.setXY(bi, bu.getX(bi) / 4, bu.getY(bi) / 4);
      bg.rotateY(-Math.PI / 2);
      var bm = new THREE.Mesh(bg, mSideW); bm.position.set(sd * 2.1 + 0.275, 0, 0); bm.castShadow = false; pyr.add(bm);
    });
    // The shrine on top: a house of pale stone with a red band, its door glows from inside, a golden guardian
    // looks out over it and a fire burns on each side. The start screen looks up at it (js/title.js).
    var TOP = 17.5, PK = new Kit(pyr), mRed = std({ map: T.meander({ bg: '#b5452c', line: '#6d1f10', hi: '#f7cf83', seed: 5 }) }), mGold = std({ color: '#dc9f3c', metalness: 0.2, roughness: 0.55 });
    PK.box(7.7, 0.5, 4.8, mPale, 0, TOP + 0.25, -0.5, { uv: 5 });
    PK.box(6.9, 4.2, 4.2, mPale, 0, TOP + 2.6, -0.5, { uv: 5 });
    PK.plane(6.9, 0.98, mRed, 0, TOP + 4.18, 1.62, { uvw: [3, 1] });
    PK.box(7.8, 0.5, 5.1, mPale, 0, TOP + 4.95, -0.5, { uv: 5 });
    PK.box(6.4, 0.7, 4.0, mPyr, 0, TOP + 5.55, -0.6, { uv: 5 });
    PK.box(7.0, 3.3, 0.8, mPyr, 0, TOP + 7.5, -1.6, { uv: 5 }); PK.box(5.0, 5.4, 0.8, mPyr, 0, TOP + 8.6, -1.65, { uv: 5 });
    PK.box(7.4, 0.4, 1.1, mPale, 0, TOP + 9.3, -1.6, { uv: 5 }); PK.box(5.4, 0.4, 1.1, mPale, 0, TOP + 11.4, -1.65, { uv: 5 });
    var guard = RM.carve.head({ kind: 'guardian', stone: '#e7b256', trim: '#fbe0a0', band: '#b5452c', gem: '#49d3f2', metalness: 0.12, roughness: 0.62 });
    guard.position.set(0, TOP + 5.9 + 0.94 * 2.3, -1.3); guard.scale.setScalar(2.3); pyr.add(guard);
    // the door: a frame of gold and red, and the light behind it
    [-1, 1].forEach(function (sd) {
      PK.box(0.56, 3.0, 0.5, mGold, sd * 1.42, TOP + 1.98, 1.72); PK.box(0.8, 0.4, 0.7, mGold, sd * 1.42, TOP + 0.68, 1.74);
      PK.box(0.5, 2.9, 0.12, mRed, sd * 2.7, TOP + 2.0, 1.64);
      var bowl = PK.cyl(0.62, 0.34, 0.6, 14, mGold, sd * 3.1, TOP + 1.15, 2.4), ft = PK.box(0.66, 0.9, 0.66, mPale, sd * 3.1, TOP + 0.45, 2.4);
      bowl.castShadow = ft.castShadow = false;
      var fire = RM.fx.flame(1.5, 2.3), fg = RM.fx.glowSprite('#ff9a3c', 5.2, 0.5);
      fire.position.set(sd * 3.1, TOP + 1.3, 2.45); fg.position.set(sd * 3.1, TOP + 2.2, 2.6); pyr.add(fire); pyr.add(fg);
      ch.flames.push({ s: fire, g: fg, w: 1.5, h: 2.3, ph: sd * 3 + 4, flicker: 1 });
    });
    PK.box(3.9, 0.55, 0.62, mGold, 0, TOP + 3.72, 1.76);
    var dg = T.canvas(32, 64), dc = dg.ctx, dl = dc.createLinearGradient(0, 0, 0, 64);
    dl.addColorStop(0, '#ff9a26'); dl.addColorStop(0.45, '#ffc648'); dl.addColorStop(1, '#fff3bd'); dc.fillStyle = dl; dc.fillRect(0, 0, 32, 64);
    PK.plane(2.4, 3.05, new THREE.MeshBasicMaterial({ map: T.toTex(dg.c, { wrap: false }), toneMapped: false, fog: false }), 0, TOP + 2.0, 1.63);
    var shine = RM.fx.glowSprite('#ffb84a', 8.5, 0.3); shine.position.set(0, TOP + 2.2, 2.6); pyr.add(shine);
    // (and what falls out of it onto the top steps)
    var spill = shaft(PK, 0, TOP - 2.9, 5.55, 3.6, 8.2, 0, '#ffc45a', 0.5); spill.rotation.x = -Math.PI / 2 + Math.atan2(rise, run); spill.rotation.order = 'YXZ';
    ch.animated.push(function (dt, t) { shine.material.opacity = 0.28 + 0.05 * Math.sin(t * 1.7) + 0.02 * Math.sin(t * 5.3); });
    W.mergeStatic(pyr);
    NK.palm(B, M, PX - 8.4, -1.8 + 10, -44.6, 0.95, { lean: -0.2, seed: 33 });

    // ---------- ruined aqueducts in the middle distance ----------
    var AQZ = -12, AQD = 0.95, AB = -1.1, ATOP = 6.1, SPR = 3.9, AR = 1.35;
    var aqStone = T.stone({ w: 512, h: 512, rows: 5, cols: 3, base: '#c39a6c', seed: 19, moss: 0.32, mossColor: '#5d7a35' });
    function rep(tx, k) { var c = tx.clone(); c.needsUpdate = true; c.repeat.set(k, k); return c; }
    var mAq = std({ map: rep(aqStone.map, 1 / 2.4), bumpMap: rep(aqStone.bump, 1 / 2.4), bumpScale: 0.05 });
    var mVous = std({ map: rep(T.stone({ w: 256, h: 256, rows: 2, cols: 2, base: '#b58457', seed: 25, moss: 0.25, mossColor: '#5d7a35' }).map, 1 / 1.2) });
    function aqWall(x0, arches, broken, top) {
      var s = new THREE.Shape(); s.moveTo(x0, AB);
      arches.forEach(function (cx) { s.lineTo(cx - AR, AB); s.lineTo(cx - AR, SPR); s.absarc(cx, SPR, AR, Math.PI, 0, true); s.lineTo(cx + AR, AB); });
      if (broken) { s.lineTo(broken.cx - AR, AB); s.lineTo(broken.cx - AR, SPR); s.absarc(broken.cx, SPR, AR, Math.PI, broken.end, true); }
      top.forEach(function (p) { s.lineTo(p[0], p[1]); });
      s.closePath();
      var g = new THREE.ExtrudeGeometry(s, { depth: AQD, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 1, curveSegments: 20 });
      g.translate(0, 0, AQZ - AQD / 2);
      B.add(mAq, g, { cast: true });
      // wedge stones (voussoirs) around each arch, standing slightly proud of the wall
      arches.concat(broken ? [broken.cx] : []).forEach(function (cx) {
        var end = broken && cx === broken.cx ? broken.end : 0;
        for (var vI = 0; vI < 9; vI++) {
          var a0 = Math.PI - vI * Math.PI / 9, a1 = a0 - Math.PI / 9 + 0.025;
          if (a1 < end - 0.01) break;
          var key = vI === 4, r0 = AR - (key ? 0.04 : 0), r1 = AR + (key ? 0.56 : 0.42);
          var vs = new THREE.Shape();
          vs.moveTo(cx + Math.cos(a0) * r0, SPR + Math.sin(a0) * r0); vs.lineTo(cx + Math.cos(a0) * r1, SPR + Math.sin(a0) * r1);
          vs.lineTo(cx + Math.cos(a1) * r1, SPR + Math.sin(a1) * r1); vs.lineTo(cx + Math.cos(a1) * r0, SPR + Math.sin(a1) * r0); vs.closePath();
          var vg = new THREE.ExtrudeGeometry(vs, { depth: AQD + 0.12, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.025, bevelSegments: 1 });
          vg.translate(0, 0, AQZ - (AQD + 0.12) / 2);
          B.add(mVous, vg, { cast: true });
        }
      });
    }
    aqWall(-12.45, [-10.2], null, [[-7.95, AB], [-7.95, 5.3], [-8.25, 5.62], [-8.7, 5.5], [-9.05, ATOP], [-12.45, ATOP]]);
    aqWall(-5.25, [], null, [[-4.35, AB], [-4.35, 2.2], [-4.55, 2.55], [-4.8, 2.3], [-5.05, 2.75], [-5.25, 2.6]]);
    aqWall(-1.65, [0.6, 4.2], { cx: 7.8, end: Math.PI * 0.6 }, [[7.6, 5.45], [7.42, 5.75], [7.72, ATOP], [-1.65, ATOP]]);
    // the same water bridge goes on beyond the first river, more broken
    var Q = 22.4;
    aqWall(Q - 1.65, [Q + 0.6, Q + 4.2], { cx: Q + 7.8, end: Math.PI * 0.55 }, [[Q + 7.75, 5.4], [Q + 7.5, 5.8], [Q + 7.8, ATOP], [Q - 1.65, ATOP]]);
    aqWall(Q + 12.6, [], null, [[Q + 13.5, AB], [Q + 13.5, 3.1], [Q + 13.2, 3.4], [Q + 12.9, 3.05], [Q + 12.6, 3.5]]);
    [[3.6, -10.85], [9.2, 2.95], [9.2, Q + 2.95]].forEach(function (c) { bbox(mVous, c[0], 0.2, AQD + 0.18, c[1], ATOP + 0.1, AQZ, { uv: 1.2 }); });
    [-12, -8.4, -4.8, -1.2, 2.4, 6.0, Q - 1.2, Q + 2.4, Q + 6.0, Q + 13.05].forEach(function (px) { bbox(mAq, 1.25, 0.55, AQD + 0.32, px, AB + 0.27, AQZ, { uv: 1.2, cast: true }); });
    [[8.6, -0.5, -11.2, 0.7, 0.4, 0.5, 0.3, 0.2], [9.5, -0.55, -12.6, 0.6, 0.35, 0.45, -0.5, 0.1], [7.9, -0.35, -12.9, 0.5, 0.5, 0.5, 0.9, -0.3],
      [-3.9, -0.5, -11.0, 0.6, 0.35, 0.45, 0.4, 0.15], [-3.2, -0.55, -12.8, 0.5, 0.3, 0.4, -0.2, 0],
      [Q + 9.0, -0.5, -11.1, 0.75, 0.42, 0.5, 0.4, 0.2], [Q + 10.0, -0.5, -12.4, 0.6, 0.4, 0.5, -0.3, 0.12], [Q + 14.6, -0.5, -11.4, 0.65, 0.4, 0.5, 0.7, 0.2]].forEach(function (r) {
      bbox(mAq, r[3], r[4], r[5], r[0], r[1], r[2], { ry: r[6], rz: r[7], cast: true, uv: 1.2 });
    });
    [[-11.0, ATOP + 0.2, 0.65], [0.0, ATOP + 0.2, 0.6], [3.6, ATOP + 0.2, 0.75], [6.6, ATOP + 0.2, 0.55], [Q - 0.6, ATOP + 0.2, 0.7], [Q + 2.6, ATOP + 0.2, 0.6], [Q + 6.2, ATOP + 0.2, 0.7]].forEach(function (b, i) { NK.bush(B, M, b[0], b[1], AQZ, b[2], { seed: 680 + i, cards: 10 }); });
    [[-9.6, ATOP + 0.2], [1.6, ATOP + 0.2], [5.2, ATOP + 0.2], [Q + 1.0, ATOP + 0.2], [Q + 4.6, ATOP + 0.2], [Q + 13.0, 3.3]].forEach(function (f, i) { NK.fern(B, M, f[0], f[1], AQZ, 0.7, { seed: 690 + i }); });
    [[-11.6, 2.4], [-8.9, 1.6], [-0.4, 2.0], [3.2, 2.6], [5.0, 1.4], [7.0, 1.8], [Q - 0.8, 2.4], [Q + 2.2, 1.7], [Q + 5.6, 2.8], [Q + 7.1, 1.5]].forEach(function (v, i) { NK.vine(B, M, new V(v[0], ATOP + 0.05, AQZ + AQD / 2 + 0.06), v[1], { seed: 700 + i, out: 0.05 }); });

    // ---------- a fallen calendar stone, half sunk in the ground ----------
    var cal = T.stone({ w: 512, h: 512, rows: 3, cols: 3, base: '#b9ab8c', seed: 29, moss: 0.3, mossColor: '#5d7a35', mortarW: 0, bevel: 0, cracks: 12 });
    var mCal = std({ map: T.sunEmblem({ w: 512, h: 512, base: '#b9ab8c', dark: '#4d4632', light: '#efe6cb', bgStone: cal.canvas }), roughness: 0.95 });
    var mCalSide = std({ map: rep(cal.map, 0.5) });
    [[37.4, 0.75, -7.4, 2.0, -0.42, 0.34, 0.16]].forEach(function (c) {
      var disc = new THREE.Group(); disc.position.set(c[0], c[1], c[2]); disc.rotation.set(-c[5], c[4], c[6]); K.g.add(disc);
      var rim = new THREE.Mesh(new THREE.CylinderGeometry(c[3], c[3], 0.5, 40, 1), mCalSide); rim.rotation.x = Math.PI / 2; rim.castShadow = rim.receiveShadow = true; disc.add(rim);
      var fc = new THREE.Mesh(new THREE.CircleGeometry(c[3] * 0.98, 40), mCal); fc.position.z = 0.256; fc.receiveShadow = true; disc.add(fc);
      [0.99, 0.62].forEach(function (k) { var ring = new THREE.Mesh(new THREE.TorusGeometry(c[3] * k - 0.06, 0.07, 6, 48), mCalSide); ring.position.z = 0.25; ring.castShadow = true; disc.add(ring); });
    });
    [[35.6, -7.0, 0.8], [39.3, -7.2, 0.9]].forEach(function (f, i) { NK.fern(B, M, f[0], backH(f[0], f[1]), f[1], f[2], { seed: 850 + i }); });
    NK.bush(B, M, 39.0, backH(39.0, -8.2), -8.2, 0.85, { seed: 853, flowers: 6, fl: FL, colors: cols2(rnd2) });

    // ---------- trees and palms ----------
    var treeSpots = [[-17, -8.6, 1.15], [-3, -15, 1.35], [-6.5, -17, 1.2], [6.0, -17, 1.4], [18.6, -9.6, 1.1], [21.5, -17, 1.4], [34.8, -10.4, 1.2], [33.4, -17, 1.4, 'no shade'], [-15, -13, 1.3],
      [-18, -20, 1.5], [-10, -24, 1.6], [-2, -28, 1.7], [24, -34, 1.6], [29.5, -23, 1.5], [49.8, -26, 1.7], [48.6, -17.5, 1.5], [50.6, -11, 1.3], [-24, -12, 1.4], [1, -35, 1.8],
      [27, -41, 1.8], [6, -36, 1.6], [13, -38, 1.7], [20, -37, 1.6], [-28, -26, 1.7], [56, -25, 1.7],
      [72, -9.5, 1.3], [77.5, -13, 1.5], [83, -8.5, 1.4], [87, -17, 1.6], [67, -24, 1.7], [79, -26, 1.7], [92, -10, 1.5], [96, -22, 1.7]];
    treeSpots.forEach(function (p, i) {
      var crowns = NK.tree(B, M, p[0], backH(p[0], p[1]), p[1], p[2], { seed: 100 + i, shade: !p[3] });      // (the one with no shade would darken the rocks at the waterfall)
      var r = i < 25 ? rnd : rnd2;
      if (p[1] > -18 && i % 2 === 0) crowns.slice(1, 3).forEach(function (c, k) { NK.vine(B, M, new V(c.c.x + (k - 0.5) * 0.6, c.c.y - c.r.y * 0.5, c.c.z + c.r.z * 0.6), 1.8 + r() * 2.2, { seed: 720 + i * 3 + k }); });
    });
    // the tree whose branch reaches over the lane and carries the hanging stone
    NK.tree(B, M, 29.4, backH(29.4, -5.3), -5.3, 1.25, { seed: 151 });
    B.add(M.bark, NK.tube([[29.5, 3.4, -5.2], [29.95, 4.3, -4.0], [30.7, 4.85, -2.5], [31.35, 5.0, -1.45], [31.95, 5.1, -0.55], [32.6, 5.2, 0.12], [33.4, 5.45, 0.75], [34.1, 5.85, 1.2]].map(function (p) { return new V(p[0], p[1], p[2]); }),
      [0.3, 0.26, 0.23, 0.2, 0.18, 0.15, 0.11, 0.06], 9, { uRepeat: 1, vScale: 1.6, noise: 0.12, seed: 9, shade: function () { return 0.8; } }), { cast: true });
    [[34.1, 5.6, 1.1, 0.8], [33.0, 5.25, 0.5, 0.5], [30.4, 4.75, -3.0, 0.6]].forEach(function (b, i) { NK.bush(B, M, b[0], b[1], b[2], b[3], { seed: 860 + i, cards: 14 }); });
    [[33.6, 5.4, 0.85, 1.1], [30.2, 4.5, -3.3, 1.7]].forEach(function (v, i) { NK.vine(B, M, new V(v[0], v[1], v[2]), v[3], { seed: 866 + i }); });
    // (palms right behind the wall stand far enough back that no frond pokes through it)
    [[-6, -4.6, 1.0, 0.1], [5.8, -4.4, 0.9, -0.12], [19.2, -5.0, 1.05, 0.14], [25.4, -4.8, 0.95, -0.1], [-13.5, -5.2, 1.1, 0.08], [-20, -6, 1.15, 0.12], [50.2, -6.8, 1.25, 0.06], [38.2, -4.7, 0.95, 0.12], [80, -6, 1.1, 0.1], [89, -5.4, 1.1, -0.1]].forEach(function (p, i) {
      NK.palm(B, M, p[0], backH(p[0], p[1]), p[1], p[2], { lean: p[3], seed: 40 + i });
    });
    // a band of cheaper trees further back, so the far floor reads as forest, not lawn
    for (var fr = 0; fr < (NK.lite ? 1 : 4); fr++) {
      for (var fc = 0; fc < 13; fc++) {
        var tx = -62 + fc * 14 + (rnd() - 0.5) * 8, tz = -27 - fr * 10 + (rnd() - 0.5) * 6;
        if (tx > -3 && tx < 29 && tz > -45) continue;              // the cliff hides these
        if (tx > PX - 20 && tx < PX + 17 && tz < -33) continue;    // the pyramid
        NK.tree(B, M, tx, backH(tx, tz), tz, 1.3 + rnd() * 0.6, { seed: 400 + fr * 20 + fc, far: true });
      }
    }

    // ---------- undergrowth: just behind the lane, then the middle ground ----------
    var WALL0 = gx - 13.2, WALL1 = gx + 13.2;            // the temple wall hides the ground between these
    for (var ux = -15.5; ux < 88;) {
      var ur = ux < 16.5 ? rnd : rnd2, uz = -3.9 - ur() * 1.6;
      if (channel(ux, uz) < 0.05 && free(ux, uz) && (ux < WALL0 || ux > WALL1)) {
        var kind = ur(), uy = backH(ux, uz);
        if (kind < 0.45) NK.bush(B, M, ux, uy, uz, 0.75 + ur() * 0.4, { flowers: ur() < 0.75 ? 5 + Math.floor(ur() * 5) : 0, fl: FL, colors: cols2(ur) });
        else if (kind < 0.8) NK.fern(B, M, ux, uy, uz, 0.8 + ur() * 0.45);
        else NK.banana(B, M, ux, uy, uz - 0.6, 0.75 + ur() * 0.3);
      }
      ux += 1.3 + ur() * 1.5;
    }
    function middle(n, x0, w, r, seed) {
      for (var mi = 0; mi < n; mi++) {
        var mx = x0 + r() * w, mz = -6 - r() * 13;
        if (channel(mx, mz) > 0.05 || !free(mx, mz, 1) || (Math.abs(mz - AQZ) < 1.3 && ((mx > -13 && mx < 9) || (mx > Q - 2.4 && mx < Q + 15)))) continue;
        if (Math.hypot(mx - 37.4, mz + 7.4) < 2.6) continue;       // the calendar stone
        var mk = r(), my = backH(mx, mz);
        if (mk < 0.33) NK.fern(B, M, mx, my, mz, 0.9 + r() * 0.6);
        else if (mk < 0.62) NK.bush(B, M, mx, my, mz, 0.8 + r() * 0.6, { flowers: r() < 0.4 ? 4 : 0, fl: FL, colors: cols2(r) });
        else if (mk < 0.84) NK.banana(B, M, mx, my, mz, 0.9 + r() * 0.45);
        else NK.rock(B, M.rock, mx, my + 0.1, mz, [0.6 + r() * 0.6, 0.4 + r() * 0.4, 0.5 + r() * 0.5], { seed: seed + mi, detail: 5 });
      }
    }
    middle(46, -22, 70, rnd, 300);
    middle(14, 24, 26, rnd2, 360);
    middle(12, 74, 22, rnd2, 380);
    for (var gi2 = 0; gi2 < 50; gi2++) {
      var gx2 = -45 + rnd2() * 150, gz2 = -20 - rnd2() * 18;
      if (channel(gx2, gz2) > 0.05 || (gx2 > 0 && gx2 < 27 && gz2 < -21) || Math.hypot(gx2 - c2, gz2 + 23) < 6) continue;
      if (rnd2() < 0.6) NK.bush(B, M, gx2, backH(gx2, gz2), gz2, 1.0 + rnd2() * 0.7, { cards: 12, flowers: rnd2() < 0.3 ? 4 : 0, fl: FL, colors: cols2(rnd2) });
      else NK.fern(B, M, gx2, backH(gx2, gz2), gz2, 1.1 + rnd2() * 0.5);
    }
    // The ground in front of the lane fills the lower third of a phone screen held upright; on a wide
    // screen the bottom edge of the picture runs just above it. So the plants here come in small
    // groups along the wall: farther out they would stand right in front of the camera and look huge,
    // and one that reached higher would be cut off by the edge, a loose clump of leaves (review of 24
    // December). under() keeps them below that edge.
    function under(z, y, s) { return Math.min(s, Math.max(0.3, -2.05 + (z - 2.1) * 0.6 - y)); }
    var fr = U.mulberry32(611);
    function front(kind, x, z, s, flowers) {
      if (channel(x, z) > 0.05) return;
      var y = frontH(x, z); s = under(z, y, s);
      if (kind === 'fern') NK.fern(B, M, x, y, z, s);
      else if (kind === 'bush') NK.bush(B, M, x, y, z, s, { flowers: flowers || 0, fl: FL, colors: cols2(fr) });
      else NK.rock(B, M.rock, x, y + 0.05, z, [s, s * 0.6, s * 0.8], { seed: 500 + Math.floor((x + 30) * 7), detail: 4, amp: 0.22 });
    }
    for (var gx3 = -22; gx3 < 84; gx3 += 2.7 + fr() * 1.6) {
      var gz3 = 4.1 + fr() * 1.5, side = fr() < 0.5 ? -1 : 1, big = 0.85 + fr() * 0.35;
      front('bush', gx3, gz3, big, fr() < 0.6 ? 4 + Math.floor(fr() * 4) : 0);
      front('bush', gx3 + side * (1.0 + fr() * 0.3), gz3 + 0.4 + fr() * 0.6, big * 0.62, 0);
      front('fern', gx3 - side * (0.95 + fr() * 0.35), gz3 + 0.2 + fr() * 0.7, 0.75 + fr() * 0.35);
      front(fr() < 0.5 ? 'fern' : 'bush', gx3 + 1.2 + fr() * 0.6, 2.4 + fr() * 0.9, 0.5 + fr() * 0.2, 2);
      if (fr() < 0.5) front('rock', gx3 + (fr() - 0.5) * 2.4, gz3 + 1.5 + fr() * 1.3, 0.35 + fr() * 0.35);
    }
    // small flowers in the grass at the back edge of the lane
    function laneSkip(x) { return ch.pits.some(function (p) { return x > p[0] - 0.5 && x < p[1] + 0.5; }) || x > WALL0 - 0.6 || x < -15.6; }
    for (var lf = 0; lf < 62; lf++) {
      var lx = -15.4 + rnd2() * 64;
      if (laneSkip(lx)) continue;
      FL.add(new V(lx, 0.16 + rnd2() * 0.16, -3.05 + (rnd2() - 0.5) * 0.5), new V(0, 1, 0.55).normalize(), 0.07 + rnd2() * 0.035, FLOWERS[lf % 6], rnd2);
    }

    // ---------- the temple wall around the gate ----------
    var gate = addGate(ch, L);
    var ohw = gate.outerHalfW, wallTop = 10.5, WL = 13 - ohw;
    [-1, 1].forEach(function (s) { K.box(WL, wallTop + 0.7, 1.4, mWall, gx + s * (ohw + WL / 2), wallTop / 2 - 0.35, -2.2, { uv: 2.4 }); });
    var lintelTop = gate.doorH + gate.lintelH - 0.05;
    K.box(ohw * 2 + 0.2, wallTop - lintelTop + 0.1, 1.4, mWall, gx, (wallTop + lintelTop) / 2 + 0.05, -2.2, { uv: 2.4 });
    var bandT = T.meander({ bg: '#8d987d', line: '#4a553f', hi: '#d3dbc0', seed: 9 }); bandT.repeat.set(11, 1);
    K.plane(26, 0.9, std({ map: bandT }), gx, wallTop - 1.4, -1.48);
    [-1, 1].forEach(function (s) {
      // a clean stone course along the foot of the wall and round the corners
      K.box(WL - 0.1, 0.42, 0.34, mWallTrim, gx + s * (ohw + WL / 2), 0.21, -1.42, { cast: true, uv: 1.1 });
      [ohw + 3.0, 12.4].forEach(function (d) {
        K.box(1.1, wallTop, 1.3, mWall, gx + s * d, wallTop / 2 - 0.3, -1.2, { uv: 2.2, cast: true });
        K.box(1.5, 0.4, 1.6, mWallTrim, gx + s * d, wallTop - 0.2, -1.2, { uv: 1.1 });
        K.box(1.4, 0.5, 1.55, mWallTrim, gx + s * d, 0.25, -1.2, { cast: true, uv: 1.1 });
      });
    });
    // stone guardians watch the gate from the wall
    var gm = { stone: std({ map: T.stone({ w: 256, h: 256, rows: 2, cols: 1, base: '#b9c0a6', seed: 27, moss: 0.2, mossColor: '#7c9558', cracks: 5 }).map }), trim: mWallTrim, gold: S.trim,
      head: { stone: '#bdc4aa', trim: '#dfe5cc', band: '#8b9a72' } };
    [-1, 1].forEach(function (s) { guardian(K, gm, gx + s * (ohw + 5.0 + 0.05), -1.55, 1.18); });
    // steps on top of the wall, with plants growing on them
    for (var sI = 0; sI < 3; sI++) K.box(26 - sI * 4, 0.8, 1.2, mWall, gx, wallTop + 0.4 + sI * 0.8, -2.4 - sI * 0.1, { uv: 2.4 });
    [[gx - 7.6, 1.1], [gx - 2.6, 0.9], [gx + 3.4, 1.0], [gx + 7.8, 1.2]].forEach(function (b, i) { NK.bush(B, M, b[0], wallTop + 2.4, -2.6, b[1], { seed: 740 + i, cards: 12 }); });
    [[gx - 11.4, 1.0], [gx + 11.2, 0.9]].forEach(function (f, i) { NK.fern(B, M, f[0], wallTop + 0.8, -2.0, f[1], { seed: 748 + i }); });
    // a few vines at the far ends of the wall only: none over the gate
    [[gx - 11.4, 4.6], [gx - 9.9, 2.8], [gx + 9.8, 3.4], [gx + 11.3, 5.0]].forEach(function (v, i) { NK.vine(B, M, new V(v[0], wallTop - 0.15, -1.42), v[1], { seed: 780 + i, out: 0.05 }); });

    // ---------- grass: blades that sway ----------
    var grassy = function (x, z) { return channel(x, z) > 0.12 || !free(x, z); };
    K.g.add(NK.grass(NK.grassMaterial(0.1), [
      { x0: -15.6, x1: WALL0 - 0.6, z0: -3.38, z1: -2.75, density: 60, y: 0, h: [0.18, 0.46], skip: function (x) { return laneSkip(x); }, clump: 0.9, cut: 0.34 },
      { x0: -24, x1: 86, z0: -17, z1: -3.45, density: 6.5, y: backH, h: [0.3, 0.75], skip: function (x, z) { return grassy(x, z) || (x > WALL0 && x < WALL1); }, clump: 0.25, cut: 0.42 },
      { x0: -34, x1: 94, z0: -32, z1: -17, density: 2.4, y: backH, h: [0.35, 0.8], skip: function (x, z) { return grassy(x, z) || (x > 0 && x < 27 && z < -21); }, clump: 0.2, cut: 0.45 },
      { x0: -24, x1: 86, z0: 1.9, z1: 6, density: 9, y: frontH, h: [0.3, 0.85], skip: function (x, z) { return channel(x, z) > 0.12; }, clump: 0.35, cut: 0.46 },
      { x0: -24, x1: 86, z0: 6, z1: 16, density: 5, y: frontH, h: [0.3, 0.85], skip: function (x, z) { return channel(x, z) > 0.12; }, clump: 0.3, cut: 0.5 }
    ], { seed: 11 }));

    // ---------- far tree lines, hills and clouds ----------
    K.g.add(NK.backdrop(NK.tex.treeLine({ seed: 31, top: '#5d8a44', bottom: '#20381c' }), { x0: -90, x1: 170, y: -2, h: 15, z: -64, tileW: 44 }));
    K.g.add(NK.backdrop(NK.tex.treeLine({ seed: 37, top: '#6f9658', bottom: '#2f4a2a', minR: 18, maxR: 40, palms: 3 }), { x0: -120, x1: 210, y: -1, h: 22, z: -92, tileW: 60, offset: 0.37 }));
    K.g.add(NK.backdrop(NK.tex.ridge({ seed: 61, top: '#a9c0b4', bottom: '#c9d6c2', peaks: 2, rough: 0.4 }), { x0: -260, x1: 360, y: 4, h: 46, z: -175, tileW: 290, fog: false }));
    NK.clouds(K.g, [{ x: -40, y: 44, z: -190, w: 58 }, { x: 10, y: 54, z: -210, w: 70 }, { x: 55, y: 42, z: -185, w: 52 }, { x: 95, y: 50, z: -200, w: 64 },
      { x: -85, y: 52, z: -205, w: 60 }, { x: 140, y: 46, z: -195, w: 56 }, { x: 30, y: 36, z: -170, w: 38, opacity: 0.8 }, { x: 185, y: 52, z: -205, w: 62 }]);
    // soft sun rays slanting down through the canopy
    shaft(K, -4, 5.5, -7.5, 3.2, 16, 0.38, '#fff1c8', 0.1);
    shaft(K, 9.5, 5.5, -10, 2.6, 16, 0.38, '#fff1c8', 0.08);
    shaft(K, 25, 5.5, -9, 3.0, 16, 0.38, '#fff1c8', 0.08);
    shaft(K, 45, 5.5, -9, 3.0, 16, 0.38, '#fff1c8', 0.08);

    FL.flush(B, M.flower);
    B.flush(K.g);
    // fireflies / pollen
    ch.motes.push(new RM.fx.Motes({ count: 95, color: '#fff3a6', min: { x: -8, y: 0.2, z: -6 }, max: { x: gx + 8, y: 6, z: 2.5 }, size: [0.06, 0.13], wander: 0.35, twinkle: true, alpha: 0.85 }));

    addCues(ch);
    ch.music = 'music_explore'; ch.ambience = 'amb_jungle';
    ch.fly = [
      { pos: [-6, 7, 22], look: [8, 3, -10], t: 0 },
      { pos: [24, 5.5, 15], look: [30, 3, -20], t: 0.5 },
      { pos: [gx - 6, 4.5, 11], look: [gx, 3.5, -10], t: 1 }
    ];
    return ch;
  }

  /* ================= Chamber 2: Inner Chamber (torch-lit hall) ================= */
  /* Red brick, ivory pillars, torches in a steady rhythm of twelve paces. The obstacles are teal
     with cream rims and the gate is pale limestone, so both stand out from the wall. */
  function buildTemple(L, idx) {
    var ch = baseChamber(L, idx), K = ch.K, gx = L.gateX, O = RM.obstacles;
    ch.env = { background: '#140a05', fog: { color: '#2a150a', density: 0.027 }, hemi: { sky: '#ffe2c4', ground: '#4a3020', intensity: 0.62 },
      sun: { color: '#ffe6cc', intensity: 1.0, dir: [-0.3, 0.9, 0.6] }, exposure: 1.12 };
    var brick = T.stone({ w: 512, h: 512, rows: 9, cols: 4, base: '#a07458', seed: 22, mortar: '#4b3122', mortarW: 4, bevel: 5, vary: 0.13, cracks: 6 });
    var floorT = T.stone({ w: 512, h: 512, rows: 4, cols: 4, base: '#c3a27a', seed: 23, stagger: false, mortarW: 3, mortar: '#7c5e3f', vary: 0.1 });
    var mBrick = std({ map: brick.map, bumpMap: brick.bump, bumpScale: 0.05 });
    var mFloor = std({ map: floorT.map, bumpMap: floorT.bump, bumpScale: 0.03, roughness: 0.75 });
    var mSide = std({ map: T.stone({ w: 512, h: 512, rows: 4, cols: 2, base: '#8a6a4c', seed: 24 }).map });
    var bandMap = T.meander({ bg: '#a47a52', line: '#4c2d16', hi: '#e2b888' }), mBand = std({ map: bandMap });
    var pil = T.stone({ w: 256, h: 512, rows: 6, cols: 1, base: '#e6cfa6', seed: 25, stagger: false, mortar: '#9a7b52', vary: 0.08 });
    var mPillar = std({ map: pil.map, bumpMap: pil.bump, bumpScale: 0.03 });
    var mCap = std({ color: '#c99654', roughness: 0.7 });
    var mRed = std({ color: '#b0503a', roughness: 0.7 }), mDark = std({ color: '#2a1810' }), mBeam = std({ color: '#3a2314' }), mPit = std({ map: brick.map, color: '#6d5348' });
    var mGold = std({ color: '#e8b54c', metalness: 0.5, roughness: 0.4 }), mClay = std({ color: '#b5613a', roughness: 0.75 });

    // ---------- the lane ----------
    var teal = T.stone({ w: 256, h: 256, rows: 2, cols: 2, base: '#3aa79a', seed: 26, mortarW: 3, mortar: '#17544c', cracks: 3 });
    O.build(ch, {
      x0: -6.1, x1: gx + 12, back: -3.0, side: mSide, metal: ch.mats.metal, ceiling: 8.7,
      lane: function (a, b) { platform(K, a, b, 0, { side: mSide, top: mFloor, band: mBand }, { back: -4.2, front: 2.6, uv: 2.2 }); },
      block: std({ map: teal.map, bumpMap: teal.bump, bumpScale: 0.04 }),
      trim: std({ color: '#f3dca2', roughness: 0.55, metalness: 0.12 }),
      emblem: std({ map: T.sunEmblem({ base: '#3aa79a', dark: '#114840', light: '#dcfff6', bgStone: teal.canvas }) }),
      post: mPillar,
      pit: function (a, b) { firePit(K, ch, mPit, a, b, -4.4, '#ff8a2c'); }
    });
    ch.minX = -4.2;

    // ---------- gate, walls, ceiling ----------
    var gate = addGate(ch, L), ohw = gate.outerHalfW;
    var hx0 = gx - gate.doorW / 2 - 0.05, hx1 = gx + gate.doorW / 2 + 0.05, hTop = gate.doorH + 0.1;
    var wall = { h: 10, z: -4.6, wall: mBrick, dado: mSide, friezes: [{ map: bandMap, h: 0.7, y: 7.6, unit: 4 }] };
    wallRun(K, -7, gx - ohw - 3, wall);
    wallRun(K, gx + ohw + 3, gx + 14, wall);
    K.box(hx1 - hx0, 10 - hTop, 0.8, mBrick, gx, (10 + hTop) / 2, -4.6, { uv: 2.2 });
    var lintelTop = gate.doorH + gate.lintelH - 0.05;
    K.box(ohw * 2 + 1, 10 - lintelTop, 0.6, mBrick, gx, (10 + lintelTop) / 2, -1.9, { uv: 2.2 });
    [-1, 1].forEach(function (s) {
      K.box(3.2, 10, 2.8, mBrick, gx + s * (ohw + 1.6), 5, -2.9, { uv: 2.2 });
      K.box(3.3, 0.95, 0.3, mSide, gx + s * (ohw + 1.65), 0.475, -1.4, { uv: 1.6, cast: true });
      K.box(3.3, 0.4, 0.34, mCap, gx + s * (ohw + 1.65), 7.6, -1.4);
    });
    K.box(gx + 24, 0.6, 9, mDark, gx / 2 + 4, 9.3, -0.5);
    for (var bI = -6; bI < gx + 14; bI += 4) K.box(0.4, 0.5, 9, mBeam, bI, 8.8, -0.5);
    entryWall(K, mBrick, mCap, { top: 9.3, back: -4.6, front: 2.6, uv: 2.2 });
    frontWall(K, mBrick, -6, gx + 14, 2.62, -0.6, 9.3, { uv: 2.2, dado: mSide });

    // ---------- pillars every six paces; torches on every other one ----------
    for (var px = 0; px <= gx - ohw - 4; px += 6) pillar(px);
    pillar(gx + ohw + 5.6);
    function pillar(x) {
      K.box(1.0, 8.6, 0.9, mPillar, x, 4.3, -3.75, { uv: 1.6, cast: true });
      K.box(1.36, 0.42, 1.2, mCap, x, 0.21, -3.7, { cast: true }); K.box(1.36, 0.42, 1.2, mCap, x, 8.4, -3.7);
      K.box(1.08, 0.2, 0.98, mRed, x, 6.7, -3.75); K.box(1.08, 0.2, 0.98, mRed, x, 1.15, -3.75);
    }
    for (var tx = 0; tx < gx - ohw - 6; tx += 12) torch(K, ch, tx, 3.6, -3.1, { color: '#ffb469', intensity: 1.7, distance: 12 });
    [-1, 1].forEach(function (s) { torch(K, ch, gx + s * (ohw + 1.6), 3.7, -1.28, { color: '#ffb469', intensity: 1.5, distance: 12 }); });
    lamp(ch, gx - 1.5, 5.4, 2.6, '#ffc98a', 1.5, 13);

    // ---------- the bays between the pillars: banner, relief or guardian ----------
    var bannerM = std({ map: T.banner({ cloth: '#b5493a', dark: '#6d2017', trim: '#edc86a', sun: '#f7d163' }), side: THREE.DoubleSide, roughness: 0.85, alphaTest: 0.4 });
    [3, 15, 27.9, 39, 51].forEach(function (bx, i) {
      var b = K.plane(1.35, 3.6, bannerM, bx, 5.05, -4.08); b.castShadow = false; b.userData.live = true;
      K.cyl(0.05, 0.05, 1.8, 8, mGold, bx, 6.88, -4.02, { rz: Math.PI / 2 });
      ch.animated.push(function (dt, t) { b.rotation.y = Math.sin(t * 0.8 + i) * 0.05; b.rotation.x = Math.sin(t * 1.1 + i) * 0.03; });
    });
    var mDisc = std({ map: T.sunEmblem({ w: 512, h: 512, base: '#d9b57a', dark: '#5a3516', light: '#fff0c4', bgStone: T.stone({ w: 256, h: 256, rows: 1, cols: 1, mortarW: 0, bevel: 0, base: '#d9b57a', seed: 27 }).canvas }), roughness: 0.75 });
    [21, 45].forEach(function (dx) {
      K.mesh(new THREE.CylinderGeometry(1.42, 1.5, 0.3, 40), mCap, dx, 4.0, -4.12, { rx: Math.PI / 2 });
      K.mesh(new THREE.CircleGeometry(1.36, 40), mDisc, dx, 4.0, -3.955).castShadow = false;
      K.mesh(new THREE.TorusGeometry(1.42, 0.08, 8, 48), mGold, dx, 4.0, -3.96);
    });
    var gst = T.stone({ w: 256, h: 256, rows: 2, cols: 1, base: '#d8c3a0', seed: 28, cracks: 5 });
    var gm = { stone: std({ map: gst.map, bumpMap: gst.bump, bumpScale: 0.03 }), trim: mCap, gold: mGold, head: { stone: '#dcc8a6', trim: '#f0dfbb', band: '#c59a4a' } };
    [9, 33].forEach(function (x) {
      K.box(2.9, 5.2, 0.12, mDark, x, 2.6, -4.18); K.box(3.3, 0.3, 0.4, mCap, x, 5.3, -4.05, { cast: true });
      [-1, 1].forEach(function (s) { K.box(0.28, 5.2, 0.4, mCap, x + s * 1.5, 2.6, -4.05, { cast: true }); });
      guardian(K, gm, x, -3.55, 1.12);
    });
    [[4.7, -3.45, 1.15], [5.2, -2.95, 0.8], [22.9, -3.4, 1.25], [19.4, -3.35, 0.9], [43.2, -3.4, 1.2], [46.8, -3.35, 0.95], [47.3, -2.95, 0.7]].forEach(function (u) { urn(K, mClay, mGold, u[0], u[1], u[2]); });
    // a pillar that fell long ago
    [[31.0, 0.1, 0.02], [32.75, -0.05, -0.12]].forEach(function (c) { K.cyl(0.44, 0.44, 1.5, 18, mPillar, c[0] + 0.0, 0.44, -2.75 + c[1], { rz: Math.PI / 2, ry: c[2], cast: true }); });
    rubble(K, mPillar, 34.2, -2.8, 6, 310); rubble(K, mSide, 24.9, -3.0, 5, 320, 0.8); rubble(K, mSide, 55.6, -3.0, 5, 330, 0.8);

    // light shafts and dust
    [6, 21, 36, 48].forEach(function (sx) { shaft(K, sx, 5, -3.2, 2.3, 11, 0.32, '#ffd9a0', 0.14); });
    ch.motes.push(new RM.fx.Motes({ count: 110, color: '#ffd9a8', min: { x: -5, y: 0.4, z: -3.8 }, max: { x: gx + 6, y: 8, z: 2 }, size: [0.04, 0.09], wander: 0.15, alpha: 0.55, twinkle: true }));
    addCues(ch);
    ch.music = 'music_explore'; ch.ambience = 'amb_temple';
    ch.fly = [
      { pos: [34, 3.6, 8], look: [42, 2.6, -4], t: 0 },
      { pos: [47, 4.3, 7.4], look: [54, 2.4, -2], t: 0.5 },
      { pos: [gx - 5, 3.6, 8.4], look: [gx, 3.1, -2], t: 1 }
    ];
    return ch;
  }

  /* ================= Chamber 3: Hidden Vault (crystal cave) ================= */
  /* Smooth, layered cave rock from the nature kit in deep blue, lit by clusters of crystals. The
     path is cut stone and old planks; what she must act on is bronze, and the gate is bronze too. */
  function buildCave(L, idx) {
    var ch = baseChamber(L, idx), K = ch.K, gx = L.gateX, O = RM.obstacles, NK = RM.nature, V = THREE.Vector3;
    ch.env = { background: '#040a13', fog: { color: '#0a2136', density: 0.026 }, hemi: { sky: '#a8c8e6', ground: '#1b2c3e', intensity: 0.72 },
      sun: { color: '#cfe4f7', intensity: 0.95, dir: [-0.2, 0.95, 0.5] }, exposure: 1.15 };
    var B = new NK.Batch({ noCast: NK.lite }), rnd = U.mulberry32(99);
    var caveTex = NK.tex.rock({ seed: 31, a: '#1b2a3b', b: '#7f9bb2' });
    var mRock = NK.rockMaterial({ map: caveTex, color: '#93a6b8', mossAmt: 0, scale: 0.3, strata: 0.25, roughness: 0.95 });
    var mRockNear = NK.rockMaterial({ map: caveTex, color: '#a5b6c4', mossAmt: 0, scale: 0.42, strata: 0.2, roughness: 0.92 });
    var mDrip = NK.solid({ map: T.rock({ a: '#22334a', b: '#6b87a0', seed: 33 }), roughness: 0.85 });
    var ledgeT = T.stone({ w: 512, h: 512, rows: 3, cols: 3, base: '#6d8092', seed: 32, stagger: true, mortarW: 3 });
    var mLedge = std({ map: ledgeT.map, bumpMap: ledgeT.bump, bumpScale: 0.04 });
    var sideT = T.stone({ w: 512, h: 512, rows: 4, cols: 2, base: '#4a5c6e', seed: 34, mortarW: 4, vary: 0.25, cracks: 10 });
    var mSide = std({ map: sideT.map, bumpMap: sideT.bump, bumpScale: 0.05 });
    var mBand = std({ map: T.meander({ bg: '#4d5f70', line: '#1a2633', hi: '#8fb0c4' }) });
    var mWood = std({ map: T.wood({ a: '#8a6238', b: '#d9ab70', seed: 34 }), roughness: 0.85, emissive: '#5a3414', emissiveIntensity: 0.4 }), mRope = std({ color: '#d9c596', roughness: 1, emissive: '#4a3c1c', emissiveIntensity: 0.4 });
    var mats = { side: mSide, top: mLedge, band: mBand };

    // ---------- the lane: cut stone, and an old plank bridge over the first drop ----------
    function planks(x0, x1, seed) {
      var r = U.mulberry32(seed);
      for (var x = x0 + 0.18; x < x1; x += 0.36) K.box(0.32, 0.12, 2.5, mWood, x, -0.06 + (r() - 0.5) * 0.03, -0.2, { cast: true, ry: (r() - 0.5) * 0.05, rz: (r() - 0.5) * 0.04 });
      [0.95, -1.35].forEach(function (z) {
        K.box(x1 - x0, 0.16, 0.18, mWood, (x0 + x1) / 2, -0.2, z);
        if (z > 0) return;                                // the rail is on the far side only: in front it would run across her legs
        [x0 + 0.12, x1 - 0.12].forEach(function (px) { K.cyl(0.07, 0.085, 1.35, 8, mWood, px, 0.42, z, { cast: true }); });
        var pts = []; for (var i = 0; i <= 10; i++) { var t = i / 10; pts.push(new V(x0 + 0.12 + t * (x1 - x0 - 0.24), 0.98 - Math.sin(t * Math.PI) * 0.16, z)); }
        K.mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.028, 5), mRope, 0, 0, 0, { cast: true });
      });
    }
    var bronze = T.stone({ w: 256, h: 256, rows: 2, cols: 2, base: '#c67f34', seed: 35, mortarW: 3, mortar: '#4a2708', cracks: 3 });
    var tileT = T.stone({ w: 256, h: 256, rows: 1, cols: 1, base: '#cdb48c', seed: 36, mortarW: 0, bevel: 8, cracks: 14 });
    var mIce = std({ map: O.iceTex(), color: '#c4e4f2', emissive: '#1f6f96', emissiveIntensity: 0.22, roughness: 0.14, metalness: 0.05 });
    var mFrost = std({ color: '#d5e9f2', emissive: '#4f9cc0', emissiveIntensity: 0.12, roughness: 0.7 });
    var S = {
      x0: -6.1, x1: gx + 12, back: -2.4, side: mSide, metal: ch.mats.metal, ceiling: 9,
      lane: function (a, b) {
        if (a < 9 && b > 9 && b < 13) { platform(K, a, 9, 0, mats); planks(9, b, 3); }
        else if (a > 14 && a < 15) { planks(a, 17.6, 4); platform(K, 17.6, b, 0, mats); }
        else platform(K, a, b, 0, mats);
      },
      block: std({ map: bronze.map, bumpMap: bronze.bump, bumpScale: 0.04, metalness: 0.2, roughness: 0.65 }),
      trim: std({ color: '#ffd98a', metalness: 0.35, roughness: 0.4 }),
      emblem: std({ map: T.sunEmblem({ base: '#c67f34', dark: '#4a2708', light: '#ffe3a3', bgStone: bronze.canvas }) }),
      tile: std({ map: tileT.map, bumpMap: tileT.bump, bumpScale: 0.05 }),
      post: mSide, accent: '#6ff5ff', tooth: mFrost,
      // the low thing to slide under in the ice hall is a block of ice, frozen to the roof
      slab: function (a, b, y) {
        var w = b - a, x = (a + b) / 2;
        O.add(ch, O.rbox(w, 1.7, 2.3, 0.16), mIce, x, y + 0.85, -0.2);
        O.add(ch, O.rbox(w + 0.06, 0.16, 2.36, 0.06), mFrost, x, y + 0.08, -0.2);
        O.add(ch, O.rbox(w + 0.08, 0.2, 2.38, 0.08), mFrost, x, y + 1.66, -0.2);
        [[-0.5, 0.3, 0.42], [0.45, -0.5, 0.36], [0.05, -0.1, 0.55]].forEach(function (c) { K.cyl(c[2] * 1.25, c[2], 7.6, 9, mIce, x + c[0], y + 1.7 + 3.75, -0.2 + c[1], { cast: true }); });
      }
    };
    O.build(ch, S);
    ch.minX = -4.2;
    // broken planks and rope ends dangle in the first gap
    K.box(0.32, 0.1, 1.3, mWood, 12.55, -0.55, 0.4, { rz: 1.1, cast: true }); K.box(0.32, 0.1, 1.1, mWood, 14.45, -0.62, -0.8, { rz: -1.2, cast: true });
    K.cyl(0.025, 0.02, 1.6, 5, mRope, 14.4, 0.25, -1.35, { rz: -0.6 });

    // ---------- glowing water far below ----------
    ch.waterY = -3.3;
    var flow = []; for (var fx0 = -40; fx0 <= gx + 60; fx0 += 4) flow.push(new V(fx0, -3.3, -7));
    var lake = new THREE.Mesh(NK.riverGeo(flow, 30), NK.riverMaterial({ width: 30, deep: '#062a3d', shallow: '#0a3d52', foam: '#16647c', sky: '#124a63', sun: '#1f7f96', glint: [0.1, 0.5, -1], speed: 0.4, foamHead: 0.01, edgeFoam: 0, alpha: 1 }));
    lake.renderOrder = 1; K.g.add(lake);
    ch.animated.push(function (dt, t) { NK.time.value = t; });

    // ---------- cave walls, roof and dripstone ----------
    var lod = NK.lite ? 4 : 6, i, x;
    for (i = 0; i < 27; i++) {
      x = -12 + i * 4.3 + rnd() * 1.4;
      if (Math.abs(x - gx) < 5.5) continue;
      NK.rock(B, mRock, x, 1.6 + rnd() * 2.4, -11.6 - rnd() * 2.6, [3.0 + rnd() * 1.5, 4.6 + rnd() * 2.6, 2.4 + rnd()], { seed: 100 + i, detail: lod, box: 0.5, amp: 0.22, freq: 1.4, oct: 4, flat: null, strata: 5, ry: (rnd() - 0.5) * 0.5 });
      NK.rock(B, mRock, x + 2, 11.2 + rnd() * 0.8, -5.5 - rnd() * 3, [3.6 + rnd(), 1.9 + rnd(), 4.4 + rnd()], { seed: 140 + i, detail: lod - 1, box: 0.55, amp: 0.24, freq: 1.5, oct: 4, flat: null, ry: rnd() });
      if (i % 2) NK.rock(B, mRock, x + 1, -3.1, -8.2 - rnd() * 1.6, [1.6 + rnd(), 1.2 + rnd() * 1.3, 1.3 + rnd()], { seed: 180 + i, detail: lod - 1, box: 0.55, amp: 0.24, freq: 1.5, oct: 4, flat: null, ry: rnd() * 6 });
    }
    function drip(dx, y0, dz, len, r, up) {
      var pts = [], rs = [], n = 7;
      for (var k = 0; k <= n; k++) { var t = k / n; pts.push(new V(dx + Math.sin(t * 5 + dx) * 0.05 * len * 0.3, y0 + (up ? 1 : -1) * len * t, dz + Math.cos(t * 4 + dz) * 0.04)); rs.push(r * Math.pow(1 - t, 0.8) + 0.012); }
      B.add(mDrip, NK.tube(pts, rs, 8, { uRepeat: 1, vScale: 1.6, noise: 0.22, seed: Math.floor(dx * 7), shade: function (t) { return 0.7 + 0.5 * t; } }));
    }
    for (i = 0; i < 74; i++) {
      x = -9 + rnd() * (gx + 20);
      if (Math.abs(x - gx) < 6) continue;
      var dz = -2.2 - rnd() * 7.5, dl = 0.8 + rnd() * rnd() * 3.2;
      drip(x, 10.0, dz, dl, 0.16 + dl * 0.1, false);
      if (i % 3 === 0 && dz < -4.6) drip(x + 0.3, -3.2, dz, 1.2 + rnd() * 2.2, 0.3 + rnd() * 0.25, true);
    }

    // ---------- ruined arches of an older hall ----------
    var archT = T.stone({ w: 256, h: 512, rows: 6, cols: 1, base: '#7e93a4', seed: 36, stagger: false, cracks: 8 }), mArch = std({ map: archT.map, bumpMap: archT.bump, bumpScale: 0.04 });
    [[20.2, -6.4, 1], [31.8, -7.0, 0], [44.4, -6.6, 1], [66.4, -6.8, 1]].forEach(function (a) {
      [-1.7, 1.7].forEach(function (s, k) { var h = a[2] || !k ? 7.4 : 4.6; K.box(0.95, h, 0.95, mArch, a[0] + s, -3.2 + h / 2, a[1], { uv: 1.4, cast: true }); K.box(1.25, 0.3, 1.25, mArch, a[0] + s, -3.2 + h, a[1], { uv: 1.4 }); });
      if (a[2]) K.mesh(new THREE.TorusGeometry(1.7, 0.42, 6, 18, Math.PI), mArch, a[0], 4.3, a[1], { cast: true });
    });

    // ---------- crystals: clusters of six-sided prisms ----------
    var cry = [crystalMaterial('#0a5674', '#25b9cf', '#d3fbff'), crystalMaterial('#33176e', '#8a4fe0', '#ecd8ff')];
    var body = new THREE.CylinderGeometry(0.17, 0.2, 1, 6, 1); body.translate(0, 0.5, 0);
    var tip = new THREE.ConeGeometry(0.17, 0.34, 6, 1); tip.translate(0, 1.17, 0);
    var prism = NK.merge([body, tip]);
    function crystals(cx, cy, cz, sc, count, kind, lit) {
      var r = U.mulberry32(Math.floor(cx * 31 + cz * 17)), list = [], m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
      function grow(ox, oy, oz, sc, count) {
        for (var k = 0; k < count; k++) {
          var a = r() * Math.PI * 2, d = Math.sqrt(r()) * 0.62 * sc, h = (1.35 - d / sc * 0.9) * (0.75 + r() * 0.5) * sc, w = (0.75 + r() * 0.5) * sc, g = prism.clone(), uv = g.attributes.uv, p = g.attributes.position, tint = r();
          for (var n = 0; n < uv.count; n++) uv.setXY(n, tint, p.getY(n) / 1.34);
          e.set(Math.sin(a) * d / sc * 0.75, r() * 6, -Math.cos(a) * d / sc * 0.95); q.setFromEuler(e);
          g.applyMatrix4(m4.compose(new V(ox + Math.cos(a) * d, oy - 0.12, oz + Math.sin(a) * d * 0.7), q, new V(w, h, w)));
          list.push(g);
        }
      }
      grow(0, 0, 0, sc, count);
      if (cy > 0) { grow(-0.80 * sc, -0.62, 0.52 * sc, 0.46 * sc, 4); grow(0.74 * sc, -0.78, 0.50 * sc, 0.38 * sc, 4); }      // on a rock: small ones down its sides, too
      var cl = new THREE.Mesh(NK.merge(list), cry[kind || 0]); cl.position.set(cx, cy, cz); K.g.add(cl);
      var col = kind ? '#b07bff' : '#3ff2e6', gl = RM.fx.glowSprite(col, 3.4 * sc, 0.3); gl.position.set(cx, cy + 0.6 * sc, cz - 0.5); K.g.add(gl);
      ch.animated.push(function (dt, t) { gl.material.opacity = 0.3 + 0.1 * Math.sin(t * 1.6 + cx); });
      if (lit) lamp(ch, cx, cy + 1.2 * sc, cz + 1.1, col, 2.0 * lit, 12.5);
    }
    var mPlinth = NK.rockMaterial({ map: caveTex, color: '#e6f3fb', mossAmt: 0, scale: 0.42, strata: 0.2, roughness: 0.85, emissive: '#1c5a72', emissiveIntensity: 0.34 });      // (in the light of its crystals)
    [[-2, -0.05, -2.7, 1.1, 8, 0, 1], [6.4, 0.6, -8, 1.8, 8, 0, 0], [10.4, -3.2, -5.4, 1.7, 8, 1, 0.9], [19.6, -0.05, -2.75, 1.0, 7, 0, 1], [29.6, -0.05, -2.7, 1.15, 8, 1, 0.9], [33.6, 0.4, -8.6, 1.9, 8, 0, 0],
      [43.2, -0.05, -2.7, 1.05, 8, 0, 1], [50.4, 0.6, -7.8, 1.7, 7, 0, 0], [61.2, -0.05, -2.75, 1.1, 8, 0, 1], [70.8, -3.2, -5.2, 1.9, 9, 1, 1], [77.2, -0.05, -2.7, 1.15, 8, 0, 1],
      [gx - 6.6, -0.05, -2.4, 0.9, 7, 1, 0.8], [gx + 7.0, -0.05, -2.4, 1.1, 8, 0, 1]].forEach(function (c, k) {
      crystals.apply(null, c);
      // the ones out over the water grow on a rock that comes up out of it (one of them used to hang in the air)
      if (c[1] > 0) NK.rock(B, mPlinth, c[0], (c[1] - 4.2) / 2 + 0.12, c[2] + 0.1, [1.05 * c[3], (c[1] + 4.2) / 2, 0.85 * c[3]], { seed: 460 + k, detail: lod, box: 0.62, amp: 0.16, freq: 1.5, oct: 4, flat: null, strata: 5, ry: k * 0.7 });
    });
    lamp(ch, gx - 0.6, 4.8, 2.8, '#ffd9a0', 1.6, 13);
    lamp(ch, 53, 4.2, 1.6, '#bfeaff', 1.5, 12);

    // ---------- the ice hall: frost creeps up the walls round the slippery floor ----------
    for (i = 0; i < 9; i++) {
      x = 47.6 + i * 1.35;
      var ih = 0.7 + rnd() * 1.6;
      K.mesh(new THREE.ConeGeometry(0.13 + rnd() * 0.12, ih, 7), mIce, x, 8.6 - ih / 2, -2.6 - rnd() * 1.4, { rx: Math.PI });
      if (i % 2) K.mesh(rockGeo(0.34 + rnd() * 0.3, 1, 400 + i, 0.7), mFrost, x, 0.1, -2.85 - rnd() * 0.3, { cast: true });
    }
    [[48.4, -9.2, 2.2], [57.2, -9.6, 2.5]].forEach(function (c, k) { NK.rock(B, NK.rockMaterial({ map: caveTex, color: '#cfefff', mossAmt: 0, scale: 0.4, roughness: 0.4 }), c[0], 0.6, c[1], [c[2], 3.4, 1.6], { seed: 420 + k, detail: lod, box: 0.5, amp: 0.2, oct: 4, flat: null }); });

    // ---------- glowing waterfalls ----------
    [[2.4, -9.6, 2.2], [38.4, -9.2, 2.6], [71.0, -9.4, 2.8]].forEach(function (f) {
      K.g.add(NK.waterfall({ x: f[0], z: f[1], top: 10.4, bottom: -3.3, width: f[2], spread: 0.3, out: 0.7, water: '#17829f', deep: '#083a54', foam: '#58c9e0', alpha: 0.88, speed: 0.9 }));
      ch.animated.push(NK.splash(K.g, new V(f[0], -3.1, f[1] + 1.5), { count: 6, spread: 1.4, size: [1.1, 2.0], color: '#7fdcf0', opacity: 0.42 }));
      var g = RM.fx.glowSprite('#3fd9ee', 5.6, 0.34); g.position.set(f[0], -2.2, f[1] + 1.4); K.g.add(g);
      ch.motes.push(new RM.fx.Motes({ count: 16, color: '#d6fbff', min: { x: f[0] - 1.6, y: -3.2, z: f[1] }, max: { x: f[0] + 1.6, y: -0.6, z: f[1] + 1.6 }, size: [0.3, 0.7], drift: { x: 0, y: 0.5 }, wander: 0.5, alpha: 0.24 }));
    });

    // ---------- the gate, cut into the cave wall ----------
    var gate = addGate(ch, L), ohw = gate.outerHalfW;
    var wT = T.stone({ w: 512, h: 512, rows: 5, cols: 3, base: '#3f5468', seed: 38, mortar: '#1a2633', vary: 0.26, cracks: 12 }), mWall = std({ map: wT.map, bumpMap: wT.bump, bumpScale: 0.05 });
    var lintelTop = gate.doorH + gate.lintelH - 0.05;
    K.box(ohw * 2 + 1, 10 - lintelTop, 0.6, mWall, gx, (10 + lintelTop) / 2, -1.9, { uv: 2.6 });
    [-1, 1].forEach(function (s) {
      K.box(2.6, 10, 2.8, mWall, gx + s * (ohw + 1.3), 5, -2.9, { uv: 2.6 });
      K.box(2.8, 0.42, 0.4, mArch, gx + s * (ohw + 1.35), 0.21, -1.36, { cast: true });
      NK.rock(B, mRockNear, gx + s * (ohw + 4.7), 3.6, -4.6, [2.5, 5.6, 2.0], { seed: 170 + s, detail: lod, box: 0.5, amp: 0.2, freq: 1.4, oct: 4, flat: null, strata: 5 });
      NK.rock(B, mRockNear, gx + s * (ohw + 8.6), 2.4, -6.4, [2.9, 6.2, 2.2], { seed: 174 + s, detail: lod, box: 0.5, amp: 0.2, freq: 1.4, oct: 4, flat: null, strata: 5 });
    });
    NK.rock(B, mRockNear, gx, 11.4, -2.8, [ohw + 4.4, 1.9, 1.9], { seed: 172, detail: lod, box: 0.6, amp: 0.16, freq: 1.4, oct: 4, flat: null });
    entryWall(K, mWall, mArch, { top: 11, back: -12, front: 2.4, uv: 2.6 });
    var mRockFront = NK.rockMaterial({ map: caveTex, color: '#a5b6c4', mossAmt: 0, scale: 0.42, strata: 0.2, roughness: 0.92 }); mRockFront.emissive.set('#12304a'); mRockFront.emissiveIntensity = 0.5;
    frontWall(K, mRockFront, -6, gx + 14, 2.6, -3.6, 11, { rough: 3.4 });

    B.flush(K.g);
    ch.motes.push(new RM.fx.Motes({ count: 130, color: '#8ffcff', min: { x: -5, y: -2, z: -8 }, max: { x: gx + 8, y: 8, z: 2.5 }, size: [0.05, 0.11], wander: 0.25, drift: { x: 0, y: 0.12 }, alpha: 0.8, twinkle: true }));
    addCues(ch);
    ch.music = 'music_vault'; ch.ambience = 'amb_cave';
    ch.fly = [
      { pos: [30, 4.6, 10], look: [38, 1.5, -8], t: 0 },
      { pos: [50, 3.4, 9], look: [55, 1.2, -3], t: 0.5 },
      { pos: [gx - 5, 3.6, 9], look: [gx, 3.2, -2], t: 1 }
    ];
    return ch;
  }

  /* ================= Final Sanctum ================= */
  /* Dark amber stone behind, ivory pillars with gold capitals in front of it, a pale marble floor:
     the obstacles are deep teal with gold rims and the gate is jade, the reverse of the walls, so
     nothing merges. The crystal is not here: it waits in the treasure chamber (js/finale.js). */
  function buildSanctum(L, idx) {
    var ch = baseChamber(L, idx), K = ch.K, gx = L.gateX, O = RM.obstacles;
    ch.env = { background: '#130b03', fog: { color: '#2c1c08', density: 0.021 }, hemi: { sky: '#ffe3b0', ground: '#4a2e0e', intensity: 0.6 },
      sun: { color: '#ffe6b8', intensity: 1.3, dir: [-0.45, 0.85, 0.6] }, exposure: 1.1 };
    var amber = T.stone({ w: 512, h: 512, rows: 5, cols: 3, base: '#8f6c42', seed: 41, vary: 0.11, mortar: '#4a3118', cracks: 5 });
    var floorT = T.stone({ w: 512, h: 512, rows: 4, cols: 4, base: '#d8c396', seed: 42, stagger: false, mortarW: 3, vary: 0.1, mortar: '#8f7746' });
    var mWall = std({ map: amber.map, bumpMap: amber.bump, bumpScale: 0.04, roughness: 0.8 });
    var mFloor = std({ map: floorT.map, bumpMap: floorT.bump, bumpScale: 0.02, roughness: 0.42, metalness: 0.06 });
    var mSide = std({ map: T.stone({ w: 512, h: 512, rows: 4, cols: 2, base: '#7d5626', seed: 43 }).map });
    var tealMap = T.meander({ bg: '#1f8f86', line: '#0b3f3b', hi: '#7ff0de', stone: false }), mTeal = std({ map: tealMap, roughness: 0.6 });
    var mGold = std({ color: '#f0bd52', metalness: 0.6, roughness: 0.32 }), mTealPlain = std({ color: '#1f8f86', roughness: 0.55 }), mRoof = std({ color: '#3d2810' }), mPit = std({ map: amber.map, color: '#5c4a3a' });
    var mar = T.stone({ w: 256, h: 512, rows: 5, cols: 1, base: '#efe3c6', seed: 44, stagger: false, mortar: '#b7a274', mortarW: 3, vary: 0.07, grain: 0.18, cracks: 4 });
    var mMarble = std({ map: mar.map, bumpMap: mar.bump, bumpScale: 0.02, roughness: 0.45 });

    // ---------- the lane ----------
    var deep = T.stone({ w: 256, h: 256, rows: 2, cols: 2, base: '#2b8f96', seed: 46, mortarW: 3, mortar: '#0f4a50', cracks: 2 });
    var deep2 = T.stone({ w: 256, h: 256, rows: 2, cols: 2, base: '#3aa6a8', seed: 47, mortarW: 3, mortar: '#0f4a50', cracks: 2 });
    var tileT = T.stone({ w: 256, h: 256, rows: 1, cols: 1, base: '#efe3c6', seed: 48, mortarW: 0, bevel: 8, cracks: 14 });
    O.build(ch, {
      x0: -6.1, x1: gx + 14, back: -1.95, side: mSide, metal: ch.mats.metal, ceiling: 10.4,
      lane: function (a, b) { platform(K, a, b, 0, { side: mSide, top: mFloor, band: mTeal, trim: mGold }, { back: -2.4, front: 2.4 }); },
      block: std({ map: deep.map, bumpMap: deep.bump, bumpScale: 0.04, roughness: 0.6 }), block2: std({ map: deep2.map, bumpMap: deep2.bump, bumpScale: 0.04, roughness: 0.6 }),
      trim: mGold, tile: std({ map: tileT.map, bumpMap: tileT.bump, bumpScale: 0.05 }), accent: '#7ff7ea', post: mMarble,
      emblem: std({ map: T.sunEmblem({ base: '#2b8f96', dark: '#0c3f45', light: '#ffe08e', bgStone: deep.canvas }), roughness: 0.6 }),
      pit: function (a, b) { firePit(K, ch, mPit, a, b, -2.65, '#ff9d3c'); }
    });
    ch.minX = -4.2;

    // ---------- gate and walls ----------
    var gate = addGate(ch, L, { labels: [I18n.t('wMonomial'), I18n.t('wBinomial'), I18n.t('wTrinomial')], z: -1.15 }), ohw = gate.outerHalfW;
    var wall = { h: 11, z: -2.8, wall: mWall, uv: 2.4, friezes: [{ map: tealMap, h: 0.62, y: 7.7, unit: 2.6, rough: 0.6 }, { map: tealMap, h: 0.5, y: 0.75, unit: 2.1, rough: 0.6 }] };
    var hx = gate.doorW / 2 + 0.05;
    wallRun(K, -7, gx - hx, wall);
    wallRun(K, gx + hx, gx + 16, wall);
    K.box(hx * 2, 11 - gate.doorH - 0.1, 0.8, mWall, gx, (11 + gate.doorH + 0.1) / 2, -2.8, { uv: 2.4 });
    K.box(gx + 26, 0.8, 8, mRoof, gx / 2 + 5, 11, 0.5);
    for (var bI = -4; bI < gx + 14; bI += 5) K.box(0.5, 0.45, 7, mRoof, bI, 10.4, 0.2);
    entryWall(K, mWall, mGold, { top: 11, back: -2.8, front: 2.5, uv: 2.4 });
    frontWall(K, mWall, -6, gx + 16, 2.52, -0.6, 11, { uv: 2.4 });

    // ---------- ivory pillars, gold capitals ----------
    var fl = new THREE.CylinderGeometry(0.46, 0.5, 8.6, 20, 1), ringG = new THREE.TorusGeometry(0.5, 0.07, 8, 24);
    function pillar(x) {
      K.mesh(fl, mMarble, x, 4.7, -1.98, { cast: true });
      K.box(1.34, 0.42, 1.2, mGold, x, 0.21, -1.98, { cast: true }); K.mesh(ringG, mGold, x, 0.5, -1.98, { rx: Math.PI / 2 });
      K.box(1.16, 0.26, 1.06, mTealPlain, x, 8.75, -1.98); K.box(1.42, 0.34, 1.24, mGold, x, 9.05, -1.98); K.mesh(ringG, mGold, x, 8.5, -1.98, { rx: Math.PI / 2 }); K.mesh(ringG, mGold, x, 6.9, -1.98, { rx: Math.PI / 2 });
    }
    var px = [0, 7, 14.6, 27, 38, 50.0, 57.0, 66.2, 79.2, gx + ohw + 3.0], gate0 = gx - ohw;
    px.forEach(pillar);
    // braziers on gold stands light the hall
    function brazier(x, z, I) {
      K.cyl(0.07, 0.1, 1.5, 8, mGold, x, 0.78, z, { cast: true }); K.cyl(0.34, 0.42, 0.1, 16, mGold, x, 0.05, z); K.cyl(0.36, 0.14, 0.32, 16, mGold, x, 1.66, z, { cast: true });
      var f = RM.fx.flame(0.95, 1.4); f.position.set(x, 1.68, z); K.g.add(f);
      var g = RM.fx.glowSprite('#ffa53c', 3.0, 0.5); g.position.set(x, 2.2, z + 0.1); K.g.add(g);
      var o = { s: f, g: g, w: 0.95, h: 1.4, ph: Math.random() * 10, flicker: 1 }; ch.flames.push(o);
      ch.lamps.push({ x: x, y: 3.2, z: z + 0.9, color: '#ffc46b', intensity: I || 1.7, distance: 12.5, flame: o });
    }
    [3.4, 16.8, 29.0, 39.8, 55.2, 68.0, 81.4].forEach(function (x) { brazier(x, -1.75); });
    lamp(ch, gx - 4, 5.6, 2.8, '#ffe0a4', 1.35, 14); lamp(ch, gx + 4, 5.6, 2.8, '#ffe0a4', 1.35, 14);

    // ---------- between the pillars: emerald banners, golden sun discs, guardians ----------
    var bannerG = std({ map: T.banner({ cloth: '#1f7a4a', dark: '#0f4a2a', trim: '#e8b54c', sun: '#f4d35e' }), side: THREE.DoubleSide, alphaTest: 0.4 });
    [-2.4, 10.8, 32.4, 53.6, 72.8].forEach(function (bx, i) {
      var b = K.plane(1.4, 3.7, bannerG, bx, 5.3, -2.28); b.castShadow = false; b.userData.live = true;
      K.cyl(0.05, 0.05, 1.8, 8, mGold, bx, 7.2, -2.24, { rz: Math.PI / 2 });
      ch.animated.push(function (dt, t) { b.rotation.y = Math.sin(t * 0.7 + i) * 0.05; });
    });
    var mDisc = std({ map: T.sunEmblem({ w: 512, h: 512, base: '#e8c574', dark: '#7a5416', light: '#fff6d2', bgStone: T.stone({ w: 256, h: 256, rows: 1, cols: 1, mortarW: 0, bevel: 0, base: '#e8c574', seed: 49, cracks: 0 }).canvas }), metalness: 0.2, roughness: 0.45 });
    [22.6, 44.6, 61.8, 76.0].forEach(function (x) {
      K.mesh(new THREE.CylinderGeometry(1.55, 1.62, 0.24, 44), mGold, x, 4.6, -2.32, { rx: Math.PI / 2 }); K.mesh(new THREE.CircleGeometry(1.48, 44), mDisc, x, 4.6, -2.19).castShadow = false;
      K.mesh(new THREE.TorusGeometry(1.55, 0.08, 8, 52), mGold, x, 4.6, -2.2);
    });
    var gm = { stone: mMarble, trim: mGold, gold: mTealPlain, head: { stone: '#efe3c6', trim: '#ecc866', band: '#2b9c8d', roughness: 0.6 } };
    [gate0 - 2.5, gx + ohw + 5.6].forEach(function (x) { guardian(K, gm, x, -1.62, 1.12); });

    // light shafts and gold motes
    [5, 19, 35, 47.7, 64, 83].forEach(function (x) { shaft(K, x, 6, -1.7, 2.6, 12, 0.3, '#ffe9b0', 0.13); });
    shaft(K, gx, 7, -0.4, 5.2, 12, 0.05, '#fff1c8', 0.08);
    ch.motes.push(new RM.fx.Motes({ count: 130, color: '#ffe39a', min: { x: -5, y: 0.3, z: -2.2 }, max: { x: gx + 8, y: 9, z: 2.4 }, size: [0.04, 0.1], wander: 0.2, drift: { x: 0, y: 0.08 }, alpha: 0.7, twinkle: true }));
    addCues(ch);
    ch.music = 'music_final'; ch.ambience = 'amb_sanctum';
    ch.fly = [
      { pos: [34, 4.2, 10], look: [44, 2.6, -2], t: 0 },
      { pos: [gx - 14, 4.6, 11], look: [gx - 6, 3.4, -1], t: 0.55 },
      { pos: [gx - 3.4, 3.4, 11.4], look: [gx, 3.6, -1.1], t: 1 }
    ];
    return ch;
  }

  W.build = function (index) {
    var L = RM.LEVELS[index];
    var ch = [buildJungle, buildTemple, buildCave, buildSanctum][index](L, index);
    ch.motes.forEach(function (m) { ch.group.add(m.points); });
    W.mergeStatic(ch.group);
    ch.update = function (dt, t) {
      ch.animated.forEach(function (f) { f(dt, t); });
      ch.motes.forEach(function (m) { m.update(dt, t); });
      ch.flames.forEach(function (f) {
        var fl = 0.85 + 0.15 * Math.sin(t * 13 + f.ph) + 0.08 * Math.sin(t * 29 + f.ph * 2);
        f.s.scale.set(f.w, f.h * (0.94 + 0.1 * Math.sin(t * 7 + f.ph)), 1);
        f.g.material.opacity = 0.45 * fl;
        f.flicker = fl;
      });
      if (ch.gate) ch.gate.update(dt, t);
    };
    return ch;
  };

  /* Sky dome for the outdoor chamber */
  W.makeSky = function () {
    var mat = new THREE.ShaderMaterial({
      uniforms: { top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, bottom: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunColor: { value: new THREE.Color() } },
      vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }',
      fragmentShader: 'uniform vec3 top; uniform vec3 mid; uniform vec3 bottom; uniform vec3 sunDir; uniform vec3 sunColor; varying vec3 vDir;\n' +
        'void main(){ float h = vDir.y; vec3 c = h > 0.0 ? mix(mid, top, pow(clamp(h, 0.0, 1.0), 0.55)) : mix(mid, bottom, pow(clamp(-h, 0.0, 1.0), 0.4));\n' +
        ' float s = max(dot(normalize(vDir), normalize(sunDir)), 0.0); c += sunColor * (pow(s, 90.0) * 1.2 + pow(s, 8.0) * 0.22);\n' +
        ' gl_FragColor = linearToOutputTexel(vec4(c, 1.0)); }',
      side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false, toneMapped: false
    });
    var sky = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16), mat);
    sky.frustumCulled = false; sky.renderOrder = -10;
    return sky;
  };
})();
