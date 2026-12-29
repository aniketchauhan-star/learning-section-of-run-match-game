/* Rune Match 3D: particles and glows. Two point systems (additive sparkles and soft dust),
   glow sprites, shader flames, beams of light, energy orbs that fly along a path, and drifting
   ambient motes. */
(function () {
  'use strict';
  var RM = window.RM;
  var U = RM.util;
  var FX = RM.fx = {};

  var VERT = [
    'attribute float size;', 'attribute float alpha;', 'attribute vec3 tint;', 'attribute float spin;',
    'uniform float uScale;', 'varying float vA;', 'varying vec3 vC;', 'varying float vSpin;',
    'void main(){', ' vA = alpha; vC = tint; vSpin = spin;',
    ' vec4 mv = modelViewMatrix * vec4(position, 1.0);',
    ' gl_PointSize = size * uScale / max(0.1, -mv.z);',
    ' gl_Position = projectionMatrix * mv;', '}'
  ].join('\n');
  var FRAG = [
    'uniform sampler2D map;', 'varying float vA;', 'varying vec3 vC;', 'varying float vSpin;',
    'void main(){',
    ' vec2 p = gl_PointCoord - 0.5; float c = cos(vSpin), s = sin(vSpin);',
    ' p = vec2(c * p.x - s * p.y, s * p.x + c * p.y) + 0.5;',
    ' vec4 t = texture2D(map, p);',
    ' gl_FragColor = vec4(vC * t.rgb, t.a * vA);',
    ' if (gl_FragColor.a < 0.004) discard;',
    ' gl_FragColor = linearToOutputTexel(gl_FragColor);', '}'
  ].join('\n');

  function System(max, tex, additive) {
    this.max = max;
    var g = this.geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 3);
    this.alpha = new Float32Array(max); this.size = new Float32Array(max); this.spinA = new Float32Array(max);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('tint', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('spin', new THREE.BufferAttribute(this.spinA, 1).setUsage(THREE.DynamicDrawUsage));
    g.setDrawRange(0, 0);
    this.mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: tex }, uScale: { value: 500 } },
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, toneMapped: false
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = additive ? 20 : 19;
    this.p = [];
  }
  System.prototype.add = function (o) {
    if (this.p.length >= this.max) this.p.shift();
    this.p.push(o);
  };
  System.prototype.update = function (dt) {
    var list = this.p, n = 0;
    for (var i = 0; i < list.length; i++) {
      var q = list[i];
      q.age += dt;
      if (q.age >= q.life) continue;
      if (q.delay && q.age < q.delay) { list[n++] = q; continue; }
      var dr = Math.exp(-q.drag * dt);
      q.vx *= dr; q.vy = q.vy * dr + q.g * dt; q.vz *= dr;
      if (q.flutter) { q.vx += Math.sin(q.age * 6 + q.seed) * q.flutter * dt; q.vz += Math.cos(q.age * 5 + q.seed) * q.flutter * dt; }
      q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
      if (q.floor !== undefined && q.y < q.floor) { q.y = q.floor; q.vy *= -0.3; q.vx *= 0.6; q.vz *= 0.6; }
      q.rot += q.spin * dt;
      list[n++] = q;
    }
    list.length = n;
    var pos = this.pos, col = this.col, al = this.alpha, sz = this.size, sp = this.spinA;
    for (var j = 0; j < n; j++) {
      var p = list[j], k = U.clamp((p.age - (p.delay || 0)) / (p.life - (p.delay || 0)), 0, 1);
      pos[j * 3] = p.x; pos[j * 3 + 1] = p.y; pos[j * 3 + 2] = p.z;
      var cr = p.r + (p.r2 - p.r) * k, cg = p.gc + (p.g2 - p.gc) * k, cb = p.b + (p.b2 - p.b) * k;
      col[j * 3] = cr; col[j * 3 + 1] = cg; col[j * 3 + 2] = cb;
      var fadeIn = U.clamp(k / 0.12, 0, 1), fadeOut = 1 - U.smoothstep(p.fade, 1, k);
      al[j] = (p.age < (p.delay || 0)) ? 0 : p.a * fadeIn * fadeOut;
      sz[j] = p.s0 + (p.s1 - p.s0) * k;
      sp[j] = p.rot;
    }
    this.geo.setDrawRange(0, n);
    ['position', 'tint', 'alpha', 'size', 'spin'].forEach(function (a) { this.geo.attributes[a].needsUpdate = true; }, this);
  };

  var tmpC = new THREE.Color(), tmpC2 = new THREE.Color();
  function spawn(sys, o) {
    var count = o.count || 10;
    var c1 = tmpC.set(o.color || '#ffffff'), r = c1.r, g = c1.g, b = c1.b;
    var c2 = tmpC2.set(o.color2 || o.color || '#ffffff'), r2 = c2.r, g2 = c2.g, b2 = c2.b;
    for (var i = 0; i < count; i++) {
      var sp = o.spread || 0, sv = o.velSpread !== undefined ? o.velSpread : 1;
      var dir = o.dir || { x: 0, y: 1, z: 0 };
      var spd = (o.speed ? U.rand(o.speed[0], o.speed[1]) : 1);
      var rx = (Math.random() - 0.5) * 2, ry = (Math.random() - 0.5) * 2, rz = (Math.random() - 0.5) * 2;
      var life = o.life ? U.rand(o.life[0], o.life[1]) : 1;
      var s = o.size ? U.rand(o.size[0], o.size[1]) : 0.2;
      var box = o.box || null;
      sys.add({
        x: o.pos.x + (box ? (Math.random() - 0.5) * box.x : rx * sp), y: o.pos.y + (box ? (Math.random() - 0.5) * box.y : ry * sp), z: o.pos.z + (box ? (Math.random() - 0.5) * box.z : rz * sp * (o.flatZ ? 0.2 : 1)),
        vx: (dir.x + rx * sv) * spd, vy: (dir.y + ry * sv) * spd, vz: (dir.z + rz * sv * (o.flatZ ? 0.3 : 1)) * spd,
        g: o.gravity === undefined ? -2 : o.gravity, drag: o.drag === undefined ? 1.5 : o.drag,
        age: 0, life: life, delay: o.delay ? U.rand(0, o.delay) : 0,
        s0: s, s1: s * (o.sizeEnd === undefined ? 0.2 : o.sizeEnd),
        r: r, gc: g, b: b, r2: r2, g2: g2, b2: b2, a: o.alpha === undefined ? 1 : o.alpha,
        fade: o.fade === undefined ? 0.55 : o.fade, rot: Math.random() * 6.28, spin: o.spin ? (Math.random() - 0.5) * o.spin : 0,
        flutter: o.flutter || 0, seed: Math.random() * 10, floor: o.floor
      });
    }
  }

  FX.init = function (scene, renderer) {
    FX.scene = scene;
    FX.sparks = new System(1600, RM.tex.star(), true);
    FX.glows = new System(900, RM.tex.glow(true), true);
    FX.dustSys = new System(900, RM.tex.glow(true), false);
    FX.confettiSys = new System(500, confettiTex(), false);
    [FX.sparks, FX.glows, FX.dustSys, FX.confettiSys].forEach(function (s) { scene.add(s.points); });
    FX.orbs = [];
    FX.renderer = renderer;
  };

  function confettiTex() {
    var A = RM.tex.canvas(32, 32);
    A.ctx.fillStyle = '#fff'; A.ctx.fillRect(8, 3, 16, 26);
    return RM.tex.toTex(A.c, { wrap: false });
  }

  /* ---------------- fire ----------------
     A flame is one upright card that turns to the camera; its tongues are drawn in the shader, so
     every fire in the game (torches, braziers, the fire jets) burns differently and never repeats.
     The card's origin is at its foot: scale it to (width, height, 1). uK 0..1 is its strength. */
  FX.time = { value: 0 };
  var FLAME_VS = [
    'varying vec2 vUv;',
    'void main() {',
    '\tvUv = uv;',
    '\tvec4 o = modelViewMatrix * vec4( 0.0, 0.0, 0.0, 1.0 );',
    '\tfloat sx = length( modelMatrix[ 0 ].xyz ); float sy = length( modelMatrix[ 1 ].xyz );',
    '\tvec3 up = normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz );',
    '\tvec3 right = normalize( cross( up, vec3( 0.0, 0.0, 1.0 ) ) );',
    '\to.xyz += right * position.x * sx + up * position.y * sy;',
    '\tgl_Position = projectionMatrix * o;',
    '}'
  ].join('\n');
  var FLAME_FS = [
    'uniform float uT; uniform float uSeed; uniform float uK; uniform vec3 uLow; uniform vec3 uMid; uniform vec3 uTop; varying vec2 vUv;',
    'float h2( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }',
    'float n2( vec2 p ) { vec2 i = floor( p ); vec2 f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );',
    '\treturn mix( mix( h2( i ), h2( i + vec2( 1.0, 0.0 ) ), f.x ), mix( h2( i + vec2( 0.0, 1.0 ) ), h2( i + vec2( 1.0, 1.0 ) ), f.x ), f.y ); }',
    'void main() {',
    '\tfloat y = vUv.y; float x = vUv.x * 2.0 - 1.0; float t = uT + uSeed * 7.0;',
    '\tfloat a = n2( vec2( x * 1.3 + uSeed, y * 2.1 - t * 2.3 ) ) - 0.5;',
    '\tfloat b = n2( vec2( x * 3.1 - uSeed, y * 4.2 - t * 4.1 ) ) - 0.5;',
    '\tfloat c = n2( vec2( x * 6.5 + uSeed * 3.0, y * 7.5 - t * 6.4 ) ) - 0.5;',
    '\tx += ( a * 0.95 + b * 0.42 ) * y + sin( t * 2.7 ) * 0.08 * y;',
    '\tfloat w = 0.66 * pow( 1.0 - y, 0.72 ) * smoothstep( -0.04, 0.17, y ) + 0.015;',
    '\tfloat d = abs( x ) / w;',
    '\tfloat body = 1.0 - smoothstep( 0.62, 1.02 + 0.25 * c, d );',
    '\tfloat top = smoothstep( 0.0, 0.34, 1.0 - y + b * 0.85 + c * 0.35 - 0.16 );',
    '\tfloat f = clamp( body * top, 0.0, 1.0 );',
    '\tfloat hot = clamp( ( 1.0 - smoothstep( 0.0, 0.72, d ) ) * ( 1.0 - smoothstep( 0.12, 0.74, y + b * 0.3 ) ), 0.0, 1.0 );',
    '\tvec3 col = mix( uLow, uMid, smoothstep( 0.05, 0.85, f * ( 1.05 - y * 0.6 ) ) ); col = mix( col, uTop, hot );',
    '\tf *= uK;',
    '\tgl_FragColor = vec4( col * f, f * 0.86 );',
    '}'
  ].join('\n');
  var flameGeo = null, flameSeed = 0;
  FX.flame = function (w, h, o) {
    o = o || {};
    if (!flameGeo) { flameGeo = new THREE.PlaneGeometry(1, 1); flameGeo.translate(0, 0.5, 0); }
    flameSeed += 0.618;
    var m = new THREE.ShaderMaterial({ vertexShader: FLAME_VS, fragmentShader: FLAME_FS, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide,
      uniforms: { uT: FX.time, uSeed: { value: flameSeed % 5 }, uK: { value: 1 }, uLow: { value: new THREE.Vector3().fromArray(o.low || [0.93, 0.16, 0.02]) }, uMid: { value: new THREE.Vector3().fromArray(o.mid || [1, 0.56, 0.1]) }, uTop: { value: new THREE.Vector3().fromArray(o.top || [1, 0.94, 0.66]) } },
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
    var me = new THREE.Mesh(flameGeo, m);
    me.scale.set(w, h, 1); me.renderOrder = 14; me.castShadow = me.receiveShadow = false;
    me.userData.live = true;
    return me;
  };

  FX.setScale = function (camera, height) {
    var s = height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
    [FX.sparks, FX.glows, FX.dustSys, FX.confettiSys].forEach(function (sys) { sys.mat.uniforms.uScale.value = s; });
  };

  FX.update = function (dt) {
    FX.time.value += dt;
    FX.sparks.update(dt); FX.glows.update(dt); FX.dustSys.update(dt); FX.confettiSys.update(dt);
    for (var i = 0; i < FX.orbs.length; i++) {
      var o = FX.orbs[i];
      o.t += dt;
      var k = U.clamp(o.t / o.dur, 0, 1), e = RM.ease.inOutSine(k);
      o.curve.getPoint(e, o.sprite.position);
      o.sprite.scale.setScalar(o.size * (1 + Math.sin(o.t * 30) * 0.12));
      if (Math.random() < 0.9) spawn(FX.sparks, { pos: o.sprite.position, count: 1, spread: 0.06, speed: [0.1, 0.5], life: [0.3, 0.6], size: [o.size * 0.25, o.size * 0.45], color: o.color, gravity: 0, drag: 3 });
      if (k >= 1) { FX.scene.remove(o.sprite); FX.orbs.splice(i--, 1); if (o.done) o.done(); }
    }
  };

  FX.sparkle = function (pos, o) {
    spawn(FX.sparks, Object.assign({ pos: pos, count: 24, spread: 0.25, speed: [1.2, 3.2], life: [0.5, 1.0], size: [0.12, 0.3], color: '#fff3b0', color2: '#ffb347', gravity: -1.5, drag: 2.2, spin: 6 }, o || {}));
  };
  FX.glowBurst = function (pos, o) {
    spawn(FX.glows, Object.assign({ pos: pos, count: 10, spread: 0.2, speed: [0.3, 1.2], life: [0.4, 0.9], size: [0.4, 0.9], color: '#ffe8a0', gravity: 0.4, drag: 2, alpha: 0.7 }, o || {}));
  };
  FX.dust = function (pos, o) {
    spawn(FX.dustSys, Object.assign({ pos: pos, count: 14, spread: 0.25, speed: [0.4, 1.4], life: [0.7, 1.4], size: [0.35, 0.8], sizeEnd: 1.8, color: '#cdb08a', color2: '#a58c6c', gravity: 0.25, drag: 2.5, alpha: 0.55, dir: { x: 0, y: 0.6, z: 0 }, fade: 0.3 }, o || {}));
  };
  FX.splash = function (pos, o) {
    spawn(FX.sparks, Object.assign({ pos: pos, count: 30, spread: 0.3, speed: [2, 4.5], life: [0.5, 0.9], size: [0.08, 0.2], color: '#dff6ff', color2: '#7fc6ff', gravity: -9, drag: 0.6, dir: { x: 0, y: 1.4, z: 0 } }, o || {}));
    spawn(FX.dustSys, { pos: pos, count: 10, spread: 0.4, speed: [0.3, 1], life: [0.8, 1.4], size: [0.6, 1.2], sizeEnd: 2, color: '#e9f8ff', gravity: 0.3, alpha: 0.4 });
  };
  FX.confetti = function (pos, o) {
    var colors = ['#f6c343', '#e85d4a', '#2bb3a3', '#fdf3d7', '#7cc4ff', '#ff9f43'];
    for (var i = 0; i < colors.length; i++) {
      spawn(FX.confettiSys, Object.assign({ pos: pos, count: 18, spread: 0.6, speed: [2.5, 6], life: [2.2, 3.6], size: [0.12, 0.2], sizeEnd: 1, color: colors[i], gravity: -3.2, drag: 1.2, dir: { x: 0, y: 1.6, z: 0.2 }, spin: 14, flutter: 3, fade: 0.8 }, o || {}));
    }
  };
  FX.emit = function (kind, o) { spawn(kind === 'dust' ? FX.dustSys : kind === 'glow' ? FX.glows : FX.sparks, o); };

  FX.glowSprite = function (color, size, opacity, soft) {
    var m = new THREE.SpriteMaterial({ map: RM.tex.glow(soft !== false), color: color, transparent: true, opacity: opacity === undefined ? 1 : opacity, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
    var s = new THREE.Sprite(m);
    s.scale.setScalar(size || 1);
    s.renderOrder = 15;
    return s;
  };

  /* A bright orb that travels along points (array of Vector3) and leaves sparkles. */
  FX.orb = function (points, dur, o) {
    o = o || {};
    return new Promise(function (resolve) {
      var curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
      var sprite = FX.glowSprite(o.color || '#ffe9a6', o.size || 0.8, 1, false);
      sprite.position.copy(points[0]);
      FX.scene.add(sprite);
      FX.orbs.push({ sprite: sprite, curve: curve, t: 0, dur: dur, size: o.size || 0.8, color: o.color || '#ffe9a6', done: resolve });
    });
  };

  /* ---------------- rays ----------------
     A beam of light that shoots from a to b on a slight curve and, once it has arrived, runs out
     from its foot. It is a tube that is brightest where it faces the viewer, so it looks like
     light and not like a pipe. The promise resolves when the head of the beam arrives. */
  var RAY_VS = 'uniform float uR; varying float vU; varying float vN;\nvoid main() { vU = uv.x; vec3 p = position + normal * uR * ( mix( 1.0, 0.45, uv.x ) - 1.0 ); vec4 mv = modelViewMatrix * vec4( p, 1.0 );\n' +
    '\tvN = abs( dot( normalize( normalMatrix * normal ), normalize( -mv.xyz ) ) ); gl_Position = projectionMatrix * mv; }';
  var RAY_FS = 'uniform float uHead; uniform float uTail; uniform float uT; uniform vec3 uC; varying float vU; varying float vN;\nvoid main() {\n' +
    '\tfloat a = smoothstep( uTail - 0.12, uTail + 0.16, vU ) * ( 1.0 - smoothstep( uHead - 0.05, uHead, vU ) );\n' +
    '\tfloat glow = pow( vN, 2.0 ) * 0.7; float core = smoothstep( 0.86, 1.0, vN );\n' +
    '\tfloat run = 0.82 + 0.18 * sin( vU * 34.0 - uT * 26.0 );\n' +
    '\tgl_FragColor = vec4( mix( uC, vec3( 1.0, 0.97, 0.86 ), core ) * ( glow + core * 0.85 ) * run * a, 1.0 ); gl_FragColor = linearToOutputTexel( gl_FragColor ); }';
  FX.ray = function (a, b, o) {
    o = o || {};
    var mid = a.clone().lerp(b, 0.42), R = o.radius || 0.17, reach = o.reach || 0.75, fade = o.fade || 0.6;
    mid.x += o.bend || 0; mid.z = Math.max(a.z, b.z) + (o.lift === undefined ? 0.6 : o.lift);
    var curve = new THREE.QuadraticBezierCurve3(a.clone(), mid, b.clone()), c = new THREE.Color(o.color || '#ffa826');
    var m = new THREE.ShaderMaterial({ vertexShader: RAY_VS, fragmentShader: RAY_FS, transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending,
      uniforms: { uR: { value: R }, uHead: { value: 0 }, uTail: { value: -0.2 }, uT: FX.time, uC: { value: new THREE.Vector3(c.r, c.g, c.b) } } });
    var me = new THREE.Mesh(new THREE.TubeGeometry(curve, 40, R, 12, false), m), head = FX.glowSprite('#ffd27a', 0.8, 0.9, false), at = new THREE.Vector3();
    me.frustumCulled = false; me.renderOrder = 16; head.renderOrder = 17;
    FX.scene.add(me); FX.scene.add(head); head.position.copy(a);
    function gone() { FX.scene.remove(me); FX.scene.remove(head); me.geometry.dispose(); m.dispose(); head.material.dispose(); }
    return RM.tween(reach, function (k) {
      m.uniforms.uHead.value = k * 1.06;
      curve.getPoint(k, at); head.position.copy(at);
      spawn(FX.sparks, { pos: at, count: 2, spread: 0.12, speed: [0.2, 0.9], life: [0.35, 0.8], size: [0.12, 0.3], color: '#fff0b0', color2: '#ffb347', gravity: -0.6, drag: 2.5, spin: 5 });
    }, RM.ease.inOutSine).then(function () {
      RM.tween(fade, function (k) { m.uniforms.uTail.value = -0.2 + k * 1.4; head.material.opacity = 0.9 * (1 - k); }, RM.ease.inQuad).then(gone);
    });
  };

  /* Light that breaks out round a point, turning a little as it fades. */
  var burstTex = null;
  function sunburst() {
    if (burstTex) return burstTex;
    var A = RM.tex.canvas(256, 256), ctx = A.ctx;
    ctx.translate(128, 128);
    for (var i = 0; i < 18; i++) {
      var long = i % 3 === 0 ? 126 : i % 3 === 1 ? 84 : 104, w = i % 3 === 0 ? 0.085 : 0.055, g = ctx.createRadialGradient(0, 0, 6, 0, 0, long);
      g.addColorStop(0, 'rgba(255,255,255,0.85)'); g.addColorStop(0.45, 'rgba(255,255,255,0.32)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, long, i * Math.PI / 9 - w, i * Math.PI / 9 + w); ctx.closePath(); ctx.fill();
    }
    return (burstTex = RM.tex.toTex(A.c, { wrap: false }));
  }
  FX.sunburst = function (pos, size, dur, color) {
    var s = FX.glowSprite(color || '#ffd873', 0.1, 0);
    s.material.map = sunburst(); s.position.copy(pos); FX.scene.add(s);
    return RM.tween(dur, function (k) {
      s.scale.setScalar(size * (0.25 + 0.75 * RM.ease.outCubic(k)));
      s.material.rotation = k * 0.5;
      s.material.opacity = Math.min(1, k * 9) * (1 - U.smoothstep(0.25, 1, k));
    }, RM.ease.linear).then(function () { FX.scene.remove(s); s.material.dispose(); });
  };

  /* Drifting motes (fireflies, dust in light, cave spores, gold flecks) inside a box. */
  FX.Motes = function (o) {
    var n = o.count || 60, geo = new THREE.BufferGeometry(), pos = new Float32Array(n * 3), col = new Float32Array(n * 3), al = new Float32Array(n), sz = new Float32Array(n), sp = new Float32Array(n);
    var c = new THREE.Color(o.color || '#ffffff');
    this.data = [];
    for (var i = 0; i < n; i++) {
      var d = { x: o.min.x + Math.random() * (o.max.x - o.min.x), y: o.min.y + Math.random() * (o.max.y - o.min.y), z: o.min.z + Math.random() * (o.max.z - o.min.z), ph: Math.random() * 10, sp: 0.4 + Math.random() };
      this.data.push(d);
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
      sz[i] = U.rand(o.size[0], o.size[1]); al[i] = 0;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('tint', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('alpha', new THREE.BufferAttribute(al, 1));
    geo.setAttribute('size', new THREE.BufferAttribute(sz, 1));
    geo.setAttribute('spin', new THREE.BufferAttribute(sp, 1));
    var mat = FX.glows.mat.clone();
    mat.uniforms = { map: { value: RM.tex.glow(o.soft !== false) }, uScale: FX.glows.mat.uniforms.uScale };
    if (!o.additive && o.additive !== undefined) mat.blending = THREE.NormalBlending;
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    this.o = o; this.geo = geo; this.pos = pos; this.al = al;
  };
  FX.Motes.prototype.update = function (dt, t) {
    var o = this.o, d = this.data, pos = this.pos, al = this.al;
    for (var i = 0; i < d.length; i++) {
      var q = d[i];
      q.x += Math.sin(t * 0.3 * q.sp + q.ph) * dt * (o.wander || 0.3) + (o.drift ? o.drift.x * dt : 0);
      q.y += Math.cos(t * 0.4 * q.sp + q.ph * 1.3) * dt * (o.wander || 0.3) + (o.drift ? o.drift.y * dt * q.sp : 0);
      q.z += Math.sin(t * 0.25 * q.sp + q.ph * 0.7) * dt * (o.wander || 0.3);
      if (q.y > o.max.y) q.y = o.min.y; if (q.y < o.min.y) q.y = o.max.y;
      if (q.x > o.max.x) q.x = o.min.x; if (q.x < o.min.x) q.x = o.max.x;
      pos[i * 3] = q.x; pos[i * 3 + 1] = q.y; pos[i * 3 + 2] = q.z;
      var tw = o.twinkle ? (0.5 + 0.5 * Math.sin(t * (1.5 + q.sp * 2) + q.ph * 5)) : 1;
      al[i] = (o.alpha || 0.8) * tw;
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.alpha.needsUpdate = true;
  };
})();
