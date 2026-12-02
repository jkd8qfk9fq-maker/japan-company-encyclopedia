import Image, { type StaticImageData } from "next/image";
import Link from "next/link";

/**
 * One card of the articles hub (JCE-180), in the approved mockup's order: photograph, English tags,
 * kind and date (with the `new` badge on the newest piece only), title, summary. The palette is the
 * mockup's own — the articles are a paper inside the site, independent of the site theme (JCE-180).
 */
export type ArticleCardModel = {
  href: string;
  image?: StaticImageData;
  imageAlt: string;
  tags: string;
  kindLabel: string;
  /** YYYY-MM-DD */
  publishedAt: string;
  title: string;
  sub?: string;
  isNew?: boolean;
};

/** The niko and ... date form: 2026.12.1 — no zero padding. */
export const dotDate = (iso: string) => `${iso.slice(0, 4)}.${Number(iso.slice(5, 7))}.${Number(iso.slice(8, 10))}`;

export function ArticleCard({ card, lead = false }: { card: ArticleCardModel; lead?: boolean }) {
  return (
    <article>
      <Link href={card.href} className="group block">
        <div className={`overflow-hidden bg-[#f2f2f2] ${lead ? "aspect-[21/9]" : "aspect-[3/2]"}`}>
          {card.image ? (
            <Image
              src={card.image}
              alt={card.imageAlt}
              sizes={lead ? "(max-width: 640px) 100vw, 1120px" : "(max-width: 640px) 100vw, 560px"}
              className="h-full w-full object-cover transition-opacity duration-300 group-hover:opacity-[0.88]"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-[#0d2b4c] px-6">
              <span className="text-center text-sm font-semibold tracking-[0.3em] text-white uppercase">{card.tags}</span>
            </div>
          )}
        </div>
        <p className="mt-[18px] text-[10.5px] tracking-[0.2em] text-[#8f8f8f] uppercase">{card.tags}</p>
        <p className="mt-2 flex items-center gap-3 text-xs tracking-[0.08em] text-[#8f8f8f]">
          <span className="text-[#1c1c1c]">{card.kindLabel}</span>
          <span>{dotDate(card.publishedAt)}</span>
          {card.isNew && (
            <span className="border border-[#1c1c1c] px-[9px] pt-[2px] pb-[1px] text-[10px] leading-[1.6] tracking-[0.24em] text-[#1c1c1c]">new</span>
          )}
        </p>
        <h2
          className={`mt-[10px] font-semibold text-[#1c1c1c] ${
            lead ? "text-[21px] leading-[1.65] md:text-[26px]" : "text-[17px] leading-[1.65] md:text-[19px]"
          }`}
        >
          {card.title}
        </h2>
        {card.sub && <p className="mt-2 text-[13px] leading-[1.75] text-[#8f8f8f]">{card.sub}</p>}
      </Link>
    </article>
  );
}
