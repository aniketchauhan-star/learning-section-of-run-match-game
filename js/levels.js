/* Rune Match: the four chambers of the game, with their paths and boards as they are there. Here she
   runs through the first one only, the Temple Entrance; the other three are seen from the air when the
   game introduces the temple. Words are keys of locales/locales.json.

   path: what stands on the walking lane, left to right, in world units (she runs 4.3 a second).
     gap     x0 x1            a pit to jump; stones: flat stones in it to land on
     block   x0 x1 h          a stone to jump onto or over
     ledge   x0 x1 h          a high step
     slab    x0 x1 y          something hanging low to slide under
     crumble x0 x1 n          a pit covered by n tiles (ice: tiles of ice)
     mover   x0 x1 w s ph     a pit with a stone of width w that glides (s: seconds there and back, ph: where it starts, 0 to 1)
     ice     x0 x1            a slippery floor
     flame   x                a fire jet that comes and goes (s: seconds for one cycle, ph)
     wind    x                the Wind Rune
     cp                       where she comes back if she falls there */
(function () {
  'use strict';
  var RM = window.RM = window.RM || {};
  var M = '\u2212';

  RM.LEVELS = [
    {
      key: 'entrance',
      name: 'lvlEntrance', caption: 'capEntrance',
      env: 'jungle',
      n: 3,
      mode: 'target', target: 'mono', goals: { mono: 1 },
      opening: 'shutter',
      gateX: 62,
      path: [
        { t: 'gap', x0: 12.0, x1: 14.2, cp: 9.6, teach: 'jump' },
        { t: 'block', x0: 21.6, x1: 22.8, h: 0.8, cp: 18.8 },
        { t: 'slab', x0: 31.0, x1: 32.8, y: 1.05, cp: 28.2, teach: 'slide' },
        { t: 'gap', x0: 40.0, x1: 45.6, stones: [[42.0, 43.6]], cp: 37.6 }
      ],
      board: [
        ['x+y+2', 'a' + M + 'b', 'x\u00b2+x+1'],
        ['2p' + M + 'q+5', '7', 'x+2'],
        ['3x', 'a\u00b2+a' + M + '3', '4a']
      ],
      lines: { intro: 'useArrows', locked: 'gateLocked', wait: 'gateWait', responding: 'gateResponding' }
    },
    {
      key: 'inner',
      name: 'lvlInner', caption: 'capInner',
      env: 'temple',
      n: 4,
      mode: 'target', target: 'bi', goals: { bi: 2 },
      opening: 'shutter',
      gateX: 66,
      path: [
        { t: 'block', x0: 10.0, x1: 11.3, h: 0.95, cp: 7.4 },
        { t: 'slab', x0: 18.0, x1: 20.3, y: 1.05, cp: 15.2 },
        { t: 'gap', x0: 27.0, x1: 29.3, cp: 24.4 },
        { t: 'block', x0: 35.6, x1: 36.8, h: 0.95, cp: 32.8 },
        { t: 'slab', x0: 40.6, x1: 42.6, y: 1.05, cp: 38.0 },
        { t: 'flame', x: 49.6, s: 3.6, ph: 0, cp: 46.4, teach: 'flame' },
        { t: 'flame', x: 53.4, s: 3.6, ph: 0.45, cp: 46.4 }
      ],
      board: [
        ['a' + M + 'b', 'x+y+2', '3x', '4a'],
        ['2p+3', 'x+2', 'a\u00b2+a' + M + '3', '2x+5y'],
        ['7', M + '5y', 'x\u00b2+x+1', 'a+b+c'],
        ['2p' + M + 'q+5', M + '2ab', '6' + M + 'q', 'x\u00b2' + M + '4']
      ]
    },
    {
      key: 'vault',
      name: 'lvlVault', caption: 'capVault',
      env: 'cave',
      n: 4,
      mode: 'target', target: 'tri', goals: { tri: 3 },
      opening: 'split',
      gateX: 86,
      path: [
        { t: 'gap', x0: 12.4, x1: 14.6, cp: 10.0 },
        { t: 'crumble', x0: 22.0, x1: 27.6, n: 4, ice: true, cp: 19.2, teach: 'crumble' },
        { t: 'mover', x0: 35.6, x1: 41.4, w: 2.1, s: 5.6, ph: 0, cp: 32.8, teach: 'mover' },
        { t: 'ice', x0: 47.0, x1: 59.0, cp: 44.6, teach: 'ice' },
        { t: 'slab', x0: 52.6, x1: 54.8, y: 1.05, cp: 44.6 },
        { t: 'wind', x: 63.4 },
        { t: 'gap', x0: 68.4, x1: 73.2, wide: true, cp: 65.4, teach: 'double' }
      ],
      board: [
        ['x+2', '3x', 'x+y+2', '7'],
        ['a\u00b2+a' + M + '3', 'a' + M + 'b', '2p+3', M + '5y'],
        ['2p' + M + 'q+5', 'x\u00b2' + M + '4', 'a+b+c', 'x\u00b2+x+1'],
        ['3m' + M + '7', '4a', '3x' + M + 'y+4', '6p']
      ]
    },
    {
      key: 'sanctum',
      name: 'lvlSanctum', caption: 'capSanctum',
      env: 'sanctum',
      n: 5,
      mode: 'all', goals: { mono: 1, bi: 1, tri: 1 },
      striped: true,
      cracked: [[1, 1], [3, 3]],
      opening: 'grand',
      gateX: 90,
      path: [
        { t: 'gap', x0: 11.0, x1: 13.2, cp: 8.6 },
        { t: 'ledge', x0: 20.6, x1: 24.6, h: 1.95, cp: 17.6, teach: 'ledge' },
        { t: 'flame', x: 30.6, s: 3.4, ph: 0, cp: 27.4 },
        { t: 'slab', x0: 33.4, x1: 35.4, y: 1.05, cp: 27.4 },
        { t: 'mover', x0: 42.0, x1: 46.8, w: 2.0, s: 5.0, ph: 0, cp: 39.2 },
        { t: 'stone', x0: 46.8, x1: 48.6 },
        { t: 'mover', x0: 48.6, x1: 53.4, w: 2.0, s: 4.4, ph: 0.5, cp: 47.7 },
        { t: 'crumble', x0: 60.4, x1: 64.6, n: 3, cp: 57.6 },
        { t: 'block', x0: 70.0, x1: 71.2, h: 0.95, cp: 67.2 },
        { t: 'slab', x0: 74.6, x1: 76.6, y: 1.05, cp: 67.2 }
      ],
      board: [
        ['3x' + M + 'y+4', 'x+2', M + '2ab', '8pq', 'a\u00b2+b'],
        ['2p+3', 'x\u00b2+y\u00b2' + M + '3', 'x\u00b2' + M + '4', '2p' + M + 'q+5', 'a\u00b2+a' + M + '3'],
        ['5bc', '2x\u00b2' + M + 'x+7', '3p+q' + M + 'r', '7x\u00b2' + M + 'y', 'a\u00b3'],
        ['2x+5y', '7', M + '3a+8', '11', '3x'],
        ['6p', '3m' + M + '7', 'x+y+2', 'a+b+c', 'a' + M + 'b']
      ]
    }
  ];

  /* The first time a move is needed: the line that explains it, and which button it is about. */
  RM.TEACH = {
    jump: { text: 'teachJump', controls: ['move', 'jump'], cue: 'jump' },
    slide: { text: 'teachSlide', controls: ['move', 'slide'], cue: 'slide' }
  };
})();
