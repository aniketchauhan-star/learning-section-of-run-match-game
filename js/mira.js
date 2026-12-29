/* Rune Match 3D: the explorer. One model at one scale for every action (deck page 89):
   idle, run, takeoff crouch, jump, fall, grounded landing with bent knees, a full-length
   low slide, palm on the gate, wave and celebrate. Built from simple shapes in the deck's
   outfit: brown ponytail with a yellow tie, mustard jacket with cream rolled cuffs, white
   shirt, teal scarf, slate cargo pants with rolled cuffs, buckled brown boots, tan backpack
   and a brown wristband. The model faces +Z; feet sit on the root's origin. */
(function () {
  'use strict';
  var RM = window.RM;
  var U = RM.util;

  var L1 = 0.36, L2 = 0.36, FOOT = 0.06, HIP_JOINT = 0.02;
  var STAND_HIP = L1 + L2 + FOOT + HIP_JOINT; // 0.80

  function mat(color, o) {
    return new THREE.MeshStandardMaterial(Object.assign({ color: color, roughness: 0.78, metalness: 0 }, o || {}));
  }

  function Mira() {
    var self = this;
    var M = this.mats = {
      skin: mat('#f0bf98', { roughness: 0.62 }),
      hair: mat('#6a3a1d', { roughness: 0.55 }),
      hairHi: mat('#8a4f27', { roughness: 0.5 }),
      tie: mat('#f3c32b', { roughness: 0.5 }),
      jacket: mat('#d8a12a'),
      jacketDark: mat('#b07f18'),
      cream: mat('#f4e6c6'),
      shirt: mat('#fbf8f0'),
      scarf: mat('#1d8c88', { roughness: 0.7 }),
      pants: mat('#3b4753'),
      pantsCuff: mat('#56636f'),
      pocket: mat('#33404b'),
      boot: mat('#7a4828', { roughness: 0.6 }),
      sole: mat('#3d2415'),
      buckle: mat('#e0b74c', { metalness: 0.6, roughness: 0.35 }),
      pack: mat('#c69c5e'),
      packDark: mat('#9c7440'),
      strap: mat('#7d5631'),
      band: mat('#6b3f22'),
      roll: mat('#6f7a5a'),
      eyeWhite: mat('#ffffff', { roughness: 0.3 }),
      iris: mat('#3b2414', { roughness: 0.3 }),
      pupil: mat('#120a05', { roughness: 0.2 }),
      shine: new THREE.MeshBasicMaterial({ color: '#ffffff' }),
      mouth: mat('#9a3b2b', { roughness: 0.5 }),
      blush: new THREE.MeshBasicMaterial({ color: '#f29a86', transparent: true, opacity: 0.45, depthWrite: false }),
      brow: mat('#4a2814')
    };

    var root = this.root = new THREE.Group();
    root.name = 'explorer';
    var body = this.body = new THREE.Group();   // pivot at the hips; y = hip height, x-rotation = whole-body pitch
    root.add(body);
    var J = this.J = {};

    function add(parent, geo, m, x, y, z, sx, sy, sz) {
      var mesh = new THREE.Mesh(geo, m);
      mesh.position.set(x || 0, y || 0, z || 0);
      if (sx !== undefined) mesh.scale.set(sx, sy, sz);
      mesh.castShadow = true; mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    }
    function joint(parent, x, y, z) { var g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; }
    var S = function (r, w, h) { return new THREE.SphereGeometry(r, w || 20, h || 14); };
    var C = function (rt, rb, h, seg) { return new THREE.CylinderGeometry(rt, rb, h, seg || 16); };
    var RB = function (w, h, d, r) { return new THREE.RoundedBoxGeometry(w, h, d, 2, r); };

    J.hips = joint(body, 0, 0, 0);
    // pelvis / belt
    add(J.hips, C(0.168, 0.176, 0.16, 20), M.pants, 0, -0.02, 0, 1, 1, 0.8);
    add(J.hips, new THREE.TorusGeometry(0.172, 0.022, 8, 24), M.band, 0, 0.055, 0, 1, 1, 0.8).rotation.x = Math.PI / 2;
    add(J.hips, new THREE.BoxGeometry(0.06, 0.045, 0.02), M.buckle, 0, 0.055, 0.14);

    // ---- spine / torso ----
    J.spine = joint(J.hips, 0, 0.04, 0);
    add(J.spine, C(0.162, 0.182, 0.42, 22), M.jacket, 0, 0.2, 0, 1, 1, 0.78);
    add(J.spine, new THREE.BoxGeometry(0.1, 0.33, 0.02), M.shirt, 0, 0.2, 0.135);
    add(J.spine, new THREE.BoxGeometry(0.025, 0.36, 0.03), M.jacketDark, -0.06, 0.2, 0.133).rotation.z = 0.06;
    add(J.spine, new THREE.BoxGeometry(0.025, 0.36, 0.03), M.jacketDark, 0.06, 0.2, 0.133).rotation.z = -0.06;
    add(J.spine, new THREE.BoxGeometry(0.07, 0.05, 0.02), M.jacketDark, 0.105, 0.14, 0.13); // pocket flap
    add(J.spine, new THREE.BoxGeometry(0.07, 0.05, 0.02), M.jacketDark, -0.105, 0.14, 0.13);
    // collar + scarf
    add(J.spine, C(0.1, 0.13, 0.06, 18), M.jacket, 0, 0.42, -0.01, 1, 1, 0.85);
    add(J.spine, new THREE.TorusGeometry(0.098, 0.042, 10, 22), M.scarf, 0, 0.425, 0.005).rotation.x = Math.PI / 2;
    var tail = add(J.spine, new THREE.BoxGeometry(0.07, 0.17, 0.03), M.scarf, -0.045, 0.33, 0.145);
    tail.rotation.z = 0.25; tail.rotation.x = -0.12;
    // backpack + straps + bedroll
    add(J.spine, RB(0.3, 0.34, 0.15, 0.045), M.pack, 0, 0.21, -0.2);
    add(J.spine, RB(0.31, 0.11, 0.16, 0.03), M.packDark, 0, 0.33, -0.205);
    add(J.spine, RB(0.16, 0.13, 0.06, 0.025), M.packDark, 0, 0.14, -0.29);
    add(J.spine, new THREE.BoxGeometry(0.035, 0.012, 0.02), M.buckle, 0, 0.27, -0.288);
    add(J.spine, C(0.055, 0.055, 0.34, 14), M.roll, 0, 0.42, -0.2).rotation.z = Math.PI / 2;
    [-1, 1].forEach(function (s) {
      var st = add(J.spine, new THREE.BoxGeometry(0.035, 0.36, 0.015), M.strap, s * 0.1, 0.22, 0.142);
      st.rotation.z = s * 0.05;
      add(J.spine, new THREE.BoxGeometry(0.035, 0.012, 0.25), M.strap, s * 0.1, 0.41, -0.03);
    });

    // ---- head ----
    J.neck = joint(J.spine, 0, 0.44, 0);
    add(J.neck, C(0.048, 0.055, 0.1, 12), M.skin, 0, 0.03, 0);
    J.head = joint(J.neck, 0, 0.06, 0);
    var HC = new THREE.Vector3(0, 0.19, 0.01), HR = 0.205;
    add(J.head, S(HR, 32, 24), M.skin, HC.x, HC.y, HC.z, 1, 1.02, 0.97);
    // ears
    [-1, 1].forEach(function (s) { add(J.head, S(0.04, 12, 10), M.skin, s * 0.2, HC.y - 0.01, 0.0, 0.6, 1, 0.8); });
    // face features placed on the sphere
    function onFace(x, y) { var z = Math.sqrt(Math.max(0, HR * HR - x * x - y * y)) * 0.97; return new THREE.Vector3(HC.x + x, HC.y + y, HC.z + z); }
    var faceParts = this.faceParts = { eyes: [] };
    [-1, 1].forEach(function (s) {
      var p = onFace(s * 0.074, -0.005);
      var eye = joint(J.head, p.x, p.y, p.z);
      var nrm = p.clone().sub(HC).normalize(); nrm.z += 0.9; nrm.normalize();
      eye.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), nrm);
      add(eye, S(0.046, 16, 12), M.eyeWhite, 0, 0, -0.012, 0.85, 1.12, 0.45);
      add(eye, S(0.033, 16, 12), M.iris, 0, -0.004, 0.002, 0.9, 1.1, 0.42);
      add(eye, S(0.017, 12, 10), M.pupil, 0, -0.004, 0.012, 1, 1.1, 0.4);
      var sh = add(eye, S(0.0095, 8, 6), M.shine, s * -0.011, 0.012, 0.018); sh.castShadow = false;
      faceParts.eyes.push(eye);
      var brow = add(J.head, new THREE.BoxGeometry(0.062, 0.013, 0.012), M.brow, p.x + s * 0.004, p.y + 0.072, p.z - 0.012);
      brow.rotation.z = -s * 0.16; brow.rotation.y = s * 0.35;
      var bl = add(J.head, new THREE.CircleGeometry(0.03, 16), M.blush, s * 0.118, HC.y - 0.06, 0);
      var bp = onFace(s * 0.118, -0.06); bl.position.copy(bp); bl.position.z += 0.004;
      bl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), bp.clone().sub(HC).normalize()); bl.castShadow = false;
    });
    var np = onFace(0, -0.035);
    add(J.head, S(0.017, 10, 8), M.skin, np.x, np.y, np.z + 0.008, 1, 0.9, 0.9);
    var mp = onFace(0, -0.085);
    var mouth = add(J.head, new THREE.TorusGeometry(0.034, 0.0085, 8, 16, Math.PI), M.mouth, mp.x, mp.y + 0.012, mp.z - 0.004);
    mouth.rotation.z = Math.PI; mouth.rotation.x = -0.25;
    faceParts.mouth = mouth;

    // hair
    var cap = add(J.head, new THREE.SphereGeometry(HR + 0.018, 32, 18, 0, Math.PI * 2, 0, Math.PI * 0.56), M.hair, HC.x, HC.y + 0.004, HC.z - 0.006, 1.03, 1.04, 1.04);
    cap.rotation.x = -0.42;
    add(J.head, S(0.205, 24, 18), M.hair, HC.x, HC.y + 0.01, HC.z - 0.06, 1.02, 1.0, 0.92);
    [[-0.11, 0.135, 0.13, 0.5], [-0.035, 0.155, 0.155, 0.2], [0.05, 0.155, 0.15, -0.15], [0.12, 0.13, 0.125, -0.5]].forEach(function (b) {
      var m = add(J.head, S(0.062, 14, 10), b[0] < 0 ? M.hair : M.hairHi, HC.x + b[0], HC.y + b[1] - 0.03, HC.z + b[2] - 0.035, 1.25, 0.6, 0.62);
      m.rotation.z = b[3];
    });
    [-1, 1].forEach(function (s) {
      var lock = add(J.head, S(0.05, 12, 10), M.hair, HC.x + s * 0.175, HC.y - 0.06, HC.z + 0.03, 0.42, 1.35, 0.7);
      lock.rotation.z = s * 0.12;
    });
    // ponytail: tie + spring chain
    J.tailBase = joint(J.head, 0, HC.y + 0.13, HC.z - 0.2);
    add(J.tailBase, new THREE.TorusGeometry(0.04, 0.017, 8, 16), M.tie, 0, 0, 0).rotation.x = 0.5;
    this.tail = [];
    var parent = J.tailBase, sizes = [0.058, 0.064, 0.056, 0.04], lens = [0.075, 0.1, 0.1, 0.085];
    for (var i = 0; i < 4; i++) {
      var seg = joint(parent, 0, i === 0 ? -0.01 : -lens[i - 1], i === 0 ? -0.02 : 0);
      add(seg, S(sizes[i], 14, 10), i % 2 ? M.hairHi : M.hair, 0, -lens[i] * 0.5, 0, 1, 1.6, 0.95);
      seg.rotation.x = 0.5 - i * 0.05;
      this.tail.push({ g: seg, rest: i === 0 ? 0.75 : 0.18, a: 0, v: 0, z: 0, vz: 0 });
      parent = seg;
    }

    // ---- arms ----
    function arm(side) {
      var s = side === 'L' ? 1 : -1;
      var sh = J['sh' + side] = joint(J.spine, s * 0.205, 0.37, 0);
      add(sh, S(0.065, 14, 10), M.jacket, 0, 0, 0);
      add(sh, C(0.058, 0.052, 0.26, 12), M.jacket, 0, -0.135, 0);
      var el = J['el' + side] = joint(sh, 0, -0.27, 0);
      add(el, S(0.052, 12, 10), M.jacket, 0, 0, 0);
      add(el, C(0.052, 0.05, 0.08, 12), M.jacket, 0, -0.04, 0);
      add(el, C(0.06, 0.06, 0.045, 14), M.cream, 0, -0.095, 0);
      add(el, C(0.04, 0.036, 0.13, 12), M.skin, 0, -0.17, 0);
      if (side === 'L') add(el, C(0.043, 0.043, 0.035, 12), M.band, 0, -0.215, 0);
      var hand = J['hand' + side] = joint(el, 0, -0.25, 0);
      add(hand, S(0.048, 12, 10), M.skin, 0, -0.02, 0.0, 0.95, 1.15, 0.7);
      add(hand, S(0.02, 8, 6), M.skin, s * 0.04, -0.005, 0.02, 1, 1.4, 1); // thumb
    }
    arm('L'); arm('R');

    // ---- legs ----
    function leg(side) {
      var s = side === 'L' ? 1 : -1;
      var hp = J['hip' + side] = joint(J.hips, s * 0.092, -HIP_JOINT, 0);
      add(hp, S(0.08, 14, 10), M.pants, 0, 0, 0);
      add(hp, C(0.078, 0.066, L1, 14), M.pants, 0, -L1 / 2, 0);
      add(hp, new THREE.BoxGeometry(0.035, 0.1, 0.085), M.pocket, s * 0.075, -L1 * 0.55, 0.0);
      var kn = J['kn' + side] = joint(hp, 0, -L1, 0);
      add(kn, S(0.066, 12, 10), M.pants, 0, 0, 0);
      add(kn, C(0.064, 0.058, L2 - 0.06, 14), M.pants, 0, -(L2 - 0.06) / 2, 0);
      add(kn, C(0.072, 0.072, 0.055, 14), M.pantsCuff, 0, -L2 + 0.1, 0);
      var an = J['an' + side] = joint(kn, 0, -L2, 0);
      add(an, C(0.062, 0.066, 0.09, 14), M.boot, 0, 0.03, 0);
      add(an, RB(0.12, 0.085, 0.215, 0.035), M.boot, 0, -0.018, 0.045);
      add(an, new THREE.BoxGeometry(0.125, 0.02, 0.22), M.sole, 0, -0.055, 0.045);
      add(an, new THREE.BoxGeometry(0.02, 0.03, 0.05), M.buckle, s * 0.064, 0.03, 0.01);
    }
    leg('L'); leg('R');

    // ---- state ----
    this.pose = this._basePose();
    this.state = 'idle';
    this.stateT = 0;
    this.phase = 0;
    this.blinkT = 2;
    this.yaw = Math.PI / 2;
    this.yawTarget = Math.PI / 2;
    this.lastStepIdx = 0;
    this.onStep = null;
    this.waveT = 0;
    this._prevHead = new THREE.Vector3();
    this._headVel = new THREE.Vector3();
    root.traverse(function (o) { if (o.isMesh) o.userData.explorer = true; });
    this.update(0, {});
  }

  Mira.STAND_HIP = STAND_HIP;

  Mira.prototype._basePose = function () {
    return { pitch: 0, hipY: STAND_HIP, lean: 0, twist: 0, headX: 0, headY: 0, headZ: 0,
      shLx: 0, shLz: 0.1, shRx: 0, shRz: -0.1, elL: -0.15, elR: -0.15, handL: 0, handR: 0,
      hipLx: 0, hipRx: 0, hipLz: 0.02, hipRz: -0.02, knL: 0.05, knR: 0.05, anL: 0, anR: 0, smile: 1 };
  };

  Mira.prototype.setState = function (s) {
    if (this.state === s) return;
    this.state = s; this.stateT = 0;
  };

  /* ctx: { speed (signed run speed), vy, grounded, t } */
  Mira.prototype._target = function (ctx) {
    var p = this._basePose(), t = ctx.t || 0, st = this.state, k;
    var sp = Math.abs(ctx.speed || 0);
    switch (st) {
      case 'idle':
      case 'think': {
        var br = Math.sin(t * 2.1);
        p.lean = 0.02 + br * 0.012; p.headY = Math.sin(t * 0.45) * 0.18; p.headX = st === 'think' ? -0.28 : Math.sin(t * 0.7) * 0.04;
        p.shLz = 0.12 + br * 0.015; p.shRz = -0.12 - br * 0.015; p.elL = -0.2; p.elR = -0.2;
        p.hipLx = -0.04; p.hipRx = 0.05; p.knL = 0.08; p.knR = 0.1;
        if (st === 'think') { p.shRx = -0.6; p.elR = -2.1; p.shRz = -0.25; p.headZ = 0.1; }
        break;
      }
      case 'run':
      case 'walk': {
        var ph = this.phase, legL = Math.sin(ph), legR = Math.sin(ph + Math.PI);
        var amp = st === 'walk' ? 0.5 : U.clamp(0.45 + sp * 0.1, 0.45, 0.85);
        p.hipLx = -amp * legL; p.hipRx = -amp * legR;
        p.knL = 0.18 + (st === 'walk' ? 0.55 : 1.05) * Math.max(0, Math.cos(ph));
        p.knR = 0.18 + (st === 'walk' ? 0.55 : 1.05) * Math.max(0, Math.cos(ph + Math.PI));
        p.anL = -0.2 * Math.max(0, Math.cos(ph)); p.anR = -0.2 * Math.max(0, Math.cos(ph + Math.PI));
        var aamp = st === 'walk' ? 0.45 : 0.75;
        p.shLx = aamp * legL; p.shRx = aamp * legR;
        p.elL = st === 'walk' ? -0.35 : -1.25; p.elR = p.elL;
        p.shLz = 0.12; p.shRz = -0.12;
        p.lean = st === 'walk' ? 0.05 : 0.2; p.twist = 0.12 * legL; p.headX = -0.06;
        p.bob = (st === 'walk' ? 0.02 : 0.045) * Math.abs(Math.cos(ph));
        break;
      }
      case 'crouch':
        p.hipLx = -0.75; p.hipRx = -0.55; p.knL = 1.35; p.knR = 1.15; p.lean = 0.42;
        p.shLx = 0.55; p.shRx = 0.55; p.elL = -0.25; p.elR = -0.25; p.headX = -0.2;
        break;
      case 'jump':
        p.hipLx = -1.05; p.knL = 1.55; p.hipRx = 0.35; p.knR = 0.75; p.anR = 0.3;
        p.shLx = -1.2; p.shLz = 0.55; p.shRx = 0.65; p.shRz = -0.45; p.elL = -0.5; p.elR = -0.6;
        p.lean = 0.14; p.headX = -0.12;
        break;
      case 'fall':
        p.hipLx = -0.45; p.knL = 0.55; p.hipRx = 0.18; p.knR = 0.35;
        p.shLx = -0.35; p.shLz = 1.05; p.shRx = -0.25; p.shRz = -1.05; p.elL = -0.3; p.elR = -0.3;
        p.lean = 0.05; p.headX = 0.12;
        break;
      case 'land':
        k = U.clamp(this.stateT / 0.22, 0, 1);
        var d = Math.sin(Math.min(1, k * 1.4) * Math.PI) * 0.85 + 0.15;
        p.hipLx = -0.75 * d; p.hipRx = -0.55 * d; p.knL = 1.35 * d; p.knR = 1.15 * d; p.lean = 0.4 * d;
        p.shLx = -0.45 * d; p.shRx = -0.4 * d; p.shLz = 0.35; p.shRz = -0.35; p.elL = -0.4; p.elR = -0.4;
        break;
      case 'slide':
        p.pitch = -1.12; p.lean = 0.3; p.headX = 0.62;
        p.hipLx = -0.55; p.knL = 0.08; p.anL = 0.35;
        p.hipRx = 0.25; p.knR = 1.75; p.anR = -0.2;
        p.shLx = 0.95; p.shLz = 0.3; p.elL = -0.15; p.handL = 0.6;
        p.shRx = -1.35; p.shRz = -0.35; p.elR = -0.45;
        break;
      case 'push':
        p.shRx = -1.42; p.shRz = -0.08; p.elR = -0.12; p.handR = -1.25;
        p.shLx = -0.15; p.shLz = 0.2; p.elL = -0.4;
        p.lean = 0.12; p.headX = -0.22; p.hipLx = -0.25; p.knL = 0.2; p.hipRx = 0.2; p.knR = 0.12;
        break;
      case 'wave':
        p.shRz = -2.55; p.shRx = -0.25; p.elR = -0.55 + Math.sin(t * 9) * 0.38; p.handR = 0.2;
        p.shLz = 0.55; p.shLx = 0.25; p.elL = -1.7; p.handL = 0.4;
        p.headZ = 0.12 + Math.sin(t * 2) * 0.04; p.headX = -0.05; p.lean = -0.02;
        p.hipLx = -0.05; p.hipRx = 0.08; p.hipLz = 0.06; p.hipRz = -0.06;
        break;
      case 'celebrate': {
        var c = Math.sin(t * 7);
        p.shLx = -2.75; p.shLz = 0.42 + c * 0.1; p.shRx = -2.75; p.shRz = -0.42 - c * 0.1; p.elL = -0.25; p.elR = -0.25;
        p.headX = -0.25; p.lean = -0.06;
        if (!ctx.grounded) { p.hipLx = -0.7; p.knL = 1.3; p.hipRx = -0.2; p.knR = 0.9; }
        break;
      }
      case 'cheer':
        p.shRx = -2.6; p.shRz = -0.25; p.elR = -1.1; p.shLz = 0.3; p.elL = -0.6; p.headX = -0.15;
        break;
      case 'look':
        p.headX = -0.32; p.headY = 0.35; p.shLz = 0.15; p.shRz = -0.15; p.lean = -0.04;
        break;
    }
    return p;
  };

  Mira.prototype.update = function (dt, ctx) {
    ctx = ctx || {};
    this.stateT += dt;
    var sp = Math.abs(ctx.speed || 0);
    if (this.state === 'run') this.phase += dt * (5 + sp * 2.6);
    else if (this.state === 'walk') this.phase += dt * 7;
    var target = this._target(ctx);
    var lam = this.state === 'run' || this.state === 'walk' ? 22 : this.state === 'slide' || this.state === 'land' || this.state === 'crouch' ? 20 : 10;
    var P = this.pose;
    for (var key in target) {
      if (P[key] === undefined) P[key] = target[key];
      P[key] = dt > 0 ? U.damp(P[key], target[key], lam, dt) : target[key];
    }
    // steps
    if ((this.state === 'run' || this.state === 'walk') && ctx.grounded) {
      var idx = Math.floor(this.phase / Math.PI + 0.5);
      if (idx !== this.lastStepIdx) { this.lastStepIdx = idx; if (this.onStep) this.onStep(this.state); }
    }
    this._apply(P, ctx, dt);
    // yaw
    var dy = this.yawTarget - this.yaw;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    this.yaw += dy * (1 - Math.exp(-12 * dt || 0));
    if (!dt) this.yaw = this.yawTarget;
    this.root.rotation.y = this.yaw;
    // blink
    this.blinkT -= dt;
    var blink = 1;
    if (this.blinkT < 0.13 && this.blinkT > 0) blink = 0.12;
    if (this.blinkT <= 0) this.blinkT = 2 + Math.random() * 3.5;
    this.faceParts.eyes.forEach(function (e) { e.scale.y = blink; });
    // ponytail spring
    this._tail(dt, ctx);
  };

  Mira.prototype._legExtent = function (hx, kn, an) {
    return L1 * Math.cos(hx) + L2 * Math.cos(hx + kn) + FOOT * Math.cos(hx + kn + an);
  };

  Mira.prototype._apply = function (P, ctx) {
    var J = this.J;
    J.hipL.rotation.set(P.hipLx, 0, P.hipLz);
    J.hipR.rotation.set(P.hipRx, 0, P.hipRz);
    J.knL.rotation.x = P.knL; J.knR.rotation.x = P.knR;
    J.anL.rotation.x = P.anL - (P.hipLx + P.knL) * 0.35;
    J.anR.rotation.x = P.anR - (P.hipRx + P.knR) * 0.35;
    J.spine.rotation.set(P.lean, P.twist, 0);
    J.head.rotation.set(P.headX, P.headY, P.headZ);
    J.shL.rotation.set(P.shLx, 0, P.shLz); J.shR.rotation.set(P.shRx, 0, P.shRz);
    J.elL.rotation.x = P.elL; J.elR.rotation.x = P.elR;
    J.handL.rotation.x = P.handL; J.handR.rotation.x = P.handR;
    this.body.rotation.x = P.pitch;
    // Ground-contact anchor: the lower foot rests on the ground, so bending the knees
    // lowers the hips instead of shrinking the model.
    var ext = Math.max(this._legExtent(P.hipLx, P.knL, P.anL), this._legExtent(P.hipRx, P.knR, P.anR)) + HIP_JOINT;
    var hipY;
    if (this.state === 'slide') hipY = 0.3;
    else hipY = ext;
    this.body.position.y = U.clamp(hipY, 0.25, STAND_HIP) + (P.bob || 0);
  };

  Mira.prototype._tail = function (dt, ctx) {
    if (!dt) return;
    var head = new THREE.Vector3();
    this.J.tailBase.getWorldPosition(head);
    var vel = head.clone().sub(this._prevHead).divideScalar(Math.max(dt, 1e-3));
    this._prevHead.copy(head);
    this._headVel.lerp(vel, 0.3);
    // convert world velocity into the explorer's local frame (z forward)
    var yaw = this.yaw, vx = this._headVel.x, vz = this._headVel.z;
    var fwd = vx * Math.sin(yaw) + vz * Math.cos(yaw);
    var side = vx * Math.cos(yaw) - vz * Math.sin(yaw);
    var vy = this._headVel.y;
    var t = ctx.t || 0;
    this.tail.forEach(function (s, i) {
      var target = s.rest + U.clamp(fwd * 0.09 + vy * 0.05, -0.5, 0.9) * (i === 0 ? 1 : 0.4) + Math.sin(t * 2 + i) * 0.03;
      var targetZ = U.clamp(-side * 0.08, -0.5, 0.5) * (i === 0 ? 1 : 0.5);
      s.v += (target - s.a) * 90 * dt; s.v *= Math.exp(-9 * dt); s.a += s.v * dt;
      s.vz += (targetZ - s.z) * 70 * dt; s.vz *= Math.exp(-8 * dt); s.z += s.vz * dt;
      s.g.rotation.x = s.a; s.g.rotation.z = s.z;
    });
  };

  /* Height of the collision box for the current pose. */
  Mira.prototype.height = function () { return this.state === 'slide' ? 0.72 : 1.68; };

  RM.Mira = Mira;
})();
