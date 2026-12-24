import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ScrollToPlugin } from "gsap/ScrollToPlugin";
import { FLAKE_AZ } from "../three/particles";
import { DIM, story, type Story } from "../three/state";

gsap.registerPlugin(ScrollTrigger, ScrollToPlugin);
/* Sur mobile, la barre d'adresse change la hauteur en continu : sans ce garde fou,
   ScrollTrigger se recalcule à chaque pixel et le défilement saccade. */
ScrollTrigger.config({ ignoreMobileResize: true });

/* ------------------------------------------------------------------ */
/* Caméra : une seule trajectoire continue, interpolée en Hermite       */
/* monotone — aucun arrêt entre deux plans, aucun dépassement.          */
/* ------------------------------------------------------------------ */
type CamKey = [t: number, az: number, camY: number, dist: number, lookY: number, shiftX: number, shiftY: number];
const KEYS: CamKey[] = [
  // t     az     camY   dist   lookY  shiftX shiftY
  [0, -0.5, 2.9, 21, 3.3, 0, 0.02],
  [9, -0.34, 2.2, 17.5, 3.5, 0, 0.05],
  [17, -0.08, 1.9, 16.5, 5.5, 0, 0.06],
  [27, 0.34, 4.6, 26.5, 6.35, 0.17, 0.13],
  [34, 0.8, 6.9, 15.5, 7.0, 0.19, 0.17],
  [39, 1.2, 7.6, 12.8, 7.3, 0.19, 0.17],
  [45, 1.85, 5.2, 13.2, 5.1, -0.24, 0.17],
  [52, 2.55, 6.0, 20, 6.4, 0.17, 0.15],
  [59, 2.95, 4.9, 10.4, 4.7, 0.2, 0.14],
  [64, 3.12, 5.7, 8.9, 5.6, 0.2, 0.14],
  [70, 3.32, 12.0, 7.0, 12.0, 0, 0],
  [75, 3.45, 9.8, 18, 8.8, 0.05, 0.04],
  [81, FLAKE_AZ, 7.4, 30, 7.1, 0.19, 0.13],
  [86, FLAKE_AZ + 0.3, 5.8, 27, 6.8, 0.12, 0.1],
  [92, 4.75, 3.0, 22.5, 6.5, 0.02, 0.06],
  [100, Math.PI * 2 - 0.62, 4.2, 26.5, 6.35, 0.17, 0.15],
];
const PROPS = ["az", "camY", "dist", "lookY", "shiftX", "shiftY"] as const;

const slopes = PROPS.map((_, p) => {
  const n = KEYS.length;
  const d: number[] = [];
  for (let i = 0; i < n - 1; i++) d.push((KEYS[i + 1][p + 1] - KEYS[i][p + 1]) / (KEYS[i + 1][0] - KEYS[i][0]));
  const m = KEYS.map((_, i) => {
    if (i === 0 || i === n - 1) return 0;
    if (d[i - 1] * d[i] <= 0) return 0;
    return (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]); // moyenne harmonique
  });
  return m;
});

function sampleCamera(t: number) {
  let i = 0;
  while (i < KEYS.length - 2 && t > KEYS[i + 1][0]) i++;
  const [a, b] = [KEYS[i], KEYS[i + 1]];
  const h = b[0] - a[0];
  const x = Math.min(1, Math.max(0, (t - a[0]) / h));
  const x2 = x * x;
  const x3 = x2 * x;
  PROPS.forEach((k, p) => {
    story[k] =
      (2 * x3 - 3 * x2 + 1) * a[p + 1] +
      (x3 - 2 * x2 + x) * h * slopes[p][i] +
      (-2 * x3 + 3 * x2) * b[p + 1] +
      (x3 - x2) * h * slopes[p][i + 1];
  });
}

export interface StoryHandle {
  timeline: gsap.core.Timeline;
  scrollTo: (t: number, seconds?: number) => void;
  play: (onEnd: () => void) => () => void;
  kill: () => void;
}

const initial = { ...story };

export function createStory(root: HTMLElement, scroller: HTMLElement, reduced: boolean, onTime: (t: number) => void): StoryHandle {
  Object.assign(story, initial);
  const head = { t: 0 };
  const ctx = gsap.context(() => undefined, root);
  let tl!: gsap.core.Timeline;

  ctx.add(() => {
    tl = gsap.timeline({
      defaults: { ease: "sine.inOut" },
      scrollTrigger: {
        trigger: scroller,
        start: "top top",
        end: "bottom bottom",
        /* Un lissage court : la scène suit la main sans « nager » derrière,
           et GSAP cesse de recalculer la timeline longtemps après l'arrêt. */
        scrub: reduced ? true : 0.45,
      },
    });
    const to = (at: number, end: number, vars: Partial<Story>, ease = "sine.inOut") =>
      tl.to(story, { ...vars, duration: end - at, ease }, at);

    tl.to(head, {
      t: 100,
      duration: 100,
      ease: "none",
      onUpdate: () => {
        sampleCamera(head.t);
        onTime(head.t);
      },
    }, 0);

    /* 1 — L'éveil */
    to(0, 9, { seed: 0.95, sky: 0.5 });
    to(3, 24, { gather: 1 }, "none");
    to(4, 16, { ambient: 0.3 });

    /* 2 — La naissance */
    to(11, 23.5, { seedY: DIM.starY }, "sine.in");
    to(12, 24.5, { form: 1 }, "sine.inOut");
    to(13, 27, { key: 1, ambient: 1, sky: 1 });
    to(20, 28.5, { lights: 1, core: 1 });
    to(24, 30, { wave: 1 }); // l'onde s'étend autour du socle
    to(22, 29.5, { classic: 1 });
    to(22.5, 26, { star: 1 }, "back.out(1.4)");
    to(22, 25, { speed: 1, seed: 1.7 }, "power2.in");
    to(25, 28.5, { speed: 0, seed: 1 }, "power2.out");
    to(25, 32, { pulse: 1 }, "none");
    to(24, 31, { orbit: 0.45 });

    /* 3 — Les univers */
    to(30, 37, { otaku: 1 });
    to(31, 43, { ribbon: 1 });
    to(39.5, 45.5, { code: 1 });
    to(40, 46, { fragments: 1 });
    to(47, 54, { holo: 1 });
    to(49, 55, { orbit: 1 });

    /* 4 — L'expérience immersive */
    tl.set(story, { pulse: 0 }, 55);
    to(56, 60, { dof: 0.8 });
    to(57, 64, { pulse: 1 }, "none");
    to(56, 60, { holo: 0.4, fragments: 0.22 });
    to(66, 70, { seed: 1.25, dof: 0.45 });
    to(70.5, 72.5, { dof: 0 });

    /* 5 — La dispersion */
    tl.set(story, { formMode: 1, pulse: 0 }, 70.6);
    to(71, 75, { classic: 0, otaku: 0, code: 0, holo: 0, ribbon: 0, fragments: 0 }, "sine.in");
    to(71.5, 77.5, { lights: 0, form: 0, core: 0 });
    to(71, 81.5, { disperse: 1 }, "none");
    to(73, 78, { star: 0, seed: 0.18 });
    to(73, 80, { key: 0.12, orbit: 0.12, ambient: 0.4 });
    to(76, 82, { constellation: 1 });
    tl.set(story, { swirl: -1.35 }, 83.5);
    tl.set(story, { wave: 0 }, 84.5);

    /* 6 — La renaissance */
    to(84.5, 88, { constellation: 0 });
    to(84.5, 95, { disperse: 0 }, "none");
    to(87.5, 95, { form: 1 });
    to(88, 97, { key: 1, ambient: 1 });
    to(91, 97, { lights: 1, core: 1 });
    to(93, 99, { wave: 1 });
    to(92, 97.5, { classic: 1, otaku: 1, code: 1 });
    to(93, 96, { star: 1 }, "back.out(1.4)");
    to(92.5, 95.5, { speed: 0.6, seed: 1.9 }, "power2.in");
    to(95.5, 99, { speed: 0, seed: 1.3 }, "power2.out");
    to(93, 100, { ribbon: 1 });
    to(95, 100, { orbit: 0.9, holo: 0.75, fragments: 0.5 });
    to(94.5, 100, { pulse: 0.998 }, "none");

    /* Le Réveil Céleste suit le récit : les anges appellent, le jardin fleurit,
       puis la dispersion apaise la scène jusqu'à la renaissance. */
    to(15, 26, { celestial: 0.22 });
    to(30, 42, { celestial: 0.48 });
    to(47, 58, { celestial: 0.74 });
    to(58, 68, { celestial: 1 });
    to(70, 76, { celestial: 0.35 });
    to(88, 100, { celestial: 0.85 });

    /* Textes : calés sur la même tête de lecture que la 3D */
    const y = reduced ? 0 : 26;
    const show = (sel: string, from: number, until: number | null) => {
      const el = root.querySelector(sel);
      if (!el) return;
      const parts = el.querySelectorAll("[data-line]");
      if (from > 0) {
        tl.fromTo(el, { autoAlpha: 0 }, { autoAlpha: 1, duration: 1.6, ease: "none" }, from);
        tl.fromTo(parts, { y }, { y: 0, duration: 2.2, stagger: 0.35, ease: "power2.out" }, from);
      }
      if (until !== null) {
        tl.to(el, { autoAlpha: 0, duration: 1.5, ease: "none" }, until);
        tl.to(parts, { y: -y, duration: 1.5, ease: "power1.in" }, until);
      }
    };
    show("#eveil", 0, 6.5);
    show("#naissance", 22.5, 29);
    show("#univers-anime", 32.5, 39.5);
    show("#univers-code", 42, 47.5);
    show("#univers-numerique", 49.5, 54.5);
    show("#immersion", 57.5, 65.5);
    show("#dispersion", 78, 84);
    show("#renaissance", 95.5, null);
  });

  sampleCamera(0);
  const max = () => ScrollTrigger.maxScroll(window);
  let auto: gsap.core.Tween | null = null;
  let playStop: (() => void) | null = null;

  return {
    timeline: tl,
    scrollTo(t, seconds) {
      auto?.kill();
      const y = (t / 100) * max();
      const gap = Math.abs(y - window.scrollY) / max();
      gsap.to(window, { scrollTo: { y, autoKill: true }, duration: reduced ? 0 : (seconds ?? 1.2 + gap * 7), ease: "power2.inOut", overwrite: true });
    },
    /** Lecture automatique : le récit se déroule seul, tout geste du visiteur reprend la main. */
    play(onEnd) {
      const left = 1 - window.scrollY / max();
      const stop = () => {
        if (playStop === stop) playStop = null;
        auto?.kill();
        auto = null;
        for (const e of ["wheel", "touchstart", "keydown"]) window.removeEventListener(e, stop);
        onEnd();
      };
      playStop = stop;
      auto = gsap.to(window, { scrollTo: { y: max(), autoKill: false }, duration: Math.max(2, left * 78), ease: "none", overwrite: true, onComplete: stop });
      for (const e of ["wheel", "touchstart", "keydown"]) window.addEventListener(e, stop, { passive: true });
      return stop;
    },
    kill() {
      auto?.kill();
      auto = null;
      if (playStop) {
        for (const e of ["wheel", "touchstart", "keydown"]) window.removeEventListener(e, playStop);
        playStop = null;
      }
      ctx.revert();
    },
  };
}
