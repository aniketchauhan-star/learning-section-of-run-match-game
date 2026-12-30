/* Rune Match learning section: expressions as separate pieces.
   On the gate an expression is one painted picture. In the lesson each coefficient, letter, power
   and sign is a piece of its own, so it can light up, go pale, move, or come away as a new block.
   This file reads an expression into tokens, sets them in the faces of the Distance Formula game
   (letters in Swifty Math, TeX's own italic; digits, signs and powers in Nunito 600; real superscripts)
   and paints each glyph once, in white, to be tinted by its material.

   A token: { t: glyph, k: kind, term: which term (0, 1, ...), side: 0 left of =, 1 right of it }
   kinds: coef  a number that multiplies letters     const  a number on its own
          var   a letter                             pow    a power
          op    the + or − between two terms (it belongs to the term after it)
          neg   a sign in front of the first term    eq, times
          word  plain words on a block: the expression starts with a quote mark, "Monomial */
(function () {
  'use strict';
  var RM = window.RM, T = RM.tex, L = RM.learn = RM.learn || {};
  var MINUS = '\u2212';
  var SUPS = { '\u00b9': '1', '\u00b2': '2', '\u00b3': '3' };

  /* ---------------- reading ---------------- */
  L.parse = function (expr) {
    if (String(expr).charAt(0) === '"') return [{ t: String(expr).slice(1), k: 'word', term: 0, side: 0 }];
    var s = String(expr || '').replace(/\s+/g, '').replace(/-/g, MINUS), out = [], side = 0, term = 0;
    for (var i = 0; i < s.length; i++) {
      var ch = s.charAt(i), prev = out[out.length - 1], tok = null;
      if (/[0-9]/.test(ch)) {
        while (i + 1 < s.length && /[0-9]/.test(s.charAt(i + 1))) ch += s.charAt(++i);
        tok = { t: ch, k: 'num' };
      } else if (/[a-z]/.test(ch)) tok = { t: ch, k: 'var' };
      else if (SUPS[ch]) tok = { t: SUPS[ch], k: 'pow' };
      else if (ch === '+' || ch === MINUS) {
        var first = !prev || prev.k === 'eq' || prev.k === 'times';
        if (!first) term++;
        tok = { t: ch, k: first ? 'neg' : 'op' };
      } else if (ch === '=') tok = { t: ch, k: 'eq' };
      else if (ch === '\u00d7') tok = { t: ch, k: 'times' };
      if (!tok) continue;
      tok.term = tok.k === 'eq' ? -1 : term; tok.side = side;
      if (tok.k === 'eq') { side = 1; term = 0; }
      out.push(tok);
    }
    // a number is a coefficient when a letter of the same term goes with it
    out.forEach(function (a) {
      if (a.k !== 'num') return;
      a.k = out.some(function (b) { return b.k === 'var' && b.term === a.term && b.side === a.side; }) ? 'coef' : 'const';
    });
    // a power belongs to the letter before it
    out.forEach(function (a, i) { if (a.k === 'pow') a.of = out[i - 1] ? out[i - 1].t : ''; });
    return out;
  };

  /* Which tokens a selector means. Several can be given with commas. It may start with "l." or "r."
     (left or right of the equals sign).
       coef     numbers in front of letters, with a leading minus     coef+  with the sign before it, whichever
       const    numbers alone                                         const+ with the sign before it
       var      letters          var:x  only x        vars  letters with their powers
       pow      powers           pow:x  only x's      all
       term:n   a whole term with its sign            body:n  the term without a + in front of it */
  L.pick = function (toks, sel) {
    var out = {};
    String(sel).split(',').forEach(function (one) {
      var side = null, m = /^([lr])\.(.*)$/.exec(one.trim()), name = m ? m[2] : one.trim();
      if (m) side = m[1] === 'l' ? 0 : 1;
      var plus = /\+$/.test(name); if (plus) name = name.slice(0, -1);
      var p = name.split(':'), kind = p[0], arg = p[1];
      toks.forEach(function (a, i) {
        if (side !== null && a.side !== side) return;
        var hit = false;
        if (kind === 'all') hit = true;
        else if (kind === 'term') hit = a.term === +arg;
        else if (kind === 'body') hit = a.term === +arg && !(a.k === 'op' && a.t === '+');
        else if (kind === 'vars') hit = (a.k === 'var' || a.k === 'pow') && (!arg || (a.k === 'var' ? a.t : a.of) === arg);
        else if (kind === 'pow') hit = a.k === 'pow' && (!arg || a.of === arg);
        else hit = a.k === kind && (!arg || a.t === arg);
        if (!hit) return;
        out[i] = 1;
        var b = toks[i - 1];
        if ((kind === 'coef' || kind === 'const') && b && (b.k === 'neg' && b.t === MINUS || plus && (b.k === 'op' || b.k === 'neg'))) out[i - 1] = 1;
      });
    });
    return Object.keys(out).map(Number).sort(function (a, b) { return a - b; });
  };

  L.termCount = function (expr) { var m = -1; L.parse(expr).forEach(function (a) { m = Math.max(m, a.term); }); return m + 1; };

  /* How an expression is read aloud ("3x squared y"), for screen readers. */
  L.spoken = function (expr) {
    var say = { '1': 'mathPower1', '2': 'mathSquared', '3': 'mathCubed', '+': 'mathPlus', '=': 'mathEquals', '\u00d7': 'mathTimes' };
    return L.parse(expr).map(function (a) {
      if (a.k === 'word') return a.t;
      if (a.k === 'neg' && a.t === MINUS) return I18n.t('mathNegative');
      if (a.t === MINUS) return I18n.t('mathMinus');
      return a.k === 'pow' || say[a.t] && a.k !== 'coef' && a.k !== 'const' ? I18n.t(say[a.t]) : a.t;
    }).join(' ');
  };

  /* ---------------- setting ----------------
     Sizes are in ems, so one layout serves a block of any size. */
  var WORD = 0.84, SUP = 0.6, RAISE = 0.42, BASE = 0.34, ITALIC = 0.03, OP = 0.17, TIMES = 0.13, MARGIN = 0.16;
  var probe = T.canvas(8, 8).ctx, adv = {};
  var LETTERS = 'italic 400 {px} "Swifty Math", ' + T.MATH_FONT, DIGITS = '600 {px} ' + T.NUM_FONT;
  /* The face of a letter, or of a digit or a sign, at px pixels. */
  L.font = function (letter, px) { return (letter ? LETTERS : DIGITS).replace('{px}', px + 'px'); };
  function font(tok, px) { return L.font(tok.k === 'var', tok.k === 'pow' ? px * SUP : px); }
  /* Start fetching both faces now; main.js waits for them before anything is painted. */
  L.loadFonts = function () {
    if (!document.fonts || !document.fonts.load) return Promise.resolve();
    return Promise.all([document.fonts.load('italic 400 64px "Swifty Math"', 'abcpqxyz'), document.fonts.load('600 64px "Nunito"', '0123456789+\u2212=\u00d7')])['catch'](function () { /* the stand-in faces */ });
  };
  L.loadFonts();
  function advance(tok) {
    var k = tok.k === 'var' ? 'v' : tok.k === 'pow' ? 'p' : 'n', id = k + tok.t;
    if (adv[id] === undefined) { probe.font = font(tok, 200); adv[id] = probe.measureText(tok.t).width / 200; }
    return adv[id];
  }
  /* Gives every token x (its left edge) and w; the row is centred on 0. Returns its whole width.
     tight: signs stand as close as on the blocks of the gate, where there is less room. */
  L.setRow = function (toks, tight) {
    var x = 0;
    if (toks.length === 1 && toks[0].k === 'word') { x = L.textTex(toks[0].t, 700).ink * WORD; toks[0].x = -x / 2; toks[0].w = x; return x; }
    toks.forEach(function (a, i) {
      var prev = toks[i - 1], next = toks[i + 1];
      if (a.k === 'pow') x += ITALIC;
      var pad = a.k === 'op' || a.k === 'eq' ? (tight ? 0.032 : OP) : a.k === 'times' ? TIMES : 0;
      if (pad && prev) x += pad;
      a.x = x; a.w = advance(a);
      x += a.w + (pad && next ? pad : 0) + (a.k === 'neg' && a.t === '+' ? 0.02 : 0);      // (a term that has come away with its plus)
    });
    toks.forEach(function (a) { a.x -= x / 2; });
    return x;
  };
  L.exprWidth = function (expr) { return L.setRow(L.parse(expr)); };
  /* How far down it reaches from the middle of the row: a y further than a 5. */
  L.foot = function (expr) { return Math.max.apply(null, L.parse(expr).map(function (a) { var g = L.glyph(a); return g.foot === undefined ? BASE : -g.foot; })); };

  /* ---------------- painting ---------------- */
  var EM = 190, glyphs = {};
  // clear ground that is white, not black, so that soft edges do not turn grey when they are scaled
  // sizes that can be halved three times: the smaller pictures the graphics card makes stay sharp and even
  function whole(v) { return Math.ceil(v / 8) * 8; }
  L.LINE = 1.16;                                     // from line to line, in ems
  function clear(ctx, w, h) { ctx.fillStyle = 'rgba(255,255,255,0.004)'; ctx.fillRect(0, 0, w, h); }

  /* One glyph in white: { tex, w, h: the picture's size in ems, dx, dy: where its middle lies from
     the token's left edge and from the middle of the row, top, foot: how far its ink goes up and down from there }. */
  L.glyph = function (tok) {
    if (tok.k === 'word') { var q = L.textTex(tok.t, 700); return { tex: q.tex, w: q.w * WORD, h: q.h * WORD, dx: q.ink * WORD / 2, dy: 0 }; }
    var id = (tok.k === 'var' ? 'v' : tok.k === 'pow' ? 'p' : 'n') + tok.t;
    if (glyphs[id]) return glyphs[id];
    var w = advance(tok), size = tok.k === 'pow' ? SUP : 1, W = whole((w + MARGIN * 2) * EM), H = whole((size * 1.32) * EM);
    var A = T.canvas(W, H), ctx = A.ctx, by = size * 0.98 * EM;
    clear(ctx, W, H);
    ctx.font = font(tok, EM); ctx.textBaseline = 'alphabetic'; ctx.fillStyle = '#fff';
    ctx.fillText(tok.t, MARGIN * EM, by);
    var up = -BASE + (tok.k === 'pow' ? RAISE : 0), ink = ctx.measureText(tok.t);          // the baseline, from the middle of the row
    return (glyphs[id] = { tex: T.toTex(A.c, { wrap: false }), w: W / EM, h: H / EM, dx: W / EM / 2 - MARGIN, dy: up + (by - H / 2) / EM, top: up + ink.actualBoundingBoxAscent / EM, foot: up - ink.actualBoundingBoxDescent / EM });
  };

  /* Text in white, for words on the wall. {3x} is set as mathematics, \u25a1 is an empty square; a line break starts a new line
     (left: the lines begin at the same place, otherwise they are centred).
     Returns { tex, w, h, ink: the longest line's width, rows } in ems of the text. */
  var TEM = 104, texts = {};
  function pieces(text) {
    return String(text).split(/(\{[^}]*\}|\u25a1)/).filter(Boolean).map(function (p) {
      return p === '\u25a1' ? { square: true } : p.charAt(0) === '{' ? { math: L.parse(p.slice(1, -1)) } : { t: p };
    });
  }
  L.textTex = function (text, weight, left) {
    var id = (weight || 600) + (left ? 'l|' : '|') + text;
    if (texts[id]) return texts[id];
    var f = (weight || 600) + ' ' + TEM + 'px ' + T.FONT, MK = 1.08, LINE = L.LINE;
    var rows = String(text).split('\n').map(function (row) {
      var x = 0, list = pieces(row);
      list.forEach(function (p) {
        p.x = x;
        if (p.square) p.w = 0.72 * TEM; else if (p.math) { p.w = L.setRow(p.math) * MK * TEM; } else { probe.font = f; p.w = probe.measureText(p.t).width; }
        x += p.w;
      });
      return { list: list, w: x };
    });
    var x = Math.max.apply(null, rows.map(function (r) { return r.w; })), high = TEM * (1.42 + (rows.length - 1) * LINE);
    var W = whole(x + 0.28 * TEM), H = whole(high), A = T.canvas(W, H), ctx = A.ctx;
    clear(ctx, W, H);
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#fff'; ctx.lineJoin = 'round'; ctx.textBaseline = 'alphabetic';
    rows.forEach(function (r, i) {
      var x0 = (W - x) / 2 + (left ? 0 : (x - r.w) / 2), by = (H - high) / 2 + TEM * (1.02 + i * LINE);
      r.list.forEach(function (p) {
        if (p.square) { ctx.lineWidth = 0.085 * TEM; ctx.lineJoin = 'miter'; ctx.strokeRect(x0 + p.x + 0.06 * TEM, by - 0.63 * TEM, 0.6 * TEM, 0.6 * TEM); ctx.lineJoin = 'round'; return; }
        if (!p.math) { ctx.font = f; ctx.fillText(p.t, x0 + p.x, by); return; }
        p.math.forEach(function (a) {
          ctx.font = font(a, TEM * MK);
          var gx = x0 + p.x + p.w / 2 + a.x * TEM * MK, gy = by - (a.k === 'pow' ? RAISE * TEM * MK : 0);
          ctx.fillText(a.t, gx, gy);
        });
      });
    });
    return (texts[id] = { tex: T.toTex(A.c, { wrap: false }), w: W / TEM, h: H / TEM, ink: x / TEM, rows: rows.length });
  };

  /* A line of locales/locales.json as it is shown: | is a moment for the voice (js/voice.js), ~ a place where a
     line may be broken on a phone that is held upright. */
  L.line = function (text, broken) { return String(text).replace(/\|/g, '').replace(/~/g, broken ? '\n' : ' '); };
  /* The same text for the page: words as they are, {3x} as mathematics, *terms* as a key word. */
  L.html = function (text) {
    function esc(s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\w+-\w+/g, '<span class="nw">$&</span>'); }
    return String(text).split(/(\{[^}]*\}|\*[^*]+\*)/).filter(Boolean).map(function (p) {
      if (p.charAt(0) === '*') return '<em>' + L.html(p.slice(1, -1)) + '</em>';
      if (p.charAt(0) !== '{') return esc(p);
      return '<span class="m">' + L.parse(p.slice(1, -1)).map(function (a) {
        if (a.k === 'var') return '<i>' + a.t + '</i>';
        if (a.k === 'word') return esc(a.t);
        if (a.k === 'pow') return '<sup>' + a.t + '</sup>';
        return a.k === 'op' || a.k === 'eq' || a.k === 'times' ? '<b class="o">' + a.t + '</b>' : '<b>' + a.t + '</b>';
      }).join('') + '</span>';
    }).join('');
  };
  L.plain = function (text) { return L.line(text).replace(/[{}*]/g, ''); };

  /* The fonts arrive after the page: what was measured or painted before that is thrown away. */
  L.forgetGlyphs = function () {
    [glyphs, texts].forEach(function (o) { for (var k in o) { o[k].tex.dispose(); delete o[k]; } });
    for (var a in adv) delete adv[a];
  };
})();
