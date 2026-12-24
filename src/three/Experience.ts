import * as THREE from "three";
import gsap from "gsap";
import {
  BloomEffect,
  DepthOfFieldEffect,
  EffectComposer,
  EffectPass,
  RenderPass,
  ToneMappingEffect,
  ToneMappingMode,
  VignetteEffect,
} from "postprocessing";
import { U } from "./builder";
import { createCelestial, type CelestialHandle } from "./celestial";
import { createSanta3D, type SantaHandle } from "./santa";
import { createSleigh, type SleighHandle } from "./sleigh";
import { createGarden, type GardenClick, type GardenHandle, type GardenPhase } from "./garden";
import { createEnvironment, createEnvironmentMap, E } from "./environment";
import { createFoliage } from "./foliage";
import { createGarlands, G } from "./garlands";
import { createHolograms, H } from "./holograms";
import { createOrnaments, uReveals, type Ornament } from "./ornaments";
import { createParticles, P } from "./particles";
import type { Quality } from "./quality";
import { createStar } from "./star";
import { DIM, story, REALM_PRESETS, type RealmId, type RealmWeights } from "./state";
import { createAtlas, createCodeTexture, createCoversTexture, createMangaTexture } from "./textures";
import { clamp, growTree, lerp, smooth } from "./tree";
import type { Family } from "../story/content";

const TAU = Math.PI * 2;
const wrap = (a: number) => a - TAU * Math.round(a / TAU);
const damp = THREE.MathUtils.damp;

export interface Hooks {
  onHover?: (o: Ornament | null) => void;
  onSelect?: (o: Ornament | null) => void;
  onLost?: () => void;
  onGardenEvent?: (e: GardenClick) => void;
}

interface Pose {
  az: number;
  r: number;
  y: number;
  look: THREE.Vector3;
  sx: number;
  sy: number;
}

export class Experience {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(32, 1, 0.3, 260);
  hooks: Hooks = {};
  ornaments: Ornament[] = [];
  selected: Ornament | null = null;

  private composer!: EffectComposer;
  private finalPass!: EffectPass;
  private dofPass: EffectPass | null = null;
  private dof: DepthOfFieldEffect | null = null;
  private bloom!: BloomEffect;

  private treeGroup = new THREE.Group();
  private star!: ReturnType<typeof createStar>;
  private env!: ReturnType<typeof createEnvironment>;
  private core!: ReturnType<typeof createGarlands>["core"];
  private holo!: ReturnType<typeof createHolograms>;
  private uSnow = { value: 0 };
  private setHover!: (o: Ornament, v: number) => void;
  private envTarget: THREE.WebGLRenderTarget | null = null;
  private celestial!: CelestialHandle;
  private santa!: SantaHandle;
  private sleigh!: SleighHandle;
  private garden: GardenHandle | null = null;
  private gardenComposer: EffectComposer | null = null;
  private gardenMode = false;
  private dayWeight = { v: 0 };
  private fogDay = new THREE.Color(0xe7d8bc);
  private fillSkyNight = new THREE.Color(0xa9c4e8);
  private fillSkyDay = new THREE.Color(0xcfe2f5);
  private fillGndNight = new THREE.Color(0x2a1a0a);
  private fillGndDay = new THREE.Color(0xeccd9e);
  private realmWeights: RealmWeights = { nuit: 1, jardin: 0, ciel: 0, merveilles: 0 };
  private sleighProgress = 0;
  private lastSleighAt = -1e9;
  private fogJardin = new THREE.Color(0x120d08);
  private fogCiel = new THREE.Color(0x24344c);
  private fogMerveilles = new THREE.Color(0x05030d);
  private manualAwaken: number | null = null;
  private awakenTween: gsap.core.Timeline | null = null;

  private time = 0;
  private w = 1;
  private h = 1;
  private dpr = 1;
  private slow = 0;
  private fast = 0;
  private lastForm = -1;
  private lastYaw = 99;
  private rig = -0.42;
  private lastRig = 99;
  private frame = 0;
  private running = false;

  // Interaction
  private yaw = 0;
  private yawV = 0;
  private dragging = false;
  private pointer = new THREE.Vector2(9, 9);
  private parallax = new THREE.Vector2();
  private hovered: Ornament | null = null;
  private pickDirty = false;
  private ray = new THREE.Raycaster();
  // Vecteurs réutilisés par le picking : zéro allocation à chaque survol
  private _pickC = new THREE.Vector3();
  private _pickOut = new THREE.Vector3();
  private _pickToCam = new THREE.Vector3();

  // Mise au point sur un ornement
  private focus = { amt: 0, lift: 0 };
  private fp: Pose = { az: 0, r: 8, y: 5, look: new THREE.Vector3(), sx: 0, sy: 0 };
  private look = new THREE.Vector3();

  constructor(
    private canvas: HTMLCanvasElement,
    readonly quality: Quality,
    private reduced: boolean,
  ) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: "high-performance",
      stencil: false,
      depth: false,
    });
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.setClearColor(0x000000, 1);
    this.renderer.shadowMap.enabled = quality.shadows > 0;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.scene.fog = new THREE.FogExp2(0x04070c, 0.0085); // brume légère : les faisceaux deviennent perceptibles
    this.dpr = Math.min(window.devicePixelRatio || 1, quality.maxDpr);
    canvas.addEventListener("webglcontextlost", this.onLost);
    canvas.addEventListener("webglcontextrestored", this.onRestored);
  }

  private disposed = false;
  private lostTimer: number | null = null;

  private onLost = (e: Event) => {
    e.preventDefault();
    this.stop();
    if (this.lostTimer !== null) window.clearTimeout(this.lostTimer);
    // Beaucoup de navigateurs restaurent le contexte d'eux-mêmes (onglet
    // mis en arrière-plan, charge GPU…) : on ne bascule sur la version 2D
    // que si, après quelques secondes, il n'est toujours pas revenu.
    this.lostTimer = window.setTimeout(() => {
      this.lostTimer = null;
      if (!this.disposed) this.hooks.onLost?.();
    }, 3500);
  };

  private onRestored = () => {
    if (this.lostTimer !== null) {
      window.clearTimeout(this.lostTimer);
      this.lostTimer = null;
    }
    if (this.disposed) return;
    this.resize();
    this.start();
  };

  /** Construction par étapes : le navigateur respire entre chacune, la barre de progression est réelle. */
  async build(progress: (p: number, label: string) => void) {
    const q = this.quality;
    const step = async (p: number, label: string) => {
      progress(p, label);
      await new Promise((r) => setTimeout(r, 16));
    };
    await step(0.05, "Préparation des textures");
    await Promise.all([
      document.fonts.load('600 40px "M PLUS 1 Code"', "Échap</>"),
      document.fonts.load('40px "Zen Antique"', "Noël"),
    ]).catch(() => undefined);
    const atlas = createAtlas();
    await step(0.1, "Préparation des textures");
    const manga = createMangaTexture();
    await step(0.14, "Préparation des textures");
    const covers = createCoversTexture();
    const code = createCodeTexture();
    await step(0.18, "Préparation des textures");
    this.envTarget = createEnvironmentMap(this.renderer);
    this.scene.environment = this.envTarget.texture;

    await step(0.22, "Croissance des branches");
    const tree = growTree(q);
    await step(0.4, "Accrochage des ornements");
    const orn = createOrnaments(tree, atlas, manga, covers, q);
    await step(0.54, "Pose des aiguilles");
    const { mesh, wood } = createFoliage(tree, q, orn.ornaments);
    this.treeGroup.add(wood, mesh);
    this.ornaments = orn.ornaments;
    this.setHover = orn.setHover;
    this.treeGroup.add(orn.group);
    await step(0.68, "Branchement des guirlandes");
    const gar = createGarlands(tree, q);
    this.treeGroup.add(gar.group);
    this.core = gar.core;
    await step(0.74, "Branchement des guirlandes");
    const particles = createParticles(tree, q);
    this.uSnow = particles.uSnow;
    this.treeGroup.add(particles.group);
    this.scene.add(this.treeGroup);
    await step(0.8, "Installation du décor");
    this.star = createStar();
    this.scene.add(this.star.root, this.star.glow);
    await step(0.84, "Installation du décor");
    this.holo = createHolograms(atlas, code, q);
    this.scene.add(this.holo.group);
    this.env = createEnvironment(q);
    this.scene.add(this.env.group);
    // Les anges, le Père Noël permanent et le traîneau ne sont pas sur le
    // chemin critique : ils sont créés juste après le chargement, pendant
    // l'ouverture du rideau (voir plus bas), au lieu de retarder le « Prêt ».
    // Le Secret Garden, lui, reste créé à la demande (ensureGarden).

    this.setupPost();
    this.resize();
    await step(0.9, "Dernières retouches");
    // Compilation anticipée : aucun à-coup lors de la première apparition d'un matériau.
    // L'attente est bornée : si quelques programmes traînent, le site démarre
    // quand même et la compilation se termine en arrière-plan.
    try {
      const compiling = this.renderer.compileAsync(this.scene, this.camera).catch(() => undefined);
      let guard: number | undefined;
      await Promise.race([
        compiling,
        new Promise((r) => {
          guard = window.setTimeout(r, 2000);
        }),
      ]);
      if (guard !== undefined) window.clearTimeout(guard);
    } catch {
      /* la compilation se fera à la volée */
    }
    this.tick(0, 16);
    progress(1, "Prêt");
    // Décor différé : créé aux moments creux, bien avant d'être visible ou
    // entendu (les anges sonnent au lever de rideau, le Père Noël permanent
    // entre à la fin de l'ouverture, le traîneau passe ensuite). Tous les
    // accès publics tolèrent leur absence ("?.", gardes) pendant ce laps.
    const deferredDecor: (() => void)[] = [
      () => {
        this.celestial = createCelestial(q, this.reduced);
        this.scene.add(this.celestial.group);
      },
      () => {
        this.santa = createSanta3D();
        this.scene.add(this.santa.group);
      },
      () => {
        this.sleigh = createSleigh(q, this.reduced);
        this.scene.add(this.sleigh.group);
      },
    ];
    deferredDecor.forEach((create, i) => {
      const run = () => {
        if (!this.disposed) create();
      };
      // Les anges sont urgents (leur fanfare sonne au lever de rideau, qui
      // peut arriver très vite en mode mouvements réduits) : création à la
      // tâche suivante. Les deux autres attendent un moment creux.
      if (i === 0 || !Reflect.has(window, "requestIdleCallback")) window.setTimeout(run, 0);
      else window.requestIdleCallback(run, { timeout: this.reduced ? 200 : 1000 });
    });
  }

  private setupPost() {
    const q = this.quality;
    this.composer = new EffectComposer(this.renderer, {
      frameBufferType: THREE.HalfFloatType,
      multisampling: q.msaa,
      stencilBuffer: false,
    });
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    if (q.dof) {
      this.dof = new DepthOfFieldEffect(this.camera, { focusDistance: 10, focusRange: 5, bokehScale: 2.2, resolutionScale: 0.5 });
      this.dofPass = new EffectPass(this.camera, this.dof);
      this.dofPass.enabled = false;
      this.composer.addPass(this.dofPass);
    }
    this.bloom = new BloomEffect({
      mipmapBlur: true,
      luminanceThreshold: 1.0,
      luminanceSmoothing: 0.3,
      intensity: 0.45,
      radius: 0.72,
      levels: q.tier === "legere" ? 5 : 6,
    });
    this.finalPass = new EffectPass(
      this.camera,
      this.bloom,
      new VignetteEffect({ offset: 0.24, darkness: 0.62 }),
      new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC }),
    );
    this.composer.addPass(this.finalPass);
  }

  resize = () => {
    this.w = this.canvas.clientWidth || window.innerWidth;
    this.h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setPixelRatio(this.dpr);
    this.composer?.setSize(this.w, this.h, false);
    this.camera.aspect = this.w / this.h;
    this.camera.updateProjectionMatrix();
    this.gardenComposer?.setSize(this.w, this.h, false);
    this.garden?.setAspect(this.w / this.h);
  };

  start() {
    if (this.running) return;
    this.running = true;
    gsap.ticker.add(this.tick);
  }

  stop() {
    this.running = false;
    gsap.ticker.remove(this.tick);
  }

  /* ------------------------------------------------------------------ */
  /* Interactions                                                         */
  /* ------------------------------------------------------------------ */
  get interactive() {
    return story.form > 0.9 && story.disperse < 0.03 && Math.min(story.otaku, story.classic) > 0.7;
  }

  setPointer(x: number, y: number, fine: boolean) {
    this.pointer.set((x / this.w) * 2 - 1, -(y / this.h) * 2 + 1);
    if (fine) this.parallax.copy(this.pointer);
    this.pickDirty = true;
  }

  clearPointer() {
    this.pointer.set(9, 9);
    this.pickDirty = true;
  }

  dragStart() {
    this.dragging = true;
    this.yawV = 0;
  }

  dragBy(dx: number) {
    if (this.gardenMode) {
      this.garden?.drag(dx);
      return;
    }
    if (!this.interactive || this.selected) return;
    const d = (dx / this.w) * 3.2;
    this.yaw += d;
    this.yawV = clamp(d * 22, -1.1, 1.1);
  }

  dragEnd() {
    this.dragging = false;
  }

  private worldCenter(o: Ornament, target: THREE.Vector3) {
    return target.copy(o.center).applyAxisAngle(THREE.Object3D.DEFAULT_UP, this.treeGroup.rotation.y);
  }

  /** Intersection rayon-sphère analytique : aucun raycast sur la géométrie. */
  pick(): Ornament | null {
    if (!this.interactive || Math.abs(this.pointer.x) > 1.2) return null;
    this.ray.setFromCamera(this.pointer, this.camera);
    const { origin, direction } = this.ray.ray;
    const c = this._pickC;
    const out = this._pickOut;
    const toCam = this._pickToCam;
    const minPx = 20 / ((this.h / 2) * this.camera.projectionMatrix.elements[5]);
    let best: Ornament | null = null;
    let score = 1;
    for (const o of this.ornaments) {
      if (o.family !== "manga" && uReveals.value[o.family === "code" || o.family === "touche" || o.family === "terminal" ? "z" : "y"] < 0.8) continue;
      this.worldCenter(o, c);
      out.set(c.x, 0, c.z).normalize();
      toCam.copy(origin).sub(c);
      toCam.y = 0;
      if (toCam.normalize().dot(out) < 0.12) continue; // face cachée
      const along = (c.x - origin.x) * direction.x + (c.y - origin.y) * direction.y + (c.z - origin.z) * direction.z;
      if (along < 0) continue;
      const d = this.ray.ray.distanceToPoint(c);
      const tol = Math.max(o.radius * 1.05, minPx * along);
      const s = d / tol;
      if (s < score) {
        score = s;
        best = o;
      }
    }
    return best;
  }

  click() {
    if (this.gardenMode) {
      let ev: GardenClick | null = null;
      try {
        ev = this.garden?.handleClick(this.pointer.x, this.pointer.y) ?? null;
      } catch {
        this.failGarden();
      }
      if (ev) this.hooks.onGardenEvent?.(ev);
      return null;
    }
    this.pickDirty = false;
    const o = this.pick();
    if (o) this.select(o);
    return o;
  }

  /** Ornement d'une famille le plus proche de la face visible. */
  nearest(family: Family): Ornament | null {
    const camAz = this.selected ? this.fp.az : story.az;
    let best: Ornament | null = null;
    let score = 1e9;
    for (const o of this.ornaments) {
      if (o.family !== family) continue;
      const c = this.worldCenter(o, this._pickC);
      const da = Math.abs(wrap(Math.atan2(c.z, c.x) - camAz));
      const s = da * 1.6 + Math.abs(c.y - 5) * 0.22;
      if (s < score) {
        score = s;
        best = o;
      }
    }
    return best;
  }

  select(o: Ornament) {
    const first = !this.selected;
    this.selected = o;
    const c = this.worldCenter(o, this._pickC);
    const portrait = this.w / this.h < 0.9;
    const az = Math.atan2(c.z, c.x);
    const r = Math.hypot(c.x, c.z) + o.radius * (portrait ? 10.2 : 7.4) + 0.55;
    if (first && this.focus.amt < 0.02) {
      this.fp.az = story.az;
      this.fp.look.copy(this.look);
      this.fp.r = Math.max(r, Math.min(story.dist, 11));
      this.fp.y = story.camY;
      this.fp.sx = story.shiftX;
      this.fp.sy = 0;
    }
    const target = this.fp.az + wrap(az - this.fp.az);
    const dur = this.reduced ? 0.01 : 1.6;
    gsap.killTweensOf([this.focus, this.fp, this.fp.look]);
    gsap.to(this.focus, { amt: 1, duration: dur * 0.8, ease: "power2.inOut" });
    gsap.fromTo(this.focus, { lift: 0 }, { lift: first ? 0 : 1, duration: dur / 2, ease: "sine.out", yoyo: true, repeat: 1 });
    gsap.to(this.fp, { az: target, r, y: c.y + 0.22, sx: portrait ? 0 : -0.17, sy: portrait ? 0.2 : 0, duration: dur, ease: "power2.inOut" });
    gsap.to(this.fp.look, { x: c.x, y: c.y, z: c.z, duration: dur, ease: "power2.inOut" });
    gsap.to(U.uClear.value, { x: o.center.x, y: o.center.y, z: o.center.z, duration: first ? 0 : dur * 0.7, overwrite: true });
    U.uCamL.value.w = o.radius;
    // Onde de lumière : l'essaim réagit à l'ornement choisi
    U.uBurst.value.set(o.center.x, o.center.y, o.center.z, 0);
    this.hooks.onSelect?.(o);
  }

  release() {
    if (!this.selected) return;
    this.selected = null;
    gsap.killTweensOf(this.focus);
    gsap.to(this.focus, { amt: 0, lift: 0, duration: this.reduced ? 0.01 : 1.3, ease: "power2.inOut" });
    this.hooks.onSelect?.(null);
  }

  /* ------------------------------------------------------------------ */
  /* Les quatre saisons de la magie : fondu d'atmosphère, sans rechargement */
  /* ------------------------------------------------------------------ */
  setRealm(id: RealmId) {
    const preset = REALM_PRESETS[id];
    gsap.to(this.realmWeights, {
      ...preset,
      duration: this.reduced ? 0.01 : 1.9,
      ease: "sine.inOut",
      overwrite: true,
    });
    // La Nuit des merveilles appelle le traîneau, sans le répéter sans cesse
    if (id === "merveilles" && performance.now() - this.lastSleighAt > 25_000) this.playSleigh();
  }

  /** Le passage du traîneau derrière le sapin : livré une fois, rejouable à la demande. */
  playSleigh(): boolean {
    if (!this.sleigh) return false;
    const az = Math.atan2(this.camera.position.z, this.camera.position.x);
    const ok = this.sleigh.play(az, () => {
      this.lastSleighAt = performance.now();
    });
    if (ok) this.lastSleighAt = performance.now();
    return ok;
  }

  /* ------------------------------------------------------------------ */
  /* Le Secret Garden : bascule de scène dans le même Canvas            */
  /* ------------------------------------------------------------------ */
  private setGardenScene(on: boolean) {
    if (!this.garden) return;
    this.gardenMode = on;
    if (on && !this.gardenComposer) {
      const gc = new EffectComposer(this.renderer, {
        frameBufferType: THREE.HalfFloatType,
        multisampling: this.quality.msaa,
        stencilBuffer: false,
      });
      gc.addPass(new RenderPass(this.garden.scene, this.garden.camera));
      gc.addPass(new EffectPass(
        this.garden.camera,
        new BloomEffect({
          mipmapBlur: true,
          luminanceThreshold: 1.0,
          luminanceSmoothing: 0.3,
          intensity: 0.75,
          radius: 0.72,
          levels: this.quality.tier === "legere" ? 5 : 6,
        }),
        new VignetteEffect({ offset: 0.24, darkness: 0.62 }),
        new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC }),
      ));
      gc.setSize(this.w, this.h, false);
      this.gardenComposer = gc;
    }
    if (!on && this.gardenComposer) {
      this.gardenComposer.dispose();
      this.gardenComposer = null;
    }
    if (this.dofPass) this.dofPass.enabled = false;
  }

  /** Crée le jardin à la première demande seulement. Sa création est
      isolée : un échec éventuel n'empêche jamais la scène principale
      (sapin, traîneau) de fonctionner. */
  private ensureGarden(): boolean {
    if (this.garden) return true;
    try {
      this.garden = createGarden(this.quality, this.reduced);
      this.garden.setAspect(this.w / this.h);
      // Compilation des shaders du jardin en arrière-plan, dès l'ouverture
      void this.renderer.compileAsync(this.garden.scene, this.garden.camera).catch(() => undefined);
      return true;
    } catch {
      this.garden = null;
      return false;
    }
  }

  enterGarden() {
    if (!this.ensureGarden()) return;
    if (this.gardenMode) return;
    if (this.selected) this.release();
    this.setGardenScene(true);
    try {
      this.garden?.enter();
    } catch {
      this.failGarden();
    }
  }

  gardenPhase(phase: GardenPhase) {
    this.garden?.setPhase(phase);
  }

  gardenReplay() {
    this.garden?.replay();
  }

  exitGarden() {
    if (!this.garden) return;
    try {
      this.garden.exit();
    } catch {
      this.failGarden();
      return;
    }
    this.setGardenScene(false);
  }

  /** Repli sûr : abandon du jardin, retour immédiat à la scène principale. */
  private failGarden() {
    this.gardenMode = false;
    if (this.gardenComposer) {
      try {
        this.gardenComposer.dispose();
      } catch {
        /* déjà libéré */
      }
      this.gardenComposer = null;
    }
  }

  /** Jour doré / nuit d'AETHER : fondu d'atmosphère, la scène reste la même. */
  setDay(on: boolean) {
    gsap.to(this.dayWeight, { v: on ? 1 : 0, duration: this.reduced ? 0.01 : 1.6, ease: "sine.inOut", overwrite: true });
  }

  /* ------------------------------------------------------------------ */
  /* Le Réveil Céleste : déclenchement manuel, par-dessus le récit       */
  /* ------------------------------------------------------------------ */
  /**
   * Joue la chorégraphie complète (fanfare, ondes, fleurs, feux d'artifice).
   * Retourne false si une séquence est déjà en cours : aucun doublon possible.
   */
  playCelestial(onDone: () => void, withFanfare = true): boolean {
    if (this.awakenTween || !this.celestial) return false;
    // Au lever de rideau, les anges ont déjà sonné : le paradis automatique
    // ne rejoue pas la fanfare (withFanfare=false), le bouton, si.
    if (withFanfare) this.celestial.fanfare();
    const proxy = { v: 0 };
    this.manualAwaken = 0;
    const dur = this.reduced ? 6 : 13;
    const tl = gsap.timeline({
      onComplete: () => {
        this.awakenTween = null;
        this.manualAwaken = 1; // le paradis reste éveillé jusqu'au prochain voyage dans le récit
        onDone();
      },
    });
    tl.to(proxy, {
      v: 1,
      duration: dur,
      ease: "sine.inOut",
      onUpdate: () => {
        if (this.manualAwaken !== null) this.manualAwaken = proxy.v;
      },
    });
    const at = (f: number, fn: () => void) => tl.call(fn, undefined, dur * f);
    at(0.4, () => this.celestial.burst());
    at(0.56, () => this.celestial.burst());
    at(0.72, () => this.celestial.burst());
    at(0.86, () => this.celestial.burst());
    at(0.97, () => {
      this.celestial.burst();
      this.celestial.burst();
      this.celestial.burst();
    });
    this.awakenTween = tl;
    return true;
  }

  /** Rend la main au récit piloté par le défilement. */
  resetCelestial() {
    this.awakenTween?.kill();
    this.awakenTween = null;
    this.manualAwaken = null;
  }

  setCelestialMuted(muted: boolean) {
    this.celestial?.setMuted(muted);
  }

  /** Un feu d'artifice isolé, pour les saluts du maître de cérémonie. */
  burstCelestial() {
    this.celestial?.burst();
  }

  /** Les anges sonnent la fanfare (lever de rideau). */
  celestialFanfare() {
    this.celestial?.fanfare();
  }

  /** Le Père Noël n'entre dans la scène qu'à la fin de l'ouverture théâtrale. */
  setSantaVisible(v: boolean) {
    this.santa?.setVisible(v);
  }

  santaWave() {
    this.santa?.wave();
  }

  /* ------------------------------------------------------------------ */
  /* Boucle de rendu                                                      */
  /* ------------------------------------------------------------------ */
  private tick = (_t: number, deltaMs: number) => {
    const dt = Math.min(deltaMs, 60) / 1000;
    this.update(dt);
    if (this.gardenMode && this.gardenComposer) this.gardenComposer.render(dt);
    else if (this.gardenMode && this.garden) this.renderer.render(this.garden.scene, this.garden.camera);
    else this.composer.render(dt);
    this.adapt(deltaMs);
  };

  /** Rendu piloté manuellement (tests). */
  renderOnce(dt = 0.016) {
    this.update(dt);
    if (this.gardenMode && this.gardenComposer) this.gardenComposer.render(dt);
    else if (this.gardenMode && this.garden) this.renderer.render(this.garden.scene, this.garden.camera);
    else this.composer.render(dt);
  }

  private update(dt: number) {
    this.frame++;
    this.time += dt * (this.reduced ? 0.3 : 1);
    const s = story;
    const t = this.time;
    const rw = this.realmWeights;
    const dw = this.dayWeight.v;
    if (this.gardenMode && this.garden) {
      try {
        this.garden.update(dt);
      } catch {
        this.failGarden();
      }
      return;
    }

    // Uniforms partagés
    U.uTime.value = t;
    U.uForm.value = s.form;
    U.uFormMode.value = s.formMode;
    U.uLights.value = s.lights * (0.93 + 0.07 * Math.sin(t * 0.9)) * (1 + rw.merveilles * 0.65 + rw.jardin * 0.15) * (1 - dw * 0.3); // respiration
    U.uPulse.value = s.pulse;
    U.uStar.value = s.star;
    U.uBurst.value.w = Math.min(20, U.uBurst.value.w + dt);
    uReveals.value.set(s.classic, s.otaku, s.code);
    P.uGather.value = s.gather;
    P.uDisperse.value = s.disperse;
    P.uSwirl.value = s.swirl;
    P.uConst.value = s.constellation;
    P.uOrbit.value = s.orbit;
    G.uFiber.value = s.holo;
    G.uCircuit.value = s.code;
    G.uRibbon.value = s.ribbon;
    H.uHolo.value = s.holo;
    H.uFrag.value = s.fragments;
    H.uSpeed.value = this.reduced ? 0 : s.speed;
    E.uSky.value = s.sky * (rw.nuit + rw.jardin * 0.55 + rw.ciel * 1.55 + rw.merveilles * 1.15);
    E.uDay.value = dw;
    E.uAmb.value = s.ambient;
    this.uSnow.value = (0.25 + 0.75 * s.ambient) * (rw.nuit + rw.jardin * 0.12 + rw.ciel * 0.4 + rw.merveilles * 0.8) * (1 - dw * 0.92);

    // Rotation de l'arbre par le visiteur ; elle s'efface avant la dispersion
    if (!this.dragging && !this.selected) {
      this.yaw += this.yawV * dt;
      this.yawV = damp(this.yawV, 0, 2.2, dt);
    }
    if (s.disperse > 0.001) {
      this.yaw = damp(wrap(this.yaw), 0, 5, dt);
      this.yawV = 0;
    }
    this.treeGroup.rotation.y = -this.yaw;

    // Étoile
    const st = this.star;
    const camAz = Math.atan2(this.camera.position.z, this.camera.position.x);
    const grow = Math.max(0.0001, s.star * (1 + 0.25 * Math.sin(s.star * Math.PI)));
    st.root.scale.setScalar(grow);
    st.root.visible = s.star > 0.002;
    st.body.rotation.y = Math.PI / 2 - camAz + Math.sin(t * 0.45) * 0.24;
    st.halo.rotation.z = t * 0.12;
    st.halo.rotation.x = Math.sin(t * 0.3) * 0.25;
    st.glow.position.y = s.seedY;
    st.uGlow.value = s.seed * (0.94 + 0.06 * Math.sin(t * 1.7));
    st.uSolid.value = s.star;
    st.light.intensity = s.seed * lerp(16, 5, s.star);

    // Anneaux
    for (const p of this.holo.rings.children) p.rotation.y = t * (p.userData.speed as number);
    this.holo.group.visible = s.holo > 0.002 || s.fragments > 0.002 || s.speed > 0.002;
    this.holo.speed.visible = s.speed > 0.004 && !this.reduced;

    // Lumières
    const L = this.env.lights;
    L.key.intensity = 2.3 * s.key;
    L.rimBlue.intensity = 1.0 * s.key + 0.25 * s.ambient;
    L.rimViolet.intensity = 0.6 * s.key;
    L.fill.intensity = 0.32 * s.ambient;
    // Teinte de l'atmosphère selon l'univers choisi (fondu GSAP des poids)
    L.key.intensity *= rw.nuit + rw.jardin * 1.3 + rw.ciel * 1.45 + rw.merveilles * 1.2;
    L.fill.intensity *= rw.nuit + rw.jardin * 1.7 + rw.ciel * 1.35 + rw.merveilles;
    L.rimBlue.intensity *= 1 + rw.ciel * 0.9;
    L.base.intensity *= 1 + rw.merveilles * 0.6 + rw.jardin * 0.3;
    L.key.intensity *= 1 + dw * 0.9;
    L.key.intensity += dw * 2.4;
    L.fill.intensity *= 1 + dw * 1.3;
    L.fill.intensity += dw * 1.15;
    L.rimBlue.intensity *= 1 - dw * 0.8;
    L.rimViolet.intensity *= 1 - dw * 0.65;
    L.fill.color.lerpColors(this.fillSkyNight, this.fillSkyDay, dw);
    L.fill.groundColor.lerpColors(this.fillGndNight, this.fillGndDay, dw);
    const fog = this.scene.fog as THREE.FogExp2;
    fog.density = 0.0085 * (rw.nuit + rw.jardin * 0.62 + rw.ciel * 1.05 + rw.merveilles * 0.8);
    fog.color.set(0x04070c).lerp(this.fogJardin, rw.jardin).lerp(this.fogCiel, rw.ciel).lerp(this.fogMerveilles, rw.merveilles).lerp(this.fogDay, dw);
    fog.density *= 1 - dw * 0.55;
    L.base.intensity = 5 * s.lights + 3 * s.seed * smooth(3 - s.seedY, 0, 2);
    L.base.intensity += dw * 2.4;
    // Lumières intégrées au feuillage, faisceau de l'étoile et onde du socle
    L.inner.forEach((l, i) => (l.intensity = s.lights * (1.7 + 0.5 * Math.sin(t * 1.3 + i * 2.1))));
    if (L.top) L.top.intensity = s.seed * 22 * (1 - 0.45 * s.star);
    (this.env.wave.material as THREE.ShaderMaterial).uniforms.uWave.value = s.wave;
    // Cristal central : il respire et s'embrase pendant l'onde d'éveil
    const core = this.core;
    if (core) {
      core.mesh.rotation.y = t * 0.5;
      core.mesh.rotation.x = Math.sin(t * 0.4) * 0.3;
      (core.mat as THREE.MeshStandardMaterial).emissiveIntensity = s.core * (1.7 + 0.5 * Math.sin(t * 2.2)) + s.pulse * 1.4;
      core.light.intensity = s.core * (2.6 + Math.sin(t * 2.2) * 0.8);
      (core.glow.material as THREE.SpriteMaterial).opacity = s.core * 0.7;
    }
    this.scene.environmentIntensity = (0.12 + 0.88 * s.ambient) * (rw.nuit * 0.92 + rw.jardin * 1.15 + rw.ciel * 1.3 + rw.merveilles * 1.05) * (1 + dw * 0.8) + dw * 0.8;
    // L'éclairage accompagne la caméra : l'arbre est aussi beau de dos que de face
    this.rig += wrap(camAz - this.rig) * (1 - Math.exp(-dt * 3));
    const place = (l: THREE.Object3D, a: number, r: number, y: number) => l.position.set(Math.cos(this.rig + a) * r, y, Math.sin(this.rig + a) * r);
    place(L.key, 0.66, 11.4, 14);
    place(L.rimBlue, -2.55, 12, 6);
    place(L.rimViolet, 2.35, 12.5, 4);
    this.env.occluder.scale.setScalar(Math.max(0.001, smooth(s.form, 0.3, 1)));

    this.updateCamera(dt);
    this.celestial?.update(dt, t, this.manualAwaken ?? s.celestial, this.camera, this.look, this.w / this.h, this.focus.amt, rw);
    this.santa?.update(dt, t, this.camera, this.look, this.w / this.h);
    this.sleighProgress = this.sleigh?.update(dt, t) ?? 0;

    if (this.pickDirty) {
      this.pickDirty = false;
      const o = this.pick();
      if (o !== this.hovered) {
        this.hovered = o;
        this.hooks.onHover?.(o);
      }
    }
    for (const o of this.ornaments) {
      const target = o === this.hovered || o === this.selected ? 1 : 0;
      if (o.hover !== target) this.setHover(o, Math.abs(o.hover - target) < 0.01 ? target : damp(o.hover, target, 9, dt));
    }

    // Ombres : recalculées seulement quand la forme ou l'orientation change
    if (this.quality.shadows) {
      const yaw = this.treeGroup.rotation.y;
      const moved = Math.abs(s.form - this.lastForm) > 0.004 || Math.abs(yaw - this.lastYaw) > 0.008 || Math.abs(wrap(this.rig - this.lastRig)) > 0.035;
      if (moved && (this.frame % 2 === 0 || s.form === 1 || s.form === 0)) {
        this.renderer.shadowMap.needsUpdate = true;
        this.lastForm = s.form;
        this.lastYaw = yaw;
        this.lastRig = this.rig;
      }
    }
  }

  private updateCamera(dt: number) {
    const s = story;
    const cam = this.camera;
    const aspect = this.w / this.h;
    const portrait = aspect < 0.9;
    const f = this.focus.amt;

    // En portrait on recule sur les plans larges, presque pas sur les gros plans
    const fit = portrait ? clamp(0.86 / aspect, 1, 1.72) : aspect < 1.25 ? 1.12 : 1;
    const wide = smooth(s.dist, 6, 18);
    const dist = s.dist * lerp(lerp(1, fit, 0.3), fit, wide);
    const sx = portrait ? 0 : s.shiftX;
    const sy = portrait ? s.shiftY : 0;

    const calm = this.reduced ? 0 : 1 - f * 0.7;
    this.parallaxNow.x = damp(this.parallaxNow.x, this.parallax.x * calm, 2.4, dt);
    this.parallaxNow.y = damp(this.parallaxNow.y, this.parallax.y * calm, 2.4, dt);

    const lift = this.focus.lift * 1.6;
    const az = s.az + wrap(this.fp.az - s.az) * f + this.parallaxNow.x * 0.05 + Math.sin(Math.min(1, this.sleighProgress) * Math.PI) * 0.045;
    const r = lerp(dist, this.fp.r + lift, f);
    const y = lerp(s.camY, this.fp.y, f) + this.parallaxNow.y * 0.22 * (1 - f * 0.8);
    cam.position.set(Math.cos(az) * r, Math.max(0.35, y), Math.sin(az) * r);
    this.look.set(0, s.lookY, 0).lerp(this.fp.look, f);
    cam.lookAt(this.look);
    cam.fov = lerp(s.fov, 30, f);

    U.uCamL.value.set(cam.position.x, cam.position.y, cam.position.z, U.uCamL.value.w);
    this.toTree(U.uCamL.value);
    U.uClear.value.w = f;

    const ox = lerp(sx, this.fp.sx, f);
    const oy = lerp(sy, this.fp.sy, f);
    cam.setViewOffset(this.w, this.h, -ox * this.w, oy * this.h, this.w, this.h);
    cam.updateMatrixWorld();
    U.uPix.value = (this.h * this.dpr) / (2 * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2));

    if (this.dof && this.dofPass) {
      const amt = Math.max(s.dof, f);
      this.dofPass.enabled = amt > 0.02;
      if (this.dofPass.enabled) {
        const coc = this.dof.cocMaterial;
        const surface = lerp(r - Math.max(0.2, DIM.radius * Math.pow(clamp(1 - (s.lookY - DIM.foliageBottom) / 9.6, 0, 1), 0.92)), cam.position.distanceTo(this.fp.look), f);
        coc.focusDistance = surface;
        coc.focusRange = lerp(lerp(14, 4.2, amt), 1.9, f);
        this.dof.bokehScale = 1.1 + 1.5 * amt;
      }
    }
  }
  private parallaxNow = new THREE.Vector2();

  private toTree(v: THREE.Vector4) {
    const a = -this.treeGroup.rotation.y;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const { x, z } = v;
    v.x = x * c + z * s;
    v.z = -x * s + z * c;
  }

  /** Résolution adaptative : on préfère perdre quelques pixels qu'une image. */
  private adapt(ms: number) {
    if (this.frame < 90 || document.hidden || ms > 400) return;
    if (ms > 24) {
      this.slow++;
      this.fast = 0;
    } else {
      this.slow = Math.max(0, this.slow - 0.5);
      this.fast = ms < 17.5 ? this.fast + 1 : 0;
    }
    const q = this.quality;
    const max = Math.min(window.devicePixelRatio || 1, q.maxDpr);
    let next = this.dpr;
    if (this.slow > 36) {
      next = Math.max(q.minDpr, this.dpr * 0.86);
      this.slow = 0;
      if (this.dpr <= q.minDpr + 0.01 && this.dof) {
        this.composer.removePass(this.dofPass!);
        this.dof = null;
        this.dofPass = null;
      }
    } else if (this.fast > 420 && this.dpr < max) {
      next = Math.min(max, this.dpr * 1.08);
      this.fast = 0;
    }
    if (Math.abs(next - this.dpr) > 0.01) {
      this.dpr = next;
      this.resize();
    }
  }

  dispose() {
    this.disposed = true;
    if (this.lostTimer !== null) {
      window.clearTimeout(this.lostTimer);
      this.lostTimer = null;
    }
    this.stop();
    this.resetCelestial();
    this.celestial?.dispose();
    this.sleigh?.dispose();
    this.garden?.dispose();
    gsap.killTweensOf([this.focus, this.fp, this.fp.look]);
    this.canvas.removeEventListener("webglcontextlost", this.onLost);
    this.canvas.removeEventListener("webglcontextrestored", this.onRestored);
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose?.();
      const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
      for (const mat of mats) {
        for (const v of Object.values(mat)) if (v instanceof THREE.Texture) v.dispose();
        const u = (mat as THREE.ShaderMaterial).uniforms;
        if (u) for (const v of Object.values(u)) if (v?.value instanceof THREE.Texture) v.value.dispose();
        mat.dispose();
      }
      if ("dispose" in o && typeof o.dispose === "function") o.dispose();
    });
    this.envTarget?.dispose();
    this.gardenComposer?.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
  }
}
