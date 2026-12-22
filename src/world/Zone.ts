import * as THREE from 'three';
import type { Game } from '../core/Game';
import type { Collider } from '../core/CollisionWorld';
import type { NpcDef } from '../entities/Npc';
import type { StormDef } from '../render/Storm';
import { LevelBuilder } from './LevelBuilder';

/** Настрій ділянки: туман, світло, попіл. Між ділянками плавно змішується. */
export interface Ambience {
  fog: number; near: number; far: number;
  hemiSky: number; hemiGround: number; hemi: number;
  sun: number; ash: number; ashColor: number;
  /** 0 - під землею, 1 - просто неба. */ open: number;
  danger: number;
  /** Сила бурі 0..1 (налаштування - ZoneDef.storm). */ storm?: number;
  hide?: 'surface' | 'under';
}
/** Іменована ділянка зони. Перша, що містить гравця, стає активною. */
export interface RegionDef { id: string; name: string; min: [number, number, number]; max: [number, number, number]; ambience: Ambience }
export interface SpawnDef { enemy: string; pos: [number, number, number]; yaw?: number }
export interface Interactable { pos: THREE.Vector3; radius: number; label: string; enabled?: () => boolean; act: (game: Game) => void }

export interface ZoneContext {
  game: Game; b: LevelBuilder; root: THREE.Group;
  light(x: number, y: number, z: number, color: number, intensity: number, range: number, flicker?: 'fire' | 'broken'): void;
  fire(x: number, y: number, z: number, size: number, color?: number): void;
  interact(i: Interactable): void;
  /** Рухома перешкода (двері): collider.enabled вимикає її. */
  door(center: [number, number, number], size: [number, number, number]): Collider;
  onUpdate(fn: (dt: number, time: number) => void): void;
}
/** Опис зони світу, як у WoW: самодостатній модуль з мапою, ворогами і мешканцями. */
export interface ZoneDef {
  id: string; name: string;
  start: { pos: [number, number, number]; yaw: number };
  respawn: { pos: [number, number, number]; yaw: number };
  storm?: StormDef;
  regions: RegionDef[]; spawns: SpawnDef[]; npcs: NpcDef[];
  build(ctx: ZoneContext): void;
}

const RESPAWN_TIME = 90, RESPAWN_DIST = 38;

export class ZoneManager {
  zone!: ZoneDef;
  region!: RegionDef;
  interactables: Interactable[] = [];
  private root = new THREE.Group();
  private updates: ((dt: number, time: number) => void)[] = [];
  private builder!: LevelBuilder;
  private dead: { def: SpawnDef; t: number }[] = [];

  constructor(private game: Game) {}

  load(zone: ZoneDef) {
    const g = this.game;
    this.root.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
    this.root.removeFromParent();
    g.collision.clear();
    g.lights.clear();
    g.fx.fires = [];
    g.combat.clear();
    this.zone = zone;
    this.interactables = [];
    this.updates = [];
    this.dead = [];
    this.root = new THREE.Group();
    const b = (this.builder = new LevelBuilder());
    const v = (x: number, y: number, z: number) => b.world(x, y, z);
    zone.build({
      game: g, b, root: this.root,
      light: (x, y, z, color, intensity, range, flicker) => { g.lights.add({ pos: v(x, y, z), color, intensity, range, flicker }); },
      fire: (x, y, z, size, color) => { g.fx.fires.push({ pos: v(x, y, z), size, color }); },
      interact: (i) => { this.interactables.push(i); },
      door: (c, s) => g.collision.addBox(new THREE.Vector3(...c), new THREE.Vector3(...s)),
      onUpdate: (fn) => { this.updates.push(fn); },
    });
    b.build(this.root, g.collision);
    g.scene.add(this.root);
    this.region = zone.regions[zone.regions.length - 1];
    this.populate();
  }

  /** Повернути всіх ворогів на місця (смерть гравця, відпочинок). */
  populate() {
    this.dead = [];
    this.game.clearEnemies();
    this.zone.spawns.forEach((s) => this.spawn(s));
  }
  private spawn(s: SpawnDef) { this.game.spawnEnemy(s.enemy, new THREE.Vector3(...s.pos), s.yaw ?? Math.PI, s); }
  enemyRemoved(def?: SpawnDef) { if (def) this.dead.push({ def, t: RESPAWN_TIME }); }

  nearestInteractable(p: THREE.Vector3) {
    let best: Interactable | null = null, bd = Infinity;
    for (const i of this.interactables) {
      if (Math.abs(i.pos.y - p.y) > 2 || (i.enabled && !i.enabled())) continue;
      const d = Math.hypot(i.pos.x - p.x, i.pos.z - p.z);
      if (d < i.radius && d < bd) { bd = d; best = i; }
    }
    return best;
  }

  update(dt: number) {
    const p = this.game.player.pos;
    for (const fn of this.updates) fn(dt, this.game.time);
    const inside = (r: RegionDef) => p.x >= r.min[0] && p.x <= r.max[0] && p.y >= r.min[1] && p.y <= r.max[1] && p.z >= r.min[2] && p.z <= r.max[2];
    const r = this.zone.regions.find(inside) ?? this.region;
    if (r !== this.region) {
      this.region = r;
      this.game.events.emit('region:entered', { id: r.id, name: r.name });
    }
    this.builder.surface.visible = r.ambience.hide !== 'surface';
    this.builder.under.visible = r.ambience.hide !== 'under';
    this.dead = this.dead.filter((d) => {
      d.t -= dt;
      if (d.t > 0 || Math.hypot(d.def.pos[0] - p.x, d.def.pos[2] - p.z) < RESPAWN_DIST) return true;
      this.spawn(d.def);
      return false;
    });
  }
}
