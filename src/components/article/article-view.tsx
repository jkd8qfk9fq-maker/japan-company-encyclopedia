import Image from "next/image";
import Link from "next/link";
import { TrackedLink } from "@/components/analytics/tracked-link";
import { ARTICLE_IMAGES } from "@/assets/articles";
import { FEATURE_IMAGES } from "@/assets/features";
import { dotDate, type ArticleCardModel } from "@/components/article/article-card";
import { toPlainText } from "@/lib/rich-text";
import type { Article, ArticleBlock } from "@/types/article";
import type { Feature } from "@/types/feature";

/**
 * One article page. JCE-180 laid it out as the articles mockup's paper; JCE-182 re-dresses the inside
 * in the design language of a VOGUE JAPAN article page (the operator's instruction, 2026-12-03):
 * a centred header — an English eyebrow, a large serif headline, the lead as a deck, a small
 * kind-and-date line — a hero wider than the text column, then a narrow column whose hierarchy is
 * carried by type and whitespace alone: serif section headings with an English eyebrow above them,
 * a stat band ruled by hairlines instead of boxed cells, hairline tables and lists, the source note
 * set as an end credit, and READ NEXT as a ruled index list rather than the hub's cards. The hub
 * (/articles) keeps the JCE-180 design and its ArticleCard; nothing here touches it. The palette
 * stays the articles' own paper palette (JCE-180), and no figure, wording or source note changes.
 */

const INK = "text-[#1c1c1c]";
const BODY = "text-[#333333]";
const DEK = "text-[#595959]";
const MUTED = "text-[#8f8f8f]";
const LINE = "border-[#e6e6e6]";

function Block({ block }: { block: ArticleBlock }) {
  switch (block.type) {
    case "heading":
      return (
        <div className="mt-20 mb-8 first:mt-0">
          <p className={`text-[11px] tracking-[0.32em] uppercase ${MUTED}`}>{block.en}</p>
          <h2 className={`mt-3 font-serif text-[22px] leading-[1.6] font-medium md:text-[25px] ${INK}`}>{block.jp}</h2>
        </div>
      );
    case "paragraph":
      return <p className="mt-7 leading-[2.05] first:mt-0">{block.text}</p>;
    case "stats":
      return (
        <div className="mt-10 border-t-2 border-t-[#1c1c1c] border-b border-b-[#e6e6e6]">
          <div className="grid grid-cols-2 md:grid-cols-4 md:divide-x md:divide-[#e6e6e6]">
            {block.stats.map((s) => (
              <div key={s.caption} className="px-4 py-8 text-center">
                <p className={`font-display text-[30px] leading-none font-medium tracking-[0.02em] md:text-[34px] ${INK}`}>{s.value}</p>
                <p className={`mt-3 text-[11px] leading-[1.7] tracking-[0.06em] ${MUTED}`}>{s.caption}</p>
              </div>
            ))}
          </div>
        </div>
      );
    case "table":
      return (
        <div className="mt-8">
          <table className="w-full border-collapse text-[15px] max-md:text-[13.5px]">
            <thead>
              <tr>
                {block.columns.map((c) => (
                  <th key={c} className={`border-b border-[#1c1c1c] px-2 py-3 text-left align-top text-[11px] font-semibold tracking-[0.18em] ${MUTED} max-md:px-1.5`}>
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row) => (
                <tr key={row.label}>
                  <td className={`border-b px-2 py-4 align-top ${LINE} max-md:px-1.5`}>
                    {row.href ? (
                      <Link href={row.href} className={`font-medium ${INK} hover:underline underline-offset-4`}>
                        {row.label}
                      </Link>
                    ) : (
                      <span className={`font-medium ${INK}`}>{row.label}</span>
                    )}
                  </td>
                  {row.cells.map((cell, i) => (
                    <td key={i} className={`border-b px-2 py-4 align-top [font-variant-numeric:tabular-nums] ${LINE} max-md:px-1.5`}>
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {block.note && <p className={`mt-3 text-xs leading-[1.8] ${MUTED}`}>{block.note}</p>}
        </div>
      );
    case "list":
      return (
        <ul className="mt-6">
          {block.items.map((item) => (
            <li key={item.text} className={`border-b py-4 text-[15.5px] leading-[1.9] ${LINE}`}>
              {item.href ? (
                <Link href={item.href} className="hover:underline underline-offset-4">
                  {item.text}
                </Link>
              ) : (
                item.text
              )}
            </li>
          ))}
        </ul>
      );
    case "bar-chart": {
      // Charts (JCE-183): the geometry is server-rendered SVG and every label is HTML text — an SVG
      // viewBox scaled to the column would shrink its text below legibility at 390px. Shades of the
      // paper palette only; the stack order is the legend's order.
      const totals = block.bars.map((b) => b.segments.reduce((n, s) => n + s.value, 0));
      const max = Math.max(...totals, 1);
      const order = block.legend ?? [...new Set(block.bars.flatMap((b) => b.segments.map((s) => s.label)))];
      const shade = (label: string) => SEGMENT_SHADES[Math.max(0, order.indexOf(label))] ?? SEGMENT_SHADES.at(-1)!;
      return (
        <div className="mt-10">
          <div
            className="flex items-end gap-2 md:gap-3"
            role="img"
            aria-label={block.bars.map((b, i) => `${b.label} ${totals[i]}`).join("、")}
          >
            {block.bars.map((bar, i) => {
              const total = totals[i];
              const segs = [...bar.segments].sort((a, b) => order.indexOf(a.label) - order.indexOf(b.label));
              let below = 0;
              const rects = segs.map((seg) => {
                const rect = { label: seg.label, y: 100 - ((below + seg.value) / (total || 1)) * 100, h: (seg.value / (total || 1)) * 100 };
                below += seg.value;
                return rect;
              });
              return (
                <div key={bar.label} className="flex min-w-0 flex-1 flex-col items-center">
                  <p className="text-[12px] [font-variant-numeric:tabular-nums]">{total}</p>
                  <div className="relative mt-2 h-[150px] w-full max-w-[46px]">
                    <svg
                      className="absolute bottom-0 left-0 w-full"
                      style={{ height: `${(total / max) * 100}%` }}
                      viewBox="0 0 10 100"
                      preserveAspectRatio="none"
                      aria-hidden
                    >
                      {rects.map((r) => (
                        <rect key={r.label} x="0" y={r.y} width="10" height={r.h} fill={shade(r.label)} />
                      ))}
                    </svg>
                  </div>
                  <p className={`mt-2 text-[11px] ${MUTED}`}>{bar.label}</p>
                </div>
              );
            })}
          </div>
          {block.legend && (
            <ul className="mt-5 flex flex-wrap gap-x-5 gap-y-2">
              {block.legend.map((label) => (
                <li key={label} className={`flex items-center gap-2 text-[11px] ${MUTED}`}>
                  <span className="inline-block h-[9px] w-[9px]" style={{ backgroundColor: shade(label) }} aria-hidden />
                  {label}
                </li>
              ))}
            </ul>
          )}
          {block.note && <p className={`mt-3 text-xs leading-[1.8] ${MUTED}`}>{block.note}</p>}
        </div>
      );
    }
    case "row-chart": {
      const max = Math.max(...block.rows.map((r) => r.value), 1);
      return (
        <div className="mt-8">
          {block.rows.map((row) => (
            <div key={row.label} className={`border-b py-3.5 ${LINE}`}>
              <div className="flex items-baseline justify-between gap-4">
                <p className="min-w-0 text-[14.5px]">
                  {row.href ? (
                    <Link href={row.href} className={`font-medium ${INK} hover:underline underline-offset-4`}>
                      {row.label}
                    </Link>
                  ) : (
                    row.label
                  )}
                </p>
                <p className="shrink-0 text-[14px] [font-variant-numeric:tabular-nums]">{row.valueText}</p>
              </div>
              <svg className="mt-2 block h-[7px] w-full" viewBox="0 0 100 7" preserveAspectRatio="none" aria-hidden>
                <rect x="0" y="0" width="100" height="7" fill="#f0f0f0" />
                <rect x="0" y="0" width={(row.value / max) * 100} height="7" fill="#1c1c1c" />
              </svg>
            </div>
          ))}
          {block.note && <p className={`mt-3 text-xs leading-[1.8] ${MUTED}`}>{block.note}</p>}
        </div>
      );
    }
    case "line-chart": {
      const pts = block.points;
      const values = pts.map((p) => p.value);
      const min = Math.min(...values);
      const max = Math.max(...values);
      const range = max - min || 1;
      // Percent space with headroom at both ends, so the line and its end dot never clip.
      const x = (i: number) => (pts.length === 1 ? 50 : (i / (pts.length - 1)) * 100);
      const y = (v: number) => 92 - ((v - min) / range) * 84;
      const last = pts.at(-1)!;
      const maxText = pts[values.indexOf(max)].valueText;
      const minText = pts[values.indexOf(min)].valueText;
      return (
        <figure className="mt-12">
          <figcaption className="flex items-baseline justify-between gap-4">
            <span className={`min-w-0 font-serif text-[17px] font-medium ${INK}`}>
              {block.href ? (
                <Link href={block.href} className="hover:underline underline-offset-4">
                  {block.title}
                </Link>
              ) : (
                block.title
              )}
            </span>
            <span className={`font-display shrink-0 text-[19px] font-medium ${INK}`}>
              {last.valueText}
              <span className={`ml-1.5 text-[11px] ${MUTED}`}>{block.unit}</span>
            </span>
          </figcaption>
          <div
            className="relative mt-4 h-[132px] md:h-[150px]"
            role="img"
            aria-label={`${block.title}の推移。直近は${last.label}の${last.valueText}${block.unit}。`}
          >
            <svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
              {min < 0 && max > 0 && (
                <line x1="0" x2="100" y1={y(0)} y2={y(0)} stroke="#c9c9c9" strokeWidth="1" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
              )}
              <polyline
                points={pts.map((p, i) => `${x(i)},${y(p.value)}`).join(" ")}
                fill="none"
                stroke="#1c1c1c"
                strokeWidth="1.5"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
            <span
              className="absolute h-[7px] w-[7px] rounded-full bg-[#1c1c1c]"
              style={{ left: `calc(${x(pts.length - 1)}% - 3.5px)`, top: `calc(${y(last.value)}% - 3.5px)` }}
              aria-hidden
            />
            <span
              className={`absolute left-0 text-[10.5px] [font-variant-numeric:tabular-nums] ${MUTED}`}
              style={{ top: `max(0px, calc(${y(max)}% - 16px))` }}
            >
              {maxText}
            </span>
            <span className={`absolute left-0 text-[10.5px] [font-variant-numeric:tabular-nums] ${MUTED}`} style={{ top: `calc(${y(min)}% + 3px)` }}>
              {minText}
            </span>
          </div>
          <div className={`mt-2 flex justify-between text-[10.5px] ${MUTED}`}>
            <span>{pts[0].label}</span>
            <span>{last.label}</span>
          </div>
          {block.note && <p className={`mt-2.5 text-xs leading-[1.8] ${MUTED}`}>{block.note}</p>}
        </figure>
      );
    }
  }
}

/** Stack shades for the bar chart's segments, darkest first — the paper palette's greys (JCE-183). */
const SEGMENT_SHADES = ["#1c1c1c", "#767676", "#b5b5b5", "#dedede"];

/** READ NEXT as the article page's own ruled index list (JCE-182) — not the hub's ArticleCard. */
function ReadNextRow({ card }: { card: ArticleCardModel }) {
  return (
    <Link href={card.href} className={`group flex gap-5 border-b py-6 ${LINE}`}>
      <div className="min-w-0 flex-1">
        <p className={`text-[10.5px] tracking-[0.2em] uppercase ${MUTED}`}>{card.tags}</p>
        <p className={`mt-1.5 flex items-center gap-3 text-[11.5px] tracking-[0.08em] ${MUTED}`}>
          <span className={INK}>{card.kindLabel}</span>
          <span>{dotDate(card.publishedAt)}</span>
        </p>
        <h3 className={`mt-2 font-serif text-[18px] leading-[1.6] font-medium group-hover:underline group-hover:underline-offset-4 md:text-[20px] ${INK}`}>
          {card.title}
        </h3>
        {card.sub && <p className={`mt-1.5 line-clamp-2 text-[13px] leading-[1.8] ${MUTED}`}>{card.sub}</p>}
      </div>
      {card.image && (
        <div className="aspect-[3/2] w-[104px] shrink-0 self-start overflow-hidden bg-[#f2f2f2] md:w-[140px]">
          <Image src={card.image} alt={card.imageAlt} sizes="(max-width: 768px) 104px, 140px" className="h-full w-full object-cover" />
        </div>
      )}
    </Link>
  );
}

export function ArticleView({
  article,
  isNew,
  readNextCards,
}: {
  article: Article;
  isNew: boolean;
  readNextCards: ArticleCardModel[];
}) {
  const hero = ARTICLE_IMAGES[article.id];
  return (
    <div className={`bg-white ${BODY}`}>
      <div className="mx-auto max-w-[1120px] px-6">
        <p className="pt-8 text-[11px] tracking-[0.26em]">
          <Link href="/articles" className={`${MUTED} hover:text-[#1c1c1c] hover:underline hover:underline-offset-4`}>
            <span aria-hidden>← </span>ARTICLES
          </Link>
        </p>
      </div>

      <header className="mx-auto max-w-[880px] px-6 text-center">
        <p className={`mt-12 text-[11px] tracking-[0.3em] uppercase ${MUTED}`}>{article.tags}</p>
        <h1 className={`mt-6 font-serif text-[28px] leading-[1.5] font-medium md:text-[40px] md:leading-[1.45] ${INK}`}>{article.title}</h1>
        <p className={`mx-auto mt-7 max-w-[720px] text-[15.5px] leading-[2.0] md:text-[17px] ${DEK}`}>{article.lead}</p>
        <p className={`mt-8 flex items-center justify-center gap-3 text-[12px] tracking-[0.14em] ${MUTED}`}>
          <span className={INK}>{article.kindLabel}</span>
          <span aria-hidden>·</span>
          <span>{dotDate(article.publishedAt)}</span>
          {isNew && (
            <span className="border border-[#1c1c1c] px-[9px] pt-[2px] pb-[1px] text-[10px] leading-[1.6] tracking-[0.24em] text-[#1c1c1c]">new</span>
          )}
        </p>
      </header>

      {hero && (
        <div className="mx-auto mt-12 max-w-[1080px] px-6">
          <div className="aspect-[3/2] overflow-hidden bg-[#f2f2f2] md:aspect-[16/8]">
            <Image src={hero} alt="" sizes="(max-width: 768px) 100vw, 1080px" className="h-full w-full object-cover" />
          </div>
        </div>
      )}

      <div className="mx-auto max-w-[680px] px-6">
        <div className="mt-14 text-[16px] md:text-[17px]">
          {article.blocks.map((block, i) => (
            <Block key={i} block={block} />
          ))}
        </div>

        <div className="mt-20 border-t border-[#1c1c1c] pt-6">
          <p className={`text-[11px] font-semibold tracking-[0.24em] ${INK}`}>出典と数え方</p>
          <p className={`mt-3 text-[12.5px] leading-[1.95] ${MUTED}`}>{article.sourceNote}</p>
        </div>

        {/* JCE-185: one quiet destination at the end of every article — the company-type quiz
            (the funnel's article step; the click sends the event name only). */}
        <div className={`mt-14 border-t pt-8 text-center ${LINE}`}>
          <p className={`text-[11px] tracking-[0.3em] uppercase ${MUTED}`}>Company Type Quiz</p>
          <p className="mx-auto mt-4 max-w-[520px] text-[14.5px] leading-[1.95]">
            自分に近いのは、どんなタイプの会社か。企業タイプ診断（無料）では、16の質問から近い産業と会社が分かります。回答はブラウザの外に送られません。
          </p>
          <p className="mt-5">
            <TrackedLink
              href="https://shindan.kigyo-hyakka.com/"
              event="article_to_diagnosis"
              className={`text-[12px] tracking-[0.18em] ${INK} underline decoration-[#c9c9c9] underline-offset-8 hover:decoration-[#1c1c1c]`}
            >
              企業タイプ診断を受ける
            </TrackedLink>
          </p>
        </div>

        {readNextCards.length > 0 && (
          <section aria-label="次に読む" className="mt-24">
            <p className="text-center">
              <span className={`font-display text-[20px] font-medium tracking-[0.28em] ${INK}`}>READ NEXT</span>
            </p>
            <p className={`mt-2 text-center text-[11px] tracking-[0.3em] ${MUTED}`}>次に読む</p>
            <div className={`mt-10 border-t ${LINE}`}>
              {readNextCards.map((card) => (
                <ReadNextRow key={card.href + card.title} card={card} />
              ))}
            </div>
          </section>
        )}

        <div className="mt-20 pb-[110px] text-center">
          <Link
            href="/articles"
            className={`text-[11.5px] tracking-[0.3em] ${INK} underline decoration-[#c9c9c9] underline-offset-8 hover:decoration-[#1c1c1c]`}
          >
            BACK TO ARTICLES
          </Link>
        </div>
      </div>
    </div>
  );
}

/** The features' themes in the hub's English tag form (the mockup's card tags are English). */
export const FEATURE_TOPIC_EN: Record<string, string> = {
  海外売上: "Overseas Sales",
  給与: "Salary",
  成長: "Growth",
  雇用: "Employment",
  配当: "Dividends",
  生産性: "Productivity",
  自己資本: "Equity",
  利益: "Profit",
  勤続: "Years of Service",
  事業構成: "Business Mix",
  設備投資: "Capital Investment",
  研究開発: "Research and Development",
  雇用の変化: "Employment Change",
};

export const featureTags = (feature: Feature) => `Feature${feature.topic ? `, ${FEATURE_TOPIC_EN[feature.topic] ?? feature.topic}` : ""}`;

/** A feature resolved into the hub's card model, for READ NEXT and the hub itself. */
export function featureCardModel(feature: Feature): ArticleCardModel {
  return {
    href: `/features/${feature.id}`,
    image: FEATURE_IMAGES[feature.id] ?? ARTICLE_IMAGES[feature.id],
    imageAlt: "",
    tags: featureTags(feature),
    kindLabel: "特集",
    publishedAt: feature.publishedAt,
    title: feature.title,
    sub: feature.subtitle ?? (feature.takeaways?.[0] ? toPlainText(feature.takeaways[0]) : undefined),
  };
}
