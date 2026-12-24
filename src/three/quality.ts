export type Tier = "haute" | "moyenne" | "legere";

export interface Quality {
  tier: Tier;
  /** Nombre maximal de rameaux instanciés (chacun porte `needles` aiguilles). */
  sprigs: number;
  needles: number;
  particles: number;
  orbiters: number;
  snow: number;
  bulbs: number;
  beads: number;
  maxDpr: number;
  minDpr: number;
  msaa: number;
  shadows: number;
  reflection: number;
  dof: boolean;
}

const TIERS: Record<Tier, Quality> = {
  haute: {
    tier: "haute",
    sprigs: 10000,
    needles: 40,
    particles: 24000,
    orbiters: 1800,
    snow: 2400,
    bulbs: 700,
    beads: 800,
    maxDpr: 1.5,
    minDpr: 0.7,
    msaa: 2,
    shadows: 2048,
    reflection: 512,
    dof: true,
  },
  moyenne: {
    tier: "moyenne",
    sprigs: 6000,
    needles: 32,
    particles: 14000,
    orbiters: 1000,
    snow: 1400,
    bulbs: 480,
    beads: 480,
    maxDpr: 1.25,
    minDpr: 0.65,
    msaa: 2,
    shadows: 1024,
    reflection: 320,
    dof: false,
  },
  legere: {
    tier: "legere",
    sprigs: 4000,
    needles: 26,
    particles: 7000,
    orbiters: 600,
    snow: 700,
    bulbs: 320,
    beads: 260,
    maxDpr: 1.1,
    minDpr: 0.55,
    msaa: 0,
    shadows: 0,
    reflection: 0,
    dof: false,
  },
};

export function webglAvailable(): boolean {
  try {
    const c = document.createElement("canvas");
    const gl = c.getContext("webgl2");
    if (!gl) return false;
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return true;
  } catch {
    return false;
  }
}

function gpuName(): string {
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    if (!gl) return "";
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const name = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : "";
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return name.toLowerCase();
  } catch {
    return "";
  }
}

/** Choisit un palier selon l'appareil. `?qualite=haute|moyenne|legere` force un palier. */
export function detectQuality(): Quality {
  const forced = new URLSearchParams(window.location.search).get("qualite") as Tier | null;
  if (forced && TIERS[forced]) return TIERS[forced];

  const coarse = window.matchMedia("(pointer: coarse)").matches;
  const small = Math.min(window.innerWidth, window.innerHeight) < 640;
  const cores = navigator.hardwareConcurrency || 4;
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
  const gpu = gpuName();

  if (/swiftshader|llvmpipe|software|basic render/.test(gpu)) return TIERS.legere;
  if (coarse || small) return cores >= 8 && memory >= 6 ? TIERS.moyenne : TIERS.legere;
  if (cores <= 4 || memory <= 4 || /intel(?!.*(arc|iris xe))/.test(gpu)) return TIERS.moyenne;
  return TIERS.haute;
}

export const prefersReducedMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;
