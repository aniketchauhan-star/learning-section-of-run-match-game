/* Rune Match: Mira drawn from the team's own 2D picture sheets (assets/images/mira/). A drop-in for the
   shape-built explorer in js/mira.js, with the same surface main.js uses: root, state, setState, yaw,
   yawTarget, update and onStep. The picture is an upright card at her feet that turns to face the
   camera. Side-view sheets face right and are mirrored when she faces left; the front sheet is used when
   she faces the camera and the back sheet when she walks away.
   Opened from the folder (file://) a browser does not hand picture files to the 3D view, so there the
   same sheets come from js/mira_sheets.js (made by tools/gen_sheets.mjs; js/boot.js loads it only then).
   If the frame map is missing, the 3D explorer stays in place. */
(function () {
  'use strict';
  var RM = window.RM;
  var D = RM && RM.MIRA_SPRITES;
  if (!D || !window.THREE) return;
  RM.Mira3D = RM.Mira;

  var TAU = Math.PI * 2;
  var WAVE = [0, 1, 2, 1, 0, 1, 2, 3];      // front sheet, top row
  // the crystal sheet: its parts ('clips' in the frame map: picture and milliseconds) are poses of their own.
  // see (she stops before it), take (reaches, grips), lift (up to her face), high (up into the light), pack (over her
  // shoulder into the bag), glad (a fist, and she stands again); at the very end raise and hop (from the front).
  // A part stays on its last picture until the next one is set. 'near' is her walk towards it.
  var CRYSTAL = D.anims.crystal, CLIPS = CRYSTAL && CRYSTAL.clips || {};
  var NOSHEET = { see: ['gate', 2], take: ['gate', 0], lift: ['gate', 3], high: ['gate', 3], pack: ['idle', 0], glad: ['gate', 3], raise: ['front', 4], hop: ['front', 6] };      // (without that sheet)
  function picture(name) { return CRYSTAL ? CRYSTAL.names.indexOf(name) : -1; }
  var FRONT = picture('joy0');
  var loader = new THREE.TextureLoader();
  var sheets = {};

  function sheet(name) {
    if (sheets[name]) return sheets[name];
    var a = D.anims[name];
    var tex = loader.load(RM.MIRA_SHEETS && RM.MIRA_SHEETS[name] || a.src);
    tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = 4;
    tex.repeat.set(a.cellW / a.w, a.cellH / a.h);
    return (sheets[name] = { name: name, a: a, tex: tex });
  }

  function Mira() {
    var self = this;
    Object.keys(D.anims).forEach(sheet);
    var root = this.root = new THREE.Group();
    root.name = 'explorer';
    var card = this.card = new THREE.Group();     // turns to the camera; scale.x = -1 mirrors her
    root.add(card);
    var mat = this.mat = new THREE.MeshBasicMaterial({
      map: sheets.idle.tex, transparent: true, alphaTest: 0.08, side: THREE.DoubleSide, toneMapped: false
    });
    // The card stands upright, so anything low just in front of her (a doorsill, a rim, the edge of a step)
    // would be drawn over her soles. Her feet count as a little nearer to us than they are; only what is
    // hidden behind what changes, not where or how large she is drawn. uCard: the card's height and middle.
    var uCard = this.uCard = { value: new THREE.Vector2(1, 0) };
    mat.onBeforeCompile = function (sh) {
      sh.uniforms.uCard = uCard;
      sh.vertexShader = 'uniform vec2 uCard;\n' + sh.vertexShader.replace('#include <project_vertex>', ['#include <project_vertex>',
        'float nearer = 0.42 * ( 1.0 - smoothstep( 0.16, 0.42, position.y * uCard.x + uCard.y ) );',
        'vec4 feet = projectionMatrix * vec4( mvPosition.xyz * ( 1.0 - min( 0.5, nearer / length( mvPosition.xyz ) ) ), 1.0 );',
        'gl_Position.z = feet.z / feet.w * gl_Position.w;'].join('\n'));
    };
    var mesh = this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 1, 24), mat);
    mesh.frustumCulled = false;
    mesh.userData.explorer = true;
    mesh.onBeforeRender = function (renderer, scene, camera) { self._face(camera, scene); };
    card.add(mesh);

    this.state = 'idle';
    this.stateT = 0;
    this.phase = 0;
    this.yaw = Math.PI / 2;
    this.yawTarget = Math.PI / 2;
    this.lastStepIdx = 0;
    this.onStep = null;
    this.right = true;
    this.lean = 0;
    this.cur = null;
    this.getupT = 0;
    this.landT = 9;
    this.wasGrounded = true;
    this.camPos = new THREE.Vector3(0, 3, 20);     // replaced by the real camera at the first draw
    this.update(0, {});
  }

  Mira.STAND_HIP = 0.8;

  Mira.prototype.setState = function (s) {
    if (this.state === s) return;
    if (this.state === 'slide') this.getupT = 0.14;
    this.state = s;
    this.stateT = 0;
  };

  var wp = new THREE.Vector3(), tint = new THREE.Color();
  Mira.prototype._face = function (camera, scene) {
    this.root.getWorldPosition(wp);
    this.camPos.setFromMatrixPosition(camera.matrixWorld);
    this.card.rotation.y = Math.atan2(this.camPos.x - wp.x, this.camPos.z - wp.z);
    this.card.updateMatrixWorld(true);
    // the art keeps its own colours; the chamber's sky light only tints it a little
    // (warm by the torches, cool and slightly dimmer in the crystal cave)
    if (scene && scene !== this._scene) {
      this._scene = scene; this._hemi = null;
      for (var i = 0; i < scene.children.length; i++) if (scene.children[i].isHemisphereLight) { this._hemi = scene.children[i]; break; }
    }
    var h = this._hemi;
    // (it eases over, so walking from one chamber's light into the next does not show as a jump)
    if (h) { tint.setRGB(1, 1, 1).lerp(h.color, 0.25).multiplyScalar(0.88 + 0.12 * Math.min(1, h.intensity / 0.8)); this.mat.color.lerp(tint, this._tinted ? 0.06 : 1); this._tinted = true; }
  };

  /* ctx: { speed (signed run speed), vy, grounded, t, low (something hangs over her: she lies flat at once) } */
  Mira.prototype.update = function (dt, ctx) {
    ctx = ctx || {};
    var st = this.state, sp = Math.abs(ctx.speed || 0);
    this.stateT += dt;
    this.getupT -= dt;
    if (st === 'run') this.phase += dt * (5 + sp * 2.6);
    else if (st === 'walk' || st === 'near') this.phase += dt * 7;
    // a footstep at each contact frame (frames 1 and 4 of the run and walk cycles)
    if ((st === 'run' || st === 'walk' || st === 'near') && ctx.grounded) {
      var idx = Math.floor(this.phase / Math.PI);
      if (idx !== this.lastStepIdx) { this.lastStepIdx = idx; if (this.onStep) this.onStep(st === 'near' ? 'walk' : st); }
    }
    var g = ctx.grounded !== false;
    if (g && !this.wasGrounded) this.landT = 0;
    this.landT += dt;
    this.wasGrounded = g;
    // facing eases round as it did on the 3D model
    var dy = this.yawTarget - this.yaw;
    while (dy > Math.PI) dy -= TAU;
    while (dy < -Math.PI) dy += TAU;
    this.yaw += dy * (1 - Math.exp(-12 * dt || 0));
    if (!dt) this.yaw = this.yawTarget;
    // where she faces, seen from the camera: toward it, away from it, or to one side of the screen
    var p = this.root.position;
    var cx = this.camPos.x - p.x, cz = this.camPos.z - p.z, cl = Math.sqrt(cx * cx + cz * cz) || 1;
    cx /= cl; cz /= cl;
    var fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    var toward = fx * cx + fz * cz;
    var side = fx * cz - fz * cx;
    if (side > 0.08) this.right = true;
    else if (side < -0.08) this.right = false;
    var pick = this._pick(st, toward, ctx);
    this._show(pick[0], pick[1]);
    // a slow, small breath when she stands (the review found the old idle out of breath)
    this.card.scale.y = st === 'idle' || st === 'look' || CLIPS[st] ? 1 + 0.004 * Math.sin((ctx.t || 0) * 1.9) : 1;
    this.mesh.rotation.z = this.lean || 0;              // she leans into a change of lane
  };

  Mira.prototype._pick = function (st, toward, ctx) {
    var T = this.stateT, vy = ctx.vy || 0;
    var front = toward > 0.72, back = toward < -0.72;
    if (this.getupT > 0 && (st === 'run' || st === 'idle' || st === 'walk')) return ['slide', 3];
    if (NOSHEET[st]) {
      var c = CLIPS[st], i = 0, ms = T * 1000;
      if (!c) return NOSHEET[st];
      while (i < c.length - 1 && ms >= c[i][1]) ms -= c[i++][1];
      return ['crystal', c[i][0]];
    }
    switch (st) {
      case 'wave': return ['front', WAVE[Math.floor(T * 6) % WAVE.length]];
      case 'celebrate':
        if (!this.wasGrounded) return ['front', 6];
        return ['front', this.landT < 0.16 && T > 0.2 ? 7 : 4];
      case 'cheer': return front ? ['front', 4] : back ? ['turn', 3] : ['gate', 3];
      case 'look': return back ? ['turn', 3] : ['gate', 2];      // back: watching the puzzle gate
      // standing still while the camera circles her (the entrance): the turnaround sheet's
      // front, three-quarter, side and back views, picked by the camera's angle round her
      case 'pose': return ['turn', toward > 0.8 ? 0 : toward > 0.25 ? 1 : toward > -0.6 ? 2 : 3];
      case 'push': return ['gate', T < 0.22 ? 0 : 1];
      case 'dashup': return ['dash', 6];
      case 'dashdown': return ['dash', 7];
      case 'dashslide': return ['dash', 8 + Math.floor(T * 7) % 2];
      case 'stumble': return ['dash', 10];
      case 'dashland': return ['dash', 11];
      case 'run':
        if (back) return D.anims.dash ? ['dash', Math.floor(this.phase / TAU * 6) % 6] : ['back', Math.floor(this.phase / TAU * 4) % 4];
        return ['run', Math.floor(this.phase / TAU * 6) % 6];
      case 'near':                                        // (the walk's six pictures are on the crystal sheet too)
      case 'walk':
        if (back) return ['back', Math.floor(this.phase / TAU * 4) % 4];
        return [st === 'near' && CRYSTAL ? 'crystal' : 'walk', Math.floor(this.phase / TAU * 6) % 6];
      case 'crouch': return ['jump', 0];
      case 'jump': return ['jump', T < 0.1 ? 1 : vy < 1.6 ? 3 : 2];
      case 'fall': return ['jump', vy > -1.6 ? 3 : 4];
      case 'land': return ['jump', 5];
      case 'skid': return ['jump', 5];                    // gliding on the ice, knees bent
      case 'hurt': return ['jump', 4];
      case 'slide': return ['slide', T < 0.09 && !ctx.low ? 0 : 1 + Math.floor(Math.max(0, T - 0.09) * 8) % 2];
      default:                                            // standing: relaxed and still, only breathing
        if (front) return ['turn', 0];
        if (back) return ['turn', 3];
        return ['idle', 0];
    }
  };

  Mira.prototype._show = function (name, f) {
    var s = sheets[name], a = s.a, ppu = D.ppu;
    if (this.cur !== s) {
      this.cur = s;
      this.mat.map = s.tex;
      this.mesh.scale.set(a.cellW / ppu, a.cellH / ppu, 1);
      this.mesh.position.set((a.cellW / 2 - a.ax) / ppu, (a.cellH / 2 - a.ay) / ppu, 0);
      this.uCard.value.set(this.mesh.scale.y, this.mesh.position.y);
    }
    f = Math.max(0, Math.min(a.frames - 1, f | 0));
    var col = f % a.cols, row = Math.floor(f / a.cols);
    s.tex.offset.set(col * a.cellW / a.w, 1 - (row + 1) * a.cellH / a.h);
    var still = name === 'front' || name === 'back' || name === 'dash' || (name === 'turn' && (f === 0 || f === 3)) || (name === 'crystal' && f >= FRONT);
    this.card.scale.x = !still && !this.right ? -1 : 1;
    this.frameName = name + ':' + f;
  };

  /* Send a sheet to the graphics card before it is needed, so its first picture does not make the game stop. */
  Mira.prototype.warm = function (name) {
    var s = sheets[name];
    if (s && s.tex.image) { try { RM.fx.renderer.initTexture(s.tex); } catch (e) { /* ignore */ } }
  };

  /* How long a part of the crystal's movement lasts, or when one of its pictures comes (seconds). */
  Mira.prototype.clip = function (part, name) {
    var c = CLIPS[part] || [], n = name ? picture(name) : -1, ms = 0;
    for (var i = 0; i < c.length && !(name && c[i][0] === n); i++) ms += c[i][1];
    return ms / 1000;
  };

  /* Where the crystal is (in the world) in the picture she shows now, or in the one with this name; null: it is not in it. */
  Mira.prototype.crystalAt = function (out, name) {
    var now = (this.frameName || '').split(':'), f = name ? picture(name) : now[0] === 'crystal' ? +now[1] : -1, s = CRYSTAL && CRYSTAL.spots[f];
    if (!s) return null;
    this.card.updateWorldMatrix(true, false);
    return this.card.localToWorld(out.set(s[0], s[1], 0.02));
  };

  /* Height of the collision box for the current pose. */
  Mira.prototype.height = function () { return this.state === 'slide' ? 0.72 : 1.68; };

  RM.Mira = Mira;
})();
