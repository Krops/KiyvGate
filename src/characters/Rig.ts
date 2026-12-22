import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { K, characterMaterial, glowMaterial, type Kind } from '../render/materials';
import { clamp, lerp } from '../core/math';

export const JOINTS = ['hips', 'torso', 'head', 'shR', 'elR', 'wrR', 'shL', 'elL', 'wrL', 'hipR', 'knR', 'hipL', 'knL', 'cape', 'lids', 'jaw', 'anR', 'anL'] as const;
export type Joint = (typeof JOINTS)[number];
export type Vec3 = [number, number, number];
/** Кути суглобів у градусах. Від'ємний X піднімає руку чи ногу вперед. */
export type Pose = Partial<Record<Joint, Vec3>> & { lift?: number };

export interface RigDims {
  hipY: number; torso: number; shoulderX: number; shoulderY: number;
  arm: number; fore: number; legX: number; thigh: number;
}
export const HUMAN: RigDims = { hipY: 0.52, torso: 0.46, shoulderX: 0.32, shoulderY: 0.36, arm: 0.23, fore: 0.22, legX: 0.15, thigh: 0.24 };

const PARENT: Record<Joint, Joint | null> = {
  hips: null, torso: 'hips', head: 'torso', shR: 'torso', elR: 'shR', wrR: 'elR', shL: 'torso', elL: 'shL', wrL: 'elL',
  hipR: 'hips', knR: 'hipR', hipL: 'hips', knL: 'hipL', cape: 'torso', lids: 'head', jaw: 'head', anR: 'knR', anL: 'knL',
};
const D = Math.PI / 180;
/** Висота щиколотки над підошвою і довжина стопи вперед від неї. */
export const ANKLE = 0.07;
const TOE = 0.15;

const AXIS_X = new THREE.Vector3(1, 0, 0);

export interface PartOpts { pos?: Vec3; rot?: Vec3; scale?: Vec3 | number; glow?: boolean; /** Вид поверхні. */ m?: Kind }

/** Збирає персонажа з примітивів в один SkinnedMesh (один draw call на все тіло). */
export class RigBuilder {
  /** Шари знімного одягу: 'chest' видно, коли слот зайнятий, '!chest' - коли порожній, '' - завжди. */
  private layers = new Map<string, { solid: THREE.BufferGeometry[]; glow: THREE.BufferGeometry[] }>();
  layer = '';
  readonly bones = {} as Record<Joint, THREE.Bone>;
  private world = {} as Record<Joint, THREE.Vector3>;

  constructor(readonly dims: RigDims = HUMAN) {
    const d = dims;
    const local: Record<Joint, Vec3> = {
      hips: [0, d.hipY, 0], torso: [0, 0.04, 0], head: [0, d.torso, 0],
      shR: [-d.shoulderX, d.shoulderY, 0], elR: [0, -d.arm, 0], wrR: [0, -d.fore, 0],
      shL: [d.shoulderX, d.shoulderY, 0], elL: [0, -d.arm, 0], wrL: [0, -d.fore, 0],
      hipR: [-d.legX, 0, 0], knR: [0, -d.thigh, 0], hipL: [d.legX, 0, 0], knL: [0, -d.thigh, 0],
      cape: [0, d.shoulderY + 0.04, -0.2],
      // Повіки і рот рухаються масштабом, а не поворотом
      lids: [0, 0.355, 0], jaw: [0, 0.125, 0],
      anR: [0, d.thigh + ANKLE - d.hipY, 0], anL: [0, d.thigh + ANKLE - d.hipY, 0],
    };
    for (const j of JOINTS) {
      const b = new THREE.Bone();
      b.name = j;
      b.position.set(...local[j]);
      b.rotation.order = 'YXZ';
      this.bones[j] = b;
      const p = PARENT[j];
      this.world[j] = b.position.clone();
      if (p) { this.bones[p].add(b); this.world[j].add(this.world[p]); }
    }
  }

  /** pos/rot/scale задано відносно суглоба. */
  part(joint: Joint, geo: THREE.BufferGeometry, color: number, o: PartOpts = {}) {
    let g = geo.clone();
    if (g.index) g = g.toNonIndexed();
    g.deleteAttribute('uv');
    const s = o.scale ?? 1;
    const r = o.rot ?? [0, 0, 0];
    g.applyMatrix4(new THREE.Matrix4().compose(
      new THREE.Vector3(...(o.pos ?? [0, 0, 0])).add(this.world[joint]),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0] * D, r[1] * D, r[2] * D)),
      typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s),
    ));
    const n = g.attributes.position.count;
    const c = new THREE.Color(color);
    const col = new Float32Array(n * 3), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
    const bi = JOINTS.indexOf(joint);
    for (let i = 0; i < n; i++) { col.set([c.r, c.g, c.b], i * 3); si[i * 4] = bi; sw[i * 4] = 1; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    if (!o.glow) g.setAttribute('aKind', new THREE.BufferAttribute(new Float32Array(n).fill(K[o.m ?? 'plain']), 1));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    this.store(g, !!o.glow);
    return this;
  }
  jointAt(j: Joint) { return this.world[j]; }
  /** Готові трикутники з плавними вагами кісток; координати - вся фігура в позі прив'язки. */
  skin(verts: { q: Vec3; nn: Vec3; color: THREE.Color; w: [Joint, number][] }[], kind: Kind, glow = false) {
    const n = verts.length, g = new THREE.BufferGeometry();
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
    verts.forEach((v, i) => {
      pos.set(v.q, i * 3);
      nor.set(v.nn, i * 3);
      col.set([v.color.r, v.color.g, v.color.b], i * 3);
      v.w.forEach(([j, w], k) => { si[i * 4 + k] = JOINTS.indexOf(j); sw[i * 4 + k] = w; });
    });
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    if (!glow) g.setAttribute('aKind', new THREE.BufferAttribute(new Float32Array(n).fill(K[kind]), 1));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    this.store(g, glow);
    return this;
  }
  private store(g: THREE.BufferGeometry, glow: boolean) {
    if (!this.layers.has(this.layer)) this.layers.set(this.layer, { solid: [], glow: [] });
    this.layers.get(this.layer)![glow ? 'glow' : 'solid'].push(g);
  }
  /** Дзеркальна пара: параметри описують праву сторону. */
  pair(right: Joint, left: Joint, geo: THREE.BufferGeometry, color: number, o: PartOpts = {}) {
    this.part(right, geo, color, o);
    const p = o.pos ?? [0, 0, 0], r = o.rot ?? [0, 0, 0];
    return this.part(left, geo, color, { ...o, pos: [-p[0], p[1], p[2]], rot: [r[0], -r[1], -r[2]] });
  }

  build(o: RigOptions = {}) { return new Rig(this, this.layers, o); }
}

export interface RigOptions { rim?: number; scale?: number; idle?: Pose; stride?: number;
  /** Людська пластика: пружна хода, розмах, кліпання, погляд по боках. */ lively?: boolean;
  /** Наскільки опущені повіки у спокої. */ lids?: number;
  /** Масштаб голови разом з обличчям, волоссям і шоломом. */ head?: number }
export interface ClipKey { t: number; pose: Pose }
export type Clip = ClipKey[];

/** Ключ без якогось суглоба успадковує його з попереднього ключа. */
export function clip(...keys: [number, Pose][]): Clip {
  let prev: Pose = {};
  return keys.map(([t, pose]) => { prev = { ...prev, ...pose }; return { t, pose: prev }; });
}

export interface Locomotion { speed: number; fwd: number; side: number }

export class Rig {
  readonly root = new THREE.Group();
  /** Обертається під час перекату навколо центру тіла. */
  readonly pivot = new THREE.Group();
  readonly bones: Record<Joint, THREE.Bone>;
  readonly scale: number;
  readonly material: THREE.MeshStandardMaterial;
  idle: Pose;
  onStep?: () => void;
  /** Зустрічний вітер 0..1: тріпоче плащ. */
  wind = 0;
  /** Чи стоїть персонаж на землі: тоді стопи ставляться на підлогу. */
  planted = false;
  /** Висота підлоги (відносно ніг персонажа) у точці x, z його власних координат. */
  ground: ((x: number, z: number) => number) | null = null;
  private plant = 0;
  private calm = 1;
  private floors = { R: [0, 0], L: [0, 0] };
  /** Наскільки відкритий рот, 0..1. */
  mouth = 0;
  private meshes: THREE.SkinnedMesh[] = [];
  private lively: boolean;
  private lidRest: number;
  private squash = 0;
  private squashV = 0;
  private blink = 2;
  private glance = 0;
  private glanceT = 3;
  private body = new THREE.Group();
  private cur = {} as Record<Joint, Vec3>;
  private target = {} as Record<Joint, Vec3>;
  private lift = 0;
  private targetLift = 0;
  private phase = Math.random() * 6;
  private time = Math.random() * 10;
  private stride: number;
  private restY: number;
  private leg: { x: number; thigh: number; shin: number };
  private stepSide = 1;

  constructor(b: RigBuilder, layers: Map<string, { solid: THREE.BufferGeometry[]; glow: THREE.BufferGeometry[] }>, o: RigOptions) {
    this.bones = b.bones;
    this.scale = o.scale ?? 1;
    this.stride = o.stride ?? 1;
    this.lively = !!o.lively;
    this.lidRest = o.lids ?? 0.2;
    this.idle = o.idle ?? {};
    this.material = characterMaterial(o.rim);
    this.restY = b.dims.hipY;
    this.leg = { x: b.dims.legX, thigh: b.dims.thigh, shin: b.dims.hipY - b.dims.thigh - ANKLE };
    const mid = b.dims.hipY + 0.15;
    this.pivot.position.y = mid;
    this.body.position.y = -mid;
    this.root.add(this.pivot);
    this.pivot.add(this.body);
    this.body.add(this.bones.hips);
    this.root.updateMatrixWorld(true);
    const skeleton = new THREE.Skeleton(JOINTS.map((j) => this.bones[j]));
    const add = (layer: string, list: THREE.BufferGeometry[], mat: THREE.Material, shadow: boolean) => {
      if (!list.length) return;
      const m = new THREE.SkinnedMesh(mergeGeometries(list)!, mat);
      m.castShadow = m.receiveShadow = shadow;
      m.name = layer;
      this.meshes.push(m);
      this.body.add(m);
      m.updateMatrixWorld(true);
      m.bind(skeleton);
      m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 2.2);
    };
    const shine = glowMaterial(2.6);
    for (const [name, l] of layers) { add(name, l.solid, this.material, true); add(name, l.glow, shine, false); }
    this.root.scale.setScalar(this.scale);
    this.bones.head.scale.setScalar(o.head ?? 1);
    this.bones.head.position.y += (1 - (o.head ?? 1)) * 0.17; // менша голова не має тонути в комірі
    for (const j of JOINTS) { this.cur[j] = [0, 0, 0]; this.target[j] = [0, 0, 0]; }
    this.locomotion(0, { speed: 0, fwd: 0, side: 0 });
    this.commit(1);
  }

  /** Показати одяг на зайнятих слотах і голе тіло на порожніх. */
  wear(has: (slot: string) => boolean) {
    for (const m of this.meshes) if (m.name) m.visible = m.name[0] === '!' ? !has(m.name.slice(1)) : has(m.name);
  }

  private set(j: Joint, v: Vec3) { const t = this.target[j]; t[0] = v[0]; t[1] = v[1]; t[2] = v[2]; }
  private addTo(j: Joint, x: number, y = 0, z = 0) { const t = this.target[j]; t[0] += x; t[1] += y; t[2] += z; }

  /** Базовий шар: спокій, хода, біг. Далі поверх нього накладаються кліпи. */
  locomotion(dt: number, l: Locomotion) {
    this.time += dt;
    for (const j of JOINTS) this.set(j, this.idle[j] ?? [0, 0, 0]);
    this.targetLift = this.idle.lift ?? 0;
    if (this.lively) { this.livelyLocomotion(dt, l); return; }
    const breathe = Math.sin(this.time * 2.1);
    this.addTo('torso', breathe * 1.6);
    this.addTo('head', -breathe * 1.4);
    this.addTo('shR', breathe * 1.5); this.addTo('shL', breathe * 1.5);

    const k = clamp(l.speed / 4.5, 0, 1);
    const run = clamp((l.speed - 5) / 3, 0, 1);
    if (k > 0.02) {
      this.phase += dt * (5.5 + l.speed * 1.25) * this.stride;
      const s = Math.sin(this.phase), c = Math.cos(this.phase);
      const side = Math.sign(s) || 1;
      if (side !== this.stepSide) { this.stepSide = side; this.onStep?.(); }
      const a = (34 + run * 20) * k, dir = l.fwd < -0.3 ? -1 : 1;
      const f = Math.abs(l.fwd) * dir, z = l.side;
      this.addTo('hipR', -s * a * f, 0, s * a * 0.6 * z);
      this.addTo('hipL', s * a * f, 0, -s * a * 0.6 * z);
      this.addTo('knR', Math.max(0, c * dir) * (48 + run * 35) * k + 6);
      this.addTo('knL', Math.max(0, -c * dir) * (48 + run * 35) * k + 6);
      this.addTo('shR', s * a * 0.55 * f, 0, -5 * k);
      this.addTo('shL', -s * a * 0.8 * f, 0, 5 * k);
      this.addTo('torso', (6 + run * 14) * k * Math.max(0, f), s * 7 * k, c * 2 * k);
      this.addTo('head', -(4 + run * 10) * k * Math.max(0, f), -s * 5 * k);
      this.addTo('cape', (18 + run * 42) * k + Math.sin(this.phase * 2) * 6 * k);
      this.targetLift += Math.abs(c) * 0.06 * k - 0.02;
    } else this.addTo('cape', 5 + breathe * 2.5);
    this.flutter();
  }
  private flutter() {
    if (this.wind > 0.01) this.addTo('cape', this.wind * (48 + Math.sin(this.time * 17) * 13 + Math.sin(this.time * 29) * 7), Math.sin(this.time * 13) * 12 * this.wind);
  }

  /** Поштовх пружини: додатний розтягує тіло, від'ємний сплющує. */
  kick(v: number) { this.squashV += v; }

  /** Присадкувата пружна пластика героя й мешканців. */
  private livelyLocomotion(dt: number, l: Locomotion) {
    const k = clamp(l.speed / 4.5, 0, 1), run = clamp((l.speed - 5) / 3, 0, 1), calm = 1 - k;
    this.calm = calm;
    const breathe = Math.sin(this.time * 2.3), sway = Math.sin(this.time * 1.15);
    // Спокій: вага перетікає з ноги на ногу, погляд блукає
    this.glanceT -= dt;
    if (this.glanceT < 0) { this.glance = Math.random() < 0.5 ? 0 : (Math.random() - 0.5) * 60; this.glanceT = 1.2 + Math.random() * 2.6; }
    this.addTo('hips', 0, 0, sway * 2.2 * calm);
    this.addTo('hipR', 0, 0, -sway * 2.2 * calm); this.addTo('hipL', 0, 0, -sway * 2.2 * calm);
    this.addTo('torso', breathe * 2.4 * calm, sway * 3 * calm, -sway * 1.6 * calm);
    this.addTo('head', -breathe * 2 * calm, this.glance * calm);
    this.addTo('shR', breathe * 3 * calm, 0, -breathe * 1.6 * calm); this.addTo('shL', breathe * 3 * calm, 0, breathe * 1.6 * calm);
    this.addTo('elR', -breathe * 3 * calm);
    this.targetLift += breathe * 0.008 * calm;
    if (k > 0.02) {
      this.phase += dt * (5.5 + l.speed * 1.25) * this.stride;
      const s = Math.sin(this.phase), c = Math.cos(this.phase), side = Math.sign(s) || 1;
      if (side !== this.stepSide) { this.stepSide = side; this.onStep?.(); }
      const a = (40 + run * 22) * k, dir = l.fwd < -0.3 ? -1 : 1, f = Math.abs(l.fwd) * dir, z = l.side, ahead = Math.max(0, f);
      // Бойова стійка розчиняється у ході, щоб ноги крокували рівно
      for (const j of ['hips', 'hipR', 'hipL', 'knR', 'knL'] as const) for (let n = 0; n < 3; n++) this.target[j][n] *= 1 - 0.8 * k;
      const bend = (c0: number) => Math.max(0, c0 * dir) * (66 + run * 40) * k + 10 * k;
      this.addTo('hipR', -s * a * f - 12 * k * ahead, 0, s * a * 0.6 * z - 3 * k);
      this.addTo('hipL', s * a * f - 12 * k * ahead, 0, -s * a * 0.6 * z + 3 * k);
      this.addTo('knR', bend(c)); this.addTo('knL', bend(-c));
      // Таз і плечі крутяться назустріч, корпус перевалюється
      this.addTo('hips', 0, s * 11 * k * f, c * 4 * k);
      this.addTo('torso', (8 + run * 16) * k * ahead, -s * 20 * k * f, -c * 7 * k);
      this.addTo('head', -(6 + run * 13) * k * ahead + Math.abs(c) * 4 * k, s * 9 * k * f, c * 3 * k);
      this.addTo('shR', s * a * 0.7 * f + run * 20, 0, -(8 + run * 14) * k); this.addTo('shL', -s * a * 0.7 * f, 0, (8 + run * 10) * k);
      this.addTo('elR', -12 * k + run * 22); this.addTo('elL', -14 * k - run * 26);
      this.addTo('cape', (20 + run * 44) * k + Math.sin(this.phase * 2) * 9 * k, 0, s * 8 * k);
      this.targetLift += (Math.abs(c) * 0.1 - 0.045) * k;
    } else this.addTo('cape', 5 + breathe * 2.5);
    this.flutter();

    // Пружина сплющення
    this.squashV += (-this.squash * 300 - this.squashV * 17) * dt;
    this.squash = clamp(this.squash + this.squashV * dt, -0.2, 0.2);
    this.body.scale.set(1 - this.squash * 0.55, 1 + this.squash, 1 - this.squash * 0.55);
    // Кліпання: 0,15 с раз на кілька секунд
    this.blink -= dt;
    if (this.blink < -0.15) this.blink = 1.5 + Math.random() * 3.5;
    this.bones.lids.scale.y = this.blink < 0 ? Math.sin((-this.blink / 0.15) * Math.PI) * 0.94 + 0.06 : this.lidRest;
    this.bones.jaw.scale.y = 0.3 + this.mouth * 1.1;
  }

  /** Накласти кліп у момент t з вагою w. */
  apply(c: Clip, t: number, w = 1) {
    let i = 0;
    while (i < c.length - 1 && c[i + 1].t <= t) i++;
    const a = c[i], b = c[Math.min(i + 1, c.length - 1)];
    let k = b.t > a.t ? clamp((t - a.t) / (b.t - a.t), 0, 1) : 0;
    k = k * k * (3 - 2 * k);
    for (const key in b.pose) {
      if (key === 'lift') continue;
      const j = key as Joint;
      const pb = b.pose[j]!, tg = this.target[j], pa = a.pose[j] ?? tg;
      for (let n = 0; n < 3; n++) tg[n] = lerp(tg[n], lerp(pa[n], pb[n], k), w);
    }
    this.targetLift = lerp(this.targetLift, lerp(a.pose.lift ?? 0, b.pose.lift ?? 0, k), w);
  }
  pose(p: Pose, w = 1) {
    for (const key in p) {
      if (key === 'lift') continue;
      const tg = this.target[key as Joint], v = p[key as Joint]!;
      for (let n = 0; n < 3; n++) tg[n] = lerp(tg[n], v[n], w);
    }
    if (p.lift !== undefined) this.targetLift = lerp(this.targetLift, p.lift, w);
  }

  /** Наблизити кістки до цілі; blend 0..1 - частка шляху за кадр. */
  commit(blend: number) {
    for (const j of JOINTS) {
      const c = this.cur[j], t = this.target[j];
      for (let n = 0; n < 3; n++) c[n] = lerp(c[n], t[n], blend);
      this.bones[j].rotation.set(c[0] * D, c[1] * D, c[2] * D);
    }
    this.lift = lerp(this.lift, this.targetLift, blend);
    this.bones.hips.position.y = this.restY + this.lift;
    const still = Math.abs(this.pivot.quaternion.w) > 0.9995; // у перекаті ноги вільні
    this.plant = lerp(this.plant, this.planted && still ? 1 : 0, blend);
    if (this.plant > 0.01) this.plantFeet(blend);
  }

  /** Стопи не провалюються: нога згинається так, щоб підошва лягла на підлогу. */
  private plantFeet(blend: number) {
    const hips = this.bones.hips, { thigh: a, shin: s } = this.leg, max = (a + s) * 0.998;
    const legs = (['R', 'L'] as const).map((side) => {
      const hip = this.bones[`hip${side}`], kn = this.bones[`kn${side}`], fl = this.floors[side];
      const H = new THREE.Vector3(side === 'R' ? -this.leg.x : this.leg.x, 0, 0).applyQuaternion(hips.quaternion).add(hips.position);
      const Qh = hips.quaternion.clone().multiply(hip.quaternion);
      const A = new THREE.Vector3(0, -s, 0).applyQuaternion(kn.quaternion).add(new THREE.Vector3(0, -a, 0)).applyQuaternion(Qh).add(H);
      const f = new THREE.Vector3(0, 0, 1).applyQuaternion(Qh).setY(0).normalize();
      const feel = (k: number) => (this.ground ? clamp(this.ground(A.x + f.x * TOE * k, A.z + f.z * TOE * k), -0.3, 0.3) : 0);
      let g0 = feel(0), g1 = feel(1);
      const heel = feel(-0.6), top = Math.max(g0, g1, heel);
      if (top - Math.min(g0, g1, heel) > 0.16) g0 = g1 = top; // край сходинки: стопа рівно на вищій
      fl[0] = lerp(fl[0], g0, Math.min(1, blend * 0.7));
      fl[1] = lerp(fl[1], g1, Math.min(1, blend * 0.7));
      const floor = fl[0] + ANKLE, near = clamp(1.4 - Math.max(0, A.y - floor) / 0.12, 0, 1);
      A.y = lerp(A.y, A.y < floor ? floor : lerp(A.y, floor, near * this.calm), this.plant);
      return { hip, kn, an: this.bones[`an${side}`], H, Qh, A, f, near, slope: Math.atan2(fl[1] - fl[0], TOE) };
    });
    // Не дістає нога - присідає таз
    let drop = 0;
    for (const l of legs) {
      const flat = Math.hypot(l.A.x - l.H.x, l.A.z - l.H.z), reach = Math.sqrt(Math.max(0.01, max * max - flat * flat));
      drop = Math.max(drop, l.H.y - l.A.y - reach);
    }
    drop = Math.min(drop, 0.2);
    hips.position.y -= drop;
    const back = hips.quaternion.clone().invert();
    for (const l of legs) {
      l.H.y -= drop;
      const to = l.A.clone().sub(l.H), d = clamp(to.length(), 0.08, max);
      l.kn.quaternion.setFromAxisAngle(AXIS_X, Math.PI - Math.acos(clamp((a * a + s * s - d * d) / (2 * a * s), -1, 1)));
      const from = new THREE.Vector3(0, -s, 0).applyQuaternion(l.kn.quaternion).add(new THREE.Vector3(0, -a, 0)).applyQuaternion(l.Qh);
      const Q = new THREE.Quaternion().setFromUnitVectors(from.normalize(), to.normalize()).multiply(l.Qh);
      l.hip.quaternion.copy(back).multiply(Q);
      const shin = Q.multiply(l.kn.quaternion);
      const sole = new THREE.Quaternion().setFromEuler(new THREE.Euler(-l.slope, Math.atan2(l.f.x, l.f.z), 0, 'YXZ'));
      l.an.quaternion.copy(shin).invert().multiply(shin.clone().slerp(sole, l.near * this.plant));
    }
  }

  get flash() { return this.material.userData.uFlash.value as number; }
  set flash(v: number) { this.material.userData.uFlash.value = v; }
  set dissolve(v: number) { this.material.userData.uDissolve.value = v; }

  dispose() {
    this.root.removeFromParent();
    this.root.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } });
  }
}
