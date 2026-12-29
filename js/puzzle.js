/* Rune Match: every expression of the game by its number of terms. js/textures.js looks for the longest
   one here and gives the letters on all blocks the same size. (The puzzle itself is played in the game.) */
(function () {
  'use strict';
  var RM = window.RM = window.RM || {};
  var MINUS = '\u2212';
  var POOL = {
    mono: ['3x', MINUS + '5y', '7', '4a', MINUS + '2ab', '6p', '9a\u00b2', MINUS + '8', '2xy',
      MINUS + '3m\u00b2', '5bc', '11', MINUS + '4z', '8pq', 'a\u00b3'],
    bi: ['x+2', 'a' + MINUS + 'b', 'x\u00b2' + MINUS + '4', '2p+3', '3m' + MINUS + '7', '2x+5y',
      'a\u00b2+b', '6' + MINUS + 'q', '2ab' + MINUS + '5', '7x\u00b2' + MINUS + 'y', '4p' + MINUS + '2q',
      MINUS + '3a+8', 'x\u00b3+1'],
    tri: ['x+y+2', 'a\u00b2+a' + MINUS + '3', '2p' + MINUS + 'q+5', 'x\u00b2+x+1', 'a+b+c',
      '3x' + MINUS + 'y+4', 'p\u00b2+p' + MINUS + '2', '2a+b' + MINUS + '1', 'm+n' + MINUS + '4',
      'x\u00b2+y\u00b2' + MINUS + '3', '4a' + MINUS + 'b+c', '2x\u00b2' + MINUS + 'x+7',
      'a\u00b2+ab' + MINUS + '2', '3p+q' + MINUS + 'r']
  };

  RM.Puzzle = { POOL: POOL };
})();
