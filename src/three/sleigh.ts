import * as THREE from "three";
import gsap from "gsap";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { Quality } from "./quality";

/**
 * Le traîneau du Père Noël et le coffret du visiteur.
 *
 * Tout est procedural, dans le moteur existant : traîneau en bois noble et
 * or champagne, quatre rennes sculptés aux jambes animées (aucun modèle
 * externe, aucun cartoon), le Père Noël de l'histoire dans sa palette
 * habituelle, et le coffret émeraude à ruban doré qui attendra au pied du
 * sapin. La séquence de vol est une timeline GSAP rejouable, sans doublon.
 */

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
  grad.addColorStop(0.4, "rgba(255,255,255,0.55)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const GOLD = new THREE.MeshStandardMaterial({ color: 0xd9a94f, metalness: 1, roughness: 0.3, envMapIntensity: 1.2 });
const GOLD_BRIGHT = new THREE.MeshStandardMaterial({ color: 0xf0c46a, metalness: 1, roughness: 0.22, envMapIntensity: 1.4 });
const WOOD = new THREE.MeshStandardMaterial({ color: 0x5a3620, metalness: 0.05, roughness: 0.62, envMapIntensity: 0.5 });
const WOOD_DARK = new THREE.MeshStandardMaterial({ color: 0x3d2415, metalness: 0.05, roughness: 0.7, envMapIntensity: 0.4 });
const VELVET = new THREE.MeshStandardMaterial({ color: 0x8e1f22, metalness: 0, roughness: 0.92, envMapIntensity: 0.25 });
const EMERALD = new THREE.MeshPhysicalMaterial({
  color: 0x07503a, metalness: 0.25, roughness: 0.34, clearcoat: 0.7, clearcoatRoughness: 0.35, envMapIntensity: 0.9,
});

function strut(a: THREE.Vector3, b: THREE.Vector3, r: number, mat: THREE.Material) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 6), mat);
  m.position.copy(a).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return m;
}

/* ------------------------------------------------------------------ */
/* Coffret cadeau : émeraude, champagne, ruban doré, lumière intérieure */
/* ------------------------------------------------------------------ */
interface GiftBoxRig {
  group: THREE.Group;
  opened: boolean;
  open: () => void;
  burst: () => void;
  reset: () => void;
}

function createGiftBox(tex: THREE.Texture, reduced: boolean): GiftBoxRig {
  const group = new THREE.Group();
  const W = 0.78, H = 0.5, D = 0.62;

  const base = new THREE.Mesh(new RoundedBoxGeometry(W, H, D, 3, 0.035), EMERALD);
  base.position.y = H / 2;
  base.castShadow = true;
  group.add(base);

  // Liseré champagne en haut du coffre
  const rim = new THREE.Mesh(new THREE.BoxGeometry(W + 0.02, 0.045, D + 0.02), GOLD);
  rim.position.y = H - 0.02;
  group.add(rim);

  // Rubans verticaux dorés sur les quatre faces
  const ribbonV = new THREE.Mesh(new THREE.BoxGeometry(0.09, H + 0.02, 0.014), GOLD_BRIGHT);
  const ribbonV2 = ribbonV.clone();
  ribbonV.position.set(0, H / 2, D / 2 + 0.004);
  ribbonV2.position.set(0, H / 2, -D / 2 - 0.004);
  const ribbonH = new THREE.Mesh(new THREE.BoxGeometry(0.014, H + 0.02, 0.09), GOLD_BRIGHT);
  const ribbonH2 = ribbonH.clone();
  ribbonH.position.set(W / 2 + 0.004, H / 2, 0);
  ribbonH2.position.set(-W / 2 - 0.004, H / 2, 0);
  group.add(ribbonV, ribbonV2, ribbonH, ribbonH2);

  // Lumière intérieure encore éteinte
  const inner = new THREE.Mesh(
    new THREE.PlaneGeometry(W - 0.14, D - 0.14),
    new THREE.MeshBasicMaterial({ color: 0xffd98a, transparent: true, opacity: 0, depthWrite: false }),
  );
  inner.rotation.x = -Math.PI / 2;
  inner.position.y = H - 0.03;
  group.add(inner);

  const light = new THREE.PointLight(0xffd98a, 0, 5, 1.8);
  light.position.set(0, H + 0.18, 0);
  group.add(light);

  const glowMat = new THREE.SpriteMaterial({
    map: tex, color: 0xffd98a, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const glow = new THREE.Sprite(glowMat);
  glow.scale.setScalar(1.9);
  glow.position.y = H + 0.3;
  group.add(glow);

  // Particules de révélation
  const rand = mulberry32(4242);
  const COUNT = 90;
  const pos = new Float32Array(COUNT * 3);
  for (let i = 0; i < COUNT; i++) {
    pos[i * 3] = (rand() - 0.5) * 0.7;
    pos[i * 3 + 1] = rand() * 0.9;
    pos[i * 3 + 2] = (rand() - 0.5) * 0.55;
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const pMat = new THREE.PointsMaterial({
    map: tex, color: 0xffd98a, size: 0.075, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
  });
  const burstPts = new THREE.Points(pGeo, pMat);
  burstPts.position.y = H;
  burstPts.frustumCulled = false;
  group.add(burstPts);

  // Couvercle sur charnière arrière + ruban et nœud travaillés
  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, H, -D / 2);
  group.add(lidPivot);
  const lid = new THREE.Mesh(new RoundedBoxGeometry(W + 0.06, 0.13, D + 0.06, 3, 0.03), EMERALD);
  lid.position.set(0, 0.065, D / 2);
  lid.castShadow = true;
  lidPivot.add(lid);
  const lidTrim = new THREE.Mesh(new THREE.BoxGeometry(W + 0.075, 0.03, D + 0.075), GOLD);
  lidTrim.position.set(0, 0.015, D / 2);
  lidPivot.add(lidTrim);
  const lidRibbon1 = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.02, D + 0.07), GOLD_BRIGHT);
  lidRibbon1.position.set(0, 0.135, D / 2);
  const lidRibbon2 = new THREE.Mesh(new THREE.BoxGeometry(W + 0.07, 0.02, 0.09), GOLD_BRIGHT);
  lidRibbon2.position.set(0, 0.135, D / 2);
  lidPivot.add(lidRibbon1, lidRibbon2);

  const bow = new THREE.Group();
  bow.position.set(0, 0.19, D / 2);
  for (const s of [-1, 1]) {
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.032, 8, 20), GOLD_BRIGHT);
    loop.scale.set(1.25, 0.72, 0.6);
    loop.position.set(s * 0.13, 0.03, 0);
    loop.rotation.set(0.3, s * 0.5, s * 0.55);
    bow.add(loop);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.02, 0.2), GOLD_BRIGHT);
    tail.position.set(s * 0.1, -0.05, 0.1);
    tail.rotation.set(0.5, s * 0.4, s * 0.3);
    bow.add(tail);
  }
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 10), GOLD_BRIGHT);
  bow.add(knot);
  lidPivot.add(bow);
  const bowBase = bow.position.clone();

  const rig: GiftBoxRig = {
    group,
    opened: false,
    burst: () => {
      gsap.killTweensOf(pMat);
      gsap.killTweensOf(burstPts.position);
      burstPts.position.y = H;
      gsap.fromTo(pMat, { opacity: 0.95 }, { opacity: 0, duration: 1.7, ease: "sine.out" });
      gsap.to(burstPts.position, { y: H + 0.55, duration: 1.7, ease: "sine.out" });
    },
    open: () => {
      if (rig.opened) return;
      rig.opened = true;
      const d = reduced ? 0.05 : 1;
      const tl = gsap.timeline();
      // 1-2. Scintillement et halo doré
      tl.to(glowMat, { opacity: 0.55, duration: 0.5 * d, ease: "sine.out" }, 0);
      tl.to(light, { intensity: 9, duration: 0.8 * d, ease: "sine.out" }, 0);
      // 3-4. Le ruban se détend, le nœud se détache délicatement
      tl.to(bow.position, { y: bowBase.y + 0.13, duration: 0.7 * d, ease: "sine.out" }, 0.25 * d);
      tl.to(bow.rotation, { z: 0.45, x: -0.3, duration: 0.7 * d, ease: "sine.out" }, 0.25 * d);
      // 5. Le couvercle se soulève sur sa charnière
      tl.to(lidPivot.rotation, { x: -1.85, duration: 1.5 * d, ease: "power2.inOut" }, 0.55 * d);
      // 6-7. Lumière intérieure et envol d'étoiles
      tl.to(light, { intensity: 15, duration: 0.5 * d, ease: "sine.out" }, 1.0 * d);
      tl.call(() => rig.burst(), undefined, 1.05 * d);
      tl.to(inner.material as THREE.MeshBasicMaterial, { opacity: 0.92, duration: 0.6 * d }, 0.9 * d);
      tl.to(light, { intensity: 5.5, duration: 1.4 * d, ease: "sine.out" }, 1.8 * d);
      tl.to(glowMat, { opacity: 0.28, duration: 1.6 * d, ease: "sine.out" }, 1.8 * d);
    },
    reset: () => {
      rig.opened = false;
      gsap.killTweensOf([lidPivot.rotation, bow.position, bow.rotation, light, glowMat, pMat, burstPts.position]);
      lidPivot.rotation.set(0, 0, 0);
      bow.position.copy(bowBase);
      bow.rotation.set(0, 0, 0);
      light.intensity = 0;
      glowMat.opacity = 0;
      pMat.opacity = 0;
      burstPts.position.y = H;
      (inner.material as THREE.MeshBasicMaterial).opacity = 0;
    },
  };
  return rig;
}

/* ------------------------------------------------------------------ */
/* Rennes sculptés : corps, encolure, tête, bois, jambes animées        */
/* ------------------------------------------------------------------ */
interface ReindeerRig {
  group: THREE.Group;
  legs: { hip: THREE.Group; knee: THREE.Group; phase: number }[];
  baseY: number;
  phase: number;
}

function createReindeer(coat: number, lead: boolean): ReindeerRig {
  const g = new THREE.Group();
  const coatMat = new THREE.MeshStandardMaterial({ color: coat, roughness: 0.85, metalness: 0, envMapIntensity: 0.35 });
  const bellyMat = new THREE.MeshStandardMaterial({ color: 0xb99a72, roughness: 0.9, envMapIntensity: 0.3 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x2a1a0e, roughness: 0.8, envMapIntensity: 0.3 });
  const antlerMat = new THREE.MeshStandardMaterial({ color: 0xcbb59a, roughness: 0.7, envMapIntensity: 0.4 });

  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 0.85, 6, 14), coatMat);
  body.geometry.rotateX(Math.PI / 2);
  body.position.y = 1.05;
  body.castShadow = true;
  g.add(body);
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.27, 14, 10), bellyMat);
  belly.scale.set(0.85, 0.75, 1.6);
  belly.position.set(0, 0.92, 0.05);
  g.add(belly);

  const neck = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.34, 6, 12), coatMat);
  neck.position.set(0, 1.4, 0.6);
  neck.rotation.x = -0.62;
  g.add(neck);

  const head = new THREE.Group();
  head.position.set(0, 1.72, 0.86);
  g.add(head);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.24, 18, 14), coatMat);
  skull.scale.set(0.85, 0.92, 1.3);
  skull.castShadow = true;
  head.add(skull);
  const muzzle = new THREE.Mesh(new RoundedBoxGeometry(0.2, 0.18, 0.36, 2, 0.06), bellyMat);
  muzzle.position.set(0, -0.07, 0.3);
  head.add(muzzle);
  const nose = new THREE.Mesh(
    new THREE.SphereGeometry(0.055, 10, 8),
    lead
      ? new THREE.MeshStandardMaterial({ color: 0xff5a3c, emissive: 0xd63a1e, emissiveIntensity: 1.6, roughness: 0.4 })
      : darkMat,
  );
  nose.position.set(0, -0.04, 0.49);
  head.add(nose);
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), darkMat);
    eye.position.set(s * 0.16, 0.05, 0.18);
    head.add(eye);
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.22, 8), coatMat);
    ear.scale.z = 0.5;
    ear.position.set(s * 0.22, 0.1, -0.05);
    ear.rotation.z = -s * 0.9;
    head.add(ear);
    // Bois ramifiés, sculptés
    head.add(strut(new THREE.Vector3(s * 0.09, 0.16, -0.04), new THREE.Vector3(s * 0.3, 0.52, -0.3), 0.028, antlerMat));
    head.add(strut(new THREE.Vector3(s * 0.19, 0.33, -0.16), new THREE.Vector3(s * 0.4, 0.42, -0.1), 0.02, antlerMat));
    head.add(strut(new THREE.Vector3(s * 0.24, 0.42, -0.22), new THREE.Vector3(s * 0.32, 0.64, -0.34), 0.018, antlerMat));
    head.add(strut(new THREE.Vector3(s * 0.14, 0.26, -0.1), new THREE.Vector3(s * 0.12, 0.44, -0.04), 0.016, antlerMat));
  }
  // Collier de velours et clochette dorée
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.04, 8, 20), VELVET);
  collar.position.set(0, 0, 0);
  collar.rotation.x = 1.15;
  const neckRing = new THREE.Group();
  neckRing.position.set(0, 1.52, 0.68);
  neckRing.add(collar);
  const bell = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), GOLD_BRIGHT);
  bell.position.set(0, -0.22, 0.12);
  neckRing.add(bell);
  g.add(neckRing);

  // Queue
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.3, 8), bellyMat);
  tail.position.set(0, 1.18, -0.62);
  tail.rotation.x = 2.4;
  g.add(tail);

  // Jambes en deux segments, pivots pour le galop
  const legs: ReindeerRig["legs"] = [];
  const legPos: [number, number, number][] = [
    [-0.2, 0.92, 0.42], [0.2, 0.92, 0.42],
    [-0.2, 0.92, -0.42], [0.2, 0.92, -0.42],
  ];
  legPos.forEach(([x, y, z], i) => {
    const hip = new THREE.Group();
    hip.position.set(x, y, z);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.055, 0.5, 8), coatMat);
    upper.position.y = -0.25;
    hip.add(upper);
    const knee = new THREE.Group();
    knee.position.y = -0.5;
    const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.035, 0.44, 8), bellyMat);
    lower.position.y = -0.22;
    knee.add(lower);
    const hoof = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.07, 0.16), darkMat);
    hoof.position.set(0, -0.46, 0.03);
    knee.add(hoof);
    hip.add(knee);
    g.add(hip);
    legs.push({ hip, knee, phase: (z > 0 ? 0 : 0.55) + (x > 0 ? 0.12 : 0) + i * 0.03 });
  });

  g.scale.setScalar(1.18);
  return { group: g, legs, baseY: 0, phase: Math.random() * 0 };
}

/* ------------------------------------------------------------------ */
/* Assemblage traîneau + rennes + coffret du visiteur                   */
/* ------------------------------------------------------------------ */
export interface SleighHandle {
  group: THREE.Group;
  play: (azimuth: number, onDone?: () => void) => boolean;
  ensureGiftPlaced: () => void;
  openGift: () => void;
  releaseGift: () => void;
  /** Progression du vol courant (0 au repos), pour le suivi léger de la caméra. */
  update: (dt: number, time: number) => number;
  dispose: () => void;
}

const GIFT_POS = new THREE.Vector3(1.7, 0.34, 3.55);

export function createSleigh(q: Quality, reduced: boolean): SleighHandle {
  const group = new THREE.Group();
  const tex = softDisc();
  const tier = q.tier;

  /* ---- Le coffret du visiteur, sur son socle devant le sapin ---- */
  const socle = new THREE.Group();
  const socleBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.58, 0.68, 0.34, 28),
    new THREE.MeshStandardMaterial({ color: 0x141c1e, metalness: 0.8, roughness: 0.35, envMapIntensity: 0.8 }),
  );
  socleBody.position.y = 0.17;
  socleBody.castShadow = true;
  const socleTrim = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.028, 8, 36), GOLD);
  socleTrim.geometry.rotateX(Math.PI / 2);
  socleTrim.position.y = 0.34;
  socle.add(socleBody, socleTrim);
  socle.position.set(GIFT_POS.x, 0, GIFT_POS.z);
  group.add(socle);

  const visitorBox = createGiftBox(tex, reduced);
  visitorBox.group.visible = false;
  group.add(visitorBox.group);
  let giftPlaced = false;
  let giftFalling = false;

  function ensureGiftPlaced() {
    if (giftPlaced) return;
    giftPlaced = true;
    visitorBox.group.position.copy(GIFT_POS);
    visitorBox.group.rotation.set(0, 0.45, 0);
    visitorBox.group.visible = true;
    visitorBox.burst();
  }

  /* ---- Le traîneau lui-même ---- */
  const rig = new THREE.Group();
  rig.visible = false;
  group.add(rig);

  // Patins dorés recourbés à l'avant
  for (const sx of [-0.58, 0.58]) {
    const pts = [
      new THREE.Vector3(sx, 0.14, -1.8),
      new THREE.Vector3(sx, 0.12, 0.6),
      new THREE.Vector3(sx, 0.2, 1.55),
      new THREE.Vector3(sx, 0.55, 2.05),
      new THREE.Vector3(sx, 1.0, 2.12),
    ];
    const runner = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.05, 8), GOLD);
    runner.castShadow = true;
    rig.add(runner);
    for (const z of [-1.2, 0, 1.2]) {
      rig.add(strut(new THREE.Vector3(sx, 0.14, z), new THREE.Vector3(sx * 0.92, 0.62, z * 0.94), 0.035, WOOD_DARK));
    }
  }

  // Coque en bois noble et ceinture champagne
  const hull = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 18), WOOD);
  hull.scale.set(0.8, 0.44, 1.6);
  hull.position.y = 0.66;
  hull.castShadow = true;
  rig.add(hull);
  const belt = new THREE.Mesh(new THREE.TorusGeometry(1, 0.035, 8, 48), GOLD);
  belt.geometry.rotateX(Math.PI / 2);
  belt.scale.set(0.8, 1, 1.6);
  belt.position.y = 0.94;
  rig.add(belt);
  const footwell = new THREE.Mesh(new RoundedBoxGeometry(1.05, 0.16, 1.1, 2, 0.05), VELVET);
  footwell.position.set(0, 0.98, 0.55);
  rig.add(footwell);

  // Assise en velours rouge profond
  const seat = new THREE.Mesh(new RoundedBoxGeometry(1.15, 0.24, 0.7, 3, 0.09), VELVET);
  seat.position.set(0, 1.02, -0.62);
  seat.castShadow = true;
  const backrest = new THREE.Mesh(new RoundedBoxGeometry(1.2, 0.85, 0.22, 3, 0.09), VELVET);
  backrest.position.set(0, 1.38, -1.02);
  backrest.rotation.x = 0.18;
  backrest.castShadow = true;
  rig.add(seat, backrest);
  const dashTrim = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.05, 0.08), GOLD);
  dashTrim.position.set(0, 1.32, 1.08);
  dashTrim.rotation.x = -0.35;
  rig.add(dashTrim);

  // Lanternes avant
  const lanternMat = new THREE.MeshStandardMaterial({
    color: 0xffc06a, emissive: 0xffa63e, emissiveIntensity: 2.2, roughness: 0.4,
  });
  const lanternLight = new THREE.PointLight(0xffc06a, tier === "legere" ? 2 : 5, 10, 1.8);
  lanternLight.position.set(0, 1.5, 1.5);
  rig.add(lanternLight);
  for (const sx of [-0.68, 0.68]) {
    rig.add(strut(new THREE.Vector3(sx, 0.95, 1.05), new THREE.Vector3(sx, 1.42, 1.2), 0.03, GOLD));
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10), lanternMat);
    lamp.position.set(sx, 1.48, 1.22);
    rig.add(lamp);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.1, 12), GOLD);
    cap.position.set(sx, 1.6, 1.22);
    rig.add(cap);
  }

  // Le Père Noël dans le traîneau : mêmes couleurs que le Père Noël permanent
  const santa = new THREE.Group();
  santa.position.set(0, 1.12, -0.55);
  rig.add(santa);
  const coatMat = new THREE.MeshStandardMaterial({ color: 0xb03327, roughness: 0.85, envMapIntensity: 0.35 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf2c9a4, roughness: 0.7 });
  const furMat = new THREE.MeshStandardMaterial({ color: 0xf5efe3, roughness: 0.95 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 0.42, 6, 14), coatMat);
  body.position.y = 0.38;
  body.castShadow = true;
  santa.add(body);
  const bellyStripe = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.62, 0.03), furMat);
  bellyStripe.position.set(0, 0.36, 0.3);
  santa.add(bellyStripe);
  const santaHead = new THREE.Group();
  santaHead.position.set(0, 0.88, 0.02);
  santa.add(santaHead);
  const face = new THREE.Mesh(new THREE.SphereGeometry(0.21, 18, 14), skinMat);
  santaHead.add(face);
  const beard = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.42, 16), furMat);
  beard.scale.set(1, 1, 0.72);
  beard.position.set(0, -0.2, 0.1);
  beard.rotation.x = Math.PI + 0.25;
  santaHead.add(beard);
  const brim = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.055, 8, 22), furMat);
  brim.geometry.rotateX(Math.PI / 2);
  brim.position.y = 0.13;
  santaHead.add(brim);
  const hat = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.42, 16), coatMat);
  hat.position.set(0, 0.32, -0.02);
  hat.rotation.x = -0.35;
  santaHead.add(hat);
  const pom = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), furMat);
  pom.position.set(0, 0.47, -0.1);
  santaHead.add(pom);
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.055, 8, 20), GOLD_BRIGHT);
  scarf.geometry.rotateX(Math.PI / 2);
  scarf.position.y = -0.16;
  santaHead.add(scarf);
  const scarfTail = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.34, 0.03), GOLD_BRIGHT);
  scarfTail.position.set(-0.2, -0.3, -0.08);
  santaHead.add(scarfTail);
  // Bras gauche : tient les rênes. Bras droit : le salut de la livraison.
  const armL = new THREE.Group();
  armL.position.set(-0.3, 0.58, 0.05);
  const armLMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.34, 6, 10), coatMat);
  armLMesh.position.set(-0.05, -0.1, 0.22);
  armLMesh.rotation.x = 1.15;
  armL.add(armLMesh);
  santa.add(armL);
  const armR = new THREE.Group();
  armR.position.set(0.3, 0.58, 0.05);
  const armRMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.34, 6, 10), coatMat);
  armRMesh.position.y = -0.22;
  armR.add(armRMesh);
  const mitten = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), furMat);
  mitten.position.y = -0.48;
  armR.add(mitten);
  armR.rotation.x = -0.5;
  santa.add(armR);

  // Pile de cadeaux à l'arrière + le coffret du visiteur encore à bord
  const pileCols = [0x0b5b3e, 0x7a1f2b, 0x12214a, 0xefe2c6];
  pileCols.forEach((col, i) => {
    const s = 0.34 - i * 0.03;
    const bx = new THREE.Mesh(
      new RoundedBoxGeometry(s * 1.4, s, s * 1.4, 2, 0.02),
      new THREE.MeshStandardMaterial({ color: col, roughness: 0.45, metalness: 0.1, envMapIntensity: 0.6 }),
    );
    bx.position.set((i % 2 ? 0.3 : -0.28), 1.18 + Math.floor(i / 2) * 0.3, -1.32 + (i % 3) * 0.14);
    bx.rotation.y = i * 0.5;
    bx.castShadow = true;
    rig.add(bx);
    const rb = new THREE.Mesh(new THREE.BoxGeometry(s * 1.44, s + 0.02, 0.07), GOLD);
    rb.position.copy(bx.position);
    rb.rotation.y = bx.rotation.y;
    rig.add(rb);
  });
  const carried = createGiftBox(tex, reduced);
  carried.group.scale.setScalar(0.52);
  carried.group.position.set(0, 1.22, -1.18);
  carried.group.rotation.y = 0.4;
  rig.add(carried.group);

  /* ---- Les rennes et leurs traits ---- */
  const reindeers: ReindeerRig[] = [];
  const deerDefs: [number, number, number, boolean][] = tier === "legere"
    ? [[2.6, 3.6, 0, true], [-2.6, 3.6, 0, false]]
    : [[-1.05, 3.4, 0, false], [1.05, 3.4, 0, false], [-0.95, 6.1, 0.18, true], [0.95, 6.1, -0.12, false]];
  const coats = [0x6b4a2f, 0x7d5a38, 0x5f4028, 0x745232];
  deerDefs.forEach(([x, z, y, lead], i) => {
    const d = createReindeer(coats[i % coats.length], lead);
    d.group.position.set(x, y, z);
    d.baseY = y;
    d.phase = i * 1.7;
    rig.add(d.group);
    reindeers.push(d);
    // Trait du traîneau au collier
    rig.add(strut(new THREE.Vector3(x * 0.35, 1.15, 1.45), new THREE.Vector3(x, 1.55, z - 0.5), 0.022, WOOD_DARK));
  });

  /* ---- Traînée dorée ---- */
  const TRAIL_N = tier === "legere" ? 70 : 130;
  const trailPos = new Float32Array(TRAIL_N * 3);
  for (let i = 0; i < TRAIL_N; i++) trailPos[i * 3 + 1] = -999;
  const trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute("position", new THREE.BufferAttribute(trailPos, 3));
  const trailMat = new THREE.PointsMaterial({
    map: tex, color: 0xffc96a, size: 0.22, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
  });
  const trail = new THREE.Points(trailGeo, trailMat);
  trail.frustumCulled = false;
  group.add(trail);
  const history: THREE.Vector3[] = [];
  for (let i = 0; i < TRAIL_N; i++) history.push(new THREE.Vector3(0, -999, 0));

  // Étoile filante du signal (phase 1)
  const streak = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.035, 2.4, 4, 8),
    new THREE.MeshBasicMaterial({
      color: 0xffe6b0, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }),
  );
  streak.visible = false;
  group.add(streak);

  /* ---- Chorégraphie du vol ---- */
  let playing = false;
  let progress = 0;
  let flightTl: gsap.core.Timeline | null = null;
  let onDoneCb: (() => void) | null = null;
  const tmp = new THREE.Vector3();
  const tmp2 = new THREE.Vector3();

  function dropGift() {
    carried.group.visible = false;
    carried.group.getWorldPosition(tmp);
    giftFalling = true;
    giftPlaced = true;
    visitorBox.group.visible = true;
    visitorBox.group.position.copy(tmp);
    visitorBox.group.rotation.set(0, rig.rotation.y, 0);
    visitorBox.group.scale.setScalar(0.52);
    const from = visitorBox.group.position.clone();
    const tl = gsap.timeline();
    tl.to(visitorBox.group.position, { x: GIFT_POS.x, z: GIFT_POS.z, duration: 2.8, ease: "sine.inOut" }, 0);
    tl.to(visitorBox.group.position, { y: GIFT_POS.y, duration: 2.4, ease: "power2.in" }, 0);
    tl.to(visitorBox.group.rotation, { y: "+=" + Math.PI * 4, duration: 2.8, ease: "sine.inOut" }, 0);
    tl.to(visitorBox.group.position, { y: GIFT_POS.y + 0.13, duration: 0.32, ease: "sine.out" }, 2.4);
    tl.call(() => visitorBox.burst(), undefined, 2.42);
    tl.to(visitorBox.group.position, { y: GIFT_POS.y, duration: 0.42, ease: "sine.in" }, 2.72);
    tl.to(visitorBox.group.scale, { x: 1, y: 1, z: 1, duration: 1.6, ease: "sine.out" }, 1.2);
    tl.call(() => { giftFalling = false; }, undefined, 3.2);
    void from;
  }

  function play(azimuth: number, onDone?: () => void): boolean {
    if (playing) return false;
    if (reduced) {
      ensureGiftPlaced();
      onDone?.();
      return true;
    }
    playing = true;
    progress = 0;
    onDoneCb = onDone ?? null;
    // Un nouveau passage repart avec un coffret fermé à bord
    visitorBox.reset();
    giftPlaced = false;
    visitorBox.group.visible = false;

    // Trajectoire calculée depuis la caméra du moment : le traîneau passe
    // toujours derrière le grand sapin, quelle que soit la vue du récit.
    const camDir = new THREE.Vector3(Math.cos(azimuth), 0, Math.sin(azimuth));
    const back = camDir.clone().negate();
    const lat = new THREE.Vector3(-back.z, 0, back.x).normalize();
    const at = (b: number, l: number, y: number) =>
      back.clone().multiplyScalar(b).addScaledVector(lat, l).setY(y);
    const curve = new THREE.CatmullRomCurve3([
      at(30, -29, 16.5),
      at(21, -14, 14.4),
      at(17, 0, 13.5),
      at(21, 14, 15),
      at(30, 29, 17.5),
    ]);

    rig.position.copy(curve.getPointAt(0));
    rig.visible = true;
    carried.group.visible = true;
    trailMat.opacity = 0.85;
    for (const h of history) h.copy(rig.position);
    armR.rotation.set(-0.5, 0, 0);

    // Phase 1 : le signal — une étoile filante dans le lointain
    streak.visible = true;
    streak.position.copy(at(34, -16, 19));
    streak.lookAt(at(34, -8, 15));
    streak.rotateY(Math.PI / 2);

    const proxy = { t: 0 };
    let dropped = false;
    flightTl = gsap.timeline({
      onComplete: () => {
        flightTl = null;
        playing = false;
        progress = 0;
        rig.visible = false;
        streak.visible = false;
        const cb = onDoneCb;
        onDoneCb = null;
        cb?.();
      },
    });
    flightTl.fromTo(streak.material as THREE.MeshBasicMaterial, { opacity: 0 }, { opacity: 0.9, duration: 0.25 }, 0);
    flightTl.to(streak.position, { x: "+=6", y: "-=3.2", duration: 1.1, ease: "sine.out" }, 0.1);
    flightTl.to(streak.material as THREE.MeshBasicMaterial, { opacity: 0, duration: 0.5 }, 0.8);
    flightTl.to(proxy, {
      t: 1,
      duration: 13,
      ease: "sine.inOut",
      onUpdate: () => {
        progress = proxy.t;
        const p = curve.getPointAt(proxy.t);
        const ahead = curve.getPointAt(Math.min(1, proxy.t + 0.02));
        rig.position.copy(p);
        rig.lookAt(ahead);
        rig.rotateZ(Math.sin(proxy.t * Math.PI * 3) * 0.05);
        // Phase 4 : la livraison, au cœur de la traversée
        if (proxy.t > 0.5 && !dropped) {
          dropped = true;
          dropGift();
        }
        if (proxy.t > 0.44 && proxy.t < 0.62) {
          armR.rotation.x = -2.4 + Math.sin(progress * 40) * 0.35;
          armR.rotation.z = Math.sin(progress * 28) * 0.3;
        } else if (proxy.t >= 0.62) {
          armR.rotation.x += (-0.5 - armR.rotation.x) * 0.08;
          armR.rotation.z += (0 - armR.rotation.z) * 0.08;
        }
      },
    }, 1.3);
    return true;
  }

  return {
    group,
    play,
    ensureGiftPlaced,
    openGift: () => {
      ensureGiftPlaced();
      visitorBox.open();
    },
    releaseGift: () => {
      visitorBox.reset();
    },
    update: (dt, time) => {
      if (rig.visible) {
        // Galop des rennes et vie de l'attelage
        for (const d of reindeers) {
          d.group.position.y = d.baseY + Math.sin(time * 3.1 + d.phase) * 0.055;
          for (const leg of d.legs) {
            const s = Math.sin(time * 3.6 + d.phase + leg.phase * 6.28);
            leg.hip.rotation.x = s * 0.55;
            leg.knee.rotation.x = Math.max(0, Math.sin(time * 3.6 + d.phase + leg.phase * 6.28 + 0.9)) * 0.55;
          }
        }
        santa.position.y = 1.12 + Math.sin(time * 3.1) * 0.02;
        scarfTail.rotation.x = -0.5 + Math.sin(time * 5.2) * 0.18;
        lanternLight.intensity = (tier === "legere" ? 2 : 5) + Math.sin(time * 11) * 0.8;
        // Traînée dorée : l'historique des positions du traîneau
        if (playing) {
          rig.updateMatrixWorld();
          tmp2.set(0, 0.85, -2.0);
          rig.localToWorld(tmp2);
          for (let i = TRAIL_N - 1; i > 0; i--) history[i].copy(history[i - 1]);
          history[0].copy(tmp2);
          for (let i = 0; i < TRAIL_N; i++) {
            const h = history[i];
            const sag = i * 0.004;
            trailPos[i * 3] = h.x + Math.sin(time * 2 + i * 0.7) * 0.05 * (i / TRAIL_N);
            trailPos[i * 3 + 1] = h.y - sag + Math.cos(time * 1.7 + i) * 0.04;
            trailPos[i * 3 + 2] = h.z;
          }
          (trailGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
          trailMat.opacity = Math.min(0.85, trailMat.opacity + dt * 2);
        }
      }
      if (!playing && trailMat.opacity > 0) {
        trailMat.opacity = Math.max(0, trailMat.opacity - dt * 0.5);
      }
      // Scintillement discret du coffret en place, avant son ouverture
      if (visitorBox.group.visible && !visitorBox.opened && !giftFalling) {
        const m = (visitorBox.group.children.find((c) => c instanceof THREE.Sprite) as THREE.Sprite | undefined)
          ?.material as THREE.SpriteMaterial | undefined;
        if (m) m.opacity = 0.1 + 0.07 * Math.sin(time * 2.1);
      }
      void tmp;
      return playing ? progress : 0;
    },
    dispose: () => {
      flightTl?.kill();
      flightTl = null;
      playing = false;
    },
  };
}
