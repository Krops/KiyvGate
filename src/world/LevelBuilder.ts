import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { ColliderLayer, CollisionWorld } from '../core/CollisionWorld';
import { K, glowMaterial, worldMaterial, type Kind } from '../render/materials';
import { kindOfColor } from './palette';
import { signTexture, type SignOpts } from '../render/signs';
import { seeded } from '../core/math';

const D = Math.PI / 180;
const idx = (g: THREE.BufferGeometry) => {
  if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]);
  return g;
};
/** Одиничні форми: висота 1, основа в центрі. */
function extrude(s: THREE.Shape, segments: number) {
  const g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false, curveSegments: segments }).translate(0, 0, -0.5);
  return idx(g);
}
/** Камінь: неправильний багатогранник зі сколами. */
function rock(seed: number) {
  const g = new THREE.IcosahedronGeometry(0.5, 1), p = g.attributes.position, r = seeded(seed), seen = new Map<string, number>();
  for (let i = 0; i < p.count; i++) {
    const key = [p.getX(i), p.getY(i), p.getZ(i)].map((q) => q.toFixed(3)).join();
    if (!seen.has(key)) seen.set(key, 0.78 + r() * 0.34);
    const k = seen.get(key)!;
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k);
  }
  g.computeVertexNormals();
  return idx(g);
}
export const SHAPES = {
  box: idx(new THREE.BoxGeometry(1, 1, 1)),
  rbox: idx(new RoundedBoxGeometry(1, 1, 1, 2, 0.12)),
  /** М'який мішок. */ bag: idx(new RoundedBoxGeometry(1, 1, 1, 2, 0.38)),
  cyl: idx(new THREE.CylinderGeometry(0.5, 0.5, 1, 20)),
  /** Тонкі труби й дроти. */ pipe: idx(new THREE.CylinderGeometry(0.5, 0.5, 1, 7)),
  taper: idx(new THREE.CylinderGeometry(0.36, 0.5, 1, 12)),
  cone: idx(new THREE.ConeGeometry(0.5, 1, 14)),
  ball: idx(new THREE.SphereGeometry(0.5, 20, 14)),
  rock: rock(3),
  torus: idx(new THREE.TorusGeometry(0.5, 0.14, 10, 28).rotateX(Math.PI / 2)),
  /** Півкільце арки у площині XY: ширина 1, висота 0.5 від низу. */
  arch: extrude((() => {
    const s = new THREE.Shape();
    s.absarc(0, -0.5, 0.5, 0, Math.PI, false);
    s.absarc(0, -0.5, 0.36, Math.PI, 0, true);
    return s;
  })(), 10),
  /** Засклене півколо або глухе поле під аркою. */
  lunette: extrude(new THREE.Shape().absarc(0, -0.5, 0.5, 0, Math.PI, false), 10),
  /** Стіна з арковим отвором: ширина і висота 1, отвір до низу. */
  archway: extrude((() => {
    const s = new THREE.Shape([[-.5, -.5], [-.5, .5], [.5, .5], [.5, -.5], [.36, -.5]].map(([x, y]) => new THREE.Vector2(x, y)));
    s.absarc(0, 0.02, 0.36, 0, Math.PI, false);
    s.lineTo(-0.36, -0.5);
    return s;
  })(), 10),
  /** Трикутний фронтон. */
  gable: extrude(new THREE.Shape([[-.5, -.5], [.5, -.5], [0, .5]].map(([x, y]) => new THREE.Vector2(x, y))), 1),
  /** Балясина й ваза. */
  baluster: idx(new THREE.LatheGeometry([[0.001, -.5], [.4, -.5], [.4, -.42], [.2, -.36], [.45, -.14], [.4, .02], [.18, .28], [.2, .36], [.42, .42], [.42, .5], [.001, .5]].map(([x, y]) => new THREE.Vector2(x, y)), 8)),
  wedge: idx((() => {
    // Клин: підйом уздовж +Z
    const s = new THREE.BufferGeometry();
    const v = [-.5, -.5, -.5, .5, -.5, -.5, .5, -.5, .5, -.5, -.5, .5, -.5, .5, .5, .5, .5, .5];
    s.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    s.setIndex([0, 1, 2, 0, 2, 3, 0, 4, 5, 0, 5, 1, 3, 2, 5, 3, 5, 4, 0, 3, 4, 1, 5, 2]);
    const g = s.toNonIndexed();
    g.computeVertexNormals();
    return g;
  })()),
};
export type Shape = keyof typeof SHAPES;
/** Легші версії круглих форм для дрібних деталей: на розмірі до пів метра різниці не видно. */
const SMALL: Partial<Record<Shape, THREE.BufferGeometry>> = {
  torus: idx(new THREE.TorusGeometry(0.5, 0.14, 5, 14).rotateX(Math.PI / 2)),
  ball: idx(new THREE.SphereGeometry(0.5, 12, 8)),
  cyl: idx(new THREE.CylinderGeometry(0.5, 0.5, 1, 10)),
  rbox: idx(new RoundedBoxGeometry(1, 1, 1, 1, 0.12)),
};
export interface PutOpts {
  /** Шар колізії: world блокує і камеру, prop - лише рух. */ c?: ColliderLayer;
  glow?: boolean; /** Поворот у градусах. */ r?: [number, number, number];
  /** Розкид яскравості. */ jit?: number; noAo?: boolean;
  /** Вид поверхні; без нього береться з палітри за кольором. */ m?: Kind;
}
/** Переводить дробові трійки в цілі; якщо комірка має чотири числа, четверте лишається нулем. */
function pack<T extends Int8Array | Uint16Array>(out: T, from: number[], scale: number): T {
  const step = (out.length / from.length) * 3;
  for (let i = 0, o = 0; i < from.length; i += 3, o += step) for (let n = 0; n < 3; n++) out[o + n] = Math.round(Math.min(1, from[i + n]) * scale);
  return out;
}
interface Chunk { pos: number[]; nor: number[]; col: number[]; kind: number[]; index: number[]; glow: boolean; surface: boolean }

const v = new THREE.Vector3(), n3 = new THREE.Matrix3(), col = new THREE.Color();

/**
 * Накопичує примітиви і зливає їх у кілька мешів на ділянку.
 * Так світ із десятків тисяч деталей лишається у межах кількох десятків draw calls.
 */
export class LevelBuilder {
  readonly rng: () => number;
  readonly surface = new THREE.Group();
  readonly under = new THREE.Group();
  private stack = [new THREE.Matrix4()];
  private chunks = new Map<string, Chunk>();
  private solids: Record<ColliderLayer, { pos: number[]; index: number[] }> = { world: { pos: [], index: [] }, prop: { pos: [], index: [] } };

  constructor(seed = 1986, /** Висота, вище якої геометрія належить поверхні. */ private surfaceY = 12) { this.rng = seeded(seed); }

  /** Тимчасово власна послідовність випадкових чисел: оздоблення не зсуває решту рівня. */
  own(seed: number, fn: () => void) {
    const self = this as { rng: () => number }, keep = this.rng;
    self.rng = seeded(seed);
    fn();
    self.rng = keep;
  }
  r(a: number, b: number) { return a + this.rng() * (b - a); }
  pick<T>(list: readonly T[]) { return list[Math.floor(this.rng() * list.length)]; }
  chance(p: number) { return this.rng() < p; }

  /** Локальна система координат для групи деталей. */
  at(x: number, y: number, z: number, yawDeg: number, fn: () => void, tilt: [number, number] = [0, 0]) {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt[0] * D, yawDeg * D, tilt[1] * D, 'YXZ')),
      new THREE.Vector3(1, 1, 1));
    this.stack.push(this.top.clone().multiply(m));
    fn();
    this.stack.pop();
  }
  private get top() { return this.stack[this.stack.length - 1]; }
  world(x: number, y: number, z: number) { return new THREE.Vector3(x, y, z).applyMatrix4(this.top); }

  /** y - низ деталі (до повороту). */
  put(shape: Shape, x: number, y: number, z: number, w: number, h: number, d: number, color: number, o: PutOpts = {}) {
    const r = o.r ?? [0, 0, 0];
    const m = this.top.clone().multiply(new THREE.Matrix4().compose(
      new THREE.Vector3(x, y + h / 2, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0] * D, r[1] * D, r[2] * D, 'YXZ')),
      new THREE.Vector3(w, h, d)));
    this.raw((Math.max(w, d) < 0.5 && SMALL[shape]) || SHAPES[shape], m, color, o);
    if (o.c) this.collide(shape === 'box' || shape === 'wedge' || shape === 'cyl' ? SHAPES[shape] : SHAPES.box, m, o.c);
    return this;
  }
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: number, o?: PutOpts) { return this.put('box', x, y, z, w, h, d, color, o); }

  /** Готова геометрія у поточній системі координат. */
  mesh(g: THREE.BufferGeometry, color: number, o?: PutOpts) { this.raw(g, this.top, color, o); return this; }

  /** Лише колізія, без вигляду. */
  solid(x: number, y: number, z: number, w: number, h: number, d: number, layer: ColliderLayer = 'world', r: [number, number, number] = [0, 0, 0], shape: Shape = 'box') {
    this.collide(SHAPES[shape], this.top.clone().multiply(new THREE.Matrix4().compose(
      new THREE.Vector3(x, y + h / 2, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0] * D, r[1] * D, r[2] * D, 'YXZ')),
      new THREE.Vector3(w, h, d))), layer);
    return this;
  }

  raw(g: THREE.BufferGeometry, m: THREE.Matrix4, color: number, o: PutOpts = {}) {
    const e = m.elements, surface = e[13] > this.surfaceY;
    const key = `${Math.floor(e[14] / 45)}|${Math.floor(e[12] / 50)}|${o.glow ? 1 : 0}|${surface ? 1 : 0}`;
    let k = this.chunks.get(key);
    if (!k) this.chunks.set(key, (k = { pos: [], nor: [], col: [], kind: [], index: [], glow: !!o.glow, surface }));
    const p = g.attributes.position, n = g.attributes.normal, ix = g.index!;
    const base = k.pos.length / 3;
    n3.getNormalMatrix(m);
    const flip = m.determinant() < 0;
    const j = o.glow ? 1 : 1 + (this.rng() - 0.5) * (o.jit ?? 0.14);
    col.set(color).multiplyScalar(j);
    const kind = K[o.m ?? kindOfColor(color)];
    for (let i = 0; i < p.count; i++) {
      const ly = p.getY(i);
      v.fromBufferAttribute(p, i).applyMatrix4(m);
      k.pos.push(v.x, v.y, v.z);
      v.fromBufferAttribute(n, i).applyMatrix3(n3).normalize();
      k.nor.push(v.x, v.y, v.z);
      // Дешеве затінення знизу: предмети виглядають мальованими.
      const ao = o.glow || o.noAo ? 1 : 0.74 + 0.26 * Math.min(1, Math.max(0, ly + 0.5));
      k.col.push(col.r * ao, col.g * ao, col.b * ao);
      if (!o.glow) k.kind.push(kind);
    }
    for (let i = 0; i < ix.count; i += 3) {
      const a = base + ix.getX(i), b = base + ix.getX(i + 1), c = base + ix.getX(i + 2);
      if (flip) k.index.push(a, c, b); else k.index.push(a, b, c);
    }
  }
  collide(g: THREE.BufferGeometry, m: THREE.Matrix4, layer: ColliderLayer) {
    const s = this.solids[layer], base = s.pos.length / 3, p = g.attributes.position, ix = g.index!;
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m); s.pos.push(v.x, v.y, v.z); }
    for (let i = 0; i < ix.count; i++) s.index.push(base + ix.getX(i));
  }

  /** Вивіска з текстом, лицем у +Z локальної системи. */
  sign(text: string, x: number, y: number, z: number, w: number, h: number, yawDeg: number, o: SignOpts & { glow?: number } = {}) {
    const map = signTexture(text, { w: 512, h: Math.round((512 * h) / w), ...o });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({
      map, color: new THREE.Color().setScalar(o.glow ?? 0.55), transparent: !o.bg, side: THREE.DoubleSide, depthWrite: !!o.bg,
    }));
    m.applyMatrix4(this.top.clone().multiply(new THREE.Matrix4().makeRotationY(yawDeg * D).setPosition(x, y, z)));
    (m.position.y > this.surfaceY ? this.surface : this.under).add(m);
    return m;
  }

  build(root: THREE.Group, collision: CollisionWorld) {
    const solid = worldMaterial(), glow = glowMaterial(1.35);
    for (const k of this.chunks.values()) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(k.pos, 3));
      // Нормалі у 8 бітах, колір у 16: відеопам'яті йде на третину менше
      g.setAttribute('normal', new THREE.BufferAttribute(pack(new Int8Array((k.nor.length / 3) * 4), k.nor, 127), 4, true));
      g.setAttribute('color', new THREE.BufferAttribute(pack(new Uint16Array(k.col.length), k.col, 65535), 3, true));
      if (!k.glow) g.setAttribute('aKind', new THREE.BufferAttribute(Float32Array.from(k.kind), 1));
      g.setIndex(k.pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(k.index, 1) : new THREE.Uint16BufferAttribute(k.index, 1));
      const m = new THREE.Mesh(g, k.glow ? glow : solid);
      m.castShadow = k.surface && !k.glow;
      m.receiveShadow = !k.glow;
      (k.surface ? this.surface : this.under).add(m);
    }
    root.add(this.surface, this.under);
    for (const layer of ['world', 'prop'] as const) {
      const s = this.solids[layer];
      if (!s.pos.length) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(s.pos, 3));
      g.setIndex(s.index);
      collision.addGeometry(g, layer);
    }
    this.chunks.clear();
  }
}
