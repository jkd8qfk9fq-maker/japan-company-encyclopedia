import type { Metadata } from "next";
import Link from "next/link";
import coverageJson from "@/data/data-coverage.json";
import accuracyJson from "@/data/data-accuracy.json";
import { L } from "@/components/i18n/label";
import { T } from "@/components/i18n/t";
import { formatDateJa } from "@/lib/utils/format";
import { F } from "@/components/i18n/figure";

/*
 * What the site can show for its own figures (JCE-367): how many it has, why the others are missing, and how many
 * agreed with the filing when read a second way. Both tables are written by scripts, never by hand, and say when.
 */
export const metadata: Metadata = {
  title: "データの品質",
  description: "掲載している数値の充足率、数値がない理由の内訳、有価証券報告書のPDFと照合した結果、情報源ごとの利用条件を公開しています。",
  alternates: { canonical: "/data-quality" },
};

const coverage = coverageJson as { measuredAt: string; companies: number; metrics: { key: string; label: string; have: number; absent: number; na: number; gap: number }[] };
const accuracy = accuracyJson as { measuredAt: string; population: number; companies: number; counts: { match: number; differs: number; unread: number }; misread: number };

const n = (value: number) => value.toLocaleString("ja-JP");
const percent = (part: number, whole: number) => (whole > 0 ? `${((part / whole) * 100).toFixed(1)}%` : "—");

/** With no serious error in n independent checks, the error rate's 95% upper bound is about 3 / n. */
const upperBound = (checked: number) => `${((3 / checked) * 100).toFixed(2)}%`;

const SOURCES: { name: { ja: string; en: string }; use: { ja: string; en: string }; terms: { ja: string; en: string } }[] = [
  {
    name: { ja: "EDINET（金融庁）", en: "EDINET (Financial Services Agency)" },
    use: { ja: "財務、事業、従業員、株主、関係会社", en: "Financials, businesses, employees, shareholders, affiliates" },
    terms: { ja: "公共データ利用規約（第1.0版）。出典と加工の表示をして利用", en: "Public Data License 1.0; used with attribution and a statement of processing" },
  },
  {
    name: { ja: "EDINET DB", en: "EDINET DB" },
    use: { ja: "第1・第3四半期（決算短信を構造化したデータ）", en: "Q1 and Q3 figures (structured earnings reports)" },
    terms: { ja: "出典を表示して掲載。有報・半期報告書の数値と照合したものだけ", en: "Shown with attribution, only after checking against annual and half-year reports" },
  },
  {
    name: { ja: "各社の公式サイト", en: "Companies’ official sites" },
    use: { ja: "事業詳細の短い引用、ロゴ（識別のため）", en: "Short quotations on businesses; logos for identification" },
    terms: { ja: "引用元へのリンクを付ける。取得を断るサイトからは取得しない", en: "Linked to the source; sites that refuse automated access are not read" },
  },
  {
    name: { ja: "日本銀行・総務省・内閣府など（一部 FRED 経由）", en: "Bank of Japan, Statistics Bureau, Cabinet Office and others (some via FRED)" },
    use: { ja: "経済指標", en: "Economic indicators" },
    terms: { ja: "公表機関と取得元を各ページに表示", en: "Publisher and source named on each page" },
  },
];

export default function DataQualityPage() {
  const { counts } = accuracy;
  const read = counts.match + counts.differs;
  return (
    <div className="mx-auto max-w-3xl px-5 pt-5 pb-16 md:px-8 md:pt-10">
      <h1 className="font-serif text-[1.625rem] leading-tight font-semibold md:text-[2.25rem]"><T m={{ ja: "データの品質", en: "Data quality" }} /></h1>
      <p className="mt-3 text-sm leading-7 text-muted-foreground">
        <T m={{ ja: "掲載している数値がどれだけそろっていて、どれだけ書類と合っているかを、測った結果のまま載せています。足りないものは足りないと書きます。", en: "How complete the published figures are, and how well they agree with the filings, exactly as measured. What is missing is stated as missing." }} />
      </p>

      <section className="mt-10" aria-labelledby="accuracy-heading">
        <h2 id="accuracy-heading" className="font-serif text-xl font-semibold"><T m={{ ja: "書類との照合", en: "Checked against the filings" }} /></h2>
        <p className="mt-2 text-sm leading-7">
          <T m={{
            ja: `解説を載せていて、出典の書類番号まで登録してある${n(accuracy.population)}社から、会計基準・連結か単体か・会社の規模で層に分けて${n(accuracy.companies)}社を無作為に選び、有価証券報告書のPDFに印字された数値と突き合わせました。掲載値はEDINETのXBRLから転記しているので、PDFを別の方法で読み直す照合です。数値・単位・年度・項目名・連結か単体かがすべて合ったものだけを「一致」としています。`,
            en: `We drew ${accuracy.companies} of the ${n(accuracy.population)} companies that have a written entry and a registered filing number, at random, stratified by accounting standard, scope and size, and compared the published figures with those printed in the PDF of the annual securities report. The published figures come from EDINET’s XBRL, so this reads the filing a second, separate way. A figure counts as agreeing only when the number, unit, year, line label and scope all agree.`,
          }} />
        </p>
        <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-4">
          {[
            { label: { ja: "一致", en: "Agree" }, value: n(counts.match) },
            { label: { ja: "不一致", en: "Differ" }, value: n(counts.differs) },
            { label: { ja: "照合できず", en: "Could not be read" }, value: n(counts.unread) },
            { label: { ja: "一致の割合", en: "Share agreeing" }, value: percent(counts.match, read) },
          ].map((item) => (
            <div key={item.label.en} className="border-t border-foreground/40 pt-2">
              <dt className="text-xs text-muted-foreground"><T m={item.label} /></dt>
              <dd className="figures mt-1 text-xl font-semibold">{item.value}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-4 text-xs leading-6 text-muted-foreground">
          <T m={{
            ja: `一致の割合＝一致 ÷（一致＋不一致）。「照合できず」は、PDFの表の組み方のために自動では読めなかった数値で、一致には数えていません。${accuracy.misread > 0 ? `機械が「不一致」と出した値はPDFを開いて確かめ、読み取りの誤りだった${accuracy.misread}件もここに入れています。` : ""}${counts.differs === 0 ? `不一致が0件でも、誤りがないことの証明にはなりません。${n(read)}件の独立した照合とみなすと、誤りの割合の上限はおよそ${upperBound(read)}（95%の確からしさ）です。同じ会社の数値は互いに独立ではないため、実際の上限はこれより大きくなります。` : ""}`,
            en: `Share agreeing = agree ÷ (agree + differ). “Could not be read” are figures the program could not read because of the PDF’s table layout; they are not counted as agreeing.${accuracy.misread > 0 ? ` They include ${accuracy.misread} the program marked as different where the PDF, opened by hand, prints the published figure.` : ""}${counts.differs === 0 ? ` Zero differences do not prove there are no errors: treated as ${n(read)} independent checks, the error rate could still be up to about ${upperBound(read)} (95% confidence), and because figures of one company are not independent the true bound is higher.` : ""}`,
          }} />
          {" "}<T m={{ ja: "照合日：", en: "Checked on: " }} /><F s={formatDateJa(accuracy.measuredAt)} />
        </p>
      </section>

      <section className="mt-12" aria-labelledby="coverage-heading">
        <h2 id="coverage-heading" className="font-serif text-xl font-semibold"><T m={{ ja: "数値の充足率", en: "How complete the figures are" }} /></h2>
        <p className="mt-2 text-sm leading-7">
          <T m={{
            ja: "数値がないときの理由を3つに分けています。「記載なし」は書類を読んだうえで会社が書いていないもの、「対象外」は会計基準や業種の様式に項目がないもの、「未取得」はこのサイトがまだ持っていないものです。充足率は、登録あり ÷（登録あり＋未取得）です。",
            en: "Missing figures are split by reason. “Not stated”: we read the filing and the company does not print it. “Not applicable”: the accounting standard or industry format has no such line. “Not yet collected”: this site does not have it yet. Completeness = have ÷ (have + not yet collected).",
          }} />
        </p>
        <ul className="mt-5">
          {coverage.metrics.map((m) => (
            <li key={m.key} className="border-t border-border py-3 text-sm">
              <div className="flex items-baseline justify-between gap-4">
                <span><L s={m.label} /></span>
                <span className="figures font-semibold">{percent(m.have, m.have + m.gap)}</span>
              </div>
              <div className="mt-1.5 h-1.5 bg-foreground/10" aria-hidden="true">
                <div className="h-full bg-foreground/70" style={{ width: percent(m.have, m.have + m.gap) }} />
              </div>
              <p className="figures mt-1.5 text-xs text-muted-foreground">
                <T m={{ ja: `登録あり ${n(m.have)}　記載なし ${n(m.absent)}　対象外 ${n(m.na)}　未取得 ${n(m.gap)}`, en: `Have ${n(m.have)} · Not stated ${n(m.absent)} · Not applicable ${n(m.na)} · Not yet collected ${n(m.gap)}` }} />
              </p>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs leading-6 text-muted-foreground">
          <T m={{ ja: `掲載${n(coverage.companies)}社。測定日：`, en: `${n(coverage.companies)} companies. Measured on: ` }} /><F s={formatDateJa(coverage.measuredAt)} />
        </p>
      </section>

      <section className="mt-12" aria-labelledby="sources-heading">
        <h2 id="sources-heading" className="font-serif text-xl font-semibold"><T m={{ ja: "情報源と利用条件", en: "Sources and terms of use" }} /></h2>
        <dl className="mt-4">
          {SOURCES.map((s) => (
            <div key={s.name.en} className="border-t border-border py-4 text-sm leading-6">
              <dt className="font-medium"><T m={s.name} /></dt>
              <dd className="mt-1"><T m={s.use} /></dd>
              <dd className="mt-1 text-muted-foreground"><T m={s.terms} /></dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="mt-12" aria-labelledby="updates-heading">
        <h2 id="updates-heading" className="font-serif text-xl font-semibold"><T m={{ ja: "更新と訂正", en: "Updates and corrections" }} /></h2>
        <p className="mt-2 text-sm leading-7">
          <T m={{ ja: "新しい有価証券報告書・半期報告書と、その訂正を毎日確認しています。提出から掲載までの時間はまだ公表できる形で測っておらず、即時の反映は約束していません。", en: "We check daily for new annual and half-year reports and their amendments. We do not yet measure the time from filing to publication in a form we can publish, and we do not promise immediate updates." }} />
        </p>
        <p className="mt-3 text-sm leading-7">
          <Link href="/about" className="link-ink"><T m={{ ja: "訂正の進め方と実例", en: "How corrections are made, with examples" }} /></Link>
          <span aria-hidden="true">　</span>
          <Link href="/report" className="link-ink"><T m={{ ja: "誤りを報告する", en: "Report an error" }} /></Link>
        </p>
      </section>
    </div>
  );
}
