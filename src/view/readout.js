/** For comparing picture levels on a real phone (?gfx in the address): which one is on, how many dots it draws and how fast. A tap goes to the next. */
export class Readout {
  constructor(stage, next) {
    Object.assign(this, { stage, n: 0, sum: 0, work: 0, worst: 0 });
    const el = (this.el = document.createElement('button'));
    el.id = 'readout';
    el.style.cssText = 'position:fixed;left:50%;bottom:max(4px,env(safe-area-inset-bottom));transform:translateX(-50%);z-index:50;padding:7px 12px;border:0;border-radius:8px;background:rgba(10,14,17,.78);color:#fff;font:600 11px/1.25 system-ui,sans-serif;white-space:nowrap;touch-action:manipulation';
    el.onclick = (e) => { e.stopPropagation(); next(); this.clear(); this.say(); };
    document.body.append(el);
    this.say();
  }
  clear() { this.n = this.sum = this.work = this.worst = 0; }
  frame(ms, work) {
    if (ms > 1000) return this.clear(); // back from another app
    this.n++; this.sum += ms; this.work += work; this.worst = Math.max(this.worst, ms);
    if (this.sum >= 1000) { this.say(`${Math.round((this.n * 1000) / this.sum)} a second, slowest ${Math.round(this.worst)} ms, sums ${(this.work / this.n).toFixed(1)} ms`); this.clear(); }
  }
  say(speed = '') { const { quality: q, renderer: { domElement: c } } = this.stage; this.el.textContent = `Picture ${q} · ${c.width} × ${c.height} (${innerWidth} × ${innerHeight} at ${+(devicePixelRatio || 1).toFixed(2)})${speed && ' · ' + speed}`; }
}
