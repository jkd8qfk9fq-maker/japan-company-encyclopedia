import type { ReactNode } from "react";

/**
 * JCE-273: the phone form of the wide figure tables (operator approval
 * 2026-12-12, preview A/B). Below the md breakpoint a table whose columns
 * cannot fit 390px is not scrolled sideways: each row becomes a block with
 * the item name in full on its own first line and its values in labelled
 * cells underneath, so nothing is cut off and no label is shortened. The
 * desktop table stays the same markup, hidden on phones and shown again
 * for print, so the printed sheet keeps the full table.
 *
 * Amounts in the "periods" layout are rounded to 億円 (preview B); the
 * exact printed values stay in the desktop/print table and the page's
 * bottom annotations, which the caller notes beside the stacked rows.
 */

export type StackedCell = {
  label: ReactNode;
  value: ReactNode;
  /** The latest period / the company's own value: drawn stronger. */
  strong?: boolean;
};

export type StackedRow = {
  key: string;
  title: ReactNode;
  subtitle?: ReactNode;
  cells: StackedCell[];
};

const grouped = new Intl.NumberFormat("ja-JP", { maximumFractionDigits: 0 });

/** Yen to whole 億円 for the small period cells; ▲ for minus, as printed. */
export function formatOku(value: number | null): string {
  if (value === null) return "—";
  const sign = value < 0 ? "▲" : "";
  return `${sign}${grouped.format(Math.round(Math.abs(value) / 100_000_000))}`;
}

/** "2026年3月期" → "26/3" for a period cell head; anything else as-is. */
export function shortFiscalYear(fiscalYear: string): string {
  const m = fiscalYear.match(/(\d{4})年(\d{1,2})月/);
  return m ? `${m[1].slice(2)}/${Number(m[2])}` : fiscalYear;
}

export function StackedRows({
  rows,
  layout = "cells",
  className = "",
}: {
  rows: StackedRow[];
  /**
   * "periods": one small cell per period in a single row (preview B).
   * "triple": three cells in one row — base, latest, difference (preview A).
   * "cells": labelled cells two to a row, wrapping as needed.
   */
  layout?: "periods" | "triple" | "cells";
  className?: string;
}) {
  return (
    <ul className={`divide-y divide-border/70 md:hidden print:hidden ${className}`}>
      {rows.map((row) => (
        <li key={row.key} className="py-2.5">
          <p className="text-sm leading-snug font-semibold break-words">{row.title}</p>
          {row.subtitle && <p className="mt-0.5 text-xs leading-5 text-muted-foreground">{row.subtitle}</p>}
          <dl
            className="figures mt-1.5 grid gap-x-2 gap-y-1.5"
            style={{
              gridTemplateColumns:
                layout === "periods"
                  ? `repeat(${Math.max(row.cells.length, 1)}, minmax(0, 1fr))`
                  : layout === "triple"
                    ? "minmax(0, 1fr) minmax(0, 1fr) minmax(0, 0.85fr)"
                    : "repeat(2, minmax(0, 1fr))",
            }}
          >
            {row.cells.map((cell, i) =>
              layout === "periods" ? (
                <div
                  key={i}
                  className={`rounded-md px-0.5 py-1.5 text-center ${cell.strong ? "bg-muted font-bold ring-1 ring-border" : "bg-muted/50"}`}
                >
                  <dt className="text-[0.625rem] leading-tight text-muted-foreground">{cell.label}</dt>
                  <dd className="mt-0.5 text-xs leading-tight whitespace-nowrap">{cell.value}</dd>
                </div>
              ) : (
                <div key={i} className="min-w-0">
                  <dt className="text-[0.6875rem] leading-tight text-muted-foreground">{cell.label}</dt>
                  <dd
                    className={`mt-0.5 text-[0.8125rem] leading-snug break-words ${cell.strong ? "font-bold" : ""} ${layout === "triple" && i === row.cells.length - 1 ? "text-right" : ""}`}
                  >
                    {cell.value}
                  </dd>
                </div>
              ),
            )}
          </dl>
        </li>
      ))}
    </ul>
  );
}

/** The note that belongs under 億円-rounded stacked rows (preview B). */
export function StackedOkuNote({ children }: { children: ReactNode }) {
  return <p className="mt-2 text-xs leading-5 text-muted-foreground md:hidden print:hidden">{children}</p>;
}
