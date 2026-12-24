# AETHER — Le sapin de Noël numérique

> **La magie de Noël prend vie.**

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![Three.js](https://img.shields.io/badge/Three.js-r187-black?logo=threedotjs)
![Vite](https://img.shields.io/badge/Vite-7-646CFF?logo=vite&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)

**AETHER** est une expérience de Noël immersive et entièrement interactive, générée en code avec Three.js : un grand sapin procédural scintillant, raconté en 8 séquences au fil du scroll, sous un rideau de théâtre rouge que le Père Noël ouvre en personne. Les anges sonnent la fanfare, le traîneau survole le sapin, et un **Jardin Secret** — roses qui éclosent, cœur de lumière battant, lettre d'amour — attend celle ou celui à qui l'on veut le dédier. Le site se visite de jour comme de nuit, sur ordinateur comme sur téléphone, sans aucun asset externe : tout est dessiné, sculpté et composé par le navigateur.

## Sommaire

- [L'expérience](#lexpérience)
- [Le sapin](#le-sapin)
- [Le Jardin Secret](#le-jardin-secret)
- [Musique](#musique)
- [Interactions](#interactions)
- [Performance et accessibilité](#performance-et-accessibilité)
- [Technologies](#technologies)
- [Démarrage](#démarrage)
- [Personnalisation du Jardin Secret](#personnalisation-du-jardin-secret)
- [Structure du code](#structure-du-code)
- [Notes et crédits](#notes-et-crédits)

## L'expérience

- **Le lever de rideau** : un rideau rouge de théâtre, tiré par le Père Noël, s'ouvre sur le sapin au son des applaudissements et d'une fanfare de trompettes, avant que le Gloria ambiant ne prenne le relais en boucle.
- **Le récit en 8 séquences** : *L'éveil, La naissance, L'univers anime, L'univers code, L'univers numérique, De tout près, La dispersion, La renaissance* — le scroll fait naître le sapin particule par particule, puis le défait en constellation.
- **Le Réveil Céleste, automatique** : juste après le rideau, les quatre anges gardiens lèvent leurs trompettes, la fanfare répond, les ondes dorées traversent le cadre et les feux d'artifice éclatent. Un bouton permet de rejouer la séquence à volonté.
- **Le traîneau du Père Noël** : il passe une première fois quelques secondes après l'ouverture, avec ses quatre rennes animés et sa traînée dorée ; un bouton le fait repasser quand on veut.
- **Mode jour / nuit** : un bouton soleil/lune bascule le site en **lumière de jour réelle** — azur doux, horizon crème, soleil bas, brume claire — et le thème rouge s'adapte en version lumineuse (bordeaux profond, verre laiteux, or assombri) pour rester lisible. Le choix est mémorisé entre les visites.

## Le sapin

- **Feuillage procédural** : branches générées par étages, jusqu'à 11 500 rameaux instanciés (environ 500 000 aiguilles), éclairées par l'ampoule la plus proche. Silhouette organique, rameaux retombants, variations de teinte et de rugosité.
- **99 ornements en 9 familles** : boules classiques, cristaux d'énergie, capsules surprises, boules tramées manga, blasons stellaires, cœurs pixel, sphères de code, touches de clavier AZERTY, terminaux lisibles et 10 couvertures de mangas inventées pour AETHER.
- **Signature AETHER** : guirlande en fibre optique qui spirale autour du sapin, particules qui courent le long de la fibre, impulsions lumineuses, et un cristal central qui alimente les guirlandes.
- **Étoile sculpturale** à facettes avec gemme centrale et rayonnement.
- **Particules GPU** : jusqu'à 30 000 grains qui convergent en spirale pour former le sapin, puis se dispersent en un flocon-constellation.
- **Environnement** : sol en glace noire réfléchissant, socle architectural doré, forêt lointaine, neige à plusieurs profondeurs, poussière d'or et brume.

## Le Jardin Secret

Une section romantique **« AETHER — The Secret Garden »**, dédiée à une personne précise, qui vit dans le même Canvas que le sapin (seconde scène Three.js, même renderer) :

- des milliers de roses rouges instanciées qui **éclosent progressivement** — pétales qui s'écartent, brise, éclats dorés au toucher — autour d'une fontaine, d'arches fleuries et d'allées aux lanternes ;
- le **Heart of Aether**, sculpture monumentale en cœur (pétales rouges, cristaux translucides, fines lignes champagne) qui bat lentement ;
- la **Constellation de deux étoiles**, qui se rapprochent et dessinent un cœur doré dans le ciel ;
- une **lettre d'amour** sur piédestal de velours rouge : sceau de cire brisé au clic, texte qui se déploie, relecture possible ;
- une **rose rouge sous cloche de verre**, avec sa carte souvenir téléchargeable (« Pour toi, cette rose. Pour toi, ce monde. ») ;
- une **pluie de pétales de roses**, puis la déclaration finale vue du ciel sur tout le jardin ;
- une musique romantique originale (piano, violoncelle, cordes douces, clochettes), jamais en autoplay.

**Accès** : ajouter `#secret-garden` à l'adresse du site (ex. `https://…/#secret-garden`). Le jardin se crée à la première visite — il ne ralentit pas le chargement du site principal — et fonctionne aussi en version 2D complète sans WebGL.

## Musique

Toutes les musiques sont des **compositions originales synthétisées en WebAudio**, sans aucun fichier audio :

- le **Gloria ambiant** en ré majeur qui accompagne la visite (cordes, continuo en arpèges baroques, appels de trompettes et cloches), dans l'esprit du *Gloria* RV 589 de Vivaldi — aucun enregistrement tiers n'est utilisé ;
- la **cérémonie du lever de rideau** : applaudissements de la salle, fanfare de trompettes, mélodie des cieux ;
- la **fanfare des quatre anges** et les crépitements des feux d'artifice ;
- la **musique du Jardin Secret**, avec son propre contrôle play/pause/volume.

Aucun son ne démarre tout seul : la règle des navigateurs impose un premier geste, et l'interface débloque le son au premier clic, toucher ou défilement.

## Interactions

| Geste / contrôle | Effet |
| --- | --- |
| Glisser sur la scène | Faire tourner le sapin autour de son axe |
| Toucher un ornement | La caméra s'approche et une fenêtre Liquid Glass le présente |
| Bouton lecture | Le récit défile seul, musique comprise |
| Bouton soleil/lune | Bascule jour / nuit (mémorisée) |
| Bouton traîneau | Rejoue le passage du traîneau du Père Noël |
| Bouton paradis | Rejoue le Réveil Céleste (il démarre aussi tout seul après le rideau) |
| Points / navigation | Sauter d'un chapitre à l'autre |
| `#secret-garden` dans l'URL | Ouvrir le Jardin Secret |

## Performance et accessibilité

- **Qualité adaptative** : densité des particules, résolution, ombres et profondeur de champ s'ajustent à l'appareil ; une résolution dynamique protège la fluidité. Forcer un palier : ajouter `?qualite=haute`, `?qualite=moyenne` ou `?qualite=legere` à l'adresse.
- **Chargement soigné** : le Jardin Secret est instancié à la demande uniquement, l'écran de chargement avance par étapes entre les textures lourdes, et le bundle final pèse environ **1,7 Mo (670 Ko compressé)** en un seul fichier autonome.
- **Sans WebGL** : un sapin dessiné en 2D prend automatiquement le relais, avec accès au Jardin Secret.
- **`prefers-reduced-motion` respecté** : animations raccourcies, titre du rideau simplifié, effets réduits.
- **Clavier et lecteurs d'écran** : boutons avec libellés explicites, navigation au clavier, focus visible.

## Technologies

| Outil | Rôle |
| --- | --- |
| Three.js 0.187 | Rendu WebGL, shaders GLSL, `InstancedMesh` |
| GSAP + ScrollTrigger | Timeline cinématographique synchronisée au scroll |
| postprocessing 6.39 | Bloom sélectif, profondeur de champ, vignettage, tonemapping ACES |
| React 19 + Vite 7 | Interface, build en un seul fichier autonome |
| Tailwind CSS 4 | Styles de l'interface |
| Fontsource | Polices embarquées (Cinzel Decorative, Great Vibes, Zen Antique, Zen Kaku Gothic New, M PLUS 1 Code) |

## Démarrage

```bash
npm install
npm run dev      # développement (http://localhost:5173)
npm run build    # production : dist/index.html, un fichier autonome
npm run preview  # prévisualiser le build
```

Le build produit **un seul fichier HTML** (JS, CSS, polices et images intégrés) : il se dépose tel quel sur n'importe quel hébergeur statique — GitHub Pages, Netlify, Vercel, un simple serveur de fichiers… aucune configuration serveur requise, aucune base de données, aucune donnée envoyée : tout se passe dans le navigateur.

## Personnalisation du Jardin Secret

Les textes du jardin sont centralisés dans [`src/garden/content.ts`](src/garden/content.ts). Pour en faire une dédicace personnelle, remplace les marqueurs :

| Marqueur | Remplacer par |
| --- | --- |
| `[PRÉNOM]` | Le prénom de la personne à qui le jardin est dédié |
| `[DATE PERSONNELLE]` | Une date qui compte pour vous deux |
| `[LETTRE D'AMOUR PERSONNELLE]` | Le texte de la lettre, paragraphe par paragraphe |

La signature (« Avec tout mon cœur. »), l'inscription de la rose et la déclaration finale sont également modifiables au même endroit.

## Structure du code

```
src/
  three/          moteur 3D : sapin, ornements, particules, anges, traîneau,
                  jardin secret, lumières, musique (music.ts, gardenMusic.ts)
  story/          contenu des ornements et timeline GSAP du récit
  garden/         textes du Jardin Secret (content.ts)
  components/     interface : récit, rideau, fenêtre Liquid Glass, jardin, repli 2D
  assets/         image d'ambiance du chargement
  App.tsx         assemblage, interactions, mode jour/nuit
  index.css       thème, verre liquide, mode jour, animations
```

## Notes et crédits

- Toutes les textures sont dessinées par code (canvas 2D) et tous les modèles sont procéduraux : aucun asset externe, aucune image protégée. Les couvertures de mangas sont des créations originales inspirées des grands genres.
- Les musiques sont des compositions originales synthétisées en WebAudio, dans l'esprit des œuvres baroques du domaine public — aucun enregistrement tiers.
- Tous les textes de l'interface sont en français.
- Projet personnel, sans fichier de licence fourni : le code et les contenus originaux restent la propriété de leur auteur.
