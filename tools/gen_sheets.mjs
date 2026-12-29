#!/usr/bin/env node
// assets/images/mira/*.webp  -> js/mira_sheets.js         (RM.MIRA_SHEETS)          the pictures of Mira as text
// assets/images/board/*.webp -> js/learn/board_sheets.js  (RM.learn.BOARD.sheets)   those of the lesson board
// A browser does not let a page that was opened from disk (file://) use picture files in 3D, so there the
// game takes them from these files (js/boot.js loads them only then). Run it after a picture has changed:
//   node tools/gen_sheets.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
for (const [dir, out, name] of [['mira', 'js/mira_sheets.js', '(window.RM = window.RM || {}).MIRA_SHEETS'], ['board', 'js/learn/board_sheets.js', 'window.RM.learn.BOARD.sheets']]) {
  const from = path.join(ROOT, 'assets', 'images', dir), to = path.join(ROOT, out);
  const files = fs.readdirSync(from).filter((f) => f.endsWith('.webp')).sort();
  const rows = files.map((f) => `  ${JSON.stringify(path.basename(f, '.webp'))}: 'data:image/webp;base64,${fs.readFileSync(path.join(from, f)).toString('base64')}'`);
  fs.writeFileSync(to, `/* Generated from assets/images/${dir} by tools/gen_sheets.mjs: do not edit by hand.
   Only loaded when the page is opened from disk (js/boot.js). */
${name} = {
${rows.join(',\n')}
};
`);
  console.log(`${out}: ${files.length} pictures, ${(fs.statSync(to).size / 1e6).toFixed(2)} MB`);
}
