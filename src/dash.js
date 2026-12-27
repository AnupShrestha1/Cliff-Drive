import { clamp } from './sim/noise.js';
import LAYOUT from './dash.json';

/*
 * The dashboard in the driver's view: painted pictures with live needles on top. Flat, and fixed to the screen.
 * dash.json holds, for each truck, the picture's size and where the blank dial faces are (from assets-src/dash).
 */
const url = (n) => `${import.meta.env.BASE_URL}dash/${n}.webp`;
const A0 = -225, SWEEP = 270; // where every needle starts, and how far it can go, in degrees
const at = (d, r, f) => { const a = ((A0 + f * SWEEP) * Math.PI) / 180; return [d[0] + Math.cos(a) * r, d[1] + Math.sin(a) * r]; };
const n1 = (v) => v.toFixed(1);

function face(d, { max, step, label, red, big, id, minor = 2 }) {
  const R = d[2], n = (max / step) * minor;
  let s = '';
  for (let i = 0; i <= n; i++) {
    const f = i / n, major = i % minor === 0, [x, y] = at(d, R * 0.93, f), [u, v] = at(d, R * (major ? 0.78 : 0.85), f), hot = red && f >= red[0] && f <= red[1];
    s += `<path d="M${n1(x)} ${n1(y)}L${n1(u)} ${n1(v)}" stroke="${hot ? '#ff5a45' : '#f3f5f6'}" stroke-width="${n1(R * (major ? 0.045 : 0.025))}"/>`;
    if (major && big) { const [p, q] = at(d, R * 0.59, f); s += `<text x="${n1(p)}" y="${n1(q + R * 0.085)}" font-size="${n1(R * 0.24)}">${(i / minor) * step}</text>`; }
  }
  s += `<text x="${d[0]}" y="${n1(d[1] + R * (big ? 0.36 : -0.3))}" font-size="${n1(R * (big ? 0.15 : 0.28))}" fill="#b9c1c6">${label}</text>`;
  const w = R * 0.05;
  return `${s}<g id="${id}"><path d="M${n1(d[0] - R * 0.18)} ${n1(d[1] - w)}L${n1(d[0] + R * 0.82)} ${d[1]}L${n1(d[0] - R * 0.18)} ${n1(d[1] + w)}z" fill="#ff6a2b"/></g><circle cx="${d[0]}" cy="${d[1]}" r="${n1(R * 0.12)}" fill="#0d1012" stroke="#5b646a" stroke-width="${n1(R * 0.02)}"/>`;
}

/** Four dashboards between ten trucks: which one this truck has. */
export const boardOf = (id) => (LAYOUT[id] ? id : { rocket: 'hauler', twelve: 'euro', electric: 'euro' }[id] || 'tipper');

export class Dash {
  constructor(el) {
    this.el = el;
    el.innerHTML = '<canvas class="glass"></canvas><i class="arm"></i><i class="arm"></i><div class="cowl"><div class="goat"><img class="gb" alt=""><img class="gh" alt=""></div><img class="face" alt=""><img class="face more" alt=""><img class="face more" alt=""><svg font-family="Barlow Condensed" font-weight="600" text-anchor="middle" fill="#f3f5f6"></svg><img class="wheel" alt=""></div>';
    const q = (s) => el.querySelector(s);
    this.board = q('.cowl'); this.faces = el.querySelectorAll('.face'); this.svg = q('svg'); this.wheel = q('.wheel'); this.toy = q('.goat'); this.goat = q('.gh');
    this.nod = { x: 0, v: 0, y: 0, w: 0 };
    this.hop = { y: 0, v: 0 };
    this.glass = q('.glass'); this.ink = this.glass.getContext('2d'); this.arms = [...el.querySelectorAll('.arm')];
    this.drops = []; this.sweep = 0; this.swing = 0; this.paintDrops();
    this.was = null;
  }

  /** What one drop, and one snowflake, look like on glass. */
  paintDrops() {
    const make = (stops) => { const c = document.createElement('canvas'); c.width = c.height = 48; const x = c.getContext('2d'); stops(x); return c; };
    this.bead = make((x) => {
      let g = x.createRadialGradient(24, 30, 3, 24, 24, 23); g.addColorStop(0, 'rgba(225,238,244,.34)'); g.addColorStop(0.72, 'rgba(150,172,184,.3)'); g.addColorStop(0.9, 'rgba(24,34,40,.5)'); g.addColorStop(1, 'rgba(24,34,40,0)');
      x.fillStyle = g; x.fillRect(0, 0, 48, 48);
      g = x.createRadialGradient(17, 15, 0, 17, 15, 8); g.addColorStop(0, 'rgba(255,255,255,.85)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 48, 48);
    });
    this.flake = make((x) => { const g = x.createRadialGradient(24, 24, 2, 24, 24, 23); g.addColorStop(0, 'rgba(255,255,255,.92)'); g.addColorStop(0.55, 'rgba(246,250,252,.62)'); g.addColorStop(1, 'rgba(246,250,252,0)'); x.fillStyle = g; x.fillRect(0, 0, 48, 48); });
  }

  dress(id) {
    if (this.id === id) return;
    this.id = id;
    const b = boardOf(id), L = (this.L = LAYOUT[b]);
    for (const f of this.faces) f.src = url('dash_' + b); // the picture, and its mirror image at either end where it is narrower than the screen
    this.wheel.src = url('wheel_' + b);
    this.board.classList.add('bare'); // no needles in mid-air while the picture is on its way
    Promise.allSettled([this.faces[0].decode(), this.wheel.decode()]).then(() => { if (this.id === id) this.board.classList.remove('bare'); });
    this.el.querySelector('.gb').src = url('goat_body'); this.goat.src = url('goat_head');
    this.svg.setAttribute('viewBox', `0 0 ${L.w} ${L.h}`);
    const r = L.bigR;
    this.svg.innerHTML = face(L.bigL, { max: 40, step: 10, label: 'km/h', big: 1, id: 'd-speed', minor: 4 })
      + face(r, { max: 30, step: 5, label: 'rpm x100', big: 1, red: [0.82, 1], id: 'd-rpm' })
      + `<text id="d-gear" x="${r[0]}" y="${n1(r[1] + r[2] * 0.72)}" font-size="${n1(r[2] * 0.4)}" font-weight="700" fill="#ffc629">1</text>`
      + `<text id="d-hot" x="${L.bigL[0]}" y="${n1(L.bigL[1] + L.bigL[2] * 0.7)}" font-size="${n1(L.bigL[2] * 0.19)}" font-weight="700" fill="#4a2a26">BRAKES</text>`
      + face(L.smallT, { max: 4, step: 1, label: 'LOAD', red: [0, 0.25], id: 'd-load', minor: 1 })
      + face(L.smallB, { max: 4, step: 1, label: 'TRUCK', red: [0, 0.25], id: 'd-truck', minor: 1 });
    this.n = {};
    for (const k of ['speed', 'rpm', 'load', 'truck']) this.n[k] = { el: this.svg.querySelector('#d-' + k), d: { speed: L.bigL, rpm: L.bigR, load: L.smallT, truck: L.smallB }[k], v: 0 };
    this.gear = this.svg.querySelector('#d-gear'); this.lamp = this.svg.querySelector('#d-hot'); this.hot = false;
    this.size = null;
  }

  place() {
    const L = this.L, W = innerWidth, H = innerHeight, tall = H > W;
    const thumb = H < 471 && !tall && document.body.classList.contains('touching'); // a phone: the board is drawn smaller, so that it lies low and still shows its dials whole, between the wheel and the pedals
    const whole = L.bigL[1] + L.bigL[2] * 1.12 - L.top;
    const w = thumb ? L.w * Math.min((H * 0.38) / whole, (W - 340) / 980) : Math.max(W, H * (tall ? 0.95 : 1.55)), k = w / L.w;
    const up = thumb ? whole * k : Math.min(H * 0.44, (L.bigL[1] + L.bigL[2] * 0.76 - L.top) * k); // enough to see every needle all the way round
    document.body.style.setProperty('--board', Math.round(up) + 'px');
    Object.assign(this.board.style, { width: w + 'px', height: L.h * k + 'px', left: (W - w) / 2 + 'px', top: H - up - L.top * k + 'px' });
    this.glassH = Math.round(H - up + 30);
    this.glass.width = W; this.glass.height = this.glassH; this.glass.style.height = this.glassH + 'px';
    const size = (L.bigR[0] - L.bigL[0] + L.bigL[2] * 2) * k * 1.46; // you read the dials through the wheel, as in a real cab
    Object.assign(this.wheel.style, { width: size + 'px', left: w / 2 - size / 2 + 'px', top: (L.top - 8) * k + 'px' });
    // the goat stands on the mountain side, clear of the mirror
    const l = this.side > 0 || thumb, grip = document.getElementById('t-wheel'); // on a phone smaller, and always beside the steering wheel: there is no room by the pedals
    Object.assign(this.toy.style, { width: thumb ? '30px' : '', left: thumb ? grip.offsetLeft + grip.offsetWidth + 10 - (W - w) / 2 + 'px' : l ? '18%' : '77%', bottom: (L.h - L.sit[l ? 0 : 1] - 9) * k + 'px' });
  }

  /** Rain (or snow) settles on the glass; the wipers push it off again. */
  wet(dt, fall, snow, wiping) {
    const { ink: g, drops } = this, W = this.glass.width, H = this.glassH, len = Math.min(H * 0.86, W * 0.42), feet = [W * 0.27, W * 0.66];
    if (fall && dt > 0) for (let n = fall * dt * 75 + Math.random(); n >= 1 && drops.length < 420; n--) drops.push({ x: Math.random() * W, y: Math.random() * H, r: (snow ? 5 : 3.5) + Math.random() ** 2 * 9, run: !snow && Math.random() < 0.12 ? 30 + Math.random() * 60 : 0 });
    // one stroke out and back takes 1.3 s; switched off mid-stroke, the arms go home first
    const was = this.swing;
    if (wiping || this.sweep > 0) { this.sweep += dt / 1.3; if (this.sweep >= 1) this.sweep = wiping ? this.sweep - 1 : 0; }
    this.swing = (1 - Math.cos(this.sweep * Math.PI * 2)) / 2;
    const ang = (s) => (-86 + s * 128) * (Math.PI / 180), a = ang(was), b = ang(this.swing), lo = Math.min(a, b) - 0.05, hi = Math.max(a, b) + 0.05;
    const show = wiping || this.sweep > 0 || fall > 0;
    this.arms.forEach((e, i) => { e.hidden = !show; if (show) Object.assign(e.style, { left: feet[i] - 4 + 'px', top: H - len + 'px', height: len + 'px', transform: `rotate(${b}rad)` }); });
    if (!drops.length && !this.dirty) return;
    g.clearRect(0, 0, W, H);
    const keep = [];
    for (const d of drops) {
      if (d.run) { d.y += d.run * dt; if (d.y > H) continue; }
      if (was !== this.swing && feet.some((x) => { const dx = d.x - x, dy = H - d.y, t = Math.atan2(dx, dy); return t > lo && t < hi && dx * dx + dy * dy < len * len; })) continue;
      keep.push(d);
      const s = snow ? this.flake : this.bead, r = d.r;
      g.drawImage(s, d.x - r, d.y - r * (d.run ? 1.5 : 1), r * 2, r * (d.run ? 3 : 2));
    }
    this.drops = keep;
    this.dirty = keep.length > 0;
  }

  update(on, dt, sim, night, { fall = 0, snow = false, wipers = false } = {}) {
    if (this.el.hidden === on) this.el.hidden = !on;
    if (!on) { this.was = null; if (this.sim !== sim) this.drops.length = 0; return; }
    if (this.sim !== sim) { this.sim = sim; this.drops.length = 0; this.dirty = true; }
    const t = sim.truck;
    this.dress(t.spec.id);
    if (this.side !== sim.track.side) { this.side = sim.track.side; this.size = null; }
    const size = innerWidth + 'x' + innerHeight + document.body.classList.contains('touching');
    if (this.size !== size) { this.place(); this.size = size; }
    this.el.classList.toggle('night', !!night);
    const go = (k, f, rate = 9) => { const n = this.n[k]; n.v += (clamp(f, 0, 1.03) - n.v) * Math.min(1, dt * rate); const a = Math.round(A0 + n.v * SWEEP); if (a !== n.a) n.el.setAttribute('transform', `rotate(${(n.a = a)} ${n.d[0]} ${n.d[1]})`); };
    go('speed', (Math.abs(t.speed) * 3.6) / 40); go('rpm', t.dead ? 0 : t.rpm / 3000);
    go('load', sim.load.inBed / Math.max(1, sim.total), 4); go('truck', 1 - t.damage / 100, 4);
    const g = t.gear < 0 ? 'R' : String(t.gear);
    if (g !== this.g) this.gear.textContent = this.g = g;
    else if (this.gear.textContent !== g) this.gear.textContent = g;
    const hot = sim.heat > 0.55; // a lamp that is dark until the brakes begin to fade
    if (hot !== this.hot) this.lamp.setAttribute('fill', (this.hot = hot) ? '#ff5a45' : '#4a2a26');
    this.wheel.style.transform = `rotate(${n1((-t.steer * 5.2 * 180) / Math.PI)}deg)`;
    if (dt <= 0) return;
    this.wet(dt, fall, snow, wipers);
    // bumps hop the board a few pixels, and shove the goat's head about on its spring
    const now = { s: t.speed, y: t.vel.y }, w = this.was || now, push = clamp((now.s - w.s) / dt, -14, 14), jolt = clamp((now.y - w.y) / dt, -30, 30);
    this.was = now;
    const N = this.nod, H = this.hop, h = Math.min(dt, 1 / 30);
    N.v += (-150 * N.x - 2.6 * N.v + push * 26 + jolt * 9) * h; N.x = clamp(N.x + N.v * h, -20, 20);
    N.w += (-120 * N.y - 2.2 * N.w + t.steer * t.speed * 60 + jolt * 5) * h; N.y = clamp(N.y + N.w * h, -20, 20);
    H.v += (-420 * H.y - 24 * H.v - jolt * 16) * h; H.y = clamp(H.y + H.v * h, -7, 7);
    this.goat.style.transform = `translateY(${n1(N.x * 0.35)}%) rotate(${n1(N.y)}deg) scaleY(${(1 - Math.abs(N.x) * 0.006).toFixed(3)})`;
    this.board.style.transform = `translateY(${n1(H.y)}px)`;
  }
}
