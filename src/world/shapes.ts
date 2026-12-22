import * as THREE from 'three';

/** Тіло обертання навколо Y. Профіль [радіус, висота]; видно бік праворуч від напряму обходу (знизу вгору = назовні). */
export function revolve(profile: [number, number][], segments = 32) {
  const pos: number[] = [], index: number[] = [];
  for (let k = 0; k < profile.length - 1; k++) for (let i = 0; i < segments; i++) {
    const base = pos.length / 3;
    for (const [q, n] of [[k, i], [k, i + 1], [k + 1, i + 1], [k + 1, i]]) {
      const a = (n / segments) * Math.PI * 2, [r, y] = profile[q];
      pos.push(Math.sin(a) * r, y, Math.cos(a) * r);
    }
    index.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** Горизонтальна плита [x0, z0, x1, z1] з круглим отвором у центрі координат. */
export function holedPlate([x0, z0, x1, z1]: [number, number, number, number], r: number, faceDown = false) {
  const s = faceDown ? 1 : -1; // знак z після повороту площини
  const shape = new THREE.Shape([[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(([x, z]) => new THREE.Vector2(x, z * s)));
  shape.holes.push(new THREE.Path().absarc(0, 0, r, 0, Math.PI * 2, true));
  return new THREE.ShapeGeometry(shape, 8).rotateX((s * Math.PI) / 2);
}
