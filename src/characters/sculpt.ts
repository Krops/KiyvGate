import * as THREE from 'three';

/**
 * Ліплення суцільних тіл: форми описані як поле відстаней, плавно зливаються одна з одною,
 * а поле перетворюється на одну гладку поверхню.
 */
export type V3 = [number, number, number];
/** o, r - куля, що охоплює форму: далекі форми можна не рахувати. */
interface Lump { o: V3; r: number; m: ((x: number, y: number, z: number) => V3) | null; d: (x: number, y: number, z: number) => number; k: number; cut: boolean; bone: string }

export class Clay {
  readonly lumps: Lump[] = [];
  private bone = '';
  private map: ((x: number, y: number, z: number) => V3) | null = null;

  /** Далі форми належать цій кістці; map переводить точку у власні координати кінцівки. */
  on(bone: string, map: ((x: number, y: number, z: number) => V3) | null = null) { this.bone = bone; this.map = map; return this; }
  private add(d: Lump['d'], k: number, cut: boolean, o: V3, r: number) {
    this.lumps.push({ d, k, cut, bone: this.bone, o, r: r + k + 0.02, m: this.map });
    return this;
  }
  /** Еліпсоїд; tilt - нахил навколо Z у градусах. k - ширина плавного переходу, cut - виїмка. */
  egg(c: V3, r: V3, k = 0.03, tilt = 0, cut = false) {
    const cs = Math.cos((tilt * Math.PI) / 180), sn = Math.sin((tilt * Math.PI) / 180);
    return this.add((x, y, z) => {
      const dx = x - c[0], dy = y - c[1], dz = z - c[2], u = dx * cs + dy * sn, v = dy * cs - dx * sn;
      const a = Math.hypot(u / r[0], v / r[1], dz / r[2]), b = Math.hypot(u / (r[0] * r[0]), v / (r[1] * r[1]), dz / (r[2] * r[2]));
      return b > 1e-6 ? (a * (a - 1)) / b : -Math.min(...r);
    }, k, cut, c, Math.max(...r));
  }
  /** Кінцівка від a до b із радіусами ra та rb. */
  limb(a: V3, b: V3, ra: number, rb: number, k = 0.03, cut = false) {
    const ab: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2;
    return this.add((x, y, z) => {
      const px = x - a[0], py = y - a[1], pz = z - a[2];
      const t = Math.max(0, Math.min(1, (px * ab[0] + py * ab[1] + pz * ab[2]) / l));
      return Math.hypot(px - ab[0] * t, py - ab[1] * t, pz - ab[2] * t) - (ra + (rb - ra) * t);
    }, k, cut, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], Math.sqrt(l) / 2 + Math.max(ra, rb));
  }
  /** Відстань до поверхні; тіло симетричне відносно X. */
  at(px: number, y: number, z: number) {
    const ax = Math.abs(px);
    let d = 1, x = ax, v = y, w = z, map: Lump['m'] = null;
    for (const l of this.lumps) {
      if (l.m !== map) { map = l.m; if (map) [x, v, w] = map(ax, y, z); else { x = ax; v = y; w = z; } }
      const far = l.r + (l.cut ? -d : d), gx = x - l.o[0], gy = v - l.o[1], gz = w - l.o[2];
      if (far < 0 || gx * gx + gy * gy + gz * gz > far * far) continue;
      const e = l.d(x, v, w);
      if (l.cut) { const h = Math.max(l.k - Math.abs(d + e), 0) / l.k; d = Math.max(d, -e) + h * h * l.k * 0.25; }
      else { const h = Math.max(l.k - Math.abs(d - e), 0) / l.k; d = Math.min(d, e) - h * h * l.k * 0.25; }
    }
    return d;
  }
  /** Вага кожної кістки за близькістю до її форм: суглоби згинаються плавно. */
  weights(px: number, y: number, z: number, soft: number) {
    const x = Math.abs(px), near = new Map<string, number>();
    for (const l of this.lumps) if (!l.cut) { const q = l.m ? l.m(x, y, z) : [x, y, z]; near.set(l.bone, Math.min(near.get(l.bone) ?? 9, l.d(q[0], q[1], q[2]))); }
    const min = Math.min(...near.values());
    const list = [...near].map(([bone, d]): [string, number] => [bone, Math.exp(-(d - min) / soft)]).filter((w) => w[1] > 0.02).sort((a, b) => b[1] - a[1]).slice(0, 4);
    const sum = list.reduce((s, w) => s + w[1], 0);
    return list.map(([bone, w]): [string, number] => [bone, w / sum]);
  }
  /** Найближча точка шкіри під тканиною. */
  under(p: V3): V3 { const d = this.at(...p), n = this.normal(...p); return [p[0] - n[0] * d, p[1] - n[1] * d, p[2] - n[2] * d]; }
  normal(x: number, y: number, z: number, e = 0.004): V3 {
    const a = this.at(x + e, y, z) - this.at(x - e, y, z), b = this.at(x, y + e, z) - this.at(x, y - e, z), c = this.at(x, y, z + e) - this.at(x, y, z - e);
    const l = Math.hypot(a, b, c) || 1;
    return [a / l, b / l, c / l];
  }
  /** Відстань від осі (cx, y, cz) до поверхні в напрямку кута a. */
  reach(cx: number, y: number, cz: number, a: number) {
    const sx = Math.sin(a), sz = Math.cos(a);
    let r = 0;
    while (r < 0.4 && this.at(cx + sx * r, y, cz + sz * r) < 0) r += 0.006;
    let lo = r - 0.006, hi = r;
    for (let i = 0; i < 8; i++) { const m = (lo + hi) / 2; if (this.at(cx + sx * m, y, cz + sz * m) < 0) lo = m; else hi = m; }
    return hi;
  }
  /** 1 на відкритих місцях, менше у складках. */
  open(p: V3, n: V3, reach = 0.035) { return Math.max(0, Math.min(1, this.at(p[0] + n[0] * reach, p[1] + n[1] * reach, p[2] + n[2] * reach) / reach)); }

  /** Поверхня нульового рівня (surface nets), вершини дотягнуто точно до форми. */
  mesh(min: V3, max: V3, step: number) {
    const half = Math.ceil(max[0] / step), nx = half * 2 + 1, ny = Math.ceil((max[1] - min[1]) / step) + 1, nz = Math.ceil((max[2] - min[2]) / step) + 1;
    const X = (i: number) => (i - half) * step, Y = (j: number) => min[1] + j * step, Z = (k: number) => min[2] + k * step;
    const id = (i: number, j: number, k: number) => i + nx * (j + ny * k);
    const f = new Float32Array(nx * ny * nz);
    // Спершу грубі блоки: далеко від поверхні докладні проби не потрібні
    const B = 4, far = B * step * 1.5;
    for (let k0 = 0; k0 < nz; k0 += B) for (let j0 = 0; j0 < ny; j0 += B) for (let i0 = half; i0 < nx; i0 += B) {
      const mid = this.at(X(i0 + 1.5), Y(j0 + 1.5), Z(k0 + 1.5)), skip = Math.abs(mid) > far;
      for (let k = k0; k < Math.min(nz, k0 + B); k++) for (let j = j0; j < Math.min(ny, j0 + B); j++) for (let i = i0; i < Math.min(nx, i0 + B); i++)
        f[id(i, j, k)] = f[id(2 * half - i, j, k)] = skip ? mid : this.at(X(i), Y(j), Z(k));
    }
    const vert = new Int32Array(f.length).fill(-1), pos: V3[] = [], tri: number[] = [];
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      let n = 0, sx = 0, sy = 0, sz = 0;
      for (let c = 0; c < 8; c++) for (const a of [1, 2, 4]) {
        if (c & a) continue;
        const o = c | a, x0 = c & 1, y0 = (c >> 1) & 1, z0 = c >> 2, x1 = o & 1, y1 = (o >> 1) & 1, z1 = o >> 2;
        const u = f[id(i + x0, j + y0, k + z0)], v = f[id(i + x1, j + y1, k + z1)];
        if (u < 0 === v < 0) continue;
        const t = u / (u - v);
        sx += x0 + (x1 - x0) * t; sy += y0 + (y1 - y0) * t; sz += z0 + (z1 - z0) * t; n++;
      }
      if (!n) continue;
      const p: V3 = [X(i) + (sx / n) * step, Y(j) + (sy / n) * step, Z(k) + (sz / n) * step];
      for (let r = 0; r < 2; r++) {
        const q = this.normal(...p), d = Math.max(-step, Math.min(step, this.at(...p))) * 0.8;
        p[0] -= q[0] * d; p[1] -= q[1] * d; p[2] -= q[2] * d;
      }
      vert[id(i, j, k)] = pos.length;
      pos.push(p);
    }
    const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
      if (a < 0 || b < 0 || c < 0 || d < 0) return;
      if (flip) tri.push(a, c, b, a, d, c); else tri.push(a, b, c, a, c, d);
    };
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const s = f[id(i, j, k)] < 0;
      if (s !== f[id(i + 1, j, k)] < 0) quad(vert[id(i, j - 1, k - 1)], vert[id(i, j, k - 1)], vert[id(i, j, k)], vert[id(i, j - 1, k)], !s);
      if (s !== f[id(i, j + 1, k)] < 0) quad(vert[id(i - 1, j, k - 1)], vert[id(i - 1, j, k)], vert[id(i, j, k)], vert[id(i, j, k - 1)], !s);
      if (s !== f[id(i, j, k + 1)] < 0) quad(vert[id(i - 1, j - 1, k)], vert[id(i, j - 1, k)], vert[id(i, j, k)], vert[id(i - 1, j, k)], !s);
    }
    return { pos, normal: pos.map((p) => this.normal(...p)), tri };
  }
}

/** Плавний згин: змішування кольорів вершин. */
export const mix = (a: THREE.Color, b: THREE.Color, t: number) => a.clone().lerp(b, Math.max(0, Math.min(1, t)));
/** Пляма: 1 у центрі, 0 за межами радіуса. */
export const spot = (p: V3, c: V3, r: number) => { const d = Math.hypot(Math.abs(p[0]) - c[0], p[1] - c[1], p[2] - c[2]) / r; return d < 1 ? (1 - d * d) ** 2 : 0; };
