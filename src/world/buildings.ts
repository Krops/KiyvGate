import type { Kind } from '../render/materials';
import type { ZoneContext } from './Zone';

/**
 * Київські будинки, пошкоджені вибухом. Фасад дивиться у +Z, секція 3 м, поверх 3,1 м.
 * revival - прибутковий дім кінця XIX ст.; brick - київська жовта цегла;
 * stalin - керамічні фасади Хрещатика; panel - панельна дев'ятиповерхівка.
 */
export type HouseStyle = 'revival' | 'brick' | 'stalin' | 'panel';
export interface HouseOpts {
  bays: number; deep: number; floors: number; ruin: number; seed: number;
  style: HouseStyle; wall: number; trim?: number;
  /** Кутова вежечка зі шпилем: ліворуч -1, праворуч 1. */ turret?: -1 | 1;
  /** Табличка з адресою. */ address?: string;
  /** Крамниці на першому поверсі. */ shops?: boolean;
  /** Дворовий фасад: гола стіна з вікнами, видно з провулків за будинком. */ rear?: boolean;
}

const B = 3, F = 3.1;
const FRAME = 0xd9d2c2, GLASS = 0x2e3a42, VOID = 0x0e0d10, IRON = 0x24262b, TIN = 0x5d6f66, PLANK = 0x8a6038;
const SHOPS = ['АПТЕКА', 'КНИГАРНЯ', 'КАВ\u2019ЯРНЯ', 'ПЕРУКАРНЯ', 'ПРОДУКТИ', 'НОТАРІУС', 'КВІТИ', 'ВАРЕНИЧНА', 'ОПТИКА', 'ЛОМБАРД', 'ХЛІБ', 'АНТИКВАРІАТ', 'ОБМІН ВАЛЮТ', 'ГАСТРОНОМ'];
const SHOP_BG = ['#1f4a36', '#6b1f1c', '#1f3a6a', '#3a2a22', '#c08a1e', '#2c2c34'];

export function house(c: ZoneContext, o: HouseOpts) {
  c.b.own(o.seed * 7919 + 13, () => draw(c, o));
}

function draw(c: ZoneContext, o: HouseOpts) {
  const { b } = c, W = o.bays * B, DP = o.deep * B;
  const trim = o.trim ?? 0xd6ccb8;
  const wallKind: Kind = o.style === 'brick' ? 'brick' : o.style === 'stalin' ? 'tile' : o.style === 'panel' ? 'concrete' : 'plaster';
  const w = { m: wallKind, noAo: true, jit: 0.03 }, t = { m: 'plaster' as Kind, noAo: true, jit: 0.05 };

  // Профіль руйнування: скільки поверхів уціліло в кожній секції
  let cur = o.floors + 0.6 - b.rng() * o.ruin * o.floors * 0.8;
  const prof = Array.from({ length: o.bays }, () => {
    cur = Math.min(o.floors + 0.6, Math.max(1.6, cur + b.r(-1, 1.12) * o.ruin * 3.4));
    return Math.max(1, Math.min(o.floors, Math.round(cur)));
  });
  const whole = (i: number) => i >= 0 && i < o.bays && prof[i] === o.floors;
  const X = (i: number) => -W / 2 + (i + 0.5) * B;

  // Нутрощі: темний об'єм, перекриття й залишки кімнат над зруйнованими секціями
  prof.forEach((h, i) => {
    b.box(X(i), 0, -DP / 2 - 0.2, B, h * F - 0.5, DP - 0.9, 0x2a2422, { noAo: true, m: 'concrete' });
    if (h < o.floors) ruinedTop(c, X(i), h * F, DP, o.wall, w.m);
    else roof(c, X(i), h * F, DP, o, !whole(i - 1), !whole(i + 1));
  });
  // Брандмауери з жовтої цегли: глухі бічні стіни
  for (const s of [-1, 1]) {
    const h = prof[s < 0 ? 0 : o.bays - 1], side = o.style === 'panel' ? o.wall : 0xb08d5c;
    b.box(s * (W / 2 - 0.12), 0, -DP / 2, 0.36, h * F, DP + 0.4, side, { m: o.style === 'panel' ? 'concrete' : 'brick', noAo: true });
    for (let f = 1; f < h; f++) for (const z of [-0.3, -0.68]) if (b.chance(0.4)) {
      b.box(s * (W / 2 + 0.03), f * F + 0.9, z * DP, 0.12, 1.5, 0.95, b.chance(0.5) ? GLASS : VOID, { m: 'glass' });
      b.box(s * (W / 2 + 0.07), f * F + 0.78, z * DP, 0.2, 0.12, 1.15, trim, t);
    }
    for (let k = 0; k < 4; k++) if (h < o.floors) b.put('rock', s * (W / 2 - 0.1), h * F - 0.4, -b.r(0.5, DP), b.r(0.5, 0.9), b.r(0.5, 1.5), b.r(0.6, 1.6), side, { m: 'brick' });
  }

  for (let i = 0; i < o.bays; i++) for (let f = 0; f < prof[i]; f++) {
    const x = X(i), y = f * F, last = f === prof[i] - 1, broken = last && f > 0 && prof[i] < o.floors;
    if (broken && b.chance(0.75)) { brokenBay(c, x, y, o, w.m); continue; }
    if (o.style === 'panel') { panelBay(c, x, y, f, i, o); continue; }
    if (f === 0) { groundBay(c, x, i, o, trim); continue; }
    upperBay(c, x, y, f, i, o, trim, w.m);
  }
  if (o.style !== 'panel') facadeOrder(c, o, prof, trim, X, whole);

  // Ринви
  for (const s of [-1, 1]) {
    const h = prof[s < 0 ? 0 : o.bays - 1] * F - 0.5, x = s * (W / 2 - 0.16);
    for (let y = 0.3; y < h - 1; y += 2.2) { b.put('pipe', x, y, 0.36, 0.13, 2.16, 0.13, TIN, { m: 'enamel', jit: 0.2 }); b.put('torus', x, y, 0.36, 0.17, 0.2, 0.17, IRON, { m: 'steel' }); }
    b.put('pipe', x, 0.08, 0.42, 0.13, 0.36, 0.13, TIN, { r: [-40, 0, 0], m: 'enamel' });
  }
  if (o.turret && prof[o.turret < 0 ? 0 : o.bays - 1] >= o.floors - 1) turret(c, o.turret * (W / 2 - 1.1), o, trim, w.m);
  if (o.address) b.sign(o.address, -W / 2 + 1.05, 2.72, 0.4, 1.15, 0.3, 0, { bg: '#17408f', fg: '#ffffff', border: '#ffffff', size: 74, glow: 0.4 });
  if (o.rear) prof.forEach((h, i) => rearBay(c, X(i), h, -DP - 0.05, o));
  b.solid(0, 0, -DP / 2 + 0.1, W + 0.4, Math.max(...prof) * F, DP + 0.3);
}

/** Секція дворового фасаду: чорна цегла без оздоблення, прості вікна, подекуди двері й труба. */
function rearBay(c: ZoneContext, x: number, h: number, z: number, o: HouseOpts) {
  const { b } = c, panel = o.style === 'panel', color = panel ? o.wall : 0x9c7c54;
  b.box(x, 0, z, B, h * F - 0.2, 0.3, color, { m: panel ? 'concrete' : 'brick', noAo: true, jit: 0.05 });
  b.box(x, 0, z - 0.06, B, 0.7, 0.3, 0x5f5852, { m: 'concrete', noAo: true });
  for (let f = 0; f < h; f++) {
    if (f === 0 && b.chance(0.25)) { b.box(x, 0, z - 0.17, 1.1, 2.1, 0.08, 0x4a2e1e, { m: 'wood' }); b.box(x, 2.3, z - 0.6, 1.7, 0.08, 1, TIN, { m: 'roof', r: [-10, 0, 0] }); continue; }
    if (b.chance(0.12)) continue;
    const lit = b.chance(0.03);
    b.box(x, f * F + 0.95, z - 0.14, 1.15, 1.5, 0.08, lit ? 0xff5a1e : b.chance(0.5) ? VOID : GLASS, { m: 'glass', glow: lit, noAo: true });
    b.box(x, f * F + 0.95, z - 0.18, 0.07, 1.5, 0.06, FRAME, { m: 'enamel', noAo: true });
    b.box(x, f * F + 0.84, z - 0.22, 1.4, 0.1, 0.24, 0x8d8a86, { m: 'concrete', noAo: true });
  }
  if (b.chance(0.22)) b.put('pipe', x + 1.3, 0.2, z - 0.24, 0.13, h * F - 1, 0.13, TIN, { m: 'enamel' });
}

// --- Вікна й деталі ---

/** Вікно з рамою у прорізі: ціле, вибите, забите дошками або з пекельним відсвітом. */
function windowUnit(c: ZoneContext, x: number, y: number, w: number, h: number, frame = FRAME, z = -0.08) {
  const { b } = c, s = b.rng();
  const hell = s < 0.03, boarded = s > 0.9, smashed = s > 0.48 && !boarded;
  b.box(x, y, z - 0.16, w, h, 0.08, hell ? 0xff5a1e : smashed ? VOID : GLASS, { glow: hell, m: smashed ? 'plain' : 'glass', noAo: true, jit: 0.5 });
  if (smashed && !hell) for (let k = 0; k < 2; k++) b.put('gable', x + b.r(-w / 3, w / 3), y, z - 0.08, b.r(0.2, 0.5), b.r(0.25, h * 0.6), 0.02, GLASS, { m: 'glass', r: [0, 0, b.r(-12, 12)] });
  if (boarded) { for (let k = 0; k < 5; k++) b.box(x + b.r(-0.05, 0.05), y + 0.08 + k * (h / 5), z + 0.06, w + 0.24, h / 6.4, 0.05, PLANK, { r: [0, 0, b.r(-7, 7)], jit: 0.4 }); return; }
  const p = { m: 'enamel' as Kind, noAo: true, jit: 0.12 };
  for (const e of [-1, 1]) b.box(x + e * (w / 2 - 0.045), y, z, 0.09, h, 0.1, frame, p);
  b.box(x, y + h - 0.09, z, w, 0.09, 0.1, frame, p);
  b.box(x, y, z, w, 0.09, 0.1, frame, p);
  if (!smashed || b.chance(0.6)) { b.box(x, y, z, 0.07, h * 0.68, 0.08, frame, p); b.box(x, y + h * 0.68, z, w, 0.07, 0.09, frame, p); }
  else b.box(x + 0.1, y + 0.1, z + 0.12, 0.07, h * 0.6, 0.06, frame, { ...p, r: [14, 0, b.r(-24, 24)] });
}

function conditioner(c: ZoneContext, x: number, y: number) {
  const { b } = c;
  b.put('rbox', x, y, 0.5, 0.82, 0.56, 0.32, 0xc4c1b6, { m: 'enamel', jit: 0.2 });
  b.put('cyl', x - 0.12, y + 0.05, 0.67, 0.44, 0.03, 0.44, 0x2a2c30, { r: [90, 0, 0], m: 'steel' });
  for (const e of [-0.3, 0.3]) b.box(x + e, y - 0.05, 0.42, 0.04, 0.05, 0.42, IRON, { m: 'steel' });
  b.put('pipe', x + 0.5, y - 0.6, 0.3, 0.04, 0.9, 0.04, 0xd0cabc, { r: [0, 0, 10] });
}

/** Балкон із кованими ґратами або балясинами. */
function balcony(c: ZoneContext, x: number, y: number, w: number, trim: number, stone: boolean) {
  const { b } = c, d = 1.05, zc = 0.25 + d / 2;
  b.box(x, y - 0.16, zc, w, 0.16, d, trim, { m: 'plaster', noAo: true });
  b.box(x, y - 0.24, zc, w - 0.16, 0.08, d - 0.14, trim, { m: 'plaster', noAo: true });
  for (const e of [-1, 1]) { b.put('wedge', x + e * (w / 2 - 0.35), y - 0.72, 0.5, 0.2, 0.5, 0.55, trim, { m: 'plaster', r: [180, 180, 0] }); }
  const zf = 0.25 + d - 0.07;
  if (stone) {
    const n = Math.round(w / 0.27);
    for (let i = 0; i < n; i++) if (b.chance(0.9)) b.put('baluster', x - w / 2 + (i + 0.5) * (w / n), y, zf, 0.2, 0.78, 0.2, trim, { m: 'plaster' });
    b.box(x, y + 0.78, zf, w + 0.06, 0.12, 0.24, trim, { m: 'plaster', noAo: true });
    for (const e of [-1, 1]) b.box(x + e * (w / 2 - 0.08), y, 0.25 + d / 2, 0.16, 0.86, d, trim, { m: 'plaster' });
    return;
  }
  const lean = b.chance(0.15) ? b.r(10, 26) : 0, iron = { m: 'steel' as Kind, noAo: true, r: [lean, 0, 0] as [number, number, number] };
  for (const h of [0.08, 0.92]) b.box(x, y + h, zf, w, 0.045, 0.05, IRON, iron);
  const n = Math.round(w / 0.17);
  for (let i = 0; i <= n; i++) b.put('pipe', x - w / 2 + (i * w) / n, y + 0.08, zf, 0.028, 0.86, 0.028, IRON, iron);
  for (let i = 0; i < Math.round(w / 0.5); i++) b.put('torus', x - w / 2 + 0.26 + i * 0.5, y + 0.36, zf + 0.02, 0.3, 0.24, 0.3, IRON, { ...iron, r: [90 + lean, 0, 0] });
  for (const e of [-1, 1]) for (const h of [0.08, 0.5, 0.92]) b.box(x + e * w / 2, y + h, zc, 0.04, 0.04, d - 0.1, IRON, { m: 'steel' });
}

function pierWall(c: ZoneContext, x: number, y: number, ww: number, sill: number, wh: number, color: number, m: Kind) {
  const { b } = c, p = (B - ww) / 2, o = { m, noAo: true, jit: 0.02 };
  for (const s of [-1, 1]) b.box(x + s * (B / 2 - p / 2), y, 0, p, F, 0.5, color, o);
  if (sill > 0) b.box(x, y, 0, ww, sill, 0.5, color, o);
  b.box(x, y + sill + wh, 0, ww, F - sill - wh, 0.5, color, o);
}

/** Перший поверх: рустований цоколь, крамниці, під'їзди, підворіття. */
function groundBay(c: ZoneContext, x: number, i: number, o: HouseOpts, trim: number) {
  const { b } = c, r = b.rng();
  const granite = o.style === 'stalin', color = granite ? 0x6b5450 : o.wall, m: Kind = granite ? 'marble' : 'rustic';
  const g = { m, noAo: true, jit: 0.02 };
  b.box(x, 0, 0.04, B, 0.42, 0.52, 0x5f5852, { m: 'marble' });
  if (o.shops && r < 0.52) {
    // Вітрина з вивіскою
    pierWall(c, x, 0, 2.3, 0.45, 1.95, color, m);
    const lit = b.chance(0.12);
    b.box(x, 0.45, -0.16, 2.3, 1.95, 0.08, lit ? 0xd98a3a : b.chance(0.5) ? VOID : GLASS, { m: 'glass', noAo: true, glow: lit });
    for (const e of [-1.12, -0.38, 0.38, 1.12]) b.box(x + e, 0.45, -0.04, 0.08, 1.95, 0.1, 0x3a2a22, { m: 'enamel', noAo: true });
    b.box(x, 1.95, -0.04, 2.3, 0.07, 0.1, 0x3a2a22, { m: 'enamel', noAo: true });
    if (b.chance(0.35)) for (let k = 0; k < 4; k++) b.box(x + b.r(-0.1, 0.1), 0.55 + k * 0.42, 0.06, 2.4, 0.2, 0.05, PLANK, { r: [0, 0, b.r(-6, 6)], jit: 0.4 });
    if (b.chance(0.7)) b.sign(b.pick(SHOPS), x, 2.68, 0.33, 2.4, 0.42, 0, { bg: b.pick(SHOP_BG), fg: '#f0e6cf', size: 62, rust: true, glow: 0.42 });
    if (b.chance(0.45)) {
      const col = b.pick([0x8c2f28, 0x2f5a44, 0x33507a, 0xa87a2c]);
      for (let k = 0; k < 6; k++) if (b.chance(0.85)) b.box(x - 1.1 + k * 0.44, 2.2, 0.72, 0.44, 0.04, 1.05, k % 2 ? 0xc9bfa8 : col, { m: 'cloth', noAo: true, r: [24, 0, b.r(-3, 3)] });
    }
    return;
  }
  const door = r > 0.86 || (!o.shops && i === Math.floor(o.bays / 2));
  // Арка: проріз, замковий камінь, профільована смуга
  b.put('archway', x, 0, 0, 1.95, 2.72, 0.5, color, g);
  for (const s of [-1, 1]) b.box(x + s * (B / 2 - 0.2625), 0, 0, 0.525, 2.72, 0.5, color, g);
  b.box(x, 2.72, 0, B, F - 2.72, 0.5, color, g);
  b.put('arch', x, 1.4, 0.3, 1.9, 2.64, 0.12, trim, { m: 'plaster', noAo: true });
  b.put('rbox', x, 2.3, 0.34, 0.26, 0.48, 0.18, trim, { m: 'plaster' });
  if (door) {
    for (const s of [-1, 1]) {
      const open = s > 0 && b.chance(0.4) ? 55 : 0;
      b.at(x + s * 0.7, 0.12, -0.1, open, () => {
        b.box(-s * 0.35, 0, 0, 0.69, 1.55, 0.07, 0x5a3a26, { m: 'wood' });
        for (const y of [0.14, 0.86]) b.box(-s * 0.35, y, 0.05, 0.46, 0.55, 0.05, 0x4a2e1e, { m: 'wood' });
        b.put('ball', -s * 0.6, 0.8, 0.09, 0.07, 0.07, 0.07, 0xb5852e);
      });
    }
    b.put('lunette', x, 1.42, -0.12, 1.4, 1.96, 0.06, GLASS, { m: 'glass' });
    b.box(x, 1.68, -0.08, 1.4, 0.08, 0.1, 0x4a2e1e, { m: 'wood' });
    b.box(x, 0, -0.3, 1.4, 3, 0.06, VOID, { noAo: true });
    b.box(x, 0, 0.3, 1.7, 0.12, 0.3, 0x7d756c, { m: 'marble' });
    b.box(x, 2.7, 0.75, 2.2, 0.06, 1.1, TIN, { m: 'roof', r: [10, 0, 0] });
    for (const s of [-1, 1]) b.put('pipe', x + s, 2.25, 0.6, 0.04, 0.95, 0.04, IRON, { m: 'steel', r: [-58, 0, 0] });
  } else {
    b.box(x, 0, -0.02, 1.4, 0.8, 0.42, color, g);
    b.box(x, 0.8, 0.12, 1.5, 0.1, 0.44, trim, { m: 'plaster' });
    windowUnit(c, x, 0.88, 1.4, 1.62, o.style === 'brick' ? 0x4d3324 : FRAME);
    if (b.chance(0.4)) for (let k = 0; k < 7; k++) b.put('pipe', x - 0.6 + k * 0.2, 0.9, 0.12, 0.03, 1.45, 0.03, IRON, { m: 'steel' });
  }
}

function upperBay(c: ZoneContext, x: number, y: number, f: number, i: number, o: HouseOpts, trim: number, m: Kind) {
  const { b } = c, tall = f === 1, arched = o.style === 'brick' && f % 2 === 1;
  const ww = 1.32, sill = tall ? 0.55 : 0.8, wh = arched ? 1.4 : tall ? 1.95 : 1.68;
  const t = { m: 'plaster' as Kind, noAo: true, jit: 0.04 };
  const col = o.style === 'brick' ? 0x9a5138 : trim, tk = o.style === 'brick' ? { ...t, m: 'brick' as Kind } : t;
  pierWall(c, x, y, ww, sill, wh, o.wall, m);
  windowUnit(c, x, y + sill, ww, wh, o.style === 'brick' ? 0x4d3324 : FRAME);
  // Лиштва й підвіконня
  for (const s of [-1, 1]) b.box(x + s * (ww / 2 + 0.1), y + sill, 0.27, 0.2, wh, 0.12, col, tk);
  b.box(x, y + sill - 0.12, 0.32, ww + 0.5, 0.12, 0.26, trim, t);
  for (const s of [-1, 1]) b.box(x + s * (ww / 2 + 0.08), y + sill - 0.32, 0.29, 0.14, 0.2, 0.14, trim, t);
  const top = y + sill + wh;
  if (arched) {
    b.put('arch', x, top, 0.29, ww + 0.42, 1.74, 0.16, col, tk);
    b.put('lunette', x, top, 0.24, ww, 1.3, 0.06, GLASS, { m: 'glass' });
    for (const a of [-50, 0, 50]) b.box(x + Math.sin((a * Math.PI) / 180) * 0.32, top - 0.04 + Math.cos((a * Math.PI) / 180) * 0.32 - 0.28, 0.28, 0.06, 0.62, 0.05, 0x4d3324, { r: [0, 0, -a], m: 'enamel' });
  } else if (o.style === 'stalin') {
    b.box(x, top, 0.3, ww + 0.46, 0.22, 0.18, trim, t);
    if (f % 2 === 0) b.box(x, top + 0.22, 0.34, ww + 0.62, 0.09, 0.28, trim, t);
  } else if (tall || (f === 2 && i % 2 === 0)) {
    // Сандрик: трикутний або лучковий фронтон на кронштейнах
    b.box(x, top, 0.3, ww + 0.44, 0.14, 0.16, trim, t);
    b.box(x, top + 0.14, 0.36, ww + 0.66, 0.08, 0.3, trim, t);
    if (i % 2) b.put('gable', x, top + 0.22, 0.34, ww + 0.62, 0.32, 0.24, trim, t);
    else b.put('lunette', x, top + 0.22, 0.34, ww + 0.56, 0.6, 0.24, trim, t);
    for (const s of [-1, 1]) b.put('wedge', x + s * (ww / 2 + 0.16), top - 0.22, 0.36, 0.14, 0.24, 0.22, trim, { ...t, r: [180, 180, 0] });
  } else {
    b.box(x, top, 0.3, ww + 0.4, 0.16, 0.16, trim, t);
    b.put('rbox', x, top - 0.04, 0.38, 0.2, 0.32, 0.16, trim, t);
  }
  // Ліпний візерунок під вікном другого поверху
  if (tall && o.style === 'revival') for (const s of [-0.42, 0, 0.42]) b.put('torus', x + s, y + 0.14, 0.27, 0.26, 0.3, 0.26, trim, { ...t, r: [90, 0, 0] });
  if (o.style === 'brick') for (let k = 0; k < 6; k++) b.box(x - 1.25 + k * 0.5, y + 0.1, 0.28, 0.24, 0.24, 0.1, col, { ...tk, r: [0, 0, 45] });

  const stone = o.style === 'stalin';
  if ((i * 3 + f * 5 + o.seed) % 7 === 0 && f < o.floors) balcony(c, x, y + 0.05, 2.5, trim, stone);
  else if (b.chance(0.13)) conditioner(c, x + b.pick([-1.02, 1.02]), y + b.r(0.3, 1.2));
}

/** Пілястри, міжповерхові тяги, карниз із сухариками та парапет. */
function facadeOrder(c: ZoneContext, o: HouseOpts, prof: number[], trim: number, X: (i: number) => number, whole: (i: number) => boolean) {
  const { b } = c, t = { m: 'plaster' as Kind, noAo: true, jit: 0.04 }, H = o.floors * F;
  const col = o.style === 'brick' ? 0x9a5138 : trim, pk: Kind = o.style === 'brick' ? 'brick' : o.style === 'stalin' ? 'tile' : 'plaster';
  prof.forEach((h, i) => {
    const x = X(i);
    // Тяга над цоколем і по поверхах
    b.box(x, F - 0.16, 0.32, B, 0.2, 0.3, trim, t);
    b.box(x, F + 0.04, 0.3, B, 0.08, 0.2, trim, t);
    for (let f = 2; f < h; f++) if (o.style === 'revival' || f === o.floors - 1) b.box(x, f * F - 0.08, 0.29, B, 0.14, 0.18, trim, t);
    // Пілястри через секцію
    if (i % 2 === 0 && h > 2) for (const s of i === 0 ? [-1, 1] : [1]) {
      const px = x + s * (B / 2) - (s < 0 ? -0.3 : i === prof.length - 1 ? 0.3 : 0), ph = (h - (h < o.floors ? 1 : 0)) * F - F - 0.5;
      if (ph < 2) continue;
      b.box(px, F + 0.12, 0.31, 0.46, ph, 0.16, col, { m: pk, noAo: true });
      b.box(px, F + 0.12, 0.34, 0.6, 0.34, 0.24, trim, t);
      b.box(px, F + ph - 0.32, 0.35, 0.6, 0.12, 0.26, trim, t);
      b.box(px, F + ph - 0.2, 0.35, 0.52, 0.3, 0.22, trim, t);
      for (const e of [-0.24, 0.24]) b.put('torus', px + e, F + ph - 0.08, 0.46, 0.2, 0.5, 0.2, trim, { ...t, r: [90, 0, 0] });
      b.box(px, F + ph + 0.1, 0.37, 0.68, 0.1, 0.3, trim, t);
    }
    if (!whole(i)) return;
    // Вінцевий карниз
    b.box(x, H - 0.42, 0.34, B, 0.2, 0.24, trim, t);
    for (let k = 0; k < 8; k++) b.box(x - B / 2 + 0.19 + k * 0.375, H - 0.22, 0.44, 0.19, 0.17, 0.36, trim, t);
    b.box(x, H - 0.05, 0.5, B, 0.16, 0.86, trim, t);
    b.box(x, H + 0.11, 0.56, B, 0.08, 1.02, TIN, { m: 'roof', noAo: true });
    if (o.style === 'brick') return;
    // Парапет: тумби й балясини
    b.box(x - B / 2 + 0.2, H + 0.18, 0.2, 0.4, 1, 0.4, trim, t);
    if (o.style === 'stalin' && i % 2 === 0) { b.put('baluster', x - B / 2 + 0.2, H + 1.18, 0.2, 0.5, 0.9, 0.5, trim, t); }
    for (let k = 0; k < 8; k++) if (b.chance(0.85)) b.put('baluster', x - B / 2 + 0.62 + k * 0.3, H + 0.18, 0.2, 0.22, 0.72, 0.22, trim, t);
    b.box(x, H + 0.9, 0.2, B, 0.14, 0.34, trim, t);
  });
  // Аттик із роком побудови посередині фасаду
  const mid = Math.floor(prof.length / 2);
  if (o.style === 'revival' && whole(mid)) {
    b.box(X(mid), H + 0.18, 0.24, 2.7, 1.5, 0.5, o.wall, t);
    b.put('lunette', X(mid), H + 1.68, 0.24, 2.7, 2.2, 0.5, o.wall, t);
    b.put('arch', X(mid), H + 1.68, 0.36, 2.9, 2.3, 0.5, trim, t);
    b.put('cyl', X(mid), H + 1.2, 0.5, 1, 0.12, 1, trim, { ...t, r: [90, 0, 0] });
    b.sign(String(1882 + (o.seed * 7) % 28), X(mid), H + 0.62, 0.51, 1.2, 0.42, 0, { fg: '#5a4c3e', size: 120, glow: 0.4 });
  }
}

/** Бляшаний дах, слухові вікна, димарі, антени. */
function roof(c: ZoneContext, x: number, y: number, DP: number, o: HouseOpts, endL: boolean, endR: boolean) {
  const { b } = c;
  if (o.style === 'panel') {
    b.box(x, y, -DP / 2 + 0.1, B, 0.3, DP + 0.3, 0x4a474a, { m: 'asphalt' });
    b.box(x, y, 0.1, B, 0.7, 0.3, o.wall, { m: 'concrete' });
    if (b.chance(0.4)) b.box(x, y, -DP / 2, 2.2, 2.2, 2.6, o.wall, { m: 'concrete' });
  } else {
    const color = o.seed % 3 === 0 ? 0x7a3f34 : 0x54655e, a = 33, half = DP / 2 + 0.3, len = half / Math.cos((a * Math.PI) / 180), rise = Math.tan((a * Math.PI) / 180) * half;
    if (b.chance(0.88)) b.box(x, y + rise / 2, -half / 2 + 0.3, B + 0.02, 0.08, len, color, { m: 'roof', noAo: true, r: [a, 0, 0] });
    else for (let k = 0; k < 6; k++) b.box(x - 1.2 + k * 0.5, y + rise / 2, -half / 2 + 0.3, 0.1, 0.14, len, 0x4d3424, { r: [a, 0, 0] });
    b.box(x, y + rise / 2, -half * 1.5 + 0.3, B, 0.08, len, color, { m: 'roof', noAo: true, r: [-a, 0, 0] });
    for (const [end, s] of [[endL, -1], [endR, 1]] as const) if (end) b.put('gable', x + s * (B / 2 - 0.2), y, -DP / 2, DP + 0.4, rise, 0.3, 0xb08d5c, { m: 'brick', r: [0, 90, 0], noAo: true });
    if (b.chance(0.4)) {
      // Слухове вікно
      b.box(x, y + 0.9, -1.4, 1.2, 1.3, 1.8, o.wall, { m: 'plaster' });
      b.box(x, y + 1.15, -0.48, 0.7, 0.85, 0.08, VOID, { m: 'glass' });
      b.put('gable', x, y + 2.2, -1.4, 1.6, 0.5, 2, color, { m: 'roof' });
    }
    if (b.chance(0.45)) {
      const z = -DP / 2 + b.r(-1, 1.5);
      b.box(x + 0.6, y + rise - 1.4, z, 0.9, 2.6, 0.6, 0x9a5a40, { m: 'brick' });
      b.box(x + 0.6, y + rise + 1.2, z, 1.06, 0.16, 0.76, 0x8d8a86);
    }
  }
  if (b.chance(0.35)) {
    const ax = x + b.r(-1, 1), h = b.r(2, 3.4), ay = y + (o.style === 'panel' ? 0.2 : 3);
    b.put('pipe', ax, ay, -DP / 2 + 0.5, 0.05, h, 0.05, IRON, { m: 'steel', r: [b.r(-12, 12), 0, b.r(-12, 12)] });
    for (let k = 0; k < 4; k++) b.box(ax, ay + h * 0.75 + k * 0.14, -DP / 2 + 0.5, 0.9 - k * 0.12, 0.025, 0.025, IRON, { m: 'steel' });
  }
}

/** Верх зруйнованої секції: перекриття, арматура, рештки кімнати. */
function ruinedTop(c: ZoneContext, x: number, y: number, DP: number, wall: number, m: Kind) {
  const { b } = c;
  b.box(x, y - 0.42, -DP / 2 - 0.1, B, 0.26, DP - 0.4, 0x6e6863, { m: 'concrete', noAo: true });
  // Кімната без фасаду: шпалери, батарея, двері
  const paper = b.pick([0x7a8a7c, 0x9a7a5c, 0x6d7d92, 0xa08a6a]), z = -b.r(3.4, 5.4), h = b.r(1.4, 2.8);
  b.box(x, y - 0.16, z, B, h, 0.22, paper, { m: 'plaster' });
  if (b.chance(0.5)) b.box(x + b.r(-0.6, 0.6), y - 0.16, z + 0.14, 0.9, Math.min(h, 2), 0.05, 0x4a2e1e, { m: 'wood' });
  if (b.chance(0.5)) b.box(x + B / 2 - 0.1, y - 0.16, z / 2, 0.2, b.r(0.8, 2.4), -z, paper, { m: 'plaster' });
  for (let k = 0; k < 5; k++) b.put('rock', x + b.r(-1.3, 1.3), y - 0.3, -b.r(0.2, DP * 0.7), b.r(0.3, 1), b.r(0.3, 0.9), b.r(0.3, 1), b.chance(0.5) ? 0x8d8a86 : wall, { m: b.chance(0.5) ? 'brick' : m, r: [b.r(0, 90), b.r(0, 360), 0] });
  for (let k = 0; k < 5; k++) b.put('pipe', x + b.r(-1.3, 1.3), y - 0.45, b.r(0, 0.4), 0.03, b.r(0.5, 1.3), 0.03, 0x8a4a2c, { r: [b.r(20, 100), b.r(-30, 30), 0] });
}

/** Обламаний край стіни: щербаті уламки замість цілого поверху. */
function brokenBay(c: ZoneContext, x: number, y: number, o: HouseOpts, m: Kind) {
  const { b } = c;
  let h = b.r(0.6, 2.6);
  for (let k = 0; k < 6; k++) {
    h = Math.min(2.9, Math.max(0.25, h + b.r(-1.1, 1.1)));
    b.box(x - B / 2 + 0.25 + k * 0.5, y, 0, 0.52, h, 0.5, o.wall, { m, noAo: true, jit: 0.02 });
    b.put('rock', x - B / 2 + 0.25 + k * 0.5, y + h - 0.18, 0, 0.6, 0.42, 0.52, 0x8c5a40, { m: 'brick', r: [b.r(-20, 20), b.r(0, 360), 0] });
  }
}

function turret(c: ZoneContext, x: number, o: HouseOpts, trim: number, m: Kind) {
  const { b } = c, H = o.floors * F, R = 2.7, t = { m: 'plaster' as Kind, noAo: true, jit: 0.03 };
  b.put('cone', x, F - 1.5, 0.3, R, 1.7, R, trim, { ...t, r: [180, 0, 0] });
  b.put('cyl', x, F + 0.1, 0.3, R, H - F + 1.7, R, o.wall, { m, noAo: true });
  for (let f = 1; f <= o.floors; f++) {
    const y = f * F;
    b.put('cyl', x, y + 0.02, 0.3, R + 0.24, 0.18, R + 0.24, trim, t);
    for (const a of [-52, 0, 52]) b.at(x, y, 0.3, a, () => {
      const r = R / 2;
      if (f === o.floors) { b.put('lunette', 0, 0.2, r - 0.05, 0.62, 1, 0.12, VOID, { m: 'glass' }); return; }
      b.box(0, 0.75, r - 0.02, 0.86, 1.7, 0.1, b.chance(0.5) ? VOID : GLASS, { m: 'glass' });
      for (const s of [-1, 1]) b.box(s * 0.5, 0.65, r, 0.16, 1.85, 0.18, trim, t);
      b.box(0, 0.75, r + 0.03, 0.06, 1.7, 0.08, FRAME, { m: 'enamel' });
      b.box(0, 2.45, r + 0.02, 1.2, 0.16, 0.26, trim, t);
      b.box(0, 0.6, r + 0.04, 1.2, 0.12, 0.28, trim, t);
    });
  }
  const y = H + 1.75;
  b.put('cyl', x, y, 0.3, R + 0.5, 0.2, R + 0.5, trim, t);
  // Купол-шолом зі шпилем
  b.put('ball', x, y - 1.05, 0.3, R + 0.16, 2.9, R + 0.16, 0x54655e, { m: 'roof' });
  b.put('cone', x, y + 1.35, 0.3, 0.9, 2.6, 0.9, 0x54655e, { m: 'roof' });
  b.put('ball', x, y + 3.8, 0.3, 0.3, 0.3, 0.3, 0xe0a63a);
  b.put('pipe', x, y + 4, 0.3, 0.05, 1.1, 0.05, 0xe0a63a, { r: [0, 0, 6] });
}

/** Панельний будинок: шви, лоджії, засклені хто як. */
function panelBay(c: ZoneContext, x: number, y: number, f: number, i: number, o: HouseOpts) {
  const { b } = c, trim = o.trim ?? 0x6f757b, k = { m: 'concrete' as Kind, noAo: true, jit: 0.07 };
  b.box(x - B / 2, y, 0.03, 0.06, F, 0.5, 0x3a3c40, { m: 'concrete', noAo: true });
  b.box(x, y - 0.03, 0.03, B, 0.06, 0.5, 0x3a3c40, { m: 'concrete', noAo: true });
  if (f === 0 && i % 4 === 1) {
    pierWall(c, x, y, 1.5, 0, 2.2, o.wall, 'concrete');
    b.box(x, 0, -0.16, 1.4, 2.2, 0.08, 0x3d4b44, { m: 'enamel' });
    b.box(x, 2.45, 0.8, 2.6, 0.18, 1.5, o.wall, k);
    return;
  }
  if (f > 0 && i % 3 === 0) {
    // Лоджія
    b.box(x, y, -0.9, B, F, 0.2, 0x55585c, k);
    for (const s of [-1, 1]) b.box(x + s * (B / 2 - 0.08), y, 0.05, 0.16, F, 1.5, o.wall, k);
    b.box(x, y - 0.08, 0.2, B, 0.16, 1.4, o.wall, k);
    b.box(x, y + 0.08, 0.84, B, 0.95, 0.09, b.pick([o.wall, trim, 0x7d8f86, 0x9a7a5c, 0x6d8296]), { m: b.chance(0.5) ? 'enamel' : 'concrete', noAo: true });
    if (b.chance(0.55)) {
      const fr = b.pick([0xd9d2c2, 0x5a4030, 0x8a9a94]);
      b.box(x, y + 1.05, 0.8, B - 0.3, 1.75, 0.04, b.chance(0.4) ? VOID : GLASS, { m: 'glass', noAo: true });
      for (let q = 0; q < 5; q++) b.box(x - 1.32 + q * 0.66, y + 1.03, 0.84, 0.06, 1.85, 0.08, fr, { m: 'enamel', noAo: true });
      b.box(x, y + 2.8, 0.84, B - 0.2, 0.08, 0.1, fr, { m: 'enamel', noAo: true });
    } else if (b.chance(0.5)) b.box(x + b.r(-0.5, 0.5), y + 1.1, 0.7, 0.8, 0.9, 0.03, b.pick([0xb9a98c, 0x7a8ea0, 0xa35a4a]), { r: [0, 0, b.r(-5, 5)] });
    return;
  }
  pierWall(c, x, y, 1.6, 0.85, 1.5, o.wall, 'concrete');
  windowUnit(c, x, y + 0.85, 1.6, 1.5);
  b.box(x, y + 0.78, 0.3, 1.7, 0.05, 0.2, 0x9aa0a6, { noAo: true });
  if (b.chance(0.24)) conditioner(c, x + b.pick([-0.9, 0.9]), y + b.r(0.05, 0.3));
  if (b.chance(0.07)) b.put('cyl', x + 1.15, y + 1.7, 0.55, 0.7, 0.05, 0.7, 0xc9c4b8, { m: 'enamel', r: [70, 20, 0] });
}
