/* Rune Match: motion. Everything that moves is timed here, by GSAP (js/libs/gsap.min.js, in this folder:
   nothing is loaded from the net). Rules: claude/skills/animation_skill.md and motion_catalog_prompt.md.

   Two clocks:
     the story   RM.updateJobs(dt)   the game and the lesson. It stands still while the lesson is paused, and
                                     GSAP's own timeline runs on it.
     the page    M.tick(dt)          menus, lists and buttons, which also have to work while the lesson is paused.

   RM.tween / wait / cancelAll are the game's own calls (its easing curves are in js/core.js), so the way in, the
   camera and the gate move exactly as they do in the game. What the lesson adds uses the named motions below:

     on the page     enter exit openModal closeModal swapLine incorrect press   tapHand dragHand
     on the board    to(thing, values, o)   rise sink hop shake       (the things of js/learn/pieces.js)

   Each takes GSAP vars as its last argument, to override something, and returns the tween or timeline.
   Durations are close to 0 when the system asks for less motion (prefers-reduced-motion).
   Only transform and opacity are animated. */
(function () {
  'use strict';
  var RM = window.RM, U = RM.util, gsap = window.gsap;
  var M = RM.motion = {};

  var D = M.DURATION = { INSTANT: 0.08, FAST: 0.15, NORMAL: 0.25, SLOW: 0.4, REVEAL: 0.6 };
  var E = M.EASE = { OUT: 'power3.out', IN: 'power2.in', INOUT: 'power2.inOut', POP: 'back.out(1.2)', SNAP: 'expo.out', SWAY: 'sine.inOut', EVEN: 'none' };
  var S = M.STAGGER = { LIST: 0.05, STEP: 0.08 };

  var query = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  /* Does the system ask for less motion? */
  M.calm = function () { return !!(query && query.matches); };
  function sec(d) { return M.calm() ? Math.min(d, 0.01) : d; }

  /* ---------------- the story's clock ---------------- */
  RM.clock = { t: 0, gen: 0 };
  gsap.ticker.remove(gsap.updateRoot);           // GSAP does not run by itself: the game's loop drives it
  gsap.defaults({ overwrite: false, lazy: false });
  RM.updateJobs = function (dt) { RM.clock.t += dt; gsap.updateRoot(RM.clock.t); };

  var live = [];
  function keep(tw) { live.push(tw); return tw; }
  function drop(tw) { var i = live.indexOf(tw); if (i >= 0) live.splice(i, 1); }
  /* fn(eased, raw) from 0 to 1 over dur seconds. The promise resolves at the end; never, if it is cancelled. */
  RM.tween = function (dur, fn, ease, delay) {
    ease = ease || RM.ease.inOutCubic;
    return new Promise(function (done) {
      var o = { k: 0 }, tw = keep(gsap.to(o, {
        k: 1, duration: Math.max(1e-4, dur), delay: delay || 0, ease: 'none',
        onUpdate: function () { if (fn) fn(ease(o.k), o.k); },
        onComplete: function () { drop(tw); done(); }
      }));
    });
  };
  RM.wait = function (sec) { return RM.tween(sec, null, RM.ease.linear, 0); };
  RM.cancelAll = function () { live.forEach(function (t) { t.kill(); }); live = []; RM.clock.gen++; };
  /* Call f after so many seconds. Returns what kill() ends. */
  M.later = function (s, f) { return gsap.delayedCall(Math.max(1e-4, s), f); };
  /* A timeline on the story's clock. Its Skip button calls M.skip(tl). */
  M.timeline = function (vars) { return gsap.timeline(vars || {}); };
  /* To the end at once. What was still to be heard on the way is left out (M.skipping, see RM.sfx in js/core.js). */
  M.skip = function (tl) { M.skipping = true; try { tl.progress(1); } finally { M.skipping = false; } };

  /* ---------------- the page's clock ---------------- */
  var page = [];
  M.tick = function (dt) {
    if (!page.length) return;
    page = page.filter(function (tw) {
      if (!tw.parent) return false;              // (it has been killed)
      tw.totalTime(tw.totalTime() + dt);
      if (tw.totalProgress() < 1) return true;
      tw.kill();
      return false;
    });
  };
  /* A tween of page elements: will-change only while it lasts, and it is out of the hands of the story's clock. */
  function onPage(el, from, to, over) {
    var v = Object.assign({ paused: true }, to, over), list = gsap.utils.toArray(el), end = v.onComplete;
    list.forEach(function (e) { gsap.killTweensOf(e); e.style.willChange = 'transform, opacity'; });
    v.duration = sec(v.duration === undefined ? D.NORMAL : v.duration); if (v.delay) v.delay = sec(v.delay);
    v.onComplete = function () { list.forEach(function (e) { e.style.willChange = ''; }); if (end) end(); };
    var tw = from ? gsap.fromTo(list, from, v) : gsap.to(list, v);
    page.push(tw);
    return tw;
  }
  /* End what still moves these elements and give them back their own styles. */
  M.still = function (el) { gsap.utils.toArray(el).forEach(function (e) { gsap.killTweensOf(e); gsap.set(e, { clearProps: 'transform,opacity,willChange' }); }); };

  M.enter = function (el, over) { return onPage(el, { autoAlpha: 0, y: 8 }, { autoAlpha: 1, y: 0, duration: D.FAST, ease: E.OUT, stagger: S.LIST }, over); };
  M.exit = function (el, over) { return onPage(el, null, { autoAlpha: 0, y: -6, scale: 0.98, duration: D.FAST, ease: E.IN }, over); };
  /* (One small step at once: until then it is hidden, and what is hidden cannot take the keyboard's focus.) */
  M.openModal = function (el, over) { return onPage(el, { autoAlpha: 0, scale: 0.96 }, { autoAlpha: 1, scale: 1, duration: D.NORMAL, ease: E.OUT }, over).totalTime(0.001); };
  M.closeModal = function (el, over) { return onPage(el, null, { autoAlpha: 0, scale: 0.98, duration: D.FAST, ease: E.IN }, over); };
  /* A new line of text in the place of the old one. */
  M.swapLine = function (el, over) { return onPage(el, { autoAlpha: 0, y: 8, x: 0, scale: 1 }, { autoAlpha: 1, y: 0, duration: D.NORMAL, ease: E.OUT }, over); };
  /* Not right: a short shake, three times, 4 pixels to each side. */
  M.incorrect = function (el, over) { return onPage(el, { x: 0, autoAlpha: 1, y: 0, scale: 1 }, { keyframes: { x: [0, -4, 4, -4, 4, -4, 0], ease: E.INOUT }, duration: D.SLOW }, over); };
  /* A button gives way a little while it is pressed. Returns what takes the listeners off again. */
  M.press = function (el) {
    function to(s) { return function () { onPage(el, null, { scale: s, duration: D.INSTANT, ease: E.OUT }); }; }
    var down = to(0.97), up = to(1), on = [['pointerdown', down], ['pointerup', up], ['pointerleave', up], ['pointercancel', up]];
    on.forEach(function (p) { el.addEventListener(p[0], p[1]); });
    return function () { on.forEach(function (p) { el.removeEventListener(p[0], p[1]); }); };
  };

  /* ---------------- the hand that shows how something is done ----------------
     at() gives the point it is about, frame by frame, or null when there is nothing left to show.
     set(x, y, press, opacity) draws the hand (js/learn/page.js). Both run on the story's clock. */
  M.tapHand = function (at, set, over) {
    var h = { k: 0, o: 0, p: 0 };
    function draw() { var a = at(); if (a) set(a.x, a.y, h.p, h.o); else set(null); }
    return gsap.timeline(Object.assign({ repeat: -1, repeatDelay: 0.5, onUpdate: draw }, over))
      .to(h, { o: 1, duration: D.SLOW, ease: E.OUT }, 0)
      .to(h, { p: 1, duration: D.NORMAL, ease: E.INOUT, yoyo: true, repeat: 1 }, 0.55);
  };
  M.dragHand = function (from, to, set, over) {
    var h = { k: 0, o: 0, p: 0 };
    function draw() { var a = from(), b = to(); if (a && b) set(U.lerp(a.x, b.x, h.k), U.lerp(a.y, b.y, h.k), h.p, h.o); else set(null); }
    return gsap.timeline(Object.assign({ onUpdate: draw }, over))
      .fromTo(h, { o: 0, k: 0 }, { o: 1, duration: D.SLOW, ease: E.OUT }, 0)
      .to(h, { p: 1, duration: D.FAST, ease: E.INOUT }, 0.35)
      .to(h, { k: 1, duration: 1.15, ease: E.SWAY }, 0.55)
      .to(h, { p: 0, duration: D.FAST, ease: E.INOUT }, 1.8)
      .to(h, { o: 0, duration: D.SLOW, ease: E.IN }, 2.1);
  };

  /* ---------------- things on the board ----------------
     A thing (js/learn/pieces.js) is drawn from the numbers in its v: x, y, z, size, opacity and so on.
     M.to sends some of them somewhere. o: dur, delay, ease. What starts at once takes over from whatever
     moved, or waited to move, the same numbers; what starts later leaves them alone until then. */
  M.to = function (thing, vals, o) {
    o = o || {};
    var v = thing.v, delay = o.delay || 0, dur = sec(o.dur === undefined ? D.SLOW : o.dur), k;
    if (!delay) {
      gsap.killTweensOf(v, Object.keys(vals).join(','));
      if (!o.dur && o.dur !== undefined) { for (k in vals) v[k] = vals[k]; thing.dirty = true; return thing; }
    }
    gsap.to(v, Object.assign({}, vals, { duration: Math.max(1e-3, dur), delay: delay, ease: o.ease || E.INOUT, overwrite: delay ? 'auto' : false, onUpdate: function () { thing.dirty = true; } }));
    return thing;
  };
  /* Whatever is under way or waiting is forgotten. */
  M.stop = function (thing) { gsap.killTweensOf(thing.v); return thing; };

  /* A block pushes out of the wall from so deep, then its expression springs out of the stone; and back again
     (sink returns how many seconds that takes). */
  M.rise = function (t, deep, o) { o = o || {}; var d = o.delay || 0; M.to(t, { z: -deep, pop: 0 }, { dur: 0 }); M.to(t, { z: o.z || 0 }, { dur: D.SLOW, delay: d, ease: E.POP }); return M.to(t, { pop: 1 }, { dur: D.SLOW, delay: d + D.FAST, ease: E.POP }); };
  M.sink = function (t, deep, o) { var d = (o && o.delay) || 0; M.stop(t); M.to(t, { ink: 0, out: 0, sel: 0 }, { dur: D.FAST, delay: d }); M.to(t, { z: -deep }, { dur: D.NORMAL, delay: d + D.INSTANT, ease: E.IN }); return d + D.INSTANT + D.NORMAL + D.INSTANT; };
  /* "This one": a block comes forward a little and goes back. */
  M.hop = function (t, o) { var d = (o && o.delay) || 0; M.to(t, { z: 0.3 }, { dur: D.FAST, delay: d, ease: E.OUT }); return M.to(t, { z: 0 }, { dur: D.NORMAL, delay: d + D.FAST, ease: E.INOUT }); };
  /* Not right: three small shakes to both sides. */
  M.shake = function (t, by) { [1, -1, 1, -1, 1, 0].forEach(function (s, i) { M.to(t, { sx: s * by }, { dur: 0.05, delay: i * 0.05, ease: E.INOUT }); }); return t; };
})();
