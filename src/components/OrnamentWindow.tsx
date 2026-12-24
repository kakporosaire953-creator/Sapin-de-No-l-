import { useEffect, useLayoutEffect, useRef } from "react";
import { FAMILIES, familyInfo, type Family } from "../story/content";

/**
 * Carte de déplacement calculée depuis la forme réelle du panneau : l'image derrière
 * se courbe près des bords comme dans un verre épais, et reste intacte au centre.
 */
function lensMap(w: number, h: number, radius: number, bevel: number) {
  const s = 0.5;
  const W = Math.max(2, Math.round(w * s));
  const H = Math.max(2, Math.round(h * s));
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  const img = g.createImageData(W, H);
  const sdf = (x: number, y: number) => {
    const qx = Math.abs(x - w / 2) - w / 2 + radius;
    const qy = Math.abs(y - h / 2) - h / 2 + radius;
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - radius;
  };
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const x = i / s;
      const y = j / s;
      const d = -sdf(x, y);
      const k = Math.pow(Math.max(0, 1 - d / bevel), 2.2);
      const nx = sdf(x + 1, y) - sdf(x - 1, y);
      const ny = sdf(x, y + 1) - sdf(x, y - 1);
      const p = (j * W + i) * 4;
      img.data[p] = 128 - nx * 0.5 * k * 127;
      img.data[p + 1] = 128 - ny * 0.5 * k * 127;
      img.data[p + 2] = 128;
      img.data[p + 3] = 255;
    }
  g.putImageData(img, 0, 0);
  return c.toDataURL();
}

const canRefract = typeof navigator !== "undefined" && "userAgentData" in navigator;

interface Props {
  family: Family;
  onNavigate: (f: Family) => void;
  onClose: () => void;
}

export function OrnamentWindow({ family, onNavigate, onClose }: Props) {
  const panel = useRef<HTMLDivElement>(null);
  const image = useRef<SVGFEImageElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const info = familyInfo(family);
  const i = FAMILIES.indexOf(info);
  const go = (d: number) => onNavigate(FAMILIES[(i + d + FAMILIES.length) % FAMILIES.length].id);

  useLayoutEffect(() => {
    const el = panel.current;
    if (!el || !canRefract) return;
    const update = () => {
      const { offsetWidth: w, offsetHeight: h } = el;
      const img = image.current;
      if (!img || !w || !h) return;
      img.setAttribute("href", lensMap(w, h, 30, 46));
      img.setAttribute("width", String(w));
      img.setAttribute("height", String(h));
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    close.current?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);

  return (
    <>
      <svg aria-hidden className="absolute h-0 w-0">
        <filter id="verre" x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
          <feImage ref={image} result="carte" x="0" y="0" preserveAspectRatio="none" />
          <feGaussianBlur in="SourceGraphic" stdDeviation="5" result="flou" />
          <feDisplacementMap in="flou" in2="carte" scale="74" xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </svg>
      <div
        ref={panel}
        data-ui
        role="dialog"
        aria-labelledby="ornement-nom"
        className={`glass-window pointer-events-auto fixed inset-x-3 bottom-3 z-30 rounded-[30px] p-6 md:inset-x-auto md:right-[8vw] md:bottom-auto md:top-1/2 md:w-[24rem] md:p-8 ${canRefract ? "glass-lens" : ""}`}
      >
        <div key={family} className="fade-in" aria-live="polite">
          <h3 id="ornement-nom" className="font-display text-[1.75rem] leading-tight text-ivory md:text-[2.1rem]">
            {info.name}
          </h3>
          <p className={`mt-1 text-[0.95rem] ${info.world === "Univers code" ? "text-frost" : "text-ember"}`}>{info.world}</p>
          <p className="mt-4 text-[1rem] leading-relaxed text-ivory/90 md:mt-5">{info.text}</p>
          <p className="mt-3 text-[0.95rem] leading-relaxed text-ivory/70">{info.detail}</p>
        </div>
        <div className="mt-5 flex items-center gap-2 md:mt-7">
          <button ref={close} type="button" onClick={onClose} className="btn-gold flex-1">
            Revenir au sapin
          </button>
          <button type="button" onClick={() => go(-1)} aria-label="Ornement précédent" className="btn-round">
            <Arrow className="rotate-180" />
          </button>
          <button type="button" onClick={() => go(1)} aria-label="Ornement suivant" className="btn-round">
            <Arrow />
          </button>
        </div>
      </div>
    </>
  );
}

function Arrow({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" className={`h-5 w-5 ${className}`} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M4 10h12M11 5l5 5-5 5" />
    </svg>
  );
}
