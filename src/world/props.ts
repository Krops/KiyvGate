import type { ZoneContext } from './Zone';

/** Реквізит, спільний для всіх зон. Координати локальні, підлога на y = 0. */
const CONCRETE = 0x8d8a86, RUST = 0x8a4a2c, WOOD = 0x8a6038, SAND = 0xb59a68, METAL = 0x59636e;

export function rubble({ b }: ZoneContext, x: number, y: number, z: number, radius: number, count: number, tall = 1, solid = true) {
  for (let i = 0; i < count; i++) {
    const a = b.r(0, 6.283), d = Math.sqrt(b.rng()) * radius, k = 1 - d / radius;
    const s = b.r(0.3, 1) * (0.5 + k * 0.9);
    b.put(b.chance(0.55) ? 'rock' : 'box', x + Math.cos(a) * d, y + k * tall * b.r(0.1, 0.8) - s * 0.3, z + Math.sin(a) * d, s * b.r(0.7, 1.5), s * b.r(0.5, 1), s * b.r(0.7, 1.5),
      b.pick([CONCRETE, 0x75706c, 0x9c9288, 0x7d5a48]), { r: [b.r(-40, 40), b.r(0, 360), b.r(-40, 40)] });
  }
  if (solid) b.solid(x, y - 0.2, z, radius * 1.15, Math.max(1.2, tall), radius * 1.15, 'prop', [0, 45, 0]);
}

export function sandbags({ b }: ZoneContext, length: number, rows = 3) {
  for (let r = 0; r < rows; r++) {
    const n = Math.round(length / 0.62) - (r % 2);
    for (let i = 0; i < n; i++) b.put('bag', (i - (n - 1) / 2) * 0.62 + b.r(-0.03, 0.03), r * 0.27, b.r(-0.04, 0.04), 0.7, 0.35, 0.5, SAND, { r: [0, b.r(-7, 7), b.r(-4, 4)], jit: 0.3 });
  }
  b.solid(0, 0, 0, length, rows * 0.27 + 0.6, 0.55, 'prop');
}

export function hedgehog({ b }: ZoneContext, s = 1) {
  for (const [i, r] of ([[45, 0, 35], [45, 120, 35], [45, 240, 35]] as [number, number, number][]).entries()) b.at(0, 0.62 * s, 0, r[1], () => {
    for (const e of [-1, 1]) b.box(e * 0.075 * s, -0.9 * s, 0, 0.03 * s, 1.8 * s, 0.17 * s, RUST);
    b.box(0, -0.9 * s, 0, 0.15 * s, 1.8 * s, 0.035 * s, RUST);
    b.put('ball', 0, -0.02, 0.1 * s, 0.09 * s, 0.09 * s, 0.09 * s, i ? METAL : 0x8a4a2c);
  }, [r[0], r[2]]);
  b.solid(0, 0, 0, 1 * s, 1.2 * s, 1 * s, 'prop');
}

export function concreteBlock({ b }: ZoneContext, w = 2.2) {
  b.put('rbox', 0, 0, 0, w, 0.95, 0.7, CONCRETE);
  for (let i = 0; i < 4; i++) b.box(-w / 2 + 0.3 + i * (w - 0.6) / 3, 0.35, 0, 0.18, 0.28, 0.72, i % 2 ? 0xd8b12c : 0x22222a, { r: [0, 0, 25] });
  b.solid(0, 0, 0, w, 1.2, 0.7, 'prop');
}

export function crate({ b }: ZoneContext, x: number, y: number, z: number, s = 0.8, yaw = 0) {
  b.at(x, y, z, yaw, () => {
    b.box(0, 0, 0, s, s, s, WOOD, { c: 'prop' });
    for (const k of [-1, 1]) {
      b.box(0, s * 0.82, k * s * 0.5, s * 1.03, s * 0.16, 0.05, 0x6b4526);
      b.box(0, 0.02, k * s * 0.5, s * 1.03, s * 0.16, 0.05, 0x6b4526);
      b.box(k * s * 0.44, 0, s * 0.51, s * 0.14, s, 0.04, 0x6b4526);
    }
  });
}

export function barrel(c: ZoneContext, x: number, z: number, color = RUST, fire = false, y = 0) {
  const { b } = c;
  b.put('cyl', x, y, z, 0.62, 0.9, 0.62, color, { c: 'prop' });
  for (const h of [0.04, 0.42, 0.82]) b.put('torus', x, y + h, z, 0.6, 0.14, 0.6, METAL);
  if (fire) {
    b.put('cyl', x, y + 0.86, z, 0.5, 0.06, 0.5, 0xff7a1e, { glow: true });
    c.fire(x, y + 0.95, z, 0.6);
    c.light(x, y + 1.7, z, 0xff8a3a, 24, 12, 'fire');
  }
}

export function tires({ b }: ZoneContext, n = 3) {
  for (let i = 0; i < n; i++) b.put('torus', b.r(-0.06, 0.06), i * 0.22, b.r(-0.06, 0.06), 0.72, 0.8, 0.72, 0x26262b);
  b.solid(0, 0, 0, 0.75, n * 0.24 + 0.3, 0.75, 'prop');
}

export function tent({ b }: ZoneContext, color: number) {
  for (const s of [-1, 1]) b.box(s * 0.62, 0.08, 0, 0.06, 1.72, 2.4, color, { r: [0, 0, s * 42] });
  b.box(0, 0.02, 0, 2, 0.06, 2.2, 0x4a3f38);
  b.put('cyl', 0, 0, 1.15, 0.06, 1.4, 0.06, WOOD);
  b.put('rbox', 0.1, 0.06, 0.1, 0.8, 0.2, 1.7, 0x57708a);
  b.solid(0, 0, 0, 1.9, 1.5, 2.3, 'prop');
}

export function bed({ b }: ZoneContext, color: number) {
  b.box(0, 0.25, 0, 0.95, 0.1, 2, METAL);
  for (const x of [-0.42, 0.42]) for (const z of [-0.92, 0.92]) b.box(x, 0, z, 0.06, 0.75, 0.06, METAL);
  b.put('rbox', 0, 0.33, 0, 0.9, 0.18, 1.9, 0xb9ad98);
  b.put('rbox', 0, 0.42, 0.25, 0.94, 0.13, 1.3, color);
  b.put('rbox', 0, 0.46, -0.72, 0.6, 0.15, 0.36, 0xe6dcc6);
  b.solid(0, 0, 0, 1, 0.9, 2, 'prop');
}

export function table({ b }: ZoneContext) {
  b.box(0, 0.72, 0, 1.6, 0.08, 0.8, WOOD);
  for (const x of [-0.7, 0.7]) for (const z of [-0.3, 0.3]) b.box(x, 0, z, 0.08, 0.72, 0.08, WOOD);
  b.put('cyl', -0.45, 0.8, 0.1, 0.24, 0.2, 0.24, 0x9a3a2a);
  b.put('rbox', 0.35, 0.8, -0.05, 0.5, 0.3, 0.26, 0x4a5a48);
  b.box(0.35, 0.92, 0.085, 0.2, 0.08, 0.02, 0xffb347, { glow: true });
  b.put('cyl', 0.5, 1.05, -0.1, 0.02, 0.5, 0.02, METAL);
  b.solid(0, 0, 0, 1.6, 1, 0.8, 'prop');
}

/** Вагон київського метро: синій з жовтою смугою. Довжина вздовж Z. */
export function wagon({ b }: ZoneContext, length: number, o: { lit?: number; burnt?: boolean } = {}) {
  const body = o.burnt ? 0x4d4641 : 0x2f62b5, stripe = o.burnt ? 0x7a5230 : 0xf0c22e;
  const pm = { m: o.burnt ? 'rust' : 'enamel', noAo: true } as const;
  b.put('rbox', 0, 0.55, 0, 2.75, 1.15, length, body, pm);
  b.put('rbox', 0, 2.5, 0, 2.75, 0.5, length, body, pm);
  b.put('rbox', 0, 2.82, 0, 2.3, 0.42, length - 0.3, 0x8d949c);
  b.box(0, 1.5, 0, 2.79, 0.14, length - 0.2, stripe);
  b.box(0, 1.6, 0, 2.5, 1, length - 0.3, 0x14161b);
  const n = Math.floor(length / 1.5);
  for (let i = 0; i <= n; i++) {
    const z = -length / 2 + 0.2 + (i * (length - 0.4)) / n;
    const doorway = i % 4 === 2;
    for (const s of [-1, 1]) {
      b.box(s * 1.3, 1.6, z, 0.14, 0.95, doorway ? 0.5 : 0.28, body, pm);
      if (i < n) {
        const lit = !o.burnt && b.chance(o.lit ?? 0);
        b.box(s * 1.28, 1.68, z + (length - 0.4) / n / 2, 0.06, 0.78, (length - 0.4) / n - 0.34, lit ? 0xffb257 : b.chance(0.4) ? 0x2a3138 : 0x3e4c58, { glow: lit, m: 'glass' });
        if (doorway) b.box(s * 1.385, 0.62, z + (length - 0.4) / n / 2, 0.04, 1.9, 1.05, o.burnt ? 0x3c3632 : 0x244c8f, { m: 'enamel' });
      }
    }
  }
  for (const e of [-1, 1]) {
    b.box(0, 1.65, e * (length / 2 - 0.02), 1.1, 0.8, 0.08, 0x1c2228);
    for (const s of [-1, 1]) {
      b.box(s * 0.92, 1.68, e * (length / 2 - 0.02), 0.55, 0.72, 0.08, 0x3e4c58);
      b.put('cyl', s * 0.9, 0.95, e * length / 2, 0.3, 0.1, 0.3, 0xd8d2b8, { r: [90, 0, 0] });
    }
    for (const s of [-1, 1]) for (const k of [0, 2]) b.put('cyl', s * 0.8, 0.35, e * (length / 2 - 2 - k), 0.8, 0.16, 0.8, 0x26262b, { r: [0, 0, 90] });
  }
  b.box(0, 0.15, 0, 2, 0.5, length - 1.5, 0x2b2d33);
  // Рифлені борти, дефлектори даху, підвагонне обладнання
  for (const s of [-1, 1]) {
    for (const y of [0.78, 0.92, 1.06, 1.2]) b.box(s * 1.385, y, 0, 0.025, 0.05, length - 0.3, body, { m: 'enamel', noAo: true });
    b.box(s * 1.36, 2.62, 0, 0.08, 0.06, length - 0.4, 0x59636e, { noAo: true });
    for (let z = -length / 2 + 2; z < length / 2 - 1.5; z += 2.6) b.put('rbox', s * 0.95, 0.12, z, 0.5, 0.42, 1.3, 0x33383e);
    for (const e of [-1, 1]) b.put('pipe', s * 1.2, 1, e * (length / 2 + 0.06), 0.04, 1.5, 0.04, 0x9aa0a6);
  }
  for (let z = -length / 2 + 1.4; z < length / 2 - 1; z += 1.9) b.put('rbox', 0, 3.2, z, 0.9, 0.16, 0.7, 0x59636e);
  for (const e of [-1, 1]) { b.box(0, 2.62, e * (length / 2 + 0.01), 1.2, 0.26, 0.06, 0x1c2228); b.put('cyl', 0, 0.4, e * (length / 2 + 0.2), 0.24, 0.5, 0.24, 0x33383e, { r: [90, 0, 0] }); }
  b.solid(0, 0, 0, 2.8, 3.3, length);
}

/** Обгорілий каштан: гілки розходяться у три яруси. */
export function tree({ b }: ZoneContext, h = 5) {
  const T = 0x4a3a34;
  for (let i = 0; i < 5; i++) b.put('taper', 0, -0.1, 0, 0.5, 0.7, 0.34, T, { r: [38, i * 72, 0] });
  const grow = (len: number, w: number, level: number) => {
    b.put('taper', 0, 0, 0, w, len, w, T);
    if (level === 3) return;
    const n = level === 0 ? 6 : 3;
    for (let i = 0; i < n; i++) b.at(0, len * (level === 0 ? b.r(0.62, 0.97) : b.r(0.5, 0.98)), 0, (i / n) * 360 + b.r(-25, 25), () => grow(len * b.r(0.5, 0.72), w * (level === 0 ? 0.46 : 0.55), level + 1), [b.r(24, 56), 0]);
  };
  grow(h * 0.48, 0.5, 0);
  // Чавунна решітка довкола стовбура
  b.box(0, 0, 0, 1.5, 0.03, 1.5, 0x3d3733, { noAo: true });
  for (const s of [-1, 1]) { b.box(s * 0.75, 0, 0, 0.08, 0.06, 1.58, 0x33383e); b.box(0, 0, s * 0.75, 1.58, 0.06, 0.08, 0x33383e); }
  b.solid(0, 0, 0, 0.5, 4, 0.5, 'prop');
}

/** Чавунний ліхтар старого Києва: дві кулі на кручених кронштейнах. */
export function lampPost(c: ZoneContext, on = false) {
  const { b } = c, I = 0x33383e;
  b.put('cyl', 0, 0, 0, 0.42, 0.16, 0.42, I);
  b.put('baluster', 0, 0.14, 0, 0.36, 1.1, 0.36, I);
  b.put('taper', 0, 1.1, 0, 0.15, 3.6, 0.15, I);
  for (const y of [1.24, 2.6, 4.3]) b.put('torus', 0, y, 0, 0.18, 0.3, 0.18, I);
  b.put('cone', 0, 5.2, 0, 0.12, 0.42, 0.12, I);
  b.put('baluster', 0, 4.6, 0, 0.2, 0.62, 0.2, I);
  for (const s of [-1, 1]) {
    b.box(s * 0.3, 4.56, 0, 0.6, 0.05, 0.05, I);
    b.put('torus', s * 0.24, 4.4, 0, 0.3, 0.2, 0.3, I, { r: [90, 0, 0] });
    b.put('torus', s * 0.42, 4.66, 0, 0.18, 0.2, 0.18, I, { r: [90, 0, 0] });
    b.put('cyl', s * 0.58, 4.5, 0, 0.2, 0.12, 0.2, I);
    if (on || b.chance(0.6)) b.put('ball', s * 0.58, 4.6, 0, 0.42, 0.44, 0.42, on ? 0xffc878 : 0x9aa09c, { glow: on, m: 'glass' });
    b.put('cone', s * 0.58, 5.02, 0, 0.18, 0.16, 0.18, I);
  }
  if (on) c.light(0, 4.2, 0, 0xffb45a, 46, 18, 'broken');
  b.solid(0, 0, 0, 0.35, 5, 0.35, 'prop');
}

/** Розлом у пекло: демони приходять звідси. */
export function craterGlow(c: ZoneContext, radius: number) {
  const { b } = c;
  b.put('cyl', 0, 0.02, 0, radius * 1.5, 0.04, radius * 1.5, 0xff4a12, { glow: true });
  const n = Math.round(radius * 9);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283, d = radius * b.r(0.72, 1.15), s = b.r(0.4, 1);
    b.put('rock', Math.cos(a) * d, -s * 0.3, Math.sin(a) * d, s * 1.3, s, s * 1.3, b.pick([0x4a3f42, 0x3a3034, 0x5c4a46]), { r: [b.r(-30, 30), b.r(0, 360), 0] });
  }
  c.light(0, 1.2, 0, 0xff5520, 60, 15, 'fire');
  c.fire(0, 0.1, 0, radius * 0.9);
}
