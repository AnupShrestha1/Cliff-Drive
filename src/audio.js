import { clamp } from './sim/noise.js';

/** How loud running water is at z: 1 in the middle of a stream, 0 from 45 m off. An endless road keeps its streams with each stretch of it. */
export function waterNear(track, z) {
  const of = (zones) => { let near = 0; for (const q of zones) if (q.type === 'stream' || q.type === 'ford') near = Math.max(near, clamp(1 - Math.abs(q.z + 3 - z) / 45, 0, 1)); return near; };
  if (!track.legs) return of(track.zones);
  let near = 0; for (const leg of track.legs.values()) near = Math.max(near, of(leg.zones));
  return near;
}

/** All sound is made here, from arithmetic: engine, horn, gravel, rock, wind, and a cab radio that only knows one station. */
export class Audio {
  constructor() { this.ctx = null; this.sound = true; this.music = true; this.engineOn = false; this.t = 0; }

  /** Browsers allow sound only after a touch or key press. */
  wake() {
    if (this.held) return;
    if (this.deaf) { // it came back from the background but never started again: throw it away and make a new one
      const old = this.ctx;
      this.ctx = this.horn = null; this.deaf = this.back = false;
      this.tickAt = this.swishAt = this.beepAt = this.lastStone = this.splatAt = this.whooshAt = 0; // its clock starts from nought
      Promise.resolve(old.close()).catch(() => {});
    }
    if (!this.ctx) {
      const C = window.AudioContext || window.webkitAudioContext;
      if (!C) return;
      this.ctx = new C();
      this.build();
    }
    this.resume();
    if (this.back) this.listen();
  }
  /** Anything but 'running' wants a push: an iPhone calls it 'interrupted' after a call or a trip to another app. */
  resume() { if (this.ctx.state !== 'running') Promise.resolve(this.ctx.resume()).catch(() => {}); }
  /** Some phones say 'running' and play nothing. The clock gives them away: if it stands still, the next touch starts afresh. */
  listen() {
    const { ctx } = this, t = ctx.currentTime;
    clearTimeout(this.ear);
    this.ear = setTimeout(() => { if (this.held || ctx !== this.ctx) return; const ok = ctx.state === 'running' && ctx.currentTime > t; this.back = !ok; this.deaf = !ok; }, 500);
  }
  hold(on) {
    if (!!this.held === on) return;
    this.held = on;
    if (!this.ctx) return;
    clearTimeout(this.ear);
    if (on) return void Promise.resolve(this.ctx.suspend()).catch(() => {});
    this.back = true; // a phone may refuse until it is touched: see wake
    this.resume();
  }
  set(sound, music) {
    this.sound = sound; this.music = music;
    if (!this.ctx) return;
    this.master.gain.setTargetAtTime(sound ? 0.8 : 0, this.ctx.currentTime, 0.05);
    this.radio.gain.setTargetAtTime(music ? 0.16 : 0, this.ctx.currentTime, 0.1);
  }

  buffer(secs, fill) {
    const { ctx } = this, n = Math.floor(secs * ctx.sampleRate), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
    fill(d, ctx.sampleRate, n);
    return b;
  }

  build() {
    const { ctx } = this, G = (v, to) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
    const F = (type, f, q, to) => { const x = ctx.createBiquadFilter(); x.type = type; x.frequency.value = f; x.Q.value = q; x.connect(to); return x; };
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.ratio.value = 5; comp.connect(ctx.destination);
    this.master = G(this.sound ? 0.8 : 0, comp);
    // a little valley echo
    this.echo = ctx.createDelay(1); this.echo.delayTime.value = 0.36;
    const back = G(0.32, this.echo), damp = F('lowpass', 1500, 0.4, back);
    this.echo.connect(damp); this.echo.connect(G(0.5, this.master));
    this.send = G(0.22, this.echo);
    this.dry = G(1, this.master);

    this.noise = this.buffer(2, (d) => { for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; });
    this.brown = this.buffer(3, (d) => { let v = 0; for (let i = 0; i < d.length; i++) { v = (v + (Math.random() * 2 - 1) * 0.04) / 1.012; d[i] = v * 4; } const k = 4000; for (let i = 0; i < k; i++) d[i] = d[i] * (i / k) + d[d.length - k + i] * (1 - i / k); });

    // diesel: every cylinder firing is a thump with its own weight, plus a rattle. Three loops, cross-faded by revs.
    this.eng = [620, 1150, 1950].map((rpm, j) => {
      const fire = 60 / (rpm * 3), beats = 24, w = [1, 0.82, 0.94, 0.74, 1.04, 0.86];
      const b = this.buffer(fire * beats, (d, sr, n) => {
        for (let c = 0; c < beats; c++) {
          const at = Math.floor(c * fire * sr), a = w[c % 6] * (0.92 + 0.16 * Math.sin(c * 7.7)), len = Math.floor(sr * 0.1);
          let lp = 0;
          for (let i = 0; i < len; i++) {
            const t = i / sr, k = (at + i) % n, z = Math.random() * 2 - 1;
            lp += (z - lp) * 0.45;
            d[k] += a * (Math.exp(-t * 44) * Math.sin(6.283 * (58 + j * 7) * t) * 0.85 + Math.exp(-t * 62) * Math.sin(6.283 * 118 * t + 0.6) * 0.55 + Math.exp(-t * 90) * Math.sin(6.283 * 265 * t) * 0.3 + Math.exp(-t * 210) * lp * (0.55 - j * 0.1));
          }
        }
      });
      const s = ctx.createBufferSource(), g = G(0, this.dry), f = F('lowpass', 900, 0.3, g);
      s.buffer = b; s.loop = true; s.connect(f); s.start();
      return { s, g, f, rpm };
    });
    const o = ctx.createOscillator(); this.turbo = G(0, this.dry); o.type = 'sine'; o.connect(this.turbo); o.start(); this.turboOsc = o;
    const loop = (buf, filt, rate = 1) => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.playbackRate.value = rate; s.connect(filt); s.start(); };
    this.gravel = G(0, this.dry); this.gravelF = F('bandpass', 700, 0.5, this.gravel); loop(this.noise, this.gravelF, 0.6);
    this.wind = G(0, this.master); this.windF = F('bandpass', 320, 0.7, this.wind); loop(this.brown, this.windF);
    this.rain = G(0, this.master); loop(this.noise, F('highpass', 1800, 0.3, this.rain));
    this.water = G(0, this.master); loop(this.noise, F('lowpass', 900, 0.3, this.water), 0.8);
    this.skid = G(0, this.dry); loop(this.noise, F('bandpass', 1500, 2.4, this.skid), 0.7);
    this.pump = G(0, this.dry); { const p = ctx.createOscillator(); p.type = 'sawtooth'; p.frequency.value = 148; const f = F('bandpass', 520, 1.4, this.pump); p.connect(f); p.start(); this.pumpOsc = p; }

    // the cab radio: small speaker, long way from the transmitter
    this.radio = G(this.music ? 0.16 : 0, this.master);
    this.radioF = F('bandpass', 1300, 0.45, this.radio);
    this.pluckCache = {};
    this.step = 0; this.next = ctx.currentTime + 0.2;
    this.horn = null;
  }

  shot(buf, { gain = 1, rate = 1, type = 'lowpass', freq = 20000, q = 0.5, when = 0, dur, to, attack = 0 }) {
    const { ctx } = this; if (!ctx) return;
    const t = ctx.currentTime + when, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = buf; s.playbackRate.value = rate; f.type = type; f.frequency.value = freq; f.Q.value = q;
    if (dur) { g.gain.setValueAtTime(attack ? 0.0001 : gain, t); if (attack) g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0008, t + dur); } else g.gain.value = gain;
    s.connect(f); f.connect(g); g.connect(to || this.dry); if (!to) g.connect(this.send);
    s.start(t, buf === this.noise ? Math.random() * 1.2 : 0); if (dur) s.stop(t + dur + 0.02);
  }
  tone(freq, { type = 'sine', gain = 0.2, dur = 0.3, when = 0, to, slide = 0 }) {
    const { ctx } = this; if (!ctx) return;
    const t = ctx.currentTime + when, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0006, t + dur);
    o.connect(g); g.connect(to || this.dry); if (!to) g.connect(this.send); o.start(t); o.stop(t + dur + 0.02);
  }

  // ---- moments
  hit(dv) {
    if (!this.ctx) return;
    const v = clamp(dv / 6, 0.08, 1);
    this.shot(this.noise, { gain: 0.9 * v, freq: 500 + v * 2600, dur: 0.18 + v * 0.45 });
    this.tone(74, { gain: 0.9 * v, dur: 0.3 + v * 0.3, slide: 0.45 });
    for (const f of [311, 523, 787, 1240, 1930]) this.tone(f * (0.94 + Math.random() * 0.12), { type: 'triangle', gain: 0.11 * v, dur: 0.12 + Math.random() * 0.5 * v, when: Math.random() * 0.03 });
    if (v > 0.5) for (let i = 0; i < 6; i++) this.shot(this.noise, { gain: 0.16, type: 'bandpass', freq: 2500 + Math.random() * 4000, q: 6, when: 0.05 + Math.random() * 0.5, dur: 0.07 });
  }
  stone(v = 0.5) { this.shot(this.noise, { gain: 0.35 * v, freq: 300 + Math.random() * 420, q: 2.5, dur: 0.12 }); this.tone(95 + Math.random() * 60, { gain: 0.3 * v, dur: 0.13, slide: 0.5 }); }
  /** A loose boulder bouncing down the road, and the silly spring as it leaves. */
  bonk(v = 3, far = 0) { const g = clamp(v / 7, 0.2, 1) / (1 + far * 0.06); this.tone(190 + Math.random() * 150, { type: 'triangle', gain: 0.34 * g, dur: 0.11, slide: 0.55 }); this.shot(this.noise, { gain: 0.3 * g, freq: 700, q: 2, dur: 0.07 }); }
  boing() { const f = 210 + Math.random() * 90; for (let i = 0; i < 4; i++) this.tone(f * (i % 2 ? 1.5 : 1.1) * 0.93 ** i, { gain: 0.1 * 0.72 ** i, dur: 0.12, when: i * 0.075, slide: i % 2 ? 0.75 : 1.4 }); }
  /** What a load sounds like when it knocks about. */
  cargo(id, v = 0.5) {
    if (id === 'melons') { this.tone(120 + Math.random() * 70, { gain: 0.42 * v, dur: 0.1, slide: 0.6 }); this.shot(this.noise, { gain: 0.14 * v, freq: 260, dur: 0.07 }); }
    else if (id === 'goats') { for (let i = 0; i < 3; i++) this.shot(this.noise, { gain: 0.2 * v, type: 'bandpass', freq: 900 + Math.random() * 500, q: 5, when: Math.random() * 0.12, dur: 0.04 }); if (Math.random() < 0.12 + v * 0.3 && (this.baaAt || 0) < this.ctx?.currentTime) { this.baaAt = this.ctx.currentTime + 1.6; this.bleat(); } }
    else if (id === 'sofas') { const f = 150 + Math.random() * 60; for (let i = 0; i < 3; i++) this.tone(f * (i % 2 ? 1.35 : 1), { type: 'triangle', gain: 0.12 * v * 0.7 ** i, dur: 0.13, when: i * 0.07, slide: i % 2 ? 0.8 : 1.3 }); this.shot(this.noise, { gain: 0.32 * v, freq: 220, dur: 0.16 }); }
    else if (id === 'piano') for (let i = 0; i < 1 + Math.round(v * 3); i++) this.key(Math.floor(Math.random() * 40) + 6, 0.5 * v, Math.random() * 0.07);
    else this.stone(v);
  }
  /** One piano string, a little out of tune by now. */
  key(n, v = 0.4, when = 0) { const f = 55 * 2 ** (n / 12) * (1 + (Math.random() - 0.5) * 0.012); for (const [m, g, d] of [[1, 0.3, 1.5], [2.003, 0.15, 1], [3.01, 0.08, 0.7], [4.03, 0.05, 0.45]]) this.tone(f * m, { type: m === 1 ? 'triangle' : 'sine', gain: g * v, dur: d, when }); }
  splat() { const now = this.ctx?.currentTime ?? 0; if (now < (this.splatAt || 0)) return; this.splatAt = now + 0.05; this.shot(this.noise, { gain: 0.6, freq: 1100, q: 1.2, dur: 0.16 }); this.shot(this.noise, { gain: 0.28, type: 'bandpass', freq: 520, q: 2.5, when: 0.05, dur: 0.22 }); this.tone(170, { gain: 0.35, dur: 0.12, slide: 0.35 }); }
  /** A grand piano meets the road. */
  smash() { for (const n of [1, 2, 4, 7, 8, 13, 14, 19, 26, 27, 33, 39]) this.key(n + 2, 0.55, Math.random() * 0.05); this.shot(this.brown, { gain: 1.7, freq: 500, dur: 0.8 }); this.crack(); for (let i = 0; i < 9; i++) this.key(20 + Math.floor(Math.random() * 30), 0.25, 0.25 + Math.random() * 1.1); }
  whoosh() { const now = this.ctx?.currentTime ?? 0; if (now < (this.whooshAt || 0)) return; this.whooshAt = now + 0.12; this.shot(this.noise, { gain: 0.3, type: 'bandpass', freq: 640, q: 0.9, attack: 0.09, dur: 0.38 }); }
  crack() { for (let i = 0; i < 4; i++) this.shot(this.noise, { gain: 0.42, type: 'bandpass', freq: 1100 + Math.random() * 1700, q: 3, when: i * 0.028 + Math.random() * 0.03, dur: 0.05 }); }
  crumble() { this.crack(); this.shot(this.brown, { gain: 1.5, freq: 420, dur: 1.3 }); for (let i = 0; i < 7; i++) this.shot(this.noise, { gain: 0.2, freq: 700, q: 2, when: 0.15 + Math.random() * 0.9, dur: 0.09 }); }
  snapPlank() { this.shot(this.noise, { gain: 0.5, type: 'bandpass', freq: 900, q: 2, dur: 0.09 }); this.tone(210, { type: 'square', gain: 0.09, dur: 0.07, slide: 0.6 }); }
  rumble() { this.shot(this.brown, { gain: 2.6, freq: 170, dur: 2.7, attack: 0.5 }); }
  air() { this.shot(this.noise, { gain: 0.2, type: 'highpass', freq: 2600, dur: 0.42 }); }
  gear() { this.shot(this.noise, { gain: 0.1, type: 'bandpass', freq: 1500, q: 3, dur: 0.05 }); this.tone(130, { gain: 0.12, dur: 0.06 }); }
  knock() { this.shot(this.noise, { gain: 0.3, type: 'bandpass', freq: 780, q: 5, dur: 0.06 }); this.tone(330, { type: 'triangle', gain: 0.1, dur: 0.07, slide: 0.7 }); }
  starter() { for (let i = 0; i < 6; i++) { this.tone(92 + i * 3, { type: 'sawtooth', gain: 0.13, dur: 0.1, when: i * 0.12, slide: 0.8 }); this.shot(this.noise, { gain: 0.12, freq: 900, when: i * 0.12, dur: 0.06 }); } }
  bell() { for (const [f, g] of [[1174, 0.2], [2350, 0.1], [3190, 0.06], [4710, 0.03]]) this.tone(f, { gain: g, dur: 1.5 }); }
  coin(i = 0) { for (const f of [2093, 2637, 4186]) this.tone(f * 1.06 ** (i % 5), { type: 'triangle', gain: 0.07, dur: 0.22 }); this.shot(this.noise, { gain: 0.08, type: 'highpass', freq: 6000, dur: 0.05 }); }
  bleat() {
    const { ctx } = this; if (!ctx) return;
    const t = ctx.currentTime, o = ctx.createOscillator(), l = ctx.createOscillator(), lg = ctx.createGain(), g = ctx.createGain(), f = ctx.createBiquadFilter(), p = 330 + Math.random() * 130;
    o.type = 'sawtooth'; o.frequency.setValueAtTime(p, t); o.frequency.linearRampToValueAtTime(p * 0.86, t + 0.6); l.frequency.value = 23 + Math.random() * 6; lg.gain.value = 34; l.connect(lg); lg.connect(o.frequency);
    f.type = 'bandpass'; f.frequency.value = 1250; f.Q.value = 1.6; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.2, t + 0.05); g.gain.exponentialRampToValueAtTime(0.001, t + 0.65);
    o.connect(f); f.connect(g); g.connect(this.dry); g.connect(this.send); o.start(t); l.start(t); o.stop(t + 0.7); l.stop(t + 0.7);
  }
  /** Somebody else's horn, further up the road. */
  otherHorn(big = true) { for (const f of big ? [233, 294, 349] : [440, 554]) for (const w of [0, 0.42]) this.tone(f, { type: 'sawtooth', gain: 0.075, dur: w ? 0.7 : 0.32, when: w }); }

  /** The musical pressure horn: hold the key and the tune keeps going. */
  setHorn(on) {
    const { ctx } = this; if (!ctx) return;
    if (on && !this.horn) {
      const out = ctx.createGain(), f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1150; f.Q.value = 0.55; out.gain.value = 0.5; f.connect(out); out.connect(this.dry); out.connect(this.send);
      this.horn = { out, f, at: ctx.currentTime + 0.01, i: 0 };
    } else if (!on && this.horn && !this.horn.off) { this.horn.off = true; const h = this.horn; h.out.gain.setTargetAtTime(0, ctx.currentTime + 0.05, 0.03); this.horn = null; setTimeout(() => h.out.disconnect(), 500); }
  }
  hornNotes() {
    const h = this.horn, { ctx } = this; if (!h) return;
    const tune = [[392, 0.11], [494, 0.11], [587, 0.11], [784, 0.24], [587, 0.11], [698, 0.11], [659, 0.38], [0, 0.07]];
    while (h.at < ctx.currentTime + 0.12) {
      const [fr, len] = tune[h.i++ % tune.length];
      if (fr) for (const [m, g] of [[1, 0.22], [1.005, 0.16], [1.26, 0.1], [2, 0.06]]) {
        const o = ctx.createOscillator(), a = ctx.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(fr * m * 0.965, h.at); o.frequency.linearRampToValueAtTime(fr * m, h.at + 0.03);
        a.gain.setValueAtTime(0, h.at); a.gain.linearRampToValueAtTime(g, h.at + 0.012); a.gain.setValueAtTime(g, h.at + len - 0.02); a.gain.linearRampToValueAtTime(0, h.at + len); o.connect(a); a.connect(h.f); o.start(h.at); o.stop(h.at + len + 0.02);
      }
      h.at += len;
    }
  }

  // ---- radio: plucked string over hand drums, sixteen steps to the bar
  pluck(f) {
    const key = Math.round(f);
    return (this.pluckCache[key] ||= this.buffer(0.7, (d, sr) => { const n = Math.floor(sr / f), r = Array.from({ length: n }, () => Math.random() * 2 - 1); for (let i = 0; i < d.length; i++) { const k = i % n; d[i] = r[k] * 0.6; r[k] = (r[k] * 0.52 + r[(k + 1) % n] * 0.476); } }));
  }
  radioPlay() {
    const { ctx } = this;
    if (!this.music || !this.sound) { this.next = ctx.currentTime + 0.1; return; }
    if (this.next < ctx.currentTime - 0.3) this.next = ctx.currentTime + 0.05;
    const S = [0, 1, 4, 5, 7, 8, 11, 12], root = 196; // a bright, slightly eastern scale
    const riffs = [[4, -1, 4, 5, 4, -1, 2, 1, 2, -1, 2, 4, 2, 1, 0, -1], [0, -1, 2, -1, 4, 5, 4, 2, 1, -1, 2, 1, 0, -1, -1, -1], [7, -1, 7, 5, 4, -1, 5, 4, 2, -1, 4, 2, 1, 2, 0, -1], [4, 4, -1, 5, 7, -1, 5, 4, 2, 4, -1, 2, 1, -1, 0, -1]], order = [0, 1, 0, 2, 3, 1, 2, 1];
    while (this.next < ctx.currentTime + 0.18) {
      const s = this.step % 16, bar = Math.floor(this.step / 16), when = this.next - ctx.currentTime, rest = bar % 16 > 13;
      const n = riffs[order[bar % 8]][s];
      if (n >= 0 && !rest) this.shot(this.pluck(root * 2 ** (S[n] / 12) * (bar % 16 > 7 && s % 8 < 4 ? 2 : 1)), { gain: 0.9, when, dur: 0.6, to: this.radioF });
      if ([0, 6, 8, 11].includes(s)) this.tone(s === 0 ? 88 : 104, { gain: 1.6, dur: 0.22, when, slide: 0.62, to: this.radioF });
      if ([2, 4, 7, 10, 12, 14, 15].includes(s)) this.shot(this.noise, { gain: s === 4 || s === 12 ? 0.8 : 0.36, type: 'bandpass', freq: 1500 + (s % 3) * 420, q: 2.2, when, dur: 0.06, to: this.radioF });
      if (s % 4 === 0) this.tone(root / 2, { type: 'triangle', gain: 0.22, dur: 0.4, when, to: this.radioF });
      this.step++;
      this.next += 0.142 + (s % 2 ? -0.012 : 0.012);
    }
  }

  /** Once a frame. */
  update(dt, sim, { theme, inp, cabin, active, sw } = {}) {
    const { ctx } = this;
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime, set = (p, v, k = 0.06) => p.setTargetAtTime(v, now, k);
    this.hornNotes();
    this.radioPlay();
    if (!sim) { for (const e of this.eng) set(e.g.gain, 0); return; }
    const tr = sim.truck, rpm = tr.dead || tr.off ? 0 : tr.rpm, load = tr.throttle || 0, sp = Math.abs(tr.speed), alive = tr.dead || tr.off ? 0 : 1, growl = sw?.retard && load < 0.05 && sp > 0.8 && alive ? 1 : 0, volts = tr.spec.electric;
    const w = this.eng.map((e) => Math.max(0, 1 - Math.abs(Math.log2(Math.max(300, rpm) / e.rpm)) / 0.95)), sum = w.reduce((a, b) => a + b, 0.001);
    this.eng.forEach((e, i) => {
      set(e.s.playbackRate, clamp(rpm / e.rpm, 0.5, 2.2), 0.05);
      set(e.g.gain, volts ? 0 : alive * (w[i] / sum) * (0.34 + 0.3 * load + 0.34 * growl) * (active === false ? 0.55 : 1));
      set(e.f.frequency, (cabin ? 420 : 800) + load * 1500 + rpm * 0.25 + growl * 900);
    });
    if (volts) { set(this.turbo.gain, alive * (0.004 + clamp(sp / 3, 0, 1) * (0.022 + load * 0.034 + growl * 0.02)) * (active === false ? 0.55 : 1)); set(this.turboOsc.frequency, 190 + sp * 92 + load * 22, 0.08); } // a motor sings with the wheels
    else { set(this.turbo.gain, alive * clamp((rpm - 1100) / 1400, 0, 1) * load * 0.018); set(this.turboOsc.frequency, 1500 + rpm * 1.7); }
    const on = tr.wheels.filter((q) => q.contact).length / 6;
    set(this.gravel.gain, on * clamp(sp / 9, 0, 1) * 0.42); set(this.gravelF.frequency, 380 + sp * 70);
    set(this.skid.gain, tr.wheels.some((q) => q.contact && q.sliding && q.slip > 0.7) ? 0.16 : 0);
    this.t += dt;
    const fall = sim.state === 'fallen' ? clamp(tr.vel.length() / 26, 0, 1) : 0;
    set(this.wind.gain, 0.22 + 0.14 * Math.sin(this.t * 0.31) + 0.08 * Math.sin(this.t * 0.83) + fall * 1.1, 0.2); set(this.windF.frequency, 300 + 110 * Math.sin(this.t * 0.23) + fall * 500, 0.2);
    set(this.rain.gain, theme?.wetness ? 0.035 + 0.03 * (sim.level.rain || 0) : 0, 0.3);
    const near = waterNear(sim.track, tr.pos.z);
    set(this.water.gain, near * near * 0.32, 0.2);
    const tip = inp && inp.tip && tr.tilt > 0.005 && tr.tilt < 0.895; set(this.pump.gain, tip ? 0.12 : 0); if (tip) set(this.pumpOsc.frequency, 120 + tr.tilt * 60);
    set(this.radioF.frequency, cabin ? 1500 : 1100); if (this.music) set(this.radio.gain, active === false ? 0.24 : cabin ? 0.17 : 0.07, 0.3);
    if (sw?.hazard && (this.tickAt || 0) < now) { this.tickAt = now + 0.4; this.tick = !this.tick; this.shot(this.noise, { gain: cabin ? 0.14 : 0.05, type: 'bandpass', freq: this.tick ? 2600 : 1900, q: 6, dur: 0.03 }); }
    if (sw?.wipers && cabin && (this.swishAt || 0) < now) { this.swishAt = now + 0.65; this.shot(this.noise, { gain: 0.07, type: 'bandpass', freq: 1300, q: 1.2, attack: 0.15, dur: 0.4 }); }
    // boulders knocking about in the bed
    const jolt = Math.abs(tr.vel.y - (this.vy ?? tr.vel.y)); this.vy = tr.vel.y;
    if (jolt > 0.16 && sim.load?.inBed && now - (this.lastStone || 0) > 0.09) { this.lastStone = now + (sim.cargo.id === 'stones' || sim.cargo.id === 'melons' ? 0 : 0.22); this.cargo(sim.cargo.id, clamp(jolt * 1.1, 0.15, 0.7)); }
    if (this.wasBrake && inp && !inp.brake && sp < 0.4 && alive) this.air();
    this.wasBrake = inp && inp.brake > 0.1;
    if (tr.gear !== this.lastGear) { if (this.lastGear !== undefined && !volts) this.gear(); this.lastGear = tr.gear; }
    if (tr.gear < 0 && alive && active !== false) { if ((this.beepAt || 0) < now) { this.beepAt = now + 0.95; this.tone(1180, { type: 'square', gain: 0.022, dur: 0.38 }); } }
  }
}
