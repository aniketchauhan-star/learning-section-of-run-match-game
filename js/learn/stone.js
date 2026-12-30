/* Rune Match learning section: what the blocks and boxes on the wall are made of.
     L.Stone      a block: one of the gate's own, cream stone with a golden edge, made in any width
     L.Niche      a box: a place cut into the wall, dark, with a golden line round it
     L.Frame      a coloured line round a block or a box, with some light round it: right, wrong, a pair
     L.nine       a picture whose border keeps its width whatever the size (glows)
     L.flat       a plain picture            L.dashes   a dashed line round a box
     L.pictures   what is painted once: glow, box, disc, icon(name)
   The face of a block, a box and a frame are not pictures. A small shader works out every point from the shape, so that
   edges are crisp at any size and the grain is never stretched. Its colours are as they are on the screen (no light
   falls on them); only the sides of a block are lit. Lengths are board units. */
(function () {
  'use strict';
  var RM = window.RM, U = RM.util, T = RM.tex, L = RM.learn;
  var DEPTH = L.DEPTH = 0.3;                        // how thick a block is
  var FACE_Z = L.FACE_Z = DEPTH + 0.012;            // its face, when it stands on the wall
  var PAL = T.PAL.entrance;
  /* The two kinds of blocks. stone: the gate's; plate: a dark one, that only shows something (how many terms were found).
     high, low: its face above and below; rim, foot: its edge above and below; wide, lip: how much of the edge is seen round
     the face, and under it; line: a thin light line on the face, along its edge. */
  var SKIN = {
    stone: { high: '#fcf3dd', low: '#eedcb0', rim: '#f4dca8', foot: '#aa783e', wide: 0.078, lip: 0.125, line: 0.85, side: PAL.block },
    plate: { high: '#54331c', low: '#3a2010', rim: '#eec877', foot: '#a87735', wide: 0.045, lip: 0.06, line: 0, side: '#3a2110' }
  };

  /* ---------------- shapes ---------------- */
  /* A rounded box that can change its size and the round of its corners: only what lies between them stretches. */
  function boxGeo(d, r) {
    var g = new THREE.RoundedBoxGeometry(1, 1, d, 3, r), p = g.attributes.position, n = p.count, half = [0.5 - r, 0.5 - r, d / 2 - r];
    var s = new Float32Array(n * 3), off = new Float32Array(n * 3);
    for (var i = 0; i < n * 3; i++) { s[i] = Math.sign(p.array[i]) || 1; off[i] = (p.array[i] - s[i] * half[i % 3]) / r; }
    g.userData = { s: s, off: off };
    p.setUsage(THREE.DynamicDrawUsage);
    return g;
  }
  function sizeBox(g, w, h, r) {
    var q = g.userData, a = g.attributes.position.array;
    for (var i = 0; i < a.length; i += 3) { a[i] = q.s[i] * (w / 2 - r) + q.off[i] * r; a[i + 1] = q.s[i + 1] * (h / 2 - r) + q.off[i + 1] * r; }
    g.attributes.position.needsUpdate = true;
    g.computeBoundingSphere();
  }
  /* A flat picture whose border keeps its width whatever the size (a "nine-slice"). f: the border's share of the picture. */
  function nineGeo() {
    var g = new THREE.BufferGeometry(), idx = [];
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(48), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(48).map(function (_, i) { return i % 3 === 2 ? 1 : 0; }), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(32), 2).setUsage(THREE.DynamicDrawUsage));
    for (var r = 0; r < 3; r++) for (var c = 0; c < 3; c++) { var a = r * 4 + c; idx.push(a, a + 4, a + 1, a + 1, a + 4, a + 5); }
    g.setIndex(idx);
    return g;
  }
  L.sizeNine = function (g, w, h, c, f) {
    var p = g.attributes.position, uv = g.attributes.uv;
    c = Math.min(c, w / 2, h / 2);
    var xs = [-w / 2, -w / 2 + c, w / 2 - c, w / 2], ys = [h / 2, h / 2 - c, -h / 2 + c, -h / 2], us = [0, f, 1 - f, 1];
    for (var r = 0; r < 4; r++) for (var k = 0; k < 4; k++) { p.setXYZ(r * 4 + k, xs[k], ys[r], 0); uv.setXY(r * 4 + k, us[k], 1 - us[r]); }
    p.needsUpdate = uv.needsUpdate = true;
    g.computeBoundingSphere();
  };
  /* A dashed line round a box to drop something in. All dashes have the same length whatever the size of
     the box, and they lie evenly: one in the middle of each side. */
  L.dashes = function (w, h, r, wide) {
    var q = Math.PI * r / 2, a = w - 2 * r, b = h - 2 * r, all = 2 * (a + b) + 4 * q, n = 4 * Math.max(2, Math.round(all / 1.12)), step = all / n, len = step * 0.62, m = 4;
    // a point of the outline, s from the middle of the top side, clockwise, and which way is out
    function at(s) {
      s = ((s % all) + all) % all;
      if (s <= a / 2) return [s, h / 2, 0, 1];
      s -= a / 2;
      var parts = [[a, b, w / 2 - r, h / 2 - r, 0], [b, a, w / 2 - r, -h / 2 + r, 1], [a, b, -w / 2 + r, -h / 2 + r, 2], [b, a, -w / 2 + r, h / 2 - r, 3]];
      for (var i = 0; i < 4; i++) {
        var p = parts[i], turn = Math.PI / 2 - i * Math.PI / 2, t, side = p[1];
        if (s <= q) { t = turn - s / r; return [p[2] + Math.cos(t) * r, p[3] + Math.sin(t) * r, Math.cos(t), Math.sin(t)]; }
        s -= q; t = turn - Math.PI / 2;
        if (s <= side || i === 3) return [p[2] + Math.cos(t) * r + Math.sin(t) * s, p[3] + Math.sin(t) * r - Math.cos(t) * s, Math.cos(t), Math.sin(t)];
        s -= side;
      }
    }
    var pos = [], nor = [], uv = [], idx = [];
    for (var d = 0; d < n; d++) for (var j = 0; j <= m; j++) {
      var o = at(d * step + (j / m - 0.5) * len), k = pos.length / 3;
      pos.push(o[0] + o[2] * wide / 2, o[1] + o[3] * wide / 2, 0, o[0] - o[2] * wide / 2, o[1] - o[3] * wide / 2, 0);
      nor.push(0, 0, 1, 0, 0, 1); uv.push(j / m, 1, j / m, 0);
      if (j < m) idx.push(k, k + 1, k + 2, k + 2, k + 1, k + 3);
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    return g;
  };

  /* ---------------- pictures ---------------- */
  var tex = {};
  function make(id, w, h, draw) {
    if (tex[id]) return tex[id];
    var A = T.canvas(w, h); draw(A.ctx, w, h);
    return (tex[id] = T.toTex(A.c, { wrap: false }));
  }
  L.pictures = {
    glow: function () { return make('glow', 256, 256, function (c) { c.shadowColor = '#fff'; c.fillStyle = '#fff'; [46, 28].forEach(function (b) { c.shadowBlur = b; T.roundRect(c, 62, 62, 132, 132, 26); c.fill(); }); }); },
    box: function () { return make('box', 128, 128, function (c) { c.fillStyle = '#fff'; T.roundRect(c, 3, 3, 122, 122, 30); c.fill(); }); },
    dash: function () { return make('dash', 128, 32, function (c) { c.fillStyle = '#fff'; T.roundRect(c, 4, 4, 120, 24, 6); c.fill(); }); },      // one dash
    // the badge for a right answer
    disc: function () {
      return make('disc', 128, 128, function (c) {
        c.beginPath(); c.arc(64, 64, 57, 0, Math.PI * 2); c.fillStyle = '#0a3b33'; c.fill();
        c.beginPath(); c.arc(64, 64, 49, 0, Math.PI * 2); c.fillStyle = '#17977f'; c.fill();
        c.lineWidth = 5; c.strokeStyle = '#a5f7e2'; c.stroke();
      });
    },
    // the golden button of a box whose list can be opened
    knob: function () {
      return make('knob', 160, 160, function (c) {
        T.roundRect(c, 4, 8, 152, 148, 36); c.fillStyle = '#6e430f'; c.fill();
        var g = c.createLinearGradient(0, 6, 0, 140); g.addColorStop(0, '#ffeaa9'); g.addColorStop(0.45, '#f7cf74'); g.addColorStop(1, '#dc9b35');
        T.roundRect(c, 9, 6, 142, 136, 32); c.fillStyle = g; c.fill();
        c.lineWidth = 4; c.strokeStyle = 'rgba(255,250,224,.85)'; T.roundRect(c, 15, 12, 130, 124, 27); c.stroke();
      });
    },
    /* arrow: a list opens here; plus: something goes in here; tick */
    icon: function (name) {
      return make('icon-' + name, 128, 128, function (c) {
        c.fillStyle = 'rgba(255,255,255,0.004)'; c.fillRect(0, 0, 128, 128);
        c.strokeStyle = '#fff'; c.lineCap = 'round'; c.lineJoin = 'round';
        c.beginPath();
        if (name === 'arrow') { c.lineWidth = 15; c.moveTo(26, 44); c.lineTo(64, 84); c.lineTo(102, 44); }
        else if (name === 'plus') { c.lineWidth = 15; c.moveTo(64, 30); c.lineTo(64, 98); c.moveTo(30, 64); c.lineTo(98, 64); }
        else if (name === 'tick') { c.lineWidth = 19; c.moveTo(24, 68); c.lineTo(52, 96); c.lineTo(104, 34); }
        c.stroke();
      });
    }
  };

  var plane = L.plane = new THREE.PlaneGeometry(1, 1);
  L.flat = function (map, color, order) {
    var m = new THREE.Mesh(plane, new THREE.MeshBasicMaterial({ map: map, color: color, transparent: true, depthWrite: false, toneMapped: false, opacity: 0 }));
    m.renderOrder = order || 0;
    return m;
  };
  L.nine = function (map, color, order) { var m = L.flat(map, color, order); m.geometry = nineGeo(); return m; };

  /* ---------------- faces that are worked out ---------------- */
  // vP: a point of the face from its middle; uOut: how much larger than its shape it is painted; edge(): how far it is outside of the outline (inside: less than 0)
  var VS = 'uniform vec2 uSize; uniform float uOut; varying vec2 vP; void main() { vP = position.xy * ( uSize + uOut ); gl_Position = projectionMatrix * modelViewMatrix * vec4( vP, 0.0, 1.0 ); }';
  var EDGE = 'varying vec2 vP; uniform vec2 uSize; uniform float uR; uniform float uO; float edge() { vec2 d = abs( vP ) - uSize * 0.5 + uR; return length( max( d, 0.0 ) ) + min( max( d.x, d.y ), 0.0 ) - uR; } ';
  /* A block. Round its face its edge is seen, lit from the upper left, and more of it under the face, as if one looked at it
     a little from below. */
  var STONE = EDGE + [
    'uniform sampler2D map; uniform vec2 uAt; uniform vec2 uK; uniform float uShade; uniform float uLit; uniform vec3 uHigh; uniform vec3 uLow; uniform vec3 uRim; uniform vec3 uFoot; uniform vec3 uWide;',
    'void main() {',
    '  float m = dot( texture2D( map, vP * uK + uAt ).rgb, vec3( 0.4, 0.5, 0.1 ) ) / 0.57 - 1.0;',
    '  float d = edge(), px = fwidth( vP.x ) + 1e-4, cover = 1.0 - smoothstep( - px, 0.0, d );',
    '  if ( cover <= 0.0 ) discard;',
    // which way the nearest edge looks, and how much it is turned to the light (from the upper left)
    '  vec2 q = abs( vP ) - uSize * 0.5 + uR, n = sign( vP ) * ( q.x > 0.0 && q.y > 0.0 ? normalize( q ) : q.x > q.y ? vec2( 1.0, 0.0 ) : vec2( 0.0, 1.0 ) );',
    '  float up = dot( n, vec2( - 0.42, 0.91 ) ), high = vP.y / uSize.y + 0.5;',
    // the face: how far a point is outside of it
    '  float lift = ( uWide.y - uWide.x ) * 0.5, r = max( 0.03, uR - uWide.x );',
    '  vec2 p = abs( vP - vec2( 0.0, lift ) ) - uSize * 0.5 + vec2( uWide.x, uWide.x + lift ) + r;',
    '  float f = length( max( p, 0.0 ) ) + min( max( p.x, p.y ), 0.0 ) - r;',
    '  vec3 c = mix( uLow, uHigh, smoothstep( 0.0, 0.95, high ) ) * ( 1.0 + 0.035 * m );',
    '  c = mix( c, vec3( 0.995, 0.975, 0.905 ), uWide.z * smoothstep( - 0.040 - px, - 0.026, f ) );',
    '  vec3 e = mix( uFoot, uRim, smoothstep( - 0.85, 0.75, up ) ) * ( 1.0 + 0.06 * m ) * ( 1.05 - 0.14 * smoothstep( 0.0, uWide.y, up > 0.0 ? uWide.x - f : f ) );',
    '  c = mix( c, e, smoothstep( - px, 0.0, f ) );',
    '  c = mix( c, uFoot * 0.62, 0.42 * smoothstep( - 0.012 - px, - 0.004, d ) );',
    '  gl_FragColor = vec4( c * uShade + uLit * vec3( 0.07, 0.05, 0.0 ), cover * uO );',
    '}'].join('\n');
  /* A box: cut into the wall. Its upper edge throws a shadow into it, a little light catches its lower one. */
  var NICHE = EDGE + [
    'uniform vec3 uHigh; uniform vec3 uLow; uniform vec3 uLine; uniform float uW; uniform float uLit;',
    'void main() {',
    '  float d = edge(), px = fwidth( d ) + 1e-4, cover = 1.0 - smoothstep( - px, 0.0, d );',
    '  if ( cover <= 0.0 ) discard;',
    '  vec2 q = abs( vP ) - uSize * 0.5 + uR, n = sign( vP ) * ( q.x > 0.0 && q.y > 0.0 ? normalize( q ) : q.x > q.y ? vec2( 1.0, 0.0 ) : vec2( 0.0, 1.0 ) );',
    '  float up = dot( n, vec2( - 0.42, 0.91 ) ), in_ = - d - uW;',
    '  vec3 c = mix( uLow, uHigh, smoothstep( 0.0, 1.0, vP.y / uSize.y + 0.5 ) );',
    '  c *= 1.0 - max( up, 0.0 ) * 0.62 * exp( - max( in_, 0.0 ) / 0.10 );',
    '  c += max( - up, 0.0 ) * vec3( 0.20, 0.12, 0.04 ) * exp( - max( in_, 0.0 ) / 0.035 );',
    '  c += uLit * vec3( 0.16, 0.10, 0.03 );',
    '  vec3 l = uLine * mix( 0.80, 1.12, smoothstep( - 0.7, 0.7, up ) );',
    '  if ( uW > 0.0 ) { c = mix( c, l, smoothstep( - uW - px, - uW, d ) ); c = mix( c, uHigh * 0.7, 0.75 * smoothstep( - 0.014 - px, - 0.010, d ) ); }',
    '  gl_FragColor = vec4( c, cover * uO );',
    '}'].join('\n');
  var FRAME = EDGE + [
    'uniform vec3 uColor; uniform float uW; uniform float uGlow;',
    'void main() {',
    '  float d = edge(), px = fwidth( d ) + 1e-4;',
    '  float line = smoothstep( - uW - px, - uW, d ) * ( 1.0 - smoothstep( 0.0, px, d ) );',
    '  float light = uGlow * ( d > 0.0 ? 0.62 * exp( - d / 0.075 ) * smoothstep( 0.35, 0.2, d ) : 0.5 * exp( ( d + uW ) / 0.05 ) );',
    '  gl_FragColor = vec4( uColor, max( line, light ) * uO );',
    '}'].join('\n');
  function face(fs, more) {
    var u = { uSize: { value: new THREE.Vector2(1, 1) }, uOut: { value: 0.04 }, uR: { value: 0.05 }, uO: { value: 1 }, uLit: { value: 0 } };
    for (var k in more) u[k] = { value: more[k] };
    var m = new THREE.Mesh(plane, new THREE.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: fs, transparent: true, toneMapped: false, extensions: { derivatives: true } }));
    m.frustumCulled = false;                         // (its size is known only to the shader)
    m.u = u;
    return m;
  }
  /* A colour as it is on the screen. */
  function shown(hex) { var n = parseInt(hex.slice(1), 16); return new THREE.Vector3((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255); }

  /* ---------------- a block of stone ---------------- */
  var GATE_ROUND = 0.085;
  /* The round of a corner: a small block has a smaller one. */
  L.round = function (w, h) { return Math.min(0.28, Math.min(w, h) * 0.15); };
  /* seed: any text; blocks with the same one are the same piece of stone. skin: stone or plate. */
  function Stone(parent, seed, skin) {
    var n = 0, k = SKIN[skin || 'stone']; String(seed).split('').forEach(function (c) { n = (n * 31 + c.charCodeAt(0)) % 9973; });
    this.side = new THREE.Color(k.side);
    this.bm = new THREE.MeshStandardMaterial({ color: this.side, roughness: 0.85, emissive: '#ffd98a', emissiveIntensity: 0 });
    this.body = new THREE.Mesh(boxGeo(DEPTH, 0.05), this.bm);
    this.body.position.z = DEPTH / 2;
    this.at = [U.hash2(n, 3, 5), U.hash2(n, 7, 11)];                 // which piece of the stone it is
    this.face = face(STONE, { map: L.pictures.stone, uAt: new THREE.Vector2(), uK: new THREE.Vector2(), uShade: 1, uHigh: shown(k.high), uLow: shown(k.low), uRim: shown(k.rim), uFoot: shown(k.foot), uWide: new THREE.Vector3(k.wide, k.lip, k.line) });
    this.face.position.z = FACE_Z; this.face.renderOrder = 1;
    this.light = null;                               // the gate's face over it
    parent.add(this.body, this.face);
  }
  var S = Stone.prototype;
  /* gate: 0 (a stone of the lesson) to 1 (one of the gate, in the light that falls on it there) */
  S.size = function (w, h, gate) {
    if (this.w === w && this.h === h && this.gate === gate) return;
    this.w = w; this.h = h; this.gate = gate;
    var r = this.r = Math.min(U.lerp(L.round(w, h), GATE_ROUND, gate), w / 2, h / 2), u = this.face.u, thin = 0.2 * (1 - gate);
    sizeBox(this.body.geometry, w - thin, h - thin, r);          // (on the wall of the lesson it is seen straight from the front: its sides do not show beside its face)
    u.uSize.value.set(w, h); u.uR.value = r;
    // the picture of the stone is 5 x 1.25; a block that is larger than that gets a coarser grain, not the same piece twice
    var k = Math.min(0.2, 0.99 / w, 0.99 / (4 * h)), kw = w * k / 2, kh = 4 * h * k / 2;
    u.uK.value.set(k, 4 * k); u.uAt.value.set(U.lerp(kw, 1 - kw, this.at[0]), U.lerp(kh, 1 - kh, this.at[1]));
    if (gate > 0 && !this.light) this.light = gateFace(this.face.parent);
    if (this.light) { this.light.visible = gate > 0; this.light.material.opacity = gate; if (gate > 0) sizeGate(this.light.geometry, w * 0.985, h * 0.975); }
  };
  /* shade: 1 as it is, less: darker; lit: how much light is in it; o: less than 1: the wall is seen through its face (its
     body, which is hidden behind that anyway, is then left out) */
  S.paint = function (shade, lit, o) {
    this.body.visible = o > 0.999;
    this.bm.color.copy(this.side).multiplyScalar(shade); this.bm.emissiveIntensity = 0.5 * lit;
    var u = this.face.u; u.uShade.value = shade; u.uLit.value = lit; u.uO.value = o;
    if (this.light) { this.light.material.color.setRGB(shade, shade, shade); this.light.material.emissiveIntensity = 0.34 * shade + 0.2 * lit; }
  };
  S.show = function (on) { this.body.visible = this.face.visible = on; };
  /* How high it stands: 0 on the wall, less: sunk into it. */
  S.lift = function (z) { this.body.position.z = DEPTH / 2 + z; this.face.position.z = FACE_Z + z; };
  L.Stone = Stone;

  /* The face of a block of the gate (T.tileFace), painted long: its two ends keep their shape, and the grain between
     them is not stretched. The light of the scene falls on it, as it does at the gate. */
  var GW = 1400, GH = 360, END = 70;
  function gateTex() {
    return make('gate', GW, GH, function (c, w, h) {
      var bare = T.tileFace('x', 'entrance', 'normal', false, true).image, bw = bare.width, bh = bare.height, end = 120, step = bw - 2 * end;
      c.drawImage(bare, 0, 0, end, bh, 0, 0, end, h);
      // the middle is laid piece by piece, every second one mirrored, so that no seam shows
      for (var x = end, i = 0; x < w - end; x += step, i++) {
        var ww = Math.min(step, w - end - x);
        c.save();
        if (i % 2) { c.translate(x + ww, 0); c.scale(-1, 1); c.drawImage(bare, end + step - ww, 0, ww, bh, 0, 0, ww, h); } else c.drawImage(bare, end, 0, ww, bh, x, 0, ww, h);
        c.restore();
      }
      c.drawImage(bare, bw - end, 0, end, bh, w - end, 0, end, h);
    });
  }
  function gateFace(parent) {
    var g = new THREE.BufferGeometry(), idx = [], map = gateTex();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(36), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(36).map(function (_, i) { return i % 3 === 2 ? 1 : 0; }), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(24), 2).setUsage(THREE.DynamicDrawUsage));
    for (var i = 0; i < 3; i++) idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3);
    g.setIndex(idx);
    var m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: map, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: 0.34, transparent: true, roughness: 0.66 }));
    m.position.z = FACE_Z + 0.003; m.renderOrder = 1.5; parent.add(m);
    return m;
  }
  function sizeGate(g, w, h) {
    var p = g.attributes.position, uv = g.attributes.uv, k = h / GH, e = Math.min(END * k, w / 2), mid = Math.min(GW - 2 * END, Math.max(1, (w - 2 * e) / k));
    [[-w / 2, -w / 2 + e, 0, END], [-w / 2 + e, w / 2 - e, END, END + mid], [w / 2 - e, w / 2, GW - END, GW]].forEach(function (c, i) {
      [[c[0], h / 2, c[2], 1], [c[0], -h / 2, c[2], 0], [c[1], h / 2, c[3], 1], [c[1], -h / 2, c[3], 0]].forEach(function (v, j) { p.setXYZ(i * 4 + j, v[0], v[1], 0); uv.setXY(i * 4 + j, v[2] / GW, v[3]); });
    });
    p.needsUpdate = uv.needsUpdate = true;
    g.computeBoundingSphere();
  }

  /* ---------------- a box, cut into the wall ----------------
     o: { high, low: its ground above and below, line: the line round it (none: no line), wide: how wide that is } */
  L.Niche = function (o) {
    var m = face(NICHE, { uHigh: shown(o.high), uLow: shown(o.low), uLine: shown(o.line || o.low), uW: o.line ? o.wide : 0 });
    m.size = function (w, h) { m.u.uSize.value.set(w, h); m.u.uR.value = L.round(w, h) + 0.02; };
    return m;
  };

  /* ---------------- a coloured line round a block or a box ---------------- */
  L.Frame = function (color, order) {
    var m = face(FRAME, { uColor: shown(color), uW: 0.055, uGlow: 1 });
    m.u.uOut.value = 0.7; m.material.depthWrite = false; m.renderOrder = order || 0;
    m.size = function (w, h, r) { m.u.uSize.value.set(w, h); m.u.uR.value = r; };
    m.tint = function (c) { m.u.uColor.value.copy(shown(c)); };
    /* o: how much of it is seen, light: how much light is round the line */
    m.paint = function (o, light) { m.u.uO.value = o; m.u.uGlow.value = light; m.visible = o > 0.01; };
    return m;
  };

  /* One of each, never seen: what the graphics card has worked out for them stays there while no block is on the wall. */
  L.samples = function () {
    var g = new THREE.Group(), s = new Stone(g, 'sample');
    s.size(1, 1, 1); s.paint(1, 0, 1);
    g.add(L.Niche({ high: '#000000', low: '#000000' }), L.Frame('#ffffff'), L.flat(L.pictures.box(), '#ffffff', 0));
    g.visible = false; g.name = 'samples';
    return g;
  };
})();
