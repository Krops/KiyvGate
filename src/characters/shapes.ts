import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { seeded } from '../core/math';

/** Одиничні форми, з яких складено всіх персонажів. */
export const sphere = new THREE.SphereGeometry(1, 28, 20);
export const dome = new THREE.SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2);
export const rbox = new RoundedBoxGeometry(1, 1, 1, 4, 0.2);
export const box = new THREE.BoxGeometry(1, 1, 1);
export const cyl = new THREE.CylinderGeometry(1, 1, 1, 26);
export const hex = new THREE.CylinderGeometry(1, 1, 1, 6);
export const cone = new THREE.ConeGeometry(1, 1, 8);
export const torus = new THREE.TorusGeometry(1, 0.22, 12, 32);
/** Тонкий обідок. */
export const ring = new THREE.TorusGeometry(1, 0.055, 8, 36);
export const taper = new THREE.CylinderGeometry(0.72, 1, 1, 22);
export const flare = new THREE.CylinderGeometry(1, 0.7, 1, 22);


/** Голова: широкі щоки, вузьке підборіддя, пласкувате обличчя. */
export const skull = (() => {
  const g = new THREE.SphereGeometry(1, 28, 20).rotateY(-Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), z = p.getZ(i);
    const y = p.getY(i);
    if (y < 0) { x *= 1 - 0.4 * (-y) ** 1.6; z *= 1 - 0.16 * (-y) ** 1.6; }
    x *= 1 + 0.07 * Math.exp(-(((y + 0.28) / 0.28) ** 2));
    if (z > 0) z *= 0.93;
    p.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals();
  return g;
})();

/** Пасмо волосся: гранований клин від y=0 до y=1, вигнутий у бік +Z. */
export const lock = (() => {
  const g = new THREE.ConeGeometry(1, 1, 9, 9).translate(0, 0.5, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), fat = y < 0.98 ? 1 + 0.55 * Math.sin(Math.min(1, y * 1.5) * Math.PI) : 1;
    p.setXYZ(i, p.getX(i) * fat, y, p.getZ(i) * fat * 0.7 + 0.5 * y * y);
  }
  return toCreasedNormals(g, 0.75);
})();

export type Profile = [number, number][];
const D = Math.PI / 180;

/**
 * Латна пластина: профіль [радіус, висота] знизу вгору, обернутий на ±half градусів навколо +Z.
 * Має товщину, а push видовжує її вперед, як рило забрала чи ребро наголінка.
 */
export function plateGeo(profile: Profile, half = 180, thick = 0.07, push = 0) {
  const cols = Math.max(8, Math.round(half / 7)), pos: number[] = [];
  const sec: Profile = [...profile, ...[...profile].reverse().map(([r, y]): [number, number] => [Math.max(0.001, r - thick), y - (r < thick ? thick : 0)])];
  const pt = (c: number, k: number) => {
    const a = (-half + (2 * half * c) / cols) * D, [r, y] = sec[k % sec.length];
    const z = Math.cos(a) * r;
    return [Math.sin(a) * r, y, z > 0 ? z * (1 + push * Math.cos(a) ** 6) : z];
  };
  const quad = (a: number[], b: number[], c: number[], d: number[]) => pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  for (let c = 0; c < cols; c++) for (let k = 0; k < sec.length; k++) quad(pt(c, k), pt(c + 1, k), pt(c + 1, k + 1), pt(c, k + 1));
  if (half < 180) for (let i = 0, m = sec.length; i < profile.length - 1; i++) {
    quad(pt(cols, i), pt(cols, m - 1 - i), pt(cols, m - 2 - i), pt(cols, i + 1));
    quad(pt(0, m - 1 - i), pt(0, i), pt(0, i + 1), pt(0, m - 2 - i));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return toCreasedNormals(g, 0.7);
}
/** Валик по краю пластини. */
export function edgeGeo(r: number, y: number, half: number, tube: number, push = 0) {
  const g = new THREE.TorusGeometry(r, tube, 8, Math.max(8, Math.round(half / 5)), 2 * half * D).rotateZ((90 - half) * D).rotateX(Math.PI / 2).translate(0, y, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getZ(i) > 0) p.setZ(i, p.getZ(i) * (1 + push * Math.max(0, p.getZ(i) / Math.hypot(p.getX(i), p.getZ(i))) ** 6));
  return g;
}
/** Ряд заклепок уздовж краю. */
export function rivetGeo(r: number, y: number, half: number, n: number, size: number) {
  return mergeGeometries(Array.from({ length: n }, (_, i) => {
    const a = (-half + (2 * half * (i + 0.5)) / n) * D;
    return new THREE.SphereGeometry(size, 7, 5).translate(Math.sin(a) * r, y, Math.cos(a) * r);
  }))!;
}
/** Ріг, кіготь, хвіст: конус, загнутий на bend градусів у бік +Z, з кільцями росту. */
export function hornGeo(len: number, r: number, bend: number, rings = 0, tip = 0.02, side = 0) {
  const N = 14, M = 10, pos: number[] = [], idx: number[] = [];
  let y = 0, z = 0, x = 0;
  for (let i = 0; i <= N; i++) {
    const t = i / N, a = bend * D * t, s = side * D * t;
    const w = r * ((1 - t) ** 0.85 * (1 - tip) + tip) * (1 + (rings ? 0.1 * Math.max(0, Math.sin(t * rings * Math.PI * 2)) : 0));
    for (let j = 0; j < M; j++) {
      const q = (j / M) * Math.PI * 2, u = Math.cos(q) * w, v = Math.sin(q) * w;
      pos.push(x + u, y - v * Math.sin(a), z + v * Math.cos(a));
      if (i < N) { const k = i * M + j, l = i * M + ((j + 1) % M); idx.push(k, k + M, l, l, k + M, l + M); }
    }
    y += Math.cos(a) * (len / N); z += Math.sin(a) * (len / N); x += Math.sin(s) * (len / N);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  return g;
}
/** Брила зі сколами. */
export const crag = (() => {
  const g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position, r = seeded(5), seen = new Map<string, number>();
  for (let i = 0; i < p.count; i++) {
    const key = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(3)).join();
    if (!seen.has(key)) seen.set(key, 0.86 + r() * 0.24);
    const k = seen.get(key)!;
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k);
  }
  g.computeVertexNormals();
  return g;
})();
/** Полотнище: ширина 1, від y=0 до y=-1, зі складками й пошарпаним краєм. */
export const drape = (() => {
  const g = new THREE.BoxGeometry(1, 1, 1, 12, 14, 1).translate(0, -0.5, 0), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), t = -y;
    const tear = t > 0.85 ? (Math.sin(x * 23) * 0.5 + Math.sin(x * 51 + 1) * 0.5) * 0.09 : 0;
    p.setXYZ(i, x * (0.86 + 0.22 * t), y - tear, p.getZ(i) + Math.sin(x * 13 + t * 2) * 1.1 * t + t * t * 1.6);
  }
  g.computeVertexNormals();
  return g;
})();
/** Стилізований тризуб, висота близько 1. */
export const trident = (() => {
  const mk = (pts: [number, number][]) => new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), { depth: 0.12, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.02, bevelSegments: 1 });
  const wing: [number, number][] = [[-.4, .5], [-.24, .3], [-.26, -.02], [-.12, -.1], [-.02, -.22], [-.09, -.27], [-.4, -.27]];
  return mergeGeometries([
    mk([[0, .5], [.075, .28], [.05, .02], [.1, -.26], [0, -.5], [-.1, -.26], [-.05, .02], [-.075, .28]]),
    mk(wing), mk(wing.map(([x, y]): [number, number] => [-x, y]).reverse()),
  ])!;
})();
