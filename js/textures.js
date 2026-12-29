/* Rune Match 3D: every texture is painted at load time on canvases (no image files):
   carved stone, bricks, cave rock, leaves, water, cloth banners, glows, and the tile faces
   with their polynomial expressions. */
(function () {
  'use strict';
  var RM = window.RM;
  var U = RM.util;
  var T = RM.tex = {};
  var maxAniso = 4;
  var FONT = '"Fredoka", "Baloo 2", "Arial Rounded MT Bold", "Trebuchet MS", system-ui, sans-serif';
  T.FONT = FONT;

  T.init = function (renderer) { maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy()); };

  function canvas(w, h) {
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    return { c: c, ctx: c.getContext('2d') };
  }
  T.canvas = canvas;

  function toTex(c, o) {
    o = o || {};
    var t = new THREE.CanvasTexture(c);
    t.encoding = o.linear ? THREE.LinearEncoding : THREE.sRGBEncoding;
    t.anisotropy = maxAniso;
    if (o.wrap !== false) { t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping; }
    if (o.repeat) t.repeat.set(o.repeat[0], o.repeat[1]);
    t.needsUpdate = true;
    return t;
  }
  T.toTex = toTex;

  /* Periodic value noise so stone and rock textures tile without seams. */
  function vnoise(x, y, P, seed) {
    var xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    var x0 = ((xi % P) + P) % P, y0 = ((yi % P) + P) % P, x1 = (x0 + 1) % P, y1 = (y0 + 1) % P;
    var a = U.hash2(x0, y0, seed), b = U.hash2(x1, y0, seed), c = U.hash2(x0, y1, seed), d = U.hash2(x1, y1, seed);
    var u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  function fbm(x, y, P, oct, seed) {
    var sum = 0, amp = 0.5, norm = 0, f = 1;
    for (var i = 0; i < oct; i++) { sum += amp * vnoise(x * f, y * f, P * f, seed + i * 31); norm += amp; amp *= 0.5; f *= 2; }
    return sum / norm;
  }
  T.fbm = fbm;

  function hex(h) { var c = new THREE.Color(h); return [c.r * 255, c.g * 255, c.b * 255]; }
  function rgba(arr, a) { return 'rgba(' + (arr[0] | 0) + ',' + (arr[1] | 0) + ',' + (arr[2] | 0) + ',' + (a === undefined ? 1 : a) + ')'; }
  function shade(arr, k) { return [U.clamp(arr[0] * k, 0, 255), U.clamp(arr[1] * k, 0, 255), U.clamp(arr[2] * k, 0, 255)]; }
  T.hex = hex; T.rgba = rgba; T.shade = shade;

  /* Stone blocks with mortar, bevels, per-block tint, grain and speckles. Returns colour + bump. */
  T.stone = function (o) {
    o = Object.assign({ w: 512, h: 512, rows: 4, cols: 2, base: '#c8955f', vary: 0.16, mortar: null, mortarW: 5,
      bevel: 7, seed: 3, grain: 0.32, fine: 0.12, stagger: true, period: 8, cracks: 6, moss: 0, mossColor: '#5d7a32' }, o);
    var w = o.w, h = o.h, base = hex(o.base), mortar = o.mortar ? hex(o.mortar) : shade(base, 0.52);
    var moss = hex(o.mossColor);
    var A = canvas(w, h), B = canvas(w, h);
    var img = A.ctx.createImageData(w, h), d = img.data;
    var bimg = B.ctx.createImageData(w, h), bd = bimg.data;
    var bh = h / o.rows, bw = w / o.cols, sq = Math.min(w, h);          // the grain is even in both directions, whatever the shape
    for (var y = 0; y < h; y++) {
      var row = Math.floor(y / bh), off = (o.stagger && row % 2) ? bw / 2 : 0, lv = y - row * bh;
      for (var x = 0; x < w; x++) {
        var xx = (x + off) % w, col = Math.floor(xx / bw), lu = xx - col * bw;
        var edge = Math.min(lu, bw - lu, lv, bh - lv);
        var n = fbm(x / sq * o.period, y / sq * o.period, o.period, 4, o.seed);
        var fine = vnoise(x / sq * 64, y / sq * 64, 64, o.seed + 9);
        var i = (y * w + x) * 4, r, g, b, bump;
        if (edge < o.mortarW) {
          var mk = 0.8 + 0.4 * n;
          r = mortar[0] * mk; g = mortar[1] * mk; b = mortar[2] * mk; bump = 40 + 40 * n;
        } else {
          var tint = U.hash2(col + row * 7, row, o.seed) - 0.5;
          var k = (1 + tint * o.vary * 2) * (1 - o.grain / 2 + o.grain * n) * (1 - o.fine / 2 + o.fine * fine);
          r = base[0] * k; g = base[1] * k * (1 + tint * 0.04); b = base[2] * k;
          var e = edge - o.mortarW;
          if (e < o.bevel) {
            var top = lv - o.mortarW < o.bevel || lu - o.mortarW < o.bevel;
            var f = 1 - e / o.bevel;
            var s = top ? 1 + 0.22 * f : 1 - 0.3 * f;
            r *= s; g *= s; b *= s;
          }
          if (o.moss && n > 1 - o.moss) {
            var m = U.clamp((n - (1 - o.moss)) / o.moss * 1.6, 0, 0.85);
            r = r + (moss[0] - r) * m; g = g + (moss[1] - g) * m; b = b + (moss[2] - b) * m;
          }
          bump = 150 + 80 * n + 25 * fine - (e < o.bevel ? (1 - e / o.bevel) * 50 : 0);
        }
        d[i] = U.clamp(r, 0, 255); d[i + 1] = U.clamp(g, 0, 255); d[i + 2] = U.clamp(b, 0, 255); d[i + 3] = 255;
        bd[i] = bd[i + 1] = bd[i + 2] = U.clamp(bump, 0, 255); bd[i + 3] = 255;
      }
    }
    A.ctx.putImageData(img, 0, 0); B.ctx.putImageData(bimg, 0, 0);
    var rnd = U.mulberry32(o.seed * 11 + 5), ctx = A.ctx;
    // speckles
    for (var s2 = 0; s2 < w * h / 900; s2++) {
      ctx.fillStyle = rnd() < 0.5 ? rgba(shade(base, 0.6), 0.35) : rgba(shade(base, 1.25), 0.3);
      ctx.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2);
    }
    // hairline cracks
    for (var c = 0; c < o.cracks; c++) {
      var cx = rnd() * w, cy = rnd() * h;
      ctx.strokeStyle = rgba(shade(base, 0.42), 0.55); ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(cx, cy);
      for (var sg = 0; sg < 5; sg++) { cx += (rnd() - 0.5) * 40; cy += rnd() * 26; ctx.lineTo(cx, cy); }
      ctx.stroke();
      B.ctx.strokeStyle = 'rgba(20,20,20,0.6)'; B.ctx.lineWidth = 1.5;
    }
    return { map: toTex(A.c, { repeat: o.repeat }), bump: toTex(B.c, { linear: true, repeat: o.repeat }), canvas: A.c };
  };

  /* Noisy rock (cave walls, cliffs) */
  T.rock = function (o) {
    o = Object.assign({ w: 256, h: 256, a: '#3c4a5a', b: '#7a8a96', seed: 5, period: 6, veins: '#9fe9ff', veinAmt: 0 }, o);
    var A = canvas(o.w, o.h), img = A.ctx.createImageData(o.w, o.h), d = img.data;
    var ca = hex(o.a), cb = hex(o.b), cv = hex(o.veins);
    for (var y = 0; y < o.h; y++) for (var x = 0; x < o.w; x++) {
      var n = fbm(x / o.w * o.period, y / o.h * o.period, o.period, 5, o.seed);
      var ridge = 1 - Math.abs(fbm(x / o.w * o.period * 2, y / o.h * o.period * 2, o.period * 2, 3, o.seed + 3) * 2 - 1);
      var k = U.clamp(n * 1.2 - 0.1 + ridge * 0.15, 0, 1);
      var i = (y * o.w + x) * 4;
      var r = ca[0] + (cb[0] - ca[0]) * k, g = ca[1] + (cb[1] - ca[1]) * k, b = ca[2] + (cb[2] - ca[2]) * k;
      if (o.veinAmt && ridge > 0.93) { var vk = (ridge - 0.93) / 0.07 * o.veinAmt; r += (cv[0] - r) * vk; g += (cv[1] - g) * vk; b += (cv[2] - b) * vk; }
      d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = 255;
    }
    A.ctx.putImageData(img, 0, 0);
    return toTex(A.c, { repeat: o.repeat });
  };

  /* Greek-key meander frieze, tiling horizontally. */
  T.meander = function (o) {
    o = Object.assign({ w: 512, h: 128, bg: '#b98552', line: '#6e4426', hi: '#e2b886', border: true, stone: true, seed: 2 }, o);
    var A = canvas(o.w, o.h), ctx = A.ctx;
    var bg = hex(o.bg);
    if (o.stone) {
      var img = ctx.createImageData(o.w, o.h), d = img.data;
      for (var y = 0; y < o.h; y++) for (var x = 0; x < o.w; x++) {
        var n = fbm(x / o.w * 16, y / o.h * 4, 16, 3, o.seed), i = (y * o.w + x) * 4, k = 0.86 + 0.26 * n;
        d[i] = bg[0] * k; d[i + 1] = bg[1] * k; d[i + 2] = bg[2] * k; d[i + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
    } else { ctx.fillStyle = o.bg; ctx.fillRect(0, 0, o.w, o.h); }
    var periods = 4, pw = o.w / periods, m = o.h * 0.16, ph = o.h - 2 * m, u = ph / 10;
    var path = [[0, 10], [0, 0], [8, 0], [8, 7], [3, 7], [3, 3.5], [5.5, 3.5]];
    function draw(color, dx, dy, lw) {
      ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.lineJoin = 'miter'; ctx.lineCap = 'square';
      for (var p = -1; p <= periods; p++) {
        ctx.beginPath();
        path.forEach(function (pt, k) {
          var px = p * pw + pt[0] * pw / 10 + pw * 0.06 + dx, py = m + pt[1] * u + dy;
          if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        });
        ctx.stroke();
        ctx.beginPath(); ctx.moveTo(p * pw + dx, m + 10 * u + dy); ctx.lineTo((p + 1) * pw + dx, m + 10 * u + dy); ctx.stroke();
      }
      if (o.border) {
        ctx.beginPath(); ctx.moveTo(0, m * 0.45 + dy); ctx.lineTo(o.w, m * 0.45 + dy); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, o.h - m * 0.3 + dy); ctx.lineTo(o.w, o.h - m * 0.3 + dy); ctx.stroke();
      }
    }
    var lw = u * 1.25;
    draw(o.hi, -1.5, -1.5, lw);
    draw(o.line, 1.5, 1.5, lw);
    draw(rgba(shade(hex(o.line), 1.25)), 0, 0, lw * 0.72);
    return toTex(A.c, { repeat: o.repeat });
  };

  /* Big tropical leaf with a transparent background. */
  T.leaf = function (o) {
    o = Object.assign({ w: 256, h: 512, a: '#2f7d32', b: '#8bc34a', vein: '#c5e1a5', slits: 0, seed: 1, edge: '#1e5a24' }, o);
    var A = canvas(o.w, o.h), ctx = A.ctx, w = o.w, h = o.h, rnd = U.mulberry32(o.seed);
    var grad = ctx.createLinearGradient(0, h, w * 0.2, 0);
    grad.addColorStop(0, o.a); grad.addColorStop(1, o.b);
    ctx.beginPath();
    ctx.moveTo(w / 2, h * 0.97);
    ctx.bezierCurveTo(w * 0.02, h * 0.78, w * 0.0, h * 0.3, w / 2, h * 0.02);
    ctx.bezierCurveTo(w * 1.0, h * 0.3, w * 0.98, h * 0.78, w / 2, h * 0.97);
    ctx.fillStyle = grad; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = o.edge; ctx.stroke();
    ctx.strokeStyle = o.vein; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(w / 2, h * 0.97); ctx.quadraticCurveTo(w * 0.52, h * 0.5, w / 2, h * 0.04); ctx.stroke();
    ctx.lineWidth = 2; ctx.globalAlpha = 0.65;
    for (var v = 0; v < 14; v++) {
      var y0 = h * (0.12 + v * 0.058), len = w * (0.38 - Math.abs(v - 6) * 0.02);
      ctx.beginPath(); ctx.moveTo(w / 2, y0 + 10); ctx.quadraticCurveTo(w / 2 - len * 0.5, y0, w / 2 - len, y0 - h * 0.05); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(w / 2, y0 + 10); ctx.quadraticCurveTo(w / 2 + len * 0.5, y0, w / 2 + len, y0 - h * 0.05); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    if (o.slits) {
      ctx.globalCompositeOperation = 'destination-out';
      for (var s = 0; s < o.slits; s++) {
        var sy = h * (0.18 + s * (0.7 / o.slits)) + rnd() * 10, side = s % 2 ? 1 : -1;
        ctx.beginPath(); ctx.moveTo(w / 2 + side * w * 0.5, sy - 20);
        ctx.lineTo(w / 2 + side * w * 0.12, sy + 6); ctx.lineTo(w / 2 + side * w * 0.5, sy + 4); ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    return toTex(A.c, { wrap: false });
  };

  T.grass = function (o) {
    o = Object.assign({ w: 256, h: 128, a: '#2e6b2a', b: '#93c64a', n: 70, seed: 4 }, o);
    var A = canvas(o.w, o.h), ctx = A.ctx, rnd = U.mulberry32(o.seed);
    for (var i = 0; i < o.n; i++) {
      var x = rnd() * o.w, hgt = o.h * (0.45 + rnd() * 0.55), lean = (rnd() - 0.5) * 30, wd = 3 + rnd() * 5;
      var g = ctx.createLinearGradient(0, o.h, 0, o.h - hgt);
      g.addColorStop(0, o.a); g.addColorStop(1, rnd() < 0.5 ? o.b : '#c3e07a');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(x - wd, o.h); ctx.quadraticCurveTo(x + lean * 0.3, o.h - hgt * 0.6, x + lean, o.h - hgt);
      ctx.quadraticCurveTo(x + lean * 0.3 + wd * 0.3, o.h - hgt * 0.5, x + wd, o.h); ctx.fill();
    }
    return toTex(A.c, { wrap: false });
  };

  /* Streaky water for falls (scroll .offset.y) and rivers (scroll .offset.x). */
  T.wood = function (o) {
    o = Object.assign({ w: 256, h: 256, a: '#6b4325', b: '#a8743f', planks: 4, seed: 12 }, o);
    var A = canvas(o.w, o.h), img = A.ctx.createImageData(o.w, o.h), d = img.data, ca = hex(o.a), cb = hex(o.b);
    var ph = o.h / o.planks;
    for (var y = 0; y < o.h; y++) for (var x = 0; x < o.w; x++) {
      var p = Math.floor(y / ph), ly = y - p * ph;
      var n = fbm(x / o.w * 2, (y / o.h) * 24 + p * 3.7, 2, 4, o.seed + p);
      var grain = 0.5 + 0.5 * Math.sin((y / o.h * 90 + n * 12) + p);
      var k = U.clamp(0.35 + 0.45 * grain * n + U.hash2(p, 0, o.seed) * 0.2, 0, 1);
      if (ly < 3 || ph - ly < 3) k *= 0.35;
      var i = (y * o.w + x) * 4;
      d[i] = ca[0] + (cb[0] - ca[0]) * k; d[i + 1] = ca[1] + (cb[1] - ca[1]) * k; d[i + 2] = ca[2] + (cb[2] - ca[2]) * k; d[i + 3] = 255;
    }
    A.ctx.putImageData(img, 0, 0);
    return toTex(A.c, { repeat: o.repeat });
  };

  /* Hanging cloth banner with a sun emblem and gold trim. */
  T.banner = function (o) {
    o = Object.assign({ w: 192, h: 512, cloth: '#b3261e', dark: '#7c1611', trim: '#e7b84a', sun: '#f4c542' }, o);
    var A = canvas(o.w, o.h), ctx = A.ctx, w = o.w, h = o.h;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(w, 0); ctx.lineTo(w, h * 0.86); ctx.lineTo(w / 2, h); ctx.lineTo(0, h * 0.86); ctx.closePath();
    ctx.fillStyle = o.cloth; ctx.fill();
    ctx.save(); ctx.clip();
    // soft folds down the cloth, deeper towards the foot, and a fine weave
    var img = ctx.getImageData(0, 0, w, h), d = img.data;
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      var u = x / w, v = y / h, i = (y * w + x) * 4;
      if (!d[i + 3]) continue;
      var fold = Math.sin(u * 21 + Math.sin(v * 3) * 0.5) * 0.5 + Math.sin(u * 47 + v * 2) * 0.2;
      var k = 1 + fold * (0.05 + 0.11 * v) - 0.2 * Math.pow(Math.abs(u - 0.5) * 2, 4) - 0.12 * v + 0.05 * (fbm(u * 10, v * 26, 10, 3, 5) - 0.5) + ((x + y) % 4 === 0 ? 0.02 : 0);
      d[i] = U.clamp(d[i] * k, 0, 255); d[i + 1] = U.clamp(d[i + 1] * k, 0, 255); d[i + 2] = U.clamp(d[i + 2] * k, 0, 255);
    }
    ctx.putImageData(img, 0, 0); ctx.restore();
    ctx.strokeStyle = o.trim; ctx.lineWidth = 9;
    ctx.beginPath(); ctx.moveTo(10, 4); ctx.lineTo(10, h * 0.85); ctx.lineTo(w / 2, h * 0.975); ctx.lineTo(w - 10, h * 0.85); ctx.lineTo(w - 10, 4); ctx.stroke();
    ctx.fillStyle = o.trim; ctx.fillRect(0, 0, w, 22);
    // sun
    var cx = w / 2, cy = h * 0.42, R = w * 0.22;
    ctx.fillStyle = o.sun;
    for (var r = 0; r < 12; r++) {
      var a = r / 12 * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a - 0.13) * R * 1.12, cy + Math.sin(a - 0.13) * R * 1.12);
      ctx.lineTo(cx + Math.cos(a) * R * 1.75, cy + Math.sin(a) * R * 1.75);
      ctx.lineTo(cx + Math.cos(a + 0.13) * R * 1.12, cy + Math.sin(a + 0.13) * R * 1.12);
      ctx.fill();
    }
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = o.dark; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(cx, cy, R * 0.62, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = o.dark;
    ctx.beginPath(); ctx.arc(cx - R * 0.25, cy - R * 0.1, R * 0.09, 0, 7); ctx.arc(cx + R * 0.25, cy - R * 0.1, R * 0.09, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(cx, cy + R * 0.12, R * 0.26, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
    return toTex(A.c, { wrap: false });
  };

  /* Radial glow for additive sprites; tint with the material colour. */
  var glowCache = {};
  T.glow = function (soft) {
    var k = soft ? 'soft' : 'hard';
    if (glowCache[k]) return glowCache[k];
    var A = canvas(128, 128), ctx = A.ctx, g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    if (soft) { g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.35, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0)'); }
    else { g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.15, 'rgba(255,255,255,0.8)'); g.addColorStop(0.45, 'rgba(255,255,255,0.18)'); g.addColorStop(1, 'rgba(255,255,255,0)'); }
    ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
    return (glowCache[k] = toTex(A.c, { wrap: false }));
  };

  /* Light around the edge of a block that is `ratio` times as wide as it is high: brightest at the
     edge, soft outwards, nothing in the middle (the block covers it). For the hint. */
  T.blockGlow = function (ratio) {
    if (glowCache.block) return glowCache.block;
    var W = 256, m = 0.36, H = Math.round(W * (1 + 2 * m) / (ratio + 2 * m)), A = canvas(W, H), ctx = A.ctx;
    var u = W / (ratio + 2 * m), x = m * u, y = m * u, w = ratio * u, h = u, i;
    ctx.fillStyle = '#fff'; ctx.shadowColor = '#fff';
    for (i = 0; i < 3; i++) { ctx.shadowBlur = [u * 0.5, u * 0.3, u * 0.14][i]; roundRect(ctx, x, y, w, h, u * 0.13); ctx.fill(); }
    return (glowCache.block = toTex(A.c, { wrap: false }));
  };

  T.star = function () {
    if (glowCache.star) return glowCache.star;
    var A = canvas(128, 128), ctx = A.ctx;
    var g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.2, 'rgba(255,255,255,0.5)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.beginPath(); ctx.moveTo(64, 2); ctx.quadraticCurveTo(70, 58, 126, 64); ctx.quadraticCurveTo(70, 70, 64, 126);
    ctx.quadraticCurveTo(58, 70, 2, 64); ctx.quadraticCurveTo(58, 58, 64, 2); ctx.fill();
    return (glowCache.star = toTex(A.c, { wrap: false }));
  };

  /* Soft vertical light shaft */
  T.shaft = function () {
    if (glowCache.shaft) return glowCache.shaft;
    var A = canvas(64, 256), ctx = A.ctx;
    var g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, 'rgba(255,255,255,0.0)'); g.addColorStop(0.15, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 256);
    var h = ctx.createLinearGradient(0, 0, 64, 0);
    h.addColorStop(0, 'rgba(0,0,0,1)'); h.addColorStop(0.5, 'rgba(0,0,0,0)'); h.addColorStop(1, 'rgba(0,0,0,1)');
    ctx.globalCompositeOperation = 'destination-out'; ctx.fillStyle = h; ctx.fillRect(0, 0, 64, 256);
    return (glowCache.shaft = toTex(A.c, { wrap: false }));
  };

  /* ---------- Tile faces ----------
     Every gate has light blocks on a dark board, so the expressions stand out whatever the light
     in the chamber. The three categories look alike on purpose: the player has to read them. */
  T.PAL = {
    entrance: { face: '#f6e3ba', edge: '#b9833f', hi: '#fffaf0', blank: '#e9c98c', glyph: '#a9732f', block: '#c08a45', text: '#2b1708' },
    inner: { face: '#f7ead0', edge: '#9d7f55', hi: '#ffffff', blank: '#d9cdb2', glyph: '#1f7f7a', block: '#a99470', text: '#26160a' },
    vault: { face: '#e9f3f1', edge: '#a06a35', hi: '#ffffff', blank: '#d8b98b', glyph: '#7c4a1e', block: '#a87038', text: '#10201f' },
    sanctum: { face: '#fff3d3', edge: '#c08f34', hi: '#ffffff', blank: '#e9d7a6', glyph: '#1a7a6d', block: '#b98a36', text: '#1c1408' }
  };
  /* A tile face is painted FW x FH pixels, the shape of a gate block (Gate.SW : Gate.SH). */
  var FW = 512, FH = 360;
  T.FACE_W = FW; T.FACE_H = FH;

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h); ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r); ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
  }
  T.roundRect = roundRect;

  var grainCanvas = null;
  function grain() {
    if (grainCanvas) return grainCanvas;
    var A = canvas(256, 256), img = A.ctx.createImageData(256, 256), d = img.data;
    for (var y = 0; y < 256; y++) for (var x = 0; x < 256; x++) {
      var n = fbm(x / 256 * 6, y / 256 * 6, 6, 4, 77), f = vnoise(x / 4, y / 4, 64, 78), i = (y * 256 + x) * 4;
      var v = 128 + (n - 0.5) * 120 + (f - 0.5) * 40;
      d[i] = d[i + 1] = d[i + 2] = U.clamp(v, 0, 255); d[i + 3] = 255;
    }
    A.ctx.putImageData(img, 0, 0);
    return (grainCanvas = A.c);
  }

  /* Expression text set as mathematics, the way the Distance Formula game sets it: every
     letter in Rune Math (Latin Modern Math's italic, TeX's x; fonts/rune-math.woff2, built by
     tools/fonts/rune-math-font.py), and digits, signs and powers in Nunito, that game's
     equation face. ² and ³ are real superscripts. A + or − between two terms gets room on
     both sides, a leading minus none, and an italic letter is given a little room before a
     power so the power clears its lean (TeX's italic correction). */
  var MATH_FONT = '"Rune Math", "Nunito", ' + FONT;
  var NUM_FONT = '"Nunito", ' + FONT;
  T.MATH_FONT = MATH_FONT; T.NUM_FONT = NUM_FONT;
  var SUP = 0.6, OP_PAD = 0.032, ITALIC_GAP = 0.015, SIDE = 25;      // SIDE: least room left and right of the text on a face
  function exprRuns(expr) {
    var runs = [];
    for (var i = 0; i < expr.length; i++) {
      var ch = expr.charAt(i), prev = runs[runs.length - 1];
      if (ch === '-') ch = '\u2212';
      if (ch === '\u00b2' || ch === '\u00b3') runs.push({ t: ch === '\u00b2' ? '2' : '3', kind: 'sup' });
      else if (ch >= 'a' && ch <= 'z') runs.push({ t: ch, kind: 'var' });
      else if (ch === '+' || ch === '\u2212' || ch === '=') runs.push({ t: ch, kind: 'op', binary: !!prev && prev.kind !== 'op' });
      else runs.push({ t: ch, kind: 'num' });
    }
    return runs;
  }
  function runFont(r, size) {
    if (r.kind === 'var') return 'italic 400 ' + size + 'px ' + MATH_FONT;
    return '800 ' + (r.kind === 'sup' ? size * SUP : size) + 'px ' + NUM_FONT;
  }
  /* Where each run starts, and the whole width. */
  function layoutExpr(ctx, runs, size) {
    var x = 0;
    runs.forEach(function (r, i) {
      var prev = runs[i - 1];
      if (r.kind === 'sup' && prev && prev.kind === 'var') x += size * ITALIC_GAP;
      var pad = r.binary ? size * OP_PAD : 0;
      ctx.font = runFont(r, size);
      r.x = x + pad;
      r.w = ctx.measureText(r.t).width;
      x += r.w + pad * 2;
    });
    return x;
  }
  function drawExpr(ctx, expr, cx, cy, maxW, size, color, shadow, bold) {
    var runs = exprRuns(expr);
    var w = layoutExpr(ctx, runs, size);
    if (w > maxW) { size *= maxW / w; w = layoutExpr(ctx, runs, size); }
    var x0 = cx - w / 2;
    ctx.textBaseline = 'alphabetic';
    var base = cy + size * 0.34;
    runs.forEach(function (r) {
      ctx.font = runFont(r, size);
      var y = r.kind === 'sup' ? base - size * 0.42 : base;
      if (shadow) { ctx.fillStyle = shadow; ctx.fillText(r.t, x0 + r.x + 1.5, y + 2.5); }
      ctx.fillStyle = color; ctx.fillText(r.t, x0 + r.x, y);
      if (bold) {                      // the digits are heavy already
        ctx.lineJoin = 'round'; ctx.lineWidth = size * bold * (r.kind === 'var' ? 1 : 0.5); ctx.strokeStyle = color;
        ctx.strokeText(r.t, x0 + r.x, y);
      }
    });
  }
  T.drawExpr = drawExpr;
  /* Start fetching both faces now; main.js waits on them before any tile is painted. */
  T.loadMathFonts = function () {
    if (!document.fonts || !document.fonts.load) return Promise.resolve();
    return Promise.all([
      document.fonts.load('italic 400 64px "Rune Math"', 'abcmnpqrxyz'),
      document.fonts.load('800 64px "Nunito"', '0123456789+\u2212\u00b2\u00b3')
    ]).catch(function () { /* fall back to the stand-in faces */ });
  };
  T.loadMathFonts();

  /* One type size for every expression in the game, set by the widest one, so a trinomial is as
     easy to read as a monomial. Measured once the fonts are in (clearFaceCache resets it). */
  var exprSize = 0;
  function commonSize() {
    if (exprSize) return exprSize;
    var ctx = canvas(8, 8).ctx, widest = 1, pool = RM.Puzzle.POOL, list = [];
    for (var c in pool) list = list.concat(pool[c]);
    RM.LEVELS.forEach(function (L) { L.board.forEach(function (row) { list = list.concat(row); }); });
    list.forEach(function (e) { widest = Math.max(widest, layoutExpr(ctx, exprRuns(e), 100) / 100); });
    return (exprSize = Math.min(150, Math.floor((FW - SIDE * 2) / widest)));
  }
  T.commonExprSize = commonSize;
  /* On a small block (five in a row on a phone) the fine strokes of the italic letters turn grey,
     so there they are drawn heavier. w: extra stroke width in type sizes. True if it has changed. */
  var faceBold = 0;
  T.faceWeight = function (w) {
    w = Math.round(w * 100) / 100;
    if (w === faceBold) return false;
    faceBold = w; return true;
  };

  /* The terms of an expression as [x0, x1] spans: a + or \u2212 between two terms separates them. */
  function termSpans(runs) {
    var out = [], cur = null;
    runs.forEach(function (r) {
      if (r.kind === 'op' && r.binary) { cur = null; return; }
      if (!cur) { cur = [r.x, r.x + r.w]; out.push(cur); } else cur[1] = r.x + r.w;
    });
    return out;
  }

  var faceCache = {};
  function faceText(ctx, expr, pal, matched) {
    var size = commonSize(), cy = matched ? FH * 0.42 : FH * 0.5;
    drawExpr(ctx, expr, FW / 2, cy, FW - SIDE * 2, size, matched ? '#2a1606' : pal.text, matched ? null : 'rgba(255,255,255,0.45)', faceBold);
    if (!matched) return;
    // a matched block shows why it matched: a bar under every term, and how many there are
    var runs = exprRuns(expr), w = layoutExpr(ctx, runs, size), x0 = FW / 2 - w / 2, y = cy + size * 0.52;
    var spans = termSpans(runs);
    ctx.fillStyle = '#0f6b60';
    spans.forEach(function (t) { roundRect(ctx, x0 + t[0] - 2, y, Math.max(26, t[1] - t[0] + 4), 13, 6.5); ctx.fill(); });
    ctx.font = '700 58px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(I18n.t('wTerms')[spans.length], FW / 2, FH * 0.82);
    ctx.textAlign = 'left';
  }
  /* Just a face's expression, on clear ground, painted exactly where tileFace paints it: the
     layer that pops in over a bare face (Gate.popIn), then hands over to the full face. */
  T.tileText = function (expr, palKey, state) {
    var k = 'text|' + palKey + '|' + state + '|' + faceBold + '|' + expr;
    if (faceCache[k]) return faceCache[k];
    var A = canvas(FW, FH);
    faceText(A.ctx, expr, T.PAL[palKey], state === 'matched');
    return (faceCache[k] = toTex(A.c, { wrap: false }));
  };
  /* state: 'normal' | 'matched' | 'selected' | 'blank' ; striped adds two gold bands;
     noText paints the face for that expression without the expression on it */
  T.tileFace = function (expr, palKey, state, striped, noText) {
    var k = palKey + '|' + state + '|' + (striped ? 1 : 0) + '|' + expr + (noText ? '|bare' : expr ? '|' + faceBold : '');
    if (faceCache[k]) return faceCache[k];
    var pal = T.PAL[palKey], A = canvas(FW, FH), ctx = A.ctx;
    var matched = state === 'matched', blank = state === 'blank' || !expr;
    var face = matched ? '#ffd873' : blank ? pal.blank : pal.face;
    roundRect(ctx, 6, 6, FW - 12, FH - 12, 40);
    ctx.fillStyle = face; ctx.fill();
    ctx.save(); ctx.clip();
    ctx.globalAlpha = matched ? 0.08 : blank ? 0.3 : 0.16; ctx.globalCompositeOperation = 'overlay';
    ctx.drawImage(grain(), 0, 0, FW, FW);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    // soft light from the top left, darker toward the bottom edge
    var g = ctx.createLinearGradient(0, 0, 0, FH);
    g.addColorStop(0, 'rgba(255,255,255,0.35)'); g.addColorStop(0.3, 'rgba(255,255,255,0.05)'); g.addColorStop(0.8, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(60,30,0,0.2)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, FW, FH);
    ctx.restore();
    ctx.lineWidth = matched ? 14 : 9;
    ctx.strokeStyle = matched ? '#fff6d8' : pal.edge;
    roundRect(ctx, 10, 10, FW - 20, FH - 20, 37); ctx.stroke();
    if (!matched) {
      ctx.lineWidth = 3; ctx.strokeStyle = rgba(hex(pal.hi), blank ? 0.35 : 0.85); roundRect(ctx, 20, 20, FW - 40, FH - 40, 29); ctx.stroke();
    }
    if (striped && !blank) {
      [40, FH - 58].forEach(function (y) {
        var sg = ctx.createLinearGradient(0, y, 0, y + 18);
        sg.addColorStop(0, '#fff0b0'); sg.addColorStop(0.5, '#e8b030'); sg.addColorStop(1, '#a8741a');
        ctx.fillStyle = sg; ctx.fillRect(22, y, FW - 44, 18);
        ctx.fillStyle = 'rgba(255,255,255,0.65)'; ctx.fillRect(22, y + 2, FW - 44, 3);
      });
    }
    if (blank) {
      // faint carved rune
      var cx = FW / 2, cy = FH / 2, rx = 74, ry = 96;
      ctx.strokeStyle = rgba(hex(pal.glyph), 0.5); ctx.lineWidth = 9; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(cx, cy - ry); ctx.lineTo(cx + rx, cy); ctx.lineTo(cx, cy + ry); ctx.lineTo(cx - rx, cy); ctx.closePath(); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, 20, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = rgba(hex(pal.hi), 0.4); ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(cx - 2, cy - ry - 5); ctx.lineTo(cx - rx - 4, cy - 2); ctx.stroke();
    } else if (!noText) {
      faceText(ctx, expr, pal, matched);
    }
    if (state === 'selected') {
      ctx.lineWidth = 16; ctx.strokeStyle = '#17a090';
      ctx.shadowColor = '#3ff0dc'; ctx.shadowBlur = 24;
      roundRect(ctx, 12, 12, FW - 24, FH - 24, 35); ctx.stroke();
      ctx.shadowBlur = 0;
    }
    var t = toTex(A.c, { wrap: false });
    faceCache[k] = t;
    return t;
  };
  T.clearFaceCache = function () {
    for (var k in faceCache) faceCache[k].dispose();
    faceCache = {}; exprSize = 0;
  };

  /* A cracked stone seal: a broken frame and cracks that run in from its corners, painted white so
     the gate can make it glow. It lies over whatever block is on that spot, the middle left free
     for the expression. */
  T.crackFrame = function () {
    if (glowCache.crack) return glowCache.crack;
    var W = FW, H = FH, A = canvas(W, H), ctx = A.ctx, rnd = U.mulberry32(77);
    ctx.lineJoin = 'miter'; ctx.lineCap = 'round';
    // the frame, in pieces with gaps where it has split
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 20;
    ctx.setLineDash([210, 16, 120, 12, 260, 18, 90, 14]);
    roundRect(ctx, 14, 14, W - 28, H - 28, 34); ctx.stroke(); ctx.setLineDash([]);
    function crack(x, y, dx, dy, len, w) {
      var px = x, py = y, n = 6;
      ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(px, py);
      for (var i = 0; i < n; i++) {
        var side = (i % 2 ? 1 : -1) * (9 + rnd() * 12);
        px += dx * len / n - dy * side * 0.7; py += dy * len / n + dx * side * 0.7;
        ctx.lineWidth = w * (1 - i / n * 0.7); ctx.lineTo(px, py); ctx.stroke(); ctx.beginPath(); ctx.moveTo(px, py);
        if (i === 2 && w > 6) { ctx.save(); crack(px, py, dy * 0.8 + dx * 0.5, -dx * 0.8 + dy * 0.5, len * 0.4, w * 0.5); ctx.restore(); ctx.beginPath(); ctx.moveTo(px, py); }
      }
    }
    crack(18, 60, 0.86, 0.32, 118, 10); crack(150, 16, -0.16, 0.98, 74, 9); crack(W - 18, H - 70, -0.88, -0.3, 116, 10);
    crack(W - 150, H - 16, 0.2, -0.95, 70, 9); crack(W - 20, 74, -0.8, 0.1, 84, 7); crack(20, H - 78, 0.82, 0.02, 86, 7);
    return (glowCache.crack = toTex(A.c, { wrap: false }));
  };
  /* The mark beside it: a round seal split in two. */
  T.crackBadge = function () {
    if (glowCache.badge) return glowCache.badge;
    var S = 160, A = canvas(S, S), ctx = A.ctx;
    ctx.beginPath(); ctx.arc(S / 2, S / 2, S / 2 - 8, 0, Math.PI * 2);
    ctx.fillStyle = '#5a1206'; ctx.fill(); ctx.lineWidth = 10; ctx.strokeStyle = '#ffb45c'; ctx.stroke();
    ctx.fillStyle = '#ffd9a0';
    ctx.beginPath();
    ctx.moveTo(93, 24); ctx.lineTo(50, 84); ctx.lineTo(77, 84); ctx.lineTo(62, 138);
    ctx.lineTo(113, 68); ctx.lineTo(84, 68); ctx.lineTo(106, 24); ctx.closePath(); ctx.fill();
    return (glowCache.badge = toTex(A.c, { wrap: false }));
  };

  /* A plaque with text (gem labels, seal counter, chamber signs). */
  T.label = function (text, o) {
    o = Object.assign({ w: 512, h: 128, bg: '#173b37', border: '#d9b45a', color: '#fdf3d7', size: 64, radius: 30 }, o);
    var A = canvas(o.w, o.h), ctx = A.ctx;
    roundRect(ctx, 6, 6, o.w - 12, o.h - 12, o.radius);
    ctx.fillStyle = o.bg; ctx.fill(); ctx.lineWidth = 6; ctx.strokeStyle = o.border; ctx.stroke();
    ctx.fillStyle = o.color; ctx.font = '600 ' + o.size + 'px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    var w = ctx.measureText(text).width, max = o.w - 48;
    if (w > max) ctx.font = '600 ' + (o.size * max / w) + 'px ' + FONT;
    ctx.fillText(text, o.w / 2, o.h / 2 + 3);
    var t = toTex(A.c, { wrap: false });
    t.userData = { canvas: A.c };
    return t;
  };

  /* The board behind the blocks: dark stone with a carved gold border, sized for a wide door. */
  T.doorPanel = function (o) {
    o = Object.assign({ w: 768, h: 512, base: '#4a2c16', dark: '#1d0f06', light: '#e7bf6a', seed: 31 }, o);
    var st = T.stone({ w: 512, h: 512, rows: 5, cols: 3, base: o.base, mortarW: 2.5, bevel: 4, seed: o.seed, cracks: 3, vary: 0.12 });
    var A = canvas(o.w, o.h), ctx = A.ctx;
    ctx.drawImage(st.canvas, 0, 0, o.w, o.h);
    var vg = ctx.createRadialGradient(o.w / 2, o.h / 2, o.h * 0.2, o.w / 2, o.h / 2, o.w * 0.62);
    vg.addColorStop(0, 'rgba(0,0,0,0.05)'); vg.addColorStop(1, 'rgba(0,0,0,0.5)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, o.w, o.h);
    var m = 15;
    ctx.lineJoin = 'miter';
    ctx.strokeStyle = o.dark; ctx.lineWidth = 16; ctx.strokeRect(m, m, o.w - 2 * m, o.h - 2 * m);
    ctx.strokeStyle = o.light; ctx.lineWidth = 7; ctx.strokeRect(m, m, o.w - 2 * m, o.h - 2 * m);
    // stepped corners
    ctx.fillStyle = o.light;
    [[0, 0, 1, 1], [o.w, 0, -1, 1], [0, o.h, 1, -1], [o.w, o.h, -1, -1]].forEach(function (c) {
      ctx.save(); ctx.translate(c[0], c[1]); ctx.scale(c[2], c[3]);
      ctx.beginPath(); ctx.moveTo(11, 11); ctx.lineTo(58, 11); ctx.lineTo(58, 22); ctx.lineTo(40, 22); ctx.lineTo(40, 40); ctx.lineTo(22, 40); ctx.lineTo(22, 58); ctx.lineTo(11, 58); ctx.closePath(); ctx.fill();
      ctx.restore();
    });
    return toTex(A.c, { wrap: false });
  };

  /* Carved round sun emblem (for walls, the red block, the sanctum seal crest). */
  T.sunEmblem = function (o) {
    o = Object.assign({ w: 256, h: 256, base: '#b3261e', dark: '#5a0f0a', light: '#ef7a5a', bgStone: null }, o);
    var A = canvas(o.w, o.h), ctx = A.ctx, w = o.w, h = o.h;
    if (o.bgStone) ctx.drawImage(o.bgStone, 0, 0, w, h); else { ctx.fillStyle = o.base; ctx.fillRect(0, 0, w, h); }
    var cx = w / 2, cy = h / 2, R = Math.min(w, h) * 0.2;
    function ring(color, dx, dy) {
      ctx.save(); ctx.translate(dx, dy); ctx.strokeStyle = color; ctx.lineWidth = 7;
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, R * 0.5, 0, Math.PI * 2); ctx.stroke();
      for (var i = 0; i < 12; i++) {
        var a = i / 12 * Math.PI * 2;
        ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * R * 1.25, cy + Math.sin(a) * R * 1.25); ctx.lineTo(cx + Math.cos(a) * R * 1.85, cy + Math.sin(a) * R * 1.85); ctx.stroke();
      }
      ctx.restore();
    }
    ring(o.light, 2.5, 2.5); ring(o.dark, -1.5, -1.5);
    return toTex(A.c, { wrap: false });
  };
})();
