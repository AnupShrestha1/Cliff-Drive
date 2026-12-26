import * as THREE from 'three';
import { rng } from '../sim/noise.js';

/** Hand-painted things: wood, signboards, milestones. All drawn on canvases with the game's two typefaces. */
export const HI = '"Baloo 2", sans-serif', EN = '"Barlow Condensed", sans-serif';

const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const texture = (c, wrap) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };

let wood;
export function woodTexture() {
  if (wood) return wood;
  const [c, g] = canvas(512, 512), r = rng(31);
  g.fillStyle = '#8b7155'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 900; i++) {
    const y = r() * 512, k = r();
    g.strokeStyle = k < 0.5 ? `rgba(58,42,28,${0.08 + r() * 0.2})` : `rgba(205,184,150,${0.06 + r() * 0.16})`;
    g.lineWidth = 0.6 + r() * 2.2;
    g.beginPath(); g.moveTo(-10, y);
    for (let x = 0; x <= 520; x += 40) g.lineTo(x, y + Math.sin(x * 0.012 + i) * 5 * r());
    g.stroke();
  }
  for (let i = 0; i < 7; i++) { const x = r() * 512, y = r() * 512; for (let q = 9; q > 0; q -= 2) { g.strokeStyle = 'rgba(48,32,20,.4)'; g.beginPath(); g.ellipse(x, y, q * 1.9, q, 0, 0, 7); g.stroke(); } }
  return (wood = texture(c, true));
}

function wear(g, w, h, seed, n = 500) { // chips, scratches and dust along the lower edge
  const r = rng(seed);
  g.save();
  g.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < n; i++) {
    const e = r() < 0.6, x = e ? (r() < 0.5 ? r() * 18 : w - r() * 18) : r() * w, y = e ? r() * h : h - Math.pow(r(), 2) * h;
    g.fillStyle = r() < 0.5 ? `rgba(96,66,44,${r() * 0.42})` : `rgba(214,196,166,${r() * 0.3})`;
    g.fillRect(x, y, 1 + r() * 7, 1 + r() * 3);
  }
  const d = g.createLinearGradient(0, h * 0.55, 0, h);
  d.addColorStop(0, 'rgba(150,120,84,0)'); d.addColorStop(1, 'rgba(150,120,84,.36)');
  g.fillStyle = d; g.fillRect(0, 0, w, h);
  g.restore();
}

function fit(g, text, font, weight, size, max) {
  do { g.font = `${weight} ${size}px ${font}`; size -= 3; } while (g.measureText(text).width > max && size > 10);
  return size + 3;
}

/** A yellow highway board with black lettering. */
export function boardTexture(lines, { bg = '#f0b51f', fg = '#17130e', w = 640, h = 400, seed = 1, border = fg } = {}) {
  const [c, g] = canvas(w, h);
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.strokeStyle = border; g.lineWidth = 12; g.strokeRect(17, 17, w - 34, h - 34);
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  const total = lines.reduce((s, l) => s + (l.k || 1), 0);
  let y = 32;
  for (const l of lines) {
    const row = ((h - 64) * (l.k || 1)) / total, hi = /[\u0900-\u097f]/.test(l.t);
    fit(g, l.t, hi ? HI : EN, hi ? 700 : 700, row * (hi ? 0.72 : 0.92), w - 80);
    g.fillStyle = l.c || fg;
    g.fillText(l.t, w / 2, y + row / 2 + (hi ? row * 0.05 : 2));
    y += row;
  }
  wear(g, w, h, seed);
  return texture(c);
}

/** The painted face of a milestone: yellow cap, white stone, black letters. */
export function milestoneTexture(name, dist, unit = 'M') {
  const [c, g] = canvas(256, 384);
  g.fillStyle = '#ece6d8'; g.fillRect(0, 0, 256, 384);
  g.fillStyle = '#efb01a'; g.fillRect(0, 0, 256, 150);
  g.fillStyle = '#17130e'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `700 74px ${EN}`; g.fillText('SH 13', 128, 96);
  fit(g, name, HI, 700, 60, 220); g.fillText(name, 128, 206);
  g.font = `700 104px ${EN}`; g.fillText(dist, 128, 292);
  g.font = `600 34px ${EN}`; g.fillText(unit, 128, 352);
  wear(g, 256, 384, dist.length * 7 + 3, 340);
  return texture(c);
}

export const SLOGANS = [
  ['HURRY IS A', 'ONE WAY ROAD'], ['THE VIEW IS FREE.', 'THE FALL IS NOT.'], ['HORN FIRST,', 'HERO LATER'], ['BIG TRUCK. SMALL ROAD.', 'COOL HEAD.'],
  ['CHAI IS WAITING.', 'IT CAN WAIT.'], ['THE MOUNTAIN', 'NEVER MOVES OVER'], ['SLOW IS ALSO', 'A GEAR'], ['ARRIVE LATE,', 'NOT "THE LATE"'], ['BRAKE NOW,', 'BRAG AT HOME'],
  ['LOOK LEFT, LOOK RIGHT,', 'DO NOT LOOK DOWN'], ['YOUR LOAD IS HEAVY.', 'DRIVE LIGHTLY.'],
];
