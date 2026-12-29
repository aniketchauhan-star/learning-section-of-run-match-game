/*
 * js/audio.js - Rune Match audio manager, the game's own (classic script, no modules).
 * Sounds: assets/audio/{sfx,music,amb}/*.mp3.
 *
 *   RM.audio.init()                     call from the first user gesture (idempotent, returns a Promise)
 *   RM.audio.play(name, opts)           opts {volume=1, rate=1, pan=0 (-1..1), delay=0 (s)}
 *   RM.audio.music(name|null, opts)     crossfade (opts.fade default 1.5 s), null fades out
 *   RM.audio.ambience(name|null, opts)  crossfade (opts.fade default 2 s)
 *   RM.audio.duck(level, seconds)       lower the music (default 0.35 for 1.5 s), restores smoothly
 *   RM.audio.setMuted(bool) / toggleMute() -> bool / isMuted() -> bool   (persisted)
 *   RM.audio.setVolume({master, music, sfx, ambience})
 *   RM.audio.ready                      true once the sound effects are loaded
 *
 * How it plays sound
 *   http(s):  everything is fetched and decoded into AudioBuffers (Web Audio).
 *             Music / ambience loops are decoded lazily (compressed bytes are
 *             prefetched in the background after the SFX) and looped
 *             sample-accurately with loopStart / loopEnd, so loops are gapless.
 *             No media element ever gets a plain URL, so a CSP that only allows
 *             blob:/data: media is fine (if a loop cannot be decoded it falls
 *             back to an <audio> element fed with a blob: URL).
 *   file://:  fetch is not possible, so HTMLAudioElements with relative paths
 *             are used (small clone pools for SFX, element.volume for mixing,
 *             a timer keeps the loops looping).  These elements are never
 *             routed through Web Audio (that would be silent on file://).
 *
 * A play() issued while the AudioContext is still starting or the file is
 * still loading (e.g. right after init()) waits for it, but starts at most
 * 0.6 s late (otherwise it is dropped).  Important sounds load first.
 * Network hiccups are retried twice; a missing file is not.
 *
 * Loop files have the layout [0.1 s of loop end][loop][1 s of loop start];
 * the loop points are in the manifest below.  Missing files, decode errors or a browser
 * without Web Audio never break the game: calls just become silent no-ops.
 * Extras: has(name), stopSfx(), getVolume(), status(); set
 * window.RM_AUDIO_BASE (or RM.audio.basePath) when the page is not at the root.
 */
(function () {
  'use strict';
  var W = window;
  var RM = W.RM = W.RM || {};
  if (RM.audio && RM.audio.__rm) return;

  var MANIFEST = {
    sfx: {
      "all_runes": ["all_runes"],
      "banner": ["banner"],
      "blocks_respond": ["blocks_respond"],
      "bump": ["bump"],
      "crystal_glow": ["crystal_glow"],
      "energy": ["energy"],
      "fall": ["fall"],
      "gate_touch": ["gate_touch"],
      "hint": ["hint"],
      "jump": ["jump"],
      "land": ["land"],
      "match": ["match"],
      "respawn": ["respawn"],
      "rumble": ["rumble"],
      "rune_light": ["rune_light"],
      "slide": ["slide"],
      "step": ["step_1", "step_2", "step_3", "step_4"],
      "swap_invalid": ["swap_invalid"],
      "tile_drop": ["tile_drop_1", "tile_drop_2", "tile_drop_3"],
      "tile_flip": ["tile_flip_1", "tile_flip_2", "tile_flip_3"],
      "tile_select": ["tile_select"],
      "tile_swap": ["tile_swap"],
      "transition": ["transition"],
      "ui_click": ["ui_click"],
      "ui_start": ["ui_start"],
      "whoosh": ["whoosh"]
    },
    dur: {
      "all_runes": 2.05,
      "banner": 0.42,
      "blocks_respond": 1.55,
      "bump": 0.301,
      "crystal_glow": 4.0,
      "energy": 0.75,
      "fall": 1.679,
      "gate_touch": 1.1,
      "hint": 0.65,
      "jump": 0.401,
      "land": 0.349,
      "match": 0.95,
      "respawn": 0.95,
      "rumble": 2.5,
      "rune_light": 1.45,
      "slide": 0.95,
      "step": 0.2,
      "swap_invalid": 0.425,
      "tile_drop": 0.276,
      "tile_flip": 0.384,
      "tile_select": 0.12,
      "tile_swap": 0.38,
      "transition": 1.186,
      "ui_click": 0.1,
      "ui_start": 1.5,
      "whoosh": 0.45
    },
    maxVoices: {
      "crystal_glow": 2,
      "energy": 10,
      "hint": 3,
      "match": 4,
      "rumble": 2,
      "rune_light": 4,
      "step": 3,
      "tile_drop": 10,
      "tile_flip": 8,
      "tile_select": 4,
      "tile_swap": 4,
      "ui_click": 3,
      "whoosh": 3
    },
    gain: {},
    music: {
      "music_explore": {"duration": 58.7, "loopLength": 57.6, "loopStart": 0.1},
      "music_puzzle": {"duration": 61.1, "loopLength": 60.0, "loopStart": 0.1},
      "music_title": {"duration": 49.1, "loopLength": 48.0, "loopStart": 0.1}
    },
    amb: {
      "amb_jungle": {"duration": 46.1, "loopLength": 45.0, "loopStart": 0.1}
    }
  };

  var MUTE_KEY = 'rm_audio_muted';
  var MAX_VOICES = 32;          // simultaneous SFX voices (all sounds)
  var MAX_VOICES_EACH = 6;      // per sound name, unless manifest.maxVoices says otherwise
  var MAX_DECODED_LOOPS = 4;    // decoded music/ambience buffers kept in memory
  var ELEMENT_POOL = 4;         // <audio> clones per SFX file (file:// mode)

  var A = {
    __rm: true,
    ready: false,
    mode: 'none',             // 'webaudio' | 'element' | 'none' (read only)
    basePath: typeof W.RM_AUDIO_BASE === 'string' ? W.RM_AUDIO_BASE : '',
    prefetch: true,           // prefetch music/ambience bytes after the SFX (http only)
    manifest: MANIFEST
  };
  RM.audio = A;

  var vol = { master: 1, music: 0.5, sfx: 0.9, ambience: 0.45 };
  var muted = readMuted();
  var ctx = null;
  var bus = {};               // master, sfx, music, duck, amb (GainNodes)
  var initPromise = null;
  var started = false;
  var sfxBuf = {};            // file -> AudioBuffer | null
  var sfxEls = {};            // file -> [HTMLAudioElement] | null
  var voices = [];
  var recent = {};            // name -> recent start times (s)
  var lastPick = {};
  var warned = {};
  var loopBytes = {};         // name -> Promise<ArrayBuffer>
  var loopBuf = {};           // name -> {buf, used}
  var loopDecoding = {};      // name -> Promise<AudioBuffer>
  var blobUrls = {};          // 'kind/file' -> Promise<string>
  var tracks = { music: null, amb: null };
  var desired = { music: null, amb: null };
  var pending = { music: null, amb: null };
  var gainReq = { music: 1, amb: 1 };
  var live = [];              // all track objects still sounding (incl. fading out)
  var duckEl = { level: 1, start: 0, holdEnd: 0 };
  var duckWeb = { level: 1, holdEnd: 0 };
  var ticker = null;
  var unlocked = false;
  var pausedByHide = [];
  var sfxWait = {};           // file -> Promise resolved when that file is loaded (or failed)
  var runWaiters = [];        // plays waiting for the AudioContext to start running
  var MAX_LATE = 0.6;         // a sound requested while loading may start at most this late
  /* sounds the player hears first are loaded first */
  var PRIORITY = ['ui_start', 'ui_click', 'banner', 'transition', 'step', 'jump', 'land'];

  /* ------------------------------------------------------------ utils */
  function noop() {}
  function dbg(key, msg) {
    if (warned[key]) return;
    warned[key] = 1;
    try { console.debug('[RM.audio] ' + msg); } catch (e) { /* ignore */ }
  }
  function num(v, d) { v = +v; return isFinite(v) ? v : d; }
  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function perfNow() { return (W.performance && W.performance.now ? W.performance.now() : Date.now()) / 1000; }
  function isFileProtocol() { try { return W.location.protocol === 'file:'; } catch (e) { return false; } }
  function kindDir(kind) { return kind === 'music' ? 'music' : kind === 'amb' ? 'amb' : 'sfx'; }
  function fileUrl(kind, file) { return (A.basePath || '') + 'assets/audio/' + kindDir(kind) + '/' + file + '.mp3'; }
  function loopMeta(kind, name) {
    var t = kind === 'music' ? MANIFEST.music : MANIFEST.amb;
    return t && Object.prototype.hasOwnProperty.call(t, name) ? t[name] : null;
  }
  function sfxFiles() {
    var out = [], s = MANIFEST.sfx || {}, k, i;
    for (i = 0; i < PRIORITY.length; i++) if (s[PRIORITY[i]]) out = out.concat(s[PRIORITY[i]]);
    for (k in s) {
      if (Object.prototype.hasOwnProperty.call(s, k) && PRIORITY.indexOf(k) < 0) out = out.concat(s[k]);
    }
    return out;
  }
  function readMuted() {
    try { return W.localStorage.getItem(MUTE_KEY) === '1'; } catch (e) { return false; }
  }
  function saveMuted() {
    try { W.localStorage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch (e) { /* ignore */ }
  }

  function httpError(status) {
    var e = new Error('HTTP ' + status);
    e.status = status;
    return e;
  }

  function fetchOnce(url) {
    if (W.fetch) {
      return W.fetch(url).then(function (r) {
        if (!r.ok) throw httpError(r.status);
        return r.arrayBuffer();
      });
    }
    return new Promise(function (resolve, reject) {
      var x = new XMLHttpRequest();
      x.open('GET', url, true);
      x.responseType = 'arraybuffer';
      x.onload = function () {
        if (x.status === 200 || (x.status === 0 && x.response)) resolve(x.response);
        else reject(httpError(x.status));
      };
      x.onerror = function () { reject(new Error('network error')); };
      x.send();
    });
  }

  /* network hiccups (dropped connection, 5xx, 429) are retried twice;
     a missing file (404 ...) is not */
  function getBytes(url, tries) {
    tries = tries === undefined ? 2 : tries;
    return fetchOnce(url)['catch'](function (e) {
      var s = e && e.status;
      if (tries <= 0 || (s && s < 500 && s !== 429)) throw e;
      return new Promise(function (r) { setTimeout(r, tries === 2 ? 400 : 1500); }).then(function () {
        return getBytes(url, tries - 1);
      });
    });
  }

  function decode(ab) {
    return new Promise(function (resolve, reject) {
      var done = false;
      function ok(b) { if (!done) { done = true; resolve(b); } }
      function bad(e) { if (!done) { done = true; reject(e || new Error('decode error')); } }
      try {
        var p = ctx.decodeAudioData(ab, ok, bad);
        if (p && typeof p.then === 'function') p.then(ok, bad);
      } catch (e) { bad(e); }
    });
  }

  /* Source URL for an <audio> element: plain relative path on file://,
     otherwise a blob: URL of the fetched file (CSP friendly). */
  function elementSrc(kind, file) {
    var key = kind + '/' + file;
    if (blobUrls[key]) return blobUrls[key];
    var u = fileUrl(kind, file);
    var p;
    if (isFileProtocol() || !W.URL || !W.URL.createObjectURL || !W.Blob) {
      p = Promise.resolve(u);
    } else {
      p = getBytes(u).then(function (ab) {
        return W.URL.createObjectURL(new W.Blob([ab], { type: 'audio/mpeg' }));
      });
    }
    blobUrls[key] = p;
    p['catch'](function () { delete blobUrls[key]; });
    return p;
  }

  function setRate(el, rate) {
    try {
      el.preservesPitch = false;
      el.mozPreservesPitch = false;
      el.webkitPreservesPitch = false;
      el.playbackRate = rate;
    } catch (e) { /* ignore */ }
  }

  function safePlay(el) {
    try {
      var p = el.play();
      if (p && typeof p['catch'] === 'function') p['catch'](noop);
    } catch (e) { /* ignore */ }
  }

  /* --------------------------------------------------------- Web Audio graph */
  function makeGraph() {
    var AC = W.AudioContext || W.webkitAudioContext;
    if (!AC) return false;
    try { ctx = new AC(); } catch (e) { ctx = null; return false; }
    try {
      bus.master = ctx.createGain();
      bus.sfx = ctx.createGain();
      bus.music = ctx.createGain();
      bus.duck = ctx.createGain();
      bus.amb = ctx.createGain();
      bus.sfx.connect(bus.master);
      bus.music.connect(bus.duck);
      bus.duck.connect(bus.master);
      bus.amb.connect(bus.master);
      bus.master.connect(ctx.destination);
      var onState = function () {
        if (ctx.state !== 'running' || !runWaiters.length) return;
        var w = runWaiters;
        runWaiters = [];
        for (var i = 0; i < w.length; i++) { try { w[i](); } catch (e) { /* ignore */ } }
      };
      if (ctx.addEventListener) ctx.addEventListener('statechange', onState);
      else ctx.onstatechange = onState;
    } catch (e) {
      try { ctx.close(); } catch (e2) { /* ignore */ }
      ctx = null;
      return false;
    }
    return true;
  }

  function ramp(param, value, secs) {
    try {
      var t = ctx.currentTime;
      param.cancelScheduledValues(t);
      param.setValueAtTime(param.value, t);
      if (secs > 0) param.linearRampToValueAtTime(value, t + secs);
      else param.setValueAtTime(value, t);
    } catch (e) {
      try { param.value = value; } catch (e2) { /* ignore */ }
    }
  }

  /* (approximately) equal-power fade of a gain param from its current value
     to `to`: two linear segments through 0.707 at the midpoint.  Only ramps
     are used so a fade can always be interrupted by another one. */
  function fadeParam(param, to, secs) {
    var t = ctx.currentTime;
    var from = param.value;
    try {
      param.cancelScheduledValues(t);
      param.setValueAtTime(from, t);
      if (secs <= 0.02) { param.setValueAtTime(to, t); return; }
      var mid = to > from ? from + (to - from) * 0.707 : to + (from - to) * 0.707;
      param.linearRampToValueAtTime(mid, t + secs * 0.5);
      param.linearRampToValueAtTime(to, t + secs);
    } catch (e) {
      try { param.value = to; } catch (e2) { /* ignore */ }
    }
  }

  function applyVolumes(secs) {
    if (A.mode === 'webaudio' && ctx) {
      ramp(bus.master.gain, muted ? 0 : vol.master, secs);
      ramp(bus.sfx.gain, vol.sfx, secs);
      ramp(bus.music.gain, vol.music, secs);
      ramp(bus.amb.gain, vol.ambience, secs);
    }
    tick();
  }

  function resumeCtx() {
    if (!ctx || ctx.state === 'running' || ctx.state === 'closed') return;
    if (W.document && W.document.hidden) return;
    try {
      var p = ctx.resume();
      if (p && typeof p['catch'] === 'function') p['catch'](noop);
    } catch (e) { /* ignore */ }
  }

  /* ------------------------------------------------------------- SFX loading */
  function loadSfxWebAudio() {
    var files = sfxFiles(), next = 0, active = 0, left = files.length;
    var release = {};
    files.forEach(function (f) {
      sfxWait[f] = new Promise(function (r) { release[f] = r; });
    });
    return new Promise(function (resolve) {
      if (!left) { resolve(); return; }
      function pump() {
        while (active < 6 && next < files.length) {
          start(files[next++]);
        }
      }
      function start(f) {
        active++;
        getBytes(fileUrl('sfx', f)).then(decode).then(function (b) {
          sfxBuf[f] = b;
        }, function (e) {
          sfxBuf[f] = null;
          dbg('sfx:' + f, 'could not load sfx file ' + f + ' (' + (e && e.message ? e.message : e) + ')');
        }).then(function () {
          release[f]();
          active--;
          left--;
          if (left <= 0) resolve();
          else pump();
        });
      }
      pump();
    });
  }

  function sfxElement(f, src) {
    return new Promise(function (resolve) {
      var el, settled = false;
      function done() { if (!settled) { settled = true; resolve(); } }
      try {
        el = new W.Audio();
        el.preload = 'auto';
        el.addEventListener('canplaythrough', done);
        el.addEventListener('error', function () {
          sfxEls[f] = null;
          dbg('sfx:' + f, 'could not load sfx file ' + f);
          done();
        });
        el.src = src;
        sfxEls[f] = [el];
        try { el.load(); } catch (e) { /* ignore */ }
      } catch (e) {
        sfxEls[f] = null;
        done();
      }
      setTimeout(done, 6000);
    });
  }

  function loadSfxElements() {
    var files = sfxFiles();
    if (isFileProtocol()) {          // synchronous: plain relative paths
      return Promise.all(files.map(function (f) { return sfxElement(f, fileUrl('sfx', f)); }));
    }
    return Promise.all(files.map(function (f) {
      return elementSrc('sfx', f).then(function (src) {
        return sfxElement(f, src);
      }, function () { sfxEls[f] = null; });
    }));
  }

  /* --------------------------------------------------------------- SFX play */
  function pickFile(name, files) {
    if (files.length === 1) return files[0];
    var i = Math.floor(Math.random() * files.length);
    if (files[i] === lastPick[name]) {
      i = (i + 1 + Math.floor(Math.random() * (files.length - 1))) % files.length;
    }
    lastPick[name] = files[i];
    return files[i];
  }

  /* the same sound triggered many times at once (e.g. a cascade of tile drops)
     would just get louder and phasey: attenuate repeats within 30 ms */
  function retriggerGain(name, t) {
    var arr = recent[name] || (recent[name] = []);
    var k = 0;
    for (var i = 0; i < arr.length; i++) if (Math.abs(t - arr[i]) < 0.03) k++;
    arr.push(t);
    if (arr.length > 8) arr.shift();
    if (k >= 4) return 0;
    return 1 / (1 + 0.5 * k);
  }

  function trim(name) {
    var g = MANIFEST.gain && MANIFEST.gain[name];
    return typeof g === 'number' ? g : 1;
  }

  function removeVoice(v) {
    var i = voices.indexOf(v);
    if (i >= 0) voices.splice(i, 1);
  }

  function stopVoice(v) {
    removeVoice(v);
    try {
      var t = ctx.currentTime;
      v.gain.gain.cancelScheduledValues(t);
      v.gain.gain.setValueAtTime(v.gain.gain.value, t);
      v.gain.gain.linearRampToValueAtTime(0, t + 0.03);
      v.src.stop(t + 0.04);
    } catch (e) { /* ignore */ }
  }

  function limitVoices(name) {
    var maxEach = (MANIFEST.maxVoices && MANIFEST.maxVoices[name]) || MAX_VOICES_EACH;
    var same = [];
    for (var i = 0; i < voices.length; i++) if (voices[i].name === name) same.push(voices[i]);
    while (same.length > maxEach) stopVoice(same.shift());
    while (voices.length > MAX_VOICES) stopVoice(voices[0]);
  }

  /* a play() that had to wait (context starting, file still loading) keeps its
     original request time: it may start at most MAX_LATE seconds late, with
     its delay shortened by the time already waited */
  function later(o, flag) {
    var late = perfNow() - o.t0;
    if (late > MAX_LATE) return null;          // too late to still make sense: drop
    var o2 = { volume: o.volume, rate: o.rate, pan: o.pan, t0: o.t0, delay0: o.delay0,
               delay: Math.max(0, o.delay0 - late), wRun: o.wRun, wLoad: o.wLoad };
    o2[flag] = true;
    return o2;
  }

  function playWebAudio(name, files, o) {
    if (o.t0 === undefined) { o.t0 = perfNow(); o.delay0 = o.delay; }
    if (ctx.state !== 'running') {
      // the context starts asynchronously after init() / is suspended: wait a
      // moment for it instead of dropping the sound (never play stale sounds)
      resumeCtx();
      if (!o.wRun && runWaiters.length < 16) {
        runWaiters.push(function () {
          var o2 = later(o, 'wRun');
          if (o2) playWebAudio(name, files, o2);
        });
      }
      return;
    }
    var f = pickFile(name, files);
    var b = sfxBuf[f];
    if (b === undefined && sfxWait[f] && !o.wLoad) {   // still loading
      sfxWait[f].then(function () {
        var o2 = later(o, 'wLoad');
        if (o2) playWebAudio(name, [f], o2);
      });
      return;
    }
    if (!b) { dbg('nl:' + name, 'sfx "' + name + '" is not loaded (yet)'); return; }
    var t = ctx.currentTime + o.delay;
    var g = retriggerGain(name, t);
    if (g <= 0) return;
    var src = ctx.createBufferSource();
    src.buffer = b;
    if (o.rate !== 1) src.playbackRate.value = o.rate;
    var gain = ctx.createGain();
    gain.gain.value = o.volume * g * trim(name);
    src.connect(gain);
    var out = gain;
    if (o.pan && ctx.createStereoPanner) {
      var p = ctx.createStereoPanner();
      p.pan.value = o.pan;
      gain.connect(p);
      out = p;
    }
    out.connect(bus.sfx);
    var v = { name: name, src: src, gain: gain };
    voices.push(v);
    src.onended = function () {
      removeVoice(v);
      try { out.disconnect(); } catch (e) { /* ignore */ }
    };
    src.start(t);
    limitVoices(name);
  }

  function playElement(name, files, o) {
    var f = pickFile(name, files);
    var pool = sfxEls[f];
    if (!pool || !pool.length) { dbg('nl:' + name, 'sfx "' + name + '" is not loaded'); return; }
    function go() {
      if (muted) return;
      var g = retriggerGain(name, perfNow());
      if (g <= 0) return;
      var el = null, i;
      for (i = 0; i < pool.length; i++) {
        if (pool[i].paused || pool[i].ended) { el = pool[i]; break; }
      }
      if (!el) {
        if (pool.length < ELEMENT_POOL) {
          el = pool[0].cloneNode(false);
          el.preload = 'auto';
          pool.push(el);
        } else {
          el = pool.shift();
          pool.push(el);
        }
      }
      try { el.pause(); el.currentTime = 0; } catch (e) { /* ignore */ }
      el.volume = clamp(o.volume * g * trim(name) * vol.sfx * vol.master, 0, 1);
      setRate(el, o.rate);
      safePlay(el);
    }
    if (o.delay > 0) setTimeout(go, o.delay * 1000);
    else go();
  }

  /* ----------------------------------------------------------- music / amb */
  function busFor(kind) { return kind === 'music' ? bus.music : bus.amb; }
  function volFor(kind) { return kind === 'music' ? vol.music : vol.ambience; }
  function isLive(name) {
    for (var i = 0; i < live.length; i++) if (live[i].name === name) return true;
    return false;
  }
  function removeLive(tr) {
    var i = live.indexOf(tr);
    if (i >= 0) live.splice(i, 1);
  }

  function fetchLoop(kind, name) {
    if (!loopBytes[name]) {
      var p = getBytes(fileUrl(kind, name));
      loopBytes[name] = p;
      p['catch'](function () { delete loopBytes[name]; });
    }
    return loopBytes[name];
  }

  function evictLoops() {
    var names = Object.keys(loopBuf);
    if (names.length <= MAX_DECODED_LOOPS) return;
    names.sort(function (a, b) { return loopBuf[a].used - loopBuf[b].used; });
    for (var i = 0; i < names.length && Object.keys(loopBuf).length > MAX_DECODED_LOOPS; i++) {
      if (!isLive(names[i]) && names[i] !== pending.music && names[i] !== pending.amb) delete loopBuf[names[i]];
    }
  }

  function loopBuffer(kind, name) {
    var c = loopBuf[name];
    if (c) { c.used = Date.now(); return Promise.resolve(c.buf); }
    if (loopDecoding[name]) return loopDecoding[name];
    var p = fetchLoop(kind, name).then(function (ab) {
      return decode(ab.slice(0));       // keep the compressed copy for later
    }).then(function (b) {
      delete loopDecoding[name];
      loopBuf[name] = { buf: b, used: Date.now() };
      evictLoops();
      return b;
    }, function (e) {
      delete loopDecoding[name];
      throw e;
    });
    loopDecoding[name] = p;
    return p;
  }

  /* resolve something playable for a loop: {type:'buffer', buf} | {type:'media'|'element', src} */
  function obtainLoop(kind, name) {
    if (A.mode === 'webaudio') {
      return loopBuffer(kind, name).then(function (b) {
        return { type: 'buffer', buf: b };
      }, function (e) {
        if (e && e.status) throw e;     // missing file: a media element will not help
        dbg('dec:' + name, 'decoding ' + name + ' failed (' + (e && e.message ? e.message : e) + '), using a media element');
        return elementSrc(kind, name).then(function (src) { return { type: 'media', src: src }; });
      });
    }
    return elementSrc(kind, name).then(function (src) { return { type: 'element', src: src }; });
  }

  function startTrack(kind, name, res, fade, g) {
    var m = loopMeta(kind, name);
    var tr = { kind: kind, name: name, type: res.type, meta: m, gainMul: g, stopping: false };
    if (res.type === 'buffer') {
      var src = ctx.createBufferSource();
      src.buffer = res.buf;
      src.loop = true;
      var ls = Math.min(m.loopStart, res.buf.duration - 0.05);
      var le = Math.min(m.loopStart + m.loopLength, res.buf.duration);
      src.loopStart = ls;
      src.loopEnd = le;
      var gn = ctx.createGain();
      gn.gain.value = 0;
      src.connect(gn);
      gn.connect(busFor(kind));
      src.start(ctx.currentTime, ls);
      fadeParam(gn.gain, g, fade);
      tr.src = src;
      tr.gn = gn;
    } else {
      var el = new W.Audio();
      el.preload = 'auto';
      el.loop = true;                   // safety net if the loop timer is late
      el.src = res.src;
      tr.el = el;
      var seek = function () {
        try { if (el.currentTime < m.loopStart) el.currentTime = m.loopStart; } catch (e) { /* ignore */ }
      };
      el.addEventListener('loadedmetadata', seek);
      seek();
      if (res.type === 'media') {       // http fallback: through Web Audio
        try {
          var node = ctx.createMediaElementSource(el);
          var gm = ctx.createGain();
          gm.gain.value = 0;
          node.connect(gm);
          gm.connect(busFor(kind));
          fadeParam(gm.gain, g, fade);
          tr.gn = gm;
          tr.node = node;
        } catch (e) {
          tr.type = 'element';
        }
      }
      if (tr.type === 'element') {
        el.volume = 0;
        tr.fadeFrom = 0;
        tr.fadeTo = 1;
        tr.fadeStart = perfNow();
        tr.fadeDur = fade;
      }
      safePlay(el);
      ensureTicker();
    }
    live.push(tr);
    return tr;
  }

  function stopTrack(tr, fade) {
    if (!tr || tr.stopping) return;
    tr.stopping = true;
    if (tr.type === 'element') {
      tr.fadeFrom = fadeValue(tr, perfNow());
      tr.fadeTo = 0;
      tr.fadeStart = perfNow();
      tr.fadeDur = fade;
      tr.stopAt = perfNow() + fade + 0.05;
      ensureTicker();
      return;
    }
    try { fadeParam(tr.gn.gain, 0, fade); } catch (e) { /* ignore */ }
    setTimeout(function () {
      try { if (tr.src) tr.src.stop(); } catch (e) { /* ignore */ }
      try { if (tr.el) { tr.el.pause(); tr.el.removeAttribute('src'); tr.el.load(); } } catch (e) { /* ignore */ }
      try { tr.gn.disconnect(); } catch (e) { /* ignore */ }
      removeLive(tr);
      evictLoops();
    }, (fade + 0.1) * 1000);
  }

  function switchTrack(kind, name, fade) {
    if (!name) {
      pending[kind] = null;
      stopTrack(tracks[kind], fade);
      tracks[kind] = null;
      return;
    }
    if (tracks[kind] && tracks[kind].name === name && !tracks[kind].stopping) return;
    pending[kind] = name;
    obtainLoop(kind, name).then(function (res) {
      if (desired[kind] !== name || pending[kind] !== name) return;   // superseded meanwhile
      pending[kind] = null;
      stopTrack(tracks[kind], fade);
      tracks[kind] = startTrack(kind, name, res, fade, gainReq[kind]);
    })['catch'](function (e) {
      if (pending[kind] === name) pending[kind] = null;
      dbg('loop:' + name, 'cannot play ' + name + ' (' + (e && e.message ? e.message : e) + ')');
    });
  }

  function requestTrack(kind, name, opts, defFade) {
    opts = opts || {};
    var fade = Math.max(0, num(opts.fade, defFade));
    name = name || null;
    if (name && !loopMeta(kind, name)) {
      dbg('unk-' + kind + ':' + name, 'unknown ' + (kind === 'amb' ? 'ambience' : 'music') + ' "' + name + '"');
      return;
    }
    var g = clamp(num(opts.volume, 1), 0, 2);
    if (desired[kind] === name && name) {
      var cur = tracks[kind];
      if (cur && cur.name === name && !cur.stopping) {
        if (g !== gainReq[kind]) {     // same track, new volume
          gainReq[kind] = g;
          cur.gainMul = g;
          if (cur.gn) fadeParam(cur.gn.gain, g, 0.3);
        }
        return;
      }
      if (pending[kind] === name) return;
    }
    desired[kind] = name;
    gainReq[kind] = g;
    if (!started) return;              // applied when init() runs
    switchTrack(kind, name, fade);
  }

  /* ------------------------------------------- element-mode ticker (fades, loops, duck) */
  function fadeValue(tr, t) {
    if (tr.fadeDur === undefined) return 1;
    var k = tr.fadeDur > 0 ? clamp((t - tr.fadeStart) / tr.fadeDur, 0, 1) : 1;
    var w = tr.fadeTo > tr.fadeFrom ? Math.sin(k * Math.PI / 2) : Math.cos((1 - k) * Math.PI / 2);
    return tr.fadeFrom + (tr.fadeTo - tr.fadeFrom) * w;
  }

  function duckValue(t) {
    if (t >= duckEl.holdEnd + 0.6 || duckEl.level >= 1) return 1;
    if (t < duckEl.start + 0.08) {
      return 1 + (duckEl.level - 1) * clamp((t - duckEl.start) / 0.08, 0, 1);
    }
    if (t <= duckEl.holdEnd) return duckEl.level;
    return duckEl.level + (1 - duckEl.level) * clamp((t - duckEl.holdEnd) / 0.6, 0, 1);
  }

  function tick() {
    var t = perfNow();
    var busy = false;
    for (var i = live.length - 1; i >= 0; i--) {
      var tr = live[i];
      if (!tr.el) continue;
      busy = true;
      var m = tr.meta, el = tr.el;
      try {
        if (m && el.currentTime >= m.loopStart + m.loopLength) el.currentTime -= m.loopLength;
      } catch (e) { /* ignore */ }
      if (tr.type === 'element') {
        var v = fadeValue(tr, t) * tr.gainMul * volFor(tr.kind) * vol.master *
          (tr.kind === 'music' ? duckValue(t) : 1) * (muted ? 0 : 1);
        try { el.volume = clamp(v, 0, 1); } catch (e) { /* ignore */ }
        if (tr.stopping && t >= tr.stopAt) {
          try { el.pause(); el.removeAttribute('src'); el.load(); } catch (e) { /* ignore */ }
          live.splice(i, 1);
        }
      }
    }
    if (!busy && ticker) {
      clearInterval(ticker);
      ticker = null;
    }
  }

  function ensureTicker() {
    if (!ticker) ticker = setInterval(tick, 40);
  }

  /* --------------------------------------------------- page visibility & gestures */
  function onVisibility() {
    var hidden = W.document && W.document.hidden;
    var i;
    if (hidden) {
      if (ctx && ctx.state === 'running') {
        try { ctx.suspend(); } catch (e) { /* ignore */ }
      }
      pausedByHide = [];
      for (i = 0; i < live.length; i++) {
        var el = live[i].el;
        if (el && !el.paused) {
          try { el.pause(); } catch (e) { /* ignore */ }
          pausedByHide.push(el);
        }
      }
    } else {
      resumeCtx();
      for (i = 0; i < pausedByHide.length; i++) safePlay(pausedByHide[i]);
      pausedByHide = [];
    }
  }

  function onGesture() {
    if (W.document && W.document.hidden) return;
    if (ctx) {
      resumeCtx();
      if (!unlocked) {          // iOS: play a silent buffer inside the gesture
        unlocked = true;
        try {
          var b = ctx.createBuffer(1, 1, 22050);
          var s = ctx.createBufferSource();
          s.buffer = b;
          s.connect(ctx.destination);
          s.start(0);
        } catch (e) { /* ignore */ }
      }
    }
    for (var i = 0; i < live.length; i++) {   // autoplay-blocked loops
      var tr = live[i];
      if (tr.el && tr.el.paused && !tr.stopping) safePlay(tr.el);
    }
  }

  function installListeners() {
    try {
      W.document.addEventListener('visibilitychange', onVisibility);
      var evs = ['pointerdown', 'touchstart', 'touchend', 'mousedown', 'keydown'];
      for (var i = 0; i < evs.length; i++) W.addEventListener(evs[i], onGesture, true);
    } catch (e) { /* ignore */ }
  }

  function prefetchLoops() {
    if (!A.prefetch || A.mode !== 'webaudio') return;
    var list = [];
    var k;
    for (k in MANIFEST.music) if (Object.prototype.hasOwnProperty.call(MANIFEST.music, k)) list.push(['music', k]);
    for (k in MANIFEST.amb) if (Object.prototype.hasOwnProperty.call(MANIFEST.amb, k)) list.push(['amb', k]);
    var i = 0;
    (function next() {
      if (i >= list.length) return;
      var it = list[i++];
      fetchLoop(it[0], it[1]).then(next, next);
    })();
  }

  /* ------------------------------------------------------------- public API */
  A.init = function () {
    if (initPromise) { resumeCtx(); return initPromise; }
    initPromise = new Promise(function (resolve) {
      try {
        var web = !isFileProtocol() && makeGraph();
        A.mode = web ? 'webaudio' : (W.Audio ? 'element' : 'none');
        installListeners();
        started = A.mode !== 'none';
        if (!started) { A.ready = true; resolve(false); return; }
        applyVolumes(0);
        resumeCtx();
        if (desired.music) switchTrack('music', desired.music, 1.5);
        if (desired.amb) switchTrack('amb', desired.amb, 2);
        (web ? loadSfxWebAudio() : loadSfxElements()).then(function () {
          A.ready = true;
          resolve(true);
          setTimeout(prefetchLoops, 1500);
        }, function () {
          A.ready = true;
          resolve(false);
        });
      } catch (e) {
        dbg('init', 'audio disabled: ' + e);
        A.ready = true;
        resolve(false);
      }
    });
    return initPromise;
  };

  A.play = function (name, opts) {
    try {
      var files = MANIFEST.sfx && Object.prototype.hasOwnProperty.call(MANIFEST.sfx, name) ? MANIFEST.sfx[name] : null;
      if (!files) { dbg('unk-sfx:' + name, 'unknown sfx "' + name + '"'); return; }
      if (!started) { dbg('noinit', 'play() before init(): ignored'); return; }
      if (muted) return;
      opts = opts || {};
      var o = {
        volume: clamp(num(opts.volume, 1), 0, 4),
        rate: clamp(num(opts.rate, 1), 0.25, 4),
        pan: clamp(num(opts.pan, 0), -1, 1),
        delay: Math.max(0, num(opts.delay, 0))
      };
      if (A.mode === 'webaudio') playWebAudio(name, files, o);
      else if (A.mode === 'element') playElement(name, files, o);
    } catch (e) {
      dbg('play-ex', 'play() error: ' + e);
    }
  };

  A.music = function (name, opts) {
    try { requestTrack('music', name, opts, 1.5); } catch (e) { dbg('music-ex', 'music() error: ' + e); }
  };

  A.ambience = function (name, opts) {
    try { requestTrack('amb', name, opts, 2); } catch (e) { dbg('amb-ex', 'ambience() error: ' + e); }
  };

  A.duck = function (level, seconds) {
    try {
      level = clamp(num(level, 0.35), 0, 1);
      seconds = Math.max(0, num(seconds, 1.5));
      if (A.mode === 'webaudio' && ctx) {
        var t = ctx.currentTime;
        var holdEnd = t + 0.08 + seconds;
        if (duckWeb.holdEnd > t) {                 // overlapping ducks: deepest, longest
          level = Math.min(level, duckWeb.level);
          holdEnd = Math.max(holdEnd, duckWeb.holdEnd);
        }
        duckWeb = { level: level, holdEnd: holdEnd };
        var p = bus.duck.gain;
        p.cancelScheduledValues(t);
        p.setValueAtTime(p.value, t);
        p.linearRampToValueAtTime(level, t + 0.08);
        p.setValueAtTime(level, holdEnd);
        p.linearRampToValueAtTime(1, holdEnd + 0.6);
      } else {
        var n = perfNow();
        var already = duckValue(n) < 1;
        var he = n + 0.08 + seconds;
        if (duckEl.holdEnd > n) {
          level = Math.min(level, duckEl.level);
          he = Math.max(he, duckEl.holdEnd);
        }
        duckEl = { level: level, start: already ? n - 0.08 : n, holdEnd: he };
        if (live.length) ensureTicker();
      }
    } catch (e) {
      dbg('duck-ex', 'duck() error: ' + e);
    }
  };

  A.setMuted = function (m) {
    try {
      muted = !!m;
      saveMuted();
      applyVolumes(0.05);
      if (muted && A.mode === 'element') A.stopSfx();
    } catch (e) { /* ignore */ }
    return muted;
  };

  A.toggleMute = function () { return A.setMuted(!muted); };

  A.isMuted = function () { return muted; };

  A.setVolume = function (o) {
    try {
      o = o || {};
      var keys = ['master', 'music', 'sfx', 'ambience'];
      for (var i = 0; i < keys.length; i++) {
        var k = keys[i];
        if (o[k] !== undefined && o[k] !== null) vol[k] = clamp(num(o[k], vol[k]), 0, 1);
      }
      applyVolumes(0.05);
    } catch (e) { /* ignore */ }
  };

  A.getVolume = function () {
    return { master: vol.master, music: vol.music, sfx: vol.sfx, ambience: vol.ambience };
  };

  /* true if the name exists in the manifest (sfx, music or ambience) */
  A.has = function (name) {
    return !!((MANIFEST.sfx && MANIFEST.sfx[name]) || loopMeta('music', name) || loopMeta('amb', name));
  };

  /* stop every sound effect that is currently playing */
  A.stopSfx = function () {
    try {
      if (A.mode === 'webaudio') {
        while (voices.length) stopVoice(voices[0]);
      } else {
        for (var f in sfxEls) {
          var pool = sfxEls[f];
          if (!pool) continue;
          for (var i = 0; i < pool.length; i++) { try { pool[i].pause(); } catch (e) { /* ignore */ } }
        }
      }
    } catch (e) { /* ignore */ }
  };

  /* diagnostics */
  A.status = function () {
    var files = sfxFiles(), ok = 0, failed = [];
    for (var i = 0; i < files.length; i++) {
      var f = files[i];
      var good = A.mode === 'webaudio' ? !!sfxBuf[f] : !!sfxEls[f];
      if (good) ok++;
      else failed.push(f);
    }
    return {
      mode: A.mode,
      ready: A.ready,
      state: ctx ? ctx.state : 'n/a',
      sfxFiles: files.length,
      sfxLoaded: ok,
      sfxFailed: failed,
      music: tracks.music ? tracks.music.name : null,
      ambience: tracks.amb ? tracks.amb.name : null,
      voices: voices.length,
      decodedLoops: Object.keys(loopBuf),
      muted: muted,
      volume: A.getVolume()
    };
  };

  /* shared with js/voice.js: the voiceover plays through the same context and
     master bus (so mute and visibility handling apply) and uses the same loader */
  A._shared = function () {
    return { ctx: ctx, master: bus.master, mode: A.mode, started: started, file: isFileProtocol(),
             getBytes: getBytes, decode: decode, resume: resumeCtx };
  };
})();
