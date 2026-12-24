import { useEffect, useRef, useState } from "react";
import type { RealmId } from "../three/state";

/**
 * « Mon cadeau » : le cadeau numérique de chaque visiteur.
 *
 * Quatre cartes exclusives, une par ambiance, personnalisables (prénom
 * facultatif, message au choix), générées en PNG 1200 × 1600 directement
 * dans le navigateur — aucun serveur, aucune donnée personnelle envoyée.
 * Le choix est mémorisé localement pour retrouver son cadeau à chaque
 * visite. L'interface fonctionne même sans WebGL.
 */

interface GiftData {
  realm: RealmId;
  message: string;
  name: string;
  opened: boolean;
}

interface Props {
  open: boolean;
  onClose: () => void;
  onOpen3D?: () => void;
  onRelease3D?: () => void;
  /** Ferme l'interface sans rappeler la caméra (ouverture regardée dans la scène). */
  onCloseKeepCamera?: () => void;
  /** Accès secret au jardin, révélé après l'ouverture du cadeau universel. */
  onSecret?: () => void;
}

const STORAGE_KEY = "aether.mon-cadeau.v1";

const REALMS: { id: RealmId; name: string; desc: string; gradient: string; seed: number; bg: [string, string]; accent: string }[] = [
  {
    id: "nuit",
    name: "Nuit étoilée",
    desc: "Un ciel profond, de la neige lente et des reflets dorés.",
    gradient: "linear-gradient(160deg,#0a1830,#04070c 70%)",
    seed: 11,
    bg: ["#0a1830", "#04070c"],
    accent: "#ffd98a",
  },
  {
    id: "jardin",
    name: "Jardin enchanté",
    desc: "Des fleurs qui s'ouvrent, des pétales et une lumière douce.",
    gradient: "linear-gradient(160deg,#3a1530,#12081f 70%)",
    seed: 23,
    bg: ["#3a1530", "#12081f"],
    accent: "#f7c8d8",
  },
  {
    id: "ciel",
    name: "Ciel céleste",
    desc: "Nuages lumineux, rayons dorés et aurores paisibles.",
    gradient: "linear-gradient(160deg,#274156,#0a1420 70%)",
    seed: 37,
    bg: ["#274156", "#0a1420"],
    accent: "#ffe9b8",
  },
  {
    id: "merveilles",
    name: "Nuit des merveilles",
    desc: "Le grand final : feux d'artifice, comètes et traîneau doré.",
    gradient: "linear-gradient(160deg,#4a030d,#160104 70%)",
    seed: 53,
    bg: ["#4a030d", "#160104"],
    accent: "#ffcf7a",
  },
];

const MESSAGES = [
  "Que cette lumière accompagne chacun de tes rêves.",
  "Que la magie de Noël trouve toujours son chemin jusqu'à toi.",
  "Les plus beaux cadeaux sont parfois les émotions que nous partageons.",
  "Que chaque étoile éclaire une nouvelle espérance.",
];

const DEFAULT_MESSAGE: Record<RealmId, string> = {
  nuit: MESSAGES[3],
  jardin: MESSAGES[1],
  ciel: MESSAGES[0],
  merveilles: MESSAGES[2],
};

function loadGift(): GiftData {
  const fallback: GiftData = { realm: "nuit", message: DEFAULT_MESSAGE.nuit, name: "", opened: false };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<GiftData>;
    const realm = REALMS.some((r) => r.id === parsed.realm) ? (parsed.realm as RealmId) : "nuit";
    return {
      realm,
      message: typeof parsed.message === "string" && parsed.message ? parsed.message : DEFAULT_MESSAGE[realm],
      name: typeof parsed.name === "string" ? parsed.name.slice(0, 32) : "",
      opened: parsed.opened === true,
    };
  } catch {
    return fallback;
  }
}

function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 7), a | 61) ^ a;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function spacedText(g: CanvasRenderingContext2D, text: string, cx: number, y: number, spacing: number) {
  const widths = [...text].map((ch) => g.measureText(ch).width);
  const total = widths.reduce((a, b) => a + b, 0) + spacing * (text.length - 1);
  let x = cx - total / 2;
  const prev = g.textAlign;
  g.textAlign = "left";
  [...text].forEach((ch, i) => {
    g.fillText(ch, x, y);
    x += widths[i] + spacing;
  });
  g.textAlign = prev;
}

function wrapText(g: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (g.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/** Dessine la carte complète (aperçu et PNG final utilisent exactement ce dessin). */
function drawGiftCard(g: CanvasRenderingContext2D, W: number, H: number, data: GiftData) {
  const realm = REALMS.find((r) => r.id === data.realm) ?? REALMS[0];
  const rand = mulberry(realm.seed * 1000 + 7);

  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, realm.bg[0]);
  bg.addColorStop(1, realm.bg[1]);
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);

  const glow = g.createRadialGradient(W / 2, H * 0.42, 40, W / 2, H * 0.42, W * 0.75);
  glow.addColorStop(0, "rgba(255,214,138,0.20)");
  glow.addColorStop(1, "rgba(255,214,138,0)");
  g.fillStyle = glow;
  g.fillRect(0, 0, W, H);

  // Motif propre à l'ambiance
  if (data.realm === "nuit") {
    for (let i = 0; i < 190; i++) {
      g.fillStyle = `rgba(255,244,220,${0.15 + rand() * 0.7})`;
      g.beginPath();
      g.arc(rand() * W, rand() * H * 0.75, 0.8 + rand() * 2.1, 0, 7);
      g.fill();
    }
    g.fillStyle = "rgba(255,233,184,0.9)";
    g.beginPath();
    g.arc(W * 0.8, H * 0.16, 42, 0, 7);
    g.fill();
    g.fillStyle = realm.bg[0];
    g.beginPath();
    g.arc(W * 0.83, H * 0.145, 36, 0, 7);
    g.fill();
  } else if (data.realm === "jardin") {
    const petalCols = ["#f7c8d8", "#f3ead8", "#ffb3a0", "#e8c97a"];
    for (let i = 0; i < 30; i++) {
      const x = rand() * W;
      const y = 60 + rand() * (H - 160);
      const r = 9 + rand() * 15;
      g.fillStyle = petalCols[Math.floor(rand() * petalCols.length)] + "cc";
      for (let p = 0; p < 5; p++) {
        const a = (p / 5) * Math.PI * 2 + rand() * 0.4;
        g.beginPath();
        g.ellipse(x + Math.cos(a) * r, y + Math.sin(a) * r, r * 0.62, r * 0.34, a, 0, 7);
        g.fill();
      }
      g.fillStyle = "#ffd98a";
      g.beginPath();
      g.arc(x, y, r * 0.32, 0, 7);
      g.fill();
    }
  } else if (data.realm === "ciel") {
    g.save();
    g.translate(W / 2, -H * 0.05);
    for (let i = -6; i <= 6; i++) {
      if (i % 2 === 0) continue;
      g.fillStyle = "rgba(255,217,138,0.055)";
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(i * W * 0.11 - 26, H * 0.62);
      g.lineTo(i * W * 0.11 + 26, H * 0.62);
      g.closePath();
      g.fill();
    }
    g.restore();
    for (let i = 0; i < 9; i++) {
      const x = rand() * W;
      const y = 80 + rand() * H * 0.5;
      g.fillStyle = "rgba(245,239,227,0.16)";
      for (let b = 0; b < 4; b++) {
        g.beginPath();
        g.ellipse(x + b * 52 - 70, y + (b % 2) * 14, 58 - b * 7, 24, 0, 0, 7);
        g.fill();
      }
    }
    for (let i = 0; i < 110; i++) {
      g.fillStyle = `rgba(255,244,220,${0.15 + rand() * 0.55})`;
      g.beginPath();
      g.arc(rand() * W, rand() * H * 0.55, 0.8 + rand() * 1.8, 0, 7);
      g.fill();
    }
  } else {
    const hues = ["#ffcf7a", "#f78fb3", "#8fd0ff", "#b8a6ff", "#ffb35c"];
    for (let b = 0; b < 6; b++) {
      const x = 140 + rand() * (W - 280);
      const y = 150 + rand() * H * 0.42;
      const col = hues[b % hues.length];
      g.strokeStyle = col;
      g.lineWidth = 4;
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2 + rand() * 0.2;
        const len = 46 + rand() * 52;
        g.beginPath();
        g.moveTo(x + Math.cos(a) * 10, y + Math.sin(a) * 10);
        g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
        g.stroke();
        g.fillStyle = col;
        g.beginPath();
        g.arc(x + Math.cos(a) * len, y + Math.sin(a) * len, 3.4, 0, 7);
        g.fill();
      }
    }
    for (let i = 0; i < 160; i++) {
      g.fillStyle = `rgba(255,207,122,${0.2 + rand() * 0.6})`;
      g.beginPath();
      g.arc(rand() * W, rand() * H, 0.8 + rand() * 2, 0, 7);
      g.fill();
    }
  }

  // Double cadre doré et losanges d'angle
  g.strokeStyle = "rgba(232,201,122,0.9)";
  g.lineWidth = 3;
  g.strokeRect(36, 36, W - 72, H - 72);
  g.strokeStyle = "rgba(232,201,122,0.4)";
  g.lineWidth = 1.5;
  g.strokeRect(54, 54, W - 108, H - 108);
  g.fillStyle = "#e8c97a";
  for (const [cx, cy] of [[36, 36], [W - 36, 36], [36, H - 36], [W - 36, H - 36]] as const) {
    g.save();
    g.translate(cx, cy);
    g.rotate(Math.PI / 4);
    g.fillRect(-7, -7, 14, 14);
    g.restore();
  }

  const cx = W / 2;
  g.textAlign = "center";
  g.fillStyle = "#f5efe3";
  g.font = '400 34px "Cinzel Decorative", Georgia, serif';
  spacedText(g, "AETHER", cx, 150, 14);

  g.fillStyle = realm.accent;
  g.font = '400 27px "Zen Kaku Gothic New", sans-serif';
  spacedText(g, realm.name.toUpperCase(), cx, 205, 8);

  const goldGrad = g.createLinearGradient(0, 260, 0, 400);
  goldGrad.addColorStop(0, "#f9ecc0");
  goldGrad.addColorStop(0.5, "#e8c97a");
  goldGrad.addColorStop(1, "#b98a3e");
  g.fillStyle = goldGrad;
  g.font = '400 118px "Great Vibes", cursive';
  g.fillText(realm.name, cx, 385);

  // Ornement central
  g.strokeStyle = "rgba(232,201,122,0.75)";
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(cx - 220, 445);
  g.lineTo(cx - 28, 445);
  g.moveTo(cx + 28, 445);
  g.lineTo(cx + 220, 445);
  g.stroke();
  g.save();
  g.translate(cx, 445);
  g.rotate(Math.PI / 4);
  g.fillStyle = "#e8c97a";
  g.fillRect(-9, -9, 18, 18);
  g.restore();

  // Le message, en belle typographie éditoriale
  g.font = 'italic 47px "Zen Antique", Georgia, serif';
  g.fillStyle = "#f5efe3";
  const lines = wrapText(g, data.message, W - 300);
  lines.forEach((line, i) => g.fillText(line, cx, 560 + i * 72));

  const afterMsg = 560 + lines.length * 72 + 40;
  g.fillStyle = goldGrad;
  if (data.name.trim()) {
    g.font = '400 72px "Great Vibes", cursive';
    g.fillText(`Pour ${data.name.trim()}`, cx, afterMsg + 46);
  }

  // Petit sapin emblème, au centre bas de la carte
  const treeCx = cx;
  const treeBase = H - 300;
  g.fillStyle = "#5a3a1e";
  g.fillRect(treeCx - 13, treeBase - 18, 26, 44);
  const tiers: [number, number][] = [[150, 120], [118, 104], [84, 96]];
  tiers.forEach(([halfW, hh], i) => {
    const topY = treeBase - 34 - hh * (tiers.length - i) + i * 52;
    g.fillStyle = ["#0b5b3e", "#0d6b48", "#12805a"][i];
    g.beginPath();
    g.moveTo(treeCx - halfW, topY + hh);
    g.lineTo(treeCx + halfW, topY + hh);
    g.lineTo(treeCx, topY);
    g.closePath();
    g.fill();
    g.fillStyle = "#ffd98a";
    for (let b = 0; b < 9; b++) {
      const bx = treeCx + (rand() - 0.5) * halfW * 1.5;
      const by = topY + hh * (0.35 + rand() * 0.55);
      g.beginPath();
      g.arc(bx, by, 5.5, 0, 7);
      g.fill();
    }
  });
  const starY = treeBase - 34 - 96 * 3 + 2 * 52 - 18;
  g.fillStyle = "#ffd98a";
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const r = i % 2 ? 11 : 26;
    const px = treeCx + Math.cos(a) * r;
    const py = starY + Math.sin(a) * r;
    if (i === 0) g.moveTo(px, py);
    else g.lineTo(px, py);
  }
  g.closePath();
  g.fill();

  g.fillStyle = "rgba(245,239,227,0.85)";
  g.font = '400 27px "Zen Kaku Gothic New", sans-serif';
  spacedText(g, "LA MAGIE DE NOËL PREND VIE", cx, H - 118, 5);
}

async function fontsReady() {
  try {
    await Promise.all([
      document.fonts.load('118px "Great Vibes"'),
      document.fonts.load('400 34px "Cinzel Decorative"'),
      document.fonts.load('italic 47px "Zen Antique"'),
    ]);
  } catch {
    /* les polices de secours prennent le relais */
  }
}

export function GiftCard({ open, onClose, onOpen3D, onRelease3D, onCloseKeepCamera, onSecret }: Props) {
  const [data, setData] = useState<GiftData>(loadGift);
  const [opening, setOpening] = useState(false);
  const [status, setStatus] = useState("");
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const timerRef = useRef<number | null>(null);
  const secretTimer = useRef<number | null>(null);
  const [secretStage, setSecretStage] = useState(0);

  const save = (next: GiftData) => {
    setData(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      /* stockage indisponible : le cadeau reste valable le temps de la visite */
    }
  };

  useEffect(() => {
    if (open && data.opened && canvasRef.current) {
      const g = canvasRef.current.getContext("2d");
      if (g) drawGiftCard(g, canvasRef.current.width, canvasRef.current.height, data);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, data.opened, data.realm, data.message, data.name]);

  useEffect(() => {
    if (!open) return;
    document.documentElement.classList.add("gift-open");
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.documentElement.classList.remove("gift-open");
      window.removeEventListener("keydown", onKey);
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const close = () => {
    if (secretTimer.current) window.clearTimeout(secretTimer.current);
    setSecretStage(0);
    if (timerRef.current) window.clearTimeout(timerRef.current);
    setOpening(false);
    onRelease3D?.();
    onClose();
  };

  const chooseRealm = (id: RealmId) => {
    save({ ...data, realm: id, message: DEFAULT_MESSAGE[id] });
  };

  const openCoffret = () => {
    if (opening || data.opened) return;
    setOpening(true);
    setStatus("");
    onOpen3D?.();
    timerRef.current = window.setTimeout(() => {
      save({ ...data, opened: true });
      setOpening(false);
      // Avec la 3D : l'interface s'efface, la caméra regarde le coffret s'ouvrir
      if (onOpen3D && onCloseKeepCamera) onCloseKeepCamera();
    }, 980);
  };

  const renderFresh = async () => {
    await fontsReady();
    const canvas = canvasRef.current;
    if (canvas) {
      const g = canvas.getContext("2d");
      if (g) drawGiftCard(g, canvas.width, canvas.height, data);
    }
  };

  const openSecret = () => {
    if (secretStage !== 0 || !onSecret) return;
    setSecretStage(1);
    secretTimer.current = window.setTimeout(() => {
      setSecretStage(0);
      onSecret();
    }, 1250);
  };

  const canvasBlob = () =>
    new Promise<Blob | null>((resolve) => {
      canvasRef.current?.toBlob((b) => resolve(b), "image/png");
    });

  const download = async () => {
    await renderFresh();
    const blob = await canvasBlob();
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `aether-carte-${data.realm}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    setStatus("Ta carte est téléchargée — garde-la précieusement.");
  };

  const share = async () => {
    await renderFresh();
    const blob = await canvasBlob();
    const text = `${data.message} — Mon cadeau AETHER`;
    try {
      if (blob) {
        const file = new File([blob], `aether-carte-${data.realm}.png`, { type: "image/png" });
        const nav = navigator as Navigator & { canShare?: (d: { files?: File[] }) => boolean };
        if (nav.canShare?.({ files: [file] }) && navigator.share) {
          await navigator.share({ files: [file], title: "Mon cadeau AETHER", text });
          setStatus("Carte partagée avec le sourire.");
          return;
        }
      }
      if (navigator.share) {
        await navigator.share({ title: "Mon cadeau AETHER", text });
        setStatus("Message partagé.");
        return;
      }
      throw new Error("no-share");
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      await download();
      try {
        await navigator.clipboard.writeText(text);
        setStatus("Carte téléchargée et message copié, prêt à partager.");
      } catch {
        setStatus("Carte téléchargée — copie le message pour le partager.");
      }
    }
  };

  if (!open) return null;

  const selected = REALMS.find((r) => r.id === data.realm) ?? REALMS[0];
  const revealed = data.opened;

  return (
    <div className="fixed inset-0 z-[60]" role="dialog" aria-modal="true" aria-label="Mon cadeau">
      <div aria-hidden className="absolute inset-0 bg-black/70 backdrop-blur-sm" />
      <div className="absolute inset-0 overflow-y-auto overscroll-contain">
        <div
          className="flex min-h-full items-end justify-center p-3 sm:items-center sm:p-6"
          onClick={(e) => {
            if (e.target === e.currentTarget) close();
          }}
        >
          <div className="gift-panel relative w-full max-w-4xl rounded-[26px] p-5 pt-6 pb-[max(1.4rem,env(safe-area-inset-bottom))] sm:p-8 sm:pb-8">
            <div className="grid gap-6 md:grid-cols-[minmax(0,320px)_minmax(0,1fr)] lg:gap-9">
              <div className="min-w-0">
                <div className="mx-auto w-full max-w-[252px] sm:max-w-[300px] md:max-w-[320px]">
                  {revealed ? (
                    <canvas
                      ref={canvasRef}
                      width={1200}
                      height={1600}
                      className="fade-in block h-auto w-full rounded-[18px] shadow-[0_24px_60px_rgb(0_0_0/0.55)] ring-1 ring-gold/40"
                      role="img"
                      aria-label={`Carte cadeau AETHER — ${selected.name}`}
                    />
                  ) : (
                    <div
                      aria-hidden
                      className={`relative aspect-[3/4] w-full overflow-hidden rounded-[18px] shadow-[0_24px_60px_rgb(0_0_0/0.55)] ring-1 ring-gold/40 ${opening ? "gift-opening" : ""}`}
                      style={{ background: "linear-gradient(160deg,#0b6b4a,#04301f 65%,#06281c)" }}
                    >
                      <div className={`gift-lid absolute inset-x-0 top-0 h-[18%] bg-[#07503a] shadow-[0_10px_24px_rgb(0_0_0/0.35)] ring-1 ring-gold/60 ${opening ? "gift-lid-open" : ""}`} />
                      <div className="absolute top-0 bottom-0 left-1/2 w-[13%] -translate-x-1/2 bg-gradient-to-b from-[#f3d894] via-[#c9a86a] to-[#8a6d2f]" />
                      <div className="absolute top-[9%] right-0 bottom-0 left-0 h-[13%] bg-gradient-to-r from-transparent via-[#e8c97a66] to-transparent" />
                      <svg viewBox="0 0 120 70" className="absolute top-[2%] left-1/2 h-14 w-24 -translate-x-1/2 sm:h-16 sm:w-28" fill="none" stroke="#e8c97a" strokeWidth="5" aria-hidden>
                        <ellipse cx="38" cy="35" rx="26" ry="14" transform="rotate(-24 38 35)" />
                        <ellipse cx="82" cy="35" rx="26" ry="14" transform="rotate(24 82 35)" />
                        <circle cx="60" cy="38" r="7" fill="#e8c97a" stroke="none" />
                      </svg>
                      <span className="absolute inset-x-0 bottom-[10%] text-center font-script text-3xl text-[#f3d894] sm:text-4xl">pour toi</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="min-w-0">
                <div className="pr-12 md:pr-0">
                  <p className="text-[0.62rem] font-semibold tracking-[0.24em] text-gold uppercase sm:text-[0.68rem] sm:tracking-[0.34em]">
                    Le cadeau de chaque visiteur
                  </p>
                  <h2 className="mt-2 font-display text-[clamp(1.7rem,6vw,2.5rem)] leading-tight text-ivory">Mon cadeau</h2>
                  <p className="mt-2 max-w-[46ch] text-[0.95rem] leading-relaxed text-ivory/80 sm:text-[0.98rem]">
                    Choisis l'une des quatre cartes, ajoute ton prénom si tu le souhaites, puis ouvre le coffret pour la découvrir.
                  </p>
                </div>

                <p className="mt-7 text-[0.72rem] font-semibold tracking-[0.18em] text-gold/85 uppercase">L'univers de ta carte</p>
                <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-2" role="group" aria-label="Choisir une carte">
                  {REALMS.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      data-ui
                      aria-pressed={data.realm === r.id}
                      onClick={() => chooseRealm(r.id)}
                      className="group text-center"
                    >
                      <span
                        className={`relative block h-14 overflow-hidden rounded-2xl ring-1 transition sm:h-12 ${data.realm === r.id ? "ring-2 ring-gold" : "ring-ivory/25 group-hover:ring-gold/60"}`}
                        style={{ background: r.gradient }}
                      >
                        <span className="mx-auto mt-4 block h-2 w-2 rotate-45 bg-gold sm:mt-3" />
                        {data.realm === r.id && (
                          <span className="absolute top-1.5 right-1.5 flex h-4.5 w-4.5 items-center justify-center rounded-full bg-gold text-[#171208]">
                            <svg viewBox="0 0 20 20" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                              <path d="M4.5 10.5l3.5 3.5 7.5-8" />
                            </svg>
                          </span>
                        )}
                      </span>
                      <span className={`mt-1.5 block text-[0.72rem] leading-tight font-semibold tracking-wide sm:text-[0.68rem] ${data.realm === r.id ? "text-gold" : "text-ivory/75"}`}>
                        {r.name}
                      </span>
                    </button>
                  ))}
                </div>
                <p className="mt-2.5 min-h-[2.4em] text-[0.85rem] leading-snug text-ivory/65">{selected.desc}</p>

                <label className="mt-6 block text-[0.72rem] font-semibold tracking-[0.18em] text-gold/85 uppercase" htmlFor="gift-message">
                  Message de la carte
                </label>
                <select
                  id="gift-message"
                  value={data.message}
                  onChange={(e) => save({ ...data, message: e.target.value })}
                  className="mt-2 w-full rounded-2xl bg-black/30 px-4 py-3 text-base text-ivory ring-1 ring-ivory/15 outline-none transition focus:ring-2 focus:ring-gold"
                >
                  {MESSAGES.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>

                <label className="mt-6 block text-[0.72rem] font-semibold tracking-[0.18em] text-gold/85 uppercase" htmlFor="gift-name">
                  Ton prénom <span className="font-normal tracking-normal normal-case text-ivory/55">(facultatif)</span>
                </label>
                <input
                  id="gift-name"
                  value={data.name}
                  maxLength={32}
                  onChange={(e) => save({ ...data, name: e.target.value })}
                  placeholder="Ex. Léa"
                  autoComplete="off"
                  className="mt-2 w-full rounded-2xl bg-black/30 px-4 py-3 text-base text-ivory ring-1 ring-ivory/15 outline-none transition placeholder:text-ivory/35 focus:ring-2 focus:ring-gold"
                />

                <div className="mt-7 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
                  {!revealed && (
                    <button type="button" data-ui onClick={openCoffret} disabled={opening} className="btn-gold w-full justify-center disabled:opacity-70 sm:w-auto">
                      <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                        <rect x="3" y="8" width="14" height="9.5" rx="1.4" />
                        <path d="M2.6 8h14.8M10 8v9.5" />
                        <path d="M10 8C8.2 8 5.4 7.3 5.4 5.2c0-1.5 1.4-2.3 2.6-1.6C11.8 3.5 14.6 3.7 14.6 5.2c0 1.8-2.8 2.8-4.6 2.8z" />
                      </svg>
                      {opening ? "Le coffret s'ouvre…" : "Ouvrir le coffret"}
                    </button>
                  )}
                  <button type="button" data-ui onClick={download} disabled={!revealed} className="btn-glass w-full justify-center disabled:opacity-45 sm:w-auto">
                    <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                      <path d="M10 3v8m0 0L6.8 7.8M10 11l3.2-3.2M3.5 15.5h13" />
                    </svg>
                    Télécharger mon cadeau
                  </button>
                  <button type="button" data-ui onClick={share} disabled={!revealed} className="btn-glass w-full justify-center disabled:opacity-45 sm:w-auto">
                    <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                      <circle cx="6" cy="10" r="2.4" />
                      <circle cx="15.5" cy="4.8" r="2.4" />
                      <circle cx="15.5" cy="15.2" r="2.4" />
                      <path d="M8.1 8.9l5.2-2.7M8.1 11.1l5.2 2.7" />
                    </svg>
                    Partager mon cadeau
                  </button>
                </div>
                {onOpen3D && !revealed && (
                  <p className="mt-3 text-xs leading-relaxed text-ivory/55">
                    En l'ouvrant, la caméra se rapprochera du coffret devant le sapin — rouvre « Mon cadeau » ensuite pour télécharger ta carte.
                  </p>
                )}
                <p aria-live="polite" className="mt-3 min-h-[1.4em] text-sm text-gold/90">
                  {status}
                </p>

                {revealed && onSecret && (
                  <div className="mt-6 border-t border-gold/20 pt-6">
                    <div className="flex flex-col items-center">
                      <button
                        type="button"
                        data-ui
                        onClick={openSecret}
                        aria-label="Une dernière surprise t'attend"
                        className="group relative h-24 w-full max-w-sm overflow-hidden rounded-2xl shadow-[0_18px_44px_rgb(0_0_0/0.5)] ring-1 ring-gold/70 transition-transform duration-300 hover:scale-[1.02] sm:h-28"
                        style={{ background: "linear-gradient(150deg,#70172a,#420b1a 75%)" }}
                      >
                        <span aria-hidden className="absolute inset-x-0 top-0 h-[52%] bg-[#8e1f38]/85 [clip-path:polygon(0_0,100%_0,50%_100%)]" />
                        <span aria-hidden className="absolute inset-x-0 bottom-0 h-px bg-gold/70" />
                        {secretStage === 1 &&
                          [18, 32, 46, 58, 68, 78].map((left, i) => (
                            <span key={i} aria-hidden className="secret-spark" style={{ left: `${left}%`, top: "46%", animationDelay: `${i * 0.09}s` }} />
                          ))}
                        <span
                          aria-hidden
                          className={`secret-seal absolute top-[42%] left-1/2 flex h-11 w-11 items-center justify-center rounded-full font-script text-[1.35rem] text-[#f3d894] ring-2 ring-[#d8b77a] ${secretStage === 1 ? "secret-seal-broken" : ""}`}
                          style={{ background: "radial-gradient(circle at 35% 30%, #c2183f, #70172a 72%)" }}
                        >
                          A
                        </span>
                      </button>
                      <p className="mt-3 font-script text-2xl text-[#f3d894] sm:text-3xl">Une dernière surprise t'attend…</p>
                    </div>
                  </div>
                )}

                <p className="mt-6 border-t border-ivory/10 pt-4 text-[0.72rem] leading-relaxed text-ivory/50">
                  Ton cadeau est gardé dans ce navigateur : rouvre-le et retélécharge-le quand tu veux. Rien n'est envoyé sur un serveur.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
      <button
        type="button"
        data-ui
        onClick={close}
        aria-label="Fermer"
        className="btn-round absolute top-[max(0.75rem,env(safe-area-inset-top))] right-3 z-10 sm:top-5 sm:right-5"
      >
        <svg viewBox="0 0 20 20" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
          <path d="M5 5l10 10M15 5L5 15" />
        </svg>
      </button>
    </div>
  );
}
