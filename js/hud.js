/* Rune Match: the on-screen layer of the game. The temple-tablet banner, the chamber name and progress
   gems, the on-screen controls, the question tablet over the gate, captions, fades, the start screen
   and the buttons at the end. Every line is a key of locales/locales.json. */
(function () {
  'use strict';
  var RM = window.RM, U = RM.util;
  var H = RM.hud = {};
  var $ = function (id) { return document.getElementById(id); };
  var queue = Promise.resolve();
  var shownAt = 0, minHold = 0, bannerGen = 0;

  H.init = function () {
    H.el = {
      banner: $('banner'), bannerText: $('bannerText'), chip: $('chip'), chipLevel: $('chipLevel'), chipName: $('chipName'), nodes: $('nodes'),
      stick: $('stick'), btnJump: $('btnJump'), btnSlide: $('btnSlide'),
      pz: $('pz'), shade: $('pzShade'), ask: $('pzAsk'), text: $('pzText'),
      caption: $('caption'), fade: $('fade'), start: $('start'), end: $('end'), loading: $('loading'), loadBar: $('loadBar'), loadText: $('loadText'),
      mute: $('muteBtn'), skip: $('skipBtn')
    };
    H.controls([]);
  };

  function now() { return performance.now() / 1000; }
  function holdLeft() { return Math.max(0, minHold - (now() - shownAt)); }
  function pause(sec) { return new Promise(function (res) { setTimeout(res, sec * 1000); }); }

  /* Queue a line (its key). It stays at least `hold` seconds before the next one replaces it. Lines go
     to the banner; while the gate's board is in view they all go to the question tablet instead.
     o.title big; o.good a match; o.door the gate itself is speaking; o.voice false: not read out.
     Returns a promise that resolves once the line is showing. */
  var sayGen = 0;
  H.say = function (key, o) {
    o = o || {};
    var hold = o.hold === undefined ? 1.6 : o.hold, g = sayGen;
    queue = queue.then(function () { return pause(holdLeft()); }).then(function () {
      if (g !== sayGen) return;
      var v = show(key, o);
      shownAt = now(); minHold = Math.max(hold, v);
    });
    return queue;
  };
  H.sayNow = function (key, o) {
    sayGen++;
    queue = Promise.resolve();
    minHold = 0;
    var v = show(key, o || {});
    shownAt = now(); minHold = Math.max((o && o.hold) || 0, v);
    return Promise.resolve();
  };
  /* Voiceover (js/voice.js): the line is spoken, and the next line waits until the voice has
     finished, plus a breath. Returns that time in seconds, 0 when nothing is said (no clip for
     this key, sound off, or o.voice === false). */
  function speak(key, o) {
    try { return RM.voice ? RM.voice.speak(key, o) : 0; } catch (e) { return 0; }
  }
  function spoken(v) { return v > 0 ? v + 0.25 : 0; }

  /* A line with its arrows drawn as the keys to press, or as the tablet to tap on a touch screen. */
  function fill(el, text) {
    el.textContent = '';
    String(text).replace(/\|/g, '').split(/([\u2190\u2191\u2192\u2193])/).forEach(function (part) {      // (| marks a moment for the voice: js/voice.js)
      if (!part) return;
      if (!/^[\u2190-\u2193]$/.test(part)) {
        // what a line is about stands out: *so* in locales.json
        part.split('*').forEach(function (w, i) {
          if (!w) return;
          var n = i % 2 ? document.createElement('em') : document.createTextNode(w);
          if (i % 2) n.textContent = w;
          el.appendChild(n);
        });
        return;
      }
      var k = document.createElement('span'), fig = part === '\u2191' ? 'figJump' : part === '\u2193' ? 'figSlide' : null;
      k.className = 'key';
      if (RM.input && RM.input.touch && fig && $(fig)) {
        k.className = 'key fig';
        k.innerHTML = '<svg viewBox="0 0 100 100"><path d="' + $(fig).getAttribute('d') + '"/></svg>';
      } else k.textContent = part;
      el.appendChild(k);
    });
  }

  function show(key, o) {
    var gen = ++bannerGen, b = H.el.banner, text = T(key);
    if (H.pzOn) {
      var a = H.el.ask;
      b.classList.remove('in');
      fill(H.el.text, text);
      a.classList.toggle('good', !!o.good);
      fitAsk();
      a.classList.remove('new'); void a.offsetWidth; a.classList.add('new', 'in');
      H.askText = key;
    } else {
      b.classList.remove('in');
      b.classList.toggle('title', !!o.title); b.classList.toggle('good', !!o.good); b.classList.toggle('door', !!o.door);
      void b.offsetWidth;
      fill(H.el.bannerText, text);
      b.classList.add('in');
      b.setAttribute('aria-hidden', 'false');
      if (o.autoHide) setTimeout(function () { if (gen === bannerGen) H.hideBanner(); }, o.autoHide * 1000);
    }
    if (!o.quiet) RM.sfx('banner', { volume: 0.25 });
    return o.voice === false ? 0 : spoken(speak(key));
  }
  H.hideBanner = function () {
    queue = queue.then(function () { return pause(holdLeft()); })
      .then(function () { bannerGen++; H.el.banner.classList.remove('in'); H.el.banner.setAttribute('aria-hidden', 'true'); minHold = 0; });
    return queue;
  };
  H.hideBannerNow = function () { sayGen++; queue = Promise.resolve(); minHold = 0; bannerGen++; H.el.banner.classList.remove('in'); };
  /* Resolves when every queued line has been shown and held. */
  H.settled = function () { return queue.then(function () { return pause(holdLeft()); }); };

  /* On-screen controls: the slider (bottom left) shows whenever the explorer can move. Jump and
     Slide (bottom right) first pop in when they are taught, then stay for the rest of the run.
     The control a line is about pulses (`highlight`). An empty list hides them all. */
  var learned = {};
  H.controls = function (list, highlight) {
    var e = H.el, move = list.indexOf('move') >= 0;
    list.forEach(function (k) { learned[k] = true; });
    e.stick.classList.toggle('on', move);
    e.btnJump.classList.toggle('on', move && !!learned.jump);
    e.btnSlide.classList.toggle('on', move && !!learned.slide);
    [['move', e.stick], ['jump', e.btnJump], ['slide', e.btnSlide]].forEach(function (p) { p[1].classList.toggle('hl', highlight === p[0]); });
    if (!move && RM.input.release) RM.input.release();
  };
  H.forgetControls = function () { learned = {}; };

  /* Which chamber: "Level 1 / Temple Entrance" and a row of gems with ticks for finished ones. */
  H.chip = function (name, index, total) {
    H.el.chipLevel.textContent = T('chipLevel', { n: index + 1 });
    H.el.chipName.textContent = T(name);
    var html = '';
    for (var i = 0; i < total; i++) html += (i ? '<u class="' + (i <= index ? 'done' : '') + '"></u>' : '') + '<i class="' + (i < index ? 'done' : i === index ? 'now' : '') + '"></i>';
    H.el.nodes.innerHTML = html;
    H.el.chip.classList.add('in'); H.el.nodes.classList.add('in');
  };
  H.hideChip = function () { H.el.chip.classList.remove('in'); H.el.nodes.classList.remove('in'); };

  /* ---------------- the puzzle layout ---------------- */
  /* The question tablet and the part of the screen the board fills, in CSS pixels. The tablet is
     between the level's name and the progress gems, or under them on a tall screen. */
  H.boardArea = function () {
    var W = window.innerWidth, h = window.innerHeight, tall = W / h < 1.12, qy = tall ? 68 : 10, qh = tall ? U.clamp(h * 0.105, 62, 104) : U.clamp(h * 0.102, 46, 92);
    var top = qy + qh + (tall ? 10 : h * 0.014), side = tall ? 8 : Math.max(16, W * 0.05);
    return { tall: tall, x: side, y: top, w: W - side * 2, h: h - top - (tall ? 14 : h * 0.022), qy: qy, qh: qh };
  };
  /* Where a board of w x h world units lands inside that area: pixels per unit and its rectangle.
     On a tall screen the gate above the board shows too (crest, world units). */
  H.boardRect = function (w, h, crest) {
    var a = H.boardArea(), c = a.tall ? crest || 0 : 0, s = Math.min(a.w / w, a.h / (h + c)), bw = w * s, bh = h * s;
    return { s: s, x: a.x + (a.w - bw) / 2, y: a.y + c * s + (a.h - (h + c) * s) * (a.tall ? 0.42 : 0.5), w: bw, h: bh, tall: a.tall };
  };

  /* Turn the layout on for a chamber's puzzle, or off. The tablet comes in with its first line. */
  H.puzzle = function (on) {
    H.pzOn = !!on; H.askText = null;
    H.el.pz.classList.toggle('in', H.pzOn);
    H.el.pz.setAttribute('aria-hidden', on ? 'false' : 'true');
    H.askAway();
  };
  /* The tablet slides out of the picture; the next line brings it back. */
  H.askAway = function () { H.el.ask.classList.remove('in'); };
  /* Place the shade and the tablet round the board. o: the door's size (w, h) and how far the
     gate's pillars reach from its middle (outer): the screen darkens beyond them. */
  H.layout = function (o) {
    if (o) H.pzBoard = o;
    if (!H.pzOn || !H.pzBoard) return;
    var B = H.pzBoard, e = H.el, W = window.innerWidth, a = H.boardArea(), r = H.boardRect(B.w, B.h, B.crest);
    e.pz.classList.toggle('tall', a.tall);
    // room at both sides for the level's name and for the progress gems with the sound button
    var free = a.tall ? 10 : Math.max(e.chip.offsetLeft + e.chip.offsetWidth, W - e.mute.parentNode.offsetLeft) + 14;
    var set = e.pz.style, px = (B.outer - B.w / 2) * r.s;
    set.setProperty('--aw', Math.round(Math.min(W - free * 2, a.tall ? 620 : Math.max(420, r.w * 0.86))) + 'px');
    set.setProperty('--ah', Math.round(a.qh) + 'px'); set.setProperty('--ay', Math.round(a.qy) + 'px');
    e.shade.style.setProperty('--l', Math.round(r.x - px) + 'px'); e.shade.style.setProperty('--r', Math.round(r.x + r.w + px) + 'px');
    e.shade.style.setProperty('--t', Math.round(r.y + 6) + 'px');
    fitAsk();
  };
  /* The letters as large as the tablet allows, on one line or two. */
  function fitAsk() {
    var t = H.el.text, box = H.el.ask.clientHeight - 18, px = U.clamp(Math.round(window.innerWidth * 0.022), 21, 34);
    do t.style.fontSize = px + 'px'; while (t.offsetHeight > box && --px > 11);
  }
  H.caption = function (key) {
    var c = H.el.caption;
    if (!key) { c.classList.remove('in'); return; }
    c.textContent = T(key); c.classList.remove('in'); void c.offsetWidth; c.classList.add('in');
    // spoken after any line still being said; the next banner line waits for it
    var v = spoken(speak(key, { after: true }));
    if (v) { var left = holdLeft(); shownAt = now(); minHold = Math.max(left, v); }
  };

  /* Fade the screen to a colour (1) or back (0) over game time. */
  H.fade = function (to, dur, color) {
    var el = H.el.fade, from = parseFloat(el.style.opacity || '0');
    if (color || to > 0.5) el.style.background = color || '#000';
    el.style.pointerEvents = to > 0.5 ? 'auto' : 'none';
    return RM.tween(dur || 0.5, function (k) { el.style.opacity = String(from + (to - from) * k); }, RM.ease.inOutSine);
  };
  H.setFade = function (v) { H.el.fade.style.opacity = String(v); H.el.fade.style.pointerEvents = v > 0.5 ? 'auto' : 'none'; };

  H.loading = function (pct, key) {
    H.el.loadBar.style.transform = 'scaleX(' + pct.toFixed(3) + ')';
    if (key) H.el.loadText.textContent = T(key);
  };
  H.hideLoading = function () { H.el.loading.classList.add('gone'); };

  /* The title: Start, or past the way to the gate and straight to the lesson (onSkip). */
  H.showStart = function (onStart, onSkip) {
    var s = H.el.start;
    s.classList.add('in');
    var btn = $('startBtn'), skip = $('skipStartBtn');
    function go(f) { return function () { btn.disabled = skip.disabled = true; f(); }; }
    btn.disabled = skip.disabled = false;
    btn.onclick = go(onStart); skip.onclick = go(onSkip);
    fresh(s);
    setTimeout(function () { try { btn.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }, 50);
  };
  /* The page itself puts the focus on a button; its ring shows only once a key has been pressed. */
  function fresh(box) {
    box.classList.add('fresh');
    window.addEventListener('keydown', function () { box.classList.remove('fresh'); }, { once: true, capture: true });
  }
  /* The title fades out (and drifts slightly toward the viewer) before it is removed. */
  H.hideStart = function () {
    var s = H.el.start;
    if (!s.classList.contains('in')) return;
    s.classList.add('out');
    setTimeout(function () { s.classList.remove('in', 'out'); }, 520);
  };
  /* The end: once more, and (when the game's address is set in js/core.js) on to the game. */
  H.showEnd = function (onReplay) {
    var e = H.el.end, b = $('replayBtn'), g = $('gameBtn'), url = RM.CONFIG.gameUrl;
    e.classList.add('in'); fresh(e);
    g.hidden = !url;
    g.onclick = function () { window.location.href = url; };
    b.onclick = function () { if (RM.voice) RM.voice.stop(); e.classList.remove('in'); onReplay(); };
    setTimeout(function () { try { (url ? g : b).focus({ preventScroll: true }); } catch (er) { /* ignore */ } }, 50);
  };
  H.setMuted = function (m) {
    H.el.mute.classList.toggle('muted', !!m);
    H.el.mute.setAttribute('aria-pressed', m ? 'true' : 'false');
    H.el.mute.setAttribute('aria-label', T(m ? 'ariaSoundOn' : 'ariaSoundOff'));
  };
  /* The skip button beside the sound button, with its words (key). */
  H.showSkip = function (on, cb, key) {
    H.el.skip.hidden = !on;
    if (on) H.el.skip.textContent = T(key);
    H.el.skip.onclick = on ? function () { H.el.skip.hidden = true; if (RM.voice) RM.voice.stop(); H.hideBannerNow(); cb(); } : null;
  };
})();
