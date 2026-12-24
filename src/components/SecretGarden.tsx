import { useEffect, useMemo, useRef, useState } from "react";
import { GardenMusic } from "../three/gardenMusic";
import { prefersReducedMotion } from "../three/quality";
import type { GardenPhase } from "../three/garden";
import { SECRET_GARDEN } from "../garden/content";

/**
 * Interface du Secret Garden : presque invisible, intégrée au décor.
 * Bouton retour, commande audio (aucun autoplay), accès à la lettre,
 * rejeu des animations. La lettre et la rose restent lisibles même
 * sans WebGL : l'interface 2D prend alors le relais.
 */

interface Props {
  open: boolean;
  has3D: boolean;
  phase: GardenPhase;
  onPhase: (p: GardenPhase) => void;
  onReplay: () => void;
  onClose: () => void;
}

const PHASES: { id: GardenPhase; label: string }[] = [
  { id: "entree", label: "Le jardin" },
  { id: "coeur", label: "Le cœur" },
  { id: "lettre", label: "La lettre" },
  { id: "rose", label: "La rose" },
  { id: "finale", label: "Le final" },
];

export function SecretGarden({ open, has3D, phase, onPhase, onReplay, onClose }: Props) {
  const reduced = useMemo(() => prefersReducedMotion(), []);
  const [audioOn, setAudioOn] = useState(false);
  const [volume, setVolume] = useState(0.8);
  const [letterShown, setLetterShown] = useState(false);
  const [finaleShown, setFinaleShown] = useState(false);
  const [letterRun, setLetterRun] = useState(0);
  const musicRef = useRef<GardenMusic | null>(null);

  useEffect(() => {
    if (phase !== "lettre") {
      setLetterShown(false);
      return;
    }
    const id = window.setTimeout(() => setLetterShown(true), reduced ? 200 : 1200);
    return () => window.clearTimeout(id);
  }, [phase, letterRun, reduced]);

  useEffect(() => {
    if (phase !== "finale") {
      setFinaleShown(false);
      return;
    }
    const id = window.setTimeout(() => setFinaleShown(true), reduced ? 300 : 1600);
    return () => window.clearTimeout(id);
  }, [phase, reduced]);

  useEffect(() => {
    return () => {
      musicRef.current?.dispose();
      musicRef.current = null;
    };
  }, []);

  /* Fermeture par n'importe quel chemin (bouton, Échap, retrait du hash) :
     la musique du jardin ne doit jamais continuer derrière un jardin fermé. */
  useEffect(() => {
    if (!open) {
      musicRef.current?.stop();
      setAudioOn(false);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        musicRef.current?.stop();
        setAudioOn(false);
        onClose();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [open, onClose]);

  if (!open) return null;

  const toggleAudio = () => {
    try {
      musicRef.current ??= new GardenMusic();
      if (musicRef.current.isPlaying) {
        musicRef.current.stop();
        setAudioOn(false);
      } else {
        musicRef.current.setVolume(volume);
        musicRef.current.start();
        setAudioOn(true);
      }
    } catch {
      setAudioOn(false);
    }
  };

  const handleVolume = (v: number) => {
    setVolume(v);
    musicRef.current?.setVolume(v);
  };

  const handleClose = () => {
    musicRef.current?.stop();
    setAudioOn(false);
    onClose();
  };

  const goPhase = (p: GardenPhase) => {
    if (p === "lettre") setLetterRun((n) => n + 1);
    onPhase(p);
  };

  const downloadRoseCard = async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 1200;
    canvas.height = 1500;
    const g = canvas.getContext("2d");
    if (!g) return;
    try {
      await document.fonts.load('90px "Great Vibes"');
      await document.fonts.load('400 40px "Cinzel Decorative"');
    } catch {
      /* polices de secours */
    }
    const grad = g.createLinearGradient(0, 0, 0, 1500);
    grad.addColorStop(0, "#420b1a");
    grad.addColorStop(1, "#160d11");
    g.fillStyle = grad;
    g.fillRect(0, 0, 1200, 1500);
    const glow = g.createRadialGradient(600, 560, 60, 600, 560, 560);
    glow.addColorStop(0, "rgba(255,180,150,0.28)");
    glow.addColorStop(1, "rgba(255,180,150,0)");
    g.fillStyle = glow;
    g.fillRect(0, 0, 1200, 1500);
    g.strokeStyle = "rgba(216,183,122,0.9)";
    g.lineWidth = 3;
    g.strokeRect(44, 44, 1200 - 88, 1500 - 88);
    g.lineWidth = 1.5;
    g.strokeStyle = "rgba(216,183,122,0.45)";
    g.strokeRect(64, 64, 1200 - 128, 1500 - 128);

    // Rose emblème au centre
    const cx = 600;
    const cy = 520;
    g.strokeStyle = "#2e6b44";
    g.lineWidth = 10;
    g.beginPath();
    g.moveTo(cx, cy + 330);
    g.quadraticCurveTo(cx + 36, cy + 180, cx, cy + 60);
    g.stroke();
    g.fillStyle = "#2e6b44";
    for (const s of [-1, 1]) {
      g.beginPath();
      g.ellipse(cx + s * 74, cy + 210, 64, 26, s * -0.5, 0, 7);
      g.fill();
    }
    const petalCols = ["#c2183f", "#a30f2d", "#d63354", "#8e1f38"];
    for (let ring = 0; ring < 3; ring++) {
      const n = 9 - ring * 2;
      const rad = 118 - ring * 34;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + ring * 0.4;
        g.fillStyle = petalCols[(i + ring) % petalCols.length];
        g.beginPath();
        g.ellipse(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad * 0.82, 58 - ring * 10, 34 - ring * 5, a, 0, 7);
        g.fill();
      }
    }
    g.fillStyle = "#70172a";
    g.beginPath();
    g.ellipse(cx, cy, 52, 42, 0, 0, 7);
    g.fill();
    g.fillStyle = "#ffd98a";
    g.beginPath();
    g.arc(cx, cy, 10, 0, 7);
    g.fill();

    g.textAlign = "center";
    const gold = g.createLinearGradient(0, 880, 0, 1030);
    gold.addColorStop(0, "#f9ecc0");
    gold.addColorStop(1, "#b98a3e");
    g.fillStyle = gold;
    g.font = '92px "Great Vibes", cursive';
    g.fillText(SECRET_GARDEN.roseInscription, cx, 1010);
    g.fillStyle = "rgba(245,239,232,0.85)";
    g.font = '400 34px "Cinzel Decorative", Georgia, serif';
    g.fillText("AETHER — THE SECRET GARDEN", cx, 1150);
    g.font = 'italic 40px "Great Vibes", cursive';
    g.fillStyle = "#e8c97a";
    g.fillText(SECRET_GARDEN.signatureText, cx, 1240);
    g.font = '400 28px "Zen Kaku Gothic New", sans-serif';
    g.fillStyle = "rgba(245,239,232,0.55)";
    g.fillText(SECRET_GARDEN.date, cx, 1360);

    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "aether-rose-secret-garden.png";
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    }, "image/png");
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-[70] overflow-hidden" role="dialog" aria-label="AETHER — The Secret Garden">
      {!has3D && (
        <div aria-hidden className="absolute inset-0" style={{ background: "radial-gradient(120% 90% at 50% 0%, #70172a 0%, #420b1a 45%, #160d11 100%)" }}>
          <svg viewBox="0 0 200 200" className="absolute top-[8%] left-1/2 h-44 w-44 -translate-x-1/2 opacity-60">
            <path d="M100 168 C70 138 42 116 42 82 a30 30 0 0 1 58-14 a30 30 0 0 1 58 14 c0 34-28 56-58 86z" fill="#a30f2d" opacity="0.85" />
            <path d="M100 168 C70 138 42 116 42 82 a30 30 0 0 1 58-14 a30 30 0 0 1 58 14 c0 34-28 56-58 86z" fill="none" stroke="#d8b77a" strokeWidth="2" />
          </svg>
        </div>
      )}

      {/* Titre, en surimpression discrète */}
      <div className={`absolute top-[4.6rem] left-[max(1rem,env(safe-area-inset-left))] max-w-[min(88vw,26rem)] transition-opacity duration-700 md:top-[max(1.1rem,env(safe-area-inset-top))] md:left-[max(1.25rem,env(safe-area-inset-left))] md:max-w-[min(78vw,26rem)] ${phase === "finale" ? "pointer-events-none opacity-0" : "opacity-100"}`}>
        <p className="font-display text-[0.72rem] tracking-[0.34em] text-gold uppercase drop-shadow-[0_2px_10px_rgb(0_0_0/0.85)]">
          {SECRET_GARDEN.title}
        </p>
        <p className="mt-2 text-[0.92rem] leading-relaxed text-ivory/85 italic [font-family:var(--font-sans)] drop-shadow-[0_2px_10px_rgb(0_0_0/0.85)]">
          {SECRET_GARDEN.signature}
        </p>
        {has3D && (
          <p className="mt-2 hidden text-xs text-ivory/60 md:block">Glisse pour regarder autour · touche une rose, le cœur, la lettre…</p>
        )}
      </div>

      {/* Commandes du haut à droite */}
      <div className="pointer-events-auto absolute top-[max(1rem,env(safe-area-inset-top))] right-[max(1rem,env(safe-area-inset-right))] flex items-center gap-2">
        <button
          type="button"
          data-ui
          onClick={toggleAudio}
          aria-pressed={audioOn}
          aria-label={audioOn ? "Mettre la musique du jardin en pause" : "Jouer la musique du jardin"}
          title="Musique du jardin : piano, violoncelle et cordes"
          className="btn-glass btn-round"
        >
          {audioOn ? (
            <span className="eq" aria-hidden>
              <i />
              <i />
              <i />
            </span>
          ) : (
            <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden>
              <path d="M4 16.5V9M8 16.5V5M12 16.5v-8M16 16.5V7.5" />
            </svg>
          )}
        </button>
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={volume}
          onChange={(e) => handleVolume(Number(e.target.value))}
          aria-label="Volume de la musique du jardin"
          className="hidden w-24 accent-[#d8b77a] sm:block"
        />
        <button
          type="button"
          data-ui
          onClick={() => {
            setLetterRun((n) => n + 1);
            onReplay();
          }}
          aria-label="Rejouer l'arrivée au jardin"
          title="Rejouer les animations du jardin"
          className="btn-glass btn-round"
        >
          <svg viewBox="0 0 20 20" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M16.5 10a6.5 6.5 0 1 1-1.9-4.5" />
            <path d="M16.8 3.2v3h-3" />
          </svg>
        </button>
        <button type="button" data-ui onClick={handleClose} className="btn-glass px-4">
          <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M12.5 4L6.5 10l6 6" />
          </svg>
          Retour
        </button>
      </div>

      {/* La lettre, quand elle est déployée */}
      {phase === "lettre" && letterShown && (
        <div
          key={letterRun}
          data-ui
          className="letter-paper pointer-events-auto absolute top-1/2 right-3 left-3 mx-auto max-h-[84svh] w-[min(94vw,440px)] -translate-y-1/2 overflow-y-auto rounded-md p-6 pt-9 shadow-[0_30px_80px_rgb(0_0_0/0.65)] sm:right-8 sm:left-auto sm:mx-0 md:p-8 md:pt-11"
          role="document"
          aria-label="La lettre"
        >
          <span
            aria-hidden
            className="absolute -top-5 left-1/2 flex h-11 w-11 -translate-x-1/2 items-center justify-center rounded-full font-script text-2xl text-[#f3d894] shadow-lg ring-2 ring-[#d8b77a]"
            style={{ background: "radial-gradient(circle at 35% 30%, #c2183f, #70172a 70%)" }}
          >
            A
          </span>
          <p className="text-right text-[0.72rem] tracking-[0.22em] text-[#70172a]/70 uppercase">{SECRET_GARDEN.date}</p>
          <div className="fade-in mt-4 space-y-4 text-[1.02rem] leading-relaxed text-[#33141f]">
            {SECRET_GARDEN.letterParagraphs.map((para, i) => (
              <p
                key={i}
                className="fade-in"
                style={{ animationDelay: `${0.15 + i * 0.45}s` }}
              >
                {para}
              </p>
            ))}
            <p className="fade-in pt-1 text-[#70172a]" style={{ animationDelay: `${0.15 + SECRET_GARDEN.letterParagraphs.length * 0.45}s` }}>
              {SECRET_GARDEN.closing}
            </p>
            <p
              className="fade-in text-right font-script text-4xl text-[#70172a]"
              style={{ animationDelay: `${0.3 + SECRET_GARDEN.letterParagraphs.length * 0.45}s` }}
            >
              {SECRET_GARDEN.signatureText}
            </p>
          </div>
          <button
            type="button"
            data-ui
            onClick={() => setLetterRun((n) => n + 1)}
            className="mt-5 text-sm font-semibold text-[#70172a] underline decoration-[#d8b77a] decoration-2 underline-offset-4"
          >
            Relire la lettre
          </button>
        </div>
      )}

      {/* La rose sous cloche : inscription et souvenir */}
      {phase === "rose" && (
        <div className="pointer-events-auto absolute bottom-24 left-[max(1rem,env(safe-area-inset-left))] max-w-[min(88vw,24rem)] rounded-[24px] bg-[#160d11]/72 p-5 ring-1 ring-gold/40 backdrop-blur-md md:bottom-28">
          <p className="font-script text-4xl leading-tight text-[#f3d894]">{SECRET_GARDEN.roseInscription}</p>
          <p className="mt-2 text-sm text-ivory/75">Une rose qui ne fane jamais, gardée dans ce jardin secret.</p>
          <button type="button" data-ui onClick={downloadRoseCard} className="btn-gold mt-4">
            <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M10 3v8m0 0l-3.2-3.2M10 11l3.2-3.2M4 15.5h12" />
            </svg>
            Télécharger la carte souvenir
          </button>
        </div>
      )}

      {/* Déclaration finale */}
      {phase === "finale" && finaleShown && (
        <div className="absolute inset-x-0 top-[16%] px-6 text-center" aria-live="polite">
          <p className="fade-in mx-auto max-w-3xl font-display text-[clamp(1.55rem,4.4vw,3.2rem)] leading-snug text-ivory drop-shadow-[0_3px_18px_rgb(0_0_0/0.9)]">
            {SECRET_GARDEN.finalDeclaration}
          </p>
          <p className="fade-in mx-auto mt-5 max-w-2xl text-lg text-[#e8c97a] italic drop-shadow-[0_2px_12px_rgb(0_0_0/0.9)]" style={{ animationDelay: "0.7s" }}>
            {SECRET_GARDEN.closing}
          </p>
          <p className="fade-in mt-4 font-script text-5xl text-[#f3d894] drop-shadow-[0_3px_16px_rgb(0_0_0/0.9)]" style={{ animationDelay: "1.3s" }}>
            {SECRET_GARDEN.signatureText}
          </p>
        </div>
      )}

      {/* Phases du jardin */}
      <nav aria-label="Les moments du jardin secret" className="pointer-events-auto absolute inset-x-0 bottom-[max(1rem,env(safe-area-inset-bottom))] flex justify-center px-3">
        <div className="liquid-glass flex max-w-full gap-1 overflow-x-auto rounded-full p-1.5">
          {PHASES.map((p) => (
            <button
              key={p.id}
              type="button"
              data-ui
              aria-pressed={phase === p.id}
              onClick={() => goPhase(p.id)}
              className={`rounded-full px-3.5 py-2 text-sm whitespace-nowrap transition-colors ${
                phase === p.id ? "bg-gold font-semibold text-[#171208]" : "text-ivory hover:bg-white/10"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </nav>
    </div>
  );
}
