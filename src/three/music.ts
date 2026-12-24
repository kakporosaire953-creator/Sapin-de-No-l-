/**
 * Musique générative d'AETHER : « Douce Nuit » joué par une boîte à musique,
 * soutenu par une nappe douce, une basse feutrée et des clochettes d'étoiles.
 * Tout est synthétisé (WebAudio) — aucun fichier externe, aucun droit d'auteur
 * (la mélodie est dans le domaine public depuis 1818).
 * Le contexte audio n'est créé qu'au premier geste de l'utilisateur.
 */

type Ev = { beat: number; kind: 0 | 1 | 2 | 3; midi: number; dur: number; chord?: number[]; vel: number };

const MELODY: [number, number][][] = [
  // [midi, durée en temps] — mesure à 3 temps, « Douce Nuit »
  [[67, 1], [69, 1], [67, 1]],
  [[64, 3]],
  [[67, 1], [69, 1], [67, 1]],
  [[64, 3]],
  [[74, 2], [74, 1]],
  [[71, 3]],
  [[72, 2], [72, 1]],
  [[67, 3]],
  [[69, 2], [69, 1]],
  [[72, 1], [71, 1], [69, 1]],
  [[67, 1], [69, 1], [67, 1]],
  [[64, 3]],
  [[74, 2], [74, 1]],
  [[77, 1], [74, 1], [71, 1]],
  [[72, 3]],
  [[72, 3]],
];
const C = [48, 64, 67];
const G = [55, 59, 62];
const F = [53, 65, 69];
const G7 = [55, 59, 62, 65];
const CHORDS = [C, C, C, C, G, G, C, C, F, C, C, C, G, G7, C, C];
const ROOTS = [36, 36, 36, 36, 43, 43, 36, 36, 41, 36, 36, 36, 43, 43, 36, 36];
const LOOP = 54; // 48 temps + 6 temps de respiration

const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

export class AetherMusic {
  private ctx: AudioContext | null = null;
  private bus!: GainNode;
  private master!: GainNode;
  private timer: number | null = null;
  private fade: number | null = null;
  private playing = false;
  private events: Ev[] = [];
  private evIdx = 0;
  private loopBeat = 0;
  private t0 = 0;
  private readonly spb = 60 / 53; // tempo tranquille

  constructor() {
    for (let bar = 0; bar < MELODY.length; bar++) {
      this.events.push({ beat: bar * 3, kind: 1, midi: 0, dur: 3.3, chord: CHORDS[bar], vel: 0.03 });
      this.events.push({ beat: bar * 3, kind: 2, midi: ROOTS[bar], dur: 3.3, vel: 0.065 });
      let acc = 0;
      for (const [midi, beats] of MELODY[bar]) {
        this.events.push({ beat: bar * 3 + acc, kind: 0, midi, dur: beats, vel: 0.15 * (beats >= 3 ? 1.08 : 1) });
        acc += beats;
      }
      if ((bar * 7919) % 10 < 6) {
        // Poussière d'étoiles : une clochette aiguë, presque au hasard
        this.events.push({ beat: bar * 3 + 1.5 + ((bar * 31) % 10) / 12, kind: 3, midi: 88 + ((bar * 53) % 10), dur: 1, vel: 0.045 });
      }
    }
    this.events.sort((a, b) => a.beat - b.beat);
  }

  private ensure() {
    if (this.ctx) return;
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctor();
    this.ctx = ctx;
    this.bus = ctx.createGain();
    this.bus.gain.value = 0.9;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -20;
    comp.knee.value = 22;
    comp.ratio.value = 3;
    comp.attack.value = 0.02;
    comp.release.value = 0.35;
    this.master = ctx.createGain();
    this.master.gain.value = 0.0001;
    this.bus.connect(comp).connect(this.master).connect(ctx.destination);
    // Réverbération de cathédrale de neige
    const sr = ctx.sampleRate;
    const len = Math.floor(sr * 2.7);
    const buf = ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
    }
    const conv = ctx.createConvolver();
    conv.buffer = buf;
    const send = ctx.createGain();
    send.gain.value = 0.5;
    this.bus.connect(send).connect(conv).connect(this.master);
  }

  /** À appeler depuis un geste utilisateur (clic sur « Lecture automatique »). */
  start() {
    this.ensure();
    const ctx = this.ctx!;
    if (this.fade !== null) {
      window.clearTimeout(this.fade);
      this.fade = null;
    }
    void ctx.resume();
    if (this.playing) return;
    this.playing = true;
    this.evIdx = 0;
    this.loopBeat = 0;
    this.t0 = ctx.currentTime + 0.12;
    const g = this.master.gain;
    const t = ctx.currentTime;
    g.cancelScheduledValues(t);
    g.setValueAtTime(Math.max(g.value, 0.0001), t);
    g.exponentialRampToValueAtTime(0.6, t + 1.8);
    this.timer = window.setInterval(() => this.tick(), 60);
    this.tick();
  }

  stop() {
    if (!this.ctx || !this.playing) return;
    this.playing = false;
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
    const ctx = this.ctx;
    const g = this.master.gain;
    const t = ctx.currentTime;
    g.cancelScheduledValues(t);
    g.setValueAtTime(Math.max(g.value, 0.0001), t);
    g.exponentialRampToValueAtTime(0.0001, t + 1.7);
    this.fade = window.setTimeout(() => {
      if (!this.playing) void ctx.suspend();
    }, 2000);
  }

  dispose() {
    this.stop();
    const c = this.ctx;
    this.ctx = null;
    if (c) void c.close();
  }

  private tick() {
    const ctx = this.ctx!;
    const horizon = ctx.currentTime + 0.18;
    for (;;) {
      const e = this.events[this.evIdx];
      const t = Math.max(ctx.currentTime + 0.01, this.t0 + (this.loopBeat + e.beat) * this.spb);
      if (t > horizon) break;
      if (e.kind === 0) this.bell(t + (Math.random() - 0.5) * 0.014, e.midi, e.vel, false);
      else if (e.kind === 3) this.bell(t, e.midi, e.vel, true);
      else if (e.kind === 1) this.pad(t, e.chord!, e.dur * this.spb);
      else this.bass(t, e.midi, e.dur * this.spb);
      this.evIdx++;
      if (this.evIdx >= this.events.length) {
        this.evIdx = 0;
        this.loopBeat += LOOP;
      }
    }
  }

  /** Timbre de boîte à musique : fondamentale + partielle aiguë, longue queue. */
  private bell(t: number, midi: number, vel: number, spark: boolean) {
    const ctx = this.ctx!;
    const f = mtof(midi) * (1 + (Math.random() - 0.5) * 0.0022);
    const dur = spark ? 1.2 : 2.0;
    const o = ctx.createOscillator();
    o.type = "sine";
    o.frequency.value = f;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vel, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.bus);
    const o2 = ctx.createOscillator();
    o2.type = "sine";
    o2.frequency.value = f * 4;
    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.0001, t);
    g2.gain.exponentialRampToValueAtTime(vel * (spark ? 0.55 : 0.2), t + 0.006);
    g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
    o2.connect(g2).connect(this.bus);
    o.start(t);
    o.stop(t + dur + 0.1);
    o2.start(t);
    o2.stop(t + 0.65);
  }

  private pad(t: number, chord: number[], dur: number) {
    const ctx = this.ctx!;
    const atk = Math.min(1.4, dur * 0.45);
    for (const m of chord)
      for (const det of [-4, 4]) {
        const o = ctx.createOscillator();
        o.type = "triangle";
        o.frequency.value = mtof(m);
        o.detune.value = det;
        const lp = ctx.createBiquadFilter();
        lp.type = "lowpass";
        lp.frequency.value = 760;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.03, t + atk);
        g.gain.setValueAtTime(0.03, t + Math.max(atk, dur));
        g.gain.linearRampToValueAtTime(0.0001, t + dur + 2.2);
        o.connect(lp).connect(g).connect(this.bus);
        o.start(t);
        o.stop(t + dur + 2.4);
      }
  }

  private bass(t: number, midi: number, dur: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = "sine";
    o.frequency.value = mtof(midi);
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 320;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.065, t + 0.7);
    g.gain.setValueAtTime(0.065, t + dur);
    g.gain.linearRampToValueAtTime(0.0001, t + dur + 1.6);
    o.connect(lp).connect(g).connect(this.bus);
    o.start(t);
    o.stop(t + dur + 1.8);
  }
}
