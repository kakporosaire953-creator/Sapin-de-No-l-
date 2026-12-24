import * as THREE from "three";
import { TubeBuilder, U } from "./builder";
import { around } from "./particles";
import { rng } from "./tree";
import type { Atlas } from "./textures";
import type { Quality } from "./quality";

export const H = {
  uHolo: { value: 0 },
  uFrag: { value: 0 },
  uSpeed: { value: 0 },
};

export function createHolograms(atlas: Atlas, code: { texture: THREE.Texture; widths: number[] }, q: Quality) {
  const group = new THREE.Group();
  const rand = rng(616);
  const additive = {
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  } as const;

  /* ---- Anneaux gradués ---- */
  const rings = new THREE.Group();
  const ringDefs = [
    { r: 5.5, w: 0.3, y: 2.9, tilt: [0.1, 0.06], speed: 0.05, ticks: 180, col: "#ffc266", order: 0 },
    { r: 4.45, w: 0.2, y: 5.6, tilt: [-0.13, 0.1], speed: -0.08, ticks: 120, col: "#6cc6ff", order: 0.25 },
    { r: 3.0, w: 0.17, y: 8.6, tilt: [0.16, -0.12], speed: 0.11, ticks: 90, col: "#ffd694", order: 0.5 },
  ];
  for (const d of ringDefs) {
    const g = new THREE.RingGeometry(d.r - d.w, d.r, 160, 1);
    const p = g.attributes.position;
    const uv = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const y = p.getY(i);
      uv.setXY(i, x / d.r, y / d.r);
    }
    const mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        ...additive,
        uniforms: { ...U, ...H, uCol: { value: new THREE.Color(d.col) } },
        vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */ `
          uniform float uTime, uHolo; uniform vec3 uCol; varying vec2 vUv;
          void main() {
            float a = atan(vUv.y, vUv.x) / 6.28318 + 0.5;
            float r = (length(vUv) - ${(1 - d.w / d.r).toFixed(4)}) / ${(d.w / d.r).toFixed(4)};
            float seg = a * ${d.ticks.toFixed(1)};
            float major = step(0.5, mod(floor(seg), 10.0)) < 0.5 ? 1.0 : 0.0;
            float tick = smoothstep(0.42, 0.5, abs(fract(seg) - 0.5)) * step(1.0 - (0.28 + major * 0.4), r);
            float rim = smoothstep(0.93, 0.99, r);
            float inner = smoothstep(0.07, 0.0, r) * step(0.25, fract(a * 9.0));
            float sweep = pow(fract(a - uTime * ${d.speed.toFixed(3)} * 1.6), 9.0);
            float arc = step(0.12, r) * step(r, 0.3) * step(0.55, fract(a * 3.0 + uTime * 0.02)) * 0.5;
            float reveal = smoothstep(a * 0.6 + ${(d.order * 0.4).toFixed(2)}, a * 0.6 + ${(d.order * 0.4 + 0.12).toFixed(2)}, uHolo * 1.1);
            float v = tick * 0.55 + rim * (0.42 + sweep * 2.6) + inner * 0.35 + arc * 0.35 + sweep * 0.16;
            gl_FragColor = vec4(uCol * v * reveal, 1.0);
          }`,
      }),
    );
    mesh.rotation.x = -Math.PI / 2;
    const pivot = new THREE.Group();
    pivot.position.y = d.y;
    pivot.rotation.set(d.tilt[0], 0, d.tilt[1]);
    pivot.add(mesh);
    pivot.userData.speed = d.speed;
    mesh.renderOrder = 5;
    rings.add(pivot);
  }
  group.add(rings);

  /* ---- Panneaux d'interface, très discrets ---- */
  const panelSpots = [
    { az: 0.95, y: 7.6, gap: 1.5, s: 1.35, i: 0 },
    { az: 1.95, y: 4.4, gap: 1.3, s: 1.4, i: 2 },
    { az: 2.75, y: 8.4, gap: 1.35, s: 1.15, i: 1 },
    { az: 5.0, y: 6.7, gap: 1.5, s: 1.25, i: 3 },
  ];
  const pg = new THREE.PlaneGeometry(1, 1, 8, 1);
  const panels = new THREE.InstancedMesh(
    pg,
    new THREE.ShaderMaterial({
      ...additive,
      uniforms: { ...U, ...H, uMap: { value: atlas.texture } },
      vertexShader: /* glsl */ `
        attribute vec4 aRect; attribute float aPh; uniform float uTime;
        varying vec2 vUv; varying vec2 vL; varying float vPh;
        void main() {
          vL = uv; vUv = aRect.xy + uv * aRect.zw; vPh = aPh;
          vec3 p = position; p.z -= p.x * p.x * 0.5; // légère courbure
          vec4 w = instanceMatrix * vec4(p, 1.0);
          w.y += sin(uTime * 0.5 + aPh * 6.0) * 0.07;
          gl_Position = projectionMatrix * modelViewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap; uniform float uTime, uHolo;
        varying vec2 vUv; varying vec2 vL; varying float vPh;
        void main() {
          float vis = smoothstep(0.45 + vPh * 0.2, 0.75 + vPh * 0.2, uHolo);
          vis *= 0.7 + 0.3 * sin(uTime * 0.6 + vPh * 9.0);
          if (vis < 0.01) discard;
          vec4 t = texture2D(uMap, vUv);
          float scan = 0.86 + 0.14 * sin(vL.y * 190.0 - uTime * 3.0);
          float sweep = exp(-pow((vL.y - fract(uTime * 0.13 + vPh)) * 16.0, 2.0)) * 0.35;
          gl_FragColor = vec4(t.rgb * t.a * (0.62 + sweep) * scan * vis, 1.0);
        }`,
    }),
    panelSpots.length,
  );
  const rects: number[] = [];
  const m = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  panelSpots.forEach((s, i) => {
    quat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2 - s.az);
    m.compose(around(s.az, s.y, s.gap), quat, new THREE.Vector3(s.s, s.s, s.s));
    panels.setMatrixAt(i, m);
    rects.push(...atlas.rect(`panel${s.i}`));
  });
  pg.setAttribute("aRect", new THREE.InstancedBufferAttribute(new Float32Array(rects), 4));
  pg.setAttribute("aPh", new THREE.InstancedBufferAttribute(new Float32Array(panelSpots.map((_, i) => i / 4)), 1));
  panels.frustumCulled = false;
  panels.renderOrder = 5;
  group.add(panels);

  /* ---- Éclats de code : apparaissent, se lisent, se dissolvent ---- */
  const F = q.tier === "legere" ? 11 : 16;
  const fg = new THREE.PlaneGeometry(1, 1);
  const frags = new THREE.InstancedMesh(
    fg,
    new THREE.ShaderMaterial({
      ...additive,
      uniforms: { ...U, ...H, uMap: { value: code.texture } },
      vertexShader: /* glsl */ `
        attribute vec4 aRect; attribute vec4 aF;
        uniform float uTime, uFrag; varying vec2 vUv; varying float vA; varying vec2 vL;
        void main() {
          vL = uv; vUv = aRect.xy + uv * aRect.zw;
          float life = fract(uTime * (0.035 + aF.w * 0.02) + aF.z);
          vA = smoothstep(0.0, 0.14, life) * smoothstep(0.62, 0.42, life) * uFrag;
          vec3 c = instanceMatrix[3].xyz;
          float th = uTime * 0.03 * (aF.w > 0.5 ? 1.0 : -1.0) + life * 0.5;
          c.xz = mat2(cos(th), sin(th), -sin(th), cos(th)) * c.xz;
          c.y += life * 0.9;
          vec4 mv = modelViewMatrix * vec4(c, 1.0);
          mv.xy += position.xy * vec2(aF.x, aF.y);
          vA *= smoothstep(1.2, 3.0, -mv.z);
          gl_Position = vA < 0.005 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap; varying vec2 vUv; varying float vA; varying vec2 vL;
        float h(vec2 p) { return fract(sin(dot(p, vec2(12.9, 78.2))) * 43758.5); }
        void main() {
          vec4 t = texture2D(uMap, vUv);
          // Dissolution en grains, pas en simple fondu
          float grain = h(floor(vL * vec2(220.0, 16.0)));
          float keep = smoothstep(grain * 0.7, grain * 0.7 + 0.3, vA);
          gl_FragColor = vec4(t.rgb * t.a * keep * 0.8, 1.0);
        }`,
    }),
    F,
  );
  const fr: number[] = [];
  const ff: number[] = [];
  for (let i = 0; i < F; i++) {
    const line = i % 16;
    const w = code.widths[line];
    const p = around(i * 2.399, 2.0 + ((i * 0.618) % 1) * 8.2, 0.75 + rand() * 1.3);
    m.makeTranslation(p.x, p.y, p.z);
    frags.setMatrixAt(i, m);
    fr.push(0, 1 - (line + 1) / 16, w, 1 / 16);
    const hgt = 0.17 + rand() * 0.05;
    ff.push(hgt * w * 16, hgt, rand(), rand());
  }
  fg.setAttribute("aRect", new THREE.InstancedBufferAttribute(new Float32Array(fr), 4));
  fg.setAttribute("aF", new THREE.InstancedBufferAttribute(new Float32Array(ff), 4));
  frags.frustumCulled = false;
  frags.renderOrder = 6;
  group.add(frags);

  /* ---- Micro-constellations ---- */
  const cp: number[] = [];
  const cs: number[] = [];
  const dots: number[] = [];
  const clusters = q.tier === "legere" ? 6 : 10;
  for (let i = 0; i < clusters; i++) {
    const c = around(i * 2.1 + 0.4, 3 + ((i * 0.618) % 1) * 7.5, 1.9 + rand() * 1.6);
    const pts = Array.from({ length: 6 }, () => c.clone().add(new THREE.Vector3((rand() - 0.5) * 1.5, (rand() - 0.5) * 1.5, (rand() - 0.5) * 1.5)));
    pts.forEach((p, k) => {
      dots.push(p.x, p.y, p.z);
      const n = pts[(k + 1) % pts.length];
      if (k < 5) {
        cp.push(p.x, p.y, p.z, n.x, n.y, n.z);
        cs.push(i / clusters, i / clusters);
      }
      if (k === 2) {
        cp.push(p.x, p.y, p.z, pts[5].x, pts[5].y, pts[5].z);
        cs.push(i / clusters, i / clusters);
      }
    });
  }
  const cg = new THREE.BufferGeometry();
  cg.setAttribute("position", new THREE.Float32BufferAttribute(cp, 3));
  cg.setAttribute("aS", new THREE.Float32BufferAttribute(cs, 1));
  const cl = new THREE.LineSegments(
    cg,
    new THREE.ShaderMaterial({
      ...additive,
      uniforms: { ...U, ...H },
      vertexShader: /* glsl */ `attribute float aS; varying float vS; void main() { vS = aS; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform float uTime, uHolo; varying float vS;
        void main() { float a = max(0.0, sin(uTime * 0.35 + vS * 14.0)); gl_FragColor = vec4(mix(vec3(1.0, 0.78, 0.45), vec3(0.45, 0.78, 1.0), step(0.6, vS)) * a * 0.24 * uHolo, 1.0); }`,
    }),
  );
  cl.frustumCulled = false;
  group.add(cl);
  const dg = new THREE.BufferGeometry();
  dg.setAttribute("position", new THREE.Float32BufferAttribute(dots, 3));
  dg.setAttribute("aS", new THREE.Float32BufferAttribute(dots.filter((_, i) => i % 3 === 0).map((_, i) => Math.floor(i / 6) / clusters), 1));
  const cd = new THREE.Points(
    dg,
    new THREE.ShaderMaterial({
      ...additive,
      uniforms: { ...U, ...H },
      vertexShader: /* glsl */ `
        attribute float aS; uniform float uPix, uTime, uHolo; varying float vA;
        void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vA = max(0.0, sin(uTime * 0.35 + aS * 14.0)) * uHolo; gl_PointSize = clamp(uPix * 0.09 / -mv.z, 1.0, 16.0); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: /* glsl */ `varying float vA; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vec3(1.0, 0.86, 0.6) * pow(max(0.0, 1.0 - d), 2.0) * vA * 1.3, 1.0); }`,
    }),
  );
  cd.frustumCulled = false;
  group.add(cd);

  /* ---- Flux lumineux qui traversent l'environnement ---- */
  const flux = new TubeBuilder();
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + rand();
    const r = 11 + rand() * 9;
    const y = 1.5 + rand() * 11;
    const pts: THREE.Vector3[] = [];
    for (let s = 0; s <= 80; s++) {
      const t = s / 80;
      const th = a + t * 2.4;
      pts.push(new THREE.Vector3(Math.cos(th) * (r + Math.sin(t * 6 + i) * 1.6), y + Math.sin(t * 5 + i * 2) * 1.4 + t * 2, Math.sin(th) * (r + Math.sin(t * 6 + i) * 1.6)));
    }
    flux.tube(pts, 0.014, 4, i / 7);
  }
  const fluxMesh = new THREE.Mesh(
    flux.build(),
    new THREE.ShaderMaterial({
      ...additive,
      uniforms: { ...U, ...H },
      vertexShader: /* glsl */ `attribute float aSeed; varying vec2 vI; varying float vBack; void main() { vI = vec2(uv.y, aSeed); vBack = smoothstep(0.55, 0.0, dot(normalize(position.xz), normalize(cameraPosition.xz))); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform float uTime, uHolo; varying vec2 vI; varying float vBack;
        void main() {
          float ends = smoothstep(0.0, 0.2, vI.x) * smoothstep(1.0, 0.8, vI.x);
          float p = pow(fract(vI.x - uTime * (0.05 + vI.y * 0.04) + vI.y * 5.0), 18.0);
          vec3 c = mix(vec3(1.0, 0.7, 0.32), vI.y > 0.8 ? vec3(0.6, 0.42, 1.0) : vec3(0.35, 0.7, 1.0), step(0.55, vI.y));
          gl_FragColor = vec4(c * (0.03 + p * 2.2) * ends * uHolo * vBack, 1.0);
        }`,
    }),
  );
  fluxMesh.frustumCulled = false;
  group.add(fluxMesh);

  /* ---- Lignes de concentration manga, derrière l'arbre, au moment des transformations ---- */
  const speed = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.ShaderMaterial({
      ...additive,
      depthTest: true,
      uniforms: { ...U, ...H },
      vertexShader: /* glsl */ `
        varying vec2 vUv; varying float vY;
        void main() {
          vUv = uv * 2.0 - 1.0; vY = 6.6 + position.y * 62.0;
          vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          mv.xy += position.xy * 62.0; mv.z -= 7.0;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime, uSpeed; varying vec2 vUv; varying float vY;
        float h(float n) { return fract(sin(n * 78.233) * 43758.5453); }
        void main() {
          if (uSpeed < 0.004) discard;
          float r = length(vUv);
          float a = (atan(vUv.y, vUv.x) / 6.28318 + 0.5);
          float beat = floor(uTime * 12.0); // animé « sur deux », comme un dessin animé
          float v = 0.0;
          for (int i = 0; i < 2; i++) {
            float n = i == 0 ? 132.0 : 71.0;
            float id = floor(a * n);
            float k = h(id + beat * 3.7 + float(i) * 51.0);
            float start = 0.24 + 0.34 * h(id * 1.7 + beat);
            float w = abs(fract(a * n) - 0.5) * 2.0;
            v += step(0.45, k) * smoothstep(0.0, 0.06, (r - start) * 0.9 - w * 0.34) * (0.35 + 0.65 * k);
          }
          gl_FragColor = vec4(vec3(1.0, 0.84, 0.55) * v * uSpeed * smoothstep(1.0, 0.45, r) * smoothstep(-1.0, 5.0, vY) * 0.42, 1.0);
        }`,
    }),
  );
  speed.position.y = 6.6;
  speed.frustumCulled = false;
  speed.renderOrder = -1;
  group.add(speed);

  return { group, rings, speed };
}
