/* Rune Match 3D: the nature kit. Detailed, organic scenery, still built entirely in code:
   - palms with curved ringed trunks and drooping feathery fronds,
   - jungle trees with buttress roots, branches and leafy crowns (leaf-cluster cards on a soft core),
   - bushes with flowers, ferns, banana plants, hanging vines and instanced grass blades,
   - smooth rocks and cliffs with a triplanar stone texture and moss on the tops,
   - a terrain with a carved river bed, a shader river and a shader waterfall with foam and mist,
   - painted far tree lines, hills and clouds.
   Foliage sways in a gentle wind (one shared time uniform). Builders add their pieces to a Batch,
   which merges them per material, so a whole chamber of plants costs only a few draw calls. */
(function () {
  'use strict';
  var RM = window.RM, U = RM.util, T = RM.tex;
  var N = RM.nature = { tex: {} };
  var V3 = THREE.Vector3;
  N.time = { value: 0 };
  // Phones get fewer grass blades and far trees (same small-screen test as main.js uses).
  N.lite = Math.min(window.innerWidth, window.innerHeight) < 600;

  /* ---------------- noise ---------------- */
  function hash3(x, y, z, s) {
    var h = (x * 374761393 + y * 668265263 + z * 1440662683 + s * 1013904223) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }
  function noise3(x, y, z, s) {
    var xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    var xf = x - xi, yf = y - yi, zf = z - zi;
    var u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
    var a = hash3(xi, yi, zi, s), b = hash3(xi + 1, yi, zi, s), c = hash3(xi, yi + 1, zi, s), d = hash3(xi + 1, yi + 1, zi, s);
    var e = hash3(xi, yi, zi + 1, s), f = hash3(xi + 1, yi, zi + 1, s), g = hash3(xi, yi + 1, zi + 1, s), h = hash3(xi + 1, yi + 1, zi + 1, s);
    var x1 = a + (b - a) * u, x2 = c + (d - c) * u, x3 = e + (f - e) * u, x4 = g + (h - g) * u;
    var y1 = x1 + (x2 - x1) * v, y2 = x3 + (x4 - x3) * v;
    return y1 + (y2 - y1) * w;
  }
  function fbm3(x, y, z, oct, s) {
    var sum = 0, amp = 0.5, norm = 0, f = 1;
    for (var i = 0; i < oct; i++) { sum += amp * noise3(x * f, y * f, z * f, s + i * 17); norm += amp; amp *= 0.5; f *= 2.03; }
    return sum / norm;
  }
  /* periodic 2D noise with its own period per axis, for textures that tile */
  function pnoise2(x, y, px, py, s) {
    var xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    var x0 = ((xi % px) + px) % px, x1 = (x0 + 1) % px, y0 = ((yi % py) + py) % py, y1 = (y0 + 1) % py;
    var a = hash3(x0, y0, 0, s), b = hash3(x1, y0, 0, s), c = hash3(x0, y1, 0, s), d = hash3(x1, y1, 0, s);
    var u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  N.pfbm2 = pfbm2;
  function pfbm2(x, y, px, py, oct, s) {
    var sum = 0, amp = 0.5, norm = 0, f = 1;
    for (var i = 0; i < oct; i++) { sum += amp * pnoise2(x * f, y * f, px * f, py * f, s + i * 31); norm += amp; amp *= 0.5; f *= 2; }
    return sum / norm;
  }
  N.noise3 = noise3; N.fbm3 = fbm3;

  /* '#rrggbb' -> [r, g, b] 0..255 as painted (sRGB, no colour management) */
  function rgb(hexStr) { var n = parseInt(hexStr.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function hsl(h, s, l, a) { return a === undefined ? 'hsl(' + h + ',' + s + '%,' + l + '%)' : 'hsla(' + h + ',' + s + '%,' + l + '%,' + a + ')'; }
  function lin(hexStr) { return new THREE.Color(hexStr); }   // linear working colour

  /* ---------------- geometry helpers ---------------- */
  function geo(pos, nor, uv, col, wind, idx) {
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    if (nor) g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    if (col) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    if (wind) g.setAttribute('wind', new THREE.Float32BufferAttribute(wind, 1));
    if (idx) g.setIndex(idx);
    if (!nor) g.computeVertexNormals();
    return g;
  }
  N.geo = geo;

  var ATTR = { position: 3, normal: 3, uv: 2, color: 3, wind: 1 };
  function toIndexed(g) {
    if (g.index) return g;
    var n = g.attributes.position.count, idx = [];
    for (var i = 0; i < n; i++) idx.push(i);
    g.setIndex(idx);
    return g;
  }
  function merge(list) {
    var total = 0, itotal = 0, keys = Object.keys(ATTR);
    list.forEach(function (g) { toIndexed(g); if (!g.attributes.normal) g.computeVertexNormals(); total += g.attributes.position.count; itotal += g.index.count; });
    var arrays = {};
    keys.forEach(function (k) { if (list.some(function (g) { return g.attributes[k]; })) arrays[k] = new Float32Array(total * ATTR[k]); });
    var index = total > 65535 ? new Uint32Array(itotal) : new Uint16Array(itotal);
    var vo = 0, io = 0;
    list.forEach(function (g) {
      var n = g.attributes.position.count;
      Object.keys(arrays).forEach(function (k) {
        var a = g.attributes[k], size = ATTR[k], dst = arrays[k];
        if (a) { for (var i = 0; i < n; i++) for (var c = 0; c < size; c++) dst[(vo + i) * size + c] = a.getComponent ? a.getComponent(i, c) : a.array[i * a.itemSize + c]; }
        else if (k === 'color') { for (var j = 0; j < n * 3; j++) dst[vo * 3 + j] = 1; }
      });
      var src = g.index.array;
      for (var q = 0; q < src.length; q++) index[io + q] = src[q] + vo;
      vo += n; io += src.length;
    });
    var out = new THREE.BufferGeometry();
    Object.keys(arrays).forEach(function (k) { out.setAttribute(k, new THREE.BufferAttribute(arrays[k], ATTR[k])); });
    out.setIndex(new THREE.BufferAttribute(index, 1));
    out.computeBoundingSphere(); out.computeBoundingBox();
    return out;
  }
  N.merge = merge;

  /* Collects geometry per material and turns each group into one merged mesh. */
  function Batch(opt) { this.parts = {}; this.noCast = !!(opt && opt.noCast); }
  var CHUNK = 28;                      // each stretch of a long lane is a mesh of its own, so what is out of sight is skipped
  Batch.prototype.add = function (mat, g, o) {
    g.computeBoundingBox();
    var cast = !!(o && o.cast) && !this.noCast, key = mat.uuid + '|' + Math.floor((g.boundingBox.min.x + g.boundingBox.max.x) / 2 / CHUNK) + (cast ? '|c' : '');
    var p = this.parts[key] || (this.parts[key] = { mat: mat, geos: [], cast: cast, receive: !(o && o.receive === false), order: o && o.order });
    p.geos.push(g);
    return g;
  };
  Batch.prototype.flush = function (group) {
    var out = [];
    for (var k in this.parts) {
      var p = this.parts[k];
      if (!p.geos.length) continue;
      var m = new THREE.Mesh(merge(p.geos), p.mat);
      m.castShadow = p.cast; m.receiveShadow = p.receive;
      if (p.order !== undefined) m.renderOrder = p.order;
      group.add(m); out.push(m);
      p.geos.forEach(function (g) { g.dispose(); });
    }
    this.parts = {};
    return out;
  };
  N.Batch = Batch;

  function setColor(g, fn) {
    var p = g.attributes.position, c = g.attributes.color, n = p.count, arr = new Float32Array(n * 3), v = new V3();
    for (var i = 0; i < n; i++) {
      v.fromBufferAttribute(p, i);
      var base = c ? [c.getX(i), c.getY(i), c.getZ(i)] : [1, 1, 1], r = fn(v, i, base);
      arr[i * 3] = r[0]; arr[i * 3 + 1] = r[1]; arr[i * 3 + 2] = r[2];
    }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    return g;
  }
  function setWind(g, fn) {
    var p = g.attributes.position, n = p.count, arr = new Float32Array(n), v = new V3();
    for (var i = 0; i < n; i++) { v.fromBufferAttribute(p, i); arr[i] = typeof fn === 'function' ? fn(v, i) : fn; }
    g.setAttribute('wind', new THREE.BufferAttribute(arr, 1));
    return g;
  }
  N.setColor = setColor; N.setWind = setWind;

  function randDir(rnd) { var y = rnd() * 2 - 1, a = rnd() * Math.PI * 2, r = Math.sqrt(1 - y * y); return new V3(r * Math.cos(a), y, r * Math.sin(a)); }
  function bez(a, b, c, n) {
    var out = [];
    for (var i = 0; i <= n; i++) { var t = i / n, u = 1 - t; out.push(new V3(u * u * a.x + 2 * u * t * b.x + t * t * c.x, u * u * a.y + 2 * u * t * b.y + t * t * c.y, u * u * a.z + 2 * u * t * b.z + t * t * c.z)); }
    return out;
  }
  N.bez = bez;

  /* A tube along points with a radius per point (parallel-transport frames; no end caps). */
  function tube(pts, radii, radial, o) {
    o = o || {};
    var n = pts.length, pos = [], nor = [], uv = [], col = [], wind = [], idx = [];
    var Ts = [], Ns = [], Bs = [], i;
    for (i = 0; i < n; i++) Ts.push(new V3().subVectors(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)]).normalize());
    var ref = Math.abs(Ts[0].y) < 0.9 ? new V3(0, 1, 0) : new V3(1, 0, 0);
    var N0 = new V3().crossVectors(Ts[0], ref).normalize();
    Ns.push(N0); Bs.push(new V3().crossVectors(Ts[0], N0));
    for (i = 1; i < n; i++) {
      var pn = Ns[i - 1], ni = pn.clone().sub(Ts[i].clone().multiplyScalar(pn.dot(Ts[i])));
      if (ni.lengthSq() < 1e-8) ni.copy(pn);
      ni.normalize(); Ns.push(ni); Bs.push(new V3().crossVectors(Ts[i], ni));
    }
    var len = 0;
    for (i = 0; i < n; i++) {
      if (i) len += pts[i].distanceTo(pts[i - 1]);
      var t = i / (n - 1), sh = o.shade ? o.shade(t) : 1, wv = o.wind ? o.wind(t) : 0;
      for (var j = 0; j <= radial; j++) {
        var a = j / radial * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
        var dx = Ns[i].x * c + Bs[i].x * s, dy = Ns[i].y * c + Bs[i].y * s, dz = Ns[i].z * c + Bs[i].z * s;
        var r = radii[i] * (o.noise ? 1 + o.noise * (hash3(i, j % radial, 0, o.seed || 1) - 0.5) : 1);
        pos.push(pts[i].x + dx * r, pts[i].y + dy * r, pts[i].z + dz * r);
        nor.push(dx, dy, dz);
        uv.push(j / radial * (o.uRepeat || 1), len / (o.vScale || 1));
        col.push(sh, sh, sh); wind.push(wv);
      }
    }
    for (i = 0; i < n - 1; i++) for (var k = 0; k < radial; k++) {
      var a0 = i * (radial + 1) + k, b0 = a0 + radial + 1;
      idx.push(a0, a0 + 1, b0, b0, a0 + 1, b0 + 1);
    }
    return geo(pos, nor, uv, col, wind, idx);
  }
  N.tube = tube;

  /* A leaf strip along points: three vertices across (edge, midrib, edge), folded into a V or a
     roof shape, with u across and v along. side: the leaf's lateral direction. */
  function ribbon(pts, widths, side, o) {
    o = o || {};
    var n = pts.length, pos = [], nor = [], uv = [], col = [], wind = [], idx = [], fold = o.fold || 0;
    for (var i = 0; i < n; i++) {
      var T0 = new V3().subVectors(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)]).normalize();
      var S = (typeof side === 'function' ? side(i / (n - 1)) : side).clone();
      S.sub(T0.clone().multiplyScalar(S.dot(T0))).normalize();
      var Nl = new V3().crossVectors(S, T0).normalize();
      if (Nl.y < 0) Nl.negate();
      var t = i / (n - 1);
      if (o.twist) { var tw = o.twist * t; S.applyAxisAngle(T0, tw); Nl.applyAxisAngle(T0, tw); }
      var w = widths[i], sh = o.shade ? o.shade(t) : 1, wv = o.wind ? o.wind(t) : t * t;
      for (var c = 0; c < 3; c++) {
        var sx = c - 1;
        var p = pts[i].clone().addScaledVector(S, sx * w).addScaledVector(Nl, Math.abs(sx) * w * fold);
        pos.push(p.x, p.y, p.z);
        var nn = Nl.clone().addScaledVector(S, -sx * fold * 0.7).normalize();
        if (o.up) nn.lerp(new V3(0, 1, 0), o.up).normalize();
        nor.push(nn.x, nn.y, nn.z);
        uv.push(c / 2, o.vMap ? o.vMap(t) : t);
        var es = sh * (sx ? 0.92 : 1.04);
        col.push(es, es, es); wind.push(wv);
      }
    }
    for (var q = 0; q < n - 1; q++) for (var k = 0; k < 2; k++) {
      var a0 = q * 3 + k, b0 = a0 + 3;
      idx.push(a0, b0, a0 + 1, a0 + 1, b0, b0 + 1);
    }
    return geo(pos, nor, uv, col, wind, idx);
  }
  N.ribbon = ribbon;

  /* ---------------- materials ---------------- */
  var WIND_PROJECT = [
    'vec4 wPos = vec4( transformed, 1.0 );',
    '#ifdef USE_INSTANCING',
    '\twPos = instanceMatrix * wPos;',
    '#endif',
    'wPos = modelMatrix * wPos;',
    '{',
    '\tfloat ph = dot( wPos.xz, vec2( 0.23, 0.17 ) );',
    '\tfloat gust = 0.6 + 0.4 * sin( uTime * 0.55 + wPos.x * 0.05 );',
    '\tfloat s1 = sin( uTime * 1.9 + ph ) * 0.62 + sin( uTime * 3.3 + ph * 1.9 ) * 0.28 + sin( uTime * 6.7 + ph * 3.7 ) * 0.1;',
    '\tfloat k = uWindAmp * wind * gust;',
    '\twPos.x += s1 * k;',
    '\twPos.z += sin( uTime * 1.4 + ph * 1.3 + 1.7 ) * k * 0.45;',
    '\twPos.y -= abs( s1 ) * k * 0.22;',
    '}',
    'vec4 mvPosition = viewMatrix * wPos;',
    'gl_Position = projectionMatrix * mvPosition;'
  ].join('\n');
  // Leaves are lit from their "up" side on both faces, like thin translucent foliage.
  var NO_FLIP = THREE.ShaderChunk.normal_fragment_begin.replace('normal = normal * faceDirection;', '');

  N.patch = function (mat, o) {
    o = o || {};
    var key = 'nat' + (o.wind !== undefined ? '|w' : '') + (o.noFlip ? '|n' : '');
    if (o.wind !== undefined) mat.userData.windAmp = { value: o.wind };
    mat.onBeforeCompile = function (sh) {
      if (o.wind !== undefined) {
        sh.uniforms.uTime = N.time; sh.uniforms.uWindAmp = mat.userData.windAmp;
        sh.vertexShader = sh.vertexShader
          .replace('#include <common>', '#include <common>\nattribute float wind;\nuniform float uTime;\nuniform float uWindAmp;')
          .replace('#include <project_vertex>', WIND_PROJECT);
      }
      if (o.noFlip) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', NO_FLIP);
    };
    mat.customProgramCacheKey = function () { return key; };
    return mat;
  };

  N.foliage = function (map, o) {
    o = o || {};
    var m = new THREE.MeshStandardMaterial({ map: map, color: o.color || '#ffffff', alphaTest: o.alphaTest || 0.45, side: THREE.DoubleSide,
      roughness: o.roughness === undefined ? 0.72 : o.roughness, metalness: 0, vertexColors: o.vertexColors !== false });
    if (o.emissive) { m.emissive = new THREE.Color(o.emissive); m.emissiveIntensity = o.emissiveIntensity || 1; }
    return N.patch(m, { wind: o.wind === undefined ? 0.08 : o.wind, noFlip: true });
  };
  N.solid = function (o, wind) {
    var m = new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.9, metalness: 0, vertexColors: true }, o));
    return wind === undefined ? m : N.patch(m, { wind: wind, noFlip: m.side === THREE.DoubleSide });
  };

  var GLSL_N3 = [
    'float nHash3( vec3 p ) { p = fract( p * 0.3183099 + 0.1 ); p *= 17.0; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }',
    'float nNoise3( vec3 x ) { vec3 i = floor( x ); vec3 f = fract( x ); f = f * f * ( 3.0 - 2.0 * f );',
    '\treturn mix( mix( mix( nHash3( i ), nHash3( i + vec3( 1.0, 0.0, 0.0 ) ), f.x ), mix( nHash3( i + vec3( 0.0, 1.0, 0.0 ) ), nHash3( i + vec3( 1.0, 1.0, 0.0 ) ), f.x ), f.y ),',
    '\t\tmix( mix( nHash3( i + vec3( 0.0, 0.0, 1.0 ) ), nHash3( i + vec3( 1.0, 0.0, 1.0 ) ), f.x ), mix( nHash3( i + vec3( 0.0, 1.0, 1.0 ) ), nHash3( i + vec3( 1.0, 1.0, 1.0 ) ), f.x ), f.y ), f.z ); }'
  ].join('\n');
  var TRI_MAP = [
    'vec3 triN = normalize( vTriN );',
    'vec3 triW = pow( abs( triN ), vec3( 4.0 ) ); triW /= ( triW.x + triW.y + triW.z );',
    'vec3 triP = vTriPos * uTri;',
    '#ifdef USE_MAP',
    '\tvec4 triC = texture2D( map, triP.zy ) * triW.x + texture2D( map, triP.xz ) * triW.y + texture2D( map, triP.xy ) * triW.z;',
    '\tdiffuseColor *= triC;',
    '#endif',
    'float mN = nNoise3( vTriPos * 0.8 ) * 0.65 + nNoise3( vTriPos * 3.3 ) * 0.35;',
    'float sB = smoothstep( 0.35, 0.95, sin( vTriPos.y * 2.6 + mN * 3.0 ) * 0.5 + 0.5 ) * ( 0.6 + 0.4 * nNoise3( vTriPos * vec3( 0.4, 2.5, 0.4 ) ) );',
    'diffuseColor.rgb *= 1.0 - uStrata * sB;',
    'float mK = smoothstep( uMossLevel - 0.2, uMossLevel + 0.15, triN.y + ( mN - 0.5 ) * 0.8 ) * uMossAmt;',
    'diffuseColor.rgb = mix( diffuseColor.rgb, uMoss * ( 0.65 + 0.7 * mN ), mK );',
    'diffuseColor.rgb *= 1.0 - 0.4 * smoothstep( uWet + 0.45, uWet, vTriPos.y );'
  ].join('\n');

  /* Stone for rocks and cliffs: texture projected along the three axes (no stretching on any
     shape), moss on surfaces that face up, optional darker horizontal bands (rock strata),
     darker wet rock near a water line. Also used, without moss, for the leafy cores of crowns. */
  N.rockMaterial = function (o) {
    o = Object.assign({ map: null, color: '#ffffff', moss: '#5a7a2e', mossAmt: 0.85, mossLevel: 0.5, scale: 0.32, roughness: 0.92, wetLine: -99, strata: 0 }, o);
    var m = new THREE.MeshStandardMaterial({ map: o.map, color: o.color, roughness: o.roughness, metalness: 0, vertexColors: true });
    if (o.emissive) { m.emissive = new THREE.Color(o.emissive); m.emissiveIntensity = o.emissiveIntensity || 1; }
    var uni = { uTri: { value: o.scale }, uMoss: { value: new THREE.Color(o.moss) }, uMossAmt: { value: o.mossAmt }, uMossLevel: { value: o.mossLevel }, uWet: { value: o.wetLine }, uStrata: { value: o.strata } };
    m.userData.rock = uni;
    m.onBeforeCompile = function (sh) {
      Object.assign(sh.uniforms, uni);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vTriPos;\nvarying vec3 vTriN;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTriPos = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;\nvTriN = normalize( mat3( modelMatrix ) * objectNormal );');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vTriPos;\nvarying vec3 vTriN;\nuniform float uTri;\nuniform vec3 uMoss;\nuniform float uMossAmt;\nuniform float uMossLevel;\nuniform float uWet;\nuniform float uStrata;\n' + GLSL_N3)
        .replace('#include <map_fragment>', TRI_MAP);
    };
    m.customProgramCacheKey = function () { return 'rockTri'; };
    return m;
  };

  /* ---------------- painted textures ---------------- */
  var cache = {};
  function cached(key, fn) { return cache[key] || (cache[key] = fn()); }

  /* Feathery palm frond: rachis up the middle (base at v=0, tip at v=1), arched leaflets. */
  N.tex.palmFrond = function (o) {
    o = Object.assign({ w: 128, h: 512, hue: 96, sat: 52, light: 27, seed: 3, n: 56 }, o);
    return cached('frond' + JSON.stringify(o), function () {
      var A = T.canvas(o.w, o.h), ctx = A.ctx, w = o.w, h = o.h, rnd = U.mulberry32(o.seed), cx = w / 2;
      for (var i = 0; i < o.n; i++) {
        var t = 0.07 + (i / (o.n - 1)) * 0.91, y = h * (1 - t);
        var reach = (w / 2 - 2) * Math.pow(Math.sin(Math.PI * Math.min(1, 0.16 + t * 0.9)), 0.5);
        for (var sd = -1; sd <= 1; sd += 2) {
          var len = reach * (0.84 + rnd() * 0.16), ang = 0.36 + rnd() * 0.16;
          var x0 = cx + sd * 1.5, y0 = y + (rnd() - 0.5) * 2;
          var x1 = cx + sd * len * Math.cos(ang), y1 = y0 - len * Math.sin(ang) + len * 0.2;
          var mx = cx + sd * len * 0.52, my = y0 - len * 0.4;
          var wid = 3.3 + 3.3 * Math.sin(Math.PI * t);
          var l = o.light + rnd() * 12 + t * 9;
          var g = ctx.createLinearGradient(x0, y0, x1, y1);
          g.addColorStop(0, hsl(o.hue - 6, o.sat, l - 7));
          g.addColorStop(0.55, hsl(o.hue, o.sat + 4, l + 3));
          g.addColorStop(1, hsl(o.hue + 8, o.sat + 8, l + 12));
          ctx.fillStyle = g;
          var nx = -(my - y0), ny = mx - x0, nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
          ctx.beginPath(); ctx.moveTo(x0, y0 - wid * 0.7);
          ctx.quadraticCurveTo(mx + nx * wid * sd, my + ny * wid * sd, x1, y1);
          ctx.quadraticCurveTo(mx - nx * wid * sd, my - ny * wid * sd, x0, y0 + wid * 0.7);
          ctx.closePath(); ctx.fill();
          ctx.strokeStyle = hsl(o.hue + 10, 45, l + 22, 0.35); ctx.lineWidth = 0.9;
          ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(mx, my, x1, y1); ctx.stroke();
        }
      }
      var rg = ctx.createLinearGradient(0, h, 0, 0);
      rg.addColorStop(0, hsl(o.hue - 40, 35, 34)); rg.addColorStop(1, hsl(o.hue - 20, 40, 48));
      ctx.strokeStyle = rg; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(cx, h); ctx.lineTo(cx, h * 0.02); ctx.stroke();
      return T.toTex(A.c, { wrap: false });
    });
  };

  /* A round cluster of overlapping leaves for tree crowns and bushes. */
  N.tex.leafCluster = function (o) {
    o = Object.assign({ s: 256, hue: 100, sat: 46, light: 28, n: 64, seed: 5, len: [0.13, 0.11], wid: 0.42, spread: 0.25 }, o);
    return cached('cluster' + JSON.stringify(o), function () {
      var S = o.s, A = T.canvas(S, S), ctx = A.ctx, rnd = U.mulberry32(o.seed), leaves = [];
      for (var i = 0; i < o.n; i++) {
        var a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * S * o.spread;
        var cx = S / 2 + Math.cos(a) * r, cy = S / 2 + Math.sin(a) * r;
        var dir = Math.atan2(cy - S / 2, cx - S / 2) + (rnd() - 0.5) * 1.1;
        var len = S * (o.len[0] + rnd() * o.len[1]);
        leaves.push({ x: cx, y: cy, d: dir, len: len, wid: len * (o.wid + rnd() * 0.12), z: rnd(), j: rnd() });
      }
      leaves.sort(function (p, q) { return p.z - q.z; });
      leaves.forEach(function (L) {
        ctx.save(); ctx.translate(L.x, L.y); ctx.rotate(L.d);
        var l = o.light - 8 + L.z * 20 + L.j * 6, hu = o.hue + (L.j - 0.5) * 14;
        var g = ctx.createLinearGradient(0, -L.wid, 0, L.wid);
        g.addColorStop(0, hsl(hu + 4, o.sat, l + 8)); g.addColorStop(0.5, hsl(hu, o.sat, l + 3)); g.addColorStop(1, hsl(hu - 4, o.sat, l - 5));
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.moveTo(0, 0);
        ctx.bezierCurveTo(L.len * 0.25, -L.wid, L.len * 0.72, -L.wid * 0.9, L.len, 0);
        ctx.bezierCurveTo(L.len * 0.72, L.wid * 0.9, L.len * 0.25, L.wid, 0, 0);
        ctx.fill();
        ctx.strokeStyle = hsl(hu + 12, 38, l + 24, 0.45); ctx.lineWidth = 1.1;
        ctx.beginPath(); ctx.moveTo(L.len * 0.05, 0); ctx.lineTo(L.len * 0.9, 0); ctx.stroke();
        ctx.restore();
      });
      return T.toTex(A.c, { wrap: false });
    });
  };

  /* Opaque, seamless mass of overlapping leaves: the inside of a crown or bush seen between
     its leaf cards (projected by N.rockMaterial, so it needs no UVs). */
  N.tex.leafMass = function (o) {
    o = Object.assign({ s: 256, hue: 100, sat: 44, light: 24, n: 300, seed: 12 }, o);
    return cached('leafmass' + JSON.stringify(o), function () {
      var S = o.s, A = T.canvas(S, S), ctx = A.ctx, rnd = U.mulberry32(o.seed);
      ctx.fillStyle = hsl(o.hue, o.sat, o.light - 13); ctx.fillRect(0, 0, S, S);
      for (var i = 0; i < o.n; i++) {
        var x = rnd() * S, y = rnd() * S, d = rnd() * Math.PI * 2, len = S * (0.07 + rnd() * 0.07), wid = len * (0.38 + rnd() * 0.16);
        var l = o.light - 8 + rnd() * 22, hu = o.hue + (rnd() - 0.5) * 16;
        for (var ox = -1; ox <= 1; ox++) for (var oy = -1; oy <= 1; oy++) {
          var xx = x + ox * S, yy = y + oy * S;
          if (xx < -len || xx > S + len || yy < -len || yy > S + len) continue;
          ctx.save(); ctx.translate(xx, yy); ctx.rotate(d);
          var g = ctx.createLinearGradient(0, -wid, 0, wid);
          g.addColorStop(0, hsl(hu + 4, o.sat, l + 8)); g.addColorStop(1, hsl(hu - 4, o.sat, l - 7));
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.moveTo(0, 0);
          ctx.bezierCurveTo(len * 0.25, -wid, len * 0.72, -wid * 0.9, len, 0);
          ctx.bezierCurveTo(len * 0.72, wid * 0.9, len * 0.25, wid, 0, 0);
          ctx.fill();
          ctx.restore();
        }
      }
      return T.toTex(A.c);
    });
  };

  /* Fern frond: rachis with lobed pinnae, base at v=0. */
  N.tex.fern = function (o) {
    o = Object.assign({ w: 128, h: 512, hue: 102, sat: 50, light: 28, seed: 7, n: 30 }, o);
    return cached('fern' + JSON.stringify(o), function () {
      var A = T.canvas(o.w, o.h), ctx = A.ctx, w = o.w, h = o.h, rnd = U.mulberry32(o.seed), cx = w / 2;
      for (var i = 0; i < o.n; i++) {
        var t = 0.08 + i / (o.n - 1) * 0.9, y = h * (1 - t);
        var reach = (w / 2 - 4) * Math.pow(Math.sin(Math.PI * Math.min(1, 0.1 + t * 0.92)), 0.7);
        for (var sd = -1; sd <= 1; sd += 2) {
          var len = reach * (0.88 + rnd() * 0.12), ang = 0.2 + rnd() * 0.1, lobes = Math.max(3, Math.round(len / 4.5));
          var l = o.light + t * 12 + rnd() * 8;
          ctx.fillStyle = hsl(o.hue + (rnd() - 0.5) * 8, o.sat, l);
          for (var k = 0; k < lobes; k++) {
            var f = (k + 0.5) / lobes;
            var px = cx + sd * len * f * Math.cos(ang), py = y - len * f * Math.sin(ang) + f * f * len * 0.14;
            var r = (1 - f * 0.7) * Math.min(5.2, len * 0.11 + 1.6);
            ctx.beginPath(); ctx.ellipse(px, py, r * 1.15, r * 0.85, -sd * ang, 0, Math.PI * 2); ctx.fill();
          }
        }
      }
      ctx.strokeStyle = hsl(o.hue - 25, 40, 30); ctx.lineWidth = 2.4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(cx, h); ctx.lineTo(cx, h * 0.03); ctx.stroke();
      return T.toTex(A.c, { wrap: false });
    });
  };

  /* Broad banana leaf (base at v=0) with parallel veins and a few tears. */
  N.tex.broadLeaf = function (o) {
    o = Object.assign({ w: 256, h: 512, hue: 98, sat: 50, light: 27, seed: 9, tears: 6 }, o);
    return cached('broad' + JSON.stringify(o), function () {
      var A = T.canvas(o.w, o.h), ctx = A.ctx, w = o.w, h = o.h, rnd = U.mulberry32(o.seed), cx = w / 2;
      function hw(t) { return (w / 2 - 3) * Math.pow(Math.sin(Math.PI * Math.min(1, Math.pow(t, 0.82))), 0.6); }
      ctx.beginPath(); ctx.moveTo(cx, h);
      for (var i = 0; i <= 48; i++) { var t = i / 48; ctx.lineTo(cx - hw(t), h * (1 - t)); }
      for (var j = 48; j >= 0; j--) { var t2 = j / 48; ctx.lineTo(cx + hw(t2), h * (1 - t2)); }
      ctx.closePath();
      var g = ctx.createLinearGradient(0, 0, w, 0);
      g.addColorStop(0, hsl(o.hue - 4, o.sat, o.light - 6)); g.addColorStop(0.42, hsl(o.hue + 2, o.sat + 4, o.light + 8));
      g.addColorStop(0.5, hsl(o.hue + 6, o.sat, o.light + 14)); g.addColorStop(0.58, hsl(o.hue + 2, o.sat + 4, o.light + 8));
      g.addColorStop(1, hsl(o.hue - 4, o.sat, o.light - 6));
      ctx.fillStyle = g; ctx.fill();
      ctx.save(); ctx.clip();
      var g2 = ctx.createLinearGradient(0, h, 0, 0);
      g2.addColorStop(0, 'rgba(0,0,0,0.18)'); g2.addColorStop(0.5, 'rgba(0,0,0,0)'); g2.addColorStop(1, 'rgba(255,255,200,0.10)');
      ctx.fillStyle = g2; ctx.fillRect(0, 0, w, h);
      ctx.lineWidth = 1;
      for (var v = 0; v < 64; v++) {
        var tv = 0.04 + v / 64 * 0.94, y = h * (1 - tv), al = 0.10 + rnd() * 0.08;
        ctx.strokeStyle = 'rgba(230,245,180,' + al + ')';
        ctx.beginPath(); ctx.moveTo(cx, y); ctx.quadraticCurveTo(cx - w * 0.22, y - 6, cx - w * 0.5, y - 34); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(cx, y); ctx.quadraticCurveTo(cx + w * 0.22, y - 6, cx + w * 0.5, y - 34); ctx.stroke();
      }
      ctx.restore();
      var mg = ctx.createLinearGradient(0, h, 0, 0);
      mg.addColorStop(0, hsl(o.hue - 18, 40, o.light + 18)); mg.addColorStop(1, hsl(o.hue - 4, 40, o.light + 22));
      ctx.strokeStyle = mg; ctx.lineWidth = 5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(cx, h); ctx.lineTo(cx, h * 0.04); ctx.stroke();
      ctx.globalCompositeOperation = 'destination-out';
      for (var k = 0; k < o.tears; k++) {
        var tt = 0.22 + rnd() * 0.68, sd = rnd() < 0.5 ? -1 : 1, ey = h * (1 - tt), ex = cx + sd * hw(tt), depth = 0.35 + rnd() * 0.45;
        ctx.beginPath(); ctx.moveTo(ex + sd * 2, ey - 5); ctx.lineTo(ex + sd * 2, ey + 1);
        ctx.lineTo(cx + sd * (hw(tt) * (1 - depth)), ey - 14 * depth); ctx.closePath(); ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
      return T.toTex(A.c, { wrap: false });
    });
  };

  /* Small heart-shaped leaf for vines (base at the bottom). */
  N.tex.smallLeaf = function (o) {
    o = Object.assign({ w: 64, h: 128, hue: 100, sat: 48, light: 30 }, o);
    return cached('small' + JSON.stringify(o), function () {
      var A = T.canvas(o.w, o.h), ctx = A.ctx, w = o.w, h = o.h;
      var g = ctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, hsl(o.hue + 6, o.sat, o.light + 14)); g.addColorStop(1, hsl(o.hue - 4, o.sat, o.light - 4));
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(w / 2, h * 0.97);
      ctx.bezierCurveTo(w * 0.02, h * 0.82, w * 0.0, h * 0.28, w / 2, h * 0.04);
      ctx.bezierCurveTo(w * 1.0, h * 0.28, w * 0.98, h * 0.82, w / 2, h * 0.97);
      ctx.fill();
      ctx.strokeStyle = hsl(o.hue + 10, 40, o.light + 26, 0.55); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(w / 2, h * 0.95); ctx.lineTo(w / 2, h * 0.1); ctx.stroke();
      return T.toTex(A.c, { wrap: false });
    });
  };

  function pixels(w, h, fn) {
    var A = T.canvas(w, h), img = A.ctx.createImageData(w, h), d = img.data;
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      var c = fn(x / w, y / h, x, y), i = (y * w + x) * 4;
      d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = c[3] === undefined ? 255 : c[3];
    }
    A.ctx.putImageData(img, 0, 0);
    return A;
  }
  function mix3(a, b, k) { return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; }

  /* Fibrous bark that wraps around a trunk without a seam. */
  N.tex.bark = function (o) {
    o = Object.assign({ w: 128, h: 256, a: '#2e2116', b: '#8d7558', seed: 20 }, o);
    return cached('bark' + JSON.stringify(o), function () {
      var ca = rgb(o.a), cb = rgb(o.b);
      var A = pixels(o.w, o.h, function (u, v) {
        var big = pfbm2(u * 4, v * 2, 4, 2, 3, o.seed), fib = pfbm2(u * 20, v * 3, 20, 3, 3, o.seed + 7);
        var ridge = 1 - Math.abs(fib * 2 - 1);
        return mix3(ca, cb, U.clamp(0.16 + 0.72 * Math.pow(ridge, 2.2) + (big - 0.5) * 0.5, 0, 1));
      });
      return T.toTex(A.c);
    });
  };

  /* Palm trunk: leaf-scar rings with a criss-cross pattern between them. */
  N.tex.palmBark = function (o) {
    o = Object.assign({ w: 128, h: 256, a: '#4b3f30', b: '#a8977a', rings: 6, seed: 21 }, o);
    return cached('palmbark' + JSON.stringify(o), function () {
      var ca = rgb(o.a), cb = rgb(o.b);
      var A = pixels(o.w, o.h, function (u, v) {
        var r = (v * o.rings + 0.05 * Math.sin(u * Math.PI * 2)) % 1;
        var scar = U.smoothstep(0.0, 0.07, r) * U.smoothstep(0.26, 0.1, r);
        var lip = U.smoothstep(0.3, 0.2, r) * U.smoothstep(0.12, 0.2, r);
        var hatch = Math.abs(((u * 10 + v * o.rings * 2) % 1) - 0.5) + Math.abs(((u * 10 - v * o.rings * 2 + 10) % 1) - 0.5);
        var n = pfbm2(u * 8, v * 16, 8, 16, 3, o.seed);
        var k = U.clamp(0.42 + 0.35 * n + 0.18 * (hatch - 0.5) - 0.45 * scar + 0.22 * lip, 0, 1);
        return mix3(ca, cb, k);
      });
      return T.toTex(A.c);
    });
  };

  /* Neutral tiling stone for rocks (tinted by the material and vertex colours). */
  N.tex.rock = function (o) {
    o = Object.assign({ s: 256, a: '#5e5a4e', b: '#cfc8b0', seed: 14, cracks: 0.7, veins: null }, o);
    return cached('rock' + JSON.stringify(o), function () {
      var ca = rgb(o.a), cb = rgb(o.b), cv = o.veins ? rgb(o.veins) : null;
      var A = pixels(o.s, o.s, function (u, v) {
        var n = pfbm2(u * 4, v * 4, 4, 4, 4, o.seed);                 // broad tone (kept soft)
        var m = pfbm2(u * 16, v * 16, 16, 16, 3, o.seed + 5);         // grain
        var fine = pnoise2(u * 64, v * 64, 64, 64, o.seed + 9);
        var rr = 1 - Math.abs(pfbm2(u * 6, v * 6, 6, 6, 3, o.seed + 3) * 2 - 1);
        var rr2 = 1 - Math.abs(pfbm2(u * 13, v * 13, 13, 13, 2, o.seed + 11) * 2 - 1);
        var crack = Math.max(U.smoothstep(0.92, 0.985, rr), U.smoothstep(0.945, 0.99, rr2) * 0.7) * o.cracks;
        var lip = U.smoothstep(0.8, 0.9, rr) * (1 - U.smoothstep(0.92, 0.97, rr)) * 0.1;   // lit edge beside a crack
        var k = U.clamp(0.52 + (n - 0.5) * 0.75 + (m - 0.5) * 0.6 + (fine - 0.5) * 0.28 + lip, 0, 1) * (1 - crack * 0.72);
        var c = mix3(ca, cb, k);
        if (cv) c = mix3(c, cv, U.smoothstep(0.955, 0.995, rr) * 0.9);
        return c;
      });
      return T.toTex(A.c);
    });
  };

  /* Ground detail, near white so the terrain's vertex colours give the hue: soft mottling,
     fallen leaves, pebbles and short grass strokes, all wrapping seamlessly. */
  N.tex.ground = function (o) {
    o = Object.assign({ s: 512, seed: 41 }, o);
    return cached('ground' + JSON.stringify(o), function () {
      var S = o.s;
      var A = pixels(S, S, function (u, v) {
        var n = pfbm2(u * 8, v * 8, 8, 8, 4, o.seed), f = pnoise2(u * 96, v * 96, 96, 96, o.seed + 3);
        var k = 0.8 + 0.24 * n + 0.12 * (f - 0.5);
        return [k * 255, k * 255, k * 240];
      });
      var ctx = A.ctx, rnd = U.mulberry32(o.seed + 5);
      function wrap(x, y, r, draw) {
        for (var ox = -1; ox <= 1; ox++) for (var oy = -1; oy <= 1; oy++) {
          var xx = x + ox * S, yy = y + oy * S;
          if (xx > -r && xx < S + r && yy > -r && yy < S + r) draw(xx, yy);
        }
      }
      // fallen leaves
      for (var i = 0; i < 130; i++) {
        var lx = rnd() * S, ly = rnd() * S, la = rnd() * Math.PI, ll = 8 + rnd() * 8, lw = ll * (0.34 + rnd() * 0.16), dark = rnd() < 0.5;
        wrap(lx, ly, ll, function (xx, yy) {
          ctx.save(); ctx.translate(xx, yy); ctx.rotate(la);
          ctx.fillStyle = dark ? 'rgba(52,44,18,0.30)' : 'rgba(255,248,205,0.34)';
          ctx.beginPath(); ctx.ellipse(0, 0, ll, lw, 0, 0, 7); ctx.fill();
          ctx.strokeStyle = dark ? 'rgba(30,25,10,0.25)' : 'rgba(255,255,230,0.3)'; ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(-ll * 0.9, 0); ctx.lineTo(ll * 0.9, 0); ctx.stroke();
          ctx.restore();
        });
      }
      // pebbles: light top, dark shadow below
      for (var j = 0; j < 45; j++) {
        var px = rnd() * S, py = rnd() * S, pr = 2.5 + rnd() * 5;
        wrap(px, py, pr + 2, function (xx, yy) {
          ctx.fillStyle = 'rgba(30,28,16,0.35)'; ctx.beginPath(); ctx.ellipse(xx + 1, yy + 1.5, pr * 1.15, pr * 0.85, 0, 0, 7); ctx.fill();
          ctx.fillStyle = 'rgba(245,240,225,0.75)'; ctx.beginPath(); ctx.ellipse(xx, yy, pr, pr * 0.75, 0, 0, 7); ctx.fill();
        });
      }
      // short grass strokes
      for (var g = 0; g < 1700; g++) {
        var gx0 = rnd() * S, gy0 = rnd() * S, ga = (rnd() - 0.5) * 1.4, gl = 5 + rnd() * 10, light = rnd() < 0.55;
        wrap(gx0, gy0, gl, function (xx, yy) {
          ctx.strokeStyle = light ? 'rgba(255,255,225,0.38)' : 'rgba(36,56,18,0.28)'; ctx.lineWidth = 1.2;
          ctx.beginPath(); ctx.moveTo(xx, yy); ctx.lineTo(xx + Math.sin(ga) * gl, yy - Math.cos(ga) * gl); ctx.stroke();
        });
      }
      return T.toTex(A.c);
    });
  };

  /* A far tree line (tiles horizontally): bumpy crowns, a few palms, lighter at the top. */
  N.tex.treeLine = function (o) {
    o = Object.assign({ w: 1024, h: 256, seed: 31, top: '#5f8c46', bottom: '#20381d', palms: 5, minR: 14, maxR: 34, base: 0.58 }, o);
    return cached('treeline' + JSON.stringify(o), function () {
      var A = T.canvas(o.w, o.h), ctx = A.ctx, w = o.w, h = o.h, rnd = U.mulberry32(o.seed);
      function circ(x, y, r) { [x - w, x, x + w].forEach(function (xx) { if (xx + r < 0 || xx - r > w) return; ctx.beginPath(); ctx.arc(xx, y, r, 0, Math.PI * 2); ctx.fill(); }); }
      ctx.fillStyle = '#fff'; ctx.strokeStyle = '#fff';
      var x = 0;
      while (x < w) {
        var r = o.minR + rnd() * (o.maxR - o.minR), cy = h * (o.base - 0.22 + rnd() * 0.26);
        circ(x, cy, r);
        for (var k = 0; k < 6; k++) circ(x + (rnd() - 0.5) * r * 1.6, cy - r * 0.2 + (rnd() - 0.5) * r * 0.7, r * (0.3 + rnd() * 0.35));
        x += r * (0.75 + rnd() * 0.5);
      }
      ctx.fillRect(0, h * o.base, w, h);
      for (var p = 0; p < o.palms; p++) {
        var px = 60 + rnd() * (w - 120), top = h * (o.base - 0.42 - rnd() * 0.1), py0 = h * o.base;
        ctx.lineWidth = 3; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(px, py0); ctx.quadraticCurveTo(px + 8, (py0 + top) / 2, px + 4, top); ctx.stroke();
        for (var f = 0; f < 9; f++) {
          var a = f / 9 * Math.PI * 2, fl = 22 + rnd() * 12; ctx.lineWidth = 4;
          ctx.beginPath(); ctx.moveTo(px + 4, top);
          ctx.quadraticCurveTo(px + 4 + Math.cos(a) * fl * 0.6, top - 9 + Math.sin(a) * 4, px + 4 + Math.cos(a) * fl, top + 6 + Math.abs(Math.cos(a)) * 10);
          ctx.stroke();
        }
      }
      ctx.globalCompositeOperation = 'source-in';
      var g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, o.top); g.addColorStop(o.base, o.bottom); g.addColorStop(1, o.bottom);
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'source-atop';
      for (var i = 0; i < 1400; i++) {
        var bx = rnd() * w, by = rnd() * h * 0.8, br = 1.5 + rnd() * 6;
        ctx.fillStyle = rnd() < 0.55 ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,210,0.09)';
        ctx.beginPath(); ctx.arc(bx, by, br, 0, 7); ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
      var t = T.toTex(A.c); t.wrapT = THREE.ClampToEdgeWrapping;
      return t;
    });
  };

  /* Rolling hills / mountain ridge silhouette (tiles horizontally). */
  N.tex.ridge = function (o) {
    o = Object.assign({ w: 1024, h: 256, seed: 61, top: '#9fb79a', bottom: '#6f8f6a', peaks: 3, rough: 0.35, base: 0.75 }, o);
    return cached('ridge' + JSON.stringify(o), function () {
      var A = T.canvas(o.w, o.h), ctx = A.ctx, w = o.w, h = o.h;
      ctx.beginPath(); ctx.moveTo(0, h);
      for (var x = 0; x <= w; x += 4) {
        var u = x / w;
        var hh = 0.5 + 0.5 * Math.sin(u * Math.PI * 2 * o.peaks + 1.3) * 0.6 + (pfbm2(u * 8, 0.5, 8, 4, 4, o.seed) - 0.5) * o.rough * 2;
        ctx.lineTo(x, h * (o.base - hh * 0.55));
      }
      ctx.lineTo(w, h); ctx.closePath();
      var g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, o.top); g.addColorStop(1, o.bottom);
      ctx.fillStyle = g; ctx.fill();
      var t = T.toTex(A.c); t.wrapT = THREE.ClampToEdgeWrapping;
      return t;
    });
  };

  N.tex.cloud = function (o) {
    o = Object.assign({ w: 256, h: 128, seed: 51 }, o);
    return cached('cloud' + JSON.stringify(o), function () {
      var A = T.canvas(o.w, o.h), ctx = A.ctx, rnd = U.mulberry32(o.seed);
      for (var i = 0; i < 30; i++) {
        var x = o.w * (0.14 + rnd() * 0.72), r = o.h * (0.1 + rnd() * 0.16);
        var y = o.h * (0.62 + rnd() * 0.12) - Math.sin((x / o.w) * Math.PI) * o.h * 0.26 + r * 0.2;
        var g = ctx.createRadialGradient(x - r * 0.2, y - r * 0.35, r * 0.1, x, y, r);
        g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.55, 'rgba(250,248,242,0.85)'); g.addColorStop(1, 'rgba(240,240,240,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-atop';
      var gb = ctx.createLinearGradient(0, o.h * 0.35, 0, o.h);
      gb.addColorStop(0, 'rgba(190,200,215,0)'); gb.addColorStop(1, 'rgba(160,172,192,0.6)');
      ctx.fillStyle = gb; ctx.fillRect(0, 0, o.w, o.h);
      return T.toTex(A.c, { wrap: false });
    });
  };

  N.tex.foam = function () {
    return cached('foam', function () {
      var S = 128, A = T.canvas(S, S), ctx = A.ctx, rnd = U.mulberry32(88);
      for (var i = 0; i < 22; i++) {
        var a = rnd() * 6.28, r0 = Math.sqrt(rnd()) * S * 0.24, x = S / 2 + Math.cos(a) * r0, y = S / 2 + Math.sin(a) * r0, r = S * (0.08 + rnd() * 0.12);
        var g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.5, 'rgba(255,255,255,0.5)'); g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
      }
      return T.toTex(A.c, { wrap: false });
    });
  };

  /* ---------------- rocks ---------------- */
  /* Smooth rock: an icosphere pushed toward a rounded box, displaced by noise, optional strata
     and a flattened base. Vertex colours carry crevice shading. Sizes are baked in. */
  N.rockGeo = function (o) {
    o = Object.assign({ detail: 7, seed: 1, scale: [1, 1, 1], amp: 0.2, freq: 1.4, box: 0.72, flat: -0.6, strata: 0, oct: 4 }, o);
    var ico = new THREE.IcosahedronGeometry(1, o.detail), p = ico.attributes.position, map = {}, verts = [], index = [];
    for (var i = 0; i < p.count; i++) {
      var x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      var k = Math.round(x * 1e4) + ',' + Math.round(y * 1e4) + ',' + Math.round(z * 1e4), id = map[k];
      if (id === undefined) { id = map[k] = verts.length / 3; verts.push(x, y, z); }
      index.push(id);
    }
    ico.dispose();
    var n = verts.length / 3, pos = new Float32Array(n * 3), uv = new Float32Array(n * 2), disp = new Float32Array(n);
    var sx = o.scale[0], sy = o.scale[1], sz = o.scale[2], e = o.box, s = o.seed;
    for (var j = 0; j < n; j++) {
      var dx = verts[j * 3], dy = verts[j * 3 + 1], dz = verts[j * 3 + 2];
      var bx = Math.sign(dx) * Math.pow(Math.abs(dx), e), by = Math.sign(dy) * Math.pow(Math.abs(dy), e), bz = Math.sign(dz) * Math.pow(Math.abs(dz), e);
      var nv = fbm3(dx * o.freq + s * 1.37, dy * o.freq * (o.strata ? 1.6 : 1) + s * 0.71, dz * o.freq, o.oct, s) - 0.5;
      var d = 1 + nv * 2 * o.amp;
      if (o.strata) d += Math.sin(dy * o.strata + nv * 5) * 0.04;
      var px = bx * d * sx, py = by * d * sy, pz = bz * d * sz;
      if (o.flat !== null && py < o.flat * sy) py = o.flat * sy + (py - o.flat * sy) * 0.12;
      pos[j * 3] = px; pos[j * 3 + 1] = py; pos[j * 3 + 2] = pz;
      disp[j] = nv;
      uv[j * 2] = Math.atan2(dz, dx) / (Math.PI * 2) + 0.5; uv[j * 2 + 1] = dy * 0.5 + 0.5;
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(index);
    g.computeVertexNormals();
    var col = new Float32Array(n * 3);
    for (var q = 0; q < n; q++) {
      var ao = U.clamp(0.78 + disp[q] * 1.5, 0.42, 1.1);
      var low = U.clamp(0.7 + 0.3 * (pos[q * 3 + 1] / sy * 0.5 + 0.5) * 1.6, 0.55, 1);
      col[q * 3] = col[q * 3 + 1] = col[q * 3 + 2] = ao * low;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g;
  };
  /* Adds a rock (baked rotation and position) to a batch. */
  N.rock = function (B, mat, x, y, z, scale, o) {
    o = o || {};
    var g = N.rockGeo(Object.assign({ scale: scale }, o));
    if (o.tint) { var tc = lin(o.tint); setColor(g, function (v, i, b) { return [b[0] * tc.r, b[1] * tc.g, b[2] * tc.b]; }); }
    g.rotateY(o.ry !== undefined ? o.ry : (o.seed || 1) * 2.399);
    if (o.rx) g.rotateX(o.rx);
    if (o.rz) g.rotateZ(o.rz);
    g.translate(x, y, z);
    return B.add(mat, g, { cast: o.cast });
  };

  /* ---------------- plants ---------------- */
  /* Leaf-cluster cards around an ellipsoid crown; vertex normals point out from the crown's
     centre so the crown shades as one soft, round mass. */
  function crown(B, M, c, r, rnd, o) {
    o = o || {};
    if (o.core !== false) {
      var cs = o.coreScale || 1;
      var cg = N.rockGeo({ detail: o.coreDetail || 2, seed: Math.floor(rnd() * 997) + 1, scale: [r.x * 0.82 * cs, r.y * 0.78 * cs, r.z * 0.82 * cs], amp: 0.18, freq: 1.9, box: 1, flat: null, oct: 3 });
      setColor(cg, function (v, i, b) { var k = 0.5 + 0.5 * U.clamp(v.y / r.y * 0.6 + 0.55, 0, 1); return [b[0] * k, b[1] * k, b[2] * k]; });
      setWind(cg, o.coreWind === undefined ? 0.35 : o.coreWind);
      cg.translate(c.x, c.y, c.z);
      B.add(o.coreMat || M.crownCore, cg, { cast: false });   // the leaf cards cast the crown's shadow
    }
    var pos = [], nor = [], uv = [], col = [], wind = [], idx = [];
    var n = o.cards || 24, size = o.size || 1.4, up = new V3(0, 1, 0), side = new V3(1, 0, 0);
    for (var k = 0; k < n; k++) {
      var d = randDir(rnd); d.y = d.y * 0.85 + (o.lift === undefined ? 0.22 : o.lift); d.normalize();
      var reach = o.reach ? o.reach[0] + rnd() * (o.reach[1] - o.reach[0]) : 0.82 + rnd() * 0.26;
      var p = new V3(c.x + d.x * r.x * reach, c.y + d.y * r.y * reach, c.z + d.z * r.z * reach);
      var nrm = new V3(d.x / r.x, d.y / r.y, d.z / r.z).normalize();
      var t1 = new V3().crossVectors(Math.abs(nrm.y) > 0.95 ? side : up, nrm).normalize(), t2 = new V3().crossVectors(nrm, t1);
      var roll = rnd() * Math.PI * 2, cr = Math.cos(roll), sr = Math.sin(roll);
      var a1 = t1.clone().multiplyScalar(cr).addScaledVector(t2, sr), a2 = t2.clone().multiplyScalar(cr).addScaledVector(t1, -sr);
      var sz = size * (0.72 + rnd() * 0.5) * 0.5, base = pos.length / 3;
      var shade = (0.58 + 0.42 * (d.y * 0.5 + 0.5)) * (0.86 + rnd() * 0.26), hj = (rnd() - 0.5) * 0.12;
      var corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
      for (var ci = 0; ci < 4; ci++) {
        var q = corners[ci], vp = p.clone().addScaledVector(a1, q[0] * sz).addScaledVector(a2, q[1] * sz);
        var vn = vp.clone().sub(c); vn.set(vn.x / r.x, vn.y / r.y, vn.z / r.z).normalize().lerp(nrm, 0.3).normalize();
        pos.push(vp.x, vp.y, vp.z); nor.push(vn.x, vn.y, vn.z); uv.push((q[0] + 1) / 2, (q[1] + 1) / 2);
        col.push(shade * (1 + hj), shade, shade * (1 - hj));
        wind.push((o.cardWind === undefined ? 0.45 : o.cardWind) + 0.2 * (q[1] + 1) / 2);
      }
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
    B.add(o.mat || M.crown, geo(pos, nor, uv, col, wind, idx), { cast: o.cast !== false });
  }
  N.crown = crown;

  /* Jungle tree: flared trunk with buttress roots, a few curving branches, leafy crowns.
     o.far: a cheaper tree for the distance (fewer sides, roots and branches).
     o.shade false: its leaves throw no shadow. */
  N.tree = function (B, M, x, y, z, s, o) {
    o = o || {};
    var rnd = U.mulberry32(o.seed || (Math.floor(x * 97 + z * 57) + 1000)), far = !!o.far;
    var h = (o.h || 6.6) * s, lean = (rnd() - 0.5) * 0.6 * s, segs = far ? 6 : 10, tp = [], tr = [];
    for (var i = 0; i <= segs; i++) {
      var t = i / segs;
      tp.push(new V3(x + lean * t * t + Math.sin(t * 5 + x) * 0.07 * s, y - 0.4 + t * (h + 0.4), z + Math.cos(t * 4 + z) * 0.07 * s));
      tr.push(s * (0.36 - 0.18 * t + 0.32 * Math.pow(1 - t, 7)));
    }
    B.add(M.bark, tube(tp, tr, far ? 7 : 12, { uRepeat: 2, vScale: 2.4 * s, noise: 0.1, seed: o.seed || 3, shade: function (t) { return 0.62 + 0.38 * t; } }), { cast: !far });
    var nr = far ? 3 : 4 + Math.floor(rnd() * 3);
    for (var r = 0; r < nr; r++) {
      var a = r / nr * Math.PI * 2 + rnd() * 0.7, dir = new V3(Math.cos(a), 0, Math.sin(a)), rl = (1.0 + rnd() * 0.5) * s, rh = (0.8 + rnd() * 0.5) * s;
      var rp = [], rr = [];
      for (var q = 0; q <= 6; q++) {
        var tq = q / 6;
        rp.push(new V3(x, y - 0.12 + (1 - tq) * (1 - tq) * rh, z).addScaledVector(dir, 0.18 * s + tq * rl));
        rr.push(s * (0.15 * (1 - tq) + 0.03));
      }
      B.add(M.bark, tube(rp, rr, far ? 4 : 6, { uRepeat: 1, vScale: 1.2 * s, shade: function () { return 0.58; } }), { cast: !far });
    }
    var crowns = [{ c: tp[segs].clone().add(new V3(0, 0.55 * s, 0)), r: new V3(1.8, 1.2, 1.6).multiplyScalar(s * (o.crown || 1)) }];
    var nb = o.branches || (far ? 2 + Math.floor(rnd() * 2) : 3 + Math.floor(rnd() * 2));
    for (var b = 0; b < nb; b++) {
      var ta = 0.55 + rnd() * 0.3, start = tp[Math.round(ta * segs)].clone();
      var a2 = b / nb * Math.PI * 2 + rnd() * 0.8, d2 = new V3(Math.cos(a2), 0, Math.sin(a2) * 0.65);
      var bl = (1.5 + rnd() * 1.0) * s * (o.crown || 1);
      var end = start.clone().addScaledVector(d2, bl).add(new V3(0, bl * (0.45 + rnd() * 0.35), 0));
      var mid = start.clone().lerp(end, 0.5).add(new V3(0, 0.12 * s, 0)).addScaledVector(d2, -0.1 * s);
      var bp = bez(start, mid, end, 6), br = bp.map(function (_, k) { return s * (0.13 - 0.085 * k / 6); });
      B.add(M.bark, tube(bp, br, far ? 4 : 6, { uRepeat: 1, vScale: 1.4 * s, shade: function () { return 0.75; } }), { cast: !far });
      crowns.push({ c: end.clone().add(new V3(0, 0.25 * s, 0)), r: new V3(1.4 + rnd() * 0.5, 0.95 + rnd() * 0.3, 1.3 + rnd() * 0.4).multiplyScalar(s * (o.crown || 1)) });
    }
    crowns.forEach(function (cr) {
      crown(B, M, cr.c, cr.r, rnd, { cards: Math.round((far ? 24 : 38) * (o.density || 1) * (cr.r.x / s) / 1.6), size: 1.5 * s * (o.crown || 1), lift: 0.06, coreDetail: far ? 1 : 2, cast: !far && o.shade !== false });
    });
    return crowns;
  };

  /* Palm: curved ringed trunk, crown of drooping feathery fronds in three layers, coconuts. */
  N.palm = function (B, M, x, y, z, s, o) {
    o = o || {};
    var rnd = U.mulberry32(o.seed || (Math.floor(x * 131 + z * 71) + 2000));
    var h = (o.h || 5.6) * s, lean = o.lean === undefined ? 0.12 : o.lean, az = o.leanAz !== undefined ? o.leanAz : (lean >= 0 ? 0 : Math.PI);
    var L = Math.abs(lean), lx = Math.cos(az), lz = Math.sin(az), segs = 14, pts = [], radii = [];
    for (var i = 0; i <= segs; i++) {
      var t = i / segs, off = (t * t * 0.75 + t * 0.25) * h * L * 1.3;
      pts.push(new V3(x + lx * off + Math.sin(t * 4.2 + x) * 0.05 * s, y - 0.3 + t * (h + 0.3), z + lz * off));
      radii.push(s * (0.19 - 0.055 * t + 0.15 * Math.pow(1 - t, 8)));
    }
    B.add(M.palmBark, tube(pts, radii, 10, { uRepeat: 2, vScale: 1.15 * s, shade: function (t) { return 0.7 + 0.3 * t; } }), { cast: true });
    var C = pts[segs].clone();
    var boot = N.rockGeo({ detail: 2, seed: 5, scale: [0.24 * s, 0.34 * s, 0.24 * s], amp: 0.15, box: 1, flat: null, oct: 2 });
    boot.translate(C.x, C.y + 0.05 * s, C.z); B.add(M.palmBoot, boot, { cast: true });
    var nf = o.fronds || (12 + Math.floor(rnd() * 3));
    for (var k = 0; k < nf; k++) {
      var fa = (k / nf) * Math.PI * 2 + (rnd() - 0.5) * 0.45, layer = k % 3;
      var el = [0.92, 0.42, 0.08][layer] + (rnd() - 0.5) * 0.24;
      var len = s * (2.6 + rnd() * 0.9) * (layer === 0 ? 0.78 : 1), droop = (0.5 + rnd() * 0.35) * (layer === 0 ? 0.7 : 1);
      var dir = new V3(Math.cos(fa), 0, Math.sin(fa)), fp = [], fw = [], nseg = 14;
      for (var q = 0; q <= nseg; q++) {
        var tq = q / nseg, d = len * tq;
        fp.push(C.clone().addScaledVector(dir, d * Math.cos(el) + 0.1 * s).add(new V3(0, d * Math.sin(el) - droop * len * tq * tq + 0.12 * s, 0)));
        fw.push(tq < 0.07 ? 0.035 * s : 0.66 * s * Math.pow(Math.sin(Math.PI * Math.min(1, (tq - 0.03) / 0.99)), 0.55));
      }
      var dry = rnd() < (o.dry === undefined ? 0.1 : o.dry);
      var g = ribbon(fp, fw, new V3(-Math.sin(fa), 0, Math.cos(fa)), { fold: -0.3, twist: (rnd() - 0.5) * 0.5, wind: function (t) { return t * t; }, shade: function (t) { return 0.78 + 0.3 * t; } });
      B.add(dry ? M.frondDry : (k % 2 ? M.frondA : M.frondB), g, { cast: true });
    }
    for (var c = 0; c < 4; c++) {
      var ca = c / 4 * Math.PI * 2 + 0.4, cg = N.rockGeo({ detail: 1, seed: 9 + c, scale: [0.12 * s, 0.13 * s, 0.12 * s], amp: 0.05, box: 1, flat: null, oct: 1 });
      cg.translate(C.x + Math.cos(ca) * 0.2 * s, C.y - 0.08 * s, C.z + Math.sin(ca) * 0.2 * s); B.add(M.coconut, cg, { cast: true });
    }
  };

  /* Rosette of arching fern fronds. */
  N.fern = function (B, M, x, y, z, s, o) {
    o = o || {};
    var rnd = U.mulberry32(o.seed || (Math.floor(x * 53 + z * 29) + 3000)), n = o.n || (7 + Math.floor(rnd() * 4));
    for (var k = 0; k < n; k++) {
      var fa = k / n * Math.PI * 2 + (rnd() - 0.5) * 0.5, el = 0.75 + rnd() * 0.45, len = (0.9 + rnd() * 0.5) * s, droop = 0.85 + rnd() * 0.35;
      var dir = new V3(Math.cos(fa), 0, Math.sin(fa)), pts = [], ws = [];
      for (var q = 0; q <= 10; q++) {
        var t = q / 10, d = len * t;
        pts.push(new V3(x, y + 0.03, z).addScaledVector(dir, d * Math.cos(el)).add(new V3(0, d * Math.sin(el) - droop * len * t * t, 0)));
        ws.push(t < 0.06 ? 0.02 * s : 0.2 * s * Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.98 + 0.02)), 0.6));
      }
      B.add(o.mat || M.fern, ribbon(pts, ws, new V3(-Math.sin(fa), 0, Math.cos(fa)), { fold: 0.12, twist: (rnd() - 0.5) * 0.6, shade: function (t) { return 0.72 + 0.35 * t; } }), { cast: !!o.cast });
    }
  };

  /* Banana plant: short pseudostem with long, arching, torn leaves. */
  N.banana = function (B, M, x, y, z, s, o) {
    o = o || {};
    var rnd = U.mulberry32(o.seed || (Math.floor(x * 41 + z * 23) + 4000));
    var sh = (o.stem || 1.0) * s;
    B.add(M.stem, tube([new V3(x, y - 0.2, z), new V3(x + 0.03, y + sh * 0.5, z), new V3(x, y + sh, z)], [0.13 * s, 0.1 * s, 0.08 * s], 8, { shade: function (t) { return 0.7 + 0.3 * t; } }), { cast: !!o.cast });
    var n = o.n || (4 + Math.floor(rnd() * 3)), top = new V3(x, y + sh, z);
    for (var k = 0; k < n; k++) {
      var fa = (o.az !== undefined ? o.az : 0) + k / n * Math.PI * 2 * (o.arc || 1) + (rnd() - 0.5) * 0.6;
      var el = 0.75 + rnd() * 0.55, len = (1.6 + rnd() * 0.8) * s, droop = 0.55 + rnd() * 0.45;
      var dir = new V3(Math.cos(fa), 0, Math.sin(fa)), pts = [], ws = [];
      for (var q = 0; q <= 12; q++) {
        var t = q / 12, d = len * t;
        pts.push(top.clone().addScaledVector(dir, d * Math.cos(el)).add(new V3(0, d * Math.sin(el) - droop * len * t * t, 0)));
        ws.push(t < 0.12 ? 0.03 * s : 0.36 * s * Math.pow(Math.sin(Math.PI * Math.min(1, Math.pow((t - 0.1) / 0.9, 0.85))), 0.6));
      }
      B.add(o.mat || M.banana, ribbon(pts, ws, new V3(-Math.sin(fa), 0, Math.cos(fa)), { fold: 0.2, twist: (rnd() - 0.5) * 0.7, vMap: function (t) { return Math.max(0, (t - 0.1) / 0.9); }, shade: function (t) { return (o.shade || 1) * (0.72 + 0.32 * t); } }), { cast: !!o.cast });
    }
  };

  /* A small flower: five cupped petals and a yellow centre, facing along nrm. */
  function flower(out, p, nrm, size, color, rnd) {
    var t1 = new V3().crossVectors(Math.abs(nrm.y) > 0.9 ? new V3(1, 0, 0) : new V3(0, 1, 0), nrm).normalize(), t2 = new V3().crossVectors(nrm, t1);
    var pc = lin(color), dark = pc.clone().multiplyScalar(0.55), tipC = pc.clone().multiplyScalar(1.15), cen = lin('#f6cf3a'), rot = rnd() * 6.28;
    function push(v, c, w) { out.pos.push(v.x, v.y, v.z); out.nor.push(nrm.x, nrm.y, nrm.z); out.col.push(c.r, c.g, c.b); out.wind.push(w); out.uv.push(0, 0); return out.pos.length / 3 - 1; }
    var a = 0;
    var dirAt = function (da, len, lift) { return p.clone().addScaledVector(t1, Math.cos(a + da) * len).addScaledVector(t2, Math.sin(a + da) * len).addScaledVector(nrm, lift); };
    for (var k = 0; k < 5; k++) {
      a = rot + k / 5 * Math.PI * 2;
      var b = push(dirAt(0, size * 0.06, 0.01), dark, 0.3), l = push(dirAt(-0.42, size * 0.58, size * 0.12), pc, 0.35);
      var tp = push(dirAt(0, size, size * 0.24), tipC, 0.4), r = push(dirAt(0.42, size * 0.58, size * 0.12), pc, 0.35);
      out.idx.push(b, l, tp, b, tp, r);
    }
    var c0 = push(p.clone().addScaledVector(nrm, size * 0.08), cen, 0.3);
    for (var j = 0; j < 5; j++) {
      var aa = j / 5 * Math.PI * 2, bb = (j + 1) / 5 * Math.PI * 2;
      var v1 = push(p.clone().addScaledVector(t1, Math.cos(aa) * size * 0.16).addScaledVector(t2, Math.sin(aa) * size * 0.16).addScaledVector(nrm, size * 0.05), cen, 0.3);
      var v2 = push(p.clone().addScaledVector(t1, Math.cos(bb) * size * 0.16).addScaledVector(t2, Math.sin(bb) * size * 0.16).addScaledVector(nrm, size * 0.05), cen, 0.3);
      out.idx.push(c0, v1, v2);
    }
  }
  N.Flowers = function () { this.d = { pos: [], nor: [], col: [], wind: [], uv: [], idx: [] }; };
  N.Flowers.prototype.add = function (p, nrm, size, color, rnd) { flower(this.d, p, nrm, size, color, rnd); };
  N.Flowers.prototype.flush = function (B, mat) { var d = this.d; if (d.idx.length) B.add(mat, geo(d.pos, d.nor, d.uv, d.col, d.wind, d.idx)); this.d = { pos: [], nor: [], col: [], wind: [], uv: [], idx: [] }; };

  /* Leafy bush of one to three overlapping lobes, leaf cards reaching past a smaller core so the
     outline is ragged, optionally with flowers on its outside. */
  N.bush = function (B, M, x, y, z, s, o) {
    o = o || {};
    var rnd = U.mulberry32(o.seed || (Math.floor(x * 71 + z * 31) + 5000));
    var c = new V3(x, y + 0.42 * s, z), r = new V3(0.9, 0.62, 0.78).multiplyScalar(s);
    var lobes = o.lobes || (s > 0.6 ? 2 + Math.floor(rnd() * 2) : 1), cards = o.cards || 16;
    for (var li = 1; li < lobes; li++) {
      var ls = 0.5 + rnd() * 0.3, la = rnd() * Math.PI * 2;
      var lc = new V3(x + Math.cos(la) * 0.62 * s, y + 0.42 * s * ls, z + Math.sin(la) * 0.45 * s);
      crown(B, M, lc, r.clone().multiplyScalar(ls), rnd, { cards: Math.round(cards * ls), size: 0.95 * s * ls, mat: o.mat || M.bush, coreMat: M.bushCore, cast: !!o.cast,
        cardWind: 0.3, coreWind: 0.2, lift: 0.35, reach: [0.85, 1.2], coreScale: 0.8, coreDetail: 1 });
    }
    crown(B, M, c, r, rnd, { cards: cards, size: 0.95 * s, mat: o.mat || M.bush, coreMat: M.bushCore, cast: !!o.cast, cardWind: 0.3, coreWind: 0.2, lift: 0.35, reach: [0.85, 1.22], coreScale: 0.8 });
    if (o.flowers && o.fl) {
      for (var k = 0; k < o.flowers; k++) {
        var d = randDir(rnd); d.y = Math.abs(d.y) * 0.8 + 0.15; d.z = Math.abs(d.z) * 0.9 + 0.2; d.normalize();
        var p = new V3(c.x + d.x * r.x * 1.02, c.y + d.y * r.y * 1.02, c.z + d.z * r.z * 1.02);
        o.fl.add(p, d, (0.11 + rnd() * 0.05) * (o.flowerSize || 1), o.colors[k % o.colors.length], rnd);
      }
    }
  };

  /* Hanging vine with alternating heart-shaped leaves. */
  N.vine = function (B, M, top, len, o) {
    o = o || {};
    var rnd = U.mulberry32(o.seed || (Math.floor(top.x * 37 + top.z * 13) + 6000)), ph = rnd() * 6.28, n = Math.max(4, Math.round(len / 0.3));
    var pts = [], rs = [];
    for (var i = 0; i <= n; i++) {
      var t = i / n;
      pts.push(new V3(top.x + Math.sin(t * 3 + ph) * 0.14 * len * 0.25, top.y - len * t, top.z + (o.out || 0.06) * Math.sin(t * Math.PI) + Math.cos(t * 2.3 + ph) * 0.05));
      rs.push(0.028 * (1 - t * 0.5));
    }
    B.add(M.vineStem, tube(pts, rs, 5, { wind: function (t) { return t * 0.9; }, shade: function () { return 0.8; } }));
    var pos = [], nor = [], uv = [], col = [], wind = [], idx = [], f = new V3(0, 0, 1);
    for (var k = 1; k < n * 1.6; k++) {
      var t2 = k / (n * 1.6), pi = Math.min(n, Math.round(t2 * n)), p = pts[pi], sd = k % 2 ? 1 : -1;
      var sz = (0.2 + rnd() * 0.08) * (o.leaf || 1), ang = sd * (0.5 + rnd() * 0.5) + Math.PI;
      var dx = Math.sin(ang), dy = Math.cos(ang);
      var ax = new V3(dx, dy, 0.15), bx = new V3(dy, -dx, 0), base = pos.length / 3, sh = 0.75 + rnd() * 0.35;
      [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]].forEach(function (q) {
        var v = p.clone().addScaledVector(bx, q[0] * sz * 0.6).addScaledVector(ax, q[1] * sz).add(new V3(0, 0, 0.03 + q[1] * 0.05));
        pos.push(v.x, v.y, v.z); nor.push(f.x, f.y + 0.4, f.z); uv.push(q[0] + 0.5, q[1]); col.push(sh, sh, sh); wind.push(t2 * 0.9 + 0.08);
      });
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
    B.add(M.vineLeaf, geo(pos, nor, uv, col, wind, idx));
  };

  /* ---------------- grass ---------------- */
  function bladeGeo() {
    var pos = [], nor = [], uv = [], col = [], wind = [], idx = [], segs = 3;
    var cb = lin('#24461a'), ct = lin('#a5cf5c'), tmp = new THREE.Color();
    for (var i = 0; i <= segs; i++) {
      var t = i / segs, w = 0.026 * Math.pow(1 - t, 0.9) + 0.002, zb = 0.24 * t * t;
      tmp.copy(cb).lerp(ct, Math.pow(t, 0.75)).multiplyScalar(0.62 + 0.38 * t);
      if (i < segs) {
        pos.push(-w, t, zb, w, t, zb); uv.push(0, t, 1, t);
        nor.push(0, 0.85, 0.5, 0, 0.85, 0.5); col.push(tmp.r, tmp.g, tmp.b, tmp.r, tmp.g, tmp.b); wind.push(Math.pow(t, 1.6), Math.pow(t, 1.6));
      } else {
        pos.push(0, t, zb); uv.push(0.5, 1); nor.push(0, 0.85, 0.5); col.push(tmp.r, tmp.g, tmp.b); wind.push(1);
      }
    }
    for (var q = 0; q < segs - 1; q++) { var a = q * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    var last = (segs - 1) * 2; idx.push(last, last + 1, segs * 2);
    return geo(pos, nor, uv, col, wind, idx);
  }
  N.grassMaterial = function (amp) {
    return N.patch(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.82, metalness: 0 }), { wind: amp === undefined ? 0.1 : amp, noFlip: true });
  };
  /* One instanced mesh of grass blades over several areas. area: {x0,x1,z0,z1,density,y,h:[min,max],skip,clump} */
  N.grass = function (mat, areas, o) {
    o = o || {};
    var rnd = U.mulberry32(o.seed || 77), items = [];
    areas.forEach(function (A) {
      var n = Math.round((A.x1 - A.x0) * (A.z1 - A.z0) * A.density * (N.lite ? 0.55 : 1));
      for (var i = 0; i < n; i++) {
        var x = A.x0 + rnd() * (A.x1 - A.x0), z = A.z0 + rnd() * (A.z1 - A.z0);
        if (A.skip && A.skip(x, z)) continue;
        var cl = A.clump ? fbm3(x * A.clump, 3.3, z * A.clump, 2, 5) : 1;
        if (A.clump && cl < (A.cut || 0.45)) continue;
        var y = typeof A.y === 'function' ? A.y(x, z) : A.y;
        var hk = A.clump ? U.clamp((cl - (A.cut || 0.45)) * 3 + 0.5, 0.5, 1.15) : 1;
        items.push([x, y, z, (A.h[0] + rnd() * (A.h[1] - A.h[0])) * hk, A.tint || 1]);
      }
    });
    // one instanced mesh per stretch of lane, each with bounds of its own so it can be skipped
    var out = new THREE.Group(), blade = bladeGeo(), sets = {};
    var m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new V3(), sc = new V3(), col = new THREE.Color();
    items.forEach(function (it) { var k = Math.floor(it[0] / CHUNK); (sets[k] = sets[k] || []).push(it); });
    Object.keys(sets).forEach(function (key) {
      var list = sets[key], g = new THREE.BufferGeometry(), box = new THREE.Box3();
      Object.keys(blade.attributes).forEach(function (a) { g.setAttribute(a, blade.attributes[a]); });
      g.setIndex(blade.index);
      var mesh = new THREE.InstancedMesh(g, mat, list.length);
      list.forEach(function (it, i) {
        e.set((rnd() - 0.5) * 0.4, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.4); q.setFromEuler(e);
        p.set(it[0], it[1] - 0.02, it[2]); box.expandByPoint(p); var wsc = 0.8 + rnd() * 0.8; sc.set(wsc, it[3], wsc);
        m4.compose(p, q, sc); mesh.setMatrixAt(i, m4);
        var k = (0.74 + rnd() * 0.42) * it[4], warm = rnd();
        col.setRGB(k * (0.9 + warm * 0.25), k, k * (0.8 + (1 - warm) * 0.25)); mesh.setColorAt(i, col);
      });
      mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true;
      g.boundingSphere = box.expandByScalar(1).getBoundingSphere(new THREE.Sphere());
      mesh.castShadow = false; mesh.receiveShadow = true;
      out.add(mesh);
    });
    return out;
  };

  /* ---------------- terrain ---------------- */
  /* Height-field ground: o.height(x,z), o.color(x,z,h) -> [r,g,b] linear, o.material. */
  N.terrain = function (o) {
    var g = new THREE.PlaneGeometry(o.x1 - o.x0, o.z1 - o.z0, o.nx, o.nz);
    g.rotateX(-Math.PI / 2); g.translate((o.x0 + o.x1) / 2, 0, (o.z0 + o.z1) / 2);
    var p = g.attributes.position, uv = g.attributes.uv, col = new Float32Array(p.count * 3), tile = o.tile || 3;
    for (var i = 0; i < p.count; i++) {
      var x = p.getX(i), z = p.getZ(i), h = o.height(x, z);
      p.setY(i, h); uv.setXY(i, x / tile, -z / tile);
      var c = o.color(x, z, h); col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2];
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    var m = new THREE.Mesh(g, o.material); m.receiveShadow = true;
    return m;
  };

  /* ---------------- water ---------------- */
  var GLSL_N2 = [
    'float wHash( vec2 p ) { vec3 p3 = fract( vec3( p.xyx ) * 0.1031 ); p3 += dot( p3, p3.yzx + 33.33 ); return fract( ( p3.x + p3.y ) * p3.z ); }',
    'float wNoise( vec2 p ) { vec2 i = floor( p ); vec2 f = fract( p ); vec2 u = f * f * ( 3.0 - 2.0 * f );',
    '\treturn mix( mix( wHash( i ), wHash( i + vec2( 1.0, 0.0 ) ), u.x ), mix( wHash( i + vec2( 0.0, 1.0 ) ), wHash( i + vec2( 1.0, 1.0 ) ), u.x ), u.y ); }',
    'float wFbm( vec2 p ) { float s = 0.0; float a = 0.5; for ( int i = 0; i < 4; i ++ ) { s += a * wNoise( p ); p = p * 2.03 + vec2( 1.7, 9.2 ); a *= 0.5; } return s / 0.9375; }'
  ].join('\n');
  var WATER_VS = [
    'varying vec2 vUv;', 'varying vec3 vWorld;', '#include <fog_pars_vertex>',
    'void main() {', '\tvUv = uv;', '\tvec4 wp = modelMatrix * vec4( position, 1.0 );', '\tvWorld = wp.xyz;',
    '\tvec4 mvPosition = viewMatrix * wp;', '\tgl_Position = projectionMatrix * mvPosition;', '\t#include <fog_vertex>', '}'
  ].join('\n');
  var RIVER_FS = [
    'uniform float uTime; uniform vec3 uDeep; uniform vec3 uShallow; uniform vec3 uFoam; uniform vec3 uSky; uniform vec3 uGlint; uniform vec3 uSunCol;',
    'uniform float uAlpha; uniform float uWidth; uniform float uSpeed; uniform float uFoamHead; uniform float uEdgeFoam;',
    'varying vec2 vUv; varying vec3 vWorld;', '#include <fog_pars_fragment>', GLSL_N2,
    'float hgt( vec2 q, float t ) { return wFbm( vec2( q.x * 1.1, q.y * 0.55 - t ) ) * 0.6 + wFbm( vec2( q.x * 2.3 + 4.0, q.y * 1.2 - t * 1.7 ) ) * 0.4; }',
    'void main() {',
    '\tfloat across = vUv.x; float along = vUv.y; float t = uTime * uSpeed;',
    '\tvec2 q = vec2( across * uWidth, along );',
    '\tfloat h = hgt( q, t ); float hx = hgt( q + vec2( 0.07, 0.0 ), t ); float hy = hgt( q + vec2( 0.0, 0.07 ), t );',
    '\tvec3 n = normalize( vec3( ( h - hx ) * 7.0, 1.0, ( h - hy ) * 7.0 ) );',
    '\tvec3 V = normalize( cameraPosition - vWorld );',
    '\tfloat fres = 0.04 + 0.96 * pow( 1.0 - clamp( dot( n, V ), 0.0, 1.0 ), 5.0 );',
    '\tfloat ed = min( across, 1.0 - across );',
    '\tvec3 col = mix( uShallow, uDeep, smoothstep( 0.0, 0.42, ed ) ) * ( 0.82 + 0.36 * h );',
    '\tcol = mix( col, uSky, clamp( fres * 0.9, 0.0, 1.0 ) );',
    '\tvec3 R = reflect( - normalize( uGlint ), n ); float rv = max( dot( R, V ), 0.0 );',
    '\tcol += uSunCol * ( pow( rv, 160.0 ) * 2.6 + pow( rv, 18.0 ) * 0.12 );',
    '\tfloat edgeW = ed * uWidth;',
    '\tfloat fe = smoothstep( 0.5, 0.0, edgeW ) * ( 0.5 + 0.5 * wNoise( vec2( q.x * 3.0, q.y * 1.6 - t * 2.0 ) ) ) * uEdgeFoam;',
    '\tfloat streak = smoothstep( 0.6, 0.86, wFbm( vec2( q.x * 2.2, q.y * 0.32 - t * 1.2 ) ) );',
    '\tfloat head = smoothstep( uFoamHead, 0.0, along ) * ( 0.5 + 0.5 * wFbm( vec2( q.x * 1.8, q.y * 1.3 - t * 1.4 ) ) );',
    '\tfloat foam = clamp( fe * 0.85 + streak * 0.42 + head * 1.1, 0.0, 1.0 );',
    '\tcol = mix( col, uFoam, foam );',
    '\tfloat a = uAlpha * smoothstep( 0.0, 0.06, ed );',
    '\ta = max( a, foam * smoothstep( 0.0, 0.03, ed ) );',
    '\tgl_FragColor = vec4( col, a );',
    '\t#include <tonemapping_fragment>', '\t#include <encodings_fragment>', '\t#include <fog_fragment>',
    '}'
  ].join('\n');
  var FALL_FS = [
    'uniform float uTime; uniform vec3 uWater; uniform vec3 uDeep; uniform vec3 uFoam; uniform float uAlpha; uniform float uLen; uniform float uWidth; uniform float uSpeed;',
    'varying vec2 vUv; varying vec3 vWorld;', '#include <fog_pars_fragment>', GLSL_N2,
    'void main() {',
    '\tfloat x = vUv.x; float y = vUv.y; float t = uTime * uSpeed;',
    '\tfloat n1 = wFbm( vec2( x * uWidth * 1.5, y * 0.2 - t * 0.6 ) );',
    '\tfloat n2 = wFbm( vec2( x * uWidth * 4.2 + 7.3, y * 0.62 - t * 1.7 ) );',
    '\tfloat n3 = wNoise( vec2( x * uWidth * 10.0 + 3.1, y * 1.5 - t * 3.4 ) );',
    '\tfloat n = n1 * 0.5 + n2 * 0.36 + n3 * 0.14;',
    '\tfloat aer = smoothstep( 0.3, 3.5, y );',
    '\tfloat streak = smoothstep( 0.42 - 0.12 * aer, 0.78 - 0.1 * aer, n );',
    '\tfloat glassy = wNoise( vec2( x * uWidth * 9.0, y * 0.12 - t * 0.25 ) );',
    '\tfloat lip = smoothstep( 0.6, 0.0, y ) * ( 0.6 + 0.4 * n3 );',
    '\tfloat bottom = smoothstep( uLen - 2.4, uLen - 0.3, y ) * ( 0.65 + 0.35 * n3 );',
    '\tfloat foam = clamp( streak * ( 0.35 + 0.6 * aer ) + lip * 0.55 + bottom, 0.0, 1.0 );',
    '\tvec3 col = mix( uDeep, uWater, clamp( smoothstep( 0.15, 0.65, n ) * 0.7 + glassy * 0.45, 0.0, 1.0 ) );',
    '\tcol = mix( col, uFoam, foam );',
    '\tcol *= 0.9 + 0.2 * ( 1.0 - abs( x - 0.5 ) * 2.0 );',
    '\tfloat en = wNoise( vec2( y * 1.3 - t * 1.1, x * 2.0 ) ) * 0.14;',
    '\tfloat edge = smoothstep( 0.0, 0.16 + en, x ) * smoothstep( 1.0, 0.84 - en, x );',
    '\tfloat a = uAlpha * edge * ( 0.7 + 0.3 * foam ) * smoothstep( uLen, uLen - 0.7, y ) * smoothstep( 0.0, 0.2, y );',
    '\tgl_FragColor = vec4( col, a );',
    '\t#include <tonemapping_fragment>', '\t#include <encodings_fragment>', '\t#include <fog_fragment>',
    '}'
  ].join('\n');

  function waterMat(fs, uni, o) {
    var u = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, uni]);
    u.uTime = N.time;
    return new THREE.ShaderMaterial({ uniforms: u, vertexShader: WATER_VS, fragmentShader: fs, transparent: true, depthWrite: false, fog: true,
      blending: o && o.additive ? THREE.AdditiveBlending : THREE.NormalBlending, toneMapped: !(o && o.additive) });
  }
  N.riverMaterial = function (o) {
    o = Object.assign({ deep: '#15586a', shallow: '#3a9c98', foam: '#eef9f6', sky: '#bcdfe2', glint: [-0.2, 0.32, -1], sun: '#fff1cf', alpha: 0.92, width: 3.4, speed: 1, foamHead: 5, edgeFoam: 1 }, o);
    return waterMat(RIVER_FS, { uDeep: { value: lin(o.deep) }, uShallow: { value: lin(o.shallow) }, uFoam: { value: lin(o.foam) }, uSky: { value: lin(o.sky) },
      uGlint: { value: new V3().fromArray(o.glint).normalize() }, uSunCol: { value: lin(o.sun) }, uAlpha: { value: o.alpha }, uWidth: { value: o.width },
      uSpeed: { value: o.speed }, uFoamHead: { value: o.foamHead }, uEdgeFoam: { value: o.edgeFoam } }, o);
  };
  /* Flat strip along a centre line on the XZ plane: u across, v = distance downstream. */
  N.riverGeo = function (path, width) {
    var pos = [], uv = [], idx = [], len = 0, n = path.length;
    for (var i = 0; i < n; i++) {
      var a = path[Math.max(0, i - 1)], b = path[Math.min(n - 1, i + 1)], tx = b.x - a.x, tz = b.z - a.z, tl = Math.hypot(tx, tz) || 1;
      var sx = -tz / tl, sz = tx / tl, w = (typeof width === 'function' ? width(i / (n - 1), len) : width) / 2;
      if (i) len += path[i].distanceTo(path[i - 1]);
      pos.push(path[i].x - sx * w, path[i].y, path[i].z - sz * w, path[i].x + sx * w, path[i].y, path[i].z + sz * w);
      uv.push(0, len, 1, len);
      if (i < n - 1) { var q = i * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }   // faces up
    }
    var g = geo(pos, null, uv, null, null, idx);
    g.computeVertexNormals();
    return g;
  };

  /* Waterfall sheet: leaves the lip with a small forward throw and falls along a parabola. */
  N.waterfall = function (o) {
    o = Object.assign({ x: 0, z: 0, top: 10, bottom: 0, width: 2.6, spread: 0.25, out: 0.8, nx: 12, ny: 44,
      water: '#7cc8e0', deep: '#2f7f9c', foam: '#f6fcff', alpha: 0.95, speed: 1, additive: false }, o);
    var H = o.top - o.bottom, g = 9.8, tEnd = Math.sqrt(2 * H / g), rows = [];
    for (var lp = 0; lp < 3; lp++) rows.push({ y: o.top + 0.04 * (3 - lp), z: o.z - 0.5 + lp * 0.18, f: 0 });
    for (var j = 0; j <= o.ny; j++) { var tau = tEnd * Math.pow(j / o.ny, 1.15); rows.push({ y: o.top - 0.5 * g * tau * tau, z: o.z + o.out * tau, f: j / o.ny }); }
    var pos = [], uv = [], idx = [], len = 0, cols = o.nx;
    rows.forEach(function (r, i) {
      if (i) len += Math.hypot(r.y - rows[i - 1].y, r.z - rows[i - 1].z);
      var w = o.width * (1 + o.spread * r.f);
      for (var c = 0; c <= cols; c++) {
        var u = c / cols, wav = Math.sin(r.f * 9 + u * 4) * 0.05 * r.f;
        pos.push(o.x + (u - 0.5) * w + wav, r.y, r.z + Math.sin(u * Math.PI) * 0.12);
        uv.push(u, len);
        if (i < rows.length - 1 && c < cols) { var a = i * (cols + 1) + c, b = a + cols + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
      }
    });
    var gg = geo(pos, null, uv, null, null, idx);
    var mat = waterMat(FALL_FS, { uWater: { value: lin(o.water) }, uDeep: { value: lin(o.deep) }, uFoam: { value: lin(o.foam) }, uAlpha: { value: o.alpha },
      uLen: { value: len }, uWidth: { value: o.width }, uSpeed: { value: o.speed } }, o);
    mat.side = THREE.DoubleSide;
    var mesh = new THREE.Mesh(gg, mat);
    mesh.renderOrder = 6; mesh.castShadow = false; mesh.receiveShadow = false;
    mesh.userData.base = new V3(o.x, o.bottom, o.z + o.out * tEnd);
    return mesh;
  };

  /* Churning foam puffs and spray where falling water lands. Returns an update(dt, t) function. */
  N.splash = function (group, at, o) {
    o = Object.assign({ count: 7, spread: 1.4, size: [1.0, 2.0], color: '#ffffff', opacity: 0.75, rise: 0.0 }, o);
    var tex = N.tex.foam(), puffs = [];
    for (var i = 0; i < o.count; i++) {
      var m = new THREE.SpriteMaterial({ map: tex, color: o.color, transparent: true, opacity: o.opacity, depthWrite: false, fog: true });
      var sp = new THREE.Sprite(m), base = o.size[0] + (o.size[1] - o.size[0]) * ((i * 0.618) % 1);
      sp.position.set(at.x + (((i * 0.37) % 1) - 0.5) * o.spread * 2, at.y + 0.1 + ((i * 0.53) % 1) * 0.5, at.z + (((i * 0.71) % 1) - 0.5) * 0.8);
      sp.renderOrder = 7;
      group.add(sp); puffs.push({ s: sp, base: base, ph: i * 1.7, y0: sp.position.y });
    }
    return function (dt, t) {
      puffs.forEach(function (p, i) {
        var k = 1 + 0.18 * Math.sin(t * 2.6 + p.ph);
        p.s.scale.set(p.base * k, p.base * k * 0.8, 1);
        p.s.material.rotation += dt * (i % 2 ? 0.35 : -0.3);
        p.s.material.opacity = o.opacity * (0.75 + 0.25 * Math.sin(t * 3.1 + p.ph * 2));
        p.s.position.y = p.y0 + Math.sin(t * 1.7 + p.ph) * 0.08 + o.rise;
      });
    };
  };

  /* ---------------- far scenery ---------------- */
  N.backdrop = function (tex, o) {
    o = Object.assign({ x0: -80, x1: 140, y: 0, h: 20, z: -80, tileW: 40, color: '#ffffff', fog: true }, o);
    var w = o.x1 - o.x0, t = tex.clone(); t.needsUpdate = true; t.repeat.set(w / o.tileW, 1); t.offset.x = o.offset || 0;
    var m = new THREE.MeshBasicMaterial({ map: t, color: o.color, alphaTest: 0.5, fog: o.fog, side: THREE.FrontSide });
    var mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, o.h), m);
    mesh.position.set(o.x0 + w / 2, o.y + o.h / 2, o.z);
    return mesh;
  };
  N.clouds = function (group, list) {
    list.forEach(function (c, i) {
      var m = new THREE.SpriteMaterial({ map: N.tex.cloud({ seed: 51 + (i % 3) }), color: c.color || '#fffaf0', transparent: true, opacity: c.opacity || 0.95, depthWrite: false, fog: false });
      var s = new THREE.Sprite(m); s.position.set(c.x, c.y, c.z); s.scale.set(c.w, c.w * 0.5, 1); s.renderOrder = -5;
      group.add(s);
    });
  };
})();
