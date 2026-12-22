import * as THREE from 'three';
import type { Game } from '../core/Game';
import type { Npc } from '../entities/Npc';
import type { QuestState } from '../systems/QuestSystem';
import { GLYPH } from '../core/Input';

export interface Choice { label: string; act: () => void; /** Головна дія виділена кольором. */ main?: boolean }
export interface Sheet {
  title: string; text: string[]; choices: Choice[];
  /** Хто дає завдання. */ from?: string;
  /** Знак завдання; dim - ще не виконане. */ mark?: '!' | '?'; dim?: boolean;
  /** Показати мету й нагороду. */ quest?: QuestState;
}

/** Вікно розмови: увесь текст одразу, нижче мета, нагорода й кнопки. Остання кнопка - відмова або закриття. */
export class Dialog {
  private el = document.createElement('section');
  private npc: Npc | null = null;
  private choices: Choice[] = [];
  private sel = 0;
  private speech = 0;
  private hint = '';

  constructor(private game: Game, ui: HTMLElement) {
    this.el.className = 'win sheet';
    this.el.hidden = true;
    ui.append(this.el);
    this.el.addEventListener('mousedown', (e) => e.preventDefault());
    this.el.addEventListener('click', (e) => {
      const t = e.target as HTMLElement, b = t.closest<HTMLElement>('[data-i]');
      if (t.closest('.x')) this.choose(this.choices.length - 1);
      else if (b) this.choose(Number(b.dataset.i));
    });
  }

  open(npc: Npc, s: Sheet) {
    const g = this.game, q = s.quest;
    this.npc = npc;
    this.choices = s.choices;
    this.sel = 0;
    this.hint = '';
    this.speech = Math.min(9, s.text.join('').length / 22);
    let more = '';
    if (q) {
      const { goal, reward } = q.data, n = Math.min(q.progress, goal.count), ok = n >= goal.count;
      more = `<h3>Мета</h3><div class="aim ${ok ? 'ok' : ''}"><span>${goal.label}</span><span>${n} / ${goal.count}</span></div>
        <h3>Нагорода</h3><div class="prize"><span class="slot">${reward.icon}</span><span><b>${reward.name}</b>${reward.note}</span></div>`;
    }
    this.el.innerHTML = `<header>${s.mark ? `<span class="mark ${s.dim ? 'dim' : ''}">${s.mark}</span>` : ''}<div class="name"><b>${s.title}</b>${s.from ? `<span>${s.from}</span>` : ''}</div><button class="x" aria-label="Закрити">×</button></header>
      <div class="page">${s.text.map((t) => `<p>${t}</p>`).join('')}${more}</div>
      <footer>${s.choices.map((c, i) => `<button data-i="${i}" class="${c.main ? 'main' : ''}">${c.label}</button>`).join('')}</footer><small></small>`;
    this.el.hidden = false;
    g.mode = 'dialog';
    g.focus = null;
    npc.talking = true;
    g.input.release(); // курсор вільний для кнопок
    g.audio.play('ui');
  }
  private choose(i: number) {
    const g = this.game, c = this.choices[i];
    if (!this.npc) return;
    this.npc.talking = false;
    this.npc = null;
    this.el.hidden = true;
    g.mode = 'playing';
    g.input.consume();
    if (g.input.device === 'kbm') void g.input.capture();
    c.act();
  }

  update(dt: number) {
    if (!this.npc) return;
    const i = this.game.input, page = this.el.querySelector('.page')!, n = this.choices.length, pad = i.device === 'pad';
    if ((this.speech -= dt) <= 0) this.npc.talking = false;
    const step = (i.pressed('navR') ? 1 : 0) - (i.pressed('navL') ? 1 : 0);
    if (step && n > 1) { this.sel = (this.sel + step + n) % n; this.game.audio.play('ui'); }
    const scroll = (i.pressed('down') || i.pressed('navD') ? 1 : 0) - (i.pressed('up') || i.pressed('navU') ? 1 : 0);
    if (scroll) page.scrollBy({ top: scroll * 90, behavior: 'smooth' });
    this.el.querySelectorAll('footer button').forEach((b, k) => b.classList.toggle('on', pad && k === this.sel));
    const hint = pad ? `Хрестовина: вибір${page.scrollHeight > page.clientHeight + 2 ? ' і прокрутка' : ''} · A підтвердити · B закрити` : `${GLYPH.kbm.interact} ${this.choices[0].label.toLowerCase()} · Esc закрити`;
    if (hint !== this.hint) { this.hint = hint; this.el.querySelector('small')!.textContent = hint; }
    if (i.pressed('interact')) this.choose(pad ? this.sel : 0);
    else if (i.pressed('pause') || i.pressed('roll')) this.choose(n - 1);
  }

  /** Збоку від лінії розмови, щоб герой не затуляв співрозмовника. */
  cameraYaw(): number | undefined {
    if (!this.npc) return undefined;
    const a = this.npc.pos, p = this.game.player.pos;
    return Math.atan2(a.x - p.x, a.z - p.z) + 0.75;
  }
  /** Камера дивиться на обох; вікно ліворуч, тому вони трохи праворуч від середини. */
  cameraFocus(): THREE.Vector3 | undefined {
    const yaw = this.cameraYaw();
    if (!this.npc || yaw === undefined) return undefined;
    const aside = innerWidth > 900 ? 0.95 : 0;
    return this.npc.pos.clone().lerp(this.game.player.pos, 0.4).add(new THREE.Vector3(Math.cos(yaw) * aside, 1.1, -Math.sin(yaw) * aside));
  }
}
