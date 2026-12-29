/* Rune Match: the page starts here. First the words (js/i18n.js), then the game's scripts, one after the
   other. Everything is in this folder; nothing is loaded from the net. */
(function () {
  'use strict';
  var FILES = [
    'libs/three.min.js', 'libs/RoundedBoxGeometry.js', 'libs/gsap.min.js',
    'core.js', 'motion.js', 'puzzle.js', 'levels.js', 'textures.js', 'carve.js', 'fx.js',
    'mira.js', 'mira_sprites.js', 'mira_sheets.js', 'mira_sprite.js',
    'gate.js', 'passage.js', 'obstacles.js', 'nature.js', 'world.js', 'title.js',
    'hud.js', 'input.js', 'audio.js', 'voice_data.js', 'voice.js', 'cinematic.js',
    'learn/tokens.js', 'learn/stone.js', 'learn/pieces.js', 'learn/board_parts.js', 'learn/board_sheets.js', 'learn/board.js', 'learn/overlay.js', 'learn/transition.js',
    'learn/stage.js', 'learn/page.js', 'learn/slides.js', 'learn/lesson.js',
    'main.js'
  ];
  var disk = window.location.protocol === 'file:';
  if (!disk) FILES = FILES.filter(function (f) { return !/_sheets\.js$/.test(f); });      // (see tools/gen_sheets.mjs)

  function failed() { var t = document.getElementById('loadText'); if (t) t.textContent = T('loadFailed'); }
  I18n.load(function () {
    I18n.applyStatic();
    FILES.forEach(function (f) {
      var s = document.createElement('script');
      s.async = false; s.onerror = failed; s.src = 'js/' + f;
      document.body.appendChild(s);
    });
  });
})();
