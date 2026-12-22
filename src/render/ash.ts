import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { seeded } from '../core/math';
import { setKind } from './materials';

let cached: THREE.BufferGeometry | null = null;

/** Купка попелу з уламками рогів і жаринами; одна геометрія на всі рештки. */
export function ashGeometry() {
  if (cached) return cached;
  const r = seeded(13), parts: THREE.BufferGeometry[] = [];
  const add = (g: THREE.BufferGeometry, color: number) => {
    const n = g.index ? g.toNonIndexed() : g, c = new THREE.Color(color), a = new Float32Array(n.attributes.position.count * 3);
    for (let i = 0; i < a.length; i += 3) c.toArray(a, i);
    n.setAttribute('color', new THREE.BufferAttribute(a, 3));
    n.deleteAttribute('uv');
    n.computeVertexNormals();
    parts.push(n);
  };
  add(new THREE.ConeGeometry(0.72, 0.26, 11).translate(0, 0.12, 0), 0x77727a);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * 6.28 + r(), d = 0.3 + r() * 0.22, s = 0.24 + r() * 0.16;
    add(new THREE.ConeGeometry(s, s * 0.55, 8).translate(Math.cos(a) * d, s * 0.24, Math.sin(a) * d), i % 2 ? 0x8e8890 : 0x57525a);
  }
  // Роги й кістки стирчать із попелу
  for (const [x, z, rz, rx] of [[-0.16, 0.1, 0.7, 0.2], [0.2, 0.02, -0.8, -0.2], [0.02, -0.3, 0.2, -1]]) {
    add(new THREE.ConeGeometry(0.055, 0.34, 6).rotateX(rx).rotateZ(rz).translate(x, 0.28, z), 0xd8c6a4);
  }
  // Жарини
  for (let i = 0; i < 8; i++) {
    const a = r() * 6.28, d = r() * 0.5, s = 0.03 + r() * 0.035;
    add(new THREE.OctahedronGeometry(s, 0).translate(Math.cos(a) * d, 0.27 - d * 0.32, Math.sin(a) * d), 0xff5a1e);
  }
  return (cached = setKind(mergeGeometries(parts)!, 'concrete'));
}
