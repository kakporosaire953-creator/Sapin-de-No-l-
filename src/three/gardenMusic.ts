/**
 * Musique du Secret Garden : piano délicat, violoncelle et cordes douces,
 * quelques clochettes lointaines. Composition originale synthétisée en
 * WebAudio (aucune chanson tierce, aucun fichier externe), en boucle lente
 * et stable. Aucun autoplay : le son ne démarre qu'au clic du visiteur.
 */

type Ev = { beat: number; kind: 0 | 1 | 2 | 3; midi: number; dur: number; chord?: number[]; vel: number };
type Bar = { chord: number[]; root: number };

const A = { chord: [57, 61, 64], root: 45 };
const FSHM = { chord: [54, 57, 61], root: 42 };
const D = { chord: [57, 62, 66], root: 38 };
const E = { chord: [56, 59, 64], root: 40 };

const BARS: Bar[] = [A, FSHM, D, E, A, FSHM, D, E];

/** Mélodie longue et chantante. [midi, durée en temps], mesure à 4 temps. */
const MELODY: [number, number][][] = [
  [[76, 2], [73, 2]],
  [[74, 2], [69, 2]],
  [[69, 2], [66, 2]],
  [[68, 2], [71, 2]],
  [[76, 2], [81, 2]],
  [[78, 2], [74, 2]],
  [[74, 2], [71, 2]],
  [[73, 2], [68, 2]],
];

const LOOP = BARS.length * 4;
const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 7), a | 61) ^ a;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class GardenMusic {
  private ctx: AudioContext | null = null;
  private bus!: GainNode;
  private master!: GainNode;
  private timer: number | null = null;
  private fade: number | null = null;
  private playing = false;
  private events: Ev[] = [];
  private nextBeat = 0;
  private nextTime = 0;
  private volume = 0.8;
  private readonly spb = 60 / 66;

  constructor() {
    for (let bar = 0; bar < BARS.length; bar++) {
      const at = bar * 4;
      const { chord, root } = BARS[bar];
      this.events.push({ beat: at, kind: 1, midi: 0, dur: 4, chord, vel: 0.032 });
      this.events.push({ beat: at, kind: 2, midi: root, dur: 4, vel: 0.1 });
      let acc = 0;
      for (const [midi, beats] of MELODY[bar]) {
        this.events.push({ beat: at + acc, kind: 0, midi, dur: beats, vel: midi >= 81 ? 0.1 : 0.13 });
        acc += beats;
      }
      if (bar === 0) this.events.push({ beat: at, kind: 3, midi: 88, dur: 1, vel: 0.02 });
      if (bar === 4) this.events.push({ beat: at + 2, kind: 3, midi: 92, dur: 1, vel: 0.016 });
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
    comp.threshold.value = -18;
    comp.knee.value = 18;
    comp.ratio.value = 2.5;
    comp.attack.value = 0.01;
    comp.release.value = 0.3;
    this.master = ctx.createGain();
    this.master.gain.value = 0.0001;
    this.bus.connect(comp).connect(this.master);
    // Limiteur final, comme sur le site : plafond à -3,5 dB, jamais d'écrêtage
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -3.5;
    limiter.knee.value = 0;
    limiter.ratio.value = 16;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.18;
    this.master.connect(limiter).connect(ctx.destination);
    const sr = ctx.sampleRate;
    const len = Math.floor(sr * 2.8);
    const buf = ctx.createBuffer(2, len, sr);
    const rand = mulberry32(20251225);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (rand() * 2 - 1) * Math.pow(1 - i / len, 2.4);
    }
    const conv = ctx.createConvolver();
    conv.buffer = buf;
    const send = ctx.createGain();
    send.gain.value = 0.34;
    this.bus.connect(send).connect(conv).connect(this.master);
  }

  get isPlaying() {
    return this.playing;
  }

  setVolume(v: number) {
    this.volume = Math.min(1, Math.max(0, v));
    if (this.ctx && this.playing) {
      this.master.gain.setTargetAtTime(0.55 * this.volume, this.ctx.currentTime, 0.15);
    }
  }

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
    this.nextBeat = 0;
    this.nextTime = ctx.currentTime + 0.15;
    const g = this.master.gain;
    const t = ctx.currentTime;
    g.cancelScheduledValues(t);
    g.setValueAtTime(Math.max(g.value, 0.0001), t);
    g.linearRampToValueAtTime(0.55 * this.volume, t + 1.4);
    this.timer = window.setInterval(() => this.schedule(), 25);
    this.schedule();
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
    g.linearRampToValueAtTime(0.0001, t + 1.1);
    this.fade = window.setTimeout(() => {
      if (!this.playing && this.ctx === ctx) void ctx.suspend().catch(() => undefined);
    }, 1400);
  }

  dispose() {
    this.stop();
    if (this.fade !== null) {
      window.clearTimeout(this.fade);
      this.fade = null;
    }
    const c = this.ctx;
    this.ctx = null;
    if (c) void c.close().catch(() => undefined);
  }

  private schedule() {
    const ctx = this.ctx!;
    const horizon = ctx.currentTime + 0.15;
    while (this.nextTime < horizon) {
      const beat = this.nextBeat % LOOP;
      for (const e of this.events) {
        if (e.beat !== beat) continue;
        if (e.kind === 0) this.piano(this.nextTime, e.midi, e.dur * this.spb, e.vel);
        else if (e.kind === 3) this.bell(this.nextTime, e.midi, e.vel);
        else if (e.kind === 1) this.pad(this.nextTime, e.chord!, e.dur * this.spb, e.vel);
        else this.cello(this.nextTime, e.midi, e.dur * this.spb, e.vel);
      }
      this.nextBeat += 0.5;
      this.nextTime += this.spb / 2;
    }
  }

  /** Piano délicat : fondamentale triangulaire et harmonique douce, chute lente. */
  private piano(t: number, midi: number, dur: number, vel: number) {
    const ctx = this.ctx!;
    const f = mtof(midi);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vel, t + 0.008);
    g.gain.setTargetAtTime(0.0001, t + 0.01, 0.5 + dur * 0.18);
    g.connect(this.bus);
    const parts: [number, number][] = [[1, 1], [2, 0.28], [3, 0.08]];
    for (const [mult, amp] of parts) {
      const o = ctx.createOscillator();
      o.type = mult === 1 ? "triangle" : "sine";
      o.frequency.value = f * mult;
      const og = ctx.createGain();
      og.gain.value = amp;
      o.connect(og).connect(g);
      o.start(t);
      o.stop(t + dur + 2.4);
    }
  }

  /** Violoncelle chantant : dent de scie filtrée, attaque lente et tenue longue. */
  private cello(t: number, midi: number, dur: number, vel: number) {
    const ctx = this.ctx!;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vel, t + 0.35);
    g.gain.setValueAtTime(vel, t + Math.max(0.35, dur - 0.2));
    g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.5);
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 640;
    lp.Q.value = 0.6;
    g.connect(lp).connect(this.bus);
    for (const det of [-3, 3]) {
      const o = ctx.createOscillator();
      o.type = "sawtooth";
      o.frequency.value = mtof(midi);
      o.detune.value = det;
      o.connect(g);
      o.start(t);
      o.stop(t + dur + 0.7);
    }
  }

  private pad(t: number, chord: number[], dur: number, vel: number) {
    const ctx = this.ctx!;
    for (const m of chord) {
      const o = ctx.createOscillator();
      o.type = "triangle";
      o.frequency.value = mtof(m);
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 760;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vel, t + 1.1);
      g.gain.setValueAtTime(vel, t + Math.max(1.1, dur));
      g.gain.linearRampToValueAtTime(0.0001, t + dur + 1.4);
      o.connect(lp).connect(g).connect(this.bus);
      o.start(t);
      o.stop(t + dur + 1.6);
    }
  }

  private bell(t: number, midi: number, vel: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = "sine";
    o.frequency.value = mtof(midi);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vel, t + 0.005);
    g.gain.setTargetAtTime(0.0001, t + 0.005, 0.5);
    o.connect(g).connect(this.bus);
    o.start(t);
    o.stop(t + 2);
  }
}
