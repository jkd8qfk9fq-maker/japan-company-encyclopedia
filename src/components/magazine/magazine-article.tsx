import type { CSSProperties, ReactNode } from "react";
import Image, { type StaticImageData } from "next/image";
import Link from "next/link";
import { DiagnosisCta } from "@/components/article/diagnosis-cta";
import { dotDate, type ArticleCardModel } from "@/components/article/article-card";
import { ScopeLine } from "@/components/feature/scope-line";
import { EDITOR } from "@/lib/editorial";
import { formatDateJa } from "@/lib/utils/format";
import { ShareButton } from "@/components/share/share-button";
import type { MagazineArticleData, MagazineStat } from "@/types/magazine-article";

/**
 * The one template every reading piece is dressed in (operator instruction, 2026-12-09): the
 * design language of a VOGUE JAPAN article page, first adopted for the articles' inside in
 * JCE-182 and now shared by the features, so a new article or feature is data only and comes out
 * in the same design. A centred magazine header — an English eyebrow, a large serif headline,
 * the lead as a deck, a small kind-and-date meta line with the share button under it — a hero
 * wider than the text column, the headline figures as a stat band ruled by hairlines, then a
 * narrow column (~680px) whose hierarchy is type, hairlines and whitespace alone. The body
 * itself stays each piece's own blocks (children); the template owns everything around it: the
 * scope line （対象期・対象・出典， JCE-237), the end-of-piece share button, the shared
 * DiagnosisCta, READ NEXT as a ruled index list, and the way back to the hub. The hubs
 * (/articles, /features) keep their own designs, as in JCE-182.
 *
 * The page is a white paper sheet in both themes, exactly as the articles have been since
 * JCE-180/JCE-182. The theme tokens are pinned to the paper palette on the sheet itself, so
 * token-based children (the source list, rich-text links, the scope line) stay readable on the
 * paper when the site around it is in its navy night theme — the DiagnosisCta's hard-coded
 * paper colours already assumed this sheet.
 */

export const PAPER_INK = "text-[#1c1c1c]";
export const PAPER_BODY = "text-[#333333]";
export const PAPER_DEK = "text-[#595959]";
export const PAPER_MUTED = "text-[#8f8f8f]";
export const PAPER_LINE = "border-[#e6e6e6]";

/** The site's theme tokens, pinned to the paper palette for everything drawn on the sheet. */
const PAPER_TOKENS = {
  "--background": "#ffffff",
  "--foreground": "#1c1c1c",
  "--paper": "#ffffff",
  "--card": "#ffffff",
  "--card-foreground": "#1c1c1c",
  "--popover": "#ffffff",
  "--popover-foreground": "#1c1c1c",
  "--muted": "#f2f2f2",
  "--muted-foreground": "#595959",
  "--accent": "#f2f2f2",
  "--accent-foreground": "#1c1c1c",
  "--border": "#e6e6e6",
  "--ink": "#1c1c1c",
  "--rule": "#1c1c1c",
} as CSSProperties;

/** A section heading in the template's two tiers: a small English eyebrow, a serif headline. */
export function MagazineHeading({ eyebrow, children, id }: { eyebrow: string; children: ReactNode; id?: string }) {
  return (
    <div id={id} className="mt-20 mb-8 scroll-mt-24 first:mt-0">
      <p className={`text-[11px] tracking-[0.32em] uppercase ${PAPER_MUTED}`}>{eyebrow}</p>
      <h2 className={`mt-3 font-serif text-[22px] leading-[1.6] font-medium [text-wrap:balance] md:text-[25px] ${PAPER_INK}`}>{children}</h2>
    </div>
  );
}

/** The headline figures as a band ruled by hairlines, never boxed cells (JCE-182). */
export function MagazineStatBand({ stats }: { stats: { value: ReactNode; caption: ReactNode }[] }) {
  return (
    <div className="border-t-2 border-t-[#1c1c1c] border-b border-b-[#e6e6e6]">
      <div
        className={`grid ${
          stats.length >= 4
            ? "grid-cols-2 md:grid-cols-4 md:divide-x md:divide-[#e6e6e6]"
            : stats.length === 3
              ? "grid-cols-1 divide-y divide-[#e6e6e6] sm:grid-cols-3 sm:divide-x sm:divide-y-0"
              : "grid-cols-2 divide-x divide-[#e6e6e6]"
        }`}
      >
        {stats.map((s, i) => (
          <div key={i} className="px-4 py-7 text-center md:py-8">
            <p className={`font-display text-[30px] leading-none font-medium tracking-[0.02em] md:text-[34px] ${PAPER_INK}`}>{s.value}</p>
            <p className={`mt-3 text-[11px] leading-[1.7] tracking-[0.06em] ${PAPER_MUTED}`}>{s.caption}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

/** READ NEXT as a ruled index list — not either hub's cards (JCE-182). */
function ReadNextRow({ card }: { card: ArticleCardModel }) {
  return (
    <Link href={card.href} className={`group flex gap-5 border-b py-6 ${PAPER_LINE}`}>
      <div className="min-w-0 flex-1">
        <p className={`text-[10.5px] tracking-[0.2em] uppercase ${PAPER_MUTED}`}>{card.tags}</p>
        <p className={`mt-1.5 flex items-center gap-3 text-[11.5px] tracking-[0.08em] ${PAPER_MUTED}`}>
          <span className={PAPER_INK}>{card.kindLabel}</span>
          <span>{dotDate(card.publishedAt)}</span>
        </p>
        <h3 className={`mt-2 font-serif text-[18px] leading-[1.6] font-medium group-hover:underline group-hover:underline-offset-4 md:text-[20px] ${PAPER_INK}`}>
          {card.title}
        </h3>
        {card.sub && <p className={`mt-1.5 line-clamp-2 text-[13px] leading-[1.8] ${PAPER_MUTED}`}>{card.sub}</p>}
      </div>
      {card.image && (
        <div className="aspect-[3/2] w-[104px] shrink-0 self-start overflow-hidden bg-[#f2f2f2] md:w-[140px]">
          <Image src={card.image} alt={card.imageAlt} sizes="(max-width: 768px) 104px, 140px" className="h-full w-full object-cover" />
        </div>
      )}
    </Link>
  );
}

export function MagazineArticle({
  data,
  backHref,
  backLabel,
  sharePath,
  titleNode,
  leadNode,
  metaExtra,
  isNew = false,
  hero,
  stats,
  readNext,
  children,
}: {
  data: MagazineArticleData;
  /** The hub this piece belongs to, for the breadcrumb and the closing link. */
  backHref: string;
  /** The hub's English name as the template prints it ("ARTICLES" / "FEATURES"). */
  backLabel: string;
  /** Canonical path of this page; the share button shares exactly this address. */
  sharePath: string;
  /** The headline as rendered, when it carries the English reference text; defaults to data.title. */
  titleNode?: ReactNode;
  leadNode?: ReactNode;
  /** One more meta item after the byline dates — a feature's reading time. */
  metaExtra?: ReactNode;
  isNew?: boolean;
  hero?: { src: StaticImageData | string; alt: string; caption?: string; priority?: boolean };
  /** The stat band's figures as rendered; defaults to data.stats. */
  stats?: { value: ReactNode; caption: ReactNode }[];
  readNext?: { label: ReactNode; cards: ArticleCardModel[] };
  /** The body column: the piece's own blocks, its sources and its explore links, in order. */
  children: ReactNode;
}) {
  const band: { value: ReactNode; caption: ReactNode }[] | undefined =
    stats ?? data.stats?.map((s: MagazineStat) => ({ value: s.value, caption: s.caption }));
  // The hero is the piece's own photograph from its data; `hero` stays as an override for a
  // piece that needs a caption or priority the data does not carry.
  const heroImage =
    hero ?? (data.image ? { src: data.image.src, alt: data.image.alt, caption: data.image.credit, priority: true } : undefined);
  const share = { title: data.title, text: data.lead, path: sharePath };

  return (
    <div className={`bg-white ${PAPER_BODY}`} style={PAPER_TOKENS}>
      <div className="mx-auto max-w-[1120px] px-6">
        <p className="pt-8 text-[11px] tracking-[0.26em]">
          <Link href={backHref} className={`${PAPER_MUTED} hover:text-[#1c1c1c] hover:underline hover:underline-offset-4`}>
            <span aria-hidden>← </span>
            {backLabel}
          </Link>
        </p>
      </div>

      <header className="mx-auto max-w-[880px] px-6 text-center">
        <p className={`mt-12 text-[11px] tracking-[0.3em] uppercase ${PAPER_MUTED}`}>{data.eyebrow}</p>
        <h1 className={`mt-6 font-serif text-[28px] leading-[1.5] font-medium [text-wrap:balance] md:text-[40px] md:leading-[1.45] ${PAPER_INK}`}>
          {titleNode ?? data.title}
        </h1>
        {data.lead && (
          <p className={`mx-auto mt-7 max-w-[720px] text-[15.5px] leading-[2.0] md:text-[17px] ${PAPER_DEK}`}>{leadNode ?? data.lead}</p>
        )}
        {/* Byline (JCE-299): the editor in charge and the piece's own dates, on every feature and
            article. 最終更新日 is the last substantive revision, never freshened by display alone. */}
        <p className={`mt-8 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[12px] tracking-[0.14em] ${PAPER_MUTED}`}>
          <span className={PAPER_INK}>{data.kindLabel}</span>
          <span aria-hidden>·</span>
          <span>
            <span data-l="ja">{EDITOR.roleJa} {EDITOR.nameJa}</span>
            <span data-l="en">{EDITOR.roleEn}: {EDITOR.nameEn}</span>
          </span>
          <span aria-hidden>·</span>
          <span>
            <span data-l="ja">公開 <time dateTime={data.publishedAt}>{formatDateJa(data.publishedAt)}</time></span>
            <span data-l="en">Published <time dateTime={data.publishedAt}>{dotDate(data.publishedAt)}</time></span>
          </span>
          <span aria-hidden>·</span>
          <span>
            <span data-l="ja">最終更新 <time dateTime={data.updatedAt}>{formatDateJa(data.updatedAt)}</time></span>
            <span data-l="en">Updated <time dateTime={data.updatedAt}>{dotDate(data.updatedAt)}</time></span>
          </span>
          {metaExtra && (
            <>
              <span aria-hidden>·</span>
              <span>{metaExtra}</span>
            </>
          )}
          {isNew && (
            <span className="border border-[#1c1c1c] px-[9px] pt-[2px] pb-[1px] text-[10px] leading-[1.6] tracking-[0.24em] text-[#1c1c1c]">new</span>
          )}
        </p>
        {data.scope && (
          <ScopeLine
            period={data.scope.period}
            coverage={data.scope.coverage}
            source={data.scope.source}
            className="mt-3 justify-center text-center"
          />
        )}
        <p className="mt-2">
          <ShareButton {...share} />
        </p>
      </header>

      {heroImage && (
        <figure className="mx-auto mt-10 max-w-[1080px] px-6">
          <div className="relative aspect-[3/2] overflow-hidden bg-[#f2f2f2] md:aspect-[16/8]">
            <Image
              src={heroImage.src}
              alt={heroImage.alt}
              fill
              sizes="(max-width: 768px) 100vw, 1080px"
              className="object-cover"
              priority={heroImage.priority}
            />
          </div>
          {heroImage.caption && <figcaption className={`mt-2 text-xs leading-5 ${PAPER_MUTED}`}>{heroImage.caption}</figcaption>}
        </figure>
      )}

      <div className="mx-auto max-w-[680px] px-6">
        {band && band.length > 0 && (
          <div className="mt-14">
            <MagazineStatBand stats={band} />
          </div>
        )}

        {children}

        {/* The end of the piece: share it, then the one quiet destination every piece closes
            with (JCE-185/JCE-204), then READ NEXT. */}
        <p className="mt-16 text-center">
          <ShareButton {...share} />
        </p>
        <DiagnosisCta />

        {readNext && readNext.cards.length > 0 && (
          <section aria-label="次に読む" className="mt-24">
            <p className="text-center">
              <span className={`font-display text-[20px] font-medium tracking-[0.28em] ${PAPER_INK}`}>READ NEXT</span>
            </p>
            <p className={`mt-2 text-center text-[11px] tracking-[0.3em] ${PAPER_MUTED}`}>{readNext.label}</p>
            <div className={`mt-10 border-t ${PAPER_LINE}`}>
              {readNext.cards.map((card) => (
                <ReadNextRow key={card.href + card.title} card={card} />
              ))}
            </div>
          </section>
        )}

        <div className="mt-20 pb-[110px] text-center">
          <Link
            href={backHref}
            className={`text-[11.5px] tracking-[0.3em] ${PAPER_INK} underline decoration-[#c9c9c9] underline-offset-8 hover:decoration-[#1c1c1c]`}
          >
            BACK TO {backLabel}
          </Link>
        </div>
      </div>
    </div>
  );
}
