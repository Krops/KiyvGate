import * as THREE from 'three';
import type { CollisionWorld } from './CollisionWorld';
import type { Input } from './Input';
import type { Actor } from '../entities/Actor';
import { clamp, damp, dampAngle, smooth, yawOf } from './math';

const fwd = new THREE.Vector3();
const back = new THREE.Vector3();
const up = new THREE.Vector3(0, 1, 0);
const want = new THREE.Vector3();
const down = new THREE.Vector3(0, -1, 0);
const probe = new THREE.Vector3();
const EYE = 1.45;
/** Найменша висота камери над підлогою: більша за сходинку, щоб та не затуляла героя. */
const CLEAR = 0.55;

/** Камера від третьої особи: орбіта, захват цілі, огинання стін, струс. */
export class CameraRig {
  readonly camera = new THREE.PerspectiveCamera(58, 1, 0.12, 700);
  yaw = 0;
  pitch = 0.22;
  distance = 5.2;
  lockTarget: Actor | null = null;
  private focus = new THREE.Vector3();
  private curDist = 5.2;
  /** Доданий нахил, коли позаду схил угору (спуск сходами). */
  private lift = 0;
  private trauma = 0;
  private fovKick = 0;
  private time = 0;

  snap(pos: THREE.Vector3, yaw: number) {
    this.yaw = yaw;
    this.pitch = 0.2;
    this.lockTarget = null;
    this.lift = 0;
    this.focus.copy(pos).y += EYE;
  }
  shake(amount: number) { this.trauma = Math.min(1, this.trauma + amount); }
  kick(amount: number) { this.fovKick = amount; }

  update(dt: number, target: THREE.Vector3, input: Input | null, world: CollisionWorld, focusOverride?: THREE.Vector3, yawOverride?: number) {
    this.time += dt;
    if (input) {
      this.yaw -= input.lookX;
      this.pitch = clamp(this.pitch + input.lookY, -0.75, 1.15);
    }
    if (this.lockTarget && !focusOverride) {
      const t = this.lockTarget.pos;
      const d = Math.hypot(t.x - target.x, t.z - target.z);
      this.yaw = dampAngle(this.yaw, yawOf(t.x - target.x, t.z - target.z), 7, dt);
      this.pitch = damp(this.pitch, clamp(0.34 - d * 0.012 - (t.y - target.y) * 0.05, 0.08, 0.5), 4, dt);
    }
    if (yawOverride !== undefined) {
      this.yaw = dampAngle(this.yaw, yawOverride, 4, dt);
      this.pitch = damp(this.pitch, 0.1, 4, dt);
    }
    want.copy(focusOverride ?? target);
    if (!focusOverride) want.y += EYE;
    const k = 1 - Math.exp(-(focusOverride ? 5 : 16) * dt);
    this.focus.lerp(want, k);
    if (this.focus.distanceTo(want) > 8) this.focus.copy(want);

    this.lift = damp(this.lift, focusOverride ? 0 : this.slopeLift(target, world), 6, dt);
    const pitch = this.pitch + this.lift, cp = Math.cos(pitch);
    fwd.set(Math.sin(this.yaw) * cp, -Math.sin(pitch), Math.cos(this.yaw) * cp);
    back.copy(fwd).negate();
    const full = focusOverride ? 3.1 : this.distance;
    const hit = world.raycast(this.focus, back, full + 0.4, true);
    const allowed = Math.max(0.7, Math.min(full, hit - 0.35));
    // Наближаємось миттєво (щоб не бачити крізь стіну), віддаляємось плавно.
    this.curDist = allowed < this.curDist ? allowed : damp(this.curDist, allowed, 5, dt);
    this.camera.position.copy(this.focus).addScaledVector(back, this.curDist);
    if (!focusOverride) {
      const eye = this.camera.position;
      const gap = world.raycast(eye, down, CLEAR, true);
      // Піднімаємо лише настільки, наскільки дозволяє стеля.
      if (gap < CLEAR) eye.y += Math.min(CLEAR - gap, Math.max(0, world.raycast(eye, up, 1, true) - 0.2));
    }

    this.trauma = Math.max(0, this.trauma - dt * 2.2);
    const s = this.trauma * this.trauma * 0.28;
    this.camera.position.x += Math.sin(this.time * 71) * s;
    this.camera.position.y += Math.sin(this.time * 83 + 1) * s;
    want.copy(this.camera.position).add(fwd);
    this.camera.up.copy(up);
    this.camera.lookAt(want);

    this.fovKick = damp(this.fovKick, 0, 5, dt);
    const fov = 58 + this.fovKick;
    if (Math.abs(fov - this.camera.fov) > 0.02) { this.camera.fov = fov; this.camera.updateProjectionMatrix(); }
  }

  /** Скільки нахилу бракує, щоб камера на повній відстані лишалась над схилом позаду героя. */
  private slopeLift(target: THREE.Vector3, world: CollisionWorld) {
    const d = 1.6;
    back.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    probe.copy(target).y += EYE;
    if (world.raycast(probe, back, d, true) < Infinity) return 0; // там стіна, а не схил
    const slope = (EYE - world.raycast(probe.addScaledVector(back, d), down, EYE + 0.5, true)) / d;
    if (!(slope > 0.15 && slope < 0.85)) return 0;
    const a = Math.atan(slope);
    const need = a + Math.asin(((CLEAR + 0.15 - EYE) / this.distance) * Math.cos(a));
    return Math.max(0, need - this.pitch) * smooth(-0.4, -0.05, this.pitch); // дивитись угору не заважаємо
  }
}
