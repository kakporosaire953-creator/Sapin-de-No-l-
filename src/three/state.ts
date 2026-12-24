/**
 * État narratif partagé.
 * La timeline GSAP écrit ici ; la boucle de rendu lit. React n'est jamais sollicité par frame.
 */
export const story = {
  // Caméra (coordonnées cylindriques autour du tronc)
  az: -0.42,
  camY: 3.4,
  dist: 25,
  lookY: 6.1,
  fov: 32,
  /** Décalage du sujet dans le cadre, en fraction de l'écran (+ = vers la droite / le haut). */
  shiftX: 0,
  shiftY: 0,

  // Sapin
  form: 0, // volume du feuillage
  formMode: 0, // 0 : pousse du bas vers le haut, 1 : dissolution organique
  lights: 0, // guirlandes
  classic: 0, // boules
  otaku: 0, // cristaux, capsules, médaillons, coeurs, boules manga
  code: 0, // sphères de code, touches, terminaux, circuits
  holo: 0, // anneaux, fibre optique, panneaux
  ribbon: 0, // ruban d'énergie

  // Étoile / graine de lumière
  seed: 0.4, // intensité de l'énergie
  seedY: 1.5, // elle monte le long du tronc pour devenir l'étoile
  star: 0, // étoile sculptée

  // Particules
  gather: 0,
  disperse: 0,
  swirl: 1,
  constellation: 0,
  orbit: 0,
  pulse: 0, // 0..1 : une onde de lumière parcourt l'arbre
  wave: 0, // onde circulaire qui s'étend autour du socle
  core: 0, // cristal central : le coeur qui alimente les guirlandes
  speed: 0, // lignes de vitesse manga
  fragments: 0, // éclats de code

  // Le Réveil Céleste : 0 = jardin endormi, 1 = pleine fanfare des anges
  celestial: 0,

  // Ambiance
  key: 0.05,
  ambient: 0.04,
  sky: 0.25,
  dof: 0,
};

export type Story = typeof story;

/** Les quatre saisons de la magie : une seule scène, quatre atmosphères en fondu. */
export type RealmId = "nuit" | "jardin" | "ciel" | "merveilles";

export interface RealmWeights {
  nuit: number;
  jardin: number;
  ciel: number;
  merveilles: number;
}

export const REALM_PRESETS: Record<RealmId, RealmWeights> = {
  nuit: { nuit: 1, jardin: 0, ciel: 0, merveilles: 0 },
  jardin: { nuit: 0, jardin: 1, ciel: 0, merveilles: 0 },
  ciel: { nuit: 0, jardin: 0, ciel: 1, merveilles: 0 },
  merveilles: { nuit: 0, jardin: 0, ciel: 0, merveilles: 1 },
};

/** Hauteurs structurantes de la scène (unités monde). */
export const DIM = {
  baseTop: 0.92,
  foliageBottom: 1.75,
  foliageTop: 11.35,
  starY: 12.42,
  radius: 4.25,
};
