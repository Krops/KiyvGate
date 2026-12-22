import type { Game } from '../core/Game';
import type { Quality } from '../render/Pipeline';

interface Settings { sensitivity: number; volume: number; invertY: boolean; quality: Quality; manual: boolean }
const KEY = 'kyiv-hellgate.settings';
const QUALITY: Record<Quality, string> = { low: 'Низька', medium: 'Середня', high: 'Висока' };

const CONTROLS: [string, string, string][] = [
  ['Рух', 'W A S D', 'Лівий стік'], ['Камера', 'Мишка або стрілки', 'Правий стік'],
  ['Швидкий удар', 'Ліва кнопка миші', 'RB'], ['Сильний удар', 'Права кнопка миші', 'RT'],
  ['Блок', 'Q (утримувати)', 'LB'], ['Стрибок', 'Пробіл', 'A'], ['Перекат', 'C', 'B'], ['Ривок', 'F', 'LT'],
  ['Біг', 'Shift (утримувати)', 'B (утримувати)'], ['Захопити ціль', 'Tab або коліщатко', 'R3'],
  ['Змінити зброю', 'X', 'Y'], ['Фляга узвару', 'R', 'X'], ['Сумка й одяг', 'B або I', 'Back'],
  ['У сумці: вибір', 'Мишка', 'Хрестовина'], ['Перекласти предмет', 'Тягнути мишкою', 'A взяти, A покласти'], ['Одягнути або зняти', 'Права кнопка миші', 'X'], ['Знищити предмет', 'Витягти за межі вікон', 'Y'], ['Взаємодія', 'E', 'A (біля цілі)'], ['Пауза', 'Esc або P', 'Start'],
];

export class Menu {
  settings: Settings = { sensitivity: 1, volume: 0.7, invertY: false, quality: 'high', manual: false };
  private el = document.createElement('div');
  private sel = 0;

  constructor(private game: Game, ui: HTMLElement) {
    try { Object.assign(this.settings, JSON.parse(localStorage.getItem(KEY) ?? '{}')); } catch { /* сховище недоступне */ }
    this.el.className = 'menu';
    ui.append(this.el);
    this.apply();
  }

  private apply() {
    const s = this.settings, g = this.game;
    g.input.sensitivity = s.sensitivity;
    g.input.invertY = s.invertY;
    g.audio.setVolume(s.volume);
    g.pipeline.setQuality(s.quality);
    g.autoQuality = !s.manual;
  }
  private save() { try { localStorage.setItem(KEY, JSON.stringify(this.settings)); } catch { /* не критично */ } }
  setQuality(q: Quality, manual: boolean) {
    this.settings.quality = q;
    this.settings.manual = manual;
    this.game.autoQuality = !manual;
    this.game.pipeline.setQuality(q);
    if (manual) this.save();
  }

  showTitle() {
    this.render('title', `<h1>Київ:<br>Брама Пекла</h1>
      <p class="lead">Після ядерного вибуху місто належить демонам. Люди тримаються у метро.</p>`, 'Почати гру');
  }
  showPause() { this.render('pause', '<h2>Пауза</h2>', 'Продовжити'); }
  hide() { this.el.hidden = true; }

  private render(kind: string, head: string, go: string) {
    const s = this.settings;
    this.el.hidden = false;
    this.el.className = `menu ${kind}`;
    this.sel = 0;
    this.el.innerHTML = `<div class="panel">${head}
      <button class="go">${go}</button>
      ${kind === 'pause' ? '<button class="home">Повернутись на станцію</button>' : ''}
      <details ${kind === 'pause' ? 'open' : ''}><summary>Керування</summary>
        <table><thead><tr><th>Дія</th><th>Клавіатура</th><th>Геймпад</th></tr></thead><tbody>
        ${CONTROLS.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></details>
      <details><summary>Налаштування</summary><div class="set">
        <label>Чутливість камери <input type="range" id="sens" min="0.3" max="2.5" step="0.05" value="${s.sensitivity}"></label>
        <label>Гучність <input type="range" id="vol" min="0" max="1" step="0.05" value="${s.volume}"></label>
        <label>Якість графіки <select id="qual">${(Object.keys(QUALITY) as Quality[]).map((q) => `<option value="${q}" ${q === s.quality ? 'selected' : ''}>${QUALITY[q]}</option>`).join('')}</select></label>
        <label>Інвертувати вертикаль <input type="checkbox" id="inv" ${s.invertY ? 'checked' : ''}></label></div></details>
    </div>`;
    const q = <T extends HTMLElement>(x: string) => this.el.querySelector<T>(x)!;
    q('.go').onclick = () => this.game.play();
    const home = this.el.querySelector<HTMLElement>('.home');
    if (home) home.onclick = () => { this.game.respawn(); this.game.play(); };
    q<HTMLInputElement>('#sens').oninput = (e) => { s.sensitivity = +(e.target as HTMLInputElement).value; this.apply(); this.save(); };
    q<HTMLInputElement>('#vol').oninput = (e) => { s.volume = +(e.target as HTMLInputElement).value; this.apply(); this.save(); };
    q<HTMLInputElement>('#inv').onchange = (e) => { s.invertY = (e.target as HTMLInputElement).checked; this.apply(); this.save(); };
    q<HTMLSelectElement>('#qual').onchange = (e) => this.setQuality((e.target as HTMLSelectElement).value as Quality, true);
  }

  /** Навігація геймпадом. Клавіатура і мишка працюють через звичайні кнопки. */
  update() {
    const i = this.game.input;
    if (i.pressed('pause') && this.game.mode === 'paused') { this.game.play(); return; }
    if (i.device !== 'pad') return;
    const b = [...this.el.querySelectorAll<HTMLButtonElement>('button')];
    const step = (i.pressed('down') ? 1 : 0) - (i.pressed('up') ? 1 : 0);
    this.sel = (this.sel + step + b.length) % b.length;
    b.forEach((x, n) => x.classList.toggle('on', n === this.sel));
    if (i.pressed('interact')) { i.consume(); b[this.sel].click(); }
    else if (i.pressed('pause')) this.game.play();
  }
}
