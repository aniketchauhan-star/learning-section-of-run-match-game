/* Rune Match: input. Arrow keys (and WASD / Space) move the explorer. On screen there is a
   sliding rune gem at the bottom left (push it left or right to move) and action tablets at the
   bottom right (Jump and Slide); they work with a finger or a mouse. The on-screen controls also
   mirror the keyboard, so the gem slides and the tablets press when keys are used.
   While the lesson is on (off = true) the keys belong to js/learn/page.js. */
(function () {
  'use strict';
  var RM = window.RM;
  var I = RM.input = {
    held: { left: false, right: false, up: false, down: false },   // keyboard
    btn: { up: false, down: false },                                 // on-screen buttons
    edge: { up: false, down: false, left: false, right: false },
    stickDir: 0,                                                     // the sliding gem: -1, 0 or 1
    touch: false,
    off: false
  };
  var MAP = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', Space: 'up', ArrowDown: 'down', KeyS: 'down' };
  var $ = function (id) { return document.getElementById(id); };
  var stick, knob, jumpBtn, slideBtn, drag = null;

  // how far the gem slides, as a share of its tablet's width; the direction switches on past ON and off below OFF
  var TRAVEL_X = 0.2, TRAVEL_Y = 0.012, ON = 0.3, OFF = 0.18;

  I.init = function (canvas) {
    I.canvas = canvas;
    stick = $('stick'); knob = $('knob');
    jumpBtn = $('btnJump'); slideBtn = $('btnSlide');

    window.addEventListener('keydown', function (e) {
      if (e.target && /input|textarea|select/i.test(e.target.tagName)) return;
      var k = MAP[e.code];
      if (!k || I.off) return;
      if (e.target && e.target.tagName === 'BUTTON' && (e.code === 'Space' || e.code === 'Enter')) return;
      e.preventDefault();
      if (!I.held[k]) I.edge[k] = true;
      I.held[k] = true;
      I.lastInput = performance.now();
      sync();
    });
    window.addEventListener('keyup', function (e) { var k = MAP[e.code]; if (k) { I.held[k] = false; sync(); } });
    window.addEventListener('blur', function () { for (var k in I.held) I.held[k] = false; I.release(); });

    initStick();
    [jumpBtn, slideBtn].forEach(initAction);

    canvas.addEventListener('pointerdown', function (e) { if (e.pointerType === 'touch') I.setTouch(true); });
    window.addEventListener('touchstart', function () { I.setTouch(true); }, { passive: true, once: true });
    if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) I.setTouch(true);
  };

  /* ---------------- the sliding gem ---------------- */
  function initStick() {
    function update(e) {
      var g = drag.g, dx = e.clientX - g.cx, dy = e.clientY - g.cy;
      var mx = g.s * TRAVEL_X, my = g.s * TRAVEL_Y;
      knob.style.setProperty('--kx', clamp(dx, -mx, mx).toFixed(1) + 'px');
      knob.style.setProperty('--ky', clamp(dy * 0.3, -my, my).toFixed(1) + 'px');
      var t = dx / mx, d = I.stickDir;
      if (Math.abs(t) > ON) d = t > 0 ? 1 : -1;
      else if (Math.abs(t) < OFF) d = 0;
      if (d !== I.stickDir) { I.stickDir = d; I.lastInput = performance.now(); if (d) { I.edge[d > 0 ? 'right' : 'left'] = true; buzz(6); } }
      sync();
    }
    stick.addEventListener('pointerdown', function (e) {
      if (drag) return;
      e.preventDefault();
      if (e.pointerType === 'touch') I.setTouch(true);
      var r = stick.getBoundingClientRect();
      drag = { id: e.pointerId, g: { cx: r.left + r.width / 2, cy: r.top + r.height / 2, s: r.width } };
      try { stick.setPointerCapture(e.pointerId); } catch (er) { /* ignore */ }
      stick.classList.add('drag');
      update(e);
    });
    stick.addEventListener('pointermove', function (e) { if (drag && e.pointerId === drag.id) update(e); });
    function end(e) { if (drag && e.pointerId === drag.id) I.releaseStick(); }
    stick.addEventListener('pointerup', end);
    stick.addEventListener('pointercancel', end);
    stick.addEventListener('lostpointercapture', end);
    stick.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  }

  I.releaseStick = function () {
    drag = null;
    I.stickDir = 0;
    stick.classList.remove('drag');
    knob.style.setProperty('--ky', '0px');
    sync();
  };

  /* ---------------- action buttons ---------------- */
  function initAction(btn) {
    var k = btn.getAttribute('data-act'), pid = null;
    btn.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      if (pid !== null) return;
      if (e.pointerType === 'touch') I.setTouch(true);
      pid = e.pointerId;
      if (!I.btn[k] && !I.held[k]) I.edge[k] = true;
      I.btn[k] = true;
      I.lastInput = performance.now();
      buzz(12);
      try { btn.setPointerCapture(e.pointerId); } catch (er) { /* ignore */ }
      sync();
    });
    function up(e) { if (pid !== null && e.pointerId === pid) { pid = null; I.btn[k] = false; sync(); } }
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointercancel', up);
    btn.addEventListener('lostpointercapture', up);
    noFocus(btn);
  }

  // the buttons never take focus, so Space keeps jumping after a click
  function noFocus(btn) {
    btn.addEventListener('mousedown', function (e) { e.preventDefault(); });
    btn.addEventListener('focus', function () { btn.blur(); });
    btn.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  }

  function flash(btn) {
    btn.classList.add('down');
    clearTimeout(btn._flashT);
    btn._flashT = setTimeout(function () { btn.classList.remove('down'); }, 140);
  }

  function buzz(ms) { if (I.touch && navigator.vibrate) { try { navigator.vibrate(ms); } catch (e) { /* ignore */ } } }

  /* Show the current input on the on-screen controls: the gem slides with the arrow keys, the
     arrows glow in the direction of travel, and the tablets press while held. */
  function sync() {
    if (!stick) return;
    var d = I.dir();
    stick.classList.toggle('go-l', d < 0);
    stick.classList.toggle('go-r', d > 0);
    if (!drag) knob.style.setProperty('--kx', d ? 'calc(var(--s) * ' + (TRAVEL_X * d) + ')' : '0px');
    jumpBtn.classList.toggle('down', I.held.up || I.btn.up);
    slideBtn.classList.toggle('down', I.held.down || I.btn.down);
  }

  /* Let go of everything on screen (used when the controls are hidden mid-press). */
  I.release = function () {
    if (!stick) return;
    I.btn.up = false; I.btn.down = false;
    I.releaseStick();
  };

  I.setTouch = function (on) {
    if (I.touch === on) return;
    I.touch = on;
    document.body.classList.toggle('touch', on);
  };

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  I.consume = function (k) { var v = I.edge[k]; I.edge[k] = false; return v; };
  I.clearEdges = function () { for (var k in I.edge) I.edge[k] = false; };
  I.dir = function () { return I.stickDir || ((I.held.right ? 1 : 0) - (I.held.left ? 1 : 0)); };
})();
