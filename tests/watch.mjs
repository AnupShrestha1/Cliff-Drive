// Does the picture get lighter on a slow machine, however slow it is? node tests/watch.mjs ; exits 1 if not
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../src/view/stage.js', import.meta.url), 'utf8'), at = src.indexOf('  watch(ms) {'), body = src.slice(src.indexOf('{', at) + 1, src.indexOf('\n  }\n', at));
const watch = new Function('ms', 'PHONE', body);
let bad = 0;
const run = (name, ms, want, phone = false) => {
  const s = { quality: phone ? 1 : 2, setQuality(q) { this.quality = q; } };
  for (let t = 0; t < 40000; t += 50) watch.call(s, ms(t / 50, s), phone);
  const ok = want(s.quality); if (!ok) bad = 1; console.log(ok ? 'ok  ' : 'FAIL', name, '-> quality', s.quality);
};
run('60 a second stays full', () => 16.7, (q) => q === 2);
run('60 a second with a hiccup now and then stays full', (i) => (i % 60 ? 16.7 : 300), (q) => q === 2);
run('a phone at 6 a second goes lightest', () => 165, (q) => q === 0, true);
run('6 a second that lighter pictures help goes lighter', (_, s) => [60, 110, 165][s.quality], (q) => q < 2);
process.exit(bad);
