import { useCallback, useEffect, useRef, useState } from "react";
import { Experience } from "./three/Experience";
import { detectQuality, prefersReducedMotion, webglAvailable } from "./three/quality";
import { createStory, type StoryHandle } from "./story/timeline";
import { CHAPTERS, familyInfo, type Family } from "./story/content";
import { Story } from "./components/Story";
import { OrnamentWindow } from "./components/OrnamentWindow";
import { Fallback } from "./components/Fallback";
import { SantaIcon } from "./components/SantaIcon";
import { GrandReveal } from "./components/GrandReveal";
import { AetherMusic } from "./three/music";
import { SecretGarden } from "./components/SecretGarden";
import type { GardenClick, GardenPhase } from "./three/garden";
import sparkleImage from "./assets/sparkle-baubles.jfif";

type GardenApi = {
  enter: () => void;
  phase: (p: GardenPhase) => void;
  replay: () => void;
  exit: () => void;
};

export default function App() {
  const [supported, setSupported] = useState(webglAvailable);
  const [gardenOpen, setGardenOpen] = useState(false);
  const [gardenPhase, setGardenPhase] = useState<GardenPhase>("entree");
  const [gardenHas3D, setGardenHas3D] = useState(false);
  const gardenApi = useRef<GardenApi | null>(null);
  const gardenOpenRef = useRef(false);
  const handleGardenEvent = useCallback((e: GardenClick) => {
    const p: GardenPhase | null = e === "lettre" ? "lettre" : e === "rose" ? "rose" : e === "coeur" ? "coeur" : null;
    if (p) {
      setGardenPhase(p);
      gardenApi.current?.phase(p);
    }
  }, []);

  useEffect(() => {
    gardenOpenRef.current = gardenOpen;
  }, [gardenOpen]);

  /* Fermeture unique du jardin : scène 3D, état React et URL restent synchrones */
  const closeGarden = useCallback(() => {
    gardenApi.current?.exit();
    setGardenOpen(false);
    gardenOpenRef.current = false;
    if (location.hash === "#secret-garden" || location.hash === "#jardin-secret") {
      window.history.pushState(null, "", location.pathname + location.search);
    }
  }, []);

  /* Callbacks stables : leur identité ne doit jamais changer, sinon la scène
     3D (effet dépendant de onLost) serait détruite puis reconstruite à
     chaque rendu de l'écran du jardin. */
  const handleLost = useCallback(() => setSupported(false), []);
  const handleRegisterGarden = useCallback((api: GardenApi) => {
    gardenApi.current = api;
    setGardenHas3D(true);
  }, []);

  /* Route dédiée du jardin secret : #secret-garden (ou #jardin-secret).
     Retirer le hash referme aussi le jardin (bouton Retour du navigateur). */
  useEffect(() => {
    const check = () => {
      if (location.hash === "#secret-garden" || location.hash === "#jardin-secret") {
        setGardenPhase("entree");
        if (!gardenOpenRef.current) setGardenOpen(true);
      } else if (gardenOpenRef.current) {
        closeGarden();
      }
    };
    check();
    window.addEventListener("hashchange", check);
    return () => window.removeEventListener("hashchange", check);
  }, [closeGarden]);

  useEffect(() => {
    document.documentElement.classList.toggle("garden-open", gardenOpen);
  }, [gardenOpen]);

  useEffect(() => {
    if (gardenOpen) gardenApi.current?.enter();
  }, [gardenOpen, gardenHas3D]);

  return (
    <>
      {supported ? (
        <Aether
          gardenOpen={gardenOpen}
          onLost={handleLost}
          onRegisterGarden={handleRegisterGarden}
          onGardenEvent={handleGardenEvent}
        />
      ) : (
        <Fallback
          onGarden={() => {
            setGardenPhase("entree");
            setGardenOpen(true);
          }}
        />
      )}
      <SecretGarden
        open={gardenOpen}
        has3D={gardenHas3D}
        phase={gardenPhase}
        onPhase={(p) => {
          setGardenPhase(p);
          gardenApi.current?.phase(p);
        }}
        onReplay={() => {
          setGardenPhase("entree");
          gardenApi.current?.replay();
        }}
        onClose={closeGarden}
      />
    </>
  );
}

function Aether({
  gardenOpen,
  onLost,
  onRegisterGarden,
  onGardenEvent,
}: {
  gardenOpen: boolean;
  onLost: () => void;
  onRegisterGarden: (api: GardenApi) => void;
  onGardenEvent: (e: GardenClick) => void;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLElement>(null);
  const tip = useRef<HTMLDivElement>(null);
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
  const [musicOn, setMusicOn] = useState(false);
  const autoMusicTried = useRef(false);
  const [celestialPhase, setCelestialPhase] = useState<"pret" | "en cours" | "terminé">("pret");
  const celestialPhaseRef = useRef<"pret" | "en cours" | "terminé">("pret");
  const [celestialMuted, setCelestialMuted] = useState(false);
  const [revealKey, setRevealKey] = useState(0);
  const [showWelcome, setShowWelcome] = useState(false);
  const [dayMode, setDayMode] = useState(() => {
    try {
      return localStorage.getItem("aether.jour") === "1";
    } catch {
      return false;
    }
  });
  const wasMusicRef = useRef(false);
  const gardenEnteredRef = useRef(false);
  const gardenEnterRef = useRef<(() => void) | null>(null);
  const appliedDayRef = useRef(false);
  const burstTimer = useRef<number | null>(null);
  const welcomeTimer = useRef<number | null>(null);
  const paradiseTimer = useRef<number | null>(null);
  const sleighTimer = useRef<number | null>(null);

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
        onGardenEvent,
      };
      if ("scrollRestoration" in history) history.scrollRestoration = "manual";
      window.scrollTo(0, 0);
      await engine.build((p, label) => !dead && setLoad({ p, label }));
      if (dead) return;

      let current = -1;
      tale.current = createStory(root.current, scroller.current, reduced, (t) => {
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
      if (burstTimer.current) window.clearTimeout(burstTimer.current);
      if (welcomeTimer.current) window.clearTimeout(welcomeTimer.current);
      if (paradiseTimer.current) window.clearTimeout(paradiseTimer.current);
      if (sleighTimer.current) window.clearTimeout(sleighTimer.current);
      detach();
      tale.current?.kill();
      musicRef.current?.dispose();
      musicRef.current = null;
      xp.current?.dispose();
      xp.current = null;
      delete (window as unknown as { __aether?: unknown }).__aether;
      canvas.remove();
    };
  }, [onLost]);

  useEffect(() => {
    document.documentElement.classList.toggle("is-loading", !ready);
  }, [ready]);

  /* La musique démarre au premier défilement. Si le navigateur refuse un
     AudioContext sans activation suffisante, le premier clic ou touche le
     reprendra sans relancer le morceau depuis le début. */
  useEffect(() => {
    const departMusique = () => {
      if (autoMusicTried.current) return;
      autoMusicTried.current = true;
      try {
        (musicRef.current ??= new AetherMusic()).start();
        setMusicOn(true);
      } catch {
        /* Le son reste optionnel : le récit continue en silence. */
      }
    };
    const reprendreMusique = () => {
      const musique = musicRef.current;
      // Uniquement si le démarrage au défilement attend encore d'être entendu :
      // après un arrêt volontaire, un clic ordinaire ne relance rien.
      if (!autoMusicTried.current || !musique?.isPlaying || !musique.isSuspended) return;
      try {
        musique.start();
        setMusicOn(true);
      } catch {
        /* idem : jamais bloquer le défilement pour un son refusé */
      }
    };
    window.addEventListener("scroll", departMusique, { passive: true, once: true });
    window.addEventListener("pointerdown", reprendreMusique, { passive: true });
    window.addEventListener("wheel", reprendreMusique, { passive: true });
    window.addEventListener("touchstart", reprendreMusique, { passive: true });
    window.addEventListener("keydown", reprendreMusique);
    return () => {
      window.removeEventListener("scroll", departMusique);
      window.removeEventListener("pointerdown", reprendreMusique);
      window.removeEventListener("wheel", reprendreMusique);
      window.removeEventListener("touchstart", reprendreMusique);
      window.removeEventListener("keydown", reprendreMusique);
    };
  }, []);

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
    xp.current?.resetCelestial();
    // La réf doit suivre l'état : resetCelestial tue la timeline sans
    // appeler onDone, la phase resterait bloquée à "en cours" pour toujours.
    celestialPhaseRef.current = "pret";
    setCelestialPhase("pret");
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
    autoMusicTried.current = true;
    setMusicOn(true);
    setPlaying(true);
    const atEnd = window.scrollY > document.documentElement.scrollHeight - window.innerHeight - 40;
    if (atEnd) window.scrollTo(0, 0);
    const stop = tale.current?.play(() => {
      stopAuto.current = null;
      setPlaying(false);
      setMusicOn(false);
      musicRef.current?.stop();
    });
    if (!stop) {
      setPlaying(false);
      return;
    }
    stopAuto.current = stop;
  };

  /* Le Réveil Céleste : joué automatiquement juste après le lever de
     rideau, et rejouable à tout moment depuis son bouton. La phase est
     suivie dans une réf pour que le minuteur automatique (posé dans
     handleRevealDone) ne lise jamais une valeur périmée. */
  const wakeParadise = useCallback((auto = false) => {
    if (celestialPhaseRef.current === "en cours") return;
    celestialPhaseRef.current = "en cours";
    setCelestialPhase("en cours");
    const ok = xp.current?.playCelestial(() => {
      celestialPhaseRef.current = "terminé";
      setCelestialPhase("terminé");
    }, !auto);
    if (!ok) {
      celestialPhaseRef.current = "pret";
      setCelestialPhase("pret");
    }
  }, []);
  const toggleCelestialMute = () => {
    const next = !celestialMuted;
    setCelestialMuted(next);
    xp.current?.setCelestialMuted(next);
  };

  /* Lever de rideau : applaudissements, trompettes et mélodie des cieux,
     puis le Gloria ambiant en boucle. Si le navigateur attend encore un
     geste, tout démarre dès le premier clic ou touche. */
  const handleOpeningSound = useCallback(() => {
    try {
      const musique = musicRef.current ??= new AetherMusic();
      autoMusicTried.current = true;
      // Les anges ouvrent le rideau en sonnant la fanfare ; les
      // applaudissements suivent, et le Gloria ambiant ne démarre
      // qu'après leur appel.
      xp.current?.celestialFanfare();
      musique.start(5.2);
      setMusicOn(true);
      musique.playOpeningCeremony();
    } catch {
      /* le rideau s'ouvre en silence plutôt que de se bloquer */
    }
  }, []);

  /* Fin de l'ouverture théâtrale : le Père Noël prend sa place dans la scène,
     puis une première fusée salue discrètement son arrivée. */
  const handleRevealDone = useCallback(() => {
    xp.current?.setSantaVisible(true);
    if (burstTimer.current) window.clearTimeout(burstTimer.current);
    burstTimer.current = window.setTimeout(() => xp.current?.burstCelestial(), 1200);
    // Le paradis visuel s'éveille tout seul après le lever de rideau (la
    // fanfare des anges a déjà sonné à l'ouverture : auto, pas de doublon).
    if (paradiseTimer.current) window.clearTimeout(paradiseTimer.current);
    paradiseTimer.current = window.setTimeout(() => wakeParadise(true), 1800);
    // Le traîneau passe une première fois, quelques instants après le lever de rideau
    if (sleighTimer.current) window.clearTimeout(sleighTimer.current);
    sleighTimer.current = window.setTimeout(() => xp.current?.playSleigh(), 9000);
  }, [wakeParadise]);

  const toggleDay = () => {
    const next = !dayMode;
    setDayMode(next);
    appliedDayRef.current = next;
    try {
      localStorage.setItem("aether.jour", next ? "1" : "0");
    } catch {
      /* le mode reste valable le temps de la visite */
    }
    xp.current?.setDay(next);
  };

  useEffect(() => {
    if (ready && dayMode && !appliedDayRef.current) {
      appliedDayRef.current = true;
      xp.current?.setDay(true);
    }
  }, [ready, dayMode]);

  /* Le mode jour habille aussi l'interface (voir index.css) ; le jardin
     secret, lui, garde sa nuit grâce à :not(.garden-open). */
  useEffect(() => {
    document.documentElement.classList.toggle("day", dayMode);
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", dayMode ? "#f6ecdd" : "#2a0207");
  }, [dayMode]);

  useEffect(() => {
    const enter = () => {
      const engine = xp.current;
      // Pas encore de moteur (lien direct vers le jardin pendant le
      // chargement) ou déjà entré : l'effet « ready » plus bas rejouera
      // l'entrée dès que la scène sera prête.
      if (!engine || gardenEnteredRef.current) return;
      gardenEnteredRef.current = true;
      wasMusicRef.current = musicRef.current?.isPlaying ?? false;
      if (wasMusicRef.current) {
        musicRef.current?.stop();
        setMusicOn(false);
      }
      engine.enterGarden();
    };
    gardenEnterRef.current = enter;
    onRegisterGarden({
      enter,
      phase: (p) => xp.current?.gardenPhase(p),
      replay: () => xp.current?.gardenReplay(),
      exit: () => {
        if (!gardenEnteredRef.current) return;
        gardenEnteredRef.current = false;
        xp.current?.exitGarden();
        if (wasMusicRef.current) {
          musicRef.current?.start();
          setMusicOn(true);
        }
        wasMusicRef.current = false;
      },
    });
    return () => {
      if (gardenEnterRef.current === enter) gardenEnterRef.current = null;
    };
  }, [onRegisterGarden]);

  /* Jardin ouvert avant la fin du chargement (lien direct) : dès que la
     scène est prête, l'entrée 3D a réellement lieu. */
  useEffect(() => {
    if (gardenOpen && ready) gardenEnterRef.current?.();
  }, [gardenOpen, ready]);


  const replayReveal = () => {
    if (burstTimer.current) window.clearTimeout(burstTimer.current);
    if (welcomeTimer.current) window.clearTimeout(welcomeTimer.current);
    if (paradiseTimer.current) window.clearTimeout(paradiseTimer.current);
    if (sleighTimer.current) window.clearTimeout(sleighTimer.current);
    xp.current?.setSantaVisible(false);
    xp.current?.resetCelestial();
    celestialPhaseRef.current = "pret";
    setCelestialPhase("pret");
    setShowWelcome(false);
    setRevealKey((n) => n + 1);
  };

  /* Salutation du Père Noël permanent : un signe de la main et sa bulle. */
  const sayWelcome = () => {
    xp.current?.santaWave();
    setShowWelcome(true);
    if (welcomeTimer.current) window.clearTimeout(welcomeTimer.current);
    welcomeTimer.current = window.setTimeout(() => setShowWelcome(false), 3400);
  };

  return (
    <>
      <div ref={stage} className={`stage fixed inset-x-0 top-0 ${hovered ? "cursor-pointer" : ""}`} />
      <div ref={scroller} aria-hidden className="scroll-length" />

      <Story root={root} ready={ready} dimmed={!!selected} onFamily={openFamily} onExplore={() => go(61)} onRestart={() => go(0)} />

      <GrandReveal key={revealKey} ready={ready} onDone={handleRevealDone} onOpeningSound={handleOpeningSound} />

      <header
        className={`pointer-events-none fixed inset-x-0 top-0 z-20 flex items-center justify-between gap-3 px-[max(1.25rem,env(safe-area-inset-left))] py-4 pt-[max(1rem,env(safe-area-inset-top))] transition-opacity duration-700 md:px-10 md:py-7 ${ready ? "opacity-100" : "opacity-0"}`}
      >
        <button
          type="button"
          data-ui
          onClick={() => go(0)}
          tabIndex={chapter > 0 ? 0 : -1}
          aria-label="AETHER, revenir au début"
          className={`logo group min-w-0 max-w-[58vw] py-1 transition-opacity duration-500 sm:max-w-[46vw] ${chapter > 0 ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0"}`}
        >
          <svg viewBox="0 0 44 44" className="logo-mark" aria-hidden fill="none">
            {/* Monogramme : le A d'AETHER coiffe le bonnet du Père Noël */}
            <path d="M11 35.5 L22 8.5 L33 35.5" stroke="#d8c49a" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M6.8 35.5 H15.2 M28.8 35.5 H37.2" stroke="#d8c49a" strokeWidth="1.7" strokeLinecap="round" />
            <path d="M14.8 27.2 H29.2" stroke="#d8c49a" strokeWidth="1.4" strokeLinecap="round" />
            <path d="M16.6 10.9 C17.5 6.1 20 3.4 24.1 3.2 C27.7 3 29.9 5.1 30.4 7.9 C30.6 9 29.8 9.9 28.7 10 L24 10.7 C21.1 11.1 18.3 11.2 16.6 10.9 Z" fill="#9e2b25" />
            <circle cx="30.7" cy="8.6" r="1.9" fill="#f5efe3" />
            <rect x="15.6" y="9.9" width="15.8" height="3.5" rx="1.75" fill="#f5efe3" />
          </svg>
          <span className="logo-word">
            <b>AETHER</b>
          </span>
        </button>
        <button
          type="button"
          data-ui
          onClick={toggleAuto}
          className="btn-glass btn-round pointer-events-auto"
          aria-pressed={playing}
          aria-label={playing ? "Arrêter la lecture automatique" : "Lecture automatique"}
          title={playing ? "Arrêter la lecture et la musique" : "Lecture automatique, sur Gloria in Excelsis Deo"}
        >
          {playing || musicOn ? (
            <span className="eq" aria-hidden>
              <i />
              <i />
              <i />
            </span>
          ) : (
            <svg viewBox="0 0 16 16" className="h-4 w-4 translate-x-[1px]" fill="currentColor" aria-hidden>
              <path d="M4 2.2v11.6L13.6 8z" />
            </svg>
          )}
        </button>
      </header>

      <div
        className={`fixed top-[4.7rem] right-4 z-20 flex max-w-[calc(100vw-2rem)] flex-wrap items-center justify-end gap-2 transition-opacity duration-700 md:top-[6.4rem] md:right-10 ${ready && !selected ? "opacity-100" : "controls-off pointer-events-none opacity-0"}`}
      >
        <button
          type="button"
          data-ui
          onClick={toggleDay}
          className="btn-glass btn-round pointer-events-auto"
          aria-pressed={dayMode}
          aria-label={dayMode ? "Passer en mode nuit" : "Passer en mode jour"}
          title={dayMode ? "Revoir la nuit d'AETHER" : "Voir AETHER en lumière du jour"}
        >
          {dayMode ? (
            <svg viewBox="0 0 20 20" className="h-5 w-5" fill="currentColor" aria-hidden>
              <path d="M16.8 13.2A7.2 7.2 0 1 1 6.8 3.2a5.8 5.8 0 0 0 10 10z" />
            </svg>
          ) : (
            <svg viewBox="0 0 20 20" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden>
              <circle cx="10" cy="10" r="3.4" fill="currentColor" stroke="none" />
              <path d="M10 2.4v1.8M10 15.8v1.8M2.4 10h1.8M15.8 10h1.8M4.6 4.6l1.3 1.3M14.1 14.1l1.3 1.3M15.4 4.6l-1.3 1.3M5.9 14.1l-1.3 1.3" />
            </svg>
          )}
        </button>
        <button
          type="button"
          data-ui
          onClick={() => xp.current?.playSleigh()}
          className="btn-glass btn-round pointer-events-auto"
          aria-label="Revoir le passage du traîneau"
          title="Revoir le passage du traîneau du Père Noël"
        >
          <svg viewBox="0 0 20 20" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M2 16.4c5.2 1.2 11 1 15.8-1.4" />
            <path d="M4.6 15.4v-4c0-1.1 2.4-1.9 5-1.6l2 2.6H6.4" />
            <path d="M11.6 12.4l1.7-2.6c.8-1.2 1.9-2 3.2-2.3M15.6 8.6l1.8-1.4M16.5 7.4l.4-2M13.6 7.2c-.7-1.2-1.8-1.9-3.2-2.1" />
            <circle cx="17.4" cy="5.2" r="0.9" fill="currentColor" stroke="none" />
          </svg>
        </button>
        <button
          type="button"
          data-ui
          onClick={() => wakeParadise()}
          disabled={celestialPhase === "en cours"}
          className="btn-gold btn-round pointer-events-auto disabled:cursor-wait disabled:opacity-70"
          aria-label={
            celestialPhase === "pret"
              ? "Réveiller le paradis"
              : celestialPhase === "en cours"
                ? "Le paradis s'éveille"
                : "Rejouer le réveil du paradis"
          }
          title={
            celestialPhase === "pret"
              ? "Réveiller le paradis"
              : celestialPhase === "en cours"
                ? "Le paradis s'éveille…"
                : "Rejouer le paradis"
          }
        >
          <svg viewBox="0 0 20 20" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M2.5 10h6M8.5 6.8v6.4L17 16.5v-13L8.5 6.8z" fill="currentColor" stroke="none" opacity="0.92" />
            <path d="M5.6 10v4.2M5.6 5.8V10" />
            <path d="M17 3.5c1.2 1.4 1.2 11.6 0 13" opacity="0.75" />
          </svg>
        </button>
        <button
          type="button"
          data-ui
          onClick={replayReveal}
          className="btn-glass btn-round pointer-events-auto"
          aria-label="Revoir l'ouverture"
          title="Revoir l'ouverture théâtrale du Père Noël"
        >
          <svg viewBox="0 0 20 20" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M3 3.5h14" />
            <path d="M4.5 3.5c-1 4.5 1 9 0 13.5M15.5 3.5c1 4.5-1 9 0 13.5" />
            <path d="M4.5 17c1.8-2 3.7-2 5.5 0 1.8-2 3.7-2 5.5 0" />
            <path d="M10 3.5v4" opacity="0.75" />
          </svg>
        </button>
        <button
          type="button"
          data-ui
          onClick={toggleCelestialMute}
          className="btn-round pointer-events-auto"
          aria-pressed={celestialMuted}
          aria-label={celestialMuted ? "Activer le son de la fanfare céleste" : "Couper le son de la fanfare céleste"}
          title={celestialMuted ? "Activer la fanfare céleste" : "Couper la fanfare céleste"}
        >
          <svg viewBox="0 0 20 20" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M3 8v4h3l5 4V4L6 8H3z" fill="currentColor" stroke="none" />
            {celestialMuted ? (
              <path d="M13.5 7.5l5 5m0-5l-5 5" />
            ) : (
              <>
                <path d="M14.5 7.5a3.6 3.6 0 010 5" />
                <path d="M16.8 5.4a6.4 6.4 0 010 9.2" />
              </>
            )}
          </svg>
        </button>
      </div>

      {ready && (
        <>
          <button
            type="button"
            data-ui
            onClick={sayWelcome}
            onMouseEnter={sayWelcome}
            aria-label="Saluer le Père Noël"
            title="Saluer le Père Noël"
            className="santa-hit fixed bottom-0 left-[13%] z-20 h-[34svh] w-[18%] min-w-28 max-w-60 cursor-pointer md:left-[17%] md:w-[15%]"
          />
          <div
            aria-live="polite"
            className={`fixed bottom-[34svh] left-[max(1.25rem,10vw)] z-20 max-w-[calc(100vw-2.5rem)] transition-all duration-500 md:left-[17%] ${showWelcome ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-2 opacity-0"}`}
          >
            <span className="liquid-glass inline-block rounded-full px-4 py-2 text-[0.95rem] text-ivory">
              Bienvenue dans AETHER.
            </span>
          </div>
        </>
      )}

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
      <nav
        aria-label="Chapitres"
        className={`chapter-dots fixed top-1/2 right-4 z-20 flex-col -translate-y-1/2 transition-opacity duration-500 md:hidden ${ready && !selected ? "opacity-100" : "pointer-events-none opacity-0"}`}
      >
        {CHAPTERS.map((c, i) => (
          <button
            key={c.id}
            type="button"
            data-ui
            onClick={() => go(c.at)}
            aria-current={i === chapter ? "step" : undefined}
            aria-label={c.nav}
            className="relative after:absolute after:-inset-3 after:content-['']"
          />
        ))}
      </nav>

      <div ref={tip} aria-hidden className={`tooltip ${hovered && !selected ? "tooltip-on" : ""}`}>
        {hovered ? familyInfo(hovered).name : ""}
      </div>

      {selected && <OrnamentWindow family={selected} onNavigate={openFamily} onClose={close} />}

      <div
        role="status"
        className={`fixed inset-0 z-40 overflow-hidden bg-night transition-opacity duration-1000 ${ready ? "pointer-events-none opacity-0" : "opacity-100"}`}
        aria-hidden={ready}
      >
        <img
          src={sparkleImage}
          alt=""
          className="startup-motion absolute inset-0 h-full w-full object-cover"
        />
        <div
          aria-hidden
          className="loader-veil absolute inset-0 bg-gradient-to-b from-[#2a0207]/72 via-[#4a030d]/30 to-[#160104]/88"
        />
        <div className="relative z-10 flex h-full flex-col items-center justify-center gap-5 px-6 py-8">
          <span className="gold-text font-script text-[clamp(3.6rem,13vw,7.5rem)] leading-none">Aether</span>
          <span aria-hidden className="santa-load">
            <SantaIcon className="h-11 w-11" />
          </span>
          <span className="liquid-glass inline-flex items-center gap-3 rounded-full px-5 py-2.5">
            <span className="load-pct text-[1.35rem]">{Math.round(load.p * 100)}%</span>
            <span className="text-[1rem] text-ivory/85">{load.label}</span>
          </span>
        </div>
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
