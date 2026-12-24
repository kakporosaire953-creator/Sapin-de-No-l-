import * as THREE from "three";
import gsap from "gsap";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Quality } from "./quality";
import { smooth } from "./tree";

/**
 * AETHER — THE SECRET GARDEN : une seconde scène, dans le même Canvas.
 *
 * Jardin romantique de nuit bordeaux : milliers de roses instanciées qui
 * éclosent véritablement, fontaine, allées bordées de lanternes, le Cœur
 * lumineux — sculpture de pétales, cristaux et lumière qui bat — la
 * constellation des deux étoiles en forme de cœur, la lettre sur son
 * piédestal de velours et la rose sous cloche. Tout est procédural et
 * instancé ; la caméra est chorégraphiée par phases GSAP rejouables.
 */

export type GardenPhase = "entree" | "coeur" | "lettre" | "rose" | "finale";
export type GardenClick = "roseBurst" | "coeur" | "lettre" | "rose";

export interface GardenHandle {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  setAspect: (a: number) => void;
  enter: () => void;
  setPhase: (p: GardenPhase) => void;
  replay: () => void;
  exit: () => void;
  drag: (dx: number) => void;
  handleClick: (x: number, y: number) => GardenClick | null;
  update: (dt: number) => void;
  dispose: () => void;
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 7), a | 61) ^ a;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function softDisc() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.4, "rgba(255,255,255,0.5)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function heartPoint(t: number, scale: number) {
  const x = 16 * Math.pow(Math.sin(t), 3);
  const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
  return new THREE.Vector2(x * scale, y * scale);
}

function petalGeometry() {
  const g = new THREE.SphereGeometry(0.16, 8, 6);
  g.scale(1, 0.45, 0.2);
  return g;
}

/** Une rose procédurale : pétales recourbés autour d'un cœur conique. */
function roseGeometry() {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const p = new THREE.SphereGeometry(0.105, 7, 5);
    p.scale(1, 0.55, 0.45);
    p.rotateX(-0.55);
    p.rotateY(a);
    p.translate(Math.cos(a) * 0.085, 0.03, Math.sin(a) * 0.085);
    parts.push(p);
  }
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.4;
    const p = new THREE.SphereGeometry(0.075, 7, 5);
    p.scale(1, 0.6, 0.5);
    p.rotateX(-0.25);
    p.rotateY(a);
    p.translate(Math.cos(a) * 0.05, 0.07, Math.sin(a) * 0.05);
    parts.push(p);
  }
  const core = new THREE.ConeGeometry(0.07, 0.16, 10);
  core.rotateY(0.5);
  core.translate(0, 0.09, 0);
  parts.push(core);
  return mergeGeometries(parts)!;
}

function paperTexture() {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 340;
  const g = c.getContext("2d")!;
  g.fillStyle = "#f3ecdf";
  g.fillRect(0, 0, 512, 340);
  const rand = mulberry32(9);
  g.fillStyle = "rgba(120,90,40,0.10)";
  for (let i = 0; i < 900; i++) g.fillRect(rand() * 512, rand() * 340, 1.6, 1.6);
  g.strokeStyle = "rgba(180,140,70,0.85)";
  g.lineWidth = 3;
  g.strokeRect(18, 18, 512 - 36, 340 - 36);
  g.lineWidth = 1;
  g.strokeRect(28, 28, 512 - 56, 340 - 56);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function rippleTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  g.fillStyle = "#5e8496";
  g.fillRect(0, 0, 256, 256);
  const rand = mulberry32(31);
  for (let i = 0; i < 46; i++) {
    g.strokeStyle = `rgba(235,245,248,${0.10 + rand() * 0.22})`;
    g.lineWidth = 1 + rand() * 1.6;
    g.beginPath();
    g.arc(rand() * 256, rand() * 256, 4 + rand() * 22, rand() * 3, rand() * 3 + 2 + rand() * 3);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function heartSprite() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  g.fillStyle = "#ffd98a";
  g.beginPath();
  g.moveTo(32, 54);
  g.bezierCurveTo(6, 34, 4, 18, 16, 10);
  g.bezierCurveTo(24, 5, 32, 10, 32, 18);
  g.bezierCurveTo(32, 10, 40, 5, 48, 10);
  g.bezierCurveTo(60, 18, 58, 34, 32, 54);
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createGarden(q: Quality, reduced: boolean): GardenHandle {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x160d11);
  scene.fog = new THREE.FogExp2(0x2a0e16, 0.02);
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 300);
  const rand = mulberry32(20251225);
  const tier = q.tier;
  const k = reduced ? 0.18 : 1;
  const softTex = softDisc();

  /* ---- Lumières du jardin ---- */
  scene.add(new THREE.HemisphereLight(0xebc5cb, 0x420b1a, 0.55));
  const key = new THREE.DirectionalLight(0xffe3bd, 1.25);
  key.position.set(7, 15, 9);
  scene.add(key);
  const fill = new THREE.PointLight(0xffd9a8, 14, 26, 1.7);
  fill.position.set(0, 5, 4);
  scene.add(fill);

  /* ---- Ciel bordeaux et étoiles ---- */
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { uTime: { value: 0 } },
    vertexShader: `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `
      uniform float uTime; varying vec3 vP;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
        return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
      void main(){
        float y = vP.y;
        vec3 c = mix(vec3(0.086,0.043,0.067), vec3(0.259,0.043,0.102), smoothstep(-0.1,0.55,y));
        c = mix(c, vec3(0.35,0.06,0.14), smoothstep(0.5,1.0,y)*0.7);
        float a = atan(vP.z, vP.x);
        float band = n(vec2(cos(a),sin(a))*2.4 + vec2(uTime*0.012,0.0)) * n(vec2(cos(a),sin(a))*4.4 - vec2(uTime*0.008,1.7));
        c += vec3(0.10,0.045,0.02) * exp(-pow((y-0.35-band*0.3)*4.5,2.0)) * smoothstep(0.1,0.5,band);
        gl_FragColor = vec4(c,1.0);
      }`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(95, 32, 18), skyMat);
  dome.renderOrder = -10;
  scene.add(dome);

  const starCount = tier === "legere" ? 380 : 720;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const a = rand() * Math.PI * 2;
    const y = 0.12 + Math.pow(rand(), 0.8) * 0.85;
    const r = Math.sqrt(Math.max(0, 1 - y * y)) * 84;
    starPos[i * 3] = Math.cos(a) * r;
    starPos[i * 3 + 1] = y * 84;
    starPos[i * 3 + 2] = Math.sin(a) * r;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
  const starMat = new THREE.PointsMaterial({
    map: softTex, color: 0xffe9c4, size: 0.55, transparent: true, opacity: 0.75,
    blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
  });
  const skyStars = new THREE.Points(starGeo, starMat);
  skyStars.frustumCulled = false;
  skyStars.renderOrder = -9;
  scene.add(skyStars);

  /* ---- Sol, allées, pétales au sol ---- */
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(44, 48),
    new THREE.MeshStandardMaterial({ color: 0x201218, roughness: 0.95, metalness: 0 }),
  );
  ground.geometry.rotateX(-Math.PI / 2);
  scene.add(ground);
  const pathMat = new THREE.MeshStandardMaterial({ color: 0x33202a, roughness: 0.85, envMapIntensity: 0.35 });
  const path = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 32), pathMat);
  path.geometry.rotateX(-Math.PI / 2);
  path.position.set(0, 0.02, -1);
  scene.add(path);
  const path2 = new THREE.Mesh(new THREE.PlaneGeometry(26, 3.2), pathMat);
  path2.geometry.rotateX(-Math.PI / 2);
  path2.position.set(0, 0.015, -2);
  scene.add(path2);
  const edgeMat = new THREE.MeshStandardMaterial({ color: 0xd8b77a, metalness: 0.9, roughness: 0.35, emissive: 0x59390f, emissiveIntensity: 0.7 });
  for (const sx of [-1.85, 1.85]) {
    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.05, 32), edgeMat);
    edge.position.set(sx, 0.035, -1);
    scene.add(edge);
  }
  const petalGeo = petalGeometry();
  const litter = new THREE.InstancedMesh(
    petalGeo,
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 }),
    tier === "legere" ? 300 : 650,
  );
  {
    const m = new THREE.Matrix4();
    const q4 = new THREE.Quaternion();
    const e = new THREE.Euler();
    const col = new THREE.Color();
    const litterCols = [new THREE.Color(0x70172a), new THREE.Color(0xa30f2d), new THREE.Color(0xebc5cb)];
    for (let i = 0; i < litter.count; i++) {
      const a = rand() * Math.PI * 2;
      const r = 1.5 + Math.pow(rand(), 0.7) * 17;
      e.set(0, rand() * Math.PI * 2, 0);
      q4.setFromEuler(e);
      m.compose(
        new THREE.Vector3(Math.cos(a) * r, 0.045, Math.sin(a) * r - 2),
        q4,
        new THREE.Vector3(0.7 + rand() * 0.8, 0.3, 0.7 + rand() * 0.8),
      );
      litter.setMatrixAt(i, m);
      litter.setColorAt(i, col.copy(litterCols[Math.floor(rand() * 3)]).multiplyScalar(0.75 + rand() * 0.4));
    }
  }
  litter.frustumCulled = false;
  scene.add(litter);

  /* ---- Rosiers : feuillages instanciés + milliers de roses qui éclosent ---- */
  interface Bush { x: number; y: number; z: number; r: number }
  interface RoseInst { x: number; y: number; z: number; delay: number; phase: number; rotY: number; s: number; tilt: number }
  const bushes: Bush[] = [];
  const roses: RoseInst[] = [];
  const targetRoses = tier === "haute" ? 2400 : tier === "moyenne" ? 1500 : 800;

  const addBush = (x: number, z: number, r: number, h: number) => {
    bushes.push({ x, y: h, z, r });
    const n = 5 + Math.floor(rand() * 5);
    for (let i = 0; i < n && roses.length < targetRoses; i++) {
      const a = rand() * Math.PI * 2;
      const rr = r * (0.55 + rand() * 0.65);
      roses.push({
        x: x + Math.cos(a) * rr,
        y: h + 0.18 + rand() * h * 0.75,
        z: z + Math.sin(a) * rr,
        delay: rand() * 0.75,
        phase: rand() * Math.PI * 2,
        rotY: rand() * Math.PI * 2,
        s: 0.85 + rand() * 0.55,
        tilt: (rand() - 0.5) * 0.5,
      });
    }
  };

  for (let z = -15; z <= 13; z += 1.05) {
    addBush(-(2.7 + rand() * 0.9), z + (rand() - 0.5) * 0.5, 0.75 + rand() * 0.4, 0.55 + rand() * 0.7);
    addBush(2.7 + rand() * 0.9, z + (rand() - 0.5) * 0.5, 0.75 + rand() * 0.4, 0.55 + rand() * 0.7);
  }
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2;
    addBush(Math.cos(a) * (3.4 + rand() * 0.9), -6 + Math.sin(a) * (3.4 + rand() * 0.9), 0.7, 0.6 + rand() * 0.5);
  }
  for (let i = 0; i < 130 && roses.length < targetRoses; i++) {
    const a = rand() * Math.PI * 2;
    const r = 6.5 + rand() * 13;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r - 2;
    if (Math.abs(x) < 2.5 && Math.abs(z + 1) < 15) continue;
    addBush(x, z, 0.8 + rand() * 0.9, 0.6 + rand() * 1.1);
  }
  addBush(5.6, -3.4, 1.0, 0.9);
  addBush(7.6, -0.6, 1.0, 0.9);
  addBush(-5.6, -2.4, 1.0, 0.9);
  addBush(-7.6, 0.4, 1.0, 0.9);

  // Arches florales au-dessus de l'allée centrale
  const archMat = new THREE.MeshStandardMaterial({ color: 0x8a6d2f, metalness: 0.85, roughness: 0.45, envMapIntensity: 0.8 });
  for (const az of [6.5, 0.5, -5.5]) {
    const arch = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.07, 8, 28, Math.PI), archMat);
    arch.position.set(0, 2.1, az);
    scene.add(arch);
    for (const sx of [-2.6, 2.6]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.1, 8), archMat);
      post.position.set(sx, 1.05, az);
      scene.add(post);
    }
    for (let i = 0; i <= 24 && roses.length < targetRoses + 200; i++) {
      const a = (i / 24) * Math.PI;
      roses.push({
        x: Math.cos(a) * 2.6 + (rand() - 0.5) * 0.35,
        y: 2.1 + Math.sin(a) * 2.6 + (rand() - 0.5) * 0.3,
        z: az + (rand() - 0.5) * 0.4,
        delay: rand() * 0.8,
        phase: rand() * Math.PI * 2,
        rotY: rand() * Math.PI * 2,
        s: 0.8 + rand() * 0.4,
        tilt: (rand() - 0.5) * 0.6,
      });
    }
    for (let i = 0; i <= 10; i++) {
      const a = (i / 10) * Math.PI;
      bushes.push({ x: Math.cos(a) * 2.6, y: 2.1 + Math.sin(a) * 2.6, z: az, r: 0.42 });
    }
  }

  const foliage = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(0.55, 1),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, flatShading: true }),
    bushes.length,
  );
  {
    const m = new THREE.Matrix4();
    const q4 = new THREE.Quaternion();
    const e = new THREE.Euler();
    const col = new THREE.Color();
    bushes.forEach((b, i) => {
      e.set(rand() * 0.4, rand() * Math.PI * 2, rand() * 0.4);
      q4.setFromEuler(e);
      m.compose(new THREE.Vector3(b.x, b.y * 0.62, b.z), q4, new THREE.Vector3(b.r * 1.9, b.r * 1.15, b.r * 1.9));
      foliage.setMatrixAt(i, m);
      foliage.setColorAt(i, col.setHSL(0.36 + rand() * 0.05, 0.45, 0.10 + rand() * 0.09));
    });
  }
  foliage.frustumCulled = false;
  scene.add(foliage);

  const stemGeo = new THREE.CylinderGeometry(0.014, 0.022, 1, 5);
  stemGeo.translate(0, 0.5, 0);
  const stems = new THREE.InstancedMesh(
    stemGeo,
    new THREE.MeshStandardMaterial({ color: 0x1e4d2e, roughness: 0.9 }),
    roses.length,
  );
  {
    const m = new THREE.Matrix4();
    const q4 = new THREE.Quaternion();
    const e = new THREE.Euler();
    roses.forEach((r, i) => {
      e.set(r.tilt * 0.4, r.rotY, r.tilt * 0.4);
      q4.setFromEuler(e);
      m.compose(new THREE.Vector3(r.x, 0, r.z), q4, new THREE.Vector3(1, Math.max(0.15, r.y), 1));
      stems.setMatrixAt(i, m);
    });
  }
  stems.frustumCulled = false;
  scene.add(stems);

  const roseMesh = new THREE.InstancedMesh(
    roseGeometry(),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0, envMapIntensity: 0.55 }),
    roses.length,
  );
  roseMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  {
    const col = new THREE.Color();
    const reds = [new THREE.Color(0xa30f2d), new THREE.Color(0x8e1f38), new THREE.Color(0xc2183f), new THREE.Color(0x70172a)];
    roses.forEach((_r, i) => {
      roseMesh.setColorAt(i, col.copy(reds[Math.floor(rand() * reds.length)]).multiplyScalar(0.85 + rand() * 0.35));
    });
  }
  roseMesh.frustumCulled = false;
  scene.add(roseMesh);

  const pulses = new Map<number, number>();
  const dummy = new THREE.Object3D();
  let bloomAnimating = false;
  function updateRoses(bloom: number, t: number) {
    for (let i = 0; i < roses.length; i++) {
      const r = roses[i];
      const local = smooth(r.delay, r.delay + 0.32, bloom);
      const sway = Math.sin(t * 1.15 + r.phase) * 0.055 * (0.35 + local);
      dummy.position.set(r.x + sway * 0.4, r.y, r.z + Math.cos(t * 0.9 + r.phase) * 0.025);
      dummy.rotation.set(r.tilt + Math.sin(t * 0.8 + r.phase) * 0.05, r.rotY, sway);
      const pulse = pulses.get(i) ?? 0;
      const sxz = r.s * (0.45 + 0.8 * local) * (1 + pulse * 0.5);
      const sy = r.s * (1.4 - 0.62 * local) * (1 + pulse * 0.3);
      dummy.scale.set(sxz, sy, sxz);
      dummy.updateMatrix();
      roseMesh.setMatrixAt(i, dummy.matrix);
    }
    roseMesh.instanceMatrix.needsUpdate = true;
  }
  updateRoses(0, 0);

  /* ---- Fontaine centrale ---- */
  const marble = new THREE.MeshStandardMaterial({ color: 0x2b1a21, metalness: 0.3, roughness: 0.4, envMapIntensity: 0.7 });
  const goldTrim = new THREE.MeshStandardMaterial({ color: 0xd8b77a, metalness: 1, roughness: 0.32, envMapIntensity: 1.1 });
  const fountain = new THREE.Group();
  fountain.position.set(0, 0, -6);
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.35, 0.55, 36), marble);
  basin.position.y = 0.28;
  const basinRim = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.07, 10, 48), goldTrim);
  basinRim.geometry.rotateX(Math.PI / 2);
  basinRim.position.y = 0.56;
  const rippleTex = rippleTexture();
  const water = new THREE.Mesh(
    new THREE.CircleGeometry(2.05, 36),
    new THREE.MeshPhysicalMaterial({ map: rippleTex, color: 0xbfe0ea, transparent: true, opacity: 0.82, roughness: 0.12, clearcoat: 0.8 }),
  );
  water.geometry.rotateX(-Math.PI / 2);
  water.position.y = 0.52;
  const column = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.3, 1.5, 16), marble);
  column.position.y = 1.2;
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 0.45, 0.3, 28), marble);
  bowl.position.y = 2.0;
  const bowlRim = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.05, 8, 40), goldTrim);
  bowlRim.geometry.rotateX(Math.PI / 2);
  bowlRim.position.y = 2.15;
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 10), goldTrim);
  finial.position.y = 2.45;
  fountain.add(basin, basinRim, water, column, bowl, bowlRim, finial);
  const streamMat = new THREE.MeshBasicMaterial({ color: 0xcfe6ee, transparent: true, opacity: 0.4, depthWrite: false });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const stream = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 1.55, 5), streamMat);
    stream.position.set(Math.cos(a) * 0.78, 1.42, Math.sin(a) * 0.78);
    stream.rotation.z = Math.cos(a) * 0.42;
    stream.rotation.x = -Math.sin(a) * 0.42;
    fountain.add(stream);
  }
  scene.add(fountain);

  /* ---- Le Cœur lumineux ---- */
  const heartGroup = new THREE.Group();
  heartGroup.position.set(0, 4.05, -8.5);
  scene.add(heartGroup);
  const outlinePts: THREE.Vector3[] = [];
  {
    const shape = new THREE.Shape();
    for (let i = 0; i <= 56; i++) {
      const p = heartPoint((i / 56) * Math.PI * 2, 0.16);
      if (i === 0) shape.moveTo(p.x, p.y);
      else shape.lineTo(p.x, p.y);
      outlinePts.push(new THREE.Vector3(p.x, p.y, 0));
    }
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.7, bevelEnabled: true, bevelThickness: 0.2, bevelSize: 0.17, bevelSegments: 4, steps: 1,
    });
    geo.translate(0, 0, -0.45);
    var heartCoreMat = new THREE.MeshPhysicalMaterial({
      color: 0xa30f2d, metalness: 0.1, roughness: 0.24, clearcoat: 1, clearcoatRoughness: 0.25,
      emissive: 0x70172a, emissiveIntensity: 0.4, envMapIntensity: 1.0,
    });
    var heartCore = new THREE.Mesh(geo, heartCoreMat);
    heartGroup.add(heartCore);
  }
  const heartPedestal = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.85, 1.25, 28), marble);
  heartPedestal.position.set(0, 0.62, -8.5);
  const heartPedestalTrim = new THREE.Mesh(new THREE.TorusGeometry(1.52, 0.05, 8, 44), goldTrim);
  heartPedestalTrim.geometry.rotateX(Math.PI / 2);
  heartPedestalTrim.position.set(0, 1.24, -8.5);
  scene.add(heartPedestal, heartPedestalTrim);

  // Pétales incrustés dans la sculpture
  const heartPetals = new THREE.InstancedMesh(
    petalGeo,
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, envMapIntensity: 0.6 }),
    260,
  );
  {
    const m = new THREE.Matrix4();
    const q4 = new THREE.Quaternion();
    const e = new THREE.Euler();
    const col = new THREE.Color();
    const cols = [new THREE.Color(0xc2183f), new THREE.Color(0xa30f2d), new THREE.Color(0x70172a), new THREE.Color(0xd8b77a)];
    for (let i = 0; i < 260; i++) {
      const p = heartPoint(rand() * Math.PI * 2, 0.165);
      e.set(rand() * 3, rand() * 3, rand() * 3);
      q4.setFromEuler(e);
      const wrap = 1 + (rand() - 0.5) * 0.25;
      m.compose(
        new THREE.Vector3(p.x * wrap, p.y * wrap, (rand() - 0.5) * 1.05),
        q4,
        new THREE.Vector3(0.8 + rand() * 0.8, 0.8 + rand() * 0.8, 0.8 + rand() * 0.8),
      );
      heartPetals.setMatrixAt(i, m);
      heartPetals.setColorAt(i, col.copy(cols[Math.floor(rand() * cols.length)]));
    }
  }
  heartPetals.frustumCulled = false;
  heartGroup.add(heartPetals);

  // Cristaux translucides
  const crystals = new THREE.InstancedMesh(
    new THREE.OctahedronGeometry(0.12),
    new THREE.MeshPhysicalMaterial({
      color: 0xebc5cb, transparent: true, opacity: 0.5, roughness: 0.12, metalness: 0,
      emissive: 0x70172a, emissiveIntensity: 0.35, clearcoat: 1, envMapIntensity: 1.2,
    }),
    90,
  );
  {
    const m = new THREE.Matrix4();
    const q4 = new THREE.Quaternion();
    const e = new THREE.Euler();
    for (let i = 0; i < 90; i++) {
      const p = heartPoint(rand() * Math.PI * 2, 0.175);
      e.set(rand() * 3, rand() * 3, rand() * 3);
      q4.setFromEuler(e);
      const s = 0.6 + rand() * 1.1;
      m.compose(new THREE.Vector3(p.x, p.y, (rand() - 0.5) * 1.2), q4, new THREE.Vector3(s, s * 1.5, s));
      crystals.setMatrixAt(i, m);
    }
  }
  crystals.frustumCulled = false;
  heartGroup.add(crystals);

  // Lignes lumineuses champagne autour de la sculpture
  const heartLineMats: THREE.LineBasicMaterial[] = [];
  for (const z of [-0.62, 0.62]) {
    const pts = outlinePts.map((p) => new THREE.Vector3(p.x * 1.07, p.y * 1.07, z));
    const lg = new THREE.BufferGeometry().setFromPoints(pts);
    const lm = new THREE.LineBasicMaterial({ color: 0xd8b77a, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false });
    heartLineMats.push(lm);
    heartGroup.add(new THREE.LineLoop(lg, lm));
  }

  // Halo intérieur et particules dorées en orbite
  const heartGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: softTex, color: 0xff9a7a, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  heartGlow.scale.setScalar(7);
  heartGroup.add(heartGlow);
  const heartLight = new THREE.PointLight(0xff8a66, 0, 18, 1.7);
  heartGroup.add(heartLight);
  const orbitCount = 220;
  const orbitPos = new Float32Array(orbitCount * 3);
  for (let i = 0; i < orbitCount; i++) {
    const p = heartPoint(rand() * Math.PI * 2, 0.19 + rand() * 0.05);
    orbitPos[i * 3] = p.x;
    orbitPos[i * 3 + 1] = p.y;
    orbitPos[i * 3 + 2] = (rand() - 0.5) * 1.6;
  }
  const orbitGeo = new THREE.BufferGeometry();
  orbitGeo.setAttribute("position", new THREE.BufferAttribute(orbitPos, 3));
  const orbitMat = new THREE.PointsMaterial({
    map: softTex, color: 0xffd98a, size: 0.13, transparent: true, opacity: 0.5,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const orbitPts = new THREE.Points(orbitGeo, orbitMat);
  orbitPts.frustumCulled = false;
  heartGroup.add(orbitPts);

  // Ondes de battement au sol
  const waveRings: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.94, 1.04, 56),
      new THREE.MeshBasicMaterial({ color: 0xffc98a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    );
    ring.geometry.rotateX(-Math.PI / 2);
    ring.position.set(0, 0.12 + i * 0.015, -8.5);
    scene.add(ring);
    waveRings.push(ring);
  }

  /* ---- La constellation des deux étoiles ---- */
  const CONST_N = 90;
  const constPos = new Float32Array(CONST_N * 3);
  const constFrom = new Float32Array(CONST_N * 3);
  const constTo = new Float32Array(CONST_N * 3);
  for (let i = 0; i < CONST_N; i++) {
    constTo[i * 3] = heartPoint((i / CONST_N) * Math.PI * 2, 0.48).x;
    constTo[i * 3 + 1] = 16 + heartPoint((i / CONST_N) * Math.PI * 2, 0.48).y;
    constTo[i * 3 + 2] = -30;
    constFrom[i * 3] = (rand() - 0.5) * 46;
    constFrom[i * 3 + 1] = 9 + rand() * 15;
    constFrom[i * 3 + 2] = -30 + (rand() - 0.5) * 4;
  }
  const constGeo = new THREE.BufferGeometry();
  constGeo.setAttribute("position", new THREE.BufferAttribute(constPos, 3));
  const constMat = new THREE.PointsMaterial({
    map: softTex, color: 0xffe9b8, size: 0.6, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const constPts = new THREE.Points(constGeo, constMat);
  const constPtsArr = constPts;
  constPtsArr.frustumCulled = false;
  scene.add(constPts);

  const starSpriteMatA = new THREE.SpriteMaterial({ map: softTex, color: 0xffe9b8, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const starSpriteMatB = starSpriteMatA.clone();
  const starA = new THREE.Sprite(starSpriteMatA);
  const starB = new THREE.Sprite(starSpriteMatB);
  starA.scale.setScalar(4.2);
  starB.scale.setScalar(3.2);
  const starAFrom = new THREE.Vector3(-16, 18, -31);
  const starBFrom = new THREE.Vector3(16, 21, -33);
  const starATo = new THREE.Vector3(-3.6, 17.6, -30);
  const starBTo = new THREE.Vector3(3.6, 17.6, -30);
  starA.position.copy(starAFrom);
  starB.position.copy(starBFrom);
  scene.add(starA, starB);

  const linkGeo = new THREE.BufferGeometry();
  linkGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(6), 3));
  const linkMat = new THREE.LineBasicMaterial({ color: 0xd8b77a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const linkLine = new THREE.Line(linkGeo, linkMat);
  linkLine.frustumCulled = false;
  scene.add(linkLine);

  const constHeartLineMat = new THREE.LineBasicMaterial({ color: 0xd8b77a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i < CONST_N; i++) pts.push(new THREE.Vector3(constTo[i * 3], constTo[i * 3 + 1], -30));
    scene.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), constHeartLineMat));
  }

  function updateConstellation(p: number) {
    for (let i = 0; i < CONST_N; i++) {
      constPos[i * 3] = constFrom[i * 3] + (constTo[i * 3] - constFrom[i * 3]) * p;
      constPos[i * 3 + 1] = constFrom[i * 3 + 1] + (constTo[i * 3 + 1] - constFrom[i * 3 + 1]) * p;
      constPos[i * 3 + 2] = constFrom[i * 3 + 2] + (constTo[i * 3 + 2] - constFrom[i * 3 + 2]) * p;
    }
    (constGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    constMat.opacity = p * 0.95;
    starA.position.lerpVectors(starAFrom, starATo, p);
    starB.position.lerpVectors(starBFrom, starBTo, p);
    starSpriteMatA.opacity = p * 0.95;
    starSpriteMatB.opacity = p * 0.9;
    const lp = (linkGeo.attributes.position as THREE.BufferAttribute).array as Float32Array;
    lp[0] = starA.position.x; lp[1] = starA.position.y; lp[2] = starA.position.z;
    lp[3] = starB.position.x; lp[4] = starB.position.y; lp[5] = starB.position.z;
    (linkGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    linkMat.opacity = p * 0.85;
    constHeartLineMat.opacity = p * 0.55;
  }
  updateConstellation(0);

  /* ---- Arbres majestueux ---- */
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3a2417, roughness: 0.9 });
  const canopyMat = new THREE.MeshStandardMaterial({ color: 0x173d26, roughness: 0.95, flatShading: true });
  const treeSpots: [number, number][] = [[-13, -13], [13, -14], [-17, 2], [17, 3], [-11, 9], [12, 10]];
  for (const [tx, tz] of treeSpots) {
    const tree = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.32, 3.6, 10), trunkMat);
    trunk.position.y = 1.8;
    tree.add(trunk);
    const blobs: [number, number, number, number][] = [[0, 4.6, 0, 2.3], [-1.3, 3.9, 0.4, 1.5], [1.2, 4.0, -0.5, 1.6], [0.3, 5.5, 0.7, 1.4]];
    for (const [bx, by, bz, bs] of blobs) {
      const canopy = new THREE.Mesh(new THREE.IcosahedronGeometry(bs, 1), canopyMat);
      canopy.position.set(bx, by, bz);
      canopy.scale.y = 0.8;
      tree.add(canopy);
    }
    tree.position.set(tx, 0, tz);
    scene.add(tree);
  }

  /* ---- Lanternes dorées et bougies ---- */
  const lanternSpots: THREE.Vector3[] = [];
  for (let z = -14; z <= 12; z += 1.9) {
    lanternSpots.push(new THREE.Vector3(-2.15, 0.95, z));
    lanternSpots.push(new THREE.Vector3(2.15, 0.95, z + 0.9));
  }
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    lanternSpots.push(new THREE.Vector3(Math.cos(a) * 3.1, 1.0, -6 + Math.sin(a) * 3.1));
  }
  for (const [tx, tz] of treeSpots) {
    lanternSpots.push(new THREE.Vector3(tx + 1.2, 2.5, tz + 0.6));
    lanternSpots.push(new THREE.Vector3(tx - 1.1, 2.1, tz - 0.4));
  }
  const lanterns = new THREE.InstancedMesh(
    new THREE.OctahedronGeometry(0.1),
    new THREE.MeshStandardMaterial({ color: 0x3a2408, emissive: 0xffb35c, emissiveIntensity: 2.0, roughness: 0.4 }),
    lanternSpots.length,
  );
  {
    const m = new THREE.Matrix4();
    lanternSpots.forEach((p, i) => {
      m.makeRotationY(rand() * 3);
      m.setPosition(p);
      lanterns.setMatrixAt(i, m);
    });
  }
  lanterns.frustumCulled = false;
  scene.add(lanterns);

  const candleSpots: THREE.Vector3[] = [];
  for (let i = 0; i < 44; i++) {
    const a = Math.PI * (0.15 + (i / 44) * 0.7);
    candleSpots.push(new THREE.Vector3(Math.cos(a) * (2.1 + rand() * 0.5), 0, -8.5 + Math.sin(a) * 0.6 + 1.9 * Math.sin(a)));
  }
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    candleSpots.push(new THREE.Vector3(Math.cos(a) * 2.45, 0.56, -6 + Math.sin(a) * 2.45));
  }
  for (const [px, pz] of [[6.5, -2], [-6.5, -1]] as const) {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      candleSpots.push(new THREE.Vector3(px + Math.cos(a) * 0.85, 0, pz + Math.sin(a) * 0.85));
    }
  }
  const candles = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.028, 0.032, 0.18, 6),
    new THREE.MeshStandardMaterial({ color: 0xf5efe8, roughness: 0.7 }),
    candleSpots.length,
  );
  const flamePos = new Float32Array(candleSpots.length * 3);
  {
    const m = new THREE.Matrix4();
    candleSpots.forEach((p, i) => {
      m.identity();
      m.setPosition(p.x, p.y + 0.09, p.z);
      candles.setMatrixAt(i, m);
      flamePos[i * 3] = p.x;
      flamePos[i * 3 + 1] = p.y + 0.22;
      flamePos[i * 3 + 2] = p.z;
    });
  }
  candles.frustumCulled = false;
  scene.add(candles);
  const flameGeo = new THREE.BufferGeometry();
  flameGeo.setAttribute("position", new THREE.BufferAttribute(flamePos, 3));
  const flameMat = new THREE.PointsMaterial({
    map: softTex, color: 0xffb35c, size: 0.16, transparent: true, opacity: 0.85,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const flames = new THREE.Points(flameGeo, flameMat);
  flames.frustumCulled = false;
  scene.add(flames);

  /* ---- Brume légère ---- */
  const mists: THREE.Sprite[] = [];
  for (let i = 0; i < 10; i++) {
    const sm = new THREE.SpriteMaterial({
      map: softTex, color: 0xebc5cb, transparent: true, opacity: 0.05, depthWrite: false,
    });
    const spr = new THREE.Sprite(sm);
    spr.scale.set(19, 5, 1);
    spr.position.set((rand() - 0.5) * 26, 0.9 + rand() * 1.2, -14 + rand() * 22);
    spr.userData.baseX = spr.position.x;
    spr.userData.seed = rand() * 10;
    scene.add(spr);
    mists.push(spr);
  }

  /* ---- La lettre sur son piédestal de velours ---- */
  const velvetMat = new THREE.MeshStandardMaterial({ color: 0x70172a, roughness: 0.96, envMapIntensity: 0.25 });
  const letterGroup = new THREE.Group();
  letterGroup.position.set(6.5, 0, -2);
  letterGroup.rotation.y = -0.55;
  scene.add(letterGroup);
  const letterPed = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.66, 1.1, 24), velvetMat);
  letterPed.position.y = 0.55;
  const letterPedTrim = new THREE.Mesh(new THREE.TorusGeometry(0.54, 0.035, 8, 36), goldTrim);
  letterPedTrim.geometry.rotateX(Math.PI / 2);
  letterPedTrim.position.y = 1.1;
  letterGroup.add(letterPed, letterPedTrim);

  const envelope = new THREE.Group();
  envelope.position.y = 1.16;
  letterGroup.add(envelope);
  const paperTex = paperTexture();
  const envelopeBase = new THREE.Mesh(
    new RoundedBoxGeometry(0.95, 0.055, 0.62, 2, 0.015),
    new THREE.MeshStandardMaterial({ map: paperTex, roughness: 0.9 }),
  );
  envelope.add(envelopeBase);

  const sheetGeo = new THREE.PlaneGeometry(0.82, 0.52);
  sheetGeo.rotateX(-Math.PI / 2);
  const sheet = new THREE.Mesh(
    sheetGeo,
    new THREE.MeshStandardMaterial({ map: paperTex, roughness: 0.9, side: THREE.DoubleSide }),
  );
  sheet.position.set(0, 0.045, 0.02);
  envelope.add(sheet);

  const flapPivot = new THREE.Group();
  flapPivot.position.set(0, 0.035, -0.31);
  envelope.add(flapPivot);
  const flapGeo = new THREE.PlaneGeometry(0.95, 0.36);
  flapGeo.rotateX(-Math.PI / 2);
  flapGeo.translate(0, 0, 0.18);
  const flap = new THREE.Mesh(flapGeo, new THREE.MeshStandardMaterial({ map: paperTex, roughness: 0.9, side: THREE.DoubleSide }));
  flapPivot.add(flap);

  const sealMat = new THREE.MeshPhysicalMaterial({
    color: 0xa30f2d, roughness: 0.35, clearcoat: 0.7, transparent: true, envMapIntensity: 0.9,
  });
  const seal = new THREE.Group();
  seal.position.set(0, 0.075, 0.16);
  const sealDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.035, 24), sealMat);
  const sealRing = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.012, 8, 24), goldTrim);
  sealRing.geometry.rotateX(Math.PI / 2);
  sealRing.position.y = 0.02;
  seal.add(sealDisc, sealRing);
  envelope.add(seal);
  const shards: THREE.Mesh[] = [];
  for (let si = 0; si < 2; si++) {
    const shard = new THREE.Mesh(new THREE.TetrahedronGeometry(0.07), sealMat);
    shard.position.set(0, 0.08, 0.16);
    shard.scale.setScalar(0.001);
    envelope.add(shard);
    shards.push(shard);
  }
  const letterHit = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 1.1, 1.3),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
  );
  letterHit.position.y = 0.5;
  letterGroup.add(letterHit);

  const sheetBase = sheet.position.clone();
  const sheetOut = new THREE.Vector3(0, 0.58, 0.46);
  function applyLetter(p: number) {
    flapPivot.rotation.x = -2.05 * p;
    sheet.position.lerpVectors(sheetBase, sheetOut, p);
    sheet.rotation.x = -0.5 * p;
    seal.scale.setScalar(Math.max(0.001, 1 - p * 0.92));
    seal.rotation.z = p * 0.7;
    sealMat.opacity = 1 - p * 0.85;
    shards.forEach((shard, i) => {
      const s = i === 0 ? -1 : 1;
      shard.scale.setScalar(Math.max(0.001, p));
      shard.position.set(s * p * 0.34, 0.08 + p * 0.1, 0.16 + p * 0.12);
      shard.rotation.set(p * 2 * s, p * 3, p * 5 * s);
    });
  }
  applyLetter(0);

  /* ---- La rose sous cloche ---- */
  const roseGroup = new THREE.Group();
  roseGroup.position.set(-6.5, 0, -1);
  roseGroup.rotation.y = 0.5;
  scene.add(roseGroup);
  const rosePed = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.7, 1.05, 28), marble);
  rosePed.position.y = 0.52;
  const rosePedTrim = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.035, 8, 40), goldTrim);
  rosePedTrim.geometry.rotateX(Math.PI / 2);
  rosePedTrim.position.y = 1.05;
  roseGroup.add(rosePed, rosePedTrim);

  const stemCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.07, 0.35, 0.03),
    new THREE.Vector3(-0.04, 0.62, -0.02),
    new THREE.Vector3(0, 0.82, 0),
  ]);
  const stem = new THREE.Mesh(new THREE.TubeGeometry(stemCurve, 12, 0.022, 7), new THREE.MeshStandardMaterial({ color: 0x1e4d2e, roughness: 0.8 }));
  stem.position.y = 1.08;
  roseGroup.add(stem);
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x1e5a34, roughness: 0.75, side: THREE.DoubleSide });
  for (let i = 0; i < 4; i++) {
    const leaf = new THREE.Mesh(petalGeo, leafMat);
    const a = (i / 4) * Math.PI * 2 + 0.6;
    leaf.scale.set(1.6, 0.35, 1.1);
    leaf.position.set(Math.cos(a) * 0.16, 1.35 + (i % 2) * 0.16, Math.sin(a) * 0.16);
    leaf.rotation.set(0.4, -a, 0.35);
    roseGroup.add(leaf);
  }
  const blossom = new THREE.Group();
  blossom.position.y = 1.95;
  const blossomMesh = new THREE.Mesh(
    roseGeometry(),
    new THREE.MeshPhysicalMaterial({ color: 0xb3122f, roughness: 0.38, clearcoat: 0.7, envMapIntensity: 0.8 }),
  );
  blossomMesh.scale.setScalar(2.4);
  blossom.add(blossomMesh);
  roseGroup.add(blossom);

  const domeMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, transparent: true, opacity: 0.16, roughness: 0.05, metalness: 0,
    clearcoat: 1, clearcoatRoughness: 0.08, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 1.4,
  });
  const domeMesh = new THREE.Mesh(new THREE.SphereGeometry(0.64, 28, 18, 0, Math.PI * 2, 0, Math.PI / 2), domeMat);
  domeMesh.position.y = 1.08;
  domeMesh.renderOrder = 6;
  roseGroup.add(domeMesh);
  const domeRing = new THREE.Mesh(new THREE.TorusGeometry(0.64, 0.03, 8, 40), goldTrim);
  domeRing.geometry.rotateX(Math.PI / 2);
  domeRing.position.y = 1.08;
  roseGroup.add(domeRing);
  const domeKnob = new THREE.Mesh(new THREE.SphereGeometry(0.065, 12, 10), goldTrim);
  domeKnob.position.y = 1.75;
  roseGroup.add(domeKnob);
  const domeLight = new THREE.PointLight(0xffd98a, 0, 5.5, 1.8);
  domeLight.position.y = 1.7;
  roseGroup.add(domeLight);

  /* ---- Particules éclatantes au clic ---- */
  const BURST_N = 60;
  const burstPos = new Float32Array(BURST_N * 3);
  const burstVel = new Float32Array(BURST_N * 3);
  const burstGeo = new THREE.BufferGeometry();
  burstGeo.setAttribute("position", new THREE.BufferAttribute(burstPos, 3));
  const burstMat = new THREE.PointsMaterial({
    map: softTex, color: 0xffd98a, size: 0.14, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const burstPts = new THREE.Points(burstGeo, burstMat);
  burstPts.frustumCulled = false;
  scene.add(burstPts);
  let burstLife = 0;
  function burstAt(p: THREE.Vector3) {
    for (let i = 0; i < BURST_N; i++) {
      burstPos[i * 3] = p.x;
      burstPos[i * 3 + 1] = p.y;
      burstPos[i * 3 + 2] = p.z;
      const a = rand() * Math.PI * 2;
      const up = rand() * 1.6 + 0.4;
      const sp = 0.6 + rand() * 1.5;
      burstVel[i * 3] = Math.cos(a) * sp;
      burstVel[i * 3 + 1] = up;
      burstVel[i * 3 + 2] = Math.sin(a) * sp;
    }
    (burstGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    burstLife = 1;
  }

  /* ---- Pluie de pétales ---- */
  const RAIN_N = tier === "legere" ? 170 : 420;
  interface RainPetal { pos: THREE.Vector3; speed: number; phase: number; rx: number; ry: number; rz: number; sx: number; sy: number; sz: number }
  const rainPetals: RainPetal[] = [];
  const resetPetal = (p: RainPetal, anywhere: boolean) => {
    p.pos.set((rand() * 2 - 1) * 17, anywhere ? rand() * 14 : 15 + rand() * 8, -18 + rand() * 28);
  };
  for (let i = 0; i < RAIN_N; i++) {
    const p: RainPetal = {
      pos: new THREE.Vector3(),
      speed: 0.7 + rand() * 0.9,
      phase: rand() * Math.PI * 2,
      rx: rand() * 6, ry: rand() * 6, rz: rand() * 6,
      sx: 0.8 + rand() * 1.1, sy: 0.35 + rand() * 0.3, sz: 0.8 + rand() * 1.1,
    };
    resetPetal(p, true);
    rainPetals.push(p);
  }
  const rainMesh = new THREE.InstancedMesh(
    petalGeo,
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7, transparent: true, opacity: 0, side: THREE.DoubleSide }),
    RAIN_N,
  );
  rainMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  rainMesh.frustumCulled = false;
  rainMesh.visible = false;
  {
    const col = new THREE.Color();
    const cols = [new THREE.Color(0xa30f2d), new THREE.Color(0xc2183f), new THREE.Color(0xebc5cb), new THREE.Color(0x8e1f38)];
    rainPetals.forEach((_p, i) => rainMesh.setColorAt(i, col.copy(cols[Math.floor(rand() * cols.length)])));
  }
  scene.add(rainMesh);

  const heartTex = heartSprite();
  const GOLD_N = 70;
  const goldPos = new Float32Array(GOLD_N * 3);
  const goldSpeed = new Float32Array(GOLD_N);
  for (let i = 0; i < GOLD_N; i++) {
    goldPos[i * 3] = (rand() * 2 - 1) * 15;
    goldPos[i * 3 + 1] = rand() * 16;
    goldPos[i * 3 + 2] = -16 + rand() * 24;
    goldSpeed[i] = 0.5 + rand() * 0.7;
  }
  const goldGeo = new THREE.BufferGeometry();
  goldGeo.setAttribute("position", new THREE.BufferAttribute(goldPos, 3));
  const goldMat = new THREE.PointsMaterial({
    map: heartTex, color: 0xffd98a, size: 0.42, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const goldPts = new THREE.Points(goldGeo, goldMat);
  goldPts.frustumCulled = false;
  goldPts.visible = false;
  scene.add(goldPts);

  let rainUntil = -1;
  let rainIntensity = 0;

  /* ---- État et chorégraphie ---- */
  const G = { bloom: 0, heart: 0, constellation: 0, letter: 0, rose: 0 };
  const camPos = new THREE.Vector3(0, 1.9, 23);
  const camTgt = new THREE.Vector3(0, 3.2, -4);
  camera.position.copy(camPos);
  camera.lookAt(camTgt);
  let tG = 0;
  let userAz = 0;
  let heartBoost = 0;
  const delays: gsap.core.Tween[] = [];
  const UP = new THREE.Vector3(0, 1, 0);
  const tmp = new THREE.Vector3();

  function flyTo(x: number, y: number, z: number, tx: number, ty: number, tz: number, dur: number) {
    gsap.killTweensOf([camPos, camTgt]);
    gsap.to(camPos, { x, y, z, duration: dur * k, ease: "sine.inOut" });
    gsap.to(camTgt, { x: tx, y: ty, z: tz, duration: dur * k, ease: "sine.inOut" });
  }

  function tweenState(target: Partial<typeof G>, dur: number, delay = 0) {
    bloomAnimating = true;
    gsap.to(G, {
      ...target,
      duration: dur * k,
      delay: delay * k,
      ease: "sine.inOut",
      overwrite: true,
      onUpdate: () => {
        applyLetter(G.letter);
        updateConstellation(G.constellation);
      },
      onComplete: () => {
        if (gsap.getTweensOf(G).length === 0) bloomAnimating = false;
      },
    });
  }

  function rain(duration: number, intensity: number) {
    if (reduced) return;
    rainUntil = tG + duration;
    rainIntensity = intensity;
    rainMesh.visible = true;
    goldPts.visible = true;
    rainPetals.forEach((p) => resetPetal(p, false));
  }

  function setPhase(phase: GardenPhase) {
    delays.forEach((d) => d.kill());
    delays.length = 0;
    const later = (at: number, fn: () => void) => {
      delays.push(gsap.delayedCall(at * k, fn));
    };
    if (phase === "entree") {
      flyTo(0, 2.6, 17, 0, 3.6, -5, 3.4);
      tweenState({ bloom: 1, heart: 0.25, constellation: 0, letter: 0, rose: 0 }, 5);
    } else if (phase === "coeur") {
      flyTo(0, 3.8, 10, 0, 4.0, -8.5, 3.2);
      tweenState({ bloom: 1, heart: 1, constellation: 1 }, 6, 0.6);
      later(5.2, () => rain(5, 0.7));
    } else if (phase === "lettre") {
      flyTo(4.6, 2.4, 4.2, 6.5, 1.7, -2, 3);
      tweenState({ heart: 0.7, letter: 1 }, 2.4, 0.8);
      later(2.6, () => rain(6, 0.55));
    } else if (phase === "rose") {
      flyTo(-4.8, 2.2, 4.0, -6.5, 1.9, -1, 3);
      tweenState({ heart: 0.7, letter: 1, rose: 1 }, 2.8, 0.5);
    } else {
      flyTo(0, 10.5, 17, 0, 3.4, -6, 4.2);
      tweenState({ bloom: 1, heart: 1, constellation: 1, letter: 1, rose: 1 }, 4);
      later(0.8, () => rain(10, 1));
    }
  }

  function enter() {
    gsap.killTweensOf([G, camPos, camTgt]);
    delays.forEach((d) => d.kill());
    delays.length = 0;
    G.bloom = 0; G.heart = 0; G.constellation = 0; G.letter = 0; G.rose = 0;
    applyLetter(0);
    updateConstellation(0);
    updateRoses(0, 0);
    pulses.clear();
    rainUntil = -1;
    rainIntensity = 0;
    userAz = 0;
    heartBoost = 0;
    camPos.set(0, 1.9, 23);
    camTgt.set(0, 3.2, -4);
    setPhase("entree");
  }

  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();

  return {
    scene,
    camera,
    setAspect: (a) => {
      camera.aspect = a;
      camera.updateProjectionMatrix();
    },
    enter,
    setPhase,
    replay: enter,
    exit: () => {
      gsap.killTweensOf([G, camPos, camTgt]);
      delays.forEach((d) => d.kill());
      delays.length = 0;
      rainUntil = -1;
    },
    drag: (dx) => {
      userAz = THREE.MathUtils.clamp(userAz - dx * 0.0022, -0.65, 0.65);
    },
    handleClick: (x, y) => {
      ndc.set(x, y);
      raycaster.setFromCamera(ndc, camera);
      const hits = raycaster.intersectObjects([roseMesh, heartCore, letterHit, domeMesh], false);
      if (!hits.length) return null;
      const hit = hits[0];
      if (hit.object === roseMesh && hit.instanceId !== undefined) {
        pulses.set(hit.instanceId, 1);
        const r = roses[hit.instanceId];
        if (r) burstAt(new THREE.Vector3(r.x, r.y + 0.15, r.z));
        return "roseBurst";
      }
      if (hit.object === heartCore) {
        heartBoost = 1;
        burstAt(heartGroup.position.clone().setY(4.3));
        return "coeur";
      }
      if (hit.object === letterHit) return "lettre";
      if (hit.object === domeMesh) return "rose";
      return null;
    },
    update: (dt) => {
      tG += dt * (reduced ? 0.35 : 1);
      const t = tG;
      skyMat.uniforms.uTime.value = t;
      starMat.opacity = 0.65 + 0.25 * Math.sin(t * 0.7);
      rippleTex.offset.set((t * 0.008) % 1, (t * 0.005) % 1);
      flameMat.opacity = 0.72 + 0.2 * Math.sin(t * 11) * Math.sin(t * 3.7);
      for (const spr of mists) {
        spr.position.x = spr.userData.baseX + Math.sin(t * 0.05 + spr.userData.seed) * 1.6;
      }

      // Le cœur bat
      heartBoost = Math.max(0, heartBoost - dt * 0.35);
      const pulse = Math.pow(0.5 + 0.5 * Math.sin(t * 2.3), 3);
      const hl = G.heart;
      heartGroup.scale.setScalar(1 + 0.05 * pulse * hl + heartBoost * 0.06);
      heartCoreMat.emissiveIntensity = 0.35 + hl * (0.9 + pulse * 1.7) + heartBoost * 2;
      heartLight.intensity = hl * (6 + pulse * 12) + heartBoost * 22;
      heartGlow.material.opacity = hl * (0.16 + pulse * 0.3) + heartBoost * 0.3;
      heartLineMats.forEach((lm) => {
        lm.opacity = 0.22 + hl * (0.4 + pulse * 0.35);
      });
      orbitPts.rotation.y = t * 0.07;
      orbitMat.opacity = 0.3 + hl * 0.55;
      waveRings.forEach((ring, i) => {
        const kk = (t * 0.26 + i / 3) % 1;
        ring.scale.setScalar(1 + kk * 7);
        (ring.material as THREE.MeshBasicMaterial).opacity = (1 - kk) * hl * 0.45;
      });

      // Rose sous cloche
      domeLight.intensity = G.rose * 5;
      domeMat.opacity = 0.16 + G.rose * 0.07;
      if (!reduced) blossom.rotation.y += dt * 0.22 * G.rose;
      blossom.scale.setScalar(0.78 + 0.3 * G.rose);

      // Éclosion et interaction sur les roses
      if (pulses.size) {
        pulses.forEach((v, key) => {
          const nv = v - dt * 1.1;
          if (nv <= 0) pulses.delete(key);
          else pulses.set(key, nv);
        });
        bloomAnimating = true;
      }
      if (bloomAnimating) updateRoses(G.bloom, t);

      // Pluie de pétales
      const rainActive = t < rainUntil;
      const targetOp = rainActive ? rainIntensity * 0.95 : 0;
      const curOp = (rainMesh.material as THREE.MeshStandardMaterial).opacity;
      const newOp = curOp + (targetOp - curOp) * Math.min(1, dt * 2.2);
      (rainMesh.material as THREE.MeshStandardMaterial).opacity = newOp;
      goldMat.opacity = newOp * 0.85;
      if (newOp > 0.02) {
        const dummy2 = dummy;
        rainPetals.forEach((p, i) => {
          p.pos.y -= p.speed * dt * (0.7 + rainIntensity * 0.5);
          p.pos.x += (Math.sin(t * 1.4 + p.phase) * 0.5 + 0.22) * dt;
          p.pos.z += Math.cos(t * 1.1 + p.phase) * dt * 0.3;
          p.rx += dt * 1.6;
          p.ry += dt * 2.1;
          p.rz += dt * 1.3;
          if (p.pos.y < 0.06) {
            if (rainActive) resetPetal(p, false);
            else p.pos.y = -5;
          }
          dummy2.position.copy(p.pos);
          dummy2.rotation.set(p.rx + p.phase, p.ry, p.rz);
          dummy2.scale.set(p.sx, p.sy, p.sz);
          dummy2.updateMatrix();
          rainMesh.setMatrixAt(i, dummy2.matrix);
        });
        rainMesh.instanceMatrix.needsUpdate = true;
        for (let i = 0; i < GOLD_N; i++) {
          goldPos[i * 3 + 1] -= goldSpeed[i] * dt * 1.4;
          goldPos[i * 3] += Math.sin(t * 1.8 + i) * dt * 0.4;
          if (goldPos[i * 3 + 1] < 0.3) goldPos[i * 3 + 1] = 15 + rand() * 3;
        }
        (goldGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      } else {
        rainMesh.visible = false;
        goldPts.visible = false;
      }

      // Éclats au clic
      if (burstLife > 0) {
        burstLife = Math.max(0, burstLife - dt * 0.55);
        for (let i = 0; i < BURST_N; i++) {
          burstPos[i * 3] += burstVel[i * 3] * dt;
          burstPos[i * 3 + 1] += burstVel[i * 3 + 1] * dt;
          burstPos[i * 3 + 2] += burstVel[i * 3 + 2] * dt;
          burstVel[i * 3 + 1] -= dt * 1.1;
        }
        (burstGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
        burstMat.opacity = burstLife;
      }

      // Caméra chorégraphiée (+ rotation douce au glisser)
      camera.position.copy(camPos);
      if (userAz !== 0) {
        tmp.copy(camPos).sub(camTgt).applyAxisAngle(UP, userAz);
        camera.position.copy(camTgt).add(tmp);
      }
      camera.lookAt(camTgt);
    },
    dispose: () => {
      gsap.killTweensOf([G, camPos, camTgt]);
      delays.forEach((d) => d.kill());
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose?.();
        const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
        for (const mat of mats) {
          for (const v of Object.values(mat)) if (v instanceof THREE.Texture) v.dispose();
          const u = (mat as THREE.ShaderMaterial).uniforms;
          if (u) for (const v of Object.values(u)) if (v?.value instanceof THREE.Texture) v.value.dispose();
          mat.dispose();
        }
        if ("dispose" in o && typeof (o as { dispose?: unknown }).dispose === "function") {
          (o as { dispose: () => void }).dispose();
        }
      });
    },
  };
}
