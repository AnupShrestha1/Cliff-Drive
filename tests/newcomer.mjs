// Who is shown the driving lesson when the game starts. node tests/newcomer.mjs
import { isNew } from '../src/save.js';
const base = { trips: 0, falls: 0, school: '', seen: {} };
const cases = [
  ['a first visit', {}, true], ['called away in the middle of the lesson', { school: 'on', seen: { go: 1 } }, true],
  ['skipped it', { school: 'skipped' }, false], ['did it', { school: 'done', seen: { go: 1 } }, false],
  ['an old save with a delivery', { trips: 3, seen: { go: 1 }, school: undefined }, false], ['an old save that never got there', { seen: { go: 1 } }, false], ['an old save that only fell', { falls: 2 }, false],
  ['begun by a player with deliveries (a replay cut short)', { trips: 5, school: 'on' }, false],
];
let bad = 0;
for (const [name, s, want] of cases) { const got = isNew({ ...base, ...s }); if (got !== want) bad++; console.log(got === want ? 'PASS' : 'FAIL', name, got ? '-> lesson offered' : '-> as before'); }
process.exitCode = bad ? 1 : 0;
