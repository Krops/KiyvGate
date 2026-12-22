import * as THREE from 'three';
import type { Kind } from '../render/materials';
import type { ZoneContext } from './Zone';

/** Транспорт. Довжина вздовж Z, перед у +Z. */
const RUBBER = 0x222226, CHROME = 0x9aa0a6, DARK = 0x15171c;

/** Бічний профіль (z, y), видавлений на ширину w із фаскою. */
function profile(draw: (s: THREE.Shape) => void, w: number, bevel: number) {
  const s = new THREE.Shape();
  draw(s);
  const g = new THREE.ExtrudeGeometry(s, { depth: w - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * 0.7, bevelSegments: 3, curveSegments: 8 });
  g.translate(0, 0, -(w - bevel * 2) / 2).rotateY(-Math.PI / 2);
  g.setIndex([...Array(g.attributes.position.count).keys()]);
  return g;
}
const BODY = profile((s) => {
  s.moveTo(-1.93, 0.34); s.lineTo(-1.95, 0.74); s.quadraticCurveTo(-1.93, 0.88, -1.78, 0.89); s.lineTo(-0.9, 0.93); s.lineTo(0.8, 0.91);
  s.quadraticCurveTo(1.55, 0.88, 1.84, 0.78); s.quadraticCurveTo(1.95, 0.74, 1.95, 0.62); s.lineTo(1.93, 0.34); s.lineTo(1.66, 0.3);
  s.absarc(1.25, 0.32, 0.4, 0, Math.PI, false); s.lineTo(-0.85, 0.28); s.absarc(-1.25, 0.32, 0.4, 0, Math.PI, false); s.lineTo(-1.93, 0.34);
}, 1.74, 0.09);
const CABIN = profile((s) => { s.moveTo(-1.52, 0.86); s.lineTo(-1.1, 1.36); s.quadraticCurveTo(-1.02, 1.43, -0.9, 1.43); s.lineTo(0.16, 1.43); s.quadraticCurveTo(0.27, 1.42, 0.34, 1.34); s.lineTo(0.86, 0.86); s.closePath(); }, 1.42, 0.1);

function wheel(c: ZoneContext, x: number, z: number, d: number, w: number, flat = false) {
  const { b } = c, s = Math.sign(x), y = flat ? -0.06 : 0;
  b.put('cyl', x, y + d / 2 - w / 2, z, d, w, d, RUBBER, { r: [0, 0, 90] });
  b.put('torus', x + s * w * 0.42, y + d / 2 - w * 0.3, z, d * 0.8, w * 0.6, d * 0.8, RUBBER, { r: [0, 0, 90] });
  b.put('cyl', x + s * w * 0.46, y + d / 2 - 0.02, z, d * 0.56, 0.05, d * 0.56, CHROME, { r: [0, 0, 90] });
  b.put('ball', x + s * w * 0.6, y + d / 2 - 0.05, z, 0.05, 0.1, 0.1, 0x4d5560);
}
/** Номерний знак із синьою смужкою. */
function plate(c: ZoneContext, y: number, z: number) {
  const { b } = c;
  b.box(0, y, z, 0.5, 0.12, 0.02, 0xe8e6de, { m: 'enamel', noAo: true });
  b.box(-0.225, y, z + Math.sign(z) * 0.006, 0.05, 0.12, 0.02, 0x2456b0, { m: 'enamel', noAo: true });
  for (let i = 0; i < 6; i++) b.box(-0.14 + i * 0.066 + (i > 1 ? 0.02 : 0), y + 0.03, z + Math.sign(z) * 0.006, 0.035, 0.06, 0.02, 0x1c1c20, { noAo: true });
}

export function car(c: ZoneContext, color: number, burnt = true) {
  const { b } = c, m: Kind = burnt ? 'rust' : 'enamel';
  const body = burnt ? b.pick([0x6a4a3a, 0x54463f, 0x7a5038]) : color, p = { m, noAo: true, jit: 0.04 };
  b.mesh(BODY, body, p);
  if (burnt) b.box(0, 0.8, -0.3, 1.2, 0.3, 1.7, 0x141214, { noAo: true }); else b.mesh(CABIN, 0x20282e, { m: 'glass', noAo: true });
  // Дах і стійки
  b.put('rbox', 0, 1.4, -0.38, 1.36, 0.1, 1.44, body, p);
  for (const s of [-1, 1]) {
    b.box(s * 0.67, 0.86, 0.6, 0.07, 0.74, 0.09, body, { ...p, r: [-46, 0, 0] });
    b.box(s * 0.67, 0.86, -1.3, 0.07, 0.68, 0.16, body, { ...p, r: [38, 0, 0] });
    b.box(s * 0.7, 0.9, -0.36, 0.06, 0.52, 0.09, body, p);
    for (const z of [0.72, -0.36, -1.02]) b.box(s * 0.872, 0.36, z, 0.012, 0.52, 0.02, 0x141214, { noAo: true });
    b.box(s * 0.876, 0.62, 0, 0.02, 0.035, 3.6, burnt ? 0x3a2a22 : CHROME, { noAo: true });
    for (const z of [-0.2, -0.88]) b.box(s * 0.89, 0.74, z, 0.03, 0.035, 0.16, CHROME);
    if (!burnt) b.put('rbox', s * 0.92, 0.92, 0.62, 0.16, 0.12, 0.09, 0x1c1c20);
    // Фари з ободами й ліхтарі
    b.put('cyl', s * 0.62, 0.49, 1.96, 0.27, 0.06, 0.27, CHROME, { r: [90, 0, 0] });
    b.put('ball', s * 0.62, 0.52, 1.98, 0.22, 0.22, 0.08, burnt ? 0x1a1a1c : 0xb9c4c8, { m: 'glass' });
    b.box(s * 0.66, 0.54, -1.97, 0.32, 0.18, 0.05, burnt ? 0x2a1614 : 0x9a1f1a, { m: 'glass' });
  }
  b.box(0, 0.52, 1.97, 0.86, 0.2, 0.05, 0x1c1c20, { noAo: true });
  for (let i = 0; i < 5; i++) b.box(0, 0.54 + i * 0.037, 2, 0.84, 0.014, 0.03, CHROME, { noAo: true });
  for (const e of [-1, 1]) { b.put('rbox', 0, 0.32, e * 2.02, 1.72, 0.15, 0.16, burnt ? 0x4a3a34 : CHROME, { m: burnt ? 'rust' : 'steel' }); plate(c, 0.35, e * 2.11); }
  for (const x of [-0.76, 0.76]) for (const z of [-1.25, 1.25]) if (b.chance(0.85)) wheel(c, x, z, 0.64, 0.2, b.chance(0.4));
  if (burnt && b.chance(0.5)) b.box(0.1, 0.98, 1.1, 1.3, 0.05, 1, body, { ...p, r: [-34, 4, 0] });
  b.solid(0, 0, 0, 1.8, 1.5, 4, 'prop');
}

interface Coach { L: number; W: number; H: number; low: number; high: number; sill: number; winH: number; bays: number; doors: number[]; wheelZ: number; wheel: number }
/** Кузов автобуса чи тролейбуса: борти, вікна у гумі, двері-гармошки, лобове скло. */
function coach(c: ZoneContext, o: Coach) {
  const { b } = c, { L, W, H } = o, p = { m: 'enamel' as Kind, noAo: true, jit: 0.03 }, y0 = 0.38, top = o.sill + o.winH;
  b.put('rbox', 0, y0, 0, W, o.sill - y0, L, o.low, p);
  b.put('rbox', 0, top, 0, W, H - top, L, o.high, p);
  b.put('rbox', 0, H - 0.1, 0, W * 0.84, 0.2, L - 0.5, 0xb9b4a6, p);
  b.box(0, o.sill - 0.02, 0, W - 0.24, o.winH + 0.04, L - 0.28, DARK, { m: 'plain', noAo: true });
  b.box(0, o.sill - 0.16, 0, W + 0.02, 0.1, L - 0.1, o.high, p);
  b.box(0, y0 - 0.12, 0, W - 0.2, 0.2, L - 0.6, 0x23252a);
  const step = (L - 0.5) / o.bays;
  for (const s of [-1, 1]) {
    for (let i = 0; i <= o.bays; i++) {
      const z = -L / 2 + 0.25 + i * step;
      b.box(s * (W / 2 - 0.05), o.sill - 0.02, z, 0.1, o.winH + 0.04, 0.13, o.low, p);
      if (i === o.bays) continue;
      const zc = z + step / 2, gone = b.chance(0.3);
      if (s > 0 && o.doors.includes(i)) {
        for (const e of [-1, 1]) {
          b.box(s * (W / 2 + 0.01), y0, zc + e * step * 0.23, 0.05, top - y0 - 0.05, step * 0.42, 0x33383e, { m: 'enamel' });
          b.box(s * (W / 2 + 0.03), y0 + 0.5, zc + e * step * 0.23, 0.04, top - y0 - 0.75, step * 0.28, 0x2e3a42, { m: 'glass' });
        }
        continue;
      }
      if (!gone) b.box(s * (W / 2 - 0.07), o.sill, zc, 0.04, o.winH, step - 0.16, 0x2e3a42, { m: 'glass', noAo: true, jit: 0.4 });
      for (const y of [o.sill, top - 0.05]) b.box(s * (W / 2 - 0.02), y, zc, 0.05, 0.05, step - 0.12, 0x1c1c20, { m: 'rubber', noAo: true });
      if (b.chance(0.7)) b.box(s * (W / 2 - 0.03), top - 0.34, zc, 0.05, 0.03, step - 0.14, CHROME, { noAo: true });
      b.box(s * (W / 2 + 0.004), y0 + 0.06, z, 0.014, o.sill - y0 - 0.16, 0.025, 0x1c1c20, { noAo: true });
    }
    for (const z of [-o.wheelZ, o.wheelZ]) {
      b.put('cyl', s * (W / 2 - 0.12), y0 - 0.24 + 0.1, z, o.wheel * 1.2, 0.3, o.wheel * 1.2, 0x141416, { m: 'rubber', r: [0, 0, 90] });
      wheel(c, s * (W / 2 - 0.05), z, o.wheel, 0.24, b.chance(0.5));
    }
  }
  for (const e of [-1, 1]) {
    const z = e * (L / 2 - 0.02);
    b.box(0, o.sill - 0.1, z - e * 0.03, W - 0.26, o.winH + 0.1, 0.06, e > 0 ? 0x2a343a : 0x1c2228, { m: 'glass' });
    b.box(0, o.sill - 0.1, z + e * 0.02, 0.06, o.winH + 0.1, 0.05, 0x1c1c20, { m: 'rubber' });
    for (const s of [-1, 1]) {
      b.box(s * (W / 2 - 0.1), o.sill - 0.1, z, 0.14, o.winH + 0.12, 0.12, o.low, p);
      b.put('cyl', s * W * 0.34, y0 + 0.24, z, 0.26, 0.08, 0.26, CHROME, { r: [90, 0, 0] });
      b.put('ball', s * W * 0.34, y0 + 0.26, z + e * 0.04, 0.2, 0.2, 0.07, e > 0 ? 0xb9c4c8 : 0x9a1f1a, { m: 'glass' });
    }
    b.put('rbox', 0, y0 - 0.12, z + e * 0.06, W - 0.1, 0.22, 0.16, 0x33383e);
    plate(c, y0 + 0.02, z + e * 0.16);
  }
  for (const s of [-0.5, 0.35]) b.box(s, o.sill - 0.06, L / 2 + 0.03, 0.03, o.winH * 0.7, 0.03, 0x1c1c20, { r: [0, 0, 38] });
}

/** Жовта маршрутка «Богдан». */
export function marshrutka(c: ZoneContext, route: string) {
  const { b } = c;
  coach(c, { L: 6.4, W: 2.2, H: 2.6, low: 0xe0a820, high: 0xe0a820, sill: 1.32, winH: 0.82, bays: 5, doors: [3], wheelZ: 2, wheel: 0.85 });
  b.sign(route, 0, 2.36, 3.24, 1.9, 0.36, 0, { bg: '#1c1c20', fg: '#ffd23a', size: 46, rust: true });
  for (let i = 0; i < 4; i++) b.box(-0.7 + i * 0.47, 0.9, 3.21, 0.4, 0.05, 0.04, 0x1c1c20);
  b.solid(0, 0, 0, 2.3, 2.6, 6.4);
}

export function trolleybus(c: ZoneContext, route = '8 ПЛОЩА ЛЬВІВСЬКА') {
  const { b } = c;
  coach(c, { L: 11, W: 2.5, H: 2.9, low: 0x2d66b8, high: 0xe8c030, sill: 1.5, winH: 0.88, bays: 9, doors: [0, 4, 8], wheelZ: 3.6, wheel: 1 });
  b.sign(route, 0, 2.66, 5.53, 2.1, 0.34, 0, { bg: '#1c1c20', fg: '#ffb84a', size: 46, rust: true });
  // Дах: короб електроніки, струмоприймачі, драбинка
  b.put('rbox', 0, 2.95, 1.6, 1.5, 0.32, 2.6, 0x8d949c, { m: 'enamel' });
  b.put('rbox', 0, 2.95, -4, 1, 0.3, 0.9, 0x4d5560);
  for (const s of [-0.4, 0.4]) b.put('pipe', s, 2.2, -4.6, 0.07, 6, 0.07, 0x4d5560, { r: [-62, s * 18, 0] });
  for (let i = 0; i < 5; i++) b.box(0.8, 0.7 + i * 0.42, -5.54, 0.4, 0.04, 0.04, 0x4d5560);
  b.solid(0, 0, 0, 2.6, 2.95, 11);
}
