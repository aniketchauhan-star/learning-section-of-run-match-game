/* Rune Match 3D: the way into the game, screen side. When Start is pressed the title screen
   splits along the middle like a film opening: a gold seam lights up, the top half slides up and
   the bottom half slides down onto the jungle. Black letterbox bars stay while the camera sweeps in
   and circles round Mira (main.js: entrance), the picture goes soft, a focus frame locks onto her
   and it snaps sharp, then the bars pull away as she is introduced.
   This file owns only the screen layer: the split halves, the bars, the focus frame and the
   blur on the 3D view. Its styles are in css/cinematic.css. */
(function () {
  'use strict';
  var RM = window.RM;
  var C = RM.cine = { ok: true };
  var E = RM.ease;

  var split = null, bars = null, gen = 0;

  function el(tag, cls, parent) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (parent) parent.appendChild(e);
    return e;
  }
  function stageCanvas() { return document.querySelector('#stage canvas'); }
  // a tween that stops quietly once the cinematic has been skipped
  function tween(dur, fn, ease, delay) {
    var g = gen;
    return RM.tween(dur, function (k, raw) { if (g === gen) fn(k, raw); }, ease, delay);
  }

  /* Cut the screen as it is now into two halves that cover it. Call it in the same task as a
     render of the 3D view, while its drawing buffer still holds the frame. title: the title
     screen element, copied into the halves if it is showing (then hidden). */
  C.split = function (glCanvas, title) {
    C.abort();
    var W = window.innerWidth, H = window.innerHeight;
    var snap = document.createElement('canvas');
    if (glCanvas && glCanvas.width) {
      var s = Math.min(1, 2048 / glCanvas.width);
      snap.width = Math.round(glCanvas.width * s); snap.height = Math.round(glCanvas.height * s);
      try { snap.getContext('2d').drawImage(glCanvas, 0, 0, snap.width, snap.height); } catch (e) { /* black halves are fine */ }
    } else { snap.width = W; snap.height = H; }
    var showing = title && title.classList.contains('in');
    split = el('div', null, document.body);
    split.id = 'cineSplit';
    split.setAttribute('aria-hidden', 'true');
    ['t', 'b'].forEach(function (side, i) {
      var half = el('div', 'half ' + side, split), layer = el('div', 'layer', half);
      var c = i === 0 ? snap : el('canvas');
      if (i === 1) { c.width = snap.width; c.height = snap.height; c.getContext('2d').drawImage(snap, 0, 0); }
      layer.appendChild(c);
      if (!showing) el('div', 'vig', layer);           // (the start screen's picture has no dark corners)
      if (showing) {
        var copy = title.cloneNode(true);
        copy.removeAttribute('id');
        copy.querySelectorAll('[id]').forEach(function (n) { n.removeAttribute('id'); });
        copy.removeAttribute('role'); copy.removeAttribute('aria-modal'); copy.removeAttribute('aria-labelledby');
        copy.className = '';
        copy.style.cssText = 'position:absolute;inset:0';          // (its layout hangs on the classes inside it)
        layer.appendChild(copy);
      }
    });
    el('div', 'seam', split);
    if (showing) title.classList.remove('in', 'out');
  };

  /* Light the seam, then part the halves (top up, bottom down) while the letterbox bars slide in.
     Resolves once the halves are gone (about 1.2 s). */
  C.open = function () {
    if (!split) return Promise.resolve();
    if (!bars) {
      bars = el('div', null, document.body);
      bars.id = 'cineBars';
      bars.setAttribute('aria-hidden', 'true');
      el('div', 'bar t', bars); el('div', 'bar b', bars);
    }
    var sp = split, seam = sp.querySelector('.seam'), t = sp.querySelector('.half.t'), b = sp.querySelector('.half.b');
    var bt = bars.querySelector('.bar.t'), bb = bars.querySelector('.bar.b');
    RM.sfx('transition', { volume: 0.55, rate: 0.9 });
    tween(0.26, function (k) { seam.style.opacity = String(Math.min(1, k * 2)); seam.style.transform = 'scaleX(' + k + ')'; }, E.outCubic);
    tween(0.95, function (k, raw) {
      t.style.transform = 'translateY(' + (-k * 101) + '%)';
      b.style.transform = 'translateY(' + (k * 101) + '%)';
      var edge = raw < 0.15 ? raw / 0.15 : 1 - (raw - 0.15) / 0.85;
      sp.style.setProperty('--edge', edge.toFixed(3));
      seam.style.opacity = String(Math.max(0, 1 - raw * 4));
    }, E.inOutCubic, 0.24);
    tween(0.8, function (k) {
      bt.style.transform = 'translateY(' + ((1 - k) * -101) + '%)';
      bb.style.transform = 'translateY(' + ((1 - k) * 101) + '%)';
    }, E.outCubic, 0.4);
    var g = gen;
    return RM.wait(1.22).then(function () { if (g === gen && split === sp) { sp.remove(); split = null; } });
  };

  /* Soft focus on the 3D view, in CSS pixels of blur (0 clears it). */
  C.blur = function (px) {
    var c = stageCanvas();
    if (c) c.style.filter = px > 0.05 ? 'blur(' + px.toFixed(2) + 'px)' : '';
  };

  /* Rack focus onto a screen rectangle {x, y, w, h} (CSS px): the picture goes soft, a focus frame
     closes in on it, locks with a twinkle and the picture snaps sharp. Resolves at the lock. */
  C.focus = function (rect) {
    if (!bars) return Promise.resolve();
    var af = bars.querySelector('.af');
    if (!af) { af = el('div', 'af', bars); el('i', null, af); el('i', null, af); el('i', null, af); el('i', null, af); el('b', null, af); }
    af.classList.remove('lock');
    af.style.left = rect.x - rect.w / 2 + 'px'; af.style.top = rect.y - rect.h / 2 + 'px';
    af.style.width = rect.w + 'px'; af.style.height = rect.h + 'px';
    tween(0.3, function (k) { C.blur(k * 5); }, E.outQuad);
    tween(0.5, function (k, raw) {
      af.style.opacity = String(Math.min(1, raw * 3));
      af.style.transform = 'scale(' + (1.9 - 0.9 * k) + ')';
    }, E.outBackSoft, 0.12);
    // the focus hunts once (sharp, soft again) before it settles
    tween(0.42, function (k, raw) {
      C.blur(raw < 0.5 ? 5 * (1 - E.outQuad(raw / 0.5)) : 1.8 * Math.sin((raw - 0.5) / 0.5 * Math.PI));
    }, E.linear, 0.34);
    var g = gen;
    return RM.wait(0.76).then(function () {
      if (g !== gen) return;
      C.blur(0);
      af.classList.add('lock');
      RM.sfx('hint', { volume: 0.55 });
      tween(0.25, function (k, raw) { af.style.transform = 'scale(' + (1 + 0.07 * Math.sin(raw * Math.PI)) + ')'; }, E.linear);
    });
  };

  /* Pull the bars away and let the focus frame go. Resolves when they are gone. */
  C.close = function () {
    if (!bars) return Promise.resolve();
    var bs = bars, bt = bs.querySelector('.bar.t'), bb = bs.querySelector('.bar.b'), af = bs.querySelector('.af');
    if (af) tween(0.35, function (k) { af.style.opacity = String(1 - k); af.style.transform = 'scale(' + (1 - 0.06 * k) + ')'; }, E.inQuad, 0.1);
    tween(0.6, function (k) {
      bt.style.transform = 'translateY(' + (-k * 101) + '%)';
      bb.style.transform = 'translateY(' + (k * 101) + '%)';
    }, E.inOutCubic);
    var g = gen;
    return RM.wait(0.62).then(function () { if (g === gen) C.abort(); });
  };

  /* Remove everything at once (Skip, or the end of the cinematic). */
  C.abort = function () {
    gen++;
    if (split) { split.remove(); split = null; }
    if (bars) { bars.remove(); bars = null; }
    C.blur(0);
  };
})();
