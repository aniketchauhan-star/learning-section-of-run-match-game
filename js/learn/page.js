/* Rune Match learning section: what lies on the page over the wall: the words on the scroll, the
   touch areas over the blocks, the list that opens from a box, the pointing hand, and the buttons.
   Its styles are in css/lesson.css, its motions in js/motion.js, its words in locales/locales.json. */
(function () {
  'use strict';
  var RM = window.RM, U = RM.util, L = RM.learn, M = RM.motion;
  var P = L.page = {}, $ = function (id) { return document.getElementById(id); };
  P.el = {};

  P.init = function () {
    ['topRight', 'menuBtn', 'menu', 'hand', 'lesson', 'say', 'sayText', 'sayGauge', 'hits', 'list', 'bar', 'backBtn', 'pauseBtn', 'nextBtn', 'faceBtn', 'paused'].forEach(function (id) { P.el[id] = $(id); });
    ['backBtn', 'pauseBtn', 'nextBtn', 'menuBtn', 'paused'].forEach(function (id) { M.press(P.el[id]); });
  };
  function px(v) { return Math.round(v) + 'px'; }

  /* The pointing hand, its fingertip at a point of the screen (null hides it). press: 0 to 1. */
  P.hand = function (x, y, press, op) {
    var s = P.el.hand.style;
    if (x === null || x === undefined) { s.opacity = '0'; return; }
    s.opacity = String(op === undefined ? 1 : op);
    s.transform = 'translate(' + (x - 22).toFixed(1) + 'px,' + (y - 6).toFixed(1) + 'px) scale(' + (1 - 0.12 * (press || 0)).toFixed(3) + ')';
  };

  /* ---------------- the words on the scroll ----------------
     How much room a line takes, in pixels: { w, h, size: that of its letters, rows }. o: { size: what they would have, room: how
     wide the line may get, one: as small as this share of the size it may be if it then stands in one row, rows: the
     most it may have }. In more than one row it is a little smaller. */
  P.measure = function (key, o) {
    var t = P.el.sayGauge, size = o.size, all;
    t.innerHTML = L.html(L.line(T(key)));
    function set(px_, wrap) { t.style.fontSize = px_ + 'px'; t.style.whiteSpace = wrap ? '' : 'nowrap'; t.style.width = wrap ? Math.floor(o.room) + 'px' : ''; }
    set(size, false); all = t.offsetWidth;
    if (all <= o.room || all * o.one <= o.room) { size = Math.min(size, size * o.room / all * 0.998); set(size, false); return { w: Math.ceil(t.getBoundingClientRect().width) + 1, h: t.offsetHeight, size: size, rows: 1 }; }
    size *= 0.92; set(size, true);
    while (size > 12 && (t.offsetHeight > size * 1.17 * o.rows + 3 || t.scrollWidth > t.offsetWidth + 1)) { size *= 0.96; set(size, true); }
    var range = document.createRange(), x0 = 1e9, x1 = -1e9; range.selectNodeContents(t);
    Array.prototype.forEach.call(range.getClientRects(), function (r) { if (r.width) { x0 = Math.min(x0, r.left); x1 = Math.max(x1, r.right); } });
    return { w: Math.ceil(x1 - x0) + 2, h: t.offsetHeight, size: size, rows: Math.round(t.offsetHeight / size / 1.17) };
  };
  /* Where they stand: x, y: their middle; m: what measure said. */
  P.place = function (x, y, m) {
    var s = P.el.say.style, t = P.el.sayText.style, w = m.w + 4, h = m.h + 4;
    s.left = (x - w / 2) + 'px'; s.top = (y - h / 2) + 'px'; s.width = w + 'px'; s.height = h + 'px';
    t.fontSize = m.size + 'px'; t.whiteSpace = m.rows === 1 ? 'nowrap' : '';
  };
  var due = null;
  /* Put a line up (its key; null: none). o: { yes, no } for the answer's colour, wait: in how many seconds its scroll is
     open. */
  P.say = function (key, o) {
    o = o || {};
    var e = P.el.say, t = P.el.sayText;
    e.classList.toggle('no', !!o.no); e.classList.toggle('yes', !!o.yes);
    if (P.said === key) return;
    P.said = key;
    if (due) { due.kill(); due = null; }
    if (!key) { M.exit(t); return; }
    t.innerHTML = L.html(L.line(T(key)));
    function come() { if (o.no) M.incorrect(t); else M.swapLine(t); }
    if (o.wait > 0.03) { M.still(t); due = M.later(o.wait, function () { due = null; come(); }); } else come();
  };

  /* ---------------- touch areas ----------------
     A real button lies over each thing that can be tapped, so it works with a finger, a mouse, the
     keyboard and a screen reader alike. rect() gives its place on the screen, frame by frame.
     o: { label, rect, tap, drag: { start, move(x, y), end(x, y) } } */
  P.hits = [];
  P.hit = function (o) {
    var b = document.createElement('button'), h = { b: b, o: o, on: true }, d = null;
    b.type = 'button'; b.className = 'hit' + (o.cls ? ' ' + o.cls : ''); b.setAttribute('aria-label', o.label);
    if (o.id) b.setAttribute('data-id', o.id);
    b.onclick = function (e) { if (h.moved) { h.moved = false; return; } if (h.on) o.tap(e); };
    b.onpointerenter = function () { if (h.on && o.hover) o.hover(true); };
    b.onpointerleave = function () { if (o.hover) o.hover(false); };
    if (o.drag) {
      b.onpointerdown = function (e) { if (!h.on || e.button) return; d = { x: e.clientX, y: e.clientY, go: false }; h.moved = false; try { b.setPointerCapture(e.pointerId); } catch (er) { /* ignore */ } };
      b.onpointermove = function (e) {
        if (!d) return;
        if (!d.go && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 7) { d.go = true; b.classList.add('held'); o.drag.start(d.x, d.y); }
        if (d.go) o.drag.move(e.clientX, e.clientY);
      };
      b.onpointerup = b.onpointercancel = function (e) { var q = d; d = null; b.classList.remove('held'); if (q && q.go) { h.moved = e.type === 'pointerup'; o.drag.end(e.clientX, e.clientY, e.type === 'pointercancel'); } };
    }
    h.label = function (s) { b.setAttribute('aria-label', s); };
    h.enable = function (on) { h.on = on; b.disabled = !on; };
    h.remove = function () { if (b.parentNode) b.parentNode.removeChild(b); P.hits = P.hits.filter(function (q) { return q !== h; }); };
    P.el.hits.appendChild(b); P.hits.push(h);
    P.track(h);
    return h;
  };
  /* It follows its block (by transform; its size only changes with the picture). */
  P.track = function (h) {
    var r = h.o.rect(), s = h.b.style, at = px(r.x) + ',' + px(r.y), size = px(r.w) + ',' + px(r.h);
    if (at !== h.at) { h.at = at; s.transform = 'translate(' + at + ')'; }
    if (size !== h.size) { h.size = size; s.width = px(r.w); s.height = px(r.h); }
  };
  P.clearHits = function () { P.hits.slice().forEach(function (h) { h.remove(); }); P.closeList(); };

  /* ---------------- the list under a box ----------------
     o: { rect: the box on the screen, options: [text], label, pick(i), close(), unit }
     Where there is no room under the box for a list, the answers lie side by side, so that they do
     not cover the expression. */
  P.openList = function (o) {
    P.closeList();
    var e = P.el.list, r = o.rect, u = o.unit, W = window.innerWidth, H = window.innerHeight;
    M.still(e);
    e.textContent = ''; e.setAttribute('aria-label', o.label);
    var n = o.options.length, below = r.y + r.h + 4, space = H - 6 - below, fs = U.clamp(Math.max(u * 0.52, Math.min(W, H) * 0.052), 18, 46), row = Math.max(40, Math.min(fs * 1.56, Math.max(fs * 1.3, (space - 10) / n)));
    var h = n * row + 10, side = h > space;
    // (no room for a list under the box: a row of answers, a little lower if need be, so that it does not have to go over the box, on its name)
    if (side) { row = Math.max(38, Math.min(fs * 1.5, space - 10)); fs = Math.min(fs, row / 1.3); h = row + 10; }
    e.classList.toggle('side', side);
    e.style.fontSize = fs + 'px';
    o.options.forEach(function (t, i) {
      var b = document.createElement('button');
      b.type = 'button'; b.setAttribute('role', 'option'); b.style.height = row + 'px'; b.innerHTML = L.html(t);
      b.onclick = function () { P.closeList(true); o.pick(i); };
      e.appendChild(b);
    });
    var w = Math.max(r.w * 0.94, 76), y = h > space ? Math.max(8, r.y - h - 4) : below;
    e.style.width = 'auto'; e.style.minWidth = w + 'px';
    e.classList.add('in');
    w = e.offsetWidth;
    var x = U.clamp(r.x + r.w / 2 - w / 2, 6, W - w - 6), back = P.el.backBtn.getBoundingClientRect(), over = x + w + 8 - back.left;
    if (side && y + h > back.top && over > 0 && over < w * 0.35 && x - over >= 6) x -= over;      // beside the buttons, not on them, as long as it stays under its box
    e.style.left = x + 'px'; e.style.top = y + 'px';
    M.openModal(e, { transformOrigin: y < r.y ? '50% 100%' : '50% 0%' });
    P.list = o;
    var first = e.firstChild; if (first && o.focus !== false) first.focus({ preventScroll: true });
  };
  P.closeList = function (picked) {
    var o = P.list; P.list = null;
    if (P.el.list.classList.contains('in')) { P.el.list.classList.remove('in'); M.closeModal(P.el.list); }
    if (o && !picked && o.close) o.close();
  };
  P.listKey = function (e) {
    if (!P.list) return false;
    var all = Array.prototype.slice.call(P.el.list.children), i = all.indexOf(document.activeElement);
    var step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    if (step) { all[(i + step + all.length) % all.length].focus(); return true; }
    if (e.key === 'Escape') {
      var k = P.list.key;
      P.closeList(); P.hits.forEach(function (h) { if (h.o.id === k) h.b.focus({ preventScroll: true }); });      // (back to the box it hung from)
      return true;
    }
    return false;
  };

  /* ---------------- the buttons ----------------
     The bar's upper edge, its height and its two ends, in pixels. Returns the size of its buttons. */
  P.ledge = function (y, h, x0, x1) {
    var s = P.el.bar.style, b = Math.round(U.clamp(h, 38, x1 - x0 < 470 ? 48 : 84));
    s.left = x0 + 'px'; s.width = (x1 - x0) + 'px'; s.top = y + 'px'; s.height = h + 'px';
    s.setProperty('--b', b + 'px');
    return b;
  };
  /* The two round ones: y: their middle, x: how far they are from the right, r: their size. Where the screen is higher than
     wide they are on the left, in a line with the others, and the list of slides opens upwards. */
  P.corner = function (y, x, r, tall) {
    var s = document.body.style, set = { size: Math.round(r), x: Math.round(x), y: Math.round(Math.max(4, y - r / 2)), up: Math.round(window.innerHeight - y + r / 2) };
    for (var k in set) s.setProperty('--round-' + k, set[k] + 'px');
    P.el.lesson.classList.toggle('tall', !!tall);
  };
  P.paused = function (on) {
    var b = P.el.pauseBtn, name = T(on ? 'btnContinue' : 'btnPause');
    b.classList.toggle('stopped', on); b.setAttribute('aria-label', name); b.title = name;
    P.el.lesson.classList.toggle('paused', on);
    if (on) M.openModal(P.el.paused); else M.still(P.el.paused);
  };
})();
