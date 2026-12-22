import * as THREE from 'three';
import type { Kind } from '../render/materials';
import type { RigBuilder, Vec3 } from './Rig';

export interface EyeLook {
  /** Центр правого ока відносно голови; ліве віддзеркалюється. */ at: Vec3; r: number;
  /** Поворот назовні, градуси. */ out: number;
  iris: number; lid: number; lidKind: Kind;
  /** Нахил розрізу: додатний - внутрішні кутики опущені, погляд злий. */ slant: number;
  /** Висота розкриття над і під зіницею, градуси. */ up?: number; low?: number;
  /** Вертикальна зіниця. */ slit?: boolean;
  /** Райдужка світиться. */ glow?: boolean;
  white?: number; lash?: number; lashes?: boolean;
}
type Vert = Parameters<RigBuilder['skin']>[0][0];
const D = Math.PI / 180, HALF = 56, IRIS = 29, SEG = 40;

/** Пара очей: очне яблуко з малюнком райдужки і повіки, що вирізають хижий мигдалеподібний розріз. */
export function eyes(b: RigBuilder, o: EyeLook) {
  const up = o.up ?? 21, low = o.low ?? 17, head = b.jointAt('head');
  const iris = new THREE.Color(o.iris), black = new THREE.Color(0x0b0808), white = new THREE.Color(o.white ?? 0xf1ece2), vein = new THREE.Color(0xc4705c), lid = new THREE.Color(o.lid), lash = new THREE.Color(o.lash ?? 0x1c1210);
  const solid: Vert[] = [], shine: Vert[] = [], skin: Vert[] = [];
  const cy = Math.cos(o.out * D), sy = Math.sin(o.out * D);
  for (const side of [-1, 1]) {
    // d - напрям в осях ока: x до скроні, y вгору, z уперед
    const vert = (d: Vec3, k: number, color: THREE.Color): Vert => {
      const x = d[0] * cy + d[2] * sy, z = d[2] * cy - d[0] * sy;
      return { q: [head.x + side * (o.at[0] + x * o.r * k), head.y + o.at[1] + d[1] * o.r * k, head.z + o.at[2] + z * o.r * k], nn: [side * x, d[1], z], color, w: [['head', 1]] };
    };
    const quad = (to: Vert[], A: Vert, B: Vert, C: Vert, E: Vert) => { if (side > 0) to.push(A, B, C, A, C, E); else to.push(A, C, B, A, E, C); };

    // --- Очне яблуко: кільця навколо зіниці ---
    const pupil = (f: number) => (o.slit ? 1 / Math.hypot(Math.cos(f) / 4.5, Math.sin(f) / 25) : 11.5);
    const point = (t: number, f: number): Vec3 => [Math.sin(t * D) * Math.cos(f), Math.sin(t * D) * Math.sin(f), Math.cos(t * D)];
    /** Промінці райдужки: зверху темніша від тіні повіки, знизу світліша. */
    const ray = (n: number, k: number) => iris.clone().multiplyScalar(k * (0.84 + 0.2 * Math.sin(n * 2.4) + 0.12 * Math.sin(n * 5.1)) * (1 - 0.42 * Math.sin((n / SEG) * Math.PI * 2)));
    const bands: [(f: number) => number, (f: number) => number, (n: number) => THREE.Color, (n: number) => THREE.Color, boolean][] = [
      [() => 0, pupil, () => black, () => black, false],
      [pupil, (f) => pupil(f) * 0.45 + 24 * 0.55, (n) => ray(n, 0.75), (n) => ray(n, 1.5), true],
      [(f) => pupil(f) * 0.45 + 24 * 0.55, () => 25.5, (n) => ray(n, 1.5), (n) => ray(n, 0.85), true],
      [() => 25.5, () => IRIS, (n) => ray(n, 0.3), () => black, false],
      [() => IRIS, () => 48, (n) => white.clone().multiplyScalar(0.92 - 0.25 * Math.sin((n / SEG) * Math.PI * 2)), (n) => white.clone().multiplyScalar(0.8 - 0.3 * Math.sin((n / SEG) * Math.PI * 2)), false],
      [() => 48, () => 75, (n) => white.clone().multiplyScalar(0.8 - 0.3 * Math.sin((n / SEG) * Math.PI * 2)), () => white.clone().lerp(vein, 0.55).multiplyScalar(0.7), false],
      [() => 75, () => 110, () => vein, () => vein, false],
    ];
    for (const [r0, r1, c0, c1, lit] of bands) for (let n = 0; n < SEG; n++) {
      const f0 = (n / SEG) * Math.PI * 2, f1 = ((n + 1) / SEG) * Math.PI * 2, to = lit && o.glow ? shine : solid;
      quad(to, vert(point(r0(f0), f0), 1, c0(n)), vert(point(r1(f0), f0), 1, c1(n)), vert(point(r1(f1), f1), 1, c1(n + 1)), vert(point(r0(f1), f1), 1, c0(n + 1)));
    }
    // Відблиск: м'яка крапка ближче до верхньої повіки, з того самого боку в обох очах
    const hx = -side * 9 * D, hy = 8 * D, spark = new THREE.Color(0xffffff);
    for (let n = 0; n < 12; n++) {
      const p = (f: number, k: number): Vec3 => { const x = hx + Math.cos(f) * 4.6 * D * k, y = hy + Math.sin(f) * 4.6 * D * k; return [x, y, Math.sqrt(1 - x * x - y * y)]; };
      const f0 = (n / 12) * Math.PI * 2, f1 = ((n + 1) / 12) * Math.PI * 2, c = vert(p(0, 0), 1.012, spark);
      quad(solid, c, vert(p(f0, 1), 1.012, spark), vert(p(f1, 1), 1.012, spark), c);
    }

    // --- Повіки ---
    const shut = (a: number) => Math.max(0, 1 - (a / HALF) ** 2), tilt = (a: number) => (Math.max(-HALF, Math.min(HALF, a)) / HALF) * o.slant;
    const at = (a: number, e: number): Vec3 => [Math.sin(a * D) * Math.cos(e * D), Math.sin(e * D), Math.cos(a * D) * Math.cos(e * D)];
    for (const s of [1, -1]) {
      const edge = (a: number) => (s > 0 ? up * shut(a) ** 0.62 : -low * shut(a) ** 0.75) + tilt(a);
      const thick = s > 0 ? (o.lashes ? 9 : 5.5) : 2.5, bulge = s > 0 ? 1.13 : 1.09;
      // Рядки: край на оці, край повіки, лінія вій, складка, далі під шкіру обличчя
      const rows: [number, number, THREE.Color][] = [[0, 0.995, lash], [0, bulge, lash], [thick, bulge + 0.02, lash]];
      const skinRows: [number, number, THREE.Color][] = [[thick, bulge + 0.02, lid.clone().multiplyScalar(0.72)], [thick + 6, bulge + 0.05, lid], [thick + 17, bulge + 0.05, lid.clone().multiplyScalar(0.95)], [thick + 26, bulge + 0.01, lid.clone().multiplyScalar(0.62)], [thick + 50, bulge - 0.08, lid.clone().multiplyScalar(0.7)]];
      for (const [set, to] of [[rows, solid], [skinRows, skin]] as const) for (let i = 0; i < set.length - 1; i++) for (let a = -96; a < 96; a += 6) {
        const p = (x: number, r: (typeof rows)[0]) => vert(at(x, edge(x) + s * r[0] * (r[0] === thick ? 0.35 + 0.65 * shut(x) ** 0.5 : 1)), r[1], r[2]);
        const A = p(a, set[i]), B = p(a + 6, set[i]), C = p(a + 6, set[i + 1]), E = p(a, set[i + 1]);
        if (s > 0) quad(to, A, B, C, E); else quad(to, E, C, B, A);
      }
    }
  }
  b.skin(solid, 'eye');
  if (shine.length) b.skin(shine, 'eye', true);
  b.skin(skin, o.lidKind);
}
