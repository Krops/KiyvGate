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
const twoHanded = (id?: string) => !!id && WEAPONS[GOODS[id].weapon ?? '']?.hands === 2;

/** Перекладає предмети між тілом і сумкою. Усі правила одягання живуть тут. */
export class Gear {
  constructor(private game: Game) {}
  private get worn() { return this.game.player.equipment; }
  private get bag() { return this.game.inventory.slots; }
  /** Дворучна зброя займає й ліву руку. */
  get offLocked() { return twoHanded(this.worn.main); }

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
  wear(i: number, sound = true): boolean {
    const id = this.bag[i]?.item;
    if (!id) return false;
    const slot = GOODS[id].slot;
    if (!slot) return this.fail('Це не можна одягнути');
    if (slot === 'off' && this.offLocked) return this.fail('Дворучна зброя займає обидві руки');
    const prev = this.worn[slot], off = twoHanded(id) ? this.worn.off : undefined;
    const free = this.bag.indexOf(null);
    if (prev && off && free < 0) return this.fail('У сумці немає місця для щита');
    const one = (item?: string) => (item ? { item, count: 1 } : null);
    this.bag[i] = one(prev ?? off);
    if (prev && off) this.bag[free] = one(off);
    if (off) delete this.worn.off;
    this.worn[slot] = id;
    return this.done(sound);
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

  /** Швидка зміна зброї: одноручна зі щитом <-> дворучна з сумки. */
  swapWeapon() {
    const now = WEAPONS[GOODS[this.worn.main ?? '']?.weapon ?? 'fists'];
    const list = this.bag.flatMap((s, i) => (s && GOODS[s.item].slot === 'main' ? [i] : []));
    const other = list.find((i) => twoHanded(this.bag[i]!.item) !== (now.hands === 2)) ?? list[0];
    if (other === undefined) { this.fail('У сумці немає іншої зброї'); return; }
    if (!this.wear(other) || this.offLocked || this.worn.off) return;
    const shield = this.bag.findIndex((s) => s && GOODS[s.item].slot === 'off');
    if (shield >= 0) this.wear(shield, false);
  }
}
