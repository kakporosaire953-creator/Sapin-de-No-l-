import * as THREE from "three";
import { U, reflected } from "./builder";
import { DIM } from "./state";
import { profile, rng, type TreeData } from "./tree";
import type { Quality } from "./quality";

/** Azimut de la caméra pendant la dispersion : le flocon lui fait face. */
export const FLAKE_AZ = 3.55;
const FLAKE_CENTER = new THREE.Vector3(0, 7.4, 0);
const FLAKE_R = 7.2;

export const P = {
  uGather: { value: 0 },
  uDisperse: { value: 0 },
  uSwirl: { value: 1 },
  uConst: { value: 0 },
  uOrbit: { value: 0 },
};

type Seg = [THREE.Vector2, THREE.Vector2];

/** Flocon-circuit : la géométrie d'un cristal de neige, les coudes d'un circuit imprimé. */
function snowflake() {
  const segs: Seg[] = [];
  const nodes: { p: THREE.Vector2; s: number }[] = [];
  const v = (x: number, y: number) => new THREE.Vector2(x, y);
  for (let k = 0; k < 6; k++) {
    const rot = (k * Math.PI) / 3 + Math.PI / 2;
    const R = (x: number, y: number) => v(x, y).rotateAround(v(0, 0), rot);
    segs.push([R(0.1, 0), R(1, 0)]);
    nodes.push({ p: R(1, 0), s: 1.8 }, { p: R(0.1, 0), s: 0.8 });
    const arms: [number, number][] = [[0.3, 0.19], [0.5, 0.3], [0.7, 0.21], [0.86, 0.1]];
    for (const [at, len] of arms)
      for (const s of [-1, 1]) {
        const ex = at + len * 0.5;
        const ey = s * len * 0.866;
        segs.push([R(at, 0), R(ex, ey)]);
        nodes.push({ p: R(ex, ey), s: len > 0.18 ? 1.25 : 0.8 });
        if (len > 0.25) {
          segs.push([R(at + len * 0.28, s * len * 0.485), R(at + len * 0.62, s * len * 0.485)]);
          nodes.push({ p: R(at + len * 0.62, s * len * 0.485), s: 0.7 });
        }
      }
    nodes.push({ p: R(0.5, 0), s: 1.1 }, { p: R(0.3, 0), s: 0.8 }, { p: R(0.7, 0), s: 0.8 });
    // Hexagones reliant les bras
    const a2 = Math.PI / 3;
    const q2 = v(0.22, 0).rotateAround(v(0, 0), rot + a2);
    segs.push([R(0.22, 0), q2]);
    const o = v(0.5, 0).rotateAround(v(0, 0), rot + a2);
    const oo = R(0.5, 0);
    segs.push([oo.clone().lerp(o, 0.38), oo.clone().lerp(o, 0.62)]);
  }
  return { segs, nodes };
}

function flakeToWorld(p: THREE.Vector2, depth: number, target = new THREE.Vector3()) {
  // Axe horizontal du flocon perpendiculaire à la direction caméra
  const rx = -Math.sin(FLAKE_AZ);
  const rz = Math.cos(FLAKE_AZ);
  const fx = Math.cos(FLAKE_AZ);
  const fz = Math.sin(FLAKE_AZ);
  return target.set(
    FLAKE_CENTER.x + rx * p.x * FLAKE_R + fx * depth,
    FLAKE_CENTER.y + p.y * FLAKE_R,
    FLAKE_CENTER.z + rz * p.x * FLAKE_R + fz * depth,
  );
}

const TINTS = {
  gold: [1.0, 0.56, 0.17],
  champagne: [1.0, 0.72, 0.38],
  ivory: [1.0, 0.88, 0.7],
  cyan: [0.35, 0.74, 1.0],
  violet: [0.66, 0.46, 1.0],
  emerald: [0.24, 0.9, 0.55],
} as const;

export function createParticles(tree: TreeData, q: Quality) {
  const group = new THREE.Group();
  const rand = rng(2412);
  const gauss = () => (rand() + rand() + rand() + rand() - 2) * 0.5;
  const N = q.particles;

  /* ---- Essaim principal : trois formes en attributs, tout le mouvement sur le GPU ---- */
  const aVoid = new Float32Array(N * 3);
  const aTree = new Float32Array(N * 3);
  const aConst = new Float32Array(N * 3);
  const aRnd = new Float32Array(N * 4);
  const aTint = new Float32Array(N * 3);
  const { segs, nodes } = snowflake();
  const lengths = segs.map(([a, b]) => a.distanceTo(b));
  const totalLen = lengths.reduce((s, l) => s + l, 0);
  const tmp = new THREE.Vector3();
  const v2 = new THREE.Vector2();

  for (let i = 0; i < N; i++) {
    // Vide : un tourbillon large et bas, plus dense près du socle
    const a = rand() * Math.PI * 2;
    const r = 1.2 + Math.pow(rand(), 0.7) * 15;
    const y = Math.pow(rand(), 1.35) * 14 + 0.3;
    aVoid.set([Math.cos(a) * r, y, Math.sin(a) * r], i * 3);

    // Sapin : exactement sur les rameaux réels
    const s = tree.sprigs[Math.floor(rand() * tree.sprigs.length)];
    const t = rand() * s.scale * 0.95;
    aTree.set(
      [s.pos.x + s.dir.x * t + gauss() * 0.05, s.pos.y + s.dir.y * t + gauss() * 0.05 + 0.03, s.pos.z + s.dir.z * t + gauss() * 0.05],
      i * 3,
    );

    // Constellation : lignes du flocon, noeuds, puis poussière d'étoiles
    const kind = rand();
    if (kind < 0.5) {
      let d = rand() * totalLen;
      let j = 0;
      while (d > lengths[j]) d -= lengths[j++];
      v2.copy(segs[j][0]).lerp(segs[j][1], d / lengths[j]);
      const w = rand() < 0.75 ? 0.007 : 0.028;
      v2.x += gauss() * w;
      v2.y += gauss() * w;
      flakeToWorld(v2, gauss() * 0.35, tmp);
    } else if (kind < 0.64) {
      const n = nodes[Math.floor(rand() * nodes.length)];
      const aa = rand() * 6.283;
      const rr = (0.012 + 0.016 * Math.pow(rand(), 0.5)) * n.s;
      v2.set(n.p.x + Math.cos(aa) * rr, n.p.y + Math.sin(aa) * rr);
      flakeToWorld(v2, gauss() * 0.3, tmp);
    } else {
      const aa = rand() * Math.PI * 2;
      const rr = 7 + Math.pow(rand(), 0.6) * 20;
      tmp.set(Math.cos(aa) * rr, FLAKE_CENTER.y + gauss() * (3 + rr * 0.55), Math.sin(aa) * rr);
    }
    aConst.set([tmp.x, tmp.y, tmp.z], i * 3);

    aRnd.set([rand(), rand(), rand(), rand()], i * 4);
    const c = rand();
    const tint =
      c < 0.5 ? TINTS.gold : c < 0.72 ? TINTS.champagne : c < 0.86 ? TINTS.ivory : c < 0.93 ? TINTS.emerald : c < 0.975 ? TINTS.cyan : TINTS.violet;
    aTint.set(tint, i * 3);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(aVoid, 3));
  geo.setAttribute("aTree", new THREE.BufferAttribute(aTree, 3));
  geo.setAttribute("aConst", new THREE.BufferAttribute(aConst, 3));
  geo.setAttribute("aRnd", new THREE.BufferAttribute(aRnd, 4));
  geo.setAttribute("aTint", new THREE.BufferAttribute(aTint, 3));

  const KIRA = /* glsl */ `
    // Point doux, ou éclat à quatre branches pour les plus gros grains
    float kira(vec2 uv, float sharp) {
      vec2 p = (uv - 0.5) * 2.0;
      float d = length(p);
      float soft = pow(max(0.0, 1.0 - d), 2.6);
      float cr = max(0.0, 1.0 - d) * (exp(-abs(p.x) * 14.0) + exp(-abs(p.y) * 14.0));
      return mix(soft, cr * 0.8 + soft * 0.6, sharp);
    }`;

  const swarm = new THREE.Points(
    geo,
    new THREE.ShaderMaterial({
      uniforms: { ...U, ...P },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute vec3 aTree, aConst, aTint; attribute vec4 aRnd;
        uniform float uTime, uGather, uDisperse, uSwirl, uConst, uForm, uPulse, uPix, uLights;
        uniform vec4 uBurst;
        varying vec3 vC; varying float vSharp;
        vec2 rot(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
        vec3 flow(vec3 p, float t) {
          return vec3(sin(p.y * 0.7 + t) + sin(p.z * 1.3 - t * 0.7), sin(p.z * 0.8 + t * 0.9) + sin(p.x * 1.1 + t * 0.6), sin(p.x * 0.9 - t * 0.8) + sin(p.y * 1.2 + t)) * 0.5;
        }
        void main() {
          float h = clamp(aTree.y / 12.0, 0.0, 1.0);

          // 1. Convergence en spirale, du pied vers la cime
          float d1 = aRnd.x * 0.42 + h * 0.3;
          float g = smoothstep(d1, d1 + 0.28, uGather);
          vec3 v = position + flow(position * 0.35, uTime * 0.18) * 0.7;
          v.xz = rot(v.xz, uTime * (0.02 + aRnd.y * 0.03));
          float ge = g * g * (3.0 - 2.0 * g);
          vec3 p = mix(v, aTree, ge);
          p.xz = rot(p.xz, (1.0 - ge) * ge * (7.0 + aRnd.w * 4.0));
          p.xz *= 1.0 + ge * (1.0 - ge) * 0.9;

          // 2. Dispersion, ou retour, selon le sens du scroll
          float d2 = aRnd.y * 0.45 + (1.0 - h) * 0.22;
          float d = smoothstep(d2, d2 + 0.33, uDisperse);
          vec3 c = aConst;
          c += flow(c * 0.4, uTime * 0.22 + aRnd.w * 3.0) * 0.045;
          p = mix(p, c, d);
          float mid = d * (1.0 - d) * 4.0;
          p.xz = rot(p.xz, mid * uSwirl * (0.7 + aRnd.w * 0.8));
          p += flow(p * 0.55 + aRnd.w * 2.0, uTime * 0.4) * mid * 1.35;

          // 3. Ondes émises par un ornement
          vec3 bd = p - uBurst.xyz; float bl = length(bd);
          float wave = exp(-pow((bl - uBurst.w * 4.2) * 1.6, 2.0)) * exp(-uBurst.w * 1.1);
          p += bd / max(bl, 0.01) * wave * 0.4;

          vec4 mv = modelViewMatrix * vec4(p, 1.0);

          float tw = 0.55 + 0.45 * sin(uTime * (1.2 + aRnd.z * 3.0) + aRnd.w * 60.0);
          // Au début, seules quelques étincelles veillent
          float early = step(aRnd.z, 0.035 + uGather * 1.6);
          float a = early * mix(0.75, 1.0, g);
          // Une fois le feuillage formé, l'essaim devient poussière scintillante
          float settled = g * (1.0 - d) * smoothstep(0.35, 0.95, uForm);
          float glitter = step(0.86, aRnd.x) * pow(tw, 3.0) * 0.8;
          a = mix(a, glitter * (0.35 + uLights * 0.65), settled);
          float band = exp(-pow((p.y - mix(0.0, 14.0, uPulse)) * 0.9, 2.0)) * step(0.001, uPulse) * step(uPulse, 0.999);
          a += band * settled * step(0.45, aRnd.x) * 1.1;
          a *= mix(1.0, 0.62 + 0.5 * tw, d);
          a += wave * 1.4;

          float big = step(0.982, aRnd.y);
          float size = mix(0.045, 0.1, pow(aRnd.w, 3.0)) * (1.0 + big * 2.1);
          size *= mix(1.0, 1.25, d);
          vSharp = big;
          vC = aTint * a * mix(1.0, 1.05, d) * (0.8 + 0.4 * tw);
          vC += vec3(1.0, 0.75, 0.4) * (g * (1.0 - g) + mid * 0.15) * 0.9 * early;
          gl_PointSize = a < 0.01 ? 0.0 : clamp(uPix * size / -mv.z, 1.0, 64.0);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vC; varying float vSharp;
        ${KIRA}
        void main() { gl_FragColor = vec4(vC * kira(gl_PointCoord, vSharp), 1.0); }`,
    }),
  );
  swarm.frustumCulled = false;
  swarm.renderOrder = 7;
  group.add(reflected(swarm));

  /* ---- Lignes de la constellation ---- */
  const lp: number[] = [];
  const lt: number[] = [];
  segs.forEach(([a, b]) => {
    const seed = rand();
    const p0 = flakeToWorld(a, 0, new THREE.Vector3());
    const p1 = flakeToWorld(b, 0, new THREE.Vector3());
    const da = a.length();
    const db = b.length();
    lp.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z);
    lt.push(da, seed, db, seed);
  });
  // Quelques liaisons vers des étoiles lointaines
  for (let i = 0; i < 26; i++) {
    const n = nodes[Math.floor(rand() * nodes.length)];
    if (n.p.length() < 0.6) continue;
    const p0 = flakeToWorld(n.p, 0, new THREE.Vector3());
    const p1 = flakeToWorld(n.p.clone().multiplyScalar(1.25 + rand() * 0.6), gauss() * 5, new THREE.Vector3());
    p1.y += gauss() * 2;
    lp.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z);
    lt.push(1.0, rand(), 1.4, rand());
  }
  const lg = new THREE.BufferGeometry();
  lg.setAttribute("position", new THREE.Float32BufferAttribute(lp, 3));
  lg.setAttribute("aT", new THREE.Float32BufferAttribute(lt, 2));
  const lines = new THREE.LineSegments(
    lg,
    new THREE.ShaderMaterial({
      uniforms: { ...U, ...P },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `attribute vec2 aT; varying vec2 vT; void main() { vT = aT; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform float uTime, uConst; varying vec2 vT;
        void main() {
          float vis = smoothstep(vT.x * 0.6, vT.x * 0.6 + 0.35, uConst);
          float p = pow(fract(vT.x * 0.9 - uTime * 0.18 + 0.1 * vT.y), 10.0);
          vec3 c = mix(vec3(1.0, 0.74, 0.38), vec3(0.45, 0.78, 1.0), step(0.86, vT.y));
          gl_FragColor = vec4(c * (0.2 + p * 1.7) * vis * smoothstep(1.45, 1.0, vT.x), 1.0);
        }`,
    }),
  );
  lines.frustumCulled = false;
  group.add(lines);

  /* ---- Poussières en orbite : or et cyan ---- */
  const O = q.orbiters;
  const op = new Float32Array(O * 4);
  const oc = new Float32Array(O * 3);
  for (let i = 0; i < O; i++) {
    op.set([rand(), rand(), rand(), rand()], i * 4);
    const c = rand();
    oc.set(c < 0.6 ? TINTS.gold : c < 0.8 ? TINTS.ivory : c < 0.94 ? TINTS.cyan : TINTS.violet, i * 3);
  }
  const og = new THREE.BufferGeometry();
  og.setAttribute("position", new THREE.BufferAttribute(new Float32Array(O * 3), 3));
  og.setAttribute("aO", new THREE.BufferAttribute(op, 4));
  og.setAttribute("aTint", new THREE.BufferAttribute(oc, 3));
  const orbit = new THREE.Points(
    og,
    new THREE.ShaderMaterial({
      uniforms: { ...U, ...P },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute vec4 aO; attribute vec3 aTint;
        uniform float uTime, uOrbit, uPix; uniform vec4 uBurst;
        varying vec3 vC; varying float vSharp;
        void main() {
          // Trois courants en hélice, plus une brume diffuse
          float stream = floor(aO.x * 5.0);
          float t = fract(aO.y + uTime * (0.012 + aO.z * 0.012));
          float y = mix(1.2, 12.2, t);
          float k = clamp((y - ${DIM.foliageBottom.toFixed(2)}) / ${(DIM.foliageTop - DIM.foliageBottom).toFixed(2)}, 0.0, 1.0);
          float R = ${DIM.radius.toFixed(2)} * pow(1.0 - k, 0.92) + 0.35;
          float loose = step(3.0, stream);
          float r = R + mix(0.35 + aO.w * 0.28, 0.4 + aO.w * 2.8, loose);
          float th = mix(t * 9.5 + stream * 2.094 + (aO.z - 0.5) * 0.45, aO.x * 97.0, loose) + uTime * mix(0.12, 0.05, loose);
          vec3 p = vec3(cos(th) * r, y + sin(uTime * 0.8 + aO.w * 30.0) * 0.12, sin(th) * r);
          vec3 bd = p - uBurst.xyz; float bl = length(bd);
          float wave = exp(-pow((bl - uBurst.w * 4.2) * 1.4, 2.0)) * exp(-uBurst.w * 1.1);
          p += bd / max(bl, 0.01) * wave * 0.6;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float fade = smoothstep(0.0, 0.08, t) * smoothstep(1.0, 0.88, t);
          float tw = 0.6 + 0.4 * sin(uTime * (1.5 + aO.z * 3.0) + aO.w * 50.0);
          float a = fade * tw * smoothstep(aO.z * 0.7, aO.z * 0.7 + 0.3, uOrbit) * smoothstep(1.0, 3.2, -mv.z);
          vSharp = step(0.93, aO.w);
          vC = aTint * (a * 1.05 + wave * 1.2);
          float s = mix(0.035, 0.085, pow(aO.w, 2.0)) * (1.0 + vSharp * 1.4);
          gl_PointSize = a < 0.01 ? 0.0 : clamp(uPix * s / -mv.z, 1.0, 46.0);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vC; varying float vSharp;
        ${KIRA}
        void main() { gl_FragColor = vec4(vC * kira(gl_PointCoord, vSharp), 1.0); }`,
    }),
  );
  orbit.frustumCulled = false;
  orbit.renderOrder = 7;
  group.add(reflected(orbit));

  /* ---- Neige : volume qui suit la caméra, du flocon lointain au bokeh de premier plan ---- */
  const S = q.snow;
  const sp = new Float32Array(S * 3);
  const sr = new Float32Array(S * 3);
  for (let i = 0; i < S; i++) {
    sp.set([rand(), rand(), rand()], i * 3);
    sr.set([rand(), rand(), rand()], i * 3);
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute("position", new THREE.BufferAttribute(sp, 3));
  sg.setAttribute("aR", new THREE.BufferAttribute(sr, 3));
  const uSnow = { value: 0 };
  const snow = new THREE.Points(
    sg,
    new THREE.ShaderMaterial({
      uniforms: { ...U, uSnow },
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        attribute vec3 aR; uniform float uTime, uPix, uSnow; varying float vA; varying float vSoft;
        void main() {
          vec3 box = vec3(44.0, 24.0, 44.0);
          vec3 p = position * box;
          p.y -= uTime * (0.32 + aR.x * 0.5);
          p.x += sin(uTime * 0.35 + aR.y * 20.0) * 0.7 + uTime * 0.12;
          p.z += cos(uTime * 0.28 + aR.z * 20.0) * 0.7;
          vec3 o = vec3(cameraPosition.x, 11.0, cameraPosition.z) - box * 0.5;
          p = o + mod(p - o, box);
          vec4 mv = viewMatrix * vec4(p, 1.0);
          float dist = -mv.z;
          vSoft = smoothstep(9.0, 2.0, dist);
          float ground = smoothstep(0.0, 0.5, p.y);
          vA = uSnow * ground * mix(0.62, 0.1, vSoft) * smoothstep(0.5, 1.8, dist) * smoothstep(34.0, 16.0, dist) * (0.55 + 0.45 * aR.z);
          float s = mix(0.035, 0.085, aR.x * aR.x) * (1.0 + vSoft * 1.6);
          gl_PointSize = vA < 0.004 ? 0.0 : clamp(uPix * s / dist, 1.0, 70.0);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying float vA; varying float vSoft;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          float a = mix(pow(max(0.0, 1.0 - d), 1.4), smoothstep(1.0, 0.55, d) * 0.7, vSoft);
          gl_FragColor = vec4(vec3(0.9, 0.93, 1.0), a * vA);
        }`,
    }),
  );
  snow.frustumCulled = false;
  snow.renderOrder = 8;
  group.add(snow);

  return { group, uSnow };
}

/** Position d'un point libre autour de l'arbre, pour les hologrammes. */
export function around(azimuth: number, y: number, gap: number) {
  const r = profile(y) + gap;
  return new THREE.Vector3(Math.cos(azimuth) * r, y, Math.sin(azimuth) * r);
}
