// Development only (not part of the build): stage any road at any point and take pictures of it.
import '@fontsource/baloo-2/700.css';
import '@fontsource/barlow-condensed/700.css';
import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { loadAssets, loadTruck } from '../view/assets.js';
import { Stage } from '../view/stage.js';
import { LevelView } from '../view/levelview.js';
import { Sim, DT } from '../sim/world.js';
import { Bot } from '../sim/bot.js';
import { LEVELS } from '../levels.js';
import { endlessLevel } from '../sim/endless.js';

const canvas = document.getElementById('c');
await Promise.all([RAPIER.init(), loadAssets(), document.fonts.load('700 40px "Baloo 2"', 'अ'), document.fonts.load('700 40px "Barlow Condensed"')]);
const stage = new Stage(canvas);
let view, sim, bot, key;
const breath = () => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); }); // a timer would be held back to once a second in a window nobody looks at
const lab = (window.lab = {
  stage, THREE, loadTruck,
  get view() { return view; }, get sim() { return sim; },
  /** go to road i at z, letting the robot drive for `secs` */
  go(i, z = 4, secs = 1, opts = {}) {
    if (sim) sim.dispose();
    sim = new Sim(RAPIER, { level: LEVELS[i] || endlessLevel(-i), startZ: z, truck: opts.truck, trailer: opts.trailer, upgrades: opts.up });
    bot = new Bot(sim, {});
    if (key !== i || opts.fresh) { if (view) view.dispose(); view = new LevelView(stage, sim, opts); key = i; } else view.attach(sim, opts);
    lab.run(secs, opts.input);
    return lab;
  },
  /** the same on the endless road with that number */
  endless(seed, z = 4, secs = 1, opts = {}) { return lab.go(-seed, z, secs, { ...opts, fresh: true }); },
  run(secs, input) {
    for (let t = 0; t < secs; t += DT) {
      const inp = input ? { throttle: 0, brake: 0, steer: 0, hand: false, tip: 0, horn: false, ...input } : bot.input();
      sim.step(inp); view.snap();
      for (const e of sim.events) view.handle(e);
      sim.events.length = 0;
      view.update(1, DT, { braking: inp.brake > 0.05 });
    }
    return lab;
  },
  /**
   * The robot drives and every picture is drawn and timed, graphics chip included. `road`: 0 to 9, or minus the number of an endless one.
   * Returns, for each `part` metres: what is held in memory, how much is drawn, and how long the pictures took.
   */
  async soak(road, metres, part = 1000, opts = {}) {
    lab.go(road, 4, 0.5, { ...opts, fresh: true });
    const { renderer } = stage, gl = renderer.getContext(), px = new Uint8Array(4), rows = [], from = sim.truck.pos.z, hazards = new Set();
    let ms = [], calls = 0, tris = 0, at = from, early = 0, missing = 0;
    const worst = { sim: 0, view: 0, draw: 0 };
    const close = () => {
      const t = ms.toSorted((a, b) => a - b), p = (q) => +t[Math.floor((t.length - 1) * q)].toFixed(1), { geometries, textures } = renderer.info.memory;
      rows.push({ to: Math.round(sim.truck.pos.z), geometries, textures, programs: renderer.info.programs.length, calls: Math.round(calls / ms.length), ktris: Math.round(tris / ms.length / 1000), mid: p(0.5), p95: p(0.95), p99: p(0.99), longest: p(1), over25: ms.filter((q) => q > 25).length });
      ms = []; calls = tris = 0; at = sim.truck.pos.z;
    };
    while (sim.state === 'drive' && sim.truck.pos.z < from + metres && bot.still < 20) {
      const t0 = performance.now(), inp = bot.input();
      sim.step(inp); view.snap();
      for (const e of sim.events) view.handle(e);
      sim.events.length = 0;
      const t1 = performance.now();
      view.update(1, DT, { braking: inp.brake > 0.05, mirror: true });
      const t2 = performance.now();
      stage.render({ x: 24, y: 60, w: 110, h: 160 });
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); // waits until the graphics chip is done
      const t3 = performance.now();
      if (sim.time > 3) { ms.push(t3 - t0); calls += renderer.info.render.calls; tris += renderer.info.render.triangles; worst.sim = Math.max(worst.sim, t1 - t0); worst.view = Math.max(worst.view, t2 - t1); worst.draw = Math.max(worst.draw, t3 - t2); }
      if (!early && sim.time > 3) early = renderer.info.programs.length; // from here on every new one is a stutter; on a page that has shown other roads they may be there already
      // is everything the truck could run into there to be seen?
      if (view.props.traffic) for (const o of [...sim.vehicles, ...sim.slabs, ...sim.goats]) if (Math.abs((o.ground || o.p).z - sim.truck.pos.z) < 60 && !hazards.has(o)) { hazards.add(o); const P = view.props; if (![...P.traffic.map((q) => q.o), ...P.slabs.map((q) => q.s), ...P.goats.map((q) => q.g)].includes(o)) missing++; }
      if (sim.truck.pos.z > at + part) { close(); await breath(); } else if (ms.length % 60 === 0) await breath();
    }
    if (ms.length > 60) close();
    return { road, state: sim.state, met: hazards.size, missing, programsAtStart: early, worst: Object.fromEntries(Object.entries(worst).map(([k, q]) => [k, +q.toFixed(1)])), rows };
  },
  async shot(name, w = 1280, h = 720, mirror) {
    stage.resize(w, h);
    view.rig.fresh = view.rig.view !== 'free' && sim.state !== 'fallen'; view.update(1, 0.0001, { mirror: !!mirror });
    if (lab.eye) { stage.camera.position.set(...lab.eye[0]); stage.camera.lookAt(...lab.eye[1]); }
    stage.render(mirror ? { x: 24, y: 60, w: 190, h: 290 } : null);
    await fetch('/__shot?name=' + name, { method: 'POST', body: canvas.toDataURL('image/jpeg', 0.86) });
    return { calls: stage.renderer.info.render.calls, tris: stage.renderer.info.render.triangles };
  },
});
document.title = 'ready';
