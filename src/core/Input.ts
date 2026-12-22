import { clamp } from './math';

export type Action =
  | 'light' | 'heavy' | 'block' | 'jump' | 'roll' | 'dash' | 'sprint'
  | 'interact' | 'lock' | 'heal' | 'swap' | 'bag' | 'pause' | 'up' | 'down'
  /** Хрестовина у сумці: стік при цьому далі рухає героя. */ | 'navU' | 'navD' | 'navL' | 'navR';

/** e.code не залежить від розкладки, тож українська розкладка працює так само. */
const KEYS: Record<string, Action> = {
  Space: 'jump', KeyC: 'roll', ShiftLeft: 'sprint', ShiftRight: 'sprint', KeyF: 'dash', KeyQ: 'block',
  KeyE: 'interact', Enter: 'interact', Tab: 'lock', KeyR: 'heal', KeyX: 'swap', KeyB: 'bag', KeyI: 'bag',
  Escape: 'pause', KeyP: 'pause', ArrowUp: 'up', ArrowDown: 'down', KeyW: 'up', KeyS: 'down',
};
const MOUSE: Record<number, Action> = { 0: 'light', 1: 'lock', 2: 'heavy' };
/** Стандартна розкладка Gamepad API. Кнопка 1 (B/коло) обробляється окремо: тап = перекат, утримання = біг.
 * A: якщо поруч є з чим взаємодіяти, Game.interaction() гасить натискання, інакше це стрибок. */
const PAD: Record<number, Action[]> = {
  0: ['interact', 'jump'], 2: ['heal'], 3: ['swap'], 4: ['block'], 5: ['light'], 6: ['dash'], 7: ['heavy'],
  8: ['bag'], 9: ['pause'], 11: ['lock'], 12: ['up', 'navU'], 13: ['down', 'navD'], 14: ['navL'], 15: ['navR'],
};
const HOLD_TO_SPRINT = 0.2;
/** Утримана хрестовина крокує далі: затримка перед першим повтором і крок. */
const REPEAT_AFTER = 0.35, REPEAT = 0.09;

export class Input {
  device: 'kbm' | 'pad' = 'kbm';
  moveX = 0;
  moveY = 0;
  lookX = 0;
  lookY = 0;
  sensitivity = 1;
  invertY = false;
  /** true, якщо браузер не дозволив захопити курсор (наприклад, вбудований фрейм). */
  freeLook = false;

  private held = new Set<Action>();
  private down = new Set<Action>();
  private keys = new Set<string>();
  private padDown: boolean[] = [];
  private padB = 0;
  private navT = 0;
  private padSprint = false;
  private mouseX = 0;
  private mouseY = 0;
  private edgeX = 0;
  private padIndex = -1;
  private wantLock = false;
  private stickDir = 0;

  constructor(private canvas: HTMLElement) {
    addEventListener('keydown', (e) => {
      if (['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      if (e.repeat) return;
      this.device = 'kbm';
      this.keys.add(e.code);
      const a = KEYS[e.code];
      if (a) this.press(a);
    });
    addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      const a = KEYS[e.code];
      if (a) this.held.delete(a);
    });
    addEventListener('blur', () => { this.keys.clear(); this.held.clear(); });
    canvas.addEventListener('mousedown', (e) => {
      e.preventDefault();
      this.device = 'kbm';
      const a = MOUSE[e.button];
      if (a) this.press(a);
    });
    addEventListener('mouseup', (e) => { const a = MOUSE[e.button]; if (a) this.held.delete(a); });
    addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('mousemove', (e) => {
      if (!this.locked && !this.freeLook) return;
      this.mouseX += clamp(e.movementX, -200, 200);
      this.mouseY += clamp(e.movementY, -200, 200);
      const u = e.clientX / innerWidth;
      this.edgeX = this.freeLook && !this.locked ? (u < 0.04 ? -1 : u > 0.96 ? 1 : 0) : 0;
    });
  }

  get locked() { return document.pointerLockElement === this.canvas; }

  async capture() {
    this.wantLock = true;
    try {
      await (this.canvas.requestPointerLock() as unknown as Promise<void> | undefined);
      this.freeLook = false;
      // Поки браузер думав, могло відкритись вікно, якому потрібен курсор.
      if (!this.wantLock && this.locked) document.exitPointerLock();
    } catch {
      this.freeLook = this.wantLock;
    }
  }
  release() {
    this.wantLock = false;
    this.freeLook = false;
    if (this.locked) document.exitPointerLock();
  }

  private press(a: Action) { this.held.add(a); this.down.add(a); }

  pressed(a: Action) { return this.down.has(a); }
  isHeld(a: Action) { return this.held.has(a) || (a === 'sprint' && this.padSprint); }
  /** Погасити натискання, щоб одна кнопка не спрацювала двічі (діалог + удар). */
  consume(...list: Action[]) { (list.length ? list : [...this.down]).forEach((a) => this.down.delete(a)); }

  update(dt: number) {
    const k = this.keys;
    this.moveX = (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0);
    this.moveY = (k.has('KeyW') ? 1 : 0) - (k.has('KeyS') ? 1 : 0);
    const s = 0.0023 * this.sensitivity;
    const inv = this.invertY ? -1 : 1;
    this.lookX = this.mouseX * s + this.edgeX * 1.8 * dt;
    this.lookY = this.mouseY * s * inv;
    this.lookX += ((k.has('ArrowRight') ? 1 : 0) - (k.has('ArrowLeft') ? 1 : 0)) * 2.2 * dt;
    this.mouseX = this.mouseY = 0;
    this.pollPad(dt, inv);
    const len = Math.hypot(this.moveX, this.moveY);
    if (len > 1) { this.moveX /= len; this.moveY /= len; }
  }

  private pollPad(dt: number, inv: number) {
    let pads: (Gamepad | null)[] = [];
    try { pads = navigator.getGamepads?.() ?? []; } catch { /* фрейм може забороняти геймпад */ }
    const pad = pads.find((p) => p && p.connected && p.mapping === 'standard') ?? pads.find((p) => p && p.connected);
    if (!pad) { this.padSprint = false; return; }
    this.padIndex = pad.index;

    const dz = (x: number, y: number) => {
      const l = Math.hypot(x, y);
      if (l < 0.18) return [0, 0];
      const n = Math.min(1, (l - 0.18) / 0.77) / l;
      return [x * n, y * n];
    };
    const [lx, ly] = dz(pad.axes[0] ?? 0, pad.axes[1] ?? 0);
    const [rx, ry] = dz(pad.axes[2] ?? 0, pad.axes[3] ?? 0);
    if (lx || ly || rx || ry) this.device = 'pad';
    if (lx || ly) { this.moveX = lx; this.moveY = -ly; }
    const curve = (v: number) => v * Math.abs(v);
    this.lookX += curve(rx) * 3.6 * this.sensitivity * dt;
    this.lookY += curve(ry) * 2.4 * this.sensitivity * inv * dt;

    // Стік у меню діє як хрестовина.
    const dir = ly < -0.6 ? 1 : ly > 0.6 ? -1 : 0;
    if (dir !== this.stickDir) { this.stickDir = dir; if (dir) this.down.add(dir > 0 ? 'up' : 'down'); }

    pad.buttons.forEach((b, i) => {
      const on = b.pressed || b.value > 0.4;
      const was = this.padDown[i] ?? false;
      this.padDown[i] = on;
      if (on) this.device = 'pad';
      if (i === 1) {
        if (on) this.padB += dt;
        if (!on && was) { if (this.padB < HOLD_TO_SPRINT) this.down.add('roll'); this.padB = 0; }
        return;
      }
      const a = PAD[i];
      if (!a) return;
      if (on && !was) a.forEach((x) => this.press(x));
      if (!on && was) a.forEach((x) => this.held.delete(x));
      if (i >= 12 && on) {
        this.navT = was ? this.navT + dt : 0;
        if (this.navT > REPEAT_AFTER) { this.navT -= REPEAT; this.down.add(a[a.length - 1]); }
      }
    });
    this.padSprint = this.padB >= HOLD_TO_SPRINT || !!this.padDown[10];
  }

  rumble(strong: number, weak: number, ms: number) {
    if (this.device !== 'pad' || this.padIndex < 0) return;
    const act: any = navigator.getGamepads()[this.padIndex]?.vibrationActuator;
    act?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak })?.catch?.(() => {});
  }

  endFrame() { this.down.clear(); }
}

/** Підписи кнопок у підказках: змінюються разом з активним пристроєм. */
export const GLYPH: Record<'kbm' | 'pad', Partial<Record<Action, string>>> = {
  kbm: { light: 'ЛКМ', heavy: 'ПКМ', block: 'Q', jump: 'Пробіл', roll: 'C', dash: 'F', sprint: 'Shift', interact: 'E', lock: 'Tab', heal: 'R', swap: 'X', bag: 'B', pause: 'Esc' },
  pad: { light: 'RB', heavy: 'RT', block: 'LB', jump: 'A', roll: 'B', dash: 'LT', sprint: 'B (утримувати)', interact: 'A', lock: 'R3', heal: 'X', swap: 'Y', bag: 'Back', pause: 'Start' },
};
