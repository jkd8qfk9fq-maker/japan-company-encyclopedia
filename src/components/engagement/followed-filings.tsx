"use client";

// A Client Component: the followed companies are known only in this browser, and stay there (JCE-399).

import Link from "next/link";
import { useEffect, useState } from "react";
import { useEnglish } from "@/hooks/use-english";
import { useLocalStore } from "@/hooks/use-local-store";
import { displayCompanyName } from "@/lib/company-name";
import type { NextFiling } from "@/lib/next-filing";
import { favoritesStore } from "@/lib/storage/stores";
import { formatDateJa } from "@/lib/utils/format";

type Row = NextFiling & { id: string; name: string };

/** フォロー中の会社の次の書類: the soonest first. The dates are the statutory limit or last year's, never a guess. */
export function FollowedFilings() {
  const followed = useLocalStore(favoritesStore);
  const { t, f, company } = useEnglish();
  const [rows, setRows] = useState<Row[] | null>(null);
  const any = followed.length > 0;
  useEffect(() => {
    if (!any) return;
    fetch("/next-filings.json")
      .then((r) => (r.ok ? (r.json() as Promise<Row[]>) : []))
      .then(setRows, () => undefined);
  }, [any]);
  const mine = (rows ?? []).filter((r) => followed.includes(r.id));
  if (mine.length === 0) return null;
  return (
    <section className="mb-10" aria-labelledby="followed-filings-heading">
      <h2 id="followed-filings-heading" className="font-serif text-lg font-semibold">{t("フォロー中の会社に、次に出る書類", "Next reports of the companies you follow")}</h2>
      <p className="mt-1 text-xs leading-5 text-muted-foreground">{t("提出期限は計算値（事業年度の終わりから3か月）、半期報告書は前年の提出日です。会社が発表した予定日ではありません。", "The due date is computed (three months after the fiscal year); for a half-year report, last year’s filing date is given. Neither is a date announced by the company.")}</p>
      <ul className="mt-2 divide-y divide-border border-y border-border">
        {mine.map((r) => (
          <li key={r.id} className="flex flex-wrap items-baseline justify-between gap-x-4 py-1 text-sm">
            <Link href={`/companies/${r.id}`} className="inline-flex min-h-11 items-center font-medium underline-offset-4 hover:underline">{company(r.id, displayCompanyName(r.name))}</Link>
            <span className="text-xs leading-5 text-muted-foreground">
              {r.kind === "120" ? t("有価証券報告書", "Annual report") : t("半期報告書", "Half-year report")}{t("（", " (")}{f(formatDateJa(r.periodEnd))}{t("までの期）", ")")}
              {r.deadline ? t(`・期限 ${formatDateJa(r.deadline)}`, ` · due ${f(formatDateJa(r.deadline))}`) : r.lastYear ? t(`・前年は${formatDateJa(r.lastYear)}`, ` · last year ${f(formatDateJa(r.lastYear))}`) : ""}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
