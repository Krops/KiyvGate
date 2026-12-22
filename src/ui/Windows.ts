import type { Game } from '../core/Game';
import { GLYPH } from '../core/Input';
import { GEAR_SLOTS, type Slot } from '../data/equipment';
import { GOODS } from '../data/items';
import { BAG_SIZE } from '../systems/Inventory';
import type { Remains } from '../systems/LootSystem';

/** Не даємо кнопкам перехоплювати фокус: інакше Пробіл натискав би їх під час стрибка. */
const noFocus = (el: HTMLElement) => el.addEventListener('mousedown', (e) => e.preventDefault());

/** Сумка у правому нижньому куті. */
export class BagWindow {
  open = false;
  private el = document.createElement('section');
  private cells: HTMLElement[];
  private peek = 0;
  private hint = '';

  constructor(private game: Game, ui: HTMLElement) {
    this.el.className = 'win bag';
    this.el.hidden = true;
    this.el.innerHTML = `<header><b>Сумка</b><span class="used"></span><button class="x" aria-label="Закрити">×</button></header>
      <div class="grid">${Array.from({ length: BAG_SIZE }, (_, i) => `<div class="slot" data-ref="bag:${i}"></div>`).join('')}</div><p class="info"></p>`;
    ui.append(this.el);
    noFocus(this.el);
    this.cells = [...this.el.querySelectorAll<HTMLElement>('.slot')];
    (this.el.querySelector('.x') as HTMLElement).onclick = () => game.closeWindows();
    game.events.on('inventory:changed', () => this.render());
    this.render();
  }
  get visible() { return !this.el.hidden; }

  private render() {
    const inv = this.game.inventory;
    this.el.querySelector('.used')!.textContent = `${inv.used} / ${BAG_SIZE}`;
    inv.slots.forEach((s, i) => {
      const c = this.cells[i], key = s ? `${s.item}:${s.count}` : '';
      if ((c.dataset.k ?? '') === key) return;
      c.dataset.k = key;
      c.classList.toggle('has', !!s);
      c.innerHTML = s ? `${GOODS[s.item].icon}${s.count > 1 ? `<i>${s.count}</i>` : ''}` : '';
      if (s && this.visible) c.animate([{ transform: 'scale(1.25)' }, { transform: 'scale(1)' }], 260);
    });
  }
  show() { this.open = true; this.peek = 0; this.el.hidden = false; }
  /** linger: ще трохи показати, куди лягла здобич. */
  hide(linger = 0) { this.open = false; this.peek = linger; this.el.hidden = linger <= 0; }
  update(dt: number) {
    if (this.peek > 0 && (this.peek -= dt) <= 0 && !this.open) this.el.hidden = true;
    const t = this.game.input.device === 'pad'
      ? 'Хрестовина: вибір · A взяти / покласти · X одягнути / зняти · Y знищити · B закрити'
      : 'Тягни предмети мишкою. Права кнопка одягає або знімає. Щоб знищити, витягни предмет за межі вікон.';
    if (t !== this.hint) { this.hint = t; this.el.querySelector('.info')!.textContent = t; }
  }
}

/** Що намалювати тінню в порожньому слоті. */
const SHAPE: Record<Slot, string> = { head: 'metroHelm', chest: 'metroPlate', hands: 'metroGloves', legs: 'metroLegs', feet: 'metroBoots', main: 'metroSword', off: 'metroShield' };

/** Вікно персонажа: одяг навколо живої фігури героя. */
export class CharWindow {
  open = false;
  readonly view: HTMLCanvasElement;
  private el = document.createElement('section');

  constructor(private game: Game, ui: HTMLElement) {
    const cell = (s: Slot) => `<div class="slot" data-ref="slot:${s}"></div>`;
    this.el.className = 'win char';
    this.el.hidden = true;
    this.el.innerHTML = `<header><b>${game.player.cls.name}</b><button class="x" aria-label="Закрити">×</button></header>
      <div class="doll"><div class="col">${(['head', 'chest', 'hands'] as const).map(cell).join('')}</div><canvas></canvas><div class="col">${(['legs', 'feet'] as const).map(cell).join('')}</div>
      <div class="arms">${(['main', 'off'] as const).map(cell).join('')}</div></div><dl></dl>`;
    ui.append(this.el);
    noFocus(this.el);
    this.view = this.el.querySelector('canvas')!;
    (this.el.querySelector('.x') as HTMLElement).onclick = () => game.closeWindows();
    // Фігуру можна крутити мишкою
    let turning = false;
    this.view.addEventListener('pointerdown', (e) => { turning = e.button === 0; });
    addEventListener('pointerup', () => { turning = false; });
    addEventListener('pointermove', (e) => { if (turning) game.portrait.angle -= e.movementX * 0.012; });
    game.events.on('gear:changed', () => this.render());
    this.render();
  }
  show() { this.open = true; this.el.hidden = false; this.render(); }
  hide() { this.open = false; this.el.hidden = true; }

  private render() {
    const p = this.game.player, locked = this.game.gear.offLocked;
    for (const s of GEAR_SLOTS) {
      const c = this.el.querySelector<HTMLElement>(`[data-ref="slot:${s}"]`)!, id = p.equipment[s], block = s === 'off' && locked;
      const key = `${id}:${block}`;
      if (c.dataset.k === key) continue;
      c.dataset.k = key;
      c.classList.toggle('has', !!id);
      c.classList.toggle('locked', block);
      c.innerHTML = GOODS[id ?? (block ? p.equipment.main! : SHAPE[s])].icon;
    }
    const st = p.stats, row = (k: string, v: string | number) => `<div><dt>${k}</dt><dd>${v}</dd></div>`;
    this.el.querySelector('dl')!.innerHTML = row("Здоров'я", Math.round(st.hp)) + row('Захист', `${Math.round(st.defense * 100)}%`)
      + row('Витривалість', Math.round(st.stamina)) + row('Блок', `${Math.round(p.block.absorb * 100)}%`)
      + row('Відновлення', `${Math.round(st.staminaRegen)}/с`) + row('Удар', p.weapon.light[0].damage);
  }
}

/** Мале вікно зі списком здобичі. */
export class LootWindow {
  target: Remains | null = null;
  private el = document.createElement('section');
  private glyph = '';

  constructor(private game: Game, ui: HTMLElement) {
    this.el.className = 'win loot';
    this.el.hidden = true;
    this.el.innerHTML = `<header><b>Рештки</b><button class="x" aria-label="Закрити">×</button></header><div class="rows"></div><button class="all"></button>`;
    ui.append(this.el);
    noFocus(this.el);
    (this.el.querySelector('.x') as HTMLElement).onclick = () => game.closeWindows();
    (this.el.querySelector('.all') as HTMLElement).onclick = () => game.takeLoot();
    (this.el.querySelector('.rows') as HTMLElement).onclick = (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-i]');
      if (b) game.takeLoot(Number(b.dataset.i));
    };
  }
  get open() { return !!this.target; }
  show(r: Remains) { this.target = r; this.el.hidden = false; this.glyph = ''; this.render(); }
  hide() { this.target = null; this.el.hidden = true; }
  render() {
    if (!this.target) return;
    this.el.querySelector('.rows')!.innerHTML = this.target.loot.map((s, i) =>
      `<button data-i="${i}"><span class="slot has">${GOODS[s.item].icon}</span>${GOODS[s.item].name}${s.count > 1 ? ` ×${s.count}` : ''}</button>`).join('');
  }
  update() {
    const g = GLYPH[this.game.input.device].interact!;
    if (!this.target || g === this.glyph) return;
    this.glyph = g;
    this.el.querySelector('.all')!.textContent = `${g}  Забрати все`;
  }
}
