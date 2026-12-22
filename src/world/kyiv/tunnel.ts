import * as THREE from 'three';
import type { ZoneContext } from '../Zone';
import { holedPlate, revolve } from '../shapes';
import { objectMaterial } from '../../render/materials';
import { barrel, crate, rubble, sandbags } from '../props';
import { DOOR_RING, DOOR_Z, GROUND, RAIL_Y, RING, RINGS, SHAFT, tunnelX, tunnelZ } from './layout';

const R = 3.2, CY = 1.0, SEG = 16;
/** Профіль тюбінга: від правого краю підлоги через стелю до лівого. */
const A0 = -Math.asin((CY - RAIL_Y) / R), A1 = Math.PI - A0;
const ang = (i: number) => A0 + ((A1 - A0) * i) / SEG;

function strip(quads: THREE.Vector3[][]) {
  const g = new THREE.BufferGeometry(), p: number[] = [], ix: number[] = [];
  quads.forEach((q, i) => { q.forEach((v) => p.push(v.x, v.y, v.z)); ix.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3); });
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setIndex(ix);
  g.computeVertexNormals();
  return g;
}

export function buildTunnel(c: ZoneContext) {
  const { b } = c, I = new THREE.Matrix4();
  for (let i = 0; i < RINGS; i++) {
    const z0 = tunnelZ(i), z1 = tunnelZ(i + 1), x0 = tunnelX(z0), x1 = tunnelX(z1), zm = (z0 + z1) / 2;
    const walls: THREE.Vector3[][] = [], floor: THREE.Vector3[][] = [];
    for (let s = 0; s < SEG; s++) {
      const a = ang(s), a2 = ang(s + 1);
      if (i === DOOR_RING && Math.cos((a + a2) / 2) < -0.72) continue; // отвір під бічні двері
      const pt = (x: number, z: number, q: number) => new THREE.Vector3(x + Math.cos(q) * R, CY + Math.sin(q) * R, z);
      walls.push([pt(x0, z0, a), pt(x1, z1, a), pt(x1, z1, a2), pt(x0, z0, a2)]);
    }
    const hw = Math.cos(A0) * R + 0.05;
    floor.push([new THREE.Vector3(x0 - hw, RAIL_Y, z0), new THREE.Vector3(x1 - hw, RAIL_Y, z1), new THREE.Vector3(x1 + hw, RAIL_Y, z1), new THREE.Vector3(x0 + hw, RAIL_Y, z0)]);
    // Матриця з позицією потрібна лише для розкладки по ділянках
    const m = new THREE.Matrix4().setPosition(0, 0, zm), inv = new THREE.Vector3(0, 0, -zm);
    const wg = strip(walls).translate(inv.x, inv.y, inv.z), fg = strip(floor).translate(inv.x, inv.y, inv.z);
    b.raw(wg, m, i % 2 ? 0x6f6a5e : 0x66635a, { noAo: true, jit: 0.2 });
    b.raw(fg, m, 0x3d3733, { noAo: true });
    b.collide(wg, m, 'world');
    b.collide(fg, m, 'world');
    const yaw = (Math.atan2(x1 - x0, RING) * 180) / Math.PI;
    b.at((x0 + x1) / 2, 0, zm, yaw, () => {
      // Ребро тюбінга
      for (let s = 0; s < SEG; s += 1) {
        const q = (ang(s) + ang(s + 1)) / 2;
        if (i === 0 || (i === DOOR_RING && Math.cos(q) < -0.72)) continue;
        b.box(Math.cos(q) * (R - 0.08), CY + Math.sin(q) * (R - 0.08) - 0.12, -RING / 2, 0.92, 0.24, 0.3, 0x7d7666, { r: [0, 0, (q * 180) / Math.PI - 90], noAo: true, jit: 0.25 });
      }
      for (let k = 0; k < 3; k++) b.box(0, RAIL_Y, -1 + k, 2.2, 0.1, 0.26, 0x4c3a30, { jit: 0.3 });
      for (const s of [-0.75, 0.75]) b.box(s, RAIL_Y + 0.08, 0, 0.1, 0.14, RING + 0.05, 0x8e9298, { noAo: true });
      for (const y of [0.9, 1.2, 1.5]) b.box(Math.cos(Math.asin((y - CY) / R)) * (R - 0.12), y, 0, 0.08, 0.08, RING + 0.05, 0x23252a, { noAo: true });
      if (i % 7 === 3) lamp(c, i);
    });
  }
  details(c);
  ending(c);
}

function lamp(c: ZoneContext, i: number) {
  const { b } = c;
  const hell = i > 55 && i < 90, on = i % 3 !== 1 || i > 88;
  const color = i > 88 ? 0xffc070 : hell ? 0xff5a30 : i < 25 ? 0xffc070 : 0x9fe0b0;
  b.box(2.35, 2.75, 0, 0.3, 0.2, 0.9, on ? color : 0x4a4d4a, { glow: on, r: [0, 0, 40] });
  if (on) c.light(1.9, 2.5, 0, color, hell ? 24 : 30, 15, i % 2 ? 'broken' : undefined);
}

function details(c: ZoneContext) {
  const { b } = c;
  const on = (z: number, dx: number, yaw: number, fn: () => void) => b.at(tunnelX(z) + dx, RAIL_Y, z, yaw, fn);
  on(52, -1.4, 80, () => sandbags(c, 1.7, 3));
  on(53.5, 1.5, 95, () => sandbags(c, 1.6, 2));
  b.sign('ДАЛІ НЕБЕЗПЕЧНО', tunnelX(50) - 2.55, 1.6, 50, 2.4, 0.5, 90, { fg: '#e8503a', size: 52 });
  // Покинута дрезина
  on(96, 0.2, 8, () => {
    b.box(0, 0.45, 0, 1.9, 0.16, 3, 0x8a6038);
    for (const x of [-0.75, 0.75]) for (const z of [-1, 1]) b.put('cyl', x, 0.1, z, 0.55, 0.12, 0.55, 0x3a3d42, { r: [0, 0, 90] });
    b.box(0, 0.6, 0.3, 0.12, 1, 0.12, 0x8a4a2c);
    b.box(0, 1.55, 0.3, 0.1, 0.1, 1.5, 0x8a4a2c, { r: [14, 0, 0] });
    b.solid(0, 0, 0, 1.9, 1, 3, 'prop');
    crate(c, 0.4, 0.6, -0.8, 0.6, 20);
  });
  for (const [z, dx] of [[72, 1.5], [120, -1.5], [151, 1.4], [188, -1.3], [226, 1.5], [262, -1.4]] as const) on(z, dx, 0, () => rubble(c, 0, 0, 0, 1.1, 11, 0.8));
  on(138, -1.5, 0, () => { barrel(c, 0, 0, 0x5f7f52); barrel(c, 0.2, 0.8, 0x8a4a2c); });
  on(210, 1.6, 0, () => barrel(c, 0, 0, 0x8a4a2c, true));
  on(306, 1.6, 0, () => { crate(c, 0, 0, 0, 0.9, 14); crate(c, 0, 0, 1, 0.8, -20); });
  // Пекельні нарости
  for (let z = 196; z < 292; z += 5) on(z, b.pick([-2.1, 2.1]), b.r(0, 360), () => {
    for (let k = 0; k < 3; k++) b.put('cone', b.r(-0.4, 0.4), -0.1, b.r(-0.5, 0.5), b.r(0.2, 0.5), b.r(0.6, 1.7), b.r(0.2, 0.5), 0x4a2030, { r: [b.r(-18, 18), 0, b.r(-18, 18)] });
    b.put('ball', 0, 0.1, 0.2, 0.3, 0.35, 0.3, 0xff5a1e, { glow: true });
  });
  // Завал у кінці
  const zEnd = tunnelZ(RINGS) - 4;
  b.at(tunnelX(zEnd), RAIL_Y, zEnd + 1, 0, () => {
    rubble(c, 0, 0, 1, 2.8, 60, 4, false);
    b.put('rbox', 0, -0.3, 3, 7, 6, 3, 0x4b4440, { c: 'world' });
    b.solid(0, 0, 1.2, 6, 5, 2);
  });
}

/** Бічні двері, службовий коридор і драбина нагору. */
function ending(c: ZoneContext) {
  const { b, game } = c;
  const tx = tunnelX(DOOR_Z), wall = tx - 2.75, W = 0x7d7a70, y = RAIL_Y;
  const roomL = SHAFT.x - 0.7, ceil = 2.1;
  // Стіна з прорізом
  for (const s of [-1, 1]) b.box(wall, y, DOOR_Z + s * 1.25, 0.4, 4.6, 1.1, W, { c: 'world' });
  b.box(wall, y + 2.3, DOOR_Z, 0.4, 2.4, 1.5, W, { c: 'world' });
  for (const s of [-1, 1]) b.box(wall + 0.22, y, DOOR_Z + s * 0.78, 0.12, 2.3, 0.14, 0xd8b12c);
  b.box(wall + 0.22, y + 2.3, DOOR_Z, 0.12, 0.14, 1.7, 0xd8b12c);
  // Коробка приміщення
  const len = wall - roomL, mid = (wall + roomL) / 2;
  b.box(mid, y - 0.3, DOOR_Z, len + 1.4, 0.3, 4, 0x55504a, { c: 'world' });
  for (const s of [-1, 1]) b.box(mid, y, DOOR_Z + s * 1.75, len + 0.4, 4.2, 0.5, W, { c: 'world' });
  b.box(roomL - 0.2, y, DOOR_Z, 0.5, 4.2, 4, W, { c: 'world', noAo: true });
  // Стеля з круглим отвором і стовбур шахти з бетонних кілець
  const { cx, r } = SHAFT;
  const plate = holedPlate([roomL - 0.2 - cx, -2, wall - cx, 2], r, true), pm = new THREE.Matrix4().setPosition(cx, ceil, DOOR_Z);
  b.raw(plate, pm, W, { noAo: true });
  b.collide(plate, pm, 'world');
  const rings = 12, rh = (GROUND - ceil) / rings;
  for (let i = 0; i < rings; i++) {
    // Під люком кільця закіптюжені: згори шахта видається глибокою
    const color = i === rings - 1 ? 0x5a5450 : i === rings - 2 ? 0x2c292b : i >= rings - 4 ? 0x171618 : i === rings - 5 ? 0x2c292b : i % 2 ? W : 0x706d64;
    b.raw(revolve([[r, rh], [r, 0.05], [r - 0.03, 0.04], [r - 0.03, 0]]), new THREE.Matrix4().setPosition(cx, ceil + i * rh, DOOR_Z), color, { noAo: true });
  }
  b.collide(revolve([[r, GROUND - ceil], [r, 0]]), pm, 'world');
  for (let h = y + 0.3; h < GROUND; h += 0.38) b.put('cyl', SHAFT.x - 0.42, h - 0.35, DOOR_Z, 0.06, 0.7, 0.06, 0xd8b12c, { r: [90, 0, 0] });
  for (const s of [-0.36, 0.36]) b.box(SHAFT.x - 0.42, y, DOOR_Z + s, 0.08, GROUND - y + 0.15, 0.08, 0xb5852e, { noAo: true });
  for (const h of [1.2, 6, 11]) {
    b.box(cx + r - 0.06, h, DOOR_Z, 0.12, 0.3, 0.2, 0xff6a4a, { glow: true });
    c.light(cx + r - 0.45, h, DOOR_Z, 0xff8a60, 14, 8);
  }
  c.light(wall - 1.4, 1.6, DOOR_Z, 0xffc070, 18, 9);
  b.put('ball', wall - 1.4, 1.75, DOOR_Z, 0.22, 0.22, 0.22, 0xffc070, { glow: true });
  crate(c, 6.8, y, DOOR_Z + 1, 0.8, 10);
  b.sign('ВЕНТШАХТА\nВИХІД', wall + 0.23, 1.85, DOOR_Z + 1.25, 0.95, 0.5, 90, { w: 384, h: 200, bg: '#1f4a36', fg: '#ffffff', size: 52, rust: true });

  // Двері
  const door = new THREE.Group();
  const mat = objectMaterial(0x7a5a48, 'enamel');
  const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.28, 1.46), mat);
  leaf.position.set(0, 1.14, -0.73);
  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 1.2), objectMaterial(0xd8b12c, 'enamel'));
  bar.position.set(0, 1.1, -0.73);
  door.add(leaf, bar);
  door.position.set(wall, y, DOOR_Z + 0.73);
  c.root.add(door);
  const col = c.door([wall, y + 1.2, DOOR_Z], [0.3, 2.4, 1.5]);
  let open = false;
  c.interact({
    pos: new THREE.Vector3(wall, y, DOOR_Z), radius: 2.2, label: 'Відчинити двері', enabled: () => !open,
    act: () => { open = true; col.enabled = false; game.audio.play('door'); },
  });
  c.onUpdate((dt) => { if (open && door.rotation.y > -1.75) door.rotation.y -= dt * 1.9; });

  const ladder = {
    x: SHAFT.x, z: DOOR_Z, bottom: y, top: GROUND, yaw: -Math.PI / 2,
    exitTop: new THREE.Vector3(cx + r + 0.8, GROUND + 0.05, DOOR_Z), exitBottom: new THREE.Vector3(SHAFT.x + 1, y + 0.05, DOOR_Z),
  };
  c.interact({ pos: new THREE.Vector3(SHAFT.x, y, DOOR_Z), radius: 1.6, label: 'Лізти драбиною нагору', act: (g) => g.player.startClimb(ladder, false) });
  c.interact({ pos: new THREE.Vector3(cx, GROUND, DOOR_Z), radius: 2.4, label: 'Спуститися в люк', act: (g) => g.player.startClimb(ladder, true) });
}
