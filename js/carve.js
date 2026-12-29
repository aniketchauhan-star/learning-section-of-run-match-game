/* Rune Match 3D: stone heads that are really carved (design review of 28 December 2026: the face over
   the gates looked like a drawing on a box). A head is described as a solid made of simple rounded
   shapes that melt into one another (a distance function), and its surface is then found on a fine
   grid ("surface nets"). So brows, nose, lips and headdress stand out and throw real shadows, the eyes
   lie deep, and the light changes on them as the camera moves. The hollows are darkened in the colours
   of the corners, and every part has a tint of its own, so one mesh and one stone texture are enough.

   RM.carve.head({ kind, stone, trim, band, ... })
     kind  'guardian'  a temple guardian with a crown of stone feathers (gates 1 and 3)
           'sun'       the same face in a sun with rays (gates 2 and 4)
           'bust'      only the face with its ear discs (the guardians that sit along the walls)
   gives a THREE.Mesh, about 2 wide and 1.8 high for 'bust', with its back at z = 0 and looking to +z.
   userData.eyes: where the eyes are, for the ones that glow. The shapes are made once and shared. */
(function () {
  'use strict';
  var RM = window.RM, U = RM.util;
  var C = RM.carve = {};

  /* ---------------- shapes: how far (x, y, z) is from the surface (negative: inside) ---------------- */
  function ellipsoid(x, y, z, cx, cy, cz, a, b, c) {
    x -= cx; y -= cy; z -= cz;
    var p = x / a, q = y / b, r = z / c, k0 = Math.sqrt(p * p + q * q + r * r), k1;
    if (k0 < 1e-6) return -Math.min(a, b, c);
    p /= a; q /= b; r /= c; k1 = Math.sqrt(p * p + q * q + r * r);
    return k0 * (k0 - 1) / k1;
  }
  function box(x, y, z, cx, cy, cz, a, b, c, r) {
    x = Math.abs(x - cx) - a + r; y = Math.abs(y - cy) - b + r; z = Math.abs(z - cz) - c + r;
    var px = x > 0 ? x : 0, py = y > 0 ? y : 0, pz = z > 0 ? z : 0;
    return Math.sqrt(px * px + py * py + pz * pz) + Math.min(Math.max(x, y, z), 0) - r;
  }
  /* A rod with round ends, r0 thick at the first end and r1 at the other. */
  function rod(x, y, z, ax, ay, az, bx, by, bz, r0, r1) {
    var ux = bx - ax, uy = by - ay, uz = bz - az, px = x - ax, py = y - ay, pz = z - az;
    var h = (px * ux + py * uy + pz * uz) / (ux * ux + uy * uy + uz * uz);
    h = h < 0 ? 0 : h > 1 ? 1 : h;
    px -= ux * h; py -= uy * h; pz -= uz * h;
    return Math.sqrt(px * px + py * py + pz * pz) - (r0 + (r1 - r0) * h);
  }
  /* A disc that faces us (axis along z). */
  function disc(x, y, z, cx, cy, cz, R, half, r) {
    x -= cx; y -= cy;
    var a = Math.sqrt(x * x + y * y) - R + r, b = Math.abs(z - cz) - half + r, pa = a > 0 ? a : 0, pb = b > 0 ? b : 0;
    return Math.min(Math.max(a, b), 0) + Math.sqrt(pa * pa + pb * pb) - r;
  }
  function ring(x, y, z, cx, cy, cz, R, r) {
    x -= cx; y -= cy; z -= cz;
    var q = Math.sqrt(x * x + y * y) - R;
    return Math.sqrt(q * q + z * z) - r;
  }

  /* ---------------- the head ----------------
     d and part are the running result: the distance, and which part of the head is nearest (its tint). */
  var STONE = 0, TRIM = 1, BAND = 2, DARK = 3, d = 0, part = 0;
  function add(e, k, p) {                           // melt a shape on, over a width of k
    if (k > 0) { var h = 0.5 + 0.5 * (d - e) / k; h = h < 0 ? 0 : h > 1 ? 1 : h; var v = d + (e - d) * h - k * h * (1 - h); if (p !== undefined && e < d) part = p; d = v; }
    else if (e < d) { d = e; if (p !== undefined) part = p; }
  }
  function cut(e, k, p) {                           // cut a shape out
    var h = 0.5 - 0.5 * (d + e) / k; h = h < 0 ? 0 : h > 1 ? 1 : h;
    d = d + (-e - d) * h + k * h * (1 - h);
    if (p !== undefined && h > 0.5) part = p;
  }

  /* Lines cut into the face: how far a point of the picture (seen from the front) is from the nearest one. */
  function dash(x, y, ax, ay, bx, by) { var ux = bx - ax, uy = by - ay, h = ((x - ax) * ux + (y - ay) * uy) / (ux * ux + uy * uy); h = h < 0 ? 0 : h > 1 ? 1 : h; x -= ax + ux * h; y -= ay + uy * h; return Math.sqrt(x * x + y * y); }
  function lines(x, y) {
    var q = Math.sqrt((x - 0.50) * (x - 0.50) + (y + 0.30) * (y + 0.30)), m = Math.min(Math.abs(q - 0.112), q < 0.04 ? 0 : q - 0.04);      // a round mark on the cheek
    m = Math.min(m, dash(x, y, 0.0, -0.72, 0.0, -0.87), dash(x, y, 0.13, -0.71, 0.125, -0.86));                                              // the chin
    return m;
  }

  function face(x, y, z) {                          // x >= 0: the other half is its mirror picture
    // the block of the head, a jaw as wide as the brow, and full cheeks
    d = box(x, y, z, 0, 0.04, 0.18, 0.72, 0.80, 0.41, 0.22); part = STONE;
    add(box(x, y, z, 0, -0.52, 0.22, 0.66, 0.36, 0.45, 0.20), 0.12);
    add(ellipsoid(x, y, z, 0.46, -0.27, 0.50, 0.24, 0.22, 0.16), 0.10);
    var g = z > 0.3 ? lines(x, y) : 1; if (g < 0.06) d += 0.026 * Math.exp(-(g * g) / 0.00060);
    // large calm eyes: a deep hollow, the eye in it, a raised rim round it and a heavy lid
    cut(ellipsoid(x, y, z, 0.325, 0.095, 0.77, 0.27, 0.19, 0.24), 0.045);
    add(ellipsoid(x, y, z, 0.325, 0.085, 0.485, 0.20, 0.145, 0.125), 0.012, TRIM);
    var u = (x - 0.325) / 0.222, v = (y - 0.085) / 0.158, q = (Math.sqrt(u * u + v * v) - 1) * 0.17, w = z - 0.575 + (x - 0.2) * 0.16;
    add(Math.sqrt(q * q + w * w) - 0.034, 0.018);
    q = Math.sqrt((x - 0.315) * (x - 0.315) + (y - 0.075) * (y - 0.075));
    cut(Math.max(q - 0.07, 0.52 - z), 0.012, DARK);
    add(rod(x, y, z, 0.15, 0.175, 0.585, 0.33, 0.215, 0.60, 0.04, 0.05), 0.03); add(rod(x, y, z, 0.33, 0.215, 0.60, 0.51, 0.165, 0.54, 0.05, 0.036), 0.03);
    // the brow: one strong bar on each side that comes out over the eyes
    add(rod(x, y, z, 0.05, 0.345, 0.70, 0.36, 0.415, 0.66, 0.078, 0.088), 0.035);
    add(rod(x, y, z, 0.36, 0.415, 0.66, 0.655, 0.29, 0.49, 0.088, 0.06), 0.035);
    // a broad nose
    add(rod(x, y, z, 0, 0.29, 0.70, 0, -0.10, 0.88, 0.075, 0.118), 0.04);
    add(ellipsoid(x, y, z, 0, -0.135, 0.87, 0.14, 0.105, 0.125), 0.04);
    add(ellipsoid(x, y, z, 0.158, -0.165, 0.745, 0.098, 0.085, 0.115), 0.035);
    cut(ellipsoid(x, y, z, 0.07, -0.235, 0.86, 0.04, 0.032, 0.05), 0.018, DARK);
    // a wide, closed mouth with full lips; its corners go up a little
    add(ellipsoid(x, y + 0.50, z, 0, 0, 0.60, 0.43, 0.20, 0.125), 0.08);
    add(rod(x, y, z, 0, -0.418, 0.735, 0.31, -0.402, 0.655, 0.066, 0.034), 0.022);
    add(rod(x, y, z, 0, -0.572, 0.725, 0.27, -0.515, 0.655, 0.074, 0.036), 0.022);
    cut(rod(x, y, z, 0, -0.492, 0.800, 0.385, -0.425, 0.670, 0.026, 0.026), 0.014, DARK);
    // discs in the ears, with a drop below them
    add(disc(x, y, z, 0.84, 0.04, 0.26, 0.215, 0.15, 0.045), 0.012, TRIM);
    cut(ring(x, y, z, 0.84, 0.04, 0.42, 0.13, 0.03), 0.02);
    add(ellipsoid(x, y, z, 0.84, 0.04, 0.41, 0.074, 0.074, 0.062), 0.01, BAND);
    add(box(x, y, z, 0.84, -0.32, 0.24, 0.088, 0.15, 0.10, 0.04), 0.02, TRIM);
    add(ellipsoid(x, y, z, 0.84, -0.53, 0.24, 0.08, 0.08, 0.085), 0.02, BAND);
  }
  function band(x, y, z) {                          // the band over the forehead, with a stone set in it
    add(box(x, y, z, 0, 0.66, 0.32, 0.82, 0.125, 0.42, 0.05), 0.02, TRIM);
    add(box(x, y, z, 0, 0.785, 0.33, 0.78, 0.034, 0.43, 0.028), 0.01, BAND);
    add(box(x, y, z, 0, 0.535, 0.33, 0.78, 0.03, 0.43, 0.026), 0.01, BAND);
    for (var i = 1; i < 4; i++) add(ellipsoid(x, y, z, 0.135 + i * 0.185, 0.66, 0.735, 0.062, 0.062, 0.055), 0.01, BAND);
    gem(x, y, z, 0.67, 0.77);
  }
  function gem(x, y, z, at, out) { add((Math.abs(x) + Math.abs(y - at) * 0.78 + Math.abs(z - out) * 1.1 - 0.20) * 0.6, 0.008, DARK + 1); }      // (|x| + |y| <= r is a diamond: the rune's own shape)
  var FEATHER = [];
  (function () { for (var i = 0; i < 5; i++) { var a = i * 0.295; FEATHER.push([Math.sin(a), Math.cos(a), i % 2 ? 0.10 : 0.20, [1.34, 1.20, 1.24, 1.10, 1.10][i]]); } })();
  function feathers(x, y, z) {                      // a crown of stone feathers, every second one set back
    for (var i = 0; i < 5; i++) {
      var f = FEATHER[i], u = x * f[0] + (y - 0.40) * f[1], v = x * f[1] - (y - 0.40) * f[0], L = f[3];
      if (Math.abs(v) > 0.6 || u > L + 0.5) continue;
      var w = 0.082 + 0.062 * U.clamp((u - 0.3) / 0.7, 0, 1);
      add(box(v, u, z, 0, L / 2 + 0.10, f[2], w, L / 2 - 0.10, 0.13, 0.075), 0.012, i % 2 ? BAND : STONE);
      cut(rod(v, u, z, 0, 0.5, f[2] + 0.145, 0, L - 0.30, f[2] + 0.145, 0.022, 0.022), 0.02);
      add(ellipsoid(v, u, z, 0, L - 0.14, f[2] + 0.105, 0.08, 0.09, 0.08), 0.015, TRIM);
    }
  }
  var RAYS = 16, SUN = 0.9;
  function sunDisc(x, y, z) {                       // a disc with a raised rim and rays all round, long and short in turn
    add(disc(x, y, z, 0, 0, 0.12, 1.20, 0.14, 0.05), 0.02, STONE);
    add(ring(x, y, z, 0, 0, 0.25, 1.13, 0.06), 0.02, TRIM);
    var a = Math.atan2(x, y), s = Math.PI * 2 / RAYS, k = Math.round(a / s), b = a - k * s, r = Math.sqrt(x * x + y * y), u = r * Math.cos(b), v = r * Math.sin(b), odd = Math.abs(k) % 2;
    var L = odd ? 1.50 : 1.70, w = 0.02 + 0.16 * U.clamp((L - u) / (L - 1.16), 0, 1);
    // (a ray is a ridge: its height falls off to both sides)
    add(Math.max(Math.abs(v) - w, z - 0.05 + Math.abs(v) * 0.9 - (0.10 + w), 1.08 - u, u - L, -z) * 0.72, 0.012, odd ? BAND : TRIM);
  }

  var KINDS = {
    guardian: { f: function (x, y, z) { face(x, y, z); band(x, y, z); feathers(x, y, z); }, lo: [0, -0.94, -0.02], hi: [1.36, 1.80, 1.04] },
    sun: { f: function (x, y, z) { var a = x / SUN, b = y / SUN + 0.02, c = z / SUN - 0.08; face(a, b, c); gem(a, b, c, 0.61, 0.66); d *= SUN; sunDisc(x, y, z); }, lo: [0, -1.74, -0.02], hi: [1.74, 1.74, 1.04] },
    bust: { f: face, lo: [0, -0.94, -0.02], hi: [1.12, 0.90, 1.04] }
  };

  /* ---------------- from the solid to its surface ----------------
     Surface nets: every cell of the grid that the surface runs through gets one point, the middle of
     where it cuts the cell's edges. Only blocks of cells near the surface are looked at closely. */
  var cache = {};
  function build(kind, cell) {
    var K = KINDS[kind], lo = K.lo, hi = K.hi, f = K.f;
    var nx = Math.ceil((hi[0] - lo[0]) / cell) + 1, ny = Math.ceil((hi[1] - lo[1]) / cell) + 1, nz = Math.ceil((hi[2] - lo[2]) / cell) + 1, sx = 1, sy = nx, sz = nx * ny;
    var D = new Float32Array(nx * ny * nz).fill(9), B = 4, i, j, k, a, b, c;
    // (the back lies on the wall: what is behind z = 0 counts as empty, so the solid is closed there)
    function at(x, y, z) { f(x < 0 ? -x : x, y, z); return Math.max(d, -z); }
    for (k = 0; k < nz; k += B) for (j = 0; j < ny; j += B) for (i = 0; i < nx; i += B) {
      var mx = lo[0] + (i + B / 2) * cell, my = lo[1] + (j + B / 2) * cell, mz = lo[2] + (k + B / 2) * cell, v = at(mx, my, mz);
      if (Math.abs(v) > cell * B * 1.35) { if (v < 0) for (c = k; c < Math.min(nz, k + B); c++) for (b = j; b < Math.min(ny, j + B); b++) for (a = i; a < Math.min(nx, i + B); a++) D[a + b * sy + c * sz] = -9; continue; }
      for (c = k; c < Math.min(nz, k + B); c++) for (b = j; b < Math.min(ny, j + B); b++) for (a = i; a < Math.min(nx, i + B); a++) D[a + b * sy + c * sz] = at(lo[0] + a * cell, lo[1] + b * cell, lo[2] + c * cell);
    }
    var id = new Int32Array(nx * ny * nz).fill(-1), pos = [], idx = [], n = 0;
    var CO = [0, 1, sy, sy + 1, sz, sz + 1, sz + sy, sz + sy + 1], ED = [[0, 1], [0, 2], [0, 4], [1, 3], [1, 5], [2, 3], [2, 6], [3, 7], [4, 5], [4, 6], [5, 7], [6, 7]];
    for (k = 0; k < nz - 1; k++) for (j = 0; j < ny - 1; j++) for (i = 0; i < nx - 1; i++) {
      var o = i + j * sy + k * sz, neg = 0;
      for (c = 0; c < 8; c++) if (D[o + CO[c]] < 0) neg++;
      if (!neg || neg === 8) continue;
      var x = 0, y = 0, z = 0, m = 0;
      for (c = 0; c < 12; c++) {
        var p = ED[c][0], q = ED[c][1], dp = D[o + CO[p]], dq = D[o + CO[q]];
        if ((dp < 0) === (dq < 0)) continue;
        var t = dp / (dp - dq);
        x += (p & 1) + ((q & 1) - (p & 1)) * t; y += (p >> 1 & 1) + ((q >> 1 & 1) - (p >> 1 & 1)) * t; z += (p >> 2) + ((q >> 2) - (p >> 2)) * t; m++;
      }
      id[o] = n++;
      x = lo[0] + (i + x / m) * cell; if (i === 0) x = 0;           // the seam down the middle
      pos.push(x, lo[1] + (j + y / m) * cell, lo[2] + (k + z / m) * cell);
    }
    function quad(p, q, r, s, flip) { if (p < 0 || q < 0 || r < 0 || s < 0) return; if (flip) idx.push(p, r, q, q, r, s); else idx.push(p, q, r, q, s, r); }
    for (k = 0; k < nz - 1; k++) for (j = 0; j < ny - 1; j++) for (i = 0; i < nx - 1; i++) {
      var g = i + j * sy + k * sz, s0 = D[g] < 0;
      if (j && k && s0 !== (D[g + sx] < 0)) quad(id[g - sy - sz], id[g - sz], id[g - sy], id[g], !s0);
      if (i && k && s0 !== (D[g + sy] < 0)) quad(id[g - sx - sz], id[g - sx], id[g - sz], id[g], !s0);
      if (i && j && s0 !== (D[g + sz] < 0)) quad(id[g - sx - sy], id[g - sy], id[g - sx], id[g], !s0);
    }
    // every point is moved onto the surface exactly (the grid's steps go), then: the slope there for the
    // light, how hidden it is (the hollows are darker), and its part
    var H = pos.length / 3, nor = new Float32Array(H * 3), hid = new Float32Array(H), prt = new Uint8Array(H), e = 0.005, S = [[1, -1, -1], [-1, -1, 1], [-1, 1, -1], [1, 1, 1]], G = [0, 0, 0, 0];
    function slope(X, Y, Z) {
      var ax = 0, ay = 0, az = 0, m = 0;
      for (var c = 0; c < 4; c++) { var w = at(X + S[c][0] * e, Y + S[c][1] * e, Z + S[c][2] * e); ax += S[c][0] * w; ay += S[c][1] * w; az += S[c][2] * w; m += w / 4; }
      if (X === 0) ax = 0;
      var l = Math.sqrt(ax * ax + ay * ay + az * az) || 1; G[0] = ax / l; G[1] = ay / l; G[2] = az / l; G[3] = m;
    }
    for (i = 0; i < H; i++) {
      var X = pos[i * 3], Y = pos[i * 3 + 1], Z = pos[i * 3 + 2];
      slope(X, Y, Z);
      var go = U.clamp(G[3], -cell * 0.6, cell * 0.6); X -= G[0] * go; Y -= G[1] * go; Z -= G[2] * go;
      slope(X, Y, Z);
      pos[i * 3] = X; pos[i * 3 + 1] = Y; pos[i * 3 + 2] = Z; nor[i * 3] = G[0]; nor[i * 3 + 1] = G[1]; nor[i * 3 + 2] = G[2];
      f(X, Y, Z); prt[i] = part;
      var occ = 0, fall = 1;
      for (c = 1; c < 6; c++) { var r2 = 0.027 * c * c + 0.02; f(Math.abs(X + G[0] * r2), Y + G[1] * r2, Z + G[2] * r2); occ += Math.max(0, r2 - d) * fall / r2 * 0.55; fall *= 0.72; }
      hid[i] = U.clamp(1 - occ, 0, 1);
    }
    // and the other half
    var P = new Float32Array(H * 6), N = new Float32Array(H * 6), T = new Float32Array(H * 4), I = [];
    for (i = 0; i < H; i++) for (c = 0; c < 2; c++) {
      var q2 = i + c * H, sg = c ? -1 : 1;
      P[q2 * 3] = pos[i * 3] * sg; P[q2 * 3 + 1] = pos[i * 3 + 1]; P[q2 * 3 + 2] = pos[i * 3 + 2];
      N[q2 * 3] = nor[i * 3] * sg; N[q2 * 3 + 1] = nor[i * 3 + 1]; N[q2 * 3 + 2] = nor[i * 3 + 2];
      T[q2 * 2] = (P[q2 * 3] + sg * P[q2 * 3 + 2] * 0.5) * 0.42 + 0.5; T[q2 * 2 + 1] = (P[q2 * 3 + 1] + P[q2 * 3 + 2] * 0.35) * 0.42 + 0.5;
    }
    for (i = 0; i < idx.length; i += 3) I.push(idx[i], idx[i + 1], idx[i + 2], idx[i] + H, idx[i + 2] + H, idx[i + 1] + H);
    return { P: P, N: N, T: T, I: I, hid: hid, part: prt, H: H };
  }

  var stone = null;
  C.stoneTex = stoneTex;
  function stoneTex() { return stone || (stone = RM.tex.stone({ w: 512, h: 512, rows: 1, cols: 1, base: '#e9e2d6', seed: 63, mortarW: 0, bevel: 0, cracks: 9, stagger: false, period: 7, grain: 0.42 })); }

  /* o: { kind, cell (how fine), stone, trim, band, gem (colours), roughness, metalness } */
  C.head = function (o) {
    var kind = o.kind || 'guardian', cell = o.cell || (RM.nature && RM.nature.lite ? 0.04 : 0.03), key = kind + cell;
    var s = cache[key] || (cache[key] = build(kind, cell));
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(s.P, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(s.N, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(s.T, 2));
    geo.setIndex(s.I);
    var tint = [o.stone, o.trim, o.band, null, o.gem || o.band].map(function (c, i) { return i === DARK ? new THREE.Color(o.stone).multiplyScalar(0.2) : new THREE.Color(c); });
    var col = new Float32Array(s.H * 6);
    for (var i = 0; i < s.H; i++) for (var h = 0; h < 2; h++) {
      var t = tint[s.part[i]], a = s.hid[i], m = (i + h * s.H) * 3, k = 0.16 + 0.98 * a * a;
      // (the hollows keep a little of the warm stone: they turn darker and redder, not grey)
      col[m] = t.r * Math.min(1.12, k * 1.06 + 0.02); col[m + 1] = t.g * k; col[m + 2] = t.b * Math.max(0.05, k * 0.98 - 0.02);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    var tx = stoneTex(), mat = new THREE.MeshStandardMaterial({ map: tx.map, bumpMap: tx.bump, bumpScale: 0.02, vertexColors: true, roughness: o.roughness === undefined ? 0.82 : o.roughness, metalness: o.metalness || 0 });
    if (o.envMap) mat.envMap = o.envMap;
    var me = new THREE.Mesh(geo, mat); me.castShadow = me.receiveShadow = true;
    me.userData.eyes = kind === 'sun' ? [[-0.288, 0.07, 0.60], [0.288, 0.07, 0.60]] : [[-0.32, 0.095, 0.585], [0.32, 0.095, 0.585]];
    return me;
  };
  C.build = build;
})();
