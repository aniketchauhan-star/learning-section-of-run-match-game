/* Rune Match: shared namespace, settings, small helpers, easing curves and safe sound calls.
   Every script in js/ is a classic script that adds to window.RM, so the page runs from a web server
   and straight from the folder (file://) alike. js/boot.js loads them in order. */
(function () {
  'use strict';
  var RM = window.RM = window.RM || {};

  RM.CONFIG = {
    // The address of the game. When it is set, "Unlock the gate" appears at the end of the lesson and goes there.
    gameUrl: '',
    debug: /[?&#]debug\b/.test(location.search + location.hash)
  };
  // Debug-only speed controls for automated checks: ?debug&ts=3&maxdt=0.1
  (function () {
    var m = /[?&]ts=([\d.]+)/.exec(location.search), d = /[?&]maxdt=([\d.]+)/.exec(location.search);
    RM.CONFIG.timeScale = RM.CONFIG.debug && m ? parseFloat(m[1]) : 1;
    RM.CONFIG.maxDt = RM.CONFIG.debug && d ? parseFloat(d[1]) : 0.05;
  })();

  var U = RM.util = {
    clamp: function (v, a, b) { return v < a ? a : v > b ? b : v; },
    lerp: function (a, b, t) { return a + (b - a) * t; },
    damp: function (a, b, lambda, dt) { return a + (b - a) * (1 - Math.exp(-lambda * dt)); },
    smoothstep: function (a, b, x) { var t = U.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); },
    rand: function (a, b) { return a + Math.random() * (b - a); },
    randInt: function (a, b) { return Math.floor(a + Math.random() * (b - a + 1)); },
    pick: function (arr) { return arr[Math.floor(Math.random() * arr.length)]; },
    shuffle: function (arr, rnd) {
      rnd = rnd || Math.random;
      for (var i = arr.length - 1; i > 0; i--) {
        var j = Math.floor(rnd() * (i + 1)); var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
      }
      return arr;
    },
    mulberry32: function (seed) {
      var a = seed >>> 0;
      return function () {
        a = (a + 0x6D2B79F5) >>> 0;
        var t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    },
    hash2: function (x, y, s) {
      var h = (x * 374761393 + y * 668265263 + (s || 0) * 2147483647) | 0;
      h = Math.imul(h ^ (h >>> 13), 1274126177);
      return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
    }
  };

  RM.ease = {
    linear: function (t) { return t; },
    inQuad: function (t) { return t * t; },
    outQuad: function (t) { return t * (2 - t); },
    inOutQuad: function (t) { return t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t; },
    inCubic: function (t) { return t * t * t; },
    outCubic: function (t) { var u = t - 1; return u * u * u + 1; },
    inOutCubic: function (t) { return t < 0.5 ? 4 * t * t * t : (t - 1) * (2 * t - 2) * (2 * t - 2) + 1; },
    inOutSine: function (t) { return -(Math.cos(Math.PI * t) - 1) / 2; },
    outBack: function (t) { var c1 = 1.70158, c3 = c1 + 1, u = t - 1; return 1 + c3 * u * u * u + c1 * u * u; },
    outBackSoft: function (t) { var c1 = 0.9, c3 = c1 + 1, u = t - 1; return 1 + c3 * u * u * u + c1 * u * u; },
    outBounce: function (t) {
      var n1 = 7.5625, d1 = 2.75;
      if (t < 1 / d1) return n1 * t * t;
      if (t < 2 / d1) { t -= 1.5 / d1; return n1 * t * t + 0.75; }
      if (t < 2.5 / d1) { t -= 2.25 / d1; return n1 * t * t + 0.9375; }
      t -= 2.625 / d1; return n1 * t * t + 0.984375;
    },
    outElastic: function (t) {
      if (t === 0 || t === 1) return t;
      return Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * (2 * Math.PI / 3)) + 1;
    }
  };

  /* Safe sound calls: the game never breaks if audio is missing or still loading. */
  RM.sfx = function (name, opts) {
    if (RM.motion && RM.motion.skipping) return;             // (the player has skipped what this belongs to)
    try { if (RM.audio && RM.audio.play) RM.audio.play(name, opts || {}); } catch (e) { /* ignore */ }
  };
  RM.music = function (name, opts) {
    try { if (RM.audio && RM.audio.music) RM.audio.music(name, opts || { fade: 1.5 }); } catch (e) { /* ignore */ }
  };
  RM.ambience = function (name, opts) {
    try { if (RM.audio && RM.audio.ambience) RM.audio.ambience(name, opts || { fade: 2 }); } catch (e) { /* ignore */ }
  };
  RM.duck = function (level, sec) {
    try { if (RM.audio && RM.audio.duck) RM.audio.duck(level, sec); } catch (e) { /* ignore */ }
  };
})();
