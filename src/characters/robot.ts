import * as THREE from 'three';
import type { Joint, PartOpts, RigBuilder } from './Rig';
import { Clay, mix, type V3 } from './sculpt';
import { cyl, edgeGeo, plateGeo, rbox, ring, sphere, torus, type Profile } from './shapes';

/** Кольори й міміка робота: під обладунками в усіх мешканців і героя така сама машина. */
export interface RobotLook {
  /** Фарбований корпус і смуга на ньому. */ shell: number; accent: number;
  /** Гумовий комбінезон між пластинами. */ suit: number;
  /** Колір LED-очей і вусів. */ led: number;
  /** 0 - круглі добрі очі, 1 - насуплені. */ frown?: number;
  /** Вуса на екрані: пишні або із закрученими вгору кінчиками. */ moustache?: 'bushy' | 'curled';
  /** Голова з пелюстками над екраном і двома закрученими хвостиками: кольори від основи до кінчика. */ tails?: [number, number]; /** Розмір хвостиків. */ tailSize?: number;
}
type Vert = Parameters<RigBuilder['skin']>[0][0];
const STEEL = 0x8b949c, DARK = 0x2a2e33, BLACK = 0x050607;

// --- Голова ---

/** Екран - чорний опуклий еліпсоїд у вирізі корпуса. */
const SC: V3 = [0, 0.215, 0], SR: V3 = [0.262, 0.225, 0.262];
/** У голови з пелюстками екран - майже все обличчя. */
const FC: V3 = [0, 0.232, 0], FR: V3 = [0.288, 0.25, 0.285];
const onScreen = (x: number, y: number, c: V3, r: V3, lift = 0.004): V3 => [x, y, c[2] + r[2] * Math.sqrt(Math.max(0, 1 - ((x - c[0]) / r[0]) ** 2 - ((y - c[1]) / r[1]) ** 2)) + lift];

const casing = (() => {
  let made: { m: ReturnType<Clay['mesh']>; open: number[] } | null = null;
  return () => {
    if (made) return made;
    const c = new Clay().on('head');
    c.egg([0, 0.315, -0.03], [0.292, 0.262, 0.305], 0.05).egg([0, 0.12, 0.012], [0.232, 0.15, 0.232], 0.07)
      // Ребро від чола до потилиці, як на касці
      .limb([0, 0.5, 0.17], [0, 0.578, -0.03], 0.036, 0.04, 0.02).limb([0, 0.578, -0.03], [0, 0.47, -0.25], 0.04, 0.032, 0.02)
      .egg([0, 0.225, 0.3], [0.226, 0.165, 0.27], 0.016, 0, true)
      // Шви між пластинами
      .limb([0.3, 0.33, -0.09], [0.14, 0.59, -0.09], 0.006, 0.006, 0.01, true).limb([0.31, 0.12, -0.1], [0.3, 0.34, -0.09], 0.006, 0.006, 0.01, true)
      .limb([0.0, 0.16, -0.34], [0.3, 0.16, -0.12], 0.012, 0.012, 0.01, true);
    const m = c.mesh([-0.36, -0.06, -0.38], [0.36, 0.66, 0.34], 0.013);
    return (made = { m, open: m.pos.map((p, i) => c.open(p, m.normal[i], 0.03)) });
  };
})();

/** Гофрована шия. */
function neck(b: RigBuilder) {
  for (let i = 0; i < 4; i++) b.part('head', torus, DARK, { pos: [0, 0.0 - i * 0.032, -0.02], rot: [90, 0, 0], scale: [0.098, 0.098, 0.11], m: 'rubber' });
  b.part('head', cyl, 0x17191c, { pos: [0, -0.05, -0.02], scale: [0.095, 0.16, 0.095], m: 'rubber' });
}

export function robotHead(b: RigBuilder, l: RobotLook) {
  neck(b);
  if (l.tails) petalHead(b, l, l.tails); else casedHead(b, l);
  led(b, l);
}

/** Шолом, край якого спадає на екран п'ятьма гострими пелюстками, як чубчик. */
function petalHead(b: RigBuilder, l: RobotLook, tails: [number, number]) {
  const o = b.jointAt('head'), D = Math.PI / 180, C: V3 = [0, 0.3, -0.018], R: V3 = [0.316, 0.292, 0.318];
  const smooth = (x: number) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
  /** 0 на вістрі пелюстки, 1 у западині між двома. */
  const notch = (az: number) => Math.abs(((Math.abs(az) + 18) % 36) - 18) / 18;
  const front = (az: number) => 1 - smooth((Math.abs(az) - 86) / 12);
  const edge = (az: number) => { const f = front(az), tip = 11 - 13 * (Math.abs(az) / 72) ** 2; return f * (tip + 18 * notch(az) ** 1.05) - (1 - f) * 46; };
  const at = (az: number, t: number, inset = 0): V3 => {
    const el = 90 + (edge(az) - 90) * t, k = 1 - inset + 0.045 * (1 - notch(az) ** 2) * front(az) * smooth((t - 0.35) / 0.65);
    return [C[0] + Math.sin(az * D) * Math.cos(el * D) * R[0] * k, C[1] + Math.sin(el * D) * R[1] * k, C[2] + Math.cos(az * D) * Math.cos(el * D) * R[2] * k];
  };
  const paint = new THREE.Color(l.shell), dark = paint.clone().multiplyScalar(0.45);
  const vert = (az: number, t: number, inset = 0): Vert => {
    const p = at(az, t, inset), tt = Math.max(t, 0.04), e = 0.01;
    const a = new THREE.Vector3(...at(az + 1, tt)).sub(new THREE.Vector3(...at(az - 1, tt))), d = new THREE.Vector3(...at(az, Math.min(1, tt + e))).sub(new THREE.Vector3(...at(az, tt - e)));
    const n = t < 0.02 ? new THREE.Vector3(0, 1, 0) : d.cross(a).normalize();
    if (inset > 0) n.multiplyScalar(0.3).add(new THREE.Vector3(0, -0.9, 0)).normalize();
    // Борозни між пелюстками й шов поперек маківки темніші
    const groove = notch(az) ** 10 * front(az) * smooth((t - 0.45) / 0.5), seam = Math.exp(-(((p[2] + 0.1) / 0.007) ** 2)) * 0.8;
    return { q: [p[0] + o.x, p[1] + o.y, p[2] + o.z], nn: [n.x, n.y, n.z], color: inset > 0 ? dark : mix(paint, dark, Math.max(groove, seam)), w: [['head', 1]] };
  };
  const V: Vert[] = [], N = 16, quad = (A: Vert, B: Vert, E: Vert, F: Vert) => V.push(A, B, E, A, E, F);
  for (let az = -180; az < 180; az += 2) {
    for (let i = 0; i < N; i++) quad(vert(az, i / N), vert(az, (i + 1) / N), vert(az + 2, (i + 1) / N), vert(az + 2, i / N));
    quad(vert(az, 1), vert(az, 1, 0.11), vert(az + 2, 1, 0.11), vert(az + 2, 1));
  }
  b.skin(V, 'paint');
  // Темне глянцеве обличчя, шов рота й комірець
  b.part('head', sphere, 0x07131d, { pos: FC, scale: FR, m: 'eye' });
  b.part('head', torus, 0x02060a, { pos: [0, 0.085, 0], rot: [84, 0, 0], scale: [0.236, 0.232, 0.05], m: 'rubber' });
  b.part('head', torus, l.accent, { pos: [0, 0.035, -0.005], rot: [88, 0, 0], scale: [0.19, 0.185, 0.2], m: 'gold' });
  for (const s of [-1, 1]) {
    b.part('head', cyl, l.shell, { pos: [s * 0.3, 0.235, -0.03], rot: [0, 0, 90], scale: [0.086, 0.06, 0.086], m: 'paint' });
    b.part('head', cyl, STEEL, { pos: [s * 0.314, 0.235, -0.03], rot: [0, 0, 90], scale: [0.06, 0.056, 0.06], m: 'steel' });
    b.part('head', sphere, tails[1], { pos: [s * 0.336, 0.235, -0.03], scale: [0.014, 0.04, 0.04], m: 'eye' });
    b.part('head', sphere, DARK, { pos: [s * ROOT[0], ROOT[1], ROOT[2]], scale: 0.052, m: 'steel' });
  }
  curls(b, tails, l.tailSize ?? 1);
}

/** Закручений хвостик: x убік, y вгору, радіус. Товста петля звужується й відгинає кінчик назовні. */
const CURL: V3[] = [[-0.01, -0.02, 0.024], [0.02, 0.05, 0.034], [0.055, 0.125, 0.076], [0.115, 0.2, 0.108], [0.205, 0.225, 0.124], [0.29, 0.165, 0.126], [0.32, 0.06, 0.106], [0.305, -0.035, 0.078], [0.305, -0.12, 0.052], [0.345, -0.18, 0.032], [0.405, -0.19, 0.017], [0.45, -0.155, 0.005]];
/** Звідки росте хвостик (потилиця за вухом) і наскільки його площину повернуто назад. */
const ROOT: V3 = [0.246, 0.4, -0.19], BACK = (38 * Math.PI) / 180;
const tail = (x: number, y: number, z: number): V3 => {
  const dx = x - ROOT[0], dz = z - ROOT[2];
  return [0.21 + dx * Math.cos(BACK) - dz * Math.sin(BACK), 0.51 + y - ROOT[1], -0.055 + dx * Math.sin(BACK) + dz * Math.cos(BACK)];
};
function curls(b: RigBuilder, [from, to]: [number, number], size: number) {
  const o = b.jointAt('head'), P = CURL.map((c): V3 => [0.21 + c[0] * size, 0.51 + c[1] * size, -0.055 - Math.sin(Math.max(0, c[0]) * 5) * 0.03]), r = CURL.map((c) => c[2] * size);
  const c = new Clay().on('tail', tail);
  c.egg([0.21 + 0.235 * size, 0.51 + 0.1 * size, -0.084], [0.13 * size, 0.13 * size, 0.1 * size], 0.03);
  for (let i = 0; i + 1 < P.length; i++) c.limb(P[i], P[i + 1], r[i], r[i + 1], 0.03);
  // Завиток: тонка борозна спіраллю на лицьовому й тильному боці
  const S0: V3 = [0.235, 0.105, 0], turn = (k: number): [number, number] => { const a = (205 - k * 15) * (Math.PI / 180), q = 0.115 - k * 0.0042; return [S0[0] + Math.cos(a) * q, S0[1] + Math.sin(a) * q]; };
  for (const z of [-1, 1]) for (let k = 0; k < 20; k++) {
    const q = (n: number): V3 => { const [x, y] = turn(n); return [0.21 + x * size, 0.51 + y * size, -0.084 + z * 0.12 * size]; };
    c.limb(q(k), q(k + 1), 0.016 * size, 0.016 * size, 0.012, true);
  }
  const m = c.mesh([-0.75, 0.1, -0.66], [0.75, 0.82, 0.02], 0.0115), A = new THREE.Color(from), Z = new THREE.Color(to), lit = mix(A, new THREE.Color(0xffffff), 0.25);
  const V = m.pos.map((p, i): Vert => {
    const [lx, ly] = tail(Math.abs(p[0]), p[1], p[2]);
    let near = 9, t = 0;
    for (let k = 0; k < P.length; k++) { const d = Math.hypot(lx - P[k][0], ly - P[k][1]) - r[k] * 0.5; if (d < near) { near = d; t = k / (P.length - 1); } }
    const base = mix(mix(A, lit, Math.max(0, m.normal[i][1])), Z, Math.max(0, 1 - t * 2.6) * 0.75 + Math.max(0, -m.normal[i][1]) * 0.55);
    return { q: [p[0] + o.x, p[1] + o.y, p[2] + o.z], nn: m.normal[i], color: mix(Z.clone().multiplyScalar(0.35), base, 0.1 + c.open(p, m.normal[i], 0.025)), w: [['braid', 1]] };
  });
  b.skin(m.tri.map((i) => V[i]), 'skin');
}

function casedHead(b: RigBuilder, l: RobotLook) {
  const o = b.jointAt('head'), paint = new THREE.Color(l.shell), stripe = new THREE.Color(l.accent), seam = new THREE.Color(DARK).multiplyScalar(0.6);
  const { m, open } = casing();
  const V = m.pos.map((p, i): Vert => {
    const band = Math.abs(p[0]) < 0.05 && p[1] > 0.4 ? stripe : paint;
    return { q: [p[0] + o.x, p[1] + o.y, p[2] + o.z], nn: m.normal[i], color: mix(seam, band, 0.05 + open[i] * 1.05), w: [['head', 1]] };
  });
  b.skin(m.tri.map((i) => V[i]), 'paint');
  b.part('head', sphere, BLACK, { pos: SC, scale: SR, m: 'eye' });
  // Щиток підборіддя з решіткою динаміка
  b.part('head', rbox, STEEL, { pos: [0, 0.04, 0.215], rot: [14, 0, 0], scale: [0.19, 0.085, 0.09], m: 'steel' });
  for (const x of [-0.05, -0.017, 0.017, 0.05]) b.part('head', rbox, BLACK, { pos: [x, 0.038, 0.258], rot: [14, 0, 0], scale: [0.015, 0.05, 0.02] });
  // Вуха-шарніри з вогником
  for (const s of [-1, 1]) {
    b.part('head', cyl, STEEL, { pos: [s * 0.282, 0.25, -0.015], rot: [0, 0, 90], scale: [0.078, 0.06, 0.078], m: 'steel' });
    b.part('head', cyl, l.accent, { pos: [s * 0.3, 0.25, -0.015], rot: [0, 0, 90], scale: [0.056, 0.05, 0.056], m: 'paint' });
    b.part('head', sphere, l.led, { pos: [s * 0.326, 0.25, -0.015], scale: [0.007, 0.02, 0.02], glow: true });
  }
}

/** Очі й вуса світяться на чорному екрані. Очі висять на суглобі lids (кліпання), вуса - на jaw (мова). */
function led(b: RigBuilder, l: RobotLook) {
  const o = b.jointAt('head'), hot = mix(new THREE.Color(l.led), new THREE.Color(0xffffff), 0.16).multiplyScalar(0.56), col = new THREE.Color(l.led).multiplyScalar(0.4), dim = new THREE.Color(l.led).multiplyScalar(0.12);
  const out: Vert[] = [];
  const at = (x: number, y: number, color: THREE.Color, j: Joint): Vert => { const p = l.tails ? onScreen(x, y, FC, FR) : onScreen(x, y, SC, SR); return { q: [p[0] + o.x, p[1] + o.y, p[2] + o.z], nn: [0, 0, 1], color, w: [[j, 1]] }; };
  const quad = (s: number, A: Vert, B: Vert, C: Vert, D: Vert) => { if (s > 0) out.push(A, B, C, A, C, D); else out.push(A, C, B, A, D, C); };
  const k = l.frown ?? 0.6, r = l.tails ? 0.078 : 0.064, gap = l.tails ? 0.112 : 0.1, h = r * (1.1 - 0.62 * k), tilt = Math.tan((24 * k * Math.PI) / 180), N = 44;
  for (const s of [-1, 1]) {
    // Око: коло, зрізане згори похилою «бровою»
    const rad = (f: number) => { const up = Math.sin(f) - Math.cos(f) * tilt; return up > 1e-3 ? Math.min(r, h / up) : r; };
    const rings: [number, THREE.Color][] = [[0, hot], [0.55, hot], [0.8, col], [0.93, col], [1, dim]];
    for (let n = 0; n < N; n++) for (let i = 0; i < rings.length - 1; i++) {
      const p = (m: number, q: (typeof rings)[0]) => { const f = (m / N) * Math.PI * 2, d = rad(f) * q[0]; return at(s * (gap + Math.cos(f) * d), 0.262 + Math.sin(f) * d * 1.08, q[1], 'lids'); };
      quad(s, p(n, rings[i]), p(n, rings[i + 1]), p(n + 1, rings[i + 1]), p(n + 1, rings[i]));
    }
    if (!l.moustache) continue;
    // Вуса: суцільна смуга світла, яскрава посередині, загострена до кінчика
    const curled = l.moustache === 'curled', SEG = 30;
    const mid = (t: number): [number, number, number] => curled
      ? [0.005 + 0.19 * Math.sin(t * 1.65), 0.152 - 0.03 * Math.sin(t * Math.PI * 0.85) + 0.062 * t ** 3, 0.034 * Math.sin(Math.PI * (0.28 + 0.72 * t)) ** 0.9]
      : [0.006 + 0.176 * t, 0.142 + 0.03 * Math.sin(t * Math.PI * 0.8) - 0.03 * t ** 3 + 0.012 * t ** 8, 0.034 * Math.sin(Math.PI * (0.2 + 0.8 * t)) ** 0.75];
    const edge = (t: number, side: number, c: THREE.Color) => {
      const [x, y, w] = mid(t), [x1, y1] = mid(Math.min(1, t + 0.01)), [x0, y0] = mid(Math.max(0, t - 0.01)), d = Math.hypot(x1 - x0, y1 - y0);
      return at(s * (x - (side * w * (y1 - y0)) / d), y + (side * w * (x1 - x0)) / d, c, 'jaw');
    };
    const rows: [number, THREE.Color][] = [[-1, dim], [-0.8, col], [0, hot], [0.8, col], [1, dim]];
    for (let g = 0; g < SEG; g++) for (let i = 0; i < 4; i++) {
      const t0 = g / SEG, t1 = (g + 1) / SEG, [a, ca] = rows[i], [c, cc] = rows[i + 1];
      quad(s, edge(t0, a, ca), edge(t1, a, ca), edge(t1, c, cc), edge(t0, c, cc));
    }
  }
  b.skin(out, 'plain', true);
}

// --- Тіло ---

/** Руки ліпляться відведеними вбік, щоб не злиплися з тулубом, а потім повертаються вниз. */
const SPREAD = (55 * Math.PI) / 180, SH: V3 = [0.31, 0.81, 0], C = Math.cos(SPREAD), S = Math.sin(SPREAD);
const arm = (x: number, y: number, z: number): V3 => { const dx = x - SH[0], dy = y - SH[1]; return [dx * C + dy * S, dy * C - dx * S, z]; };
const LAYER: Record<string, string> = { torso: '!chest', sh: '!chest', el: '!hands', wr: '!hands', hips: '!legs', hip: '!legs', kn: '!feet' };

/** Гнучкий гумовий комбінезон у координатах STOCKY: видно лише в проміжках між пластинами. */
function suitClay() {
  const b = new Clay();
  b.on('torso').egg([0, 0.74, 0], [0.18, 0.13, 0.12], 0.05).egg([0, 0.59, 0.005], [0.145, 0.13, 0.115], 0.06)
    .limb([0, 0.8, 0], [0.24, 0.81, 0], 0.07, 0.06, 0.04).limb([0, 0.84, -0.015], [0, 0.93, -0.01], 0.09, 0.085, 0.04);
  b.on('hips').egg([0, 0.475, 0], [0.165, 0.09, 0.12], 0.05);
  b.on('hip').limb([0.15, 0.44, 0], [0.16, 0.27, 0.002], 0.088, 0.066, 0.03);
  b.on('kn').limb([0.16, 0.25, 0.004], [0.16, 0.06, 0], 0.064, 0.05, 0.03);
  b.on('sh', arm).limb([0, 0, 0], [0, -0.2, 0], 0.07, 0.052, 0.03);
  b.on('el', arm).limb([0, -0.21, 0], [0, -0.41, 0], 0.054, 0.045, 0.03);
  return b;
}

function suit(b: RigBuilder, color: number) {
  const clay = suitClay(), m = clay.mesh([-0.8, 0.0, -0.17], [0.8, 0.95, 0.17], 0.0135), base = new THREE.Color(color), deep = base.clone().multiplyScalar(0.4);
  const V = m.pos.map((p, i) => {
    const w = clay.weights(...p, 0.02), n = m.normal[i], s = Math.sign(p[0]) || 1;
    // Повернути руку з відведеного положення в опущене; на плечі - частково, за вагою
    const down = w.reduce((t, [bone, k]) => t + (bone === 'sh' || bone === 'el' ? k : 0), 0), a = arm(Math.abs(p[0]), p[1], p[2]), nx = n[0] * s;
    const q: V3 = [s * (Math.abs(p[0]) * (1 - down) + (a[0] + SH[0]) * down), p[1] * (1 - down) + (a[1] + SH[1]) * down, p[2]];
    const nn: V3 = [s * (nx * (1 - down) + (nx * C + n[1] * S) * down), n[1] * (1 - down) + (n[1] * C - nx * S) * down, n[2]];
    // Гофра: темні канавки впоперек кінцівок і живота
    const along = down > 0.5 ? a[1] : p[1], rib = 0.5 + 0.5 * Math.sin(along * 230);
    const joint = (bone: string) => (bone === 'torso' || bone === 'hips' ? bone : bone + (p[0] < 0 ? 'R' : 'L')) as Joint;
    return { bone: w[0][0], y: p[1], v: { q, nn, color: mix(deep, base, (0.35 + 0.65 * rib) * (0.3 + clay.open(p, n) * 0.8)), w: w.map(([bone, k]): [Joint, number] => [joint(bone), k]) } as Vert };
  });
  const layers = new Map<string, Vert[]>();
  for (let i = 0; i < m.tri.length; i += 3) {
    const t = m.tri.slice(i, i + 3).map((k) => V[k]), l = LAYER[t[0].bone];
    // Коліно належить обом шарам, щоб над халявою чобота не було щілини
    for (const name of l === '!feet' && t[0].y > 0.13 ? [l, '!legs'] : [l]) {
      if (!layers.has(name)) layers.set(name, []);
      layers.get(name)!.push(...t.map((k) => k.v));
    }
  }
  for (const [name, verts] of layers) { b.layer = name; b.skin(verts, 'rubber'); }
}

/** Корпус робота без обладунків: чотири знімні шари, під якими лежать ті самі суглоби. */
export function robotBody(b: RigBuilder, l: RobotLook) {
  suit(b, l.suit);
  const pt = { m: 'paint' } as const, st = { m: 'steel' } as const, ru = { m: 'rubber' } as const;
  /** Фарбована оболонка зі сталевим обідком по обох краях. */
  const hull = (j: Joint | [Joint, Joint], prof: Profile, color: number, o: PartOpts, push = 0) => {
    const put = (g: THREE.BufferGeometry, c: number, q: PartOpts) => { if (typeof j === 'string') b.part(j, g, c, { ...o, ...q }); else b.pair(j[0], j[1], g, c, { ...o, ...q }); };
    put(plateGeo(prof, 180, 0.08, push), color, pt);
    for (const [r, y] of [prof[0], prof[prof.length - 1]]) put(edgeGeo(r, y, 180, 0.045, push), STEEL, st);
  };

  b.layer = '!chest';
  hull('torso', [[0.8, -0.5], [0.97, -0.3], [1.03, 0.05], [0.97, 0.3], [0.78, 0.45], [0.5, 0.52]], l.shell, { pos: [0, 0.245, 0], scale: [0.225, 0.29, 0.165] }, 0.1);
  for (const y of [0.0, 0.034, 0.068]) b.part('torso', torus, DARK, { pos: [0, y, 0.004], rot: [90, 0, 0], scale: [0.146, 0.118, 0.09], ...ru });
  // Реактор на грудях
  b.part('torso', cyl, STEEL, { pos: [0, 0.265, 0.18], rot: [88, 0, 0], scale: [0.066, 0.04, 0.066], ...st });
  b.part('torso', cyl, BLACK, { pos: [0, 0.265, 0.187], rot: [88, 0, 0], scale: [0.054, 0.034, 0.054], m: 'eye' });
  b.part('torso', ring, l.led, { pos: [0, 0.265, 0.205], rot: [-2, 0, 0], scale: 0.042, glow: true });
  b.part('torso', sphere, l.led, { pos: [0, 0.265, 0.203], scale: [0.024, 0.024, 0.008], glow: true });
  // Смуги на грудях і ранець живлення
  b.pair('torso', 'torso', rbox, l.accent, { pos: [-0.125, 0.285, 0.142], rot: [0, -38, 0], scale: [0.07, 0.022, 0.02], ...pt });
  b.pair('torso', 'torso', rbox, l.accent, { pos: [-0.125, 0.25, 0.145], rot: [0, -38, 0], scale: [0.07, 0.022, 0.02], ...pt });
  b.part('torso', rbox, STEEL, { pos: [0, 0.26, -0.165], scale: [0.2, 0.19, 0.07], ...st });
  for (const y of [0.21, 0.245, 0.28, 0.315]) b.part('torso', rbox, BLACK, { pos: [0, y, -0.2], scale: [0.13, 0.014, 0.016] });
  // Плечова куля, накривка й гофра
  b.pair('shR', 'shL', sphere, STEEL, { scale: 0.082, ...st });
  hull(['shR', 'shL'], [[1.02, -0.3], [1.04, 0.05], [0.86, 0.55], [0.5, 0.86], [0.02, 0.98]], l.shell, { pos: [-0.012, 0.004, 0], rot: [0, 0, 24], scale: [0.112, 0.105, 0.112] });
  for (const y of [-0.09, -0.12, -0.15]) b.pair('shR', 'shL', torus, DARK, { pos: [0, y, 0], rot: [90, 0, 0], scale: [0.054, 0.054, 0.075], ...ru });

  b.layer = '!hands';
  b.pair('elR', 'elL', cyl, STEEL, { pos: [0, 0, 0], rot: [0, 0, 90], scale: [0.054, 0.125, 0.054], ...st });
  b.pair('elR', 'elL', cyl, l.accent, { pos: [0, 0, 0], rot: [0, 0, 90], scale: [0.034, 0.136, 0.034], ...pt });
  hull(['elR', 'elL'], [[0.86, -0.5], [1.0, -0.36], [1.0, -0.05], [0.8, 0.34], [0.62, 0.5]], l.shell, { pos: [0, -0.122, 0], scale: [0.094, 0.18, 0.094] });
  b.pair('elR', 'elL', plateGeo([[1.03, -0.06], [1.03, 0.06]], 180, 0.03), l.accent, { pos: [0, -0.15, 0], scale: [0.095, 0.2, 0.095], ...pt });
  for (const y of [-0.075, -0.1]) b.pair('elR', 'elL', sphere, l.led, { pos: [-0.082 - (-0.05 - y) * 0.2, y, 0], scale: [0.009, 0.008, 0.02], glow: true });
  // Механічна кисть
  b.pair('wrR', 'wrL', rbox, DARK, { pos: [0.002, -0.036, 0], scale: [0.095, 0.1, 0.155], ...ru });
  b.pair('wrR', 'wrL', rbox, l.shell, { pos: [-0.046, -0.034, 0], rot: [0, 0, 6], scale: [0.036, 0.095, 0.155], ...pt });
  for (let i = 0; i < 4; i++) {
    const z = -0.06 + i * 0.04;
    b.pair('wrR', 'wrL', sphere, DARK, { pos: [-0.034, -0.086, z], scale: 0.021, ...st });
    b.pair('wrR', 'wrL', rbox, STEEL, { pos: [-0.01, -0.108, z], rot: [0, 0, 35], scale: [0.056, 0.036, 0.033], ...st });
    b.pair('wrR', 'wrL', rbox, STEEL, { pos: [0.036, -0.11, z], rot: [0, 0, -20], scale: [0.05, 0.034, 0.033], ...st });
    b.pair('wrR', 'wrL', rbox, STEEL, { pos: [0.058, -0.08, z], scale: [0.03, 0.05, 0.031], ...st });
  }
  b.pair('wrR', 'wrL', rbox, STEEL, { pos: [0.045, -0.042, 0.083], rot: [0, 24, 0], scale: [0.05, 0.042, 0.052], ...st });
  b.pair('wrR', 'wrL', rbox, STEEL, { pos: [0.074, -0.066, 0.088], rot: [0, 24, 30], scale: [0.04, 0.052, 0.042], ...st });

  b.layer = '!legs';
  hull('hips', [[0.42, -0.6], [0.8, -0.42], [1.0, -0.05], [1.0, 0.4]], l.shell, { pos: [0, 0.005, 0], scale: [0.186, 0.16, 0.146] });
  b.part('hips', plateGeo([[1.04, -0.5], [1.07, 0], [1.04, 0.5]], 180, 0.1), DARK, { pos: [0, 0.062, 0], scale: [0.182, 0.042, 0.143], ...ru });
  b.part('hips', rbox, l.accent, { pos: [0, 0.058, 0.152], scale: [0.075, 0.05, 0.026], ...pt });
  b.pair('hipR', 'hipL', cyl, STEEL, { pos: [-0.075, -0.02, 0], rot: [0, 0, 90], scale: [0.05, 0.05, 0.05], ...st });
  hull(['hipR', 'hipL'], [[0.8, -0.5], [0.98, -0.32], [1.04, 0.1], [0.9, 0.5]], l.shell, { pos: [-0.004, -0.108, 0], scale: [0.1, 0.13, 0.104] });
  for (const layer of ['!legs', '!feet']) {
    b.layer = layer;
    b.pair('knR', 'knL', cyl, STEEL, { pos: [0, 0.004, 0.004], rot: [0, 0, 90], scale: [0.062, 0.14, 0.062], ...st });
    b.pair('knR', 'knL', sphere, l.accent, { pos: [0, 0.006, 0.048], scale: [0.056, 0.058, 0.034], ...pt });
  }
  hull(['knR', 'knL'], [[1.08, -0.5], [1.1, -0.36], [0.94, 0.1], [0.72, 0.5]], l.shell, { pos: [0, -0.112, 0.002], scale: [0.102, 0.16, 0.108] });
  b.pair('anR', 'anL', rbox, DARK, { pos: [0, -0.056, 0.036], scale: [0.18, 0.03, 0.3], ...ru });
  b.pair('anR', 'anL', sphere, l.shell, { pos: [0, -0.034, 0.03], scale: [0.09, 0.072, 0.142], ...pt });
  b.pair('anR', 'anL', rbox, STEEL, { pos: [0, -0.034, 0.135], scale: [0.16, 0.05, 0.09], ...st });
  b.layer = '';
}
