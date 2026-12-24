import { useEffect, useRef } from "react";
import { rng } from "../three/tree";
import { FAMILIES } from "../story/content";

/** Sans WebGL : un sapin dessiné aiguille par aiguille sur un canvas 2D, et le récit en lecture simple. */
export function Fallback({ onGift, onGarden }: { onGift?: () => void; onGarden?: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const draw = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const W = c.clientWidth;
      const H = c.clientHeight;
      c.width = W * dpr;
      c.height = H * dpr;
      const g = c.getContext("2d");
      if (!g) return;
      g.scale(dpr, dpr);
      const rand = rng(24);
      const cx = W / 2;
      const top = H * 0.2;
      const bottom = H * 0.88;
      const R = Math.min(W * 0.42, H * 0.3);
      const glow = g.createRadialGradient(cx, H * 0.55, 10, cx, H * 0.55, H * 0.6);
      glow.addColorStop(0, "rgba(120,86,34,0.28)");
      glow.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = glow;
      g.fillRect(0, 0, W, H);
      for (let i = 0; i < 130; i++) {
        g.fillStyle = `rgba(255,244,220,${0.1 + rand() * 0.5})`;
        g.beginPath();
        g.arc(rand() * W, rand() * H, 0.4 + rand() * 1.3, 0, 7);
        g.fill();
      }
      g.fillStyle = "#3a2817";
      g.fillRect(cx - 7, bottom - 24, 14, 60);
      // De l'arrière vers l'avant, du bas vers le haut
      const lights: [number, number, number][] = [];
      for (let l = 0; l < 24; l++) {
        const t = 1 - l / 24;
        const y = top + (bottom - top) * t;
        const w = R * Math.pow(t, 0.95);
        const n = Math.round(8 + t * 18);
        for (let b = 0; b < n; b++) {
          const f = (b / (n - 1)) * 2 - 1;
          const ex = cx + f * w * (0.86 + rand() * 0.22);
          const ey = y + (1 - f * f) * 26 * t + rand() * 8;
          const bx = cx + f * w * 0.1;
          const by = y - 30 * t;
          for (let k = 0; k < 24; k++) {
            const u = k / 24;
            const px = bx + (ex - bx) * u;
            const py = by + (ey - by) * u + u * u * 5;
            for (const s of [-1, 1]) {
              const a = Math.atan2(ey - by, ex - bx) + s * (0.75 - u * 0.3) + (rand() - 0.5) * 0.4;
              const len = 5 + 7 * t * (1 - u * 0.4);
              g.strokeStyle = `hsl(${150 + rand() * 12} ${46 + rand() * 18}% ${7 + u * 17 + rand() * 6}%)`;
              g.lineWidth = 1.1;
              g.beginPath();
              g.moveTo(px, py);
              g.lineTo(px + Math.cos(a) * len, py + Math.sin(a) * len);
              g.stroke();
            }
          }
          if (rand() < 0.5) lights.push([ex, ey, rand()]);
        }
      }
      g.globalCompositeOperation = "lighter";
      for (const [x, y, r] of lights) {
        const rad = 7 + r * 9;
        const h = g.createRadialGradient(x, y, 0, x, y, rad);
        h.addColorStop(0, r > 0.93 ? "rgba(140,210,255,0.95)" : "rgba(255,226,166,0.95)");
        h.addColorStop(0.2, "rgba(255,180,80,0.4)");
        h.addColorStop(1, "rgba(255,150,40,0)");
        g.fillStyle = h;
        g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
      }
      const star = g.createRadialGradient(cx, top + 12, 0, cx, top + 12, 110);
      star.addColorStop(0, "rgba(255,240,205,0.95)");
      star.addColorStop(0.12, "rgba(255,196,96,0.42)");
      star.addColorStop(1, "rgba(255,170,60,0)");
      g.fillStyle = star;
      g.fillRect(cx - 110, top - 98, 220, 220);
      g.globalCompositeOperation = "source-over";
      g.fillStyle = "#ffe6b0";
      g.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
        const r = i % 2 ? 10 : 25;
        g.lineTo(cx + Math.cos(a) * r, top + 12 + Math.sin(a) * r);
      }
      g.fill();
    };
    draw();
    window.addEventListener("resize", draw);
    return () => window.removeEventListener("resize", draw);
  }, []);

  return (
    <main className="mx-auto grid min-h-svh max-w-6xl items-start gap-8 px-6 py-12 text-ivory md:grid-cols-2">
      <canvas ref={ref} role="img" aria-label="Sapin de Noël illuminé, coiffé d'une étoile dorée" className="h-[72svh] w-full md:sticky md:top-[5svh] md:h-[90svh] md:self-start" />
      <div>
        <h1 className="font-display text-[clamp(3.4rem,9vw,7rem)] leading-none">AETHER</h1>
        <p className="mt-4 text-xl">La magie de Noël prend vie.</p>
        <p className="mt-6 max-w-[52ch] leading-relaxed text-ivory/80">
          Votre navigateur n'affiche pas la 3D (WebGL&nbsp;2). Voici le sapin en version dessinée, avec les ornements qui l'habitent. Pour
          la version animée, activez l'accélération graphique ou ouvrez cette page dans un navigateur récent.
        </p>
        <dl className="mt-8 space-y-4">
          {FAMILIES.map((f) => (
            <div key={f.id}>
              <dt className="font-display text-xl text-ember">{f.name}</dt>
              <dd className="mt-1 max-w-[56ch] leading-relaxed text-ivory/80">{f.text}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-10 text-lg text-ivory/85">Avant de partir, un cadeau t'attend — même sans 3D.</p>
        <button type="button" onClick={onGift} className="btn-gold mt-4">
          Mon cadeau
        </button>
        {onGarden && (
          <div className="mt-8">
            <button type="button" onClick={onGarden} className="btn-glass">
              Une dernière surprise…
            </button>
          </div>
        )}
      </div>
    </main>
  );
}
