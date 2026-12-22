import * as THREE from 'three';
import type { Joint, RigBuilder } from './Rig';
import { Clay, mix, spot, type V3 } from './sculpt';

/** Руки ліпляться відведеними вбік, щоб не злиплися з тулубом, а потім повертаються вниз. */
const SPREAD = (55 * Math.PI) / 180, SH: V3 = [0.31, 0.81, 0];
const C = Math.cos(SPREAD), S = Math.sin(SPREAD);
const arm = (x: number, y: number, z: number): V3 => { const dx = x - SH[0], dy = y - SH[1]; return [dx * C + dy * S, dy * C - dx * S, z]; };

/** Оголене тіло у координатах STOCKY (humans.ts): м'язи - окремі форми, що зливаються. */
function bodyClay() {
  const b = new Clay();
  b.on('torso')
    .egg([0, 0.725, -0.005], [0.2, 0.15, 0.13], 0.04)
    .limb([0, 0.79, -0.015], [0.215, 0.812, -0.012], 0.078, 0.07, 0.05)
    .egg([0, 0.6, 0], [0.168, 0.15, 0.118], 0.06)
    .egg([0.15, 0.7, -0.035], [0.066, 0.125, 0.082], 0.04, -12)
    .egg([0.1, 0.755, -0.095], [0.08, 0.07, 0.042], 0.03, 14)
    .egg([0.095, 0.768, 0.088], [0.106, 0.064, 0.05], 0.02, 10)
    .egg([0.128, 0.57, 0.02], [0.048, 0.07, 0.075], 0.035, 8)
    .limb([0.045, 0.9, -0.035], [0.21, 0.846, -0.025], 0.042, 0.036, 0.05)
    .limb([0, 0.84, -0.015], [0, 0.985, -0.004], 0.084, 0.078, 0.045)
    .limb([0.045, 0.95, 0.0], [0.03, 0.85, 0.066], 0.02, 0.014, 0.025)
    .limb([0.03, 0.838, 0.068], [0.2, 0.858, 0.02], 0.012, 0.014, 0.022);
  for (const [y, z] of [[0.66, 0.104], [0.607, 0.107], [0.553, 0.103]]) b.egg([0.041, y, z], [0.042, 0.029, 0.026], 0.012);
  b.limb([0, 0.82, 0.146], [0, 0.72, 0.158], 0.012, 0.016, 0.03, true)
    .limb([0, 0.69, 0.145], [0, 0.54, 0.142], 0.011, 0.009, 0.02, true)
    .limb([0, 0.85, -0.155], [0, 0.54, -0.132], 0.014, 0.018, 0.045, true)
    .egg([0, 0.578, 0.128], [0.011, 0.014, 0.014], 0.012, 0, true);
  b.on('hips').egg([0, 0.47, 0], [0.178, 0.1, 0.125], 0.05).egg([0.08, 0.435, -0.06], [0.085, 0.085, 0.08], 0.04);
  b.on('hip')
    .limb([0.15, 0.43, 0], [0.16, 0.28, 0.004], 0.1, 0.07, 0.03)
    .egg([0.172, 0.355, 0.036], [0.062, 0.095, 0.052], 0.03).egg([0.155, 0.35, -0.04], [0.06, 0.09, 0.05], 0.03);
  b.on('kn')
    .egg([0.16, 0.25, 0.034], [0.05, 0.046, 0.044], 0.025)
    .limb([0.16, 0.25, 0], [0.16, 0.06, -0.012], 0.066, 0.044, 0.03)
    .egg([0.15, 0.172, -0.034], [0.044, 0.07, 0.046], 0.025).egg([0.182, 0.18, -0.026], [0.038, 0.065, 0.044], 0.025)
    .limb([0.16, 0.22, 0.05], [0.16, 0.08, 0.028], 0.016, 0.014, 0.03);
  b.on('an')
    .egg([0.16, 0.032, -0.036], [0.05, 0.042, 0.05], 0.03)
    .limb([0.16, 0.05, 0], [0.167, 0.024, 0.11], 0.05, 0.036, 0.035)
    .egg([0.17, 0.022, 0.095], [0.062, 0.032, 0.05], 0.025);
  // П'ять пальців: великий ближче до середини
  [[0.127, 0.158, 0.024], [0.158, 0.156, 0.018], [0.181, 0.149, 0.0165], [0.202, 0.138, 0.0155], [0.221, 0.124, 0.0145]]
    .forEach(([x, z, r]) => b.limb([x, 0.022, z - 0.045], [x, 0.015, z], r, r, 0.009));

  b.on('sh', arm)
    .egg([-0.004, -0.012, 0], [0.09, 0.1, 0.095], 0.04).limb([0, -0.03, 0], [0, -0.2, 0], 0.066, 0.052, 0.03)
    .egg([0, -0.118, 0.028], [0.05, 0.066, 0.044], 0.022).egg([0.004, -0.105, -0.032], [0.05, 0.075, 0.042], 0.022);
  b.on('el', arm)
    .egg([0, -0.212, -0.018], [0.044, 0.044, 0.044], 0.025).limb([0, -0.21, 0], [0, -0.42, 0], 0.056, 0.044, 0.03)
    .egg([0.016, -0.268, 0.012], [0.052, 0.074, 0.052], 0.025).egg([-0.016, -0.275, -0.006], [0.046, 0.07, 0.05], 0.025);
  // Кулак: долоня, чотири зігнуті пальці, великий палець поверх
  b.on('wr', arm).egg([0.004, -0.468, 0.002], [0.054, 0.064, 0.082], 0.03);
  for (let i = 0; i < 4; i++) {
    const z = -0.06 + i * 0.041, r = 0.0225 - Math.abs(i - 1.8) * 0.0012;
    b.limb([0.032, -0.485, z], [0.028, -0.53, z], r, r, 0.011).limb([0.028, -0.533, z], [-0.034, -0.541, z], r, r * 0.95, 0.008).limb([-0.034, -0.541, z], [-0.05, -0.502, z], r * 0.95, r * 0.86, 0.008);
  }
  b.limb([0.0, -0.45, 0.07], [-0.042, -0.475, 0.092], 0.029, 0.025, 0.02).limb([-0.042, -0.475, 0.092], [-0.07, -0.515, 0.062], 0.024, 0.019, 0.01);
  return b;
}
/** Шорти: трохи ширші за таз і стегна, рівно зрізані знизу. */
function shortsClay() {
  const b = new Clay();
  b.on('hips').egg([0, 0.475, 0], [0.2, 0.1, 0.146], 0.04).egg([0.08, 0.435, -0.064], [0.098, 0.09, 0.09], 0.04);
  b.on('hip').limb([0.152, 0.45, 0], [0.168, 0.335, 0.004], 0.116, 0.128, 0.03);
  // Кілька заломів тканини
  b.limb([0.06, 0.455, 0.15], [0.16, 0.41, 0.15], 0.007, 0.004, 0.02, true).limb([0.09, 0.37, 0.14], [0.19, 0.395, 0.148], 0.005, 0.005, 0.02, true)
    .limb([0, 0.47, 0.158], [0, 0.37, 0.12], 0.007, 0.012, 0.03, true);
  return b;
}
const HEM = 0.312, WAIST = 0.545;

const LAYER: Record<string, string> = { torso: '!chest', sh: '!chest', el: '!hands', wr: '!hands', hips: '!legs', hip: '!legs', kn: '!feet', an: '!feet' };
const jointOf = (bone: string, x: number) => (bone === 'torso' || bone === 'hips' ? bone : bone + (x < 0 ? 'R' : 'L')) as Joint;

/** Кладе виліплену поверхню в риг, розрізаючи її на знімні шари. */
function put(b: RigBuilder, bones: Clay, clay: Clay, m: ReturnType<Clay['mesh']>, paint: (p: V3, n: V3) => THREE.Color, kind: 'skin' | 'cloth', layerOf: (bone: string) => string, keep: (p: V3) => boolean) {
  const V = m.pos.map((p, i) => {
    const w = bones.weights(...(bones === clay ? p : bones.under(p)), 0.02), n = m.normal[i], side = Math.sign(p[0]) || 1;
    // Повернути руку з відведеного положення в опущене; на плечі - частково, за вагою
    const down = w.reduce((s, [bone, k]) => s + (bone === 'sh' || bone === 'el' || bone === 'wr' ? k : 0), 0);
    const q: V3 = [...p], nn: V3 = [...n];
    if (down > 0) {
      const a = arm(Math.abs(p[0]), p[1], p[2]), nx = n[0] * side;
      q[0] = side * (Math.abs(p[0]) * (1 - down) + (a[0] + SH[0]) * down);
      q[1] = p[1] * (1 - down) + (a[1] + SH[1]) * down;
      nn[0] = side * (nx * (1 - down) + (nx * C + n[1] * S) * down);
      nn[1] = n[1] * (1 - down) + (n[1] * C - nx * S) * down;
    }
    return { q, nn, color: paint(p, n), w: w.map(([bone, k]): [Joint, number] => [jointOf(bone, p[0]), k]), bone: w[0][0], keep: keep(p) };
  });
  const layers = new Map<string, number[]>();
  for (let i = 0; i < m.tri.length; i += 3) {
    const t = m.tri.slice(i, i + 3);
    if (!t.some((v) => V[v].keep)) continue;
    const l = layerOf(V[t[0]].bone);
    // Коліно належить обом шарам, щоб над халявою чобота не було щілини
    for (const k of l === '!feet' && m.pos[t[0]][1] > 0.13 ? [l, '!legs'] : [l]) {
      if (!layers.has(k)) layers.set(k, []);
      layers.get(k)!.push(...t);
    }
  }
  for (const [layer, idx] of layers) { b.layer = layer; b.skin(idx.map((i) => V[i]), kind); }
  b.layer = '';
}

/** Переріз обідка: винос назовні, висота, нормаль назовні та вгору. */
const BAND: [number, number, number, number][] = [[-0.012, -0.02, 0.2, -1], [0.008, -0.019, 0.8, -0.6], [0.012, -0.008, 1, -0.15], [0.012, 0.008, 1, 0.15], [0.008, 0.019, 0.8, 0.6], [-0.014, 0.02, 0.2, 1]];
/** Обідок навколо осі: at(кут) дає радіус і висоту. */
function hoop(b: RigBuilder, bones: Clay, cx: number, cz: number, at: (a: number) => [number, number], cut: [number, number, number, number][], color: THREE.Color, kind: 'cloth' | 'steel') {
  const N = 56, row = Array.from({ length: N }, (_, i) => {
    const a = (i / N) * Math.PI * 2, [r, y] = at(a), sx = Math.sin(a), sz = Math.cos(a);
    const w = bones.weights(...bones.under([cx + sx * r, y, cz + sz * r]), 0.02).map(([bone, k]): [Joint, number] => [jointOf(bone, cx || sx), k]);
    return cut.map(([o, dy, n, m]) => { const l = Math.hypot(n, m); return { q: [cx + sx * (r + o), y + dy, cz + sz * (r + o)] as V3, nn: [(sx * n) / l, m / l, (sz * n) / l] as V3, color, w }; });
  });
  const out: (typeof row)[0] = [];
  for (let i = 0; i < N; i++) for (let j = 0; j < cut.length - 1; j++) {
    const A = row[i][j], B = row[(i + 1) % N][j], C2 = row[(i + 1) % N][j + 1], D = row[i][j + 1];
    out.push(A, B, C2, A, C2, D);
  }
  b.skin(out, kind);
}

export function sculptBody(b: RigBuilder, skin: number, cloth: number, band: number) {
  const body = bodyClay(), shorts = shortsClay();
  const base = new THREE.Color(skin), deep = mix(base, new THREE.Color(0x8a3a24), 0.5).multiplyScalar(0.72), warm = mix(base, new THREE.Color(0xc8503c), 0.26);
  const paint = (p: V3, n: V3) => {
    const c = mix(deep, base, 0.12 + body.open(p, n) * 0.95), x = Math.abs(p[0]);
    const a = arm(x, p[1], p[2]);
    const red = Math.max(spot(p, [0.16, 0.25, 0.07], 0.07), spot(p, [0.17, 0.02, 0.15], 0.06), x > 0.3 ? Math.max(spot(a, [0, -0.21, -0.06], 0.06), spot(a, [0.03, -0.53, 0], 0.09)) : 0);
    return mix(mix(c, warm, red * 0.8), deep, spot(p, [0.112, 0.75, 0.135], 0.016) * 0.8);
  };
  put(b, body, body, body.mesh([-0.85, -0.03, -0.19], [0.85, 1.0, 0.2], 0.0115), paint, 'skin', (bone) => LAYER[bone], (p) => p[1] > WAIST - 0.02 || shorts.at(...p) > -0.012 || p[1] < HEM + 0.012);

  const main = new THREE.Color(cloth), edge = new THREE.Color(band), dark = main.clone().multiplyScalar(0.5);
  const cut = shorts.mesh([-0.33, 0.2, -0.2], [0.33, 0.6, 0.2], 0.0115);
  // Низ і пояс зрізано рівно: вершини притиснуто до площин, кришку пояса прибрано
  cut.pos.forEach((p, i) => {
    if (p[1] < HEM) { p[1] = HEM; cut.normal[i] = [0, -1, 0]; }
    if (p[1] > WAIST) p[1] = WAIST;
    // До пояса тканина сходиться щільно по талії
    const t = (p[1] - 0.47) / (WAIST - 0.02 - 0.47);
    if (t > 0) {
      const a = Math.atan2(p[0], p[2]), r = Math.hypot(p[0], p[2]), to = body.reach(0, p[1], 0, a) + 0.01, k = Math.min(1, t) ** 2 * (3 - 2 * Math.min(1, t)), m = (r + (to - r) * k) / r;
      if (r > 0.05) { p[0] *= m; p[2] *= m; }
    }
  });
  // Ваги беруться з тіла, тож тканина рухається разом зі шкірою під нею
  put(b, body, shorts, cut, (p, n) => (n[1] === -1 ? dark : mix(dark, main, 0.15 + shorts.open(p, n) * 0.9)), 'cloth', () => '!legs', (p) => p[1] < WAIST - 1e-4);
  b.layer = '!legs';
  hoop(b, body, 0, 0, (a) => [body.reach(0, WAIST - 0.014, 0, a) + 0.009, WAIST - 0.014], BAND, edge, 'cloth');
  for (const s of [-1, 1]) hoop(b, body, s * 0.168, 0.004, (a) => [shorts.reach(s * 0.168, HEM + 0.012, 0.004, a), HEM + 0.01], BAND.map(([o, y, n, m]) => [o, y * 0.62, n, m]), edge, 'cloth');
  // Ланцюжок лежить на шиї й грудях
  b.layer = '!chest';
  const lie = (a: number): [number, number] => { const t = Math.min(1, Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) / 1.75), y = 0.752 + 0.178 * t ** 0.85; return [body.reach(0, y, -0.012, a) + 0.004, y]; };
  hoop(b, body, 0, -0.012, lie, [[-0.005, 0, -1, 0], [0, -0.005, 0, -1], [0.005, 0, 1, 0], [0, 0.005, 0, 1], [-0.005, 0, -1, 0]], new THREE.Color(0xaeb6bc), 'steel');
  b.layer = '';
  return body.reach(0, 0.735, 0, 0);
}

/** Голова одним шматком: череп, щоки, ніс, надбрів'я й вуха. Координати як у face(), до масштабування. */
const headShape = (() => {
  let made: { m: ReturnType<Clay['mesh']>; open: number[] } | null = null;
  return () => {
    if (made) return made;
    const h = new Clay().on('head');
    h.egg([0, 0.315, -0.02], [0.305, 0.275, 0.285], 0.05).egg([0, 0.165, 0.045], [0.225, 0.15, 0.205], 0.08)
      .egg([0.15, 0.165, 0.12], [0.1, 0.075, 0.095], 0.06).egg([0, 0.05, 0.16], [0.075, 0.042, 0.075], 0.05)
      .limb([0.035, 0.335, 0.236], [0.18, 0.33, 0.19], 0.026, 0.022, 0.035)
      .limb([0, 0.275, 0.246], [0, 0.198, 0.277], 0.014, 0.027, 0.022).egg([0.024, 0.186, 0.262], [0.019, 0.016, 0.021], 0.014)
      .egg([0, 0.122, 0.236], [0.058, 0.016, 0.028], 0.014).egg([0, 0.092, 0.232], [0.05, 0.018, 0.03], 0.014)
      .egg([0.308, 0.25, -0.02], [0.034, 0.074, 0.05], 0.02, -8).egg([0.338, 0.256, -0.004], [0.018, 0.044, 0.028], 0.016, -8, true)
      .limb([0, -0.06, -0.03], [0, 0.1, -0.03], 0.106, 0.112, 0.03)
      .egg([0.12, 0.262, 0.275], [0.082, 0.062, 0.045], 0.03, 0, true)
      .limb([0.0, 0.107, 0.268], [0.06, 0.109, 0.25], 0.004, 0.003, 0.008, true);
    const m = h.mesh([-0.37, -0.12, -0.33], [0.37, 0.62, 0.33], 0.0155);
    made = { m, open: m.pos.map((p, i) => h.open(p, m.normal[i], 0.05)) };
    return made;
  };
})();
export function sculptHead(b: RigBuilder, skin: number, lips: number) {
  const { m, open } = headShape(), o = b.jointAt('head');
  const base = new THREE.Color(skin), deep = mix(base, new THREE.Color(0x8a3a24), 0.5).multiplyScalar(0.74), rosy = mix(base, new THREE.Color(0xd0503c), 0.42), lip = new THREE.Color(lips);
  const V = m.pos.map((p, i) => {
    let c = mix(deep, base, 0.2 + open[i] * 0.95);
    c = mix(c, rosy, Math.max(spot(p, [0.17, 0.165, 0.2], 0.1) * 0.8, spot(p, [0, 0.19, 0.29], 0.055), spot(p, [0.34, 0.25, -0.02], 0.09) * 0.9));
    if (Math.abs(p[0]) < 0.062 && p[2] > 0.2) c = mix(c, lip, 1.6 - Math.hypot(p[0] / 0.058, (p[1] - 0.107) / 0.032) * 1.5);
    return { q: [p[0] + o.x, p[1] + o.y, p[2] + o.z] as V3, nn: m.normal[i], color: c, w: [['head', 1]] as [Joint, number][] };
  });
  b.skin(m.tri.map((i) => V[i]), 'skin');
}
