/* Rune Match learning section: the overlay the lesson's wall stands on.
   The gate's scene (its own scene and camera, js/main.js) goes out of focus and dark, and the wall comes in front
   of it, over the whole screen as on the storyboard's pages, with a camera and light of its own. While the lesson is
   on nothing but the wall is drawn, so that a slow phone keeps up. How the one becomes the other:
   js/learn/transition.js.

     O.k      how far the gate's scene has gone out of focus, 0 to 1
     O.z      how far we have gone towards it, 0 to 1
     O.wave   { x, y, r, e }: the ring of light that spreads over the still picture and takes it out of
              focus: its middle (0 to 1 of the screen, from the lower left), its radius (in heights of the
              screen) and its strength; null: there is none
     O.at     how far the wall, its golden line and the frieze are in their place (Board.pose in js/learn/board.js)
     O.head   where the face and its scroll are; header() sends them there
   Lengths are board units; (0, 0) is the middle of the screen, the wall is the plane z = 0. */
(function () {
  'use strict';
  var RM = window.RM, U = RM.util, T = RM.tex, L = RM.learn, M = RM.motion, V3 = THREE.Vector3;

  /* ---------------- the scene behind, out of focus ---------------- */
  var VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }';
  // darkened, and more so towards the edges; ZOOM is how much larger the still picture is at O.z = 1
  var DARK = 'vec3 dark( vec3 c, float k ) { float edge = length( ( vUv - 0.5 ) * vec2( 1.15, 1.0 ) ); return c * mix( vec3( 1.0 ), vec3( 0.40, 0.46, 0.42 ) * ( 1.12 - 0.62 * edge ), k ); } uniform float uZ; vec2 near() { return 0.5 + ( vUv - 0.5 ) * ( 1.0 - 0.06 * uZ ); } ';
  function pass(fs, uniforms, more) {
    var u = { uT: { value: null } };
    for (var k in uniforms) u[k] = { value: uniforms[k] };
    return new THREE.ShaderMaterial(Object.assign({ vertexShader: VS, fragmentShader: 'varying vec2 vUv; uniform sampler2D uT; ' + fs, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false }, more || {}));
  }
  function Backdrop(renderer) {
    this.r = renderer;
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.scene = new THREE.Scene();
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.scene.add(this.quad);
    // four samples between the pixels, then a wide soft blur across and down
    this.small = pass('uniform vec2 uP; void main() { gl_FragColor = 0.25 * ( texture2D( uT, vUv + uP ) + texture2D( uT, vUv - uP ) + texture2D( uT, vUv + vec2( uP.x, - uP.y ) ) + texture2D( uT, vUv + vec2( - uP.x, uP.y ) ) ); }', { uP: new THREE.Vector2() });
    this.soft = pass('uniform vec2 uP; void main() { vec4 c = texture2D( uT, vUv ) * 0.1964; c += ( texture2D( uT, vUv + uP * 1.41 ) + texture2D( uT, vUv - uP * 1.41 ) ) * 0.2969; c += ( texture2D( uT, vUv + uP * 3.29 ) + texture2D( uT, vUv - uP * 3.29 ) ) * 0.0945; c += ( texture2D( uT, vUv + uP * 5.18 ) + texture2D( uT, vUv - uP * 5.18 ) ) * 0.0104; gl_FragColor = c; }', { uP: new THREE.Vector2() });
    this.show = pass(DARK + 'uniform float uK; void main() { gl_FragColor = vec4( dark( texture2D( uT, near() ).rgb, uK ), min( 1.0, uK * 1.25 ) ); }', { uK: 0, uZ: 0 }, { transparent: true });
    // the wave: before it the sharp picture, bent a little at its edge; behind it the soft one, and runes that light up as it passes
    this.wave = pass(DARK + [
      'uniform sampler2D uS; uniform sampler2D uM; uniform vec2 uC; uniform float uA; uniform float uR; uniform float uE; uniform vec2 uN;',
      'void main() {',
      '  vec2 a = vec2( uA, 1.0 ), d = ( vUv - uC ) * a; float r = length( d ), q = r - uR;',
      '  float band = exp( - q * q * 420.0 ), line = exp( - q * q * 9000.0 );',
      '  vec2 at = near() - ( r > 0.001 ? d / r / a : vec2( 0.0 ) ) * band * 0.028 * uE;',
      '  vec3 c = mix( dark( texture2D( uT, at ).rgb, 1.0 ), texture2D( uS, at ).rgb, smoothstep( -0.09, 0.01, q ) );',
      '  float trail = smoothstep( -0.62, -0.05, q ) * ( 1.0 - smoothstep( -0.04, 0.02, q ) );',
      // (light laid over the picture so that bright stone does not burn out)
      '  vec3 lit = texture2D( uM, ( vUv - 0.5 ) * a * uN + 0.5 ).rgb * trail * uE + vec3( 1.0, 0.80, 0.42 ) * ( band * 0.42 + line * 0.5 + trail * 0.07 ) * uE;',
      '  gl_FragColor = vec4( 1.0 - ( 1.0 - min( c, 1.0 ) ) * ( 1.0 - min( lit, 1.0 ) ), 1.0 );',
      '}'].join('\n'), { uS: null, uM: null, uC: new THREE.Vector2(), uA: 1, uR: 0, uE: 0, uN: new THREE.Vector2(), uZ: 0 });
  }
  Backdrop.prototype._run = function (mat, tex, target, px, py) {
    mat.uniforms.uT.value = tex;
    if (mat.uniforms.uP) mat.uniforms.uP.value.set(px, py);
    this.quad.material = mat;
    this.r.setRenderTarget(target); this.r.render(this.scene, this.cam); this.r.setRenderTarget(null);
  };
  /* Take the picture that has just been drawn on the canvas (call right after rendering it). */
  Backdrop.prototype.grab = function () {
    var r = this.r, s = r.getDrawingBufferSize(new THREE.Vector2());
    if (!this.full || this.w !== s.x || this.h !== s.y) {
      this.dispose();
      this.w = s.x; this.h = s.y;
      this.full = new THREE.FramebufferTexture(s.x, s.y, THREE.RGBAFormat); this.full.minFilter = this.full.magFilter = THREE.LinearFilter;
      var w = Math.max(64, Math.round(s.x / s.y * 180)), o = { depthBuffer: false };
      this.a = new THREE.WebGLRenderTarget(w * 2, 360, o); this.b = new THREE.WebGLRenderTarget(w, 180, o); this.c = new THREE.WebGLRenderTarget(w, 180, o);
    }
    r.copyFramebufferToTexture(new THREE.Vector2(0, 0), this.full);
    this._run(this.small, this.full, this.a, 0.25 / this.a.width, 0.25 / this.a.height);
    this._run(this.small, this.a.texture, this.b, 0.25 / this.b.width, 0.25 / this.b.height);
    for (var i = 0; i < 2; i++) {
      this._run(this.soft, this.b.texture, this.c, 1 / this.b.width, 0);
      this._run(this.soft, this.c.texture, this.b, 0, 1 / this.b.height);
    }
  };
  Backdrop.prototype.draw = function (k, z, w) {
    if (!this.b || k <= 0 && !w) return;
    var u = (w ? this.wave : this.show).uniforms;
    u.uZ.value = z;
    if (w) {
      var a = this.w / this.h;
      u.uS.value = this.full; u.uM.value = runes(); u.uC.value.set(w.x, w.y); u.uA.value = a; u.uR.value = w.r; u.uE.value = w.e;
      u.uN.value.set(a < 1 ? 0.8 : 0.5, a < 1 ? 1.6 : 1);
    } else u.uK.value = k;
    this._run(w ? this.wave : this.show, this.b.texture, null);
  };
  Backdrop.prototype.dispose = function () { [this.full, this.a, this.b, this.c].forEach(function (t) { if (t) t.dispose(); }); this.full = null; };

  /* The runes of the wave: pieces of expressions, numbers in white and letters in mint, as they are in the lesson. */
  var runeTex = null;
  function runes() {
    if (runeTex) return runeTex;
    var W = 1024, h = 512, A = T.canvas(W, h), c = A.ctx, rnd = U.mulberry32(17), list = ['x', '3', 'y', '+', '7', 'a', '2x', '\u2212', 'b', '5', '4a', '1', 'xy', '9', '=', 'p', '6b', 'q'], cols = 13, rows = 6;
    c.fillStyle = '#000'; c.fillRect(0, 0, W, h); c.textAlign = 'center'; c.textBaseline = 'middle';
    for (var i = 0; i < cols * rows; i++) {
      var s = list[Math.floor(rnd() * list.length)], size = 34 + rnd() * 34, col = i % cols, row = Math.floor(i / cols);
      c.save(); c.translate((col + (row % 2 ? 0.75 : 0.25) + (rnd() - 0.5) * 0.5) * W / cols, (row + 0.5 + (rnd() - 0.5) * 0.4) * h / rows); c.rotate((rnd() - 0.5) * 0.5); c.globalAlpha = 0.45 + rnd() * 0.5;
      var x = 0, set = s.split('').map(function (ch) { var let_ = /[a-z]/.test(ch); c.font = L.font(let_, size); return { ch: ch, font: c.font, col: let_ ? '#7fe8d2' : '#fff4d6', w: c.measureText(ch).width }; });
      x = -set.reduce(function (a, q) { return a + q.w; }, 0) / 2;
      set.forEach(function (q) { c.font = q.font; c.fillStyle = q.col; c.fillText(q.ch, x + q.w / 2, 0); x += q.w; });
      c.restore();
    }
    runeTex = T.toTex(A.c, { linear: true });
    return runeTex;
  }

  /* ---------------- the overlay ---------------- */
  function Overlay(renderer) {
    this.r = renderer;
    this.back = new Backdrop(renderer);
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(26, 1, 1, 160);
    // the light of the jungle outside, but more from the front
    this.scene.add(new THREE.HemisphereLight('#d6ecff', '#9a8650', 0.72));
    var sun = new THREE.DirectionalLight('#fff0cf', 1.4);
    sun.position.set(-11, 17, 24);                                       // (the blocks draw their own soft shadows, js/learn/pieces.js)
    this.scene.add(sun); this.scene.add(sun.target);
    this.front = new THREE.Group(); this.scene.add(this.front);      // what flies between the gate and the wall; its origin is the middle of the picture
    this.k = 0; this.z = 0; this.wave = null; this.board = null; this.t = 0;
    this.at = { wall: 1, line: 1, frieze: 1 };
    this.head = { v: { a: 0, b: 0, h: 1, side: 0, open: 0, big: 0, down: 1 }, state: 'none', dirty: false };
  }
  var O = Overlay.prototype;

  /* Set the board up for a screen of w x h pixels. The camera stands so that the board fills it (a hair closer, so that
     no line of the scene behind shows at the edges). */
  O.fit = function (w, h) {
    this.W = w; this.H = h;
    var cam = this.cam, D = L.Board.sizes(w, h), tan = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
    cam.aspect = w / h; cam.updateProjectionMatrix();
    this.dist = D.dist;
    cam.position.set(0, 0, this.dist); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(true);
    this.unit = h / (2 * tan * this.dist);                 // pixels in a board unit, on the wall
    return D;
  };
  /* The board for this screen. Building one takes a moment, so it is done before it is needed. */
  O.build = function (w, h) {
    this.fit(w, h);
    if (this.board) { this.scene.remove(this.board.g); this.board.dispose(); }
    var B = this.board = new L.Board(w, h, this.at, this.head.v);
    B.g.position.y = B.D.base;
    this.scene.add(B.g); this.front.position.set(0, B.D.mid, 0);
    B.g.visible = this.k > 0 || !!this.wave;
    return B;
  };

  /* All there, or gone, at once. */
  O.set = function (open) {
    this.k = this.z = open ? 1 : 0; this.wave = null;
    for (var p in this.at) this.at[p] = 1;
    this.head.v.down = 1; this.header('none', true);
    if (this.board) { this.board.pose(); this.board.g.visible = open; }
    this.lightTo(open ? this.scene : null);
  };
  /* The game's dust and sparks belong to one scene at a time: to the board while it is there (null: back to the gate). */
  O.lightTo = function (scene) {
    var fx = RM.fx, at = this.home = this.home || { scene: fx.scene }, to = scene || at.scene;
    if (fx.scene !== to) { fx.scene = to; [fx.sparks, fx.glows, fx.dustSys, fx.confettiSys].forEach(function (s) { s.p.length = 0; to.add(s.points); }); }
    if (this.onLight) this.onLight(scene ? this.cam : null);
  };
  /* The face and its scroll.
       'none'    nothing is written: the face is in the middle, its scroll is rolled up
       'line'    the scroll opens to both sides, only as wide as the line, and the face goes with its left end
       'center'  one line alone: a large scroll in the middle, the face above it
     r: its sheet, { x0, x1, h } (Board.sheet in js/learn/board.js). For another line the open scroll glides to the new width.
     Returns in how many seconds the words can come (0: now). now: at once. */
  O.header = function (state, now, r) {
    var h = this.head, v = h.v, D = M.DURATION, E = M.EASE, side = state === 'line' ? 1 : 0, big = state === 'center' ? 1 : 0, open = state === 'none' ? 0 : 1, t = 0, me = this;
    function ready(t) { h.ready = Math.max(me.t + t, 0); return t; }
    var to = r ? { a: r.x0, b: r.x1, h: r.h } : null;
    if (now || M.calm()) {
      M.stop(h); h.state = state; h.to = to;
      M.to(h, Object.assign({ side: side, big: big, open: open }, to), { dur: 0 }); ready(0);
      if (this.board) this.board.head.pose();
      return 0;
    }
    if (state === h.state) {
      var left = Math.max(0, (h.ready || 0) - this.t), was = h.to;
      if (!to || !open) return left;
      h.to = to;
      if (was && Math.abs(was.a - to.a) + Math.abs(was.b - to.b) + Math.abs(was.h - to.h) < 0.04) return left;
      M.to(h, to, { dur: D.SLOW, ease: E.INOUT });
      return ready(Math.max(left, D.SLOW * 0.7));
    }
    h.state = state; h.to = to; M.stop(h);
    if (v.open > 0.01) { M.to(h, { open: 0, side: 0 }, { dur: D.SLOW, ease: E.INOUT }); t = D.SLOW + 0.02; }     // (first it closes)
    else if (v.side > 0.001) M.to(h, { side: 0 }, { dur: D.NORMAL, ease: E.INOUT });
    if (!open) return ready(0);
    M.to(h, Object.assign({ big: big }, to), { dur: t ? 0.01 : 0, delay: t });
    M.to(h, { open: 1, side: side }, { dur: D.REVEAL, delay: t && t + 0.01, ease: E.INOUT });
    return ready(t + D.REVEAL * 0.85);
  };
  /* The next line is just as long: the scroll gives a little, as if it were rolled on. */
  O.turn = function () { var h = this.head, w = h.to; if (h.state === 'line' && w && h.v.open === 1 && !M.calm()) { M.to(h, { b: w.b - 0.22 }, { dur: M.DURATION.FAST, ease: M.EASE.OUT }); M.to(h, { b: w.b }, { dur: M.DURATION.SLOW, delay: M.DURATION.FAST, ease: M.EASE.OUT }); } };

  /* Stone has come to rest on stone: a breath of dust along the edge at height y (from the board's foot), x to both sides. */
  O.dust = function (y, x, n) {
    var D = this.board.D;
    for (var i = 0; i < n; i++) RM.fx.dust(new V3((Math.random() - 0.5) * 2 * x, D.base + y, 0.4), { count: 2, size: [0.4, 1.0], speed: [0.3, 1.1], color: '#d8bf98', alpha: 0.32 });
  };

  /* The dark corners of the game's picture (css/game.css: #vignette) lie over everything: they go as the wall comes, and
     come back as it goes. */
  O.corners = function () {
    var k = this.board && this.board.g.visible ? this.at.wall : 0;
    if (k === this.covered) return;
    this.covered = k;
    document.getElementById('vignette').style.opacity = k ? String(1 - k) : '';
  };

  /* ---------------- drawing ---------------- */
  O.update = function (dt) {
    this.t += dt;
    this.corners();
    if (!this.board || !this.board.g.visible) return;
    if (this.head.dirty) { this.head.dirty = false; this.board.head.pose(); if (this.onHead) this.onHead(); }
    this.board.update(dt);
  };
  /* Does the picture behind have to be taken now? fresh: it has just changed. */
  O.wants = function (fresh) { return (this.k > 0 || !!this.wave) && (fresh || !this.back.full); };
  O.render = function () {
    if (this.k <= 0 && !this.wave && !this.front.children.length) return;
    var r = this.r, auto = r.autoClear;
    r.autoClear = false;
    if (this.wave || !this.board.whole) this.back.draw(this.k, this.z, this.wave);      // (the whole wall hides it)
    r.clearDepth();
    r.render(this.scene, this.cam);
    r.autoClear = auto;
  };

  /* ---------------- places ---------------- */
  var v = new V3();
  /* A point of the wall (0, 0 is the middle of the lesson's picture) on the screen, in CSS pixels. */
  O.px = function (x, y, z) {
    v.set(x, y + this.board.D.mid, z || 0).project(this.cam);
    return { x: (v.x + 1) / 2 * this.W, y: (1 - v.y) / 2 * this.H };
  };
  /* The other way: where a point of the screen lies on the plane z = z, from the middle of the picture. */
  O.point = function (px, py, z) {
    v.set(px / this.W * 2 - 1, 1 - py / this.H * 2, 0.5).unproject(this.cam).sub(this.cam.position);
    var k = ((z || 0) - this.cam.position.z) / v.z;
    return { x: this.cam.position.x + v.x * k, y: this.cam.position.y + v.y * k - this.board.D.mid };
  };
  /* Pixels in a board unit at height z over the wall. */
  O.scale = function (z) { return this.unit * this.dist / (this.dist - (z || 0)); };

  L.Overlay = Overlay;
})();
