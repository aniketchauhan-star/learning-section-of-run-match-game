/* Rune Match: the picture behind the start screen, as in the game (design review of 28 December 2026, for the
   game and for this section: "the title screen needs a real design"). It is a view composed for this screen:
   the temple with its guardian and its glowing door at the end of the jungle, rays of the sun turning slowly
   behind it, and Mira large in front, on a ledge of the same stone as the lane. The carved sign with the game's
   name (assets/images/ui/logo.webp), the "Learning Section" tablet that hangs from it and the two buttons stand
   on the page (index.html, css/game.css).

   The place is the first level itself, so nothing is loaded twice and the film after Start (js/cinematic.js)
   really goes into this picture. The lens is shifted up instead of tilting the camera, as an architect's
   camera does it: walls, trees and Mira stay upright. plan() says where the temple's top, the pool of the
   waterfall and her feet are on the screen for each shape of screen; the lens and the distances follow from it.

   build(API, chamber) once (ready: her picture has arrived); show() / hide(); frame(dt, t) every picture while
   cam.mode is 'title'. */
(function () {
  'use strict';
  var RM = window.RM;
  if (!RM || !window.THREE) return;
  var U = RM.util, V3 = THREE.Vector3, lerp = U.lerp;
  var S = RM.title = { on: false, ready: null };

  // the camera, and the two places it is set up by: the tip of the guardian's crown and the foot of the waterfall
  var EYE = new V3(44, 1.8, 1), CROWN = [37, 27.6, -49], POOL = [42.8, -2.5, -20.4];
  var ENV = { sky: { top: '#1673d8', mid: '#97d6f6', bottom: '#cfe6d2', sun: [-0.125, 0.40, -0.91], sunColor: '#231b0b' },
    fog: { color: '#c6e2dc', density: 0.0075 }, hemi: { sky: '#cfe6ff', ground: '#8a7b4c', intensity: 0.8 },
    sun: { color: '#fff0cf', intensity: 2.3, dir: [-0.5, 0.8, 0.62] }, exposure: 1.04 };
  var SCALE = 0.5;                       // the ledge is built in the level's measures and stands close to the camera
  // the picture of her: size, where her soles are, how tall she is, her eyes and the closed pair
  var HERO = { src: 'assets/images/mira/hero.webp', w: 656, h: 1848, sole: 28, tall: 1680, eyes: [340, 344, 524, 440], shut: [8, 8] };

  /* Where things are on the screen, from its top left corner (0 to 1): the crown (cx, cy), the pool (wy), her feet
     (hx, hy) and her height (hh). Wide: the sign stands at the right. Upright: it stands above the temple, and she
     stands above the two buttons, whatever their height is there (css/game.css, .ts-btns). */
  function plan(a, h) {
    if (a < 1) {
      var k = U.clamp((a - 0.46) / 0.3, 0, 1);
      var hy = 1 - (12 + h * 0.024 + U.clamp(h * 0.07, 48, 68) + Math.min(h * 0.024, 18) + U.clamp(h * 0.104, 64, 116)) / h;
      return { cx: 0.60, cy: lerp(0.395, 0.44, k), wy: 0.93, hx: lerp(0.23, 0.22, k), hy: hy, hh: Math.min(0.36, hy - 0.4) };
    }
    var w = U.clamp((a - 1.33) / 0.45, 0, 1);
    return { cx: lerp(0.385, 0.395, w), cy: 0.09, wy: 0.96, hx: lerp(0.155, 0.145, w), hy: 0.905, hh: lerp(0.62, 0.74, w) };
  }

  var A = null, root = null, fg = null, hero = null, rays = null, halo = null, L = null, seen = 0, blink = { at: 2.2, until: 0 };

  /* Rays that turn slowly round the temple's top, half of them one way and half the other. */
  function raysMat() {
    return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false, fog: false,
      uniforms: { uT: { value: 0 }, uC: { value: new THREE.Color('#fff2c8') } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
      fragmentShader: ['uniform float uT; uniform vec3 uC; varying vec2 vUv;', 'void main() {',
        '\tvec2 p = ( vUv - 0.5 ) * 2.0; float r = length( p ), a = atan( p.y, p.x ), f = pow( max( 0.0, 1.0 - r ), 1.5 );',
        '\tfloat ray = smoothstep( 0.30, 0.92, 0.5 + 0.5 * cos( a * 13.0 + uT * 0.50 ) ) * 0.7 + smoothstep( 0.42, 0.98, 0.5 + 0.5 * cos( a * 9.0 - uT * 0.32 + 1.3 ) ) * 0.5;',
        '\tgl_FragColor = vec4( uC, min( 0.92, f * ( ray * 0.72 + 0.06 ) + 0.42 * exp( - r * r * 46.0 ) ) );',
        '\tgl_FragColor = linearToOutputTexel( gl_FragColor );', '}'].join('\n') });
  }

  /* Mira: one picture on a fine mesh. She breathes, the wind is in her hair and scarf, and now and then she blinks. */
  function heroCard() {
    var tex, src = RM.MIRA_SHEETS && RM.MIRA_SHEETS.hero || HERO.src;
    S.ready = new Promise(function (done) { tex = new THREE.TextureLoader().load(src, done, undefined, done); });
    tex.encoding = THREE.sRGBEncoding; tex.anisotropy = 4;
    var u = 1.76 / SCALE / HERO.tall, g = new THREE.PlaneGeometry(HERO.w * u, HERO.h * u, 28, 72);
    g.translate(0, (HERO.h / 2 - HERO.sole) * u, 0);
    function rect(q, w, h) { return new THREE.Vector4(q[0] / HERO.w, 1 - (q[1] + h) / HERO.h, w / HERO.w, h / HERO.h); }
    var ew = HERO.eyes[2] - HERO.eyes[0], eh = HERO.eyes[3] - HERO.eyes[1];
    var bend = [
      'vec3 sway( vec3 p, vec2 uv ) {',
      '\tfloat up = smoothstep( 0.44, 0.74, uv.y );',                                              // from the hips up: breath
      '\tp.y += up * 0.020 * sin( uT * 1.9 ); p.x *= 1.0 + 0.012 * smoothstep( 0.50, 0.66, uv.y ) * ( 1.0 - smoothstep( 0.68, 0.76, uv.y ) ) * sin( uT * 1.9 + 0.5 );',
      '\tp.x += up * 0.016 * sin( uT * 0.8 );',
      '\tfloat tail = smoothstep( 0.36, 0.04, uv.x ) * smoothstep( 0.60, 0.66, uv.y ) * ( 1.0 - smoothstep( 0.915, 0.935, uv.y ) );',      // the pony tail, more towards its tip
      '\tfloat low = 1.0 - smoothstep( 0.64, 0.90, uv.y );',
      '\tp.x += tail * ( 0.040 + 0.085 * low ) * sin( uT * 1.35 + uv.y * 7.0 ); p.y += tail * 0.035 * sin( uT * 1.7 + uv.y * 5.0 );',
      '\tfloat lock = smoothstep( 0.905, 0.945, uv.y ) * ( 1.0 - smoothstep( 0.945, 0.955, uv.y ) * step( uv.y, 0.0 ) ) * smoothstep( 0.40, 0.60, uv.x );',    // the lock that stands up
      '\tp.x += lock * 0.030 * sin( uT * 2.1 + 1.0 );', '\treturn p;', '}'].join('\n');
    var m = new THREE.ShaderMaterial({ transparent: true, side: THREE.DoubleSide, toneMapped: false,
      uniforms: { map: { value: tex }, uT: { value: 0 }, uShut: { value: 0 }, uEye: { value: rect(HERO.eyes, ew, eh) }, uLid: { value: rect(HERO.shut, ew, eh) }, uTop: { value: 1 - (HERO.shut[1] * 2 + eh) / HERO.h } },
      vertexShader: 'uniform float uT; varying vec2 vUv;\n' + bend + '\nvoid main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( sway( position, uv ), 1.0 ); }',
      fragmentShader: ['uniform sampler2D map; uniform float uShut; uniform float uTop; uniform vec4 uEye; uniform vec4 uLid; varying vec2 vUv;', 'void main() {',
        '\tif ( vUv.y > uTop ) discard;',                                                           // (the strip with the closed eyes)
        '\tvec2 e = ( vUv - uEye.xy ) / uEye.zw; vec4 c = texture2D( map, vUv ), d = texture2D( map, uLid.xy + e * uLid.zw );',
        '\tif ( uShut > 0.5 && all( greaterThan( e, vec2( 0.03 ) ) ) && all( lessThan( e, vec2( 0.97 ) ) ) ) c = d;',
        '\tif ( c.a < 0.06 ) discard;',
        '\tc.rgb *= mix( 0.86, 1.04, smoothstep( 0.0, 0.42, vUv.y ) );',                              // a little darker near the ground
        '\tgl_FragColor = c;', '\t#include <encodings_fragment>', '}'].join('\n') });
    var me = new THREE.Mesh(g, m);
    me.renderOrder = 6; me.castShadow = true; me.frustumCulled = false;
    me.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: 0.5 });
    return me;
  }

  S.build = function (api, ch) {
    A = api;
    var NK = RM.nature, F = ch.flora, W = RM.world, i;
    root = new THREE.Group(); root.name = 'title'; root.visible = false; A.scene.add(root);
    rays = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), raysMat());
    rays.position.set(CROWN[0], 22, -62.5); rays.scale.set(150, 150, 1); rays.renderOrder = -2; root.add(rays);
    halo = RM.fx.glowSprite('#ffb84e', 22, 0.09); halo.position.set(CROWN[0], 19.5, -45.5); halo.material.fog = false; root.add(halo);

    // the ledge she stands on, in the stone of the lane, and what grows on it
    fg = new THREE.Group(); fg.scale.setScalar(SCALE); root.add(fg);
    var K = new W.Kit(fg);
    W.platform(K, -5.2, 1.55, 0, F.mats, { back: -2.3, front: 1.05, bottom: -4.5 });
    K.box(1.5, 0.5, 2.5, F.mats.side, 1.5, -1.35, -0.7, { uv: 2.6 });
    var B = new NK.Batch({ noCast: true }), FL = new NK.Flowers(), M = F.M;
    NK.banana(B, M, -2.6, -0.2, -1.5, 1.0, { seed: 5, n: 6 });
    NK.bush(B, M, -1.55, -0.12, -1.2, 0.8, { seed: 12, flowers: 8, fl: FL, colors: ['#e8443a', '#fff1dc'], cards: 18 });
    NK.bush(B, M, -2.15, -0.1, 0.05, 0.62, { seed: 14, flowers: 7, fl: FL, colors: ['#f6c445', '#ff8a3d'], cards: 16 });
    NK.fern(B, M, 1.15, 0, -1.0, 1.05, { seed: 21, n: 10 });
    NK.fern(B, M, -0.95, 0, -0.75, 0.75, { seed: 23, n: 9 });
    NK.bush(B, M, 1.45, -0.15, 0.15, 0.5, { seed: 25, flowers: 6, fl: FL, colors: ['#f28cb1', '#fff1dc'], cards: 14 });
    FL.flush(B, M.flower);
    B.flush(fg);
    hero = heroCard(); fg.add(hero);
    var A2 = RM.tex.canvas(128, 64), c = A2.ctx, gr;
    c.scale(1, 0.5); gr = c.createRadialGradient(64, 64, 4, 64, 64, 62); gr.addColorStop(0, 'rgba(20,10,4,0.62)'); gr.addColorStop(1, 'rgba(20,10,4,0)'); c.fillStyle = gr; c.fillRect(0, 0, 128, 128);
    var blob = K.plane(2.0, 0.72, new THREE.MeshBasicMaterial({ map: RM.tex.toTex(A2.c, { wrap: false }), transparent: true, depthWrite: false }), 0.02, 0.012, 0.02, { rx: -Math.PI / 2 });
    blob.castShadow = blob.receiveShadow = false; blob.renderOrder = 4;

    // gold dust in the air between her and the temple
    S.motes = new RM.fx.Motes({ count: 70, color: '#ffe59a', min: { x: 38, y: 0.4, z: -14 }, max: { x: 50, y: 9, z: -2 }, size: [0.05, 0.13], wander: 0.3, drift: { x: 0, y: 0.12 }, twinkle: true, alpha: 0.9 });
    root.add(S.motes.points);
  };

  /* The lens and the place of the ledge for this shape of screen. */
  function layout() {
    var c = A.camera, a = c.aspect, W = window.innerWidth, h = window.innerHeight, p = plan(a, h), dz = EYE.z - CROWN[2], dw = EYE.z - POOL[2];
    var tc = (CROWN[1] - EYE.y) / dz, tx = (CROWN[0] - EYE.x) / dz, tw = (POOL[1] - EYE.y) / dw;
    var H = (tc - tw) / (p.wy - p.cy), wide = H * a;                                // the height and width of the picture, one unit away
    var D = 1.76 / (p.hh * H);
    A.setFov(THREE.MathUtils.radToDeg(2 * Math.atan(H / 2)));
    c.setViewOffset(W, h, -(p.cx - 0.5 - tx / wide) * W, -(p.cy - 0.5 + tc / H) * h, W, h);
    L = { a: a, w: W, h: h, x: D * ((p.hx - p.cx) * wide + tx), y: D * (tc - (p.hy - p.cy) * H), z: -D };
  }

  S.frame = function (dt, t) {
    var c = A.camera, cam = A.cam;
    if (!L || L.a !== c.aspect || L.w !== window.innerWidth || L.h !== window.innerHeight) layout();
    var calm = A.calmMotion(), x = calm ? 0 : Math.sin(t * 0.23) * 0.30, y = calm ? 0 : Math.sin(t * 0.17 + 1) * 0.06;
    cam.pos.set(EYE.x + x, EYE.y + y, EYE.z); cam.look.set(EYE.x + x, EYE.y + y, EYE.z - 10);
    // (she goes along with most of the camera's swing: only a little of it is left as depth)
    fg.position.set(EYE.x + L.x + x * 0.86, EYE.y + L.y + y * 0.86, EYE.z + L.z);
    rays.material.uniforms.uT.value = calm ? 3 : t;
    halo.material.opacity = 0.09 + (calm ? 0 : 0.03 * Math.sin(t * 1.3));
    var u = hero.material.uniforms;
    u.uT.value = calm ? 0 : t;
    seen += dt;
    if (!calm && seen > blink.at) { blink.until = seen + 0.13; blink.at = seen + (Math.random() < 0.22 ? 0.3 : 2.4 + Math.random() * 3.2); }
    u.uShut.value = seen < blink.until ? 1 : 0;
    if (!calm) S.motes.update(dt, t);
  };

  S.show = function () {
    if (!root) return;
    S.on = true; L = null; seen = 0; blink = { at: 2.2, until: 0 };
    root.visible = true; A.mira.root.visible = false; A.cam.mode = 'title';
    A.applyEnv(ENV);
    document.body.classList.add('titled');
    S.frame(0, 0);
  };
  S.hide = function () {
    if (!S.on) return;
    S.on = false;
    root.visible = false; A.mira.root.visible = true;
    A.camera.clearViewOffset(); A.setFov(null);
    document.body.classList.remove('titled');
  };
})();
