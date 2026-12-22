import { rand } from './math';

export type Sfx =
  | 'swing' | 'heavy' | 'hit' | 'hurt' | 'block' | 'jump' | 'land' | 'roll' | 'dash' | 'step' | 'growl' | 'die'
  | 'shot' | 'heal' | 'ui' | 'quest' | 'door' | 'noStamina' | 'loot' | 'equip';

/** Увесь звук синтезується, тому гра не завантажує жодного аудіофайлу. */
export class Audio {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private noise!: AudioBuffer;
  private windGain!: GainNode;
  private windFilter!: BiquadFilterNode;
  private howl!: BiquadFilterNode;
  private howlGain!: GainNode;
  private droneGain!: GainNode;
  volume = 0.7;

  /** Викликати з кліку: браузери блокують звук до жесту користувача. */
  start() {
    if (this.ctx) { void this.ctx.resume(); return; }
    try { this.ctx = new AudioContext(); } catch { return; }
    const c = this.ctx;
    this.master = c.createGain();
    this.master.gain.value = this.volume;
    const comp = c.createDynamicsCompressor();
    this.master.connect(comp).connect(c.destination);
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    const wind = c.createBufferSource();
    wind.buffer = this.noise; wind.loop = true;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 320; f.Q.value = 0.8;
    const lfo = c.createOscillator(); lfo.frequency.value = 0.11;
    const lg = c.createGain(); lg.gain.value = 170;
    lfo.connect(lg).connect(f.frequency); lfo.start();
    this.windGain = c.createGain(); this.windGain.gain.value = 0;
    wind.connect(f).connect(this.windGain).connect(this.master); wind.start();

    this.windFilter = f;
    // Завивання бурі: вузька смуга того самого шуму
    this.howl = c.createBiquadFilter(); this.howl.type = 'bandpass'; this.howl.frequency.value = 500; this.howl.Q.value = 9;
    this.howlGain = c.createGain(); this.howlGain.gain.value = 0;
    wind.connect(this.howl).connect(this.howlGain).connect(this.master);

    this.droneGain = c.createGain(); this.droneGain.gain.value = 0;
    const df = c.createBiquadFilter(); df.type = 'lowpass'; df.frequency.value = 260;
    for (const hz of [55, 55.4, 82.4, 110.7]) {
      const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz; o.connect(df); o.start();
    }
    df.connect(this.droneGain).connect(this.master);
  }

  setVolume(v: number) { this.volume = v; if (this.ctx) this.master.gain.value = v; }

  /** У меню тиша: вітер і гул замовкають. */
  hush() {
    if (!this.ctx) return;
    for (const g of [this.windGain, this.howlGain, this.droneGain]) { g.gain.cancelScheduledValues(0); g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08); }
  }

  /** surface 0..1: вітер назовні, гул під землею. storm і gust підсилюють вітер і завивання. */
  ambience(surface: number, danger: number, storm = 0, gust = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.windGain.gain.setTargetAtTime(0.03 + surface * 0.2 + storm * (0.1 + gust * 0.3), t, 0.4);
    this.windFilter.frequency.setTargetAtTime(320 + storm * gust * 380, t, 0.5);
    this.howlGain.gain.setTargetAtTime(storm * gust * gust * 0.5, t, 0.4);
    this.howl.frequency.setTargetAtTime(380 + gust * 420, t, 0.5);
    this.droneGain.gain.setTargetAtTime(0.035 + danger * 0.07, t, 0.8);
  }

  private burst(freq: number, to: number, dur: number, gain: number, q = 1, type: BiquadFilterType = 'bandpass', delay = 0) {
    const c = this.ctx!, t = c.currentTime + delay;
    const s = c.createBufferSource(); s.buffer = this.noise;
    const f = c.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + dur * 0.2); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.master); s.start(t, Math.random()); s.stop(t + dur);
  }
  private tone(type: OscillatorType, from: number, to: number, dur: number, gain: number, delay = 0) {
    const c = this.ctx!, t = c.currentTime + delay;
    const o = c.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master); o.start(t); o.stop(t + dur);
  }

  play(s: Sfx, vol = 1) {
    if (!this.ctx || vol < 0.03) return;
    const p = rand(0.92, 1.08);
    switch (s) {
      case 'swing': this.burst(700 * p, 2400, 0.2, 0.35 * vol, 1.4); break;
      case 'heavy': this.burst(300 * p, 1500, 0.34, 0.6 * vol, 1.2); break;
      case 'hit': this.burst(1800 * p, 300, 0.12, 0.7 * vol, 0.7); this.tone('triangle', 190 * p, 55, 0.16, 0.5 * vol); break;
      case 'hurt': this.burst(900 * p, 160, 0.2, 0.7 * vol, 0.7); this.tone('square', 130 * p, 48, 0.2, 0.18 * vol); break;
      case 'block': this.tone('square', 1150 * p, 780, 0.16, 0.13 * vol); this.tone('triangle', 2350 * p, 1900, 0.28, 0.2 * vol); this.burst(3200, 900, 0.09, 0.5 * vol); break;
      case 'jump': this.burst(320 * p, 900, 0.16, 0.3 * vol, 0.8); break;
      case 'land': this.burst(300 * p, 80, 0.14, 0.5 * vol, 0.8, 'lowpass'); break;
      case 'roll': this.burst(260 * p, 600, 0.3, 0.4 * vol, 0.8); break;
      case 'dash': this.burst(400 * p, 3200, 0.26, 0.55 * vol, 0.9); break;
      case 'step': this.burst(240 * p, 110, 0.07, 0.17 * vol, 0.8, 'lowpass'); break;
      case 'growl': this.tone('sawtooth', 95 * p, 58, 0.5, 0.16 * vol); this.tone('sawtooth', 141 * p, 70, 0.42, 0.1 * vol); break;
      case 'die': this.tone('sawtooth', 260 * p, 40, 0.7, 0.2 * vol); this.burst(1400, 120, 0.6, 0.35 * vol); break;
      case 'shot': this.burst(2600 * p, 200, 0.16, 0.6 * vol, 0.6); this.tone('square', 320, 70, 0.09, 0.2 * vol); break;
      case 'heal': [440, 554, 659].forEach((f, i) => this.tone('sine', f, f * 1.01, 0.4, 0.14 * vol, i * 0.09)); break;
      case 'equip': this.burst(2600 * p, 700, 0.09, 0.4 * vol); this.tone('triangle', 640 * p, 420, 0.12, 0.14 * vol); this.burst(500, 180, 0.12, 0.35 * vol, 0.8, 'lowpass', 0.06); break;
      case 'ui': this.tone('triangle', 520, 700, 0.07, 0.13 * vol); break;
      case 'quest': [392, 523, 659, 784].forEach((f, i) => this.tone('triangle', f, f, 0.5, 0.17 * vol, i * 0.12)); break;
      case 'door': this.burst(130, 90, 0.9, 0.7 * vol, 2); this.tone('sawtooth', 70, 46, 0.8, 0.12 * vol); break;
      case 'loot': this.burst(900 * p, 2200, 0.1, 0.25 * vol); [523, 784].forEach((f, i) => this.tone('triangle', f, f * 1.02, 0.16, 0.15 * vol, i * 0.07)); break;
      case 'noStamina': this.tone('square', 120, 92, 0.1, 0.09 * vol); break;
    }
  }
}
