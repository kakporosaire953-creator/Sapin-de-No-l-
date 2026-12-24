import * as THREE from "three";

/** Accumule des tubes dans une seule géométrie : un unique draw call pour tout un réseau de lignes. */
export class TubeBuilder {
  private pos: number[] = [];
  private nor: number[] = [];
  private uv: number[] = [];
  private seed: number[] = [];
  private idx: number[] = [];

  tube(points: THREE.Vector3[], radius: number | ((t: number) => number), sides = 5, seed = 0, uScale = 1) {
    const rf = typeof radius === "number" ? () => radius : radius;
    const n = points.length;
    const base = this.pos.length / 3;
    const tan = new THREE.Vector3();
    const nrm = new THREE.Vector3(0, 1, 0);
    const bin = new THREE.Vector3();
    let along = 0;
    for (let i = 0; i < n; i++) {
      const p = points[i];
      tan.copy(points[Math.min(n - 1, i + 1)]).sub(points[Math.max(0, i - 1)]).normalize();
      if (i === 0) {
        nrm.set(0, 1, 0);
        if (Math.abs(tan.y) > 0.9) nrm.set(1, 0, 0);
      }
      nrm.addScaledVector(tan, -nrm.dot(tan)).normalize();
      bin.crossVectors(tan, nrm);
      if (i > 0) along += p.distanceTo(points[i - 1]);
      const r = rf(i / (n - 1));
      for (let s = 0; s < sides; s++) {
        const a = (s / sides) * Math.PI * 2;
        const c = Math.cos(a);
        const d = Math.sin(a);
        const nx = nrm.x * c + bin.x * d;
        const ny = nrm.y * c + bin.y * d;
        const nz = nrm.z * c + bin.z * d;
        this.pos.push(p.x + nx * r, p.y + ny * r, p.z + nz * r);
        this.nor.push(nx, ny, nz);
        this.uv.push(along * uScale, i / (n - 1));
        this.seed.push(seed);
      }
      if (i < n - 1)
        for (let s = 0; s < sides; s++) {
          const a = base + i * sides + s;
          const b = base + i * sides + ((s + 1) % sides);
          this.idx.push(a, b, a + sides, b, b + sides, a + sides);
        }
    }
    return this;
  }

  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute("aSeed", new THREE.Float32BufferAttribute(this.seed, 1));
    g.setIndex(this.idx);
    return g;
  }
}

/** Uniforms partagés par tous les shaders : une seule écriture par frame. */
export const U = {
  uTime: { value: 0 },
  uForm: { value: 0 },
  uFormMode: { value: 0 },
  uLights: { value: 0 },
  uPulse: { value: 0 },
  uStar: { value: 0 },
  uPix: { value: 1000 }, // facteur de taille des points (hauteur en px / tan)
  uClear: { value: new THREE.Vector4(0, 0, 0, 0) }, // ornement observé + dégagement du feuillage (0..1)
  uCamL: { value: new THREE.Vector4(0, 0, 0, 0.3) }, // caméra dans le repère de l'arbre + rayon
  uBurst: { value: new THREE.Vector4(0, 0, 0, 10) }, // onde émise par un ornement : position + âge
};

/** Vrai si un point (repère de l'arbre) gêne la vue entre la caméra et l'ornement observé. */
export const CLEAR_GLSL = /* glsl */ `
uniform vec4 uClear, uCamL;
bool inTheWay(vec3 p) {
  if (uClear.w < 0.35) return false;
  vec3 ab = uCamL.xyz - uClear.xyz;
  float t = clamp(dot(p - uClear.xyz, ab) / max(0.01, dot(ab, ab)), 0.0, 1.0);
  return length(p - uClear.xyz - ab * t) < uCamL.w * 1.3;
}
`;

/** Calques : 0 = caméra, 1 = visible dans le reflet du sol. */
export const REFLECT = 1;
export function reflected<T extends THREE.Object3D>(o: T): T {
  o.layers.enable(REFLECT);
  return o;
}
