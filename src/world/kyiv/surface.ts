import * as THREE from 'three';
import type { ZoneContext } from '../Zone';
import { holedPlate, revolve } from '../shapes';
import { barrel, concreteBlock, craterGlow, crate, hedgehog, lampPost, rubble, sandbags, tires, tree } from '../props';
import { car, marshrutka, trolleybus } from '../vehicles';
import { house, type HouseOpts } from '../buildings';
import { bellTower, goldenGate, square, streetFurniture } from './landmarks';
import { sideStreets } from './sidestreets';
import { CROSS, DOOR_Z, GROUND as Y, SHAFT, SIDE_IN, SIDE_OUT, SIDE_ROAD, SIDE_X } from './layout';

const X0 = -60, X1 = 60, Z0 = 15, Z1 = 375;
/** Отвори в землі: сходи станції та вентшахта. */
const HOLES: [number, number, number, number][] = [[-4, 49, 4, 57], [SHAFT.cx - SHAFT.r, DOOR_Z - SHAFT.r, SHAFT.cx + SHAFT.r, DOOR_Z + SHAFT.r]];
const ROAD = 8;

/** Кольори київських фасадів. */
const OCHRE = 0xc99f5a, MINT = 0x93b09a, ROSE = 0xc08a78, SKY = 0x8fa6b4, CREAM = 0xcdb98e, YELLOW_BRICK = 0xc4a062, TILE = 0xcbb490, PANEL = 0xa3a6a8;

/**
 * Забудова Володимирської: [бік, z центру, секцій, поверхів, стиль, колір, руїна, вежечка].
 * Позиції сталі, щоб прохідна територія не залежала від випадкових чисел.
 */
const HOUSES: [-1 | 1, number, number, number, HouseOpts['style'], number, number, (-1 | 1)?][] = [
  [-1, 108.5, 7, 5, 'revival', OCHRE, 0.18, -1], [-1, 136.17, 10, 6, 'brick', YELLOW_BRICK, 0.42], [-1, 190.5, 7, 5, 'revival', MINT, 0.2, -1],
  [-1, 219.23, 10, 6, 'stalin', TILE, 0.38], [-1, 253.14, 10, 4, 'revival', ROSE, 0.5], [-1, 282.8, 8, 6, 'brick', 0xb98f58, 0.22, 1], [-1, 311.88, 10, 6, 'revival', SKY, 0.4],
  [1, 113, 10, 5, 'revival', ROSE, 0.3, 1], [1, 193.5, 9, 5, 'brick', YELLOW_BRICK, 0.25, 1], [1, 222.93, 9, 6, 'revival', CREAM, 0.34, -1],
  [1, 252.33, 8, 9, 'panel', PANEL, 0.3], [1, 281.13, 8, 7, 'stalin', TILE, 0.24], [1, 306.94, 7, 4, 'revival', MINT, 0.5], [1, 330.28, 7, 5, 'revival', OCHRE, 0.26, -1],
];
/** Завали біля фасадів: [бік, z, радіус]. */
const RUBBLE: [number, number, number][] = [[-1, 108.7, 1.64], [-1, 141.97, 1.87], [-1, 183.68, 2.37], [-1, 217.99, 2], [-1, 261.55, 2.32], [-1, 281.45, 1.74], [-1, 311.83, 1.9],
  [1, 122.1, 2], [1, 201.38, 2.15], [1, 220.21, 1.7], [1, 256.7, 1.9], [1, 280.25, 1.95], [1, 299.93, 2.27], [1, 334.44, 1.8]];
const TREES: [number, number][] = [[-10.8, 109.4], [-10.8, 130.92], [-10.8, 168.46], [-10.8, 189.16], [-10.8, 244.15], [-10.8, 263.16], [-10.8, 284.42], [-10.8, 299.63], [-10.8, 318.32], [-10.8, 341.16],
  [10.8, 114.24], [10.8, 131.89], [10.8, 187.15], [10.8, 227.9], [10.8, 247.52], [10.8, 284.79], [10.8, 303.75], [10.8, 320.12], [10.8, 339.12]];
/** Пекельні шипи: [x, z, висота]. */
const SPIKES: [number, number, number][] = [[10.68, 238.92, 2.6], [12.34, 256.73, 2.87], [8.92, 177.84, 2.78], [9.32, 160.27, 2.52], [12.82, 206.37, 2.95], [-11.67, 126.8, 2.2], [-11.39, 193.67, 2.3], [11.27, 209.83, 3.12],
  [10.66, 306.5, 2.85], [-11.6, 204.51, 3.25], [9.42, 304.96, 3.55], [-9.54, 343.93, 2.88], [-11.09, 274.5, 3.09], [-12.54, 179.24, 2.97], [10.6, 187.94, 3.44], [-10, 161.18, 2.26], [12.6, 253.6, 2.98], [12.63, 181.98, 2.33],
  [11.92, 174.98, 3.53], [11.58, 185.76, 3.2], [10.39, 309.82, 2.49]];

export function buildSurface(c: ZoneContext) {
  ground(c);
  plaza(c);
  street(c);
  goldenGate(c, 168);
  square(c, 144);
  streetFurniture(c);
  bellTower(c, -27, 392);
  ventHatch(c);
  bounds(c);
  sideStreets(c);
}

function ground(c: ZoneContext) {
  const { b } = c;
  // Розрізаємо площину по краях отворів і пропускаємо клітинки над ними.
  const xs = [...new Set([X0, X1, ...HOLES.flatMap((h) => [h[0], h[2]])])].sort((a, b) => a - b);
  const zs = [...new Set([Z0, Z1, ...HOLES.flatMap((h) => [h[1], h[3]])])].sort((a, b) => a - b);
  const inHole = (x: number, z: number) => HOLES.some((h) => x > h[0] && x < h[2] && z > h[1] && z < h[3]);
  for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < zs.length - 1; j++) {
    const x = (xs[i] + xs[i + 1]) / 2, z = (zs[j] + zs[j + 1]) / 2;
    if (!inHole(x, z)) b.solid(x, Y - 1, z, xs[i + 1] - xs[i], 1, zs[j + 1] - zs[j]);
  }
  for (const s of [-1, 1]) b.solid(s * 70, Y - 1, (Z0 + Z1) / 2, 20, 1, Z1 - Z0);
  const tile = (xa: number, xb: number, za: number, zb: number) => {
    const x = (xa + xb) / 2, z = (za + zb) / 2, ax = Math.abs(x);
    // Проїжджа частина: головна вулиця, дві бічні та провулки між ними
    const road = (ax < ROAD && z > 84) || (Math.abs(ax - SIDE_X) < SIDE_ROAD && z > 88) || (ax > 28 && ax < SIDE_X && CROSS.some(([a, e]) => z > a && z < e));
    const far = ax > SIDE_OUT || (ax > 34 && z < 87);
    b.box(x, Y - 0.5, z, xb - xa, 0.5, zb - za, road ? 0x4a484b : far ? 0x5c5650 : z < 84 ? 0x857a70 : 0x7c736a, { noAo: true, jit: 0.03, m: road ? 'asphalt' : far ? 'rock' : 'paving' });
  };
  const S = 4;
  b.own(7001, () => { for (const s of [-1, 1]) for (let z = Z0; z < Z1; z += S) for (let x = 60; x < 80; x += S) tile(Math.min(s * x, s * (x + S)), Math.max(s * x, s * (x + S)), z, z + S); });
  for (let z = Z0; z < Z1; z += S) for (let x = X0; x < X1; x += S) {
    const cut = HOLES.filter((h) => h[0] < x + S && h[2] > x && h[1] < z + S && h[3] > z);
    if (!cut.length) { tile(x, x + S, z, Math.min(Z1, z + S)); continue; }
    const cx = [...new Set([x, x + S, ...cut.flatMap((h) => [h[0], h[2]].filter((v) => v > x && v < x + S))])].sort((a, b) => a - b);
    const cz = [...new Set([z, z + S, ...cut.flatMap((h) => [h[1], h[3]].filter((v) => v > z && v < z + S))])].sort((a, b) => a - b);
    for (let i = 0; i < cx.length - 1; i++) for (let j = 0; j < cz.length - 1; j++) {
      if (!inHole((cx[i] + cx[i + 1]) / 2, (cz[j] + cz[j + 1]) / 2)) tile(cx[i], cx[i + 1], cz[j], cz[j + 1]);
    }
  }
  // Розмітка, бордюри, тріщини
  for (let z = 88; z < 350; z += 5) if (b.chance(0.75)) b.box(b.r(-0.05, 0.05), Y, z, 0.18, 0.012, 2.4, 0xb8b2a0, { noAo: true, m: 'asphalt' });
  // Зебри
  for (const z of [95, 153, 212, 268, 316]) for (let i = 0; i < 11; i++) if (b.chance(0.85)) b.box(-7 + i * 1.4, Y, z, 0.62, 0.012, 3.4, 0xb8b2a0, { noAo: true, m: 'asphalt', jit: 0.3 });
  // Каналізаційні люки
  for (const [x, z] of [[-3.4, 99], [2.6, 134], [-2.4, 176], [4, 215], [-4.6, 256], [1.8, 302]]) { b.put('cyl', x, Y, z, 0.8, 0.02, 0.8, 0x4d5560, { noAo: true }); b.put('torus', x, Y, z, 0.76, 0.12, 0.76, 0x33383e); b.put('torus', x, Y, z, 0.36, 0.1, 0.36, 0x33383e); }
  for (const s of [-1, 1]) for (let z = 86; z < 350; z += 3) if (b.chance(0.88)) b.box(s * ROAD, Y - 0.1, z, 0.3, 0.2, 2.9, 0x8f8a84, { r: [0, b.r(-2, 2), 0] });
  // Дрібниці не мають висіти над отворами
  const nearHole = (x: number, z: number, m: number) => HOLES.some((h) => x > h[0] - m && x < h[2] + m && z > h[1] - m && z < h[3] + m);
  for (let i = 0; i < 700; i++) {
    const s = b.r(0.05, 0.3), x = b.r(-16, 16), z = b.r(63, 345);
    if (nearHole(x, z, 3)) continue;
    b.put('rock', x, Y - s * 0.2, z, s * 1.4, s, s * 1.4, b.pick([0x8d8a86, 0x7d5a48, 0x7d5a48, 0x5c5652]), { r: [b.r(0, 90), b.r(0, 360), 0] });
  }
}

/** Площа перед станцією з півколом барикад. */
function plaza(c: ZoneContext) {
  const { b } = c, R = 15, CZ = 60;
  const P = (deg: number, r: number, fn: () => void) => {
    const a = (deg * Math.PI) / 180;
    b.at(Math.sin(a) * r, Y, CZ + Math.cos(a) * r, deg, fn);
  };
  // Дуга з проходом посередині
  for (const s of [-1, 1]) {
    P(s * 17, R, () => sandbags(c, 3.4, 4));
    P(s * 32, R, () => concreteBlock(c, 2.8));
    P(s * 45, R, () => sandbags(c, 3.6, 4));
    P(s * 59, R, () => concreteBlock(c, 3));
    P(s * 73, R, () => sandbags(c, 3.8, 3));
    P(s * 88, R, () => concreteBlock(c, 3));
    P(s * 102, R, () => sandbags(c, 3.6, 4));
    P(s * 22, R + 2.6, () => hedgehog(c));
    P(s * 38, R + 2.8, () => hedgehog(c, 1.1));
    P(s * 54, R + 2.6, () => hedgehog(c));
    P(s * 66, R + 1.4, () => tires(c, 4));
    P(s * 69, R + 2, () => tires(c, 3));
    P(s * 8, R + 1.2, () => barrel(c, 0, 0, 0x8a4a2c, true));
    // Щогли над проходом
    P(s * 11, R - 0.4, () => { b.put('cyl', 0, 0, 0, 0.16, 4.4, 0.16, 0x59636e); b.solid(0, 0, 0, 0.3, 4, 0.3, 'prop'); });
    b.at(s * 14, Y, 56.5, 90, () => sandbags(c, 4, 3));
  }
  b.box(0, Y + 3.5, CZ + 14.4, 6, 0.8, 0.08, 0xd9cfb4, { r: [0, 0, 2] });
  b.sign('СТІЙ! ДАЛІ ПЕКЛО', 0, Y + 3.9, CZ + 14.35, 5.6, 0.7, 180, { fg: '#b5241a', size: 48 });
  b.sign('ЛЮДИ ТУТ ↓', 0, Y + 3.9, CZ + 14.46, 5, 0.7, 0, { fg: '#1f4a36', size: 58 });
  // Прапор на барикаді
  P(-17, R - 0.2, () => {
    b.put('cyl', 0, 0, 0, 0.09, 5.2, 0.09, 0x8a6038);
    for (let i = 0; i < 6; i++) {
      b.box(0.2 + i * 0.28, 4.6 + Math.sin(i) * 0.05, Math.sin(i * 1.1) * 0.12, 0.3, 0.42, 0.03, 0x2f6fd6, { noAo: true });
      b.box(0.2 + i * 0.28, 4.18 + Math.sin(i) * 0.05, Math.sin(i * 1.1) * 0.12, 0.3, 0.42, 0.03, 0xffc928, { noAo: true });
    }
  });
  // Табір усередині кола
  b.at(-9.5, Y, 66, 30, () => { crate(c, 0, 0, 0, 1); crate(c, 1.1, 0, 0.1, 0.8, 20); crate(c, 0.2, 1, 0, 0.7, 35); });
  b.at(9.5, Y, 64.5, -24, () => car(c, 0x5a7a86, false));
  b.at(-11, Y, 58, 0, () => barrel(c, 0, 0, 0x8a4a2c, true));
  // За барикадами
  b.at(-13, Y, 83, 64, () => marshrutka(c, '№ 181 ПОШТОВА ПЛОЩА'));
  b.at(17, Y, 82, -38, () => car(c, 0x7a5038));
  b.at(21, Y, 73, 12, () => car(c, 0x7a5038));
  b.at(-21, Y, 70, 160, () => car(c, 0x7a5038));
  b.at(22, Y, 90, 0, () => craterGlow(c, 2.3));
  b.at(-24, Y, 94, 0, () => craterGlow(c, 1.7));
  for (const [x, z, on] of [[-9.5, 90, 1], [9.5, 90, 0], [-24, 62, 0], [24, 62, 1]] as const) b.at(x, Y, z, 0, () => lampPost(c, !!on));
  for (const [x, z] of [[-19, 78], [26, 80], [-27, 84], [18, 66], [-18, 60]]) b.at(x, Y, z, b.r(0, 360), () => tree(c, b.r(4.5, 6.5)));
  // Кіоск
  b.at(14, Y, 92.5, -20, () => {
    b.put('rbox', 0, 0.12, 0, 3, 2.5, 2.2, 0x3f7a8c, { m: 'enamel' });
    b.box(0, 0, 0, 3.1, 0.16, 2.3, 0x4a4a4c, { m: 'concrete' });
    // Ребра обшивки й кутові стояки
    for (let i = -6; i <= 6; i++) b.box(i * 0.22, 0.2, -1.09, 0.05, 2.3, 0.06, 0x35697a, { m: 'enamel' });
    for (const s of [-1, 1]) {
      for (let i = -4; i <= 4; i++) b.box(s * 1.49, 0.2, i * 0.22, 0.06, 2.3, 0.05, 0x35697a, { m: 'enamel' });
      for (const z of [-1.08, 1.08]) b.box(s * 1.47, 0.1, z, 0.14, 2.55, 0.14, 0xd8d0bc, { m: 'enamel' });
      b.put('cyl', s * 1.2, 0, 1.75, 0.07, 1.05, 0.07, 0x3a3d42, { m: 'steel' });
    }
    // Задні двері, витяжка, кондиціонер
    b.box(0.7, 0.16, -1.13, 0.85, 1.95, 0.08, 0xb9b2a0, { m: 'enamel' });
    b.box(1, 1.05, -1.19, 0.05, 0.2, 0.06, 0x2a2c30, { m: 'steel' });
    b.box(-0.75, 1.5, -1.28, 0.75, 0.5, 0.32, 0xcfcabb, { m: 'enamel' });
    b.put('cyl', -0.75, 1.55, -1.46, 0.36, 0.05, 0.36, 0x2a2c30, { m: 'steel', r: [90, 0, 0] });
    b.box(0, 2.58, 0, 3.4, 0.14, 2.6, 0x8a4a34, { m: 'roof' });
    b.put('cyl', -0.8, 2.7, -0.5, 0.22, 0.7, 0.22, 0x77797c, { m: 'steel' });
    // Вітрина, прилавок, смугастий дашок
    b.box(0, 1, 1.08, 2.2, 1, 0.1, 0x14161b, { m: 'glass' });
    for (const x of [-1.12, -0.37, 0.37, 1.12]) b.box(x, 0.98, 1.13, 0.07, 1.05, 0.08, 0xd8d0bc, { m: 'enamel' });
    b.box(0, 0.94, 1.28, 2.5, 0.07, 0.45, 0x9a9a96, { m: 'steel' });
    for (let i = 0; i < 8; i++) b.box(-1.4 + i * 0.4, 2.1, 1.45, 0.4, 0.05, 1, i % 2 ? 0xe8dcc4 : 0xc45a3a, { r: [16, 0, 0], m: 'cloth' });
    b.sign('КАВА · ХОТ-ДОГИ', 0, 2.95, 1, 2.9, 0.5, 0, { bg: '#c45a3a', fg: '#fff0d8', size: 46, rust: true });
    b.solid(0, 0, 0, 3, 2.7, 2.2);
  });
  // Будинки навколо площі стоять впритул і самі є її межею
  const at = (x: number, z: number, yaw: number, o: HouseOpts) => b.at(x, Y, z, yaw, () => house(c, o));
  at(-36, 46, 90, { bays: 9, deep: 4, floors: 6, ruin: 0.3, seed: 41, style: 'stalin', wall: TILE });
  at(-36, 73, 90, { bays: 9, deep: 4, floors: 6, ruin: 0.36, seed: 42, style: 'revival', wall: ROSE, turret: 1, shops: true, address: 'ЗОЛОТОВОРІТСЬКА 6' });
  at(36, 47.5, -90, { bays: 10, deep: 4, floors: 6, ruin: 0.3, seed: 43, style: 'brick', wall: YELLOW_BRICK, shops: true });
  at(36, 76, -90, { bays: 9, deep: 4, floors: 5, ruin: 0.3, seed: 44, style: 'revival', wall: MINT, turret: -1, shops: true, address: 'ВОЛОДИМИРСЬКА 38' });
  at(-22, 38, 0, { bays: 10, deep: 4, floors: 5, ruin: 0.32, seed: 45, style: 'revival', wall: OCHRE, shops: true });
  at(6.5, 40, 0, { bays: 9, deep: 4, floors: 9, ruin: 0.25, seed: 46, style: 'panel', wall: PANEL });
  at(29, 38, 0, { bays: 6, deep: 4, floors: 4, ruin: 0.4, seed: 47, style: 'brick', wall: 0xb98f58 });
  // Одноповерхова крамниця, що звужує площу до вулиці
  at(-25, 97.5, 180, { bays: 5, deep: 3, floors: 1, ruin: 0, seed: 48, style: 'revival', wall: CREAM, shops: true });
}

function street(c: ZoneContext) {
  const { b } = c;
  let no = 40;
  HOUSES.forEach(([s, z, bays, floors, style, wall, ruin, turret], i) => b.at(s * 15.5, Y, z, -s * 90, () =>
    house(c, { bays, deep: 4, floors, ruin, seed: i + 1, style, wall, turret, rear: true, shops: style !== 'panel', address: `ВОЛОДИМИРСЬКА ${(no += 1)}` })));
  for (const [s, z, r] of RUBBLE) rubble(c, s * 14, Y, z, r, 34, 1.3);
  for (const [x, z] of TREES) b.at(x, Y, z, b.r(0, 360), () => tree(c, b.r(5, 7.5)));
  for (const s of [-1, 1]) {
    // Проміжки біля воріт закриваємо завалами
    for (let k = 0; k < 4; k++) rubble(c, s * (21 + k * 3), Y, 158 + k * 6, 4, 34, 3.2, false);
    for (let z2 = 104, i = 0; z2 < 345; z2 += 22, i++) b.at(s * 9.4, Y, z2, 90, () => lampPost(c, (i * 5 + (s > 0 ? 2 : 0)) % 4 === 0));
  }
  b.at(3.6, Y, 122, 24, () => trolleybus(c));
  b.at(-4, Y, 206, -14, () => trolleybus(c));
  b.at(4.6, Y, 262, 70, () => marshrutka(c, '№ 455 ВОКЗАЛ'));
  for (const [x, z, yaw, paint] of ([[-5, 104, 30], [-5.6, 136, 170], [6, 148, 80], [5.4, 190, 10, 0x8a9a5a], [-6, 232, 100, 0x9a3a30], [5, 240, -30], [-4.5, 280, 15, 0xb9b4a6], [5.5, 298, 190], [-6, 330, 60, 0x3f5f86]] as [number, number, number, number?][])) b.at(x, Y, z, yaw, () => car(c, paint ?? 0, !paint));
  for (const [x, z, r] of [[-7, 148, 1.6], [7, 218, 2], [-2, 250, 2.4], [3, 345, 2.2]]) b.at(x, Y, z, 0, () => craterGlow(c, r));
  // Контактна мережа: пари дротів на розтяжках між будинками
  for (let z = 104; z < 340; z += 22) {
    const cut = z === 148 || z === 170; // біля воріт дроти обірвані
    if (cut) continue;
    b.box(0, Y + 6.9, z, 30, 0.03, 0.03, 0x23252a, { noAo: true });
    for (const x of [-2.6, -2, 2, 2.6]) {
      b.box(x, Y + 6.62, z, 0.1, 0.3, 0.1, 0x33383e);
      if (z + 22 !== 148 && b.chance(0.8)) b.box(x, Y + 6.6, z + 11, 0.03, 0.03, 22, 0x23252a, { noAo: true });
      else if (b.chance(0.6)) b.box(x, Y + 3.4, z + 2, 0.03, 0.03, 7.4, 0x23252a, { noAo: true, r: [62, b.r(-12, 12), 0] }); // звисає
    }
  }
  // Пекельні шипи пробивають бруківку
  for (const [x, z, h] of SPIKES) {
    b.put('cone', x, Y - 0.2, z, h * 0.34, h, h * 0.34, 0x3d1f2b, { r: [b.r(-16, 16), b.r(0, 360), b.r(-16, 16)] });
    for (let k = 0; k < 4; k++) b.put('cone', x + b.r(-0.8, 0.8), Y - 0.2, z + b.r(-0.8, 0.8), h * 0.16, h * b.r(0.25, 0.65), h * 0.16, 0x5a2a34, { r: [b.r(-34, 34), 0, b.r(-34, 34)] });
    for (let k = 0; k < 7; k++) b.put('rock', x + b.r(-1, 1), Y - 0.15, z + b.r(-1, 1), b.r(0.3, 0.8), b.r(0.2, 0.4), b.r(0.3, 0.8), 0x5c5650, { m: 'paving', r: [b.r(-24, 24), b.r(0, 360), 0] });
    b.put('ball', x, Y - 0.08, z, h * 0.42, 0.14, h * 0.42, 0xff4a12, { glow: true });
    b.solid(x, Y, z, h * 0.25, h, h * 0.25, 'prop');
  }
}

/** Круглий люк вентшахти, завжди відкритий: сюди виводить драбина з тунелю. */
function ventHatch(c: ZoneContext) {
  const { b } = c, { cx, r, z } = SHAFT, m = new THREE.Matrix4().setPosition(cx, Y, z);
  // Земля між квадратним вирізом і колом
  b.collide(holedPlate([-r, -r, r, r], r), m, 'world');
  b.raw(revolve([[r + 0.55, 0], [r + 0.5, 0.03], [r, 0.03]]), m, 0x8f8a84, { noAo: true });
  // Кільце: не дає випадково ступити в отвір, але його можна перестрибнути
  const ring = revolve([[r + 0.2, 0], [r + 0.2, 0.18], [r + 0.16, 0.22], [r + 0.02, 0.22], [r, 0.18], [r, 0]]);
  b.raw(ring, m, 0x59636e, { noAo: true });
  b.collide(revolve([[r + 0.2, 0], [r + 0.2, 0.52], [r, 0.52], [r, 0]]), m, 'prop'); // вище за видиме: інакше на бігу, надто з кришки, герой переступає
  // Чавунна кришка, відсунута вбік, лежить на землі
  b.at(cx - 1.25, Y, z - 2.25, 24, () => {
    b.put('cyl', 0, 0, 0, 2.3, 0.1, 2.3, 0x4a525b, { c: 'prop', noAo: true });
    b.put('torus', 0, 0.06, 0, 2.2, 0.3, 2.2, 0x6b7580, { noAo: true });
    b.put('torus', 0, 0.07, 0, 1.1, 0.2, 1.1, 0x6b7580, { noAo: true });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      b.box(Math.cos(a) * 0.79, 0.08, Math.sin(a) * 0.79, 0.4, 0.05, 0.09, 0x6b7580, { r: [0, (-a * 180) / Math.PI, 0], noAo: true });
    }
    b.at(0, 0.12, 0, 0, () => { b.sign('№ 7', 0, 0, 0, 0.8, 0.5, 0, { fg: '#e8d9b0', size: 190 }); }, [-90, 0]);
  });
  // Лампа на стінці шахти підсвічує отвір
  b.put('ball', cx + r - 0.1, Y - 0.6, z, 0.2, 0.2, 0.2, 0xffc070, { glow: true });
  c.light(cx, Y + 3.6, z, 0xffb060, 14, 12);
}

/** Невидимі стіни за суцільною забудовою, щоб ніхто не прослизнув на стиках. Бічні вулиці закриває sidestreets.ts. */
function bounds({ b }: ZoneContext) {
  b.solid(0, Y, 355, 160, 20, 4);
  for (const [s, end] of [[-1, 86], [1, 89]]) b.solid(s * 37.6, Y, (30 + end) / 2, 2, 20, end - 30);
  b.solid(0, Y, 36, 80, 20, 2);
}
