/* Rune Match: the spoken lines, by key (claude/skills/localization_skill.md). The words of a key are in
   locales/locales.json, its clip is assets/VO/<lang>/<key>.webm, and js/voice_data.js (made by
   tools/voice/build_voice.py) knows how long the clip is, when each word starts and how loud it is from
   moment to moment.

   The game (js/hud.js):
     speak(key, { after })   speak a line; after: once the lines being said are over. Returns how many seconds
                             from now it is over, 0 when nothing can be heard (no clip, sound off).
   The lesson (js/learn/lesson.js), one line at a time:
     say(key)       the promise resolves when the line is over (never, if another cuts it off)
     at(n, early)   resolves at the n-th mark | of the line being said: what the voice names there lights up, or comes.
                    early: so many seconds before the word
     over()         resolves when the line is over (at once if there is none)
   Both:
     stop(), pause(on), mute(on), level(), soon([keys]), start()

   A line without a clip takes the time it takes to read, so the lesson runs the same way in silence. On a web
   server the clips play through the game's audio context; opened from disk, through one <audio> element. */
(function () {
  'use strict';
  var RM = window.RM, V = RM.voice = {}, DATA = RM.VOICE || {};
  var RATE = 30;                        // loudness values in a second
  var FIRST = 'meetHero';               // the first line of the game
  var line = null, queue = [], waiting = [], muted = false, bus = null, bufs = {}, player = null, off = /[?&]novoice\b/.test(location.search);

  /* What is said: the words of a line without the marks for the eye and for the time (see tools/README.md). */
  function words(text) {
    return String(text).replace(/[{}*]/g, '').replace(/[|~]/g, ' ').toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/\u2212/g, '-').replace(/[.,!?;:\u2026"]/g, '').split(/\s+/).filter(Boolean);
  }
  function data(key) { var d = DATA[I18n.getLang()] || DATA.en || {}; return off ? null : d[key] || null; }
  V.has = function (key) { return !!data(key); };
  /* How long a line takes to read, in seconds. */
  V.reading = function (key) { return Math.max(1.9, words(I18n.spoken(key)).length * 0.36 + 0.7); };

  function io() { try { return RM.audio._shared(); } catch (e) { return null; } }
  function sounds() { var sh = io(); return sh && sh.started && sh.mode !== 'none' ? sh : null; }
  function load(key) {
    var sh = io(), url = I18n.voice(key);
    if (!sh || !sh.ctx || sh.mode !== 'webaudio') return Promise.resolve(null);
    if (!bufs[url]) bufs[url] = sh.getBytes(url).then(function (b) { return sh.decode(b.slice(0)); })['catch'](function () { delete bufs[url]; return null; });
    return bufs[url];
  }
  /* Fetch the lines that come next, so that none starts late. */
  V.soon = function (keys) { keys.forEach(function (k) { if (k && data(k)) load(k); }); };
  /* In the player's first tap: wake the sound up. (Some browsers only let a page play what a tap has started, so the
     one player of the file:// case is started here, unheard.) */
  V.start = function () {
    var sh = io();
    if (sh && sh.resume) { try { sh.resume(); } catch (e) { /* ignore */ } }
    if (sh && sh.mode === 'element' && !player && data(FIRST)) {
      player = new window.Audio(); player.muted = true;
      I18n.say(FIRST, { el: player, onplaying: function () { if (!line) player.pause(); player.muted = muted; } });
    }
  };

  /* ---------------- playing ---------------- */
  function play(l) {
    var sh = sounds();
    if (!l.d || !sh) { l.free = true; return; }
    l.free = false; l.held = 0;
    if (sh.mode === 'webaudio') {
      load(l.key).then(function (b) {
        if (line !== l) return;
        if (!b) { l.free = true; return; }
        l.buf = b; if (!l.stopped) source(l, sh);
      });
    } else {
      player = player || new window.Audio();
      player.muted = muted;
      l.el = I18n.say(l.key, { el: player, onerror: function () { l.free = true; } });
    }
  }
  function source(l, sh) {
    var c = sh.ctx, s = c.createBufferSource(), g = c.createGain();
    if (!bus || bus.context !== c) { bus = c.createGain(); bus.connect(sh.master); }
    s.buffer = l.buf; s.connect(g); g.connect(bus); s.start(0, l.pos);
    l.src = s; l.gain = g; l.t0 = c.currentTime - l.pos; l.ctx = c;
  }
  function silence(l, fade) {
    if (l.src) {
      try { var t = l.ctx.currentTime; l.gain.gain.setValueAtTime(1, t); l.gain.gain.linearRampToValueAtTime(0, t + fade); l.src.stop(t + fade + 0.02); } catch (e) { /* ignore */ }
      l.src = null;
    }
    if (l.el) { try { l.el.pause(); } catch (e) { /* ignore */ } }
  }
  function begin(key, res) {
    var d = data(key), l = line = { key: key, words: words(I18n.spoken(key)), d: d, dur: d ? d.d : V.reading(key), pos: 0, free: !d, res: res || null };
    if (d) play(l);
    if (!l.free) RM.duck(0.42, l.dur + 0.2);
    return l;
  }

  V.speak = function (key, o) {
    var d = data(key);
    if (!d || muted || !sounds()) return 0;
    if (o && o.after && line) {
      var left = Math.max(0, line.dur - line.pos);
      queue.forEach(function (k) { left += data(k).d; });
      queue.push(key);
      return left + d.d;
    }
    V.stop(); begin(key);
    return d.d;
  };
  V.say = function (key) { V.stop(); return new Promise(function (res) { begin(key, res); }); };
  V.stop = function () { queue = []; waiting = []; if (line) { silence(line, 0.07); line = null; } };
  V.pause = function (on) {
    var l = line, sh = io();
    if (!l) return;
    l.stopped = on;
    if (on) { silence(l, 0.05); return; }
    if (l.buf) source(l, sh); else if (l.el && !l.free) l.el.play();
  };
  V.mute = function (on) { muted = on; if (player) player.muted = on; };

  /* ---------------- where in the line ---------------- */
  V.speaking = function () { return line ? line.key : null; };
  V.pos = function () { return line ? line.pos : 0; };
  /* When word i of the line starts, in seconds. */
  function starts(l, i) {
    if (l.d && l.d.w && l.d.w[i] !== undefined) return l.d.w[i];
    var all = l.words.join(' ').length, before = l.words.slice(0, i).join(' ').length;
    return l.dur * 0.94 * before / Math.max(1, all);
  }
  V.at = function (n, early) {
    var l = line, parts = l ? I18n.spoken(l.key).split('|') : [];
    if (!l) return Promise.resolve();
    if (parts.length <= n) { if (RM.CONFIG.debug) console.error('"' + l.key + '" has no mark ' + n); return Promise.resolve(); }
    var t = Math.max(0, starts(l, words(parts.slice(0, n).join(' ')).length) - (early === undefined ? 0.06 : early));
    return new Promise(function (res) { waiting.push({ l: l, t: t, res: res }); });
  };
  V.over = function () { var l = line; return l ? new Promise(function (res) { waiting.push({ l: l, t: l.dur, res: res }); }) : Promise.resolve(); };

  /* Every frame, on the story's clock. */
  V.update = function (dt) {
    var l = line;
    if (!l || l.stopped) return;
    if (l.free) l.pos += dt;
    else if (l.src) l.pos = Math.max(l.pos, l.ctx.currentTime - l.t0);
    else if (l.el) l.pos = Math.max(l.pos, l.el.currentTime);
    if (!l.free && l.pos < 0.01) { l.held = (l.held || 0) + dt; if (l.held > 1.6) l.free = true; }      // the clip does not come: go on in silence
    waiting = waiting.filter(function (w) {
      if (w.l !== l) return false;
      if (l.pos < w.t) return true;
      w.res(); return false;
    });
    if (l.pos < l.dur || line !== l) return;
    line = null; waiting = waiting.filter(function (w) { return w.l !== l; });
    if (l.res) l.res();
    if (!line && queue.length) begin(queue.shift());
  };
  /* How far the mouth of the stone face is open, 0 to 1. */
  V.level = function () {
    var l = line;
    if (!l || l.stopped) return 0;
    if (l.d && l.d.m) { var c = l.d.m.charAt(Math.floor(l.pos * RATE)); return c ? parseInt(c, 36) / 35 : 0; }
    return l.pos > l.dur - 0.25 ? 0 : 0.42 + 0.4 * Math.sin(l.pos * 17) * Math.sin(l.pos * 6.3 + 1);
  };
})();
