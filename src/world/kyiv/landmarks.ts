import type { ZoneContext } from '../Zone';
import { barrel, rubble } from '../props';
import { GROUND as Y } from './layout';

const GILT = 0xf0b428, LEAD = 0x6d7f78, WHITE = 0xe6dcc8, IRON = 0x33383e, LOG = 0x6b4a34;

/** Золоті Ворота: вежа з мішаного мурування, дерев'яні городні валу, надбрамна церква Благовіщення. */
export function goldenGate(c: ZoneContext, z: number) {
  const { b } = c, BRICK = 0xb27a58, PLINTH = 0xbf9a78, n = { noAo: true, jit: 0.04 };
  b.at(0, Y, z, 0, () => {
    for (const s of [-1, 1]) {
      // Пілони: шари плінфи між рядами дикого каменю
      for (let r = 0; r < 10; r++) {
        const y = r * 1.02, w = 7.6 - r * 0.05, d = 15 - r * 0.07;
        b.box(s * 8.2, y, 0, w, 0.66, d, BRICK, { ...n, m: 'brick' });
        b.box(s * 8.2, y + 0.66, 0, w + 0.06, 0.36, d + 0.06, PLINTH, { ...n, m: 'paving' });
      }
      b.box(s * 8.2, 0, 0, 7.75, 0.5, 15.2, 0x7d756c, { m: 'paving' });
      // Сліпі ніші з арками на чолі вежі
      for (const e of [-1, 1]) for (const x of [6.4, 8.4, 10.4]) {
        b.box(s * x, 5.4, e * 7.42, 1.1, 2, 0.22, 0x6e4632, { m: 'brick' });
        b.put('lunette', s * x, 7.4, e * 7.42, 1.1, 1.1, 0.22, 0x6e4632, { m: 'brick' });
        b.put('arch', s * x, 7.4, e * 7.5, 1.6, 1.6, 0.24, PLINTH, { m: 'brick' });
      }
      for (let k = 0; k < 9; k++) b.put('rock', s * b.r(4.6, 11.8), b.r(0.5, 8), 7.35, b.r(0.4, 1), b.r(0.3, 0.7), 0.5, PLINTH, { m: 'brick', r: [0, 0, b.r(0, 90)] });
      b.solid(s * 8.2, 0, 0, 7.6, 11, 15);
      // Городні: зруби з колод, що тримають вал
      for (let i = 0; i < 5; i++) {
        const x = s * (13.2 + i * 2.8), h = [7.2, 6.3, 6.8, 4.6, 5.2][i] - (s > 0 && i === 2 ? 2.4 : 0), d = 10.6 - i * 0.5;
        b.box(x, 0, 0, 2.6, h - 0.3, d - 0.7, 0x4d3f34, { m: 'rock' });
        for (let y = 0; y < h; y += 0.36) for (const e of [-1, 1]) b.put('pipe', x, y - 1.24, e * (d / 2 - 0.2), 0.38, 2.86, 0.38, LOG, { r: [0, 0, 90], jit: 0.35, m: 'wood' });
        for (const e of [-1, 1]) for (const q of [-1.36, 1.36]) b.put('pipe', x + q, 0, e * (d / 2), 0.34, h + 0.5, 0.34, 0x7d5a3e, { m: 'wood', jit: 0.3 });
        if (i < 2) for (let k = 0; k < 4; k++) b.box(x - 1 + k * 0.68, h, d / 2 - 0.4, 0.5, b.r(0.6, 1.4), 0.16, 0x7d5a3e, { r: [b.r(-8, 8), 0, 0] });
      }
      b.solid(s * 18.5, 0, 0, 14, 6, 10);
    }
    // Проїзд: подвійна арка й склепіння
    const N = 15;
    for (let i = 0; i < N; i++) {
      const a = ((i + 0.5) / N) * Math.PI, rz = (Math.atan2(Math.sin(a) / 3.2, Math.cos(a) / 4.5) * 180) / Math.PI - 90;
      b.box(Math.cos(a) * 4.5, 5 + Math.sin(a) * 3.2, 0, 1.28, 0.9, 15.3, i % 2 ? PLINTH : BRICK, { r: [0, 0, rz], noAo: true, m: 'brick' });
      for (const e of [-1, 1]) b.box(Math.cos(a) * 5.2, 5 + Math.sin(a) * 3.9, e * 7.62, 1.4, 0.34, 0.3, WHITE, { r: [0, 0, rz], noAo: true, m: 'rock' });
    }
    b.box(0, 8.4, 0, 10, 1.9, 15, BRICK, { c: 'world', noAo: true, m: 'brick' });
    // Підняті ґрати з кованими вістрями
    for (let i = -5; i <= 5; i++) { b.box(i * 0.72, 5.4, 6.9, 0.13, 3.4, 0.13, 0xb5852e); b.put('cone', i * 0.72, 5, 6.9, 0.2, 0.42, 0.2, 0xb5852e, { r: [180, 0, 0] }); }
    for (const y of [5.7, 6.6, 7.5]) b.box(0, y, 6.9, 7.8, 0.13, 0.13, 0xb5852e);
    // Стулки воріт, оббиті золоченою міддю: одна висить, друга впала
    b.at(-4.2, 0, 5.4, 68, () => { b.box(1.8, 0, 0, 3.6, 5, 0.18, 0x7d5a3e); for (let i = 0; i < 4; i++) for (let k = 0; k < 5; k++) { b.box(0.45 + i * 0.9, 0.12 + k, 0.1, 0.78, 0.84, 0.05, GILT, { jit: 0.4 }); b.put('ball', 0.45 + i * 0.9, 0.48 + k, 0.13, 0.14, 0.14, 0.08, 0xb5852e); } }, [0, 3]);

    // Зубці
    for (let i = 0; i < 13; i++) for (const e of [-1, 1]) if (b.chance(0.82)) { b.box(-11.4 + i * 1.9, 10.2, e * 7, 1.15, 1.25, 0.7, BRICK, { m: 'brick' }); b.box(-11.4 + i * 1.9, 11.45, e * 7, 1.3, 0.12, 0.85, LEAD, { m: 'roof' }); }
    // Дерев'яна бойова галерея
    b.box(0, 10.2, 0, 15, 2.7, 9.6, LOG, { m: 'wood' });
    for (const e of [-1, 1]) {
      for (let i = 0; i < 9; i++) { b.put('pipe', -7.2 + i * 1.8, 10.2, e * 5.6, 0.24, 2.6, 0.24, 0x7d5a3e); if (i < 8) b.box(-6.3 + i * 1.8, 10.2, e * 5.6, 1.8, 0.95, 0.12, 0x7d5a3e, { jit: 0.3 }); }
      b.box(0, 12.95, e * 5.1, 16, 0.12, 2.2, LEAD, { m: 'roof', r: [e * 16, 0, 0] });
    }
    // Церква: три закомари на фасад, вузькі вікна, апсиди
    const CH = { m: 'plaster', noAo: true, jit: 0.02 } as const;
    b.box(0, 13.1, 0, 8, 4.1, 7, WHITE, CH);
    for (const e of [-1, 1]) for (const x of [-2.6, 0, 2.6]) {
      const mid = x === 0, w = mid ? 2.7 : 2.3, top = mid ? 17.6 : 17.1;
      b.box(x, 13.1, e * 3.5, w, top - 13.1, 0.3, WHITE, CH);
      b.put('lunette', x, top, e * 2.2, w, w, 2.8, WHITE, CH);
      b.put('arch', x, top, e * 3.6, w + 0.3, w + 0.3, 0.36, 0xc9a883, CH);
      b.box(x, 14.2, e * 3.68, 0.5, 2, 0.06, 0x14161b);
      b.put('lunette', x, 16.2, e * 3.68, 0.5, 0.5, 0.06, 0x14161b);
      b.put('arch', x, 16.2, e * 3.7, 0.86, 0.86, 0.16, 0xc9a883, CH);
      for (const q of [-w / 2, w / 2]) b.put('cyl', x + q, 13.1, e * 3.66, 0.26, top - 13, 0.26, WHITE, CH);
    }
    for (const x of [-2.3, 0, 2.3]) { b.put('cyl', 4 , 13.1, x, 2, 3.4, 2, WHITE, CH); b.put('cone', 4, 16.5, x, 2.3, 0.9, 2.3, LEAD, { m: 'roof' }); }
    // Барабан, позолочена баня, хрест
    b.put('cyl', 0, 18.4, 0, 3.5, 3, 3.5, WHITE, CH);
    for (let i = 0; i < 8; i++) b.at(0, 18.4, 0, i * 45, () => { b.box(0, 0.7, 1.74, 0.42, 1.4, 0.08, 0x14161b); b.put('arch', 0, 2.05, 1.76, 0.8, 0.8, 0.16, 0xc9a883, CH); b.put('cyl', 0.67, 0.3, 1.62, 0.2, 2.3, 0.2, WHITE, CH); });
    b.put('cyl', 0, 21.3, 0, 3.9, 0.22, 3.9, 0xc9a883, CH);
    b.put('ball', 0, 20.2, 0, 4.3, 3.6, 4.3, GILT);
    b.put('cone', 0, 23.5, 0, 1.3, 1.5, 1.3, GILT);
    b.put('ball', 0, 24.8, 0, 0.42, 0.42, 0.42, GILT);
    b.box(0, 25, 0, 0.14, 1.9, 0.14, GILT, { r: [0, 0, 8] });
    b.box(-0.16, 26, 0, 1, 0.14, 0.14, GILT, { r: [0, 0, 8] });
    b.box(-0.05, 25.5, 0, 0.56, 0.12, 0.12, GILT, { r: [0, 0, 26] });
  });
  b.sign('ЗОЛОТІ ВОРОТА\n1037', 12.3, Y + 2, z - 7.9, 1.5, 0.8, 180, { w: 512, h: 272, bg: '#4a3a24', fg: '#e8c878', border: '#e8c878', size: 60, glow: 0.45 });
  rubble(c, -5, Y, z - 11, 2.4, 40, 1.6);
  rubble(c, 5.6, Y, z + 11, 2.6, 40, 1.8);
  // Впала бічна баня
  b.at(7.4, Y, z - 12, 0, () => { b.put('ball', 0, -0.4, 0, 2.6, 2.2, 2.6, GILT, { r: [28, 0, 34], c: 'prop' }); b.box(-1.2, 0.6, 0.7, 0.12, 1.4, 0.12, GILT, { r: [20, 0, 74] }); });
  c.light(0, Y + 4.4, z, 0xff7a3a, 46, 18, 'fire');
  b.at(-3.2, Y, z + 1, 0, () => barrel(c, 0, 0, 0x8a4a2c, true));
}

/** Сквер біля воріт: пам'ятник Ярославу Мудрому з храмом у руках, фонтан, лавки. */
export function square(c: ZoneContext, z: number) {
  const { b } = c, BR = 0x5d6b58, br = { m: 'steel', noAo: true } as const;
  b.at(20, Y, z, -90, () => {
    b.box(0, 0, 0, 4.4, 0.24, 4.4, 0x6b5450, { m: 'marble' });
    b.box(0, 0.24, 0, 3.4, 0.24, 3.4, 0x6b5450, { m: 'marble' });
    b.put('rbox', 0, 0.45, 0, 2.2, 1.7, 2.2, 0x6b5450, { m: 'marble' });
    // Князь сидить: плащ, тулуб, руки з макетом собору
    b.put('rbox', 0, 2.1, -0.35, 1.5, 1.1, 1, BR, br);
    b.put('taper', 0, 2.1, 0.2, 1.7, 1.5, 1.5, BR, br);
    b.put('taper', 0, 3.2, -0.2, 1.35, 1.35, 0.95, BR, br);
    b.put('ball', 0, 4.45, -0.12, 0.56, 0.72, 0.6, BR, br);
    b.put('cone', 0, 4.12, 0.16, 0.42, 0.62, 0.3, BR, { ...br, r: [168, 0, 0] });
    b.put('cyl', 0, 4.96, -0.12, 0.62, 0.2, 0.62, BR, br);
    b.put('cone', 0, 5.12, -0.12, 0.5, 0.3, 0.5, BR, br);
    for (const s of [-1, 1]) { b.put('taper', s * 0.62, 3.3, 0.1, 0.36, 1, 0.36, BR, { ...br, r: [-42, s * -12, 0] }); b.put('taper', s * 0.42, 3.05, 0.6, 0.26, 0.8, 0.26, BR, { ...br, r: [-86, s * -26, 0] }); }
    b.box(0, 3.5, 1, 0.66, 0.4, 0.5, BR, br);
    for (const [x, h] of [[-0.22, 0.24], [0, 0.4], [0.22, 0.24]]) { b.put('cyl', x, 3.9, 1, 0.15, h * 0.6, 0.15, BR, br); b.put('ball', x, 3.86 + h * 0.6, 1, 0.2, 0.22, 0.2, BR, br); }
    b.sign('ЯРОСЛАВ МУДРИЙ', 0, 1.3, 1.12, 1.7, 0.34, 0, { fg: '#e0c88a', size: 54, glow: 0.5 });
    b.solid(0, 0, 0, 4.4, 5, 4.4, 'prop');
  });
  // Фонтан
  b.at(24, Y, z - 9.5, 0, () => {
    b.put('cyl', 0, 0, 0, 5.2, 0.55, 5.2, 0x857c74); b.put('torus', 0, 0.36, 0, 5.1, 0.9, 5.1, 0x9a9087); b.put('cyl', 0, 0.56, 0, 4.7, 0.02, 4.7, 0x1c2a24, { m: 'glass', noAo: true });
    b.put('baluster', 0, 0.5, 0, 1, 1.5, 1, IRON); b.put('taper', 0, 1.7, 0, 2.2, 0.35, 2.2, IRON, { r: [180, 0, 0] }); b.put('baluster', 0, 2, 0, 0.5, 0.9, 0.5, IRON); b.put('ball', 0, 2.8, 0, 0.4, 0.4, 0.4, IRON);
    b.solid(0, 0, 0, 4.8, 1, 4.8, 'prop');
  });
  for (const [x, dz, yaw] of [[17, 5.5, 180], [22, 5.8, 180], [18, -6, 0], [28, -4, -90]] as const) b.at(x, Y, z + dz, yaw, () => bench(c));
}

export function bench({ b }: ZoneContext) {
  for (const s of [-0.8, 0.8]) { b.box(s, 0, 0, 0.08, 0.42, 0.5, IRON); b.box(s, 0.4, -0.24, 0.08, 0.5, 0.06, IRON, { r: [-12, 0, 0] }); b.put('torus', s, 0.52, 0.05, 0.3, 0.3, 0.3, IRON, { r: [0, 0, 90] }); }
  for (let i = 0; i < 4; i++) b.box(0, 0.42, -0.18 + i * 0.13, 1.9, 0.05, 0.1, 0x8a6038, { jit: 0.3 });
  for (let i = 0; i < 3; i++) b.box(0, 0.54 + i * 0.13, -0.27 - i * 0.03, 1.9, 0.1, 0.04, 0x8a6038, { jit: 0.3 });
  b.solid(0, 0, 0, 1.9, 0.9, 0.6, 'prop');
}

/** Дрібниці київської вулиці: знаки, світлофори, лавки, урни, рекламні тумби, зупинка. */
export function streetFurniture(c: ZoneContext) {
  const { b } = c, ST = 0x4d5560;
  const post = (x: number, z: number, yaw: number, h: number, fn: () => void) => b.at(x, Y, z, yaw, () => { b.put('pipe', 0, 0, 0, 0.09, h, 0.09, ST, { m: 'steel' }); fn(); }, [b.r(-5, 5), b.r(-5, 5)]);
  for (const [s, z] of [[1, 97], [-1, 97], [1, 151], [-1, 210.4], [1, 214], [-1, 266], [1, 318]] as const) post(s * 8.6, z, 180, 3.4, () => {
    // Світлофор
    b.put('rbox', 0, 2.5, 0.12, 0.34, 0.98, 0.24, 0x23252a, { m: 'enamel' });
    for (const [i, col] of [0x3a6a4a, 0x8a7430, 0x8a2f28].entries()) { b.put('cyl', 0, 2.56 + i * 0.3, 0.25, 0.22, 0.03, 0.22, col, { m: 'glass', r: [90, 0, 0] }); b.box(0, 2.8 + i * 0.3, 0.3, 0.24, 0.02, 0.14, 0x23252a); }
  });
  for (const [s, z, text, bg] of [[1, 106, 'СОФІЙСЬКА ПЛОЩА ↑', '#1f4a8c'], [-1, 156, 'ЗОЛОТІ ВОРОТА', '#5a3a1c'], [1, 233, 'ВУЛ. ПРОРІЗНА →', '#1f4a8c'], [-1, 292, 'ХРЕЩАТИК 800 м', '#1f4a8c']] as const)
    post(s * 8.7, z, 180, 3.1, () => b.sign(text, 0, 2.75, 0.07, 2, 0.42, 0, { bg, fg: '#ffffff', border: '#ffffff', size: 50, rust: true, glow: 0.42 }));
  for (const [x, z, yaw] of [[12, 104, -90], [-12, 119, 90], [-12.4, 199, 90], [12.2, 235, -90], [-12, 272, 90], [12, 292, -90], [-12, 304, 90]] as const) {
    b.at(x, Y, z, yaw, () => bench(c));
    b.at(x, Y, z + 1.7, 0, () => { b.put('taper', 0, 0, 0, 0.44, 0.8, 0.44, 0x3d5a48, { m: 'enamel', r: [180, 0, 0] }); b.put('torus', 0, 0.74, 0, 0.46, 0.3, 0.46, IRON); });
  }
  // Афішні тумби
  for (const [x, z] of [[-12.6, 160], [12.6, 212]]) b.at(x, Y, z, b.r(0, 360), () => {
    b.put('cyl', 0, 0, 0, 1.4, 0.3, 1.4, 0x33383e); b.put('cyl', 0, 0.3, 0, 1.2, 2.5, 1.2, 0xb9a98c, { m: 'plaster' }); b.put('cyl', 0, 2.8, 0, 1.5, 0.14, 1.5, 0x3d5a48, { m: 'enamel' }); b.put('ball', 0, 2.5, 0, 1.2, 0.9, 1.2, 0x3d5a48, { m: 'roof' }); b.put('cone', 0, 3.3, 0, 0.2, 0.6, 0.2, 0xb5852e);
    for (const [i, t] of ['ОПЕРА\nТАРАС БУЛЬБА', 'ЦИРК', 'КОНЦЕРТ\nСОФІЯ КИЇВСЬКА'].entries()) b.at(0, 0, 0, i * 120, () => { b.sign(t, 0, 1.55, 0.62, 0.8, 1.2, 0, { w: 256, h: 384, bg: ['#7a2a22', '#24507a', '#c9a04a'][i], fg: '#f0e6cf', size: 60, rust: true, glow: 0.38 }); });
    b.solid(0, 0, 0, 1.1, 3, 1.1, 'prop');
  });
  // Зупинка тролейбуса
  b.at(11.6, Y, 154.4, -90, () => {
    for (const x of [-1.7, 1.7]) for (const q of [-0.6, 0.6]) b.put('pipe', x, 0, q, 0.08, 2.4, 0.08, ST);
    b.box(0, 2.4, 0, 4, 0.1, 1.7, 0x3f6a8c, { r: [6, 0, 0] });
    b.box(0, 0.4, -0.6, 3.3, 1.8, 0.04, 0x2e3a42, { m: 'glass' });
    b.box(0, 0.45, -0.3, 2.8, 0.07, 0.4, 0x8a6038);
    b.sign('ЗОЛОТІ ВОРОТА · 8', 0, 2.36, 0.88, 2.8, 0.28, 0, { bg: '#1f4a8c', fg: '#ffffff', size: 40, rust: true, glow: 0.45 });
    b.solid(0, 0, -0.6, 3.6, 2.4, 0.2, 'prop');
  });
}

/** Дзвіниця Софії Київської за завалом: бірюзові яруси з білим ліпленням і золота баня. */
export function bellTower(c: ZoneContext, x: number, z: number) {
  const { b } = c, TEAL = 0x5f9a94, w = { m: 'plaster', noAo: true, jit: 0.02 } as const;
  b.at(x, Y, z, 8, () => {
    let y = 0;
    for (const [i, [s, h]] of ([[15, 11], [13, 12], [11, 11], [8.6, 9]] as const).entries()) {
      b.box(0, y, 0, s, h, s, TEAL, w);
      b.box(0, y + h - 0.5, 0, s + 1.4, 0.7, s + 1.4, WHITE, w);
      b.box(0, y + h + 0.2, 0, s + 0.8, 0.4, s + 0.8, LEAD, { m: 'roof' });
      for (let q = 0; q < 4; q++) b.at(0, y, 0, q * 90, () => {
        const f = s / 2;
        for (const e of [-1, 1]) for (const k of [0.46, 0.3]) { b.put('cyl', e * s * k, 0.6, f, 0.8, h - 1.6, 0.8, WHITE, w); b.box(e * s * k, h - 1.2, f, 1.1, 0.6, 1.1, WHITE, w); b.box(e * s * k, 0, f, 1.1, 0.7, 1.1, WHITE, w); }
        b.box(0, 1.6, f + 0.05, s * 0.28, h * 0.45, 0.2, 0x14161b);
        b.put('lunette', 0, 1.6 + h * 0.45, f + 0.05, s * 0.28, s * 0.28, 0.2, 0x14161b);
        b.put('arch', 0, 1.6 + h * 0.45, f + 0.15, s * 0.42, s * 0.42, 0.4, WHITE, w);
        for (let k = 0; k < 5; k++) b.put('torus', (k - 2) * s * 0.11, h - 2.2, f + 0.05, 0.8, 0.8, 0.8, i % 2 ? WHITE : GILT, { ...w, r: [90, 0, 0] });
      });
      y += h + 0.5;
    }
    b.put('cyl', 0, y, 0, 6.6, 2, 6.6, WHITE, w);
    b.put('ball', 0, y + 0.4, 0, 8.6, 6.4, 8.6, GILT); b.put('taper', 0, y + 5.6, 0, 3.4, 2.6, 3.4, GILT); b.put('ball', 0, y + 7.4, 0, 3, 2.6, 3, GILT); b.put('cone', 0, y + 9.6, 0, 1, 3, 1, GILT);
    b.box(0, y + 12.2, 0, 0.3, 3, 0.3, GILT, { r: [0, 0, 5] }); b.box(0, y + 13.8, 0, 1.6, 0.3, 0.3, GILT, { r: [0, 0, 5] });
  });
}
