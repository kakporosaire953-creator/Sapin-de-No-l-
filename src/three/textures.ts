import * as THREE from "three";
import { rng } from "./tree";

const CODE = '"M PLUS 1 Code", ui-monospace, monospace';
const GOLD = "#f4cf86";
const IVORY = "#fff4dc";
const CYAN = "#7fd4ff";
const VIOLET = "#bd9bff";
const EMERALD = "#4fd39a";

export type Rect = [number, number, number, number]; // u, v, largeur, hauteur

function canvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return { c, g: c.getContext("2d")! };
}

function finish(c: HTMLCanvasElement, aniso = 8) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

type G = CanvasRenderingContext2D;

function glowText(g: G, text: string, x: number, y: number, size: number, color: string, weight = 600) {
  g.font = `${weight} ${size}px ${CODE}`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.shadowColor = color;
  g.shadowBlur = size * 0.07;
  g.fillStyle = color;
  g.fillText(text, x, y);
  g.shadowBlur = 0;
  g.fillStyle = IVORY;
  g.globalAlpha = 0.28;
  g.fillText(text, x, y);
  g.globalAlpha = 1;
}

function sparkle(g: G, x: number, y: number, r: number, color: string, waist = 0.12) {
  g.fillStyle = color;
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
    const rr = i % 2 === 0 ? r : r * waist * 1.8;
    g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  g.closePath();
  g.fill();
}

function flake(g: G, x: number, y: number, r: number, color: string, lw: number) {
  g.strokeStyle = color;
  g.lineWidth = lw;
  g.lineCap = "round";
  for (let i = 0; i < 6; i++) {
    g.save();
    g.translate(x, y);
    g.rotate((i * Math.PI) / 3);
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(0, -r);
    for (const s of [0.45, 0.72]) {
      g.moveTo(0, -r * s);
      g.lineTo(r * 0.24, -r * (s + 0.2));
      g.moveTo(0, -r * s);
      g.lineTo(-r * 0.24, -r * (s + 0.2));
    }
    g.stroke();
    g.restore();
  }
}

/** Emblèmes originaux : grammaire des blasons japonais, vocabulaire de circuits. */
function crest(g: G, x: number, y: number, r: number, kind: number) {
  g.save();
  g.translate(x, y);
  g.lineCap = "round";
  g.lineJoin = "round";
  g.strokeStyle = GOLD;
  g.fillStyle = GOLD;
  g.lineWidth = r * 0.045;
  g.beginPath();
  g.arc(0, 0, r, 0, Math.PI * 2);
  g.stroke();
  g.lineWidth = r * 0.02;
  g.beginPath();
  g.arc(0, 0, r * 0.88, 0, Math.PI * 2);
  g.stroke();
  if (kind === 0) {
    // Sapin-circuit
    g.lineWidth = r * 0.075;
    for (let i = 0; i < 3; i++) {
      const w = r * (0.26 + i * 0.17);
      const yy = -r * 0.3 + i * r * 0.3;
      g.beginPath();
      g.moveTo(-w, yy + w * 0.55);
      g.lineTo(0, yy - w * 0.2);
      g.lineTo(w, yy + w * 0.55);
      g.stroke();
      for (const s of [-1, 1]) {
        g.beginPath();
        g.arc(s * w, yy + w * 0.55, r * 0.065, 0, Math.PI * 2);
        g.fill();
      }
    }
    g.beginPath();
    g.moveTo(0, -r * 0.35);
    g.lineTo(0, r * 0.68);
    g.stroke();
    sparkle(g, 0, -r * 0.58, r * 0.2, IVORY);
  } else if (kind === 1) {
    // Fleur à cinq pétales et noyau de processeur
    for (let i = 0; i < 5; i++) {
      g.save();
      g.rotate((i / 5) * Math.PI * 2);
      g.beginPath();
      g.moveTo(0, -r * 0.18);
      g.bezierCurveTo(-r * 0.42, -r * 0.42, -r * 0.24, -r * 0.8, -r * 0.08, -r * 0.76);
      g.lineTo(0, -r * 0.66);
      g.lineTo(r * 0.08, -r * 0.76);
      g.bezierCurveTo(r * 0.24, -r * 0.8, r * 0.42, -r * 0.42, 0, -r * 0.18);
      g.lineWidth = r * 0.05;
      g.stroke();
      g.restore();
    }
    g.fillStyle = IVORY;
    g.fillRect(-r * 0.11, -r * 0.11, r * 0.22, r * 0.22);
  } else if (kind === 2) {
    // Lune et navette
    g.beginPath();
    g.arc(0, 0, r * 0.6, 0.35 * Math.PI, 1.55 * Math.PI);
    g.arc(r * 0.24, -r * 0.1, r * 0.5, 1.42 * Math.PI, 0.45 * Math.PI, true);
    g.closePath();
    g.fill();
    sparkle(g, r * 0.32, -r * 0.08, r * 0.34, IVORY);
    g.lineWidth = r * 0.04;
    g.strokeStyle = CYAN;
    g.beginPath();
    g.ellipse(0, 0, r * 0.72, r * 0.2, -0.45, 0, Math.PI * 2);
    g.stroke();
  } else {
    // Vagues et soleil d'interface
    g.lineWidth = r * 0.05;
    for (let row = 0; row < 3; row++)
      for (let i = -2; i <= 2; i++) {
        const cx = i * r * 0.36 + (row % 2) * r * 0.18;
        const cy = r * 0.25 + row * r * 0.18;
        if (Math.hypot(cx, cy) > r * 0.7) continue;
        for (const rr of [0.18, 0.1]) {
          g.beginPath();
          g.arc(cx, cy, r * rr, Math.PI, 0);
          g.stroke();
        }
      }
    g.fillStyle = IVORY;
    g.beginPath();
    g.arc(0, -r * 0.24, r * 0.26, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}

const TERMINALS: [string, string][][] = [
  [
    ["sapin.tsx", GOLD],
    ["function Sapin() {", IVORY],
    ["  const [joie,", IVORY],
    ["    offrir] =", IVORY],
    ["    useState(∞);", EMERALD],
    ["  return <Étoile", CYAN],
    ["    éclat={joie} />", CYAN],
    ["}", IVORY],
  ],
  [
    ["terminal", GOLD],
    ["$ git add étoiles", IVORY],
    ["$ git commit", IVORY],
    ['  -m "de la joie"', EMERALD],
    ["$ git push noël", IVORY],
    ["✓ 24 étoiles", EMERALD],
    ["  livrés à minuit", EMERALD],
    ["$ ▍", GOLD],
  ],
  [
    ["neige.glsl", GOLD],
    ["void main() {", IVORY],
    ["  float n = bruit(", IVORY],
    ["    p + temps);", IVORY],
    ["  neige = mix(", CYAN],
    ["    nuit, ivoire,", VIOLET],
    ["    n);", CYAN],
    ["}", IVORY],
  ],
  [
    ["minuit.py", GOLD],
    ["async def noël():", IVORY],
    ["  await minuit()", CYAN],
    ["  for vœu in ciel:", IVORY],
    ["    exaucer(vœu)", EMERALD],
    ["", IVORY],
    ["noël()", VIOLET],
    ["# la magie opère", GOLD],
  ],
];

function terminal(g: G, x: number, y: number, s: number, lines: [string, string][], panel: boolean) {
  g.save();
  g.translate(x, y);
  const r = 26;
  g.beginPath();
  g.roundRect(8, 8, s - 16, s - 16, r);
  g.fillStyle = panel ? "rgba(20,60,60,0.16)" : "rgba(4,16,15,1)";
  g.fill();
  g.lineWidth = panel ? 3 : 7;
  g.strokeStyle = panel ? "rgba(244,207,134,0.75)" : GOLD;
  g.stroke();
  g.textBaseline = "middle";
  g.textAlign = "left";
  lines.forEach(([t, col], i) => {
    const yy = 52 + i * 57;
    if (i === 0) {
      g.font = `600 30px ${CODE}`;
      g.fillStyle = col;
      g.fillText(t, 104, yy);
      [GOLD, EMERALD, CYAN].forEach((c, k) => {
        g.fillStyle = c;
        g.beginPath();
        g.arc(38 + k * 21, yy, 6.5, 0, Math.PI * 2);
        g.fill();
      });
      g.fillStyle = "rgba(244,207,134,0.35)";
      g.fillRect(24, 82, s - 48, 2);
    } else {
      g.font = `500 39px ${CODE}`;
      g.fillStyle = col;
      g.shadowColor = col;
      g.shadowBlur = 6;
      g.fillText(t, 30, yy + 8);
      g.shadowBlur = 0;
    }
  });
  g.restore();
}

function hudGauge(g: G, x: number, y: number, s: number) {
  g.save();
  g.translate(x, y);
  g.strokeStyle = GOLD;
  g.lineWidth = 3;
  g.beginPath();
  g.arc(s / 2, s / 2, s * 0.38, 0, Math.PI * 2);
  g.stroke();
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2;
    const r0 = s * 0.4;
    const r1 = s * (i % 6 === 0 ? 0.45 : 0.42);
    g.beginPath();
    g.moveTo(s / 2 + Math.cos(a) * r0, s / 2 + Math.sin(a) * r0);
    g.lineTo(s / 2 + Math.cos(a) * r1, s / 2 + Math.sin(a) * r1);
    g.stroke();
  }
  g.lineWidth = 15;
  g.strokeStyle = CYAN;
  g.beginPath();
  g.arc(s / 2, s / 2, s * 0.33, -Math.PI / 2, Math.PI * 1.2);
  g.stroke();
  flake(g, s / 2, s / 2, s * 0.21, IVORY, 6);
  g.restore();
}

function hudStatus(g: G, x: number, y: number, s: number) {
  g.save();
  g.translate(x, y);
  g.strokeStyle = GOLD;
  g.lineWidth = 3;
  const m = 26;
  const c = 58;
  g.beginPath();
  g.moveTo(m + c, m);
  g.lineTo(s - m, m);
  g.lineTo(s - m, s - m - c);
  g.lineTo(s - m - c, s - m);
  g.lineTo(m, s - m);
  g.lineTo(m, m + c);
  g.closePath();
  g.fillStyle = "rgba(30,20,60,0.18)";
  g.fill();
  g.stroke();
  g.textAlign = "left";
  g.textBaseline = "middle";
  g.font = `600 42px ${CODE}`;
  g.fillStyle = IVORY;
  g.fillText("Niveau 25", 92, 92);
  const rows: [string, number, string][] = [
    ["Lumière", 0.94, GOLD],
    ["Neige", 0.68, CYAN],
    ["Magie", 1, VIOLET],
  ];
  rows.forEach(([label, v, col], i) => {
    const yy = 176 + i * 92;
    g.font = `500 33px ${CODE}`;
    g.fillStyle = IVORY;
    g.fillText(label, 62, yy);
    for (let k = 0; k < 14; k++) {
      g.fillStyle = k / 14 < v ? col : "rgba(255,255,255,0.14)";
      g.beginPath();
      g.moveTo(66 + k * 27, yy + 26);
      g.lineTo(87 + k * 27, yy + 26);
      g.lineTo(81 + k * 27, yy + 48);
      g.lineTo(60 + k * 27, yy + 48);
      g.fill();
    }
  });
  g.restore();
}

export interface Atlas {
  texture: THREE.CanvasTexture;
  rect: (name: string) => Rect;
}

export function createAtlas(): Atlas {
  const S = 2048;
  const { c, g } = canvas(S, S);
  const rects: Record<string, Rect> = {};
  const put = (name: string, x: number, y: number, w: number, h: number) => {
    rects[name] = [x / S, 1 - (y + h) / S, w / S, h / S];
  };
  const u = 256;

  // Ligne 0 : symboles de code
  ["</>", "{ }", ";", "01", "=>", "&&", "#", "( )"].forEach((t, i) => {
    const size = t.length === 1 ? 190 : t.length === 2 ? 158 : 116;
    glowText(g, t, i * u + u / 2, u / 2 - (t === ";" ? 16 : 0), size, [GOLD, GOLD, CYAN, GOLD, EMERALD, GOLD, VIOLET, GOLD][i], 700);
    put(`code${i}`, i * u, 0, u, u);
  });

  // Lignes 1-2 : légendes de touches
  ["Échap", "Entrée", "Ctrl", "Maj", "Tab", "Z", "Q", "S", "D", "↑", "F5", "?"].forEach((t, i) => {
    const x = (i % 8) * u;
    const y = u + Math.floor(i / 8) * u;
    const size = t.length === 1 ? 150 : t.length <= 3 ? 92 : 66;
    g.font = `700 ${size}px ${CODE}`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillStyle = "#e0a742";
    g.fillText(t, x + u / 2, y + u / 2 + 6);
    put(`key${i}`, x, y, u, u);
  });

  // Emblèmes
  for (let i = 0; i < 4; i++) {
    crest(g, (4 + i) * u + u / 2, 2 * u + u / 2, u * 0.45, i);
    put(`crest${i}`, (4 + i) * u, 2 * u, u, u);
  }

  // Ligne 3 : symboles des capsules
  const y3 = 3 * u + u / 2;
  sparkle(g, u / 2, y3, 104, IVORY, 0.16);
  sparkle(g, u / 2 + 66, y3 - 66, 34, GOLD, 0.16);
  flake(g, u * 1.5, y3, 98, CYAN, 9);
  // Cloche
  g.fillStyle = GOLD;
  g.beginPath();
  g.moveTo(u * 2.5 - 72, y3 + 50);
  g.bezierCurveTo(u * 2.5 - 46, y3 + 20, u * 2.5 - 58, y3 - 82, u * 2.5, y3 - 84);
  g.bezierCurveTo(u * 2.5 + 58, y3 - 82, u * 2.5 + 46, y3 + 20, u * 2.5 + 72, y3 + 50);
  g.closePath();
  g.fill();
  g.fillStyle = IVORY;
  g.beginPath();
  g.arc(u * 2.5, y3 + 70, 17, 0, Math.PI * 2);
  g.fill();
  // Étoile à cinq branches
  g.fillStyle = VIOLET;
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const r = i % 2 ? 44 : 100;
    g.lineTo(u * 3.5 + Math.cos(a) * r, y3 + Math.sin(a) * r);
  }
  g.closePath();
  g.fill();
  for (let i = 0; i < 4; i++) put(`cap${i}`, i * u, 3 * u, u, u);

  // Lignes 4-5 : terminaux ; 6-7 : panneaux holographiques
  TERMINALS.forEach((t, i) => {
    terminal(g, i * 512, 1024, 512, t, false);
    put(`term${i}`, i * 512, 1024, 512, 512);
  });
  terminal(g, 0, 1536, 512, TERMINALS[0], true);
  hudGauge(g, 512, 1536, 512);
  hudStatus(g, 1024, 1536, 512);
  terminal(g, 1536, 1536, 512, TERMINALS[1], true);
  for (let i = 0; i < 4; i++) put(`panel${i}`, i * 512, 1536, 512, 512);

  return { texture: finish(c), rect: (n) => rects[n] };
}

export const CODE_LINES = [
  "const noël = true;",
  "await magie();",
  "<Sapin lumière={∞} />",
  'git commit -m "joie"',
  "if (neige) rêver();",
  "npm run décembre",
  "while (nuit) briller();",
  "let étoile = new Vœu();",
  "return minuit ? ☃ : ☾;",
  "export default Fête;",
  "import { givre } from ciel",
  "// ici, on y croit",
  "étoiles.map(briller)",
  "try { voler() }",
  "@renne { vitesse: max }",
  "24.12 → 25.12",
];

/** Une ligne de code par rangée ; largeur utile renvoyée pour garder des proportions exactes. */
export function createCodeTexture() {
  const W = 1024;
  const H = 1024;
  const { c, g } = canvas(W, H);
  const cols = [GOLD, IVORY, CYAN, GOLD, IVORY, GOLD, VIOLET, IVORY, GOLD, CYAN, IVORY, GOLD, EMERALD, IVORY, GOLD, CYAN];
  const widths = CODE_LINES.map((t, i) => {
    g.font = `500 46px ${CODE}`;
    g.textBaseline = "middle";
    g.shadowColor = cols[i];
    g.shadowBlur = 3;
    g.fillStyle = cols[i];
    g.fillText(t, 14, i * 64 + 33);
    return Math.min(W, g.measureText(t).width + 28) / W;
  });
  return { texture: finish(c, 4), widths };
}

/** Quatre motifs manga pour les boules, empilés dans une même texture. */
export function createMangaTexture() {
  const W = 1024;
  const R = 512;
  const { c, g } = canvas(W, R * 4);
  const rand = rng(5);

  // 0 — Trame de points dégradée
  g.fillStyle = "#0b4a34";
  g.fillRect(0, 0, W, R);
  g.fillStyle = "#f0c878";
  for (let j = 0; j < 24; j++)
    for (let i = 0; i < 64; i++) {
      const x = i * 16 + (j % 2) * 8;
      const y = R * 0.12 + j * 16;
      const d = Math.abs(j / 23 - 0.5) * 2;
      const r = 7.2 * Math.pow(d, 0.8);
      if (r < 0.8) continue;
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    }
  // 1 — Vagues concentriques
  g.save();
  g.translate(0, R);
  g.beginPath();
  g.rect(0, 0, W, R);
  g.clip();
  g.fillStyle = "#0a1730";
  g.fillRect(0, 0, W, R);
  g.lineWidth = 4;
  for (let j = 0; j < 20; j++)
    for (let i = -1; i <= 8; i++) {
      const x = i * 128 + (j % 2) * 64;
      const y = j * 32;
      g.beginPath();
      g.arc(x, y + 32, 64, 0, Math.PI * 2);
      g.fillStyle = "#0a1730";
      g.fill();
      for (const r of [61, 43, 25]) {
        g.strokeStyle = r === 61 ? "#f2ce88" : "#b98f45";
        g.beginPath();
        g.arc(x, y + 32, r, 0, Math.PI * 2);
        g.stroke();
      }
    }
  g.restore();
  // 2 — Lignes de vitesse et éclats
  g.save();
  g.translate(0, R * 2);
  g.beginPath();
  g.rect(0, 0, W, R);
  g.clip();
  g.fillStyle = "#f3ead6";
  g.fillRect(0, 0, W, R);
  for (let k = 0; k < 2; k++) {
    const cx = k * 512 + 256;
    for (let i = 0; i < 90; i++) {
      const a = (i / 90) * Math.PI * 2 + rand() * 0.04;
      const r0 = 78 + rand() * 46;
      const w = 0.012 + rand() * 0.02;
      g.fillStyle = rand() < 0.75 ? "#b8842f" : "#0f5b40";
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * r0, 256 + Math.sin(a) * r0);
      g.lineTo(cx + Math.cos(a - w) * 360, 256 + Math.sin(a - w) * 360);
      g.lineTo(cx + Math.cos(a + w) * 360, 256 + Math.sin(a + w) * 360);
      g.fill();
    }
    sparkle(g, cx, 256, 74, "#b8842f", 0.16);
  }
  g.restore();
  // 3 — Treillis étoilé
  g.save();
  g.translate(0, R * 3);
  g.beginPath();
  g.rect(0, 0, W, R);
  g.clip();
  g.fillStyle = "#0d553c";
  g.fillRect(0, 0, W, R);
  g.strokeStyle = "#f4d28c";
  g.lineWidth = 3.4;
  const s = 128;
  const h = 73.9;
  for (let j = -1; j < 8; j++)
    for (let i = -1; i < 10; i++) {
      const x = i * s + (j % 2 ? s / 2 : 0);
      const y = j * h;
      const line = (x0: number, y0: number, x1: number, y1: number) => {
        g.beginPath();
        g.moveTo(x0, y0);
        g.lineTo(x1, y1);
        g.stroke();
      };
      const tri = [
        [x, y, x + s, y, x + s / 2, y + h],
        [x, y, x + s / 2, y + h, x - s / 2, y + h],
      ];
      for (const t of tri) {
        const mx = (t[0] + t[2] + t[4]) / 3;
        const my = (t[1] + t[3] + t[5]) / 3;
        line(t[0], t[1], t[2], t[3]);
        line(t[2], t[3], t[4], t[5]);
        line(t[4], t[5], t[0], t[1]);
        for (let v = 0; v < 6; v += 2) line(mx, my, t[v], t[v + 1]);
      }
    }
  g.restore();
  // Calottes dorées aux pôles
  for (let k = 0; k < 4; k++) {
    g.fillStyle = "#e4b45c";
    g.fillRect(0, k * R, W, 34);
    g.fillRect(0, (k + 1) * R - 26, W, 26);
  }
  const t = finish(c);
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

/** Inscription gravée autour du socle. */
export function createEngraving() {
  const { c, g } = canvas(2048, 64);
  g.fillStyle = GOLD;
  g.font = '40px "Zen Antique", serif';
  g.textBaseline = "middle";
  g.textAlign = "center";
  for (let i = 0; i < 2; i++) {
    g.fillText("La magie de Noël prend vie", 512 + i * 1024, 34);
    sparkle(g, i * 1024, 32, 22, IVORY, 0.16);
  }
  sparkle(g, 2048, 32, 22, IVORY, 0.16);
  const t = finish(c);
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

/** Silhouettes de sapins lointains (4 variantes). */
export function createForestTexture() {
  const { c, g } = canvas(1024, 512);
  const rand = rng(31);
  for (let v = 0; v < 4; v++) {
    const cx = v * 256 + 128;
    const top = 26 + rand() * 60;
    g.fillStyle = "#ffffff";
    g.fillRect(cx - 4, 440, 8, 72);
    const layers = 26;
    for (let l = 0; l < layers; l++) {
      const t = l / layers;
      const y = top + t * (478 - top);
      const w = 6 + Math.pow(t, 0.95) * (80 + rand() * 26);
      for (const s of [-1, 1]) {
        g.beginPath();
        g.moveTo(cx, y - 18);
        g.quadraticCurveTo(cx + s * w * 0.5, y - 2, cx + s * w, y + 12 + rand() * 10);
        g.quadraticCurveTo(cx + s * w * 0.4, y + 12, cx, y + 20);
        g.fill();
      }
    }
  }
  return finish(c, 2);
}


/* ============ Couvertures manga : dix hommages originaux ============
   Aucun personnage protégé : des emblèmes et des titres inventés pour AETHER,
   dessinés dans les codes des grands genres (shōnen, mecha, magical girl…). */

export interface CoverAtlas {
  texture: THREE.CanvasTexture;
  rect: (i: number) => Rect;
}

function htDots(g: G, x: number, y: number, w: number, h: number, spacing: number, maxR: number, color: string) {
  g.fillStyle = color;
  for (let j = 0; j * spacing < h + spacing; j++)
    for (let i = 0; i * spacing < w + spacing; i++) {
      const px = x + i * spacing + (j % 2) * spacing * 0.5;
      const py = y + j * spacing;
      const r = (maxR * Math.hypot(px - x, py - y)) / Math.hypot(w, h);
      if (r < 0.7) continue;
      g.beginPath();
      g.arc(px, py, r, 0, Math.PI * 2);
      g.fill();
    }
}

function burstLines(g: G, cx: number, cy: number, r0: number, r1: number, n: number, color: string, alpha: number) {
  g.save();
  g.globalAlpha *= alpha;
  g.fillStyle = color;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const w = 0.014 + 0.012 * Math.abs(Math.sin(i * 7.3));
    g.beginPath();
    g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    g.lineTo(cx + Math.cos(a - w) * r1, cy + Math.sin(a - w) * r1);
    g.lineTo(cx + Math.cos(a + w) * r1, cy + Math.sin(a + w) * r1);
    g.closePath();
    g.fill();
  }
  g.restore();
}

function polyStar(g: G, cx: number, cy: number, r1: number, r2: number, n: number) {
  g.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = -Math.PI / 2 + (i / (n * 2)) * Math.PI * 2;
    const r = i % 2 === 0 ? r1 : r2;
    g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  g.closePath();
}

function barcodeDraw(g: G, x: number, y: number, w: number, h: number, color: string) {
  g.fillStyle = color;
  let px = x;
  let i = 0;
  while (px < x + w) {
    const bw = 1 + ((i * 7919) % 4);
    if (i % 3 !== 2) g.fillRect(px, y, bw, h);
    px += bw + 1.6;
    i++;
  }
}

function wrapTitle(g: G, text: string, maxW: number): string[] {
  const lines: string[] = [];
  let cur = "";
  for (const wd of text.split(" ")) {
    const t = cur ? cur + " " + wd : wd;
    if (g.measureText(t).width > maxW && cur) {
      lines.push(cur);
      cur = wd;
    } else cur = t;
  }
  if (cur) lines.push(cur);
  return lines;
}

type CoverDraw = (g: G, cx: number, cy: number, s: number, accent: string, ink: string, bg: string) => void;

const COVER_DEFS: { title: string; bg: [string, string]; accent: string; ink: string; draw: CoverDraw }[] = [
  {
    title: "CAPITAINE ANCRE",
    bg: ["#16244a", "#0a122e"],
    accent: "#ff8a2a",
    ink: "#f6ead2",
    draw: (g, cx, cy, s, a) => {
      g.strokeStyle = a;
      g.fillStyle = a;
      g.lineCap = "round";
      g.lineWidth = s * 0.075;
      g.beginPath();
      g.arc(cx, cy - s * 0.52, s * 0.16, 0, Math.PI * 2);
      g.stroke();
      g.beginPath();
      g.moveTo(cx, cy - s * 0.34);
      g.lineTo(cx, cy + s * 0.42);
      g.stroke();
      g.beginPath();
      g.moveTo(cx - s * 0.24, cy - s * 0.2);
      g.lineTo(cx + s * 0.24, cy - s * 0.2);
      g.stroke();
      g.lineWidth = s * 0.09;
      g.beginPath();
      g.arc(cx, cy + s * 0.1, s * 0.3, Math.PI * 0.14, Math.PI * 0.86);
      g.stroke();
      for (const sd of [-1, 1]) {
        g.beginPath();
        g.moveTo(cx + sd * s * 0.292, cy + s * s * 0 + s * 0.19);
        g.lineTo(cx + sd * s * 0.34, cy + s * 0.02);
        g.lineTo(cx + sd * s * 0.19, cy + s * 0.06);
        g.closePath();
        g.fill();
      }
    },
  },
  {
    title: "SHINOBI DES NEIGES",
    bg: ["#152a52", "#0c1735"],
    accent: "#9fd8ff",
    ink: "#eaf6ff",
    draw: (g, cx, cy, s, a, ink) => {
      g.fillStyle = ink;
      for (let k = 0; k < 4; k++) {
        g.save();
        g.translate(cx, cy);
        g.rotate((k * Math.PI) / 2);
        g.beginPath();
        g.moveTo(0, 0);
        g.lineTo(s * 0.13, -s * 0.22);
        g.lineTo(0, -s * 0.62);
        g.lineTo(-s * 0.13, -s * 0.22);
        g.closePath();
        g.fill();
        g.restore();
      }
      g.fillStyle = "#0c1735";
      g.beginPath();
      g.arc(cx, cy, s * 0.09, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = a;
      g.lineWidth = s * 0.045;
      g.beginPath();
      g.arc(cx, cy, s * 0.15, 0, Math.PI * 2);
      g.stroke();
      g.fillStyle = "#ffffff";
      for (const [dx, dy, r] of [[-0.5, -0.45, 4], [0.52, -0.4, 3], [0.42, 0.5, 3.5], [-0.46, 0.42, 3]] as const) {
        g.beginPath();
        g.arc(cx + dx * s, cy + dy * s, r, 0, Math.PI * 2);
        g.fill();
      }
    },
  },
  {
    title: "MECHA MIDORI",
    bg: ["#20262e", "#12161b"],
    accent: "#3ddc84",
    ink: "#dfe9ee",
    draw: (g, cx, cy, s, a, ink) => {
      g.fillStyle = ink;
      g.beginPath();
      g.roundRect(cx - s * 0.42, cy - s * 0.34, s * 0.84, s * 0.62, s * 0.12);
      g.fill();
      g.fillStyle = "#10151a";
      g.beginPath();
      g.roundRect(cx - s * 0.3, cy - s * 0.2, s * 0.6, s * 0.26, s * 0.08);
      g.fill();
      g.fillStyle = a;
      g.shadowColor = a;
      g.shadowBlur = 12;
      g.beginPath();
      g.arc(cx - s * 0.14, cy - s * 0.07, s * 0.07, 0, Math.PI * 2);
      g.fill();
      g.beginPath();
      g.arc(cx + s * 0.14, cy - s * 0.07, s * 0.07, 0, Math.PI * 2);
      g.fill();
      g.shadowBlur = 0;
      g.strokeStyle = ink;
      g.lineWidth = s * 0.035;
      for (let i = -1; i <= 1; i++) {
        g.beginPath();
        g.moveTo(cx + i * s * 0.1, cy + s * 0.14);
        g.lineTo(cx + i * s * 0.1, cy + s * 0.22);
        g.stroke();
      }
      g.beginPath();
      g.moveTo(cx, cy - s * 0.34);
      g.lineTo(cx, cy - s * 0.52);
      g.stroke();
      g.fillStyle = a;
      g.beginPath();
      g.arc(cx, cy - s * 0.56, s * 0.055, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = ink;
      g.beginPath();
      g.roundRect(cx - s * 0.16, cy + s * 0.3, s * 0.32, s * 0.1, s * 0.03);
      g.fill();
    },
  },
  {
    title: "YUKI MAGIQUE",
    bg: ["#2b1745", "#180d2c"],
    accent: "#f0c677",
    ink: "#f4e9ff",
    draw: (g, cx, cy, s, a, ink, bg) => {
      g.fillStyle = a;
      g.beginPath();
      g.arc(cx - s * 0.12, cy - s * 0.14, s * 0.4, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = bg;
      g.beginPath();
      g.arc(cx + s * 0.02, cy - s * 0.26, s * 0.34, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = ink;
      g.lineCap = "round";
      g.lineWidth = s * 0.05;
      g.beginPath();
      g.moveTo(cx + s * 0.16, cy + s * 0.52);
      g.lineTo(cx + s * 0.42, cy + s * 0.02);
      g.stroke();
      sparkle(g, cx + s * 0.46, cy - s * 0.06, s * 0.16, a);
      sparkle(g, cx + s * 0.3, cy - s * 0.4, s * 0.07, ink);
      sparkle(g, cx - s * 0.5, cy + s * 0.3, s * 0.06, ink);
    },
  },
  {
    title: "KAIJÛ N°25",
    bg: ["#39101a", "#1c070d"],
    accent: "#ff5a2a",
    ink: "#ffd9c4",
    draw: (g, cx, cy, s, a) => {
      g.fillStyle = "#c22b1f";
      g.globalAlpha = 0.85;
      g.beginPath();
      g.arc(cx, cy - s * 0.12, s * 0.44, 0, Math.PI * 2);
      g.fill();
      g.globalAlpha = 1;
      g.strokeStyle = a;
      g.lineCap = "round";
      for (const [dx, dy, len] of [[-0.24, -0.5, 0.62], [0, -0.56, 0.72], [0.24, -0.5, 0.6]] as const) {
        g.lineWidth = s * 0.085;
        g.beginPath();
        g.moveTo(cx + dx * s, cy + dy * s);
        g.quadraticCurveTo(cx + (dx + 0.1) * s, cy + (dy + len * 0.5) * s, cx + (dx + 0.04) * s, cy + (dy + len) * s);
        g.stroke();
      }
      g.fillStyle = "#0a0d12";
      let px = cx - s * 0.62;
      let i = 0;
      while (px < cx + s * 0.62) {
        const bw = s * (0.08 + ((i * 37) % 5) * 0.02);
        const bh = s * (0.12 + ((i * 53) % 7) * 0.035);
        g.fillRect(px, cy + s * 0.62 - bh, bw, bh);
        px += bw + 3;
        i++;
      }
      g.fillStyle = a;
      for (let k = 0; k < 7; k++) g.fillRect(cx - s * 0.5 + ((k * 97) % 60) * s * 0.017, cy + s * 0.5 - ((k * 31) % 4) * 6, 3, 4);
    },
  },
  {
    title: "LA PORTE CÉLESTE",
    bg: ["#f2e6ca", "#e2d2ac"],
    accent: "#d8482a",
    ink: "#2a1c10",
    draw: (g, cx, cy, s, a) => {
      g.fillStyle = "#ff8a2a";
      g.globalAlpha = 0.9;
      g.beginPath();
      g.arc(cx, cy - s * 0.18, s * 0.24, 0, Math.PI * 2);
      g.fill();
      g.globalAlpha = 0.55;
      g.strokeStyle = "#ff8a2a";
      g.lineWidth = 3;
      for (let i = 0; i < 12; i++) {
        const an = (i / 12) * Math.PI * 2;
        g.beginPath();
        g.moveTo(cx + Math.cos(an) * s * 0.3, cy - s * 0.18 + Math.sin(an) * s * 0.3);
        g.lineTo(cx + Math.cos(an) * s * 0.4, cy - s * 0.18 + Math.sin(an) * s * 0.4);
        g.stroke();
      }
      g.globalAlpha = 1;
      g.strokeStyle = a;
      g.lineCap = "round";
      g.lineWidth = s * 0.11;
      g.beginPath();
      g.moveTo(cx - s * 0.5, cy - s * 0.3);
      g.quadraticCurveTo(cx, cy - s * 0.46, cx + s * 0.5, cy - s * 0.3);
      g.stroke();
      g.lineWidth = s * 0.07;
      g.beginPath();
      g.moveTo(cx - s * 0.38, cy - s * 0.14);
      g.lineTo(cx + s * 0.38, cy - s * 0.14);
      g.stroke();
      for (const sd of [-1, 1]) {
        g.beginPath();
        g.moveTo(cx + sd * s * 0.3, cy - s * 0.14);
        g.lineTo(cx + sd * s * 0.34, cy + s * 0.5);
        g.stroke();
      }
      g.lineWidth = s * 0.045;
      g.beginPath();
      g.moveTo(cx, cy - s * 0.3);
      g.lineTo(cx, cy - s * 0.14);
      g.stroke();
    },
  },
  {
    title: "ALCHIMIA",
    bg: ["#11151a", "#07090c"],
    accent: "#f0c677",
    ink: "#e8ddc8",
    draw: (g, cx, cy, s, a) => {
      g.strokeStyle = a;
      g.lineWidth = 3.5;
      g.beginPath();
      g.arc(cx, cy, s * 0.52, 0, Math.PI * 2);
      g.stroke();
      g.lineWidth = 1.6;
      g.beginPath();
      g.arc(cx, cy, s * 0.42, 0, Math.PI * 2);
      g.stroke();
      for (let i = 0; i < 24; i++) {
        const an = (i / 24) * Math.PI * 2;
        g.beginPath();
        g.moveTo(cx + Math.cos(an) * s * 0.42, cy + Math.sin(an) * s * 0.42);
        g.lineTo(cx + Math.cos(an) * s * (i % 6 === 0 ? 0.52 : 0.47), cy + Math.sin(an) * s * (i % 6 === 0 ? 0.52 : 0.47));
        g.stroke();
      }
      g.lineWidth = 3;
      g.beginPath();
      for (let i = 0; i < 3; i++) {
        const an = -Math.PI / 2 + (i / 3) * Math.PI * 2;
        if (i === 0) g.moveTo(cx + Math.cos(an) * s * 0.34, cy + Math.sin(an) * s * 0.34);
        else g.lineTo(cx + Math.cos(an) * s * 0.34, cy + Math.sin(an) * s * 0.34);
      }
      g.closePath();
      g.stroke();
      g.fillStyle = a;
      for (let i = 0; i < 3; i++) {
        const an = -Math.PI / 2 + (i / 3) * Math.PI * 2;
        g.beginPath();
        g.arc(cx + Math.cos(an) * s * 0.34, cy + Math.sin(an) * s * 0.34, 5, 0, Math.PI * 2);
        g.fill();
      }
      g.beginPath();
      g.arc(cx, cy, s * 0.05, 0, Math.PI * 2);
      g.fill();
    },
  },
  {
    title: "L'ÉQUIPE DU MATIN",
    bg: ["#0d3f2c", "#07281c"],
    accent: "#ff8a2a",
    ink: "#f2e9d2",
    draw: (g, cx, cy, s, a, ink) => {
      for (const [dx, dy, r, colr] of [[-0.36, 0.06, 0.2, ink], [0, -0.2, 0.27, a], [0.36, 0.06, 0.2, ink]] as const) {
        g.fillStyle = colr;
        polyStar(g, cx + dx * s, cy + dy * s, r * s, r * s * 0.45, 5);
        g.fill();
      }
      g.fillStyle = a;
      g.beginPath();
      g.moveTo(cx - s * 0.5, cy + s * 0.42);
      g.lineTo(cx + s * 0.5, cy + s * 0.42);
      g.lineTo(cx + s * 0.4, cy + s * 0.5);
      g.lineTo(cx + s * 0.5, cy + s * 0.58);
      g.lineTo(cx - s * 0.5, cy + s * 0.58);
      g.lineTo(cx - s * 0.4, cy + s * 0.5);
      g.closePath();
      g.fill();
    },
  },
  {
    title: "ESPRIT ONI",
    bg: ["#131f1c", "#0a1210"],
    accent: "#ff6a3a",
    ink: "#f3e9d6",
    draw: (g, cx, cy, s, a, ink) => {
      g.fillStyle = ink;
      g.beginPath();
      g.ellipse(cx, cy + s * 0.05, s * 0.36, s * 0.44, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = a;
      for (const sd of [-1, 1]) {
        g.beginPath();
        g.moveTo(cx + sd * s * 0.2, cy - s * 0.34);
        g.quadraticCurveTo(cx + sd * s * 0.42, cy - s * 0.5, cx + sd * s * 0.3, cy - s * 0.66);
        g.quadraticCurveTo(cx + sd * s * 0.3, cy - s * 0.46, cx + sd * s * 0.1, cy - s * 0.4);
        g.closePath();
        g.fill();
      }
      g.strokeStyle = "#26160e";
      g.lineWidth = s * 0.05;
      g.lineCap = "round";
      for (const sd of [-1, 1]) {
        g.beginPath();
        g.moveTo(cx + sd * s * 0.06, cy - s * 0.14);
        g.lineTo(cx + sd * s * 0.26, cy - s * 0.2);
        g.stroke();
      }
      g.fillStyle = "#26160e";
      for (const sd of [-1, 1]) {
        g.beginPath();
        g.ellipse(cx + sd * s * 0.15, cy - s * 0.06, s * 0.06, s * 0.045, sd * 0.3, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = a;
      g.beginPath();
      g.arc(cx, cy + s * 0.08, s * 0.03, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#26160e";
      g.beginPath();
      g.roundRect(cx - s * 0.2, cy + s * 0.2, s * 0.4, s * 0.12, s * 0.05);
      g.fill();
      g.fillStyle = ink;
      for (const sd of [-1, 1]) {
        g.beginPath();
        g.moveTo(cx + sd * s * 0.13, cy + s * 0.2);
        g.lineTo(cx + sd * s * 0.07, cy + s * 0.3);
        g.lineTo(cx + sd * s * 0.19, cy + s * 0.26);
        g.closePath();
        g.fill();
      }
    },
  },
  {
    title: "SAKURA EXPRESS",
    bg: ["#1b2153", "#0e1233"],
    accent: "#ff9d4d",
    ink: "#ffe3ee",
    draw: (g, cx, cy, s, a, ink) => {
      g.strokeStyle = ink;
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(cx - s * 0.6, cy + s * 0.5);
      g.lineTo(cx + s * 0.6, cy + s * 0.5);
      g.stroke();
      g.fillStyle = "#10141c";
      g.beginPath();
      g.roundRect(cx - s * 0.5, cy - s * 0.12, s * 0.92, s * 0.5, s * 0.08);
      g.fill();
      g.strokeStyle = ink;
      g.lineWidth = 2;
      g.stroke();
      g.fillStyle = a;
      g.shadowColor = a;
      g.shadowBlur = 10;
      for (let i = 0; i < 3; i++) {
        g.beginPath();
        g.roundRect(cx - s * 0.4 + i * s * 0.28, cy - s * 0.02, s * 0.18, s * 0.18, 3);
        g.fill();
      }
      g.shadowBlur = 0;
      g.fillStyle = "#10141c";
      g.strokeStyle = ink;
      for (const dx of [-0.3, 0.05, 0.32]) {
        g.beginPath();
        g.arc(cx + dx * s, cy + s * 0.42, s * 0.08, 0, Math.PI * 2);
        g.fill();
        g.stroke();
      }
      g.fillStyle = "#10141c";
      g.beginPath();
      g.roundRect(cx + s * 0.42, cy - s * 0.24, s * 0.14, s * 0.16, 3);
      g.fill();
      g.fillStyle = ink;
      g.globalAlpha = 0.6;
      g.beginPath();
      g.arc(cx + s * 0.56, cy - s * 0.36, s * 0.06, 0, Math.PI * 2);
      g.fill();
      g.beginPath();
      g.arc(cx + s * 0.66, cy - s * 0.48, s * 0.08, 0, Math.PI * 2);
      g.fill();
      g.globalAlpha = 1;
      g.fillStyle = "#ffd7e8";
      for (const [dx, dy] of [[-0.5, -0.45], [-0.2, -0.6], [0.15, -0.5], [-0.6, -0.15], [0.5, -0.62]] as const) {
        g.beginPath();
        g.arc(cx + dx * s, cy + dy * s, 3.5, 0, Math.PI * 2);
        g.fill();
      }
    },
  },
];

function drawCover(g: G, x: number, y: number, w: number, h: number, cv: (typeof COVER_DEFS)[number], idx: number) {
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  const grad = g.createLinearGradient(0, y, 0, y + h);
  grad.addColorStop(0, cv.bg[0]);
  grad.addColorStop(1, cv.bg[1]);
  g.fillStyle = grad;
  g.fillRect(x, y, w, h);
  htDots(g, x + w * 0.55, y + h * 0.02, w * 0.44, h * 0.3, 13, 4.6, "rgba(255,255,255,0.14)");
  burstLines(g, x + w / 2, y + h * 0.4, 40, w * 0.62, 46, cv.ink, 0.1);
  g.strokeStyle = cv.ink;
  g.globalAlpha = 0.5;
  g.lineWidth = 2;
  g.strokeRect(x + 9, y + 9, w - 18, h - 18);
  g.globalAlpha = 1;
  g.fillStyle = cv.ink;
  g.font = `600 15px ${CODE}`;
  g.textBaseline = "middle";
  g.textAlign = "left";
  g.fillText("AETHER COMICS", x + 34, y + 26);
  g.textAlign = "right";
  g.fillStyle = cv.accent;
  g.fillText("N°25", x + w - 18, y + 26);
  cv.draw(g, x + w / 2 + 12, y + h * 0.4, 150, cv.accent, cv.ink, cv.bg[0]);
  g.fillStyle = cv.ink;
  g.font = `400 42px "Zen Antique", serif`;
  g.textAlign = "center";
  const lines = wrapTitle(g, cv.title, w - 92);
  lines.forEach((ln, i) => g.fillText(ln, x + w / 2 + 12, y + h * 0.7 + i * 44));
  g.fillStyle = cv.accent;
  g.fillRect(x + w / 2 + 12 - 46, y + h * 0.7 + lines.length * 44 - 24, 92, 4);
  g.fillStyle = cv.ink;
  g.globalAlpha = 0.75;
  g.font = `600 14px ${CODE}`;
  g.fillText("ÉDITION NOËL", x + w / 2 + 12, y + h * 0.7 + lines.length * 44 + 2);
  g.globalAlpha = 1;
  barcodeDraw(g, x + 34, y + h - 40, 74, 22, cv.ink);
  g.textAlign = "right";
  g.font = `600 17px ${CODE}`;
  g.fillStyle = cv.accent;
  g.fillText(`T.${String(idx + 1).padStart(2, "0")}`, x + w - 18, y + h - 34);
  g.fillStyle = cv.ink;
  g.font = `500 13px ${CODE}`;
  g.fillText("¥ 480", x + w - 18, y + h - 18);
  g.fillStyle = "rgba(0,0,0,0.28)";
  g.fillRect(x, y, 24, h);
  g.save();
  g.translate(x + 15, y + h / 2);
  g.rotate(-Math.PI / 2);
  g.fillStyle = cv.ink;
  g.globalAlpha = 0.85;
  g.font = `600 12px ${CODE}`;
  g.textAlign = "center";
  g.fillText(`${cv.title} : AETHER`, 0, 0);
  g.restore();
  g.restore();
}

/** Dix couvertures empilées dans une même texture, repérées par index. */
export function createCoversTexture(): CoverAtlas {
  const CW = 2048;
  const CH = 1024;
  const cellW = 384;
  const cellH = 512;
  const pitchX = 409;
  const { c, g } = canvas(CW, CH);
  const rects: Rect[] = [];
  COVER_DEFS.forEach((cv, i) => {
    const col = i % 5;
    const row = Math.floor(i / 5);
    const x = 12 + col * pitchX;
    const y = row * cellH;
    rects.push([x / CW, 1 - (y + cellH) / CH, cellW / CW, cellH / CH]);
    drawCover(g, x, y, cellW, cellH, cv, i);
  });
  return { texture: finish(c, 4), rect: (i) => rects[i] };
}
