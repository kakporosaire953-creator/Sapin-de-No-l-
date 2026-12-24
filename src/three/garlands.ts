import * as THREE from "three";
import { CLEAR_GLSL, TubeBuilder, U, reflected } from "./builder";
import { DIM } from "./state";
import { uReveals } from "./ornaments";
import { garlandPath, lerp, rng, sampleBranch, type TreeData } from "./tree";
import type { Quality } from "./quality";

export const G = {
  uFiber: { value: 0 }, // fibre optique
  uCircuit: { value: 0 }, // circuits dorés
  uRibbon: { value: 0 }, // ruban d'énergie
};

const TWINKLE = /* glsl */ `
float twinkle(float ph, float t) {
  float slow = 0.72 + 0.28 * sin(t * (0.8 + ph * 1.6) + ph * 40.0);
  float spark = pow(max(0.0, sin(t * (0.35 + fract(ph * 7.3) * 0.5) + ph * 91.0)), 24.0);
  return slow + spark * 1.6;
}
`;

/** Halo radial pour le cristal central. */
function glowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, "rgba(255,190,110,0.9)");
  gr.addColorStop(0.4, "rgba(255,140,50,0.35)");
  gr.addColorStop(1, "rgba(255,120,40,0)");
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

/** Bande spirale qui épouse le feuillage (ruban satiné). */
function buildStrip(surface: TreeData["surface"], o: { turns: number; width: number; rOff: number; y0: number; y1: number; phase: number }) {
  const N = 420;
  const rp: number[] = [];
  const ru: number[] = [];
  const ri: number[] = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const th = o.phase + t * o.turns * Math.PI * 2;
    const y = lerp(o.y0, o.y1, t) + Math.sin(th * 2) * 0.1;
    const r = Math.max(0.5, surface(th, y)) + o.rOff;
    const w = o.width * (0.8 + 0.2 * Math.sin(th * 2.3));
    const tilt = Math.sin(th * 1.5) * 0.35;
    for (const sd of [-1, 1]) {
      const rr = r + sd * w * Math.sin(tilt);
      rp.push(Math.cos(th) * rr, y + sd * w * Math.cos(tilt), Math.sin(th) * rr);
      ru.push(t, sd * 0.5 + 0.5);
    }
    if (i < N) {
      const a = i * 2;
      ri.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(rp, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(ru, 2));
  g.setIndex(ri);
  g.computeVertexNormals();
  return g;
}

export function createGarlands(tree: TreeData, q: Quality) {
  const group = new THREE.Group();
  const rand = rng(88);
  const { lamps } = tree;

  /* ---- Ampoules ---- */
  const bulbGeo = new THREE.IcosahedronGeometry(1, 1);
  bulbGeo.scale(1, 1.35, 1);
  const bulbs = new THREE.InstancedMesh(
    bulbGeo,
    new THREE.ShaderMaterial({
      uniforms: { ...U },
      vertexShader: /* glsl */ `
        attribute vec2 aBulb; attribute vec3 aTint;
        uniform float uTime, uLights;
        varying vec3 vC; varying float vF;
        ${TWINKLE}
        void main() {
          float on = smoothstep(aBulb.y, aBulb.y + 0.15, uLights * 1.15);
          vec4 mv = modelViewMatrix * instanceMatrix * vec4(position * smoothstep(0.0, 0.2, on), 1.0);
          vec3 n = normalize(normalMatrix * normal);
          vF = max(0.0, dot(n, normalize(-mv.xyz)));
          vC = aTint * twinkle(aBulb.x, uTime) * on;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vC; varying float vF;
        void main() { gl_FragColor = vec4(mix(vC * 1.9, vC * 1.5 + vec3(1.0, 0.8, 0.5) * length(vC) * 1.1, pow(clamp(vF, 0.0, 1.0), 3.0)), 1.0); }`,
    }),
    lamps.length,
  );
  const aBulb = new Float32Array(lamps.length * 2);
  const aTint = new Float32Array(lamps.length * 3);
  const m = new THREE.Matrix4();
  lamps.forEach((l, i) => {
    const s = 0.021 * l.size;
    m.makeScale(s, s, s).setPosition(l.pos);
    bulbs.setMatrixAt(i, m);
    const h = (l.pos.y - DIM.foliageBottom) / (DIM.foliageTop - DIM.foliageBottom);
    aBulb.set([l.phase, h * 0.75 + rand() * 0.1], i * 2);
    aTint.set([l.color.r, l.color.g, l.color.b], i * 3);
  });
  bulbGeo.setAttribute("aBulb", new THREE.InstancedBufferAttribute(aBulb, 2));
  bulbGeo.setAttribute("aTint", new THREE.InstancedBufferAttribute(aTint, 3));
  bulbs.frustumCulled = false;
  group.add(reflected(bulbs));

  // Halo doux de chaque ampoule
  const halo = new THREE.BufferGeometry();
  halo.setAttribute("position", new THREE.Float32BufferAttribute(lamps.flatMap((l) => [l.pos.x, l.pos.y, l.pos.z]), 3));
  halo.setAttribute("aBulb", new THREE.BufferAttribute(aBulb, 2));
  halo.setAttribute("aTint", new THREE.BufferAttribute(aTint, 3));
  halo.setAttribute("aSize", new THREE.Float32BufferAttribute(lamps.map((l) => l.size), 1));
  const haloPts = new THREE.Points(
    halo,
    new THREE.ShaderMaterial({
      uniforms: { ...U },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute vec2 aBulb; attribute vec3 aTint; attribute float aSize;
        uniform float uTime, uLights, uPix;
        varying vec3 vC;
        ${TWINKLE}
        void main() {
          float on = smoothstep(aBulb.y, aBulb.y + 0.15, uLights * 1.15);
          vC = aTint * twinkle(aBulb.x, uTime) * on;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          mv.z += 0.06;
          gl_PointSize = on < 0.01 ? 0.0 : min(140.0, uPix * 0.4 * aSize / -mv.z);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vC;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          float a = pow(max(0.0, 1.0 - d), 3.2);
          gl_FragColor = vec4(vC * a * 0.6, 1.0);
        }`,
    }),
  );
  haloPts.frustumCulled = false;
  haloPts.renderOrder = 2;
  group.add(reflected(haloPts));

  /* ---- Câble discret ---- */
  const wire = new TubeBuilder();
  for (const g of tree.garlands) wire.tube(g, 0.006, 3);
  const wireMesh = new THREE.Mesh(
    wire.build(),
    new THREE.ShaderMaterial({
      uniforms: { ...U },
      vertexShader: /* glsl */ `
        varying float vH; varying vec3 vQ; void main() { vH = uv.y; vQ = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform float uForm, uLights; varying float vH; varying vec3 vQ;
        ${CLEAR_GLSL}
        void main() { if (vH > uForm * 1.1 - 0.08 || inTheWay(vQ)) discard; gl_FragColor = vec4(vec3(0.05, 0.035, 0.012) * (0.3 + uLights), 1.0); }`,
    }),
  );
  wireMesh.frustumCulled = false;
  group.add(wireMesh);

  /* ---- Collier de perles dorées ---- */
  const beadGeo = new THREE.SphereGeometry(1, 10, 8);
  const beadMat = new THREE.MeshStandardMaterial({ color: 0xf0c069, metalness: 1, roughness: 0.18, envMapIntensity: 1.5 });
  beadMat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", `#include <common>\n attribute float aOrd; uniform float uLights;`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>\n transformed *= smoothstep(aOrd, aOrd + 0.06, uLights * 1.08);`);
  };
  const beads = new THREE.InstancedMesh(beadGeo, beadMat, tree.beads.length);
  tree.beads.forEach((p, i) => {
    const s = i % 9 === 0 ? 0.043 : 0.025;
    m.makeScale(s, s, s).setPosition(p);
    beads.setMatrixAt(i, m);
  });
  beadGeo.setAttribute("aOrd", new THREE.InstancedBufferAttribute(new Float32Array(tree.beads.map((_, i) => i / tree.beads.length)), 1));
  beads.frustumCulled = false;
  group.add(beads);

  /* ---- Fibre optique : deux brins contrarotatifs, impulsions qui voyagent ---- */
  const fiber = new TubeBuilder();
  const segs = q.tier === "haute" ? 620 : 380;
  const fiberPath = garlandPath(tree.surface, { turns: 5, phase: 1.1, inset: -0.05, sag: 0.05, steps: 512 });
  fiber.tube(fiberPath, 0.015, 5, 0.1);
  fiber.tube(garlandPath(tree.surface, { turns: 4.4, phase: 3.6, dir: -1, inset: -0.06, sag: 0.05, steps: segs }), 0.015, 5, 0.75);
  const pulseMat = (reveal: { value: number }, gold: string, accent: string, freq: number, speed: number, base: number) =>
    new THREE.ShaderMaterial({
      uniforms: { ...U, uReveal: reveal, uA: { value: new THREE.Color(gold) }, uB: { value: new THREE.Color(accent) } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute float aSeed; varying vec3 vI; varying vec3 vQ;
        void main() { vI = vec3(uv, aSeed); vQ = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform float uTime, uReveal, uPulse, uLights; uniform vec3 uA, uB; varying vec3 vI; varying vec3 vQ;
        ${CLEAR_GLSL}
        void main() {
          if (vI.y > uReveal * 1.02 || inTheWay(vQ)) discard;
          float w = fract(vI.x * ${freq.toFixed(3)} - uTime * ${speed.toFixed(3)} + vI.z * 7.0);
          float p = pow(w, 14.0) * 5.0 + pow(w, 4.0) * 0.5;
          vec3 c = mix(uA, uB, step(0.7, vI.z));
          // L'onde d'éveil remonte la spirale en la faisant briller
          float band = exp(-pow((vI.y - uPulse) * 5.0, 2.0)) * step(0.001, uPulse) * step(uPulse, 0.999);
          gl_FragColor = vec4(c * (${base.toFixed(3)} + p + band * 2.2) * uReveal * (0.3 + 0.7 * uLights), 1.0);
        }`,
    });
  const fiberMesh = new THREE.Mesh(fiber.build(), pulseMat(G.uFiber, "#ffb95a", "#4fb4ff", 0.34, 0.42, 0.22));
  fiberMesh.frustumCulled = false;
  group.add(reflected(fiberMesh));

  /* ---- Particules qui courent le long de la fibre ---- */
  const flowN = q.tier === "haute" ? 900 : q.tier === "moyenne" ? 600 : 350;
  const pathData = new Float32Array(fiberPath.length * 4);
  fiberPath.forEach((pt, i) => pathData.set([pt.x, pt.y, pt.z, 0], i * 4));
  const pathTex = new THREE.DataTexture(pathData, fiberPath.length, 1, THREE.RGBAFormat, THREE.FloatType);
  pathTex.wrapS = THREE.RepeatWrapping;
  pathTex.minFilter = THREE.NearestFilter;
  pathTex.magFilter = THREE.NearestFilter;
  pathTex.needsUpdate = true;
  const flowGeo = new THREE.BufferGeometry();
  flowGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(flowN * 3), 3));
  const flowT = new Float32Array(flowN);
  const flowS = new Float32Array(flowN);
  for (let i = 0; i < flowN; i++) {
    flowT[i] = i / flowN;
    flowS[i] = rand();
  }
  flowGeo.setAttribute("aT", new THREE.BufferAttribute(flowT, 1));
  flowGeo.setAttribute("aSeed", new THREE.BufferAttribute(flowS, 1));
  const flow = new THREE.Points(
    flowGeo,
    new THREE.ShaderMaterial({
      uniforms: { ...U, ...G, uPath: { value: pathTex } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute float aT; attribute float aSeed;
        uniform float uTime, uFiber, uLights, uPulse, uPix; uniform sampler2D uPath;
        varying vec3 vC;
        void main() {
          float t = fract(aT - uTime * 0.02);
          vec3 p = texture2D(uPath, vec2(t, 0.5)).xyz;
          p += vec3(sin(uTime * 2.0 + aSeed * 40.0), cos(uTime * 1.7 + aSeed * 31.0), sin(uTime * 1.3 + aSeed * 23.0)) * 0.035;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float band = exp(-pow((aT - uPulse) * 4.0, 2.0)) * step(0.001, uPulse) * step(uPulse, 0.999);
          float a = uFiber * (0.25 + 0.75 * uLights) * (0.5 + 0.5 * sin(uTime * 2.0 + aSeed * 60.0)) + band * uFiber;
          vC = mix(vec3(1.0, 0.72, 0.34), vec3(0.4, 0.75, 1.0), step(0.8, aSeed)) * a * 1.6;
          gl_PointSize = a < 0.02 ? 0.0 : clamp(uPix * 0.05 / -mv.z, 1.0, 22.0);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vC;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          gl_FragColor = vec4(vC * pow(max(0.0, 1.0 - d), 2.5), 1.0);
        }`,
    }),
  );
  flow.frustumCulled = false;
  flow.renderOrder = 6;
  group.add(flow);

  /* ---- Gerbes de fibres au bout de certaines branches ---- */
  const sprayPos: number[] = [];
  const sprayT: number[] = [];
  const hosts = tree.branches.filter((b) => b.length > 0.8 && b.k < 0.9);
  const sprays = q.tier === "haute" ? 46 : q.tier === "moyenne" ? 32 : 22;
  for (let i = 0; i < sprays; i++) {
    const b = hosts[Math.floor(((i + rand() * 0.6) / sprays) * hosts.length)];
    const o = sampleBranch(b, 0.86);
    const seed = rand();
    for (let f = 0; f < 15; f++) {
      const a = b.azimuth + (rand() - 0.5) * 2.1;
      const l = 0.3 + rand() * 0.34;
      const lift = 0.35 + rand() * 0.5;
      let prev = o.clone();
      for (let s = 1; s <= 6; s++) {
        const t = s / 6;
        const p = new THREE.Vector3(o.x + Math.cos(a) * l * t, o.y + lift * l * t - 0.62 * l * t * t, o.z + Math.sin(a) * l * t);
        sprayPos.push(prev.x, prev.y, prev.z, p.x, p.y, p.z);
        sprayT.push((s - 1) / 6, seed, t, seed);
        prev = p;
      }
    }
  }
  const sprayGeo = new THREE.BufferGeometry();
  sprayGeo.setAttribute("position", new THREE.Float32BufferAttribute(sprayPos, 3));
  sprayGeo.setAttribute("aT", new THREE.Float32BufferAttribute(sprayT, 2));
  const spray = new THREE.LineSegments(
    sprayGeo,
    new THREE.ShaderMaterial({
      uniforms: { ...U, ...G },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute vec2 aT; varying vec2 vT;
        void main() { vT = aT; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform float uTime, uFiber; varying vec2 vT;
        void main() {
          float r = smoothstep(vT.y * 0.6, vT.y * 0.6 + 0.4, uFiber);
          float tip = pow(clamp(vT.x, 0.0, 1.0), 7.0) * 2.6;
          float run = pow(fract(vT.x * 0.7 - uTime * 0.35 + vT.y * 5.0), 9.0) * 0.8;
          vec3 c = mix(vec3(1.0, 0.76, 0.4), vec3(0.42, 0.78, 1.0), step(0.78, vT.y));
          gl_FragColor = vec4(c * (0.07 + tip + run) * r, 1.0);
        }`,
    }),
  );
  spray.frustumCulled = false;
  group.add(spray);

  /* ---- Circuits imprimés dorés le long des branches ---- */
  const pcb = new TubeBuilder();
  const pads: THREE.Vector3[] = [];
  const carriers = tree.branches.filter((b) => b.length > 1.0 && b.k < 0.82);
  const traces = q.tier === "legere" ? 22 : 38;
  for (let i = 0; i < traces; i++) {
    const b = carriers[Math.floor((i / traces) * carriers.length + rand() * 3) % carriers.length];
    const seed = rand() * 0.69;
    for (const lane of [-1, 1]) {
      const pts: THREE.Vector3[] = [];
      let off = lane * 0.045;
      const n = 13;
      for (let s = 0; s <= n; s++) {
        const t = lerp(0.3, 0.98, s / n);
        const p = sampleBranch(b, t);
        // Angles à 45°, comme une piste de circuit
        if (s % 4 === 2) off += lane * 0.07;
        if (s % 4 === 0 && s > 0) off -= lane * 0.045;
        p.x += -Math.sin(b.azimuth) * off;
        p.z += Math.cos(b.azimuth) * off;
        p.y += 0.085;
        pts.push(p);
        if (s === n || (s === 6 && lane > 0)) pads.push(p.clone());
      }
      pcb.tube(pts, 0.0062, 4, seed);
    }
  }
  const pcbMesh = new THREE.Mesh(pcb.build(), pulseMat(G.uCircuit, "#ffb648", "#ffb648", 0.55, 0.5, 0.42));
  pcbMesh.frustumCulled = false;
  group.add(pcbMesh);
  const padGeo = new THREE.TorusGeometry(0.03, 0.009, 6, 14).rotateX(Math.PI / 2);
  const padMesh = new THREE.InstancedMesh(
    padGeo,
    new THREE.ShaderMaterial({
      uniforms: { ...U, ...G },
      vertexShader: /* glsl */ `
        uniform float uCircuit; varying float vP;
        void main() { vP = instanceMatrix[3].x; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position * smoothstep(0.7, 1.0, uCircuit), 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform float uTime; varying float vP;
        void main() { gl_FragColor = vec4(vec3(1.0, 0.66, 0.24) * (0.7 + 0.8 * pow(0.5 + 0.5 * sin(uTime * 2.2 + vP * 9.0), 4.0)), 1.0); }`,
    }),
    pads.length,
  );
  pads.forEach((p, i) => padMesh.setMatrixAt(i, m.makeTranslation(p.x, p.y, p.z)));
  padMesh.frustumCulled = false;
  group.add(padMesh);

  /* ---- Ruban d'énergie : lignes de vitesse manga ---- */
  const turns = 2.6;
  const N = q.tier === "haute" ? 420 : 260;
  const rp: number[] = [];
  const ru: number[] = [];
  const ri: number[] = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const th = 0.8 + t * turns * Math.PI * 2;
    const h = lerp(0.03, 0.93, t);
    const y = lerp(DIM.foliageBottom, DIM.foliageTop, h) + Math.sin(th * 2) * 0.12;
    const r = Math.max(0.5, tree.surface(th, y)) + lerp(0.42, 0.3, t);
    const w = lerp(0.2, 0.09, t) * Math.sin(Math.PI * Math.min(1, t * 8 + 0.05) * 0.5) * (0.8 + 0.2 * Math.sin(th * 3));
    const tilt = Math.sin(th * 1.5) * 0.5;
    for (const s of [-1, 1]) {
      const rr = r + s * w * Math.sin(tilt);
      rp.push(Math.cos(th) * rr, y + s * w * Math.cos(tilt), Math.sin(th) * rr);
      ru.push(t, s * 0.5 + 0.5);
    }
    if (i < N) {
      const a = i * 2;
      ri.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const ribbonGeo = new THREE.BufferGeometry();
  ribbonGeo.setAttribute("position", new THREE.Float32BufferAttribute(rp, 3));
  ribbonGeo.setAttribute("uv", new THREE.Float32BufferAttribute(ru, 2));
  ribbonGeo.setIndex(ri);
  const ribbon = new THREE.Mesh(
    ribbonGeo,
    new THREE.ShaderMaterial({
      uniforms: { ...U, ...G },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        uniform float uTime; varying vec2 vUv;
        void main() {
          vUv = uv; vec3 p = position;
          p.y += sin(uTime * 0.7 + uv.x * 16.0) * 0.05;
          p.xz *= 1.0 + 0.012 * sin(uTime * 0.9 + uv.x * 22.0);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime, uRibbon; uniform vec4 uClear; varying vec2 vUv;
        float h(float n) { return fract(sin(n * 91.345) * 47453.5453); }
        void main() {
          float head = uRibbon * 1.12;
          float vis = smoothstep(head, head - 0.12, vUv.x) * smoothstep(0.0, 0.06, vUv.x) * smoothstep(1.0, 0.9, vUv.x);
          if (vis < 0.003) discard;
          float lane = floor(vUv.y * 9.0);
          float n = h(lane + 3.0);
          float s = fract(vUv.x * (2.5 + n * 3.0) - uTime * (0.10 + n * 0.17) + n * 9.0);
          float inLane = clamp(1.0 - abs(fract(vUv.y * 9.0) - 0.5) * 2.0, 0.0, 1.0);
          // Trait qui s'affine vers la queue : l'effet de vitesse des planches
          float streak = smoothstep(1.0 - s * 0.95, 1.0, inLane + 0.05) * pow(s, 2.2);
          float edge = smoothstep(0.035, 0.0, min(vUv.y, 1.0 - vUv.y));
          vec3 c = mix(vec3(1.0, 0.5, 0.13), vec3(1.0, 0.76, 0.42), s * s);
          c = mix(c, vec3(0.42, 0.26, 0.95), step(0.9, n) * 0.6);
          float leading = exp(-pow((vUv.x - head + 0.055) * 60.0, 2.0)) * step(uRibbon, 0.98) * pow(inLane, 2.0);
          gl_FragColor = vec4(c * (streak * 0.8 + edge * 0.42 + 0.012 + leading * 0.9) * vis * (1.0 - 0.85 * uClear.w), 1.0);
        }`,
    }),
  );
  ribbon.frustumCulled = false;
  ribbon.renderOrder = 5;
  group.add(reflected(ribbon));

  /* ---- Cristal central : le coeur qui alimente les guirlandes ---- */
  const corePos = new THREE.Vector3(0, 6.3, 0);
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0xffd9a0, emissive: 0xff8a2a, emissiveIntensity: 1.2, metalness: 0.1, roughness: 0.15,
    flatShading: true, transparent: true, opacity: 0.94, envMapIntensity: 1.4,
  });
  const coreMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(0.17, 0), coreMat);
  coreMesh.position.copy(corePos);
  const coreGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: glowTexture(), color: 0xffb35c, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  coreGlow.position.copy(corePos);
  coreGlow.scale.setScalar(1.7);
  const coreLight = new THREE.PointLight(0xffa14e, 0, 7, 1.8);
  coreLight.position.copy(corePos);
  coreLight.layers.enable(1);
  group.add(coreMesh, coreGlow, coreLight);

  /* ---- Veines d'énergie : du coeur vers la fibre ---- */
  const veins = new TubeBuilder();
  for (const f of [0.12, 0.28, 0.44, 0.6, 0.76, 0.9]) {
    const end = fiberPath[Math.floor(f * (fiberPath.length - 1))];
    const mid = corePos.clone().lerp(end, 0.5).add(new THREE.Vector3(0, 0.18, 0));
    veins.tube([corePos.clone(), mid, end.clone()], 0.008, 4, f);
  }
  const veinMesh = new THREE.Mesh(veins.build(), pulseMat(G.uFiber, "#ffb95a", "#4fb4ff", 0.9, 0.8, 0.3));
  veinMesh.frustumCulled = false;
  group.add(veinMesh);

  /* ---- Ruban satiné champagne ---- */
  const satinMat = new THREE.MeshPhysicalMaterial({
    color: 0xe8c48a, roughness: 0.38, metalness: 0.08, sheen: 1.0,
    sheenColor: new THREE.Color(0xffd9a0), sheenRoughness: 0.45, side: THREE.DoubleSide, envMapIntensity: 1.0,
  });
  satinMat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uReveals });
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", `#include <common>\n uniform vec3 uReveals;`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>\n transformed *= smoothstep(uv.x, uv.x + 0.05, uReveals.x * 1.08);`);
  };
  const satinMesh = new THREE.Mesh(buildStrip(tree.surface, { turns: 3.0, width: 0.3, rOff: 0.05, y0: 2.0, y1: 10.8, phase: 2.0 }), satinMat);
  satinMesh.frustumCulled = false;
  group.add(reflected(satinMesh));

  return { group, core: { mesh: coreMesh, light: coreLight, mat: coreMat, glow: coreGlow } };
}
