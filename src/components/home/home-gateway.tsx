"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { ArrowRight, Briefcase, Info, Star, TrendingUp, X } from "lucide-react";
import { INDUSTRY_IMAGES } from "@/assets/industries";
import { T } from "@/components/i18n/t";
import { useLocalStore } from "@/hooks/use-local-store";
import { HOME_PARENTS, type HomeIndustry } from "@/lib/home-gateway";
import type { Message } from "@/lib/i18n";
import { followedIndustriesStore, homeIndustryTabStore, toggleFollowedIndustry } from "@/lib/storage/stores";
import { cn } from "@/lib/utils";
import type { IndustryId } from "@/types/company";

/**
 * The home gateway (operator spec 2026-12-06; tabs since JCE-457): industry tabs → industries → a job/invest mode switch →
 * three comparison cards, a VS pair and theme cards, with ★ saving industries to the followed list.
 * Cards carry a short heading and figures only; what each figure is and where it comes from sits behind
 * the ⓘ line, not on the card. All figures arrive computed from the filings (src/lib/home-gateway.ts).
 */

type Mode = "job" | "invest";

type Metric = {
  key: string;
  label: Message;
  value: (industry: HomeIndustry) => number | null;
  format: (value: number) => string;
};

const METRICS: Record<Mode, Metric[]> = {
  job: [
    {
      key: "salary",
      label: { ja: "平均年間給与", en: "Avg. annual salary" },
      value: (i) => (i.salaryMedianYen === null ? null : i.salaryMedianYen / 10_000),
      format: (v) => `${Math.round(v).toLocaleString("ja-JP")}万円`,
    },
    {
      key: "tenure",
      label: { ja: "平均勤続年数", en: "Avg. tenure" },
      value: (i) => i.tenureMedianYears,
      format: (v) => `${v.toFixed(1)}年`,
    },
    {
      key: "companies",
      label: { ja: "掲載企業", en: "Companies" },
      value: (i) => i.companies,
      format: (v) => `${v.toLocaleString("ja-JP")}社`,
    },
  ],
  // Invest mode reads in one fixed order for every industry (operator dialogue 2026-12-06): revenue set
  // to 100, then operating income, net income and operating cash flow as shares of it. The gaps between
  // the stages show the quality of the profit, so no single stage — least of all net income — stands alone.
  invest: [
    {
      key: "operating",
      label: { ja: "営業利益", en: "Operating income" },
      value: (i) => i.flow?.operating ?? null,
      format: (v) => v.toFixed(1),
    },
    {
      key: "net",
      label: { ja: "純利益", en: "Net income" },
      value: (i) => i.flow?.net ?? null,
      format: (v) => v.toFixed(1),
    },
    {
      key: "ocf",
      label: { ja: "営業CF", en: "Operating cash flow" },
      value: (i) => i.flow?.operatingCashFlow ?? null,
      format: (v) => v.toFixed(1),
    },
  ],
};

const THEMES: Record<Mode, { title: Message; href: string; image: IndustryId }[]> = {
  job: [
    { title: { ja: "平均年間給与の業界地図", en: "Salary by industry" }, href: "/features/average-salary-by-industry", image: "finance" },
    { title: { ja: "平均勤続年数の業界地図", en: "Tenure by industry" }, href: "/features/average-tenure-by-industry", image: "automotive" },
    { title: { ja: "従業員数の業界地図", en: "Employees by industry" }, href: "/features/employees-by-industry", image: "retail" },
  ],
  invest: [
    { title: { ja: "自己資本比率の業界地図", en: "Equity ratio by industry" }, href: "/features/equity-ratio-by-industry", image: "construction" },
    { title: { ja: "配当を出す会社", en: "Companies paying dividends" }, href: "/features/how-many-companies-pay-dividends", image: "trading" },
    { title: { ja: "純利益率と赤字の会社", en: "Net margin and losses" }, href: "/features/net-margin-and-loss-making", image: "electronics" },
  ],
};

function Bar({ value, max }: { value: number | null; max: number }) {
  const width = value === null || max <= 0 ? 0 : Math.max(4, Math.min(100, (Math.abs(value) / max) * 100));
  return (
    <span className="block h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
      <span
        className={cn("block h-full rounded-full transition-[width] duration-500", value !== null && value < 0 ? "bg-destructive" : "bg-ink")}
        style={{ width: `${width}%` }}
      />
    </span>
  );
}

function IndustryStar({ industry }: { industry: HomeIndustry }) {
  const followed = useLocalStore(followedIndustriesStore);
  const saved = followed.includes(industry.id);
  return (
    <button
      type="button"
      aria-pressed={saved}
      aria-label={`${industry.name}を保存`}
      onClick={(event) => {
        event.stopPropagation();
        toggleFollowedIndustry(industry.id);
      }}
      className="inline-flex size-11 shrink-0 items-center justify-center rounded-full"
    >
      {/* The visible circle stays small; the button itself is the 44px tap target (JCE-243). */}
      <span
        className={cn(
          "inline-flex size-8 items-center justify-center rounded-full border backdrop-blur transition-colors",
          saved ? "border-ink bg-ink text-white" : "border-border bg-card/90 text-muted-foreground hover:text-foreground",
        )}
      >
        <Star className={cn("size-4", saved && "fill-current")} aria-hidden />
      </span>
    </button>
  );
}

type IndustryTab = { id: string; label: Message; industries: HomeIndustry[] };

/** One row that scrolls sideways; the last tab in view is cut by the edge of the screen, which says there is more. */
function IndustryTabs({ tabs, current, onSelect }: { tabs: IndustryTab[]; current: string; onSelect: (id: string) => void }) {
  const listRef = useRef<HTMLDivElement>(null);
  const settled = useRef(false);

  // Scrolls the row alone, never the page. The first time it is simply there; after that it glides.
  useEffect(() => {
    const list = listRef.current;
    const tab = list?.querySelector<HTMLElement>("[aria-selected=true]");
    if (!list || !tab) return;
    const still = !settled.current || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    settled.current = true;
    const box = tab.getBoundingClientRect();
    const row = list.getBoundingClientRect();
    list.scrollBy({ left: box.left + box.width / 2 - (row.left + row.width / 2), behavior: still ? "instant" : "smooth" });
  }, [current]);

  const onKeyDown = (event: KeyboardEvent) => {
    const index = tabs.findIndex((tab) => tab.id === current);
    const target = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: tabs.length - 1 }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    const next = tabs[(target + tabs.length) % tabs.length];
    onSelect(next.id);
    document.getElementById(`home-tab-${next.id}`)?.focus({ preventScroll: true });
  };

  return (
    <div
      ref={listRef}
      role="tablist"
      aria-labelledby="home-gateway-industries"
      onKeyDown={onKeyDown}
      className="-mx-gutter flex overflow-x-auto border-b border-border px-gutter [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      {tabs.map((tab) => {
        const selected = tab.id === current;
        const companies = tab.industries.reduce((sum, industry) => sum + industry.companies, 0);
        return (
          <button
            key={tab.id}
            id={`home-tab-${tab.id}`}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-controls="home-industry-list"
            tabIndex={selected ? 0 : -1}
            onClick={() => onSelect(tab.id)}
            className={cn(
              "mr-5 flex min-h-12 shrink-0 items-center gap-1 border-b-3 pt-0.5 text-base whitespace-nowrap outline-offset-[-2px] transition-colors last:mr-0",
              selected ? "border-ink font-bold" : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            <T m={tab.label} />
            {companies > 0 && (
              <span className="figures text-[0.6875rem] font-normal text-muted-foreground">
                {companies.toLocaleString("ja-JP")}
                <T m={{ ja: "社", en: "" }} />
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function HomeGateway({ industries, banner }: { industries: HomeIndustry[]; banner: ReactNode }) {
  const byId = useMemo(() => new Map(industries.map((i) => [i.id, i])), [industries]);
  const [mode, setMode] = useState<Mode>("job");
  const [compareIds, setCompareIds] = useState<IndustryId[]>(["automotive", "finance", "it"]);
  const [vsIds, setVsIds] = useState<[IndustryId, IndustryId]>(["finance", "it"]);
  const [detail, setDetail] = useState<HomeIndustry | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (detail && !dialog.open) dialog.showModal();
    if (!detail && dialog.open) dialog.close();
  }, [detail]);

  const tabs = useMemo((): IndustryTab[] => {
    const groups = HOME_PARENTS.map((p) => ({
      id: p.id,
      label: { ja: p.label, en: p.labelEn },
      industries: p.industries.map((id) => byId.get(id)).filter((i): i is HomeIndustry => i !== undefined),
    }));
    return [{ id: "all", label: { ja: "すべて", en: "All" }, industries: groups.flatMap((g) => g.industries) }, ...groups];
  }, [byId]);
  const tabId = useLocalStore(homeIndustryTabStore);
  const tab = tabs.find((t) => t.id === tabId) ?? tabs.find((t) => t.id === homeIndustryTabStore.fallback)!;
  const compare = compareIds.map((id) => byId.get(id)).filter((i): i is HomeIndustry => i !== undefined);
  const metrics = METRICS[mode];
  const maxOf = (metric: Metric, list: HomeIndustry[]) =>
    Math.max(0, ...list.map((i) => Math.abs(metric.value(i) ?? 0)));

  const selectIndustry = (id: IndustryId) =>
    setCompareIds((current) => [id, ...current.filter((c) => c !== id)].slice(0, 3));

  return (
    <div className="mx-auto max-w-page px-gutter">
      {/* Step 1: one tab per group of industries; choosing one swaps the list under the banner. */}
      <section aria-labelledby="home-gateway-industries" className="pt-1 md:pt-3">
        <h2 id="home-gateway-industries" className="sr-only">
          <T m={{ ja: "業界を選ぶ", en: "Pick an industry" }} />
        </h2>
        <IndustryTabs tabs={tabs} current={tab.id} onSelect={homeIndustryTabStore.set} />
        <div className="mt-3">{banner}</div>

        <ul
          key={tab.id}
          id="home-industry-list"
          role="tabpanel"
          aria-labelledby={`home-tab-${tab.id}`}
          className="mt-3 grid animate-in grid-cols-1 gap-2 fade-in duration-300 motion-reduce:animate-none sm:grid-cols-2 lg:grid-cols-3"
        >
          {tab.industries.map((industry) => {
            const selected = compareIds[0] === industry.id;
            return (
              <li key={industry.id} className={cn("flex items-center gap-3 rounded-2xl border bg-card p-2.5", selected ? "border-ink ring-1 ring-ink" : "border-border")}>
                <span className="relative block size-14 shrink-0 overflow-hidden rounded-xl bg-muted">
                  <Image src={INDUSTRY_IMAGES[industry.id]} alt="" fill placeholder="blur" sizes="3.5rem" className="object-cover" />
                </span>
                <button type="button" onClick={() => selectIndustry(industry.id)} className="min-w-0 flex-1 text-left" aria-pressed={selected}>
                  <span className="block truncate font-bold">
                    <T m={{ ja: industry.name, en: industry.nameEn }} />
                  </span>
                  <span className="figures block text-xs text-muted-foreground">
                    {industry.companies.toLocaleString("ja-JP")}
                    <T m={{ ja: "社", en: " companies" }} />
                  </span>
                </button>
                <IndustryStar industry={industry} />
                <Link href={`/industries/${industry.id}`} aria-label={`${industry.name}の業界ページへ`} className="arrow-link shrink-0 text-muted-foreground hover:text-foreground">
                  <span className="arrow-circle">
                    <ArrowRight className="arrow-icon size-4" aria-hidden />
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      {/* Step 2: the mode switch. */}
      <div className="mt-8 grid glass-seg grid-cols-2 gap-1" role="group" aria-label="表示モード">
        {(
          [
            { id: "job", label: { ja: "就活生モード", en: "Job hunting" }, icon: Briefcase },
            { id: "invest", label: { ja: "投資・NISAモード", en: "Investing" }, icon: TrendingUp },
          ] as const
        ).map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            aria-pressed={mode === id}
            onClick={() => setMode(id)}
            className="inline-flex min-h-12 items-center justify-center gap-2 text-sm font-bold md:text-base"
          >
            <Icon className="size-4" aria-hidden />
            <T m={label} />
          </button>
        ))}
      </div>

      {/* Step 3a: three industries side by side; tapping a card opens its detail. */}
      <section aria-labelledby="home-gateway-compare" className="mt-8">
        <div className="flex items-center gap-2">
          <h2 id="home-gateway-compare" className="text-xl font-bold">
            {mode === "invest" ? (
              <T m={{ ja: "売上100の流れで比べる", en: "Compare the flow from revenue 100" }} />
            ) : (
              <T m={{ ja: "給与と勤続で比べる", en: "Compare pay and tenure" }} />
            )}
          </h2>
          <details className="group relative">
            <summary className="inline-flex size-8 cursor-pointer list-none items-center justify-center rounded-full text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden" aria-label="数字の出典と計算方法">
              <Info className="size-4" aria-hidden />
            </summary>
            <p className="absolute left-0 z-20 mt-1 w-72 glass-panel rounded-2xl p-3 text-xs leading-5">
              <T
                m={{
                  ja: "有価証券報告書（EDINET）の印字値から計算しています。平均年間給与・平均勤続年数は提出会社の値の中央値です。投資モードは売上高を100として、営業利益・純利益・営業キャッシュフローが売上高の何％かを、詳細財務諸表が登録済みの会社の合計で示します。銀行・保険は決算書の形が違い売上高・営業利益の行がないため、この合計には入りません（対象社数はカードの詳細に表示）。基本給・残業代・賞与の内訳や残業時間、配当利回りは報告書にないため載せていません。",
                  en: "Computed from figures as printed in annual securities reports (EDINET). Salary and tenure are medians of the filing companies' printed values. Invest mode sets revenue to 100 and shows operating income, net income and operating cash flow as shares of it, summed over companies with registered detailed statements; banks and insurers have no revenue or operating-income lines, so they are not in those sums. Pay breakdowns, overtime and dividend yields are not in the filings, so they are not shown.",
                }}
              />
            </p>
          </details>
        </div>
        <ul key={mode} className="mt-2.5 grid animate-in gap-2 fade-in duration-300 md:grid-cols-3">
          {compare.map((industry) => (
            <li key={industry.id} className="relative overflow-hidden rounded-2xl glass-card">
              <button type="button" onClick={() => setDetail(industry)} className="block w-full text-left">
                <span className="block px-3 pt-2 pr-12 text-[0.9375rem] leading-5 font-bold">
                  <T m={{ ja: industry.name, en: industry.nameEn }} />
                </span>
                <span className="grid gap-2 px-3 pt-1.5 pb-2.5">
                  {mode === "invest" && (
                    <span className="grid gap-0.5">
                      <span className="flex items-baseline justify-between gap-2">
                        <span className="text-xs font-bold text-muted-foreground">
                          <T m={{ ja: "売上高", en: "Revenue" }} />
                        </span>
                        <span className="figures text-[1.0625rem] leading-[1.375rem] font-bold">100</span>
                      </span>
                      <Bar value={100} max={100} />
                    </span>
                  )}
                  {metrics.map((metric) => {
                    const value = metric.value(industry);
                    return (
                      <span key={metric.key} className="grid gap-0.5">
                        <span className="flex items-baseline justify-between gap-2">
                          <span className="text-xs text-muted-foreground">
                            <T m={metric.label} />
                          </span>
                          <span className="figures text-[1.0625rem] leading-[1.375rem] font-bold">{value === null ? "—" : metric.format(value)}</span>
                        </span>
                        <Bar value={value} max={mode === "invest" ? Math.max(20, ...compare.flatMap((c) => metrics.map((m) => Math.abs(m.value(c) ?? 0)))) : maxOf(metric, compare)} />
                      </span>
                    );
                  })}
                </span>
              </button>
              <span className="absolute top-0 right-0">
                <IndustryStar industry={industry} />
              </span>
            </li>
          ))}
        </ul>
      </section>

      {/* Step 3b: VS — two industries, gauges face to face. */}
      <section aria-labelledby="home-gateway-vs" className="mt-6 rounded-3xl glass-card p-3 md:p-6">
        <h2 id="home-gateway-vs" className="text-xl font-bold">
          <T m={{ ja: "業界比較", en: "Compare industries" }} />
        </h2>
        {/* On a phone the two selects stack: side by side each is ~150px and the longer industry names
            (IT・ソフトウェア, 電機・エレクトロニクス) were cut off (390px check). */}
        <div className="mt-3 grid grid-cols-1 items-center gap-2 sm:grid-cols-[1fr_auto_1fr]">
          {([0, 1] as const).map((side) => (
            <span key={side} className={cn("min-w-0", side === 1 && "sm:col-start-3")}>
              <label className="sr-only" htmlFor={`home-vs-${side}`}>
                {side === 0 ? "左の業界" : "右の業界"}
              </label>
              <select
                id={`home-vs-${side}`}
                value={vsIds[side]}
                onChange={(event) =>
                  setVsIds((current) => (side === 0 ? [event.target.value as IndustryId, current[1]] : [current[0], event.target.value as IndustryId]))
                }
                className="min-h-11 w-full rounded-xl border border-border bg-background px-3 font-bold"
              >
                {industries.map((industry) => (
                  <option key={industry.id} value={industry.id}>
                    {industry.name}
                  </option>
                ))}
              </select>
            </span>
          ))}
          <span className="text-center text-sm font-bold text-muted-foreground sm:col-start-2 sm:row-start-1" aria-hidden>
            と
          </span>
        </div>
        <div key={mode} className="mt-3 grid animate-in grid-cols-1 gap-2.5 fade-in duration-300">
          {metrics.map((metric) => {
            const pair = vsIds.map((id) => byId.get(id)).filter((i): i is HomeIndustry => i !== undefined);
            const values = pair.map((i) => metric.value(i));
            const max = maxOf(metric, pair);
            return (
              <div key={metric.key} className="grid gap-1">
                <p className="text-center text-xs font-bold text-muted-foreground">
                  <T m={metric.label} />
                </p>
                <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
                  <div className="grid gap-0.5">
                    <span className="figures text-right text-[1.0625rem] leading-[1.375rem] font-bold">{values[0] == null ? "—" : metric.format(values[0])}</span>
                    <span className="[transform:scaleX(-1)]">
                      <Bar value={values[0] ?? null} max={max} />
                    </span>
                  </div>
                  <span className="w-px self-stretch bg-border" aria-hidden />
                  <div className="grid gap-0.5">
                    <span className="figures text-[1.0625rem] leading-[1.375rem] font-bold">{values[1] == null ? "—" : metric.format(values[1])}</span>
                    <Bar value={values[1] ?? null} max={max} />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        <p className="mt-3.5 text-center">
          <Link href="/compare" className="inline-flex min-h-11 items-center gap-1.5 rounded-full glass-button px-5 text-sm font-bold hover:border-foreground">
            <T m={{ ja: "企業を比べてみる", en: "Compare companies" }} />
            <ArrowRight className="arrow-icon size-4" aria-hidden />
          </Link>
        </p>
      </section>

      {/* Step 3c: theme cards into the features. */}
      <section aria-labelledby="home-gateway-themes" className="mt-8 pb-2">
        <h2 id="home-gateway-themes" className="text-xl font-bold">
          <T m={{ ja: "特集", en: "Features" }} />
        </h2>
        <ul key={mode} className="mt-3 grid animate-in gap-3 fade-in duration-300 sm:grid-cols-3">
          {THEMES[mode].map((theme) => (
            <li key={theme.href}>
              <Link href={theme.href} className="group block overflow-hidden rounded-2xl glass-card">
                <span className="relative block aspect-[16/9] bg-muted">
                  <Image src={INDUSTRY_IMAGES[theme.image]} alt="" fill placeholder="blur" sizes="(min-width: 40rem) 24rem, 100vw" className="object-cover" />
                </span>
                <span className="flex items-center justify-between gap-2 p-3 font-bold">
                  <T m={theme.title} />
                  <ArrowRight className="arrow-icon size-4 shrink-0 text-muted-foreground" aria-hidden />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {/* Detail: payslip-style in job mode, report-card style in invest mode. Printed figures only. */}
      <dialog
        ref={dialogRef}
        onClose={() => setDetail(null)}
        onClick={(event) => {
          if (event.target === dialogRef.current) setDetail(null);
        }}
        className="m-auto w-[min(92vw,28rem)] rounded-2xl border border-border bg-card p-0 text-foreground shadow-xl backdrop:bg-black/50"
      >
        {detail && (
          <div className="overflow-hidden rounded-2xl">
            <div className="flex items-center justify-between gap-3 px-4 pt-4">
              <span className="text-lg font-bold">
                <T m={{ ja: detail.name, en: detail.nameEn }} />
              </span>
              <button type="button" onClick={() => setDetail(null)} aria-label="閉じる" className="inline-flex size-9 items-center justify-center rounded-full text-muted-foreground hover:text-foreground">
                <X className="size-4" aria-hidden />
              </button>
            </div>
            {mode === "invest" && detail.flow ? (
              <div className="p-4">
                <p className="text-xs font-bold text-muted-foreground">
                  <T m={{ ja: "5期の推移（売上高は最新期=100、各利益は売上高比）", en: "Five periods (revenue indexed, profits as share of revenue)" }} />
                </p>
                <table className="figures mt-2 w-full text-right text-sm">
                  <thead>
                    <tr className="text-xs text-muted-foreground">
                      <th className="py-1 text-left font-normal"><T m={{ ja: "期", en: "Period" }} /></th>
                      <th className="py-1 font-normal"><T m={{ ja: "売上高", en: "Revenue" }} /></th>
                      <th className="py-1 font-normal"><T m={{ ja: "営業利益", en: "Operating" }} /></th>
                      <th className="py-1 font-normal"><T m={{ ja: "純利益", en: "Net" }} /></th>
                      <th className="py-1 font-normal"><T m={{ ja: "営業CF", en: "Op. CF" }} /></th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.flow.series.map((point, index) => (
                      <tr key={index} className="border-t border-dashed border-border">
                        <td className="py-1.5 text-left text-muted-foreground">
                          {index === detail.flow!.series.length - 1 ? <T m={{ ja: "最新期", en: "Latest" }} /> : `${detail.flow!.series.length - 1 - index}期前`}
                        </td>
                        <td className="py-1.5 font-bold">{point.revenueIndex.toFixed(0)}</td>
                        <td className="py-1.5">{point.operating.toFixed(1)}</td>
                        <td className="py-1.5">{point.net.toFixed(1)}</td>
                        <td className="py-1.5">{point.operatingCashFlow === null ? "—" : point.operatingCashFlow.toFixed(1)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <dl className="mt-2 grid gap-0">
                  {detail.equityRatio !== null && (
                    <div className="flex items-baseline justify-between gap-3 border-t border-dashed border-border py-3">
                      <dt className="text-sm text-muted-foreground"><T m={{ ja: "自己資本比率", en: "Equity ratio" }} /></dt>
                      <dd className="figures text-2xl font-bold">{(detail.equityRatio * 100).toFixed(1)}%</dd>
                    </div>
                  )}
                  {detail.dividendPayers && (
                    <div className="flex items-baseline justify-between gap-3 border-t border-dashed border-border py-3">
                      <dt className="text-sm text-muted-foreground"><T m={{ ja: "配当を出した会社", en: "Dividend payers" }} /></dt>
                      <dd className="figures text-2xl font-bold">
                        {detail.dividendPayers.companies.toLocaleString("ja-JP")}
                        <span className="text-sm font-normal text-muted-foreground"> / {detail.dividendPayers.of.toLocaleString("ja-JP")}社</span>
                      </dd>
                    </div>
                  )}
                </dl>
              </div>
            ) : (
              <dl className="grid gap-0 p-4">
                {metrics.map((metric) => {
                  const value = metric.value(detail);
                  return (
                    <div key={metric.key} className="flex items-baseline justify-between gap-3 border-b border-dashed border-border py-3 last:border-b-0">
                      <dt className="text-sm text-muted-foreground">
                        <T m={metric.label} />
                      </dt>
                      <dd className="figures text-2xl font-bold">{value === null ? "—" : metric.format(value)}</dd>
                    </div>
                  );
                })}
              </dl>
            )}
            <p className="px-4 pb-2 text-[0.6875rem] leading-5 text-muted-foreground">
              <T
                m={{
                  ja: mode === "invest" && detail.flow ? `有価証券報告書の印字値から計算（流れは詳細財務諸表のある${detail.flow.companies.toLocaleString("ja-JP")}社が対象。銀行・保険は決算書の形が違うため含みません）。` : `有価証券報告書の印字値から計算（給与 ${detail.salaryCompanies.toLocaleString("ja-JP")}社・勤続 ${detail.tenureCompanies.toLocaleString("ja-JP")}社が対象）。`,
                  en: `Computed from printed filing figures (salary: ${detail.salaryCompanies} companies, tenure: ${detail.tenureCompanies}).`,
                }}
              />
            </p>
            <p className="p-4 pt-1">
              <Link href={`/industries/${detail.id}`} className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-ink px-4 font-bold text-white">
                <T m={{ ja: "この業界の会社を見る", en: "See its companies" }} />
                <ArrowRight className="arrow-icon size-4" aria-hidden />
              </Link>
            </p>
          </div>
        )}
      </dialog>
    </div>
  );
}
