# AETHER : Le sapin de Noël numérique

**La magie de Noël prend vie.**

AETHER est un sapin de Noël 3D interactif et immersif, entièrement généré en code avec Three.js. Le scroll raconte une histoire en six séquences : l'éveil, la naissance, les univers, l'immersion, la dispersion et la renaissance.

## Le sapin

- **Feuillage procédural** : branches générées par étages, jusqu'à 11 500 rameaux instanciés (environ 500 000 aiguilles), éclairées par l'ampoule la plus proche. Silhouette organique, rameaux retombants, variations de teinte et de rugosité.
- **99 ornements en 9 familles** : boules classiques, cristaux d'énergie, capsules surprises, boules tramées manga, blasons stellaires, cœurs pixel, sphères de code, touches de clavier AZERTY, terminaux lisibles et 10 couvertures de mangas inventées pour AETHER.
- **Signature AETHER** : guirlande en fibre optique qui spirale autour du sapin, particules qui courent le long de la fibre, impulsions lumineuses, et un cristal central qui alimente les guirlandes.
- **Étoile sculpturale** à facettes avec gemme centrale et rayonnement.
- **Particules GPU** : jusqu'à 30 000 grains qui convergent en spirale pour former le sapin, puis se dispersent en un flocon-constellation.
- **Environnement** : sol en glace noire réfléchissant, socle architectural doré, cadeaux, forêt lointaine, neige à plusieurs profondeurs, poussière d'or et brume.

## Interactions

- **Glisser** : faire tourner l'arbre.
- **Toucher un ornement** : la caméra s'approche, les branches s'écartent, une fenêtre en Liquid Glass présente l'ornement.
- **Lecture automatique** : le récit se déroule seul, accompagné d'une musique générative (« Douce Nuit » en boîte à musique, synthétisée en WebAudio, sans aucun fichier externe).
- **Navigation par chapitres** et barre de progression sur mobile.

## Technologies

| Outil | Rôle |
| --- | --- |
| Three.js 0.187 | Rendu WebGL, shaders GLSL, InstancedMesh |
| GSAP + ScrollTrigger | Timeline cinématographique synchronisée au scroll |
| postprocessing 6.39 | Bloom sélectif, profondeur de champ, vignettage, tonemapping ACES |
| React 19 + Vite 7 | Interface, build en un seul fichier autonome |
| Tailwind CSS 4 | Styles de l'interface |
| Fontsource | Polices embarquées (Zen Antique, Zen Kaku Gothic New, M PLUS 1 Code) |

La qualité s'adapte à l'appareil (densité des particules, résolution, ombres, profondeur de champ) et une résolution adaptative protège la fluidité. Sans WebGL 2, un sapin dessiné en 2D prend le relais.

## Lancer le projet

```bash
npm install
npm run dev      # développement
npm run build    # production : dist/index.html, un fichier autonome
npm run preview  # prévisualiser le build
```

Pour comparer les niveaux de qualité, ajouter `?qualite=haute`, `?qualite=moyenne` ou `?qualite=legere` à l'adresse.

## Structure

```
src/
  three/        moteur 3D (sapin, ornements, particules, lumière, musique)
  story/        contenu des ornements et timeline GSAP
  components/   interface (récit, fenêtre Liquid Glass, repli 2D)
  App.tsx       assemblage et interactions
```

## Notes

- Toutes les textures sont dessinées par code (canvas 2D) : aucun asset externe, aucune image protégée. Les couvertures de mangas sont des créations originales inspirées des grands genres.
- La mélodie de « Douce Nuit » (1818) est dans le domaine public ; la musique est entièrement synthétisée.
- Tous les textes de l'interface sont en français.
