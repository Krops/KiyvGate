import type { Game } from '../core/Game';
import type { Slot } from '../data/equipment';
import { GOODS } from '../data/items';
import { WEAPONS } from '../data/weapons';
import type { Stack } from './Inventory';

/** Адреса комірки: слот сумки або слот на тілі. */
export type Ref = `bag:${number}` | `slot:${Slot}`;
export const parseRef = (r: Ref) => {
  const [kind, id] = r.split(':');
  return kind === 'bag' ? { bag: Number(id) } : { slot: id as Slot };
};

/** Перекладає предмети між тілом і сумкою. Усі правила одягання живуть тут. */
export class Gear {
  constructor(private game: Game) {}
  private get worn() { return this.game.player.equipment; }
  private get bag() { return this.game.inventory.slots; }

  at(ref: Ref): Stack | null {
    const r = parseRef(ref);
    if (r.slot === undefined) return this.bag[r.bag!];
    const id = this.worn[r.slot];
    return id ? { item: id, count: 1 } : null;
  }
  private fail(text: string) {
    this.game.audio.play('noStamina');
    this.game.events.emit('toast', { text });
    return false;
  }
  private done(sound = true) {
    this.game.player.refreshGear();
    this.game.inventory.changed();
    this.game.events.emit('gear:changed', {});
    if (sound) this.game.audio.play('equip');
    return true;
  }

  /** Одягнути предмет зі слота сумки; знята річ лягає на його місце. */
  wear(i: number): boolean {
    const id = this.bag[i]?.item;
    if (!id) return false;
    const slot = GOODS[id].slot;
    if (!slot) return this.fail('Це не можна одягнути');
    const prev = this.worn[slot];
    this.bag[i] = prev ? { item: prev, count: 1 } : null;
    this.worn[slot] = id;
    return this.done();
  }
  /** Зняти річ у вказаний слот сумки або в перший вільний. */
  takeOff(slot: Slot, to?: number): boolean {
    const id = this.worn[slot];
    if (!id) return false;
    if (to !== undefined && this.bag[to]) {
      if (GOODS[this.bag[to]!.item].slot === slot) return this.wear(to);
      to = undefined;
    }
    const i = to ?? this.bag.indexOf(null);
    if (i < 0) return this.fail('Сумка повна');
    this.bag[i] = { item: id, count: 1 };
    delete this.worn[slot];
    return this.done();
  }
  /** Права кнопка миші або X: одягнути чи зняти. */
  use(ref: Ref) {
    const r = parseRef(ref);
    return r.slot === undefined ? this.wear(r.bag!) : this.takeOff(r.slot);
  }
  /** Перетягування з комірки в комірку. */
  move(from: Ref, to: Ref): boolean {
    const a = parseRef(from), b = parseRef(to), s = this.at(from);
    if (!s || from === to) return true;
    if (a.slot !== undefined) return b.slot === undefined ? this.takeOff(a.slot, b.bag) : this.fail('Ця річ сюди не підходить');
    if (b.slot === undefined) { this.game.inventory.move(a.bag!, b.bag!); this.game.audio.play('ui'); return true; }
    if (GOODS[s.item].slot !== b.slot) return this.fail(GOODS[s.item].slot ? 'Ця річ сюди не підходить' : 'Це не можна одягнути');
    return this.wear(a.bag!);
  }
  destroy(ref: Ref) {
    const r = parseRef(ref);
    if (r.slot === undefined) this.bag[r.bag!] = null; else delete this.worn[r.slot];
    this.done(false);
    this.game.audio.play('hit', 0.5);
  }

  /** Швидка зміна зброї: швидка <-> повільна з сумки. Щит лишається в руці. */
  swapWeapon() {
    const pace = (id?: string) => WEAPONS[(id && GOODS[id].weapon) || 'fists'].pace;
    const list = this.bag.flatMap((s, i) => (s && GOODS[s.item].slot === 'main' ? [i] : []));
    const other = list.find((i) => pace(this.bag[i]!.item) !== pace(this.worn.main)) ?? list[0];
    if (other === undefined) this.fail('У сумці немає іншої зброї'); else this.wear(other);
  }
}
