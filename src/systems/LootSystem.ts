import * as THREE from 'three';
import type { Game } from '../core/Game';
import type { Enemy } from '../entities/Enemy';
import type { Interactable } from '../world/Zone';
import type { LootEntry } from '../data/items';
import type { Stack } from './Inventory';
import { ashGeometry } from '../render/ash';
import { worldMaterial } from '../render/materials';
import { dist2D, rand, smooth } from '../core/math';

/** Купка попелу на місці демона. */
export interface Remains {
  pos: THREE.Vector3; loot: Stack[]; searched: boolean;
  enemy: Enemy | null; t: number; size: number;
  root: THREE.Group; mote: THREE.Mesh; spark: number;
}
const MAX = 40;          // найстаріші купки зникають, щоб світ не засмічувався
const FADE = 20;         // обшуканий попіл розвіюється через стільки секунд
const READY = 1.1;       // тіло вже розсипалось, можна обшукувати
const DOWN = new THREE.Vector3(0, -1, 0);

export function rollLoot(table: LootEntry[], random = Math.random): Stack[] {
  return table.filter((l) => random() < l.chance)
    .map((l) => ({ item: l.item, count: Math.round((l.min ?? 1) + random() * ((l.max ?? l.min ?? 1) - (l.min ?? 1))) }));
}

export class LootSystem {
  remains: Remains[] = [];
  private mat = worldMaterial();
  private moteGeo = new THREE.OctahedronGeometry(0.07, 0);
  private moteMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffc23a).multiplyScalar(2.4) });

  constructor(private game: Game) {
    game.events.on('enemy:killed', ({ enemy }) => this.drop(enemy));
  }

  private drop(enemy: Enemy) {
    const root = new THREE.Group();
    const pile = new THREE.Mesh(ashGeometry(), this.mat);
    pile.castShadow = pile.receiveShadow = true;
    const mote = new THREE.Mesh(this.moteGeo, this.moteMat);
    root.add(pile, mote);
    root.rotation.y = rand(0, 6.28);
    root.visible = false;
    this.game.scene.add(root);
    this.remains.push({
      pos: enemy.pos.clone(), loot: rollLoot(enemy.data.loot), searched: false, enemy, t: 0,
      size: Math.min(1.7, enemy.radius / 0.42), root, mote, spark: 0,
    });
    if (this.remains.length > MAX) this.remove(this.remains[0]);
  }
  private remove(r: Remains) {
    if (this.game.lootWindow.target === r) this.game.closeWindows();
    r.root.removeFromParent();
    this.remains = this.remains.filter((x) => x !== r);
  }
  clear() { for (const r of [...this.remains]) this.remove(r); }

  update(dt: number) {
    for (const r of [...this.remains]) {
      r.t += dt;
      if (r.enemy) {
        // Поки тіло падає й розсипається, купка росте під ним.
        const e = r.enemy;
        e.forward(r.pos).multiplyScalar(0.45 * r.size).add(e.pos);
        r.pos.y += 0.6;
        const d = this.game.collision.raycast(r.pos, DOWN, 4);
        r.pos.y = d < Infinity ? r.pos.y - d : e.pos.y;
        if (r.t > 1.5) r.enemy = null;
      }
      const left = r.searched ? FADE - r.t : 1;
      if (left <= 0) { this.remove(r); continue; }
      const grow = smooth(0.5, 1.8, r.t) * smooth(0, 1, left);
      r.root.visible = grow > 0.01;
      r.root.position.copy(r.pos);
      r.root.scale.set(r.size * (0.5 + 0.5 * grow), Math.max(0.01, r.size * grow), r.size * (0.5 + 0.5 * grow));
      r.mote.visible = !r.searched && r.t > READY;
      r.mote.position.y = 0.55 + Math.sin(r.t * 2.4) * 0.07;
      r.mote.rotation.y = r.t * 2;
      r.spark += dt * 2.5;
      if (r.mote.visible && r.spark > 1 && dist2D(r.pos, this.game.player.pos) < 25) {
        r.spark = 0;
        this.game.fx.spawn(r.pos.clone().add(new THREE.Vector3(rand(-0.4, 0.4), 0.2, rand(-0.4, 0.4))), new THREE.Vector3(0, rand(0.4, 0.9), 0), 0xffa030, 1.6, 0.03, 0.9, 0);
      }
    }
  }

  /** Найближча необшукана купка як точка взаємодії. */
  nearest(p: THREE.Vector3): Interactable | null {
    let best: Remains | null = null, bd = Infinity;
    for (const r of this.remains) {
      const d = dist2D(r.pos, p), reach = 1.6 + r.size * 0.6; // від великого демона й купа більша
      if (!r.searched && r.t > READY && d < reach && d < bd && Math.abs(r.pos.y - p.y) < 1.6) { bd = d; best = r; }
    }
    if (!best) return null;
    const r = best;
    return { pos: r.pos, radius: 2.1, label: 'Обшукати попіл', act: () => this.search(r) };
  }

  private search(r: Remains) {
    if (r.loot.length) { this.game.openLoot(r); return; }
    this.finish(r);
    this.game.audio.play('step', 2);
    this.game.events.emit('toast', { text: 'У попелі нічого немає' });
  }
  private finish(r: Remains) { r.searched = true; r.t = 2; }

  /** Забрати один рядок здобичі; без index - усе. */
  take(r: Remains, index?: number) {
    const list = index === undefined ? [...r.loot] : [r.loot[index]].filter(Boolean);
    let full = false, got = false;
    for (const s of list) {
      const left = this.game.inventory.add(s.item, s.count);
      got ||= left < s.count;
      full ||= left > 0;
      s.count = left;
    }
    r.loot = r.loot.filter((s) => s.count > 0);
    if (got) this.game.audio.play('loot');
    if (full) { this.game.audio.play('noStamina'); this.game.events.emit('toast', { text: 'Сумка повна' }); }
    if (!r.loot.length) this.finish(r);
  }
}
