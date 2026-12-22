import * as THREE from 'three';
import type { Game } from '../core/Game';
import { Actor, type Hit, type HitResult } from './Actor';
import type { Enemy } from './Enemy';
import { ABILITIES, type Ability } from '../combat/abilities';
import { buildGreatsword, buildShield, buildSword, type WeaponModel } from '../characters/models';
import { buildWarrior } from '../characters/humans';
import { CLIPS, POSES } from '../characters/clips';
import { CLASSES, type AbilitySlot, type ClassData } from '../data/classes';
import { computeStats, type Equipment, type Stats } from '../data/equipment';
import { GOODS } from '../data/items';
import { WEAPONS, type BlockData, type WeaponData } from '../data/weapons';
import { WeaponTrail } from '../render/Fx';
import { signTexture } from '../render/signs';
import { damp, dampAngle, dist2D, smooth, wrapAngle, yawOf } from '../core/math';

export interface Ladder { x: number; z: number; bottom: number; top: number; yaw: number; exitTop: THREE.Vector3; exitBottom: THREE.Vector3 }
const SLOTS: AbilitySlot[] = ['light', 'heavy', 'jump', 'roll', 'dash', 'heal'];
const BUFFER = 0.35;
const LAND_TIME = 0.2;

export class Player extends Actor {
  readonly faction = 'humans' as const;
  readonly cls: ClassData = CLASSES.warrior;
  equipment: Equipment = { ...this.cls.equipment };
  stats: Stats = computeStats(this.cls.base, this.equipment);
  private boons: Partial<Stats>[] = [];
  stamina = this.stats.stamina;
  flasks = 3;
  readonly maxFlasks = 3;
  blocking = false;
  iframes = false;
  trailOn = false;
  private swung = false;
  combo = 0;
  sinceDash = 9;
  lockedEnemy: Enemy | null = null;
  ladder: Ladder | null = null;
  /** Діалог: керування вимкнено. */
  busy = false;
  deadTime = 0;
  /** Час останньої спроби діяти без витривалості: інтерфейс блимає смугою. */
  staminaFail = -1e9;
  readonly pivotY = this.rig.pivot.position.y;

  private ability: Ability | null = null;
  private abilityT = 0;
  private buffer: { slot: AbilitySlot; t: number } | null = null;
  private staminaDelay = 0;
  private sinceAbility = 9;
  private exhausted = false;
  private staggerT = 0;
  private airTime = 0;
  private landT = 0;
  private staggerDur = 1;
  private models: Record<string, WeaponModel> = { sword: buildSword(), greatsword: buildGreatsword() };
  private shield = buildShield(signTexture('М', { w: 256, h: 256, bg: '#23784a', fg: '#ffffff', size: 210 }));
  private trail: WeaponTrail;
  private climbPhase = 0;
  private lookFlick = 0;
  private flickWait = 0;
  private baseIdle = this.rig.idle;

  constructor(game: Game) {
    super(game, buildWarrior());
    this.maxHp = this.hp = this.stats.hp;
    this.trail = new WeaponTrail(game.scene, this.weapon.trail);
    Object.values(this.models).forEach((m) => this.rig.bones.wrR.add(m.group));
    this.rig.bones.wrL.add(this.shield);
    this.rig.onStep = () => game.audio.play('step');
    this.rig.ground = this.feelGround;
    this.refreshGear();
  }

  /** Зброя з правої руки; без неї б'ємо кулаками. */
  get weapon(): WeaponData { const id = this.equipment.main; return WEAPONS[(id && GOODS[id].weapon) || 'fists']; }
  get hasShield() { return !!this.equipment.off; }
  get block(): BlockData { const id = this.equipment.off; return (id && GOODS[id].block) || this.weapon.block; }
  get armsLabel() {
    if (!this.hasShield) return this.weapon.name;
    return this.equipment.main ? `${this.weapon.name} і щит` : 'Кулак і щит';
  }
  get staminaMax() { return this.stats.stamina; }

  /** Постійний бонус, наприклад нагорода за завдання. */
  grant(mods: Partial<Stats>) { this.boons.push(mods); this.refreshGear(); }
  /** Перечитати спорядження: модель, постава, характеристики. Самі предмети переставляє systems/Gear.ts. */
  refreshGear() {
    const eq = this.equipment, w = this.weapon;
    this.stopAbility();
    this.rig.wear((slot) => !!eq[slot as keyof Equipment]);
    for (const k in this.models) this.models[k].group.visible = k === w.id;
    this.shield.visible = this.rig.shielded = this.hasShield;
    this.rig.hold = !eq.main ? 0 : w.pace === 'slow' ? 2 : 1;
    this.rig.idle = w.pace === 'slow' ? { ...this.baseIdle, ...POSES.heavyIdle } : !eq.main && !eq.off ? { ...this.baseIdle, ...POSES.fistIdle } : this.baseIdle;
    this.trail.setColor(w.trail);
    this.combo = 0;
    // Частка здоров'я зберігається: перевдягання не лікує і не ранить.
    const k = this.hp / this.maxHp;
    this.stats = computeStats(this.cls.base, eq, this.boons);
    this.maxHp = this.stats.hp;
    this.hp = this.maxHp * k;
    this.stamina = Math.min(this.stamina, this.stats.stamina);
  }

  // --- Запити від здібностей ---
  private moveDir(out = new THREE.Vector3()) {
    const i = this.game.input, y = this.game.camera.yaw;
    const s = Math.sin(y), c = Math.cos(y);
    return out.set(s * i.moveY - c * i.moveX, 0, c * i.moveY + s * i.moveX);
  }
  inputYaw(): number | null {
    const d = this.moveDir();
    return d.lengthSq() > 0.04 ? yawOf(d.x, d.z) : null;
  }
  inputForward() { return this.game.input.moveY > -0.2 && Math.abs(this.game.input.moveX) < 0.7; }
  walkWhile(dt: number, speed: number) {
    this.moveDir(this.vel).multiplyScalar(speed);
    const y = this.inputYaw();
    if (y !== null) this.yaw = dampAngle(this.yaw, y, 8, dt);
  }
  /** Захоплена ціль або найближчий ворог перед гравцем. */
  aimTarget(range: number): Enemy | null {
    if (this.lockedEnemy) return this.lockedEnemy;
    const want = this.inputYaw() ?? this.yaw;
    let best: Enemy | null = null, score = Infinity;
    for (const e of this.game.enemies) {
      const d = dist2D(e.pos, this.pos);
      if (e.dead || d > range || Math.abs(e.pos.y - this.pos.y) > 2) continue;
      const off = Math.abs(wrapAngle(yawOf(e.pos.x - this.pos.x, e.pos.z - this.pos.z) - want));
      if (off < 1.15 && d + off * 2 < score) { score = d + off * 2; best = e; }
    }
    return best;
  }
  jump(speed: number) { this.vy = speed; this.rig.kick(3); }
  /** У повітрі імпульс зберігається, а стік лише підправляє напрям. */
  airMove(dt: number) {
    const d = this.moveDir();
    if (d.lengthSq() < 0.01) { this.vel.multiplyScalar(Math.exp(-1.5 * dt)); return; }
    const speed = Math.max(this.stats.moveSpeed, Math.hypot(this.vel.x, this.vel.z));
    this.vel.lerp(d.multiplyScalar(speed), 1 - Math.exp(-4 * dt));
    const lock = this.lockedEnemy;
    const yaw = lock ? yawOf(lock.pos.x - this.pos.x, lock.pos.z - this.pos.z) : yawOf(d.x, d.z);
    this.yaw = dampAngle(this.yaw, yaw, 8, dt);
  }
  airPose() {
    this.rig.pose(POSES.jumpRise);
    this.rig.pose(POSES.jumpFall, smooth(2, -4, this.vy));
    if (this.rig.hold === 2) this.rig.pose(POSES.shoulder);
  }
  drinkFlask() {
    this.flasks--;
    this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.45);
    this.game.audio.play('heal');
    this.game.fx.burst(this.center, { color: 0xff5a6e, count: 14, speed: 2, gravity: 2, life: 0.8 });
  }

  // --- Основний цикл ---
  update(dt: number) {
    const input = this.game.input;
    this.sinceDash += dt;
    this.sinceAbility += dt;
    if (!this.ability && this.sinceAbility > 0.7) this.combo = 0;

    if (this.dead) {
      this.deadTime += dt;
      this.vel.set(0, 0, 0);
      this.physics(dt);
      this.rig.locomotion(dt, { speed: 0, fwd: 0, side: 0 });
      this.rig.apply(CLIPS.death, Math.min(1, this.deadTime / 1.1));
      this.finish(dt);
      return;
    }
    if (this.ladder) { this.climb(dt); return; }

    this.blocking = false;
    if (this.busy) this.vel.set(0, 0, 0);
    else {
      this.readActions(dt);
      this.updateLock(dt);
      if (this.staggerT > 0) {
        this.staggerT -= dt;
        this.vel.set(0, 0, 0);
      } else if (this.ability) {
        this.abilityT += dt;
        if (this.ability.update(this, dt, this.abilityT)) this.stopAbility();
      } else this.freeMove(dt);
    }
    this.staminaDelay -= dt;
    if (this.staminaDelay <= 0) this.stamina += this.stats.staminaRegen * (this.blocking ? 0.35 : 1) * dt;
    this.stamina = Math.min(this.staminaMax, Math.max(-25, this.stamina));

    this.physics(dt);
    if (this.pos.y < -30) this.game.respawn();
    this.landT -= dt;
    if (!this.grounded) this.airTime += dt;
    else {
      if (this.airTime > 0.3) this.land();
      this.airTime = 0;
    }

    const v = Math.hypot(this.vel.x, this.vel.z);
    const f = this.forward();
    const free = !this.ability && this.staggerT <= 0;
    this.rig.locomotion(dt, {
      speed: free ? v : 0,
      fwd: v > 0.1 ? (f.x * this.vel.x + f.z * this.vel.z) / v : 0,
      side: v > 0.1 ? (f.z * this.vel.x - f.x * this.vel.z) / v : 0,
    });
    if (this.blocking) this.rig.pose(this.hasShield ? POSES.blockShield : this.equipment.main ? POSES.blockBlade : POSES.blockFists);
    if (free && this.airTime > 0.15) this.airPose();
    if (this.landT > 0) this.rig.pose(POSES.land, this.landT / LAND_TIME);
    // Великий меч поза боєм лежить на плечі; після удару повертається туди не одразу
    if (free && !this.blocking && this.rig.hold === 2) this.rig.pose(POSES.shoulder, smooth(0.25, 0.65, this.sinceAbility));
    if (this.ability) this.ability.animate(this, this.abilityT);
    if (this.staggerT > 0) this.rig.apply(CLIPS.stagger, 1 - this.staggerT / this.staggerDur);
    this.finish(dt);
  }

  private land() {
    this.landT = LAND_TIME;
    this.rig.kick(-3.6);
    this.game.audio.play('land');
    this.game.fx.burst(this.pos, { color: 0xa89880, boost: 0.6, count: 8, speed: 2.2, size: 0.07 });
  }

  private freeMove(dt: number) {
    const input = this.game.input;
    this.blocking = input.isHeld('block');
    if (!input.isHeld('sprint')) this.exhausted = this.stamina < 8;
    const d = this.moveDir();
    const amount = Math.min(1, d.length());
    const sprinting = input.isHeld('sprint') && amount > 0.3 && !this.blocking && !this.exhausted;
    const speed = amount * (this.blocking ? 2.5 : sprinting ? this.stats.moveSpeed * 1.6 : this.stats.moveSpeed);
    if (amount > 0.05) {
      d.normalize();
      this.vel.lerp(d.clone().multiplyScalar(speed), 1 - Math.exp(-14 * dt));
    } else this.vel.multiplyScalar(Math.exp(-16 * dt));
    const lock = this.lockedEnemy;
    if (lock && !sprinting) this.yaw = dampAngle(this.yaw, yawOf(lock.pos.x - this.pos.x, lock.pos.z - this.pos.z), 14, dt);
    else if (this.blocking) this.yaw = dampAngle(this.yaw, this.game.camera.yaw, 10, dt);
    else if (amount > 0.05) this.yaw = dampAngle(this.yaw, yawOf(d.x, d.z), 13, dt);
    if (sprinting) {
      this.stamina -= 15 * dt;
      this.staminaDelay = 0.35;
      if (this.stamina <= 0) this.exhausted = true;
    }
  }

  private finish(dt: number) {
    if (this.trailOn && !this.swung) this.rig.kick(2.2);
    this.swung = this.trailOn;
    this.rig.wind = this.game.storm.against(this.yaw);
    this.rig.planted = this.grounded && !this.dead && !this.ladder;
    this.rig.commit(1 - Math.exp(-32 * dt));
    this.rig.flash = damp(this.rig.flash, 0, 12, dt);
    this.syncModel();
    const m = this.models[this.weapon.id];
    if (!m) this.trailOn = false; // кулаки сліду не лишають
    this.rig.root.updateMatrixWorld(true);
    const t = m ?? this.models.sword;
    this.trail.update(t.base, t.tip, this.trailOn);
  }

  private readActions(dt: number) {
    const input = this.game.input;
    if (input.pressed('swap') && !this.ability && this.staggerT <= 0) {
      this.game.gear.swapWeapon();
    }
    for (const s of SLOTS) if (input.pressed(s)) this.buffer = { slot: s, t: BUFFER };
    if (!this.buffer) return;
    this.buffer.t -= dt;
    if (this.buffer.t <= 0) { this.buffer = null; return; }
    if (this.staggerT > 0 || !this.grounded) return;
    const { slot } = this.buffer;
    if (this.ability && !this.ability.canCancel(this.abilityT, slot)) return;
    this.buffer = null;
    const key = this.cls.abilities[slot];
    if (!key) return;
    if (slot === 'heal' && (this.flasks <= 0 || this.hp >= this.maxHp)) return;
    if (slot !== 'heal' && this.stamina <= 0) {
      this.staminaFail = performance.now();
      this.game.audio.play('noStamina');
      return;
    }
    this.stopAbility();
    const a = ABILITIES[key](this);
    this.ability = a;
    this.abilityT = 0;
    if (a.cost) { this.stamina -= a.cost; this.staminaDelay = 0.65; }
    a.start?.(this);
  }

  private stopAbility() {
    if (!this.ability) return;
    this.ability.end?.(this);
    this.ability = null;
    this.sinceAbility = 0;
  }

  // --- Захоплення цілі ---
  private lockCandidates() {
    const eye = this.game.camera.camera.position;
    return this.game.enemies.filter((e) => !e.dead && dist2D(e.pos, this.pos) < 24 && Math.abs(e.pos.y - this.pos.y) < 5 && this.game.collision.clearLine(eye, e.center));
  }
  private angleTo(e: Enemy) { return wrapAngle(yawOf(e.pos.x - this.pos.x, e.pos.z - this.pos.z) - this.game.camera.yaw); }
  private setLock(e: Enemy | null) { this.lockedEnemy = e; this.game.camera.lockTarget = e; }
  private pickLock(max: number) {
    const score = (e: Enemy) => dist2D(e.pos, this.pos) + Math.abs(this.angleTo(e)) * 9;
    return this.lockCandidates().filter((e) => Math.abs(this.angleTo(e)) < max).sort((a, b) => score(a) - score(b))[0] ?? null;
  }
  private updateLock(dt: number) {
    const input = this.game.input;
    if (input.pressed('lock')) {
      if (this.lockedEnemy) this.setLock(null);
      else {
        const e = this.pickLock(1.1);
        if (e) this.setLock(e); else this.game.camera.yaw = this.yaw;
      }
    }
    const t = this.lockedEnemy;
    if (!t) return;
    if (t.dead) {
      const next = this.pickLock(Math.PI);
      this.setLock(next && dist2D(next.pos, this.pos) < 11 ? next : null);
      return;
    }
    if (dist2D(t.pos, this.pos) > 28 || Math.abs(t.pos.y - this.pos.y) > 6) { this.setLock(null); return; }
    // Змах мишкою чи стіком перемикає ціль.
    this.flickWait -= dt;
    this.lookFlick = this.lookFlick * Math.exp(-8 * dt) + input.lookX;
    if (Math.abs(this.lookFlick) > 0.35 && this.flickWait <= 0) {
      const side = -Math.sign(this.lookFlick);
      const next = this.lockCandidates().filter((e) => e !== t && Math.sign(this.angleTo(e)) === side)
        .sort((a, b) => Math.abs(this.angleTo(a)) - Math.abs(this.angleTo(b)))[0];
      if (next) this.setLock(next);
      this.flickWait = 0.4;
      this.lookFlick = 0;
    }
  }

  // --- Драбина ---
  startClimb(l: Ladder, fromTop: boolean) {
    this.stopAbility();
    this.setLock(null);
    this.ladder = l;
    this.vy = this.airTime = 0;
    this.vel.set(0, 0, 0);
    this.pos.set(l.x, fromTop ? l.top - 0.9 : l.bottom + 0.05, l.z);
    this.yaw = l.yaw;
  }
  private climb(dt: number) {
    const l = this.ladder!, i = this.game.input;
    const v = i.moveY * (i.isHeld('sprint') ? 5 : 3.2);
    this.pos.y += v * dt;
    const before = Math.sin(this.climbPhase);
    this.climbPhase += v * dt * 4.2;
    const s = Math.sin(this.climbPhase);
    if (Math.sign(before) !== Math.sign(s)) this.game.audio.play('step', 1.4);
    if (this.pos.y > l.top - 0.6) { this.ladder = null; this.place(l.exitTop, l.yaw + Math.PI); }
    else if (this.pos.y < l.bottom) { this.ladder = null; this.place(l.exitBottom, l.yaw); }
    else if (i.pressed('roll') || i.pressed('jump')) this.ladder = null;
    this.stamina = Math.min(this.staminaMax, this.stamina + this.stats.staminaRegen * 0.5 * dt);
    this.rig.locomotion(dt, { speed: 0, fwd: 0, side: 0 });
    this.rig.pose({
      torso: [-4, 0, 0], shR: [-135 + s * 30, 0, 0], elR: [-40 - s * 20, 0, 0], shL: [-135 - s * 30, 0, 0], elL: [-40 + s * 20, 0, 0],
      hipR: [-45 - s * 26, 0, 0], knR: [70 + s * 20, 0, 0], hipL: [-45 + s * 26, 0, 0], knL: [70 - s * 20, 0, 0], wrR: [70, 0, 0],
    });
    this.finish(dt);
  }

  // --- Шкода ---
  receiveHit(hit: Hit): HitResult {
    if (this.dead || this.busy || this.ladder) return 'ignored';
    if (this.iframes && hit.type !== 'bullet') return 'dodged';
    const g = this.game;
    let dmg = hit.amount * (1 - this.stats.defense);
    const facing = -(hit.dir.x * Math.sin(this.yaw) + hit.dir.z * Math.cos(this.yaw));
    const point = this.center.addScaledVector(hit.dir, -0.5);
    const blocked = this.blocking && facing > 0.15;
    if (blocked) {
      const b = this.block;
      this.stamina -= hit.amount * b.cost;
      this.staminaDelay = 0.7;
      this.knock.addScaledVector(hit.dir, hit.knockback * 0.6);
      g.audio.play('block');
      g.fx.burst(point, { color: 0xffe08a, count: 12, speed: 6, size: 0.05, life: 0.35 });
      g.camera.shake(0.2);
      g.input.rumble(0.3, 0.6, 90);
      dmg *= 1 - b.absorb;
      if (this.stamina <= 0) this.stagger(1.1);
      if (dmg <= 0) return 'blocked';
    } else {
      this.knock.addScaledVector(hit.dir, hit.knockback);
      g.audio.play('hurt');
      g.fx.burst(point, { color: 0xff4040, boost: 1.4, count: 10, speed: 4 });
      g.camera.shake(Math.min(0.7, 0.2 + hit.amount / 60));
      g.input.rumble(0.8, 0.4, 160);
      this.rig.flash = 0.7;
      if (hit.poise >= 15) this.stagger(hit.poise > 60 ? 0.75 : 0.36);
    }
    this.hp -= dmg;
    g.events.emit('player:damaged', { amount: dmg });
    if (this.hp <= 0) this.die();
    return blocked ? 'blocked' : 'hit';
  }
  private stagger(t: number) {
    this.stopAbility();
    this.buffer = null;
    this.blocking = false;
    this.staggerT = this.staggerDur = t;
  }
  private die() {
    this.hp = 0;
    this.stopAbility();
    this.dead = true;
    this.deadTime = 0;
    this.blocking = false;
    this.setLock(null);
    this.game.audio.play('die');
    this.game.events.emit('player:died', {});
  }

  /** Відновлення біля вогнища або після смерті. */
  restore() {
    this.stopAbility();
    this.dead = false;
    this.ladder = null;
    this.staggerT = 0;
    this.buffer = null;
    this.hp = this.maxHp;
    this.stamina = this.staminaMax;
    this.flasks = this.maxFlasks;
  }
  get deathFade() { return this.dead ? smooth(0.6, 2, this.deadTime) : 0; }
}
