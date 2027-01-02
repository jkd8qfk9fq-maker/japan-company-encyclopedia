import { Fragment, type ReactNode } from "react";
import type { Company, FinancialRecord } from "@/types/company";
import {
  STANDARD_NAME,
  basisChanges,
  consolidationLabel,
  hasLongHistory,
  sortFinancials,
} from "@/lib/financial-history";
import { formatMillionYen } from "@/lib/utils/format";
import { SourceList } from "@/components/sources/source-list";
import { ChartTabs } from "./chart-tabs";
import { FinancialBars } from "./financial-bars";
import { StackedRows, StackedOkuNote, formatOku } from "./stacked-rows";
import { T } from "@/components/i18n/t";
import { F } from "@/components/i18n/figure";
import { L } from "@/components/i18n/label";

/**
 * JCE-283: 長期推移 — the years older than the latest filing's five-year
 * table, registered from older filings, drawn as their own block so the
 * existing five-year display does not move. Shown only where older years are
 * actually registered; a five-year entry draws nothing here.
 *
 * Revenue, the printed profit line and net income, as printed, each on its
 * own scale (FinancialBars) and in a stacked table that reads at 390px
 * without sideways scrolling (JCE-273). Where the accounting standard, the
 * 連結/個別 perimeter or the revenue scope changes, the chart breaks, the
 * table divides, and the change is stated at that year — figures across the
 * divider are not presented as one comparable series, and no difference or
 * growth rate across it is computed. Labels are each year's own printed
 * wording; where they differ across the series the annotation at the page
 * bottom lists them year by year.
 *
 * JCE-322: the cash-flow rows and the dividend per share of the same printed
 * table, where registered, as further columns — each only when at least one
 * year carries it. A year without the key is blank (—), never 0; the dividend
 * is in yen and the filing company's own figure, so it is kept apart from the
 * million-yen amounts and labelled with its unit. No chart: the shared bars
 * write a negative year as −, not the ▲ of the filings.
 */

type CashKey = "operatingCashFlow" | "investingCashFlow" | "financingCashFlow" | "cashAndEquivalentsEnd";

const CASH_ITEMS: { key: CashKey; ja: string; en: string }[] = [
  { key: "operatingCashFlow", ja: "営業キャッシュ・フロー", en: "Operating cash flow" },
  { key: "investingCashFlow", ja: "投資キャッシュ・フロー", en: "Investing cash flow" },
  { key: "financingCashFlow", ja: "財務キャッシュ・フロー", en: "Financing cash flow" },
  { key: "cashAndEquivalentsEnd", ja: "現金及び現金同等物の期末残高", en: "Cash and equivalents at year end" },
];

/** As printed, decimals included (e.g. 56.67) — never rounded to a whole yen. */
const formatDividend = (value: number) => value.toLocaleString("ja-JP", { maximumFractionDigits: 10 });

function derived(company: Company) {
  const records = sortFinancials(company.financials);
  const changes = new Map(basisChanges(records).map((c) => [c.periodEnd, c.notes]));
  const labelsOf = (pick: (r: FinancialRecord) => string | null) =>
    [...new Set(records.map(pick).filter((l): l is string => Boolean(l)))];
  return {
    records,
    changes,
    revenueLabels: labelsOf((r) => r.revenueLabel),
    profitLabels: labelsOf((r) => r.profitLabel),
    netIncomeLabels: labelsOf((r) => r.netIncomeLabel),
    hasProfit: records.some((r) => r.profit !== null),
    // `!= null`: an absent key (not printed, or not checked) and a null both mean blank; 0 is a value.
    cashItems: CASH_ITEMS.filter((item) => records.some((r) => r[item.key] != null)),
    hasDividend: records.some((r) => r.dividendPerShare != null),
    sourceIds: [...new Set(records.flatMap((r) => r.sourceIds))],
    notes: records.filter((r) => r.note),
  };
}

type Derived = ReturnType<typeof derived>;

/** The notes for the page-bottom 注釈・出典 (collected), in reading order. */
export function longHistoryAnnotations(company: Company): ReactNode[] {
  if (!hasLongHistory(company.financials)) return [];
  const d = derived(company);
  const labelLine = (name: string, labels: string[], pick: (r: FinancialRecord) => string | null) =>
    labels.length > 1 ? (
      <span key={name}>
        <span data-l="ja">
          長期推移の{name}にあたる項目の名称は年度により異なります（
          {d.records.map((r) => `${r.fiscalYear}：${pick(r) ?? "—"}`).join("／")}）。
        </span>
        <span data-l="en">
          The name of the item corresponding to {name} in the long history differs by fiscal year (
          {d.records.map((r) => `${r.fiscalYear}: ${pick(r) ?? "—"}`).join(" / ")}).
        </span>
      </span>
    ) : null;
  return [
    <span key="long-history-basis">
      <span data-l="ja">
        長期推移（{d.records[0]!.fiscalYear}〜{d.records.at(-1)!.fiscalYear}・{d.records.length}期）は、各期の有価証券報告書「主要な経営指標等の推移」に印字された数値をそのまま並べたものです。直近5期より前の期は、それ以前の有価証券報告書から登録しています。会計基準・連結／個別・売上の集計範囲が変わる期には区切りと注記を示し、区切りをまたぐ差や伸びは計算していません。空欄（—）は、その期の報告書に比較できる数値が印字されていない項目です。
        {(d.cashItems.length > 0 || d.hasDividend) &&
          "キャッシュ・フロー・現金及び現金同等物の期末残高・1株当たり配当額（提出会社、円）も同じ表の印字値で、その空欄には印字を照合できず登録していない期も含みます。"}
      </span>
      <span data-l="en">
        The long history ({d.records[0]!.fiscalYear}–{d.records.at(-1)!.fiscalYear}, {d.records.length} fiscal
        years) reproduces the figures printed in each year&apos;s annual securities report as printed. Years older
        than the latest five are registered from earlier reports. Where the accounting standard, the
        consolidated/non-consolidated perimeter or the revenue scope changes, a divider and a note mark the year,
        and no difference or growth across the divider is computed. A blank (—) is an item the report of that year
        does not print in a comparable form.
        {(d.cashItems.length > 0 || d.hasDividend) &&
          " Cash flows, cash and equivalents at year end and dividend per share (filing company, yen) are printed values of the same table; their blanks also include years whose printed figure could not be checked and is not registered."}
      </span>
    </span>,
    ...[...d.changes.entries()].flatMap(([periodEnd, notes]) =>
      notes.map((note, i) => (
        <span key={`${periodEnd}-${i}`}>
          <F s={d.records.find((r) => r.periodEnd === periodEnd)!.fiscalYear} />：{note}
        </span>
      )),
    ),
    labelLine("売上", d.revenueLabels, (r) => r.revenueLabel),
    labelLine("利益", d.profitLabels, (r) => r.profitLabel),
    labelLine("純利益", d.netIncomeLabels, (r) => r.netIncomeLabel),
    ...d.notes.map((r) => (
      <span key={r.periodEnd}>
        <F s={r.fiscalYear} />：{r.note}
      </span>
    )),
    <span key="long-history-sources">
      <T m={{ ja: "長期推移：", en: "Long history: " }} />
      <SourceList sources={company.sources} sourceIds={d.sourceIds} variant="refs" />
    </span>,
  ].filter(Boolean);
}

export function LongHistorySection({ company }: { company: Company }) {
  if (!hasLongHistory(company.financials)) return null;
  const d: Derived = derived(company);
  const { records, changes } = d;
  const latest = records.at(-1)!;

  const charts = [
    {
      id: "long-revenue",
      label: d.revenueLabels.length === 1 ? d.revenueLabels[0] : "売上",
      panel: (
        <FinancialBars
          records={records}
          pick={(r) => r.revenue}
          title={d.revenueLabels.length === 1 ? d.revenueLabels[0]! : "売上"}
          fill="var(--chart-revenue)"
          latestFill="var(--chart-net-income)"
          breakOnBasis
        />
      ),
    },
    ...(d.hasProfit
      ? [
          {
            id: "long-profit",
            label: d.profitLabels.length === 1 ? d.profitLabels[0] : "利益",
            panel: (
              <FinancialBars
                records={records}
                pick={(r) => r.profit}
                title={d.profitLabels.length === 1 ? d.profitLabels[0]! : "利益"}
                fill="color-mix(in oklab, var(--chart-net-income) 45%, var(--background))"
                latestFill="var(--chart-net-income)"
                breakOnBasis={false}
              />
            ),
          },
        ]
      : []),
    {
      id: "long-net-income",
      label: d.netIncomeLabels.length === 1 ? d.netIncomeLabels[0] : "純利益",
      panel: (
        <FinancialBars
          records={records}
          pick={(r) => r.netIncome}
          title={d.netIncomeLabels.length === 1 ? d.netIncomeLabels[0]! : "純利益"}
          fill="color-mix(in oklab, var(--chart-net-income) 45%, var(--background))"
          latestFill="var(--chart-net-income)"
          breakOnBasis={false}
        />
      ),
    },
  ];

  const basisLine = (r: FinancialRecord) =>
    `${STANDARD_NAME[r.accountingStandard]}・${consolidationLabel(r)}`;

  return (
    <div id="long-history" className="mt-14 mb-14 scroll-mt-28">
      <h3 className="font-serif text-lg font-semibold">
        <span data-l="ja">長期推移（{records.length}期）</span>
        <span data-l="en">Long history ({records.length} fiscal years)</span>
      </h3>
      <p className="mt-1 max-w-3xl text-sm leading-7 text-muted-foreground">
        <span data-l="ja">
          直近5期より前の期も含め、{records[0]!.fiscalYear}から{latest.fiscalYear}までの{records.length}
          期を並べています。数値は各期の有価証券報告書の印字値です。会計基準・連結／個別・売上の集計範囲が変わる期には区切りと注記を示します。
        </span>
        <span data-l="en">
          {records.length} fiscal years from {records[0]!.fiscalYear} to {latest.fiscalYear}, including years older
          than the latest five. Figures are as printed in each year&apos;s annual securities report. A divider and a
          note mark any year where the accounting standard, the consolidated/non-consolidated perimeter or the
          revenue scope changes.
        </span>
      </p>

      <p className="mt-1 text-sm"><a href={`/indicators/company/#c=${company.id}`} className="link-ink inline-flex min-h-11 items-center"><T m={{ ja: "為替や物価などの経済指標と並べる", en: "Set beside economic indicators" }} /></a></p>

      <div className="mt-5">
        <ChartTabs tabs={charts.map((c) => ({ id: c.id, label: <L s={c.label!} /> }))}>
          {charts.map((c) => <Fragment key={c.id}>{c.panel}</Fragment>)}
        </ChartTabs>
      </div>
      <p className="figures mt-4 text-xs text-muted-foreground">
        <span data-l="ja">
          {records[0]!.fiscalYear}〜{latest.fiscalYear}。グラフは数字ごとに目盛りが別です（数値はそれぞれの棒に表示）。
        </span>
        <span data-l="en">
          {records[0]!.fiscalYear}–{latest.fiscalYear}. Each chart has its own scale (values are shown on each bar).
        </span>
      </p>

      {/* Phone: one stacked block per year — no sideways scrolling at 390px.
          A basis change divides the list and states itself at that year. */}
      <StackedRows
        layout="triple"
        className="mt-4"
        rows={records.map((r, i) => ({
          key: r.periodEnd,
          title: (
            <>
              <F s={r.fiscalYear} />
              {i === records.length - 1 && (
                <T m={{ ja: "（最新）", en: " (latest)" }} />
              )}
              {changes.has(r.periodEnd) && (
                <span className="mt-1 block border-t-2 border-foreground/60 pt-1.5 text-xs font-normal leading-5 text-muted-foreground">
                  {changes.get(r.periodEnd)!.join("")}
                </span>
              )}
            </>
          ),
          subtitle: basisLine(r),
          cells: [
            {
              label: <L s={r.revenueLabel} />,
              value: formatOku(r.revenue),
              strong: i === records.length - 1,
            },
            ...(d.hasProfit
              ? [
                  {
                    label: <L s={r.profitLabel ?? "利益"} />,
                    value: formatOku(r.profit),
                    strong: i === records.length - 1,
                  },
                ]
              : []),
            {
              label: <L s={r.netIncomeLabel} />,
              value: formatOku(r.netIncome),
              strong: i === records.length - 1,
            },
            ...d.cashItems.map((item) => ({
              label: <T m={{ ja: item.ja, en: item.en }} />,
              value: formatOku(r[item.key] ?? null),
              strong: i === records.length - 1,
            })),
            ...(d.hasDividend
              ? [
                  {
                    label: <T m={{ ja: "1株当たり配当額（提出会社・円）", en: "Dividend per share (filing company, yen)" }} />,
                    value: r.dividendPerShare == null ? "—" : formatDividend(r.dividendPerShare),
                    strong: i === records.length - 1,
                  },
                ]
              : []),
          ],
        }))}
      />
      <StackedOkuNote>
        <T
          m={{
            ja: "金額は印字値を億円に丸めた表示です。正式な印字値と出典は最下部「注釈・出典」とCSVにあります。",
            en: "Amounts are printed values rounded to ¥100M. The exact printed values and sources are in the annotations at the bottom and in the CSV.",
          }}
        />
      </StackedOkuNote>

      {/* Desktop / print: the full table, divided where the basis changes. */}
      <div className="mt-4 hidden overflow-x-auto md:block print:block">
        <table
          className="figures w-full border-collapse text-sm"
          style={{ minWidth: `${40 + 7 * (d.cashItems.length + (d.hasDividend ? 1 : 0))}rem` }}
        >
          <caption className="pb-2 text-left text-xs text-muted-foreground">
            <span data-l="ja">
              長期推移（{records.length}期・印字値）。単位：百万円。項目名は各期の報告書の表記です。
            </span>
            <span data-l="en">
              Long history ({records.length} fiscal years, printed values). Unit: million yen. Item names follow each
              year&apos;s report.
            </span>
          </caption>
          <thead>
            <tr className="border-b border-foreground text-left text-xs text-muted-foreground">
              <th scope="col" className="py-2 pr-4 font-semibold">
                <T m={{ ja: "年度", en: "Fiscal year" }} />
              </th>
              <th scope="col" className="py-2 pr-4 text-right font-semibold">
                <T m={{ ja: "売上", en: "Revenue" }} />
              </th>
              {d.hasProfit && (
                <th scope="col" className="py-2 pr-4 text-right font-semibold">
                  <T m={{ ja: "利益", en: "Profit" }} />
                </th>
              )}
              <th scope="col" className="py-2 pr-4 text-right font-semibold">
                <T m={{ ja: "純利益", en: "Net income" }} />
              </th>
              {d.cashItems.map((item) => (
                <th key={item.key} scope="col" className="py-2 pr-4 text-right font-semibold">
                  <T m={{ ja: item.ja, en: item.en }} />
                </th>
              ))}
              {d.hasDividend && (
                <th scope="col" className="py-2 pr-4 text-right font-semibold">
                  <T m={{ ja: "1株当たり配当額（円・提出会社）", en: "Dividend per share (yen, filing company)" }} />
                </th>
              )}
              <th scope="col" className="py-2 font-semibold">
                <T m={{ ja: "会計基準・連結／個別", en: "Standard / perimeter" }} />
              </th>
            </tr>
          </thead>
          <tbody>
            {records.flatMap((r, i) => {
              const changeNotes = changes.get(r.periodEnd);
              const rows = [
                <tr
                  key={r.periodEnd}
                  className={`border-b border-border ${changeNotes ? "border-t-2 border-t-foreground/60" : ""} ${i === records.length - 1 ? "font-semibold" : ""}`}
                >
                  <th scope="row" className="py-2.5 pr-4 text-left font-normal">
                    <F s={r.fiscalYear} />
                  </th>
                  <td className="py-2.5 pr-4 text-right">
                    {r.revenue === null ? "—" : formatMillionYen(r.revenue)}
                    <span className="block text-[0.6875rem] font-normal text-muted-foreground">{r.revenueLabel}</span>
                  </td>
                  {d.hasProfit && (
                    <td className="py-2.5 pr-4 text-right">
                      {r.profit === null ? "—" : formatMillionYen(r.profit)}
                      {r.profitLabel && (
                        <span className="block text-[0.6875rem] font-normal text-muted-foreground">{r.profitLabel}</span>
                      )}
                    </td>
                  )}
                  <td className="py-2.5 pr-4 text-right">
                    {r.netIncome === null ? "—" : formatMillionYen(r.netIncome)}
                    <span className="block text-[0.6875rem] font-normal text-muted-foreground">{r.netIncomeLabel}</span>
                  </td>
                  {d.cashItems.map((item) => {
                    const v = r[item.key];
                    return (
                      <td key={item.key} className="py-2.5 pr-4 text-right">
                        {v == null ? "—" : formatMillionYen(v)}
                      </td>
                    );
                  })}
                  {d.hasDividend && (
                    <td className="py-2.5 pr-4 text-right">
                      {r.dividendPerShare == null ? "—" : formatDividend(r.dividendPerShare)}
                    </td>
                  )}
                  <td className="py-2.5 text-xs">{basisLine(r)}</td>
                </tr>,
              ];
              if (changeNotes) {
                rows.push(
                  <tr key={`${r.periodEnd}-change`} className="border-b border-border">
                    <td colSpan={(d.hasProfit ? 5 : 4) + d.cashItems.length + (d.hasDividend ? 1 : 0)} className="py-1.5 text-xs leading-5 text-muted-foreground">
                      {changeNotes.join("")}
                    </td>
                  </tr>,
                );
              }
              return rows;
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
