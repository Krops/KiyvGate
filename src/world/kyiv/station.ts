import * as THREE from 'three';
import type { ZoneContext } from '../Zone';
import { barrel, bed, crate, hedgehog, rubble, sandbags, table, tent, wagon } from '../props';
import { GROUND, HALL, PLAT_OUT, RAIL_Y, ST_Z0, ST_Z1, TRACK_X, WALL_X } from './layout';

const MARBLE = 0xd8ccb4, MARBLE2 = 0xc4b498, DARK = 0x57463f, GOLD = 0xe0a63a, GRANITE = 0x857c74, GRANITE2 = 0x6a625d, ROCK = 0x4b4440;

/** Склепіння з плоских сегментів. skip дозволяє зробити пролом. */
function vault(c: ZoneContext, x: number, y: number, rx: number, ry: number, z0: number, z1: number, step: number, color: (i: number, k: number) => number, skip?: (i: number, z: number) => boolean) {
  const { b } = c, N = 10;
  let k = 0;
  for (let z = z0; z < z1 - 0.01; z += step, k++) {
    for (let i = 0; i < N; i++) {
      const a0 = (i / N) * Math.PI, a1 = ((i + 1) / N) * Math.PI;
      const x0 = Math.cos(a0) * rx, y0 = Math.sin(a0) * ry, x1 = Math.cos(a1) * rx, y1 = Math.sin(a1) * ry;
      if (skip?.(i, z)) continue;
      const len = Math.hypot(x1 - x0, y1 - y0), ang = (Math.atan2(y0 - y1, x0 - x1) * 180) / Math.PI;
      b.box(x + (x0 + x1) / 2, y + (y0 + y1) / 2 - 0.1, z + step / 2, len + 0.08, 0.35, step, color(i, k), { r: [0, 0, ang], c: 'world', noAo: true, jit: 0.07 });
    }
  }
}

export function buildStation(c: ZoneContext) {
  const { b } = c;
  floors(c);
  structure(c);
  stairs(c);
  life(c);
  // Колії і вагони
  for (const s of [-1, 1]) rails(c, s * TRACK_X, ST_Z0, ST_Z1);
  // Праворуч: вагон затуляє південний тунель.
  b.at(TRACK_X, RAIL_Y, -24, 0, () => wagon(c, 17, { lit: 0.25 }));
  // Ліворуч: потяг, у якому тепер живуть люди.
  b.at(-TRACK_X, RAIL_Y, -11, 0, () => wagon(c, 19, { lit: 0.75 }));
  b.at(-TRACK_X, RAIL_Y, 8.8, 0, () => wagon(c, 19, { lit: 0.6 }));
  b.at(-TRACK_X - 0.2, RAIL_Y - 0.1, 25, 4, () => wagon(c, 12, { burnt: true }));
}

export function rails(c: ZoneContext, x: number, z0: number, z1: number) {
  const { b } = c;
  for (let z = z0 + 0.4; z < z1; z += 0.9) b.box(x, RAIL_Y, z, 2.3, 0.1, 0.26, 0x4c3a30, { jit: 0.3 });
  for (const s of [-0.75, 0.75]) b.box(x + s, RAIL_Y + 0.08, (z0 + z1) / 2, 0.1, 0.14, z1 - z0, 0x9aa0a6, { noAo: true });
}

function floors(c: ZoneContext) {
  const { b } = c;
  // Центральний зал: шахова плитка з темною смугою
  for (let z = ST_Z0; z < ST_Z1; z += 1.5) for (let x = -HALL; x < HALL; x += 1.6) {
    const i = Math.round((z - ST_Z0) / 1.5) + Math.round((x + HALL) / 1.6);
    b.box(x + 0.8, -0.3, z + 0.75, 1.58, 0.3, 1.48, i % 2 ? GRANITE : GRANITE2, { noAo: true, jit: 0.16 });
  }
  for (const s of [-1, 1]) {
    const end = s > 0 ? 25 : ST_Z1;
    for (let z = ST_Z0; z < end; z += 1.5) {
      const d = Math.min(1.5, end - z);
      b.box(s * 5, -0.3, z + d / 2, 2, 0.3, d - 0.02, GRANITE2, { noAo: true });
      b.box(s * 7.35, -0.3, z + d / 2, 2.7, 0.3, d - 0.02, GRANITE, { noAo: true, jit: 0.16 });
      b.box(s * 9, -0.3, z + d / 2, 0.6, 0.31, d - 0.02, 0xd9b23a, { noAo: true });
    }
    b.box(s * (PLAT_OUT - 0.15), RAIL_Y, (ST_Z0 + end) / 2, 0.3, 0.8, end - ST_Z0, 0x3c3836);
    b.box(s * 11.35, RAIL_Y - 0.3, 0, 4.2, 0.3, 60, 0x3a3532, { noAo: true });
  }
  b.solid(0, -2, 0, 12, 2, 60);                                        // зал
  b.solid(-7.65, -2, 0, 3.3, 2, 60);                                   // ліва платформа
  b.solid(7.65, -2, -2.5, 3.3, 2, 55);                                 // права платформа
  for (const s of [-1, 1]) b.solid(s * 11.35, RAIL_Y - 1, 0, 4.3, 1, 60);
  // Спуск на колію в кінці правої платформи
  for (let i = 0; i < 6; i++) b.box(7.65, RAIL_Y - 0.2, 25 + i * 0.5 + 0.25, 3.3, 0.2 - RAIL_Y - (i + 1) * 0.183, 0.5, i % 2 ? GRANITE : GRANITE2);
  b.solid(7.65, RAIL_Y, 26.5, 3.3, 1.1, 3, 'prop', [0, 180, 0], 'wedge');
  b.solid(7.65, RAIL_Y - 1, 28, 3.3, 1, 5);
  b.box(7.65, RAIL_Y - 0.3, 29, 3.3, 0.3, 2.2, 0x3a3532);
  b.sign('⚠ ТУНЕЛЬ', 5.97, 1.9, 27, 2, 0.5, 90, { bg: '#d8b12c', fg: '#1c1c20', size: 84, rust: true });
}

function structure(c: ZoneContext) {
  const { b } = c;
  const broken = (z: number) => z >= -18 && z < -9;
  vault(c, 0, 3.5, 4.5, 2.7, ST_Z0, ST_Z1, 3, (i, k) => (k % 2 ? 0xcabd9f : i === 4 || i === 5 ? 0xb9a883 : 0xd9cfb6), (i, z) => broken(z) && i >= 3 && i <= 7);
  for (const s of [-1, 1]) vault(c, s * 9.7, 3.1, 4.2, 2.3, ST_Z0, ST_Z1, 3, (i, k) => (k % 2 ? 0x9fae9d : 0xb4bfa9), (i, z) => s < 0 && z >= -24 && z < -18 && i > 3 && i < 7);
  for (let z = ST_Z0 + 3; z < ST_Z1; z += 6) {
    vaultRib(c, z);
  }
  // Породa над проломами
  b.put('rbox', 0, 6.6, -13.5, 9, 2.5, 11, ROCK, { c: 'world' });
  for (let i = 0; i < 22; i++) b.put('rock', b.r(-3, 3), b.r(5, 6.6), b.r(-18, -9), b.r(1, 2.4), b.r(0.8, 2), b.r(1, 2.4), b.pick([ROCK, 0x5c524c, 0x3d3836]), { r: [b.r(0, 90), b.r(0, 360), 0] });
  for (let i = 0; i < 7; i++) b.put('cyl', b.r(-2.6, 2.6), b.r(3.8, 4.8), b.r(-17, -10), 0.06, b.r(1.4, 2.8), 0.06, 0x8a4a2c, { r: [b.r(-35, 35), 0, b.r(-35, 35)] });
  b.put('rbox', -9.7, 5.4, -21, 7, 2, 7, ROCK, { c: 'world' });
  rubble(c, 0.6, 0, -13.5, 3, 46, 1.9);
  rubble(c, -7.6, 0, -21, 1.9, 24, 1.3);
  rubble(c, 2.6, 0, 8.5, 0.9, 9, 0.4, false);

  // Пілони: 3 м камінь, 3 м арка
  for (let k = 0; k < 10; k++) {
    const z = ST_Z0 + 1.5 + k * 6;
    for (const s of [-1, 1]) {
      const ruined = (s < 0 && k === 2) || (s > 0 && k === 3);
      const h = ruined ? 1.7 : 3.6;
      b.at(s * 5, 0, z, 0, () => {
        b.box(0, 0, 0, 1.9, h, 3, MARBLE, { c: 'world' });
        b.box(0, 0, 0, 2.04, 0.45, 3.1, DARK);
        if (ruined) { for (let i = 0; i < 9; i++) b.put('rock', b.r(-0.8, 0.8), h - 0.3 + b.r(0, 0.5), b.r(-1.3, 1.3), 0.9, 0.7, 0.9, MARBLE2, { r: [b.r(0, 60), b.r(0, 360), 0] }); return; }
        b.box(0, 3.1, 0, 2.04, 0.28, 3.1, GOLD);
        for (const e of [-1, 1]) b.box(0, 0.45, e * 1.42, 2, 2.65, 0.14, MARBLE2);
        for (const f of [-1, 1]) mosaic(c, f * 0.97, 1.15, f);
      });
    }
  }
  for (const s of [-1, 1]) {
    for (let k = 0; k < 10; k++) {
      const z = ST_Z0 + 4.5 + k * 6;
      b.box(s * 5, 2.95, z, 1.9, 0.75, 3, MARBLE, { c: 'world' });
      for (const e of [-1, 1]) b.box(s * 5, 2.35, z + e * 1.25, 1.88, 0.9, 0.5, MARBLE, { r: [e * -45, 0, 0] });
    }
    b.box(s * 5, 3.6, 0, 1.6, 3.2, 60, 0x8f8470, { c: 'world', noAo: true });
    // Колійна стіна
    b.box(s * (WALL_X + 0.25), RAIL_Y - 0.2, 0, 0.5, 5, 60, 0x8f9c90, { c: 'world', noAo: true });
    for (let z = -28.5; z < 30; z += 3) {
      b.box(s * (WALL_X - 0.04), RAIL_Y, z, 0.12, 1.4, 2.9, 0x5e4a42, { jit: 0.25 });
      b.box(s * (WALL_X - 0.05), 0.3, z, 0.12, 0.12, 3, GOLD, { noAo: true });
    }
    for (const z of [-15, 3, 18]) b.sign('ЗОЛОТІ ВОРОТА', s * (WALL_X - 0.12), 1.5, z, 7, 0.8, s * -90, { bg: '#3d2f2a', fg: '#e7b548', size: 48, rust: true });
  }
  // Торець станції: гермоворота
  b.box(0, 0, ST_Z0 - 0.4, 12, 7, 0.8, 0x6a6560, { c: 'world' });
  b.put('rbox', 0, 0.1, ST_Z0 + 0.1, 5.4, 4.2, 0.5, 0x59636e);
  for (const r of [35, -35]) b.box(0, 2.0, ST_Z0 + 0.4, 5.6, 0.34, 0.16, 0xa3552e, { r: [0, 0, r] });
  b.put('torus', 0, 1.75, ST_Z0 + 0.55, 1.3, 0.8, 1.3, GOLD, { r: [90, 0, 0] });
  b.sign('ГЕРМОВОРОТА · НЕ ВІДЧИНЯТИ', 0, 4.75, ST_Z0 + 0.06, 5, 0.6, 0, { bg: '#8c2a1e', fg: '#fff0d8', size: 36, rust: true });
  for (const s of [-1, 1]) {
    // Портали тунелів: у торцях стіна над колією, під нею прохід
    for (const e of [-1, 1]) {
      const z = e * 30.4;
      b.box(s * 7.6, RAIL_Y, z, 3.4, 7, 0.8, 0x75706a, { c: 'world' });
      b.box(s * 11.5, 3.1, z, 4.6, 3, 0.8, 0x75706a, { c: 'world' });
      b.box(s * 13.6, RAIL_Y, z, 0.6, 5, 0.8, 0x75706a, { c: 'world' });
      b.box(s * 11.35, 2.85, z - e * 0.45, 4.3, 0.3, 0.14, 0xd8b12c);
      if (!(s > 0 && e > 0)) {
        b.box(s * 11.35, RAIL_Y, e * 31.6, 5, 5, 1, 0x17171a, { c: 'world' });
        rubble(c, s * 11.35, RAIL_Y, e * 29.6, 1.9, 22, 2.2);
      }
    }
  }
  b.sign('→ ПІВНІЧНИЙ ТУНЕЛЬ · 300 м', 11.35, 3.75, 29.95, 4, 0.5, 180, { bg: '#1f4a36', fg: '#ffffff', size: 36, rust: true });

  // Люстри
  for (const [z, state] of [[-24, 2], [-6, 1], [3, 2], [12, 2], [21, 2]] as const) chandelier(c, z, state);
  for (const z of [-20, -4, 10, 22]) for (const s of [-1, 1]) {
    const on = !(s < 0 && z === -20);
    b.box(s * 9.6, 5.0, z, 0.3, 0.14, 2.6, on ? 0xbfe8d8 : 0x55605c, { glow: on });
    if (on) c.light(s * 9.4, 4.4, z, 0x9fe0cc, 22, 13, z === -4 ? 'broken' : undefined);
  }
}

function vaultRib({ b }: ZoneContext, z: number) {
  if (z > -19 && z < -8) return;
  const N = 10;
  for (let i = 0; i < N; i++) {
    const a = ((i + 0.5) / N) * Math.PI;
    b.box(Math.cos(a) * 4.3, 3.35 + Math.sin(a) * 2.5, z, 1.28, 0.3, 0.4, GOLD, { r: [0, 0, (Math.atan2(Math.sin(a) / 2.5, Math.cos(a) / 4.3) * 180) / Math.PI - 90], noAo: true });
  }
}

/** Мозаїка у дусі князівського Києва: золоте тло, кольорові смальти. */
function mosaic({ b }: ZoneContext, x: number, y: number, face: number) {
  const pal = [0x2f7d8c, 0xb23a2a, 0x2c5aa0, 0xe8d9b0, 0x3c8a4c];
  const main = b.pick(pal), alt = b.pick(pal);
  b.box(x, y - 0.08, 0, 0.08, 1.72, 1.5, DARK);
  for (let r = 0; r < 8; r++) for (let q = 0; q < 7; q++) {
    if (b.chance(0.12)) continue; // відпалі шматочки
    const dx = Math.abs(q - 3), dy = Math.abs(r - 3.5);
    const color = dx + dy < 1.6 ? alt : Math.abs(dx + dy - 3) < 0.6 ? main : dy > 3 && q % 2 ? alt : GOLD;
    b.box(x + face * 0.05, y + r * 0.195, (q - 3) * 0.195, 0.05, 0.17, 0.17, color, { noAo: true, jit: 0.4 });
  }
}

function chandelier(c: ZoneContext, z: number, state: 0 | 1 | 2) {
  const { b } = c;
  const draw = () => {
    b.put('torus', 0, 0, 0, 1.9, 0.5, 1.9, 0xb5852e);
    b.put('torus', 0, 0.3, 0, 1, 0.4, 1, 0xb5852e);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * 6.283;
      b.box(Math.cos(a) * 0.5, 0.18, Math.sin(a) * 0.5, 0.9, 0.06, 0.06, 0xb5852e, { r: [0, (-a * 180) / Math.PI, 10] });
      b.put('cyl', Math.cos(a) * 0.95, 0.12, Math.sin(a) * 0.95, 0.13, 0.36, 0.13, state === 2 && b.chance(0.8) ? 0xffcf7a : 0x8d8468, { glow: state === 2 });
    }
  };
  if (state === 1) { b.at(-1.6, 0.35, z, 30, draw, [8, 28]); return; } // впала
  b.at(0, 4.6, z, 0, draw);
  b.put('cyl', 0, 4.7, z, 0.05, 1.5, 0.05, 0x6b4e1e);
  c.light(0, 4.1, z, 0xffb468, 25, 15, z === 3 ? 'broken' : undefined);
}

/** Сходи на поверхню: два марші з площадкою, обабіч мертві ескалатори. */
function stairs(c: ZoneContext) {
  const { b } = c;
  const flights = [{ z0: 30, y0: 0 }, { z0: 45, y0: 7 }];
  for (const { z0, y0 } of flights) {
    for (let i = 0; i < 28; i++) {
      const y = y0 + (i + 0.6) * 0.25, z = z0 + ((i + 0.5) * 12) / 28;
      b.box(0, y - 0.5, z, 3.3, 0.5, 12 / 28, i % 2 ? 0x9a9087 : 0x857c74, { noAo: true });
      b.box(0, y - 0.03, z - 0.2, 3.3, 0.05, 0.06, 0xd9b23a, { noAo: true });
      for (const s of [-1, 1]) b.box(s * 2.75, y - 0.5, z, 1.5, 0.5, 12 / 28, i % 2 ? 0x3c4046 : 0x52585f, { noAo: true });
    }
    b.solid(0, y0, z0 + 6, 8, 7, 12, 'world', [0, 0, 0], 'wedge');
    c.game.collision.flights.push({ x: 3.5, z: z0, y: y0, count: 28, run: 12 / 28, rise: 0.25, lift: 0.6 });
    const ang = (-Math.atan2(7, 12) * 180) / Math.PI, len = Math.hypot(7, 12);
    for (const x of [-1.8, 1.8, -3.7, 3.7]) {
      b.box(x, y0 + 3.5 - 0.05, z0 + 6, 0.24, 0.9, len, 0x6b4a34, { r: [ang, 0, 0], c: 'prop', noAo: true });
      b.box(x, y0 + 3.5 + 0.88, z0 + 6, 0.3, 0.12, len, 0x22242a, { r: [ang, 0, 0], noAo: true });
    }
  }
  // Похила стеля над маршами
  const tilt = (-Math.atan2(7, 12) * 180) / Math.PI;
  b.box(0, 7.6, 36, 8.4, 0.4, 15, 0xbfb296, { r: [tilt, 0, 0], c: 'world', noAo: true });
  b.box(0, 11.1, 43.5, 8.4, 0.4, 3.4, 0xbfb296, { c: 'world', noAo: true });
  b.box(0, 12.3, 47.1, 8.4, 0.4, 5.4, 0xbfb296, { r: [tilt, 0, 0], c: 'world', noAo: true });
  b.box(0, 6.7, 43.5, 8, 0.3, 3, GRANITE, { c: 'world' });
  b.solid(0, 5, 43.5, 8, 1.8, 3);
  for (const s of [-1, 1]) {
    b.box(s * 4.25, -0.3, 44, 0.5, GROUND + 0.2, 28, 0xb3a68b, { c: 'world', noAo: true });
    for (let i = 0; i < 9; i++) {
      const z = 32 + i * 2.7, y = i < 4 ? ((z - 30) / 12) * 7 : i < 5 ? 7 : 7 + ((z - 45) / 12) * 7;
      if (b.chance(0.75)) b.box(s * 3.98, y + 1.5, z, 0.06, 1.1, 0.8, b.pick([0xb5432e, 0x2f6a8c, 0xd8b14a, 0xe6dcc0]), { r: [b.r(-6, 6), 0, 0], jit: 0.3 });
    }
  }
  b.box(0, 4.2, 29.9, 9, 4, 0.5, 0xb3a68b, { c: 'world' });
  for (const [y, z] of [[3.9, 34], [8.6, 40], [10.2, 44]] as const) {
    b.put('cyl', 3.75, y, z, 0.3, 0.3, 0.3, 0xffb867, { glow: true });
    c.light(2.2, y + 0.1, z, 0xffa850, 15, 12, z === 40 ? 'broken' : undefined);
  }
  b.sign('ВИХІД У МІСТО ↑', 0, 5.15, 29.5, 4.4, 0.66, 180, { bg: '#1f4a36', fg: '#ffffff', size: 50, rust: true });
  rubble(c, -2.8, 7, 44, 0.9, 10, 0.6, false);
}

function life(c: ZoneContext) {
  const { b } = c;
  // Вогнище: точка відпочинку
  barrel(c, 2.3, 18.6, 0x8a4a2c, true);
  c.interact({ pos: new THREE.Vector3(2.3, 0, 18.6), radius: 2, label: 'Перепочити біля вогню', act: (g) => g.rest() });
  for (const [x, z, y] of [[1, 17.3, 30], [3.1, 17, -20], [0.9, 19.8, 130]] as const) b.at(x, 0, z, y, () => { b.box(0, 0, 0, 0.9, 0.42, 0.42, 0x8a6038, { c: 'prop' }); });

  b.at(-7.4, 0, 14.5, 90, () => tent(c, 0x4e7a5a));
  b.at(-7.4, 0, 5, 80, () => tent(c, 0x8a5a3c));
  b.at(7.4, 0, 1, -90, () => tent(c, 0x44688c));
  b.at(7.2, 0, -6, 0, () => bed(c, 0x9a3f36));
  b.at(7.2, 0, -10, 4, () => bed(c, 0x3f6a9a));
  b.at(-2.7, 0, 9.5, 90, () => table(c));
  b.at(7.4, 0, 12.5, 0, () => table(c));
  crate(c, -3.2, 0, 14.4, 0.9, 12); crate(c, -3.3, 0, 15.5, 0.7, -8); crate(c, -3.2, 0.9, 14.4, 0.6, 40);
  crate(c, 7, 0, 20.5, 1, 5); crate(c, 8, 0, 21.2, 0.8, 35); crate(c, 3.3, 0, -3, 0.9, 20);
  barrel(c, -3.4, 20.4, 0x3f6a8c); barrel(c, -3.3, 21.2, 0x5f7f52); barrel(c, 8.4, 5.2, 0x8a4a2c);
  // Грибна ферма
  for (const z of [-2, -4.2]) b.at(-7.4, 0, z, 0, () => {
    b.box(0, 0, 0, 2, 0.5, 1.6, 0x6b4a34, { c: 'prop' });
    b.box(0, 0.45, 0, 1.8, 0.1, 1.4, 0x3a2a20);
    for (let i = 0; i < 12; i++) {
      const x = b.r(-0.8, 0.8), zz = b.r(-0.55, 0.55), h = b.r(0.12, 0.3);
      b.put('cyl', x, 0.5, zz, 0.06, h, 0.06, 0xe8dcc0);
      const glow = b.chance(0.4);
      b.put('ball', x, 0.44 + h, zz, 0.24, 0.16, 0.24, glow ? 0x6affc8 : 0xc46a4a, { glow });
    }
  });
  c.light(-7.4, 1.6, -3, 0x5affc0, 12, 7);
  // Гірлянда над залом
  for (const z of [6, 15, 24]) for (let i = 0; i <= 12; i++) {
    const t = i / 12, x = -3.9 + t * 7.8, y = 3.5 - Math.sin(t * Math.PI) * 0.6;
    b.put('ball', x, y, z, 0.12, 0.15, 0.12, i % 3 === 0 ? 0xffd27a : i % 3 === 1 ? 0xff8a4a : 0x8adfff, { glow: true });
    if (i < 12) b.box(x + 0.32, y + 0.1, z, 0.68, 0.02, 0.02, 0x222222, { r: [0, 0, Math.cos(t * Math.PI) * -14] });
  }
  // Білизна на мотузці
  b.box(0, 2.9, -2, 8, 0.02, 0.02, 0x222222);
  for (let i = 0; i < 6; i++) b.box(-2.8 + i * 1.1, 2.15, -2, 0.66, 0.76, 0.03, b.pick([0xb9a98c, 0x7a8ea0, 0xa35a4a, 0x6f8a5c]), { r: [b.r(-5, 5), 0, b.r(-4, 4)] });
  // Внутрішня барикада біля сходів
  b.at(-2.8, 0, 28.6, 0, () => sandbags(c, 2, 3));
  b.at(2.9, 0, 28.6, 0, () => sandbags(c, 1.9, 3));
  b.at(7.4, RAIL_Y, 29, 20, () => hedgehog(c, 0.7));
  b.sign('ТУТ ЖИВУТЬ ЛЮДИ', -3.99, 3.3, 22.5, 2.6, 0.5, 90, { fg: '#f3e6c4', size: 48 });
  b.sign('СТОРОЖОВИЙ ПОСТ', 3.9, 2.35, 25.5, 2.3, 0.44, -90, { bg: '#8c2a1e', fg: '#fff0d8', size: 46, rust: true });
}

/** Вестибюль над сходами: руїна з великою літерою «М». */
export function buildVestibule(c: ZoneContext) {
  const { b } = c, Y = GROUND, W = 0xb8a88a;
  for (const s of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const z = 48 + i * 2.6, h = [4.2, 4.2, s > 0 ? 3.1 : 4.2, s > 0 ? 1.8 : 3.6, s > 0 ? 1.1 : 2.8][i];
      b.box(s * 5.2, Y, z, 0.8, h, 2.6, W, { c: 'world' });
      b.box(s * 5.2, Y, z, 0.9, 0.5, 2.64, 0x6b5a50);
      if (i < 4) b.box(s * 4.78, Y + 1.2, z, 0.08, 1.3, 1.1, GOLD, { jit: 0.3 });
    }
    b.box(s * 4.35, Y, 53, 0.25, 1, 8.5, 0x4d5560, { c: 'prop' });
  }
  b.box(0, Y, 46.6, 11.2, 4.2, 0.8, W, { c: 'world' });
  b.box(0, Y + 4.2, 50.5, 11.4, 0.5, 8.6, 0x7d7468, { c: 'world' });
  for (let i = 0; i < 9; i++) b.box(b.r(-5, 5), Y + 4.0, 54.8 + b.r(0, 0.9), b.r(0.6, 1.6), 0.45, b.r(0.8, 2), 0x7d7468, { r: [b.r(-14, 14), b.r(-30, 30), b.r(-8, 8)] });
  for (let i = 0; i < 8; i++) b.put('cyl', b.r(-5, 5), Y + 4.1, 55.6, 0.05, 1.5, 0.05, 0x8a4a2c, { r: [80 + b.r(-20, 20), b.r(-20, 20), 0] });
  // Літера М на щоглі
  b.at(-7.6, Y, 61.5, 14, () => {
    b.put('cyl', 0, 0, 0, 0.3, 6.4, 0.3, 0x4d5560);
    b.put('rbox', 0, 5.4, 0, 2.5, 2.5, 0.4, 0x1f6a44);
    b.sign('М', 0, 6.65, 0.22, 2.1, 2.1, 0, { h: 512, fg: '#ffffff', size: 440, glow: 1.5 });
    b.sign('М', 0, 6.65, -0.22, 2.1, 2.1, 180, { h: 512, fg: '#ffffff', size: 440, glow: 1.5 });
    b.solid(0, 0, 0, 0.4, 6, 0.4, 'prop');
    c.light(0, 5.6, 1.6, 0x7affb0, 26, 12, 'broken');
  }, [0, -5]);
  b.sign('СТАНЦІЯ МЕТРО «ЗОЛОТІ ВОРОТА»', 0, Y + 3.5, 54.95, 7.6, 0.62, 0, { bg: '#3d2f2a', fg: '#e7b548', size: 27, rust: true });
  c.light(0, Y + 3.3, 52, 0xffb060, 30, 13);
  b.put('ball', 0, Y + 3.8, 52, 0.4, 0.3, 0.4, 0xffc070, { glow: true });
  rubble(c, 4, Y, 59.8, 1.5, 18, 0.9);
}
