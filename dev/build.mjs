// Doska build: src/index.html + src/css/*.css + src/js/*.js -> index.html (one file, as before).
// A line "@@include <path>" in src/index.html is replaced by that file's contents,
// and @@version@@ by the version from sw.js.
// Usage: node dev/build.mjs          -> writes index.html
//        node dev/build.mjs --check  -> fails if index.html is out of date
import {readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'src');
const tpl = readFileSync(join(src, 'index.html'), 'utf8');
const joined = tpl.replace(/^@@include (\S+)\n/gm, (_, p) => {
  const t = readFileSync(join(src, p), 'utf8');
  return t.endsWith('\n') ? t : t + '\n';
});
if (/^@@include /m.test(joined)) throw new Error('unresolved include');
// the app version shown in feedback mails: one source, VERSION in sw.js
const ver = /const VERSION='doska-(v\d+)'/.exec(readFileSync(join(root, 'sw.js'), 'utf8'));
if (!ver || joined.split('@@version@@').length !== 2) throw new Error('cannot fill in the version');
const out = joined.replace('@@version@@', ver[1]);
const target = join(root, 'index.html');
if (process.argv.includes('--check')) {
  const cur = readFileSync(target, 'utf8');
  if (cur !== out) { console.error('index.html is out of date: run node dev/build.mjs'); process.exit(1); }
  console.log('index.html is up to date');
} else {
  writeFileSync(target, out);
  console.log(`built index.html (${out.length} chars)`);
}
