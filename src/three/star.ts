import * as THREE from "three";
import { U, reflected } from "./builder";
import { DIM } from "./state";

/** Étoile à facettes ; `aBary` sert à faire luire les arêtes. */
function starGeometry(points: number, outer: number, inner: number, depth: number) {
  const pos: number[] = [];
  const bary: number[] = [];
  const ring: THREE.Vector3[] = [];
  for (let i = 0; i < points * 2; i++) {
    const a = (i / (points * 2)) * Math.PI * 2 + Math.PI / 2;
    // La branche haute est plus longue : silhouette plus noble, moins « autocollant »
    const o = i === 0 ? outer * 1.22 : outer;
    const r = i % 2 === 0 ? o : inner;
    ring.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0));
  }
  for (const s of [1, -1]) {
    const c = new THREE.Vector3(0, 0, depth * s);
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i];
      const b = ring[(i + 1) % ring.length];
      const tri = s > 0 ? [c, a, b] : [c, b, a];
      for (const p of tri) pos.push(p.x, p.y, p.z);
      bary.push(1, 0, 0, 0, 1, 0, 0, 0, 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("aBary", new THREE.Float32BufferAttribute(bary, 3));
  g.computeVertexNormals();
  return g;
}

export function createStar() {
  const root = new THREE.Group();
  root.position.y = DIM.starY;
  const body = new THREE.Group();
  root.add(body);

  const edged = (mat: THREE.MeshStandardMaterial, glow: string, strength: number, key: string) => {
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", `#include <common>\n attribute vec3 aBary; varying vec3 vB; varying vec3 vP;`)
        .replace("#include <begin_vertex>", `#include <begin_vertex>\n vB = aBary; vP = position;`);
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", `#include <common>\n varying vec3 vB; varying vec3 vP; uniform float uStar, uTime;`)
        .replace(
          "#include <emissivemap_fragment>",
          /* glsl */ `
          float e = min(vB.x, min(vB.y, vB.z));
          float line = smoothstep(0.035, 0.0, e);
          float heart = exp(-length(vP.xy) * 2.4);
          totalEmissiveRadiance += ${glow} * uStar * (line * ${strength.toFixed(2)} + heart * 0.42 + 0.05) * (0.92 + 0.08 * sin(uTime * 2.1));`,
        );
    };
    mat.customProgramCacheKey = () => `star-${key}`;
    return mat;
  };

  // Gemme au coeur de l'étoile : le point le plus lumineux de la scène
  const gemGeo = new THREE.IcosahedronGeometry(0.1, 0);
  gemGeo.setAttribute("aBary", new THREE.Float32BufferAttribute(new Float32Array(gemGeo.attributes.position.count * 3).fill(0.5), 3));
  const gem = new THREE.Mesh(
    gemGeo,
    edged(
      new THREE.MeshStandardMaterial({ color: 0xffd9a0, metalness: 0.2, roughness: 0.1, emissive: 0x662200, emissiveIntensity: 0.6, envMapIntensity: 1.5 }),
      "vec3(1.0, 0.55, 0.18)",
      0,
      "gem",
    ),
  );
  body.add(reflected(gem));

  const main = new THREE.Mesh(
    starGeometry(5, 0.8, 0.31, 0.2),
    edged(
      new THREE.MeshStandardMaterial({ color: 0xf2bd5c, metalness: 1, roughness: 0.17, envMapIntensity: 1.7 }),
      "vec3(1.0, 0.62, 0.22)",
      2.1,
      "main",
    ),
  );
  body.add(reflected(main));

  // Seconde étoile, cristalline, tournée d'une demi-branche
  const back = new THREE.Mesh(
    starGeometry(5, 0.62, 0.2, 0.1),
    edged(
      new THREE.MeshStandardMaterial({ color: 0xfff0d2, metalness: 0.4, roughness: 0.1, envMapIntensity: 1.6 }),
      "vec3(1.0, 0.76, 0.42)",
      1.4,
      "back",
    ),
  );
  back.rotation.z = Math.PI;
  back.position.z = -0.02;
  body.add(reflected(back));

  // Anneau gradué : la touche « instrument céleste »
  const halo = new THREE.Group();
  body.add(halo);
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xf0bb5e, metalness: 1, roughness: 0.22, envMapIntensity: 1.5, emissive: 0x7a4a12, emissiveIntensity: 0.5 });
  halo.add(new THREE.Mesh(new THREE.TorusGeometry(0.98, 0.011, 8, 96), goldMat));
  const tick = new THREE.InstancedMesh(new THREE.BoxGeometry(0.008, 0.06, 0.008), goldMat, 40);
  const m = new THREE.Matrix4();
  const e = new THREE.Euler();
  const qn = new THREE.Quaternion();
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    const long = i % 5 === 0 ? 1.7 : 0.8;
    qn.setFromEuler(e.set(0, 0, a - Math.PI / 2));
    m.compose(new THREE.Vector3(Math.cos(a) * 1.03, Math.sin(a) * 1.03, 0), qn, new THREE.Vector3(1, long, 1));
    tick.setMatrixAt(i, m);
  }
  halo.add(tick);

  // Pied : la flèche du sapin tient l'étoile
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.05, 0.9, 12), goldMat);
  stem.position.y = -0.72;
  body.add(stem);
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.02, 8, 24).rotateX(Math.PI / 2), goldMat);
  collar.position.y = -0.62;
  body.add(collar);

  /* ---- Rayonnement ---- */
  const uGlow = { value: 0 };
  const uSolid = { value: 0 };
  const rays = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.ShaderMaterial({
      uniforms: { ...U, uGlow, uSolid },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv * 2.0 - 1.0;
          vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          mv.xy += position.xy * mix(5.0, 11.0, smoothstep(4.0, 20.0, -mv.z));
          mv.z += 0.5;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime, uGlow, uSolid; varying vec2 vUv;
        float n1(float x) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
          return mix(fract(sin(i * 127.1) * 43758.5), fract(sin((i + 1.0) * 127.1) * 43758.5), f); }
        void main() {
          float r = length(vUv);
          if (r > 1.0) discard;
          float a = atan(vUv.y, vUv.x);
          float edge = smoothstep(1.0, 0.25, r);
          float k = a / 6.28318 * 34.0;
          float ray = n1(k + uTime * 0.16 + 100.0) * n1(k * 1.9 - uTime * 0.11 + 200.0);
          ray = pow(ray, 1.7) * exp(-r * 4.4) * smoothstep(0.02, 0.14, r);
          float core = exp(-r * r * 900.0) * mix(1.8, 0.0, uSolid) + exp(-r * 13.0) * mix(0.55, 0.2, uSolid) + exp(-r * 4.2) * 0.07;
          // Éclat à quatre pointes, comme un « kira » d'anime
          float cross = exp(-abs(vUv.x) * 260.0) * exp(-abs(vUv.y) * 7.0) + exp(-abs(vUv.y) * 260.0) * exp(-abs(vUv.x) * 5.0);
          vec3 c = mix(vec3(1.0, 0.94, 0.8), vec3(1.0, 0.64, 0.24), smoothstep(0.0, 0.3, r));
          gl_FragColor = vec4(c * (core + ray * 1.7 + cross * 0.75) * edge * uGlow, 1.0);
        }`,
    }),
  );
  rays.frustumCulled = false;
  rays.renderOrder = 6;
  const glow = new THREE.Group();
  glow.add(reflected(rays));

  const light = new THREE.PointLight(0xffc873, 0, 14, 1.6);
  light.layers.enable(1);
  glow.add(light);

  return { root, body, halo, main, back, glow, light, uGlow, uSolid };
}
