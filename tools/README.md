# Rune Match: learning section

The lesson that comes before the first gate of Rune Match, made from the learning storyboard.

It starts exactly like the game, every time: the title, the way in, Mira, the flight through the temple. Two things are added to it: a tablet with "Learning Section" hangs from the sign with the game's name (`titleSection` in `locales/locales.json`; the words also stand there while the page loads), and under Start is a button that skips the run and goes straight to the lesson (`btnSkipStart`). After Start, the player runs, jumps and slides to the gate. She touches it, its blocks come forward, and the voice says that these expressions have to be learnt first. One block flies out of the gate, a calm stone wall comes up behind it, and slide after slide teaches terms, coefficients, like terms and polynomials. At the end three blocks fly home, and the gate is ready to be unlocked.

## Open it

Open `index.html` with a double-click, or put the folder on any web server. There is nothing to build and nothing is loaded from the internet.

`index.html?slide=47` starts at that slide of the storyboard, for checking. In the lesson the button with the three dots lists all slides.

## Link it to the game

Set `gameUrl` at the top of `js/core.js` to the address of the game. The button "Unlock the gate" then appears at the end of the lesson and goes there.

## What is where

| Place | What it is |
|---|---|
| `locales/locales.json` | Every word on the screen and every spoken line, by key |
| `assets/VO/en/<key>.webm` | The clip of each spoken line, under the same key |
| `js/title.js`, `assets/images/ui/logo.webp`, `assets/images/mira/hero.webp` | The start screen: the temple, the sun behind it and Mira in front. The sign, the tablet and the buttons are in `index.html` and `css/game.css` |
| `js/main.js` | The way to the gate, the gate itself, and the end (slides 1 to 5 and 100) |
| `js/learn/transition.js` | From the gate to the lesson's wall, and back |
| `js/learn/slides.js` | Slides 6 to 99: the pictures, and what comes or lights up on which word |
| `js/learn/lesson.js` | Going from slide to slide, the questions, right and wrong answers |
| `js/learn/board.js`, `overlay.js` | The place of the lesson: a calm wall of dark, faded bricks with a narrow golden edge and the frieze above, the stone face and its scroll, and how all this fits every screen |
| `js/learn/stone.js`, `tokens.js`, `pieces.js` | The stone of the blocks and boxes, expressions, and the blocks, boxes and words themselves |
| `js/learn/stage.js` | How a picture is laid out on the wall: how large it is made, and how its blocks and expressions fill the room |
| `assets/images/board/` | The stone face, and the grain of the stone, cut from the storyboard's own pictures |
| `assets/fonts/`, `css/fonts.css` | The fonts. Expressions in the lesson: Nunito 600 for digits and signs, Swifty Math for letters, as in the Distance Formula game |
| `js/learn/page.js` | The words on the scroll, the buttons and the answer lists |
| `js/motion.js` | All durations, easings and shared movements (GSAP) |
| `js/voice.js`, `js/voice_data.js` | The voice, and the time of every word |
| the rest of `js/` | The game's own scripts: the temple, its carved heads (`carve.js`), Mira, the gate, running and jumping, sound |
| `js/libs/` | three.js r147 and GSAP 3.15, kept in the folder |
| `tools/` | What is needed to change the lesson. The page itself uses nothing from here |
| `claude/` | The team's rules for its games: text by key, movement, folders, offline |

## Change a line

1. Change it in `locales/locales.json`. Mathematics stands in `{ }`, a new key word in `* *`. A `|` marks a word on which something comes or lights up; keep as many as there were. A `~` is where a line on the wall breaks on a phone held upright, and where the two-row headings of slides 16 and 99 break on a wide screen.
2. Run `node tools/gen_locales.mjs`. It makes the copy that is read when the page is opened with a double-click.
3. Make its clip (see below). Without one, the line is shown for as long as it takes to read.
4. Run `node tools/check.mjs`. It checks the project's rules: nothing from the internet, every key and file there, a clip for every spoken line.

## Change a slide

Each slide is a short function in `js/learn/slides.js`, under its number on the storyboard. It says what stands on the wall, what comes on which word, and what the voice speaks of just then. That stands in full light and everything else falls back, until the line is over.

| In a slide | What it does |
|---|---|
| `S.scene(picture)` | Puts a picture up. What has `hide: true` in it has its place, but comes later |
| `S.at(n)` | Waits for the word at the n-th `\|` of the line |
| `S.come(n, keys, gap)` | On that word these things come, one after the other |
| `S.instead(n, picture, keys, gap)` | The old picture falls back, and on that word the new one takes its place |
| `S.look(keys)` | These stand in full light and all else falls back. `'l/coef'` is only the coefficient on the block `l`. `S.look(null)`: everything in full light |
| `S.light(keys, marks)`, `S.trace(keys, marks)` | A part lights up on one block after the other, and all else falls back |
| `S.point(n, keys)` | In a question: what that word names stands in full light until it has been asked |
| `S.calm(keys)` | When the line is over: everything is in full light, and the blocks look as on the storyboard's page |

How far things fall back, and how fast, is in `BACK` and `FADE` in `js/learn/pieces.js`. The breath between two slides is `REST` in `js/learn/lesson.js`.

A slide names its things and their order, not their places. `js/learn/stage.js` makes the picture as large as there is room for, stretches its blocks towards the edges, and lets the expressions grow with them, so that no part of the wall stays empty. How far each of these may go is in `FILL`, `FILL_TALL` and `FULL` there; a slide can have values of its own. Lengths are board units: on a wide screen one unit is about a ninth of its height. What each value means is at the top of `js/learn/slides.js` and `js/learn/stage.js`. A phone held upright has its own arrangement of the same things. On a tablet held upright three expressions stand one under the other, with what belongs to each beside it.

## Change the wall or the stone

The colours are in the scripts, and nothing has to be run after a change:

| What | Where |
|---|---|
| The blocks: the gate's cream stone with its golden edge | `SKIN` in `js/learn/stone.js` |
| The boxes that wait for an answer, and the boxes to drag into | `LOOKS` in `js/learn/pieces.js` |
| The small arrow on an answer that can still be changed | its colour: `COLOR.change`, its size and place: `L.choiceAt`, both in `js/learn/pieces.js`; when it is under the answer: `S.offer` in `js/learn/stage.js` |
| Expressions, words, highlights, right and wrong | `COLOR` and `MARKS` in `js/learn/pieces.js` |
| The wall, its golden edge and the frieze | `WALL` and `meander()` in `js/learn/board.js`; how clearly the bricks are seen: `BRICKS` there, 0 to 1 |
| The scroll | `SHEET` and `ROLL` in `js/learn/board.js`; its words: `#say` in `css/lesson.css` |
| Where the face, the scroll, the edge and the buttons are, and how much room is left for the lesson | `sizes()` in `js/learn/board.js` |
| Buttons and answer lists | `css/lesson.css` |

For another face or another grain:

1. Replace `tools/board/board.jpg` (the storyboard's empty board, with its face in the same place) or the four pictures in `tools/board/stone/`.
2. Run `python3 tools/board/cut_board.py` or `python3 tools/board/make_stone.py`. They need numpy, scipy and Pillow.
3. Run `node tools/gen_sheets.mjs`. It makes the copy that is used when the page is opened with a double-click.

## The voice

The lesson is spoken by a stand-in voice that was made on a computer with the open model Kokoro-82M. The lines before it, up to "The stone blocks are responding…" at the gate, are the game's own recordings.

To make the clip of a changed line in the stand-in voice:

    python tools/voice/build_voice.py --only KEY

To use other recordings, for example of a voice actor, save each line as `<key>.wav` or `<key>.mp3` in one folder and run:

    python tools/voice/build_voice.py --takes FOLDER

Lines that are not in the folder keep the voice they have, so the voice can be replaced bit by bit. What the script needs is described at its top. It calls no voice service.

## Where it differs from the storyboard

- The gate is the game's own first gate, with its 3 × 3 blocks. The storyboard shows 4 × 4.
- "But first, we need to learn about these expressions!" was added between slides 5 and 6.
- The place and the look are the game's, as asked for in the review of 28 December 2026: a wall of the temple instead of the green board, the gate's cream stones instead of flat cards, and a scroll behind every line. The storyboard's face stays. While something is written it sits small at the left end of the scroll, and otherwise it hangs in the middle.
- How it all looks together follows the design picture of 29 December 2026: a dark wall, a scroll in the middle that is only as wide as its sentence, and stones with round corners. The wide pillars at both sides, the step and the plants of that picture were taken out again on the same day, because they took room and attention from the expressions. Now the stones fill the wall. Its bricks are faded, so that they do not compete with the expressions.
- What is taught, and in which order, is the storyboard's. Places and sizes are not.
- Expressions are set in the fonts of the Distance Formula game, and words in the game's own. Key words are red on the scroll and yellow on the wall.
- Things come one after the other, each on the word that names it, as asked for on 30 December 2026. What the voice speaks of stands in full light, down to a single letter, and everything else falls back. When the line is over, everything is in full light again and looks as on the storyboard's page.
- On slide 47 the player chooses the powers from lists, and on slide 76 drags them into place, as agreed in the team meeting. The storyboard shows them filled in.
- When the voice says what two terms are, "Like terms" or "Unlike terms" comes under them on that word, in the middle of the wall, as asked for in the review of 30 December 2026. These are slides 28, 31, 35, 39, 42, 45, 49, 53, 56 and 58. Before, only 56 and 58 had it.
- A right answer comes as a stone block into its box.
- A box with a list has its button in the middle. The answer that is chosen fills the box and stands in its middle, as asked for in the same review. As long as it can be changed there is a small arrow on it: at its right end, or under it where the box is narrow, so that the answer stays large.
- On slides 94 and 95 the result stands in a second row under the sum, so that both can be large. On a tablet and on a phone held upright it is the same on slide 93.
- The buttons for back, pause and next are below on the right. Sound and the list of slides are beside the scroll, and on a screen that is higher than wide below on the left.
- Slides 64 to 70 are hidden in the storyboard and are left out.
- Slide 98 is not a slide of its own. It is shown when a block is put into the wrong group on slide 96.
- These answers were added where the storyboard has none:
  - "That's right!" on slides 63, 76, 93, 94 and 95
  - "Not quite! Look for the number multiplied by b."
  - "Not quite! Look at the small number above y."
  - "Not quite! No small number means the power is 1."
  - "Not quite! It has only one term.", and the same for two and three unlike terms
  - the answer for −8x² on slide 63

## Sources

- Stone face and the grain of the stone: the storyboard's pictures, kept in `tools/board/`.
- The sign with the game's name, Mira's picture on the title, the temple and its carved heads: the game's own.
- Sounds and music: the game's own, listed in `assets/audio/README.md`.
- Voice: Kokoro-82M (Apache-2.0), voice `am_michael`.
- three.js r147 (MIT), GSAP 3.15 (GSAP's standard licence, free of charge: gsap.com/standard-license).
- Fonts: Fredoka and Nunito (SIL Open Font License); the italic letters Rune Math and Swifty Math, made from Latin Modern Math (GUST Font License). The licences are beside them in `assets/fonts/`. `tools/fonts/swifty_math_font.py` makes Swifty Math.

`learning secton.mov` in the main folder is the recording of the review. Keep it out of anything that is published. `.vercelignore` does this on Vercel; on another host, take it out of the folder first.
