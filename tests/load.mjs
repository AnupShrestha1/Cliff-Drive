// How much of a heaped load survives the drive. node tests/load.mjs <road 0-9> [pace] [stones] ; TRUCK and TRAILER work as in drive.mjs, ROUGH=1 stamps on the pedals and jerks the wheel like a person would
import RAPIER from '@dimforge/rapier3d-compat';
import { LEVELS } from '../src/levels.js';
import { Sim } from '../src/sim/world.js';
import { Bot } from '../src/sim/bot.js';
await RAPIER.init();
const [i, pace = 1, n] = process.argv.slice(2).map(Number);
const level = n ? { ...LEVELS[i], stones: n } : LEVELS[i], a = performance.now();
const sim = new Sim(RAPIER, { level, truck: process.env.TRUCK, trailer: !!process.env.TRAILER, cargo: process.env.CARGO }), setup = performance.now() - a;
const B = sim.carrier, start = sim.load.inBed;
let top = -9;
for (const s of sim.stones) { const t = s.body.translation(), q = B.toLocal(sim.truck.pos.clone().set(t.x, t.y, t.z), sim.truck.pos.clone()); top = Math.max(top, q.y - B.sideTop); }
const bot = new Bot(sim, { pace }), b = performance.now();
let k = 0, bonks = 0, hops = 0;
while (sim.state === 'drive' && !sim.atYard && sim.time < 260 && bot.still < 25) {
  const inp = bot.input(), t = sim.time % 4;
  if (process.env.ROUGH && !sim.vehicles.some((o) => Math.abs(o.ground.z - sim.truck.pos.z) < 16)) { if (t < 0.7 && sim.truck.speed > 3) Object.assign(inp, { throttle: 0, brake: 1 }); else if (inp.throttle > 0.2) inp.throttle = 1; inp.steer = Math.max(-1, Math.min(1, inp.steer + Math.sin(sim.time * 4) * 0.35)); }
  sim.step(inp); for (const e of sim.events) { if (e.type === 'bonk') bonks++; if (e.type === 'hop') hops++; }
  sim.events.length = 0; k++;
}
console.log(`${process.env.CARGO || "stones"} ${(process.env.TRUCK || 'tipper') + (process.env.TRAILER ? '+t' : '')} ${level.id} pace ${pace}: ${sim.atYard ? 'yard' : sim.state} with ${sim.load.inBed}/${sim.total} (${start} at the start, heap ${top.toFixed(2)} m over the sides) t=${sim.time.toFixed(0)}s hops=${hops} bounces=${bonks} dmg=${sim.truck.damage.toFixed(0)} | setup ${setup.toFixed(0)}ms, ${((performance.now() - b) / k).toFixed(2)}ms/step`);
