import * as THREE from "three";
import type { Quality } from "./quality";

/**
 * Le Réveil Céleste : quatre anges gardiens aux coins du cadre, leurs trompettes
 * dorées, les ondes lumineuses, le jardin qui fleurit et les feux d'artifice.
 * Tout est procédural (aucun modèle externe) : les anges sont des statues
 * ailées sculptées en géométries Three.js, animées par la chorégraphie GSAP
 * du récit. La fanfare est synthétisée en WebAudio, uniquement sur geste
 * explicite de l'utilisateur.
 */

const TAU = Math.PI * 2;
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const lerp = THREE.MathUtils.lerp;
const damp = THREE.MathUtils.damp;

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

function softDiscTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.35, "rgba(255,255,255,0.55)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function cloudTexture() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 128;
  const g = c.getContext("2d")!;
  const rand = mulberry32(77);
  for (let i = 0; i < 26; i++) {
    const x = 30 + rand() * 196;
    const y = 45 + rand() * 40;
    const r = 16 + rand() * 34;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, "rgba(255,255,255,0.16)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad;
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/* ------------------------------------------------------------------ */
/* Audio céleste : fanfare de trompettes synthétisée, sur geste        */
/* ------------------------------------------------------------------ */
class CelestialAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private comp: DynamicsCompressorNode | null = null;
  private fanfareArmed = false;
  private lastFanfareAt = -10_000;
  private wet: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private muted = false;
  private lastPop = 0;
  private unlockHandler: (() => void) | null = null;

  setMuted(m: boolean) {
    this.muted = m;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(m ? 0 : 1.0, this.ctx.currentTime, 0.1);
    }
  }

  private ensure() {
    if (this.ctx) return;
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctor();
    this.ctx = ctx;
    // Fanfare lancée automatiquement (après le rideau) sans geste encore
    // donné : le navigateur garde le contexte en pause. Le premier clic,
    // toucher ou touche le débloque — les notes programmées démarrent alors.
    if (ctx.state === "suspended") {
      const unlock = () => {
        this.detachUnlock();
        void ctx.resume().catch(() => undefined);
      };
      this.unlockHandler = unlock;
      const opts: AddEventListenerOptions = { passive: true, once: true };
      window.addEventListener("pointerdown", unlock, opts);
      window.addEventListener("touchstart", unlock, opts);
      window.addEventListener("keydown", unlock, opts);
    }
    const comp = ctx.createDynamicsCompressor();
    this.comp = comp;
    comp.threshold.value = -16;
    comp.ratio.value = 4;
    comp.attack.value = 0.01;
    comp.release.value = 0.3;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 1.0;
    comp.connect(this.master);
    // Limiteur final anti-grésillement, après le master
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -3.5;
    limiter.knee.value = 0;
    limiter.ratio.value = 16;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.18;
    this.master.connect(limiter).connect(ctx.destination);
    this.wet = ctx.createGain();
    this.wet.gain.value = 0.5;
    // Réverbération déterministe de cathédrale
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
    this.wet.connect(conv).connect(comp);
    // Petit bruit réutilisé pour les crépitements de feux d'artifice
    const nlen = Math.floor(sr * 0.4);
    this.noiseBuf = ctx.createBuffer(1, nlen, sr);
    const nd = this.noiseBuf.getChannelData(0);
    const nrand = mulberry32(99);
    for (let i = 0; i < nlen; i++) nd[i] = nrand() * 2 - 1;
  }

  private note(freq: number, at: number, dur: number, peak: number) {
    const ctx = this.ctx!;
    const t = ctx.currentTime + at;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.09);
    g.gain.setValueAtTime(peak, t + Math.max(0.09, dur - 0.3));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 2100;
    lp.Q.value = 0.7;
    g.connect(lp);
    lp.connect(this.comp ?? this.master!);
    lp.connect(this.wet!);
    for (const det of [0, 6]) {
      const o = ctx.createOscillator();
      o.type = "sawtooth";
      o.frequency.value = freq;
      o.detune.value = det;
      o.connect(g);
      o.start(t);
      o.stop(t + dur + 0.05);
    }
  }

  /** Fanfare des quatre anges, accordée sur les seuils de la chorégraphie. */
  fanfare() {
    this.ensure();
    const now = performance.now();
    if (now - this.lastFanfareAt < 2500) return; // jamais deux fanfares collées
    this.lastFanfareAt = now;
    const ctx = this.ctx!;
    const schedule = () => {
      if (!this.ctx) return;
      this.fanfareArmed = false;
      // En ré majeur, comme tout le site : l'arpège de la tonique
      const seq: [number, number, number, number][] = [
        [587.33, 0, 1.1, 0.26], // premier appel (ré5)
        [739.99, 1.6, 1.1, 0.26], // deuxième appel (fa dièse5)
        [880.0, 3.2, 1.2, 0.28], // les anges supérieurs (la5)
        [1174.66, 4.8, 1.4, 0.3], // réponse (ré6)
      ];
      for (const [f, at, d, p] of seq) this.note(f, at, d, p);
      // Accord final : les quatre trompettes ensemble, tonique en ré majeur
      for (const f of [587.33, 739.99, 880.0, 1174.66, 1479.98]) this.note(f, 6.6, 3.2, 0.19);
    };
    // Sans geste encore donné, le contexte est en pause : les notes sont
    // programmées au moment du déblocage, jamais avant — la fanfare
    // sonnera dès le premier geste, en entier et dans le bon ordre.
    if (ctx.state === "running") schedule();
    else if (!this.fanfareArmed) {
      this.fanfareArmed = true;
      void ctx.resume().then(schedule).catch(() => {
        this.fanfareArmed = false;
      });
    }
  }

  /** Petit crépitement lorsqu'un feu d'artifice éclate (si l'audio est déjà ouvert). */
  pop() {
    if (!this.ctx || !this.master || this.muted || this.ctx.state !== "running") return;
    const now = performance.now();
    if (now - this.lastPop < 160) return;
    this.lastPop = now;
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 850;
    bp.Q.value = 0.8;
    const g = ctx.createGain();
    const t = ctx.currentTime;
    g.gain.setValueAtTime(0.22, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
    src.connect(bp).connect(g).connect(this.comp ?? this.master);
    src.start(t);
    src.stop(t + 0.35);
  }

  private detachUnlock() {
    if (!this.unlockHandler) return;
    window.removeEventListener("pointerdown", this.unlockHandler);
    window.removeEventListener("touchstart", this.unlockHandler);
    window.removeEventListener("keydown", this.unlockHandler);
    this.unlockHandler = null;
  }

  dispose() {
    this.detachUnlock();
    const c = this.ctx;
    this.ctx = null;
    if (c) void c.close();
  }
}

/* ------------------------------------------------------------------ */
/* Anges gardiens procéduraux                                          */
/* ------------------------------------------------------------------ */
interface AngelRig {
  root: THREE.Group;
  head: THREE.Group;
  wingL: THREE.Group;
  wingR: THREE.Group;
  wingL0: number;
  wingR0: number;
  trumpet: THREE.Group;
  glow: THREE.Sprite;
  sx: number;
  sy: number;
  start: number;
  phase: number;
  prevRaise: number;
  vis: number;
}

const SKINS = [0xf0c8a0, 0xc98e64, 0x8a5a3c, 0xe6b98d];
const HAIRS = [0x6b4423, 0x2e2119, 0xd9b36c, 0x4a3421];
const ROBES = [0xf3ead8, 0xe9dcc0, 0xf6efe0, 0xe7d6b2];

function limb(
  a: THREE.Vector3,
  b: THREE.Vector3,
  r1: number,
  r2: number,
  mat: THREE.Material,
) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r2, r1, len, 10), mat);
  mesh.position.copy(a).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return mesh;
}

function buildAngel(variant: number, softTex: THREE.Texture): AngelRig {
  const robeMat = new THREE.MeshStandardMaterial({
    color: ROBES[variant % ROBES.length],
    roughness: 0.62,
    metalness: 0.06,
    envMapIntensity: 0.7,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xe8b45a,
    roughness: 0.22,
    metalness: 1,
    envMapIntensity: 1.4,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: SKINS[variant % SKINS.length],
    roughness: 0.58,
    metalness: 0,
    envMapIntensity: 0.5,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: HAIRS[variant % HAIRS.length],
    roughness: 0.72,
    metalness: 0.08,
    envMapIntensity: 0.6,
  });
  const wingMat = new THREE.MeshStandardMaterial({
    color: 0xefe6d2,
    roughness: 0.74,
    metalness: 0.04,
    flatShading: true,
    side: THREE.DoubleSide,
    envMapIntensity: 0.7,
  });

  const root = new THREE.Group();

  // Robe fluide, profil en lathe du col à l'ourlet évasé
  const robePts = [
    [0.03, -1.56], [0.58, -1.52], [0.7, -1.18], [0.54, -0.45], [0.4, 0.25],
    [0.35, 0.9], [0.47, 1.42], [0.37, 1.74], [0.17, 1.9],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const robe = new THREE.Mesh(new THREE.LatheGeometry(robePts, 22), robeMat);
  root.add(robe);
  // Ceinture et ourlet dorés
  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.055, 8, 28).rotateX(Math.PI / 2), goldMat);
  belt.position.y = 1.0;
  belt.scale.set(1, 1, 0.82);
  root.add(belt);
  const hem = new THREE.Mesh(new THREE.TorusGeometry(0.66, 0.032, 8, 32).rotateX(Math.PI / 2), goldMat);
  hem.position.y = -1.34;
  root.add(hem);
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.026, 8, 20).rotateX(Math.PI / 2), goldMat);
  collar.position.y = 1.84;
  root.add(collar);

  // Cou et tête
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.115, 0.3, 12), skinMat);
  neck.position.y = 2.0;
  root.add(neck);
  const head = new THREE.Group();
  head.position.y = 2.3;
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.3, 24, 18), skinMat);
  skull.scale.set(0.92, 1.12, 0.98);
  head.add(skull);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), skinMat);
  nose.position.set(0, -0.03, 0.29);
  nose.scale.set(0.8, 1.15, 0.9);
  head.add(nose);
  // Chevelure : calotte, arrière long et chignon selon la variante
  const cap = new THREE.Mesh(
    new THREE.SphereGeometry(0.325, 24, 16, 0, TAU, 0, Math.PI * 0.58),
    hairMat,
  );
  cap.position.set(0, 0.05, -0.045);
  cap.rotation.x = -0.42;
  cap.scale.set(0.98, 1.05, 1.0);
  head.add(cap);
  const hairBack = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.26, 0.85, 12), hairMat);
  hairBack.position.set(0, -0.32, -0.24);
  hairBack.rotation.x = 0.16;
  hairBack.scale.z = 0.72;
  head.add(hairBack);
  if (variant % 2 === 0) {
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 10), hairMat);
    bun.position.set(0, 0.3, -0.26);
    head.add(bun);
  }
  // Diadème doré
  const circlet = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.018, 8, 28).rotateX(Math.PI / 2), goldMat);
  circlet.position.y = 0.17;
  circlet.rotation.x = 0.18;
  head.add(circlet);
  root.add(head);

  // Bras : manches amples jusqu'aux mains qui tiennent la trompette
  const hands: [THREE.Vector3, THREE.Vector3][] = [
    [new THREE.Vector3(-0.56, 1.14, 0.4), new THREE.Vector3(-0.14, 2.0, 1.02)],
    [new THREE.Vector3(0.58, 1.1, 0.56), new THREE.Vector3(0.12, 1.99, 1.46)],
  ];
  for (const [elbow, hand] of hands) {
    const side = Math.sign(elbow.x);
    const shoulder = new THREE.Vector3(side * 0.42, 1.64, 0.08);
    root.add(limb(shoulder, elbow, 0.13, 0.105, robeMat));
    root.add(limb(elbow, hand, 0.105, 0.075, robeMat));
    const h = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 10), skinMat);
    h.position.copy(hand);
    h.scale.set(1, 0.85, 1.15);
    root.add(h);
  }

  // Trompette d'or, pavillon sculptural ouvert vers le centre de la scène
  const trumpet = new THREE.Group();
  trumpet.position.set(0, 1.96, 0.42);
  trumpet.rotation.x = 0.22; // posée, pavillon baissé
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.04, 1.45, 12).rotateX(Math.PI / 2), goldMat);
  tube.position.z = 0.74;
  trumpet.add(tube);
  const mouth = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.03, 0.16, 10).rotateX(Math.PI / 2), goldMat);
  mouth.position.z = -0.02;
  trumpet.add(mouth);
  const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.055, 0.58, 24, 1, true).rotateX(Math.PI / 2), goldMat);
  bell.position.z = 1.68;
  trumpet.add(bell);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.028, 10, 32), goldMat);
  rim.position.z = 1.97;
  trumpet.add(rim);
  for (let i = 0; i < 3; i++) {
    const v = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.24, 10), goldMat);
    v.position.set(0, 0.13, 0.52 + i * 0.24);
    trumpet.add(v);
    const capBtn = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), goldMat);
    capBtn.position.set(0, 0.27, 0.52 + i * 0.24);
    trumpet.add(capBtn);
  }
  const glowMat = new THREE.SpriteMaterial({
    map: softTex,
    color: new THREE.Color(2.2, 1.55, 0.7),
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const glow = new THREE.Sprite(glowMat);
  glow.position.z = 2.05;
  glow.scale.setScalar(0.85);
  glow.renderOrder = 12;
  trumpet.add(glow);
  root.add(trumpet);

  // Ailes : trois rangées de plumes volumiques en éventail
  const featherGeo = new THREE.ConeGeometry(0.17, 1, 6).translate(0, 0.5, 0);
  const makeWing = (side: 1 | -1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.2, 1.86, -0.3);
    pivot.rotation.y = side * 0.36;
    pivot.rotation.z = side * -0.1;
    const rows = [
      { n: 7, len: 2.65, spread: 1.3, y: 0.0, z: -0.12, w: 1.15 },
      { n: 6, len: 1.95, spread: 1.0, y: 0.16, z: -0.03, w: 1.0 },
      { n: 5, len: 1.3, spread: 0.72, y: 0.32, z: 0.07, w: 0.85 },
    ];
    const rand = mulberry32(40 + variant * 7 + (side > 0 ? 3 : 11));
    for (const row of rows) {
      for (let i = 0; i < row.n; i++) {
        const t = row.n === 1 ? 0 : i / (row.n - 1);
        const f = new THREE.Mesh(featherGeo, wingMat);
        const ang = 0.3 + row.spread * t + (rand() - 0.5) * 0.06;
        f.rotation.z = -side * ang;
        f.rotation.y = (rand() - 0.5) * 0.18;
        f.position.set(side * (0.04 + t * 0.22), row.y - t * 0.14, row.z);
        f.scale.set(row.w, row.len * (1 - t * 0.16), 0.36);
        pivot.add(f);
      }
    }
    const shoulderCap = new THREE.Mesh(new THREE.SphereGeometry(0.3, 14, 10), robeMat);
    shoulderCap.scale.set(1.15, 0.7, 0.8);
    pivot.add(shoulderCap);
    root.add(pivot);
    return pivot;
  };
  const wingL = makeWing(-1);
  const wingR = makeWing(1);

  return {
    root,
    head,
    wingL,
    wingR,
    wingL0: wingL.rotation.z,
    wingR0: wingR.rotation.z,
    trumpet,
    glow,
    sx: 0,
    sy: 0,
    start: 0,
    phase: 0,
    prevRaise: 0,
    vis: 1,
  };
}

/* ------------------------------------------------------------------ */
/* Feux d'artifice : un seul Points, des fusées en sprites             */
/* ------------------------------------------------------------------ */
const FIRE_PALETTE: [number, number, number][] = [
  [2.2, 1.6, 0.6], // or
  [1.9, 2.0, 2.2], // argent
  [0.7, 1.5, 2.4], // bleu
  [0.6, 2.2, 2.1], // cyan
  [2.4, 0.9, 1.7], // rose
  [1.6, 1.1, 2.5], // violet
  [0.8, 2.3, 1.3], // émeraude
  [2.5, 0.7, 0.9], // rubis
];

interface Rocket {
  mesh: THREE.Mesh;
  active: boolean;
  vel: THREE.Vector3;
  targetY: number;
  kind: number;
  color: number;
}

interface Wave {
  mesh: THREE.Mesh;
  halo: THREE.Sprite;
  t: number;
  life: number;
  active: boolean;
  dir: THREE.Vector3;
}

interface Flower {
  x: number;
  z: number;
  h: number;
  r: number;
  phase: number;
  threshold: number;
  base: number;
  yaw: number;
}

export interface CelestialHandle {
  group: THREE.Group;
  update: (
    dt: number,
    time: number,
    level: number,
    camera: THREE.Camera,
    look: THREE.Vector3,
    aspect: number,
    focus: number,
    realm?: { nuit: number; jardin: number; ciel: number; merveilles: number },
  ) => void;
  burst: () => void;
  fanfare: () => void;
  setMuted: (m: boolean) => void;
  dispose: () => void;
}

export function createCelestial(quality: Quality, reduced: boolean): CelestialHandle {
  const group = new THREE.Group();
  const rand = mulberry32(20251225);
  const tier = quality.tier;
  const audio = new CelestialAudio();
  const softTex = softDiscTexture();

  /* ---- Anges ---- */
  const slots = [
    { sx: -1, sy: 1, start: 0.02, phase: 0.0 },
    { sx: 1, sy: 1, start: 0.16, phase: 1.9 },
    { sx: -1, sy: -1, start: 0.34, phase: 3.4 },
    { sx: 1, sy: -1, start: 0.36, phase: 5.1 },
  ];
  const angels: AngelRig[] = slots.map((s, i) => {
    const rig = buildAngel(i, softTex);
    rig.sx = s.sx;
    rig.sy = s.sy;
    rig.start = s.start;
    rig.phase = s.phase;
    group.add(rig.root);
    return rig;
  });

  /* ---- Ondes des trompettes ---- */
  const waveGeo = new THREE.TorusGeometry(1, 0.022, 8, 72);
  const waves: Wave[] = [];
  for (let i = 0; i < 12; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(2.0, 1.4, 0.6),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(waveGeo, mat);
    mesh.visible = false;
    mesh.renderOrder = 11;
    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: softTex,
        color: new THREE.Color(1.9, 1.35, 0.6),
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    halo.renderOrder = 11;
    group.add(mesh, halo);
    waves.push({ mesh, halo, t: 0, life: 1, active: false, dir: new THREE.Vector3(0, 0, 1) });
  }

  /* ---- Jardin de fleurs (instancié) ---- */
  const flowerCount = Math.round((tier === "haute" ? 260 : tier === "moyenne" ? 175 : 105) * (reduced ? 0.55 : 1));
  const flowers: Flower[] = [];
  const blossomPalette = ["#e88ca0", "#f3ead8", "#f6c945", "#b48be0", "#d94f70", "#ffffff", "#f2a65a", "#c9a86a"];
  for (let i = 0; i < flowerCount; i++) {
    const a = rand() * TAU;
    const r = 3.3 + Math.pow(rand(), 0.8) * 6.4;
    flowers.push({
      x: Math.cos(a) * r,
      z: Math.sin(a) * r,
      h: 0.34 + rand() * 0.52,
      r: 0.07 + rand() * 0.1,
      phase: rand() * TAU,
      threshold: 0.12 + 0.58 * ((r - 3.3) / 6.4) + rand() * 0.14,
      base: rand() < 0.24 ? 0.16 + rand() * 0.1 : 0,
      yaw: rand() * TAU,
    });
  }
  const stemGeo = new THREE.CylinderGeometry(0.012, 0.02, 1, 5).translate(0, 0.5, 0);
  const leafGeo = new THREE.ConeGeometry(0.09, 0.34, 5).translate(0, 0.17, 0);
  const blossomGeo = new THREE.IcosahedronGeometry(1, 1);
  const centerGeo = new THREE.SphereGeometry(1, 8, 6);
  const stems = new THREE.InstancedMesh(
    stemGeo,
    new THREE.MeshStandardMaterial({ color: 0x2e6b46, roughness: 0.8 }),
    flowerCount,
  );
  const leaves = new THREE.InstancedMesh(
    leafGeo,
    new THREE.MeshStandardMaterial({ color: 0x3d7a52, roughness: 0.75 }),
    flowerCount,
  );
  const blossoms = new THREE.InstancedMesh(
    blossomGeo,
    new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.02, envMapIntensity: 0.7 }),
    flowerCount,
  );
  const centers = new THREE.InstancedMesh(
    centerGeo,
    new THREE.MeshStandardMaterial({
      color: 0xffca55,
      emissive: 0xff9d2e,
      emissiveIntensity: 1.1,
      roughness: 0.4,
    }),
    flowerCount,
  );
  const tmpColor = new THREE.Color();
  flowers.forEach((_f, i) => {
    tmpColor.set(blossomPalette[i % blossomPalette.length]);
    blossoms.setColorAt(i, tmpColor);
  });
  if (blossoms.instanceColor) blossoms.instanceColor.needsUpdate = true;
  for (const im of [stems, leaves, blossoms, centers]) {
    im.frustumCulled = false;
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    group.add(im);
  }

  /* ---- Pétales et poussière d'or en suspension ---- */
  const driftCount = Math.round((tier === "haute" ? 520 : tier === "moyenne" ? 340 : 180) * (reduced ? 0.5 : 1));
  const driftPos = new Float32Array(driftCount * 3);
  const driftCol = new Float32Array(driftCount * 3);
  const driftPhase = new Float32Array(driftCount);
  const driftKind = new Uint8Array(driftCount);
  for (let i = 0; i < driftCount; i++) {
    const petal = rand() < 0.45;
    driftKind[i] = petal ? 1 : 0;
    const a = rand() * TAU;
    const r = petal ? 3 + rand() * 7 : 2 + rand() * 12;
    driftPos[i * 3] = Math.cos(a) * r;
    driftPos[i * 3 + 1] = petal ? 0.3 + rand() * 3.2 : 0.4 + rand() * 8.5;
    driftPos[i * 3 + 2] = Math.sin(a) * r;
    driftPhase[i] = rand() * TAU;
    if (petal) tmpColor.set(rand() < 0.5 ? "#f7c8d8" : "#f3ead8").multiplyScalar(0.85);
    else tmpColor.set(rand() < 0.75 ? "#ffd98a" : "#bcd9ff").multiplyScalar(1.4);
    driftCol[i * 3] = tmpColor.r;
    driftCol[i * 3 + 1] = tmpColor.g;
    driftCol[i * 3 + 2] = tmpColor.b;
  }
  const driftGeo = new THREE.BufferGeometry();
  driftGeo.setAttribute("position", new THREE.BufferAttribute(driftPos, 3).setUsage(THREE.DynamicDrawUsage));
  driftGeo.setAttribute("color", new THREE.BufferAttribute(driftCol, 3));
  const driftMat = new THREE.PointsMaterial({
    size: 0.13,
    map: softTex,
    vertexColors: true,
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });
  const drifters = new THREE.Points(driftGeo, driftMat);
  drifters.frustumCulled = false;
  drifters.renderOrder = 6;
  group.add(drifters);

  /* ---- Nuages célestes ---- */
  const cloudTex = cloudTexture();
  const clouds: { spr: THREE.Sprite; ang: number; rad: number; y: number; speed: number; baseOp: number }[] = [];
  for (let i = 0; i < 12; i++) {
    const mat = new THREE.SpriteMaterial({
      map: cloudTex,
      color: new THREE.Color(0.72, 0.82, 0.98),
      transparent: true,
      opacity: 0.16 + rand() * 0.16,
      depthWrite: false,
      fog: false,
    });
    const spr = new THREE.Sprite(mat);
    const ang = rand() * TAU;
    const rad = 34 + rand() * 24;
    const y = 11 + rand() * 17;
    spr.position.set(Math.cos(ang) * rad, y, Math.sin(ang) * rad);
    spr.scale.set(19 + rand() * 15, 6.5 + rand() * 4.5, 1);
    spr.renderOrder = -6;
    group.add(spr);
    clouds.push({ spr, ang, rad, y, speed: 0.0022 + rand() * 0.003, baseOp: (spr.material as THREE.SpriteMaterial).opacity });
  }

  /* ---- Anneaux de lumière au sol ---- */
  const mkRing = (inner: number, outer: number) => {
    const m = new THREE.Mesh(
      new THREE.RingGeometry(inner, outer, 72).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(1.9, 1.35, 0.55),
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    m.position.y = 0.04;
    m.renderOrder = 3;
    group.add(m);
    return m;
  };
  const groundRing1 = mkRing(0.965, 1.0);
  const groundRing2 = mkRing(0.975, 1.0);

  /* ---- Lumière céleste centrale ---- */
  const heartLight = new THREE.PointLight(0xffd9a0, 0, 70, 1.9);
  heartLight.position.set(0, 6.5, 0);
  group.add(heartLight);

  /* ---- Feux d'artifice ---- */
  const pMax = Math.round((tier === "haute" ? 2600 : tier === "moyenne" ? 1700 : 1000) * (reduced ? 0.55 : 1));
  const pPos = new Float32Array(pMax * 3);
  const pCol = new Float32Array(pMax * 3);
  const pVel = new Float32Array(pMax * 3);
  const pBase = new Float32Array(pMax * 3);
  const pLife = new Float32Array(pMax);
  const pMaxLife = new Float32Array(pMax);
  const pGrav = new Float32Array(pMax);
  const pDrag = new Float32Array(pMax);
  const pPhase = new Float32Array(pMax);
  for (let i = 0; i < pMax; i++) {
    pPos[i * 3 + 1] = -999;
    pPhase[i] = rand() * TAU;
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3).setUsage(THREE.DynamicDrawUsage));
  pGeo.setAttribute("color", new THREE.BufferAttribute(pCol, 3).setUsage(THREE.DynamicDrawUsage));
  const pMat = new THREE.PointsMaterial({
    size: 0.44,
    map: softTex,
    vertexColors: true,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });
  const points = new THREE.Points(pGeo, pMat);
  points.frustumCulled = false;
  points.renderOrder = 8;
  group.add(points);
  let pCursor = 0;

  const rockets: Rocket[] = [];
  const rocketGeo = new THREE.SphereGeometry(0.1, 8, 6);
  for (let i = 0; i < 7; i++) {
    const mesh = new THREE.Mesh(
      rocketGeo,
      new THREE.MeshBasicMaterial({ color: new THREE.Color(2, 1.6, 0.8) }),
    );
    mesh.visible = false;
    group.add(mesh);
    rockets.push({ mesh, active: false, vel: new THREE.Vector3(), targetY: 20, kind: 0, color: 0 });
  }

  function emit(
    x: number, y: number, z: number,
    vx: number, vy: number, vz: number,
    rgb: [number, number, number],
    life: number, grav: number, drag: number,
  ) {
    const i = pCursor;
    pCursor = (pCursor + 1) % pMax;
    pPos[i * 3] = x; pPos[i * 3 + 1] = y; pPos[i * 3 + 2] = z;
    pVel[i * 3] = vx; pVel[i * 3 + 1] = vy; pVel[i * 3 + 2] = vz;
    pBase[i * 3] = rgb[0]; pBase[i * 3 + 1] = rgb[1]; pBase[i * 3 + 2] = rgb[2];
    pLife[i] = life;
    pMaxLife[i] = life;
    pGrav[i] = grav;
    pDrag[i] = drag;
  }

  function emitSparks(origin: THREE.Vector3, dir: THREE.Vector3, rgb: [number, number, number], n: number, speed: number) {
    for (let k = 0; k < n; k++) {
      const vx = dir.x * speed * (0.6 + rand() * 0.7) + (rand() - 0.5) * 1.4;
      const vy = dir.y * speed * (0.6 + rand() * 0.7) + (rand() - 0.3) * 1.4;
      const vz = dir.z * speed * (0.6 + rand() * 0.7) + (rand() - 0.5) * 1.4;
      emit(origin.x, origin.y, origin.z, vx, vy, vz, rgb, 0.7 + rand() * 0.9, 0.7, 1.2);
    }
  }

  function explode(pos: THREE.Vector3, kind: number, colorIdx: number) {
    const base = FIRE_PALETTE[colorIdx % FIRE_PALETTE.length];
    const scale = tier === "legere" ? 0.6 : tier === "moyenne" ? 0.8 : 1;
    const dirRand = () => {
      let x = 0, y = 0, z = 0, l = 0;
      do {
        x = rand() * 2 - 1; y = rand() * 2 - 1; z = rand() * 2 - 1;
        l = x * x + y * y + z * z;
      } while (l > 1 || l < 0.01);
      const inv = 1 / Math.sqrt(l);
      return [x * inv, y * inv, z * inv];
    };
    if (kind === 0) {
      // Sphère rayonnante
      const n = Math.round(190 * scale);
      for (let i = 0; i < n; i++) {
        const d = dirRand();
        const sp = 4.6 + rand() * 3.2;
        emit(pos.x, pos.y, pos.z, d[0] * sp, d[1] * sp, d[2] * sp, base, 1.1 + rand() * 1.1, 1.1, 0.55);
      }
    } else if (kind === 1) {
      // Anneau lumineux dans un plan face au centre
      const nrm = pos.clone().normalize();
      const upRef = Math.abs(nrm.y) < 0.85 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
      const u = new THREE.Vector3().crossVectors(nrm, upRef).normalize();
      const v = new THREE.Vector3().crossVectors(nrm, u);
      const n = Math.round(130 * scale);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + (rand() - 0.5) * 0.05;
        const sp = 5.6 + rand() * 0.8;
        const d = u.clone().multiplyScalar(Math.cos(a)).addScaledVector(v, Math.sin(a));
        emit(pos.x, pos.y, pos.z, d.x * sp, d.y * sp, d.z * sp, base, 1.2 + rand() * 0.9, 0.9, 0.5);
      }
    } else if (kind === 2) {
      // Saule pleureur doré : cascade longue et descendante
      const n = Math.round(230 * scale);
      for (let i = 0; i < n; i++) {
        const d = dirRand();
        const sp = 3.4 + rand() * 3.4;
        emit(pos.x, pos.y, pos.z, d[0] * sp, d[1] * sp - 0.8, d[2] * sp, base, 2.4 + rand() * 1.6, 1.5, 0.35);
      }
    } else if (kind === 3) {
      // Pivoine double : cœur rapide et halo lent
      const n = Math.round(160 * scale);
      for (let i = 0; i < n; i++) {
        const d = dirRand();
        const sp = i % 3 === 0 ? 7 + rand() * 2 : 3.6 + rand() * 2.4;
        emit(pos.x, pos.y, pos.z, d[0] * sp, d[1] * sp, d[2] * sp, base, 1.3 + rand() * 1.3, 1.2, 0.5);
      }
    } else {
      // Comète descendante en gerbe
      const n = Math.round(150 * scale);
      for (let i = 0; i < n; i++) {
        const a = rand() * TAU;
        const tilt = rand() * 0.9;
        const sp = 4 + rand() * 4;
        emit(
          pos.x, pos.y, pos.z,
          Math.cos(a) * Math.sin(tilt) * sp,
          -Math.cos(tilt) * sp - 1,
          Math.sin(a) * Math.sin(tilt) * sp,
          base, 1.8 + rand() * 1.4, 1.6, 0.3,
        );
      }
    }
    audio.pop();
  }

  function burst(count = 1) {
    for (let c = 0; c < count; c++) {
      const r = rockets.find((x) => !x.active);
      if (!r) return;
      const a = rand() * TAU;
      const rad = 17 + rand() * 15;
      r.mesh.position.set(Math.cos(a) * rad, 0.6, Math.sin(a) * rad);
      r.vel.set(-Math.cos(a) * rad * 0.05, 15 + rand() * 6, -Math.sin(a) * rad * 0.05);
      r.targetY = 15 + rand() * 13;
      r.kind = Math.floor(rand() * 5);
      r.color = Math.floor(rand() * FIRE_PALETTE.length);
      (r.mesh.material as THREE.MeshBasicMaterial).color.setRGB(
        FIRE_PALETTE[r.color][0],
        FIRE_PALETTE[r.color][1],
        FIRE_PALETTE[r.color][2],
      );
      r.active = true;
      r.mesh.visible = true;
    }
  }

  /* ---- Objets temporaires réutilisés ---- */
  const dummy = new THREE.Object3D();
  const tmpV = new THREE.Vector3();
  const tmpV2 = new THREE.Vector3();
  const tmpTarget = new THREE.Vector3();
  let level = 0;
  let autoTimer = 0;

  function spawnWave(angel: AngelRig) {
    const w = waves.find((x) => !x.active) ?? waves[0];
    angel.glow.getWorldPosition(tmpV);
    tmpTarget.set(0, 2.4, 0);
    w.dir.subVectors(tmpTarget, tmpV).normalize();
    w.mesh.position.copy(tmpV);
    w.mesh.lookAt(tmpV2.copy(tmpV).add(w.dir));
    w.halo.position.copy(tmpV);
    w.t = 0;
    w.life = 1.6;
    w.active = true;
    w.mesh.visible = true;
    w.halo.visible = true;
    emitSparks(tmpV, w.dir, [2.1, 1.5, 0.65], 10, 2.2);
  }

  function updateGarden(time: number, jardin = 0) {
    const swayAmp = reduced ? 0.02 : 0.05;
    for (let i = 0; i < flowers.length; i++) {
      const f = flowers[i];
      const grown = Math.max(f.base, smooth(f.threshold, f.threshold + 0.24, level + jardin * 0.85));
      const g = grown <= 0.001 ? 0.0001 : grown;
      const bend = Math.sin(time * 1.25 + f.phase) * swayAmp * grown;
      const topX = f.x + bend * f.h * g;
      const topZ = f.z + Math.cos(time * 0.9 + f.phase) * swayAmp * 0.6 * f.h * g;
      // Tige
      dummy.position.set(0, 0, 0); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1);
      dummy.position.set(f.x, 0, f.z);
      dummy.rotation.set(0, 0, -bend * 0.6);
      dummy.scale.set(1, Math.max(0.001, f.h * g), 1);
      dummy.updateMatrix();
      stems.setMatrixAt(i, dummy.matrix);
      // Feuille
      dummy.position.set(0, 0, 0); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1);
      dummy.position.set(f.x, f.h * g * 0.45, f.z);
      dummy.rotation.set(0.65, f.yaw, 0.35);
      dummy.scale.set(1, Math.max(0.001, g), 0.45);
      dummy.updateMatrix();
      leaves.setMatrixAt(i, dummy.matrix);
      // Bouton floral
      dummy.position.set(0, 0, 0); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1);
      dummy.position.set(topX, f.h * g + f.r * 0.35, topZ);
      dummy.rotation.set(0, f.yaw + time * 0.05 * grown, 0);
      const bloom = 0.55 + 0.45 * grown;
      dummy.scale.set(f.r * bloom, f.r * 0.68 * bloom, f.r * bloom);
      dummy.updateMatrix();
      blossoms.setMatrixAt(i, dummy.matrix);
      // Cœur doré
      dummy.position.set(0, 0, 0); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1);
      dummy.position.set(topX, f.h * g + f.r * 0.62, topZ);
      dummy.scale.setScalar(Math.max(0.001, f.r * 0.36 * grown));
      dummy.updateMatrix();
      centers.setMatrixAt(i, dummy.matrix);
    }
    stems.instanceMatrix.needsUpdate = true;
    leaves.instanceMatrix.needsUpdate = true;
    blossoms.instanceMatrix.needsUpdate = true;
    centers.instanceMatrix.needsUpdate = true;
  }

  function updateFireworks(dt: number, time: number) {
    // Fusées
    for (const r of rockets) {
      if (!r.active) continue;
      r.vel.y -= 2.3 * dt;
      r.mesh.position.addScaledVector(r.vel, dt);
      const rgb = FIRE_PALETTE[r.color];
      for (let k = 0; k < 2; k++) {
        emit(
          r.mesh.position.x, r.mesh.position.y, r.mesh.position.z,
          (rand() - 0.5) * 0.8, -1.5 - rand(), (rand() - 0.5) * 0.8,
          rgb, 0.35 + rand() * 0.3, 0.4, 1,
        );
      }
      if (r.mesh.position.y >= r.targetY || r.vel.y < 1.5) {
        explode(r.mesh.position, r.kind, r.color);
        r.active = false;
        r.mesh.visible = false;
      }
    }
    // Particules
    for (let i = 0; i < pMax; i++) {
      if (pLife[i] <= 0) continue;
      pLife[i] -= dt;
      const i3 = i * 3;
      if (pLife[i] <= 0) {
        pCol[i3] = pCol[i3 + 1] = pCol[i3 + 2] = 0;
        pPos[i3 + 1] = -999;
        continue;
      }
      const dragF = Math.max(0, 1 - pDrag[i] * dt);
      pVel[i3] *= dragF;
      pVel[i3 + 2] *= dragF;
      pVel[i3 + 1] = pVel[i3 + 1] * dragF - pGrav[i] * dt;
      pPos[i3] += pVel[i3] * dt;
      pPos[i3 + 1] += pVel[i3 + 1] * dt;
      pPos[i3 + 2] += pVel[i3 + 2] * dt;
      const fade = Math.min(1, pLife[i] / (pMaxLife[i] * 0.45));
      const tw = 0.8 + 0.2 * Math.sin(time * 22 + pPhase[i]);
      const f = fade * tw;
      pCol[i3] = pBase[i3] * f;
      pCol[i3 + 1] = pBase[i3 + 1] * f;
      pCol[i3 + 2] = pBase[i3 + 2] * f;
    }
    pGeo.attributes.position.needsUpdate = true;
    pGeo.attributes.color.needsUpdate = true;
  }

  function update(dt: number, time: number, targetLevel: number, camera: THREE.Camera, look: THREE.Vector3, aspect: number, focus: number, realm?: { nuit: number; jardin: number; ciel: number; merveilles: number }) {
    level = damp(level, targetLevel, 3.2, Math.max(dt, 0.001));
    const jw = realm?.jardin ?? 0;
    const cw = realm?.ciel ?? 0;
    const mw = realm?.merveilles ?? 0;
    const cam = camera as THREE.PerspectiveCamera;
    cam.updateMatrixWorld();
    const e = cam.matrixWorld.elements;
    const dist = Math.max(4, cam.position.distanceTo(look));
    const portrait = aspect < 0.9;
    const focusFade = 1 - focus * 0.88;

    tmpTarget.set(0, Math.min(6.5, Math.max(2.2, look.y * 0.55 + 1.4)), 0);

    for (const angel of angels) {
      // Présence : les anges s'effacent doucement pendant les gros plans
      const wantVis = focusFade * (dist < 9 ? 0.35 : 1);
      angel.vis = damp(angel.vis, wantVis, 4, dt);
      angel.root.visible = angel.vis > 0.04;

      const baseScale =
        THREE.MathUtils.clamp(dist / 19, 0.6, 1.22) *
        (portrait ? 0.6 : 0.68) *
        (0.55 + 0.45 * angel.vis);

      // Cadre commun aux quatre anges : la marge est calculée au bord de leurs
      // ailes, à la profondeur réelle des anges, pour qu'aucune aile ne soit
      // coupée au hasard sur mobile, tablette ou grand écran.
      const depth = dist + 2.2;
      const halfHD = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2) * depth;
      const halfWD = Math.max(1.2, halfHD * aspect);
      const wingHalf = 2.75 * baseScale;
      const fadeOut = 1 + (1 - angel.vis) * 0.3;
      let xOff = halfWD * (portrait ? 0.86 : 0.8) * fadeOut;
      let yOff = halfHD * 0.62 * fadeOut;
      xOff = Math.min(xOff, Math.max(0, halfWD - wingHalf * 1.03));
      if (angel.sy > 0) {
        yOff = Math.min(yOff, Math.max(0, halfHD * 0.99 - 3.15 * baseScale));
      }
      tmpV.set(look.x, look.y, look.z);
      // avant (e[8..10] est l'axe arrière de la caméra) de 2.2 unités au delà du sujet
      tmpV.x -= e[8] * 2.2; tmpV.y -= e[9] * 2.2; tmpV.z -= e[10] * 2.2;
      tmpV.x += e[0] * angel.sx * xOff + e[4] * angel.sy * yOff;
      tmpV.y += e[1] * angel.sx * xOff + e[5] * angel.sy * yOff;
      tmpV.z += e[2] * angel.sx * xOff + e[6] * angel.sy * yOff;
      tmpV.y += Math.sin(time * 0.8 + angel.phase) * 0.06;
      if (angel.sy < 0) {
        // Les anges inférieurs flottent juste au-dessus du jardin, jamais sous le sol
        tmpV.y = Math.max(tmpV.y, 1.62 * baseScale + 0.12);
      }
      angel.root.position.copy(tmpV);
      angel.root.scale.setScalar(baseScale);
      angel.root.lookAt(tmpTarget);
      angel.root.rotateY(Math.sin(time * 0.21 + angel.phase) * 0.045);

      // Chorégraphie : chaque ange relève sa trompette à son tour
      const raise = smooth(angel.start, angel.start + 0.2, level);
      if (angel.prevRaise < 0.55 && raise >= 0.55) spawnWave(angel);
      angel.prevRaise = raise;

      // Souffle : tête, ailes et instrument accompagnent l'effort
      const breath = Math.sin(time * 1.05 + angel.phase) * (reduced ? 0.3 : 1);
      angel.head.rotation.y = Math.sin(time * 0.23 + angel.phase) * 0.13 * (1 - raise * 0.75);
      angel.head.rotation.x = -0.04 - raise * 0.16 + breath * 0.012;
      angel.root.scale.x = baseScale * (1 + breath * 0.012);
      angel.root.scale.z = baseScale * (1 + breath * 0.012);
      const flap = (reduced ? 0.35 : 1) * (Math.sin(time * 0.85 + angel.phase) * 0.028 + raise * 0.1);
      angel.wingL.rotation.z = angel.wingL0 - flap;
      angel.wingR.rotation.z = angel.wingR0 + flap;
      angel.wingL.rotation.y = -0.36 + Math.sin(time * 0.6 + angel.phase) * 0.02;
      angel.wingR.rotation.y = 0.36 - Math.sin(time * 0.6 + angel.phase + 1) * 0.02;
      angel.trumpet.rotation.x = lerp(0.22, -0.04, raise);
      angel.trumpet.position.y = lerp(1.94, 2.1, raise);
      const glowPulse = level > 0.7 ? 0.75 + 0.25 * Math.sin(time * 7 + angel.phase) : 1;
      (angel.glow.material as THREE.SpriteMaterial).opacity = raise * 0.55 * glowPulse * angel.vis;
      const gs = 0.7 + raise * 0.5;
      angel.glow.scale.set(gs, gs, 1);
    }

    // Ondes lumineuses
    for (const w of waves) {
      if (!w.active) continue;
      w.t += dt;
      const k = w.t / w.life;
      if (k >= 1) {
        w.active = false;
        w.mesh.visible = false;
        w.halo.visible = false;
        continue;
      }
      const r = 0.35 + k * 6.4;
      w.mesh.scale.set(r, r, r);
      w.mesh.position.addScaledVector(w.dir, dt * 4.2);
      (w.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.8;
      w.halo.position.copy(w.mesh.position);
      const hs = 1 + k * 2.4;
      w.halo.scale.set(hs, hs, 1);
      (w.halo.material as THREE.SpriteMaterial).opacity = (1 - k) * 0.5;
    }

    updateGarden(time, jw);

    // Dérive des pétales et de la poussière d'or
    const driftPosAttr = driftGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < driftCount; i++) {
      const i3 = i * 3;
      const ph = driftPhase[i];
      const petal = driftKind[i] === 1;
      driftPos[i3] += Math.sin(time * 0.5 + ph) * dt * (petal ? 0.22 : 0.12);
      driftPos[i3 + 2] += Math.cos(time * 0.42 + ph) * dt * 0.18;
      driftPos[i3 + 1] += dt * (petal ? 0.16 + level * 0.3 + jw * 0.35 : 0.08 + level * 0.14) * (reduced ? 0.4 : 1);
      if (driftPos[i3 + 1] > (petal ? 4.6 : 9.5)) driftPos[i3 + 1] = 0.25;
    }
    driftPosAttr.needsUpdate = true;
    driftMat.opacity = Math.min(0.95, 0.32 + level * 0.5 * focusFade + jw * 0.18);

    // Nuages à la dérive lente
    for (const cl of clouds) {
      cl.ang += dt * cl.speed * (1 + cw * 0.6);
      (cl.spr.material as THREE.SpriteMaterial).opacity = Math.min(0.78, cl.baseOp + cw * 0.34 + level * 0.06);
      cl.spr.position.set(Math.cos(cl.ang) * cl.rad, cl.y, Math.sin(cl.ang) * cl.rad);
    }

    // Anneaux au sol et lumière du cœur
    const pulse = 0.5 + 0.5 * Math.sin(time * 1.6);
    groundRing1.scale.setScalar(0.6 + level * 9.2);
    (groundRing1.material as THREE.MeshBasicMaterial).opacity = level * 0.32 * (0.75 + pulse * 0.25);
    groundRing2.scale.setScalar(0.6 + Math.max(0, level - 0.18) * 7.4);
    (groundRing2.material as THREE.MeshBasicMaterial).opacity = Math.max(0, level - 0.18) * 0.4;
    heartLight.intensity = level * 95 * (0.94 + 0.06 * Math.sin(time * 2.2));

    // Feux d'artifice automatiques quand le paradis est éveillé
    if ((level > 0.6 || mw > 0.4) && !reduced && focusFade > 0.25) {
      autoTimer -= dt;
      if (autoTimer <= 0) {
        burst();
        autoTimer = Math.max(0.9, 2.6 - level * 1.5 - mw * 1.4 + rand() * 1.6);
      }
    }

    updateFireworks(dt, time);
  }

  return {
    group,
    update,
    burst: () => burst(1),
    fanfare: () => audio.fanfare(),
    setMuted: (m: boolean) => audio.setMuted(m),
    dispose: () => audio.dispose(),
  };
}
