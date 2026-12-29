#!/usr/bin/env node
// Checks the game against the project's rules (claude/CLAUDE.md). Run it before the folder is handed on:
//   node tools/check.mjs
// 1 offline   nothing that runs names an address on the net
// 2 files     every file that is asked for is there, nothing lies about unused, and the copies of the pictures are up to date
// 3 words     every key that is used is in locales.json, and the copy for file:// is up to date
// 4 voice     every spoken line has its clip and its times, and the other way round
// 5 page      no script or style written into index.html
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8'), there = (f) => fs.existsSync(path.join(ROOT, f));
const walk = (d) => fs.readdirSync(path.join(ROOT, d), { withFileTypes: true }).flatMap((e) => e.name.startsWith('.') ? [] : e.isDirectory() ? walk(`${d}/${e.name}`) : [`${d}/${e.name}`]);
const problems = [], bad = (m) => problems.push(m);

const page = read('index.html'), own = walk('js').filter((f) => f.endsWith('.js') && !f.startsWith('js/libs/')), css = walk('css');
const generated = new Set(['js/mira_sheets.js', 'js/learn/board_sheets.js', 'js/learn/board_parts.js', 'js/voice_data.js']), code = own.filter((f) => !generated.has(f));

// 1. offline. Names of file formats, and addresses in the libraries' own messages, are not loaded by anything.
const NAMES = [/^http:\/\/www\.w3\.org\//], TEXTS = [/^https:\/\/(gsap\.com|github\.com\/mrdoob)\b/];
for (const f of ['index.html', ...css, ...walk('js').filter((f) => f.endsWith('.js')), ...walk('locales')]) {
  const s = read(f);
  for (const m of s.matchAll(/\b(?:https?|wss?):\/\/[^\s'"`)<>\\]+|(?:src|href)\s*=\s*["']\/\/[^"']+|url\(\s*["']?\/\/[^)]+/g))
    if (!NAMES.some((r) => r.test(m[0])) && !(f.startsWith('js/libs/') && TEXTS.some((r) => r.test(m[0])))) bad(`offline: ${f} names ${m[0].slice(0, 80)}`);
}

// 2. files
const asked = new Set();
const ask = (f, by) => { asked.add(f); if (!there(f)) bad(`files: ${by} asks for ${f}, which is not there`); };
for (const m of page.matchAll(/(?:src|href)="([^"#]+)"/g)) ask(m[1], 'index.html');
for (const f of css) for (const m of read(f).matchAll(/url\(\s*["']?([^"')#]+)/g)) if (!m[1].startsWith('data:')) ask(path.posix.normalize(`${path.posix.dirname(f)}/${m[1]}`), f);
for (const m of read('js/boot.js').matchAll(/'([\w./]+\.js)'/g)) ask(`js/${m[1]}`, 'js/boot.js');
for (const m of read('js/i18n.js').matchAll(/'(locales\/[^']+)'/g)) ask(m[1], 'js/i18n.js');
const manifest = /var MANIFEST = (\{[\s\S]*?\n {2}\});/.exec(read('js/audio.js'));
const sounds = manifest ? new Function(`return ${manifest[1]}`)() : (bad('files: the list of sounds in js/audio.js could not be read'), { sfx: {} });
Object.values(sounds.sfx).flat().forEach((n) => ask(`assets/audio/sfx/${n}.mp3`, 'js/audio.js'));
const all = code.map(read).join('\n');
for (const f of walk('assets')) {
  if (asked.has(f) || f.startsWith('assets/VO/') || /README\.md$|LICENSE|OFL/.test(f)) continue;
  const name = path.basename(f).replace(/\.\w+$/, '');
  if (!all.includes(name)) bad(`files: nothing uses ${f}`);
}
for (const f of own) if (!asked.has(f) && f !== 'js/boot.js') bad(`files: nothing loads ${f}`);
// Opened with a double-click, the page takes its pictures from these copies: with an old one it stops while it loads.
for (const [dir, f] of [['mira', 'js/mira_sheets.js'], ['board', 'js/learn/board_sheets.js']]) {
  const text = (p) => fs.readFileSync(path.join(ROOT, p)).toString('base64');
  const has = new Map([...read(f).matchAll(/"([^"]+)": 'data:image\/webp;base64,([^']*)'/g)].map((m) => [m[1], m[2]]));
  const off = walk(`assets/images/${dir}`).filter((p) => p.endsWith('.webp') && has.get(path.basename(p, '.webp')) !== text(p));
  if (off.length) bad(`files: ${f} is not up to date for ${off.map((p) => path.basename(p)).join(', ')} (node tools/gen_sheets.mjs)`);
}

// 3. words
const data = JSON.parse(read('locales/locales.json')), en = data.en, used = new Set();
const need = (k, by) => { used.add(k); if (!(k in en)) bad(`words: ${by} uses "${k}", which is not in locales.json`); };
for (const m of page.matchAll(/data-i18n(?:-html)?="([^"]+)"/g)) need(m[1], 'index.html');
for (const m of page.matchAll(/data-i18n-attr="([^"]+)"/g)) m[1].split(';').forEach((p) => need(p.split(':')[1].trim(), 'index.html'));
for (const f of code.filter((f) => f !== 'js/i18n.js')) {
  const s = read(f);
  for (const m of s.matchAll(/\b(?:T|I18n\.t|I18n\.voice|I18n\.say|V\.say|S\.say|S\.title|S\.speak|H\.say|H\.sayNow)\('(\w+)'\s*[,)]/g)) need(m[1], f);
  for (const m of s.matchAll(/'(\w+)'/g)) if (m[1] in en) used.add(m[1]);
}
const built = [...all.matchAll(/'(\w+)' \+ /g)].map((m) => m[1]);                       // (keys put together, such as 'fbType' + n)
for (const k of Object.keys(en)) if (!used.has(k) && !built.some((b) => b.length > 1 && k.startsWith(b))) bad(`words: nothing uses "${k}"`);
const copy = /window\.GAME_LOCALES = ([\s\S]*);\s*$/.exec(read('locales/locales.js'));
if (!copy || JSON.stringify(JSON.parse(copy[1])) !== JSON.stringify(data)) bad('words: locales.js is not up to date (node tools/gen_locales.mjs)');

// 4. voice
const clips = new Set(walk('assets/VO/en').filter((f) => f.endsWith('.webm')).map((f) => path.basename(f, '.webm')));
const times = new Function('window', `${read('js/voice_data.js')}\nreturn window.RM.VOICE.en`)({ RM: {} });
for (const k of clips) { if (!(k in en)) bad(`voice: ${k}.webm has no line in locales.json`); if (!times[k]) bad(`voice: ${k} has no times in js/voice_data.js`); }
for (const k of Object.keys(times)) if (!clips.has(k)) bad(`voice: ${k} has times, but no clip`);
for (const k of Object.keys(en)) if (/^(s\d|fb)/.test(k) && k !== 's99Title' && !clips.has(k)) bad(`voice: ${k} has no clip (python tools/voice/build_voice.py --only ${k})`);

// 5. the page
if (/<style\b/i.test(page) || /\sstyle="/i.test(page)) bad('page: a style is written into index.html');
if (/<script(?![^>]*\bsrc=)[^>]*>/i.test(page) || /\son\w+="/i.test(page)) bad('page: a script is written into index.html');

console.log(`${code.length} scripts, ${asked.size} files asked for, ${Object.keys(en).length} lines, ${clips.size} clips`);
console.log(problems.length ? problems.map((p) => `  ${p}`).join('\n') + `\n${problems.length} problem(s)` : 'all in order');
process.exit(problems.length ? 1 : 0);
