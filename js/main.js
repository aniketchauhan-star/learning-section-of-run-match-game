/* Rune Match, the learning section: the director.
   The start is the game's own, function for function: the title, the way in, Mira introduced, the flight
   through the temple, and then the first chamber, which the player runs: move, jump, slide. She touches the
   gate, it is locked, and its blocks wake.
   There the learning section begins. The blocks come forward out of the gate, the voice says that these
   expressions have to be learnt first, and js/learn/transition.js carries one of the blocks over into the
   lesson (js/learn/lesson.js: slides 6 to 99 of the storyboard). After it we are back at the gate, ready to
   unlock it (slide 100). */
(function () {
  'use strict';
  var RM = window.RM, U = RM.util, E = RM.ease, CFG = RM.CONFIG, O = RM.obstacles, H = RM.hud, L = RM.learn, V = RM.voice;

  // movement, as in the game (a fixed forward jump, a natural gravity arc)
  var RUN = 4.3, ACC = 24, DEC = 30, JUMP_VY = 7.6, GRAV = -21, JUMP_VX = 4.8, COYOTE = 0.1;
  var REACH = 3.2;                              // the widest gap a jump is helped across
  var SLIDE_V0 = 6.4, SLIDE_DUR = 0.6, HALF = 0.2;

  var renderer, scene, camera, sky, hemi, sun, points = [], sunDir = new THREE.Vector3(0, 1, 0);
  var chambers = [], passages = [], cur = null, mira, blob, overlay = null;
  var G = RM.game = { taught: {}, arrows: {}, paused: false };
  var P = { x: 0, y: 0, z: 0, vx: 0, vy: 0, grounded: true, on: null, facing: 1, sliding: false, slideT: 0, coyote: 0, controls: false, scripted: false, landT: 0, crouchT: 0, jumpBuf: 0, jumpY: 0, pendingJump: false, safeX: 0 };
  var cam = { pos: new THREE.Vector3(0, 3, 10), look: new THREE.Vector3(0, 1.5, 0), mode: 'follow', shake: 0 };
  var tmpV = new THREE.Vector3(), tmpV2 = new THREE.Vector3();
  var lastT = performance.now(), elapsed = 0, dirty = false;
  var calmMotion = RM.motion.calm;

  /* ---------------- boot ---------------- */
  function nextFrame() { return new Promise(function (r) { requestAnimationFrame(function () { r(); }); }); }

  // the stone and light of the ways between the chambers, seen on the flight through the temple
  var WAYS = [
    { a: '#b7b394', b: '#d09468', glow: '#ffb766', day: '#b9c79a' },
    { a: '#d09468', b: '#93aac0', glow: '#8fe9ff', day: '#8a5a34' },
    { a: '#93aac0', b: '#dcbc7e', glow: '#ffe0a0', day: '#31506e' }
  ];
  async function boot() {
    H.init();
    THREE.ColorManagement.legacyMode = false;
    var stage = document.getElementById('stage');
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    var mobile = Math.min(window.innerWidth, window.innerHeight) < 600;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 1.6 : 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.localClippingEnabled = true;
    stage.appendChild(renderer.domElement);
    RM.tex.init(renderer);

    scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2('#cfe2d2', 0.01);
    camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 900);
    sky = RM.world.makeSky(); scene.add(sky);
    hemi = new THREE.HemisphereLight('#cfe8ff', '#5e6d34', 0.8); scene.add(hemi);
    sun = new THREE.DirectionalLight('#fff0cf', 2.2);
    sun.castShadow = true;
    sun.shadow.mapSize.set(mobile ? 1024 : 2048, mobile ? 1024 : 2048);
    var sc = sun.shadow.camera; sc.left = -16; sc.right = 16; sc.top = 13; sc.bottom = -7; sc.near = 1; sc.far = 90;
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.025;
    scene.add(sun); scene.add(sun.target);
    for (var i = 0; i < 4; i++) { var pl = new THREE.PointLight('#ffffff', 0, 12, 2); scene.add(pl); points.push(pl); }

    RM.fx.init(scene, renderer);
    RM.input.init(renderer.domElement);
    overlay = new L.Overlay(renderer, mobile);
    overlay.onLight = function (c) { RM.fx.setScale(c || camera, renderer.domElement.height); };
    L.lesson.init({ overlay: overlay, G: G });
    window.addEventListener('resize', onResize);
    onResize();

    // the explorer
    mira = new RM.Mira();
    scene.add(mira.root);
    mira.onStep = function (kind) { RM.sfx('step', { volume: kind === 'walk' ? 0.28 : 0.42, rate: 0.9 + Math.random() * 0.22 }); };
    blob = (function () {
      var A = RM.tex.canvas(64, 64), ctx = A.ctx, g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
      g.addColorStop(0, 'rgba(0,0,0,0.5)'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
      var m = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.8), new THREE.MeshBasicMaterial({ map: RM.tex.toTex(A.c, { wrap: false }), transparent: true, depthWrite: false }));
      m.rotation.x = -Math.PI / 2; m.renderOrder = 4; scene.add(m); return m;
    })();

    requestAnimationFrame(loop);

    // labels and tile faces are painted with the game font, so let it arrive first
    if (document.fonts && document.fonts.load) {
      try { await Promise.race([Promise.all([document.fonts.load('600 64px Fredoka'), document.fonts.load('700 64px Fredoka'), RM.tex.loadMathFonts(), L.loadFonts()]), new Promise(function (r) { setTimeout(r, 2500); })]); } catch (e) { /* ignore */ }
    }
    L.forgetGlyphs();
    // build chambers with visible progress
    var labels = ['loadEntrance', 'loadInner', 'loadVault', 'loadSanctum', 'loadBoard'];
    var steps = RM.LEVELS.length + 1;
    for (var c = 0; c < RM.LEVELS.length; c++) {
      H.loading(c / steps, labels[c]);
      await nextFrame(); await nextFrame();
      var ch = RM.world.build(c);
      ch.group.visible = false;
      scene.add(ch.group);
      chambers.push(ch);
      if (c === 0) { setChamber(0); placeAt(ch.startX); RM.title.build({ scene: scene, camera: camera, cam: cam, mira: mira, applyEnv: applyEnv, setFov: setFov, calmMotion: calmMotion }, ch); RM.title.show(); }
    }
    H.loading(RM.LEVELS.length / steps, labels[4]);
    await L.Board.load(renderer);
    await nextFrame(); await nextFrame();
    chambers.slice(0, -1).forEach(function (ch, i) {
      var pg = RM.passage.build(Object.assign({ doorW: ch.gate.doorW, doorH: ch.gate.doorH, hall: ch.L.opening === 'grand' ? 4.8 : 1.6 }, WAYS[i]));
      scene.add(pg.group); passages.push(pg);
    });
    L.Board.dress({ gate: chambers[0].gate.mats, plants: chambers[0].flora.M });      // the lesson's wall is of the same stone and green
    buildBoard(true);
    H.loading(1, 'loadReady');
    await nextFrame();
    // compile every chamber's shaders once so nothing stutters later
    chambers.forEach(function (ch) { ch.group.visible = true; });
    passages.forEach(function (pg) { pg.group.visible = true; });
    overlay.set(true); overlay.scene.add(L.samples());
    try { renderer.compile(scene, camera); renderer.compile(overlay.scene, overlay.cam); } catch (e) { /* ignore */ }
    overlay.set(false);
    chambers.forEach(function (ch, i) { ch.group.visible = i === 0; });
    passages.forEach(function (pg) { pg.hide(); });
    RM.tex.clearFaceCache();
    await Promise.race([RM.title.ready, new Promise(function (r) { setTimeout(r, 4000); })]);
    H.hideLoading();

    G.muted = false;
    wireMute();
    var m = /[?&]slide=(\d+)/.exec(window.location.search);
    if (m) G.from = +m[1];                               // straight to a slide (?slide=27)
    H.showStart(function () { start(G.from || 0); }, function () { start(G.from || FIRST); });
    if (CFG.debug) window.__L = { G: G, P: P, cam: cam, overlay: overlay, lesson: L.lesson, stage: L.lesson.stage, renderer: renderer, camera: camera, mira: mira, chambers: chambers, start: start, get cur() { return cur; }, get gate() { return cur.gate; } };
  }

  /* The sound button works from the title screen on (muting is saved before audio starts). */
  function wireMute() {
    H.el.mute.onclick = function () {
      var m;
      try { m = RM.audio && RM.audio.toggleMute ? RM.audio.toggleMute() : !G.muted; } catch (e) { m = !G.muted; }
      G.muted = !!m; H.setMuted(G.muted); V.mute(G.muted);
      if (!G.muted && G.started) RM.sfx('ui_click', { volume: 0.6 });
    };
    try { G.muted = !!(RM.audio && RM.audio.isMuted && RM.audio.isMuted()); } catch (e) { /* ignore */ }
    H.setMuted(G.muted); V.mute(G.muted);
  }

  /* Start, or (from > 0) straight to a slide of the lesson: FIRST with the title's skip button. */
  var FIRST = 6;
  function start(from) {
    try { RM.audio.init(); } catch (e) { /* ignore */ }
    V.start();
    V.soon(['meetHero', 'crystalDeep', 'useArrows', 'capEntrance', 'capInner', 'capVault', 'capSanctum']);
    RM.sfx('ui_start', { volume: 0.7 });
    H.hideStart();
    G.started = true;
    run(from).catch(function (e) { console.error(e); });
  }

  async function run(from) {
    if (from) await atGate();
    else { await intro(); await playEntrance(); await blocksForward(); }
    await L.transition.play({ overlay: overlay, gate: cur.gate, cell: PICK, expr: cur.L.board[PICK[0]][PICK[1]], rect: cellRect, lifted: dropGlow, live: function (on) { G.frozen = !on; dirty = true; } });
    await L.lesson.play(from || FIRST);
    G.from = 0;
    await ready();
  }

  /* ---------------- chambers and environment ---------------- */
  function setChamber(i) {
    RM.title.hide();
    chambers.forEach(function (ch, k) { ch.group.visible = k === i; });
    passages.forEach(function (pg, k) { if (k === i - 1) pg.atEntry(); else pg.hide(); });
    cur = chambers[i];
    applyEnv(cur.env);
  }

  function applyEnv(e) {
    if (e.sky) {
      sky.visible = true; scene.background = null;
      var u = sky.material.uniforms;
      u.top.value.set(e.sky.top); u.mid.value.set(e.sky.mid); u.bottom.value.set(e.sky.bottom); u.sunColor.value.set(e.sky.sunColor);
      u.sunDir.value.set(e.sky.sun[0], e.sky.sun[1], e.sky.sun[2]).normalize();
    } else { sky.visible = false; scene.background = new THREE.Color(e.background); }
    scene.fog.color.set(e.fog.color); scene.fog.density = G.haze = e.fog.density;
    hemi.color.set(e.hemi.sky); hemi.groundColor.set(e.hemi.ground); hemi.intensity = e.hemi.intensity;
    sun.color.set(e.sun.color); sun.intensity = e.sun.intensity; sunDir.set(e.sun.dir[0], e.sun.dir[1], e.sun.dir[2]).normalize();
    renderer.toneMappingExposure = e.exposure || 1;
  }

  /* A chamber has more lamps than the renderer has lights: the four real ones go to the lamps
     nearest to what the camera looks at, and each fades with distance, so none switches in view. */
  function updateLamps() {
    var x = cam.look.x;
    var list = (cur.lamps || []).map(function (l) { return { l: l, d: Math.abs(l.x - x) }; }).sort(function (a, b) { return a.d - b.d; });
    var limit = list[4] ? list[4].d : 99;
    points.forEach(function (p, i) {
      var q = list[i];
      if (!q) { p.intensity = 0; return; }
      var l = q.l;
      p.position.set(l.x, l.y, l.z); p.color.set(l.color); p.distance = l.distance;
      p.intensity = l.intensity * (l.k === undefined ? 1 : l.k) * (l.flame ? l.flame.flicker : 1) * (1 - U.smoothstep(9, 13, q.d)) * U.clamp((limit - q.d) / 2.5, 0, 1);
    });
  }

  function placeAt(x) {
    var g = groundUnder(x, 50);
    P.x = x; P.y = g ? g.y : 0; P.on = g; P.z = 0; P.vx = 0; P.vy = 0; P.jumpVx = 0; P.grounded = true; P.sliding = false; P.pendingJump = false; P.facing = 1; P.safeX = x;
    P.jumpBuf = 0; P.scripted = false;
    G.poseOverride = null; G.yawOverride = null;
    mira.setState('idle');
    followTarget(cam.pos, cam.look);
  }

  /* ---------------- story: intro ---------------- */
  async function intro() {
    var skipped = false, skipRes;
    var skipP = new Promise(function (r) { skipRes = r; });
    H.showSkip(true, function () { skipped = true; RM.cine.abort(); skipRes(); }, 'btnSkipIntro');
    function w(sec) { return Promise.race([RM.wait(sec), skipP]); }
    // the way in: cut the screen as it is now (the title, or the last scene on a replay) in two
    var film = canEnter();
    if (film) { renderer.render(scene, camera); RM.cine.split(renderer.domElement, H.el.start); }
    RM.music('music_title', { fade: 1 });
    RM.ambience('amb_jungle', { fade: 2 });
    setChamber(0); placeAt(0);
    G.yawOverride = 0; G.poseOverride = film ? 'idle' : 'wave';
    mira.yaw = 0; mira.yawTarget = 0;
    cam.mode = 'fixed';
    if (film) await entrance(skipP, function () { return skipped; });
    else {
      // portrait close-up (a camera shot, not a different model scale)
      cam.pos.set(0.55, 1.62, 2.7); cam.look.set(-0.05, 1.42, 0);
      H.setFade(1);
      await H.fade(0, 0.8);
    }
    G.poseOverride = 'wave';
    if (!skipped) {
      H.say('meetHero', { hold: 2.6 });
      await w(3.4);
    }
    if (!skipped) {
      H.hideBannerNow();
      for (var i = 0; i < RM.LEVELS.length && !skipped; i++) {
        await Promise.race([H.fade(1, 0.35), skipP]);
        if (skipped) break;
        setChamber(i);
        G.poseOverride = 'idle';
        mira.root.visible = i === 0;
        var ch = chambers[i];
        if (i === 0) placeAt(4);
        var pc = new THREE.CatmullRomCurve3(ch.fly.map(function (f) { return new THREE.Vector3(f.pos[0], f.pos[1], f.pos[2]); }));
        var lc = new THREE.CatmullRomCurve3(ch.fly.map(function (f) { return new THREE.Vector3(f.look[0], f.look[1], f.look[2]); }));
        cam.mode = 'fixed';
        // with "reduce motion" on, each chamber is a picture that hardly moves instead of a flight through it
        var last = i === RM.LEVELS.length - 1, from = !calmMotion() ? 0 : last ? 0.94 : 0.5, by = calmMotion() ? 0.03 : 1;
        pc.getPoint(from, cam.pos); lc.getPoint(from, cam.look);
        H.caption(RM.LEVELS[i].caption);
        Promise.race([H.fade(0, 0.35), skipP]);
        // the last stop is the sealed gate; what lies behind it is not shown yet
        if (last) H.say('crystalDeep', { hold: 2.4 });
        if (last) { RM.sfx('crystal_glow', { volume: 0.4 }); }
        await Promise.race([RM.tween(last ? 4.2 : 2.7, function (k) { if (skipped) return; pc.getPoint(from + by * k, cam.pos); lc.getPoint(from + by * k, cam.look); }, last ? E.outCubic : E.inOutSine), skipP]);
        if (last && !skipped) await w(1.0);
      }
    }
    H.showSkip(false);
    H.caption(null);
    await H.fade(1, 0.45);
    mira.root.visible = true;
    setChamber(0); placeAt(0);
    RM.music(chambers[0].music, { fade: 2 });
    cam.mode = 'follow'; followTarget(cam.pos, cam.look);
    await H.fade(0, 0.6);
  }

  /* ---------------- story: the way in ----------------
     Start cuts the title screen along the middle like a film opening (top half up, bottom half
     down; the screen layer is js/cinematic.js) onto a wide shot down the jungle path, Mira small
     on it with her back to us. The camera sweeps down toward her and circles round to her face,
     the picture pulls focus on her, and the letterbox bars go as she is introduced: about 5 s. */
  function canEnter() { return !calmMotion(); }
  // the close-up the camera ends on is the intro's portrait shot (0.55, 1.62, 2.7 from her feet)
  var END_SHOT = { x: 0.55, y: 1.62, z: 2.7, lx: -0.05, ly: 1.42 };
  async function entrance(skipP, skipped) {
    var C = RM.cine, x = P.x, y = P.y, z = P.z, S = END_SHOT;
    // from high behind her left shoulder (a path tested clear of the palms) round to her face
    var th0 = THREE.MathUtils.degToRad(-105), th1 = Math.atan2(S.x, S.z);
    var r0 = 15, r1 = Math.hypot(S.x, S.z), h0 = 7, h1 = S.y;
    function shot(k) {
      if (skipped()) return;
      var zoom = 1 - Math.pow(1 - k, 4);                 // most of the way in during the first second
      var turn = E.inOutSine(Math.min(1, k * 1.06));     // the circle round her ends just before the camera stops
      var rise = E.outCubic(k);
      var th = th0 + (th1 - th0) * turn, r = r0 + (r1 - r0) * zoom;
      cam.pos.set(x + Math.sin(th) * r, y + h0 + (h1 - h0) * rise, z + Math.cos(th) * r);
      cam.look.set(x + S.lx * rise, y + 1.0 + (S.ly - 1.0) * rise, z);
    }
    cam.mode = 'fixed';
    shot(0);
    H.setFade(0);
    C.open();                                            // 0 – 1.2 s: the halves part, the bars come in
    var fly = RM.tween(4.0, shot, E.linear, 0.2);        // 0.2 – 4.2 s
    RM.wait(1.1).then(function () { if (!skipped()) RM.sfx('energy', { volume: 0.3 }); });
    await Promise.race([RM.wait(3.35), skipP]);
    if (skipped()) return;
    await Promise.race([C.focus(focusRect(x, y, z)), skipP]);   // locks at about 4.1 s
    await Promise.race([fly, skipP]);
    if (!skipped()) C.close();
  }
  // her head and shoulders on screen in the closing shot, for the focus frame
  function focusRect(x, y, z) {
    var S = END_SHOT, c = camera.clone(), W = window.innerWidth, h = window.innerHeight;
    c.position.set(x + S.x, y + S.y, z + S.z); c.lookAt(x + S.lx, y + S.ly, z); c.updateMatrixWorld(true);
    var a = new THREE.Vector3(x, y + 1.8, z).project(c), b = new THREE.Vector3(x, y + 1.1, z).project(c);
    var top = (1 - a.y) / 2 * h, bot = (1 - b.y) / 2 * h, bh = Math.max(60, bot - top);
    return { x: (a.x + 1) / 2 * W, y: (top + bot) / 2, w: bh * 0.86, h: bh };
  }

  /* ---------------- story: the first chamber ---------------- */
  /* Its name and opening line; then she runs, and it is the player who moves her, up to the gate. */
  async function playEntrance() {
    var ch = cur, l = ch.L;
    H.chip(l.name, 0, RM.LEVELS.length);
    H.say(l.lines.intro, { hold: 1.4 });
    V.soon(['teachJump', 'teachSlide', 'gateLocked', 'gateWait', 'gateResponding']);
    await H.settled();                 // she can move once the opening line has been read out
    H.hideBanner();
    H.controls(['move']);
    P.controls = true; G.free = true; G.prompt = null;
    G.gateArmed = true;
    await new Promise(function (res) { G.resolveGate = res; });
    G.free = false; endPrompt(false);
    await gateSequence(ch);
  }

  /* She tries the gate; it is locked, and the stone wakes. The camera then goes in on the board. */
  async function gateSequence(ch) {
    var l = ch.L, gate = ch.gate, gx = l.gateX;
    P.controls = false; P.vx = 0;
    H.controls([]);
    RM.input.clearEdges();
    G.yawOverride = 2.3; G.poseOverride = 'push';
    RM.sfx('gate_touch', { volume: 0.8 });
    H.say(l.lines.locked, { hold: 1.4, door: true });
    var near = nearShot(ch);
    camTo(near.pos, near.look, 1.5);
    await RM.wait(1.5);
    H.say(l.lines.wait, { hold: 1.5 });      // the gate shakes and rumbles
    V.soon(['gateLook', 'gateUnlock', 'gateLearn', 's06Look']);
    RM.sfx('rumble', { volume: 0.9 });
    RM.duck(0.4, 2);
    cam.shake = 0.18;
    gate.shake(1.5, 0.07);
    var top = gate.group.position.clone(); top.y = gate.topY - 0.6; top.z += 0.7;
    for (var d = 0; d < 6; d++) RM.fx.dust(top.clone().add(new THREE.Vector3((Math.random() - 0.5) * gate.doorW, 0, 0)), { count: 6, dir: { x: 0, y: -1.2, z: 0.2 }, gravity: -2, size: [0.25, 0.55], delay: 0.6 });
    G.poseOverride = 'look';
    await RM.wait(0.9);
    RM.music('music_puzzle', { fade: 1.5 });
    // she steps back out of the way while the camera goes in; she is not in the picture during the puzzle
    walkTo(gx - gate.outerHalfW - 1.6, 1.1, 3).then(function () { if (G.inPuzzle) mira.root.visible = false; });
    G.inPuzzle = true;
    await RM.wait(0.25);
    await gateZoom(ch, 1.7);
    await H.settled();
    H.hideBannerNow();
  }

  /* ---------------- the learning section begins ----------------
     PICK is the block the lesson starts with (x + y + 2, slide 5); BACK says where the lesson's last
     three blocks belong on the gate. Both are [row, column]. */
  var PICK = [0, 0], BACK = { b0: [2, 0], b1: [1, 2], b2: [0, 0] }, OUT = 0.42;
  var glow = null;

  /* The gate's board for the lesson: the expressions of the game's first gate. */
  function grid() {
    var n = 0;
    return { grid: cur.L.board.map(function (row) { return row.map(function (e) { return { id: ++n, expr: e }; }); }) };
  }
  function boardView(ch) {
    var b = ch.gate.board();
    H.puzzle(true);
    H.layout({ w: b.w, h: b.h, outer: ch.gate.outerHalfW, crest: ch.gate.lintelH + 0.15 });
    letterWeight(ch);
  }

  /* Expressions appear on the blocks, and all of them come forward out of the gate. Which belong
     together? To find that out, these expressions have to be learnt first. */
  async function blocksForward() {
    var ch = cur, gate = ch.gate;
    boardView(ch);
    H.say(ch.L.lines.responding, { hold: 1.0 });
    RM.sfx('blocks_respond', { volume: 0.8 });
    await gate.respond();
    await gate.reveal(grid());
    await H.settled();
    H.say('gateLook', { hold: 1.2 });
    await RM.wait(0.35);
    await forward(1);
    await H.settled();
    await H.say('gateUnlock', { hold: 1.2 });
    await V.at(1);
    lightUp(PICK);
    await H.settled();
    H.say('gateLearn', { hold: 1.6 });
    await H.settled();
  }
  /* All nine blocks slide out of the gate towards us, one after the other from the middle, and stay out. */
  function forward(to, quick) {
    var gate = cur.gate, mid = (cur.L.n - 1) / 2, all = [];
    gate.cellBlocks.forEach(function (row, r) {
      row.forEach(function (b, c) {
        var g = b.group, z0 = g.position.z, z1 = RM.Gate.REST_Z + OUT * to, d = quick ? 0 : Math.hypot(r - mid, c - mid) * 0.13;
        if (!quick) RM.wait(d + 0.02).then(function () { RM.sfx('tile_drop', { volume: 0.5, rate: 0.8 + Math.random() * 0.16 }); });
        all.push(RM.tween(quick ? 0.001 : 0.62, function (k) { g.position.z = U.lerp(z0, z1, k); }, E.outBackSoft, d));
      });
    });
    if (!quick) { cam.shake = Math.max(cam.shake, 0.05); RM.sfx('rumble', { volume: 0.35, rate: 1.2 }); }
    return Promise.all(all);
  }

  /* The frame of light round one block, as on slide 5. */
  function lightUp(cell) {
    var b = cur.gate.cellBlocks[cell[0]][cell[1]], w = RM.Gate.SW, h = RM.Gate.SH;
    glow = { b: b, v: { k: 0 }, frame: L.Frame(L.COLOR.right, 9), halo: L.nine(L.pictures.glow(), L.COLOR.right, 0) };
    glow.frame.size(w, h, 0.09); L.sizeNine(glow.halo.geometry, w + 0.8, h + 0.8, 0.6, 0.42);
    glow.halo.material.blending = THREE.AdditiveBlending; glow.halo.position.z = 0.02;
    b.group.add(glow.frame); b.group.add(glow.halo);
    RM.motion.to(glow, { k: 1 }, { dur: RM.motion.DURATION.REVEAL, ease: RM.motion.EASE.OUT });
    RM.sfx('hint', { volume: 0.5 });
  }
  function dropGlow() { if (!glow) return; RM.motion.stop(glow); glow.b.group.remove(glow.frame, glow.halo); glow = null; }
  function updateGlow(t) {
    if (!glow) return;
    glow.frame.position.z = RM.Gate.DEPTH / 2 + 0.03 + glow.b.liftCur;        // (on the face of the block)
    glow.frame.paint(glow.v.k, 1); glow.halo.material.opacity = glow.v.k * (0.5 + 0.25 * Math.sin(t * 3.2));
  }

  /* A block of the gate on the screen, in pixels (where the lesson's first block starts, and the last three go). */
  function cellRect(c) {
    var b = cur.gate.cellBlocks[c[0]][c[1]], p = b.group.getWorldPosition(new THREE.Vector3()), w = RM.Gate.SW / 2, h = RM.Gate.SH / 2, z = p.z + RM.Gate.DEPTH / 2, W = window.innerWidth, Hh = window.innerHeight;
    var a = new THREE.Vector3(p.x - w, p.y + h, z).project(camera), q = new THREE.Vector3(p.x + w, p.y - h, z).project(camera), x = (a.x + 1) / 2 * W, y = (1 - a.y) / 2 * Hh;
    return { x: x, y: y, w: (q.x + 1) / 2 * W - x, h: (1 - q.y) / 2 * Hh - y };
  }

  /* Straight to the gate (the title's skip button, or ?slide=27 in the address): it is awake already. */
  async function atGate() {
    var ch = chambers[0], gx = ch.L.gateX;
    H.setFade(1);
    setChamber(0); placeAt(gx - ch.gate.outerHalfW - 1.6);
    mira.root.visible = false;
    H.chip(ch.L.name, 0, RM.LEVELS.length);
    RM.music('music_puzzle', { fade: 1.5 }); RM.ambience(ch.ambience, { fade: 2 });
    V.soon(['gateLearn']);
    cam.mode = 'gate'; puzzlePose(ch, cam.pos, cam.look); updateCamera(0, elapsed);
    boardView(ch); H.askAway();
    await ch.gate.reveal(grid());
    forward(1, true);
    await H.fade(0, 0.6);
    lightUp(PICK);
    await RM.wait(0.7);
  }

  /* ---------------- slide 100: back at the gate ---------------- */
  async function ready() {
    var ch = cur, gate = ch.gate, view = wideShot(ch), keys = Object.keys(BACK);
    cam.mode = 'fixed'; cam.pos.copy(view.pos); cam.look.copy(view.look); updateCamera(0, elapsed);
    P.x = ch.L.gateX - gate.doorW / 2 - 0.3; P.y = 0; P.z = 0.75; P.vx = 0; P.facing = 1; P.scripted = true;
    mira.root.visible = true; mira.yaw = Math.PI / 2; G.yawOverride = Math.PI / 2 + 0.15; G.poseOverride = 'look';
    forward(0, true); gate.release();
    gate.cellBlocks.forEach(function (row) { row.forEach(function (b) { b.group.visible = true; }); });
    keys.forEach(function (k) { gate.cellBlocks[BACK[k][0]][BACK[k][1]].group.visible = false; });
    RM.music('music_explore', { fade: 2 });
    G.frozen = false; dirty = true;
    await L.transition.back({ overlay: overlay, places: BACK, rect: cellRect, landed: function (k, i) {
      var b = gate.cellBlocks[BACK[k][0]][BACK[k][1]];
      b.group.visible = true;
      RM.sfx('tile_drop', { volume: 0.5, rate: 0.95 + i * 0.08 });
    } });
    H.chip(ch.L.name, 0, RM.LEVELS.length);
    G.poseOverride = 'cheer'; G.gems = 0.6;
    RM.sfx('all_runes', { volume: 0.7 });
    RM.wait(1.6).then(function () { G.poseOverride = 'look'; });
    H.sayNow('gateReady', { good: true, hold: 1.6 });
    await H.settled();
    await RM.wait(0.5);
    H.showEnd(replay);
  }

  /* ---------------- movement ---------------- */
  /* Room for her picture beside a wall. The rules here work with a narrow figure (HALF), but a leg is
     stretched out well past that when she runs or jumps, and both are when she slides, so near stone
     she keeps this far away from it: no foot goes into a block, a slab or the side of a pit. */
  var ROOM = 0.74, ROOM_SLIDE = 1.12, ROOM_PIT = 0.84, STEP_BACK = 5;
  /* Where she may be instead of nx, with stone from x0 to x1 beside her. Too close to it already (she
     has just stepped off its edge, or stood up beside it), she is moved away quickly, not at once. */
  function keepOff(x0, x1, room, nx, dt) {
    if (P.x <= x0) return Math.min(nx, Math.max(x0 - room, P.x - STEP_BACK * dt));
    if (P.x >= x1) return Math.max(nx, Math.min(x1 + room, P.x + STEP_BACK * dt));
    return nx;
  }
  /* In the air, on her way towards that stone and still higher than its top: she will not come down on it. */
  function fallsShort(x0, x1, top) {
    if (P.grounded || P.y < top || !(P.x <= x0 && P.vx > 0 || P.x >= x1 && P.vx < 0)) return false;
    var x = P.x + P.vx * (P.vy + Math.sqrt(P.vy * P.vy - 2 * GRAV * (P.y - top))) / -GRAV, r = HALF * 0.9 + 0.02;
    return P.vx > 0 ? x + r <= x0 : x - r >= x1;
  }

  /* The highest ground under x that is not above yRef: an entry of ch.ground, or null. */
  function groundUnder(x, yRef) {
    var best = null, list = cur ? cur.ground : [];
    for (var i = 0; i < list.length; i++) {
      var g = list[i];
      if (g.off) continue;
      if (x + HALF * 0.9 > g.x0 && x - HALF * 0.9 < g.x1 && g.y <= yRef + 0.12 && (!best || g.y > best.y)) best = g;
    }
    return best;
  }

  function underOverhead(x) {
    var list = cur.overheads;
    for (var i = 0; i < list.length; i++) { var o = list[i]; if (x + HALF > o.x0 && x - HALF < o.x1) return o; }
    return null;
  }

  function updatePlayer(dt) {
    if (!cur) return;
    if (P.scripted) { RM.input.clearEdges(); return; }                  // (the story moves her)
    var inp = RM.input, dir = 0;
    if (P.jumpBuf > 0) P.jumpBuf -= dt;
    if (P.controls) {
      dir = inp.dir();
      if (inp.consume('up')) tryJump();
      if (inp.consume('down')) trySlide();
    } else inp.clearEdges();

    var h = P.sliding ? 0.72 : 1.68;
    if (P.pendingJump) {
      P.crouchT -= dt;
      P.vx = U.damp(P.vx, 0, 8, dt);
      if (P.crouchT <= 0) takeOff();
    } else if (P.sliding) {
      P.slideT += dt;
      P.vx = P.facing * Math.max(2.4, SLIDE_V0 * (1 - 0.6 * Math.min(1, P.slideT / SLIDE_DUR)));
      if (Math.random() < 0.5) RM.fx.dust(new THREE.Vector3(P.x - P.facing * 0.3, P.y + 0.05, 0.15), { count: 1, size: [0.2, 0.4], speed: [0.2, 0.6], color: '#cdb08a' });
      if ((P.slideT >= SLIDE_DUR || !P.grounded) && !underOverhead(P.x)) P.sliding = false;
    } else if (!P.grounded && P.jumpVx) {
      P.vx = P.jumpVx;
    } else if (P.grounded) {
      P.vx = approach(P.vx, dir * RUN, (dir ? ACC : DEC) * dt);
      if (dir) P.facing = dir;
    }
    // horizontal move with collisions
    var nx = P.x + P.vx * dt, room = P.sliding ? ROOM_SLIDE : ROOM;
    function wall(x0, x1) {
      var to = keepOff(x0, x1, room, nx, dt), into = P.vx * (to - nx) < 0;
      nx = to;
      if (!into || !P.grounded && P.vy > 0) return;       // (on the way up beside it she goes on over the top)
      P.sliding = false; bump();
    }
    cur.solids.forEach(function (s) {
      if (P.y + 0.03 < s.y1 && P.y + h > s.y0) wall(s.x0, s.x1);
      else if (fallsShort(s.x0, s.x1, s.y1)) nx = keepOff(s.x0, s.x1, room, nx, dt);
    });
    cur.overheads.forEach(function (o) { if (P.y + h > o.y && P.y < o.y + 1.4) wall(o.x0, o.x1); });
    // down in a pit its walls hold her: she does not fall through the lane on the far side
    if (!P.grounded) {
      cur.ground.forEach(function (g) {
        if (g.off || g.y > 0.01) return;
        if (P.y < -0.05) {
          var to = keepOff(g.x0, g.x1, ROOM_PIT, nx, dt);
          if (P.vx * (to - nx) < 0 && P.vy <= 0) P.vx = P.jumpVx = 0;
          nx = to;
        } else if (fallsShort(g.x0, g.x1, 0)) nx = keepOff(g.x0, g.x1, ROOM_PIT, nx, dt);
      });
    }
    var maxX = G.gateArmed ? Math.min(cur.maxX, cur.gateTouchX) : cur.maxX;
    if (nx > maxX) { nx = maxX; if (P.vx > 0) P.vx = 0; }
    if (nx < cur.minX && P.vx <= 0) { nx = Math.max(nx, Math.min(P.x, cur.minX)); P.vx = 0; }
    P.x = nx;

    // vertical
    if (P.grounded) {
      var g1 = groundUnder(P.x, P.y);
      if (!g1 || g1.y < P.y - 0.05) { P.grounded = false; P.on = null; P.coyote = COYOTE; P.vy = 0; P.jumpY = P.y; }
      else { P.y = g1.y; P.on = g1; P.stoodX = P.x; }
    }
    if (!P.grounded) {
      P.coyote -= dt;
      var yPrev = P.y;
      P.vy += GRAV * dt;
      P.y += P.vy * dt;
      var g2 = groundUnder(P.x, yPrev);
      if (g2 && P.vy <= 0 && P.y <= g2.y) {
        var impact = -P.vy;
        P.y = g2.y; P.grounded = true; P.on = g2; P.vy = 0; P.jumpVx = 0;
        if (P.sliding === false && impact > 4) { P.landT = 0.2; RM.sfx('land', { volume: 0.65 }); RM.fx.dust(new THREE.Vector3(P.x, P.y + 0.05, 0.1), { count: 10, color: '#cdb08a' }); }
        P.vx *= 0.35;
        if (P.jumpBuf > 0 && P.controls) { P.jumpBuf = 0; tryJump(); }
      }
      if (yPrev > cur.waterY + 0.2 && P.y <= cur.waterY + 0.2) { RM.fx.splash(new THREE.Vector3(P.x, cur.waterY + 0.1, 0)); RM.sfx('fall', { volume: 0.7 }); }
      if (P.y < cur.killY) respawn();
    }
    if (P.grounded) P.safeX = lastSafe(P.x);
    if (P.landT > 0) P.landT -= dt;

    // gate trigger
    if (G.gateArmed && P.grounded && P.x >= cur.gateTouchX - 0.02) {
      G.gateArmed = false; P.controls = false; P.vx = 0; P.sliding = false;
      if (G.resolveGate) { var r = G.resolveGate; G.resolveGate = null; r(); }
    }
  }

  function lastSafe(x) {
    var cps = cur.checkpoints || [cur.startX], best = cps[0];
    cps.forEach(function (c) { if (c <= x + 0.01) best = Math.max(best, c); });
    return best;
  }

  function approach(v, t, d) { return v < t ? Math.min(t, v + d) : Math.max(t, v - d); }

  var lastBump = 0;
  function bump() {
    if (Math.abs(P.vx) > 2 && elapsed - lastBump > 0.6) {
      lastBump = elapsed; RM.sfx('bump', { volume: 0.4 });
      var s = O.spotAt(cur, P.x, 0.4);
      if (s) { s.bumps = (s.bumps || 0) + 1; if (s.bumps >= 4) { s.bumps = 0; s.misses = Math.max(s.misses, 2); } }
    }
    P.vx = 0;
  }

  /* The next place to stand past the edge in front of her, when it is near enough for a jump:
     returns the x to aim for, or null. */
  function aim(reach) {
    var f = P.facing, list = cur.ground, here = null, best = null, bestD = 0;
    if (P.on && !P.on.off) here = P.on;
    else for (var i = 0; i < list.length; i++) { var g = list[i]; if (!g.off && Math.abs(g.y - P.jumpY) < 0.06 && P.x >= g.x0 - 0.6 && P.x <= g.x1 + 0.6) here = g; }
    var edge = here ? (f > 0 ? here.x1 : here.x0) : P.x, stand = P.grounded || P.coyote > 0;
    if (stand && (!here || (edge - P.x) * f > 3.4)) return null;
    // tiles and lanes that touch count as one piece: jump from the end of it
    if (stand) for (var guard = 0; guard < 12; guard++) {
      var ext = list.find(function (g) { return !g.off && Math.abs(g.y - P.y) < 0.06 && (f > 0 ? g.x0 <= edge + 0.06 && g.x1 > edge + 0.06 : g.x1 >= edge - 0.06 && g.x0 < edge - 0.06); });
      if (!ext) break;
      edge = f > 0 ? ext.x1 : ext.x0;
      if ((edge - P.x) * f > 3.4) return null;
    }
    list.forEach(function (g) {
      if (g === here || g.off || g.y > P.jumpY + 0.06 && stand) return;
      var x0 = g.x0, x1 = g.x1;
      var near = f > 0 ? x0 : x1, far = f > 0 ? x1 : x0, d = (near - edge) * f;
      if (d < 0.05 && !((far - P.x) * f > 0.6 && !stand)) return;
      if (d > reach) return;
      var to = near + f * Math.min(0.9, (x1 - x0) / 2);
      if (!stand && (to - P.x) * f < 0.2) to = P.x + f * Math.min(1.4, Math.max(0.3, (far - P.x) * f - 0.4));
      if (best === null || d < bestD) { best = to; bestD = d; }
    });
    return best;
  }
  // A fixed forward jump: the forward speed is set once, at take-off. When a gap lies just ahead it is
  // the speed that lands safely past the far edge, so a timely jump never falls short; a jump from much
  // too far away still can, and that fall goes back to a checkpoint.
  function jumpSpeed() {
    var T = 2 * JUMP_VY / -GRAV, to = aim(REACH);
    if (to === null) return JUMP_VX;
    return U.clamp((to - P.x) * P.facing / T, JUMP_VX, JUMP_VX * 1.7);
  }

  function takeOff() {
    P.jumpY = P.y;
    var v = jumpSpeed();
    P.pendingJump = false; P.grounded = false; P.on = null; P.vy = JUMP_VY; P.jumpVx = P.facing * v; P.vx = P.jumpVx; P.coyote = 0;
    RM.sfx('jump', { volume: 0.7, rate: 0.95 + Math.random() * 0.1 });
    RM.fx.dust(new THREE.Vector3(P.x, P.y + 0.05, 0.1), { count: 6, size: [0.2, 0.4] });
  }

  function tryJump() {
    if (P.pendingJump) return;
    if (P.grounded || P.coyote > 0) {
      if (P.sliding) { if (underOverhead(P.x)) return; P.sliding = false; }
      P.pendingJump = true; P.crouchT = 0.06;
      arrowUsed('jump');
      return;
    }
    P.jumpBuf = 0.14;                       // pressed just before landing: she jumps as she lands
  }
  function trySlide() {
    if (!P.grounded || P.sliding || P.pendingJump) return;
    // no room to stretch out: a block stands right in front of her
    if (cur.solids.some(function (s) { return P.y + 0.03 < s.y1 && (P.facing > 0 ? P.x <= s.x0 && s.x0 - P.x < ROOM_SLIDE + 0.2 : P.x >= s.x1 && P.x - s.x1 < ROOM_SLIDE + 0.2); })) return;
    P.sliding = true; P.slideT = 0;
    arrowUsed('slide');
    RM.sfx('slide', { volume: 0.75 });
  }

  async function respawn() {
    if (G.respawning) return;
    G.respawning = true;
    G.respawns = (G.respawns || 0) + 1;
    var keep = P.controls, s = O.spotAt(cur, P.stoodX === undefined ? P.x : P.stoodX, 0.3), ch = cur;      // (the place she fell from)
    if (s) s.misses++;
    P.controls = false;
    await H.fade(1, 0.22);
    if (cur !== ch) { G.respawning = false; return; }
    var x = P.safeX, g = groundUnder(x, 50);
    P.x = x; P.y = g ? g.y : 0; P.on = g; P.vx = 0; P.vy = 0; P.jumpVx = 0; P.grounded = true; P.sliding = false; P.pendingJump = false; P.facing = 1; P.jumpBuf = 0;
    RM.input.clearEdges();
    followTarget(cam.pos, cam.look);
    RM.sfx('respawn', { volume: 0.6 });
    await H.fade(0, 0.3);
    RM.fx.sparkle(new THREE.Vector3(P.x, 0.9, 0.2), { count: 18, color: '#d8fff6', color2: '#3fe0c4', speed: [0.6, 1.8] });
    P.controls = keep;
    G.respawning = false;
  }

  /* ---------------- prompts, explorer pose ----------------
     A move is explained the first time it is needed and not again, unless she has missed it twice at the
     same place. The floating arrow is stricter: once she has made the move there it never comes back. */
  function arrowUsed(k) { if (G.prompt && G.prompt.cue === k) G.arrows[k] = true; }
  function endPrompt(done) {
    var p = G.prompt;
    if (!p) return;
    G.prompt = null;
    if (done) { G.taught[p.key] = true; p.s.misses = 0; if (p.cue) G.arrows[p.cue] = true; }
    H.hideBanner();
    if (P.controls) H.controls(['move']);
  }
  function updatePrompts(t) {
    var cues = cur.cues || {}, cue = null;
    if (G.free && P.controls && cur.spots) {
      var s = O.spotAt(cur, P.x), p = G.prompt;
      if (p && P.grounded && P.x > p.s.x1 - 0.15) { endPrompt(true); p = null; }
      if (p && P.x < p.s.from - 1.5) { endPrompt(false); p = null; }
      if (s && !p && P.x < s.x1) {
        var key = s.teach && !G.taught[s.teach] ? s.teach : s.misses >= 2 ? s.need : null, W = key && RM.TEACH[key];
        if (W) { G.prompt = p = { s: s, key: key, cue: W.cue }; H.say(W.text, { hold: 0.8 }); H.controls(W.controls, W.cue); }
      }
      if (p && p.cue && !G.arrows[p.cue] && P.grounded && P.x < p.s.x0 + 0.5) cue = p;
    }
    ['jump', 'slide'].forEach(function (k) {
      var q = cues[k]; if (!q) return;
      q.visible = !!cue && cue.cue === k;
      if (!q.visible) return;
      var bob = Math.sin(t * 4) * 0.1;
      if (k === 'slide') q.position.set(cue.s.x0 - 0.45, 2.75 + bob, 1.4);
      else q.position.set(cue.s.x0 - 0.35, (cue.s.h || 0) + 2.15 + bob, 0.9);
    });
  }

  function updateExplorer(dt, t) {
    var st, calm = false;
    if (G.poseOverride && G.poseOverride !== 'walk') st = G.poseOverride;
    else if (P.sliding) st = 'slide';
    else if (P.pendingJump) st = 'crouch';
    else if (!P.grounded) st = P.vy > 0 ? 'jump' : 'fall';
    else if (P.landT > 0) st = 'land';
    else if (G.poseOverride === 'walk') st = 'walk';
    else if (Math.abs(P.vx) > 0.35) st = 'run';
    else { st = 'idle'; calm = true; }
    mira.setState(st);
    if (G.yawOverride !== null && G.yawOverride !== undefined) mira.yawTarget = G.yawOverride;
    else {
      var moving = Math.abs(P.vx) > 0.3 || !P.grounded;
      var off = moving ? 0.32 : 0.62;
      mira.yawTarget = P.facing > 0 ? Math.PI / 2 - off : -Math.PI / 2 + off;
    }
    mira.root.position.set(P.x, P.y, P.z);
    mira.update(dt, { speed: P.vx, vy: P.vy, grounded: P.scripted || P.grounded, t: t, calm: calm,
      low: P.sliding && !P.scripted && cur.overheads.some(function (o) { return P.x > o.x0 - 1.6 && P.x < o.x1 + 1.6; }) });
    var gr = P.scripted ? { y: 0 } : groundUnder(P.x, P.y + 0.01), gy = gr ? gr.y : -50;
    blob.position.set(P.x, gy + 0.03, P.z + 0.05);
    var hgt = Math.max(0, P.y - gy);
    blob.material.opacity = U.clamp(1 - hgt * 0.45, 0, 1) * (mira.root.visible ? 1 : 0);
    var s = P.sliding || mira.state === 'slide' ? 1.6 : 1;
    blob.scale.set(s * (1 - Math.min(5, hgt) * 0.1), 1, 1);
  }

  /* ---------------- camera ---------------- */
  function tanV() { return Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)); }
  function followTarget(outPos, outLook) {
    if (!cur) return;
    var tanH = tanV();
    var dist = cur.cameraDist, needW = 11.5;
    var visW = 2 * dist * tanH * camera.aspect;
    if (visW < needW) dist = needW / (2 * tanH * camera.aspect);
    var lead = P.facing * (camera.aspect < 1 ? 0.6 : 1.5);
    var lx = U.clamp(P.x + lead, cur.minX + 2.5, cur.maxX - 1.5);
    var py = Math.max(0, P.y);
    outLook.set(lx, cur.lookY + py * 0.5, -0.6);
    outPos.set(lx, cur.cameraY + py * 0.45 + (dist - cur.cameraDist) * 0.1, dist);
  }

  /* The puzzle view looks straight at the board, and the board fills its part of the screen (the
     HUD says which: everything under the question) with the same thin margin on both sides. */
  function puzzlePose(ch, outPos, outLook) {
    var b = ch.gate.board(), r = H.boardRect(b.w, b.h, ch.gate.lintelH + 0.15), W = window.innerWidth, h = window.innerHeight;
    var d = h / (2 * tanV() * r.s), x = b.x - (r.x + r.w / 2 - W / 2) / r.s, y = b.y + (r.y + r.h / 2 - h / 2) / r.s;
    outLook.set(x, y, b.z); outPos.set(x, y, b.z + d);
  }
  // the smaller the blocks are on the screen, the heavier their letters
  function letterWeight(ch) {
    var b = ch.gate.board(), px = H.boardRect(b.w, b.h, ch.gate.lintelH + 0.15).s * RM.Gate.SW;
    if (RM.tex.faceWeight(U.lerp(0.045, 0, U.clamp((px - 56) / 64, 0, 1)))) ch.gate.repaint();
  }
  // she tries the gate: a little closer than the running view, from her left
  function nearShot(ch) {
    var gx = ch.L.gateX, k = Math.max(1, 1.25 / camera.aspect);
    return { pos: new THREE.Vector3(gx - 3.4, 2.5, 7.4 * k), look: new THREE.Vector3(gx - 0.7, 1.95, -0.7) };
  }
  // the whole gate with the head over it and Mira in front, between the banner and the button below
  function wideShot(ch) {
    var g = ch.gate, gx = ch.L.gateX, z = g.group.position.z, th = tanV();
    var d = Math.max(g.topY / 1.32 / th, (g.outerHalfW + 1.3) / (th * camera.aspect) + 1.3), cy = g.topY / 2 - 0.07 * d * th;
    return { pos: new THREE.Vector3(gx - 1.9, cy + 0.35, z + d), look: new THREE.Vector3(gx - 0.45, cy, z) };
  }
  /* From the running view in to the board, on an arc that starts low at the gate's left. */
  function gateZoom(ch, dur) {
    var p0 = cam.pos.clone(), l0 = cam.look.clone(), p1 = new THREE.Vector3(), l1 = new THREE.Vector3(), m = new THREE.Vector3();
    camMove++; cam.mode = 'tween';
    return RM.tween(dur, function (k) {
      puzzlePose(ch, p1, l1);
      m.set(U.lerp(p0.x, p1.x, 0.5) - 1.1, Math.min(p0.y, p1.y) * 0.62, U.lerp(p0.z, p1.z, 0.62));
      var a = (1 - k) * (1 - k), b = 2 * k * (1 - k), c = k * k;
      cam.pos.set(p0.x * a + m.x * b + p1.x * c, p0.y * a + m.y * b + p1.y * c, p0.z * a + m.z * b + p1.z * c);
      cam.look.lerpVectors(l0, l1, k);
    }, E.inOutCubic).then(function () { cam.mode = 'gate'; });
  }

  // walk Mira across the floor to (x, z), facing the way she goes (the lane itself only moves her along x)
  function walkTo(x, z, speed) {
    var x0 = P.x, z0 = P.z, dx = x - x0, dz = z - z0, dist = Math.hypot(dx, dz);
    if (dist < 0.02) return Promise.resolve();
    G.poseOverride = 'walk'; G.yawOverride = Math.atan2(dx, dz);
    P.scripted = true; P.vx = speed || 2.2;
    return RM.tween(Math.max(0.3, dist / (speed || 2.2)), function (k) { P.x = x0 + dx * k; P.z = z0 + dz * k; }, E.inOutSine)
      .then(function () { G.poseOverride = null; G.yawOverride = null; P.vx = 0; });
  }

  var camMove = 0;      // (a new camera move takes over from one that is still going on)
  function camTo(pos, look, dur, ease) {
    var p0 = cam.pos.clone(), l0 = cam.look.clone(), id = ++camMove;
    cam.mode = 'tween';
    return RM.tween(dur, function (k) { if (cam.mode !== 'tween' || id !== camMove) return; cam.pos.lerpVectors(p0, pos, k); cam.look.lerpVectors(l0, look, k); }, ease || E.inOutCubic).then(function () { if (cam.mode === 'tween' && id === camMove) cam.mode = 'fixed'; });
  }

  function updateCamera(dt, t) {
    if (cam.mode === 'follow') {
      followTarget(tmpV, tmpV2);
      cam.pos.x = U.damp(cam.pos.x, tmpV.x, 4, dt); cam.pos.y = U.damp(cam.pos.y, tmpV.y, 3, dt); cam.pos.z = U.damp(cam.pos.z, tmpV.z, 3, dt);
      cam.look.x = U.damp(cam.look.x, tmpV2.x, 4, dt); cam.look.y = U.damp(cam.look.y, tmpV2.y, 3, dt); cam.look.z = U.damp(cam.look.z, tmpV2.z, 3, dt);
    } else if (cam.mode === 'gate' && cur && cur.gate) {
      puzzlePose(cur, cam.pos, cam.look);
    } else if (cam.mode === 'title') RM.title.frame(dt, t);
    camera.position.copy(cam.pos);
    if (cam.shake > 0.001) {
      var a = calmMotion() ? cam.shake * 0.2 : cam.shake;
      camera.position.x += (Math.random() - 0.5) * a; camera.position.y += (Math.random() - 0.5) * a;
      cam.shake *= Math.exp(-2.2 * dt);
    }
    camera.lookAt(cam.look);
    // on a tall screen the board is seen from further away: the haze thins out, so its blocks stay bright
    G.clear = U.damp(G.clear || 1, cam.mode === 'gate' ? Math.min(1, 7.5 / cam.pos.distanceTo(cam.look)) : 1, 5, dt);
    if (G.haze !== undefined) scene.fog.density = G.haze * G.clear;
  }

  /* ---------------- once more ---------------- */
  function replay() {
    RM.cancelAll();
    G.taught = {}; G.arrows = {}; G.inPuzzle = false; G.resolveGate = null; G.gateArmed = false; G.free = false; G.prompt = null;
    G.respawning = false; G.gems = 0; G.frozen = false; cam.shake = 0;
    L.lesson.shut(); L.lesson.empty(); overlay.set(false); dropGlow();
    H.puzzle(false); H.forgetControls();
    chambers[0].rebuildGate();
    H.hideBannerNow(); H.hideChip(); H.setFade(0);
    mira.root.visible = true;
    RM.sfx('ui_click', { volume: 0.6 });
    run(0).catch(function (e) { console.error(e); });
  }

  /* ---------------- loop ---------------- */
  function loop(now) {
    requestAnimationFrame(loop);
    var real = Math.min(CFG.maxDt, Math.max(0, (now - lastT) / 1000)) * CFG.timeScale, dt = G.paused ? 0 : real;
    lastT = now;
    if (document.hidden) return;
    elapsed += dt;
    RM.motion.tick(real);                // menus and buttons, which also work while the lesson is paused
    RM.updateJobs(dt);
    V.update(dt);
    // while the lesson is on, the gate behind it is one still picture
    var live = !G.frozen || dirty;
    if (cur && live) {
      updatePlayer(dt);
      updatePrompts(elapsed);
      updateExplorer(dt, elapsed);
      cur.update(dt, elapsed);
      updateGlow(elapsed);
      if (G.gems) cur.gate.gems.forEach(function (g, i) { g.ring.emissiveIntensity = U.damp(g.ring.emissiveIntensity, G.gems * (0.55 + 0.55 * Math.sin(elapsed * 3.4 - i * 0.9)), 8, dt); });
      passages.forEach(function (pg) { pg.update(elapsed); });
      updateLamps();
      updateCamera(dt, elapsed);
      // the sun's shadow box follows the action
      sun.position.set(cam.look.x + sunDir.x * 30, sunDir.y * 30, sunDir.z * 30);
      sun.target.position.set(cam.look.x, 0, -1);
      sky.position.copy(camera.position);
    } else RM.nature.time.value = elapsed;
    L.lesson.update(dt);
    overlay.update(dt);
    RM.fx.update(dt);
    if (live) { renderer.render(scene, camera); if (overlay.wants(dirty)) overlay.back.grab(); dirty = false; }
    overlay.render();
  }

  /* The lesson board is made for the shape of the screen. Making one takes a moment, so while the window is
     being resized it is only fitted to it, and made anew once that is over. */
  var later = 0;
  function buildBoard(first) {
    overlay.build(window.innerWidth, window.innerHeight);
    L.lesson.fit(first);
    RM.fx.setScale(RM.fx.scene === scene ? camera : overlay.cam, renderer.domElement.height);
    dirty = true;
  }
  function onResize() {
    var w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    setFov(G.fov);
    RM.fx.setScale(camera, renderer.domElement.height);
    H.layout();
    if (H.pzOn) letterWeight(cur);
    dirty = true;
    if (!overlay.board) return;
    clearTimeout(later); later = setTimeout(function () { buildBoard(false); }, 120);
  }

  /* The lens: null is the game's own (a little wider on a tall screen); the title has one of its own. */
  function setFov(v) {
    var f = v || (camera.aspect < 0.8 ? 55 : 45);
    G.fov = v || null;
    if (camera.fov === f && G.fovAspect === camera.aspect) return;
    G.fovAspect = camera.aspect; camera.fov = f;
    camera.updateProjectionMatrix();
    RM.fx.setScale(camera, renderer.domElement.height);
  }

  boot().catch(function (e) { console.error(e); var t = document.getElementById('loadText'); if (t) t.textContent = T('loadFailed'); });
})();
