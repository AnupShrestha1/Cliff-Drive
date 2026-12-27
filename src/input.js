const HOLD = {
  ArrowUp: 'go', KeyW: 'go', ArrowDown: 'stop', KeyS: 'stop', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  Space: 'hand', KeyE: 'up', KeyQ: 'down', KeyH: 'horn', KeyF: 'horn',
};
const TAP = { KeyC: 'view', KeyR: 'rescue', KeyL: 'sw-lights', KeyI: 'sw-engine', KeyB: 'sw-hazard', KeyN: 'sw-wipers', KeyX: 'sw-park', KeyV: 'sw-retard', KeyG: 'sw-low', KeyT: 'sw-lock', KeyM: 'mirror', KeyU: 'gears', KeyK: 'gear-up', KeyJ: 'gear-down', KeyP: 'pause', Escape: 'pause', Enter: 'yes', ArrowUp: 'nav-up', ArrowDown: 'nav-down', ArrowLeft: 'nav-left', ArrowRight: 'nav-right' };
const PAD = [[3, 'view'], [9, 'pause'], [2, 'rescue'], [0, 'yes'], [1, 'back'], [12, 'sw-lights', 'nav-up'], [13, 'sw-park', 'nav-down'], [14, 'sw-retard', 'nav-left'], [15, 'sw-low', 'nav-right'], [10, 'sw-lock'], [11, 'gears']]; // the cross works switches on the road and moves about in a menu

/** Keyboard, touch and gamepad, all boiled down to what the truck understands. */
export class Input {
  constructor() {
    this.held = new Set();
    this.touch = { steer: 0, go: 0, stop: 0, horn: false, tip: 0 };
    this.onTap = () => {};
    this.pad = {};
    this.used = 'keys'; // what the driver last had in their hands: keys, touch, pad, or sony for a pad with other names on it
    this.paddles = false; // the shoulder buttons change gear instead of tipping the bed
    addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return; // Ctrl+R and friends belong to the browser
      const h = HOLD[e.code], t = TAP[e.code];
      if (h || t) e.preventDefault();
      this.used = 'keys';
      if (e.repeat) return;
      if (h) this.held.add(h);
      if (t) this.onTap(t);
      if (e.code === 'Space') this.onTap('yes');
    });
    addEventListener('keyup', (e) => { const h = HOLD[e.code]; if (h) this.held.delete(h); });
    addEventListener('blur', () => this.clear());
    addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') this.used = 'touch'; }, true);
  }
  clear() { this.held.clear(); Object.assign(this.touch, { steer: 0, go: 0, stop: 0, horn: false, tip: 0 }); }

  read() {
    const k = this.held, t = this.touch, out = { throttle: +k.has('go'), brake: +k.has('stop'), steer: +k.has('left') - +k.has('right'), hand: k.has('hand'), tip: +k.has('up') - +k.has('down'), horn: k.has('horn') };
    out.throttle = Math.max(out.throttle, t.go);
    out.brake = Math.max(out.brake, t.stop);
    if (t.steer) out.steer = t.steer;
    if (t.tip) out.tip = t.tip;
    out.horn ||= t.horn;
    const g = [...(navigator.getGamepads?.() || [])].find((p) => p && p.connected && p.buttons.length > 9);
    if (g) {
      const b = (i) => g.buttons[i]?.value || 0, x = g.axes[0] || 0;
      if (Math.abs(x) > 0.3 || g.buttons.some((q) => q.value > 0.3)) this.used = /054c|sony|playstation|dualsense|dualshock/i.test(g.id) ? 'sony' : 'pad';
      if (Math.abs(x) > 0.12) out.steer = -Math.sign(x) * ((Math.abs(x) - 0.12) / 0.88) ** 1.4;
      out.throttle = Math.max(out.throttle, b(7)); out.brake = Math.max(out.brake, b(6));
      out.hand ||= b(1) > 0.5; out.horn ||= b(0) > 0.5;
      const tap = (id, on, ...names) => { const was = this.pad[id]; this.pad[id] = on; if (on && !was) names.forEach((n) => this.onTap(n)); };
      if (this.paddles) { tap(5, b(5) > 0.5, 'gear-up'); tap(4, b(4) > 0.5, 'gear-down'); }
      else { if (b(5) > 0.5) out.tip = 1; if (b(4) > 0.5) out.tip = -1; }
      for (const [i, ...names] of PAD) tap(i, b(i) > 0.5, ...names);
      const y = g.axes[1] || 0;
      tap('left', x < -0.6, 'nav-left'); tap('right', x > 0.6, 'nav-right'); tap('up', y < -0.6, 'nav-up'); tap('down', y > 0.6, 'nav-down');
    }
    return out;
  }
}
