/* Rune Match learning section: the place where the lesson is told.
   A calm wall of dark stone, lit where the lesson stands. Its bricks are faded, so that the expressions are what is seen
   (BRICKS), and there are no pillars and no plants. The rest of the temple is at its edge: the game's red and golden frieze above,
   and all round a narrow border of the gate's golden stone, with the thin golden line and the stepped corners that the
   gate's own panel has. In front of the wall are the storyboard's stone face, which speaks the lesson, and the scroll with
   what it says.

   at says how far things are in their place, 0 to 1: wall and frieze (0: out of the picture), line (how much of the golden
   line has been drawn); pose() puts them there. The face and the scroll belong to the Head: where they are is kept by the
   overlay (js/learn/overlay.js: header), so that they stay where they are when a new wall is built.

   Lengths are board units. The group's origin is at the foot of the screen, in the middle; the wall is the plane z = 0
   and fills the screen. What stands in front of it (the head, HEAD_Z) is measured as it is seen: at the size and the
   place that it covers on the wall. The blocks of the lesson (js/learn/pieces.js) stand on the wall and bring their
   own soft shadows. */
(function () {
  'use strict';
  var RM = window.RM, U = RM.util, T = RM.tex, L = RM.learn, M = RM.motion;
  var LENS = Math.tan(THREE.MathUtils.degToRad(13));              // half of what the overlay's camera sees (js/learn/overlay.js)
  var HEAD_Z = 1.35, SMALL = 0.9;                                  // SMALL: the size of the two round buttons beside the scroll, against Back, Pause and Next
  var LAYER = { shadow: 20, paper: 21, roll: 22, dark: 23, face: 24 };             // the head is drawn last, one thing over the other
  var FACE = { mid: 836, foot: 166.5, wide: 161 };                                // the face in the storyboard's picture, in its pixels: its middle, the foot of its chin, its width

  /* What a phone's notch, its rounded corners and its bar at the foot take from the screen, in pixels (css/lesson.css). */
  function notch() {
    var s = window.getComputedStyle(document.documentElement);
    function px(name) { return parseFloat(s.getPropertyValue('--safe-' + name)) || 0; }
    return { left: px('left'), right: px('right'), top: px('top'), bottom: px('bottom') };
  }
  /* What stands where on a screen of w x h pixels. The edge is narrow: all the rest is for the lesson.
       outW, outH  the screen                 u        a pixel of the screen, in board units
       tall        it is higher than wide: so much that things stand one under the other: high; a phone held upright: long
       square      the room for the lesson is not much wider than high: a tablet, however it is held
       frieze      how high the frieze is     rim      how far the golden line is from the edges, and from the frieze
       edge        how far the buttons stay from the right and the left
       bar, low    how high Back, Pause and Next are, and how high they reach; barX: how far they reach from the right
       round       the middle of the two round buttons (sound, all slides), from the foot of the screen: beside the
                   scroll; on a screen that is higher than wide in a line with the others, on the left
       cy          the middle of the lesson's picture, from the foot of the screen: the 0, 0 of everything on the wall
       x1, y0, y1  the room for it: to both sides, down and up, from cy; y0b: down to just above the buttons
       face        { s: the size of one of its pixels at the scroll's end; mid: { y: of its upper edge, s }: in the middle,
                   when nothing is written }
       scroll      where it may be. line: { left, right: as far as it may reach, y: its middle, top: as high as it may reach };
                   big: the one in the middle, for a line that stands alone. How wide and high it is comes from its words (sheet) */
  function sizes(w, h) {
    var aspect = w / h, tall = aspect < 1.02, d = { tall: tall }, u, s, top, free, safe, side;
    if (tall) { d.outW = 7.9; d.outH = d.outW / aspect; } else { d.outH = Math.max(9.136, 12.2 / aspect); d.outW = d.outH * aspect; }
    u = d.u = d.outH / h;
    d.dist = d.outH / 2 / LENS * 0.998;                          // (the camera is a hair closer than it has to be, so that no line of the scene behind shows at the edges)
    d.long = tall && d.outH > 13; d.high = tall && d.outH > 9.4;
    d.frieze = tall ? 0.26 : 0.3; d.rim = tall ? 0.12 : 0.15;
    d.bar = tall ? (d.long ? 1.0 : 0.74) : U.clamp(62 * u, 0.72, 1.2);
    // (a phone's notch and its rounded corners: nothing goes there)
    safe = notch(); side = Math.max(safe.left, safe.right) * u;
    d.edge = Math.max(tall ? 0.34 : 0.38, side + 0.1);
    d.low = Math.max(0.34, safe.bottom * u + 0.1) + d.bar;
    d.barX = d.outW / 2 - d.edge - 3.48 * d.bar - 0.25;

    s = tall ? (d.long ? 0.0078 : 0.0066) : 0.0070;
    d.face = { s: s, wide: FACE.wide * s, mid: { y: d.outH - 0.06, s: s * 1.2 } };
    free = d.outW / 2 - Math.max(tall ? 0.22 : 0.3, side);
    top = d.outH - safe.top * u;
    d.scroll = {
      line: tall ? { left: -free, right: free - 0.06, y: top - (d.long ? 1.19 : 1.12), top: top - 0.5 }
        : { left: -free, right: d.outW / 2 - d.edge - 2.2 * SMALL * d.bar - 0.3, y: top - 0.98, top: top }
    };
    d.round = tall ? d.low - d.bar / 2 : d.scroll.line.y;
    // (the lesson keeps clear of the scroll, also of one with three rows)
    top = tall ? d.scroll.line.top - (d.long ? 2.08 : 1.9) : d.scroll.line.y - 1.04;
    d.cy = ((tall ? d.low + 0.16 : Math.max(0.46, safe.bottom * u + 0.1)) + top) / 2;
    d.y1 = top - d.cy; d.y0 = -d.y1; d.y0b = d.low + 0.2 - d.cy;
    d.x1 = d.outW / 2 - Math.max(tall ? 0.36 : 0.5, side + 0.1);
    d.square = !d.long && 2 * d.x1 < 1.95 * (d.y1 - d.y0);
    d.scroll.big = { half: tall ? d.outW / 2 - 0.24 : Math.min(7.4, d.outW / 2 - 0.9), y: d.cy + (tall ? 0.35 : 0.1) };
    d.base = -d.outH / 2;                        // where the foot is when the middle of the screen is at 0
    d.mid = d.base + d.cy;                       // and the middle of the picture
    return d;
  }
  /* The sheet for words that take w x h (board units): { x0, x1: the middle of its two rolls, h, y }, and t: where the
     middle of the words is. For a line it begins behind the face, and both together stand in the middle of the screen; a
     long one goes on to the left, where there are no buttons. big: the one for a line that stands alone. */
  var PAD = { left: 0.3, right: 0.34, roll: 0.13 };
  function sheet_(d, w, h, big) {
    if (big) { var b = d.scroll.big, half = Math.min(b.half, w / 2 + (d.tall ? 0.5 : 0.85)); return { x0: -half, x1: half, y: b.y, h: h + (d.tall ? 0.8 : 1.0), t: 0 }; }
    var q = d.scroll.line, f = d.face.wide, k = d.tall ? 0.62 : 1, all = f + PAD.left * k + w + PAD.right * k + PAD.roll, end = Math.min(all / 2, q.right), x0 = Math.max(q.left, end - all);
    return { x0: x0 + f / 2, x1: x0 + all - PAD.roll, y: Math.min(q.y, q.top - h / 2), h: h, t: x0 + f + PAD.left * k + w / 2 };
  }
  /* How wide words may be on it, so that it does not stand far from the middle. */
  function room(d, big) {
    if (big) return 2 * d.scroll.big.half - (d.tall ? 1.0 : 1.7);
    var q = d.scroll.line, k = d.tall ? 0.62 : 1, all = Math.min(q.right - q.left, 2 * q.right + 1.5);
    return all - d.face.wide - (PAD.left + PAD.right) * k - PAD.roll;
  }

  /* ---------------- the pictures ---------------- */
  var sheet = null, loading = null;
  /* Fetch them (once). From the folder (file://) a browser does not hand picture files to the 3D view: there they
     come from js/learn/board_sheets.js (made by tools/gen_sheets.mjs; js/boot.js loads it only then). */
  function load(renderer) {
    if (loading) return loading;
    var loader = new THREE.TextureLoader(), copy = L.BOARD.sheets || {};
    function get(name) {
      return new Promise(function (ok, no) {
        loader.load(copy[name] || 'assets/images/board/' + name + '.webp', function (t) {
          t.encoding = name === 'face' ? THREE.sRGBEncoding : THREE.LinearEncoding; t.anisotropy = 4;      // (the shaders here and in js/learn/stone.js work with the colours of the screen)
          if (name !== 'face') t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping;
          renderer.initTexture(t);
          ok(t);
        }, undefined, function () { no(new Error('picture of the board: ' + name)); });
      });
    }
    return (loading = Promise.all([get('face'), get('stone')]).then(function (t) { sheet = t[0]; L.pictures.stone = t[1]; }));
  }
  /* The frieze is made once and stays for every later wall. */
  var frieze = null;
  function meander() {
    if (!frieze) { frieze = new THREE.MeshStandardMaterial({ map: T.meander({ bg: '#b5452c', line: '#6d1f10', hi: '#f7cf83' }), roughness: 0.85 }); frieze.userData.keep = true; }
    return frieze;
  }

  /* ---------------- the wall ----------------
     Worked out point by point. vP: the point, from the middle of the screen. uHalf: half of the screen; uRoom: where the
     middle of the lesson is, the foot of the frieze, how far the golden line is from the edges, and the step of its corners. */
  var BRICKS = 0.48;                                              // how clearly its bricks are seen: 0 not at all, 1 like new ones; behind the lesson a little less than at the edges
  var VS = 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }';
  var WALL = [
    'varying vec2 vP; uniform sampler2D grain; uniform vec2 uHalf; uniform vec4 uRoom; uniform float uLine;',
    // (the grain of the blocks' own stone)
    'float stone( vec2 p ) { return dot( texture2D( grain, p * vec2( 1.0, 4.0 ) ).rgb, vec3( 0.4, 0.5, 0.1 ) ) / 0.57 - 1.0; }',
    // the bricks: how light the wall is at a point, 1 on average. p: from the middle, and down from the golden line above; all: how
    // far it is to the one below (whole rows of about 1.0 stand between them). They are about 2.4 wide, no two of them quite alike;
    // each catches a little light from above and from the left
    'float rnd( float a, float b ) { return fract( sin( a * 127.1 + b * 311.7 ) * 43758.5453 ); }',
    'float joint( float i, float row ) { return i + ( rnd( i, row ) - 0.5 ) * 0.42; }',
    'float bricks( vec2 p, float all, float px ) {',
    '  const float W = 2.4; float H = all / floor( all + 0.5 ), row = floor( p.y / H ), v = p.y - row * H;',
    '  float n = p.x / W + 40.0 + 0.5 * mod( row, 2.0 ) + 0.16 * rnd( row, 3.0 ), i = floor( n ), a = joint( i, row ), b = joint( i + 1.0, row );',
    '  if ( n < a ) { i -= 1.0; b = a; a = joint( i, row ); } else if ( n > b ) { i += 1.0; a = b; b = joint( i + 1.0, row ); }',
    '  float l = ( n - a ) * W, r = ( b - n ) * W, low = H - v, d = min( min( l, r ), min( v, low ) ) - 0.034;',
    '  float c = 1.0 + 0.24 * ( rnd( i, row + 7.0 ) - 0.5 );',
    '  c *= 1.0 + 0.22 * exp( - max( min( v, l * 1.4 ) - 0.034, 0.0 ) / 0.035 ) - 0.20 * exp( - max( min( low, r ) - 0.034, 0.0 ) / 0.05 );',
    '  return mix( 0.36, c, smoothstep( - 0.016 - px, 0.016 + px, d ) );',
    '}',
    // how far a point is outside of a rectangle, and of one whose corners go in by a step n
    'float slab( vec2 p, vec2 h ) { vec2 q = abs( p ) - h; return length( max( q, 0.0 ) ) + min( max( q.x, q.y ), 0.0 ); }',
    'float tablet( vec2 p, vec2 h, float n ) { return min( slab( p, h - vec2( 0.0, n ) ), slab( p, h - vec2( n, 0.0 ) ) ); }',
    'void main() {',
    // dark stone: its grain is felt more than seen, small and in large soft patches; the light is where the lesson stands
    '  float g = stone( vP * 0.20 + 0.37 ), px = fwidth( vP.x ) + 1e-4, high = smoothstep( - uHalf.y, uHalf.y, vP.y );',
    '  float q = length( ( vP - vec2( 0.0, uRoom.x + 0.3 ) ) / uHalf / vec2( 1.0, 1.15 ) );',
    '  vec3 c = vec3( 0.375, 0.232, 0.130 ) * ( 1.0 + 0.06 * g + 0.09 * stone( vP.yx * 0.047 + 0.11 ) ) * mix( 1.12, 0.52, smoothstep( 0.05, 1.32, q ) );',
    '  c *= mix( 1.0, bricks( vec2( vP.x, uRoom.y - uRoom.z - vP.y ), uRoom.y + uHalf.y - 2.0 * uRoom.z, px ), ' + BRICKS.toFixed(2) + ' * mix( 0.72, 1.0, smoothstep( 0.3, 1.1, q ) ) );',
    '  c *= 1.0 - 0.42 * exp( min( 0.0, vP.y - uRoom.y ) / 0.30 );',
    // the border, and the shade it throws on the wall
    '  vec2 h = vec2( uHalf.x, ( uRoom.y + uHalf.y ) * 0.5 ) - uRoom.z, p = vP - vec2( 0.0, ( uRoom.y - uHalf.y ) * 0.5 );',
    '  float d = tablet( p, h, uRoom.w );',
    '  c *= 1.0 - 0.45 * exp( min( 0.0, d ) / 0.14 );',
    '  c = mix( c, vec3( 0.78, 0.49, 0.20 ) * ( 0.94 + 0.16 * g ) * mix( 0.62, 1.0, high ), smoothstep( - px, 0.0, d ) );',
    '  c = mix( c, vec3( 0.20, 0.10, 0.04 ), 0.75 * ( 1.0 - smoothstep( 0.012, 0.012 + px, abs( d - 0.045 ) ) ) );',
    // the golden line: s: how far along it a point is, from the middle above to both sides and to the middle below; a light runs at its ends while it is drawn
    '  float a = h.x - abs( p.x ), t = h.y - p.y, f = h.y + p.y, s = ( a < min( t, f ) ? h.x + t : t < f ? abs( p.x ) : 2.0 * ( h.x + h.y ) - abs( p.x ) ) / ( h.x + h.y ) * 0.5, w = uLine * 1.06 - s;',
    '  c = mix( c, vec3( 0.93, 0.74, 0.40 ) * mix( 0.70, 1.06, high ), ( 1.0 - smoothstep( 0.019, 0.019 + px, abs( d ) ) ) * smoothstep( 0.0, 0.02, w ) );',
    '  if ( uLine < 1.0 ) c += vec3( 1.0, 0.78, 0.40 ) * exp( - abs( d ) / 0.10 ) * exp( - abs( w - 0.02 ) / 0.035 ) * smoothstep( 0.0, 0.1, uLine );',
    '  gl_FragColor = vec4( c + ( fract( sin( dot( gl_FragCoord.xy, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ) - 0.5 ) / 200.0, 1.0 );',
    '}'].join('\n');

  /* A soft round spot: light, or shadow. */
  var spot = null;
  function soft() {
    if (spot) return spot;
    var A = T.canvas(256, 256), g = A.ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
    for (var i = 0; i <= 8; i++) g.addColorStop(i / 8, 'rgba(255,255,255,' + Math.pow(Math.cos(i / 16 * Math.PI), 2).toFixed(3) + ')');
    A.ctx.fillStyle = g; A.ctx.fillRect(0, 0, 256, 256);
    return (spot = T.toTex(A.c, { wrap: false }));
  }

  /* ---------------- the stone face ----------------
     The storyboard's face, as it is. It sleeps (no light in its eyes) until wake(); when it speaks its jaw moves and
     its eyes glow a little. It is drawn in the pixels of the storyboard's picture, from the middle of its upper edge. */
  var EYES = [801.7, 870.6], EYE_Y = 77.5, LIP = [135, 137.6, 170], OPEN = 7;      // in the storyboard's picture: the eyes, the dark line under the teeth and the foot of the chin, and how far the mouth opens
  /* A picture out of the sheet, one strip under the other. xs: from left to right, rows: where the strips begin and end
     (in the storyboard's picture). */
  function cut(name, xs, rows) {
    var b = L.BOARD.parts[name], S = L.BOARD.sheet, pos = [], uv = [], idx = [];
    rows.forEach(function (r) {
      var n = pos.length / 3;
      r.forEach(function (py) { xs.forEach(function (qx) { pos.push(qx - FACE.mid, -py, 0); uv.push((b[0] + (qx - b[4]) / (b[6] - b[4]) * b[2]) / S[0], 1 - (b[1] + (py - b[5]) / (b[7] - b[5]) * b[3]) / S[1]); }); });
      idx.push(n, n + 2, n + 1, n + 1, n + 2, n + 3);
    });
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    var m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: sheet, transparent: true, depthWrite: false, toneMapped: false, fog: false }));
    m.renderOrder = LAYER.face; m.frustumCulled = false;
    return m;
  }
  function Face(parent) {
    var p = L.BOARD.parts, q = p.face, shadow = L.flat(soft(), '#1a0a02', LAYER.dark);
    shadow.position.set(6, -100, 0); shadow.scale.set(300, 270, 1); shadow.material.opacity = 0.75;
    this.head = cut('face', [q[4], q[6]], [[q[5], q[7]]]);
    // the lower lip and the chin; the dark line between teeth and lip widens as the mouth opens
    this.jaw = cut('jaw', [p.jaw[4], p.jaw[6]], [[LIP[0], LIP[1]], [LIP[1], LIP[2]]]);
    this.lids = cut('lids', [p.lids[4], p.lids[6]], [[p.lids[5], p.lids[7]]]);
    parent.add(shadow, this.head, this.jaw, this.lids);
    this.glow = EYES.map(function (ex) { var g = RM.fx.glowSprite('#ffb53c', 62, 0); g.position.set(ex - FACE.mid, -EYE_Y, 0.05); g.renderOrder = LAYER.face + 1; parent.add(g); return g; });
    this.v = { open: 0, awake: 0, glad: 0, flash: 0 };
    this.mouth = 0; this.awake = false; this.happy = 0; this.blink = 0; this.next = 3;
  }
  var F = Face.prototype;
  F.wake = function () { if (!this.awake) { this.v.flash = 1; this.next = 3; } this.awake = true; };
  F.sleep = function () { this.awake = false; this.mouth = 0; };
  /* 'glad': its eyes are brighter for as long as it is; anything else: as they are. */
  F.mood = function (m) { this.happy = m === 'glad' ? 1 : 0; };
  F.update = function (dt) {
    var v = this.v;
    v.awake = U.damp(v.awake, this.awake ? 1 : 0, 5, dt); v.glad = U.damp(v.glad, this.happy, 5, dt); v.flash = U.damp(v.flash, 0, 1.8, dt);
    v.open = U.damp(v.open, this.mouth, this.mouth > v.open ? 34 : 20, dt);
    if ((this.next -= dt) < 0 && this.awake) { this.blink = 0.16; this.next = 3.2 + Math.random() * 3.6; }
    if (this.blink > 0) this.blink -= dt;
    var shut = this.blink > 0 ? Math.sin(U.clamp(this.blink / 0.16, 0, 1) * Math.PI) : 0, lid = Math.max(1 - v.awake, shut), a = v.open * OPEN;
    this.lids.material.opacity = lid; this.lids.visible = lid > 0.01;
    this.glow.forEach(function (g) { g.material.opacity = v.awake * (1 - shut) * (0.10 + 0.34 * v.open + 0.22 * v.glad + 0.6 * v.flash); });
    if (this.at === a) return;
    this.at = a;
    var p = this.jaw.geometry.attributes.position;
    [[2, 1], [3, 1], [4, 1], [5, 1], [6, 2], [7, 2]].forEach(function (q) { p.setY(q[0], -LIP[q[1]] - a); });
    p.needsUpdate = true;
  };

  /* ---------------- the scroll ----------------
     A sheet between two rolls. It opens like a real one: the sheet lies still, and the rolls move over it. Both are
     worked out point by point (vP: from the middle of the sheet when it is open), so they are crisp at any size. */
  var SHEET = [
    'varying vec2 vP; uniform sampler2D map; uniform vec2 uSize; uniform vec2 uEnds; uniform float uO;',
    'void main() {',
    '  if ( vP.x < uEnds.x || vP.x > uEnds.y ) discard;',
    '  vec3 g = texture2D( map, vP * vec2( 0.13, 0.5 ) + 0.3 ).rgb, f = texture2D( map, vP * vec2( 0.045, 0.02 ) + 0.1 ).rgb;',
    '  float m = dot( g, vec3( 0.4, 0.5, 0.1 ) ) / 0.57 - 1.0, wave = dot( f, vec3( 0.4, 0.5, 0.1 ) ) / 0.57 - 1.0;',
    // its long edges are cut by hand
    '  float d = uSize.y * 0.5 - 0.02 + 0.03 * wave - abs( vP.y ), px = fwidth( vP.y ) + 1e-4;',
    '  vec3 c = vec3( 0.957, 0.886, 0.737 ) * ( 1.0 + 0.05 * m );',
    '  c = mix( c, vec3( 0.80, 0.60, 0.34 ), 0.40 * exp( - max( d, 0.0 ) / 0.06 ) );',
    // a painted line along both edges
    '  c = mix( c, vec3( 0.66, 0.24, 0.13 ), 0.42 * ( 1.0 - smoothstep( 0.010, 0.010 + px, abs( d - 0.095 ) ) ) );',
    // it bends where it goes into the rolls
    '  float a = vP.x - uEnds.x, b = uEnds.y - vP.x;',
    '  c *= 1.0 - 0.34 * exp( - max( a - 0.13, 0.0 ) / 0.14 ) - 0.34 * exp( - max( b - 0.12, 0.0 ) / 0.12 );',
    '  c = mix( c, vec3( 0.36, 0.19, 0.07 ), 1.0 - smoothstep( 0.022, 0.022 + px * 1.5, d ) );',
    '  gl_FragColor = vec4( c, smoothstep( - px, 0.0, d ) * uO );',
    '}'].join('\n');
  var ROLL = [
    'varying vec2 vP; uniform vec2 uSize; uniform float uO;',
    'float slab( vec2 p, vec2 h, float r ) { vec2 q = abs( p ) - h + r; return length( max( q, 0.0 ) ) + min( max( q.x, q.y ), 0.0 ) - r; }',
    'void main() {',
    '  float end = uSize.y * 0.5, px = fwidth( vP.x ) + 1e-4;',
    '  float body = slab( vP, vec2( 0.128, end + 0.03 ), 0.04 ), rod = slab( vP, vec2( 0.042, end + 0.14 ), 0.015 ), knob = length( vec2( vP.x, abs( vP.y ) - end - 0.18 ) ) - 0.092;',
    '  float d = min( body, min( rod, knob ) );',
    '  if ( d > px ) discard;',
    '  vec3 c;',
    '  if ( body < 0.0 ) {',
    '    float u = vP.x / 0.128, n = sqrt( max( 0.0, 1.0 - u * u ) );',
    '    c = vec3( 0.93, 0.81, 0.57 ) * ( 0.50 + 0.52 * n + 0.16 * smoothstep( 0.45, 0.0, abs( u + 0.38 ) ) );',
    '    c *= 1.0 - 0.30 * ( 1.0 - smoothstep( 0.012, 0.012 + px, abs( vP.x - 0.070 ) ) );',
    '  } else if ( knob < 0.0 ) {',
    '    vec2 q = vec2( vP.x, abs( vP.y ) - end - 0.18 ) / 0.092;',
    '    c = mix( vec3( 0.93, 0.68, 0.24 ), vec3( 0.55, 0.33, 0.07 ), smoothstep( -0.2, 1.0, dot( vec2( q.x, vP.y < 0.0 ? - q.y : q.y ), vec2( 0.55, - 0.83 ) ) ) );',
    '    c += 0.45 * smoothstep( 0.42, 0.0, length( vec2( q.x, vP.y < 0.0 ? - q.y : q.y ) - vec2( -0.3, 0.36 ) ) );',
    '  } else c = vec3( 0.50, 0.29, 0.12 ) * ( 0.62 + 0.55 * sqrt( max( 0.0, 1.0 - vP.x * vP.x / 0.0018 ) ) );',
    '  c = mix( c, vec3( 0.23, 0.115, 0.035 ), smoothstep( - 0.024 - px, - 0.024, d ) );',
    '  gl_FragColor = vec4( c, ( 1.0 - smoothstep( - px, 0.0, d ) ) * uO );',
    '}'].join('\n');
  var QUAD = 'varying vec2 vP; uniform vec2 uAt; void main() { vP = position.xy * uAt; gl_Position = projectionMatrix * modelViewMatrix * vec4( vP, 0.0, 1.0 ); }';
  function quad(fs, uniforms, order) {
    var u = { uAt: { value: new THREE.Vector2(1, 1) }, uO: { value: 1 } };
    for (var k in uniforms) u[k] = { value: uniforms[k] };
    var m = new THREE.Mesh(L.plane, new THREE.ShaderMaterial({ uniforms: u, vertexShader: QUAD, fragmentShader: fs, transparent: true, depthWrite: false, toneMapped: false, extensions: { derivatives: true } }));
    m.renderOrder = order; m.frustumCulled = false; m.u = u;
    return m;
  }
  function Scroll(parent) {
    var g = this.g = new THREE.Group(); parent.add(g);
    this.dark = L.nine(L.pictures.glow(), '#1a0a02', LAYER.shadow);
    this.sheet = quad(SHEET, { map: L.pictures.stone, uSize: new THREE.Vector2(), uEnds: new THREE.Vector2() }, LAYER.paper);
    this.rolls = [quad(ROLL, { uSize: new THREE.Vector2() }, LAYER.roll), quad(ROLL, { uSize: new THREE.Vector2() }, LAYER.roll)];
    g.add(this.dark, this.sheet, this.rolls[0], this.rolls[1]);
  }
  /* r: { x0, x1, y, h }: the open scroll; open: 0 to 1; from: where it opens from, 0: from its left end, 0.5: from its
     middle; left: how much of its left roll is seen, 0 (it is behind the face) to 1 */
  Scroll.prototype.set = function (r, open, from, left) {
    var w = r.x1 - r.x0, a = -w / 2 + from * (1 - open) * w, b = -w / 2 + (from + (1 - from) * open) * w, o = U.clamp(open * 9, 0, 1), u = this.sheet.u;
    this.g.visible = open > 0.002; if (!this.g.visible) return;
    this.g.position.set((r.x0 + r.x1) / 2, r.y, 0);
    u.uAt.value.set(w, r.h + 0.12); u.uSize.value.set(w, r.h); u.uEnds.value.set(a, b); u.uO.value = o;
    this.rolls.forEach(function (m, i) { m.position.x = i ? Math.max(b, a + 0.3) : a; var h = i ? r.h : r.h - 0.6 * (1 - left); m.u.uAt.value.set(0.5, h + 0.75); m.u.uSize.value.set(0, h); m.u.uO.value = o; });
    this.rolls[0].visible = left > 0;
    L.sizeNine(this.dark.geometry, Math.max(0.4, b - a) + 0.95, r.h + 0.75, 0.72, 0.42); this.dark.position.set((a + b) / 2 + 0.03, -0.12, 0); this.dark.material.opacity = 0.7 * o;
  };

  /* The face and its scroll. v (the overlay's): a, b, h: the sheet, its two rolls and its height; open: 0 it is rolled up in
     the middle of the screen, 1 it is open; side: 1 the face is at its left end and goes with it, 0 it hangs in the middle
     above; big: 1: it is the one for a line that stands alone; down: how far the face has come down into the picture. */
  function Head(parent, D, v) {
    var k = 1 - HEAD_Z / D.dist, g = this.g = new THREE.Group();
    g.position.set(0, D.outH / 2, HEAD_Z); g.scale.set(k, k, 1); parent.add(g);
    this.D = D; this.v = v;
    this.scroll = new Scroll(g);
    this.hang = new THREE.Group(); g.add(this.hang);
    this.face = new Face(this.hang);
  }
  Head.prototype.pose = function () {
    var D = this.D, v = this.v, f = D.face, big = v.big > 0.5, open = U.clamp(v.open, 0, 1), y = big ? D.scroll.big.y : Math.min(D.scroll.line.y, D.scroll.line.top - v.h / 2);
    // (a scroll of two rows has a face that is a little larger)
    var k = v.side, s1 = f.s * (D.tall ? 1 : 1 + 0.45 * Math.max(0, v.h - 1)), s = U.lerp(f.mid.s, s1, k), x = v.a * k;
    var up = U.lerp(f.mid.y, y + FACE.foot * s1 / 2, k) + (1 - v.down) * (FACE.foot * s + 0.6);
    this.hang.position.set(x, up - D.outH / 2, 0); this.hang.scale.set(s, s, 1); this.hang.visible = v.down > 0.001;
    this.scroll.set({ x0: v.a, x1: v.b, y: y - D.outH / 2, h: v.h }, open, v.b > v.a ? U.clamp(- v.a / (v.b - v.a), 0, 1) : 0.5, big ? 1 : U.smoothstep(0.05, 0.3, v.h - FACE.foot * s1));      // (a sheet that is higher than the face shows its left roll)
    /* where the face can be tapped */
    this.at = { x: x, y: up - FACE.foot * s / 2, w: (FACE.wide + 8) * s, h: 170 * s };
  };

  /* ---------------- the whole place ---------------- */
  /* w, h: the screen. at: how far things are in their place, head: where the face and the scroll are (both the overlay's). */
  function Board(w, h, at, head) {
    var D = this.D = sizes(w, h), root = this.g = new THREE.Group(), half = D.outW / 2, H = D.outH;
    root.name = 'lesson board'; this.at = at;

    // the wall (it is worked out point by point; the blocks draw their own soft shadows on it, js/learn/pieces.js)
    this.line = { value: 1 };
    var wall = this.wall = new THREE.Mesh(new THREE.PlaneGeometry(D.outW + 0.2, H + 0.2), new THREE.ShaderMaterial({
      uniforms: { grain: { value: L.pictures.stone }, uHalf: { value: new THREE.Vector2(half, H / 2) }, uRoom: { value: new THREE.Vector4(D.cy - H / 2, H / 2 - D.frieze, D.rim, D.tall ? 0.16 : 0.2) }, uLine: this.line },
      vertexShader: VS, fragmentShader: WALL, toneMapped: false, extensions: { derivatives: true } }));
    root.add(wall);

    // the frieze stands a little in front of it (z), so it is drawn a little smaller, to be seen where it should be
    var z = 0.3, near = 1 - z / D.dist, high = D.frieze * 1.02 + 0.04, wide = D.outW + 1, g = new THREE.BoxGeometry(wide, high, z), uv = g.attributes.uv;
    for (var i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * wide / (high * 4));      // (its pattern keeps its shape)
    this.frieze = new THREE.Mesh(g, meander()); this.frieze.position.z = z / 2; root.add(this.frieze);
    this.top = H / 2 + (H / 2 - D.frieze) * near + high / 2;

    // the face and its scroll
    this.head = new Head(root, D, head); this.face = this.head.face;

    // things of the lesson stand here: its origin is the middle of the picture
    this.stage = new THREE.Group(); this.stage.position.set(0, D.cy, 0); root.add(this.stage);
    this.pose();
  }
  var B = Board.prototype;
  Board.SMALL = SMALL; Board.sizes = sizes; Board.sheet = sheet_; Board.room = room; Board.load = load;

  /* Put everything where at says. Out of the picture is the wall below it, and the frieze above. */
  B.pose = function () {
    var a = this.at, H = this.D.outH;
    this.wall.visible = a.wall > 0.001; this.wall.position.y = H / 2 - (H + 0.3) * (1 - a.wall);
    this.frieze.visible = a.frieze > 0.001; this.frieze.position.y = this.top + 0.8 * (1 - a.frieze);
    this.line.value = a.line;
    this.head.pose();
    this.whole = a.wall === 1;                             // (then nothing behind it can be seen)
  };

  /* A soft light behind everything on the wall, once: a part has been mastered. */
  B.bloom = function () {
    if (!this.sun) {
      var m = this.sun = L.flat(soft(), '#ffd98a', 0); m.position.set(0, this.D.cy, 0.006); m.scale.set(this.D.outW * 0.98, this.D.outH * 0.9, 1);
      m.material.blending = THREE.AdditiveBlending; this.g.add(m); m.v = { o: 0 };
    }
    return M.timeline().to(this.sun.v, { o: 0.42, duration: M.DURATION.REVEAL, ease: M.EASE.OUT }).to(this.sun.v, { o: 0, duration: M.DURATION.REVEAL, ease: M.EASE.IN });
  };

  B.update = function (dt) {
    this.face.update(dt);
    if (this.sun) { this.sun.material.opacity = this.sun.v.o; this.sun.visible = this.sun.v.o > 0.002; }
  };
  /* (What every wall is made of stays.) */
  B.dispose = function () {
    if (this.sun) M.stop(this.sun);
    this.g.remove(this.stage);
    this.g.traverse(function (o) { if (o.geometry && o.geometry !== L.plane && !o.isSprite) o.geometry.dispose(); if (o.material && !o.material.userData.keep) o.material.dispose(); });
    if (this.g.parent) this.g.parent.remove(this.g);
  };
  L.Board = Board;
})();
