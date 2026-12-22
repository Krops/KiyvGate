import * as THREE from 'three';
import type { Game } from '../core/Game';
import type { Rig } from '../characters/Rig';

/** bullet влучає у саму модель і не ігнорується перекатом. */
export type DamageType = 'melee' | 'magic' | 'bullet';
export type HitResult = 'hit' | 'blocked' | 'dodged' | 'ignored';
export interface Hit {
  amount: number; poise: number; knockback: number; type: DamageType;
  source: Actor | null; /** Напрям удару в горизонтальній площині. */ dir: THREE.Vector3;
}
export type Faction = 'humans' | 'demons';

const GRAVITY = 24;
const DOWN = new THREE.Vector3(0, -1, 0);
const tmp = new THREE.Vector3();
const before = new THREE.Vector3();
const blobGeo = new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2);
/** М'яка тінь під ногами: темна в центрі, без різкого краю. */
const blobMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
  vertexShader: 'varying vec2 p; void main(){ p=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: 'varying vec2 p; void main(){ float d=1.-length(p); gl_FragColor=vec4(0.,0.,0.,.62*d*d*(3.-2.*d)); }',
});

/** Спільне для гравця, демонів і NPC: капсула, рух, здоров'я, модель. */
export abstract class Actor {
  readonly pos = new THREE.Vector3();
  /** Бажана горизонтальна швидкість; задає поведінка. */
  readonly vel = new THREE.Vector3();
  readonly knock = new THREE.Vector3();
  yaw = 0;
  radius = 0.4;
  height = 1.65;
  hp = 100;
  maxHp = 100;
  dead = false;
  grounded = true;
  mass = 1;
  abstract readonly faction: Faction;
  /** Вертикальна швидкість; додатна = вгору. */
  protected vy = 0;
  private blob = new THREE.Mesh(blobGeo, blobMat);

  constructor(readonly game: Game, readonly rig: Rig) {
    game.scene.add(rig.root, this.blob);
  }

  /** Підлога під стопою у власних координатах моделі. */
  protected feelGround = (x: number, z: number) => {
    const s = this.rig.scale, c = Math.cos(this.yaw), n = Math.sin(this.yaw);
    const step = this.game.collision.stepAt(this.pos.x + (x * c + z * n) * s, this.pos.y, this.pos.z + (z * c - x * n) * s);
    if (step !== null) return (step - this.pos.y) / s;
    before.set(this.pos.x + (x * c + z * n) * s, this.pos.y + 0.45, this.pos.z + (z * c - x * n) * s);
    const d = this.game.collision.raycast(before, DOWN, 0.8);
    return d < Infinity ? (0.45 - d) / s : 0;
  };

  abstract update(dt: number): void;
  abstract receiveHit(hit: Hit): HitResult;

  get center() { return new THREE.Vector3(this.pos.x, this.pos.y + this.height * 0.55, this.pos.z); }
  forward(out = new THREE.Vector3()) { return out.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }

  place(p: THREE.Vector3, yaw: number) {
    this.pos.copy(p);
    this.yaw = yaw;
    this.vel.set(0, 0, 0);
    this.knock.set(0, 0, 0);
    this.vy = 0;
    this.syncModel();
  }

  protected physics(dt: number) {
    const was = this.grounded;
    this.vy = Math.max(-30, this.vy - GRAVITY * dt);
    tmp.copy(this.vel).add(this.knock);
    const vx = tmp.x, vz = tmp.z;
    const steps = Math.max(1, Math.ceil((tmp.length() * dt) / 0.22), Math.ceil((Math.abs(this.vy) * dt) / 0.3));
    const h = dt / steps;
    this.grounded = false;
    for (let i = 0; i < steps; i++) {
      this.pos.x += vx * h;
      this.pos.z += vz * h;
      this.pos.y += this.vy * h;
      const y = this.pos.y;
      const support = this.game.collision.resolveCapsule(this.pos, this.radius, this.height);
      // Під час злету дотик до сходинки чи краю не скасовує стрибок.
      if (support && this.vy <= 0) { this.grounded = true; this.vy = 0; }
      else if (this.vy > 0 && this.pos.y < y - this.vy * h * 0.5) this.vy = 0; // стеля
    }
    if (was && !this.grounded && this.vy <= 0) {
      // Спуск сходами: притискаємо до землі, щоб не підстрибувати.
      before.copy(this.pos).y += 0.4;
      const d = this.game.collision.raycast(before, DOWN, 0.9);
      if (d < Infinity) {
        this.pos.y = before.y - d;
        // На схилі капсула спирається трохи вище за точку під центром. Без цього висота стрибала б щокадру.
        this.game.collision.resolveCapsule(this.pos, this.radius, this.height);
        this.grounded = true;
        this.vy = 0;
      }
    }
    this.knock.multiplyScalar(Math.exp(-7 * dt));
  }

  syncModel() {
    this.rig.root.position.copy(this.pos);
    this.rig.root.rotation.y = this.yaw;
    let floor = this.pos.y;
    if (!this.grounded) {
      // У повітрі тінь лишається на землі: видно, куди приземлишся.
      before.copy(this.pos).y += 0.4;
      floor = before.y - this.game.collision.raycast(before, DOWN, 6);
    }
    this.blob.position.set(this.pos.x, floor + 0.03, this.pos.z);
    this.blob.scale.setScalar(this.radius * 1.7);
    this.blob.visible = floor > -Infinity && this.rig.root.visible && !this.dead;
  }

  /** Сфери влучання, прив'язані до кісток: під час перекату вони стискаються разом з моделлю. */
  hurtSpheres(): { c: THREE.Vector3; r: number }[] {
    const s = this.rig.scale, b = this.rig.bones;
    const at = (o: THREE.Object3D, dy: number, r: number) => ({ c: o.localToWorld(new THREE.Vector3(0, dy, 0)), r: r * s });
    return [at(b.head, 0.24, 0.3), at(b.torso, 0.2, 0.27), at(b.hips, 0, 0.23), at(b.knR, -0.05, 0.14), at(b.knL, -0.05, 0.14)];
  }

  dispose() { this.rig.dispose(); this.blob.removeFromParent(); }
}
