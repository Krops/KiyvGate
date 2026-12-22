import * as THREE from 'three';
import type { Player } from '../entities/Player';
import type { Actor } from '../entities/Actor';
import type { AttackData } from '../data/weapons';
import type { AbilitySlot } from '../data/classes';
import { CLIPS, POSES } from '../characters/clips';
import { clamp, dampAngle, smooth, yawOf } from '../core/math';

/**
 * Здібність = маленький автомат на одну дію. Щоб додати заклинання чи постріл:
 * 1) опишіть фабрику тут, 2) впишіть її ключ у data/classes.ts.
 */
export interface Ability {
  cost: number;
  start?(p: Player): void;
  /** t - час від початку; true = завершено. */
  update(p: Player, dt: number, t: number): boolean;
  animate(p: Player, t: number): void;
  /** Чи можна зараз перейти у наступну дію з буфера. */
  canCancel(t: number, next: AbilitySlot): boolean;
  end?(p: Player): void;
}

function melee(a: AttackData, heavy: boolean): Ability {
  const hit = new Set<Actor>();
  const w = a.windup, e = w + a.active, total = e + a.recover;
  let swung = false, landed = false, slammed = false;
  return {
    cost: a.stamina,
    start(p) { p.vel.set(0, 0, 0); },
    update(p, dt, t) {
      const g = p.game;
      const target = p.aimTarget(4.5);
      if (t < w) {
        // Під час замаху ще можна довертати: до цілі або за стіком.
        const yaw = target ? yawOf(target.pos.x - p.pos.x, target.pos.z - p.pos.z) : p.inputYaw();
        if (yaw !== null) p.yaw = dampAngle(p.yaw, yaw, 12, dt);
      }
      const gap = target ? Math.hypot(target.pos.x - p.pos.x, target.pos.z - p.pos.z) - target.radius - p.radius : 9;
      const k = smooth(w * 0.55, w, t) * (1 - smooth(w, e + 0.05, t));
      p.forward(p.vel).multiplyScalar(gap > 0.45 ? a.lunge * k : 0);
      if (t >= w && !swung) { swung = true; g.audio.play(heavy ? 'heavy' : 'swing'); }
      p.trailOn = t > w * 0.8 && t < e + 0.05;
      if (t >= w && t < e && g.combat.melee(p, a, hit) && !landed) {
        landed = true;
        g.hitstop(heavy ? 0.1 : 0.055);
        g.camera.shake(0.18 + (a.shake ?? 0));
        g.input.rumble(heavy ? 0.9 : 0.4, 0.5, heavy ? 180 : 90);
      }
      if (a.slam && !slammed && t >= w + a.active * 0.6) {
        slammed = true;
        const at = p.forward(new THREE.Vector3()).multiplyScalar(1.8).add(p.pos);
        g.fx.ring(at, 0xffa050, 3);
        g.fx.burst(at, { color: 0xb09070, boost: 0.8, count: 18, speed: 6, size: 0.1 });
        g.camera.shake(0.45);
        g.audio.play('hurt', 0.8);
      }
      return t >= total;
    },
    animate(p, t) {
      const phase = t < w ? t / w : t < e ? 1 + (t - w) / a.active : 2 + (t - e) / a.recover;
      p.rig.apply(CLIPS[a.clip], phase, smooth(0, 0.07, t) * (1 - smooth(e + a.recover * 0.45, total, t)));
    },
    canCancel(t, next) {
      if (next === 'roll' || next === 'dash') return t > e + 0.06 || t < w * 0.4;
      return t > e + a.recover * 0.35;
    },
    end(p) { p.trailOn = false; },
  };
}

const ROLL_TIME = 0.58, DASH_TIME = 0.26;

export const ABILITIES: Record<string, (p: Player) => Ability> = {
  meleeLight: (p) => {
    const w = p.weapon;
    if (p.sinceDash < 0.35) { p.sinceDash = 9; return melee(w.dashAttack, false); }
    return melee(w.light[p.combo++ % w.light.length], false);
  },
  meleeHeavy: (p) => melee(p.weapon.heavy, true),

  /** Стрибок приблизно на 1,2 м: вистачає, щоб вилізти з колії на платформу. Невразливості не дає. */
  jump: (p) => ({
    cost: 14 * p.stats.mobilityCost,
    start(p) {
      p.jump(7.8);
      p.game.audio.play('jump');
    },
    update(p, dt, t) {
      p.airMove(dt);
      return t > 0.1 && p.grounded;
    },
    animate: (p) => p.airPose(),
    canCancel: (t) => t > 0.1,
  }),

  /** Перекат: невразливість до всього, крім куль. */
  roll: (p) => ({
    cost: 22 * p.stats.mobilityCost,
    start(p) {
      const y = p.inputYaw();
      if (y !== null) p.yaw = y;
      p.game.audio.play('roll');
      p.game.fx.burst(p.pos, { color: 0xa89880, boost: 0.6, count: 6, speed: 2, size: 0.07 });
    },
    update(p, _dt, t) {
      p.iframes = t > 0.03 && t < 0.42;
      p.forward(p.vel).multiplyScalar(9.6 * (1 - smooth(0.55, 1, t / ROLL_TIME)) + 1.2);
      return t >= ROLL_TIME;
    },
    animate(p, t) {
      const k = clamp(t / (ROLL_TIME * 0.88), 0, 1);
      p.rig.pivot.rotation.x = smooth(0, 1, k) * Math.PI * 2;
      p.rig.pivot.position.y = p.pivotY - Math.sin(k * Math.PI) * 0.22;
      p.rig.pose(POSES.tuck, smooth(0, 0.08, t) * (1 - smooth(ROLL_TIME * 0.7, ROLL_TIME, t)));
    },
    canCancel: (t) => t > ROLL_TIME * 0.82,
    end(p) { p.iframes = false; p.rig.pivot.rotation.x = 0; p.rig.pivot.position.y = p.pivotY; },
  }),

  /** Ривок: миттєве зближення, збиває легких ворогів. Невразливості не дає. */
  dash: (p) => {
    const hit = new Set<Actor>();
    return {
      cost: 26 * p.stats.mobilityCost,
      start(p) {
        const t = p.lockedEnemy;
        const y = t && p.inputForward() ? yawOf(t.pos.x - p.pos.x, t.pos.z - p.pos.z) : p.inputYaw();
        if (y !== null) p.yaw = y;
        p.game.audio.play('dash');
        p.game.camera.kick(9);
        p.game.fx.ring(p.pos, p.weapon.trail, 1.4, 0.3);
      },
      update(p, _dt, t) {
        const g = p.game;
        p.forward(p.vel).multiplyScalar(hit.size ? 3 : 21 * (1 - smooth(DASH_TIME * 0.6, DASH_TIME, t)) + 3);
        p.trailOn = true;
        p.sinceDash = 0;
        g.fx.spawn(p.center, p.vel.clone().multiplyScalar(-0.1), p.weapon.trail, 1.3, 0.07, 0.3, 0);
        if (g.combat.melee(p, { reach: 0.8, arc: 110, damage: 10, poise: 40, knockback: 8 }, hit)) {
          g.hitstop(0.05);
          g.camera.shake(0.3);
        }
        return t >= DASH_TIME;
      },
      animate(p, t) { p.rig.pose(POSES.dash, smooth(0, 0.05, t)); },
      canCancel: (t) => t > DASH_TIME * 0.6,
      end(p) { p.trailOn = false; },
    };
  },

  drink: () => {
    let done = false;
    return {
      cost: 0,
      update(p, dt, t) {
        p.walkWhile(dt, 1.6);
        if (t > 0.6 && !done) { done = true; p.drinkFlask(); }
        return t > 1.05;
      },
      animate(p, t) { p.rig.apply(CLIPS.drink, t / 1.05, smooth(0, 0.1, t)); },
      canCancel: (t, next) => t > 0.75 || (next === 'roll' && t < 0.3),
    };
  },
};
