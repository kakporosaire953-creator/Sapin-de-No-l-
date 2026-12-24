/**
 * Musique d'AETHER : fond ambiant « Gloria in excelsis Deo ».
 *
 * Arrangement ambiant original, synthétisé en WebAudio, dans l'esprit du
 * « Gloria » RV 589 d'Antonio Vivaldi (composition du domaine public) :
 * solennité baroque en ré majeur, cordes et chœur éthérés, continuo en
 * arpèges et appels de trompettes mesurés. Aucun enregistrement tiers n'est
 * repris — ni copie d'une interprétation existante — tout est joué par le
 * navigateur, en accordage exact à 440 Hz, au tempo fixe, sans hasard.
 *
 * La boucle de seize mesures se termine sur la dominante : quand elle
 * arrive à son terme, elle reprend automatiquement au ritornello, en
 * fondu de grille, sans jamais s'arrêter tant que le son est actif.
 *
 * `playOpeningCeremony()` joue la séquence du lever de rideau :
 * applaudissements de la salle et douce mélodie des cieux, pendant que les
 * anges sonnent leur fanfare — le fond ambiant du Gloria démarre ensuite.
 * Si le navigateur exige encore un geste, la cérémonie attend et sera
 * jouée dès le déblocage (dans un délai raisonnable), jamais en retard.
 */

type Ev = { beat: number; kind: 0 | 1 | 2 | 3 | 4 | 5; midi: number; dur: number; chord?: number[]; vel: number };
type Bar = { chord: number[]; root: number };

const D = { chord: [57, 62, 66], root: 38 };
const BM = { chord: [59, 62, 66], root: 47 };
const G = { chord: [55, 59, 62], root: 43 };
const EM = { chord: [55, 59, 64], root: 40 };
const A = { chord: [57, 61, 64], root: 45 };

/** Progression du Gloria ambiant : seize mesures, retour à la dominante pour boucler. */
const BARS: Bar[] = [
  D, D, BM, G,
  D, A, D, G,
  EM, A, D, BM,
  G, EM, A, A,
];

/** Mélodie céleste (chœur) en ré majeur. [midi, durée en temps], mesure à 4 temps. */
const MELODY: [number, number][][] = [
  [[66, 1], [69, 1], [74, 2]],
  [[73, 1], [69, 1], [66, 2]],
  [[66, 1], [69, 1], [71, 2]],
  [[74, 1], [71, 1], [67, 2]],
  [[74, 1], [78, 1], [76, 2]],
  [[73, 2], [69, 2]],
  [[69, 1], [66, 1], [69, 2]],
  [[71, 1], [74, 1], [79, 2]],
  [[76, 1], [71, 1], [67, 2]],
  [[69, 1], [73, 1], [76, 2]],
  [[74, 2], [69, 2]],
  [[71, 1], [69, 1], [66, 2]],
  [[67, 1], [71, 1], [74, 2]],
  [[71, 2], [67, 2]],
  [[73, 1], [76, 2], [74, 1]],
  [[73, 1], [69, 2], [66, 1]],
];

/** Appels de trompettes du ritornello, par mesure : [midi, temps dans la mesure, durée]. */
const TRUMPETS: Record<number, [number, number, number][]> = {
  0: [[69, 0, 0.45], [74, 0.5, 0.45], [78, 1, 0.6]],
  4: [[74, 0, 0.7], [78, 1, 0.7], [76, 2, 0.7], [74, 3, 0.7]],
  10: [[69, 0, 0.6], [74, 1, 0.6], [78, 2, 0.9]],
  14: [[76, 0, 0.6], [73, 1, 0.6], [69, 2, 1.2]],
};

const LOOP = BARS.length * 4; // 16 mesures à 4 temps

const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

/** Petit générateur déterministe (réverbération et applaudissements, jamais de hasard audible). */
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 7), a | 61) ^ a;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class AetherMusic {
  private ctx: AudioContext | null = null;
  private bus!: GainNode;
  private master!: GainNode;
  private noiseBuf: AudioBuffer | null = null;
  private timer: number | null = null;
  private fade: number | null = null;
  private playing = false;
  private events: Ev[] = [];
  private nextBeat = 0;
  private nextTime = 0;
  private ceremonyPending = false;
  private ceremonyAt = 0;
  private lastCeremonyAt = -10_000;
  private readonly spb = 60 / 74; // tempo ambiant posé, jamais précipité

  constructor() {
    for (let bar = 0; bar < BARS.length; bar++) {
      const at = bar * 4;
      const { chord, root } = BARS[bar];
      // Nappe de cordes et basse continue
      this.events.push({ beat: at, kind: 1, midi: 0, dur: 4, chord, vel: 0.038 });
      this.events.push({ beat: at, kind: 2, midi: root, dur: 4, vel: 0.072 });
      // Continuo en arpèges : la pulsation baroque, très douce
      const arp = [0, 1, 2, 1, 0, 1, 2, 1];
      for (let step = 0; step < 8; step++) {
        this.events.push({
          beat: at + step * 0.5,
          kind: 5,
          midi: chord[arp[step]] + 12,
          dur: 0.5,
          vel: step % 2 === 0 ? 0.026 : 0.018,
        });
      }
      // Mélodie des cieux
      let acc = 0;
      for (const [midi, beats] of MELODY[bar]) {
        const vel = beats >= 2 ? 0.15 : 0.13;
        this.events.push({ beat: at + acc, kind: 0, midi, dur: beats, vel });
        acc += beats;
      }
      // Appels de trompettes du ritornello, discrets dans le fond ambiant
      for (const [midi, off, dur] of TRUMPETS[bar] ?? []) {
        this.events.push({ beat: at + off, kind: 4, midi, dur, vel: 0.075 });
      }
      // Étincelles de cloches aux respirations de la phrase
      if (bar === 7) this.events.push({ beat: at, kind: 3, midi: 86, dur: 1, vel: 0.014 });
      if (bar === 11) this.events.push({ beat: at + 2, kind: 3, midi: 90, dur: 1, vel: 0.012 });
      if (bar === 15) this.events.push({ beat: at, kind: 3, midi: 86, dur: 1, vel: 0.014 });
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
    comp.knee.value = 18;
    comp.ratio.value = 3.5;
    comp.attack.value = 0.01;
    comp.release.value = 0.25;
    this.master = ctx.createGain();
    this.master.gain.value = 0.0001;
    this.bus.connect(comp).connect(this.master);
    // Limiteur final : plafond à -3,5 dB — fort mais sans écrêtage,
    // donc plus de grésillement même à pleine puissance
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -3.5;
    limiter.knee.value = 0;
    limiter.ratio.value = 16;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.18;
    this.master.connect(limiter).connect(ctx.destination);
    // Réverbération douce de cathédrale, mix bas pour garder un son net
    const sr = ctx.sampleRate;
    const len = Math.floor(sr * 2.6);
    const buf = ctx.createBuffer(2, len, sr);
    const rand = mulberry32(20251225);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (rand() * 2 - 1) * Math.pow(1 - i / len, 2.2);
    }
    const conv = ctx.createConvolver();
    conv.buffer = buf;
    const send = ctx.createGain();
    send.gain.value = 0.3;
    this.bus.connect(send).connect(conv).connect(this.master);
    // Bruit blanc réutilisé pour les applaudissements (déterministe)
    const nlen = Math.floor(sr * 1);
    this.noiseBuf = ctx.createBuffer(1, nlen, sr);
    const nd = this.noiseBuf.getChannelData(0);
    const nrand = mulberry32(7);
    for (let i = 0; i < nlen; i++) nd[i] = nrand() * 2 - 1;
  }

  /** Le planificateur tourne-t-il (même si le contexte attend encore un geste) ? */
  get isPlaying() {
    return this.playing;
  }

  /** Le contexte audio est-il encore suspendu par le navigateur ? */
  get isSuspended() {
    return this.ctx?.state === "suspended";
  }

  /** À appeler depuis un geste utilisateur (clic sur « Lecture automatique »).
      `delay` retarde le démarrage du fond ambiant (temps audio) : au lever
      de rideau, les anges sonnent d'abord, le Gloria suit après. */
  start(delay = 0) {
    this.ensure();
    const ctx = this.ctx!;
    if (this.fade !== null) {
      window.clearTimeout(this.fade);
      this.fade = null;
    }
    // Dès que le navigateur débloque le contexte, une cérémonie d'ouverture
    // mise en attente est jouée aussitôt (si elle est encore fraîche).
    void ctx.resume().then(() => this.flushCeremony()).catch(() => undefined);
    // Déjà en lecture sans délai demandé : rien à faire. Avec un délai
    // (lever de rideau), on repart de zéro après les anges, même si un
    // défilement avait lancé le Gloria un instant plus tôt.
    if (this.playing && delay <= 0) return;
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
    this.playing = true;
    this.nextBeat = 0;
    this.nextTime = ctx.currentTime + 0.15 + delay;
    const g = this.master.gain;
    const t = ctx.currentTime;
    g.cancelScheduledValues(t);
    g.setValueAtTime(Math.max(g.value, 0.0001), t);
    g.linearRampToValueAtTime(1.05, t + delay + 1.6);
    this.timer = window.setInterval(() => this.schedule(), 25);
    this.schedule();
  }

  stop() {
    this.ceremonyPending = false;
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
      if (!this.playing && this.ctx === ctx) void ctx.suspend().catch(() => undefined);
    }, 1500);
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

  /**
   * Cérémonie du lever de rideau : applaudissements, fanfare de trompettes
   * puis douce mélodie des cieux, pendant que le Gloria ambiant continue
   * en dessous. Si l'audio est encore bloqué, elle attend le premier geste.
   */
  playOpeningCeremony() {
    try {
      this.ensure();
      const ctx = this.ctx!;
      const now = performance.now();
      if (now - this.lastCeremonyAt < 2500) return; // jamais deux cérémonies collées
      this.lastCeremonyAt = now;
      if (ctx.state !== "running") {
        this.ceremonyPending = true;
        this.ceremonyAt = now;
        void ctx.resume().then(() => this.flushCeremony()).catch(() => undefined);
        return;
      }
      this.scheduleCeremony(ctx.currentTime + 0.05);
    } catch {
      /* le rideau s'ouvre dans tous les cas */
    }
  }

  private flushCeremony() {
    if (!this.ceremonyPending || !this.ctx || this.ctx.state !== "running") return;
    this.ceremonyPending = false;
    // Si le visiteur n'a rien activé pendant vingt secondes, la cérémonie
    // appartient au passé : on ne la rejoue pas en retard, le Gloria suffit.
    if (performance.now() - this.ceremonyAt > 20_000) return;
    this.scheduleCeremony(this.ctx.currentTime + 0.05);
  }

  private scheduleCeremony(startT: number) {
    const ctx = this.ctx!;
    // Bus de cérémonie : enveloppe propre, le fond ambiant s'efface dessous
    const cg = ctx.createGain();
    cg.gain.setValueAtTime(0.0001, startT);
    cg.gain.exponentialRampToValueAtTime(1.35, startT + 0.08);
    cg.gain.setValueAtTime(1.35, startT + 5.4);
    cg.gain.exponentialRampToValueAtTime(0.0001, startT + 6.6);
    cg.connect(this.bus);
    if (this.playing) {
      const bg = this.bus.gain;
      bg.cancelScheduledValues(startT);
      bg.setValueAtTime(bg.value, startT);
      bg.linearRampToValueAtTime(0.6, startT + 0.25);
      bg.linearRampToValueAtTime(0.9, startT + 5.2);
    }

    // — Applaudissements de la salle, montants puis s'apaisant (déterministes)
    const rand = mulberry32(20251224);
    for (let i = 0; i < 150; i++) {
      const at = startT + 0.03 + Math.pow(rand(), 0.85) * 4.6;
      const swell = Math.pow(Math.sin(Math.PI * Math.min(1, (at - startT) / 4.9)), 0.8);
      const peak = (0.035 + rand() * 0.085) * swell;
      if (peak < 0.008) continue;
      this.clap(at, peak, 1050 + rand() * 1700, 0.85 + rand() * 0.4, cg);
    }
    for (let i = 0; i < 12; i++) {
      const at = startT + rand() * 4.2;
      this.clap(at, 0.05 + rand() * 0.04, 260 + rand() * 160, 0.7 + rand() * 0.2, cg);
    }

    // (Les trompettes sont celles des anges : fanfare céleste, à l'ouverture.)

    // — Douce mélodie des cieux qui traverse l'appel des anges
    const melody: [number, number, number, number][] = [
      [78, 1.2, 1.0, 0.1],
      [76, 2.25, 0.9, 0.095],
      [74, 3.2, 1.4, 0.1],
      [73, 4.7, 1.2, 0.09],
      [74, 5.95, 1.8, 0.095],
    ];
    for (const [midi, off, dur, vel] of melody) this.choir(startT + off, midi, dur, vel, cg);

    // — Quelques cloches lointaines
    this.bell(startT + 1.5, 86, 0.05, cg);
    this.bell(startT + 3.4, 90, 0.04, cg);
    this.bell(startT + 5.2, 86, 0.045, cg);
  }

  /** Planificateur à anticipation, grille en croches : chaque note à l'heure exacte. */
  private schedule() {
    const ctx = this.ctx!;
    const horizon = ctx.currentTime + 0.15;
    while (this.nextTime < horizon) {
      const beat = this.nextBeat % LOOP; // la boucle reprend toute seule, sans fin
      for (const e of this.events) {
        if (e.beat !== beat) continue;
        if (e.kind === 0) this.choir(this.nextTime, e.midi, e.dur * this.spb, e.vel);
        else if (e.kind === 3) this.bell(this.nextTime, e.midi, e.vel);
        else if (e.kind === 1) this.pad(this.nextTime, e.chord!, e.dur * this.spb, e.vel);
        else if (e.kind === 4) this.trumpet(this.nextTime, e.midi, e.dur * this.spb, e.vel);
        else if (e.kind === 5) this.pluck(this.nextTime, e.midi, e.vel);
        else this.bass(this.nextTime, e.midi, e.dur * this.spb, e.vel);
      }
      this.nextBeat += 0.5;
      this.nextTime += this.spb / 2;
    }
  }

  /** Voix de chœur éthérée : deux fondamentales légèrement désaccordées, attaque douce. */
  private choir(t: number, midi: number, dur: number, vel: number, dest?: AudioNode) {
    const ctx = this.ctx!;
    const out = dest ?? this.bus;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vel, t + 0.12);
    g.gain.setValueAtTime(vel, t + Math.max(0.12, dur));
    g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.55);
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 1700;
    g.connect(lp).connect(out);
    for (const cents of [-4, 4]) {
      const o = ctx.createOscillator();
      o.type = "triangle";
      o.frequency.value = mtof(midi);
      o.detune.value = cents;
      o.connect(g);
      o.start(t);
      o.stop(t + dur + 0.8);
    }
  }

  /** Trompette synthétisée : double dentée, attaque franche mais jamais criarde. */
  private trumpet(t: number, midi: number, dur: number, vel: number, dest?: AudioNode) {
    const ctx = this.ctx!;
    const out = dest ?? this.bus;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vel, t + 0.05);
    g.gain.setValueAtTime(vel, t + Math.max(0.05, dur - 0.1));
    g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.08);
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 2100;
    lp.Q.value = 0.7;
    g.connect(lp).connect(out);
    for (const det of [0, 6]) {
      const o = ctx.createOscillator();
      o.type = "sawtooth";
      o.frequency.value = mtof(midi);
      o.detune.value = det;
      o.connect(g);
      o.start(t);
      o.stop(t + dur + 0.2);
    }
  }

  /** Arpège de continuo : pincé court et rond. */
  private pluck(t: number, midi: number, vel: number) {
    const ctx = this.ctx!;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vel, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 2400;
    g.connect(lp).connect(this.bus);
    const o = ctx.createOscillator();
    o.type = "triangle";
    o.frequency.value = mtof(midi);
    o.connect(g);
    o.start(t);
    o.stop(t + 0.45);
    const o2 = ctx.createOscillator();
    o2.type = "sine";
    o2.frequency.value = mtof(midi) * 2;
    const g2 = ctx.createGain();
    g2.gain.value = 0.35;
    o2.connect(g2).connect(g);
    o2.start(t);
    o2.stop(t + 0.45);
  }

  private bell(t: number, midi: number, vel: number, dest?: AudioNode) {
    const ctx = this.ctx!;
    const out = dest ?? this.bus;
    const o = ctx.createOscillator();
    o.type = "sine";
    o.frequency.value = mtof(midi);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vel, t + 0.005);
    g.gain.setTargetAtTime(0.0001, t + 0.005, 0.45);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + 1.8);
  }

  /** Une frappe d'applaudissement : court bruit filtré, jamais agressif. */
  private clap(t: number, peak: number, freq: number, rate: number, dest: AudioNode) {
    const ctx = this.ctx!;
    if (!this.noiseBuf) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.playbackRate.value = rate;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = freq;
    bp.Q.value = 1.1;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    src.connect(bp).connect(g).connect(dest);
    src.start(t);
    src.stop(t + 0.12);
  }

  private pad(t: number, chord: number[], dur: number, vel: number) {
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
      g.gain.linearRampToValueAtTime(vel, t + 0.9);
      g.gain.setValueAtTime(vel, t + Math.max(0.9, dur));
      g.gain.linearRampToValueAtTime(0.0001, t + dur + 1.2);
      o.connect(lp).connect(g).connect(this.bus);
      o.start(t);
      o.stop(t + dur + 1.4);
    }
  }

  private bass(t: number, midi: number, dur: number, vel: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = "sine";
    o.frequency.value = mtof(midi);
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 300;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vel, t + 0.05);
    g.gain.setTargetAtTime(0.0001, t + dur, 0.4);
    o.connect(lp).connect(g).connect(this.bus);
    o.start(t);
    o.stop(t + dur + 1.6);
  }
}
