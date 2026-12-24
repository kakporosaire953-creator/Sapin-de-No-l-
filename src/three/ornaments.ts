import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { U, reflected } from "./builder";
import { DIM } from "./state";
import { clamp, lerp, rng, sampleBranch, type TreeData } from "./tree";
import type { Atlas, Rect } from "./textures";
import type { Quality } from "./quality";
import type { Family } from "../story/content";

export interface Ornament {
  id: number;
  family: Family;
  hang: THREE.Vector3;
  center: THREE.Vector3;
  radius: number;
  azimuth: number;
  hover: number;
  links: { attr: THREE.InstancedBufferAttribute; index: number }[];
}

/** x : boules classiques, y : univers anime, z : univers code. */
export const uReveals = { value: new THREE.Vector3(0, 0, 0) };

const HANG_PARS = /* glsl */ `
attribute vec4 aOrn; // phase, ordre, survol, groupe
uniform float uTime;
uniform vec3 uReveals;
varying float vHover;
mat3 hangRot() {
  float a = sin(uTime * 1.05 + aOrn.x) * 0.075;
  float b = cos(uTime * 0.83 + aOrn.x * 1.7) * 0.06;
  float ca = cos(a), sa = sin(a), cb = cos(b), sb = sin(b);
  return mat3(ca, sa, 0.0, -sa, ca, 0.0, 0.0, 0.0, 1.0) * mat3(1.0, 0.0, 0.0, 0.0, cb, sb, 0.0, -sb, cb);
}
float hangScale() {
  float rv = aOrn.w < 0.5 ? uReveals.x : (aOrn.w < 1.5 ? uReveals.y : uReveals.z);
  float r = smoothstep(aOrn.y, aOrn.y + 0.22, rv * 1.22);
  return r * (1.0 + 0.4 * sin(r * 3.14159)) * (1.0 + aOrn.z * 0.16);
}
`;

type Shader = Parameters<THREE.Material["onBeforeCompile"]>[0];

/** Greffe la suspension (balancement, apparition, survol) sur n'importe quel matériau PBR. */
function hang<T extends THREE.MeshStandardMaterial>(mat: T, extra?: (sh: Shader) => void, tag = ""): T {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, { uReveals });
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", `#include <common>\n${HANG_PARS}\nvarying vec3 vLoc;`)
      .replace("#include <beginnormal_vertex>", `#include <beginnormal_vertex>\n mat3 hR = hangRot(); objectNormal = hR * objectNormal;`)
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>\n vLoc = position; vHover = aOrn.z; transformed = hR * transformed * hangScale();`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying float vHover; varying vec3 vLoc; uniform float uTime, uLights;`)
      .replace(
        "#include <opaque_fragment>",
        /* glsl */ `
        float hvF = pow(1.0 - saturate(abs(dot(normal, normalize(vViewPosition)))), 2.2);
        outgoingLight += vec3(1.0, 0.8, 0.46) * vHover * (0.03 + hvF * 0.75);
        #include <opaque_fragment>`,
      );
    extra?.(sh);
  };
  mat.customProgramCacheKey = () => `hang-${mat.type}-${tag}`;
  return mat;
}

const DECAL_VERT = /* glsl */ `
${HANG_PARS}
attribute vec4 aRect; attribute vec4 aLocal; attribute vec2 aKind;
varying vec2 vUv; varying float vBoost; varying float vPh;
void main() {
  vUv = aRect.xy + uv * aRect.zw; vBoost = aKind.y; vHover = aOrn.z; vPh = aOrn.x;
  mat3 R = hangRot(); float s = hangScale();
  vec3 a = vec3(0.0, aLocal.x, aLocal.y);
  vec4 mv;
  if (aKind.x > 0.5) {
    mv = modelViewMatrix * instanceMatrix * vec4(R * a * s, 1.0);
    mv.xy += position.xy * aLocal.zw * s * length(instanceMatrix[0].xyz);
  } else {
    mv = modelViewMatrix * instanceMatrix * vec4(R * (a + vec3(position.xy * aLocal.zw, 0.0)) * s, 1.0);
  }
  gl_Position = projectionMatrix * mv;
}
`;

const DECAL_FRAG = /* glsl */ `
uniform sampler2D uMap; uniform float uTime;
varying vec2 vUv; varying float vBoost; varying float vPh; varying float vHover;
void main() {
  vec4 t = texture2D(uMap, vUv);
  if (t.a < 0.02) discard;
  float breathe = 0.86 + 0.14 * sin(uTime * 1.4 + vPh);
  gl_FragColor = vec4(t.rgb * vBoost * breathe * (1.0 + vHover * 0.35), t.a);
}
`;

function paint(g: THREE.BufferGeometry, hex: string | number) {
  const c = new THREE.Color(hex);
  const n = g.attributes.position.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute("color", new THREE.BufferAttribute(a, 3));
  return g;
}

function faceted(g: THREE.BufferGeometry) {
  const n = g.index ? g.toNonIndexed() : g;
  n.computeVertexNormals();
  return n;
}

function crystalGeometry() {
  const shard = (r: number, h: number) => {
    const pts = [
      new THREE.Vector2(0.0001, 0),
      new THREE.Vector2(r * 0.8, -h * 0.2),
      new THREE.Vector2(r, -h * 0.42),
      new THREE.Vector2(0.0001, -h),
    ];
    return new THREE.LatheGeometry(pts, 6);
  };
  const main = shard(0.125, 0.68);
  const a = shard(0.055, 0.34);
  // Fragments en lévitation autour du cristal, comme juste avant une transformation
  a.rotateZ(0.1).translate(0.19, -0.13, 0.02);
  const b = shard(0.04, 0.26);
  b.rotateZ(-0.12).translate(-0.18, -0.24, -0.02);
  const c = shard(0.032, 0.2);
  c.rotateX(-0.1).translate(0.03, -0.34, 0.18);
  return faceted(mergeGeometries([main, a, b, c])!);
}

function heartGeometry() {
  const rows = ["0110110", "1231221", "1322221", "1222221", "0122210", "0012100", "0001000"];
  const px = 0.052;
  const col: Record<string, string> = { "1": "#b8862f", "2": "#f0c468", "3": "#fffaf0" };
  const parts: THREE.BufferGeometry[] = [];
  rows.forEach((row, j) =>
    [...row].forEach((ch, i) => {
      if (ch === "0") return;
      const d = ch === "1" ? 0.09 : 0.125;
      const b = new THREE.BoxGeometry(px * 0.94, px * 0.94, d);
      b.translate((i - 3) * px, -0.07 - j * px, 0);
      parts.push(paint(b, col[ch]));
    }),
  );
  return mergeGeometries(parts)!;
}

function keycapGeometry() {
  const g = new RoundedBoxGeometry(0.34, 0.34, 0.22, 3, 0.045);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const t = clamp(p.getZ(i) / 0.22 + 0.5, 0, 1);
    const s = lerp(1.06, 0.8, t);
    p.setXY(i, p.getX(i) * s, p.getY(i) * s);
  }
  g.translate(0, -0.23, 0);
  return g;
}

interface Slot {
  pos: THREE.Vector3;
  azimuth: number;
  h: number;
}

const FAMILY_COUNTS: [Family, number][] = [
  ["manga", 22],
  ["touche", 14],
  ["cristal", 15],
  ["code", 13],
  ["capsule", 11],
  ["medaillon", 9],
  ["pixel", 8],
  ["terminal", 7],
  ["affiche", 10],
];

const FAMILY_RADIUS: Record<Family, number> = {
  manga: 0.23,
  touche: 0.22,
  cristal: 0.33,
  code: 0.26,
  capsule: 0.24,
  medaillon: 0.22,
  pixel: 0.22,
  terminal: 0.28,
  affiche: 0.27,
};

const GROUP: Record<Family, number> = {
  manga: 1, cristal: 1, capsule: 1, medaillon: 1, pixel: 1,
  code: 2, touche: 2, terminal: 2,
  affiche: 1,
};

export function createOrnaments(
  tree: TreeData,
  atlas: Atlas,
  manga: THREE.Texture,
  covers: { texture: THREE.Texture; rect: (i: number) => Rect },
  q: Quality,
) {
  const rand = rng(404);
  const group = new THREE.Group();
  const premium = q.tier !== "legere";

  /* ---- Emplacements : extrémités réelles des branches ---- */
  const tips: Slot[] = [];
  for (const b of tree.branches) {
    if (b.k > 0.94 || b.length < 0.5) continue;
    for (const t of [0.97, 0.8]) {
      const p = sampleBranch(b, t);
      const r = Math.hypot(p.x, p.z);
      const az = Math.atan2(p.z, p.x);
      if (r < tree.surface(az, p.y) * 0.76) continue;
      p.x += Math.cos(az) * 0.2;
      p.z += Math.sin(az) * 0.2;
      p.y -= 0.03;
      tips.push({ pos: p, azimuth: az, h: b.k });
    }
  }
  const placed: { pos: THREE.Vector3; r: number }[] = [];
  const center = new THREE.Vector3();
  const take = (target: THREE.Vector3, r: number): Slot | null => {
    let best = -1;
    let bd = 1e9;
    for (let i = 0; i < tips.length; i++) {
      const d = tips[i].pos.distanceToSquared(target);
      if (d >= bd) continue;
      center.copy(tips[i].pos).setY(tips[i].pos.y - r);
      if (placed.some((o) => o.pos.distanceTo(center) < (o.r + r) * 1.08 + 0.06)) continue;
      bd = d;
      best = i;
    }
    if (best < 0 || bd > 1.6) return null;
    const s = tips.splice(best, 1)[0];
    placed.push({ pos: s.pos.clone().setY(s.pos.y - r), r });
    return s;
  };
  // Réparti sur la surface du cône : beaucoup en bas, peu en haut
  const target = (i: number, n: number, twist: number) => {
    const u = (i + 0.5) / n;
    const h = 1 - Math.sqrt(1 - u * 0.985);
    const y = lerp(DIM.foliageBottom, DIM.foliageTop, h);
    const a = i * 2.39996 + twist;
    const r = tree.surface(a, y);
    return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
  };

  /* ---- File d'attente des familles, entrelacée pour que chaque face de l'arbre les montre toutes ---- */
  const queue: Family[] = [];
  const left = new Map(FAMILY_COUNTS);
  const total = FAMILY_COUNTS.reduce((s, [, n]) => s + n, 0);
  while (queue.length < total) {
    let pick: Family = "manga";
    let score = -1;
    for (const [f, n] of FAMILY_COUNTS) {
      const s = (left.get(f)! / n) * (0.85 + rand() * 0.3);
      if (left.get(f)! > 0 && s > score) {
        score = s;
        pick = f;
      }
    }
    left.set(pick, left.get(pick)! - 1);
    queue.push(pick);
  }
  // Le bas de l'arbre est servi en premier : on mélange pour éviter les ceintures
  for (let i = queue.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [queue[i], queue[j]] = [queue[j], queue[i]];
  }

  const ornaments: Ornament[] = [];
  const byFamily = new Map<Family, Ornament[]>();
  const scales: number[] = [];
  queue.forEach((family, i) => {
    const base = FAMILY_RADIUS[family];
    const slot = take(target(i, total, 0.6), base);
    if (!slot) return;
    const s = lerp(1.08, 0.72, slot.h) * (0.94 + rand() * 0.12);
    const o: Ornament = {
      id: ornaments.length,
      family,
      hang: slot.pos,
      center: slot.pos.clone().add(new THREE.Vector3(0, -base * 1.05 * s, 0)),
      radius: base * s,
      azimuth: slot.azimuth,
      hover: 0,
      links: [],
    };
    ornaments.push(o);
    scales.push(s);
    const l = byFamily.get(family) ?? [];
    l.push(o);
    byFamily.set(family, l);
  });

  const m = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const Y = new THREE.Vector3(0, 1, 0);
  const matrixFor = (pos: THREE.Vector3, azimuth: number, s: number, jitter = 0) => {
    // +Z de l'ornement regarde vers l'extérieur de l'arbre
    quat.setFromAxisAngle(Y, Math.PI / 2 - azimuth + jitter);
    return m.compose(pos, quat, new THREE.Vector3(s, s, s));
  };
  const orders = ornaments.map((o) => clamp(((o.hang.y - DIM.foliageBottom) / 10) * 0.45 + rand() * 0.3, 0, 0.78));
  const phases = ornaments.map(() => rand() * 6.28);

  const instanced = (geo: THREE.BufferGeometry, mat: THREE.Material, list: Ornament[], jitter = 0) => {
    const g = geo.clone();
    const mesh = new THREE.InstancedMesh(g, mat, list.length);
    const a = new Float32Array(list.length * 4);
    const attr = new THREE.InstancedBufferAttribute(a, 4);
    list.forEach((o, i) => {
      mesh.setMatrixAt(i, matrixFor(o.hang, o.azimuth, scales[o.id], jitter ? (phases[o.id] / 6.28 - 0.5) * jitter : 0));
      a.set([phases[o.id], orders[o.id], 0, GROUP[o.family]], i * 4);
      o.links.push({ attr, index: i });
    });
    g.setAttribute("aOrn", attr);
    mesh.frustumCulled = false;
    group.add(reflected(mesh));
    return mesh;
  };
  const of = (...f: Family[]) => ornaments.filter((o) => f.includes(o.family));

  /* ---- Matières ---- */
  const gold = hang(
    new THREE.MeshStandardMaterial({ color: 0xe9b65a, metalness: 1, roughness: 0.2, envMapIntensity: 1.35 }),
    undefined,
    "gold",
  );
  const enamel = (o: THREE.MeshStandardMaterialParameters, tag: string, extra?: (sh: Shader) => void) =>
    premium
      ? hang(new THREE.MeshPhysicalMaterial({ clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.25, ...o }), extra, tag)
      : hang(new THREE.MeshStandardMaterial({ envMapIntensity: 1.35, ...o }), extra, tag);

  const glass = hang(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff, roughness: 0.03, metalness: 0, transparent: true, opacity: 1, depthWrite: false, envMapIntensity: 1.7, ior: 1.5, iridescence: 0.22, iridescenceIOR: 1.3,
    }),
    (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace(
        "#include <opaque_fragment>",
        /* glsl */ `
        // Verre soufflé : bords denses, centre limpide, reflets conservés
        float gf = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 2.6);
        vec3 tint = mix(vec3(0.55, 0.85, 0.78), vec3(1.0, 0.86, 0.6), smoothstep(-0.55, 0.0, vLoc.y));
        outgoingLight = totalSpecular * 1.25 + tint * gf * 0.55 + vec3(1.0, 0.8, 0.46) * vHover * gf;
        diffuseColor.a = clamp(0.045 + gf * 0.6 + dot(totalSpecular, vec3(0.4)), 0.0, 0.95);
        #include <opaque_fragment>`,
      );
    },
    "glass",
  );

  const crystal = hang(
    new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.05, metalness: 0, envMapIntensity: 1.6, ior: 1.7, specularIntensity: 1 }),
    (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace(
        "#include <opaque_fragment>",
        /* glsl */ `
        // Réfraction dispersive de l'environnement : un indice par canal
        vec3 refr = vec3(0.0);
        #ifdef ENVMAP_TYPE_PMREM
          vec3 vdir = normalize(vViewPosition);
          vec3 bend = vLoc * vec3(3.4, 1.3, 3.4) + vec3(0.0, 0.4, 0.0); // variations internes : chaque facette garde un dégradé
          vec3 dR = transformDirectionByInverseViewMatrix(refract(-vdir, normal, 0.56), viewMatrix) + bend;
          vec3 dG = transformDirectionByInverseViewMatrix(refract(-vdir, normal, 0.61), viewMatrix) + bend;
          vec3 dB = transformDirectionByInverseViewMatrix(refract(-vdir, normal, 0.67), viewMatrix) + bend;
          refr = vec3(textureLod(envMap, envMapRotation * dR, 1.0).r, textureLod(envMap, envMapRotation * dG, 1.0).g, textureLod(envMap, envMapRotation * dB, 1.0).b);
        #endif
        float cf = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 2.0);
        float core = exp(-pow((vLoc.y + 0.3) * 4.5, 2.0)) * (0.7 + 0.3 * sin(uTime * 1.7 + vLoc.y * 9.0));
        outgoingLight = min(refr, vec3(3.0)) * diffuseColor.rgb * 0.85 + totalSpecular * 0.7 + diffuseColor.rgb * (core * 0.75 + cf * 0.45 + 0.03) + diffuseColor.rgb * vHover * (0.05 + cf * 0.8);
        #include <opaque_fragment>`,
      );
    },
    "crystal",
  );

  /* ---- Univers anime ---- */
  // Boules à motifs manga
  const mangas = of("manga");
  const sphere = new THREE.SphereGeometry(0.21, premium ? 40 : 26, premium ? 26 : 16);
  sphere.rotateY(-Math.PI / 2).translate(0, -0.23, 0);
  const mangaMat = enamel({ color: 0xffffff, metalness: 0.45, roughness: 0.26, map: manga }, "manga", (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", `#include <common>\nattribute float aRow;`)
      .replace("#include <uv_vertex>", `#include <uv_vertex>\n vMapUv = vec2(vMapUv.x, (vMapUv.y * 0.985 + 0.0075 + aRow) * 0.25);`);
    sh.fragmentShader = sh.fragmentShader.replace(
      "#include <emissivemap_fragment>",
      `totalEmissiveRadiance += diffuseColor.rgb * smoothstep(0.25, 0.6, diffuseColor.r) * 0.12 * uLights;`,
    );
  });
  const mangaMesh = instanced(sphere, mangaMat, mangas, 0.8);
  mangaMesh.geometry.setAttribute("aRow", new THREE.InstancedBufferAttribute(new Float32Array(mangas.map((_, i) => i % 4)), 1));

  // Cristaux d'énergie
  const crystals = of("cristal");
  const crystalMesh = instanced(crystalGeometry(), crystal, crystals, 1.6);
  const crystalCols = ["#ffab2e", "#2fb4ff", "#ffcf78", "#1fc983", "#8450ff", "#ffab2e"];
  crystals.forEach((_, i) => crystalMesh.setColorAt(i, new THREE.Color(crystalCols[i % crystalCols.length])));

  instanced(
    mergeGeometries([
      new THREE.TorusGeometry(0.132, 0.011, 8, 40).rotateX(Math.PI / 2).translate(0, -0.29, 0),
      new THREE.TorusGeometry(0.205, 0.0045, 6, 48).rotateX(Math.PI / 2 - 0.35).translate(0, -0.29, 0),
    ])!,
    gold,
    crystals,
    1.6,
  );

  // Capsules de collection
  const capsules = of("capsule");
  const R = 0.165;
  const lower = new THREE.SphereGeometry(R, 28, 14, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
  const lowerWall = new THREE.CylinderGeometry(R, R, 0.07, 28, 1, true).translate(0, 0.035, 0);
  const lowerGeo = mergeGeometries([lower.translate(0, 0, 0), lowerWall])!;
  lowerGeo.translate(0, -0.33, 0);
  const lowerMesh = instanced(lowerGeo, enamel({ color: 0xffffff, metalness: 0.35, roughness: 0.2, side: THREE.DoubleSide }, "caps"), capsules);
  const capsCols = ["#0c6a48", "#f3e7cd", "#142a5c", "#d9a441", "#54389a"];
  capsules.forEach((_, i) => lowerMesh.setColorAt(i, new THREE.Color(capsCols[i % capsCols.length])));
  const ring = mergeGeometries([
    new THREE.TorusGeometry(R + 0.004, 0.017, 10, 40).rotateX(Math.PI / 2).translate(0, -0.26, 0),
    new THREE.BoxGeometry(0.07, 0.06, 0.03).translate(0, -0.26, R + 0.012),
  ])!;
  instanced(ring, gold, capsules);
  const upper = new THREE.SphereGeometry(R, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2);
  const upperWall = new THREE.CylinderGeometry(R, R, 0.07, 28, 1, true).translate(0, -0.035, 0);
  const upperGeo = mergeGeometries([upper, upperWall])!.translate(0, -0.19, 0);
  const upperMesh = instanced(upperGeo, glass, capsules);
  upperMesh.renderOrder = 4;

  // Médaillons
  const medals = of("medaillon");
  const medalGeo = mergeGeometries([
    paint(new THREE.TorusGeometry(0.2, 0.022, 10, 48), "#f0bd60"),
    paint(new THREE.CylinderGeometry(0.195, 0.195, 0.025, 48).rotateX(Math.PI / 2), "#06281f"),
  ])!.translate(0, -0.225, 0);
  instanced(medalGeo, enamel({ color: 0xffffff, vertexColors: true, metalness: 0.9, roughness: 0.24 }, "medal"), medals, 0.5);

  // Coeurs pixel
  const hearts = of("pixel");
  instanced(
    heartGeometry(),
    enamel({ color: 0xffffff, vertexColors: true, metalness: 0.55, roughness: 0.28 }, "heart", (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace(
        "#include <emissivemap_fragment>",
        `totalEmissiveRadiance += diffuseColor.rgb * (0.2 + 0.18 * (0.5 + 0.5 * sin(uTime * 1.8 + vLoc.y * 7.0))) * uLights;`,
      );
    }),
    hearts,
    0.6,
  );

  // Affiches manga : mini couvertures de collection suspendues aux branches
  const affiches = of("affiche");
  const coverSlab = new RoundedBoxGeometry(0.36, 0.5, 0.02, 1, 0.008).translate(0, -0.27, 0);
  instanced(coverSlab, enamel({ color: 0xf3ecdc, metalness: 0.05, roughness: 0.5, envMapIntensity: 0.55 }, "cover"), affiches, 0.3);
  const coverClip = mergeGeometries([
    new THREE.TorusGeometry(0.024, 0.006, 6, 18).translate(0, -0.012, 0),
    new THREE.CylinderGeometry(0.004, 0.004, 0.05, 6).translate(0, -0.045, 0),
  ])!;
  instanced(coverClip, gold, affiches);

  /* ---- Univers code ---- */
  const codes = of("code");
  const bubble = new THREE.SphereGeometry(0.25, premium ? 44 : 28, premium ? 28 : 18).translate(0, -0.27, 0);
  const bubbleMesh = instanced(bubble, glass, codes);
  bubbleMesh.renderOrder = 4;
  instanced(new THREE.TorusGeometry(0.252, 0.0065, 6, 64).rotateX(Math.PI / 2 - 0.3).translate(0, -0.27, 0), gold, codes, 1);

  const keys = of("touche");
  const keyMesh = instanced(keycapGeometry(), enamel({ color: 0xffffff, metalness: 0.02, roughness: 0.42 }, "key"), keys, 0.7);
  const keyCols = ["#f1e6cf", "#0a4a34", "#f1e6cf", "#101c38"];
  keys.forEach((_, i) => keyMesh.setColorAt(i, new THREE.Color(keyCols[i % keyCols.length])));

  const terms = of("terminal");
  const slab = new RoundedBoxGeometry(0.52, 0.52, 0.045, 2, 0.022).translate(0, -0.3, 0);
  instanced(slab, enamel({ color: 0x0a1512, metalness: 0.75, roughness: 0.28 }, "slab"), terms, 0.4);

  /* ---- Décalques : légendes, glyphes, écrans, emblèmes, affiches ---- */
  type Decal = { o: Ornament; rect: Rect; local: [number, number, number, number]; bill: number; boost: number; jitter: number };
  const decals: Decal[] = [];
  codes.forEach((o, i) => decals.push({ o, rect: atlas.rect(`code${i % 8}`), local: [-0.27, 0, 0.34, 0.34], bill: 1, boost: 0.92, jitter: 0 }));
  keys.forEach((o, i) => decals.push({ o, rect: atlas.rect(`key${(i * 5) % 12}`), local: [-0.23, 0.1125, 0.24, 0.24], bill: 0, boost: i % 2 === 0 ? 0.16 : 1.1, jitter: 0.7 }));
  terms.forEach((o, i) => decals.push({ o, rect: atlas.rect(`term${i % 4}`), local: [-0.3, 0.0245, 0.5, 0.5], bill: 0, boost: 1.05, jitter: 0.4 }));
  medals.forEach((o, i) => decals.push({ o, rect: atlas.rect(`crest${i % 4}`), local: [-0.225, 0.0145, 0.38, 0.38], bill: 0, boost: 1.15, jitter: 0.5 }));
  capsules.forEach((o, i) => decals.push({ o, rect: atlas.rect(`cap${i % 4}`), local: [-0.17, 0, 0.2, 0.2], bill: 1, boost: 1.05, jitter: 0 }));
  const coverDecals: Decal[] = affiches.map((o, i) => ({
    o,
    rect: covers.rect(i),
    local: [-0.27, 0.0135, 0.335, 0.445],
    bill: 0,
    boost: 0.95,
    jitter: 0.3,
  }));

  const makeDecalMesh = (list: Decal[], tex: THREE.Texture) => {
    const geo = new THREE.PlaneGeometry(1, 1);
    const mat = new THREE.ShaderMaterial({
      uniforms: { ...U, uReveals, uMap: { value: tex } },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexShader: DECAL_VERT,
      fragmentShader: DECAL_FRAG,
    });
    const mesh = new THREE.InstancedMesh(geo, mat, list.length);
    const dOrn = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 4), 4);
    const dRect = new Float32Array(list.length * 4);
    const dLocal = new Float32Array(list.length * 4);
    const dKind = new Float32Array(list.length * 2);
    list.forEach((d, i) => {
      const { o } = d;
      mesh.setMatrixAt(i, matrixFor(o.hang, o.azimuth, scales[o.id], d.jitter ? (phases[o.id] / 6.28 - 0.5) * d.jitter : 0));
      dOrn.setXYZW(i, phases[o.id], orders[o.id], 0, GROUP[o.family]);
      dRect.set(d.rect, i * 4);
      dLocal.set(d.local, i * 4);
      dKind.set([d.bill, d.boost], i * 2);
      o.links.push({ attr: dOrn, index: i });
    });
    geo.setAttribute("aOrn", dOrn);
    geo.setAttribute("aRect", new THREE.InstancedBufferAttribute(dRect, 4));
    geo.setAttribute("aLocal", new THREE.InstancedBufferAttribute(dLocal, 4));
    geo.setAttribute("aKind", new THREE.InstancedBufferAttribute(dKind, 2));
    mesh.frustumCulled = false;
    mesh.renderOrder = 3;
    return mesh;
  };
  group.add(reflected(makeDecalMesh(decals, atlas.texture)));
  group.add(reflected(makeDecalMesh(coverDecals, covers.texture)));

  /* ---- Boules et gouttes classiques ---- */
  const classicN = q.tier === "haute" ? 150 : q.tier === "moyenne" ? 110 : 84;
  const balls: { s: Slot; r: number; c: THREE.Color; drop: boolean }[] = [];
  const palette: [string, number][] = [
    ["#e3a94a", 0.32], ["#f3d9a6", 0.16], ["#0a6b45", 0.28], ["#f4ead8", 0.12], ["#14306e", 0.07], ["#5b3fa8", 0.05],
  ];
  for (let i = 0; i < classicN; i++) {
    const r = lerp(0.085, 0.2, Math.pow(rand(), 1.4));
    const s = take(target(i, classicN, 2.1), r);
    if (!s) continue;
    let pick = rand();
    let c = palette[0][0];
    for (const [hex, w] of palette) {
      if (pick < w) {
        c = hex;
        break;
      }
      pick -= w;
    }
    balls.push({ s, r, c: new THREE.Color(c), drop: rand() < 0.24 });
  }
  const ballOrn = balls.map((b) => [rand() * 6.28, clamp(b.s.h * 0.5 + rand() * 0.28, 0, 0.78), 0, 0]);
  const drops = new THREE.LatheGeometry(
    Array.from({ length: 19 }, (_, i) => {
      const t = i / 18;
      return new THREE.Vector2(Math.max(0.0005, Math.pow(Math.sin(Math.PI * Math.pow(t, 0.62)), 1.15) * 0.82), -t * 3.1);
    }),
    28,
  );
  {
    // Cannelures dorées des gouttes
    const p = drops.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const a = Math.atan2(p.getZ(i), p.getX(i));
      const f = 1 + 0.07 * Math.cos(a * 9 + p.getY(i) * 2.4);
      p.setXYZ(i, p.getX(i) * f, p.getY(i), p.getZ(i) * f);
    }
    drops.computeVertexNormals();
  }
  const ballGeo = new THREE.SphereGeometry(1, premium ? 32 : 20, premium ? 22 : 14).translate(0, -1.06, 0);
  const ballMat = enamel({ color: 0xffffff, metalness: 0.88, roughness: 0.17 }, "ball");
  for (const isDrop of [false, true]) {
    const list = balls.map((b, i) => ({ b, i })).filter((e) => e.b.drop === isDrop);
    const g = (isDrop ? drops : ballGeo).clone();
    const mesh = new THREE.InstancedMesh(g, ballMat, list.length);
    const a = new Float32Array(list.length * 4);
    list.forEach(({ b, i }, j) => {
      mesh.setMatrixAt(j, matrixFor(b.s.pos, b.s.azimuth, isDrop ? b.r * 0.92 : b.r));
      mesh.setColorAt(j, b.c);
      a.set(ballOrn[i], j * 4);
    });
    g.setAttribute("aOrn", new THREE.InstancedBufferAttribute(a, 4));
    mesh.frustumCulled = false;
    group.add(reflected(mesh));
  }

  /* ---- Capuchons et anneaux dorés, communs à tout ce qui pend ---- */
  const cap = mergeGeometries([
    new THREE.CylinderGeometry(0.034, 0.044, 0.045, 14).translate(0, -0.028, 0),
    new THREE.TorusGeometry(0.02, 0.005, 6, 16).translate(0, 0.008, 0),
    new THREE.CylinderGeometry(0.0028, 0.0028, 0.13, 4).translate(0, 0.075, 0),
  ])!;
  const capN = ornaments.length + balls.length;
  const capMesh = new THREE.InstancedMesh(cap, gold, capN);
  const capAttr = new THREE.InstancedBufferAttribute(new Float32Array(capN * 4), 4);
  ornaments.forEach((o, i) => {
    capMesh.setMatrixAt(i, matrixFor(o.hang, o.azimuth, scales[o.id] * 1.05));
    capAttr.setXYZW(i, phases[o.id], orders[o.id], 0, GROUP[o.family]);
    o.links.push({ attr: capAttr, index: i });
  });
  balls.forEach((b, j) => {
    const i = ornaments.length + j;
    capMesh.setMatrixAt(i, matrixFor(b.s.pos, b.s.azimuth, clamp(b.r * 5, 0.55, 1)));
    capAttr.setXYZW(i, ballOrn[j][0], ballOrn[j][1], 0, 0);
  });
  cap.setAttribute("aOrn", capAttr);
  capMesh.frustumCulled = false;
  group.add(capMesh);

  /** Anime le survol sans jamais toucher aux matrices. */
  const setHover = (o: Ornament, v: number) => {
    if (Math.abs(o.hover - v) < 0.002) return;
    o.hover = v;
    for (const { attr, index } of o.links) {
      attr.setZ(index, v);
      attr.needsUpdate = true;
    }
  };

  return { group, ornaments, setHover };
}
