import * as THREE from 'three';
import { Pipeline, type Quality } from '../render/Pipeline';
import { environments } from '../render/materials';
import { LightPool } from '../render/LightPool';
import { Fx } from '../render/Fx';
import { Sky } from '../render/Sky';
import { Storm } from '../render/Storm';
import { Input } from './Input';
import { Audio } from './Audio';
import { CameraRig } from './CameraRig';
import { CollisionWorld } from './CollisionWorld';
import { EventBus } from './EventBus';
import { CombatSystem } from '../combat/CombatSystem';
import { QuestSystem } from '../systems/QuestSystem';
import { ZoneManager, type Interactable, type SpawnDef, type ZoneDef } from '../world/Zone';
import { Player } from '../entities/Player';
import { Enemy } from '../entities/Enemy';
import { Npc } from '../entities/Npc';
import type { Actor } from '../entities/Actor';
import { ENEMIES } from '../data/enemies';
import { Hud } from '../ui/Hud';
import { Dialog } from '../ui/Dialog';
import { Menu } from '../ui/Menu';
import { BagWindow, CharWindow, LootWindow } from '../ui/Windows';
import { GearUi } from '../ui/GearUi';
import { Portrait } from '../render/Portrait';
import { Gear } from '../systems/Gear';
import { Inventory } from '../systems/Inventory';
import { LootSystem, type Remains } from '../systems/LootSystem';
import { damp, dist2D } from './math';

export type Mode = 'menu' | 'playing' | 'dialog' | 'paused';

/** Складає системи докупи і крутить головний цикл. Ігрова логіка живе в системах. */
export class Game {
  readonly scene = new THREE.Scene();
  readonly events = new EventBus();
  readonly collision = new CollisionWorld();
  readonly camera = new CameraRig();
  readonly audio = new Audio();
  readonly input: Input;
  readonly pipeline: Pipeline;
  readonly lights: LightPool;
  readonly fx: Fx;
  readonly sky: Sky;
  readonly storm: Storm;
  readonly combat: CombatSystem;
  readonly zones: ZoneManager;
  readonly quests: QuestSystem;
  readonly hud: Hud;
  readonly dialog: Dialog;
  readonly menu: Menu;
  readonly player: Player;
  readonly inventory: Inventory;
  readonly loot: LootSystem;
  readonly gear: Gear;
  readonly portrait: Portrait;
  readonly bag: BagWindow;
  readonly char: CharWindow;
  readonly gearUi: GearUi;
  readonly lootWindow: LootWindow;
  enemies: Enemy[] = [];
  npcs: Npc[] = [];
  mode: Mode = 'menu';
  time = 0;
  /** Найближча точка взаємодії для підказки. */
  focus: Interactable | null = null;
  autoQuality = true;

  private env: { under: THREE.Texture; open: THREE.Texture };
  private hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1);
  private sun = new THREE.DirectionalLight(0xffb27a, 0);
  private fog = new THREE.Fog(0x000000, 10, 100);
  private ash = { amount: 0, color: new THREE.Color(0xffffff) };
  private spawnOf = new Map<Enemy, SpawnDef>();
  private hitstopT = 0;
  private hurt = 0;
  private last = 0;
  private slow = { t: 0, n: 0 };

  constructor(canvas: HTMLCanvasElement, ui: HTMLElement) {
    this.input = new Input(canvas);
    this.pipeline = new Pipeline(canvas, this.scene, this.camera.camera);
    this.scene.fog = this.fog;
    this.scene.background = new THREE.Color(0);
    this.env = environments(this.pipeline.renderer);
    this.lights = new LightPool(this.scene);
    this.fx = new Fx(this.scene);
    this.sky = new Sky(this.scene);
    this.storm = new Storm(this.scene);
    this.scene.add(this.hemi, this.sun, this.sun.target);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = sc.bottom = -38; sc.right = sc.top = 38; sc.near = 1; sc.far = 170;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.05;

    this.combat = new CombatSystem(this);
    this.player = new Player(this);
    this.zones = new ZoneManager(this);
    this.quests = new QuestSystem(this);
    this.inventory = new Inventory(this.events);
    this.player.cls.bag.forEach((id) => this.inventory.add(id, 1));
    this.gear = new Gear(this);
    this.portrait = new Portrait(this.pipeline.renderer, this.scene, this.player);
    this.loot = new LootSystem(this);
    this.hud = new Hud(this, ui);
    this.bag = new BagWindow(this, ui);
    this.char = new CharWindow(this, ui);
    this.lootWindow = new LootWindow(this, ui);
    this.gearUi = new GearUi(this, ui);
    this.dialog = new Dialog(this, ui);
    this.menu = new Menu(this, ui);

    this.events.on('player:damaged', ({ amount }) => {
      if (this.windowOpen) this.closeWindows();
      this.hurt = Math.min(1, this.hurt + 0.3 + amount / 50);
    });
    this.events.on('enemy:killed', ({ enemy }) => this.hud.onKill(enemy));
    document.addEventListener('pointerlockchange', () => {
      if (!this.input.locked && !this.input.freeLook && !this.windowOpen && this.mode === 'playing') this.pause();
    });
    canvas.addEventListener('mousedown', () => { 
      if (this.mode !== 'playing') return;
      // Клік повз вікна закриває їх, але не б'є мечем.
      if (this.windowOpen) { this.input.consume(); this.closeWindows(); }
      else if (!this.input.locked) void this.input.capture();
    });
    addEventListener('blur', () => { if (this.mode === 'playing') this.pause(); });
  }

  get actors(): Actor[] { return [this.player, ...this.npcs, ...this.enemies]; }

  // --- Вікна сумки й здобичі: гра під ними не зупиняється ---
  get windowOpen() { return this.bag.open || this.lootWindow.open; }
  openLoot(r: Remains) {
    this.char.hide();
    this.lootWindow.show(r);
    this.bag.show();
    this.audio.play('ui');
    this.syncCursor();
  }
  toggleBag() {
    this.audio.play('ui');
    if (this.windowOpen) this.closeWindows();
    else { this.bag.show(); this.char.show(); this.syncCursor(); }
  }
  takeLoot(index?: number) {
    const r = this.lootWindow.target;
    if (!r) return;
    this.loot.take(r, index);
    if (r.loot.length) this.lootWindow.render(); else this.closeWindows(1.6);
  }
  closeWindows(linger = 0) {
    this.lootWindow.hide();
    this.char.hide();
    this.gearUi.reset();
    this.bag.hide(linger);
    this.syncCursor();
  }
  /** У вікнах курсор вільний, щоб мишкою можна було тягнути предмети. */
  private syncCursor() {
    if (this.windowOpen) this.input.release();
    else if (this.input.device === 'kbm' && this.mode === 'playing' && !this.input.locked) void this.input.capture();
  }
  private updateWindows(dt: number) {
    const i = this.input, r = this.lootWindow.target, p = this.player;
    this.bag.update(dt);
    this.lootWindow.update();
    if (p.dead && this.windowOpen) this.closeWindows();
    if (this.gearUi.update(this.bag.open && !r)) return;
    // Удар з геймпада важливіший за сумку: вікна закриваються, удар виконується
    if (i.device === 'pad' && this.bag.open && !r && (['light', 'heavy', 'dash', 'block'] as const).some((a) => i.pressed(a))) this.closeWindows();
    if (i.pressed('bag') && !p.dead) { this.toggleBag(); return; }
    if (!r) return;
    if (i.pressed('interact')) { i.consume(); this.takeLoot(); }
    else if (dist2D(r.pos, p.pos) > 3.6 || (['light', 'heavy', 'roll', 'dash', 'block'] as const).some((a) => i.pressed(a))) this.closeWindows();
  }

  loadZone(zone: ZoneDef) {
    this.loot.clear();
    this.npcs.forEach((n) => n.dispose());
    this.zones.load(zone);
    this.storm.configure(zone.storm);
    this.npcs = zone.npcs.map((d) => new Npc(this, d));
    this.quests.refreshMarkers();
    this.player.place(new THREE.Vector3(...zone.start.pos), zone.start.yaw);
    this.camera.snap(this.player.pos, zone.start.yaw);
    this.update(1 / 60);
    this.blendAmbience(1);
  }

  spawnEnemy(id: string, pos: THREE.Vector3, yaw: number, def?: SpawnDef) {
    const e = new Enemy(this, ENEMIES[id], pos, yaw);
    this.enemies.push(e);
    if (def) this.spawnOf.set(e, def);
    return e;
  }
  clearEnemies() {
    this.enemies.forEach((e) => e.dispose());
    this.enemies = [];
    this.spawnOf.clear();
    this.player.lockedEnemy = this.camera.lockTarget = null;
  }

  // --- Стани гри ---
  play() {
    this.mode = 'playing';
    this.audio.start();
    this.menu.hide();
    this.input.consume();
    if (this.input.device === 'kbm') void this.input.capture();
  }
  pause() {
    if (this.mode !== 'playing') return;
    this.mode = 'paused';
    this.audio.hush();
    this.closeWindows();
    this.input.release();
    this.menu.showPause();
  }
  rest() {
    this.player.restore();
    this.zones.populate();
    this.audio.play('heal');
    this.events.emit('player:rested', {});
    this.events.emit('toast', { text: 'Сили відновлено. Демони теж повернулись на свої місця.' });
  }
  respawn() {
    const r = this.zones.zone.respawn;
    this.combat.clear();
    this.player.restore();
    this.player.place(new THREE.Vector3(...r.pos), r.yaw);
    this.zones.populate();
    this.camera.snap(this.player.pos, r.yaw);
    this.hurt = 0;
  }
  /** Коротка зупинка часу робить удари відчутними. */
  hitstop(t: number) { this.hitstopT = Math.max(this.hitstopT, t); }

  // --- Цикл ---
  start() {
    this.last = performance.now();
    const loop = (now: number) => {
      requestAnimationFrame(loop);
      const raw = Math.max(0, (now - this.last) / 1000); // перша мітка rAF буває старшою за this.last
      this.last = now;
      this.tuneQuality(raw);
      this.frame(Math.min(0.05, raw));
    };
    requestAnimationFrame(loop);
  }

  frame(dt: number) {
    this.input.update(dt);
    if (this.mode === 'playing' || this.mode === 'dialog') {
      if (this.mode === 'playing' && this.input.pressed('pause') && this.windowOpen) { if (!this.gearUi.back()) this.closeWindows(); this.input.consume('pause'); }
      if (this.mode === 'playing' && this.input.pressed('pause')) this.pause();
      else {
        let h = dt;
        if (this.hitstopT > 0) { this.hitstopT -= dt; h = dt * 0.06; }
        this.update(h);
      }
    } else {
      this.menu.update();
      if (this.mode === 'menu') this.idleScene(dt);
    }
    this.render(dt);
    this.input.endFrame();
  }

  update(dt: number) {
    this.time += dt;
    const p = this.player;
    if (this.mode === 'dialog') this.dialog.update(dt);
    else if (this.mode === 'playing') {
      if (p.dead && p.deadTime > 2.6) this.respawn();
      this.updateWindows(dt);
      this.interaction();
    }
    p.busy = this.mode === 'dialog';
    p.update(dt);
    for (const n of this.npcs) n.update(dt);
    for (const e of this.enemies) e.update(dt);
    this.enemies = this.enemies.filter((e) => {
      if (!e.gone) return true;
      this.zones.enemyRemoved(this.spawnOf.get(e));
      this.spawnOf.delete(e);
      e.dispose();
      return false;
    });
    this.loot.update(dt);
    this.separate();
    this.combat.update(dt);
    this.zones.update(dt);
    this.hurt = damp(this.hurt, p.dead ? 0.8 : p.hp / p.maxHp < 0.25 ? 0.4 : 0, 2.5, dt);
    this.camera.update(dt, p.pos, this.mode === 'playing' ? this.input : null, this.collision, this.dialog.cameraFocus(), this.dialog.cameraYaw());
  }

  private idleScene(dt: number) {
    this.time += dt;
    for (const n of this.npcs) n.update(dt);
    this.player.busy = true;
    this.player.update(dt);
    this.camera.yaw += dt * 0.05;
    this.camera.update(dt, this.player.pos, null, this.collision);
  }

  private render(dt: number) {
    const p = this.player, cam = this.camera.camera;
    this.blendAmbience(1 - Math.exp(-1.8 * dt));
    this.lights.update(dt, p.pos);
    const open = this.zones.region.ambience.open > 0;
    this.sky.update(dt, cam.position, open, this.storm.amount);
    if (this.mode !== 'paused') this.storm.update(dt, p.pos, this.fx);
    if (this.mode !== 'paused') this.fx.update(dt, cam.position, p.pos, this.ash.amount, this.ash.color);
    // Тінь рухається за гравцем кроками, щоб не мерехтіла.
    const s = (v: number) => Math.round(v * 4) / 4;
    this.sun.target.position.set(s(p.pos.x), s(p.pos.y), s(p.pos.z));
    this.sun.position.copy(this.sun.target.position).add(sunOffset);
    const danger = this.enemies.some((e) => e.engaged) ? 1 : this.zones.region.ambience.danger * 0.4;
    if (this.mode === 'playing' || this.mode === 'dialog') this.audio.ambience(this.zones.region.ambience.open, danger, this.storm.amount, this.storm.gust);
    this.hud.update(dt);
    if (this.char.open) this.portrait.draw(this.char.view);
    this.pipeline.render(this.hurt, p.deathFade, this.sun.intensity > 0.05, this.storm);
  }

  private blendAmbience(k: number) {
    const a = this.zones.region.ambience;
    const c = (t: THREE.Color, hex: number) => t.lerp(tmpColor.set(hex), k);
    const n = (v: number, t: number) => v + (t - v) * k;
    c(this.fog.color, a.fog);
    (this.scene.background as THREE.Color).copy(this.fog.color);
    this.fog.near = n(this.fog.near, a.near);
    this.fog.far = n(this.fog.far, a.far);
    c(this.hemi.color, a.hemiSky);
    c(this.hemi.groundColor, a.hemiGround);
    this.hemi.intensity = n(this.hemi.intensity, a.hemi);
    this.sun.intensity = n(this.sun.intensity, a.sun);
    this.scene.environment = a.open > 0.3 ? this.env.open : this.env.under;
    this.scene.environmentIntensity = a.open > 0.3 ? 0.62 : 0.6;
    this.ash.amount = n(this.ash.amount, a.ash);
    this.storm.amount = n(this.storm.amount, a.storm ?? 0);
    c(this.ash.color, a.ashColor);
  }

  private interaction() {
    const p = this.player;
    this.focus = null;
    if (p.dead || p.ladder || this.lootWindow.open) return;
    let best: Interactable | null = this.zones.nearestInteractable(p.pos);
    const ash = this.loot.nearest(p.pos);
    if (ash && (!best || dist2D(ash.pos, p.pos) < dist2D(best.pos, p.pos))) best = ash;
    const npc = this.npcs.filter((n) => dist2D(n.pos, p.pos) < 2.6 && Math.abs(n.pos.y - p.pos.y) < 1.5).sort((a, b) => dist2D(a.pos, p.pos) - dist2D(b.pos, p.pos))[0];
    if (npc) best = { pos: npc.pos, radius: 2.6, label: `Поговорити: ${npc.def.name.split(',')[0]}`, act: () => this.quests.talk(npc) };
    this.focus = best;
    if (best && this.input.pressed('interact')) {
      this.input.consume();
      if (this.bag.open) this.closeWindows();
      best.act(this);
    }
  }

  /** Актори не проходять одне крізь одного. */
  private separate() {
    const list = this.actors;
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j];
      if (a.dead || b.dead || Math.abs(a.pos.y - b.pos.y) > 1.6) continue;
      if (a === this.player && this.player.ladder) continue;
      const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, min = a.radius + b.radius, d = Math.hypot(dx, dz);
      if (d >= min || d < 1e-4) continue;
      const push = (min - d) / d, wa = b.mass / (a.mass + b.mass);
      a.pos.x -= dx * push * wa; a.pos.z -= dz * push * wa;
      b.pos.x += dx * push * (1 - wa); b.pos.z += dz * push * (1 - wa);
    }
  }

  /** Якщо комп'ютер не встигає, якість знижується сама (доки гравець не обере її вручну). */
  private tuneQuality(raw: number) {
    if (!this.autoQuality || this.mode !== 'playing' || document.hidden || raw > 0.15) return;
    this.slow.t += raw;
    this.slow.n++;
    if (this.slow.t < 4) return;
    const avg = this.slow.t / this.slow.n;
    this.slow = { t: 0, n: 0 };
    const q: Quality = this.menu.settings.quality;
    if (avg > 0.026 && q !== 'low') this.menu.setQuality(q === 'high' ? 'medium' : 'low', false);
  }
}
const sunOffset = new THREE.Vector3(-42, 62, -30);
const tmpColor = new THREE.Color();
