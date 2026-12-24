import { useEffect, useMemo, useRef, useState } from "react";
import gsap from "gsap";
import { prefersReducedMotion } from "../three/quality";

/**
 * Ouverture théâtrale du site.
 * Un grand rideau de velours émeraude, en deux pans plissés à bordure champagne,
 * couvre toute la scène. Le Père Noël, à gauche, tient la corde dorée du
 * mécanisme : au clic sur « Ouvrir le rideau », il se penche, tire, et les pans
 * s'écartent lentement pour révéler l'univers AETHER déjà vivant derrière.
 * À la fin, le Père Noël de l'ouverture se dissout en lumière vers sa place
 * permanente dans la scène 3D, à gauche du sapin.
 */

interface Props {
  ready: boolean;
  onDone: () => void;
}

/** Petite clochette de Noël, jouée uniquement après le clic d'ouverture. */
function playBell() {
  try {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctor();
    const master = ctx.createGain();
    master.gain.value = 0.16;
    master.connect(ctx.destination);
    const notes: [number, number, number][] = [
      [1318.5, 0, 0.5],
      [1760, 0.18, 0.35],
      [2217.5, 0.36, 0.25],
    ];
    for (const [freq, at, peak] of notes) {
      const t = ctx.currentTime + at;
      for (const [mult, amp] of [[1, 1], [2.76, 0.4], [5.4, 0.15]] as const) {
        const o = ctx.createOscillator();
        o.type = "sine";
        o.frequency.value = freq * mult;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(peak * amp, t + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
        o.connect(g).connect(master);
        o.start(t);
        o.stop(t + 1.8);
      }
    }
    window.setTimeout(() => void ctx.close(), 2600);
  } catch {
    /* l'audio est un bonus : le rideau s'ouvre dans tous les cas */
  }
}

export function GrandReveal({ ready, onDone }: Props) {
  const reduced = useMemo(() => prefersReducedMotion(), []);
  const [phase, setPhase] = useState<"waiting" | "opening" | "done">("waiting");

  const rootRef = useRef<HTMLDivElement>(null);
  const panelLRef = useRef<HTMLDivElement>(null);
  const panelRRef = useRef<HTMLDivElement>(null);
  const valanceRef = useRef<HTMLDivElement>(null);
  const santaWrapRef = useRef<HTMLDivElement>(null);
  const santaBodyRef = useRef<SVGGElement>(null);
  const headRef = useRef<SVGGElement>(null);
  const armRef = useRef<SVGGElement>(null);
  const ropeRef = useRef<SVGGElement>(null);
  const glowRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLDivElement>(null);
  const skipRef = useRef<HTMLButtonElement>(null);
  const doneCalled = useRef(false);
  const tlRef = useRef<gsap.core.Timeline | null>(null);
  const phaseRef = useRef(phase);
  const openRef = useRef<(fromAuto?: boolean) => void>(() => {});
  const audioUnlockedRef = useRef(false);

  const done = phase === "done";
  const k = reduced ? 0.22 : 1; // facteur de durée pour le mode réduit

  const callDone = () => {
    if (doneCalled.current) return;
    doneCalled.current = true;
    onDone();
  };

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  /* L'audio n'est débloqué qu'après un vrai geste de l'utilisateur */
  useEffect(() => {
    const unlock = () => {
      audioUnlockedRef.current = true;
    };
    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("keydown", unlock, { once: true });
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);

  /* Entrée du Père Noël lorsque la scène est prête derrière le rideau,
     puis le rideau s'ouvre tout seul, comme au théâtre. */
  useEffect(() => {
    if (!ready) return;
    const tl = gsap.timeline();
    tlRef.current = tl;
    gsap.set(santaWrapRef.current, { x: -110, opacity: 0 });
    tl.to(santaWrapRef.current, { x: 0, opacity: 1, duration: 1.5 * k, ease: "power3.out" }, 0.15 * k);
    tl.fromTo(
      santaBodyRef.current,
      { y: 0 },
      { y: reduced ? 0 : -4, duration: 1.6, yoyo: true, repeat: -1, ease: "sine.inOut" },
      0.4 * k,
    );
    tl.fromTo(
      headRef.current,
      { rotation: -1.5 },
      { rotation: 1.8, duration: 2.6, yoyo: true, repeat: -1, ease: "sine.inOut" },
      0.4 * k,
    );
    tl.fromTo(
      armRef.current,
      { rotation: -2 },
      { rotation: reduced ? 0 : 5, duration: 2.2, yoyo: true, repeat: -1, ease: "sine.inOut" },
      0.6 * k,
    );
    tl.fromTo([titleRef.current, skipRef.current], { opacity: 0 }, { opacity: 1, duration: 0.8 * k }, 0.9 * k);
    const auto = window.setTimeout(() => {
      if (phaseRef.current === "waiting") openRef.current(true);
    }, 2300 * k);
    return () => {
      tl.kill();
      window.clearTimeout(auto);
    };
  }, [ready, reduced, k]);

  const finishNow = () => {
    callDone();
    setPhase("done");
  };

  const open = (fromAuto = false) => {
    if (phaseRef.current !== "waiting") return;
    phaseRef.current = "opening";
    setPhase("opening");
    // La clochette ne sonne que si l'utilisateur a déjà débloqué l'audio par un geste
    if (!fromAuto || audioUnlockedRef.current) playBell();
    gsap.killTweensOf([santaBodyRef.current, headRef.current, armRef.current]);
    tlRef.current?.kill();
    const tl = gsap.timeline({
      onComplete: finishNow,
    });
    tlRef.current = tl;
    // Préparation : le Père Noël se penche et saisit fermement la corde
    tl.to(santaBodyRef.current, { rotation: -2.5, y: 7, duration: 0.5 * k, ease: "power2.out" }, 0);
    tl.to(ropeRef.current, { x: -12, y: 7, duration: 0.5 * k, ease: "power2.out" }, 0);
    tl.to(headRef.current, { rotation: -3, duration: 0.5 * k }, 0);
    // Le tirage : les deux pans s'écartent avec inertie, la lumière traverse l'ouverture
    tl.to(panelLRef.current, { scaleX: 0.15, duration: 3.1 * k, ease: "power2.inOut" }, 0.4 * k);
    tl.to(panelRRef.current, { scaleX: 0.15, duration: 3.1 * k, ease: "power2.inOut" }, 0.48 * k);
    tl.to(valanceRef.current, { yPercent: -34, duration: 3.1 * k, ease: "power2.inOut" }, 0.4 * k);
    tl.to(glowRef.current, { opacity: 0.95, scale: 1.18, duration: 2.4 * k, ease: "sine.out" }, 0.55 * k);
    tl.to([titleRef.current, skipRef.current], { opacity: 0, duration: 0.5 * k }, 0.1 * k);
    tl.to(santaWrapRef.current, { x: -28, duration: 1.3 * k, ease: "power2.out" }, 0.4 * k);
    tl.to(santaBodyRef.current, { rotation: -4, duration: 1.1 * k, ease: "power2.out" }, 0.4 * k);
    tl.to(ropeRef.current, { x: -22, y: 12, duration: 1.1 * k, ease: "power2.out" }, 0.4 * k);
    tl.call(callDone, undefined, 4.25 * k);
    // Relâchement et installation : la corde retombe, le Père Noël prend sa place
    tl.to(santaBodyRef.current, { rotation: 0, y: 0, duration: 0.8 * k, ease: "sine.out" }, 3.1 * k);
    tl.to(ropeRef.current, { opacity: 0, duration: 0.6 * k }, 3.2 * k);
    tl.to(
      santaWrapRef.current,
      { scale: 0.62, x: -30, y: 52, duration: 1.6 * k, ease: "power2.inOut" },
      3.2 * k,
    );
    tl.to([panelLRef.current, panelRRef.current, valanceRef.current], { opacity: 0, duration: 1.1 * k }, 4.1 * k);
    tl.to(glowRef.current, { opacity: 0, duration: 1.3 * k }, 3.6 * k);
    tl.to(santaWrapRef.current, { opacity: 0, scale: 0.55, duration: 0.8 * k, ease: "sine.in" }, 4.4 * k);
  };

  const skip = () => {
    if (phase === "done") return;
    tlRef.current?.kill();
    gsap.killTweensOf([
      santaBodyRef.current,
      headRef.current,
      armRef.current,
      santaWrapRef.current,
      panelLRef.current,
      panelRRef.current,
      valanceRef.current,
      glowRef.current,
    ]);
    const tl = gsap.timeline({ onComplete: finishNow });
    tlRef.current = tl;
    tl.to([panelLRef.current, panelRRef.current, valanceRef.current, titleRef.current, skipRef.current], {
      opacity: 0,
      duration: 0.55 * k,
    }, 0);
    tl.to(santaWrapRef.current, { opacity: 0, scale: 0.96, duration: 0.6 * k }, 0);
    tl.call(callDone, undefined, 0.25 * k);
  };

  useEffect(() => {
    return () => {
      tlRef.current?.kill();
    };
  }, []);

  openRef.current = open;

  return (
    <div
      ref={rootRef}
      aria-hidden={done}
      className={`fixed inset-0 z-30 overflow-hidden ${done ? "pointer-events-none" : ""}`}
      role={done ? undefined : "dialog"}
      aria-label={done ? undefined : "Ouverture théâtrale AETHER"}
    >
      {/* Lumière de révélation qui traverse l'ouverture */}
      <div
        ref={glowRef}
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-1/2 z-[8] h-[130vmin] w-[130vmin] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-0"
        style={{
          background:
            "radial-gradient(circle, rgb(255 226 170 / 0.55) 0%, rgb(255 205 120 / 0.22) 34%, transparent 68%)",
          mixBlendMode: "screen",
        }}
      />

      {/* Les deux pans du rideau */}
      <div ref={panelLRef} aria-hidden className="curtain-panel curtain-panel-left absolute top-0 left-0 z-10 h-full w-[55%] will-change-transform">
        <span className="curtain-tassel" />
      </div>
      <div ref={panelRRef} aria-hidden className="curtain-panel curtain-panel-right absolute top-0 right-0 z-10 h-full w-[55%] will-change-transform">
        <span className="curtain-tassel" />
      </div>
      {/* Cantonnière supérieure et son médaillon central */}
      <div ref={valanceRef} aria-hidden className="curtain-valance absolute top-0 right-0 left-0 z-[15] h-[15svh] min-h-24 will-change-transform">
        <span className="curtain-medallion" />
      </div>

      {/* Message d'ouverture, au centre du rideau */}
      <div ref={titleRef} className="pointer-events-none absolute inset-x-0 top-[19svh] z-[16] px-6 text-center opacity-0">
        <p className="gold-text font-script text-[clamp(3rem,9vw,6.5rem)] leading-none">Aether</p>
        <p className="mx-auto mt-3 max-w-[22rem] text-[0.72rem] leading-relaxed font-medium tracking-[0.28em] text-gold uppercase sm:max-w-none sm:text-[0.8rem] sm:tracking-[0.42em]">La magie de Noël prend vie</p>
      </div>

      {/* Le Père Noël et sa corde */}
      <div
        ref={santaWrapRef}
        onClick={phase === "waiting" ? () => open() : undefined}
        className={`absolute bottom-[6%] left-[2%] z-20 w-[min(72vw,44svh,350px)] opacity-0 sm:w-[min(42vw,54svh,350px)] ${phase === "waiting" ? "cursor-pointer" : "pointer-events-none"}`}
        role={phase === "waiting" ? "button" : undefined}
        aria-label={phase === "waiting" ? "Ouvrir le rideau avec le Père Noël" : undefined}
      >
        <IntroSanta bodyRef={santaBodyRef} headRef={headRef} armRef={armRef} ropeRef={ropeRef} />
        <span
          aria-hidden
          className="pointer-events-none absolute right-[38%] bottom-[-4%] h-5 w-[46%] rounded-[50%] bg-black/45 blur-md"
        />
      </div>

      {/* Commandes de l'ouverture : le rideau s'ouvre seul, on peut seulement le passer */}
      <button
        ref={skipRef}
        type="button"
        onClick={skip}
        disabled={phase === "done"}
        className="btn-glass absolute top-4 right-4 z-[25] opacity-0 disabled:pointer-events-none md:top-6 md:right-6"
      >
        Passer l'ouverture
      </button>
    </div>
  );
}

/** Père Noël de l'ouverture : illustration dessinée pour AETHER, aux proportions
 *  classiques d'un gardien du rideau, la main droite déjà sur la corde dorée. */
function IntroSanta({
  bodyRef,
  headRef,
  armRef,
  ropeRef,
}: {
  bodyRef: React.RefObject<SVGGElement | null>;
  headRef: React.RefObject<SVGGElement | null>;
  armRef: React.RefObject<SVGGElement | null>;
  ropeRef: React.RefObject<SVGGElement | null>;
}) {
  return (
    <svg viewBox="0 0 380 395" className="h-auto w-full overflow-visible" aria-hidden fill="none">
      <defs>
        <linearGradient id="santa-coat" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#b03327" />
          <stop offset="0.55" stopColor="#9c2a20" />
          <stop offset="1" stopColor="#7e1f18" />
        </linearGradient>
        <linearGradient id="santa-fur" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fbf6ea" />
          <stop offset="1" stopColor="#ddd0b8" />
        </linearGradient>
        <radialGradient id="santa-skin" cx="0.5" cy="0.42" r="0.75">
          <stop offset="0" stopColor="#f6d3ab" />
          <stop offset="1" stopColor="#e7b98a" />
        </radialGradient>
      </defs>

      {/* Corde dorée tressée, du poing du Père Noël vers le mécanisme */}
      <g ref={ropeRef}>
        <path d="M280 222 C330 168 374 104 424 42" stroke="#7a5c22" strokeWidth="7" strokeLinecap="round" fill="none" />
        <path d="M280 222 C330 168 374 104 424 42" stroke="#c9a86a" strokeWidth="5" strokeLinecap="round" strokeDasharray="3 7" fill="none" />
        <path d="M280 222 C330 168 374 104 424 42" stroke="#ecd096" strokeWidth="2" strokeLinecap="round" strokeDasharray="3 7" strokeDashoffset="4" fill="none" />
      </g>

      <g ref={bodyRef}>
        {/* Bottes */}
        <path d="M104 342 L104 368 C104 378 96 382 88 382 L126 382 C134 382 138 372 136 342 Z" fill="#241a16" />
        <path d="M164 342 L164 368 C164 378 156 382 148 382 L186 382 C194 382 198 372 196 342 Z" fill="#241a16" />

        {/* Bras libre, vers le spectateur */}
        <g ref={armRef} className="santa-wave-arm">
          <path d="M112 172 C84 188 64 214 54 242 L82 258 C92 232 104 208 122 192 Z" fill="url(#santa-coat)" stroke="#7e1f18" strokeWidth="2" />
          <ellipse cx="68" cy="252" rx="17" ry="11" transform="rotate(38 68 252)" fill="url(#santa-fur)" stroke="#d8cbb2" strokeWidth="1.5" />
          <circle cx="60" cy="268" r="14" fill="#a52a21" stroke="#7e1f18" strokeWidth="2" />
          <ellipse cx="49" cy="260" rx="7" ry="10" transform="rotate(-28 49 260)" fill="url(#santa-skin)" />
        </g>

        {/* Manteau */}
        <path d="M96 252 C90 202 104 168 128 156 L172 156 C196 168 210 202 204 252 L212 330 C213 346 200 354 184 354 L116 354 C100 354 87 346 88 330 Z" fill="url(#santa-coat)" stroke="#7e1f18" strokeWidth="2" />
        <path d="M184 162 C202 190 208 260 204 330 C202 344 194 350 186 352 C196 280 196 210 184 162 Z" fill="#000000" opacity="0.14" />
        {/* Devanture fourrée, boutons et ceinture */}
        <path d="M138 158 C145 214 145 290 138 354 L162 354 C155 290 155 214 162 158 Z" fill="url(#santa-fur)" stroke="#d8cbb2" strokeWidth="1.5" />
        <circle cx="126" cy="196" r="5" fill="#e8b45a" stroke="#8a6d2f" strokeWidth="1.5" />
        <circle cx="174" cy="196" r="5" fill="#e8b45a" stroke="#8a6d2f" strokeWidth="1.5" />
        <circle cx="126" cy="252" r="5" fill="#e8b45a" stroke="#8a6d2f" strokeWidth="1.5" />
        <circle cx="174" cy="252" r="5" fill="#e8b45a" stroke="#8a6d2f" strokeWidth="1.5" />
        <rect x="90" y="288" width="120" height="22" rx="7" fill="#2b211c" />
        <rect x="136" y="291" width="28" height="16" rx="3" fill="none" stroke="#e8b45a" strokeWidth="4" />
        {/* Ourlet fourré */}
        <path d="M88 330 C118 346 182 346 212 330 L212 354 C182 368 118 368 88 354 Z" fill="url(#santa-fur)" stroke="#d8cbb2" strokeWidth="1.5" />

        {/* Bras de la corde */}
        <path d="M188 174 C222 182 248 198 266 216 L248 240 C228 222 206 208 184 200 Z" fill="url(#santa-coat)" stroke="#7e1f18" strokeWidth="2" />
        <ellipse cx="258" cy="228" rx="16" ry="10" transform="rotate(-42 258 228)" fill="url(#santa-fur)" stroke="#d8cbb2" strokeWidth="1.5" />
        <circle cx="274" cy="222" r="13" fill="url(#santa-skin)" stroke="#c98f66" strokeWidth="1.5" />
        <path d="M263 213 Q274 206 285 215" stroke="#b97f52" strokeWidth="3" strokeLinecap="round" fill="none" />

        {/* Tête */}
        <g ref={headRef} className="santa-head">
          <path d="M114 164 C134 148 166 148 186 164 C178 184 122 184 114 164 Z" fill="url(#santa-fur)" stroke="#d8cbb2" strokeWidth="1.5" />
          <ellipse cx="150" cy="120" rx="47" ry="55" fill="url(#santa-fur)" />
          <circle cx="108" cy="124" r="11" fill="url(#santa-skin)" />
          <circle cx="192" cy="124" r="11" fill="url(#santa-skin)" />
          <ellipse cx="150" cy="114" rx="38" ry="45" fill="url(#santa-skin)" stroke="#dfa879" strokeWidth="1.5" />
          <ellipse cx="112" cy="104" rx="10" ry="22" fill="url(#santa-fur)" />
          <ellipse cx="188" cy="104" rx="10" ry="22" fill="url(#santa-fur)" />
          <ellipse cx="124" cy="142" rx="11" ry="7" fill="#e58a7a" opacity="0.4" />
          <ellipse cx="176" cy="142" rx="11" ry="7" fill="#e58a7a" opacity="0.4" />
          <path d="M110 104 C104 152 114 204 134 234 C142 246 158 246 166 234 C186 204 196 152 190 104 C178 126 164 138 150 138 C136 138 122 126 110 104 Z" fill="url(#santa-fur)" stroke="#d8cbb2" strokeWidth="2" />
          <path d="M132 150 C128 182 132 210 142 228" stroke="#d8cbb2" strokeWidth="3" strokeLinecap="round" fill="none" opacity="0.8" />
          <path d="M168 150 C172 182 168 210 158 228" stroke="#d8cbb2" strokeWidth="3" strokeLinecap="round" fill="none" opacity="0.8" />
          <ellipse cx="150" cy="138" rx="9" ry="12" fill="#e8a87c" stroke="#cf8558" strokeWidth="1.5" />
          <ellipse cx="136" cy="116" rx="5" ry="7.5" fill="#263238" />
          <ellipse cx="164" cy="116" rx="5" ry="7.5" fill="#263238" />
          <circle cx="134.5" cy="114" r="1.7" fill="#ffffff" />
          <circle cx="162.5" cy="114" r="1.7" fill="#ffffff" />
          <path d="M122 102 Q136 94 148 102" stroke="#f8f2e4" strokeWidth="6" strokeLinecap="round" fill="none" />
          <path d="M152 102 Q164 94 178 102" stroke="#f8f2e4" strokeWidth="6" strokeLinecap="round" fill="none" />
          <path d="M124 156 C136 146 146 150 150 159 C154 150 164 146 176 156 C168 168 158 170 150 165 C142 170 132 168 124 156 Z" fill="#f8f2e4" stroke="#d8cbb2" strokeWidth="1.5" />
          <path d="M140 176 Q150 184 160 176" stroke="#9a5a44" strokeWidth="3" strokeLinecap="round" fill="none" />
          {/* Bonnet */}
          <path d="M100 70 C106 30 132 12 164 17 C190 21 204 38 206 60 C207 70 200 77 190 78 L152 82 C126 84 106 82 100 70 Z" fill="url(#santa-coat)" stroke="#7e1f18" strokeWidth="2" />
          <circle cx="208" cy="62" r="15" fill="url(#santa-fur)" stroke="#d8cbb2" strokeWidth="1.5" />
          <rect x="94" y="66" width="118" height="24" rx="12" fill="url(#santa-fur)" stroke="#d8cbb2" strokeWidth="2" />
        </g>
      </g>
    </svg>
  );
}
