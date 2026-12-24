import * as THREE from "three";

/**
 * Le Père Noël d'AETHER, en version sculptée 3D pour la scène permanente.
 * Il se tient au premier plan, à gauche du grand sapin, garde un léger
 * souffle de vie (tête, respiration) et peut saluer le visiteur d'un signe
 * de la main. Construit en géométries procédurales, sans modèle externe.
 */

export interface SantaHandle {
  group: THREE.Group;
  setVisible: (v: boolean) => void;
  wave: () => void;
  update: (
    dt: number,
    time: number,
    camera: THREE.Camera,
    look: THREE.Vector3,
    aspect: number,
  ) => void;
}

function limb(a: THREE.Vector3, b: THREE.Vector3, r1: number, r2: number, mat: THREE.Material) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r2, r1, len, 12), mat);
  mesh.position.copy(a).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return mesh;
}

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

export function createSanta3D(): SantaHandle {
  const outer = new THREE.Group();
  const root = new THREE.Group();
  outer.add(root);
  outer.visible = false;

  const coatMat = new THREE.MeshStandardMaterial({ color: 0xa52a21, roughness: 0.66, metalness: 0.04, envMapIntensity: 0.7 });
  const coatDarkMat = new THREE.MeshStandardMaterial({ color: 0x7e1f18, roughness: 0.72, metalness: 0.02, envMapIntensity: 0.6 });
  const furMat = new THREE.MeshStandardMaterial({ color: 0xf3ead8, roughness: 0.82, metalness: 0, envMapIntensity: 0.55 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xeec39a, roughness: 0.58, metalness: 0, envMapIntensity: 0.5 });
  const noseMat = new THREE.MeshStandardMaterial({ color: 0xe0a173, roughness: 0.55, metalness: 0 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x2b211c, roughness: 0.42, metalness: 0.15, envMapIntensity: 0.8 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xe8b45a, roughness: 0.22, metalness: 1, envMapIntensity: 1.4 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x263238, roughness: 0.35, metalness: 0 });
  const cheekMat = new THREE.MeshStandardMaterial({ color: 0xe58a7a, roughness: 0.8, transparent: true, opacity: 0.5 });

  // Manteau rouge à la coupe ample, du col à l'ourlet fourré
  const coatPts = [
    [0.03, -0.72], [0.62, -0.68], [0.7, -0.35], [0.58, 0.35],
    [0.5, 0.85], [0.56, 1.25], [0.4, 1.52], [0.18, 1.62],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  root.add(new THREE.Mesh(new THREE.LatheGeometry(coatPts, 24), coatMat));
  const hem = new THREE.Mesh(new THREE.TorusGeometry(0.66, 0.09, 10, 28).rotateX(Math.PI / 2), furMat);
  hem.position.y = -0.66;
  hem.scale.set(1, 1, 0.92);
  root.add(hem);
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.09, 10, 24).rotateX(Math.PI / 2), furMat);
  collar.position.y = 1.52;
  root.add(collar);
  // Devanture fourrée et boutons dorés
  const placket = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 14), furMat);
  placket.position.set(0, 0.42, 0.5);
  placket.scale.set(0.17, 0.82, 0.11);
  root.add(placket);
  for (const y of [1.05, 0.62, 0.18]) {
    for (const sx of [-1, 1]) {
      const btn = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), goldMat);
      btn.position.set(sx * 0.16, y, 0.56);
      root.add(btn);
    }
  }
  // Ceinture noire et boucle d'or
  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.57, 0.07, 10, 28).rotateX(Math.PI / 2), darkMat);
  belt.position.y = 0.16;
  belt.scale.set(1, 1, 0.9);
  root.add(belt);
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.19, 0.05), goldMat);
  buckle.position.set(0, 0.16, 0.58);
  root.add(buckle);

  // Jambes et bottes
  for (const sx of [-1, 1]) {
    root.add(limb(V(sx * 0.24, -0.5, 0.02), V(sx * 0.27, -1.02, 0.04), 0.135, 0.12, coatDarkMat));
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.44), darkMat);
    boot.position.set(sx * 0.27, -1.12, 0.1);
    root.add(boot);
    const toe = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), darkMat);
    toe.position.set(sx * 0.27, -1.13, 0.3);
    toe.scale.set(1, 0.7, 1);
    root.add(toe);
  }

  // Bras statique, le long du corps
  {
    const shoulder = V(-0.5, 1.28, 0.08);
    const elbow = V(-0.7, 0.82, 0.24);
    const hand = V(-0.56, 0.42, 0.4);
    root.add(limb(shoulder, elbow, 0.135, 0.105, coatMat));
    root.add(limb(elbow, hand, 0.105, 0.08, coatMat));
    const cuff = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), furMat);
    cuff.position.copy(hand).add(V(-0.02, 0.06, -0.02));
    root.add(cuff);
    const h = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10), skinMat);
    h.position.copy(hand);
    root.add(h);
  }

  // Bras du salut, pivot à l'épaule
  const waveArm = new THREE.Group();
  waveArm.position.set(0.5, 1.3, 0.08);
  const waveBase = -0.12;
  waveArm.rotation.z = waveBase;
  {
    const elbow = V(0.34, 0.3, 0.06);
    const hand = V(0.53, 0.64, 0.1);
    waveArm.add(limb(V(0, 0, 0), elbow, 0.135, 0.105, coatMat));
    waveArm.add(limb(elbow, hand, 0.105, 0.08, coatMat));
    const cuff = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), furMat);
    cuff.position.copy(elbow).lerp(hand, 0.82);
    waveArm.add(cuff);
    const h = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 10), skinMat);
    h.position.copy(hand);
    h.scale.set(1, 1.12, 1);
    waveArm.add(h);
    const thumb = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), skinMat);
    thumb.position.set(hand.x - 0.08, hand.y - 0.02, hand.z + 0.04);
    waveArm.add(thumb);
  }
  root.add(waveArm);

  // Tête : visage doux, grande barbe fournie, bonnet tombant
  const head = new THREE.Group();
  head.position.y = 1.92;
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.3, 24, 18), skinMat);
  skull.scale.set(0.92, 1.05, 0.96);
  head.add(skull);
  for (const sx of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), skinMat);
    ear.position.set(sx * 0.28, 0, 0);
    head.add(ear);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), eyeMat);
    eye.position.set(sx * 0.105, 0.06, 0.265);
    head.add(eye);
    const brow = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), furMat);
    brow.position.set(sx * 0.11, 0.145, 0.255);
    brow.scale.set(0.095, 0.032, 0.035);
    brow.rotation.z = sx * -0.18;
    head.add(brow);
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), cheekMat);
    cheek.position.set(sx * 0.175, -0.07, 0.22);
    cheek.scale.set(1, 0.7, 0.45);
    head.add(cheek);
    const lock = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), furMat);
    lock.position.set(sx * 0.27, -0.04, -0.02);
    lock.scale.set(0.085, 0.2, 0.085);
    head.add(lock);
    const mous = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), furMat);
    mous.position.set(sx * 0.095, -0.135, 0.26);
    mous.scale.set(0.135, 0.052, 0.05);
    mous.rotation.z = sx * 0.35;
    head.add(mous);
    const beardLobe = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), furMat);
    beardLobe.position.set(sx * 0.15, -0.34, 0.1);
    beardLobe.scale.set(0.17, 0.3, 0.14);
    head.add(beardLobe);
  }
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), noseMat);
  nose.position.set(0, -0.02, 0.29);
  nose.scale.set(0.9, 1.05, 0.9);
  head.add(nose);
  const beard = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.98, 20).rotateX(Math.PI), furMat);
  beard.position.set(0, -0.4, 0.1);
  beard.scale.set(1, 1, 0.72);
  head.add(beard);
  const beardTip = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), furMat);
  beardTip.position.set(0, -0.52, 0.16);
  beardTip.scale.set(0.17, 0.26, 0.13);
  head.add(beardTip);
  const hatCone = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.64, 20), coatMat);
  hatCone.position.set(0.02, 0.47, -0.03);
  hatCone.rotation.z = -0.3;
  head.add(hatCone);
  const hatBrim = new THREE.Mesh(new THREE.TorusGeometry(0.315, 0.078, 10, 24).rotateX(Math.PI / 2), furMat);
  hatBrim.position.y = 0.19;
  hatBrim.rotation.x = 0.1;
  head.add(hatBrim);
  const pompom = new THREE.Mesh(new THREE.SphereGeometry(0.115, 14, 10), furMat);
  pompom.position.set(0.21, 0.8, -0.03);
  head.add(pompom);
  root.add(head);

  // Ombre de contact au sol
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.85, 24).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.34, depthWrite: false }),
  );
  shadow.renderOrder = 2;
  outer.add(shadow);

  const tmp = new THREE.Vector3();
  let waveT = 0;

  return {
    group: outer,
    setVisible: (v: boolean) => {
      outer.visible = v;
    },
    wave: () => {
      waveT = 1.6; // une salutation dure environ une seconde et demie
    },
    update: (dt, time, camera, look, aspect) => {
      if (!outer.visible) return;
      const cam = camera as THREE.PerspectiveCamera;
      cam.updateMatrixWorld();
      const e = cam.matrixWorld.elements;
      const dist = Math.max(4, cam.position.distanceTo(look));
      const depth = dist * 0.78; // premier plan, entre la caméra et le sapin
      const halfH = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2) * depth;
      const halfW = Math.max(1, halfH * aspect);
      const portrait = aspect < 0.9;
      // Plus vers le sapin que l'ange inférieur gauche, pour que les deux
      // silhouettes se lisent sans se chevaucher, sur tous les écrans.
      const targetH = portrait ? 0.22 : 0.26;
      const scale = (targetH * 2 * halfH) / 3.95;
      const bodyHalf = 0.82 * scale;
      const xExtent = Math.min(
        halfW * (portrait ? 0.56 : 0.52),
        Math.max(0, halfW - bodyHalf * 1.06),
      );
      const yExtent = halfH * (portrait ? 0.55 : 0.58);
      tmp.copy(cam.position);
      tmp.x += -e[8] * depth - e[0] * xExtent + e[4] * -yExtent;
      tmp.y += -e[9] * depth - e[1] * xExtent + e[5] * -yExtent;
      tmp.z += -e[10] * depth - e[2] * xExtent + e[6] * -yExtent;
      tmp.y = Math.max(tmp.y, 1.3 * scale + 0.04);

      root.position.copy(tmp);
      root.position.y += Math.sin(time * 0.9) * 0.015;
      root.scale.setScalar(scale);
      const breath = Math.sin(time * 1.05) * 0.012;
      root.scale.x = scale * (1 + breath);
      root.scale.z = scale * (1 + breath);
      root.lookAt(cam.position);
      root.rotateY(0.3);

      shadow.position.set(tmp.x, 0.03, tmp.z);
      shadow.scale.setScalar(scale * 1.15);

      // Vie subtle : regard, bonnet, et le bras qui salue
      head.rotation.y = Math.sin(time * 0.24) * 0.09;
      head.rotation.x = Math.sin(time * 0.7) * 0.02;
      if (waveT > 0) {
        waveT = Math.max(0, waveT - dt);
        const elapsed = 1.6 - waveT;
        const env = Math.min(1, waveT * 2.2, elapsed * 5);
        waveArm.rotation.z = waveBase - 0.55 * env + Math.sin(elapsed * 11) * 0.3 * env;
        waveArm.rotation.x = -0.25 * env;
        head.rotation.z = Math.sin(elapsed * 11) * 0.05 * env;
        head.rotation.x = -0.06 * env;
      } else {
        waveArm.rotation.z = waveBase + Math.sin(time * 1.05) * 0.03;
        waveArm.rotation.x = 0;
        head.rotation.z = 0;
      }
    },
  };
}
