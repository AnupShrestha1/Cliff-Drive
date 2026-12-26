const HOLD = {
  ArrowUp: 'go', KeyW: 'go', ArrowDown: 'stop', KeyS: 'stop', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  Space: 'hand', KeyE: 'up', KeyQ: 'down', KeyH: 'horn', KeyF: 'horn',
};
const TAP = { KeyC: 'view', KeyR: 'rescue', KeyL: 'lights', KeyM: 'mirror', KeyP: 'pause', Escape: 'pause', Enter: 'yes' };

/** Keyboard, touch and gamepad, all boiled down to what the truck understands. */
export class Input {
  constructor() {
    this.held = new Set();
    this.touch = { steer: 0, go: 0, stop: 0, horn: false, tip: 0 };
    this.onTap = () => {};
    this.pad = {};
    this.used = 'keys';
    addEventListener('keydown', (e) => {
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
      if (Math.abs(x) > 0.12) out.steer = -Math.sign(x) * ((Math.abs(x) - 0.12) / 0.88) ** 1.4;
      out.throttle = Math.max(out.throttle, b(7)); out.brake = Math.max(out.brake, b(6));
      out.hand ||= b(1) > 0.5; out.horn ||= b(0) > 0.5;
      if (b(5) > 0.5) out.tip = 1; if (b(4) > 0.5) out.tip = -1;
      for (const [i, n] of [[3, 'view'], [9, 'pause'], [2, 'rescue'], [0, 'yes']]) { const on = b(i) > 0.5; if (on && !this.pad[i]) this.onTap(n); this.pad[i] = on; }
    }
    return out;
  }
}
