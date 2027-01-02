import { RELATIONSHIP_LABEL } from "./related-companies";
import { quarterlyTrend, type QuarterlyTrend } from "@/lib/quarterly";
import { segmentShares } from "@/lib/strategy";
import { basisChangeShortNotes } from "@/lib/financial-history";
import { formatYenAxis } from "@/lib/utils/format";
import { scopeLabel } from "@/lib/company-metrics";
import type { Company, FinancialRecord, RelationshipKind } from "@/types/company";
import { T } from "@/components/i18n/t";
import { F } from "@/components/i18n/figure";
import { L } from "@/components/i18n/label";

/**
 * The company's first-view dashboard (2026-11-23 redesign, after the operator's mockup): the registered years as one small
 * chart, what the revenue is made of, and the first tie — the three things a reader asks after "how big".
 * Dense, not cluttered: each block is a summary that links to the section holding the detail and its sources.
 * Only printed figures and their direct arithmetic; a block with no data is not drawn (JCE-026).
 */

const byPeriod = (records: FinancialRecord[]) => [...records].sort((a, b) => a.periodEnd.localeCompare(b.periodEnd));

/** Ties worth a first look, in this order: who owns it, who it sells to and buys from, then the rest. */
const TIE_ORDER: RelationshipKind[] = ["parent", "major-shareholder", "customer", "supplier", "business-partner", "subsidiary", "affiliate", "other-affiliated-company", "technology", "competitor", "same-industry", "same-business-model"];

/** 「2022年3月期」→「22/3」: up to ten bars share 320 units, so the label carries only what tells the years apart. */
const shortYear = (fiscalYear: string) => fiscalYear.replace(/^\d{2}(\d{2})年(\d+)月期$/, "$1/$2");

function TrendChart({ records }: { records: FinancialRecord[] }) {
  // Every registered year, not the latest five (JCE-316); the 5期 figures elsewhere still read `recentFinancials`.
  const years = byPeriod(records).filter((r) => r.revenue !== null);
  if (years.length < 2) return null;
  // Read on the years drawn, so a divider always falls between two bars; the full wording is in the long history.
  const changeNotes = basisChangeShortNotes(years);
  const changeAt = new Set(changeNotes.map((n) => n.periodEnd));
  const W = 320;
  const H = 128;
  const left = 4;
  const right = 4;
  const top = 18;
  const bottom = 20;
  const plotH = H - top - bottom;
  const maxRevenue = Math.max(...years.map((y) => y.revenue!), 1);
  const incomes = years.map((y) => y.netIncome).filter((v): v is number => v !== null);
  // Net income has its own scale, from zero (or its lowest loss) to its highest — the bars and the line are read
  // against their own labels, never against each other.
  const lo = Math.min(0, ...incomes);
  const hi = Math.max(0, ...incomes);
  const span = hi - lo || 1;
  const slot = (W - left - right) / years.length;
  const barW = Math.min(30, slot * 0.5);
  const x = (i: number) => left + slot * i + slot / 2;
  const yBar = (v: number) => top + plotH - (v / maxRevenue) * plotH;
  const yLine = (v: number) => top + plotH - ((v - lo) / span) * plotH;
  const points = years.map((y, i) => (y.netIncome === null ? null : `${x(i)},${yLine(y.netIncome)}`)).filter(Boolean);
  const last = years.at(-1)!;
  return (
    <figure className="m-0">
      <figcaption className="flex items-baseline justify-between gap-2 text-[0.6875rem] text-muted-foreground">
        <span className="flex items-center gap-2.5">
          <span className="inline-flex items-center gap-1">
            <span aria-hidden className="size-2 rounded-xs bg-(--chart-revenue)" />
            <L s={last.revenueLabel} />
          </span>
          <span className="inline-flex items-center gap-1">
            <span data-l="ja"><span aria-hidden className="size-2 rounded-full bg-(--chart-net-income)" />
            純利益（別の目盛り）
          </span><span data-l="en"><span aria-hidden className="size-2 rounded-full bg-(--chart-net-income)" />Net income (separate scale)</span></span>
        </span>
        <span className="figures"><span data-l="ja">{years.length}期</span><span data-l="en">Fiscal year {years.length}</span></span>
      </figcaption>
      {/* The first and latest revenue as text, not on the bars: a label inside a bar fails on a thin one. */}
      <p className="figures mt-1 text-xs">
        <span className="text-muted-foreground"><F s={years[0]!.fiscalYear} /></span> <F s={formatYenAxis(years[0]!.revenue!)} />
        <span className="mx-1 text-muted-foreground">→</span>
        <span className="text-muted-foreground"><F s={last.fiscalYear} /></span> <span className="font-semibold"><F s={formatYenAxis(last.revenue!)} /></span>
      </p>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${years[0]!.fiscalYear}から${last.fiscalYear}までの${last.revenueLabel}と純利益`} className="mt-1 h-auto max-h-44 w-full">
        <line x1={left} x2={W - right} y1={top + plotH} y2={top + plotH} stroke="currentColor" strokeOpacity={0.25} />
        {years.map((y, i) => (
          <g key={y.periodEnd}>
            <rect x={x(i) - barW / 2} y={yBar(y.revenue!)} width={barW} height={top + plotH - yBar(y.revenue!)} rx={2} fill="var(--chart-revenue)" />
            <text x={x(i)} y={H - 6} textAnchor="middle" className="figures fill-muted-foreground text-[9px]">
              {shortYear(y.fiscalYear)}
            </text>
          </g>
        ))}
        {years.map((y, i) =>
          changeAt.has(y.periodEnd) ? (
            <line key={`basis-${y.periodEnd}`} x1={left + slot * i} x2={left + slot * i} y1={top - 6} y2={top + plotH} stroke="currentColor" strokeOpacity={0.5} strokeDasharray="3 3" />
          ) : null,
        )}
        {points.length > 1 && <polyline points={points.join(" ")} fill="none" stroke="var(--chart-net-income)" strokeWidth={2} />}
        {years.map((y, i) =>
          y.netIncome === null ? null : (
            <circle key={y.periodEnd} cx={x(i)} cy={yLine(y.netIncome)} r={3} fill="var(--background)" stroke="var(--chart-net-income)" strokeWidth={2} />
          ),
        )}
      </svg>
      {changeNotes.length > 0 && (
        <p className="mt-0.5 text-[0.625rem] text-muted-foreground">
          {changeNotes.map((n, i) => (
            <span key={`${n.periodEnd}-${i}`} className="mr-2 inline-block">
              <span aria-hidden>┊ </span>
              <span data-l="ja">{n.ja}</span>
              <span data-l="en">{n.en}</span>
            </span>
          ))}
        </p>
      )}
    </figure>
  );
}

/**
 * The same chart at quarterly grain (JCE-184): standalone quarters differenced from the cumulative printed
 * figures by `quarterlyTrend`, so every bar and point is a computed value — the note under the chart says how
 * it is computed and names the sources, EDINET DB included (JCE-049). Drawn only where that function returns
 * a run of four or more quarters; the caller falls back to the annual chart otherwise.
 */
function QuarterlyTrendChart({ trend }: { trend: QuarterlyTrend }) {
  const points = trend.points;
  const W = 320;
  const H = 128;
  const left = 4;
  const right = 4;
  const top = 18;
  const bottom = 20;
  const plotH = H - top - bottom;
  const maxRevenue = Math.max(...points.map((p) => p.revenue), 1);
  const incomes = points.map((p) => p.netIncome).filter((v): v is number => v !== null);
  const lo = Math.min(0, ...incomes);
  const hi = Math.max(0, ...incomes);
  const span = hi - lo || 1;
  const slot = (W - left - right) / points.length;
  const barW = Math.min(30, slot * 0.5);
  const x = (i: number) => left + slot * i + slot / 2;
  const yBar = (v: number) => top + plotH - (v / maxRevenue) * plotH;
  const yLine = (v: number) => top + plotH - ((v - lo) / span) * plotH;
  const line = points.map((p, i) => (p.netIncome === null ? null : `${x(i)},${yLine(p.netIncome)}`)).filter(Boolean);
  const first = points[0]!;
  const last = points.at(-1)!;
  const quarterName = (p: (typeof points)[number]) => (
    <>
      <span data-l="ja">第{p.quarter}四半期</span>
      <span data-l="en">Q{p.quarter}</span>
    </>
  );
  return (
    <figure className="m-0">
      <figcaption className="flex items-baseline justify-between gap-2 text-[0.6875rem] text-muted-foreground">
        <span className="flex items-center gap-2.5">
          <span className="inline-flex items-center gap-1">
            <span aria-hidden className="size-2 rounded-xs bg-(--chart-revenue)" />
            <L s={trend.revenueLabel} />
          </span>
          <span className="inline-flex items-center gap-1">
            <span data-l="ja"><span aria-hidden className="size-2 rounded-full bg-(--chart-net-income)" />
            純利益（別の目盛り）
          </span><span data-l="en"><span aria-hidden className="size-2 rounded-full bg-(--chart-net-income)" />Net income (separate scale)</span></span>
        </span>
        <span className="figures"><span data-l="ja">{points.length}四半期</span><span data-l="en">{points.length} quarters</span></span>
      </figcaption>
      <p className="figures mt-1 text-xs">
        <span className="text-muted-foreground"><F s={first.fiscalYear} /> {quarterName(first)}</span> <F s={formatYenAxis(first.revenue)} />
        <span className="mx-1 text-muted-foreground">→</span>
        <span className="text-muted-foreground"><F s={last.fiscalYear} /> {quarterName(last)}</span> <span className="font-semibold"><F s={formatYenAxis(last.revenue)} /></span>
      </p>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${first.fiscalYear}第${first.quarter}四半期から${last.fiscalYear}第${last.quarter}四半期までの${trend.revenueLabel}と純利益（四半期ごと・計算値）`} className="mt-1 h-auto max-h-44 w-full">
        <line x1={left} x2={W - right} y1={top + plotH} y2={top + plotH} stroke="currentColor" strokeOpacity={0.25} />
        {points.map((p, i) => (
          <g key={p.quarterEnd}>
            <rect x={x(i) - barW / 2} y={yBar(p.revenue)} width={barW} height={top + plotH - yBar(p.revenue)} rx={2} fill="var(--chart-revenue)" />
            <text x={x(i)} y={H - 6} textAnchor="middle" className="figures fill-muted-foreground text-[9px]">
              {p.quarterEnd.slice(2, 4)}/{Number(p.quarterEnd.slice(5, 7))}
            </text>
          </g>
        ))}
        {line.length > 1 && <polyline points={line.join(" ")} fill="none" stroke="var(--chart-net-income)" strokeWidth={2} />}
        {points.map((p, i) =>
          p.netIncome === null ? null : (
            <circle key={p.quarterEnd} cx={x(i)} cy={yLine(p.netIncome)} r={3} fill="var(--background)" stroke="var(--chart-net-income)" strokeWidth={2} />
          ),
        )}
      </svg>
      <p className="mt-1 text-[0.625rem] leading-4 text-muted-foreground">
        <span data-l="ja">四半期ごとの値は計算値：決算短信（Powered by EDINET DB）・半期報告書・有価証券報告書の累計値からの差分（第1四半期は累計値そのもの）</span>
        <span data-l="en">Quarterly figures are computed: differences between the cumulative totals in earnings releases (Powered by EDINET DB), semiannual reports and annual securities reports (Q1 is the cumulative total itself)</span>
      </p>
    </figure>
  );
}

function Composition({ company }: { company: Company }) {
  const shares = segmentShares(company);
  if (!shares) return null;
  const top = shares.items.slice(0, 4);
  const rest = shares.items.slice(4).reduce((sum, i) => sum + i.percent, 0);
  const items = rest > 0 ? [...top.map((i) => ({ name: i.name, percent: i.percent })), { name: "そのほか", percent: Math.round(rest * 10) / 10 }] : top;
  // Donut as stroke segments on one circle: circumference 100, so each segment's length is its percent; each starts
  // where the previous ones end (offset 25 puts the first at twelve o'clock).
  const offsets = items.map((_, i) => 25 - items.slice(0, i).reduce((sum, it) => sum + it.percent, 0));
  return (
    <div className="flex items-center gap-3">
      <svg viewBox="0 0 42 42" aria-hidden className="size-[4.5rem] shrink-0">
        <circle cx="21" cy="21" r="15.915" fill="none" stroke="var(--muted)" strokeWidth="6" />
        {items.map((item, i) => (
            <circle
              key={item.name}
              cx="21"
              cy="21"
              r="15.915"
              fill="none"
              stroke={`var(--segment-${(i % 6) + 1})`}
              strokeWidth="6"
              strokeDasharray={`${item.percent} ${100 - item.percent}`}
              strokeDashoffset={offsets[i]}
            />
        ))}
      </svg>
      <ul className="min-w-0 flex-1 space-y-0.5 text-xs">
        {items.map((item, i) => (
          <li key={item.name} className="flex items-center gap-1.5">
            <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ background: `var(--segment-${(i % 6) + 1})` }} />
            <span className="min-w-0 flex-1 truncate"><L s={item.name} /></span>
            <span className="figures shrink-0 tabular-nums">{item.percent}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function CompanySnapshot({ company, related }: { company: Company; related: { id: string; name: string }[] }) {
  const names = new Map(related.map((r) => [r.id, r.name]));
  const ties = [...company.relatedCompanies]
    .filter((r) => names.has(r.companyId))
    .sort((a, b) => TIE_ORDER.indexOf(a.relationship) - TIE_ORDER.indexOf(b.relationship));
  const shares = segmentShares(company);
  // Quarterly where a run of standalone quarters can be differenced (JCE-184); the annual chart otherwise.
  const trend = quarterlyTrend(company);
  const hasChart = trend !== null || company.financials.filter((r) => r.revenue !== null).length >= 2;
  if (!hasChart && !shares && ties.length === 0) return null;
  const scope = scopeLabel(company.financials);

  // grid-cols-1 is minmax(0, 1fr): without it the phone column grows to the longest business name instead of truncating it.
  return (
    <div className="mt-3 grid grid-cols-1 gap-2.5 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      {hasChart && (
        <a href="#financials" className="block rounded-lg border border-border bg-card p-3 transition-colors hover:border-foreground/40">
          <p className="seal-mark text-[0.8125rem] font-semibold"><T m={{ ja: `業績の推移（${scope.ja}）`, en: `Performance trends (${scope.en})` }} /></p>
          <div className="mt-1.5">
            {trend ? <QuarterlyTrendChart trend={trend} /> : <TrendChart records={company.financials} />}
          </div>
        </a>
      )}
      {(shares || ties.length > 0) && (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 md:grid-cols-1">
          {shares && (
            <a href="#business" className="block rounded-lg border border-border bg-card p-3 transition-colors hover:border-foreground/40">
              <p className="seal-mark text-[0.8125rem] font-semibold"><T m={{ ja: "事業の構成", en: "Business breakdown" }} /></p>
              <p className="mt-0.5 mb-1.5 text-[0.625rem] text-muted-foreground">
                <span data-l="ja"><L s={shares.label} />・<F s={shares.fiscalYear} />（計算値）
              </span><span data-l="en"><L s={shares.label} /> · <F s={shares.fiscalYear} /> (computed)</span></p>
              <Composition company={company} />
            </a>
          )}
          {ties.length > 0 && (
            <a href="#connections" className="flex flex-col rounded-lg border border-border bg-card p-3 transition-colors hover:border-foreground/40">
              <p className="seal-mark text-[0.8125rem] font-semibold"><T m={{ ja: "関連企業", en: "Related companies" }} /></p>
              <ul className="mt-1.5 space-y-1 text-xs">
                {ties.slice(0, 3).map((t) => (
                  <li key={`${t.companyId}-${t.relationship}`} className="min-w-0">
                    <span className="block truncate font-semibold">{names.get(t.companyId)}</span>
                    <span className="text-[0.625rem] text-muted-foreground">{RELATIONSHIP_LABEL[t.relationship]}</span>
                  </li>
                ))}
              </ul>
              <span className="mt-auto pt-1.5 text-[0.6875rem] text-ink"><span data-l="ja">全{ties.length}件を見る <span className="arrow-icon" aria-hidden>→</span></span><span data-l="en">See all {ties.length} <span className="arrow-icon" aria-hidden>→</span></span></span>
            </a>
          )}
        </div>
      )}
    </div>
  );
}
