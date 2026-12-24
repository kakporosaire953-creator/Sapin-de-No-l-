import type { RealmId } from "../three/state";

/**
 * « Les quatre saisons de la magie » : le sélecteur des quatre univers.
 * Quatre médaillons miniatures, un nom, une courte description au survol
 * et un indicateur doré pour l'ambiance active. La scène ne se recharge
 * jamais : seule son atmosphère change, en fondu.
 */

interface Props {
  value: RealmId;
  onChange: (id: RealmId) => void;
}

const REALMS: { id: RealmId; name: string; desc: string; gradient: string }[] = [
  {
    id: "nuit",
    name: "La Nuit étoilée",
    desc: "Ciel profond, neige lente et reflets dorés sur la glace.",
    gradient: "linear-gradient(150deg,#16294d,#04070c)",
  },
  {
    id: "jardin",
    name: "Le Jardin enchanté",
    desc: "Fleurs qui s'ouvrent, pétales au vent et lumière douce.",
    gradient: "linear-gradient(150deg,#6d2547,#1c0a20)",
  },
  {
    id: "ciel",
    name: "Le Ciel céleste",
    desc: "Nuages lumineux, rayons dorés et aurores paisibles.",
    gradient: "linear-gradient(150deg,#4a6b8a,#12202f)",
  },
  {
    id: "merveilles",
    name: "La Nuit des merveilles",
    desc: "Le grand final : feux d'artifice, comètes et traîneau doré.",
    gradient: "linear-gradient(150deg,#8a1020,#2a0207)",
  },
];

function Icon({ id }: { id: RealmId }) {
  const common = {
    viewBox: "0 0 20 20",
    className: "h-[22px] w-[22px] drop-shadow-[0_1px_4px_rgb(0_0_0/0.6)]",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.5,
    strokeLinecap: "round" as const,
    "aria-hidden": true,
  };
  if (id === "nuit") {
    return (
      <svg {...common}>
        <path d="M15.5 12.8A6.3 6.3 0 1 1 7.2 4.3a5.1 5.1 0 0 0 8.3 8.5z" fill="currentColor" stroke="none" opacity="0.95" />
        <path d="M15.2 3.4l.7 1.6 1.6.7-1.6.7-.7 1.6-.7-1.6-1.6-.7 1.6-.7z" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  if (id === "jardin") {
    return (
      <svg {...common}>
        <circle cx="10" cy="10" r="2.1" fill="currentColor" stroke="none" />
        {[0, 72, 144, 216, 288].map((a) => (
          <ellipse key={a} cx="10" cy="4.6" rx="2.1" ry="3.4" transform={`rotate(${a} 10 10)`} />
        ))}
      </svg>
    );
  }
  if (id === "ciel") {
    return (
      <svg {...common}>
        <path d="M6 15.5a3.4 3.4 0 0 1 .6-6.7 4.6 4.6 0 0 1 8.9 1.3 3.1 3.1 0 0 1-1 5.4z" fill="currentColor" stroke="none" opacity="0.9" />
        <path d="M10 1.8v2.4M5.2 3.6l1.5 2M14.8 3.6L13.3 5.6M3 8.2h2.4M17 8.2h-2.4" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <path d="M10 10L10 2.8M10 10l5.6-3.4M10 10l6.6 1.6M10 10l4.6 5M10 10l-4.6 5M10 10L3.4 11.6M10 10L4.4 6.6" />
      <circle cx="10" cy="10" r="1.7" fill="currentColor" stroke="none" />
      <circle cx="10" cy="2.8" r="1.1" fill="currentColor" stroke="none" />
      <circle cx="16.6" cy="11.6" r="1.1" fill="currentColor" stroke="none" />
      <circle cx="5.4" cy="15" r="1.1" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function Realms({ value, onChange }: Props) {
  const selected = REALMS.find((r) => r.id === value) ?? REALMS[0];
  return (
    <div
      role="group"
      aria-label="Les quatre saisons de la magie"
      className="pointer-events-none fixed bottom-[4.4rem] left-1/2 z-20 flex -translate-x-1/2 flex-col items-center gap-2 sm:bottom-[5rem] md:top-1/2 md:right-auto md:bottom-auto md:left-6 md:-translate-y-1/2 md:translate-x-0 md:items-start"
    >
      <span className="text-[0.6rem] font-semibold tracking-[0.32em] text-gold/90 uppercase drop-shadow-[0_1px_6px_rgb(0_0_0/0.9)]">
        Les quatre saisons de la magie
      </span>
      <span className="liquid-glass rounded-full px-4 py-1.5 font-display text-[0.8rem] tracking-wide text-ivory">
        {selected.name}
      </span>
      <div className="liquid-glass pointer-events-auto flex gap-1.5 rounded-full p-1.5 md:flex-col">
        {REALMS.map((r) => {
          const active = r.id === value;
          return (
            <button
              key={r.id}
              type="button"
              data-ui
              onClick={() => onChange(r.id)}
              aria-pressed={active}
              aria-label={`Ambiance ${r.name}`}
              title={r.name}
              className={`btn-round group relative text-ivory ${active ? "ring-2 ring-gold" : ""}`}
              style={{ background: r.gradient }}
            >
              <Icon id={r.id} />
              {active && (
                <span aria-hidden className="absolute -bottom-0.5 left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-gold md:top-1/2 md:-right-2 md:bottom-auto md:left-auto md:-translate-y-1/2 md:translate-x-0" />
              )}
              <span
                aria-hidden
                className="pointer-events-none absolute bottom-full left-1/2 mb-3 w-44 -translate-x-1/2 rounded-2xl bg-night/85 p-3 text-left opacity-0 shadow-xl ring-1 ring-gold/35 backdrop-blur-md transition-opacity duration-200 group-hover:opacity-100 group-focus-visible:opacity-100 md:top-1/2 md:right-auto md:bottom-auto md:left-full md:mb-0 md:ml-3 md:-translate-y-1/2 md:translate-x-0"
              >
                <span className="block font-display text-[0.82rem] text-ivory">{r.name}</span>
                <span className="mt-1 block text-[0.72rem] leading-snug text-ivory/75">{r.desc}</span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
