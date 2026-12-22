import type { Game } from '../core/Game';
import { SLOT_NAMES, type Stats } from '../data/equipment';
import { GOODS, type ItemData } from '../data/items';
import { WEAPONS } from '../data/weapons';
import { parseRef, type Ref } from '../systems/Gear';

const DRAG_FROM = 5; // пікселів руху, після яких клік стає перетягуванням
const num = (v: number, unit = '') => `${v > 0 ? '+' : '−'}${Math.abs(Math.round(v * 10) / 10).toLocaleString('uk')}${unit}`;
const MODS: Record<keyof Stats, (v: number) => string> = {
  hp: (v) => `${num(v)} здоров'я`, defense: (v) => `${num(v * 100, '%')} захисту`, stamina: (v) => `${num(v)} витривалості`,
  staminaRegen: (v) => `${num(v)} відновлення за секунду`, mobilityCost: (v) => `${num(v * 100, '%')} до ціни перекату`, moveSpeed: (v) => `${num(v)} швидкості`,
};
/** Рядки властивостей предмета: [текст, чи це перевага]. */
function traits(d: ItemData): [string, boolean][] {
  const out: [string, boolean][] = [];
  if (d.weapon) {
    const w = WEAPONS[d.weapon];
    out.push([w.hands === 2 ? 'Дворучна зброя' : 'Одноручна зброя', true], [`Удар ${w.light[0].damage}, сильний ${w.heavy.damage}`, true]);
  }
  const b = d.block ?? (d.weapon ? WEAPONS[d.weapon].block : null);
  if (b) out.push([`Блокує ${Math.round(b.absorb * 100)}% шкоди`, true]);
  for (const k in d.mods) { const v = d.mods[k as keyof Stats]!; out.push([MODS[k as keyof Stats](v), k === 'mobilityCost' ? v < 0 : v > 0]); }
  return out;
}

/** Спільна поведінка комірок сумки й вікна персонажа: перетягування, вибір геймпадом, підказка, знищення. */
export class GearUi {
  /** Комірка під курсором геймпада. */
  private focus: Ref = 'bag:0';
  private hover: Ref | null = null;
  private press: { ref: Ref; x: number; y: number } | null = null;
  /** Предмет «у руці»: тягнеться мишкою або вибраний кнопкою A. */
  private carry: { ref: Ref; pad: boolean } | null = null;
  private asking: Ref | null = null;
  private yes = false;
  private shown = '';
  private ghost = document.createElement('div');
  private tip = document.createElement('div');
  private ask = document.createElement('div');

  constructor(private game: Game, private ui: HTMLElement) {
    this.ghost.className = 'slot has ghost';
    this.tip.className = 'tip';
    this.ask.className = 'ask';
    this.ask.innerHTML = `<div class="win" role="alertdialog" aria-label="Знищити предмет"><b></b><p>Предмет зникне назавжди.</p><div><button class="yes">Так</button><button class="no">Ні</button></div></div>`;
    this.ghost.hidden = this.tip.hidden = this.ask.hidden = true;
    ui.append(this.tip, this.ghost, this.ask);
    this.ask.addEventListener('mousedown', (e) => e.preventDefault());
    this.btn('.yes').onclick = () => this.answer(true);
    this.btn('.no').onclick = () => this.answer(false);

    const refOf = (t: EventTarget | null) => ((t as HTMLElement | null)?.closest?.<HTMLElement>('[data-ref]')?.dataset.ref ?? null) as Ref | null;
    ui.addEventListener('pointerdown', (e) => {
      const ref = refOf(e.target);
      if (!ref || this.asking) return;
      this.mouse();
      if (e.button === 2) { this.drop(); game.gear.use(ref); }
      else if (e.button === 0 && game.gear.at(ref)) this.press = { ref, x: e.clientX, y: e.clientY };
    });
    addEventListener('pointermove', (e) => {
      if (!game.windowOpen) return;
      this.hover = refOf(e.target);
      if (e.movementX || e.movementY) this.mouse();
      const p = this.press;
      if (p && !this.carry && Math.hypot(e.clientX - p.x, e.clientY - p.y) > DRAG_FROM) this.lift(p.ref, false);
      if (this.carry && !this.carry.pad) this.ghost.style.transform = `translate(${e.clientX}px,${e.clientY}px) translate(-50%,-50%)`;
    });
    addEventListener('pointerup', (e) => {
      this.press = null;
      const c = this.carry;
      if (!c || c.pad || e.button !== 0) return;
      this.drop();
      const el = document.elementFromPoint(e.clientX, e.clientY), to = refOf(el);
      if (to) game.gear.move(c.ref, to);
      else if (!el?.closest('.win')) this.askDestroy(c.ref); // повз інтерфейс
    });
    addEventListener('pointercancel', () => this.reset());
  }
  private btn(s: string) { return this.ask.querySelector(s) as HTMLButtonElement; }
  private cell(ref: Ref) { return this.ui.querySelector<HTMLElement>(`[data-ref="${ref}"]`); }
  private mouse() {
    this.game.input.device = 'kbm';
    if (this.carry?.pad) this.drop();
  }

  private lift(ref: Ref, pad: boolean) {
    this.carry = { ref, pad };
    const s = this.game.gear.at(ref)!;
    this.ghost.innerHTML = `${GOODS[s.item].icon}${s.count > 1 ? `<i>${s.count}</i>` : ''}`;
    this.ghost.hidden = false;
    this.cell(ref)?.classList.add('lifted');
    const slot = GOODS[s.item].slot;
    if (slot && !(slot === 'off' && this.game.gear.offLocked)) this.cell(`slot:${slot}`)?.classList.add('fits');
    this.game.audio.play('ui');
  }
  private drop() {
    this.carry = null;
    this.ghost.hidden = true;
    this.ui.querySelectorAll('.lifted, .fits').forEach((c) => c.classList.remove('lifted', 'fits'));
  }

  private askDestroy(ref: Ref) {
    const s = this.game.gear.at(ref);
    if (!s) return;
    this.drop();
    this.asking = ref;
    this.yes = false;
    this.ask.querySelector('b')!.textContent = `Знищити «${GOODS[s.item].name}»${s.count > 1 ? ` ×${s.count}` : ''}?`;
    this.ask.hidden = false;
    this.mark();
  }
  private mark() { this.btn('.yes').classList.toggle('on', this.yes); this.btn('.no').classList.toggle('on', !this.yes); }
  private answer(ok: boolean) {
    const ref = this.asking;
    this.asking = null;
    this.ask.hidden = true;
    if (ok && ref) this.game.gear.destroy(ref);
  }

  /** Крок назад (Esc, B): закрити запитання або відпустити предмет. false - нічого скасовувати. */
  back() {
    if (this.asking) { this.answer(false); return true; }
    if (this.carry) { this.drop(); return true; }
    return false;
  }
  reset() { this.press = null; this.hover = null; this.drop(); this.asking = null; this.ask.hidden = true; }

  /** true - натискання вже використано вікнами. */
  update(padNav: boolean): boolean {
    const i = this.game.input, pad = i.device === 'pad';
    let used = false;
    if (this.asking) {
      if (i.pressed('navL') || i.pressed('navR')) { this.yes = !this.yes; this.mark(); }
      if (i.pressed('interact')) this.answer(this.yes);
      else if (i.pressed('roll') || i.pressed('bag')) this.answer(false);
      i.consume('interact', 'jump', 'roll', 'heal', 'swap', 'bag');
      used = true;
    } else if (pad && padNav) used = this.padInput();
    this.paint(pad && padNav);
    return used;
  }

  private padInput(): boolean {
    const i = this.game.input, g = this.game.gear;
    if (i.pressed('navU')) this.step(0, -1);
    if (i.pressed('navD')) this.step(0, 1);
    if (i.pressed('navL')) this.step(-1, 0);
    if (i.pressed('navR')) this.step(1, 0);
    if (i.pressed('interact')) {
      if (this.carry) { if (g.move(this.carry.ref, this.focus)) this.drop(); }
      else if (g.at(this.focus)) this.lift(this.focus, true);
    } else if (i.pressed('heal')) {
      const ref = this.carry?.ref ?? this.focus;
      this.drop();
      g.use(ref);
    } else if (i.pressed('swap')) this.askDestroy(this.carry?.ref ?? this.focus);
    else if (i.pressed('roll')) { i.consume('roll'); if (!this.back()) { this.game.closeWindows(); return true; } }
    i.consume('interact', 'jump', 'heal', 'swap', 'roll');
    return false;
  }
  /** Сусідня комірка в напрямку хрестовини, зокрема в іншому вікні. */
  private step(dx: number, dy: number) {
    const from = this.cell(this.focus)?.getBoundingClientRect();
    if (!from) return;
    const mid = (r: DOMRect) => [r.left + r.width / 2, r.top + r.height / 2];
    const [x, y] = mid(from);
    let best: Ref | null = null, score = Infinity;
    this.ui.querySelectorAll<HTMLElement>('.win:not([hidden]) [data-ref]').forEach((c) => {
      const [cx, cy] = mid(c.getBoundingClientRect());
      const along = (cx - x) * dx + (cy - y) * dy, side = Math.abs((cx - x) * dy) + Math.abs((cy - y) * dx);
      if (along < 8) return;
      const s = along + side * 2.5;
      if (s < score) { score = s; best = c.dataset.ref as Ref; }
    });
    if (best) { this.focus = best; this.game.audio.play('ui', 0.4); }
  }

  /** Рамка вибору, предмет у руці й підказка. */
  private paint(pad: boolean) {
    const at = pad ? this.focus : this.hover, open = this.game.windowOpen;
    this.ui.querySelectorAll('.slot.focus').forEach((c) => { if ((c as HTMLElement).dataset.ref !== at || !open) c.classList.remove('focus'); });
    const cell = open && at ? this.cell(at) : null;
    cell?.classList.add('focus');
    if (cell && this.carry?.pad) {
      const r = cell.getBoundingClientRect();
      this.ghost.style.transform = `translate(${r.left + r.width * 0.75}px,${r.top + r.height * 0.2}px) translate(-50%,-50%)`;
    }
    const tip = cell && !this.carry && !this.asking ? this.describe(at!, pad) : '';
    if (tip !== this.shown) { this.shown = tip; this.tip.innerHTML = tip; this.tip.hidden = !tip; }
    if (!tip) return;
    const r = cell!.getBoundingClientRect(), w = this.tip.offsetWidth, h = this.tip.offsetHeight;
    // Підказка одягу стає збоку від вікна, щоб не затуляти фігуру
    const edge = parseRef(at!).slot ? cell!.closest('.win')!.getBoundingClientRect().right : r.right;
    const x = edge + 10 + w < innerWidth ? edge + 10 : r.left - 10 - w;
    this.tip.style.transform = `translate(${Math.max(6, x)}px,${Math.max(6, Math.min(r.top - 6, innerHeight - h - 6))}px)`;
  }
  private describe(ref: Ref, pad: boolean): string {
    const g = this.game.gear, s = g.at(ref), slot = parseRef(ref).slot;
    if (!s) {
      if (!slot) return '';
      return `<b>${SLOT_NAMES[slot]}</b><p>${slot === 'off' && g.offLocked ? 'Заблоковано: дворучна зброя займає обидві руки' : slot === 'main' ? "Порожньо: б'єш кулаками" : 'Порожньо'}</p>`;
    }
    const d = GOODS[s.item];
    const act = d.slot ? `${pad ? 'X' : 'Права кнопка'}: ${slot ? 'зняти' : 'одягнути'}` : '';
    return `<b>${d.name}</b>${d.slot ? `<em>${SLOT_NAMES[d.slot]}</em>` : ''}<ul>${traits(d).map(([t, good]) => `<li class="${good ? 'up' : 'dn'}">${t}</li>`).join('')}</ul><p>${d.desc}</p>${act ? `<small>${act}</small>` : ''}`;
  }
}
