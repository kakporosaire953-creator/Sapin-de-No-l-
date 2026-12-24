import { useCallback, useEffect, useRef, useState } from "react";
import { Experience } from "./three/Experience";
import { detectQuality, prefersReducedMotion, webglAvailable } from "./three/quality";
import { createStory, type StoryHandle } from "./story/timeline";
import { CHAPTERS, familyInfo, type Family } from "./story/content";
import { Story } from "./components/Story";
import { OrnamentWindow } from "./components/OrnamentWindow";
import { Fallback } from "./components/Fallback";
import { AetherMusic } from "./three/music";

export default function App() {
  const [supported, setSupported] = useState(webglAvailable);
  return supported ? <Aether onLost={() => setSupported(false)} /> : <Fallback />;
}

function Aether({ onLost }: { onLost: () => void }) {
  const stage = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLElement>(null);
  const tip = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLSpanElement>(null);
  const xp = useRef<Experience | null>(null);
  const tale = useRef<StoryHandle | null>(null);
  const stopAuto = useRef<(() => void) | null>(null);
  const musicRef = useRef<AetherMusic | null>(null);

  const [load, setLoad] = useState({ p: 0, label: "Préparation" });
  const [ready, setReady] = useState(false);
  const [chapter, setChapter] = useState(0);
  const [selected, setSelected] = useState<Family | null>(null);
  const [hovered, setHovered] = useState<Family | null>(null);
  const [playing, setPlaying] = useState(false);

  /* Scène : créée une fois, hors de l'arbre React */
  useEffect(() => {
    let dead = false;
    const canvas = document.createElement("canvas");
    canvas.className = "block h-full w-full";
    canvas.setAttribute("aria-hidden", "true");
    const reduced = prefersReducedMotion();
    let detach = () => {};

    // Différé d'un tour : le double montage de StrictMode n'initialise qu'une seule scène
    const boot = window.setTimeout(async () => {
      if (!stage.current || !root.current || !scroller.current) return;
      stage.current.appendChild(canvas);
      let engine: Experience;
      try {
        engine = new Experience(canvas, detectQuality(), reduced);
      } catch {
        onLost();
        return;
      }
      xp.current = engine;
      engine.hooks = {
        onHover: (o) => setHovered(o?.family ?? null),
        onSelect: (o) => setSelected(o?.family ?? null),
        onLost,
      };
      if ("scrollRestoration" in history) history.scrollRestoration = "manual";
      window.scrollTo(0, 0);
      await engine.build((p, label) => !dead && setLoad({ p, label }));
      if (dead) return;

      let current = -1;
      tale.current = createStory(root.current, scroller.current, reduced, (t) => {
        if (bar.current) bar.current.style.transform = `scaleX(${t / 100})`;
        const c = t < 15 ? 0 : t < 31 ? 1 : t < 55.5 ? 2 : t < 71 ? 3 : t < 85 ? 4 : 5;
        if (c !== current) {
          current = c;
          setChapter(c);
        }
      });
      detach = bindPointer(engine, tip);
      engine.start();
      setReady(true);
      Object.assign(window, { __aether: { engine, tale: tale.current } });
    }, 0);

    return () => {
      dead = true;
      window.clearTimeout(boot);
      detach();
      tale.current?.kill();
      musicRef.current?.dispose();
      musicRef.current = null;
      xp.current?.dispose();
      xp.current = null;
      canvas.remove();
    };
  }, [onLost]);

  useEffect(() => {
    document.documentElement.classList.toggle("is-loading", !ready);
  }, [ready]);

  /* Défiler referme la fenêtre : le récit garde toujours la priorité */
  useEffect(() => {
    if (!selected) return;
    const from = window.scrollY;
    const onScroll = () => {
      if (Math.abs(window.scrollY - from) > 50) xp.current?.release();
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [selected]);

  const openFamily = useCallback((f: Family) => {
    const o = xp.current?.nearest(f);
    if (o) xp.current?.select(o);
  }, []);
  const close = useCallback(() => xp.current?.release(), []);
  const go = useCallback((t: number) => {
    stopAuto.current?.();
    xp.current?.release();
    tale.current?.scrollTo(t);
  }, []);
  /* Lecture automatique : le récit se déroule seul, la musique démarre avec lui. */
  const toggleAuto = () => {
    if (stopAuto.current) {
      stopAuto.current();
      return;
    }
    xp.current?.release();
    (musicRef.current ??= new AetherMusic()).start();
    setPlaying(true);
    const atEnd = window.scrollY > document.documentElement.scrollHeight - window.innerHeight - 40;
    if (atEnd) window.scrollTo(0, 0);
    stopAuto.current =
      tale.current?.play(() => {
        stopAuto.current = null;
        setPlaying(false);
        musicRef.current?.stop();
      }) ?? null;
  };

  return (
    <>
      <div ref={stage} className={`stage fixed inset-x-0 top-0 ${hovered ? "cursor-pointer" : ""}`} />
      <div ref={scroller} aria-hidden className="scroll-length" />

      <Story root={root} ready={ready} dimmed={!!selected} onFamily={openFamily} onExplore={() => go(61)} onRestart={() => go(0)} />

      <header
        className={`pointer-events-none fixed inset-x-0 top-0 z-20 flex items-center justify-between px-5 py-4 transition-opacity duration-700 md:px-10 md:py-7 ${ready ? "opacity-100" : "opacity-0"}`}
      >
        <button
          type="button"
          data-ui
          onClick={() => go(0)}
          tabIndex={chapter > 0 ? 0 : -1}
          aria-label="AETHER, revenir au début"
          className={`logo group pointer-events-auto py-1 transition-opacity duration-500 ${chapter > 0 ? "opacity-100" : "opacity-0"}`}
        >
          <svg viewBox="0 0 44 44" className="logo-mark" aria-hidden>
            <defs>
              <linearGradient id="aether-lg" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="#ff8a2a" />
                <stop offset="1" stopColor="#f0c677" />
              </linearGradient>
            </defs>
            <rect x="8.2" y="8.2" width="27.6" height="27.6" rx="3" transform="rotate(45 22 22)" fill="none" stroke="url(#aether-lg)" strokeWidth="1.6" />
            <path d="M22 9.5 L24.6 19.4 L34.5 22 L24.6 24.6 L22 34.5 L19.4 24.6 L9.5 22 L19.4 19.4 Z" fill="url(#aether-lg)" />
            <circle cx="22" cy="22" r="2.1" fill="#fff4dc" />
          </svg>
          <span className="logo-word">
            <b>AETHER</b>
            <small>Noël numérique, éd. 25</small>
          </span>
        </button>
        <button
          type="button"
          data-ui
          onClick={toggleAuto}
          className="btn-glass pointer-events-auto"
          aria-pressed={playing}
          title={playing ? "Arrêter la lecture et la musique" : "Le récit se déroule seul, avec la musique"}
        >
          {playing ? (
            <span className="eq" aria-hidden>
              <i />
              <i />
              <i />
            </span>
          ) : (
            <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="currentColor" aria-hidden>
              <path d="M4 2.2v11.6L13.6 8z" />
            </svg>
          )}
          {playing ? "Pause" : "Lecture automatique"}
        </button>
      </header>

      <nav
        aria-label="Chapitres"
        className={`fixed top-1/2 right-6 z-20 hidden -translate-y-1/2 transition-opacity duration-500 md:block ${ready && !selected ? "opacity-100" : "pointer-events-none opacity-0"}`}
      >
        <ol className="flex flex-col items-end">
          {CHAPTERS.map((c, i) => (
            <li key={c.id}>
              <button
                type="button"
                data-ui
                onClick={() => go(c.at)}
                aria-current={i === chapter ? "step" : undefined}
                className="group flex items-center gap-3 py-2 pl-6 text-[0.92rem] text-ivory"
              >
                <span className="nav-label opacity-0 transition-opacity duration-200 group-hover:opacity-100 group-focus-visible:opacity-100">{c.nav}</span>
                <span className={`nav-dot ${i === chapter ? "nav-dot-on" : ""}`} />
              </button>
            </li>
          ))}
        </ol>
      </nav>
      <span ref={bar} aria-hidden className="progress-thread md:hidden" />

      <div ref={tip} aria-hidden className={`tooltip ${hovered && !selected ? "tooltip-on" : ""}`}>
        {hovered ? familyInfo(hovered).name : ""}
      </div>

      {selected && <OrnamentWindow family={selected} onNavigate={openFamily} onClose={close} />}

      <div
        role="status"
        className={`fixed inset-0 z-40 flex flex-col items-center justify-center gap-6 bg-night transition-opacity duration-1000 ${ready ? "pointer-events-none opacity-0" : "opacity-100"}`}
        aria-hidden={ready}
      >
        <span className="font-display text-[clamp(2.6rem,7vw,4.6rem)] leading-none text-ivory">AETHER</span>
        <span className="block h-px w-56 overflow-hidden bg-ivory/15">
          <span className="load-bar block h-full origin-left transition-transform duration-500 ease-out" style={{ transform: `scaleX(${load.p})` }} />
        </span>
        <span className="text-[1rem] text-ivory/75">{load.label}</span>
      </div>
    </>
  );
}

/** Souris, stylet et doigt : le geste horizontal tourne l'arbre, le vertical reste au défilement. */
function bindPointer(engine: Experience, tip: React.RefObject<HTMLDivElement | null>) {
  let down: { x: number; y: number; t: number; id: number } | null = null;
  let last = 0;
  let moved = false;
  const onUi = (e: Event) => e.target instanceof Element && !!e.target.closest("[data-ui]");

  const move = (e: PointerEvent) => {
    const fine = e.pointerType === "mouse";
    if (down && e.pointerId === down.id) {
      const dx = e.clientX - last;
      last = e.clientX;
      if (Math.abs(e.clientX - down.x) > 7) moved = true;
      if (moved) engine.dragBy(dx);
    }
    if (fine) {
      if (onUi(e)) engine.clearPointer();
      else engine.setPointer(e.clientX, e.clientY, true);
      if (tip.current) tip.current.style.transform = `translate3d(${e.clientX + 18}px, ${e.clientY + 14}px, 0)`;
    }
  };
  const press = (e: PointerEvent) => {
    if (onUi(e) || e.button !== 0) return;
    down = { x: e.clientX, y: e.clientY, t: e.timeStamp, id: e.pointerId };
    last = e.clientX;
    moved = false;
    engine.dragStart();
  };
  const release = (e: PointerEvent) => {
    if (!down || e.pointerId !== down.id) return;
    const tap = !moved && Math.abs(e.clientY - down.y) < 9 && e.timeStamp - down.t < 600;
    down = null;
    engine.dragEnd();
    if (!tap) return;
    engine.setPointer(e.clientX, e.clientY, e.pointerType === "mouse");
    if (!engine.click() && engine.selected) engine.release();
    if (e.pointerType !== "mouse") engine.clearPointer();
  };
  const cancel = () => {
    down = null;
    engine.dragEnd();
  };
  let w = window.innerWidth;
  let h = window.innerHeight;
  const resize = () => {
    // La barre d'adresse mobile change la hauteur sans arrêt : on l'ignore
    const touch = window.matchMedia("(pointer: coarse)").matches;
    if (touch && window.innerWidth === w && Math.abs(window.innerHeight - h) < 160) return;
    w = window.innerWidth;
    h = window.innerHeight;
    engine.resize();
  };
  window.addEventListener("pointermove", move, { passive: true });
  window.addEventListener("pointerdown", press, { passive: true });
  window.addEventListener("pointerup", release, { passive: true });
  window.addEventListener("pointercancel", cancel);
  window.addEventListener("resize", resize);
  return () => {
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerdown", press);
    window.removeEventListener("pointerup", release);
    window.removeEventListener("pointercancel", cancel);
    window.removeEventListener("resize", resize);
  };
}
