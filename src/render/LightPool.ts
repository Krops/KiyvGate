import * as THREE from 'three';
import { damp } from '../core/math';

export interface LightEmitter {
  pos: THREE.Vector3;
  color: number;
  intensity: number;
  range: number;
  flicker?: 'fire' | 'broken';
}

/**
 * Світ може мати сотні ламп, але справжніх PointLight лише кілька:
 * вони плавно переходять до найближчих до гравця джерел.
 */
export class LightPool {
  emitters: LightEmitter[] = [];
  private slots: { light: THREE.PointLight; src: LightEmitter | null; k: number }[] = [];
  private timer = 0;
  private time = 0;

  constructor(scene: THREE.Scene, count = 7) {
    for (let i = 0; i < count; i++) {
      const light = new THREE.PointLight(0xffffff, 0, 10, 1.4);
      scene.add(light);
      this.slots.push({ light, src: null, k: 0 });
    }
  }
  add(e: LightEmitter) { this.emitters.push(e); return e; }
  clear() { this.emitters = []; this.slots.forEach((s) => { s.src = null; s.k = 0; }); }

  update(dt: number, around: THREE.Vector3) {
    this.time += dt;
    this.timer -= dt;
    if (this.timer <= 0) {
      this.timer = 0.2;
      const near = this.emitters
        .map((e) => ({ e, d: e.pos.distanceTo(around) - e.range * 0.5 }))
        .filter((x) => x.d < 45)
        .sort((a, b) => a.d - b.d)
        .slice(0, this.slots.length)
        .map((x) => x.e);
      const wanted = new Set(near);
      for (const s of this.slots) if (s.src && wanted.has(s.src)) wanted.delete(s.src);
      const keep = new Set(near);
      for (const e of wanted) {
        const free = this.slots.find((s) => (!s.src || !keep.has(s.src)) && s.k < 0.05);
        if (free) { free.src = e; free.k = 0; keep.add(e); }
      }
      this.active = new Set(near);
    }
    for (const s of this.slots) {
      const on = s.src !== null && this.active.has(s.src);
      s.k = damp(s.k, on ? 1 : 0, 6, dt);
      if (!s.src) { s.light.intensity = 0; continue; }
      let f = 1;
      const t = this.time * 1.0 + s.src.pos.x * 7 + s.src.pos.z;
      if (s.src.flicker === 'fire') f = 0.82 + 0.12 * Math.sin(t * 11) + 0.1 * Math.sin(t * 17.3);
      if (s.src.flicker === 'broken') f = Math.sin(t * 2.1) + Math.sin(t * 13) * 0.6 > 0.5 ? 0.15 : 1;
      s.light.position.copy(s.src.pos);
      s.light.color.set(s.src.color);
      s.light.distance = s.src.range;
      s.light.intensity = s.src.intensity * 0.55 * s.k * f;
    }
  }
  private active = new Set<LightEmitter>();
}
