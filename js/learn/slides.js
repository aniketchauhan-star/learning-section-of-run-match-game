/* Rune Match learning section: the slides, 6 to 99, as in the learning storyboard.
   (Slides 1 to 5 and 100 play at the gate, js/main.js; 64 to 70 are hidden in the storyboard; 98 is
   what happens on slide 96 after a wrong answer.)

   Each slide has its line (its key in locales/locales.json, word for word the storyboard's) and
   play(S), which goes along with it: S.at(1) is the moment of the first mark | in the line, S.at(2) of
   the second. Things come one after the other, each on the word that names it (S.come, S.instead,
   S.show). What the voice speaks of just then stands in full light, down to a single letter on a block,
   and all else falls back (S.look, S.light, S.trace). When the line is over everything is in full light
   again, and the wall shows what the storyboard's page does (S.calm): what was lit up only to go with a
   word is quiet. All of these: js/learn/lesson.js.

   Building stones of a picture (Tile block, W words, P box with a list, D box to drag into, V column,
   H row): js/learn/stage.js. What stands together has a small gap, what is to be told apart a large one;
   where it all goes the stage works out. phone, tgap and tall: what is different on a tall screen. */
(function () {
  'use strict';
  var RM = window.RM, L = RM.learn, C = L.COLOR, B = L.B, Tile = B.T, W = B.W, P = B.P, D = B.D, R = B.R, X = B.X, V = B.V, H = B.H;

  L.PARTS = [{ name: 'mTerms', from: 6 }, { name: 'mParts', from: 12 }, { name: 'mLike', from: 26 }, { name: 'mPoly', from: 71 }];
  L.slides = {}; L.order = [];

  /* o: { task: something is asked, center: the line stands alone, on a large scroll in the middle,
          name, fill: how the slide is called in the list of slides (if not by its line), rest } */
  function slide(n, say, play, o) { L.slides[n] = Object.assign({ n: n, say: say, play: play }, o || {}); L.order.push(n); }
  var GAP = 0.3;                   // seconds from one thing to the next of its kind, when they come or light up in a row
  function range(n, f) { var a = []; for (var i = 0; i < n; i++) a.push(f(i)); return a; }
  /* Words for the wall: on a screen held upright a long line is broken where its ~ is. */
  function words(S, key) { return L.line(T(key), S.high); }
  /* Words on a block. */
  function word(text) { return '"' + text; }
  /* Is it a phone or a tablet held upright? There things stand one under the other. */
  function high() { return room().high; }
  function room() { return L.lesson.stage.ov.board.D; }

  /* One block, alone: it is what counts, so it is large, and it is always equally high, whatever stands on it.
     o: more for the block, phone: what it has on a tall screen, under: with words under it (then these are its picture's) */
  function lone(under) { return { wider: 1.15, higher: 2, air: under ? 0.94 : 0.74, phone: { most: 2.0, wider: 1.25, higher: 3, air: (room().long ? 0.4 : 0.5) + (under ? 0.12 : 0) } }; }
  function alone(key, e, o, phone) { var f = lone(); Object.assign(f.phone, phone); return Tile(key, e, Object.assign({ size: 'big' }, f, o)); }

  /* What counts: the numbers before them go pale, so that the letters are what is seen (COUNT). LETTERS: in mint, as long
     as the line speaks of them. */
  var PALE = ['coef', 'pale'], LETTERS = ['vars', 'teal'], COUNT = [PALE], BOTH = ['l', 'r'];
  /* ================ 1. Terms ================ */
  L.first = function () { return alone('x', 'x+y+2'); };
  slide(6, 's06Look', async function (S) {
    S.scene(L.first());
    await S.at(1); S.hop('x');
  });

  /* (together the parts are as wide as the whole they come from) */
  function parts(o) { return H(0.42, ['x', '+y', '+2'].map(function (e, i) { return Tile('p' + i, e, Object.assign({ from: ['x', 'term:' + i] }, o)); }), { eq: true, full: true, tgap: 0.25 }); }
  slide(7, 's07Break', async function (S) {
    S.scene(V(0.5, [Tile('x', 'x+y+2', { size: 'main' }), parts({ hide: true })], { eq: true, clear: true, wider: 1.5, phone: { higher: 1.8 } }));
    await S.at(1); S.hop('x');
    await S.at(2, 0.3); S.sfx('energy', { volume: 0.5 });
    await S.each([0, 1, 2], 0.42, function (i) { S.look(['x/term:' + i, 'p' + i], i); S.show('p' + i); });
    await S.wait(0.7);
  });

  slide(8, 's08Terms', async function (S) {
    var all = ['p0', 'p1', 'p2'];
    S.scene(V(0.6, [Tile('x', 'x+y+2', { size: 'main' }), parts(), W('w', T('wTermsName'), { s: 0.84, weight: 700, color: C.key, hide: true, phone: { s: 0.7 } })], { eq: true, wider: 1.6, phone: { higher: 1.8 } }));
    await S.at(1); S.look(all); S.hop(all, 0.14);
    await S.at(2); S.show('w'); S.link(all, 'w');
    await S.wait(0.9);
  });

  slide(9, 's09Select', async function (S) {
    var right = ['a\u00b2', '+a', '\u22123'];
    /* (the words under the boxes come when these have been answered: until then their place is not left empty) */
    function pic(done) { return V(0.5, [Tile('e', 'a\u00b2+a\u22123', { size: 'main' }), H(0.42, range(3, function (i) { return P('s' + i, done ? { has: right[i], shut: true } : { hide: true }); }), { eq: true, full: true, tgap: 0.3 })].concat(done ? W('n', T('wTerms')[3], { s: 0.74, phone: { s: 0.7 } }) : []), { eq: true, phone: { higher: 1.8 } }); }
    S.scene(pic());
    await S.come(1, ['s0', 's1', 's2'], 0.16);
    S.at(2).then(function () { S.hop('e'); });
    await S.fill({
      boxes: {
        s0: { of: ['a\u00b2', '\u2212a\u00b2', 'a'], right: right[0], name: T('aFirst') },
        s1: { of: ['+a', '\u2212a', '+a\u00b2'], right: right[1], name: T('aSecond') },
        s2: { of: ['3', '\u22123', '+3'], right: right[2], name: T('aThird') }
      },
      wrong: function (k) { return k === 's2' ? { say: 'fbSign', mark: ['e', 'term:2'] } : { say: 'fbRead', mark: ['e', k === 's0' ? 'term:0' : 'term:1'], look: 'e' }; }
    });
    await S.wait(0.8);
    S.scene(pic(true));
    var said = S.say('s09Sign', { yes: true }), signs = ['e', 's1', 's2'];
    await S.at(1); S.look(['s0', 's1', 's2']);
    await S.at(2); S.light(signs, function (k) { return [[k === 'e' ? 'op' : 'neg', 'y']]; }, 0.2);
    await said; await S.wait(0.5);
    S.look(null); S.marks(signs, [], true);
  }, { task: true });

  /* Three expressions side by side, each block as wide as its own needs; on a phone held upright one stands under the other.
     under(q, i): what stands under each; on a tablet held upright there are three rows, and it stands beside its expression. */
  function three(list, under, o) {
    var cells = list.map(function (q, i) { return [Tile(q[0], q[1], Object.assign({ size: 'three' }, q[3]))].concat(under ? under(q, i) : []); }), more = cells[0].length > 1;
    if (room().square && room().tall) return V(0.34, cells.map(function (c) { return more ? H(0.4, [c[0], V(0.2, c.slice(1))]) : c[0]; }), Object.assign({ eq: true, clear: !more }, o, { wider: 3, higher: 1.6 }));
    return H(0.42, cells.map(function (c) { return V(0.3, c, { eq: true, tgap: 0.2 }); }), Object.assign({ eq: room().tall, tall: 'v', tgap: more ? 0.4 : 0.3, higher: more || room().tall ? 1.6 : 1.3 }, o));
  }
  var THREE = [['a', '3x', 1], ['b', 'x+2', 2], ['c', 'x+y+2', 3]];
  var ABC = ['a', 'b', 'c'];
  slide(10, 's10Count', async function (S) {
    S.scene(three(THREE, function (q) { return [Tile('n' + q[0], word(T('wTermsAsk')), { size: 'three', skin: 'plate', h: 1.4, fs: 0.84, hide: true, phone: { h: 1.05, fs: 0.62 } })]; }), { gap: 0.18 });
    await S.come(1, ['na', 'nb', 'nc'], 0.16);
    S.at(2).then(function () { S.hop(ABC, 0.15); });
    await S.count({ sets: { a: { n: 1, out: 'na' }, b: { n: 2, out: 'nb' }, c: { n: 3, out: 'nc' } }, text: function (n) { return word(T('wTerms')[n]); } });
  }, { task: true });

  /* The first n terms of an expression. */
  function terms(n) { return range(n, function (i) { return ['term:' + i, 'y']; }); }
  slide(11, 's11Notice', async function (S) {
    S.scene(three(THREE, function (q) { return [W('w' + q[0], T('wTerms')[q[2]], { s: 0.84, hide: true, phone: { s: 0.6 } })]; }));
    await S.at(1); S.hop(ABC, 0.14);
    for (var i = 0; i < 3; i++) {
      await S.at(i + 2);
      S.hop(ABC[i]); S.trace(ABC[i], terms(i + 1), 0.2, ['w' + ABC[i]]); S.show('w' + ABC[i]);
    }
    await S.wait(0.7);
    await S.calm(ABC);
  });

  /* ================ 2. Parts of a term ================ */
  function one(e, o) { return alone('t', e, o); }
  slide(12, 's12Now', async function (S) {
    await S.instead(1, one('3x'));
    await S.at(2); S.hop('t');
  });
  /* What it is the same as is written while it is said: the sign =, the number, \u00d7 and the letter, each on its word (n: the
     mark of the first of them). Each comes out of the one it stands for. */
  async function spell(S, whole, n) {
    await S.at(n, 0.25); S.sfx('tile_swap', { volume: 0.4 }); S.scene(one(whole, { hold: 'r.all' }));
    await S.at(n + 1); S.look('t/coef'); S.bring('t', 'r.coef');
    await S.at(n + 2); S.look('t/times', true); S.bring('t', 'times');
    await S.at(n + 3); S.look('t/var'); S.bring('t', 'r.var');
    await S.wait(0.8);
  }
  slide(13, 's13Write', async function (S) {
    S.scene(one('3x'));
    await S.at(1); S.hop('t');
    await spell(S, '3x=3\u00d7x', 2);
  });
  slide(14, 's14Coef', async function (S) {
    S.scene(one('3x=3\u00d7x'));
    await S.at(1); S.light('t', [['r.coef', 'y']]);
    await S.at(2); S.beat('t', 'r.coef');
  });
  slide(15, 's15Var', async function (S) {
    S.scene(one('3x=3\u00d7x'));
    await S.at(1); S.light('t', [['r.var', 't']]);
    await S.at(2); S.beat('t', 'r.var');
  });

  slide(16, 's16Identify', async function (S) {
    function ask(i, text) { return V(0.16, [W('w' + i, T(text), { s: 0.58, hide: true, phone: { s: 0.5 } }), P('s' + i, { min: 3.9, h: 1.3, fs: 0.92, hide: true, phone: { min: 3.1, h: 1.1, fs: 0.72 } })]); }
    S.scene(V(0.5, [Tile('t', '5y', { size: 'big', min: 3.9, phone: { min: 3.1 } }), H(0.6, [ask(0, 'wCoef'), ask(1, 'wVar')], { eq: true, tall: 'v', tgap: 0.34 })], { tgap: 0.42 }));
    await S.come(1, ['w0', 's0'], 0.12); await S.come(2, ['w1', 's1'], 0.12);
    S.at(3).then(function () { S.hop('t'); });
    await S.fill({
      boxes: { s0: { of: ['5', 'y', '5y'], right: '5', name: T('wCoef') }, s1: { of: ['5', 'y', '5y'], right: 'y', name: T('wVar') } },
      wrong: function (k) { return { say: k === 's0' ? 'fbNumber' : 'fbLetter', look: ['t', 'w' + k.charAt(1)] }; }
    });
    S.marks('t', [['coef', 'y'], ['var', 't']], true);
    await S.say('fbYes', { yes: true });
  }, { task: true });

  slide(17, 's17What', async function (S) {
    S.scene(one('x'));
    await S.at(1); S.hop('t');
  });
  slide(18, 's18Write', async function (S) {
    S.scene(one('x'));
    await S.at(1); S.hop('t');
    await spell(S, 'x=1\u00d7x', 2);
  });
  slide(19, 's19One', async function (S) {
    S.scene(one('x=1\u00d7x'));
    await S.at(1); S.look('t/r.all');
    await S.at(2); S.light('t', [['r.coef', 'y']]);
  });
  slide(20, 's20Minus', async function (S) {
    S.scene(one('\u2212y'));
    await S.at(1); S.hop('t');
    await S.at(2, 0.25); S.sfx('tile_swap', { volume: 0.4 }); S.scene(one('\u2212y=\u22121\u00d7y', { hold: 'r.all' }));
    await S.at(3); S.bring('t', 'r.coef'); S.light('t', [['r.coef', 'y']]);
    await S.wait(0.4); S.bring('t', 'times,r.var');
    await S.wait(0.7);
  });

  slide(21, 's21SoFar', async function (S) {
    S.scene(one('x+y+2'));
    await S.at(1); S.look(['t/term:0', 't/term:1']); S.beat('t', 'body:0,body:1');
    await S.at(2); S.trace('t', [['var:x', 't'], ['var:y', 't']]);
  });
  slide(22, 's22But', async function (S) {
    S.scene(one('x+y+2'));
    await S.at(1); S.look('t/const+'); S.beat('t', 'const+');
    await S.at(2); S.light('t', [['const+', 'y']]);
  });
  slide(23, 's23Constant', async function (S) {
    S.scene(V(0.26, [one('x+y+2', { m: [['const+', 'y']] }), W('w', T('wConst'), { s: 0.8, under: ['t', 'const+'], hide: true, phone: { s: 0.6 } })], Object.assign({ tight: true }, lone(true))));
    await S.at(1); S.look('t/const+'); S.beat('t', 'const+');
    await S.at(2); S.show('w');
  });

  var PIECES = [['wCoefA', '6'], ['wCoefB', '\u22124'], ['wConst', '9']];
  /* The name of each part of the expression over its box, or its block (f). hide: they come later. */
  function named(f, hide) { return V(0.6, [Tile('e', '6a\u22124b+9', { size: 'main' }), H(0.42, PIECES.map(function (q, i) { return V(0.18, [W('w' + i, T(q[0]), { s: 0.54, hide: hide, phone: { s: 0.46 } }), f(q, i)]); }), { eq: true, full: true, tall: 'v', tgap: 0.26 })], { eq: true, tgap: 0.42 }); }
  slide(24, 's24Identify', async function (S) {
    S.scene(named(function (q, i) { return P('s' + i, { min: 3.4, hide: true, phone: { min: 3.1 } }); }, true));
    await S.come(1, ['w0', 's0', 'w1', 's1'], 0.16); await S.come(2, ['w2', 's2'], 0.12);
    await S.fill({
      boxes: {
        s0: { of: ['6', 'a', '9'], right: '6', name: T('wCoefA') },
        s1: { of: ['4', '\u22124', 'b'], right: '\u22124', name: T('wCoefB') },
        s2: { of: ['9', '\u22124', '6'], right: '9', name: T('wConst') }
      },
      wrong: function (k, got) {
        var term = { s0: 'term:0', s1: 'term:1', s2: 'const' }[k];
        return { say: k === 's0' ? 'fbByA' : k === 's2' ? 'fbConstant' : got === '4' ? 'fbSign' : 'fbByB', mark: ['e', term], look: ['e/' + term, 'w' + k.charAt(1)] };
      }
    });
    await S.wait(0.5);
  }, { task: true });
  slide(25, 's25Great', async function (S) {
    S.scene(named(function (q, i) { return Tile('q' + i, q[1], { was: 's' + i, size: 'box', min: 3.4, phone: { min: 3.1 } }); }));
    S.right(['q0', 'q1', 'q2']);
    var part = [['coef:6', 'y'], ['coef:4+', 'y'], ['const', 'y']];
    await S.at(1);
    await S.each(part, 0.55, function (m, i) { S.look(['e/' + m[0], 'w' + i, 'q' + i]); S.marks('e', part.slice(0, i + 1)); });
    await S.calm(['e', 'q0', 'q1', 'q2']);
  });

  /* ================ 3. Like and unlike terms ================
     Two blocks, with room between them: two things that are compared. (On a phone held upright one stands under the other,
     so that both can be large.) o: { m: the marks both have, l, r: more for each,
       notes: [words under the left one, words under the right one], v: words under both, when it has been found out,
       wider: how much they may be stretched }. On a wide screen two blocks alone are always equally high. */
  function two(a, b, o) {
    o = o || {};
    var B = room(), up = B.high, tablet = up && !B.long;
    var more = { size: 'pair', m: o.m, phone: !up ? null : tablet && o.notes ? { h: 2.3, fs: 1.75, min: 4.0 } : { h: 1.9, fs: 1.3, min: 4.0 } };
    var l = Tile('l', a, Object.assign({}, more, o.l)), r = Tile('r', b, Object.assign({}, more, o.r));
    function under(list) { return tablet && list.length > 1 ? H(0.7, list) : list; }          // (on a tablet held upright beside each other, so that the blocks can be larger)
    var row = H(0.5, o.notes ? [V(0.3, [l].concat(under(o.notes[0]))), V(0.3, [r].concat(under(o.notes[1])))] : [l, r], { eq: true, tall: up ? 'v' : 'h', tgap: up ? 0.6 : 0.4, most: 2.2, wider: o.wider });
    if (!up && !o.notes && !o.v) Object.assign(row, { higher: 1.9, air: Math.min(0.78, 0.8 * (B.x1 - 0.25) / (B.y1 - B.y0)) });
    return o.v ? V(0.24, [row, W('v', T(o.v), { s: 1.0, weight: 700, color: C.key, hide: true, phone: { s: 0.7 } })], { tgap: 0.4, most: 2.2, higher: up ? 0 : 1.7 }) : row;
  }
  /* The slide that says what the two are: they belong together, or not. That is found out on the last mark of its line, and
     on it the name for it comes under them, in the middle of the wall: "Like terms" or "Unlike terms". (Its place is free from
     the start: nothing moves when it comes.)
     o: more for two(), or what gives it; why(S): what the line names before that, as the reason. */
  function verdict(n, say, a, b, like, o, why) {
    slide(n, say, async function (S) {
      var more = Object.assign({ m: COUNT, v: like ? 'wLike' : 'wUnlike' }, typeof o === 'function' ? o() : o);
      S.scene(two(a, b, more));
      if (why) await why(S);
      await S.at(T(say).split('|').length - 1);
      S.look(null);
      S.sfx(like ? 'match' : 'energy', { volume: 0.4 });
      S.show('v'); S.join(like);
      await S.wait(0.7);
      if (why) { await S.over(); await S.wait(0.3); S.marks(BOTH, more.m, true); }
    });
  }
  /* Two new terms take the place of the last two: the first on the n-th mark, the second on the next. */
  async function meet(S, n, tree) { await S.instead(n, tree, 'l'); await S.come(n + 1, 'r'); }

  slide(26, 's26Compare', async function (S) {
    await meet(S, 1, two('3x', '5x'));
    S.hop(BOTH, 0.2);
  });
  slide(27, 's27Notice', async function (S) {
    S.scene(two('3x', '5x'));
    await S.at(1); S.light(BOTH, [['coef', 'y']], 0.4);
    await S.at(2); S.look(null); S.marks(BOTH, [], true); S.hop(BOTH, 0.2);
    await S.at(3); S.light(BOTH, [PALE, ['var', 't']]);
    await S.calm(BOTH, COUNT);
  });
  verdict(28, 's28Like', '3x', '5x', true);
  slide(29, 's29What', async function (S) {
    S.scene(two('3x', '5x', { m: COUNT }));
    await S.at(1); S.look(['l/var', 'r/var']); S.beat(BOTH, 'var');
    await S.at(2, 0.25); S.sfx('tile_flip', { volume: 0.5 }); S.write('r', '3y'); S.marks(BOTH, [PALE, ['var', 'p']], true);
    await S.wait(0.6);
    await S.calm(BOTH, COUNT);
  });
  slide(30, 's30Both', async function (S) {
    S.scene(two('3x', '3y', { m: COUNT }));
    await S.at(1); S.light(BOTH, [['coef', 'y']]);
    await S.at(2); S.light(BOTH, [PALE, ['var', 'p']]);
    await S.calm(BOTH, COUNT);
  });
  verdict(31, 's31Unlike', '3x', '3y', false);

  slide(32, 's32Alike', async function (S) {
    await meet(S, 1, two('3xy', '5xy'));
    S.hop(BOTH, 0.2);
  });
  slide(33, 's33Without', async function (S) {
    S.scene(two('3xy', '5xy'));
    await S.at(1); S.hop(BOTH, 0.16);
    await S.at(2); await S.each(BOTH, GAP, function (k) { S.marks(k, COUNT); });
  });
  slide(34, 's34Same', async function (S) {
    S.scene(two('3xy', '5xy', { m: COUNT }));
    await S.at(1); S.light(BOTH, [PALE, ['vars', 't']]);
    await S.at(2); S.beat(BOTH, 'vars');
    await S.calm(BOTH, COUNT);
  });
  verdict(35, 's35Like', '3xy', '5xy', true);
  slide(36, 's36Change', async function (S) {
    S.scene(two('3xy', '5xy'));
    await S.at(1); S.look('r/var:y'); S.beat('r', 'var:y');
    await S.at(2, 0.2); S.sfx('tile_flip', { volume: 0.5 }); S.write('r', '5xz'); S.look('r/var:z'); S.marks('r', [['var:z', 'p']], true);
    await S.wait(0.6);
    await S.calm('r');
  });
  slide(37, 's37Other', async function (S) {
    S.scene(two('3xy', '5xz', { m: COUNT }));
    await S.at(1); S.light(BOTH, [PALE, ['var:x', 't']]);
    await S.at(2); S.light(BOTH, function (k) { return [PALE, [k === 'l' ? 'var:y' : 'var:z', 'p']]; });
    await S.calm(BOTH, COUNT);
  });
  slide(38, 's38All', async function (S) {
    var x = ['var:x', 't'];
    S.scene(two('3xy', '5xz', { m: COUNT }));
    await S.at(1); S.hop(BOTH, 0.16);
    await S.at(2); S.light(BOTH, [PALE, x]);
    await S.at(3); S.light(BOTH, function (k) { return [PALE, x, [k === 'l' ? 'var:y' : 'var:z', 'p']]; }, 0);
    await S.calm(BOTH, COUNT);
  });
  verdict(39, 's31Unlike', '3xy', '5xz', false);

  slide(40, 's40Enough', async function (S) {
    await S.instead(0, two('4x\u00b2', '7x', { m: COUNT }), BOTH, GAP);
    await S.at(1); S.light(BOTH, [PALE, ['var', 't']]);
    await S.calm(BOTH, COUNT);
  });
  function power(k, n, hide) { return [W('n' + k, T('wPower', { count: n }), { s: 0.7, hide: hide, phone: { s: 0.56 } })]; }
  slide(41, 's41Powers', async function (S) {
    S.scene(two('4x\u00b2', '7x', { m: COUNT, notes: [power('l', 2, true), power('r', 1, true)] }));
    await S.at(1); S.light(BOTH, [PALE, ['var', 't']], 0.2);
    await S.at(2); S.write('r', '7x\u00b9'); S.marks('r', [PALE, ['var', 't']], true);
    await S.at(3);
    await S.each(BOTH, 0.45, function (k, i) { S.look([k + '/vars', 'n' + k], i); S.marks(k, [PALE, ['var', 'teal'], ['pow', 'p']]); S.show('n' + k); });
    await S.wait(0.3);
    await S.calm(BOTH, COUNT);
  });
  verdict(42, 's42Unlike', '4x\u00b2', '7x\u00b9', false, function () { return { notes: [power('l', 2), power('r', 1)] }; },
    async function (S) { await S.at(1); S.light(BOTH, [PALE, ['pow', 'p']], GAP, ['nl', 'nr']); });

  slide(43, 's43Look', async function (S) {
    await meet(S, 1, two('3a\u00b2', '\u22125a\u00b2', { m: COUNT }));
  });
  slide(44, 's44Match', async function (S) {
    S.scene(two('3a\u00b2', '\u22125a\u00b2', { m: COUNT }));
    await S.at(1); S.light(BOTH, [PALE, ['var', 't']]);
    await S.at(2); S.light(BOTH, [PALE, ['vars', 't']]);
    await S.calm(BOTH, COUNT);
  });
  verdict(45, 's45Like', '3a\u00b2', '\u22125a\u00b2', true);

  /* The letters x and y of a term, in this order, each lit up for itself. */
  function xy(a, b) { return [['var:' + a, 't'], ['var:' + b, 't']]; }
  slide(46, 's46More', async function (S) {
    await S.instead(1, two('3x\u00b2y', '5xy\u00b2'), BOTH, 0.35);
    await S.at(2); S.trace(BOTH, xy('x', 'y'), 0.22);
    await S.calm(BOTH);
  });
  slide(47, 's47Compare', async function (S) {
    function ask(say, k) { return H(0.26, [W('w' + k, T(say), { s: 0.5, hide: true, phone: S.high ? null : { s: 0.38 } }), P(k, { size: 'bit', min: 1.9, hide: true, phone: S.high ? { min: 1.7, h: 1.0 } : { min: 0.95 } })], { tgap: S.high ? 0.24 : 0.1 }); }
    S.scene(two('3x\u00b2y', '5xy\u00b2', { m: COUNT, notes: [[ask('wPowerXIs', 's0'), ask('wPowerYIs', 's1')], [ask('wPowerXIs', 's2'), ask('wPowerYIs', 's3')]], wider: 1.45 }));
    await S.come(1, ['ws0', 's0', 'ws1', 's1', 'ws2', 's2', 'ws3', 's3'], 0.07);
    S.at(2).then(function () { S.beat(BOTH, 'var'); });
    function box(t, v, right) { return { of: ['1', '2', '3'], right: right, name: T('aPowerIn', { letter: v, term: L.spoken(t) }) }; }
    await S.fill({
      boxes: { s0: box('3x\u00b2y', 'x', '2'), s1: box('3x\u00b2y', 'y', '1'), s2: box('5xy\u00b2', 'x', '1'), s3: box('5xy\u00b2', 'y', '2') },
      wrong: function (k) {
        var at = { s0: ['l', 'vars:x'], s1: ['l', 'vars:y'], s2: ['r', 'vars:x'], s3: ['r', 'vars:y'] }[k];
        return { say: { s0: 'fbAboveX', s1: 'fbOne', s2: 'fbOne', s3: 'fbAboveY' }[k], mark: at, look: [at.join('/'), 'w' + k] };
      }
    });
    await S.wait(0.6);
  }, { task: true });
  function powers(k, x, y, hide) { return [['x', T('wPowerX', { count: x })], ['y', T('wPowerY', { count: y })]].map(function (q) { return W(q[0] + k, q[1], { s: 0.64, hide: hide, phone: { s: 0.54 } }); }); }
  /* One letter of both terms with its power, and what is said of it under them: this is what is compared now. */
  function compare(S, v, style) { S.look(['l/vars:' + v, 'r/vars:' + v, v + 'l', v + 'r']); S.marks(BOTH, [PALE, ['vars:' + v, style]]); }
  slide(48, 's48Though', async function (S) {
    S.scene(two('3x\u00b2y', '5xy\u00b2', { m: COUNT, notes: [powers('l', 2, 1), powers('r', 1, 2)] }));
    await S.at(1); S.light(BOTH, [PALE, ['var', 't']]);
    await S.at(2); await S.each(['x', 'y'], 0.7, function (v) { compare(S, v, 'p'); });
    await S.calm(BOTH, COUNT);
  });
  verdict(49, 's31Unlike', '3x\u00b2y', '5xy\u00b2', false, function () { return { notes: [powers('l', 2, 1), powers('r', 1, 2)] }; });

  slide(50, 's50Compare', async function (S) {
    await meet(S, 1, two('3x\u00b2y', '\u22125x\u00b2y'));
  });
  slide(51, 's51Same', async function (S) {
    var all = xy('x', 'y');
    S.scene(two('3x\u00b2y', '\u22125x\u00b2y'));
    await S.at(1); S.hop(BOTH, 0.16);
    await S.at(2); await S.each(all, 0.45, function (m, i) { S.look(['l/' + m[0], 'r/' + m[0]], i); S.marks(BOTH, all.slice(0, i + 1)); });
    await S.calm(BOTH);
  });
  slide(52, 's52Power', async function (S) {
    S.scene(two('3x\u00b2y', '\u22125x\u00b2y', { m: COUNT, notes: [powers('l', 2, 1, true), powers('r', 2, 1, true)] }));
    await S.at(1); compare(S, 'x', 't'); S.show(['xl', 'xr'], 0.14);
    await S.at(2); compare(S, 'y', 't'); S.show(['yl', 'yr'], 0.14);
    await S.at(3); S.look(null); S.marks(BOTH, [PALE, ['vars', 't']]);
    await S.calm(BOTH, COUNT);
  });
  verdict(53, 's53Like', '3x\u00b2y', '\u22125x\u00b2y', true, function () { return { notes: [powers('l', 2, 1), powers('r', 2, 1)] }; }, async function (S) {
    await S.at(1); S.light(BOTH, [PALE, ['var', 't']]);
    await S.at(2); S.light(BOTH, [PALE, ['vars', 't']], GAP, ['xl', 'yl', 'xr', 'yr']);
  });

  slide(54, 's54Order', async function (S) {
    await S.instead(0, two('3xy', '5yx'), BOTH, GAP);
    await S.at(1); S.light(BOTH, [LETTERS]);
    await S.at(2); await S.trace(BOTH, function (k) { return k === 'l' ? xy('x', 'y') : xy('y', 'x'); }, 0.22);
    await S.wait(0.3);
    await S.calm(BOTH);
  });
  slide(55, 's55Order', async function (S) {
    var low = ['l2', 'r2'];
    function side(a, e, f) { return V(0.4, [Tile(a, e, { size: 'main' }), Tile(a + '2', f, { size: 'main', from: [a, 'all'], hide: true })], { tgap: 0.2 }); }
    S.scene(H(0.5, [side('l', '3xy', '3\u00d7x\u00d7y'), side('r', '5yx', '5\u00d7y\u00d7x')], { eq: true, tall: 'v', tgap: 0.6 }));
    await S.come(1, low, 0.2);
    await S.at(2); S.light(low, [LETTERS]);
    await S.at(3); S.look('r2/var'); S.sfx('tile_swap', { volume: 0.6 }); S.write('r2', '5\u00d7x\u00d7y'); S.marks('r2', [LETTERS], true);
    await S.at(4); S.look(low); S.hop(low, 0.12);
    await S.wait(0.6);
    await S.calm(low);
  });
  verdict(56, 's56Same', '3xy', '5xy', true, { m: [] }, async function (S) { await S.at(1); await S.wait(0.5); S.light(BOTH, [PALE, ['vars', 't']]); });      // (first the letters change places)
  slide(57, 's57Neither', async function (S) {
    await meet(S, 1, two('5', '\u22128'));
  });
  verdict(58, 's58Constant', '5', '\u22128', true, { m: [] }, async function (S) { await S.at(1); S.hop(BOTH, 0.16); });

  var RULES = ['s59Ignore', 's59Vars', 's59Powers', 's59Order'];
  slide(59, 's59Recap', async function (S) {
    var part = S.long ? { size: 'part', min: 3.2 } : { size: 'part', min: 3.2, h: 1.4, fs: 0.84 };
    var l = Tile('l', '3x\u00b2y', { size: 'main', min: 3.0, phone: part }), r = Tile('r', '\u22125yx\u00b2', { size: 'main', min: 3.0, phone: part });
    // (only on a phone held upright its rules need two lines)
    var rules = V(S.long ? 0.05 : S.tall ? 0.16 : 0.38, RULES.map(function (key, i) { return W('k' + i, L.line(T(key), S.long), { icon: 'tick', s: 0.57, hide: true, phone: { s: S.long ? 0.53 : 0.4 } }); }), { left: true });
    /* (on a wide screen the rules stand beside the two terms, not under them) */
    await meet(S, 1, V(0.42, (S.tall ? [H(0.35, [l, r], { eq: true }), rules] : [H(0.6, [V(0.3, [l, r], { eq: true }), rules])]).concat([
      W('v', T('wLikeYes'), { s: 0.8, weight: 700, color: C.key, hide: true, phone: { s: 0.74 } }),
      R('line', { w: 10.5, hide: true, phone: { w: 5.6 } }),
      W('c', words(S, 'wAllConst'), { s: 0.5, hide: true, phone: { s: 0.48 } })
    ]), { beside: true, tgap: 0.36 }));
    await S.over();
    /* One rule after the other; while it is said only this rule is in full light, and that part of the terms it speaks of. */
    async function rule(i, part, f) { S.look(['k' + i, 'l' + part, 'r' + part]); S.show('k' + i); S.sfx('tile_select', { volume: 0.4 }); var said = S.speak(RULES[i]); f(); await said; await S.wait(0.3); }
    await rule(0, '/coef', function () { S.beat(BOTH, 'coef'); S.wait(1.0).then(function () { S.look(['k0', 'l', 'r']); S.marks(BOTH, COUNT); }); });
    await rule(1, '/var', function () { S.marks(BOTH, [PALE, ['var', 't']]); });
    await rule(2, '/vars', function () { S.marks(BOTH, [PALE, ['vars', 't']]); });
    await rule(3, '/vars', function () { S.marks(BOTH, COUNT, true); S.at(1).then(function () { S.sfx('tile_swap', { volume: 0.5 }); S.write('r', '\u22125x\u00b2y'); S.marks('r', COUNT, true); }); });
    S.look(null); S.write('r', '\u22125yx\u00b2'); S.marks(BOTH, [], true);
    S.show('v'); S.join(true); S.sfx('match', { volume: 0.45 });
    await S.speak('s59Like'); await S.wait(0.9);
    S.look([]); S.show('line'); S.show('c');
    await S.speak('s59Const'); await S.wait(0.7);
  });

  /* The pairs, in the order in which they stand on slide 61. */
  var PAIRS = [['3x\u00b2y', '\u22122yx\u00b2'], ['4ab', '8ba'], ['\u22127', '6'], ['5xy\u00b2', '9y\u00b2x']];
  var RUNES = [['a0', 'b0', 'c0', 'd0'], ['b1', 'a1', 'c1', 'd1']];
  function rune(k) { return PAIRS['abcd'.indexOf(k.charAt(0))][+k.charAt(1)]; }
  slide(60, 's60Tap', async function (S) {
    var all = RUNES[0].concat(RUNES[1]), got = [];
    function stone(k) { return Tile('u' + k, rune(k), { size: 'four', phone: { min: 2.9 } }); }
    S.scene(V(0.62, [
      V(S.tall ? 0.24 : 0.5, S.tall ? range(4, function (r) { return H(0.24, [all[r * 2], all[r * 2 + 1]].map(stone), { eq: true }); }) : RUNES.map(function (row) { return H(0.5, row.map(stone), { eq: true }); }), { eq: true }),
      W('n', T('wMatched', { count: 0 }), { s: 0.6, phone: { s: 0.56 } })
    ], { tgap: 0.5 }), { gap: 0.09 });
    await S.pairs({
      blocks: all.map(function (k) { return 'u' + k; }),
      pair: function (a, b) {
        if (a.charAt(1) === b.charAt(1)) { got.push(a.charAt(1)); return true; }
        var p = letters(S.item(a).expr), q = letters(S.item(b).expr);
        return !p !== !q ? 'fbConstant' : p.replace(/\d/g, '') === q.replace(/\d/g, '') ? 'fbPowers' : 'fbVars';
      },
      matched: function (n) { var s = T('wMatched', { count: n }); S.item('n').say(s); S.item('n').node.e = s; }
    });
    L.colours = got;                       // each pair keeps the colour it was given
  }, { task: true });
  /* The letters of a term with their powers, in alphabetical order: "x2y1" for 3x²y. */
  function letters(e) {
    var t = L.parse(e), out = [];
    t.forEach(function (a, i) { if (a.k === 'var') out.push(a.t + (t[i + 1] && t[i + 1].k === 'pow' ? t[i + 1].t : '1')); });
    return out.sort().join('');
  }
  slide(61, 's61All', async function (S) {
    var order = L.colours && L.colours.length === 4 ? L.colours : ['a', 'b', 'c', 'd'];
    S.scene(V(0.26, ['a', 'b', 'c', 'd'].map(function (k) { var c = C.pairs[order.indexOf(k)]; return H(0.42, [0, 1].map(function (i) { return Tile('u' + k + i, rune(k + i), { size: 'cell', h: 1.2, fs: 0.86, min: 4.6, out: c, fine: true, phone: { min: 2.9, h: 1.0, fs: 0.62 } }); }), { tgap: 0.24 }); }), { eq: true, tgap: 0.2, wider: 1.5 }));
    S.look([]); S.face.mood('glad');
    await S.at(1); await S.each(['a', 'b', 'c', 'd'], GAP, function (k, i) { var pair = ['u' + k + '0', 'u' + k + '1']; S.look(pair, i); S.hop(pair); S.sfx('tile_select', { volume: 0.35, rate: 1 + 0.08 * i }); });
    S.look(null); S.bloom();
    await S.wait(0.8);
  });

  slide(62, 's62Recap', async function (S) {
    function pair(k, a, b, why) {
      function stone(i, e) { return Tile(k + i, e, { min: 2.5, phone: { min: 2.7, h: 1.5, fs: 1.04 }, hide: true }); }
      return V(0.26, [H(0.4, [stone(0, a), stone(1, b)], { tgap: 0.26 }), W(k + 'w', T(why), { s: 0.5, hide: true }), W(k + 'v', T('wUnlike'), { s: 0.68, weight: 700, color: C.key, hide: true, phone: { s: 0.58 } })], { tgap: 0.2 });
    }
    await S.instead(1, V(0.55, [H(1.5, [pair('p', '3x', '5y', 'wDiffVars'), pair('q', '4x\u00b2', '7x', 'wDiffPowers')], { tall: 'v', tgap: 0.45 }), R('line', { w: 11.4, hide: true, phone: { w: 5.6 } }), W('c', L.line(T('s62Rule'), S.tall), { s: 0.5, hide: true, phone: { s: 0.48 } })], { beside: true, tgap: 0.42 }), 'p0');
    await S.come(2, 'p1');
    await S.over();
    var p = ['p0', 'p1'], q = ['q0', 'q1'], said = S.speak('s62Vars');
    await S.at(1); S.light(p, [['var', 'p']], 0.2, ['pw']); S.show('pw');
    await S.at(2); S.look(p.concat('pw', 'pv')); S.show('pv'); await said; await S.wait(0.4);
    S.look(q); S.show(q, 0.2); said = S.speak('s62Powers');
    await S.at(1); S.light(q, [['var', 't']], 0.2);
    await S.at(2); S.light(q, [['vars', 'p']], 0.2, ['qw']); S.show('qw');
    await S.at(3); S.look(q.concat('qw', 'qv')); S.show('qv'); await said; await S.wait(0.4);
    S.look([]); S.show('line'); S.show('c');
    await S.speak('s62Rule'); await S.wait(0.7);
  });

  /* What is unlike 3x² goes into the boxes; for the two that are like it: what to say. */
  var UNLIKES = [['5x\u00b2', 'fbLike5'], ['7x'], ['\u22122y\u00b2'], ['4xy'], ['\u22128x\u00b2', 'fbLike8']];
  slide(63, 's63Drag', async function (S) {
    var blocks = UNLIKES.map(function (q, i) { return Tile('d' + i, q[0], { size: 'chip', min: 2.0, h: 1.2, fs: 0.74, hide: true, phone: { min: 1.9, h: 0.86, fs: 0.56 } }); }), slots = range(3, function (i) { return D('s' + i, { size: 'part', min: 2.7, fs: 0.78, hide: true, phone: { min: 1.95, fs: 0.6 } }); });
    S.scene(V(0.44, [Tile('m', '3x\u00b2', { min: 2.7, phone: { min: 3.0 } }), H(0.55, slots, { tgap: 0.35 }), S.tall ? V(0.24, [H(0.2, blocks.slice(0, 3)), H(0.2, blocks.slice(3))]) : H(0.32, blocks)], { tgap: 0.5 }));
    await S.come(1, ['d0', 'd1', 'd2', 'd3', 'd4'], 0.1); S.come(2, ['s0', 's1', 's2'], 0.12); S.point(3, 'm');
    await S.drag({
      blocks: range(5, function (i) { return 'd' + i; }), boxes: ['s0', 's1', 's2'], need: 3,
      group: function () { return ['s0', 's1', 's2']; }, name: function (b) { return T('aBox', { n: +b.charAt(1) + 1 }); },
      fits: function (k) { return UNLIKES[+k.charAt(1)][1] || true; }, look: function () { return 'm'; }
    });
    S.dim(['d0', 'd4'], 0.6);
    await S.say('fbYes', { yes: true });
  }, { task: true });

  /* ================ 4. Polynomials ================ */
  slide(71, 's71Group', async function (S) { S.scene(null); }, { center: true, rest: 0.8 });

  slide(72, null, async function (S) {
    S.scene(three(THREE), { gap: 0.4 });
    await S.wait(1.9); S.hop(ABC, 0.25); await S.wait(1.1);
  }, { name: 'm72' });
  slide(73, 's73More', async function (S) {
    S.scene(three(THREE));
    await S.at(1); S.hop(ABC, 0.16);
    await S.at(2); S.trace('a', terms(1));
    await S.at(3); await S.trace(['b', 'c'], function (k) { return terms(k === 'b' ? 2 : 3); }, 0.2);
    await S.wait(0.3);
    await S.calm(ABC);
  });
  /* A name that is to be remembered. */
  function big(key) { return W('g', T(key), { s: 1.0, weight: 700, color: C.key, hide: true, phone: { s: 0.86 } }); }
  slide(74, 's74Poly', async function (S) {
    S.scene(V(0.7, [three(THREE), big('wPolynomials')], { tgap: 0.55, higher: 1.6 }));
    await S.at(1); S.hop(ABC, 0.16);
    await S.at(2); S.show('g'); S.sfx('rune_light', { volume: 0.35 });
    await S.wait(0.7);
  });

  slide(75, 's75Look', async function (S) { await S.instead(1, alone('e', '3x\u00b2+2x+5', null, { size: 'main' })); });
  var POWERS = [['q0', '3x\u00b2', 2], ['q1', '2x', 1], ['q2', '5']];
  function kind(q) { return q[2] ? T('wPowerX', { count: q[2] }) : T('wConstant'); }
  slide(76, 's76Power', async function (S) {
    function chip(i) { return Tile('d' + i, word(kind(POWERS[i])), { size: 'chip', min: 3.5, hide: true, phone: { min: 2.95 } }); }
    S.scene(V(0.46, [Tile('e', '3x\u00b2+2x+5', { size: 'main', h: 1.5, phone: { h: 1.45 } }),
      H(0.42, POWERS.map(function (q, i) { return V(0.14, [Tile(q[0], q[1], { h: 1.2, fs: 0.88, from: ['e', 'body:' + i], hide: true, phone: { h: 1.2, fs: 0.8 } }), D('s' + i, { size: 'chip', min: 3.7, h: 1.12, hide: true, phone: { min: 3.4, h: 0.86 } })], { tall: 'h', tgap: 0.3 }); }), { eq: true, full: true, tall: 'v', tgap: 0.22 }),
      S.high ? V(0.18, [H(0.2, [chip(1), chip(2)]), chip(0)]) : H(0.42, [chip(1), chip(2), chip(0)], { eq: true, full: true })
    ], { eq: !S.high, tgap: 0.55 }));
    /* (first each term comes out of the expression, then its box, then what can go into the boxes) */
    S.each(POWERS, 0.2, function (q, i) { S.look(['e/body:' + i, q[0]], i); S.show(q[0]); });
    S.come(1, ['s0', 's1', 's2'], 0.14);
    await S.come(2, ['d1', 'd2', 'd0'], 0.14);
    S.look(null);
    await S.drag({
      blocks: ['d1', 'd2', 'd0'], boxes: ['s0', 's1', 's2'], need: 3, look: function (k, b) { return 'q' + b.charAt(1) + '/vars'; }, name: function (b) { return T('aBoxUnder', { term: L.spoken(POWERS[+b.charAt(1)][1]) }); },
      fits: function (k, b) { return k.charAt(1) === b.charAt(1) ? true : 'fbPowerIn'; }
    });
    await S.say('fbYes', { yes: true });
  }, { task: true });
  slide(77, 's77So', async function (S) {
    S.scene(V(0.6, [Tile('e', '3x\u00b2+2x+5', { size: 'main' }), H(0.42, POWERS.map(function (q, i) { return V(0.26, [Tile(q[0], q[1], { min: 3.3, phone: { min: 1.95 } }), W('w' + i, kind(q), { s: 0.66, phone: { s: 0.54 } })], { tall: 'h', tgap: 0.3 }); }), { eq: !S.high, full: true, tall: 'v', tgap: 0.22, left: true })], { eq: !S.high, tgap: 0.42 }));
    await S.at(1); S.look('e'); S.hop('e');
    await S.at(2); S.light(['e', 'q0', 'q1'], [['var', 't']], 0.24);
    await S.at(3); S.write('q1', '2x\u00b9'); S.look(['e/pow', 'q0/pow', 'w0']); S.marks(['e', 'q0'], [['pow', 'y']]);
    await S.wait(0.55); S.look(['q1/pow', 'w1'], true); S.marks('q1', [['pow', 'y']]);
    await S.over(); await S.wait(0.3);
    S.write('q1', '2x'); await S.calm(['e', 'q0', 'q1']);
  });

  slide(78, 's78Classify', async function (S) { S.scene(null); }, { center: true, rest: 0.8 });

  /* Monomials, binomials and trinomials are found out in the same way: look, count, notice, name. */
  var SETS = [
    { of: [['m0', '3x'], ['m1', '\u22122ab'], ['m2', '7']], n: 1, look: [79, 's79Look'], ask: 80, see: [81, 's81One'], name: [82, 's82Mono'] },
    { of: [['m0', 'x+2'], ['m1', 'a\u2212b'], ['m2', 'x\u00b2\u22124']], n: 2, big: 'wBinomialBig', look: [83, 's83Look'], ask: 84, see: [85, 's85Two'], name: [86, 's86Bi'] },
    { of: [['m0', 'x+y+2'], ['m1', 'a\u00b2+a\u22123'], ['m2', 'a+b+c']], n: 3, big: 'wTrinomialBig', look: [87, 's87What'], ask: 88, see: [89, 's89Three'], name: [90, 's90Tri'] }
  ];
  /* An expression as a row of its terms, each with its sign. */
  var split = L.split = function (e) {
    var t = L.parse(e), out = [];
    t.forEach(function (a) { out[a.term] = (out[a.term] || '') + (a.k === 'pow' ? { 1: '\u00b9', 2: '\u00b2', 3: '\u00b3' }[a.t] : a.t); });
    return out;
  };
  function bits(q) { return H(0.14, split(q[1]).map(function (e, i) { return Tile(q[0] + i, e, { size: 'bit', from: [q[0], 'term:' + i], hide: true }); }), { eq: true, full: true, tgap: 0.1 }); }
  SETS.forEach(function (s) {
    var keys = s.of.map(function (q) { return q[0]; });
    /* o: { box: with the boxes (full: answered), say: with what was counted, and its name } */
    function pic(o) {
      var row = three(s.of, function (q) {
        if (o.box) return [P('s' + q[0], Object.assign(s.n > 2 ? { h: 1.65, fs: 1.05, phone: { h: 1.05, fs: 0.64 } } : {}, o.full ? { has: String(s.n), shut: true } : { hide: true }))];      // (their blocks are wide, so the row gets smaller: the boxes stay as high as those of the others)
        if (!o.say) return [];
        return (s.n > 1 ? [bits(q)] : []).concat(W('w' + q[0], T('wUnlikeTerms')[s.n], { s: s.n > 1 ? 0.6 : 0.84, hide: true, phone: { s: 0.54 } }));
      });
      return o.say && s.big ? V(0.5, [row, big(s.big)], { tgap: 0.42, higher: 1.5 }) : row;
    }
    slide(s.look[0], s.look[1], async function (S) { await S.instead(1, pic({}), keys, 0.36); });
    slide(s.ask, 's80Select', async function (S) {
      var boxes = {};
      S.scene(pic({ box: true }));
      await S.come(1, keys.map(function (k) { return 's' + k; }), 0.16);
      S.at(2).then(function () { S.hop(keys, 0.16); });
      s.of.forEach(function (q) { boxes['s' + q[0]] = { of: ['1', '2', '3'], right: String(s.n), name: T('aNumberIn', { term: L.spoken(q[1]) }) }; });
      await S.fill({ boxes: boxes, wrong: function (k) { return { say: 'fbCount', mark: [k.slice(1), 'op'], look: k.slice(1) }; } });
      await S.wait(0.5);
    }, { task: true });
    /* Its terms light up one by one, block after block, and that is the number in its box. */
    slide(s.see[0], s.see[1], async function (S) {
      var steps = [].concat.apply([], keys.map(function (k) { return range(s.n, function (i) { return [k, i]; }); }));
      S.scene(pic({ box: true, full: true }));
      await S.at(1); S.hop(keys, 0.16);
      await S.at(2);
      await S.each(steps, s.n > 1 ? 0.18 : GAP, function (q, i) { S.look([q[0], 's' + q[0]], i); S.marks(q[0], terms(q[1] + 1), true); S.sfx('tile_select', { volume: 0.3, rate: 1 + 0.1 * q[1] }); });
      await S.wait(0.3);
      await S.calm(keys);
    });
    slide(s.name[0], s.name[1], async function (S) {
      S.scene(pic({ say: true }));
      await S.at(1);
      await S.each(keys, 0.42, function (k, i) {
        S.look([k, 'w' + k], i);
        if (s.n > 1) S.show(range(s.n, function (j) { return k + j; }), 0.1);
        S.show('w' + k); S.sfx('energy', { volume: 0.3 });
      });
      await S.at(2); S.look(null); S.show('g'); S.sfx('rune_light', { volume: 0.35 }); S.hop(keys, 0.12);
      await S.wait(0.8);
    });
  });

  slide(91, 's91More', async function (S) {
    var four = ['2x\u00b2', '+3x', '+4y', '\u22125'].map(function (e, i) { return Tile('p' + i, e, { from: ['e', 'term:' + i], hide: true }); });
    function row(list) { return H(0.36, list, { eq: true, full: true, tgap: 0.2 }); }
    S.scene(V(0.5, [Tile('e', '2x\u00b2+3x+4y\u22125', { size: 'main' }), S.high ? V(0.2, [row(four.slice(0, 2)), row(four.slice(2))], { eq: true }) : row(four), W('w', T('wUnlikeTerms')[4], { s: 0.76, hide: true, phone: { s: 0.62 } })], { eq: true, tgap: 0.4, phone: { higher: 1.9 } }));
    await S.at(1); S.sfx('energy', { volume: 0.4 });
    await S.each([0, 1, 2, 3], GAP, function (i) { S.look(['e/term:' + i, 'p' + i], i); S.show('p' + i); });
    await S.at(2); S.look(null); S.show('w');
    await S.wait(0.8);
  });

  var KINDS = ['wMonomial', 'wBinomial', 'wTrinomial'];
  slide(92, 's92All', async function (S) {
    await S.instead(1, V(0.46, [big('wPolynomials'), three(THREE, function (q, i) { return [W('w' + q[0], T(KINDS[i]), { s: 0.66, phone: { s: 0.56 } })]; }), W('oth', L.line(T('s92Other'), S.tall), { s: 0.54, hide: true, phone: { s: 0.46 } })], { beside: true, tgap: 0.4, higher: 1.6 }), ['a', 'wa', 'b', 'wb', 'c', 'wc'], 0.12);
    await S.at(2); S.show('g'); S.sfx('rune_light', { volume: 0.35 });
    await S.over(); await S.wait(0.6);
    S.look([]); S.show('oth'); await S.speak('s92Other');
  });

  /* 93 to 95: combine the like terms, count what is left, name it. size: that of its blocks (phone: on a phone held upright),
     box: the width of the box for the sum, gap: round the signs. A sum that keeps more than one term is written in two rows,
     what it comes to under it: so nothing has to shrink when that is added. (On a tablet and on a phone held upright every sum is.) */
  var ADD = [
    { n: 93, of: ['7x', '3x'], more: [], sum: ['4', '10', '21'], right: '10', no: 'fbAdd93', size: { min: 2.3, h: 1.5, fs: 0.98 }, phone: { min: 2.2, h: 1.5, fs: 1.3 }, box: 3.0, gap: 0.3 },
    { n: 94, of: ['3x', '5x'], more: ['2'], sum: ['8', '10', '15'], right: '8', no: 'fbAdd94', size: { min: 1.75, h: 1.4, fs: 0.9 }, phone: { min: 1.5, h: 1.4, fs: 0.95 }, box: 2.6, gap: 0.2 },
    { n: 95, of: ['2x', '3x'], more: ['y', '1'], sum: ['5', '6', '7'], right: '5', no: 'fbAdd95', size: { min: 1.45, h: 1.3, fs: 0.82 }, phone: { min: 1.9, h: 1.3, fs: 1.12 }, box: 2.1, gap: 0.12 }
  ];
  ADD.forEach(function (q) {
    var left = 1 + q.more.length, sz = Object.assign({ size: 'piece', phone: q.phone }, q.size);
    function sign(k, s) { return W(k, '{' + s + '}', { s: 0.34 + 0.42 * q.size.h, phone: { s: 0.9 } }); }
    function sum(a, k) { var out = []; a.forEach(function (x, i) { if (i) out.push(sign(k + 'p' + i, '+')); out.push(x); }); return out; }
    /* A row of blocks and signs; on a phone held upright a sum of four terms goes on in a second one (from its at-th thing on). */
    function side(list, at) {
      function one(a) { return H(q.gap + 0.08, a, { tgap: 0.2 }); }
      return high() && q.more.length > 1 ? V(0.24, [one(list.slice(0, at)), one(list.slice(at))]) : one(list);
    }
    /* step: 0 the sum alone, 1 with the box for what the like terms make, 2 and 3 with that as a block */
    function row(step) {
      var l = sum(q.of.concat(q.more).map(function (e, i) { return Tile('a' + i, e, Object.assign({}, sz, { out: step === 1 && i < 2 ? C.right : null })); }), 'l');
      if (!step) return side(l, 3);
      var r = sum([step === 1 ? H(0.12, [P('s', Object.assign({}, sz, { min: q.box, phone: Object.assign({}, q.phone, { min: 2.4 }) })), W('sx', '{x}', { s: 0.4 + 0.5 * q.size.h, phone: { s: 1.2 } })]) : Tile('b0', q.right + 'x', Object.assign({}, sz, { was: 's', out: null }))].concat(q.more.map(function (e, i) { return Tile('b' + (i + 1), e, Object.assign({}, sz, { from: ['a' + (i + 2), 'all'] })); })), 'r');
      l = side(l, 3); r = side([sign('eq', '=')].concat(r), 2);
      return q.more.length || high() || room().square ? V(0.42, [l, r], { tgap: 0.4, tight: true }) : H(q.gap, [l, r], { tgap: 0.2 });
    }
    function pic(step, S) {
      var a = [row(step)], small = S.tall ? 0.45 : 0.56, hint = T('wSelect'), last = step === 3;
      var number = H(0.26, [W('t1', T('wNumber'), { s: small }), last ? W('n1', String(left), { s: small * 1.15, weight: 700, color: C.key }) : P('s1', { hint: hint, min: 3.2, phone: { min: 2.3 } })]);
      var type = H(0.26, [W('t2', T('wType'), { s: small }), P('s2', { hint: hint, min: q.more.length ? 4.2 : 4.5, fs: 0.62, phone: { min: 3.25, fs: 0.62 } })]);
      if (step === 2) a.push(number);
      if (last) a = a.concat(S.tall || room().square ? [number, type] : H(0.6, [number, type]));      // (beside each other, so that the sum stays as large as it is)
      return a.length > 1 ? V(0.5, a) : a[0];
    }
    var rest = [].concat.apply([], range(left, function (i) { return i ? ['rp' + i, 'b' + i] : ['b0']; }));      // what is left, with the signs between
    slide(q.n, 's93Look', async function (S) {
      var like = ['a0', 'a1'];
      await S.instead(1, pic(0, S), null, 0.1);
      await S.over(); await S.wait(0.4);
      // together
      S.say('s93Combine');
      await S.at(1); S.look(like); S.ring(like, C.right); S.hop(like, 0.16);
      await S.wait(0.8);
      S.scene(pic(1, S), { gap: 0.12 });
      await S.fill({
        boxes: { s: { of: q.sum, right: q.right, name: T('aSum', { first: L.spoken(q.of[0]), second: L.spoken(q.of[1]) }) } },
        wrong: function () { S.marks(like, [['coef', 'y']], true); return { say: q.no, look: ['a0/coef', 'lp1', 'a1/coef'] }; }
      });
      S.scene(row(2)); S.sfx('tile_swap', { volume: 0.5 });
      await S.wait(1.1);
      // how many
      S.say('s93Left'); S.scene(pic(2, S));
      S.point(1, rest, 0.08);
      await S.fill({ boxes: { s1: { of: ['1', '2', '3'], right: String(left), name: T('aNumber') } }, wrong: function () { return { say: 'fbCount', look: rest.concat('t1') }; } });
      await S.each(range(left, function (i) { return 'b' + i; }), 0.22, function (k) { S.marks(k, [['all', 'y']], true); });
      await S.wait(0.6);
      // its name
      S.say('s93Classify'); S.scene(pic(3, S));
      S.point(1, rest, 0.08);
      await S.fill({ boxes: { s2: { of: KINDS.map(function (k) { return word(T(k)); }), right: word(T(KINDS[left - 1])), name: T('aType') } }, wrong: function () { return { say: 'fbType' + left, look: rest.concat('t1', 'n1') }; } });
      await S.say('fbYes', { yes: true });
    }, { task: true, name: 'm93', fill: { sum: '{' + q.of.concat(q.more).join('+') + '}' } });
  });

  var GROUPS = [['x\u00b2+x+1', 2], ['8a', 0], ['2a\u22123b', 1], ['\u22125', 0], ['a+b\u2212c', 2], ['x+3', 1]];
  /* The three groups side by side, their boxes under the name; on a phone held upright one under the other. hide: their
     names come later. */
  function groups(S, f, o, hide) {
    function name(i) { return W('gn' + i, T(KINDS[i]), { s: 0.54, weight: 700, hide: hide, phone: { s: S.long ? 0.54 : 0.45 } }); }
    if (S.long) return V(0.3, range(3, function (i) { return V(0.08, [name(i), H(0.2, [f(i, 0), f(i, 1)])]); }), o);
    return H(0.42, range(3, function (i) { return V(0.14, [name(i), f(i, 0), f(i, 1)]); }), Object.assign({ eq: true, full: true, tgap: 0.3 }, o));
  }
  function cell(S) { return Object.assign({ size: 'cell', min: S.long ? 2.95 : S.tall ? 2.0 : 4.0 }, S.long ? { fs: 0.62 } : S.tall ? null : { h: 1.12, fs: 0.78 }); }
  slide(96, 's96Drag', async function (S) {
    var a = S.long ? 2 : 3, runes = GROUPS.map(function (q, k) { return Tile('g' + k, q[0], cell(S)); });
    var rows = range(6 / a, function (i) { return H(0.42, runes.slice(i * a, i * a + a), { eq: true, full: true, tgap: a === 2 ? 0.2 : 0.3 }); });
    S.scene(V(0.46, [V(S.tall ? 0.16 : 0.2, rows, { eq: true }), groups(S, function (i, j) { return D('s' + i + j, Object.assign(cell(S), { hide: true })); }, null, true)], { eq: true, tgap: 0.6, wider: 1.4 }), { gap: 0.1 });
    await S.come(1, [].concat.apply([], range(3, function (i) { return ['gn' + i, 's' + i + '0', 's' + i + '1']; })), 0.08);
    await S.drag({
      blocks: range(6, function (i) { return 'g' + i; }), boxes: ['s00', 's10', 's20', 's01', 's11', 's21'], need: 6,
      group: function (b) { return ['s' + b.charAt(1) + '0', 's' + b.charAt(1) + '1']; }, name: function (b) { return T(KINDS[+b.charAt(1)]); },
      fits: function (k, b) { return GROUPS[+k.charAt(1)][1] === +b.charAt(1) ? true : 'fbUnlike'; },
      miss: function (k) { return S.aside(k, GROUPS[+k.charAt(1)][0], T(KINDS[GROUPS[+k.charAt(1)][1]])); }
    });
  }, { task: true });
  /* Slide 98: the rune that was put into the wrong group is taken apart, its terms are counted, and that gives its group
     (js/learn/lesson.js: aside). k: the block, name: its group */
  L.apart = function (k, expr, name) {
    var list = split(expr);
    return V(0.46, [Tile(k, expr, { size: 'main', min: 4.6, phone: { min: 3.4 } }), H(0.42, list.map(function (e, i) { return Tile('q' + i, e, { from: [k, 'term:' + i], hide: true }); }), { eq: true, full: true, tall: 'h', tgap: 0.25 }), W('qn', T('wUnlikeTerms')[list.length], { s: 0.7, hide: true, phone: { s: 0.6 } }), W('qk', name, { s: 0.92, weight: 700, color: C.key, hide: true, phone: { s: 0.76 } })], { eq: true, tgap: 0.45, wider: 1.7 });
  };
  slide(97, 's97All', async function (S) {
    // each block stays in the box it was put in; otherwise they stand as on the storyboard
    var put = [[1, 3], [5, 2], [0, 4]].map(function (two) { var t = S.tileOf('g' + two[0]); return t && /1$/.test(t.home || '') ? [two[1], two[0]] : two; });
    S.scene(groups(S, function (i, j) { var k = put[i][j]; return Tile('g' + k, GROUPS[k][0], Object.assign(cell(S), S.tall ? { size: 'part', fs: S.long ? 0.66 : 0.56 } : { h: 1.5, fs: 0.96 })); }, { higher: 1.8 }));
    S.look([]); S.face.mood('glad');
    await S.at(1);
    await S.each([0, 1, 2], 0.45, function (i) { var both = ['g' + put[i][0], 'g' + put[i][1]]; S.look(both.concat('gn' + i), i); S.hop(both, 0.1); S.sfx('tile_select', { volume: 0.35, rate: 1 + 0.1 * i }); });
    S.look(null); S.bloom();
    await S.wait(0.8);
  });

  var KNOW = [['z0', '3x', 's99Mono'], ['z1', 'x+5', 's99Bi'], ['z2', 'x\u00b2+2x+3', 's99Tri']];
  slide(99, 's99Recap', async function (S) {
    /* last: with the last line under them */
    function pic(last) {
      var row = three(KNOW.map(function (q) { return q.concat({ hide: !last }); }), function (q, i) { return [W('c' + q[0], T('wUnlikeTerms')[i + 1], { s: 0.56, hide: !last, phone: { s: 0.48 } }), W('k' + q[0], T(KINDS[i]), { s: 0.8, weight: 700, color: C.key, hide: !last, phone: { s: 0.62 } })]; }, { tgap: 0.34 });
      return last ? V(0.44, [row, R('line', { w: 11.4, hide: true, phone: { w: 5.6 } }), W('e', words(S, 'wCombine'), { s: 0.6, hide: true, phone: { s: 0.52 } })], { beside: true, tgap: 0.4, higher: 1.5 }) : row;
    }
    S.look([]);
    await S.over(); await S.wait(0.2);
    S.fresh(pic());
    /* One kind after the other: the expression, how many terms it has, its name; the others fall back. */
    for (var i = 0; i < 3; i++) {
      var q = KNOW[i], k = q[0], said;
      S.look([]); S.show(k);
      said = S.say(q[2]);
      await S.at(1); S.show('c' + k); S.trace(k, terms(i + 1), 0.2, ['c' + k]);
      await S.at(2); S.look([k, 'c' + k, 'k' + k]); S.show('k' + k); S.sfx('rune_light', { volume: 0.25 });
      await said; await S.wait(0.35);
      S.marks(k, [], true);
    }
    S.look(null); S.title('s99Title'); await S.scene(pic(true));
    said = S.speak('s99Combine');
    await S.at(1); S.look([]); S.show('line'); S.show('e');
    await said; await S.wait(0.4); S.look(null);
    await S.wait(1.6);
  }, { rest: 0.3 });

  /* What the lesson leaves on the board: three blocks of the gate, which then go back to it (js/learn/transition.js). */
  L.last = function () {
    return three(['3x', 'x+2', 'x+y+2'].map(function (e, i) { return ['b' + i, e, 0, { was: 'z' + i }]; }));
  };
})();
