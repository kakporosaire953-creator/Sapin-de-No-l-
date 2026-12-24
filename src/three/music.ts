/**
 * Musique d'AETHER : « Gloria in Excelsis Deo ».
 * Le refrain latin des « Anges dans nos campagnes » (Angels We Have Heard on High),
 * mélodie traditionnelle française du XVIIIe siècle, dans le domaine public.
 * Tout est synthétisé en WebAudio, sans fichier externe et sans reprise d'un
 * enregistrement tiers. Jeu propre et stable : accordage exact à 440 Hz,
 * tempo fixe, aucune note au hasard, dynamique douce.
 * Le contexte audio n'est créé qu'au premier geste de l'utilisateur.
 */

type Ev = { beat: number; kind: 0 | 1 | 2 | 3; midi: number; dur: number; chord?: number[]; vel: number };
type Bar = { chord: number[]; root: number };

/** Mélodie complète en fa majeur. [midi, durée en temps], mesure à 4 temps. */
const MELODY: [number, number][][] = [
  [[69, 1], [69, 1], [69, 1], [69, 0.5], [72, 0.5]],
  [[72, 1], [70, 1], [69, 1], [65, 1]],
  [[69, 0.5], [69, 0.5], [67, 1], [69, 0.5], [69, 0.5], [72, 1]],
  [[72, 1], [70, 1], [69, 1], [69, 1]],
  [[69, 1], [69, 1], [69, 1], [72, 0.5], [72, 0.5]],
  [[70, 1], [69, 1], [65, 1], [69, 1]],
  [[69, 0.5], [67, 0.5], [69, 1], [69, 0.5], [72, 0.5], [72, 1]],
  [[70, 1], [69, 1], [72, 2]],
  // Refrain : Gloria in excelsis Deo
  [[74, 1], [72, 0.5], [70, 0.5], [69, 1], [70, 1]],
  [[72, 1], [70, 0.5], [69, 0.5], [67, 1], [69, 1]],
  [[70, 1], [69, 0.5], [67, 0.5], [65, 1], [67, 1]],
  [[67, 1], [60, 1], [65, 2]],
  [[67, 1], [69, 1], [70, 1], [69, 1]],
  [[67, 2], [72, 2]],
  [[74, 1], [72, 0.5], [70, 0.5], [69, 1], [70, 1]],
  [[72, 1], [70, 0.5], [69, 0.5], [67, 1], [69, 1]],
  [[70, 1], [69, 0.5], [67, 0.5], [65, 1], [67, 1]],
  [[67, 1], [60, 1], [65, 2]],
  [[67, 1], [69, 1], [70, 1], [69, 1]],
  [[67, 2], [65, 2]],
];

const F = { chord: [65, 69, 72], root: 41 };
const C = { chord: [60, 64, 67], root: 36 };
const C7 = { chord: [60, 64, 70], root: 36 };
const DM = { chord: [62, 65, 69], root: 38 };
const GM = { chord: [62, 67, 70], root: 43 };
const BB = { chord: [58, 62, 65], root: 46 };

/** Harmonie mesure par mesure, dans l'esprit des hymnaires (fa majeur). */
const BARS: Bar[] = [
  F, F, F, C7,
  F, F, F, C,
  DM, GM, BB, F,
  C7, C7,
  DM, GM, BB, F,
  C7, F,
];
const LOOP = MELODY.length * 4; // 20 mesures à 4 temps

const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

/** Petit générateur déterministe pour la réverbération (jamais audible comme hasard). */
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class AetherMusic {
  private ctx: AudioContext | null = null;
  private bus!: GainNode;
  private master!: GainNode;
  private timer: number | null = null;
  private fade: number | null = null;
  private playing = false;
  private events: Ev[] = [];
  private nextBeat = 0;
  private nextTime = 0;
  private readonly spb = 60 / 88; // tempo de chant posé, jamais précipité

  constructor() {
    for (let bar = 0; bar < MELODY.length; bar++) {
      const at = bar * 4;
      const { chord, root } = BARS[bar];
      this.events.push({ beat: at, kind: 1, midi: 0, dur: 4, chord, vel: 0.022 });
      this.events.push({ beat: at, kind: 2, midi: root, dur: 4, vel: 0.055 });
      // Petite clochette d'église, très douce, aux deux entrées du refrain
      if (bar === 8 || bar === 14) {
        this.events.push({ beat: at, kind: 3, midi: 86, dur: 1, vel: 0.012 });
      }
      let acc = 0;
      for (const [midi, beats] of MELODY[bar]) {
        const accent = acc === 0 ? 1.07 : 1;
        const vel = (beats >= 2 ? 0.185 : beats === 1 ? 0.205 : 0.165) * accent;
        this.events.push({ beat: at + acc, kind: 0, midi, dur: beats, vel });
        acc += beats;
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
    comp.threshold.value = -18;
    comp.knee.value = 18;
    comp.ratio.value = 2.5;
    comp.attack.value = 0.01;
    comp.release.value = 0.25;
    this.master = ctx.createGain();
    this.master.gain.value = 0.0001;
    this.bus.connect(comp).connect(this.master).connect(ctx.destination);
    // Réverbération douce de pièce, mix bas pour garder un son net
    const sr = ctx.sampleRate;
    const len = Math.floor(sr * 2.2);
    const buf = ctx.createBuffer(2, len, sr);
    const rand = mulberry32(20251225);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (rand() * 2 - 1) * Math.pow(1 - i / len, 2.2);
    }
    const conv = ctx.createConvolver();
    conv.buffer = buf;
    const send = ctx.createGain();
    send.gain.value = 0.28;
    this.bus.connect(send).connect(conv).connect(this.master);
  }

  /** Le planificateur tourne-t-il (même si le contexte attend encore un geste) ? */
  get isPlaying() {
    return this.playing;
  }

  /** Le contexte audio est-il encore suspendu par le navigateur ? */
  get isSuspended() {
    return this.ctx?.state === "suspended";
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
    this.nextBeat = 0;
    this.nextTime = ctx.currentTime + 0.15;
    const g = this.master.gain;
    const t = ctx.currentTime;
    g.cancelScheduledValues(t);
    g.setValueAtTime(Math.max(g.value, 0.0001), t);
    g.linearRampToValueAtTime(0.55, t + 1.6);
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
    g.linearRampToValueAtTime(0.0001, t + 1.2);
    this.fade = window.setTimeout(() => {
      if (!this.playing) void ctx.suspend();
    }, 1500);
  }

  dispose() {
    this.stop();
    const c = this.ctx;
    this.ctx = null;
    if (c) void c.close();
  }

  /** Planificateur à anticipation, grille en croches : chaque note à l'heure exacte. */
  private schedule() {
    const ctx = this.ctx!;
    const horizon = ctx.currentTime + 0.15;
    while (this.nextTime < horizon) {
      const beat = this.nextBeat % LOOP;
      for (const e of this.events) {
        if (e.beat !== beat) continue;
        if (e.kind === 0) this.piano(this.nextTime, e.midi, e.vel, e.dur * this.spb);
        else if (e.kind === 3) this.bell(this.nextTime, e.midi, e.vel);
        else if (e.kind === 1) this.pad(this.nextTime, e.chord!, e.dur * this.spb);
        else this.bass(this.nextTime, e.midi, e.dur * this.spb);
      }
      this.nextBeat += 0.5;
      this.nextTime += this.spb / 2;
    }
  }

  /** Piano doux : fondamentale et harmoniques, chute exponentielle régulière. */
  private piano(t: number, midi: number, vel: number, dur: number) {
    const ctx = this.ctx!;
    const f = mtof(midi);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vel, t + 0.006);
    g.gain.setTargetAtTime(0.0001, t + 0.006, 0.32 + dur * 0.12);
    g.connect(this.bus);
    const parts: [number, number][] = [[1, 1], [2, 0.32], [3, 0.1]];
    for (const [mult, amp] of parts) {
      const o = ctx.createOscillator();
      o.type = mult === 1 ? "triangle" : "sine";
      o.frequency.value = f * mult;
      const og = ctx.createGain();
      og.gain.value = amp;
      o.connect(og).connect(g);
      o.start(t);
      o.stop(t + dur + 2.2);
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
    g.gain.setTargetAtTime(0.0001, t + 0.005, 0.45);
    o.connect(g).connect(this.bus);
    o.start(t);
    o.stop(t + 1.8);
  }

  private pad(t: number, chord: number[], dur: number) {
    const ctx = this.ctx!;
    for (const m of chord) {
      const o = ctx.createOscillator();
      o.type = "triangle";
      o.frequency.value = mtof(m);
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 720;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.022, t + 0.9);
      g.gain.setValueAtTime(0.022, t + Math.max(0.9, dur));
      g.gain.linearRampToValueAtTime(0.0001, t + dur + 1.2);
      o.connect(lp).connect(g).connect(this.bus);
      o.start(t);
      o.stop(t + dur + 1.4);
    }
  }

  private bass(t: number, midi: number, dur: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = "sine";
    o.frequency.value = mtof(midi);
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 300;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.055, t + 0.05);
    g.gain.setTargetAtTime(0.0001, t + dur, 0.4);
    o.connect(lp).connect(g).connect(this.bus);
    o.start(t);
    o.stop(t + dur + 1.6);
  }
}
