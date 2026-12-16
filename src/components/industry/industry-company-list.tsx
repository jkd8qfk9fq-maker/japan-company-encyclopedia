"use client";

import Link from "next/link";
import { ArrowUpDown, Search, X } from "lucide-react";
import { useDeferredValue, useMemo, useState } from "react";
import { CompanyCard } from "@/components/company/company-card";
import { T } from "@/components/i18n/t";
import { L } from "@/components/i18n/label";
import { sortIndustryCompanies, type IndustryCompanyItem, type IndustrySortKey } from "@/lib/industry-company-list";
import { normalizeForSearch } from "@/lib/search/normalize";
import { cn } from "@/lib/utils";

const SORT_OPTIONS: { key: IndustrySortKey; ja: string; en: string; buttonJa: string; buttonEn: string }[] = [
  { key: "code", ja: "証券コード順", en: "By securities code", buttonJa: "並び替え", buttonEn: "Sort" },
  { key: "revenue", ja: "売上高の大きい順", en: "Largest revenue first", buttonJa: "売上高順", buttonEn: "Revenue" },
  { key: "employees", ja: "従業員数（連結）の多い順", en: "Most employees (consolidated) first", buttonJa: "従業員数順", buttonEn: "Employees" },
  { key: "netIncome", ja: "純利益の大きい順", en: "Largest net income first", buttonJa: "純利益順", buttonEn: "Net income" },
  { key: "totalAssets", ja: "総資産の大きい順", en: "Largest total assets first", buttonJa: "総資産順", buttonEn: "Total assets" },
  { key: "salary", ja: "平均年間給与の高い順", en: "Highest average salary first", buttonJa: "給与順", buttonEn: "Salary" },
  { key: "age", ja: "平均年齢の高い順", en: "Highest average age first", buttonJa: "平均年齢順", buttonEn: "Average age" },
];

/**
 * JCE-298: search + sort for the industry page's company list. The default
 * view is the existing card list in securities-code order; choosing a metric
 * compresses the cards to rank + printed value + period. Rank is the
 * position within this industry (search included), shown without colour or
 * superiority wording. Companies without the figure sit at the end.
 */
export function IndustryCompanyList({ items }: { items: IndustryCompanyItem[] }) {
  const [query, setQuery] = useState("");
  const [sortKey, setSortKey] = useState<IndustrySortKey>("code");
  const [menuOpen, setMenuOpen] = useState(false);
  const deferredQuery = useDeferredValue(query);

  const indexed = useMemo(
    () =>
      items.map((item) => ({
        item,
        haystack: normalizeForSearch([item.summary.name, item.summary.nameEn ?? "", item.summary.shortNameEn ?? "", item.summary.code].join(" ")),
      })),
    [items],
  );

  const sorted = useMemo(() => sortIndustryCompanies(items, sortKey), [items, sortKey]);
  const rankById = useMemo(() => new Map(sorted.map((item, i) => [item.summary.id, i + 1])), [sorted]);

  const results = useMemo(() => {
    const q = normalizeForSearch(deferredQuery);
    const matched = new Set(
      indexed.filter(({ haystack }) => q.length === 0 || haystack.includes(q)).map(({ item }) => item.summary.id),
    );
    return sorted.filter((item) => matched.has(item.summary.id));
  }, [indexed, deferredQuery, sorted]);

  const active = SORT_OPTIONS.find((o) => o.key === sortKey) ?? SORT_OPTIONS[0]!;

  return (
    <div>
      <div className="flex items-center gap-2">
        <label className="relative min-w-0 flex-1">
          <span className="sr-only">
            <T m={{ ja: "会社名・証券コードで探す", en: "Search by company name or securities code" }} />
          </span>
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="会社名・証券コードで探す"
            className="h-11 w-full rounded-full border border-input bg-card pr-10 pl-10 text-base outline-none placeholder:text-muted-foreground focus-visible:border-foreground"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              className="absolute top-1/2 right-1 flex size-10 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:text-foreground"
            >
              <X className="size-4" aria-hidden />
              <span className="sr-only">
                <T m={{ ja: "入力を消す", en: "Clear input" }} />
              </span>
            </button>
          )}
        </label>
        <div className="relative shrink-0">
          <button
            type="button"
            aria-haspopup="listbox"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
            className={cn(
              "inline-flex min-h-11 items-center gap-1 rounded-full border px-3.5 text-xs font-semibold whitespace-nowrap transition-colors",
              sortKey === "code" ? "border-foreground/40 bg-card text-foreground" : "border-foreground bg-foreground text-background",
            )}
          >
            <ArrowUpDown aria-hidden className="size-3.5" />
            <T m={{ ja: active.buttonJa, en: active.buttonEn }} />
          </button>
          {menuOpen && (
            <>
              <button type="button" aria-hidden tabIndex={-1} className="fixed inset-0 z-10 cursor-default" onClick={() => setMenuOpen(false)} />
              <ul
                role="listbox"
                aria-label="並び替え"
                className="absolute right-0 z-20 mt-1.5 w-64 rounded-xl border border-border bg-card p-1.5 shadow-lg"
              >
                {SORT_OPTIONS.map((option) => (
                  <li key={option.key}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={option.key === sortKey}
                      onClick={() => {
                        setSortKey(option.key);
                        setMenuOpen(false);
                      }}
                      className={cn(
                        "flex min-h-11 w-full items-center justify-between gap-3 rounded-lg px-3 text-left text-sm hover:bg-muted",
                        option.key === sortKey && "bg-muted font-semibold",
                      )}
                    >
                      <T m={{ ja: option.ja, en: option.en }} />
                      {option.key === "code" && (
                        <span className="text-xs font-normal text-muted-foreground">
                          <T m={{ ja: "既定", en: "Default" }} />
                        </span>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>

      <p className="figures mt-2.5 text-xs text-muted-foreground" aria-live="polite">
        <span data-l="ja">
          {results.length.toLocaleString("ja-JP")}社・{active.ja}
          {sortKey !== "code" && "（最新期の印字値）"}
        </span>
        <span data-l="en">
          {results.length.toLocaleString("en-US")} companies · {active.en}
          {sortKey !== "code" && " (latest printed figures)"}
        </span>
      </p>

      {results.length === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">
          <T m={{ ja: "該当する企業がありません。", en: "No companies match." }} />
        </p>
      ) : sortKey === "code" ? (
        <ul className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {results.map((item) => (
            <li key={item.summary.id}>
              <CompanyCard company={item.summary} />
            </li>
          ))}
        </ul>
      ) : (
        <ol className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {results.map((item) => {
            const metric = item.metrics[sortKey];
            const primary = item.summary.industries.find((i) => i.primary) ?? item.summary.industries[0];
            return (
              <li key={item.summary.id}>
                <Link
                  href={`/companies/${item.summary.id}`}
                  className="group flex h-full gap-3 rounded-lg border border-border bg-card p-3 transition-colors hover:border-foreground/40"
                >
                  <span className="figures w-7 shrink-0 pt-0.5 text-right text-sm font-semibold">{rankById.get(item.summary.id)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-baseline gap-x-2">
                      <span className="font-semibold group-hover:underline group-hover:underline-offset-4">
                        <L s={item.summary.name} />
                      </span>
                      <span className="figures text-[0.6875rem] text-muted-foreground">
                        {item.summary.code}
                        {primary ? `・${primary.name}` : ""}
                      </span>
                    </span>
                    {metric ? (
                      <span className="mt-1.5 flex flex-wrap items-baseline justify-between gap-x-3 border-t border-border pt-1.5">
                        <span className="figures text-sm font-semibold">
                          {metric.label} {metric.text}
                        </span>
                        <span className="figures text-[0.6875rem] text-muted-foreground">{metric.period}</span>
                      </span>
                    ) : (
                      <span className="mt-1.5 block border-t border-border pt-1.5 text-xs text-muted-foreground">
                        <T m={{ ja: "印字値なし", en: "No printed figure" }} />
                      </span>
                    )}
                  </span>
                </Link>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
