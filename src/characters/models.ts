import * as THREE from 'three';
import { eyes } from './eyes';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { characterMaterial, glowMaterial, setKind } from '../render/materials';
import { RigBuilder, HUMAN, type PartOpts, type Rig, type RigDims } from './Rig';
import { box, cone, crag, cyl, drape, edgeGeo, flare, hex, hornGeo, plateGeo, rbox, ring, rivetGeo, sphere, taper, torus, trident } from './shapes';

const D = Math.PI / 180;
/** Жорсткий предмет (зброя, щит) з примітивів. */
export interface PropPart extends PartOpts { geo: THREE.BufferGeometry; color: number }
export function makeProp(parts: PropPart[]) {
  const group = new THREE.Group();
  const make = (glow: boolean) => {
    const list = parts.filter((p) => !!p.glow === glow).map((p) => {
      const g = p.geo.index ? p.geo.toNonIndexed() : p.geo.clone();
      g.deleteAttribute('uv');
      const r = p.rot ?? [0, 0, 0], s = p.scale ?? 1;
      g.applyMatrix4(new THREE.Matrix4().compose(
        new THREE.Vector3(...(p.pos ?? [0, 0, 0])),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0] * D, r[1] * D, r[2] * D)),
        typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s)));
      const c = new THREE.Color(p.color), n = g.attributes.position.count, col = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      if (!glow) setKind(g, p.m ?? 'plain');
      return g;
    });
    if (!list.length) return;
    const m = new THREE.Mesh(mergeGeometries(list)!, glow ? glowMaterial(2) : characterMaterial());
    m.castShadow = !glow;
    group.add(m);
  };
  make(false);
  make(true);
  return group;
}

const STEEL = 0x8fa3b8, DARK = 0x3a424c, BRASS = 0xc99b4a, LEATHER = 0x6b4630;

export interface WeaponModel { group: THREE.Group; base: THREE.Object3D; tip: THREE.Object3D }
function blade(parts: PropPart[], from: number, to: number): WeaponModel {
  const group = makeProp(parts);
  const base = new THREE.Object3D(), tip = new THREE.Object3D();
  base.position.z = from;
  tip.position.z = to;
  group.add(base, tip);
  group.position.y = -0.05;
  return { group, base, tip };
}

/** Клинок: видавлений силует із гострими кромками, вістря у +Z. */
function bladeGeo(half: [number, number][], thick: number) {
  const pts = [...half, ...[...half].reverse().map(([z, w]): [number, number] => [z, -w])].map(([z, w]) => new THREE.Vector2(w, z));
  return new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: 0.001, bevelEnabled: true, bevelThickness: thick, bevelSize: thick * 1.6, bevelSegments: 1 }).rotateX(Math.PI / 2).rotateZ(Math.PI / 2);
}
const wrap = (from: number, n: number, r: number): PropPart[] => Array.from({ length: n }, (_, i) => ({ geo: torus, color: LEATHER, pos: [0, 0, from + i * 0.026] as [number, number, number], scale: [r, r, r * 0.55] as [number, number, number], m: 'leather' as const }));

export const buildSword = () => blade([
  { geo: cyl, color: 0x2a1c14, rot: [90, 0, 0], scale: [0.022, 0.24, 0.022], m: 'leather' },
  ...wrap(-0.1, 8, 0.024),
  { geo: hex, color: BRASS, pos: [0, 0, -0.14], rot: [90, 0, 0], scale: [0.042, 0.05, 0.042], m: 'gold' },
  { geo: sphere, color: 0x57d7ff, pos: [0, 0, -0.168], scale: 0.022, glow: true },
  // Гарда: крила з латуні
  { geo: rbox, color: DARK, pos: [0, 0, 0.135], scale: [0.07, 0.1, 0.075], m: 'steel' },
  { geo: hornGeo(0.17, 0.028, 42), color: BRASS, pos: [0, 0.03, 0.13], m: 'gold' },
  { geo: hornGeo(0.17, 0.028, 42), color: BRASS, pos: [0, -0.03, 0.13], rot: [0, 0, 180], m: 'gold' },
  { geo: trident, color: BRASS, pos: [0.036, 0, 0.135], rot: [90, 0, 90], scale: [0.07, 0.07, 0.05], m: 'gold' },
  { geo: bladeGeo([[0.17, 0.05], [0.24, 0.062], [0.3, 0.046], [0.74, 0.054], [0.9, 0.042], [1.07, 0.002]], 0.014), color: 0xc4d2de, m: 'armor' },
  { geo: box, color: 0x57d7ff, pos: [0, 0, 0.52], scale: [0.034, 0.012, 0.52], glow: true },
  ...[0.36, 0.5, 0.64].map((z): PropPart => ({ geo: box, color: 0x9fe8ff, pos: [0, 0, z], rot: [45, 0, 0], scale: [0.036, 0.022, 0.022], glow: true })),
], 0.2, 1.06);

/** Дворучний меч, викуваний із рейки метро. */
export const buildGreatsword = () => blade([
  { geo: cyl, color: 0x2a1c14, pos: [0, 0, -0.08], rot: [90, 0, 0], scale: [0.027, 0.46, 0.027], m: 'leather' },
  ...wrap(-0.28, 15, 0.029),
  { geo: hex, color: BRASS, pos: [0, 0, -0.33], rot: [90, 0, 0], scale: [0.058, 0.07, 0.058], m: 'gold' },
  { geo: rbox, color: DARK, pos: [0, 0, 0.18], scale: [0.12, 0.36, 0.1], m: 'steel' },
  ...[-1, 1].flatMap((k): PropPart[] => [
    { geo: hornGeo(0.2, 0.04, 58), color: BRASS, pos: [0, k * 0.14, 0.18], rot: [0, 0, k > 0 ? 0 : 180], m: 'gold' },
    { geo: hex, color: STEEL, pos: [0, k * 0.12, 0.18], rot: [0, 0, 90], scale: [0.032, 0.15, 0.032], m: 'steel' },
  ]),
  // Рейковий профіль: шийка, головка, підошва
  { geo: bladeGeo([[0.22, 0.1], [1.36, 0.115], [1.5, 0.09], [1.64, 0.002]], 0.022), color: 0x97a5b3, m: 'armor' },
  { geo: rbox, color: 0x8a5a40, pos: [0, 0.118, 0.8], scale: [0.09, 0.05, 1.14], m: 'rust' },
  ...[0.36, 0.62, 0.88, 1.14].map((z): PropPart => ({ geo: hex, color: STEEL, pos: [0, 0.04, z], rot: [0, 0, 90], scale: [0.026, 0.085, 0.026], m: 'steel' })),
  { geo: box, color: 0xff8a2a, pos: [0, -0.128, 0.84], scale: [0.026, 0.02, 1.1], glow: true },
  ...[0.49, 0.75, 1.01].map((z): PropPart => ({ geo: box, color: 0xffa040, pos: [0, -0.05, z], rot: [38, 0, 0], scale: [0.054, 0.012, 0.13], glow: true })),
], 0.3, 1.62);

/** Щит із вивіски метро. Площина дивиться вздовж -Y кисті. */
export function buildShield(letterTexture: THREE.Texture) {
  const g = makeProp([
    { geo: plateGeo([[0.001, 0.2], [0.4, 0.16], [0.78, 0.07], [1, -0.04]].map(([r, y]): [number, number] => [r, y]), 180, 0.02), color: 0x1d6b41, pos: [0, -0.115, 0], rot: [180, 0, 0], scale: [0.4, 0.2, 0.4], m: 'enamel' },
    { geo: cyl, color: DARK, pos: [0, -0.105, 0], scale: [0.385, 0.03, 0.385], m: 'steel' },
    { geo: torus, color: STEEL, pos: [0, -0.125, 0], rot: [90, 0, 0], scale: [0.4, 0.4, 0.16], m: 'armor' },
    { geo: ring, color: BRASS, pos: [0, -0.146, 0], rot: [90, 0, 0], scale: [0.352, 0.352, 0.26], m: 'gold' },
    { geo: rivetGeo(1, 0, 180, 16, 0.045), color: BRASS, pos: [0, -0.155, 0], scale: [0.402, 0.4, 0.402], m: 'gold' },
    { geo: rbox, color: LEATHER, pos: [0, -0.07, 0], scale: [0.12, 0.08, 0.34], m: 'leather' },
    ...[45, 135, 225, 315].flatMap((a): PropPart[] => [
      { geo: rbox, color: STEEL, pos: [Math.cos(a * D) * 0.385, -0.13, Math.sin(a * D) * 0.385], rot: [0, -a, 0], scale: [0.13, 0.07, 0.1], m: 'armor' },
      { geo: sphere, color: 0x3ad650, pos: [Math.cos(a * D) * 0.385, -0.17, Math.sin(a * D) * 0.385], scale: [0.018, 0.01, 0.018], glow: true },
    ]),
  ]);
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.33, 48), new THREE.MeshStandardMaterial({ map: letterTexture, roughness: 0.45, metalness: 0.2 }));
  face.rotation.x = Math.PI / 2;
  face.position.y = -0.158;
  g.add(face);
  return g;
}

/** Біс: жилавий, згорблений, із віялом рогів, перетинчастими вухами й довгим хвостом. */
export function buildImp(): Rig {
  const dims: RigDims = { ...HUMAN, hipY: 0.46, torso: 0.38, shoulderX: 0.27, arm: 0.27, fore: 0.27, thigh: 0.22 };
  const b = new RigBuilder(dims);
  const SK = 0xb8402c, DK = 0x5e1a1c, BELLY = 0xd98a5a, BONE = 0xe6d2a6, h = { m: 'hide' } as const, bo = { m: 'bone' } as const, EYE = 0xffc83a, LAVA = 0xff6a22;
  b.part('hips', sphere, DK, { pos: [0, 0.02, 0], scale: [0.18, 0.15, 0.16], ...h });
  b.part('hips', torus, 0x4a3020, { pos: [0, 0.04, 0], rot: [90, 0, 0], scale: [0.17, 0.155, 0.13], m: 'leather' });
  b.part('hips', drape, 0x5a3a2c, { pos: [0, 0.03, 0.15], rot: [-6, 0, 0], scale: [0.2, 0.26, 0.02], m: 'cloth' });
  b.part('hips', drape, 0x5a3a2c, { pos: [0, 0.03, -0.14], rot: [6, 180, 0], scale: [0.2, 0.24, 0.02], m: 'cloth' });
  b.part('hips', sphere, BONE, { pos: [0.09, 0.02, 0.17], scale: [0.045, 0.05, 0.04], ...bo });
  // Тулуб: грудна клітка, живіт, ребра, хребет із шипами
  b.part('torso', sphere, SK, { pos: [0, 0.25, 0], scale: [0.25, 0.2, 0.2], ...h });
  b.part('torso', sphere, SK, { pos: [0, 0.1, 0.01], scale: [0.165, 0.16, 0.14], ...h });
  b.pair('torso', 'torso', sphere, 0xc4553a, { pos: [-0.09, 0.28, 0.1], rot: [0, -20, 10], scale: [0.125, 0.075, 0.09], ...h });
  for (const y of [0.17, 0.115, 0.06]) b.pair('torso', 'torso', sphere, BELLY, { pos: [-0.042, y, 0.115], scale: [0.045, 0.03, 0.045], ...h });
  for (const y of [0.2, 0.155, 0.11]) b.pair('torso', 'torso', torus, DK, { pos: [-0.07, y, 0.005], rot: [78, 0, -14], scale: [0.115, 0.13, 0.06], ...h });
  b.part('torso', sphere, LAVA, { pos: [0, 0.23, 0.185], scale: [0.018, 0.03, 0.014], glow: true });
  for (const [x, y, r] of [[-0.05, 0.3, 40], [0.05, 0.3, -40], [-0.045, 0.19, -35], [0.045, 0.19, 35]]) b.part('torso', box, LAVA, { pos: [x, y, 0.19 - Math.abs(x) * 0.3], rot: [0, x * 200, r], scale: [0.009, 0.075, 0.02], glow: true });
  for (let i = 0; i < 6; i++) b.part('torso', hornGeo(0.16 - i * 0.012, 0.032, -50, 3), BONE, { pos: [0, 0.4 - i * 0.07, -0.13 - Math.sin((i / 5) * Math.PI) * 0.05], rot: [-52, 0, 0], ...bo });
  b.part('torso', cyl, SK, { pos: [0, 0.38, 0.03], rot: [20, 0, 0], scale: [0.09, 0.14, 0.09], ...h });
  // Голова: череп, надбрів'я, писок, щелепа з іклами
  b.part('head', sphere, SK, { pos: [0, 0.23, 0], scale: [0.25, 0.22, 0.24], ...h });
  b.part('head', sphere, SK, { pos: [0, 0.14, 0.15], scale: [0.18, 0.105, 0.16], ...h });
  b.pair('head', 'head', sphere, DK, { pos: [-0.1, 0.3, 0.19], rot: [18, -24, -26], scale: [0.11, 0.035, 0.06], ...h });
  eyes(b, { at: [0.1, 0.243, 0.176], r: 0.064, out: 20, iris: EYE, white: 0x5a2416, lid: DK, lidKind: 'hide', slant: 21, up: 24, low: 17, slit: true, glow: true });
  b.pair('head', 'head', sphere, DK, { pos: [-0.03, 0.185, 0.3], scale: [0.018, 0.013, 0.014] });
  b.part('head', rbox, 0x2a0808, { pos: [0, 0.095, 0.2], scale: [0.25, 0.05, 0.16] });
  b.part('head', sphere, DK, { pos: [0, 0.055, 0.15], scale: [0.15, 0.06, 0.14], ...h });
  for (let i = 0; i < 8; i++) { const a = (-58 + i * 16.5) * D; b.part('head', cone, BONE, { pos: [Math.sin(a) * 0.145, 0.103, 0.15 + Math.cos(a) * 0.135], rot: [180, 0, 0], scale: [0.013, i === 1 || i === 6 ? 0.075 : 0.042, 0.013], ...bo }); }
  for (let i = 0; i < 6; i++) { const a = (-50 + i * 20) * D; b.part('head', cone, BONE, { pos: [Math.sin(a) * 0.13, 0.092, 0.15 + Math.cos(a) * 0.12], scale: [0.012, 0.045, 0.012], ...bo }); }
  b.part('head', hornGeo(0.12, 0.025, 40), DK, { pos: [0, 0.02, 0.26], rot: [150, 0, 0], ...h });
  b.pair('head', 'head', hornGeo(0.36, 0.05, -105, 6, 0.02, -60), BONE, { pos: [-0.12, 0.4, 0.06], rot: [-14, 0, 24], ...bo });
  b.pair('head', 'head', hornGeo(0.15, 0.028, -60, 4), BONE, { pos: [-0.2, 0.33, 0.08], rot: [-10, 0, 50], ...bo });
  // Вуха: хрящ і перетинка
  b.pair('head', 'head', hornGeo(0.34, 0.034, -34), SK, { pos: [-0.21, 0.24, -0.02], rot: [-20, 0, 72], ...h });
  b.pair('head', 'head', cone, BELLY, { pos: [-0.34, 0.25, -0.05], rot: [-20, 0, 78], scale: [0.085, 0.27, 0.014], ...h });
  b.part('cape', hornGeo(0.72, 0.045, 120, 0, 0.18), DK, { pos: [0, -0.44, 0.02], rot: [-152, 0, 0], ...h });
  b.part('cape', cone, SK, { pos: [0, -0.92, -0.5], rot: [-60, 0, 0], scale: [0.075, 0.17, 0.022], ...h });
  // Руки: дельта, біцепс, передпліччя, браслет, три пазурі
  b.pair('shR', 'shL', sphere, SK, { pos: [0.01, 0.01, 0], scale: [0.092, 0.09, 0.09], ...h });
  b.pair('shR', 'shL', hornGeo(0.13, 0.03, -40, 3), BONE, { pos: [-0.05, 0.06, -0.02], rot: [-20, 0, 46], ...bo });
  b.pair('shR', 'shL', sphere, SK, { pos: [0, -0.12, 0.01], scale: [0.062, 0.12, 0.066], ...h });
  b.pair('elR', 'elL', sphere, DK, { pos: [0, 0, 0], scale: [0.055, 0.055, 0.055], ...h });
  b.pair('elR', 'elL', sphere, SK, { pos: [0, -0.1, 0], scale: [0.066, 0.12, 0.07], ...h });
  b.pair('elR', 'elL', hornGeo(0.12, 0.025, 30), BONE, { pos: [0, 0.0, -0.05], rot: [-140, 0, 0], ...bo });
  b.pair('elR', 'elL', cyl, 0x4a3a34, { pos: [0, -0.2, 0], scale: [0.066, 0.06, 0.066], m: 'rust' });
  b.pair('elR', 'elL', rivetGeo(1, 0, 180, 6, 0.16), 0x8a7a68, { pos: [0, -0.2, 0], scale: 0.066, m: 'steel' });
  b.pair('wrR', 'wrL', sphere, DK, { pos: [0, -0.04, 0], scale: [0.06, 0.07, 0.085], ...h });
  for (const [z, a] of [[-0.06, 14], [0, 0], [0.06, -14]]) {
    b.pair('wrR', 'wrL', sphere, DK, { pos: [0, -0.095, z], scale: [0.026, 0.05, 0.026], ...h });
    b.pair('wrR', 'wrL', hornGeo(0.19, 0.026, 48, 0, 0.01), BONE, { pos: [0, -0.12, z], rot: [180 + a, 90, 0], ...bo });
  }
  // Ноги з копитцями-пазурами
  b.pair('hipR', 'hipL', sphere, SK, { pos: [0, -0.08, 0.015], scale: [0.095, 0.145, 0.105], ...h });
  b.pair('knR', 'knL', sphere, DK, { pos: [0, 0.01, 0.03], scale: [0.062, 0.06, 0.065], ...h });
  b.pair('knR', 'knL', taper, DK, { pos: [0, -0.1, -0.005], rot: [180, 0, 0], scale: [0.066, 0.2, 0.07], ...h });
  b.pair('knR', 'knL', hornGeo(0.1, 0.024, 30), BONE, { pos: [0, 0.03, 0.07], rot: [40, 0, 0], ...bo });
  b.pair('knR', 'knL', sphere, DK, { pos: [0, -0.205, 0.03], scale: [0.075, 0.04, 0.11], ...h });
  for (const x of [-0.045, 0, 0.045]) b.pair('knR', 'knL', hornGeo(0.11, 0.024, 26, 0, 0.01), BONE, { pos: [x, -0.205, 0.1], rot: [86, 0, 0], ...bo });
  return b.build({
    rim: 0xff9a5a, stride: 1.25,
    idle: { torso: [24, 0, 0], head: [-22, 0, 0], shR: [-22, 0, -20], elR: [-42, 0, 0], shL: [-22, 0, 20], elL: [-42, 0, 0], hipR: [-18, 0, -8], knR: [28, 0, 0], hipL: [-18, 0, 8], knL: [28, 0, 0], lift: -0.05 },
  });
}

/** Рогатий: гора м'язів у кам'яних наростах, з баранячими рогами й лавою у тріщинах. */
export function buildBrute(): Rig {
  const dims: RigDims = { hipY: 0.48, torso: 0.52, shoulderX: 0.46, shoulderY: 0.42, arm: 0.3, fore: 0.32, legX: 0.2, thigh: 0.22 };
  const b = new RigBuilder(dims);
  const SK = 0x6e4a80, DK = 0x38243f, PALE = 0x94709c, ROCK = 0x57515a, BONE = 0xd9c498, LAVA = 0xff5a1c, IRON = 0x6a6468;
  const h = { m: 'hide' } as const, r = { m: 'rock' } as const, bo = { m: 'bone' } as const, st = { m: 'steel' } as const;
  b.part('hips', rbox, DK, { scale: [0.46, 0.27, 0.36], ...h });
  b.part('hips', torus, 0x4a2f20, { pos: [0, 0.07, 0], rot: [90, 0, 0], scale: [0.25, 0.2, 0.26], m: 'leather' });
  b.part('hips', cyl, IRON, { pos: [0, 0.07, 0.235], rot: [90, 0, 0], scale: [0.095, 0.05, 0.095], ...st });
  b.part('hips', sphere, BONE, { pos: [0, 0.075, 0.265], scale: [0.058, 0.062, 0.035], ...bo });
  b.pair('hips', 'hips', sphere, 0x120a0a, { pos: [-0.022, 0.08, 0.295], scale: [0.015, 0.018, 0.01] });
  b.part('hips', drape, 0x7a2f22, { pos: [0, 0.04, 0.22], rot: [-4, 0, 0], scale: [0.3, 0.42, 0.025], m: 'cloth' });
  b.part('hips', drape, 0x7a2f22, { pos: [0, 0.04, -0.2], rot: [4, 180, 0], scale: [0.36, 0.42, 0.025], m: 'cloth' });
  for (let i = 0; i < 9; i++) b.part('hips', torus, IRON, { pos: [0.1 + i * 0.022, -0.02 - Math.sin((i / 8) * Math.PI) * 0.09, 0.225 - i * 0.012], rot: [0, i % 2 ? 90 : 0, 0], scale: [0.024, 0.024, 0.03], ...st });
  // Тулуб
  b.part('torso', sphere, SK, { pos: [0, 0.32, -0.02], scale: [0.45, 0.29, 0.31], ...h });
  b.part('torso', sphere, SK, { pos: [0, 0.12, 0.02], scale: [0.32, 0.24, 0.27], ...h });
  b.pair('torso', 'torso', sphere, PALE, { pos: [-0.165, 0.35, 0.17], rot: [-8, -20, 8], scale: [0.18, 0.125, 0.14], ...h });
  for (const y of [0.2, 0.115, 0.03]) b.pair('torso', 'torso', sphere, PALE, { pos: [-0.075, y, 0.235], scale: [0.082, 0.05, 0.06], ...h });
  const crack = (x: number, y: number, z: number, rz: number, len: number, ry = 0) => b.part('torso', box, LAVA, { pos: [x, y, z], rot: [0, ry, rz], scale: [0.018, len, 0.04], glow: true });
  crack(-0.02, 0.4, 0.29, 24, 0.12); crack(0.03, 0.31, 0.295, -28, 0.12); crack(-0.01, 0.21, 0.27, 18, 0.12);
  for (const s of [-1, 1]) { crack(s * 0.13, 0.4, 0.3, s * -56, 0.15, s * 16); crack(s * 0.24, 0.33, 0.265, s * -24, 0.12, s * 34); crack(s * 0.3, 0.43, 0.2, s * -66, 0.12, s * 50); }
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) b.part('torso', hornGeo(0.36 - i * 0.06, 0.07 - i * 0.008, -44, 3), ROCK, { pos: [s * (0.1 + (i % 2) * 0.09), 0.54 - i * 0.12, -0.22], rot: [-46, 0, -s * 16], ...r });
  b.part('torso', crag, ROCK, { pos: [0, 0.43, -0.2], scale: [0.36, 0.17, 0.15], ...r });
  b.part('torso', torus, IRON, { pos: [0, 0.5, 0.05], rot: [74, 0, 0], scale: [0.21, 0.19, 0.17], ...st });
  // Голова без шиї: важка щелепа, ікла, баранячі роги
  b.part('head', rbox, SK, { pos: [0, 0.13, 0.1], scale: [0.33, 0.29, 0.32], ...h });
  b.part('head', rbox, DK, { pos: [0, 0.205, 0.22], rot: [16, 0, 0], scale: [0.34, 0.085, 0.13], ...h });
  b.part('head', rbox, PALE, { pos: [0, 0.075, 0.26], scale: [0.22, 0.13, 0.14], ...h });
  b.pair('head', 'head', sphere, 0x140a12, { pos: [-0.035, 0.09, 0.335], scale: [0.02, 0.015, 0.014] });
  b.part('head', torus, 0xc99b4a, { pos: [0, 0.055, 0.345], rot: [14, 0, 0], scale: [0.036, 0.036, 0.04], m: 'gold' });
  b.part('head', rbox, 0x1c0a10, { pos: [0, 0.01, 0.24], scale: [0.27, 0.05, 0.16] });
  b.part('head', rbox, SK, { pos: [0, -0.045, 0.21], scale: [0.31, 0.1, 0.22], ...h });
  eyes(b, { at: [0.092, 0.152, 0.238], r: 0.048, out: 10, iris: 0xff8a2a, white: 0x3a140e, lid: DK, lidKind: 'hide', slant: 20, up: 22, low: 16, slit: true, glow: true });
  b.pair('head', 'head', hornGeo(0.2, 0.034, -36), BONE, { pos: [-0.115, -0.02, 0.29], rot: [12, 0, 10], ...bo });
  for (let i = 0; i < 6; i++) b.part('head', cone, BONE, { pos: [-0.08 + i * 0.032, 0.012, 0.325], rot: [i % 2 ? 180 : 0, 0, 0], scale: [0.013, 0.045, 0.013], ...bo });
  b.pair('head', 'head', hornGeo(0.92, 0.088, 285, 12, 0.03), BONE, { pos: [-0.155, 0.2, 0.05], rot: [-64, 0, 34], ...bo });
  b.pair('head', 'head', torus, LAVA, { pos: [-0.17, 0.215, 0.03], rot: [30, 0, 34], scale: [0.07, 0.07, 0.035], glow: true });
  // Плечі, руки, розпечені кулаки
  b.pair('shR', 'shL', crag, ROCK, { pos: [-0.05, 0.05, -0.01], rot: [0, 40, 10], scale: [0.215, 0.185, 0.215], ...r });
  for (const [x, z, q] of [[-0.12, 0.05, 44], [-0.04, -0.09, 16], [-0.17, -0.07, 66]]) b.pair('shR', 'shL', hornGeo(0.2, 0.052, -24, 3), ROCK, { pos: [x, 0.15, z], rot: [z * 200, 0, q], ...r });
  b.pair('shR', 'shL', sphere, SK, { pos: [0, -0.16, 0.01], scale: [0.128, 0.17, 0.135], ...h });
  b.pair('elR', 'elL', sphere, SK, { pos: [0, -0.07, 0], scale: [0.128, 0.14, 0.132], ...h });
  b.pair('elR', 'elL', plateGeo([[0.86, -0.5], [1, -0.3], [1.02, 0.1], [0.84, 0.5]], 128, 0.12), ROCK, { pos: [0, -0.17, 0], rot: [0, -90, 0], scale: [0.178, 0.3, 0.178], ...r });
  for (const y of [-0.08, -0.25]) b.pair('elR', 'elL', torus, IRON, { pos: [0, y, 0], rot: [90, 0, 0], scale: [0.165, 0.165, 0.1], ...st });
  b.pair('elR', 'elL', torus, LAVA, { pos: [0, -0.165, 0], rot: [90, 0, 0], scale: [0.146, 0.146, 0.13], glow: true });
  b.pair('wrR', 'wrL', crag, ROCK, { pos: [0, -0.1, 0], rot: [20, 0, 40], scale: [0.165, 0.155, 0.175], ...r });
  b.pair('wrR', 'wrL', sphere, LAVA, { pos: [0.01, -0.105, 0], scale: [0.152, 0.128, 0.158], glow: true });
  for (let i = 0; i < 4; i++) b.pair('wrR', 'wrL', crag, ROCK, { pos: [-0.02, -0.2, -0.105 + i * 0.07], rot: [i * 50, 0, 0], scale: [0.085, 0.066, 0.042], ...r });
  b.pair('wrR', 'wrL', crag, ROCK, { pos: [0.1, -0.12, 0.13], scale: [0.055, 0.085, 0.055], ...r });
  // Ноги-колони
  b.pair('hipR', 'hipL', sphere, SK, { pos: [0, -0.09, 0.01], scale: [0.16, 0.175, 0.17], ...h });
  b.pair('knR', 'knL', taper, DK, { pos: [0, -0.12, 0], scale: [0.155, 0.25, 0.165], ...h });
  b.pair('knR', 'knL', plateGeo([[1.05, -0.5], [0.96, 0.1], [0.9, 0.5]], 96, 0.1, 0.1), ROCK, { pos: [0, -0.1, 0.01], scale: [0.17, 0.24, 0.18], ...r });
  b.pair('knR', 'knL', crag, ROCK, { pos: [0, 0.02, 0.11], scale: [0.105, 0.09, 0.075], ...r });
  b.pair('knR', 'knL', sphere, DK, { pos: [0, -0.215, 0.05], scale: [0.18, 0.05, 0.2], ...h });
  for (const x of [-0.09, 0, 0.09]) b.pair('knR', 'knL', hornGeo(0.13, 0.045, 22), BONE, { pos: [x, -0.215, 0.18], rot: [84, 0, 0], ...bo });
  return b.build({
    rim: 0xd08aff, scale: 1.55, stride: 0.62,
    idle: { torso: [16, 0, 0], head: [-10, 0, 0], shR: [-8, 0, -18], elR: [-34, 0, 0], shL: [-8, 0, 18], elL: [-34, 0, 0], hipR: [-8, 0, -6], knR: [14, 0, 0], hipL: [-8, 0, 6], knL: [14, 0, 0] },
  });
}

/** Демон-стрілець: солдат у протигазі, чия рука зрослася з пекельною гарматою. */
export function buildGunner(): Rig {
  const b = new RigBuilder({ ...HUMAN, arm: 0.25, fore: 0.25 });
  const SK = 0x82964e, DK = 0x46503a, COAT = 0x687050, PLATE = 0x74786a, GREEN = 0x9dff4a, BLK = 0x23261f, BONE = 0xcdbd92;
  const cl = { m: 'cloth' } as const, st = { m: 'steel' } as const, h = { m: 'hide' } as const, ru = { m: 'rubber' } as const, le = { m: 'leather' } as const;
  b.part('hips', rbox, COAT, { scale: [0.35, 0.24, 0.27], ...cl });
  b.part('hips', torus, 0x4a3424, { pos: [0, 0.08, 0], rot: [90, 0, 0], scale: [0.19, 0.155, 0.2], ...le });
  for (const [x, z, q] of [[-0.14, 0.13, -24], [0, 0.165, 0], [0.14, 0.13, 24]]) b.part('hips', rbox, 0x5a4630, { pos: [x, 0.05, z], rot: [0, q, 0], scale: [0.105, 0.12, 0.065], ...le });
  // Поли шинелі
  for (const [q, w] of [[180, 0.38], [130, 0.24], [-130, 0.24]]) b.part('hips', drape, COAT, { pos: [Math.sin(q * D) * 0.15, 0.06, Math.cos(q * D) * 0.13], rot: [0, q, 0], scale: [w, 0.42, 0.022], ...cl });
  b.part('torso', rbox, COAT, { pos: [0, 0.2, 0], scale: [0.41, 0.42, 0.28], ...cl });
  b.part('torso', plateGeo([[0.86, -0.5], [0.92, -0.2], [1, 0.2], [0.86, 0.5]], 80, 0.08, 0.06), PLATE, { pos: [0, 0.22, 0], scale: [0.235, 0.34, 0.19], ...st });
  b.part('torso', edgeGeo(0.86, -0.5, 80, 0.04, 0.06), BLK, { pos: [0, 0.22, 0], scale: [0.235, 0.34, 0.19], ...st });
  b.part('torso', rivetGeo(0.98, 0.32, 70, 8, 0.03), BONE, { pos: [0, 0.22, 0], scale: [0.235, 0.34, 0.19], ...st });
  for (const x of [-0.12, 0.12]) b.part('torso', rbox, 0x4a3424, { pos: [x, 0.25, 0.01], scale: [0.05, 0.4, 0.4], ...le });
  for (const [x, y, q, l] of [[-0.03, 0.27, 30, 0.12], [0.03, 0.18, -30, 0.12], [0.0, 0.1, 24, 0.08]]) b.part('torso', box, GREEN, { pos: [x, y, 0.2], rot: [0, 0, q], scale: [0.012, l, 0.02], glow: true });
  // Балон з отрутою, клапани, шланг до руки
  b.pair('torso', 'torso', cyl, 0x5b6446, { pos: [-0.1, 0.25, -0.22], scale: [0.09, 0.32, 0.09], m: 'enamel' });
  b.pair('torso', 'torso', sphere, 0x5b6446, { pos: [-0.1, 0.41, -0.22], scale: [0.09, 0.06, 0.09], m: 'enamel' });
  b.pair('torso', 'torso', cyl, GREEN, { pos: [-0.1, 0.25, -0.22], scale: [0.093, 0.07, 0.093], glow: true });
  for (const y of [0.13, 0.36]) b.pair('torso', 'torso', torus, BLK, { pos: [-0.1, y, -0.22], rot: [90, 0, 0], scale: [0.09, 0.09, 0.07], ...st });
  b.pair('torso', 'torso', cyl, 0xc99b4a, { pos: [-0.1, 0.48, -0.22], scale: [0.022, 0.06, 0.022], m: 'gold' });
  b.part('torso', hornGeo(0.44, 0.035, 150, 9, 0.75), BLK, { pos: [-0.1, 0.44, -0.25], rot: [-20, 90, 0], ...ru });
  for (let i = 0; i < 3; i++) b.pair('torso', 'torso', hornGeo(0.17, 0.034, -40, 3), BONE, { pos: [-0.14 - i * 0.02, 0.42 - i * 0.05, -0.08 - i * 0.05], rot: [-34, 0, 34 + i * 10], m: 'bone' });
  // Голова: каска з рогами, протигаз
  b.part('head', sphere, SK, { pos: [0, 0.18, 0], scale: [0.22, 0.23, 0.225], ...h });
  b.part('head', plateGeo([[1.2, -0.14], [1.1, 0.02], [1.0, 0.1], [0.97, 0.4], [0.74, 0.76], [0.36, 0.95], [0.01, 1]], 180, 0.06), 0x5b6446, { pos: [0, 0.22, -0.01], rot: [-4, 0, 0], scale: [0.27, 0.245, 0.285], m: 'enamel' });
  b.part('head', edgeGeo(1.2, -0.14, 180, 0.03), BLK, { pos: [0, 0.22, -0.01], rot: [-4, 0, 0], scale: [0.27, 0.245, 0.285], ...st });
  b.part('head', plateGeo([[0.8, -0.6], [1, -0.2], [1.02, 0.3], [0.95, 0.5]], 82, 0.06, 0.05), BLK, { pos: [0, 0.14, 0.01], scale: [0.225, 0.24, 0.235], ...ru });
  b.pair('head', 'head', cyl, PLATE, { pos: [-0.092, 0.17, 0.205], rot: [90, 0, 20], scale: [0.074, 0.06, 0.074], ...st });
  eyes(b, { at: [0.098, 0.17, 0.2], r: 0.052, out: 20, iris: GREEN, white: 0x1c3320, lid: BLK, lidKind: 'rubber', slant: 20, up: 26, low: 20, slit: true, glow: true });
  b.pair('head', 'head', ring, BLK, { pos: [-0.099, 0.17, 0.238], rot: [0, -20, 0], scale: [0.064, 0.064, 0.14], ...st });
  b.part('head', cyl, PLATE, { pos: [0, 0.055, 0.25], rot: [72, 0, 0], scale: [0.062, 0.1, 0.062], ...st });
  b.part('head', cyl, BLK, { pos: [0, 0.03, 0.31], rot: [72, 0, 0], scale: [0.078, 0.055, 0.078], ...st });
  for (let i = 0; i < 6; i++) b.part('head', cyl, PLATE, { pos: [Math.cos(i * 60 * D) * 0.045, 0.02 + Math.sin(i * 60 * D) * 0.043, 0.338 + Math.sin(i * 60 * D) * -0.014], rot: [72, 0, 0], scale: [0.01, 0.01, 0.01], ...st });
  b.pair('head', 'head', hornGeo(0.34, 0.052, 70, 6, 0.02), BONE, { pos: [-0.2, 0.34, 0.0], rot: [-10, 0, 56], m: 'bone' });
  // Ліва рука
  b.pair('shR', 'shL', plateGeo([[1.05, -0.2], [1, 0.2], [0.7, 0.65], [0.01, 0.85]], 180, 0.07), PLATE, { pos: [-0.02, 0.03, 0], rot: [0, 0, 24], scale: [0.13, 0.12, 0.135], ...st });
  b.pair('shR', 'shL', cyl, COAT, { pos: [0, -0.12, 0], scale: [0.078, 0.25, 0.08], ...cl });
  b.part('elL', cyl, COAT, { pos: [0, -0.07, 0], scale: [0.072, 0.18, 0.074], ...cl });
  b.part('elL', flare, 0x4a3424, { pos: [0, -0.19, 0], rot: [180, 0, 0], scale: [0.08, 0.13, 0.08], ...le });
  b.part('wrL', rbox, 0x4a3424, { pos: [0, -0.045, 0], scale: [0.1, 0.11, 0.13], ...le });
  for (let i = 0; i < 4; i++) b.part('wrL', hornGeo(0.09, 0.02, 40), SK, { pos: [0, -0.09, -0.05 + i * 0.033], rot: [180, 90, 0], ...h });
  // Гармата замість правої руки: казенник, ребра охолодження, ствол, щупальця
  b.part('elR', sphere, SK, { pos: [0, 0, 0], scale: [0.095, 0.1, 0.095], ...h });
  b.part('elR', cyl, 0x3c4038, { pos: [0, -0.17, 0], scale: [0.088, 0.28, 0.088], ...st });
  for (let i = 0; i < 5; i++) b.part('elR', cyl, i % 2 ? PLATE : 0x2c2f2a, { pos: [0, -0.09 - i * 0.05, 0], scale: [0.108, 0.018, 0.108], ...st });
  b.part('elR', rbox, 0x6a4a34, { pos: [0, -0.16, -0.115], scale: [0.075, 0.24, 0.1], m: 'rust' });
  b.part('elR', cyl, 0xc99b4a, { pos: [0, -0.2, 0.12], scale: [0.026, 0.2, 0.026], m: 'gold' });
  b.part('elR', cyl, 0x2c2f2a, { pos: [0, -0.45, 0], scale: [0.05, 0.32, 0.05], ...st });
  b.part('elR', cyl, GREEN, { pos: [0, -0.36, 0], scale: [0.066, 0.045, 0.066], glow: true });
  b.part('elR', flare, PLATE, { pos: [0, -0.58, 0], rot: [180, 0, 0], scale: [0.078, 0.09, 0.078], ...st });
  b.part('elR', cyl, GREEN, { pos: [0, -0.622, 0], scale: [0.048, 0.01, 0.048], glow: true });
  for (const [q, x, z] of [[0, 0, 0.06], [120, 0.055, -0.03], [240, -0.055, -0.03]]) b.part('elR', hornGeo(0.3, 0.032, 26), SK, { pos: [x, -0.02, z], rot: [180, q, 0], ...h });
  // Ноги
  b.pair('hipR', 'hipL', cyl, COAT, { pos: [0, -0.11, 0], scale: [0.1, 0.25, 0.105], ...cl });
  b.pair('knR', 'knL', sphere, PLATE, { pos: [0, 0, 0.06], scale: [0.075, 0.08, 0.055], ...st });
  b.pair('knR', 'knL', cyl, BLK, { pos: [0, -0.1, 0], scale: [0.092, 0.2, 0.097], ...le });
  for (const y of [-0.05, -0.1, -0.15]) b.pair('knR', 'knL', torus, 0x4a3424, { pos: [0, y, 0], rot: [90, 0, 0], scale: [0.092, 0.097, 0.05], ...le });
  b.pair('knR', 'knL', rbox, BLK, { pos: [0, -0.215, 0.045], scale: [0.165, 0.11, 0.28], ...le });
  b.pair('knR', 'knL', rbox, 0x15160f, { pos: [0, -0.262, 0.045], scale: [0.18, 0.03, 0.3], ...ru });
  return b.build({ rim: 0xc8ff7a, idle: { torso: [10, 0, 0], head: [-6, 0, 0], shR: [-18, 0, -8], elR: [-30, 0, 0], shL: [-8, 0, 10], elL: [-40, 0, 0] } });
}
