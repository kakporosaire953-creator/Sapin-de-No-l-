export type Family =
  | "manga"
  | "cristal"
  | "capsule"
  | "medaillon"
  | "pixel"
  | "code"
  | "touche"
  | "terminal"
  | "affiche";

export interface FamilyInfo {
  id: Family;
  name: string;
  plural: string;
  world: "Univers anime" | "Univers code";
  text: string;
  detail: string;
}

export const FAMILIES: FamilyInfo[] = [
  {
    id: "cristal",
    name: "Cristal d'énergie",
    plural: "Cristaux",
    world: "Univers anime",
    text: "Le fragment qui déclenche la transformation, juste avant que l'image ne devienne blanche. Sa lumière bat au rythme des guirlandes.",
    detail: "Taillé à six faces, il sépare la lumière en trois couleurs.",
  },
  {
    id: "capsule",
    name: "Capsule surprise",
    plural: "Capsules",
    world: "Univers anime",
    text: "On tourne la molette, on retient son souffle, on espère la pièce rare. Sous le dôme de verre flotte un petit hologramme.",
    detail: "Quatre symboles à trouver : éclat, flocon, cloche et étoile.",
  },
  {
    id: "manga",
    name: "Boule tramée",
    plural: "Boules manga",
    world: "Univers anime",
    text: "Points de trame, vagues, treillis et lignes de vitesse : les textures d'une planche imprimée, posées sur un émail brillant.",
    detail: "Quatre motifs dessinés pour ce sapin.",
  },
  {
    id: "medaillon",
    name: "Blason stellaire",
    plural: "Blasons",
    world: "Univers anime",
    text: "L'emblème d'une flotte qui n'existe pas encore. Ses lignes empruntent aux blasons anciens et aux circuits imprimés.",
    detail: "Émail sombre, cerclage doré, gravure lumineuse.",
  },
  {
    id: "pixel",
    name: "Cœur de réserve",
    plural: "Cœurs pixel",
    world: "Univers anime",
    text: "Une vie de plus, pour finir l'année. Trente-quatre petits blocs dorés, assemblés comme sur un vieil écran de jeu.",
    detail: "Il clignote doucement quand les lumières sont allumées.",
  },
  {
    id: "affiche",
    name: "Affiche de collection",
    plural: "Affiches manga",
    world: "Univers anime",
    text: "Dix couvertures comme autant de mangas à collectionner : pirates, ninjas, mecha, sorcières, kaijû… Tous les titres et emblèmes sont inventés pour AETHER.",
    detail: "Des hommages dessinés, pas des copies : aucun personnage protégé.",
  },
  {
    id: "code",
    name: "Sphère de code",
    plural: "Sphères de code",
    world: "Univers code",
    text: "Une balise, une accolade, un point-virgule : les signes que l'on tape mille fois par jour, conservés sous verre soufflé.",
    detail: "Le symbole se tourne toujours vers vous.",
  },
  {
    id: "touche",
    name: "Touche suspendue",
    plural: "Touches",
    world: "Univers code",
    text: "Échap pour partir, Entrée pour y croire. Z, Q, S et D pour avancer dans la neige.",
    detail: "Clavier AZERTY, bien entendu.",
  },
  {
    id: "terminal",
    name: "Terminal de minuit",
    plural: "Terminaux",
    world: "Univers code",
    text: "Quelques lignes laissées ouvertes un soir de décembre. Approchez-vous : elles se lisent vraiment.",
    detail: "Quatre écrans, quatre langages, un seul vœu.",
  },
];

export const familyInfo = (f: Family) => FAMILIES.find((x) => x.id === f)!;

export interface Chapter {
  id: string;
  nav: string;
  /** Position dans la timeline (0–100) où le chapitre est le plus beau. */
  at: number;
}

export const CHAPTERS: Chapter[] = [
  { id: "eveil", nav: "L'éveil", at: 0 },
  { id: "naissance", nav: "La naissance", at: 27 },
  { id: "univers", nav: "Les univers", at: 38 },
  { id: "immersion", nav: "De tout près", at: 61 },
  { id: "dispersion", nav: "La dispersion", at: 81 },
  { id: "renaissance", nav: "La renaissance", at: 100 },
];
