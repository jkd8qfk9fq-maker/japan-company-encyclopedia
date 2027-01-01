import Link from "next/link";
import { L } from "@/components/i18n/label";
import { T } from "@/components/i18n/t";
import { companySensitivity } from "@/lib/company-sensitivity";
import { labelEn } from "@/lib/label-en";
import { MIN_SENSITIVITY_YEARS, SENSITIVITY_MODEL, type Failure } from "@/lib/sensitivity";
import type { Company } from "@/types/company";

const signed = (v: number) => `${v < 0 ? "−" : ""}${Math.abs(v).toFixed(2)}`;
const pText = (p: number) => (p < 0.001 ? "0.001未満" : p.toFixed(3));
const pTextEn = (p: number) => (p < 0.001 ? "below 0.001" : p.toFixed(3));
const month = (end: string) => `${Number(end.slice(0, 4))}年${Number(end.slice(5))}月`;

const WHY: Record<Exclude<Failure["test"], "years" | "one-year">, { ja: string; en: string }> = {
  interval: { ja: "傾きの95%区間が0をまたぎ、関係があるともないとも言えない", en: "the 95% interval of the slope includes zero" },
  halves: { ja: "期間の前半と後半で、向きが逆になる", en: "the direction reverses between the first and second half" },
  unseen: { ja: "直近の年を過去の年だけから当てると、自社の平均で当てるより外れる", en: "on recent years it had not seen, it misses by more than the company’s own average does" },
};
const reason = (why: Failure) =>
  why.test === "years"
    ? { ja: `指標と並べられる年が${why.years}年で、${MIN_SENSITIVITY_YEARS}年に足りない`, en: `only ${why.years} comparable years; ${MIN_SENSITIVITY_YEARS} are needed` }
    : why.test === "one-year"
      ? { ja: `${month(why.end)}期の1年を除くと、関係が確かめられなくなる`, en: `without the single year to ${why.end} it can no longer be confirmed` }
      : WHY[why.test];

/**
 * 会社ごとの感応度 (JCE-470): what the company's own past years say, with its error, or why nothing is said. Free, like every
 * figure made from the indicators (JCE-464). Always an estimate and never a forecast, a cause or a view of the company.
 */
export function CompanySensitivitySection({ company }: { company: Company }) {
  const result = companySensitivity(company);
  if (!result) return null;
  const { passed, failed, revenueLabel } = result;
  const revenueEn = (labelEn(revenueLabel) ?? "revenue").toLowerCase();
  // Every indicator short of years is one fact about the company, not nine.
  const years = failed.flatMap((f) => (f.why.test === "years" ? [f.why.years] : []));
  const byReason = new Map<string, { text: { ja: string; en: string }; names: string[] }>();
  for (const { indicator, why } of failed) {
    const text = reason(why);
    const group = byReason.get(text.ja) ?? { text, names: [] };
    group.names.push(indicator.name);
    byReason.set(text.ja, group);
  }
  const short = passed.length === 0 && years.length === failed.length ? Math.max(...years) : null;
  return (
    <details className="group mb-14">
      <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1.5 text-sm text-muted-foreground select-none hover:text-foreground [&::-webkit-details-marker]:hidden">
        <span aria-hidden className="inline-block transition-transform group-open:rotate-90">›</span>
        {passed.length > 0
          ? <T m={{ ja: `経済指標との過去の関係（推定・${passed.length}件）`, en: `Past relation to economic indicators (estimated, ${passed.length})` }} />
          : <T m={{ ja: "経済指標との過去の関係（推定しない）", en: "Past relation to economic indicators (no estimate)" }} />}
      </summary>
      <div className="mt-2 max-w-3xl text-sm leading-6">
        {short !== null ? (
          <p><T m={{ ja: `推定しません。前の年と同じ基準で、指標と並べて比べられる年が${short}年で、必要な${MIN_SENSITIVITY_YEARS}年に足りないためです。`, en: `No estimate is given: only ${short} years can be compared on the same basis beside an indicator, and ${MIN_SENSITIVITY_YEARS} are needed.` }} /></p>
        ) : (
          <>
            <p className="text-muted-foreground">
              <T m={{
                ja: `この会社の過去の年について、${revenueLabel}の前年比と、同じ12か月の指標の前年比を並べて計算した推定です。4つの判定すべてに通った指標だけを出します。原因を示すものでも、これからの予想でもありません。`,
                en: `An estimate from this company’s own past years: the yearly change in ${revenueEn} beside the change in each indicator over the same twelve months. Only indicators that pass all four tests are given. It shows neither a cause nor a forecast.`,
              }} />
            </p>
            {passed.length === 0 && <p className="mt-3"><T m={{ ja: `推定しません。調べた${failed.length}つの指標とも、判定に通りませんでした。`, en: `No estimate is given: none of the ${failed.length} indicators passed.` }} /></p>}
            <ul className="mt-3 space-y-5">
              {passed.map(({ indicator, line }) => (
                <li key={indicator.id}>
                  <p className="font-medium">
                    <span className="mr-2 rounded border border-border px-1.5 text-xs font-normal text-muted-foreground"><T m={{ ja: "推定値", en: "Estimate" }} /></span>
                    <L s={indicator.name} />
                  </p>
                  <p>
                    <T m={{
                      ja: `指標の前年比が1ポイント高いごとに、${revenueLabel}の前年比は平均${Math.abs(line.slope).toFixed(2)}ポイント${line.slope > 0 ? "高い" : "低い"}関係でした（${month(line.from)}期〜${month(line.to)}期の${line.n}年）。`,
                      en: `For each additional point of growth in the indicator, growth in ${revenueEn} was on average ${Math.abs(line.slope).toFixed(2)} points ${line.slope > 0 ? "higher" : "lower"} (${line.n} years, ${line.from} to ${line.to}).`,
                    }} />
                  </p>
                  <p className="figures text-xs leading-5 text-muted-foreground">
                    <T m={{
                      ja: `95%区間 ${signed(line.low)}〜${signed(line.high)}、標準誤差 ${line.se.toFixed(2)}、p値 ${pText(line.p)}、決定係数 ${(line.r ** 2).toFixed(2)}。直近の年を過去の年だけから当てたときの外れは平均${line.miss.toFixed(1)}ポイント（自社の平均だけで当てると${line.averageMiss.toFixed(1)}ポイント）。`,
                      en: `95% interval ${signed(line.low)} to ${signed(line.high)}, standard error ${line.se.toFixed(2)}, p ${pTextEn(line.p)}, R² ${(line.r ** 2).toFixed(2)}. Guessing recent years from earlier ones alone missed by ${line.miss.toFixed(1)} points on average (${line.averageMiss.toFixed(1)} using the company’s own average).`,
                    }} />
                  </p>
                  <Link href={`/indicators/company#c=${company.id},${indicator.id},revenue,0`} prefetch={false} className="inline-flex min-h-11 items-center text-xs underline underline-offset-4"><T m={{ ja: "年ごとの値と散布図を見る", en: "See the yearly values and the scatter plot" }} /></Link>
                </li>
              ))}
            </ul>
            {failed.length > 0 && (
              <>
                <h3 className="mt-5 font-semibold"><T m={{ ja: "推定しない指標と、その理由", en: "Indicators with no estimate, and why" }} /></h3>
                <ul className="mt-1 space-y-2 text-xs leading-5">
                  {[...byReason.values()].map(({ text, names }) => (
                    <li key={text.ja}>
                      <span className="text-muted-foreground"><T m={{ ja: `${text.ja}：`, en: `${text.en[0]!.toUpperCase()}${text.en.slice(1)}: ` }} /></span>
                      {names.map((name, i) => <span key={name}>{i > 0 && <T m={{ ja: "、", en: "; " }} />}<L s={name} /></span>)}
                    </li>
                  ))}
                </ul>
              </>
            )}
            <h3 className="mt-5 font-semibold"><T m={{ ja: "読むときの注意", en: "How to read this" }} /></h3>
            <ul className="mt-1 list-disc space-y-1 pl-5 text-xs leading-5 text-muted-foreground">
              <li><T m={{ ja: "多くの会社と指標を調べているので、判定に通っても偶然のことがあります。年の順番を混ぜた検証では、通った組のおよそ8つに1つが偶然と見込まれました（2027年1月）。実際はもっと多い可能性があります。", en: "Many companies and indicators were tried, so some pass by chance: on shuffled years, about one in eight of those that pass was expected to (January 2027). The true share may be higher." }} /></li>
              <li><T m={{ ja: "景気のように、会社と指標の両方を同時に動かすものがあっても、ここでは分けられません。", en: "Something that moves both at once, such as the business cycle, cannot be told apart here." }} /></li>
              <li><T m={{ ja: "指標は改定された後の値です。その年に公表されていた値とは違うことがあります。", en: "The indicators are as later revised, not as first published in each year." }} /></li>
              <li><T m={{ ja: `判定は、①95%区間が0をまたがない、②どの1年を除いても同じ、③前半と後半で向きが同じ、④直近の年で自社の平均より外れが小さい、の4つです。モデルの版：${SENSITIVITY_MODEL}`, en: `The four tests: the 95% interval excludes zero; so it does with any one year left out; both halves point the same way; recent years are missed by less than with the company’s own average. Model version: ${SENSITIVITY_MODEL}` }} /></li>
            </ul>
          </>
        )}
      </div>
    </details>
  );
}
