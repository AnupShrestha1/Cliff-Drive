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
