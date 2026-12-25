import type { Metadata } from "next";
import Link from "next/link";
import { T } from "@/components/i18n/t";
import { changesOf, REPORT_CHANGES, versionOf } from "@/lib/metric-changes";
import { companyRepository, industryRepository } from "@/lib/repositories";
import { coverage, FIELD_IDS, FIELDS, FIELDS_EN, isMore, withMore, type FieldId } from "@/lib/screening";
import { buildScreeningIndex } from "@/lib/screening-index";
import { groupOf, MORE_GROUPS, type MoreGroup } from "@/lib/screening-more";

export const metadata: Metadata = {
  title: "数値の定義",
  description: "財務で探す・分析ノート・見比べるで使う数値の計算式、単位、数値を出さない場合、数値がある会社の数の一覧です。",
  alternates: { canonical: "/data-quality/metrics" },
};

/**
 * The definitions behind the tools (JCE-399). It reads the same table the tools compute and print from
 * (screening.ts / screening-more.ts), so a definition here cannot differ from the one in use.
 */
export default async function MetricsPage() {
  const [companies, industries] = await Promise.all([companyRepository.list(), industryRepository.list()]);
  const { rows } = withMore(buildScreeningIndex(companies, () => null, industries.map((i) => ({ id: i.id, name: i.name })), ""));
  const counts = coverage(rows);
  const groups: { id: string; name: { ja: string; en: string }; fields: FieldId[] }[] = [
    { id: "basic", name: { ja: "基本", en: "Basics" }, fields: FIELD_IDS.filter((f) => !isMore(f)) },
    ...(Object.keys(MORE_GROUPS) as MoreGroup[]).map((g) => ({ id: g, name: MORE_GROUPS[g], fields: FIELD_IDS.filter((f) => isMore(f) && groupOf(f) === g) })),
  ];
  return (
    <div className="mx-auto max-w-3xl px-5 pt-5 pb-16 md:px-8">
      <p className="text-sm"><Link href="/data-quality" className="inline-flex min-h-11 items-center text-muted-foreground underline underline-offset-4 hover:text-foreground"><T m={{ ja: "← データの品質へ", en: "← Data quality" }} /></Link></p>
      <h1 className="mt-1 font-serif text-[1.625rem] leading-tight font-semibold md:text-[2.25rem]"><T m={{ ja: "数値の定義", en: "How each figure is defined" }} /></h1>
      <p className="mt-3 text-sm leading-7"><T m={{ ja: `「財務で探す」と「分析ノート」で使う${FIELD_IDS.length}の数値について、計算式、単位、数値を出さない場合、数値がある会社の数（${rows.length.toLocaleString("ja-JP")}社のうち）を並べました。各社の最新の有価証券報告書の印字から計算し、推計はしていません。`, en: `The ${FIELD_IDS.length} figures used in the screener and the analysis notebook: formula, unit, when no figure is given, and how many of the ${rows.length.toLocaleString("en-US")} companies have one. They are computed from what each company’s latest annual securities report prints; nothing is estimated.` }} /></p>
      <ul className="mt-4 list-disc space-y-1 pl-5 text-sm leading-7 text-muted-foreground">
        <li><T m={{ ja: "率の分子と分母は、同じ会計基準・同じ期・同じ範囲（連結か単体か）のものだけを使います。", en: "Both sides of a ratio come from the same accounting standard, year and scope (consolidated or not)." }} /></li>
        <li><T m={{ ja: "期首・期末平均は、前の期の貸借対照表がない会社では計算しません。", en: "An average of opening and closing balances is not computed where the previous year’s balance sheet is missing." }} /></li>
        <li><T m={{ ja: "銀行・保険・証券などの経常収益や保険料等収入は、売上高とは別の収益なので、売上高として扱いません。", en: "The ordinary revenue or premiums of banks, insurers and securities firms are not treated as sales." }} /></li>
        <li><T m={{ ja: "決算期の変更で12か月でない期は、画面とCSVに月数を書きます。", en: "Where a changed year-end makes a period other than twelve months, the page and the CSV say how many months it covers." }} /></li>
      </ul>
      {groups.map((g) => (
        <section key={g.id} className="mt-10" aria-labelledby={`${g.id}-heading`}>
          <h2 id={`${g.id}-heading`} className="font-serif text-xl font-semibold"><T m={g.name} /></h2>
          <dl className="mt-3">
            {g.fields.map((f) => {
              const [ja, en] = [FIELDS[f], FIELDS_EN[f]];
              const why = { ja: isMore(f) ? "計算に使う行が印字されていないか、同じ基準で比べられる前の期がない" : ja.missing, en: isMore(f) ? "a line it needs is not printed, or there is no earlier year on the same basis" : en.missing };
              return (
                <div key={f} id={f} className="scroll-mt-24 border-t border-border py-3 text-sm leading-6">
                  <dt className="font-medium"><T m={{ ja: ja.label, en: en.label }} /><span className="ml-2 text-xs font-normal text-muted-foreground"><T m={{ ja: `第${versionOf(f)}版`, en: `version ${versionOf(f)}` }} /></span></dt>
                  <dd className="mt-1"><T m={{ ja: ja.formula ?? "有価証券報告書の印字のまま", en: en.formula ?? "as printed in the annual securities report" }} /></dd>
                  <dd className="mt-1 text-xs leading-5 text-muted-foreground">
                    <T m={{ ja: `単位：${ja.unit}　数値がある会社：${counts[f].toLocaleString("ja-JP")}社　数値を出さない場合：${why.ja}`, en: `Unit: ${en.unit} · Companies with a figure: ${counts[f].toLocaleString("en-US")} · No figure when: ${why.en}` }} />
                  </dd>
                  {changesOf(f).map((c) => (
                    <dd key={c.on} className="mt-1 text-xs leading-5"><T m={{ ja: `${c.on.replaceAll("-", "/")} 変更：${c.what.ja}`, en: `Changed ${c.on}: ${c.what.en}` }} /></dd>
                  ))}
                </div>
              );
            })}
          </dl>
        </section>
      ))}
      <section className="mt-10" aria-labelledby="report-changes-heading">
        <h2 id="report-changes-heading" className="font-serif text-xl font-semibold"><T m={{ ja: "ほかの計算の変更", en: "Changes to other figures" }} /></h2>
        <dl className="mt-3">
          {REPORT_CHANGES.map((c) => (
            <div key={`${c.on}-${c.name.ja}`} className="border-t border-border py-3 text-sm leading-6">
              <dt className="font-medium"><T m={c.name} /></dt>
              <dd className="mt-1 text-xs leading-5"><T m={{ ja: `${c.on.replaceAll("-", "/")} 変更：${c.what.ja}`, en: `Changed ${c.on}: ${c.what.en}` }} /></dd>
            </div>
          ))}
        </dl>
      </section>
      <p className="mt-10 text-xs leading-6 text-muted-foreground"><T m={{ ja: "この一覧は、画面の計算に使っている定義そのものから作っています。計算のしかたを変えると版の番号が上がり、変えた日と内容がここに残ります。", en: "This list is made from the very definitions the pages compute with. When the way a figure is computed changes, its version number goes up and the date and the change stay here." }} /></p>
    </div>
  );
}
