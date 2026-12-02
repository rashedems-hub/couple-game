// Quick checks for the web game, run in CI (`npm run check`) and by the
// Claude Code hooks after each edit. No dependencies.
//
//   node scripts/check-web.mjs            check everything
//   node scripts/check-web.mjs <file>...  check only those files
//
// - every inline <script> in the HTML pages must parse as JavaScript
// - the JSON config files must parse
// - every file the build copies into www/ must exist
import { existsSync, readFileSync } from 'node:fs';
import { basename } from 'node:path';
import vm from 'node:vm';

const HTML = ['index.html', 'stats.html', 'privacy.html'];
const JSON_FILES = ['database.rules.json', 'manifest.json', 'capacitor.config.json', 'package.json'];
const JS_FILES = ['service-worker.js'];

const errors = [];

function lineOf(text, index) {
  return text.slice(0, index).split('\n').length;
}

function checkJs(code, label) {
  try {
    new vm.Script(code, { filename: label });
  } catch (e) {
    // e.stack starts with "label:line" pointing into the script block
    errors.push(`${label}: ${e.message}\n${String(e.stack).split('\n').slice(0, 3).join('\n')}`);
  }
}

function checkHtml(file) {
  const html = readFileSync(file, 'utf8');
  const re = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(html))) {
    const attrs = m[1];
    if (/\bsrc\s*=/i.test(attrs)) continue;
    const type = (attrs.match(/\btype\s*=\s*["']?([^"'\s>]+)/i) || [])[1];
    if (type && !/^(text|application)\/javascript$/i.test(type) && type !== 'module') continue;
    const startLine = lineOf(html, m.index + m[0].indexOf('>') + 1);
    // Pad with newlines so error line numbers match the HTML file.
    checkJs('\n'.repeat(startLine - 1) + m[2], file);
  }
}

function checkJson(file) {
  try {
    JSON.parse(readFileSync(file, 'utf8'));
  } catch (e) {
    errors.push(`${file}: invalid JSON: ${e.message}`);
  }
}

function checkBuildList() {
  const src = readFileSync('scripts/build-www.mjs', 'utf8');
  const list = src.match(/const FILES = \[([\s\S]*?)\]/);
  if (!list) return;
  for (const [, f] of list[1].matchAll(/'([^']+)'/g)) {
    if (!existsSync(f)) errors.push(`scripts/build-www.mjs copies ${f}, but it does not exist`);
  }
}

const args = process.argv.slice(2).map((f) => f.replace(/^\.\//, ''));
const all = args.length === 0;
const wanted = (f) => all || args.some((a) => a === f || basename(a) === f && !a.includes('/'));

for (const f of HTML) if (wanted(f)) checkHtml(f);
for (const f of JSON_FILES) if (wanted(f)) checkJson(f);
for (const f of JS_FILES) if (wanted(f)) checkJs(readFileSync(f, 'utf8'), f);
if (all || args.includes('scripts/build-www.mjs')) checkBuildList();

if (errors.length) {
  console.error(errors.join('\n\n'));
  process.exit(1);
}
if (all) console.log('Web checks passed');
