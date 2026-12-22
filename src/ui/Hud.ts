import * as THREE from 'three';
import type { Game } from '../core/Game';
import type { Enemy } from '../entities/Enemy';
import { GLYPH } from '../core/Input';
import { BAG_SIZE } from '../systems/Inventory';
import { damp, dist2D } from '../core/math';

const v = new THREE.Vector3();
const BARS = 8;

/** Екранний інтерфейс. Лише читає стан гри, нічого в ній не змінює. */
export class Hud {
  private el = document.createElement('div');
  private hpTrail = 1;
  private bars: HTMLElement[] = [];
  private bannerT = 0;
  private toastT = 0;
  private hintT = 75;
  private lastRegion = '';
  private cache = new Map<string, string>();

  constructor(private game: Game, ui: HTMLElement) {
    this.el.className = 'hud';
    this.el.innerHTML = `
      <div class="vitals">
        <div class="bar hp"><i class="trail"></i><i class="fill"></i></div>
        <div class="bar st"><i class="fill"></i></div>
        <div class="gear"><span class="flask"></span><span class="weapon"></span><span class="sack"></span></div>
      </div>
      <div class="quest" hidden><b></b><span class="goal"></span><span class="hint"></span></div>
      <div class="banner"></div>
      <div class="toast"></div>
      <div class="prompt" hidden></div>
      <div class="keys"></div>
      <div class="lock" hidden></div>
      <div class="foes">${'<div class="foe" hidden><span></span><div><i class="trail"></i><i class="fill"></i></div></div>'.repeat(BARS)}</div>
      <div class="death"><span>Ти загинув</span></div>`;
    ui.append(this.el);
    this.bars = [...this.el.querySelectorAll<HTMLElement>('.foe')];
    game.events.on('region:entered', ({ name }) => this.banner(name));
    game.events.on('toast', ({ text }) => this.toast(text));
    game.events.on('quest:changed', () => this.quest());
  }
  private q(s: string) { return this.el.querySelector(s) as HTMLElement; }
  /** Не чіпаємо DOM, якщо текст не змінився. */
  private text(sel: string, t: string) {
    if (this.cache.get(sel) === t) return;
    this.cache.set(sel, t);
    this.q(sel).textContent = t;
  }

  banner(name: string) {
    if (name === this.lastRegion) return;
    this.lastRegion = name;
    this.text('.banner', name);
    this.bannerT = 3.2;
  }
  toast(t: string) { this.text('.toast', t); this.toastT = 4.5; }
  onKill(e: Enemy) { if (!this.game.quests.tracked) this.toast(`Знищено: ${e.data.name}`); }

  private quest() {
    const t = this.game.quests.tracked;
    this.q('.quest').hidden = !t;
    if (!t) return;
    const g = t.data.goal, ready = t.status === 'ready';
    this.text('.quest b', t.data.title);
    this.text('.quest .goal', ready ? 'Виконано' : `${g.label}: ${Math.min(t.progress, g.count)} / ${g.count}`);
    this.text('.quest .hint', ready ? t.data.hint.ready : t.data.hint.active);
    this.q('.quest').classList.toggle('ready', ready);
    this.q('.quest').animate([{ transform: 'scale(1.08)' }, { transform: 'scale(1)' }], 260);
  }

  /** Світова точка → пікселі екрана; null, якщо позаду камери. */
  private project(p: THREE.Vector3) {
    v.copy(p).project(this.game.camera.camera);
    if (v.z > 1 || Math.abs(v.x) > 1.15 || Math.abs(v.y) > 1.15) return null;
    return { x: ((v.x + 1) / 2) * innerWidth, y: ((1 - v.y) / 2) * innerHeight };
  }

  update(dt: number) {
    const g = this.game, p = g.player, dev = GLYPH[g.input.device];
    this.el.classList.toggle('off', g.mode === 'menu');
    this.el.classList.toggle('talk', g.mode === 'dialog');
    const hp = Math.max(0, p.hp / p.maxHp);
    this.hpTrail = hp > this.hpTrail ? hp : damp(this.hpTrail, hp, 3, dt);
    this.q('.hp').style.width = `${p.maxHp * 2.1}px`;
    this.q('.st').style.width = `${p.staminaMax * 2.1}px`;
    this.q('.hp .fill').style.transform = `scaleX(${hp})`;
    this.q('.hp .trail').style.transform = `scaleX(${this.hpTrail})`;
    this.q('.st .fill').style.transform = `scaleX(${Math.max(0, p.stamina / p.staminaMax)})`;
    this.q('.st').classList.toggle('fail', performance.now() - p.staminaFail < 350);
    this.text('.flask', `Узвар ${p.flasks} / ${p.maxFlasks} [${dev.heal}]`);
    this.text('.sack', `Сумка й одяг ${g.inventory.used} / ${BAG_SIZE} [${dev.bag}]`);
    this.el.classList.toggle('bagged', g.bag.visible);
    this.text('.weapon', `${p.armsLabel} [${dev.swap}]`);

    this.bannerT -= dt; this.toastT -= dt;
    this.q('.banner').classList.toggle('on', this.bannerT > 0);
    this.q('.toast').classList.toggle('on', this.toastT > 0);
    // З геймпада кнопка A у сумці бере предмет, а не говорить
    const f = g.mode === 'playing' && !(g.windowOpen && g.input.device === 'pad') ? g.focus : null;
    this.q('.prompt').hidden = !f && !p.ladder;
    if (p.ladder) this.text('.prompt', g.input.device === 'pad' ? 'Стік: вгору / вниз' : 'W вгору · S вниз');
    else if (f) this.text('.prompt', `${dev.interact}  ${f.label}`);

    if (g.mode === 'playing') this.hintT -= dt;
    this.q('.keys').classList.toggle('on', this.hintT > 0);
    this.text('.keys', `${dev.light} швидкий удар · ${dev.heavy} сильний · ${dev.block} блок · ${dev.jump} стрибок · ${dev.roll} перекат · ${dev.dash} ривок · ${dev.sprint} біг · ${dev.lock} ціль · ${dev.bag} сумка`);
    this.q('.death').style.opacity = String(p.deathFade);

    this.foes();
  }

  private foes() {
    const g = this.game, p = g.player;
    const list = g.enemies
      .filter((e) => e === p.lockedEnemy || (g.time - e.lastHurt < 5 && dist2D(e.pos, p.pos) < 30))
      .slice(0, BARS);
    this.bars.forEach((b, i) => {
      const e = list[i];
      const s = e && this.project(v.copy(e.pos).setY(e.pos.y + e.height + 0.35));
      b.hidden = !s;
      if (!e || !s) return;
      b.style.transform = `translate(${s.x}px,${s.y}px) translate(-50%,-100%)`;
      b.firstElementChild!.textContent = e.data.name;
      (b.querySelector('.fill') as HTMLElement).style.transform = `scaleX(${Math.max(0, e.hp / e.maxHp)})`;
      (b.querySelector('.trail') as HTMLElement).style.transform = `scaleX(${e.hpTrail})`;
    });
    const t = p.lockedEnemy, dot = t && !t.dead ? this.project(t.center) : null;
    this.q('.lock').hidden = !dot;
    if (dot) this.q('.lock').style.transform = `translate(${dot.x}px,${dot.y}px) translate(-50%,-50%) rotate(45deg)`;
  }
}
