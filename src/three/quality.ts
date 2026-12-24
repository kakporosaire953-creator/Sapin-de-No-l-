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
    sprigs: 11500,
    needles: 46,
    particles: 30000,
    orbiters: 2200,
    snow: 3200,
    bulbs: 820,
    beads: 900,
    maxDpr: 1.75,
    minDpr: 0.85,
    msaa: 4,
    shadows: 2048,
    reflection: 640,
    dof: true,
  },
  moyenne: {
    tier: "moyenne",
    sprigs: 7200,
    needles: 36,
    particles: 17000,
    orbiters: 1300,
    snow: 1800,
    bulbs: 560,
    beads: 560,
    maxDpr: 1.5,
    minDpr: 0.75,
    msaa: 2,
    shadows: 1024,
    reflection: 384,
    dof: false,
  },
  legere: {
    tier: "legere",
    sprigs: 4600,
    needles: 28,
    particles: 9000,
    orbiters: 700,
    snow: 900,
    bulbs: 380,
    beads: 320,
    maxDpr: 1.35,
    minDpr: 0.6,
    msaa: 0,
    shadows: 0,
    reflection: 0,
    dof: false,
  },
};

export function webglAvailable(): boolean {
  try {
    const c = document.createElement("canvas");
    return !!c.getContext("webgl2");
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
