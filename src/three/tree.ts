import * as THREE from "three";
import { DIM } from "./state";
import type { Quality } from "./quality";

/* ------------------------------------------------------------------ */
/* Aléa reproductible                                                   */
/* ------------------------------------------------------------------ */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const clamp = THREE.MathUtils.clamp;
export const lerp = THREE.MathUtils.lerp;
export const smooth = THREE.MathUtils.smoothstep;

export interface Branch {
  k: number; // hauteur normalisée
  azimuth: number;
  length: number;
  points: THREE.Vector3[];
}

export interface Sprig {
  pos: THREE.Vector3;
  dir: THREE.Vector3;
  up: THREE.Vector3;
  scale: number;
  tip: number; // 0 intérieur → 1 pointe
  k: number;
}

export interface Lamp {
  pos: THREE.Vector3;
  color: THREE.Color;
  phase: number;
  size: number;
}

export interface TreeData {
  branches: Branch[];
  sprigs: Sprig[];
  lamps: Lamp[];
  garlands: THREE.Vector3[][];
  beads: THREE.Vector3[];
  surface: (theta: number, y: number) => number;
}

const TAU = Math.PI * 2;

/** Silhouette idéale : conique, légèrement galbée, pointe élancée. */
export function profile(y: number) {
  const k = clamp((y - DIM.foliageBottom) / (DIM.foliageTop - DIM.foliageBottom), 0, 1);
  // Ondulation douce : la silhouette n'est jamais un cône parfait
  const wobble = 1 + 0.028 * Math.sin(y * 1.9 + 0.8) * (1 - k * 0.6);
  return (DIM.radius * Math.pow(1 - k, 0.92) + 0.1) * wobble;
}

function growBranches(rand: () => number): Branch[] {
  const out: Branch[] = [];
  let y = DIM.foliageBottom + 0.1;
  let whorl = 0;
  while (y < DIM.foliageTop - 0.12) {
    const k = (y - DIM.foliageBottom) / (DIM.foliageTop - DIM.foliageBottom);
    // Un verticille sur deux est plus court : on lit de vrais étages, avec de l'ombre entre eux.
    const major = whorl % 2 === 0;
    const count = Math.max(4, Math.round(lerp(17, 5, Math.pow(k, 0.8)) * (major ? 1 : 0.8)));
    const offset = whorl * 2.399 + rand() * 0.3;
    for (let i = 0; i < count; i++) {
      const azimuth = offset + (i / count) * TAU + (rand() - 0.5) * 0.24;
      const reach = major ? lerp(0.95, 1.07, rand()) : lerp(0.68, 0.86, rand());
      const length = Math.max(0.16, profile(y) * reach * (1 + 0.05 * Math.sin(k * 43 + azimuth * 3.1)));
      const rise = lerp(0.12, 1.05, Math.pow(k, 1.25)) + (rand() - 0.5) * 0.1;
      const droop = lerp(0.62, 0.1, Math.pow(k, 0.7)) + (rand() - 0.5) * 0.08;
      const upturn = lerp(0.2, 0.12, k) * (0.7 + rand() * 0.6);
      const sweep = (rand() - 0.5) * 0.22;
      const y0 = y + (rand() - 0.5) * 0.12;
      // Légère inclinaison d'ensemble : l'arbre n'est pas parfaitement vertical
      const leanX = Math.cos(azimuth) * 0.07 * k * k;
      const leanZ = Math.sin(azimuth) * 0.07 * k * k;
      const points: THREE.Vector3[] = [];
      const steps = 9;
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const r = length * t;
        const a = azimuth + sweep * t * t;
        const h = y0 + r * rise - droop * length * t * t * 0.62 + upturn * length * Math.pow(t, 5) * 0.55;
        points.push(new THREE.Vector3(Math.cos(a) * r + leanX * t, h, Math.sin(a) * r + leanZ * t));
      }
      out.push({ k, azimuth, length, points });
    }
    y += lerp(0.37, 0.16, Math.pow(k, 0.85));
    whorl++;
  }
  // Flèche terminale
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU;
    const y0 = DIM.foliageTop - 0.35 + (i % 3) * 0.12;
    const points: THREE.Vector3[] = [];
    for (let s = 0; s <= 9; s++) {
      const t = s / 9;
      points.push(new THREE.Vector3(Math.cos(a) * 0.17 * t, y0 + 0.42 * t, Math.sin(a) * 0.17 * t));
    }
    out.push({ k: 1, azimuth: a, length: 0.42, points });
  }
  return out;
}

const _p = new THREE.Vector3();
const _q = new THREE.Vector3();

export function sampleBranch(b: Branch, t: number, target = new THREE.Vector3()) {
  const f = clamp(t, 0, 0.9999) * (b.points.length - 1);
  const i = Math.floor(f);
  return target.copy(b.points[i]).lerp(b.points[i + 1], f - i);
}

function tangentAt(b: Branch, t: number, target = new THREE.Vector3()) {
  sampleBranch(b, Math.max(0, t - 0.06), _p);
  sampleBranch(b, Math.min(1, t + 0.06), _q);
  return target.copy(_q).sub(_p).normalize();
}

function growSprigs(branches: Branch[], rand: () => number, limit: number): Sprig[] {
  const out: Sprig[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  const side = new THREE.Vector3();
  const tan = new THREE.Vector3();
  for (const b of branches) {
    const spacing = 0.135;
    const from = b.length > 1.2 ? 0.14 : 0.02;
    const n = Math.max(3, Math.ceil((b.length * (1 - from)) / spacing));
    // Axe de la branche
    for (let i = 0; i < n; i++) {
      const t = lerp(from, 0.985, i / (n - 1 || 1));
      tangentAt(b, t, tan);
      const pos = sampleBranch(b, t);
      out.push({ pos, dir: tan.clone(), up: up.clone(), scale: 0.4 + rand() * 0.06, tip: t, k: b.k });
      if (b.length < 0.45) continue;
      // Rameaux latéraux, alternés, plus longs au milieu de la branche
      side.crossVectors(tan, up).normalize();
      for (const s of [-1, 1]) {
        if (rand() < 0.06) continue;
        const fan = Math.sin(Math.PI * Math.pow(t, 0.62)) * 0.75 + 0.18;
        const len = clamp(b.length * 0.33 * fan * (0.75 + rand() * 0.5), 0.12, 1.0);
        // Quelques rameaux retombants en bas : le volume se lit aussi par en dessous
        const droop = b.k < 0.45 && rand() < 0.3;
        const angle = droop ? lerp(1.15, 1.45, rand()) : lerp(0.98, 0.52, t) + (rand() - 0.5) * 0.22;
        const dir = tan
          .clone()
          .multiplyScalar(Math.cos(angle))
          .addScaledVector(side, s * Math.sin(angle))
          .addScaledVector(up, (rand() - 0.62) * 0.3)
          .normalize();
        const chain = Math.max(1, Math.round(len / 0.27));
        for (let c = 0; c < chain; c++) {
          const d = (c / chain) * len;
          const p = pos.clone().addScaledVector(dir, d);
          p.y -= d * d * (droop ? 0.5 : 0.22);
          const bent = dir.clone();
          bent.y -= d * (droop ? 0.55 : 0.3);
          out.push({
            pos: p,
            dir: bent.normalize(),
            up: up.clone().addScaledVector(side, s * 0.25).normalize(),
            scale: 0.33 + rand() * 0.09,
            tip: clamp(t * 0.72 + (c / chain) * 0.36, 0, 1),
            k: b.k,
          });
        }
      }
    }
  }
  if (out.length <= limit) return out;
  // On garde en priorité l'enveloppe visible ; l'intérieur est éclairci d'abord.
  const scored = out.map((s) => ({ s, w: rand() * 0.75 + s.tip * 0.6 }));
  scored.sort((a, b) => b.w - a.w);
  const kept = scored.slice(0, limit).map((e) => e.s);
  const boost = Math.min(1.42, Math.pow(out.length / limit, 0.34));
  for (const s of kept) s.scale *= boost;
  return kept;
}

/** Carte (angle, hauteur) → rayon réel du feuillage. Tout ce qui épouse l'arbre s'appuie dessus. */
function buildSurface(sprigs: Sprig[]) {
  const A = 64;
  const Y = 54;
  let grid = new Float32Array(A * Y);
  const y0 = DIM.foliageBottom - 0.8;
  const y1 = DIM.foliageTop + 0.3;
  const tip = new THREE.Vector3();
  for (const s of sprigs) {
    tip.copy(s.pos).addScaledVector(s.dir, s.scale * 0.7);
    const r = Math.hypot(tip.x, tip.z);
    const a = Math.floor((((Math.atan2(tip.z, tip.x) + TAU) % TAU) / TAU) * A) % A;
    const j = clamp(Math.floor(((tip.y - y0) / (y1 - y0)) * Y), 0, Y - 1);
    grid[j * A + a] = Math.max(grid[j * A + a], r);
  }
  for (let pass = 0; pass < 3; pass++) {
    const next = new Float32Array(A * Y);
    for (let j = 0; j < Y; j++)
      for (let a = 0; a < A; a++) {
        let sum = 0;
        let w = 0;
        for (let dj = -1; dj <= 1; dj++)
          for (let da = -1; da <= 1; da++) {
            const jj = clamp(j + dj, 0, Y - 1);
            const v = grid[jj * A + ((a + da + A) % A)];
            const ww = (da === 0 && dj === 0 ? 2 : 1) * (v > 0 ? 1 : 0.15);
            sum += v * ww;
            w += ww;
          }
        next[j * A + a] = sum / w;
      }
    grid = next;
  }
  return (theta: number, y: number) => {
    const fa = ((((theta % TAU) + TAU) % TAU) / TAU) * A;
    const fy = clamp(((y - y0) / (y1 - y0)) * Y - 0.5, 0, Y - 1.001);
    const a0 = Math.floor(fa) % A;
    const a1 = (a0 + 1) % A;
    const j0 = Math.floor(fy);
    const ta = fa - Math.floor(fa);
    const ty = fy - j0;
    const top = lerp(grid[j0 * A + a0], grid[j0 * A + a1], ta);
    const bottom = lerp(grid[(j0 + 1) * A + a0], grid[(j0 + 1) * A + a1], ta);
    return lerp(top, bottom, ty);
  };
}

const LAMP_COLORS = {
  gold: new THREE.Color(1.0, 0.52, 0.14),
  champagne: new THREE.Color(1.0, 0.64, 0.27),
  ivory: new THREE.Color(1.0, 0.78, 0.48),
  blue: new THREE.Color(0.24, 0.62, 1.0),
  violet: new THREE.Color(0.62, 0.38, 1.0),
};

function lampColor(r: number) {
  if (r < 0.5) return LAMP_COLORS.gold;
  if (r < 0.76) return LAMP_COLORS.champagne;
  if (r < 0.92) return LAMP_COLORS.ivory;
  if (r < 0.975) return LAMP_COLORS.blue;
  return LAMP_COLORS.violet;
}

/** Hélice qui épouse le feuillage, avec de légers drapés entre les branches. */
export function garlandPath(
  surface: TreeData["surface"],
  opts: { turns: number; phase: number; dir?: number; inset?: number; sag?: number; from?: number; to?: number; steps?: number },
) {
  const { turns, phase, dir = 1, inset = 0.04, sag = 0.1, from = 0.02, to = 0.96, steps = 700 } = opts;
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const h = lerp(from, to, 1 - Math.pow(1 - t, 0.82));
    // Angle réparti pour que l'écart vertical entre spires reste harmonieux en montant
    const theta = phase + dir * turns * TAU * Math.pow(t, 1.12);
    let y = lerp(DIM.foliageBottom - 0.1, DIM.foliageTop, h);
    const swag = Math.abs(Math.sin(theta * lerp(4.5, 2, h)));
    y += (swag - 0.5) * sag * (1 - h * 0.6) * 2;
    const r = Math.max(0.1, surface(theta, y) - inset);
    pts.push(new THREE.Vector3(Math.cos(theta) * r, y, Math.sin(theta) * r));
  }
  return pts;
}

function resample(points: THREE.Vector3[], count: number) {
  const len = [0];
  for (let i = 1; i < points.length; i++) len.push(len[i - 1] + points[i].distanceTo(points[i - 1]));
  const total = len[len.length - 1];
  const out: THREE.Vector3[] = [];
  let j = 1;
  for (let i = 0; i < count; i++) {
    const d = (i / Math.max(1, count - 1)) * total;
    while (j < len.length - 1 && len[j] < d) j++;
    const f = (d - len[j - 1]) / Math.max(1e-5, len[j] - len[j - 1]);
    out.push(points[j - 1].clone().lerp(points[j], f));
  }
  return out;
}

export function growTree(q: Quality): TreeData {
  const rand = rng(20251224);
  const branches = growBranches(rand);
  const sprigs = growSprigs(branches, rand, q.sprigs);
  const surface = buildSurface(sprigs);

  const garlands = [
    garlandPath(surface, { turns: 7.5, phase: 0.4, sag: 0.13 }),
    garlandPath(surface, { turns: 7.5, phase: 0.4 + Math.PI, sag: 0.1 }),
  ];

  const lamps: Lamp[] = [];
  const strung = Math.round((q.bulbs * 0.58) / garlands.length);
  for (const g of garlands)
    for (const p of resample(g, strung)) {
      lamps.push({
        pos: p.add(new THREE.Vector3((rand() - 0.5) * 0.06, (rand() - 0.5) * 0.07, (rand() - 0.5) * 0.06)),
        color: lampColor(rand()),
        phase: rand(),
        size: 0.8 + rand() * 0.5,
      });
    }
  // Micro-lumières nichées dans la profondeur du feuillage
  const nested = sprigs.filter((s) => s.tip > 0.45);
  while (lamps.length < q.bulbs) {
    const s = nested[Math.floor(rand() * nested.length)];
    lamps.push({
      pos: s.pos.clone().addScaledVector(s.dir, s.scale * 0.6).add(new THREE.Vector3(0, 0.05, 0)),
      color: lampColor(rand() * 0.94),
      phase: rand(),
      size: 0.5 + rand() * 0.45,
    });
  }

  const beads = resample(
    garlandPath(surface, { turns: 6, phase: 2.2, dir: -1, inset: 0.0, sag: 0.24, to: 0.93 }),
    q.beads,
  );

  return { branches, sprigs, lamps, garlands, beads, surface };
}
