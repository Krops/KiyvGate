import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { K, characterMaterial, glowMaterial, type Kind } from '../render/materials';
import { clamp, lerp } from '../core/math';

export const JOINTS = ['hips', 'torso', 'head', 'shR', 'elR', 'wrR', 'shL', 'elL', 'wrL', 'hipR', 'knR', 'hipL', 'knL', 'cape', 'lids', 'jaw', 'anR', 'anL', 'braid'] as const;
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
  hipR: 'hips', knR: 'hipR', hipL: 'hips', knL: 'hipL', cape: 'torso', lids: 'head', jaw: 'head', anR: 'knR', anL: 'knL', braid: 'head',
};
const D = Math.PI / 180;
/** Розтяг кісток по осях відносно намальованого скелета. */
export type Frame = Partial<Record<Joint, Vec3>>;
const ONE: Vec3 = [1, 1, 1];

/** Крива через ключі [фаза 0..1, значення...], що замикається в коло. */
function cycle(...keys: number[][]) {
  const n = keys.length;
  return (p: number, col = 1) => {
    p -= Math.floor(p);
    let i = n - 1;
    for (let k = 0; k < n; k++) if (keys[k][0] <= p) i = k;
    const at = (k: number) => { const m = ((k % n) + n) % n; return [keys[m][0] + Math.floor(k / n), keys[m][col]]; };
    if (p < keys[0][0]) i = -1;
    const [t0, a] = at(i - 1), [t1, b] = at(i), [t2, c] = at(i + 1), [t3, d] = at(i + 2);
    const h = t2 - t1, u = (p - t1) / h, m1 = ((c - a) / (t2 - t0)) * h, m2 = ((d - b) / (t3 - t1)) * h;
    return (2 * u ** 3 - 3 * u * u + 1) * b + (u ** 3 - 2 * u * u + u) * m1 + (3 * u * u - 2 * u ** 3) * c + (u ** 3 - u * u) * m2;
  };
}
/**
 * Біг дворфа, одна нога за цикл: стегно, коліно, стопа. 0 - п'ята торкає землі, 0,35 - відштовхнулась,
 * далі нога летить позаду, коліно виноситься вперед до пояса і гомілка викидається під новий крок.
 */
const RUN_LEG = cycle([0, -38, 20, -8], [0.1, -30, 54, 0], [0.24, 6, 38, 0], [0.35, 40, 14, 34], [0.45, 46, 36, 46], [0.57, 22, 88, 34], [0.68, -14, 106, 16], [0.78, -62, 94, 4], [0.87, -90, 74, -10], [0.95, -66, 26, -20]);
/** Таз за півцикла: просів під вагою, потім стрибок. */
const RUN_LIFT = cycle([0, 0.02], [0.2, -0.085], [0.46, -0.03], [0.7, 0.11], [0.86, 0.13]);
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
  /** Суглоби у намальованому й у справжньому скелеті. */
  private world = {} as Record<Joint, THREE.Vector3>;
  private placed = {} as Record<Joint, THREE.Vector3>;

  /** Справжні розміри скелета після перебудови постави. */
  readonly dims: RigDims;

  /**
   * drawn - скелет, у якому намальовано деталі. frame розтягує кожну кістку разом з усім, що на ній:
   * так одна й та сама модель і одяг лягають на іншу статуру.
   */
  constructor(drawn: RigDims = HUMAN, private frame: Frame = {}) {
    const d = drawn;
    const local: Record<Joint, Vec3> = {
      hips: [0, d.hipY, 0], torso: [0, 0.04, 0], head: [0, d.torso, 0],
      shR: [-d.shoulderX, d.shoulderY, 0], elR: [0, -d.arm, 0], wrR: [0, -d.fore, 0],
      shL: [d.shoulderX, d.shoulderY, 0], elL: [0, -d.arm, 0], wrL: [0, -d.fore, 0],
      hipR: [-d.legX, 0, 0], knR: [0, -d.thigh, 0], hipL: [d.legX, 0, 0], knL: [0, -d.thigh, 0],
      cape: [0, d.shoulderY + 0.04, -0.2],
      // LED-очі й вуса рухаються масштабом, а не поворотом
      lids: [0, 0.262, 0], jaw: [0, 0.15, 0],
      braid: [0, 0.48, -0.05],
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
    const k = (j: Joint) => frame[j] ?? ONE;
    const thigh = d.thigh * k('hipR')[1], shin = (d.hipY - d.thigh - ANKLE) * k('knR')[1];
    this.dims = {
      hipY: thigh + shin + ANKLE, thigh, torso: d.torso * k('torso')[1], legX: d.legX * k('hips')[0],
      shoulderX: d.shoulderX * k('torso')[0], shoulderY: d.shoulderY * k('torso')[1], arm: d.arm * k('shR')[1], fore: d.fore * k('elR')[1],
    };
    for (const j of JOINTS) {
      const q = PARENT[j];
      if (q) this.bones[j].position.multiply(new THREE.Vector3(...k(q)));
      else this.bones[j].position.y = this.dims.hipY;
      this.placed[j] = this.bones[j].position.clone();
      if (q) this.placed[j].add(this.placed[q]);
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
  /** Переносить деталь з намальованого скелета у справжній, за вагами кісток. */
  private fit(g: THREE.BufferGeometry) {
    const P = g.attributes.position, N = g.attributes.normal, I = g.attributes.skinIndex, W = g.attributes.skinWeight;
    const v = new THREE.Vector3(), n = new THREE.Vector3(), out = new THREE.Vector3(), no = new THREE.Vector3(), t = new THREE.Vector3(), k = new THREE.Vector3();
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i); n.fromBufferAttribute(N, i); out.set(0, 0, 0); no.set(0, 0, 0);
      for (let c = 0; c < 4; c++) {
        const w = W.getComponent(i, c);
        if (!w) continue;
        const j = JOINTS[I.getComponent(i, c)];
        k.set(...(this.frame[j] ?? ONE));
        out.addScaledVector(t.copy(v).sub(this.world[j]).multiply(k).add(this.placed[j]), w);
        no.addScaledVector(t.copy(n).divide(k), w);
      }
      P.setXYZ(i, out.x, out.y, out.z);
      no.normalize();
      N.setXYZ(i, no.x, no.y, no.z);
    }
  }
  private store(g: THREE.BufferGeometry, glow: boolean) {
    this.fit(g);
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

export interface RigOptions {
  /** Наскільки голова висунута вперед і втягнута в плечі. */ neck?: [number, number];
  rim?: number; scale?: number; idle?: Pose; stride?: number;
  /** Людська пластика: пружна хода, розмах, кліпання, погляд по боках. */ lively?: boolean;
  /** Масштаб голови разом з екраном і шоломом. */ head?: number }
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
  private flop = 0;
  private flopV = 0;
  private plant = 0;
  private calm = 1;
  /** Вага опорної ноги під час бігу: вона стоїть на підлозі, а не ковзає над нею. */
  private grip = { R: 0, L: 0 };
  private floors = { R: [0, 0], L: [0, 0] };
  /** Зброя в правій руці: 0 - немає, 1 - легка (не задирається вгору), 2 - важка (менший розмах). */
  hold: 0 | 1 | 2 = 0;
  /** Щит на лівій руці: вона тримається попереду й майже не розмахує. */
  shielded = false;
  /** Наскільки відкритий рот, 0..1. */
  mouth = 0;
  private meshes: THREE.SkinnedMesh[] = [];
  private lively: boolean;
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
    if (o.neck) { this.bones.head.position.z += o.neck[0]; this.bones.head.position.y -= o.neck[1]; }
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
    // Постава: груди вперед, кулаки відставлені від боків
    this.addTo('torso', 4 * calm); this.addTo('head', -4 * calm);
    this.addTo('shR', 0, 0, -5 * calm); this.addTo('shL', 0, 0, 5 * calm);
    this.grip.R = this.grip.L = 0;
    if (k > 0.02) {
      const dir = l.fwd < -0.3 ? -1 : 1, f = Math.abs(l.fwd), z = l.side, ahead = Math.max(0, l.fwd), amp = k * (0.96 + run * 0.1);
      this.phase += dt * (6.6 + l.speed * 0.95) * this.stride * dir;
      const turn = this.phase / (Math.PI * 2), pR = turn - Math.floor(turn), pL = (pR + 0.5) % 1;
      const side = pR < 0.5 ? 1 : -1;
      if (side !== this.stepSide) { this.stepSide = side; this.onStep?.(); }
      // Бойова стійка розчиняється у ході, щоб ноги крокували рівно
      for (const j of ['hips', 'hipR', 'hipL', 'knR', 'knL'] as const) for (let n = 0; n < 3; n++) this.target[j][n] *= 1 - k;
      const reach = 0.3 + 0.7 * f; // боком крок коротший
      for (const [sd, p, m] of [['R', pR, -1], ['L', pL, 1]] as const) {
        const swing = -Math.cos((p - 0.92) * Math.PI * 2);
        this.addTo(`hip${sd}`, RUN_LEG(p, 1) * amp * reach, 0, m * 4 * k - swing * 24 * k * z * dir);
        this.addTo(`kn${sd}`, RUN_LEG(p, 2) * amp * (0.6 + 0.4 * f));
        this.addTo(`an${sd}`, RUN_LEG(p, 3) * amp * f);
        this.grip[sd] = k * clamp(Math.min((p + 0.04) / 0.06, (0.31 - p) / 0.08), 0, 1);
      }
      // w = 1: права рука попереду разом з лівою ногою; плечі крутяться назустріч тазу
      const w = Math.cos((pR - 0.42) * Math.PI * 2), roll = Math.sin((pR + 0.02) * Math.PI * 2), hop = RUN_LIFT(pR * 2);
      this.addTo('hips', 5 * k * ahead, w * 12 * k * f, -roll * 5 * k);
      this.addTo('torso', (19 + run * 7) * k * ahead - hop * 60 * k, w * 24 * k * f, roll * 7 * k);
      this.addTo('head', -(21 + run * 6) * k * ahead + hop * 40 * k, -w * 27 * k * f, -roll * 3 * k);
      // Важкі руки: зігнуті, відставлені; кулак виноситься до грудей і відходить за стегно
      const swing = k * (0.35 + 0.65 * f);
      for (const [sd, m] of [['R', -1], ['L', 1]] as const) {
        const u = -m * w, sh = this.target[`sh${sd}`], el = this.target[`el${sd}`];
        const to = [-8 - u * 48, -m * (6 + u * 16), m * (22 - u * 8)];
        const guard = sd === 'L' && this.shielded, arm = swing * (sd === 'R' && this.hold === 2 ? 0.5 : 0.92);
        if (guard) { to[0] = -50 - u * 10; to[1] = 14; to[2] = 20; }
        for (let n = 0; n < 3; n++) sh[n] = lerp(sh[n], to[n], arm);
        el[0] = lerp(el[0], guard ? -84 : -62 - u * 18, arm);
      }
      if (this.hold === 1) this.addTo('wrR', (18 + w * 38) * k * f);
      this.addTo('cape', (20 + run * 44) * k + hop * 90 * k, 0, roll * 8 * k);
      this.targetLift += hop * amp;
    } else this.addTo('cape', 5 + breathe * 2.5);
    this.flutter();

    // Хвостики відстають від рухів тіла: підлітають на приземленні й гойдаються
    this.flopV += (-this.flop * 130 - this.flopV * 9 - (this.targetLift - this.lift) * 2600) * dt;
    this.flop = clamp(this.flop + this.flopV * dt, -16, 9);
    // Пружина сплющення
    this.squashV += (-this.squash * 300 - this.squashV * 17) * dt;
    this.squash = clamp(this.squash + this.squashV * dt, -0.2, 0.2);
    this.body.scale.set(1 - this.squash * 0.55, 1 + this.squash, 1 - this.squash * 0.55);
    // Кліпання: 0,15 с раз на кілька секунд
    this.blink -= dt;
    if (this.blink < -0.15) this.blink = 1.5 + Math.random() * 3.5;
    this.bones.lids.scale.y = (this.blink < 0 ? 1 - Math.sin((-this.blink / 0.15) * Math.PI) * 0.94 : 1) - this.mouth * 0.12;
    this.bones.jaw.scale.y = 1 + this.mouth * 0.4;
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
    if (this.lively) {
      // Хвостики пружно хитаються навколо маківки
      const c = this.cur;
      this.bones.braid.rotation.set((this.flop * 0.7 - (c.hips[0] + c.torso[0]) * 0.1) * D, 0, -(c.head[2] + c.torso[2]) * 0.25 * D);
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
      const slope = Math.atan2(fl[1] - fl[0], TOE), flat = fl[0] + ANKLE, grip = Math.max(this.calm, this.grip[side]);
      const near = clamp(1.4 - Math.max(0, A.y - flat) / 0.12, 0, 1) * (this.lively ? grip : 1);
      // Стопа у світі: від розслабленої до тієї, що лежить на підлозі
      const sole = new THREE.Quaternion().setFromEuler(new THREE.Euler(-slope, Math.atan2(f.x, f.z), 0, 'YXZ'));
      const foot = Qh.clone().multiply(kn.quaternion).multiply(this.bones[`an${side}`].quaternion).slerp(sole, near * this.plant);
      // Відтягнутий носок чи п'ята нижчі за щиколотку: нога піднімається рівно настільки
      const below = (z: number) => z * Math.tan(slope) - new THREE.Vector3(0, -ANKLE, z).applyQuaternion(foot).y - ANKLE;
      const floor = flat + (this.lively ? Math.max(0, below(TOE * 1.2), below(-TOE * 0.65)) : 0);
      A.y = lerp(A.y, A.y < floor ? floor : lerp(A.y, floor, near * grip), this.plant);
      return { hip, kn, an: this.bones[`an${side}`], foot, H, Qh, A };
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
      l.an.quaternion.copy(Q.multiply(l.kn.quaternion)).invert().multiply(l.foot);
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
