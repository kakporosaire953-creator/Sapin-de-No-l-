import * as THREE from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { REFLECT, U, reflected } from "./builder";
import { DIM } from "./state";
import { rng } from "./tree";
import { createEngraving, createForestTexture } from "./textures";
import type { Quality } from "./quality";

export const E = {
  uSky: { value: 0.2 },
  uAmb: { value: 0 },
};

/** Studio nocturne miniature : c'est lui que l'on voit dans l'or, l'émail et le verre. */
export function createEnvironmentMap(renderer: THREE.WebGLRenderer) {
  const s = new THREE.Scene();
  const add = (hex: string, intensity: number, w: number, h: number, pos: [number, number, number]) => {
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(intensity), side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    mesh.position.set(...pos);
    mesh.lookAt(0, 0, 0);
    s.add(mesh);
  };
  const room = new THREE.Mesh(
    new THREE.SphereGeometry(30, 24, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: `varying vec3 vP; void main() { vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `varying vec3 vP; void main() {
        float h = vP.y;
        vec3 c = mix(vec3(0.012, 0.022, 0.045), vec3(0.05, 0.075, 0.13), smoothstep(-0.2, 0.9, h));
        c += vec3(0.32, 0.19, 0.07) * exp(-pow((h + 0.22) * 5.0, 2.0));
        gl_FragColor = vec4(c, 1.0); }`,
    }),
  );
  s.add(room);
  add("#ffe2b0", 9, 7, 12, [12, 9, 9]);
  add("#fff1da", 6, 3, 14, [-13, 6, 8]);
  add("#ffca7a", 7, 10, 3, [0, 15, -3]);
  add("#4c9dff", 5, 2.2, 12, [-12, 3, -11]);
  add("#8a5cff", 3.2, 1.8, 10, [13, 2, -12]);
  add("#1f9a68", 2.2, 12, 4, [0, -4, 16]);
  const rand = rng(3);
  const dot = new THREE.SphereGeometry(0.24, 8, 6);
  for (let i = 0; i < 90; i++) {
    const m = new THREE.Mesh(dot, new THREE.MeshBasicMaterial({ color: new THREE.Color(rand() < 0.85 ? "#ffc067" : "#8fd0ff").multiplyScalar(9 + rand() * 18) }));
    const a = rand() * 6.283;
    const y = (rand() - 0.4) * 14;
    m.position.set(Math.cos(a) * 14, y, Math.sin(a) * 14);
    s.add(m);
  }
  const pm = new THREE.PMREMGenerator(renderer);
  const target = pm.fromScene(s, 0.012);
  pm.dispose();
  s.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.geometry.dispose();
      (o.material as THREE.Material).dispose();
    }
  });
  return target;
}

function sky() {
  const g = new THREE.Group();
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(110, 32, 20),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: { ...U, ...E },
      vertexShader: `varying vec3 vP; void main() { vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform float uTime, uSky; varying vec3 vP;
        float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        void main() {
          float y = vP.y;
          vec3 c = mix(vec3(0.0035, 0.0062, 0.0125), vec3(0.0012, 0.002, 0.0052), smoothstep(-0.05, 0.6, y));
          c += vec3(0.007, 0.013, 0.02) * exp(-abs(y) * 7.0);
          // Voile d'aurore, à peine perceptible
          float a = atan(vP.z, vP.x);
          vec2 q = vec2(cos(a), sin(a)) * 2.2;
          float band = n(q * 1.4 + vec2(uTime * 0.015, 0.0)) * n(q * 3.1 - uTime * 0.01 + 7.0);
          float curtain = exp(-pow((y - 0.16 - band * 0.35) * 5.0, 2.0)) * smoothstep(0.12, 0.5, band);
          c += mix(vec3(0.006, 0.05, 0.034), vec3(0.024, 0.015, 0.055), smoothstep(0.15, 0.55, y)) * curtain;
          gl_FragColor = vec4(c * uSky, 1.0);
        }`,
    }),
  );
  dome.renderOrder = -10;
  g.add(dome);

  const rand = rng(12);
  const N = 1300;
  const p: number[] = [];
  const s: number[] = [];
  for (let i = 0; i < N; i++) {
    const a = rand() * 6.283;
    const y = Math.pow(rand(), 0.8) * 0.96 + 0.02;
    const r = Math.sqrt(1 - y * y);
    p.push(Math.cos(a) * r * 95, y * 95, Math.sin(a) * r * 95);
    s.push(rand(), rand());
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
  sg.setAttribute("aS", new THREE.Float32BufferAttribute(s, 2));
  const stars = new THREE.Points(
    sg,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { ...U, ...E },
      vertexShader: /* glsl */ `
        attribute vec2 aS; uniform float uTime, uPix, uSky; varying vec3 vC;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          float t = 0.6 + 0.4 * sin(uTime * (0.4 + aS.y * 1.6) + aS.x * 50.0);
          vC = mix(vec3(0.75, 0.85, 1.0), vec3(1.0, 0.86, 0.62), step(0.6, aS.y)) * t * mix(0.18, 1.0, pow(aS.x, 6.0)) * uSky;
          gl_PointSize = clamp(uPix * mix(0.11, 0.3, pow(aS.x, 8.0)) / -mv.z, 1.0, 6.0);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `varying vec3 vC; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vC * max(0.0, 1.0 - d), 1.0); }`,
    }),
  );
  stars.renderOrder = -9;
  g.add(stars);
  return g;
}

function ground(q: Quality) {
  const fragment = (reflect: boolean) => /* glsl */ `
    uniform sampler2D tDiffuse; uniform vec3 color; uniform float uLights, uStar, uAmb, uTime;
    varying vec4 vUvR; varying vec3 vW;
    float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
    void main() {
      float r = length(vW.xz);
      float patches = n(vW.xz * 0.32) * 0.6 + n(vW.xz * 0.9 + 4.0) * 0.3 + n(vW.xz * 3.1) * 0.1;
      float snow = smoothstep(0.42, 0.72, patches + smoothstep(6.0, 17.0, r) * 0.35 - smoothstep(5.0, 2.6, r) * 0.2);
      float micro = n(vW.xz * 7.0) * 0.5 + n(vW.xz * 19.0) * 0.5;
      vec3 ice = vec3(0.0022, 0.0042, 0.0075);
      // Halo chaud des guirlandes sur la neige
      float warm = exp(-pow(r * 0.2, 1.5)) * uLights + exp(-r * 0.34) * uStar * 0.25;
      vec3 lit = vec3(1.0, 0.66, 0.31) * warm;
      vec3 c = ice + vec3(0.0085, 0.0135, 0.023) * uAmb * (0.3 + snow);
      c += mix(vec3(0.03), vec3(0.24), snow) * lit * (0.55 + micro * 0.5);
      ${
        reflect
          ? /* glsl */ `
      vec2 uv = vUvR.xy / vUvR.w;
      vec2 jitter = (vec2(n(vW.xz * 2.2), n(vW.xz * 2.2 + 9.0)) - 0.5) * 0.012;
      float spread = 0.0022 + smoothstep(2.0, 12.0, r) * 0.004 + snow * 0.012;
      vec3 refl = vec3(0.0);
      for (int i = 0; i < 9; i++) {
        float k = float(i) - 4.0;
        vec2 o = vec2(k * 0.35 + (h(gl_FragCoord.xy + k) - 0.5) * 1.4, k * 1.5) * spread;
        refl += min(texture2D(tDiffuse, uv + jitter + o).rgb, vec3(4.0));
      }
      c += refl / 9.0 * mix(0.62, 0.05, snow);`
          : /* glsl */ `
      c += lit * (1.0 - snow) * 0.06 * (0.5 + 0.5 * sin(vW.x * 3.0 + micro * 6.0));`
      }
      float glint = step(0.9965, h(floor(vW.xz * 46.0))) * snow;
      c += vec3(1.0, 0.88, 0.7) * glint * (warm * 1.6 + uAmb * 0.06) * (0.5 + 0.5 * sin(uTime * 1.5 + h(floor(vW.xz * 46.0) + 3.0) * 60.0));
      float fade = smoothstep(34.0, 9.0, r);
      gl_FragColor = vec4(c * fade + vec3(0.0052, 0.0098, 0.0165) * uAmb * (1.0 - fade), 1.0);
    }`;
  const vertex = /* glsl */ `
    uniform mat4 textureMatrix; varying vec4 vUvR; varying vec3 vW;
    void main() {
      vUvR = textureMatrix * vec4(position, 1.0);
      vW = (modelMatrix * vec4(position, 1.0)).xyz;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`;
  const geo = new THREE.CircleGeometry(70, 48);
  const uniforms = {
    color: { value: null },
    tDiffuse: { value: null },
    textureMatrix: { value: null },
    uLights: { value: 0 }, uStar: { value: 0 }, uAmb: { value: 0 }, uTime: { value: 0 },
  };
  let mesh: THREE.Mesh;
  if (q.reflection) {
    const r = new Reflector(geo, {
      textureWidth: Math.round(q.reflection * 1.6),
      textureHeight: q.reflection,
      multisample: 0,
      clipBias: 0.002,
      shader: { name: "GlaceNoire", uniforms, vertexShader: vertex, fragmentShader: fragment(true) },
    });
    // La caméra miroir ne voit que les objets lumineux et un occulteur : pas de second rendu du feuillage.
    const inner = r as unknown as { getReflectionCamera: (c: THREE.Camera) => THREE.Camera };
    const original = inner.getReflectionCamera.bind(r);
    inner.getReflectionCamera = (c) => {
      const cam = original(c);
      cam.layers.set(REFLECT);
      cam.layers.enable(2);
      return cam;
    };
    mesh = r;
  } else {
    const u = { ...uniforms, color: { value: new THREE.Color() }, textureMatrix: { value: new THREE.Matrix4() } };
    mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: u, vertexShader: vertex, fragmentShader: fragment(false) }));
  }
  // Uniforms partagés (le Reflector clone les siens)
  const mu = (mesh.material as THREE.ShaderMaterial).uniforms;
  mu.uLights = U.uLights;
  mu.uStar = U.uStar;
  mu.uTime = U.uTime;
  mu.uAmb = E.uAmb;
  mesh.rotation.x = -Math.PI / 2;
  mesh.renderOrder = -5;
  return mesh;
}

function pedestal(q: Quality) {
  const g = new THREE.Group();
  const dark = new THREE.MeshStandardMaterial({ color: 0x0d1417, metalness: 0.82, roughness: 0.3, envMapIntensity: 0.9 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xe8b45a, metalness: 1, roughness: 0.2, envMapIntensity: 1.3 });
  const seg = q.tier === "legere" ? 72 : 144;

  const prof = [
    [0, 0.0], [2.95, 0.0], [2.98, 0.03], [2.98, 0.2], [2.93, 0.25], [2.42, 0.25], [2.38, 0.29], [2.38, 0.5], [2.33, 0.55],
    [1.78, 0.55], [1.72, 0.6], [1.66, 0.8], [1.6, 0.86], [1.05, 0.86], [0.9, 0.9], [0.5, 0.92], [0, 0.92],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const body = new THREE.Mesh(new THREE.LatheGeometry(prof, seg), dark);
  body.receiveShadow = q.shadows > 0;
  g.add(reflected(body));

  const trims = mergeGeometries(
    [[2.98, 0.225, 0.014], [2.4, 0.275, 0.01], [2.38, 0.525, 0.014], [1.62, 0.835, 0.016], [0.9, 0.905, 0.012]].map(([r, y, t]) =>
      new THREE.TorusGeometry(r, t, 8, seg).rotateX(Math.PI / 2).translate(0, y, 0),
    ),
  )!;
  g.add(reflected(new THREE.Mesh(trims, gold)));

  // Contreforts dorés : la touche architecturale
  const fin = new THREE.InstancedMesh(new RoundedBoxGeometry(0.62, 0.05, 0.045, 1, 0.015), gold, 16);
  const m = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const tiltQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -0.46);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    quat.setFromAxisAngle(up, -a).multiply(tiltQ);
    m.compose(new THREE.Vector3(Math.cos(a) * 2.0, 0.69, Math.sin(a) * 2.0), quat, new THREE.Vector3(1, 1, 1));
    fin.setMatrixAt(i, m);
  }
  g.add(reflected(fin));

  // Lignes de lumière et circuits du plateau
  const lineMat = (kind: number, r: number) =>
    new THREE.ShaderMaterial({
      uniforms: { ...U, uR: { value: r } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      vertexShader: `varying vec2 vUv; varying vec3 vP; void main() { vUv = uv; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader:
        kind === 0
          ? /* glsl */ `
        uniform float uTime, uLights, uStar; varying vec2 vUv;
        void main() {
          float a = vUv.x;
          float dash = step(0.12, fract(a * 48.0));
          float run = pow(fract(a * 3.0 - uTime * 0.09), 8.0);
          vec3 c = mix(vec3(1.0, 0.62, 0.22), vec3(1.0, 0.86, 0.6), run);
          gl_FragColor = vec4(c * dash * (0.42 + run * 3.4) * (0.12 + uLights), 1.0);
        }`
          : /* glsl */ `
        uniform float uTime, uLights; varying vec3 vP;
        float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 45758.5); }
        void main() {
          // Pistes de circuit gravées en couronne
          float r = length(vP.xz); float a = atan(vP.z, vP.x) / 6.28318 + 0.5;
          vec2 g = vec2(a * 72.0, r * 13.0); vec2 id = floor(g); vec2 f = fract(g) - 0.5;
          float k = h(id);
          float line = k < 0.5 ? smoothstep(0.09, 0.04, abs(f.x)) : smoothstep(0.09, 0.04, abs(f.y));
          float pad = smoothstep(0.24, 0.18, length(f)) * step(0.82, h(id + 7.0));
          float run = pow(fract(r * 0.8 - uTime * 0.22 + h(vec2(id.x, 1.0))), 6.0);
          gl_FragColor = vec4(vec3(1.0, 0.64, 0.25) * (line * 0.11 + pad * 0.5 + (line + pad) * run * 0.9) * (0.1 + uLights), 1.0);
        }`,
    });
  const strip = (r: number, y: number, h: number) => {
    const s = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg, 1, true), lineMat(0, r));
    s.position.y = y;
    g.add(reflected(s));
  };
  strip(2.995, 0.06, 0.028);
  strip(2.395, 0.33, 0.024);
  const plateau = (r0: number, r1: number, y: number) => {
    const s = new THREE.Mesh(new THREE.RingGeometry(r0, r1, seg, 1).rotateX(-Math.PI / 2), lineMat(1, r1));
    s.position.y = y;
    g.add(s);
  };
  plateau(2.42, 2.9, 0.256);
  plateau(1.82, 2.3, 0.556);
  plateau(0.95, 1.56, 0.866);

  // Devise gravée
  const eng = createEngraving();
  eng.repeat.set(2, 1);
  const band = new THREE.Mesh(
    new THREE.CylinderGeometry(2.99, 2.99, 0.12, seg, 1, true),
    new THREE.ShaderMaterial({
      uniforms: { ...U, uMap: { value: eng } },
      transparent: true,
      depthWrite: false,
      vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform sampler2D uMap; uniform float uLights; varying vec2 vUv;
        void main() { vec4 t = texture2D(uMap, vec2(vUv.x * 5.0, vUv.y)); gl_FragColor = vec4(t.rgb * (0.12 + uLights * 0.75), t.a); }`,
    }),
  );
  band.position.y = 0.138;
  g.add(band);
  return g;
}

function gifts(q: Quality) {
  const g = new THREE.Group();
  const defs: [number, number, number, number, string][] = [
    // azimut, rayon, taille, rotation, couleur
    [0.55, 3.85, 0.92, 0.3, "#0b5b3e"], [0.86, 4.35, 0.6, -0.5, "#efe2c6"], [1.9, 3.9, 0.78, 0.9, "#12214a"],
    [2.9, 4.0, 0.95, 0.2, "#efe2c6"], [3.2, 4.6, 0.58, 0.8, "#101418"], [4.3, 3.9, 0.8, -0.3, "#0b5b3e"],
    [5.35, 3.95, 0.86, 0.5, "#efe2c6"], [5.68, 4.4, 0.62, 1.2, "#0b5b3e"], [-0.2, 4.75, 0.5, 0.4, "#12214a"],
  ];
  const paper = new THREE.InstancedMesh(
    new RoundedBoxGeometry(1, 0.8, 1, 2, 0.03).translate(0, 0.4, 0),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.36, metalness: 0.25, envMapIntensity: 0.9 }),
    defs.length,
  );
  const loops: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    loops.push(new THREE.TorusGeometry(0.13, 0.03, 8, 22).scale(1.25, 0.8, 1.6).rotateZ(s * 0.5).translate(s * 0.15, 0.9, 0));
    loops.push(new THREE.TorusGeometry(0.1, 0.026, 8, 22).scale(1.2, 0.8, 1.6).rotateZ(s * 0.6).rotateY(1.4).translate(0, 0.885, s * 0.12));
  }
  const ribbonGeo = mergeGeometries([
    new THREE.BoxGeometry(0.13, 0.816, 1.016).translate(0, 0.4, 0),
    new THREE.BoxGeometry(1.016, 0.816, 0.13).translate(0, 0.4, 0),
    new THREE.SphereGeometry(0.055, 12, 8).translate(0, 0.86, 0),
    ...loops,
  ])!;
  const ribbon = new THREE.InstancedMesh(
    ribbonGeo,
    new THREE.MeshStandardMaterial({ color: 0xe6b055, metalness: 1, roughness: 0.27, envMapIntensity: 1.25 }),
    defs.length,
  );
  const m = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  defs.forEach(([a, r, s, rot, col], i) => {
    m.compose(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r), quat.setFromAxisAngle(up, rot), new THREE.Vector3(s, s * (0.75 + (i % 3) * 0.2), s));
    paper.setMatrixAt(i, m);
    ribbon.setMatrixAt(i, m);
    paper.setColorAt(i, new THREE.Color(col));
  });
  for (const x of [paper, ribbon]) {
    x.castShadow = x.receiveShadow = q.shadows > 0;
    x.frustumCulled = false;
    g.add(reflected(x));
  }
  return g;
}

function forest() {
  const N = 74;
  const geo = new THREE.PlaneGeometry(1, 2);
  geo.translate(0, 1, 0);
  const rand = rng(55);
  const mesh = new THREE.InstancedMesh(
    geo,
    new THREE.ShaderMaterial({
      uniforms: { ...U, ...E, uMap: { value: createForestTexture() } },
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        attribute vec2 aV; varying vec2 vUv; varying float vD; varying float vH; varying float vBack;
        void main() {
          vUv = vec2(uv.x * 0.25 + aV.x, uv.y); vD = aV.y; vH = uv.y;
          vec3 c = instanceMatrix[3].xyz; vec2 s = vec2(instanceMatrix[0].x, instanceMatrix[1].y);
          // Jamais d'arbre lointain entre la caméra et le sapin
          vBack = smoothstep(0.45, 0.0, dot(normalize(c.xz), normalize(cameraPosition.xz))) * smoothstep(9.0, 17.0, distance(c.xz, cameraPosition.xz));
          vec3 right = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]));
          vec3 p = c + right * position.x * s.x + vec3(0.0, position.y * s.y, 0.0);
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap; uniform float uAmb, uLights; varying vec2 vUv; varying float vD; varying float vH; varying float vBack;
        void main() {
          float a = texture2D(uMap, vUv).a * vBack;
          if (a < 0.004) discard;
          vec3 c = mix(vec3(0.0028, 0.0085, 0.0088), vec3(0.0042, 0.008, 0.0155), vD) * (0.5 + uAmb) + vec3(0.012, 0.008, 0.003) * uLights * (1.0 - vD) * (1.0 - vH);
          a *= smoothstep(0.0, 0.16, vH) * mix(0.95, 0.6, vD);
          gl_FragColor = vec4(c, a * (0.25 + uAmb));
        }`,
    }),
    N,
  );
  const v: number[] = [];
  const m = new THREE.Matrix4();
  for (let i = 0; i < N; i++) {
    const far = rand();
    const r = 21 + far * 24;
    const a = (i / N) * Math.PI * 2 + rand() * 0.1;
    const s = 4.4 + rand() * 4.6;
    m.makeScale(s, s, 1).setPosition(Math.cos(a) * r, -0.4, Math.sin(a) * r);
    mesh.setMatrixAt(i, m);
    v.push(Math.floor(rand() * 4) * 0.25, far);
  }
  geo.setAttribute("aV", new THREE.InstancedBufferAttribute(new Float32Array(v), 2));
  mesh.frustumCulled = false;
  mesh.renderOrder = -4;
  return mesh;
}

function mist(q: Quality) {
  const N = q.tier === "legere" ? 9 : 18;
  const geo = new THREE.PlaneGeometry(1, 1);
  const mesh = new THREE.InstancedMesh(
    geo,
    new THREE.ShaderMaterial({
      uniforms: { ...U, ...E },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute vec3 aM; uniform float uTime; varying vec2 vUv; varying vec3 vM; varying float vNear;
        void main() {
          vUv = uv; vM = aM;
          float a = aM.x + uTime * 0.012 * (aM.z > 0.5 ? 1.0 : -1.0);
          vec4 mv = viewMatrix * vec4(cos(a) * aM.y, 0.5 + aM.z * 1.4, sin(a) * aM.y, 1.0);
          vNear = smoothstep(3.0, 9.0, -mv.z);
          mv.xy += position.xy * vec2(15.0, 4.6) * (0.8 + aM.z * 0.6);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime, uAmb, uLights; varying vec2 vUv; varying vec3 vM; varying float vNear;
        float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        void main() {
          vec2 p = vUv * 2.0 - 1.0;
          float a = pow(max(0.0, 1.0 - dot(p, p)), 1.6);
          a *= 0.35 + 0.65 * n(vUv * vec2(5.0, 3.0) + vec2(uTime * 0.04, vM.x * 9.0));
          vec3 c = mix(vec3(0.05, 0.085, 0.14) * uAmb, vec3(0.32, 0.2, 0.09) * uLights, exp(-vM.y * 0.2));
          gl_FragColor = vec4(c * a * 0.085 * vNear, 1.0);
        }`,
    }),
    N,
  );
  const rand = rng(18);
  const a: number[] = [];
  const m = new THREE.Matrix4();
  for (let i = 0; i < N; i++) {
    a.push((i / N) * 6.283 * 1.7, 3.5 + rand() * 12, rand());
    mesh.setMatrixAt(i, m);
  }
  geo.setAttribute("aM", new THREE.InstancedBufferAttribute(new Float32Array(a), 3));
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  return mesh;
}

/** Faisceau doux qui descend de l'étoile : lumière volumétrique simulée. */
function beam() {
  const geo = new THREE.CylinderGeometry(0.25, 5.6, 12.4, 64, 1, true);
  const mesh = new THREE.Mesh(
    geo,
    new THREE.ShaderMaterial({
      uniforms: { ...U },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        varying vec3 vN; varying vec3 vV; varying vec2 vUv;
        void main() { vUv = uv; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: /* glsl */ `
        uniform float uStar, uTime; varying vec3 vN; varying vec3 vV; varying vec2 vUv;
        void main() {
          float f = pow(min(1.0, abs(dot(normalize(vN + 1e-5), normalize(vV)))), 2.4);
          float shafts = 0.6 + 0.4 * sin(vUv.x * 44.0 + uTime * 0.2) * sin(vUv.x * 27.0 - uTime * 0.13);
          gl_FragColor = vec4(vec3(1.0, 0.76, 0.42) * f * shafts * pow(clamp(vUv.y, 0.0, 1.0), 1.7) * 0.075 * uStar, 1.0);
        }`,
    }),
  );
  mesh.position.y = DIM.starY - 6.2;
  mesh.renderOrder = 4;
  return mesh;
}

export function createEnvironment(q: Quality) {
  const group = new THREE.Group();
  const floor = ground(q);
  const forestMesh = forest();
  group.add(sky(), floor, forestMesh, pedestal(q), gifts(q), mist(q), beam());

  // Cône sombre visible seulement dans le reflet : il cache les lumières de l'autre côté de l'arbre
  const occluder = new THREE.Mesh(
    new THREE.ConeGeometry(DIM.radius * 0.86, DIM.foliageTop - DIM.foliageBottom, 28),
    new THREE.MeshBasicMaterial({ color: 0x010604 }),
  );
  occluder.position.y = (DIM.foliageTop + DIM.foliageBottom) / 2;
  occluder.layers.set(2);
  group.add(occluder);

  /* ---- Lumières ---- */
  const key = new THREE.DirectionalLight(0xffe3bd, 0);
  key.position.set(7, 14, 9);
  key.target.position.set(0, 5.5, 0);
  if (q.shadows) {
    key.castShadow = true;
    key.shadow.mapSize.set(q.shadows, q.shadows);
    const c = key.shadow.camera;
    c.left = -6.5;
    c.right = 6.5;
    c.top = 8;
    c.bottom = -8;
    c.near = 2;
    c.far = 34;
    key.shadow.bias = -0.0006;
    key.shadow.normalBias = 0.05;
    key.shadow.radius = 3;
  }
  const rimBlue = new THREE.DirectionalLight(0x5b9dff, 0);
  rimBlue.position.set(-9, 6, -8);
  const rimViolet = new THREE.DirectionalLight(0x9a72ff, 0);
  rimViolet.position.set(9, 4, -9);
  const fill = new THREE.HemisphereLight(0xa9c4e8, 0x2a1a0a, 0);
  const base = new THREE.PointLight(0xffb35c, 0, 9, 1.8);
  base.position.set(0, 1.3, 0);
  for (const l of [key, rimBlue, rimViolet, fill, base]) {
    l.layers.enable(REFLECT);
    group.add(l);
  }
  group.add(key.target);

  // Lumières dorées nichées dans le feuillage, à trois hauteurs
  const inner: THREE.PointLight[] = [];
  if (q.tier !== "legere") {
    [3.2, 6.0, 8.8].forEach((y, i) => {
      const l = new THREE.PointLight(0xffb35c, 0, 5.5, 1.9);
      l.position.set(Math.cos(i * 2.1) * 0.6, y, Math.sin(i * 2.1) * 0.6);
      l.layers.enable(REFLECT);
      group.add(l);
      inner.push(l);
    });
  }

  // Faisceau descendant de l'étoile pendant l'éveil
  let top: THREE.SpotLight | null = null;
  if (q.tier !== "legere") {
    top = new THREE.SpotLight(0xffe0b0, 0, 26, 0.62, 1, 1.2);
    top.position.set(0, 15.5, 0);
    top.target.position.set(0, 4, 0);
    top.layers.enable(REFLECT);
    group.add(top, top.target);
  }

  // Onde lumineuse circulaire autour du socle
  const wave = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms: { uWave: { value: 0 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform float uWave; varying vec2 vUv;
        void main() {
          float r = length(vUv - 0.5) * 2.0;
          float ring = smoothstep(0.05, 0.0, abs(r - uWave)) * (1.0 - uWave);
          float echo = smoothstep(0.04, 0.0, abs(r - max(0.0, uWave - 0.18))) * (1.0 - uWave) * 0.4;
          gl_FragColor = vec4(vec3(1.0, 0.62, 0.24) * (ring * 1.6 + echo), 1.0);
        }`,
    }),
  );
  wave.rotation.x = -Math.PI / 2;
  wave.position.y = 0.06;
  wave.scale.setScalar(15);
  wave.renderOrder = 3;
  group.add(wave);

  return { group, occluder, floor, wave, lights: { key, rimBlue, rimViolet, fill, base, inner, top } };
}
