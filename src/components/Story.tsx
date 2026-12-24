import type { RefObject } from "react";
import { FAMILIES, type Family } from "../story/content";
import { SantaIcon } from "./SantaIcon";

interface Props {
  root: RefObject<HTMLElement | null>;
  ready: boolean;
  dimmed: boolean;
  onFamily: (f: Family) => void;
  onExplore: () => void;
  onRestart: () => void;
  onGift: () => void;
}

const side = "chapter chapter-left";
const title = "font-display text-balance text-ivory text-[clamp(2.3rem,5.2vw,4.9rem)] leading-[1.04]";
const body = "mt-4 max-w-[34ch] text-[1.06rem] leading-relaxed text-ivory/85 md:mt-6 md:text-[1.2rem]";

const Eyebrow = ({ children }: { children: string }) => (
  <span data-line className="eyebrow">
    <SantaIcon className="h-[22px] w-[22px] shrink-0" />
    {children}
  </span>
);

/** Textes du récit. Leur apparition est pilotée par la timeline GSAP (voir story/timeline.ts). */
export function Story({ root, ready, dimmed, onFamily, onExplore, onRestart, onGift }: Props) {
  return (
    <main
      ref={root}
      className={`pointer-events-none fixed inset-0 z-10 transition-opacity duration-500 ${ready && !dimmed ? "opacity-100" : "opacity-0"}`}
      inert={dimmed || !ready}
    >
      <section id="eveil" className="absolute inset-0 flex flex-col items-center text-center" aria-labelledby="t-eveil">
        <div className="hero mt-[15svh] px-5 md:mt-[11svh]">
          <Eyebrow>Séquence 01 : L'éveil</Eyebrow>
          <h1 id="t-eveil" data-line className="gold-text max-w-full font-script text-[clamp(4.4rem,20vw,19rem)] leading-[0.95]">
            Aether
          </h1>
          <p data-line className="mt-5 text-[1.12rem] text-ivory/85 md:mt-7 md:text-[1.4rem]">
            Le sapin de Noël numérique{" "}
            <SantaIcon className="mx-1 inline-block h-5 w-5 -translate-y-0.5 align-middle" /> La magie prend vie
          </p>
        </div>
        <p data-line className="absolute inset-x-0 bottom-[3svh] flex flex-col items-center gap-3 px-6 text-[1rem] text-ivory/80">
          Faites défiler pour le réveiller
          <span aria-hidden className="santa-bob">
            <SantaIcon className="h-7 w-7" />
          </span>
        </p>
      </section>

      <section id="naissance" className={side} aria-labelledby="t-naissance">
        <Eyebrow>Séquence 02 : La naissance</Eyebrow>
        <h2 id="t-naissance" data-line className={title}>
          Une étincelle, puis&nbsp;un&nbsp;sapin
        </h2>
        <p data-line className={body}>
          Les particules se rejoignent, les branches prennent du volume. L'étincelle monte le long du tronc et devient l'étoile.
        </p>
      </section>

      <section id="univers-anime" className={side} aria-labelledby="t-anime">
        <Eyebrow>Séquence 03 : L'univers anime</Eyebrow>
        <h2 id="t-anime" data-line className={title}>
          Des ornements échappés d'un&nbsp;dessin animé
        </h2>
        <p data-line className={body}>
          Cristaux d'énergie, capsules surprises, cœurs de réserve, boules tramées et couvertures de mangas à collectionner.
        </p>
      </section>

      <section id="univers-code" className="chapter chapter-right" aria-labelledby="t-code">
        <Eyebrow>Séquence 04 : L'univers code</Eyebrow>
        <h2 id="t-code" data-line className={title}>
          Des lignes de code sous&nbsp;verre
        </h2>
        <p data-line className={body}>
          Des accolades dans des sphères soufflées, des touches de clavier en pendentif, des circuits dorés le long des branches.
        </p>
      </section>

      <section id="univers-numerique" className={side} aria-labelledby="t-num">
        <Eyebrow>Séquence 05 : L'univers numérique</Eyebrow>
        <h2 id="t-num" data-line className={title}>
          Une lumière venue du&nbsp;futur
        </h2>
        <p data-line className={body}>
          Fibres optiques, anneaux holographiques et petites constellations gravitent autour des aiguilles.
        </p>
      </section>

      <section id="immersion" className={side} aria-labelledby="t-imm">
        <Eyebrow>Séquence 06 : De tout près</Eyebrow>
        <h2 id="t-imm" data-line className={title}>
          À portée de main
        </h2>
        <p data-line className={body}>Touchez un ornement pour découvrir son univers, ou faites glisser l'arbre pour le tourner.</p>
        <ul data-line className="chips mt-5 md:mt-8" aria-label="Collection d'ornements">
          {FAMILIES.map((f) => (
            <li key={f.id}>
              <button type="button" data-ui onClick={() => onFamily(f.id)} className="chip pointer-events-auto">
                {f.plural}
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section id="dispersion" className={side} aria-labelledby="t-disp">
        <Eyebrow>Séquence 07 : La dispersion</Eyebrow>
        <h2 id="t-disp" data-line className={title}>
          Tout se défait en&nbsp;flocon
        </h2>
        <p data-line className={body}>Des milliers de particules quittent les branches et dessinent une constellation.</p>
      </section>

      <section id="renaissance" className={side} aria-labelledby="t-ren">
        <Eyebrow>Séquence 08 : La renaissance</Eyebrow>
        <h2 id="t-ren" data-line className="gold-text font-script text-balance text-[clamp(3.4rem,9vw,8rem)] leading-[1.05]">
          La magie de&nbsp;Noël prend&nbsp;vie.
        </h2>
        <p data-line className="mt-6 text-[1.05rem] text-ivory/85">
          Avant de partir, un cadeau t'attend.
        </p>
        <div data-line className="mt-7 flex flex-wrap gap-3 md:mt-10">
          <button type="button" data-ui onClick={onGift} className="btn-gold pointer-events-auto">
            Mon cadeau
          </button>
          <button type="button" data-ui onClick={onExplore} className="btn-glass pointer-events-auto">
            Explorer les ornements
          </button>
          <button type="button" data-ui onClick={onRestart} className="btn-glass pointer-events-auto">
            Revoir l'éveil
          </button>
        </div>
      </section>
    </main>
  );
}
