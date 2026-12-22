import type { EventBus } from '../core/EventBus';
import { GOODS } from '../data/items';

export interface Stack { item: string; count: number }
export const BAG_SIZE = 50;

/** Сумка героя: 50 слотів, у кожному один предмет або стос однакових. */
export class Inventory {
  readonly slots: (Stack | null)[] = Array.from({ length: BAG_SIZE }, () => null);
  constructor(private events: EventBus) {}

  get used() { return this.slots.filter(Boolean).length; }
  count(item: string) { return this.slots.reduce((n, s) => n + (s?.item === item ? s.count : 0), 0); }

  /** Кладе предмети: спершу в неповні стоси, далі у вільні слоти. Повертає, скільки не вмістилось. */
  add(item: string, count: number): number {
    const max = GOODS[item].stack ?? 1;
    let left = count;
    for (const s of this.slots) {
      if (!left) break;
      if (s?.item !== item || s.count >= max) continue;
      const n = Math.min(left, max - s.count);
      s.count += n;
      left -= n;
    }
    for (let i = 0; i < this.slots.length && left; i++) {
      if (this.slots[i]) continue;
      const n = Math.min(left, max);
      this.slots[i] = { item, count: n };
      left -= n;
    }
    if (left !== count) this.changed();
    return left;
  }
  changed() { this.events.emit('inventory:changed', {}); }
  /** Перекласти: однакові предмети зливаються у стос, інакше слоти міняються місцями. */
  move(from: number, to: number) {
    const a = this.slots[from], b = this.slots[to];
    if (!a || from === to) return;
    const max = GOODS[a.item].stack ?? 1;
    if (b?.item === a.item && b.count < max) {
      const n = Math.min(a.count, max - b.count);
      b.count += n;
      a.count -= n;
      if (!a.count) this.slots[from] = null;
    } else { this.slots[to] = a; this.slots[from] = b; }
    this.changed();
  }
}
