/** Procedural Web Audio sound engine: no external assets required. */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private engineGain: GainNode | null = null;
  private osc1: OscillatorNode | null = null;
  private osc2: OscillatorNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  muted = false;

  /** Must be called from a user gesture. */
  init() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") void this.ctx.resume();
      return;
    }
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.8;
    this.master.connect(ctx.destination);

    // noise buffer
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuffer = buf;

    // engine
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    this.filter = ctx.createBiquadFilter();
    this.filter.type = "lowpass";
    this.filter.frequency.value = 600;
    this.filter.Q.value = 1.5;
    this.osc1 = ctx.createOscillator();
    this.osc1.type = "sawtooth";
    this.osc2 = ctx.createOscillator();
    this.osc2.type = "square";
    const g2 = ctx.createGain();
    g2.gain.value = 0.35;
    this.osc1.connect(this.filter);
    this.osc2.connect(g2).connect(this.filter);
    this.filter.connect(this.engineGain).connect(this.master);
    this.osc1.start();
    this.osc2.start();

    // wind
    const wind = ctx.createBufferSource();
    wind.buffer = buf;
    wind.loop = true;
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = "bandpass";
    this.windFilter.frequency.value = 500;
    this.windFilter.Q.value = 0.6;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    wind.connect(this.windFilter).connect(this.windGain).connect(this.master);
    wind.start();
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.8, this.ctx.currentTime, 0.05);
  }

  /** @param rpm 0..1 normalised engine load, @param speed01 0..1 normalised speed */
  setEngine(rpm: number, speed01: number, running: boolean) {
    if (!this.ctx || !this.osc1 || !this.osc2 || !this.filter || !this.engineGain || !this.windGain || !this.windFilter) return;
    const t = this.ctx.currentTime;
    const f = 55 + rpm * 190;
    this.osc1.frequency.setTargetAtTime(f, t, 0.05);
    this.osc2.frequency.setTargetAtTime(f * 0.5, t, 0.05);
    this.filter.frequency.setTargetAtTime(350 + rpm * 1600, t, 0.08);
    this.engineGain.gain.setTargetAtTime(running ? 0.05 + rpm * 0.07 : 0, t, 0.1);
    this.windGain.gain.setTargetAtTime(running ? speed01 * speed01 * 0.25 : 0, t, 0.2);
    this.windFilter.frequency.setTargetAtTime(300 + speed01 * 900, t, 0.2);
  }

  private noiseBurst(duration: number, gainV: number, filterFrom: number, filterTo: number, type: BiquadFilterType = "lowpass") {
    if (!this.ctx || !this.master || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(filterFrom, t);
    f.frequency.exponentialRampToValueAtTime(filterTo, t + duration);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gainV, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    src.connect(f).connect(g).connect(this.master);
    src.start(t);
    src.stop(t + duration + 0.05);
  }

  private tone(freq: number, start: number, duration: number, gainV: number, type: OscillatorType = "sine", slideTo?: number) {
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime + start;
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + duration);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gainV, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + duration + 0.05);
  }

  playCrash() {
    this.noiseBurst(0.7, 0.9, 3000, 120);
    this.tone(90, 0, 0.5, 0.6, "sine", 30);
    this.tone(1800, 0.02, 0.25, 0.15, "square", 300);
  }

  playBump() {
    this.noiseBurst(0.18, 0.35, 1200, 200);
  }

  playCoin() {
    this.tone(1320, 0, 0.09, 0.18, "sine");
    this.tone(1760, 0.08, 0.16, 0.18, "sine");
  }

  playNearMiss() {
    this.noiseBurst(0.35, 0.5, 2400, 300, "bandpass");
  }

  playLevelUp() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => this.tone(n, i * 0.1, 0.35, 0.16, "triangle"));
    this.tone(1046.5, 0.45, 0.6, 0.12, "triangle");
  }

  playGameOver() {
    const notes = [392, 349.23, 311.13, 261.63];
    notes.forEach((n, i) => this.tone(n, i * 0.22, 0.5, 0.16, "triangle"));
  }

  playClick() {
    this.tone(880, 0, 0.06, 0.08, "square");
  }

  dispose() {
    if (this.ctx) void this.ctx.close();
    this.ctx = null;
  }
}
