import type { ZoneContext } from '../Zone';
import { barrel, concreteBlock, craterGlow, crate, hedgehog, lampPost, rubble, sandbags, tires, tree } from '../props';
import { car, marshrutka, trolleybus } from '../vehicles';
import { house, type HouseOpts, type HouseStyle } from '../buildings';
import { bench } from './landmarks';
import { GROUND as Y, SIDE_IN, SIDE_OUT, SIDE_ROAD, SIDE_X } from './layout';

/**
 * Дві вулиці, паралельні Володимирській: Івана Франка (захід, x > 0) і Лисенка (схід, x < 0).
 * З головною їх з'єднують провулки CROSS і щілини між будинками.
 */
const OCHRE = 0xc99f5a, MINT = 0x93b09a, ROSE = 0xc08a78, SKY = 0x8fa6b4, CREAM = 0xcdb98e, BRICK = 0xc4a062, TILE = 0xcbb490, PANEL = 0xa3a6a8, SAND = 0xb98f58;
/** [z центру, секцій, поверхів, стиль, колір, руїна, вежечка]. Секція - 3 м. */
type Near = [number, number, number, HouseStyle, number, number, (-1 | 1)?][];
/** Те саме без z: будинки дальнього ряду стоять впритул, місце рахується з кількості секцій. */
type Edge = [number, number, HouseStyle, number, number, (-1 | 1)?][];
/** Двір у дальньому ряду, замкнений флігелем; північний край усіх трьох вулиць. */
const YARD: [number, number] = [193, 211], YARD_BACK = 73, SOUTH = 88, NORTH = 352;
interface Rows { near: Near; /** Від SOUTH до двору: 35 секцій. */ south: Edge; /** Від двору до NORTH: 47 секцій. */ north: Edge }
/** Ближній ряд стоїть спиною до дворів Володимирської, дальній суцільною стіною замикає локацію. */
const FRANKA: Rows = {
  near: [[110.5, 8, 4, 'revival', SKY, 0.2, 1], [139, 9, 5, 'brick', BRICK, 0.3], [173.5, 7, 4, 'revival', CREAM, 0.34], [198.5, 8, 5, 'stalin', TILE, 0.2], [223.5, 7, 4, 'revival', ROSE, 0.42, -1],
    [252, 8, 5, 'brick', SAND, 0.24, 1], [279.5, 9, 4, 'revival', MINT, 0.3], [305.5, 7, 6, 'panel', PANEL, 0.36], [330, 8, 4, 'revival', OCHRE, 0.26, -1]],
  south: [[9, 5, 'revival', OCHRE, 0.12], [9, 4, 'revival', ROSE, 0.16, -1], [9, 5, 'brick', SAND, 0.12, 1], [8, 4, 'revival', MINT, 0.14]],
  north: [[8, 6, 'panel', PANEL, 0.12], [9, 5, 'stalin', TILE, 0.18], [7, 4, 'revival', SKY, 0.12, 1], [8, 5, 'brick', BRICK, 0.2], [9, 4, 'revival', CREAM, 0.12, -1], [6, 5, 'revival', ROSE, 0.1]],
};
const LYSENKA: Rows = {
  near: [[110.5, 8, 5, 'brick', SAND, 0.36], [139, 9, 4, 'revival', MINT, 0.24, -1], [173.5, 7, 5, 'revival', OCHRE, 0.5], [198.5, 8, 4, 'brick', BRICK, 0.3, 1], [223.5, 7, 5, 'stalin', TILE, 0.42],
    [252, 8, 4, 'revival', ROSE, 0.55], [279.5, 9, 5, 'brick', SAND, 0.6], [305.5, 7, 4, 'revival', SKY, 0.5], [330, 8, 5, 'revival', CREAM, 0.34, 1]],
  south: [[9, 4, 'revival', CREAM, 0.14, 1], [9, 6, 'panel', PANEL, 0.16], [9, 4, 'revival', SKY, 0.14, -1], [8, 5, 'brick', BRICK, 0.2]],
  north: [[8, 4, 'revival', OCHRE, 0.18, 1], [9, 5, 'revival', MINT, 0.22], [7, 5, 'brick', SAND, 0.24], [8, 4, 'revival', ROSE, 0.2], [9, 5, 'stalin', TILE, 0.14], [6, 5, 'brick', BRICK, 0.12, -1]],
};
/** Прорізна замикає вулиці з півночі: 44 секції від x = -66 до 66. */
const PRORIZNA: Edge = [[7, 5, 'revival', OCHRE, 0.12, 1], [6, 4, 'brick', SAND, 0.1], [6, 4, 'revival', SKY, 0.14], [6, 5, 'stalin', TILE, 0.1], [6, 4, 'revival', ROSE, 0.12], [6, 5, 'brick', BRICK, 0.12], [7, 4, 'revival', MINT, 0.12, -1]];

export function sideStreets(c: ZoneContext) {
  // Власна послідовність випадкових чисел: решта зони не змінюється
  c.b.own(4242, () => {
    for (const s of [1, -1] as const) { shell(c, s, s > 0 ? FRANKA : LYSENKA); surface(c, s); }
    prorizna(c);
    franka(c);
    lysenka(c);
  });
}

/** Забудова й межі вулиці. */
function shell(c: ZoneContext, s: 1 | -1, rows: Rows) {
  const { b } = c, street = s > 0 ? 'І. ФРАНКА' : 'ЛИСЕНКА';
  const put = (x: number, z: number, yaw: number, o: Omit<HouseOpts, 'deep'> & { deep?: number }) => b.at(x, Y, z, yaw, () => house(c, { deep: 2, ...o }));
  rows.near.forEach(([z, bays, floors, style, wall, ruin, turret], i) =>
    put(s * SIDE_IN, z, s * 90, { bays, floors, style, wall, ruin, turret, seed: 100 + i + (s > 0 ? 0 : 40), rear: true, shops: i % 3 === 1, address: i % 2 ? undefined : `${street} ${3 + i * 2}` }));
  // Дальній ряд без проміжків; біля двору корпуси глибші, щоб зійтися з флігелем
  let n = 0;
  for (const [row, from] of [[rows.south, SOUTH], [rows.north, YARD[1]]] as const) {
    let z = from;
    for (const [bays, floors, style, wall, ruin, turret] of row) {
      const w = bays * 3, i = n++, byYard = z === YARD[1] || z + w === YARD[0];
      put(s * SIDE_OUT, z + w / 2, s * -90, { bays, deep: byYard ? 5 : 4, floors, style, wall, ruin, turret, seed: 120 + i + (s > 0 ? 0 : 40), shops: i % 3 === 0, address: i % 2 ? `${street} ${4 + i * 2}` : undefined });
      z += w;
    }
  }
  // Флігель у глибині двору та будинок, що замикає вулицю з півдня
  put(s * YARD_BACK, 202, s * -90, { bays: 7, floors: 3, style: 'brick', wall: SAND, ruin: 0, seed: 140 + s });
  put(s * 54.5, SOUTH, 0, { bays: 5, floors: 5, style: s > 0 ? 'stalin' : 'revival', wall: s > 0 ? TILE : ROSE, ruin: 0.12, seed: 150 + s, shops: true });

  // Невидимі стіни за дальнім рядом; у дворі межа відступає вглиб
  const wall = (x: number, z0: number, z1: number) => b.solid(s * x, Y, (z0 + z1) / 2, 2, 20, z1 - z0);
  wall(SIDE_OUT + 1.6, 84, YARD[0]);
  wall(SIDE_OUT + 1.6, YARD[1], 356);
  wall(YARD_BACK + 1.6, YARD[0] - 2, YARD[1] + 2);
  b.solid(s * 58, Y, 83, 24, 20, 8);
}

/** Північний край: суцільний ряд будинків Прорізної з тротуаром під фасадами. */
function prorizna(c: ZoneContext) {
  const { b } = c;
  let x = -66;
  PRORIZNA.forEach(([bays, floors, style, wall, ruin, turret], i) => {
    const w = bays * 3;
    b.at(x + w / 2, Y, NORTH, 180, () => house(c, { bays, deep: 3, floors, style, wall, ruin, turret, seed: 180 + i, shops: i % 2 === 1, address: `ПРОРІЗНА ${5 + i * 2}` }));
    x += w;
  });
  for (let q = -58.5; q < 60; q += 3) {
    b.box(q, Y - 0.1, NORTH - 1.4, 2.98, 0.16, 2.6, 0x8f8a84, { m: 'paving', noAo: true });
    b.box(q, Y - 0.1, NORTH - 2.8, 2.9, 0.2, 0.28, 0x8f8a84);
  }
}

/** Розмітка, бордюри, ліхтарі, дроти, дрібне каміння. */
function surface(c: ZoneContext, s: 1 | -1) {
  const { b } = c, x0 = s * SIDE_X, mark = { noAo: true, m: 'asphalt' as const };
  const crossing = (z: number) => (z > 89 && z < 100) || (z > 152 && z < 164) || (z > 233 && z < 241) || z > 341;
  for (let z = 104; z < 340; z += 5) if (b.chance(0.6)) b.box(x0, Y, z, 0.16, 0.012, 2.2, 0xb8b2a0, mark);
  for (const z of [102, 165.5, 231.5, 339]) for (let i = 0; i < 8; i++) if (b.chance(0.8)) b.box(x0 - 4.9 + i * 1.4, Y, z, 0.62, 0.012, 2.8, 0xb8b2a0, mark);
  for (const e of [-1, 1]) for (let z = 91; z < 350; z += 3) if (!(e === -s && crossing(z)) && b.chance(0.86)) b.box(x0 + e * SIDE_ROAD, Y - 0.1, z, 0.28, 0.2, 2.9, 0x8f8a84, { r: [0, b.r(-2, 2), 0] });
  for (let z = 107, i = 0; z < 345; z += 24, i++) b.at(x0 + (i % 2 ? 1 : -1) * 7.2, Y, z, 90, () => lampPost(c, i % 4 === (s > 0 ? 1 : 2)));
  for (let z = 112; z < 340; z += 24) {
    b.box(x0, Y + 6.4, z, 20, 0.03, 0.03, 0x23252a, { noAo: true });
    // Білизна й гірлянди між будинками подекуди вціліли
    if (b.chance(0.4)) for (let k = 0; k < 7; k++) b.box(x0 - 6 + k * 2 + b.r(-0.4, 0.4), Y + 5.5, z, b.r(0.5, 0.9), 0.9, 0.03, b.pick([0xc9bfa8, 0x7a8ea0, 0xa35a4a, 0x5a7a86]), { m: 'cloth', r: [b.r(-20, 20), 0, b.r(-6, 6)] });
  }
  for (let i = 0; i < 260; i++) {
    const q = b.r(0.05, 0.28);
    b.put('rock', x0 + b.r(-10, 10), Y - q * 0.2, b.r(90, 348), q * 1.4, q, q * 1.4, b.pick([0x8d8a86, 0x7d5a48, 0x5c5652]), { r: [b.r(0, 90), b.r(0, 360), 0] });
  }
  // Провулки: таблички та сміттєві баки
  for (const [z, text] of [[100, s > 0 ? 'ВУЛ. ІВАНА ФРАНКА →' : '← ВУЛ. ЛИСЕНКА'], [241.4, s > 0 ? 'ВУЛ. ІВАНА ФРАНКА →' : '← ВУЛ. ЛИСЕНКА']] as const)
    b.at(s * 29.5, Y, z, 180, () => { b.put('pipe', 0, 0, 0, 0.09, 3, 0.09, 0x4d5560, { m: 'steel' }); b.sign(text, 0, 2.7, 0.07, 2.2, 0.42, 0, { bg: '#1f4a8c', fg: '#ffffff', border: '#ffffff', size: 46, rust: true, glow: 0.42 }); });
  for (const z of [127, 189, 262, 301]) b.at(s * 32.4, Y, z, 90, () => bins(c));
}

/** Два сміттєві контейнери. */
function bins({ b }: ZoneContext) {
  for (const x of [-0.8, 0.8]) {
    b.put('rbox', x, 0.12, 0, 1.3, 1.1, 0.95, 0x3d5a48, { m: 'enamel' });
    b.box(x, 1.2, -0.1, 1.36, 0.07, 1, 0x2f463a, { m: 'enamel', r: [b.r(-18, 0), 0, 0] });
    for (const e of [-0.5, 0.5]) b.put('ball', x + e, 0, 0.3, 0.16, 0.16, 0.16, 0x26262b);
  }
  for (let i = 0; i < 4; i++) b.put('bag', b.r(-1.6, 1.6), 0, b.r(0.6, 1), 0.6, 0.5, 0.5, 0x23242a, { m: 'rubber', r: [0, b.r(0, 360), 0] });
  b.solid(0, 0, 0, 3, 1.3, 1, 'prop');
}

/** Ринковий намет: стійки, смугастий дах, прилавок з ящиками. */
function stall(c: ZoneContext, color: number, goods: number[], down = false) {
  const { b } = c;
  b.box(0, 0, 0.5, 2.6, 0.85, 0.8, 0x8a6038, { m: 'wood' });
  b.solid(0, 0, 0.5, 2.7, 1.2, 0.9, 'prop');
  for (let i = 0; i < 3; i++) {
    b.box(-0.85 + i * 0.85, 0.85, 0.5, 0.74, 0.18, 0.66, 0x6b4526, { m: 'wood' });
    for (let k = 0; k < 6; k++) b.put('ball', -1.1 + i * 0.85 + (k % 3) * 0.24, 0.94, 0.35 + Math.floor(k / 3) * 0.28, 0.22, 0.2, 0.22, goods[i % goods.length], { jit: 0.4 });
  }
  const lean = down ? 26 : 0;
  for (const x of [-1.4, 1.4]) for (const z of [-0.9, 1]) b.put('pipe', x, 0, z, 0.07, down && z > 0 ? 1.3 : 2.3, 0.07, 0x59636e, { m: 'steel' });
  for (let i = 0; i < 7; i++) b.box(-1.35 + i * 0.45, down ? 1.75 : 2.3, 0.05, 0.45, 0.05, 2.5, i % 2 ? 0xe8dcc4 : color, { m: 'cloth', r: [8 + lean, 0, 0] });
}

/** Франка: базарчик на тротуарах, дитячий майданчик у дворі, барикада мешканців. */
function franka(c: ZoneContext) {
  const { b } = c, X = SIDE_X;
  for (const [x, z] of [[43.4, 118], [56.8, 134], [43.4, 146], [56.8, 174], [43.4, 188], [56.8, 246], [43.4, 270], [56.8, 284], [43.4, 316], [56.8, 334]]) b.at(x, Y, z, b.r(0, 360), () => tree(c, b.r(5, 7)));
  for (const [x, z, yaw, paint] of [[45.6, 106, 4, 0x8a9a5a], [54.4, 124, 184, 0], [53, 150, 60, 0], [45.8, 182, -6, 0x3f5f86], [54, 268, 172, 0xb9b4a6], [46, 290, 20, 0], [54.4, 312, 186, 0x9a3a30]]) b.at(x, Y, z, yaw, () => car(c, paint, !paint));
  b.at(X + 1.5, Y, 166, 78, () => marshrutka(c, '№ 527 ЄВБАЗ'));
  // Базарчик
  const G = [[0x9a3a30, 0xc08a1e, 0x4a7a3a], [0xb5a06a, 0x7a4a6a], [0xc4702c, 0x8a9a5a, 0x9a3a30]];
  for (const [i, z] of [214, 218, 222, 226].entries()) {
    b.at(42.4, Y, z, 90, () => stall(c, [0x8c2f28, 0x2f5a44, 0x33507a, 0xa87a2c][i], G[i % 3], i === 2));
    if (i !== 1) b.at(57.6, Y, z + 1.5, -90, () => stall(c, [0xa87a2c, 0, 0x8c2f28, 0x2f5a44][i], G[(i + 1) % 3], i === 3));
  }
  b.box(X, Y + 4.4, 211, 20, 0.05, 0.05, 0x23252a);
  b.sign('БАЗАР', X, Y + 3.8, 211, 4.6, 1, 180, { bg: '#8c2f28', fg: '#f0e6cf', size: 120, rust: true, glow: 0.45 });
  b.at(55.4, Y, 219.4, 20, () => { crate(c, 0, 0, 0, 0.8); crate(c, 0.9, 0, 0.2, 0.7, 25); crate(c, 0.3, 0.8, 0, 0.6, 50); });
  // Двір: гойдалка, гірка, пісочниця, лавки
  playground(c, 66, 202);
  // Барикада мешканців біля північного кінця
  for (const [x, w] of [[45.5, 3.4], [54.6, 3.6]]) b.at(x, Y, 300, 0, () => sandbags(c, w, 4));
  b.at(49.4, Y, 302.4, 20, () => hedgehog(c, 1.1));
  b.at(57.2, Y, 299, 0, () => tires(c, 4));
  b.at(43, Y, 298.6, 0, () => barrel(c, 0, 0, 0x8a4a2c, true));
  b.at(55.2, Y, 176, 0, () => barrel(c, 0, 0, 0x8a4a2c, true));
  for (const [x, z, r] of [[52.5, 246, 1.8], [47, 334, 1.7]]) b.at(x, Y, z, 0, () => craterGlow(c, r));
  for (const [x, z, r] of [[41.2, 173, 1.7], [41.4, 303, 1.9]]) rubble(c, x, Y, z, r, 30, 1.3);
  for (const [x, z, yaw] of [[42.4, 130, 90], [57.6, 187, -90], [42.4, 262, 90]]) b.at(x, Y, z, yaw, () => bench(c));
}

function playground(c: ZoneContext, x: number, z: number) {
  const { b } = c, en = { m: 'enamel' as const };
  b.at(x, Y, z - 4.5, 90, () => {
    // Гойдалка
    for (const e of [-1.5, 1.5]) for (const t of [-18, 18]) b.put('pipe', e, 0, Math.sign(t) * -0.4, 0.09, 2.5, 0.09, 0xc4702c, { ...en, r: [t, 0, 0] });
    b.box(0, 2.35, 0, 3.2, 0.09, 0.09, 0xc4702c, en);
    for (const [e, tilt] of [[-0.7, 0], [0.7, 24]]) b.at(e, 2.35, 0, 0, () => { for (const q of [-0.22, 0.22]) b.box(q, -1.8, 0, 0.025, 1.8, 0.025, 0x59636e); if (!tilt || e < 0) b.box(0, -1.85, 0, 0.56, 0.06, 0.26, 0x8a6038); }, [tilt, 0]);
    b.solid(0, 0, 0, 3.2, 2.2, 0.5, 'prop');
  });
  b.at(x, Y, z + 5, -90, () => {
    // Гірка
    for (const e of [-0.4, 0.4]) { b.put('pipe', e, 0, -1.2, 0.08, 2.6, 0.08, 0x33507a, en); b.box(e, 0.75, 0.5, 0.06, 0.24, 3.4, 0x33507a, { ...en, r: [32, 0, 0] }); }
    b.box(0, 0.72, 0.5, 0.8, 0.05, 3.4, 0x9aa0a6, { m: 'steel', r: [32, 0, 0] });
    for (let i = 0; i < 6; i++) b.box(0, 0.25 + i * 0.27, -1.3, 0.8, 0.05, 0.08, 0xc08a1e, en);
    b.solid(0, 0, 0.1, 1, 1.8, 3, 'prop');
  });
  b.at(x + 1, Y, z, 12, () => {
    for (const e of [-1, 1]) { b.box(e * 1.2, 0, 0, 0.16, 0.3, 2.5, 0x8a6038); b.box(0, 0, e * 1.2, 2.5, 0.3, 0.16, 0x8a6038); }
    b.box(0, 0, 0, 2.3, 0.14, 2.3, 0xb59a68, { m: 'rock' });
    b.put('ball', 0.4, 0.1, 0.3, 0.32, 0.32, 0.32, 0xc9432e);
  });
  b.at(x + 5.2, Y, z - 6.6, 40, () => tree(c, 6));
  for (const q of [-2.5, 2.5]) b.at(x + 5.4, Y, z + q, -90, () => bench(c));
}

/** Лисенка: тут розкрився розлом. Що далі на північ, то менше лишилося від вулиці. */
function lysenka(c: ZoneContext) {
  const { b } = c, X = -SIDE_X;
  for (const [x, z] of [[-43.4, 112], [-56.8, 122], [-43.4, 142], [-56.8, 168], [-43.4, 206], [-56.8, 232], [-43.4, 328], [-56.8, 344]]) b.at(x, Y, z, b.r(0, 360), () => tree(c, b.r(4.6, 6.6)));
  for (const [x, z, yaw, paint] of [[-45.8, 118, 176, 0], [-54, 107, 30, 0x5a7a86], [-52, 141, 100, 0], [-46, 190, 12, 0], [-54.2, 214, 190, 0xb9b4a6], [-46.4, 246, -40, 0], [-53, 330, 70, 0]]) b.at(x, Y, z, yaw, () => car(c, paint, !paint));
  // Тролейбус перегородив вулицю, обійти можна тротуарами
  b.at(X + 0.4, Y, 170.6, 62, () => trolleybus(c, '9 ВОКЗАЛ'));
  // Блокпост, що не встояв
  for (const [x, yaw] of [[-54.6, 8], [-45.6, -14]]) b.at(x, Y, 126, yaw, () => concreteBlock(c, 3));
  b.at(-50.4, Y, 124.4, 30, () => hedgehog(c, 1.1));
  b.at(-47.6, Y, 128.2, 0, () => hedgehog(c));
  b.at(-57, Y, 127, 0, () => barrel(c, 0, 0, 0x8a4a2c, true));
  // Фасад ближнього ряду обвалився на тротуар
  rubble(c, -43.6, Y, 252, 3.4, 70, 2.6);
  // Розлом: ланцюг кратерів і шипи вздовж осі
  for (const [x, z, r] of [[-51, 150, 1.6], [-48.5, 212, 2], [-52.5, 254, 1.9], [-49, 270, 2.6], [-51.5, 278, 3.2], [-48.6, 287, 2.8], [-51, 296, 2.2], [-48, 340, 2]]) b.at(x, Y, z, 0, () => craterGlow(c, r));
  for (let i = 0; i < 12; i++) {
    const z = 262 + i * 3.6, side = i % 2 ? 1 : -1, x = X + side * b.r(6.6, 8.2), h = b.r(2.4, 4.4);
    b.put('cone', x, Y - 0.2, z, h * 0.34, h, h * 0.34, 0x3d1f2b, { r: [b.r(-16, 16), b.r(0, 360), side * b.r(4, 18)] });
    for (let k = 0; k < 4; k++) b.put('cone', x + b.r(-0.9, 0.9), Y - 0.2, z + b.r(-0.9, 0.9), h * 0.16, h * b.r(0.25, 0.6), h * 0.16, 0x5a2a34, { r: [b.r(-34, 34), 0, b.r(-34, 34)] });
    b.put('ball', x, Y - 0.08, z, h * 0.42, 0.14, h * 0.42, 0xff4a12, { glow: true });
    b.solid(x, Y, z, h * 0.25, h, h * 0.25, 'prop');
  }
  for (const [x, z, r] of [[-41.4, 176, 2], [-41.6, 224, 2], [-41.4, 280, 2.3], [-41.4, 306, 2]]) rubble(c, x, Y, z, r, 32, 1.5);
  // Двір: покинутий табір
  b.at(-66, Y, 206, 40, () => car(c, 0x8a9a5a, false));
  b.at(-68, Y, 197, 0, () => { crate(c, 0, 0, 0, 1); crate(c, 1.1, 0, 0.2, 0.8, 30); crate(c, 0.3, 1, 0, 0.7, 12); });
  b.at(-64.6, Y, 198.6, 0, () => barrel(c, 0, 0, 0x8a4a2c, true));
  b.at(-70, Y, 209, 20, () => tree(c, 5.6));
}
