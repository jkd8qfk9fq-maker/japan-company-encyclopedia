import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ChartTools } from "@/components/article/chart-tools";
import { AdSlot } from "@/components/ads/ad-slot";
import { featureCardModel, featureTags } from "@/components/article/article-view";
import {
  MagazineArticle,
  MagazineHeading,
  PAPER_INK as INK,
  PAPER_LINE as LINE,
  PAPER_MUTED as MUTED,
} from "@/components/magazine/magazine-article";
import { RichText } from "@/components/rich-text/rich-text";
import { SourceList } from "@/components/sources/source-list";
import { INDUSTRY_LABELS } from "@/lib/industry-labels";
import { featureSections, leadBarValue, readingMinutes } from "@/lib/feature-meta";
import { companyRepository, termRepository } from "@/lib/repositories";
import type { Feature, FeatureBlock } from "@/types/feature";
import { FEATURE_IMAGES } from "@/assets/magazine";
import { ReadingProgress } from "./reading-progress";
import { T } from "@/components/i18n/t";
import { toPlainText } from "@/lib/rich-text";
import { FEATURE_READINGS } from "@/lib/feature-readings";
import { F } from "@/components/i18n/figure";
import { L } from "@/components/i18n/label";
import { CL } from "@/components/i18n/content-label";

/**
 * A feature, dressed by the shared magazine template (operator instruction, 2026-12-09: 特集と
 * 今後の記事デザインは VOGUE デザインを採用し、記事のテンプレートを作成する). The frame —
 * centred header, hero, stat band, share buttons, READ NEXT — is
 * src/components/magazine/magazine-article.tsx, the same one the articles use (JCE-182); this
 * file keeps only what is the feature's own: the contents chips fixed above the bottom
 * navigation (JCE-150, moved down in JCE-293), the finding
 * first (「この特集のポイント」, JCE-111), the sections in order, a table of numbers shown as
 * bars with the printed value beside each — the bar only draws the value, it carries no figure
 * of its own, and the largest bars are drawn in full ink so the ranking reads by darkness too
 * (JCE-150, recoloured to the paper palette) — the sources collected at the foot, and the
 * explore links. Long tables show their first rows and fold the rest. Everything here is still
 * the same data: the blocks, figures and takeaways come from feature-articles.ts, and the
 * English reference text rides on <CL> (JCE-148). No figure, wording, period, coverage or
 * source changes; the hub (/features) keeps its own design, as /articles did in JCE-182.
 */

const VISIBLE_ROWS = 8;

type TableRow = Extract<FeatureBlock, { type: "data-table" }>["rows"][number];

async function BarRow({ row, max, hasBars, lead, rest }: { row: TableRow; max: number; hasBars: boolean; lead: boolean; rest: string[] }) {
  // Name and value on one line, the bar full width beneath: on a phone a bar squeezed between the two was a few
  // pixels wide and could not be compared. The lead rows — the table's largest bars — are drawn in full ink and
  // the rest in grey, so the ranking reads by darkness as well as by length.
  return (
    <li className={`border-b py-4 ${LINE}`}>
      <div className="flex items-baseline justify-between gap-4">
        <span className="min-w-0 text-[14.5px]">
          {row.href ? (
            <Link href={row.href} className={`font-medium ${INK} hover:underline underline-offset-4`}>
              <CL s={row.label} />
            </Link>
          ) : (
            <CL s={row.label} />
          )}
        </span>
        <span className="figures shrink-0 text-right text-[14px] whitespace-nowrap [font-variant-numeric:tabular-nums]">{row.values[0]}</span>
      </div>
      {hasBars && (
        <div className="relative mt-2 h-[7px] w-full bg-[#f0f0f0]" aria-hidden>
          <div className={`absolute inset-y-0 left-0 ${lead ? "bg-[#1c1c1c]" : "bg-[#c9c9c9]"}`} style={{ width: `${(Math.abs(row.bar!) / max) * 100}%` }} />
        </div>
      )}
      {row.values.length > 1 && (
        <p className={`figures mt-1.5 text-right text-xs ${MUTED}`}>
          {row.values.slice(1).map((v, j) => `${rest[j] ?? ""} ${v}`.trim()).join("　")}
        </p>
      )}
    </li>
  );
}

async function BarTable({ block, title, path }: { block: Extract<FeatureBlock, { type: "data-table" }>; title: string; path: string }) {
  const lead = leadBarValue(block.rows);
  const hasBars = lead !== null;
  const max = lead ?? 0;
  const [primary, ...rest] = block.columns;

  const head = block.rows.slice(0, VISIBLE_ROWS);
  const tail = block.rows.slice(VISIBLE_ROWS);
  return (
    <figure className="mt-12 border-t-2 border-t-[#1c1c1c] pt-6">
      {block.title && (
        <figcaption className={`font-serif text-[17px] leading-[1.6] font-medium md:text-[19px] ${INK}`}>
          <CL s={block.title} />
        </figcaption>
      )}
      <p className={`mt-1.5 text-[11px] tracking-[0.06em] ${MUTED}`}>{hasBars ? `棒の長さは「${primary}」` : primary}</p>
      <ol className="mt-2">
        {head.map((row) => <BarRow key={row.label} row={row} max={max} hasBars={hasBars} lead={hasBars && Math.abs(row.bar!) === lead} rest={rest} />)}
      </ol>
      {tail.length > 0 && (
        <details className="group">
          <summary className={`mt-3 flex min-h-11 cursor-pointer list-none items-center justify-center border text-sm hover:bg-[#f7f7f7] [&::-webkit-details-marker]:hidden ${LINE}`}>
            <span className="group-open:hidden"><span data-l="ja">残り{tail.length}件を表示</span><span data-l="en">Show remaining {tail.length}</span></span>
            <span className="hidden group-open:inline"><T m={{ ja: "閉じる", en: "Close" }} /></span>
          </summary>
          <ol>
            {tail.map((row) => <BarRow key={row.label} row={row} max={max} hasBars={hasBars} lead={hasBars && Math.abs(row.bar!) === lead} rest={rest} />)}
          </ol>
        </details>
      )}
      <p className={`mt-4 text-xs leading-[1.8] ${MUTED}`}><CL s={block.note} /></p>
      <ChartTools title={block.title ?? title} path={path} note={toPlainText(block.note)} columns={["", ...block.columns]} rows={block.rows.map((r) => [r.label, ...r.values])} bars={block.rows.map((r) => r.bar ?? null)} />
    </figure>
  );
}

/** What else the figures allow, and what they do not say (JCE-404). */
export function OtherReadings({ id }: { id: string }) {
  const reading = FEATURE_READINGS[id];
  if (!reading) return null;
  return (
    <section id="other-readings" aria-labelledby="other-readings-title" className="mt-20 scroll-mt-24">
      <h2 id="other-readings-title" className={`text-center font-serif text-[22px] leading-[1.6] font-medium md:text-[25px] ${INK}`}>
        <T m={{ ja: "ほかの読み方と、言えないこと", en: "Other readings, and what this does not show" }} />
      </h2>
      <dl className={`mt-8 border-t ${LINE}`}>
        {([
          [{ ja: "ほかの読み方", en: "Another reading" }, reading.other],
          [{ ja: "言えないこと", en: "What it does not show" }, reading.cannot],
        ] as const).map(([label, text]) => (
          <div key={label.ja} className={`border-b py-5 md:flex md:gap-6 ${LINE}`}>
            <dt className={`shrink-0 text-sm font-semibold md:w-36 ${INK}`}><T m={label} /></dt>
            <dd className="mt-2 text-[15.5px] leading-[1.95] md:mt-0"><T m={text} /></dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** One explore group as a ruled index list: a small label, then one hairline row per destination. */
function ExploreGroup({ label, children }: { label: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="mt-8">
      <p className={`text-[11px] tracking-[0.24em] uppercase ${MUTED}`}>{label}</p>
      <ul className={`mt-2 border-t ${LINE}`}>{children}</ul>
    </div>
  );
}

function ExploreRow({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <li className={`border-b ${LINE}`}>
      <Link href={href} className={`group flex min-h-11 items-center justify-between gap-4 py-2 text-[15px] ${INK}`}>
        <span className="group-hover:underline group-hover:underline-offset-4">{children}</span>
        <ArrowRight className="arrow-icon size-4 shrink-0 text-[#c9c9c9]" aria-hidden />
      </Link>
    </li>
  );
}

export async function FeatureArticle({ feature, others = [] }: { feature: Feature; others?: Feature[] }) {
  const [companies, terms] = await Promise.all([
    companyRepository.getMany(feature.relatedCompanies),
    termRepository.getMany(feature.relatedTerms),
  ]);
  const callouts = new Map(
    (await companyRepository.getMany(
      feature.body.flatMap((b) => (b.type === "company-callout" ? [b.companyId] : [])),
    )).map((c) => [c.id, c]),
  );
  const sections = featureSections(feature);
  const minutes = readingMinutes(feature);
  const photo = FEATURE_IMAGES[feature.id];
  const heroSrc = feature.heroImage ?? photo;
  const heroAlt = feature.heroImage ? (feature.heroImageAlt ?? "") : "";
  // Each heading block's number, by its position in the body (the same order featureSections uses).
  const headingNumber = new Map(feature.body.flatMap((b, i) => (b.type === "heading" ? [i] : [])).map((bodyIndex, n) => [bodyIndex, n + 1]));

  return (
    <article>
      <ReadingProgress targetId="feature-body" />
      <MagazineArticle
        data={{
          id: feature.id,
          kindLabel: "特集",
          eyebrow: featureTags(feature),
          title: feature.title,
          lead: feature.subtitle,
          publishedAt: feature.publishedAt,
          updatedAt: feature.updatedAt,
          scope: feature.scope,
          stats: feature.keyFigures?.map((k) => ({ value: k.value, caption: k.label })),
          image: heroSrc ? { src: heroSrc, alt: heroAlt, credit: heroAlt || undefined } : undefined,
        }}
        backHref="/features"
        backLabel="FEATURES"
        sharePath={`/features/${feature.id}`}
        titleNode={<CL s={feature.title} />}
        leadNode={feature.subtitle ? <CL s={feature.subtitle} /> : undefined}
        metaExtra={
          <>
            <span data-l="ja">約{minutes}分で読めます</span>
            <span data-l="en">About {minutes} min read</span>
          </>
        }
        stats={feature.keyFigures?.map((k) => ({ value: <F s={k.value} />, caption: <CL s={k.label} /> }))}
        readNext={{ label: <T m={{ ja: "次に読む特集", en: "Next features to read" }} />, cards: others.slice(0, 3).map(featureCardModel) }}
      >
        <div id="feature-body" className="pt-12 pb-20">
          {sections.length > 0 && (
            // The table of contents is a row of chips (JCE-150) fixed above the bottom
            // navigation (JCE-293): under the header it covered the line being read once
            // the header hid on scroll. Anchor links only.
            <nav aria-label="目次" className="fixed inset-x-3 bottom-(--bottom-nav-space) z-30 overflow-x-auto rounded-full glass-bar px-2 py-1.5 [--glass-edge:0.85] [--glass-tint:#ffffff] [scrollbar-width:none] md:inset-x-auto md:left-1/2 md:bottom-4 md:w-[min(720px,calc(100vw-2rem))] md:-translate-x-1/2 [&::-webkit-scrollbar]:hidden">
              <ul className="flex gap-1">
                {feature.takeaways && feature.takeaways.length > 0 && (
                  <li className="shrink-0">
                    <a href="#points" className="flex min-h-11 items-center rounded-full px-3 text-[12.5px] tracking-[0.06em] whitespace-nowrap text-[#595959] hover:bg-[#f2f2f2] hover:text-[#1c1c1c]"><T m={{ ja: "ポイント", en: "Key points" }} /></a>
                  </li>
                )}
                {sections.map((s) => (
                  <li key={s.id} className="shrink-0">
                    <a href={`#${s.id}`} className="flex min-h-11 items-center gap-1.5 rounded-full px-3 text-[12.5px] tracking-[0.06em] whitespace-nowrap text-[#595959] hover:bg-[#f2f2f2] hover:text-[#1c1c1c]">
                      <span className="figures text-[#8f8f8f]">{String(s.index).padStart(2, "0")}</span>
                      <L s={s.title} />
                    </a>
                  </li>
                ))}
                <li className="shrink-0">
                  <a href="#feature-sources" className="flex min-h-11 items-center rounded-full px-3 text-[12.5px] tracking-[0.06em] whitespace-nowrap text-[#595959] hover:bg-[#f2f2f2] hover:text-[#1c1c1c]"><T m={{ ja: "出典", en: "Sources" }} /></a>
                </li>
              </ul>
            </nav>
          )}

          {feature.takeaways && feature.takeaways.length > 0 && (
            <section id="points" aria-labelledby="points-title" className="mt-14 scroll-mt-24">
              <p className={`text-center text-[11px] tracking-[0.32em] uppercase ${MUTED}`}>Key Points</p>
              <h2 id="points-title" className={`mt-3 text-center font-serif text-[22px] leading-[1.6] font-medium md:text-[25px] ${INK}`}>
                <T m={{ ja: "この特集のポイント", en: "Key points of this feature" }} />
              </h2>
              <ol className={`mt-8 border-t ${LINE}`}>
                {feature.takeaways.map((t, i) => (
                  <li key={i} className={`flex gap-4 border-b py-5 text-[15.5px] leading-[1.95] ${LINE}`}>
                    <span className={`font-display shrink-0 text-[17px] font-medium ${INK}`}>{i + 1}</span>
                    <span><RichText text={t} /></span>
                  </li>
                ))}
              </ol>
            </section>
          )}

          <div className="mt-4 text-[16px] md:text-[17px]">
            {feature.body.map((block, i) => {
              switch (block.type) {
                case "heading": {
                  const headingIndex = headingNumber.get(i)!;
                  return (
                    <MagazineHeading key={i} id={`section-${headingIndex}`} eyebrow={`Section ${String(headingIndex).padStart(2, "0")}`}>
                      <CL s={block.text} />
                    </MagazineHeading>
                  );
                }
                case "paragraph":
                  return (
                    <div key={i} className="mt-7 first:mt-0">
                      <p className="leading-[2.05]">
                        <RichText text={block.text} />
                      </p>
                    </div>
                  );
                case "quote":
                  return (
                    <figure key={i} className={`my-14 border-y py-10 text-center ${LINE}`}>
                      <blockquote className={`font-serif text-[21px] leading-[1.85] font-medium md:text-[25px] ${INK}`}>
                        <RichText text={block.text} />
                      </blockquote>
                      <figcaption className={`mt-5 text-[12px] tracking-[0.14em] ${MUTED}`}><CL s={block.attribution} /></figcaption>
                    </figure>
                  );
                case "data-table":
                  return <BarTable key={i} block={block} title={feature.title} path={`/features/${feature.id}`} />;
                case "company-callout": {
                  const company = callouts.get(block.companyId);
                  if (!company) return null;
                  return (
                    <Link key={i} href={`/companies/${company.id}`} className={`group my-14 block border-y py-10 text-center ${LINE}`}>
                      <p className={`text-[11px] tracking-[0.3em] uppercase ${MUTED}`}>
                        <T m={{ ja: "この特集の企業", en: "Companies in this feature" }} />
                      </p>
                      {company.shortNameEn && <p className={`wordmark mt-5 text-[34px] ${INK}`} aria-hidden>{company.shortNameEn}</p>}
                      <p className={`mt-2 font-serif text-[21px] font-medium group-hover:underline group-hover:underline-offset-4 ${INK}`}><L s={company.name} /></p>
                      <p className="mx-auto mt-4 max-w-[520px] text-[14.5px] leading-[1.95] text-[#595959]"><CL s={block.text} /></p>
                      <span className={`mt-5 inline-flex items-center gap-1.5 text-[12px] tracking-[0.18em] ${INK} underline decoration-[#c9c9c9] underline-offset-8 group-hover:decoration-[#1c1c1c]`}>
                        <span data-l="ja">企業ページを見る <ArrowRight className="arrow-icon inline size-3.5" aria-hidden /></span><span data-l="en">View company page <ArrowRight className="arrow-icon inline size-3.5" aria-hidden /></span>
                      </span>
                    </Link>
                  );
                }
              }
            })}
          </div>

          <OtherReadings id={feature.id} />

          <AdSlot placement="feature-inline" />

          <div id="feature-sources" className="mt-20 scroll-mt-24 border-t border-[#1c1c1c] pt-6">
            <p className={`text-[11px] font-semibold tracking-[0.24em] ${INK}`}>
              <T m={{ ja: "出典", en: "Sources" }} />
            </p>
            {/* JCE-268: per-block source references, collected here at the foot
                instead of under each paragraph and quote. */}
            {feature.body.some((block) => (block.type === "paragraph" || block.type === "quote") && block.sourceIds && block.sourceIds.length > 0) && (
              <ul className="mt-5 space-y-1">
                {feature.body.map((block, i) =>
                  (block.type === "paragraph" || block.type === "quote") && block.sourceIds && block.sourceIds.length > 0 ? (
                    <li key={i} className="flex flex-wrap items-baseline gap-x-2">
                      <span className={`text-xs ${MUTED}`}>
                        <T m={{ ja: block.type === "quote" ? "引用" : "本文", en: block.type === "quote" ? "Quote" : "Text" }} />
                      </span>
                      <SourceList sources={feature.sources} sourceIds={block.sourceIds} variant="refs" />
                    </li>
                  ) : null,
                )}
              </ul>
            )}
            <div id="sources" className="scroll-mt-24">
              <SourceList sources={feature.sources} variant="index" className="mt-5" />
            </div>
          </div>

          {(companies.length > 0 || feature.relatedIndustries.length > 0 || terms.length > 0) && (
            <aside aria-labelledby="feature-explore" className="mt-20">
              <p className={`text-center text-[11px] tracking-[0.32em] uppercase ${MUTED}`}>Explore</p>
              <h2 id="feature-explore" className={`mt-3 text-center font-serif text-[22px] leading-[1.6] font-medium md:text-[25px] ${INK}`}>
                <T m={{ ja: "この特集から調べる", en: "Explore from this feature" }} />
              </h2>
              {companies.length > 0 && (
                <ExploreGroup label={<T m={{ ja: "企業", en: "Companies" }} />}>
                  {companies.map((c) => (
                    <ExploreRow key={c.id} href={`/companies/${c.id}`}><L s={c.name} /></ExploreRow>
                  ))}
                </ExploreGroup>
              )}
              {feature.relatedIndustries.length > 0 && (
                <ExploreGroup label={<T m={{ ja: "業界", en: "Industry" }} />}>
                  {feature.relatedIndustries.map((id) => (
                    <ExploreRow key={id} href={`/industries/${id}`}>
                      <T m={{ ja: INDUSTRY_LABELS[id].name, en: INDUSTRY_LABELS[id].nameEn }} />
                    </ExploreRow>
                  ))}
                </ExploreGroup>
              )}
              {terms.length > 0 && (
                <ExploreGroup label={<T m={{ ja: "用語", en: "Terms" }} />}>
                  {terms.map((t) => (
                    <ExploreRow key={t.id} href={`/terms#${t.id}`}>{t.term}</ExploreRow>
                  ))}
                </ExploreGroup>
              )}
            </aside>
          )}
        </div>
      </MagazineArticle>
    </article>
  );
}
