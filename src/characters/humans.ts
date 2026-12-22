import * as THREE from 'three';
import { RigBuilder, type Joint, type Pose, type Rig, type RigDims, type Vec3 } from './Rig';
import type { Kind } from '../render/materials';
import { eyes } from './eyes';
import { sculptBody, sculptHead } from './body';
import { cone, cyl, drape, edgeGeo, lock, plateGeo, rbox, ring, rivetGeo, sphere, torus, trident, type Profile } from './shapes';

/** Кремезна статура: короткі ноги, великі кулаки й чоботи. */
export const STOCKY: RigDims = { hipY: 0.46, torso: 0.4, shoulderX: 0.31, shoulderY: 0.31, arm: 0.21, fore: 0.22, legX: 0.16, thigh: 0.21 };

export type HairStyle = 'spikes' | 'cropped' | 'braids' | 'pigtails' | 'bald';
/** Опис людини: обличчя, зачіска й лати складаються з цих полів. */
export interface HumanLook {
  skin: number; hair: number; style: HairStyle;
  /** Латна сталь, світла окантовка, тканина під латами. */ steel: number; trim: number; cloth: number;
  scarf?: number; apron?: number;
  /** heavy - повні лати, light - кираса й один наплічник. */ armor: 'heavy' | 'light';
  /** Нахил брів: додатний - суворий погляд. */ brow?: number; /** Колір очей. */ iris?: number;
  moustache?: boolean; beard?: boolean; goggles?: boolean; lashes?: boolean; freckles?: boolean; patch?: boolean; helm?: boolean;
  /** Обладунок знімний: кожна частина в окремому шарі, під нею голе тіло. */ modular?: boolean;
  /** Головний убір мешканця. */ hat?: 'cap' | 'mask' | 'kerchief' | 'pot';
  scale?: number; idle?: Pose;
}

const GLOW = 0x3ad650, LEATHER = 0x5f3f2c, DARK = 0x23262b, BRASS = 0xc99b4a;
/** Голову змодельовано великою, а в грі вона в 1,5 раза менша. */
const HEAD_SCALE = 1 / 1.5;
const HEAD: Vec3 = [0, 0.28, 0], R: Vec3 = [0.315, 0.31, 0.295];
const shade = (c: number, k: number) => new THREE.Color(c).multiplyScalar(k).getHex();

/** Пасмо на голові: азимут (0 - чоло) і висота в градусах, куди хилиться й куди загинається. */
function strand(b: RigBuilder, color: number, az: number, el: number, len: number, w: number, dir: Vec3, bend: Vec3, joint: Joint = 'head') {
  const a = THREE.MathUtils.degToRad(az), e = THREE.MathUtils.degToRad(el), d = THREE.MathUtils.RAD2DEG;
  const n = new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e));
  const y = n.clone().add(new THREE.Vector3(...dir)).normalize();
  const z = new THREE.Vector3(...bend);
  z.addScaledVector(y, -y.dot(z)).normalize();
  const r = new THREE.Euler().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(y, z), y, z));
  b.part(joint, lock, color, {
    pos: [HEAD[0] + n.x * R[0] * 0.92, HEAD[1] + n.y * R[1] * 0.96, HEAD[2] + n.z * R[2] * 0.92],
    rot: [r.x * d, r.y * d, r.z * d], scale: [w, len, w], m: 'hair',
  });
}

function hair(b: RigBuilder, l: HumanLook) {
  const c = l.hair;
  if (l.style === 'bald') return;
  // Шапка волосся закриває потилицю, чоло лишається відкритим
  b.part('head', sphere, c, { pos: [0, 0.345, -0.055], scale: [0.335, 0.285, 0.29], m: 'hair' });
  if (l.style === 'cropped') {
    for (const az of [-60, -20, 20, 60]) strand(b, c, az, 52, 0.15, 0.075, [0, 0, 0.5], [0, -1, 0.3]);
    return;
  }
  if (l.style === 'spikes') {
    // Чуб нависає над чолом великими нерівними клинами
    for (const [az, el, len, w] of [[-66, 44, 0.3, 0.11], [-38, 50, 0.31, 0.115], [-8, 54, 0.26, 0.11], [20, 52, 0.33, 0.12], [48, 46, 0.27, 0.11], [72, 40, 0.31, 0.105]])
      strand(b, c, az, el, len, w, [az * 0.003, -0.95, 0.3], [0, -0.3, -1]);
    // Маківка стирчить угору і назад
    for (const [az, el, len, w] of [[-40, 66, 0.26, 0.14], [30, 70, 0.3, 0.15], [105, 58, 0.27, 0.14], [-110, 56, 0.28, 0.14], [180, 76, 0.3, 0.15], [-75, 44, 0.23, 0.12], [80, 42, 0.23, 0.12]])
      strand(b, c, az, el, len, w, [0.15, 0.1, -0.6], [0, 1, -0.2]);
    // Потилиця: товсті пасма вниз і вбік
    for (const [az, el, len, w] of [[150, 46, 0.34, 0.16], [-150, 44, 0.34, 0.16], [180, 30, 0.36, 0.16], [125, 24, 0.32, 0.14], [-125, 22, 0.32, 0.14], [158, 8, 0.28, 0.14], [-158, 6, 0.28, 0.14], [105, 4, 0.24, 0.11], [-105, 2, 0.24, 0.11], [180, -8, 0.22, 0.12]])
      strand(b, c, az, el, len, w, [0, -0.75, -0.1], [0, 0.6, -1]);
    for (const s of [-1, 1]) strand(b, c, s * 86, 12, 0.24, 0.07, [0, -1.4, 0.2], [s, 0, 0.4]);
    return;
  }
  // Проділ і пасма, що обрамляють обличчя
  for (const s of [-1, 1]) {
    strand(b, c, s * 14, 56, 0.26, 0.095, [s * 0.9, -0.5, 0.2], [0, -1, 0]);
    strand(b, c, s * 50, 40, 0.24, 0.08, [s * 0.2, -0.9, 0.2], [0, -1, 0]);
    strand(b, c, s * 80, 12, 0.2, 0.055, [0, -1.3, 0.2], [-s, 0, 0]);
  }
  if (l.style === 'braids') {
    // Коса вінком
    for (let i = 0; i < 13; i++) {
      const a = (i / 13) * Math.PI * 2;
      b.part('head', sphere, c, { pos: [Math.sin(a) * 0.245, 0.555 + Math.cos(a) * 0.01, -0.05 + Math.cos(a) * 0.215], rot: [0, (a * 180) / Math.PI, i % 2 ? 28 : -28], scale: [0.082, 0.05, 0.055], m: 'hair' });
    }
  } else for (const s of [-1, 1]) {
    b.part('head', torus, l.scarf ?? GLOW, { pos: [s * 0.31, 0.4, -0.12], rot: [0, 70 * s, 0], scale: [0.055, 0.055, 0.1] });
    strand(b, c, s * 108, 22, 0.36, 0.085, [s * 0.5, 0.1, -0.2], [0, -1, 0]);
    strand(b, c, s * 112, 18, 0.28, 0.075, [s * 0.3, -0.5, -0.3], [0, -1, 0]);
  }
}

function face(b: RigBuilder, l: HumanLook) {
  const brow = l.brow ?? 12, dark = shade(l.skin, 0.66), rosy = new THREE.Color(l.skin).lerp(new THREE.Color(0xc8503c), 0.3).getHex();
  const browColor = shade(l.hair, 0.7), sk = { m: 'skin' } as const;
  sculptHead(b, l.skin, l.lashes ? 0xb0564c : shade(rosy, 0.8));
  // Насуплений погляд: брови майже лежать на повіках, внутрішні кутики опущені
  const frown = Math.max(12, 15 + brow * 0.5);
  eyes(b, { at: [0.113, 0.262, 0.2], r: 0.073, out: 9, iris: l.iris ?? 0x5b7f8c, lid: l.skin, lidKind: 'skin', slant: frown * 0.8, up: l.lashes ? 21 : 15, low: l.lashes ? 20 : 16, lashes: l.lashes });
  // Кліпання: суглоб масштабується по Y, тож повіки опускаються
  b.pair('lids', 'lids', sphere, l.skin, { pos: [-0.113, -0.093, 0.2], scale: [0.087, 0.09, 0.087], ...sk });
  b.pair('lids', 'lids', rbox, 0x2a1c18, { pos: [-0.12, -0.165, 0.262], rot: [0, -20, 0], scale: [0.12, 0.024, 0.03] });
  const thin = l.lashes ? 0.6 : 1;
  b.pair('head', 'head', sphere, browColor, { pos: [-0.08, 0.318, 0.272], rot: [-14, -16, -frown - 10], scale: [0.05, 0.026 * thin, 0.03], m: 'hair' });
  b.pair('head', 'head', sphere, browColor, { pos: [-0.135, 0.349, 0.252], rot: [-14, -30, -frown + 3], scale: [0.068, 0.02 * thin, 0.028], m: 'hair' });
  b.part('jaw', sphere, 0x4a1f1c, { pos: [0, 0, 0.25], scale: [0.046, 0.026, 0.018] });
  if (l.patch) b.part('head', rbox, 0xf2dcc0, { pos: [0.168, 0.165, 0.213], rot: [4, 38, 32], scale: [0.095, 0.034, 0.018], m: 'cloth' });
  if (l.freckles) for (const [x, y] of [[0.12, 0.18], [0.15, 0.19], [0.175, 0.175], [0.14, 0.158], [0.165, 0.155]])
    b.pair('head', 'head', sphere, dark, { pos: [-x, y, 0.237 - (x - 0.14) * 0.6], scale: [0.007, 0.007, 0.008], ...sk });
  if (l.moustache) for (const [w, z, r] of [[0.2, 0.272, 112], [0.15, 0.28, 124]]) b.pair('head', 'head', lock, l.hair, { pos: [0, 0.158, z], rot: [4, -20, r], scale: [0.04, w, 0.045], m: 'hair' });
  if (l.beard) {
    for (const [az, len] of [[-68, 0.15], [-48, 0.19], [-30, 0.22], [-10, 0.26], [10, 0.26], [30, 0.22], [48, 0.19], [68, 0.15]]) strand(b, l.hair, az, -40, len, 0.075, [0, -0.8, 0.25], [0, 0, 1]);
    for (const [az, len] of [[-54, 0.15], [-22, 0.19], [0, 0.22], [22, 0.19], [54, 0.15]]) strand(b, shade(l.hair, 1.25), az, -28, len, 0.06, [0, -0.9, 0.35], [0, 0, 1]);
    for (const s of [-1, 1]) strand(b, l.hair, s * 80, 4, 0.22, 0.06, [0, -1.5, 0.15], [0, 0, 1]);
    b.pair('head', 'head', lock, l.hair, { pos: [0, 0.16, 0.268], rot: [4, -24, 106], scale: [0.04, 0.16, 0.045], m: 'hair' });
  }
  if (l.goggles) {
    b.part('head', torus, LEATHER, { pos: [0, 0.43, -0.01], rot: [80, 0, 0], scale: [0.298, 0.285, 0.16], m: 'leather' });
    b.pair('head', 'head', cyl, BRASS, { pos: [-0.1, 0.45, 0.25], rot: [72, -18, 0], scale: [0.085, 0.07, 0.085], m: 'gold' });
    b.pair('head', 'head', ring, BRASS, { pos: [-0.105, 0.462, 0.285], rot: [-18, -18, 0], scale: 0.078, m: 'gold' });
    b.pair('head', 'head', sphere, 0x2f8f4a, { pos: [-0.102, 0.456, 0.275], rot: [-18, -18, 0], scale: [0.064, 0.064, 0.026], m: 'eye' });
  }
}

/** Головні убори мешканців. */
function hat(b: RigBuilder, l: HumanLook) {
  if (l.hat === 'cap') {
    // Кашкет чергового по станції: червоний околиш, кокарда, лакований козирок
    b.part('head', cyl, 0x9a2a26, { pos: [0, 0.47, -0.02], rot: [-6, 0, 0], scale: [0.31, 0.1, 0.3], m: 'cloth' });
    b.part('head', sphere, l.cloth, { pos: [0, 0.545, -0.03], rot: [-6, 0, 0], scale: [0.37, 0.085, 0.36], m: 'cloth' });
    b.part('head', torus, l.cloth, { pos: [0, 0.54, -0.03], rot: [84, 0, 0], scale: [0.345, 0.335, 0.12], m: 'cloth' });
    b.part('head', plateGeo([[1.36, -0.12], [1.2, 0.02], [0.96, 0.12]], 62, 0.05), 0x16161a, { pos: [0, 0.42, 0.0], rot: [10, 0, 0], scale: [0.31, 0.3, 0.31], m: 'eye' });
    b.part('head', edgeGeo(1.01, 0, 78, 0.03), BRASS, { pos: [0, 0.445, -0.01], rot: [-4, 0, 0], scale: 0.31, m: 'gold' });
    b.part('head', trident, BRASS, { pos: [0, 0.555, 0.3], rot: [-16, 0, 0], scale: [0.1, 0.1, 0.12], m: 'gold' });
  } else if (l.hat === 'mask') {
    // Зварювальна маска, піднята на чоло
    b.part('head', plateGeo([[0.96, -0.5], [1.02, -0.2], [1.02, 0.25], [0.86, 0.5]], 74, 0.05, 0.12), 0x4b545e, { pos: [0, 0.53, 0.02], rot: [-58, 0, 0], scale: [0.35, 0.42, 0.33], m: 'steel' });
    b.part('head', rbox, 0x1c3a2a, { pos: [0, 0.735, 0.21], rot: [-58, 0, 0], scale: [0.2, 0.11, 0.05], m: 'eye' });
    b.pair('head', 'head', cyl, BRASS, { pos: [-0.33, 0.42, 0], rot: [0, 0, 90], scale: [0.05, 0.05, 0.05], m: 'gold' });
    b.part('head', cyl, LEATHER, { pos: [0, 0.43, -0.02], rot: [-6, 0, 0], scale: [0.318, 0.05, 0.3], m: 'leather' });
  } else if (l.hat === 'kerchief') {
    // Хустка, зав'язана ззаду; вінок із коси лишається видним
    b.part('head', plateGeo([[1.0, -0.2], [1.03, 0.1], [0.9, 0.45], [0.55, 0.82], [0.02, 0.96]], 118, 0.05), l.scarf ?? 0xd9a43a, { pos: [0, 0.315, -0.04], rot: [0, 180, 0], scale: [0.345, 0.3, 0.32], m: 'cloth' });
    for (const s of [-1, 1]) b.part('head', lock, l.scarf ?? 0xd9a43a, { pos: [s * 0.02, 0.16, -0.32], rot: [-160, 0, s * 26], scale: [0.07, 0.24, 0.05], m: 'cloth' });
    for (let i = 0; i < 7; i++) { const a = (-66 + i * 22) * (Math.PI / 180); b.part('head', sphere, i % 2 ? 0xc9432e : 0xe8dcc0, { pos: [Math.sin(a) * 0.29, 0.565 - Math.abs(a) * 0.03, -0.03 + Math.cos(a) * 0.25], scale: 0.038, m: 'cloth' }); }
  } else if (l.hat === 'pot') {
    // Оля носить завеликий шолом-казанок
    b.part('head', plateGeo([[1.34, -0.04], [1.18, 0.06], [1.0, 0.1], [0.98, 0.4], [0.74, 0.75], [0.3, 0.95], [0.01, 0.99]], 180, 0.05), l.steel, { pos: [0, 0.42, -0.03], rot: [-10, 0, 7], scale: [0.35, 0.27, 0.34], m: 'armor' });
    b.part('head', edgeGeo(1.34, -0.04, 180, 0.03), BRASS, { pos: [0, 0.42, -0.03], rot: [-10, 0, 7], scale: [0.35, 0.27, 0.34], m: 'gold' });
    b.part('head', rivetGeo(1.0, 0.14, 180, 14, 0.035), BRASS, { pos: [0, 0.42, -0.03], rot: [-10, 0, 7], scale: [0.35, 0.27, 0.34], m: 'gold' });
    b.part('head', trident, BRASS, { pos: [0.03, 0.54, 0.31], rot: [-22, 0, 7], scale: 0.11, m: 'gold' });
  }
}

interface PlateOpts { pos?: Vec3; rot?: Vec3; scale: Vec3 | number; half?: number; push?: number; thick?: number; m?: Kind;
  /** Колір валика по нижньому краю. */ trim?: number; /** Валик і вгорі. */ both?: boolean; rivets?: number }
/** Пластина разом із валиком і заклепками; для пари суглобів - дзеркально. */
function plate(b: RigBuilder, j: Joint | [Joint, Joint], prof: Profile, color: number, o: PlateOpts) {
  const half = o.half ?? 180, place = { pos: o.pos, rot: o.rot, scale: o.scale };
  const put = (g: THREE.BufferGeometry, c: number, m: Kind) => { if (typeof j === 'string') b.part(j, g, c, { ...place, m }); else b.pair(j[0], j[1], g, c, { ...place, m }); };
  put(plateGeo(prof, half, o.thick, o.push), color, o.m ?? 'armor');
  const [lo, hi] = [prof[0], prof[prof.length - 1]];
  if (o.trim !== undefined) {
    put(edgeGeo(lo[0], lo[1], half, 0.045, o.push), o.trim, 'gold');
    if (o.both) put(edgeGeo(hi[0], hi[1], half, 0.04, o.push), o.trim, 'gold');
  }
  if (o.rivets) { const q = prof[1] ?? lo; put(rivetGeo(q[0] + 0.01, q[1] + 0.03, half * 0.9, o.rivets, 0.032), o.trim ?? color, 'gold'); }
}

/** Наплічник: купол і чотири рухомі пластини, що віялом лягають на плече. */
function pauldron(b: RigBuilder, side: 'R' | 'L', l: HumanLook, size: number, plates: number, crest: boolean) {
  const s = side === 'R' ? -1 : 1, j: Joint = side === 'R' ? 'shR' : 'shL', deep = shade(l.steel, 0.62), out: Vec3 = [0, s * 90, 0];
  const place = (i: number): Pick<PlateOpts, 'pos' | 'rot'> => ({ pos: [s * (0.035 + i * 0.014), 0.055 - i * 0.05, 0], rot: [0, out[1], 0] });
  for (let i = plates; i > 0; i--) {
    const k = size * (0.94 + i * 0.035);
    plate(b, j, [[1.05, -0.2], [1.08, -0.1], [1.0, 0.14], [0.9, 0.3]], i % 2 ? deep : l.steel, { ...place(i), scale: [k * 1.08, k, k], half: 112, trim: l.trim, rivets: i === plates ? 9 : 0 });
  }
  plate(b, j, [[1.06, -0.1], [1.08, 0.0], [0.99, 0.24], [0.8, 0.55], [0.48, 0.8], [0.01, 0.9]], l.steel, { ...place(0), scale: [size * 1.08, size, size], trim: l.trim, rivets: 16 });
  // Валик проти ковзного удару й вогник
  b.part(j, plateGeo([[0.62, 0], [0.7, 0.3], [0.72, 0.75], [0.66, 0.8]], 74, 0.06), deep, { pos: [s * 0.02, 0.13, 0], rot: [0, -out[1], s * 12], scale: [size, size * 0.8, size], m: 'armor' });
  b.part(j, edgeGeo(0.7, 0.8, 74, 0.05), l.trim, { pos: [s * 0.02, 0.13, 0], rot: [0, -out[1], s * 12], scale: [size, size * 0.8, size], m: 'gold' });
  if (crest) {
    b.part(j, cyl, l.trim, { pos: [s * (size * 1.0 + 0.03), 0.075, 0], rot: [0, 0, 90 - s * 16], scale: [0.092, 0.03, 0.092], m: 'gold' });
    b.part(j, cyl, l.scarf ?? l.cloth, { pos: [s * (size * 1.0 + 0.036), 0.076, 0], rot: [0, 0, 90 - s * 16], scale: [0.078, 0.03, 0.078], m: 'enamel' });
    b.part(j, trident, l.trim, { pos: [s * (size * 1.0 + 0.045), 0.076, 0], rot: [0, s * 90, 0], scale: [0.12, 0.12, 0.09], m: 'gold' });
  }
  for (const z of [-1, 1]) {
    b.part(j, cyl, DARK, { pos: [s * 0.06, 0.03, z * size * 1.0], rot: [90, 0, 0], scale: [0.036, 0.03, 0.036], m: 'steel' });
    b.part(j, sphere, GLOW, { pos: [s * 0.06, 0.03, z * (size * 1.0 + 0.012)], scale: [0.02, 0.02, 0.012], glow: true });
  }
}

const HELM: Vec3 = [0, 0.285, -0.005], HR: Vec3 = [0.362, 0.365, 0.362];
/** Профіль шолома між двома висотами в градусах. */
const bowl = (e0: number, e1: number, k = 1, n = 6): Profile => Array.from({ length: n + 1 }, (_, i) => {
  const y = Math.sin((e0 + ((e1 - e0) * i) / n) * (Math.PI / 180));
  return [Math.max(0.01, (y < 0 ? 1 - 0.42 * y * y : Math.sqrt(1 - y * y)) * k), y * (y > 0 ? k : 1)];
});
/** Точка на поверхні шолома. */
const onHelm = (az: number, el: number, k = 1): Vec3 => {
  const a = THREE.MathUtils.degToRad(az), y = Math.sin(THREE.MathUtils.degToRad(el)), w = (y < 0 ? 1 - 0.42 * y * y : Math.sqrt(1 - y * y)) * k;
  return [HELM[0] + Math.sin(a) * w * HR[0], HELM[1] + y * HR[1] * (y > 0 ? k : 1), HELM[2] + Math.cos(a) * w * HR[2]];
};
/** Глухий лицарський шолом: у темній щілині забрала світяться очі, над гребенем - плюмаж. */
function helmet(b: RigBuilder, l: HumanLook) {
  const deep = shade(l.steel, 0.6), at = { pos: HELM, scale: HR };
  b.part('head', sphere, 0x08090b, { pos: HELM, scale: [HR[0] * 0.92, HR[1] * 0.92, HR[2] * 0.9] });
  plate(b, 'head', bowl(8, 90, 1, 10), l.steel, at);
  plate(b, 'head', bowl(-54, 10, 1.0, 7), l.steel, { ...at, rot: [0, 180, 0], half: 122, trim: l.trim });
  // Підборіддя видається вперед, налобник нависає над щілиною
  plate(b, 'head', bowl(-60, -13, 1.045, 6), l.steel, { ...at, half: 76, push: 0.2, trim: l.trim, both: true });
  plate(b, 'head', bowl(9, 36, 1.05, 5), deep, { ...at, half: 80, push: 0.1, trim: l.trim });
  b.part('head', rivetGeo(1.0, 0.36, 76, 11, 0.026), l.trim, { ...at, m: 'gold' });
  // Очі
  b.pair('head', 'head', sphere, 0x9dffc4, { pos: [-0.112, 0.272, 0.318], rot: [0, -18, -20], scale: [0.054, 0.027, 0.016], glow: true });
  // Ребро й отвори для дихання
  for (const [e0, e1, k, w] of [[-58, -15, 1.27, 0.034], [11, 34, 1.17, 0.04]]) {
    const p = new THREE.Vector3(...onHelm(0, e0, k)), q = new THREE.Vector3(...onHelm(0, e1, k)), d = q.clone().sub(p);
    b.part('head', rbox, l.trim, { pos: p.add(q).multiplyScalar(0.5).toArray() as Vec3, rot: [(Math.atan2(d.z, d.y) * 180) / Math.PI, 0, 0], scale: [w, d.length(), w], m: 'gold' });
  }
  for (let i = 0; i < 4; i++) for (const e of [-24, -34]) b.pair('head', 'head', rbox, 0x08090b, { pos: onHelm(-(24 + i * 11), e, 1.075 + 0.14 * Math.cos(((24 + i * 11) * Math.PI) / 180) ** 6), rot: [0, -(24 + i * 11), 0], scale: [0.018, 0.045, 0.03] });
  // Шарніри забрала
  for (const s of [-1, 1]) {
    b.part('head', cyl, deep, { pos: onHelm(s * 90, 0, 1.03), rot: [0, 0, 90], scale: [0.092, 0.05, 0.092], m: 'armor' });
    b.part('head', ring, l.trim, { pos: onHelm(s * 90, 0, 1.1), rot: [0, 90, 0], scale: [0.09, 0.09, 0.14], m: 'gold' });
    b.part('head', cyl, l.trim, { pos: onHelm(s * 90, 0, 1.08), rot: [0, 0, 90], scale: [0.036, 0.05, 0.036], m: 'gold' });
    for (let i = 0; i < 6; i++) b.part('head', sphere, l.trim, { pos: [s * 0.4, HELM[1] + Math.sin((i * Math.PI) / 3) * 0.064, HELM[2] + Math.cos((i * Math.PI) / 3) * 0.064], scale: 0.011, m: 'gold' });
  }
  // Гребінь і плюмаж
  for (let i = 0; i < 13; i++) {
    const el = 48 + i * 9, back = el > 90, e = back ? 180 - el : el, az = back ? 180 : 0;
    b.part('head', rbox, l.trim, { pos: onHelm(az, e, 1.02), rot: [90 - el, 0, 0], scale: [0.055, 0.06, 0.075], m: 'gold' });
    const k = Math.sin((i / 12) * Math.PI), plume = l.scarf ?? GLOW;
    for (const s of [-1, 0, 1]) strand(b, shade(plume, s ? 0.8 : 1.12), az + s * 10, Math.min(e, 86), 0.24 + 0.2 * k, 0.062 + 0.022 * k, [s * 0.1, back ? 0.5 : 0.9, back ? -0.7 : -1.1], [0, -0.7, -1]);
  }
  // Назатильник
  for (let i = 0; i < 3; i++) plate(b, 'head', [[1.1, -0.5], [1.06, -0.1], [0.96, 0.5]], i % 2 ? deep : l.steel, { pos: [0, 0.03 - i * 0.045, -0.02 - i * 0.01], rot: [0, 180, 0], scale: [0.31 + i * 0.016, 0.085, 0.31 + i * 0.016], half: 98, trim: l.trim });
}

/** Тіло без обладунків: суцільна шкіра зі шортами (body.ts), жетон і бинти на зап'ястках. */
function bareBody(b: RigBuilder, l: HumanLook) {
  const wrap = 0xe6dcc6;
  const chest = sculptBody(b, l.skin, 0x2f6fd6, wrap);
  b.layer = '!chest';
  b.part('torso', cyl, BRASS, { pos: [0, 0.735 - b.jointAt('torso').y, chest + 0.008], rot: [84, 0, 0], scale: [0.027, 0.01, 0.027], m: 'gold' });
  b.layer = '!hands';
  // Витки бинта: кожен трохи набігає на попередній
  const turns: Profile = [];
  for (let i = 0; i < 6; i++) turns.push([0.92 + i * 0.012, -0.5 + i / 6], [1.0 + i * 0.014, -0.5 + (i + 0.35) / 6], [0.97 + i * 0.013, -0.5 + (i + 0.95) / 6]);
  b.pair('elR', 'elL', plateGeo(turns, 180, 0.16), wrap, { pos: [0, -0.165, 0], rot: [4, 0, 3], scale: [0.053, 0.1, 0.054], m: 'cloth' });
  b.layer = '';
}

export function buildHuman(l: HumanLook): Rig {
  const b = new RigBuilder(STOCKY);
  const on = (slot: string) => { if (l.modular) b.layer = slot; };
  const heavy = l.armor === 'heavy', deep = shade(l.steel, 0.62), accent = l.scarf ?? l.cloth;
  const cl = { m: 'cloth' } as const, le = { m: 'leather' } as const, st = { m: 'armor' } as const, go = { m: 'gold' } as const;

  on('legs');
  // --- Таз: пояс із підсумками, латна спідниця, накидка ---
  b.part('hips', rbox, l.cloth, { scale: [0.38, 0.24, 0.3], ...cl });
  for (let i = 2; i >= 0; i--) plate(b, 'hips', [[1.06, -0.5], [1.0, 0.0], [0.93, 0.5]], i % 2 ? deep : l.steel, { pos: [0, 0.03 - i * 0.045, 0], scale: [0.222 + i * 0.013, 0.075, 0.19 + i * 0.013], trim: l.trim, thick: 0.05 });
  b.part('hips', torus, LEATHER, { pos: [0, 0.08, 0], rot: [90, 0, 0], scale: [0.212, 0.182, 0.2], ...le });
  b.part('hips', rbox, l.trim, { pos: [0, 0.08, 0.205], scale: [0.11, 0.09, 0.036], ...go });
  b.part('hips', sphere, GLOW, { pos: [0, 0.08, 0.224], scale: [0.022, 0.022, 0.012], glow: true });
  for (const [x, z, r] of [[-0.15, 0.155, -40], [0.15, 0.155, 40], [-0.13, -0.16, 215]]) {
    b.part('hips', rbox, LEATHER, { pos: [x, 0.035, z], rot: [0, r, 0], scale: [0.1, 0.11, 0.06], ...le });
    b.part('hips', rbox, shade(LEATHER, 1.35), { pos: [x * 1.06, 0.068, z * 1.08], rot: [0, r, 0], scale: [0.106, 0.045, 0.062], ...le });
    b.part('hips', sphere, l.trim, { pos: [x * 1.2, 0.045, z * 1.2], scale: 0.011, ...go });
  }
  if (l.apron !== undefined) {
    b.part('hips', drape, l.apron, { pos: [0, 0.06, 0.205], rot: [-6, 0, 0], scale: [0.3, 0.33, 0.022], m: heavy ? 'leather' : 'cloth' });
    b.part('hips', rbox, LEATHER, { pos: [0.07, -0.08, 0.235], rot: [-10, 0, 0], scale: [0.11, 0.1, 0.03], ...le });
    for (const x of [0.045, 0.075, 0.1]) b.part('hips', cyl, 0x9aa4ac, { pos: [x, -0.02, 0.245], rot: [-10, 0, 6], scale: [0.009, 0.11, 0.009], m: 'steel' });
  } else {
    b.part('hips', drape, accent, { pos: [0, 0.05, 0.215], rot: [-7, 0, 0], scale: [0.17, 0.35, 0.02], ...cl });
    b.part('hips', trident, l.trim, { pos: [0, -0.12, 0.268], rot: [-12, 0, 0], scale: [0.1, 0.1, 0.05], ...go });
    b.part('hips', drape, accent, { pos: [0, 0.05, -0.2], rot: [7, 180, 0], scale: [0.2, 0.37, 0.02], ...cl });
  }
  // Набедреники висять на стегнах і рухаються з ногами
  plate(b, ['hipR', 'hipL'], [[1.04, -0.5], [1.06, -0.36], [1.0, 0.1], [0.86, 0.5]], l.steel, { pos: [-0.012, -0.075, 0.0], rot: [0, -72, 0], scale: [0.152, 0.19, 0.145], half: 62, trim: l.trim, rivets: 5 });

  on('chest');
  // --- Кираса ---
  const T: Pick<PlateOpts, 'pos' | 'scale'> = { pos: [0, 0.18, 0], scale: [0.262, 0.42, 0.222] };
  plate(b, 'torso', [[0.74, -0.5], [0.8, -0.42], [0.77, -0.28], [0.92, -0.02], [1, 0.2], [0.95, 0.36], [0.74, 0.47], [0.4, 0.52]], l.steel, T);
  // Гранований нагрудник із ребром посередині
  plate(b, 'torso', [[0.98, -0.04], [1.05, 0.06], [1.06, 0.18], [0.98, 0.32], [0.84, 0.4]], l.steel, { ...T, half: 66, push: 0.12, trim: l.trim, both: true, rivets: 8 });
  // Нижній нагрудник із гострим гребенем і поперечні пластини живота
  plate(b, 'torso', [[0.93, -0.32], [0.98, -0.2], [1.02, -0.05], [0.98, 0.08]], deep, { ...T, half: 84, push: 0.08, trim: l.trim, both: true, rivets: 9 });
  for (const y of [0.02, 0.058, 0.096]) plate(b, 'torso', [[1.05, -0.5], [1.0, 0.1], [0.94, 0.5]], y > 0.05 && y < 0.09 ? deep : l.steel, { pos: [0, y, 0], scale: [0.21, 0.05, 0.178], thick: 0.05 });
  b.part('torso', trident, l.trim, { pos: [0, 0.232, 0.255], rot: [-4, 0, 0], scale: [0.115, 0.125, 0.12], ...go });
  // Горжет: два кільця
  plate(b, 'torso', [[1.18, -0.5], [1.08, -0.2], [0.94, 0.2], [0.98, 0.5]], l.steel, { pos: [0, 0.385, -0.015], rot: [-8, 0, 0], scale: [0.162, 0.1, 0.158], trim: l.trim, both: true });
  // Спина: ранцевий двигун лат, його видно з камери
  plate(b, 'torso', [[0.98, -0.3], [1.05, -0.1], [1.05, 0.2], [0.94, 0.36]], deep, { ...T, rot: [0, 180, 0], half: 66, trim: l.trim, both: true });
  b.part('torso', rbox, heavy ? deep : LEATHER, { pos: [0, 0.2, -0.235], scale: [0.21, 0.26, 0.1], m: heavy ? 'steel' : 'leather' });
  if (heavy) {
    b.pair('torso', 'torso', cyl, l.steel, { pos: [-0.105, 0.2, -0.245], scale: [0.042, 0.24, 0.042], ...st });
    for (const y of [0.1, 0.3]) b.pair('torso', 'torso', torus, l.trim, { pos: [-0.105, y, -0.245], rot: [90, 0, 0], scale: [0.042, 0.042, 0.05], ...go });
    b.pair('torso', 'torso', cyl, GLOW, { pos: [-0.105, 0.2, -0.247], scale: [0.0435, 0.045, 0.0435], glow: true });
    for (let i = 0; i < 4; i++) b.part('torso', rbox, i % 2 ? l.trim : l.steel, { pos: [0, 0.12 + i * 0.05, -0.29], scale: [0.11, 0.028, 0.03], m: i % 2 ? 'gold' : 'steel' });
    b.part('torso', sphere, GLOW, { pos: [0, 0.31, -0.285], scale: [0.026, 0.026, 0.014], glow: true });
  } else {
    b.part('torso', cyl, l.cloth, { pos: [0, 0.35, -0.25], rot: [0, 0, 90], scale: [0.055, 0.27, 0.055], ...cl });
    for (const x of [-0.07, 0.07]) b.part('torso', torus, LEATHER, { pos: [x, 0.35, -0.25], rot: [0, 90, 0], scale: [0.056, 0.056, 0.07], ...le });
    b.part('torso', rbox, shade(LEATHER, 1.3), { pos: [0, 0.22, -0.29], scale: [0.14, 0.12, 0.05], ...le });
  }
  if (l.scarf !== undefined) {
    b.part('torso', torus, l.scarf, { pos: [0, 0.39, 0.012], rot: [80, 0, 0], scale: [0.18, 0.172, 0.34], ...cl });
    b.part('torso', torus, shade(l.scarf, 0.84), { pos: [0.005, 0.362, 0.022], rot: [74, 8, 0], scale: [0.186, 0.176, 0.26], ...cl });
    b.part('torso', sphere, l.scarf, { pos: [0.085, 0.365, 0.175], scale: [0.05, 0.045, 0.04], ...cl });
    b.part('cape', drape, l.scarf, { pos: [-0.085, 0.03, -0.09], rot: [6, 180, 5], scale: [0.14, 0.4, 0.022], ...cl });
    b.part('cape', drape, shade(l.scarf, 0.86), { pos: [0.06, 0.02, -0.105], rot: [8, 180, -5], scale: [0.15, 0.54, 0.022], ...cl });
  }

  // --- Руки ---
  pauldron(b, 'L', l, heavy ? 0.182 : 0.15, heavy ? 4 : 2, heavy);
  if (heavy) pauldron(b, 'R', l, 0.168, 3, false);
  else { b.part('shR', sphere, l.cloth, { scale: [0.115, 0.12, 0.12], ...cl }); b.part('shR', torus, LEATHER, { pos: [0, -0.06, 0], rot: [90, 0, 0], scale: [0.085, 0.085, 0.09], ...le }); }
  b.pair('shR', 'shL', cyl, l.cloth, { pos: [0, -0.1, 0], scale: [0.072, 0.2, 0.072], ...cl });
  if (heavy) plate(b, ['shR', 'shL'], [[1, -0.5], [1.04, 0], [0.98, 0.5]], deep, { pos: [0, -0.125, 0], scale: [0.086, 0.1, 0.086], trim: l.trim });
  on('hands');
  // Налікітник із крилом
  b.pair('elR', 'elL', sphere, l.steel, { pos: [0, 0, -0.018], scale: [0.086, 0.084, 0.092], ...st });
  b.pair('elR', 'elL', cone, l.steel, { pos: [-0.075, 0.005, -0.02], rot: [0, 0, 90], scale: [0.088, 0.045, 0.1], ...st });
  b.pair('elR', 'elL', ring, l.trim, { pos: [-0.056, 0.005, -0.02], rot: [0, 90, 0], scale: [0.1, 0.088, 0.16], ...go });
  // Наруч із розтрубом, ребрами й щілиною світла
  plate(b, ['elR', 'elL'], [[0.6, -0.5], [0.68, -0.38], [0.76, 0.0], [0.94, 0.38], [1.02, 0.5]], heavy ? l.steel : LEATHER, { pos: [0, -0.1, 0], scale: [0.128, 0.21, 0.128], m: heavy ? 'armor' : 'leather', trim: l.trim, both: true, thick: 0.12 });
  b.pair('elR', 'elL', cyl, l.cloth, { pos: [0, -0.1, 0], scale: [0.072, 0.2, 0.072], ...cl });
  plate(b, ['elR', 'elL'], [[0.74, -0.42], [0.84, -0.1], [1.06, 0.36]], deep, { pos: [0, -0.1, 0], rot: [0, -90, 0], scale: [0.132, 0.2, 0.132], half: 40, trim: l.trim });
  for (const y of [-0.07, -0.1, -0.13]) b.pair('elR', 'elL', sphere, GLOW, { pos: [-0.122 - (y + 0.1) * 0.35, y, 0], scale: [0.009, 0.011, 0.02], glow: true });
  // Латна рукавиця: тильна пластина, фаланги, великий палець
  const glove = heavy ? deep : LEATHER, gm = { m: heavy ? 'steel' : 'leather' } as const;
  b.pair('wrR', 'wrL', rbox, heavy ? DARK : LEATHER, { pos: [0.005, -0.035, 0], scale: [0.13, 0.12, 0.18], ...le });
  b.pair('wrR', 'wrL', rbox, glove, { pos: [-0.052, -0.032, 0], rot: [0, 0, 6], scale: [0.05, 0.12, 0.19], ...gm });
  for (let i = 0; i < 4; i++) {
    const z = -0.07 + i * 0.047, c = heavy ? l.steel : LEATHER;
    b.pair('wrR', 'wrL', rbox, c, { pos: [-0.03, -0.098, z], rot: [0, 0, 18], scale: [0.062, 0.07, 0.043], ...gm });
    b.pair('wrR', 'wrL', rbox, c, { pos: [0.026, -0.122, z], scale: [0.072, 0.046, 0.042], ...gm });
    b.pair('wrR', 'wrL', rbox, c, { pos: [0.068, -0.09, z], scale: [0.04, 0.062, 0.041], ...gm });
    if (heavy) b.pair('wrR', 'wrL', sphere, l.trim, { pos: [-0.066, -0.078, z], scale: 0.014, ...go });
  }
  b.pair('wrR', 'wrL', rbox, glove, { pos: [0.055, -0.045, 0.095], rot: [0, 24, 0], scale: [0.06, 0.055, 0.07], ...gm });
  b.pair('wrR', 'wrL', rbox, glove, { pos: [0.085, -0.075, 0.1], rot: [0, 24, 30], scale: [0.05, 0.06, 0.055], ...gm });

  on('legs');
  // --- Ноги ---
  b.pair('hipR', 'hipL', cyl, l.cloth, { pos: [0, -0.09, 0], scale: [0.1, 0.24, 0.105], ...cl });
  if (heavy) plate(b, ['hipR', 'hipL'], [[1.0, -0.5], [1.06, 0], [1, 0.5]], deep, { pos: [0, -0.13, 0.002], scale: [0.112, 0.13, 0.118], half: 105, trim: l.trim });
  // Наколінник із крилом
  b.pair('knR', 'knL', sphere, l.steel, { pos: [0, 0.012, 0.052], scale: [0.09, 0.082, 0.078], ...st });
  b.pair('knR', 'knL', cone, l.trim, { pos: [0, 0.016, 0.13], rot: [90, 0, 0], scale: [0.034, 0.03, 0.05], ...go });
  b.pair('knR', 'knL', ring, l.trim, { pos: [0, 0.012, 0.07], rot: [8, 0, 0], scale: [0.092, 0.084, 0.12], ...go });
  b.pair('knR', 'knL', cyl, deep, { pos: [-0.092, 0.01, 0.03], rot: [0, 0, 90], scale: [0.052, 0.03, 0.06], ...st });
  on('feet');
  // Наголінок із гребенем
  plate(b, ['knR', 'knL'], [[0.72, -0.5], [0.8, -0.36], [0.98, 0.12], [0.94, 0.5]], heavy ? l.steel : LEATHER, { pos: [0, -0.1, 0.004], scale: [0.122, 0.19, 0.128], push: heavy ? 0.14 : 0, m: heavy ? 'armor' : 'leather', trim: l.trim, both: true });
  if (!heavy) for (const y of [-0.06, -0.11]) b.pair('knR', 'knL', torus, shade(LEATHER, 1.4), { pos: [0, y, 0], rot: [90, 0, 0], scale: [0.12, 0.125, 0.06], ...le });
  // Чобіт: підошва, носок, пластини сабатона
  b.pair('anR', 'anL', rbox, DARK, { pos: [0, -0.058, 0.04], scale: [0.2, 0.05, 0.34], m: 'rubber' });
  b.pair('anR', 'anL', rbox, heavy ? deep : LEATHER, { pos: [0, -0.005, 0.02], scale: [0.18, 0.12, 0.27], m: heavy ? 'steel' : 'leather' });
  b.pair('anR', 'anL', sphere, heavy ? l.steel : shade(LEATHER, 0.8), { pos: [0, -0.025, 0.13], scale: [0.098, 0.062, 0.095], m: heavy ? 'armor' : 'leather' });
  if (heavy) for (let i = 0; i < 4; i++) plate(b, ['anR', 'anL'], [[1.02, -0.5], [1.0, 0.5]], i % 2 ? deep : l.steel, { pos: [0, -0.052, 0.05 + i * 0.03], rot: [-68 + i * 7, 0, 0], scale: [0.1, 0.045, 0.1 - i * 0.008], half: 88, trim: l.trim, thick: 0.06 });
  b.pair('anR', 'anL', rbox, l.trim, { pos: [0, 0.03, -0.115], scale: [0.05, 0.05, 0.03], ...go });

  on('head');
  if (l.helm) helmet(b, l);
  on('!head');
  if (l.modular || !l.helm) { face(b, l); hair(b, l); hat(b, l); }
  if (l.modular) bareBody(b, l);
  return b.build({ rim: 0xbfd4e6, scale: l.scale ?? 1, stride: 1.12, lively: true, head: HEAD_SCALE, lids: 0.05, idle: l.idle });
}

/** Герой: глухий шолом з очима у щілині, синій плюмаж і шарф, вороновані лати з латунню. */
export const buildWarrior = () => buildHuman({
  skin: 0xe2b08c, hair: 0xf2f0ea, iris: 0x2f8fc8, style: 'spikes', steel: 0x8e9ba8, trim: BRASS, cloth: 0x2b2e35, scarf: 0x2f6fd6,
  armor: 'heavy', helm: true, modular: true,
  idle: {
    hips: [0, 14, 0], torso: [12, -8, 0], head: [-9, -6, 0], shR: [10, 6, -26], elR: [-58, 0, 0], shL: [-26, 24, 16], elL: [-56, 0, 0],
    hipR: [8, -8, -13], knR: [20, 0, 0], hipL: [-32, 8, 13], knL: [30, 0, 0], lift: -0.035,
  },
});
