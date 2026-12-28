import { matchHolders } from "@/lib/shareholder-match";
import { Fragment } from "react";
import type { Affiliate, CompanyShareholders, OwnershipCategory } from "@/types/shareholders";
import { formatDateJa } from "@/lib/utils/format";
import { T } from "@/components/i18n/t";
import { CompanySection } from "./company-section";
import { RegistrationGate } from "./registration-gate";

/*
 * 株主とグループ会社 (JCE-326). A Server Component on purpose: the shard data is read at build time and leaves as this
 * one company's HTML / RSC payload, so neither the Worker nor the client bundle ever imports the 22.8MB layer. Every
 * value is the filing's printed one (shares grouped by digits, the ratio's percent form as registered) — no ratio is
 * computed, and the order is the filing's, never a ranking of merit. Plan A (JCE-313): only the heading, the lead and
 * the source line are outside the registration gate; the outline and the full tables sit inside it, so the free
 * boundary is unchanged.
 */

const SHARE_CLASS: Record<string, { ja: string; en: string }> = {
  OrdinaryShareMember: { ja: "普通株式", en: "Common shares" },
  ClassASharesMember: { ja: "A種株式", en: "Class A shares" },
  ClassAPreferredSharesMember: { ja: "A種優先株式", en: "Class A preferred shares" },
  ClassBPreferredSharesMember: { ja: "B種優先株式", en: "Class B preferred shares" },
};

const OWNER_EN: Record<OwnershipCategory, string> = {
  government: "Government and local public bodies",
  "financial-institutions": "Financial institutions",
  "securities-firms": "Financial instruments business operators",
  "other-corporations": "Other corporations",
  "foreign-corporations": "Foreign corporations, etc. (other than individuals)",
  "foreign-individuals": "Foreign individuals",
  individuals: "Individuals and others",
  total: "Total",
};

const NO_RELATION = "区分の記載なし";

const grouped = new Intl.NumberFormat("ja-JP");
const digits = (printed: string) => grouped.format(Number(printed));

function relationOf(affiliate: Affiliate) {
  return affiliate.relationLabel ?? NO_RELATION;
}

export function ShareholdersSection({ data }: { data: CompanyShareholders }) {
  const { source, majorShareholders, ownership, affiliates, previous } = data;
  const { previousOf, gone } = matchHolders(majorShareholders?.rows ?? [], previous?.rows ?? []);
  const top = majorShareholders?.rows.slice(0, 3) ?? [];
  // Rows counted per printed 区分, in the order the filing first prints each one.
  const relationCounts = new Map<string, number>();
  for (const a of affiliates ?? []) relationCounts.set(relationOf(a), (relationCounts.get(relationOf(a)) ?? 0) + 1);

  return (
    <CompanySection
      id="shareholders"
      eyebrow="Shareholders"
      title={<T m={{ ja: "株主とグループ会社", en: "Shareholders and group companies" }} />}
      lead={<T m={{ ja: "有価証券報告書の【大株主の状況】【所有者別状況】【関係会社の状況】に印字された内容です。並びは有報の記載順で、優劣や投資の判断を示すものではありません。", en: "As printed in the annual securities report's sections on major shareholders, shareholders by type and affiliated companies. The order is the filing's own and implies no ranking of merit or investment judgment." }} />}
    >
      <p className="text-xs leading-5 text-muted-foreground">
        <span data-l="ja">出典: 有価証券報告書（EDINET、{formatDateJa(source.periodEnd)}期末{source.filedAt && `、${formatDateJa(source.filedAt)}提出`}、書類管理番号 {source.docId}{source.amendsDocId && `、${source.amendsDocId}の訂正報告書`}）</span>
        <span data-l="en">{`Source: annual securities report (EDINET, fiscal year ended ${source.periodEnd}${source.filedAt ? `, filed ${source.filedAt}` : ""}, document ${source.docId}${source.amendsDocId ? `, amending ${source.amendsDocId}` : ""})`}</span>
      </p>

      <div className="mt-6">
        <RegistrationGate
          title={<T m={{ ja: "株主とグループ会社の詳細", en: "Shareholders and group companies in detail" }} />}
          teaser={<T m={{ ja: "大株主（所有株式数・所有割合）、所有者別状況、関係会社の区分・所在地・資本金・事業の内容・議決権の一覧", en: "Major shareholders (shares held and ownership), shareholders by type, and each affiliate's group, location, capital, business and voting rights" }} />}
        >
          <div className="grid gap-4 md:grid-cols-2">
            {majorShareholders && (
              <div className="rounded-md border border-border bg-card p-4">
                <h3 className="text-xs font-semibold tracking-[0.12em] text-muted-foreground"><T m={{ ja: "大株主（記載順の上位3）", en: "Major shareholders (first three as listed)" }} /></h3>
                <ol className="mt-3 space-y-2 text-sm">
                  {top.map((row) => (
                    <li key={row.rank} className="flex items-baseline justify-between gap-3">
                      <span className="min-w-0 break-words"><span className="mr-2 text-xs text-muted-foreground">{row.rank}</span>{row.name}</span>
                      <span className="shrink-0 tabular-nums">{row.ratio.percent}%</span>
                    </li>
                  ))}
                </ol>
                {majorShareholders.total && (
                  <p className="mt-3 border-t border-border pt-2 text-xs text-muted-foreground">
                    <span data-l="ja">記載された{majorShareholders.rows.length}名の計 {majorShareholders.total.ratio.percent}%</span>
                    <span data-l="en">{`Total of the ${majorShareholders.rows.length} listed: ${majorShareholders.total.ratio.percent}%`}</span>
                  </p>
                )}
              </div>
            )}
            <div className="rounded-md border border-border bg-card p-4">
              <h3 className="text-xs font-semibold tracking-[0.12em] text-muted-foreground"><T m={{ ja: "関係会社", en: "Affiliated companies" }} /></h3>
              {affiliates && affiliates.length > 0 ? (
                <>
                  <p className="mt-3 text-sm"><span data-l="ja">表に記載された会社 {affiliates.length}社</span><span data-l="en">{`${affiliates.length} companies in the table`}</span></p>
                  <ul className="mt-2 flex flex-wrap gap-2 text-xs">
                    {[...relationCounts].map(([label, count]) => (
                      <li key={label} className="rounded-full border border-border px-2.5 py-1">{label} {count}</li>
                    ))}
                  </ul>
                </>
              ) : (
                <p className="mt-3 text-sm text-muted-foreground"><T m={{ ja: "関係会社の表は掲載していません（有報に該当がない場合と、表の形を読み取れなかった場合があります）。", en: "No affiliate table is shown (the filing has none, or its table could not be read)." }} /></p>
              )}
            </div>
          </div>

          {majorShareholders && (
            <div className="mt-8 overflow-x-auto">
              <table className="w-full min-w-[20rem] text-sm">
                <caption className="mb-2 text-left text-xs font-semibold tracking-[0.12em] text-muted-foreground"><T m={{ ja: "大株主の状況", en: "Major shareholders" }} /></caption>
                <thead className="text-xs text-muted-foreground">
                  <tr className="border-b border-border">
                    <th scope="col" className="py-2 pr-2 text-left font-normal"><T m={{ ja: "氏名又は名称", en: "Name" }} /></th>
                    <th scope="col" className="py-2 pr-2 text-right font-normal"><T m={{ ja: "所有株式数（株）", en: "Shares held" }} /></th>
                    <th scope="col" className="py-2 text-right font-normal"><T m={{ ja: "所有割合", en: "Ownership" }} /></th>
                    {previous && <th scope="col" className="py-2 pl-2 text-right font-normal"><T m={{ ja: "前年", en: "Year before" }} /></th>}
                  </tr>
                </thead>
                <tbody>
                  {majorShareholders.rows.map((row) => (
                    <tr key={row.rank} className="border-b border-border/60 align-top">
                      <td className="py-2 pr-2 break-words">{row.name}</td>
                      <td className="py-2 pr-2 text-right tabular-nums">{majorShareholders.sharesConflict ? "—" : digits(row.shares)}</td>
                      <td className="py-2 text-right tabular-nums">{row.ratio.percent}%</td>
                      {previous && <td className="py-2 pl-2 text-right tabular-nums text-muted-foreground">{previousOf.has(row) ? `${previousOf.get(row)!.percent}%` : <span className="whitespace-nowrap text-xs"><T m={{ ja: "一覧になし", en: "Not listed" }} /></span>}</td>}
                    </tr>
                  ))}
                  {majorShareholders.total && (
                    <tr className="font-medium">
                      <td className="py-2 pr-2"><T m={{ ja: "計", en: "Total" }} /></td>
                      <td className="py-2 pr-2 text-right tabular-nums">{majorShareholders.sharesConflict ? "—" : digits(majorShareholders.total.shares)}</td>
                      <td className="py-2 text-right tabular-nums">{majorShareholders.total.ratio.percent}%</td>
                      {previous && <td />}
                    </tr>
                  )}
                </tbody>
              </table>
              {previous && gone.length > 0 && (
                <p className="mt-3 text-sm leading-6"><T m={{ ja: "前年の一覧にだけある株主：", en: "Listed only in the year before: " }} />{gone.map((r, i) => <Fragment key={i}>{i > 0 && <T m={{ ja: "、", en: ", " }} />}{r.name}<span className="tabular-nums text-muted-foreground">（{r.percent}%）</span></Fragment>)}</p>
              )}
              {previous && (
                <p className="mt-2 text-xs leading-5 text-muted-foreground">
                  <span data-l="ja">「前年」は、{formatDateJa(previous.periodEnd)}期末の有価証券報告書（{previous.docId}）に印字された所有割合です。有報の一覧は上位のおよそ10名だけなので、「一覧になし」は株を持っていなかったという意味ではありません。㈱と株式会社、旧字体と新字体、常任代理人の違いは同じ株主とみなし、それ以外に名義や表記が変わった株主は別の株主として並びます。</span>
                  <span data-l="en">{`“Year before” is the ratio printed in the report for the year ended ${previous.periodEnd} (${previous.docId}). Reports list only about the top ten holders, so “Not listed” does not mean the holder had no shares. Different spellings of “Co., Ltd.”, old and new forms of a character and different custodians are treated as the same holder; any other change of name appears as a different one.`}</span>
                </p>
              )}
              {majorShareholders.sharesConflict && (
                <p className="mt-2 text-xs leading-5 text-muted-foreground"><T m={{ ja: "所有株式数は載せていません。EDINETのデータの株数が、同じ有報の発行済株式総数と桁の単位で合わないためです。株数は有報の本文で確かめてください。", en: "Share counts are left out: those in the filing's EDINET data do not fit the filing's own number of issued shares by whole orders of magnitude. See the filing itself for the counts." }} /></p>
              )}
              <p className="mt-2 text-xs leading-5 text-muted-foreground"><T m={{ ja: "所有割合は、発行済株式（自己株式を除く）の総数に対する割合として有報に印字された値です。", en: "Ownership is the filing's printed share of issued shares excluding treasury shares." }} /></p>
            </div>
          )}

          {ownership?.map((table) => (
            <div key={table.shareClass} className="mt-8 overflow-x-auto">
              <table className="w-full min-w-[20rem] text-sm">
                <caption className="mb-2 text-left text-xs font-semibold tracking-[0.12em] text-muted-foreground">
                  <span data-l="ja">所有者別状況（{SHARE_CLASS[table.shareClass]?.ja ?? table.shareClass}）</span>
                  <span data-l="en">{`Shareholders by type (${SHARE_CLASS[table.shareClass]?.en ?? table.shareClass})`}</span>
                </caption>
                <thead className="text-xs text-muted-foreground">
                  <tr className="border-b border-border">
                    <th scope="col" className="py-2 pr-2 text-left font-normal"><T m={{ ja: "区分", en: "Type" }} /></th>
                    <th scope="col" className="py-2 pr-2 text-right font-normal"><T m={{ ja: "株主数（人）", en: "Holders" }} /></th>
                    <th scope="col" className="py-2 pr-2 text-right font-normal"><T m={{ ja: "所有株式数（単元）", en: "Units held" }} /></th>
                    <th scope="col" className="py-2 text-right font-normal"><T m={{ ja: "割合", en: "Share" }} /></th>
                  </tr>
                </thead>
                <tbody>
                  {table.rows.map((row) => (
                    <tr key={row.category} className={row.category === "total" ? "font-medium" : "border-b border-border/60"}>
                      <td className="py-2 pr-2"><span data-l="ja">{row.label}</span><span data-l="en">{OWNER_EN[row.category]}</span></td>
                      <td className="py-2 pr-2 text-right tabular-nums">{row.shareholders === null ? "－" : digits(row.shareholders)}</td>
                      <td className="py-2 pr-2 text-right tabular-nums">{row.units === null ? "－" : digits(row.units)}</td>
                      <td className="py-2 text-right tabular-nums">{row.ratio === null ? "－" : `${row.ratio.percent}%`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
          {ownership && (
            <p className="mt-2 text-xs leading-5 text-muted-foreground"><T m={{ ja: "「－」は、有報が「－」と印字している項目か、計の割合のように値が記録されていない項目です。", en: "\"－\" marks a value the filing prints as \"－\", or one it does not record (such as the total's share)." }} /></p>
          )}

          {affiliates && affiliates.length > 0 && (
            <div className="mt-8">
              <h3 className="text-xs font-semibold tracking-[0.12em] text-muted-foreground"><T m={{ ja: "関係会社の状況", en: "Affiliated companies" }} /></h3>
              <ul className="mt-3 divide-y divide-border/60 border-y border-border text-sm">
                {affiliates.map((a, i) => (
                  <li key={`${i}-${a.name}`} className="py-3">
                    <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                      <span className="font-medium break-words">{a.name}</span>
                      <span className="rounded-full border border-border px-2 text-xs text-muted-foreground">{relationOf(a)}</span>
                    </p>
                    <dl className="mt-1 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-0.5 text-xs leading-5 text-muted-foreground">
                      {a.address && (<><dt><T m={{ ja: "所在地", en: "Location" }} /></dt><dd className="break-words">{a.address}</dd></>)}
                      {a.capital && (<><dt>{a.capitalHeader}</dt><dd className="break-words">{a.capital}</dd></>)}
                      {a.business && (<><dt><T m={{ ja: "事業の内容", en: "Business" }} /></dt><dd className="break-words">{a.business}</dd></>)}
                      {a.voting.map((v) => (
                        <Fragment key={v.header}><dt>{v.header}</dt><dd className="break-words">{v.printed}</dd></Fragment>
                      ))}
                    </dl>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-xs leading-5 text-muted-foreground"><T m={{ ja: "見出し・区分・値は有報の表の印字どおりです（資本金の単位は見出しに従います）。", en: "Headings, groups and values are as the filing's table prints them (capital is in the unit its heading states)." }} /></p>
            </div>
          )}
        </RegistrationGate>
      </div>
    </CompanySection>
  );
}
