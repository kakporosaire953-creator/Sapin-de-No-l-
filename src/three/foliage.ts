import * as THREE from "three";
import { CLEAR_GLSL, TubeBuilder, U } from "./builder";
import { DIM } from "./state";
import { clamp, lerp, rng, type TreeData } from "./tree";
import type { Quality } from "./quality";

/** Un rameau de sapin : tige + aiguilles, orienté selon +Z. */
function sprigGeometry(needles: number, diamond: boolean) {
  const rand = rng(77);
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const off: number[] = [];
  const idx: number[] = [];
  const radial = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const side = new THREE.Vector3();
  const face = new THREE.Vector3();
  const n = new THREE.Vector3();
  const base = new THREE.Vector3();
  const p = new THREE.Vector3();

  // Tige
  for (let i = 0; i < 2; i++)
    for (let s = 0; s < 3; s++) {
      const a = (s / 3) * Math.PI * 2;
      const r = i === 0 ? 0.017 : 0.008;
      pos.push(Math.cos(a) * r, Math.sin(a) * r, i * 0.96);
      nor.push(Math.cos(a), Math.sin(a), 0);
      uv.push(-1, 0.5);
      off.push(0, 0, 0);
    }
  for (let s = 0; s < 3; s++) {
    const b = (s + 1) % 3;
    idx.push(s, b, s + 3, b, b + 3, s + 3);
  }

  const widthBoost = Math.sqrt(46 / needles);
  for (let i = 0; i < needles; i++) {
    const f = i / (needles - 1);
    const z = 0.02 + f * 0.95;
    // Les aiguilles s'étalent sur les côtés et le dessus, comme sur un Nordmann
    const sgn = i % 2 === 0 ? 1 : -1;
    const spread = lerp(0.12, 1.95, Math.pow(rand(), 0.75));
    const a = Math.PI / 2 + sgn * spread;
    radial.set(Math.cos(a), Math.sin(a), 0);
    const lean = lerp(0.42, 0.95, f) + (rand() - 0.5) * 0.25;
    dir.copy(radial).multiplyScalar(Math.cos(lean));
    dir.z = Math.sin(lean);
    dir.normalize();
    const len = lerp(0.34, 0.24, f * f) * (0.82 + rand() * 0.36);
    side.crossVectors(dir, radial).normalize();
    face.crossVectors(side, dir).normalize();
    n.copy(face).multiplyScalar(0.45).addScaledVector(radial, 0.45).add(new THREE.Vector3(0, 0.45, 0)).normalize();
    base.set(radial.x * 0.012, radial.y * 0.012, z);
    const w = 0.0235 * widthBoost * (0.85 + rand() * 0.3);
    const v = pos.length / 3;
    const r = rand();
    const put = (t: number, o: number) => {
      p.copy(base).addScaledVector(dir, len * t).addScaledVector(side, o);
      off.push(side.x * o, side.y * o, side.z * o);
      pos.push(p.x, p.y, p.z);
      nor.push(n.x, n.y, n.z);
      uv.push(t, r);
    };
    if (diamond) {
      put(0, 0);
      put(0.42, -w);
      put(0.42, w);
      put(1, 0);
      idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
    } else {
      put(0.02, -w);
      put(0.02, w);
      put(1, 0);
      idx.push(v, v + 2, v + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute("aOff", new THREE.Float32BufferAttribute(off, 3));
  g.setIndex(idx);
  return g;
}

const GROW_PARS = /* glsl */ `
attribute vec4 aSprig;
uniform float uTime, uForm, uFormMode;
float sprigGrow() {
  float o = mix(aSprig.x, aSprig.y, uFormMode);
  return smoothstep(o, o + 0.14, uForm * 1.15);
}
vec3 sprigWind(vec3 p) {
  float w = aSprig.w * aSprig.w;
  return p + vec3(
    sin(uTime * 0.9 + p.x * 0.6 + p.y * 0.8) * 0.02,
    sin(uTime * 1.3 + aSprig.z * 6.283 + p.z) * 0.015,
    cos(uTime * 0.8 + p.z * 0.7 + p.y * 0.5) * 0.02) * w;
}
`;

const SCALE = /* glsl */ `
#include <begin_vertex>
float fGrow = sprigGrow();
transformed *= fGrow * (1.0 + 0.3 * sin(fGrow * 3.14159));
`;

export function createFoliage(tree: TreeData, q: Quality, hung: { center: THREE.Vector3; radius: number }[]) {
  const { lamps } = tree;
  // Les rameaux qui traverseraient un ornement sont retirés : rien ne perce le verre
  const mid = new THREE.Vector3();
  const sprigs = tree.sprigs.filter((s) => {
    mid.copy(s.pos).addScaledVector(s.dir, s.scale * 0.55);
    return !hung.some((o) => Math.abs(o.center.y - mid.y) < 0.4 && o.center.distanceTo(mid) < o.radius * 1.12);
  });
  const count = sprigs.length;
  const rand = rng(9);
  const geo = sprigGeometry(q.needles, q.tier === "haute");

  const aSprig = new Float32Array(count * 4);
  const aLamp = new Float32Array(count * 4);
  const aLampC = new Float32Array(count * 3);
  const mesh = new THREE.InstancedMesh(geo, undefined, count);

  // Grille spatiale pour retrouver l'ampoule la plus proche de chaque rameau
  const cell = 0.6;
  const buckets = new Map<string, number[]>();
  const key = (x: number, y: number, z: number) => `${x}|${y}|${z}`;
  lamps.forEach((l, i) => {
    const k = key(Math.floor(l.pos.x / cell), Math.floor(l.pos.y / cell), Math.floor(l.pos.z / cell));
    const b = buckets.get(k);
    if (b) b.push(i);
    else buckets.set(k, [i]);
  });

  const m = new THREE.Matrix4();
  const x = new THREE.Vector3();
  const y = new THREE.Vector3();
  const z = new THREE.Vector3();
  const tip = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    const s = sprigs[i];
    z.copy(s.dir);
    x.crossVectors(s.up, z).normalize();
    y.crossVectors(z, x);
    m.makeBasis(x, y, z).scale(new THREE.Vector3(s.scale, s.scale, s.scale)).setPosition(s.pos);
    mesh.setMatrixAt(i, m);

    const h = clamp((s.pos.y - DIM.foliageBottom) / (DIM.foliageTop - DIM.foliageBottom), 0, 1);
    aSprig[i * 4] = clamp(h * 0.7 + s.tip * 0.2 + rand() * 0.08, 0, 0.98);
    aSprig[i * 4 + 1] = clamp(rand() * 0.55 + h * 0.3 + (1 - s.tip) * 0.12, 0, 0.98);
    aSprig[i * 4 + 2] = rand();
    aSprig[i * 4 + 3] = s.tip;

    tip.copy(s.pos).addScaledVector(s.dir, s.scale * 0.5);
    const cx = Math.floor(tip.x / cell);
    const cy = Math.floor(tip.y / cell);
    const cz = Math.floor(tip.z / cell);
    let best = -1;
    let bd = 1e9;
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++)
        for (let dz = -1; dz <= 1; dz++) {
          const b = buckets.get(key(cx + dx, cy + dy, cz + dz));
          if (!b) continue;
          for (const j of b) {
            const d = lamps[j].pos.distanceToSquared(tip);
            if (d < bd) {
              bd = d;
              best = j;
            }
          }
        }
    if (best >= 0) {
      const l = lamps[best];
      aLamp.set([l.pos.x, l.pos.y, l.pos.z, l.phase], i * 4);
      aLampC.set([l.color.r * l.size, l.color.g * l.size, l.color.b * l.size], i * 3);
    }
  }
  geo.setAttribute("aSprig", new THREE.InstancedBufferAttribute(aSprig, 4));
  geo.setAttribute("aLamp", new THREE.InstancedBufferAttribute(aLamp, 4));
  geo.setAttribute("aLampC", new THREE.InstancedBufferAttribute(aLampC, 3));

  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.62,
    metalness: 0,
    side: THREE.DoubleSide,
    envMapIntensity: 0.28,
  });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace(
        "#include <common>",
        /* glsl */ `#include <common>
        ${GROW_PARS}
        attribute vec4 aLamp; attribute vec3 aLampC; attribute vec3 aOff;
        uniform float uLights, uPulse; uniform vec4 uClear, uCamL;
        varying vec4 vF; varying vec3 vLamp; varying vec3 vAux;`,
      )
      .replace(
        "#include <begin_vertex>",
        /* glsl */ `${SCALE}
        // Aiguilles fines de près, plus couvrantes de loin (évite le scintillement)
        float iDist = -(modelViewMatrix * vec4(instanceMatrix[3].xyz, 1.0)).z;
        transformed -= aOff * fGrow * (1.0 - mix(${q.tier === "haute" ? "0.32" : "0.55"}, 1.0, smoothstep(2.0, 12.0, iDist)));
        // Les branches s'écartent entre l'oeil et l'ornement choisi
        vec3 iO = (instanceMatrix * vec4(0.0, 0.0, 0.45, 1.0)).xyz;
        vec3 ab = uCamL.xyz - uClear.xyz;
        float tt = clamp(dot(iO - uClear.xyz, ab) / max(0.01, dot(ab, ab)), 0.0, 1.0);
        float clr = smoothstep(uCamL.w * 0.95, uCamL.w * 1.75, length(iO - uClear.xyz - ab * tt));
        transformed *= mix(1.0, clr, uClear.w);`,
      )
      .replace(
        "#include <project_vertex>",
        /* glsl */ `
        vec4 mvPosition = instanceMatrix * vec4(transformed, 1.0);
        vec3 tp = sprigWind(mvPosition.xyz);
        float hk = clamp((tp.y - ${DIM.foliageBottom.toFixed(2)}) / ${(DIM.foliageTop - DIM.foliageBottom).toFixed(2)}, 0.0, 1.0);
        float rr = length(tp.xz) / (${DIM.radius.toFixed(2)} * pow(1.0 - hk, 0.92) + 0.22);
        float upN = normalize(mat3(instanceMatrix) * normal).y;
        float ao = smoothstep(0.18, 1.0, rr) * mix(0.5, 1.0, upN * 0.5 + 0.5);
        ao = mix(ao, 1.0, smoothstep(0.9, 1.0, hk) * 0.6);
        vec3 ld = tp - aLamp.xyz;
        float tw = 0.7 + 0.3 * sin(uTime * (0.8 + aLamp.w * 1.6) + aLamp.w * 40.0);
        vLamp = aLampC * uLights * tw / (1.0 + dot(ld, ld) * 34.0);
        float py = mix(0.0, 14.0, uPulse);
        float band = exp(-pow((tp.y - py) * 1.1, 2.0)) * step(0.001, uPulse) * step(uPulse, 0.999);
        vLamp += vec3(1.0, 0.72, 0.34) * band * 0.55 * aSprig.w;
        vF = vec4(uv.x, aSprig.w, uv.y, aSprig.z);
        vAux = vec3(ao, upN, fGrow * (1.0 - fGrow) * 4.0);
        mvPosition = modelViewMatrix * vec4(tp, 1.0);
        gl_Position = projectionMatrix * mvPosition;`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec4 vF; varying vec3 vLamp; varying vec3 vAux;
        uniform float uLights;`,
      )
      .replace(
        "#include <color_fragment>",
        /* glsl */ `
        float nT = max(vF.x, 0.0);
        vec3 deep = vec3(0.003, 0.028, 0.017);
        vec3 emerald = vec3(0.005, 0.078, 0.043);
        vec3 fresh = vec3(0.016, 0.15, 0.07);
        vec3 leaf = mix(deep, emerald, smoothstep(0.1, 1.0, nT * 0.45 + vF.y * 0.65));
        leaf = mix(leaf, fresh, nT * vF.y * (0.25 + vF.w * 0.55));
        leaf *= 0.82 + vF.z * 0.36;
        // Variation de teinte d'un rameau à l'autre
        leaf = mix(leaf, leaf * vec3(0.92, 1.05, 0.97), vF.w * 0.45);
        leaf = mix(leaf, vec3(0.03, 0.02, 0.012), step(vF.x, -0.01));
        float frost = smoothstep(0.7, 1.0, vAux.y * 0.6 + vF.w * 0.42) * smoothstep(0.45, 0.95, vF.y) * smoothstep(0.1, 0.7, nT);
        diffuseColor.rgb = mix(leaf, vec3(0.62, 0.66, 0.62), frost * 0.5);`,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
        // Rugosité variable : chaque aiguille accroche la lumière différemment
        roughnessFactor *= 0.72 + vF.z * 0.55;`,
      )
      .replace(
        "#include <normal_fragment_begin>",
        `#include <normal_fragment_begin>
        normal = normalize(vNormal + vec3(0.0, 1e-5, 0.0));`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        /* glsl */ `
        // Reflet émeraude sur les bords : le feuillage se détache du fond
        float fres = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 3.0);
        totalEmissiveRadiance += vec3(0.03, 0.1, 0.055) * fres * (0.5 + uLights * 0.8);
        // Lumière chaude des ampoules, diffusée aiguille par aiguille
        totalEmissiveRadiance += (diffuseColor.rgb * 2.4 + vec3(0.085, 0.07, 0.04)) * vLamp * 2.7;
        totalEmissiveRadiance += vec3(1.0, 0.56, 0.16) * vAux.z * 0.9;`,
      )
      .replace("#include <opaque_fragment>", `float occ = clamp(vAux.x, 0.0, 1.0); outgoingLight = clamp(outgoingLight * mix(0.035, 1.0, occ * occ * (1.4 - 0.4 * occ)), 0.0, 8.0);\n#include <opaque_fragment>`);
  };
  mesh.material = mat;
  mesh.frustumCulled = false;

  if (q.shadows) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    const depth = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
    depth.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", `#include <common>\n${GROW_PARS}`)
        .replace("#include <begin_vertex>", SCALE);
    };
    mesh.customDepthMaterial = depth;
  }

  /* ---- Bois : tronc + branches, une seule géométrie ---- */
  const tb = new TubeBuilder();
  const trunk: THREE.Vector3[] = [];
  for (let i = 0; i <= 26; i++) {
    const t = i / 26;
    trunk.push(new THREE.Vector3(Math.sin(t * 9) * 0.02, lerp(DIM.baseTop - 0.05, DIM.foliageTop + 0.35, t), Math.cos(t * 7) * 0.02));
  }
  tb.tube(trunk, (t) => lerp(0.3, 0.03, Math.pow(t, 0.8)) + (t < 0.05 ? (0.05 - t) * 2.4 : 0), 14, 0, 1);
  for (const b of tree.branches) {
    const order = b.k * 0.7;
    tb.tube(b.points, (t) => lerp(0.012 + b.length * 0.0135, 0.006, t), 5, order, 1);
  }
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x35241a, roughness: 0.92, metalness: 0, envMapIntensity: 0.4 });
  woodMat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        attribute float aSeed; varying vec3 vW; varying vec2 vWv;`,
      )
      .replace("#include <begin_vertex>", `#include <begin_vertex>\n vW = position; vWv = vec2(uv.y, aSeed);`);
    sh.fragmentShader = sh.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform float uForm, uLights; varying vec3 vW; varying vec2 vWv;
        ${CLEAR_GLSL}`,
      )
      .replace(
        "#include <color_fragment>",
        /* glsl */ `
        float ord = vWv.y > 0.0 ? vWv.y + vWv.x * 0.2 : vWv.x * 0.7;
        if (ord > uForm * 1.15 - 0.02 || inTheWay(vW)) discard;
        float bark = sin(atan(vW.z, vW.x) * 16.0 + sin(vW.y * 9.0) * 1.3) * 0.5 + 0.5;
        bark *= 0.6 + 0.4 * sin(vW.y * 31.0 + vW.x * 20.0);
        diffuseColor.rgb *= mix(0.35, 1.15, bark);
        // Le coeur de l'arbre reste dans l'ombre
        float wk = clamp((vW.y - ${DIM.foliageBottom.toFixed(2)}) / ${(DIM.foliageTop - DIM.foliageBottom).toFixed(2)}, 0.0, 1.0);
        float wr = length(vW.xz) / (${DIM.radius.toFixed(2)} * pow(1.0 - wk, 0.92) + 0.22);
        diffuseColor.rgb *= mix(0.16, 1.0, max(smoothstep(0.35, 1.0, wr), smoothstep(0.6, 0.0, vW.y - 1.2)));`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        /* glsl */ `
        float rim = smoothstep(0.05, 0.0, uForm * 1.15 - 0.02 - ord);
        totalEmissiveRadiance += vec3(1.0, 0.55, 0.16) * rim * 0.9 * step(uForm, 0.985);
        totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.65, 0.3) * uLights * 0.22;`,
      );
  };
  const wood = new THREE.Mesh(tb.build(), woodMat);
  wood.receiveShadow = q.shadows > 0;
  wood.castShadow = q.shadows > 0;
  wood.frustumCulled = false;

  return { mesh, wood };
}
