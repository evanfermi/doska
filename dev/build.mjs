// Doska build: src/index.html + src/css/*.css + src/js/*.js -> index.html (one file, as before).
// A line "@@include <path>" in src/index.html is replaced by that file's contents.
// Usage: node dev/build.mjs          -> writes index.html
//        node dev/build.mjs --check  -> fails if index.html is out of date
import {readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'src');
const tpl = readFileSync(join(src, 'index.html'), 'utf8');
const out = tpl.replace(/^@@include (\S+)\n/gm, (_, p) => {
  const t = readFileSync(join(src, p), 'utf8');
  return t.endsWith('\n') ? t : t + '\n';
});
if (/^@@include /m.test(out)) throw new Error('unresolved include');
const target = join(root, 'index.html');
if (process.argv.includes('--check')) {
  const cur = readFileSync(target, 'utf8');
  if (cur !== out) { console.error('index.html is out of date: run node dev/build.mjs'); process.exit(1); }
  console.log('index.html is up to date');
} else {
  writeFileSync(target, out);
  console.log(`built index.html (${out.length} chars)`);
}
