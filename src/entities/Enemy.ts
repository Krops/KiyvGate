import * as THREE from 'three';
import type { Game } from '../core/Game';
import { Actor, type Hit, type HitResult } from './Actor';
import type { EnemyAttack, EnemyData } from '../data/enemies';
import { CLIPS } from '../characters/clips';
import { clamp, damp, dampAngle, dist2D, rand, smooth, wrapAngle, yawOf } from '../core/math';

type State = 'idle' | 'chase' | 'attack' | 'stagger' | 'return' | 'dead';
const dirV = new THREE.Vector3(), probe = new THREE.Vector3(), eye = new THREE.Vector3();
const MAX_MELEE = 2, MAX_RANGED = 1;

export class Enemy extends Actor {
  readonly faction = 'demons' as const;
  state: State = 'idle';
  home = new THREE.Vector3();
  attack: EnemyAttack | null = null;
  /** Для смуги здоров'я над головою. */
  lastHurt = -99;
  hpTrail = 1;
  private t = 0;
  private cooldown = rand(0.2, 1.2);
  private poiseLeft: number;
  private poiseTimer = 0;
  private staggerDur = 0.5;
  private hitSet = new Set<Actor>();
  private shots = 0;
  private swung = false;
  private senseTimer = Math.random() * 0.3;
  private sees = false;
  private wander = new THREE.Vector3();
  private wanderT = rand(1, 5);
  private strafe = Math.random() < 0.5 ? 1 : -1;
  private detour = 0;
  private detourT = 0;

  constructor(game: Game, readonly data: EnemyData, pos: THREE.Vector3, yaw = 0) {
    super(game, data.build());
    this.radius = data.radius;
    this.height = data.height;
    this.mass = data.mass;
    this.hp = this.maxHp = data.hp;
    this.poiseLeft = data.poise;
    this.home.copy(pos);
    this.place(pos, yaw);
  }

  private go(s: State) { this.state = s; this.t = 0; }
  get engaged() { return this.state === 'chase' || this.state === 'attack' || this.state === 'stagger'; }
  /** Анімацію смерті завершено, тіло можна прибрати. */
  get gone() { return this.dead && this.t > 2.2; }

  /** Помітити гравця; spread сповіщає сусідів, щоб зграя реагувала разом. */
  alert(spread = true) {
    if (this.dead || this.engaged) return;
    this.go('chase');
    this.game.audio.play('growl', clamp(1 - dist2D(this.pos, this.game.player.pos) / 30, 0, 1));
    if (spread) for (const e of this.game.enemies) if (e !== this && dist2D(e.pos, this.pos) < 7) e.alert(false);
  }

  update(dt: number) {
    const p = this.game.player;
    const d = dist2D(this.pos, p.pos);
    const far = this.pos.distanceToSquared(p.pos);
    this.t += dt;
    if (this.state === 'dead') {
      this.vel.set(0, 0, 0);
      if (this.t < 1.4) this.physics(dt);
      this.rig.locomotion(dt, { speed: 0, fwd: 0, side: 0 });
      this.rig.apply(CLIPS.death, Math.min(1, this.t / 0.8));
      this.rig.dissolve = smooth(0.9, 2.1, this.t) * 1.05;
      this.finish(dt);
      return;
    }
    // Далекі вороги сплять: ні фізики, ні малювання.
    this.rig.root.visible = far < 110 * 110;
    if (far > 75 * 75 && !this.engaged) { this.syncModel(); return; }

    this.cooldown -= dt;
    this.poiseTimer -= dt;
    if (this.poiseTimer <= 0) this.poiseLeft = this.data.poise;
    this.sense(dt, d);

    switch (this.state) {
      case 'idle': this.idle(dt); break;
      case 'return':
        this.walkTo(this.home, this.data.speed * 0.8, dt);
        if (dist2D(this.pos, this.home) < 1.2 || this.t > 25) {
          if (this.t > 25) this.place(this.home, this.yaw);
          this.hp = this.maxHp;
          this.go('idle');
        }
        break;
      case 'chase': this.chase(dt, d); break;
      case 'attack': this.doAttack(dt); break;
      case 'stagger':
        this.vel.set(0, 0, 0);
        if (this.t > this.staggerDur) this.go('chase');
        break;
    }
    this.physics(dt);
    if (this.pos.y < this.home.y - 12) this.place(this.home, this.yaw);

    const v = Math.hypot(this.vel.x, this.vel.z);
    const f = this.forward(dirV);
    this.rig.locomotion(dt, {
      speed: this.state === 'attack' ? 0 : v,
      fwd: v > 0.1 ? (f.x * this.vel.x + f.z * this.vel.z) / v : 0,
      side: v > 0.1 ? (f.z * this.vel.x - f.x * this.vel.z) / v : 0,
    });
    if (this.state === 'attack' && this.attack) {
      const a = this.attack, w = a.windup, e = w + a.active, end = e + a.recover;
      const phase = this.t < w ? this.t / w : this.t < e ? 1 + (this.t - w) / a.active : 2 + (this.t - e) / a.recover;
      this.rig.apply(CLIPS[a.clip], phase, smooth(0, 0.1, this.t) * (1 - smooth(e + a.recover * 0.5, end, this.t)));
    }
    if (this.state === 'stagger') this.rig.apply(CLIPS.stagger, this.t / this.staggerDur);
    this.finish(dt);
  }
  private finish(dt: number) {
    this.rig.commit(1 - Math.exp(-24 * dt));
    this.rig.flash = damp(this.rig.flash, 0, 14, dt);
    this.hpTrail = damp(this.hpTrail, this.hp / this.maxHp, 4, dt);
    this.syncModel();
  }

  private sense(dt: number, d: number) {
    const p = this.game.player;
    this.senseTimer -= dt;
    if (this.senseTimer <= 0) {
      this.senseTimer = 0.3;
      const level = Math.abs(p.pos.y - this.pos.y) < 4;
      this.sees = !p.dead && level && d < this.data.sight * (this.engaged ? 1.8 : 1) && this.game.collision.clearLine(this.center, p.center);
      if (this.state === 'idle' && this.sees) {
        const off = Math.abs(wrapAngle(yawOf(p.pos.x - this.pos.x, p.pos.z - this.pos.z) - this.yaw));
        if (off < 1.5 || d < 5) this.alert();
      }
    }
    const leash = this.data.leash;
    if (this.state === 'chase' && (p.dead || Math.abs(p.pos.y - this.pos.y) > 5 || dist2D(p.pos, this.home) > leash)) this.go('return');
    else if (this.state === 'return' && this.sees && dist2D(p.pos, this.home) < leash * 0.7) this.go('chase');
  }

  private idle(dt: number) {
    this.wanderT -= dt;
    if (this.wanderT <= 0) {
      this.wanderT = rand(3, 8);
      this.wander.set(this.home.x + rand(-3.5, 3.5), this.home.y, this.home.z + rand(-3.5, 3.5));
    }
    if (this.wander.lengthSq() && dist2D(this.pos, this.wander) > 0.6 && this.wanderT > 1) this.walkTo(this.wander, 1.1, dt);
    else this.vel.set(0, 0, 0);
  }

  /** Пряма хода з простим огинанням: якщо попереду перешкода, шукаємо вільний бік. */
  private walkTo(target: THREE.Vector3, speed: number, dt: number) {
    dirV.set(target.x - this.pos.x, 0, target.z - this.pos.z);
    const len = dirV.length();
    if (len < 0.05) { this.vel.set(0, 0, 0); return; }
    const want = yawOf(dirV.x, dirV.z);
    this.detourT -= dt;
    if (this.detourT <= 0) {
      this.detourT = 0.25;
      eye.copy(this.pos).y += 0.6;
      const look = Math.min(len, 1.6 + this.radius);
      const free = (a: number) => this.game.collision.raycast(eye, probe.set(Math.sin(want + a), 0, Math.cos(want + a)), look) === Infinity;
      if (free(0)) this.detour = 0;
      else {
        const s = this.detour ? Math.sign(this.detour) : this.strafe;
        this.detour = [0.7 * s, 1.3 * s, -0.7 * s, -1.3 * s, 1.9 * s].find(free) ?? Math.PI * s;
      }
    }
    const a = want + this.detour;
    this.vel.set(Math.sin(a) * speed, 0, Math.cos(a) * speed);
    this.yaw = dampAngle(this.yaw, a, 8, dt);
  }

  private chase(dt: number, d: number) {
    const p = this.game.player;
    const toP = yawOf(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
    if (this.cooldown <= 0 && this.sees) {
      const options = this.data.attacks.filter((a) => d >= a.minRange && d - p.radius <= a.maxRange);
      if (options.length && Math.abs(wrapAngle(toP - this.yaw)) < 0.6) {
        let r = Math.random() * options.reduce((s, a) => s + a.weight, 0);
        const a = options.find((o) => (r -= o.weight) <= 0) ?? options[0];
        if (this.mayAttack(!!a.bullets)) { this.begin(a); return; }
      }
    }
    const keep = this.data.keep;
    const want = keep < 5 && !this.mayAttack(false) ? keep + 2.2 : keep;
    if (d > want + 0.5 || !this.sees) this.walkTo(p.pos, this.data.speed, dt);
    else {
      // Кружляємо навколо гравця, чекаючи своєї черги.
      const back = d < want - 0.8 ? -1.4 : 0;
      const sp = this.data.speed * 0.34;
      const s = Math.sin(toP), c = Math.cos(toP);
      this.vel.set((s * back + c * this.strafe) * sp, 0, (c * back - s * this.strafe) * sp);
      this.yaw = dampAngle(this.yaw, toP, 9, dt);
      if (Math.random() < dt * 0.3) this.strafe *= -1;
    }
  }

  /** Черга атак: не більше двох ударів і одного стрільця водночас. */
  private mayAttack(ranged: boolean) {
    let n = 0;
    for (const e of this.game.enemies) if (e !== this && e.state === 'attack' && !!e.attack?.bullets === ranged) n++;
    return n < (ranged ? MAX_RANGED : MAX_MELEE);
  }
  private begin(a: EnemyAttack) {
    this.attack = a;
    this.hitSet.clear();
    this.shots = 0;
    this.swung = false;
    this.go('attack');
  }

  private doAttack(dt: number) {
    const a = this.attack!, p = this.game.player, t = this.t;
    const w = a.windup, e = w + a.active;
    const toP = yawOf(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
    // Останню мить замаху демон не довертає: це вікно для ухилення.
    if (t < w * 0.75 || a.bullets) this.yaw = dampAngle(this.yaw, toP, a.bullets ? 7 : 6, dt);
    const gap = dist2D(this.pos, p.pos) - p.radius - this.radius;
    const k = smooth(w * 0.7, w, t) * (1 - smooth(e - 0.04, e + 0.05, t));
    this.forward(this.vel).multiplyScalar(gap > 0.3 ? a.lunge * k : 0);
    if (a.bullets) this.shoot(a, dt);
    else if (t >= w && t < e) {
      if (!this.swung) {
        this.swung = true;
        this.game.audio.play(a.slam ? 'heavy' : 'swing', 0.8);
      }
      this.game.combat.melee(this, a, this.hitSet);
    } else if (a.slam && t >= e && this.swung) {
      this.swung = false;
      const at = this.forward(new THREE.Vector3()).multiplyScalar(1.9).add(this.pos);
      this.game.fx.ring(at, 0xff6a20, 3.2);
      this.game.fx.burst(at, { color: 0x9a8270, boost: 0.8, count: 16, speed: 6, size: 0.11 });
      this.game.camera.shake(clamp(0.6 - dist2D(this.pos, p.pos) / 20, 0, 0.5));
    }
    if (t >= e + a.recover) {
      this.cooldown = a.cooldown * rand(0.8, 1.5);
      this.attack = null;
      this.go('chase');
    }
  }

  private shoot(a: EnemyAttack, dt: number) {
    const g = this.game, p = g.player, b = a.bullets!, t = this.t;
    if (t > a.windup * 0.4 && t < a.windup && Math.random() < dt * 30) g.fx.burst(this.muzzle(), { color: this.data.blood, count: 1, speed: 0.8, size: 0.06, gravity: 0 });
    while (this.shots < b.count && t >= a.windup + this.shots * b.interval) {
      this.shots++;
      const from = this.muzzle();
      // Легке передбачення руху, але не ідеальне: біг убік рятує.
      const aim = p.center.addScaledVector(p.vel, (from.distanceTo(p.pos) / b.speed) * 0.45).sub(from).normalize();
      aim.x += rand(-b.spread, b.spread);
      aim.y += rand(-b.spread, b.spread) * 0.5;
      aim.z += rand(-b.spread, b.spread);
      g.combat.fire(this, from, aim.multiplyScalar(b.speed), { damage: a.damage, poise: a.poise, knockback: a.knockback, type: 'bullet', color: this.data.blood });
      g.fx.burst(from, { color: this.data.blood, count: 5, speed: 3, size: 0.06, life: 0.18 });
      g.audio.play('shot', clamp(1.1 - from.distanceTo(p.pos) / 32, 0, 1));
    }
  }
  private muzzle() { return this.rig.bones.elR.localToWorld(new THREE.Vector3(0, -0.62, 0)); }

  receiveHit(hit: Hit): HitResult {
    if (this.dead) return 'ignored';
    const g = this.game;
    this.hp -= hit.amount;
    this.lastHurt = g.time;
    this.rig.flash = 1;
    const point = this.center.addScaledVector(hit.dir, -this.radius);
    g.fx.burst(point, { color: this.data.blood, count: 14, speed: 6, size: 0.08, dir: hit.dir });
    g.audio.play('hit');
    this.knock.addScaledVector(hit.dir, hit.knockback / this.mass);
    if (this.hp <= 0) { this.die(); return 'hit'; }
    this.poiseLeft -= hit.poise;
    this.poiseTimer = 3;
    if (this.state === 'idle' || this.state === 'return') this.alert();
    if (this.poiseLeft <= 0) {
      this.poiseLeft = this.data.poise;
      this.staggerDur = hit.poise > 60 ? 0.95 : 0.55;
      this.attack = null;
      this.cooldown = Math.max(this.cooldown, 0.4);
      this.go('stagger');
    }
    return 'hit';
  }
  private die() {
    this.hp = 0;
    this.dead = true;
    this.attack = null;
    this.go('dead');
    this.game.audio.play('die');
    this.game.fx.burst(this.center, { color: this.data.blood, count: 26, speed: 7, size: 0.1, life: 0.8 });
    this.game.events.emit('enemy:killed', { enemy: this });
  }
}
