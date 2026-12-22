import * as THREE from 'three';
import { MeshBVH, type ExtendedTriangle } from 'three-mesh-bvh';

export type ColliderLayer = 'world' | 'prop';

export interface Collider {
  bvh: MeshBVH;
  /** world блокує камеру; prop блокує лише рух і кулі. */
  layer: ColliderLayer;
  enabled: boolean;
}

const seg = new THREE.Line3();
const box = new THREE.Box3();
const triP = new THREE.Vector3();
const capP = new THREE.Vector3();
const dir = new THREE.Vector3();
const ray = new THREE.Ray();

/**
 * Статичний світ як набір BVH-мешів. Актори - вертикальні капсули.
 * Рівень з GLTF підключається так само: addGeometry(геометрія у світових координатах).
 */
export class CollisionWorld {
  colliders: Collider[] = [];

  addGeometry(geo: THREE.BufferGeometry, layer: ColliderLayer): Collider {
    const c: Collider = { bvh: new MeshBVH(geo), layer, enabled: true };
    this.colliders.push(c);
    return c;
  }
  addBox(center: THREE.Vector3, size: THREE.Vector3, layer: ColliderLayer = 'world') {
    const g = new THREE.BoxGeometry(size.x, size.y, size.z);
    g.translate(center.x, center.y, center.z);
    return this.addGeometry(g, layer);
  }
  clear() { this.colliders = []; this.flights = []; }

  /** Виштовхує капсулу зі стін; повертає true, якщо під ногами опора. */
  resolveCapsule(feet: THREE.Vector3, radius: number, height: number): boolean {
    let grounded = false;
    seg.start.set(feet.x, feet.y + radius, feet.z);
    seg.end.set(feet.x, feet.y + Math.max(radius, height - radius), feet.z);
    for (const c of this.colliders) {
      if (!c.enabled) continue;
      box.makeEmpty().expandByPoint(seg.start).expandByPoint(seg.end);
      box.min.addScalar(-radius);
      box.max.addScalar(radius);
      c.bvh.shapecast({
        intersectsBounds: (b) => b.intersectsBox(box),
        intersectsTriangle: (tri: ExtendedTriangle) => {
          const d = tri.closestPointToSegment(seg, triP, capP);
          if (d >= radius || d < 1e-6) return false;
          const depth = radius - d;
          dir.subVectors(capP, triP).divideScalar(d);
          if (dir.y > 0.6) {
            // Опора: піднімаємо строго вгору, щоб не сповзати зі сходів.
            dir.set(0, depth / dir.y, 0);
            grounded = true;
          } else dir.multiplyScalar(depth);
          seg.start.add(dir);
          seg.end.add(dir);
          return false;
        },
      });
    }
    feet.set(seg.start.x, seg.start.y - radius, seg.start.z);
    return grounded;
  }

  /** Відстань до найближчої перешкоди або Infinity. */
  /** Видимі сходинки над похилою площиною, якою рухається капсула: лише для постановки стоп. */
  flights: { x: number; z: number; y: number; count: number; run: number; rise: number; lift: number }[] = [];
  stepAt(x: number, y: number, z: number): number | null {
    for (const f of this.flights) {
      const i = Math.floor((z - f.z) / f.run);
      if (i < 0 || i >= f.count || Math.abs(x) > f.x) continue;
      const top = f.y + (i + f.lift) * f.rise;
      if (Math.abs(top - y) < 0.9) return top;
    }
    return null;
  }
  raycast(origin: THREE.Vector3, direction: THREE.Vector3, far: number, cameraOnly = false): number {
    ray.origin.copy(origin);
    ray.direction.copy(direction);
    let best = Infinity;
    for (const c of this.colliders) {
      if (!c.enabled || (cameraOnly && c.layer === 'prop')) continue;
      const hit = c.bvh.raycastFirst(ray, THREE.DoubleSide, 0, Math.min(far, best));
      if (hit && hit.distance < best) best = hit.distance;
    }
    return best <= far ? best : Infinity;
  }

  private losDir = new THREE.Vector3();
  clearLine(a: THREE.Vector3, b: THREE.Vector3, cameraOnly = true) {
    const d = a.distanceTo(b);
    if (d < 0.01) return true;
    return this.raycast(a, this.losDir.subVectors(b, a).divideScalar(d), d, cameraOnly) === Infinity;
  }
}
