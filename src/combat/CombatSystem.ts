import * as THREE from 'three';
import type { Game } from '../core/Game';
import type { Actor, DamageType } from '../entities/Actor';
import { rand, wrapAngle, yawOf } from '../core/math';

export interface MeleeSwing {
  reach: number; arc: number; damage: number; poise: number; knockback: number; type?: DamageType;
}
interface Projectile {
  pos: THREE.Vector3; vel: THREE.Vector3; life: number; owner: Actor; type: DamageType;
  damage: number; poise: number; knockback: number; radius: number; color: number; mesh: THREE.Mesh;
}

const dir = new THREE.Vector3(), step = new THREE.Vector3(), rel = new THREE.Vector3();
const tracer = new THREE.SphereGeometry(1, 8, 6);

/** Єдине місце, де рахуються влучання. Нова зброя передає сюди лише параметри. */
export class CombatSystem {
  private projectiles: Projectile[] = [];
  constructor(private game: Game) {}

  /** Удар конусом перед собою. hitSet не дає вдарити ціль двічі за один змах. */
  melee(src: Actor, s: MeleeSwing, hitSet: Set<Actor>): number {
    let hits = 0;
    for (const t of this.game.actors) {
      if (t.faction === src.faction || t.dead || hitSet.has(t)) continue;
      dir.set(t.pos.x - src.pos.x, 0, t.pos.z - src.pos.z);
      const d = dir.length();
      if (d - t.radius > s.reach || Math.abs(t.pos.y - src.pos.y) > 1.8) continue;
      const off = Math.abs(wrapAngle(yawOf(dir.x, dir.z) - src.yaw));
      const touching = d < src.radius + t.radius + 0.35;
      if (off > (touching ? Math.PI * 0.6 : (s.arc * Math.PI) / 360)) continue;
      if (!this.game.collision.clearLine(src.center, t.center)) continue;
      hitSet.add(t);
      const result = t.receiveHit({
        amount: s.damage * rand(0.92, 1.08), poise: s.poise, knockback: s.knockback, type: s.type ?? 'melee',
        source: src, dir: new THREE.Vector3(t.pos.x - src.pos.x, 0, t.pos.z - src.pos.z).divideScalar(d || 1),
      });
      if (result === 'hit' || result === 'blocked') hits++;
    }
    return hits;
  }

  fire(owner: Actor, from: THREE.Vector3, velocity: THREE.Vector3, o: { damage: number; poise: number; knockback: number; type: DamageType; color: number; radius?: number }) {
    const mesh = new THREE.Mesh(tracer, new THREE.MeshBasicMaterial({ color: new THREE.Color(o.color).multiplyScalar(2.6) }));
    const r = o.radius ?? 0.06;
    mesh.scale.set(r, r, r * 8);
    mesh.position.copy(from);
    mesh.lookAt(step.copy(from).add(velocity));
    this.game.scene.add(mesh);
    this.projectiles.push({ ...o, pos: from.clone(), vel: velocity.clone(), life: 2.5, owner, radius: r, mesh });
  }

  update(dt: number) {
    this.projectiles = this.projectiles.filter((p) => {
      p.life -= dt;
      step.copy(p.vel).multiplyScalar(dt);
      const len = step.length();
      dir.copy(step).divideScalar(len || 1);
      let best = this.game.collision.raycast(p.pos, dir, len);
      let target: Actor | null = null;
      for (const a of this.game.actors) {
        if (a.faction === p.owner.faction || a.dead || a.pos.distanceToSquared(p.pos) > 25) continue;
        for (const s of a.hurtSpheres()) {
          const R = s.r + p.radius;
          rel.subVectors(s.c, p.pos);
          const along = THREE.MathUtils.clamp(rel.dot(dir), 0, len);
          if (rel.addScaledVector(dir, -along).lengthSq() < R * R && along < best) { best = along; target = a; }
        }
      }
      if (best < Infinity || p.life <= 0) {
        p.pos.addScaledVector(dir, Math.min(best, len));
        const flat = new THREE.Vector3(dir.x, 0, dir.z).normalize();
        (target as Actor | null)?.receiveHit({ amount: p.damage, poise: p.poise, knockback: p.knockback, type: p.type, source: p.owner, dir: flat });
        this.game.fx.burst(p.pos, { color: p.color, count: 6, speed: 3, size: 0.05, life: 0.3 });
        this.drop(p);
        return false;
      }
      p.pos.add(step);
      p.mesh.position.copy(p.pos);
      return true;
    });
  }
  private drop(p: Projectile) { p.mesh.removeFromParent(); (p.mesh.material as THREE.Material).dispose(); }
  clear() { this.projectiles.forEach((p) => this.drop(p)); this.projectiles = []; }
}
