import Image from "next/image";
import Link from "next/link";
import { ARTICLE_IMAGES } from "@/assets/articles";
import { FEATURE_IMAGES } from "@/assets/features";
import { ArticleCard, dotDate, type ArticleCardModel } from "@/components/article/article-card";
import { toPlainText } from "@/lib/rich-text";
import type { Article, ArticleBlock } from "@/types/article";
import type { Feature } from "@/types/feature";

/**
 * One article page (JCE-180), laid out as the approved mockup's article: a narrow column, the tags and
 * date above a gothic title, a lead, a wide photograph, then the generated blocks — headings in the
 * two-tier EN/JP form, stat bands, tables and lists — a source note, and READ NEXT cards. The palette
 * is the mockup's own (see article-card.tsx).
 */

const INK = "text-[#1c1c1c]";
const MUTED = "text-[#8f8f8f]";
const LINE = "border-[#e6e6e6]";

function Block({ block }: { block: ArticleBlock }) {
  switch (block.type) {
    case "heading":
      return (
        <div className="mt-16 mb-[22px] flex items-baseline gap-4">
          <span className={`text-[19px] font-semibold tracking-[0.22em] ${INK}`}>{block.en}</span>
          <span className={`text-xs tracking-[0.24em] ${MUTED}`}>{block.jp}</span>
        </div>
      );
    case "paragraph":
      return <p className="mt-4 leading-[1.9] first:mt-0">{block.text}</p>;
    case "stats":
      return (
        <div className={`mt-2 grid grid-cols-2 gap-px border bg-[#e6e6e6] md:grid-cols-4 ${LINE}`}>
          {block.stats.map((s) => (
            <div key={s.caption} className="bg-white px-3.5 pt-[22px] pb-[18px] text-center">
              <p className={`text-[30px] leading-[1.3] font-semibold tracking-[0.02em] ${INK}`}>{s.value}</p>
              <p className={`mt-1.5 text-[11.5px] leading-[1.7] tracking-[0.08em] ${MUTED}`}>{s.caption}</p>
            </div>
          ))}
        </div>
      );
    case "table":
      return (
        <div className="mt-1.5">
          <table className="w-full border-collapse text-[14.5px] max-md:text-[13.5px]">
            <thead>
              <tr>
                {block.columns.map((c) => (
                  <th key={c} className={`border-b px-2.5 py-[13px] text-left align-top text-[11px] font-semibold tracking-[0.2em] ${MUTED} ${LINE} max-md:px-1.5 max-md:py-[11px]`}>
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row) => (
                <tr key={row.label}>
                  <td className={`border-b px-2.5 py-[13px] align-top ${LINE} max-md:px-1.5 max-md:py-[11px]`}>
                    {row.href ? (
                      <Link href={row.href} className={`font-semibold ${INK} hover:underline underline-offset-4`}>
                        {row.label}
                      </Link>
                    ) : (
                      <span className={`font-semibold ${INK}`}>{row.label}</span>
                    )}
                  </td>
                  {row.cells.map((cell, i) => (
                    <td key={i} className={`border-b px-2.5 py-[13px] align-top [font-variant-numeric:tabular-nums] ${LINE} max-md:px-1.5 max-md:py-[11px]`}>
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
        <ul className="mt-1">
          {block.items.map((item) => (
            <li key={item.text} className={`border-b px-0.5 py-[11px] text-[14.5px] ${LINE}`}>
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
  }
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
  const crumb = article.tags.split(",")[0]?.trim().toUpperCase();
  return (
    <div className="bg-white text-[#3d3d3d]">
      <div className="mx-auto max-w-[1120px] px-6">
        <div className="mx-auto max-w-[760px]">
          <p className={`pt-[34px] text-[11px] tracking-[0.22em] ${MUTED}`}>
            <Link href="/articles" className={`font-semibold ${INK} hover:underline underline-offset-4`}>
              ARTICLES
            </Link>
            <span aria-hidden>　/　</span>
            {crumb}
          </p>

          <div className="pt-11">
            <p className={`text-[11px] tracking-[0.2em] ${MUTED} uppercase`}>{article.tags}</p>
            <p className={`mt-2.5 flex items-center gap-3 text-[12.5px] tracking-[0.08em] ${MUTED}`}>
              <span className={INK}>{article.kindLabel}</span>
              <span>{dotDate(article.publishedAt)}</span>
              {isNew && (
                <span className="border border-[#1c1c1c] px-[9px] pt-[2px] pb-[1px] text-[10px] leading-[1.6] tracking-[0.24em] text-[#1c1c1c]">new</span>
              )}
            </p>
            <h1 className={`mt-5 text-[23px] leading-[1.6] font-semibold tracking-[0.02em] md:text-[31px] ${INK}`}>{article.title}</h1>
            <p className="mt-[22px] leading-[2.05]">{article.lead}</p>
          </div>

          {hero && (
            <div className="mt-10 aspect-[3/2] overflow-hidden bg-[#f2f2f2] md:aspect-[21/9]">
              <Image src={hero} alt="" sizes="(max-width: 640px) 100vw, 760px" className="h-full w-full object-cover" />
            </div>
          )}

          <div className="text-[15.5px]">
            {article.blocks.map((block, i) => (
              <Block key={i} block={block} />
            ))}
          </div>

          <div className={`mt-14 border p-[20px_22px] text-[12.5px] leading-[1.95] ${MUTED} ${LINE}`}>
            <p className={`text-[11px] font-semibold tracking-[0.14em] ${INK}`}>出典と数え方</p>
            <p className="mt-1">{article.sourceNote}</p>
          </div>

          {readNextCards.length > 0 && (
            <section aria-label="次に読む">
              <div className="mt-16 mb-[22px] flex items-baseline gap-4">
                <span className={`text-[19px] font-semibold tracking-[0.22em] ${INK}`}>READ NEXT</span>
                <span className={`text-xs tracking-[0.24em] ${MUTED}`}>次に読む</span>
              </div>
              <div className="grid grid-cols-1 gap-10 md:grid-cols-2 md:gap-11">
                {readNextCards.map((card) => (
                  <ArticleCard key={card.href + card.title} card={card} />
                ))}
              </div>
            </section>
          )}

          <div className="mt-[84px] pb-[110px] text-center">
            <Link
              href="/articles"
              className={`inline-block border border-[#1c1c1c] px-[52px] py-[15px] text-xs tracking-[0.26em] ${INK} hover:bg-[#1c1c1c] hover:text-white`}
            >
              BACK TO ARTICLES
            </Link>
          </div>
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
