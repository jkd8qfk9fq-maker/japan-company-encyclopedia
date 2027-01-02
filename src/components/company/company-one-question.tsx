"use client";

// A Client Component only for the one tap: choosing a band answers the question on the spot
// (JCE-245). The question itself is built on the server from printed figures
// (src/lib/company-one-question.ts); nothing about the reader is stored or sent — the answer
// counts as one named event, after consent (JCE-056), and only the first tap counts.
import { useRef, useState } from "react";
import { TrackedLink } from "@/components/analytics/tracked-link";
import { T } from "@/components/i18n/t";
import { F } from "@/components/i18n/figure";
import { figureEn } from "@/lib/figure-en";
import { trackEvent } from "@/lib/analytics/runtime";
import { ONE_QUESTION_BANDS, type CompanyOneQuestion as Question } from "@/lib/company-one-question";
import { formatYen } from "@/lib/utils/format";

export function CompanyOneQuestion({ question, labelsEn, hasPrediction = false }: { question: Question; /** The filing's line names in English, looked up on the server so the dictionary stays out of the bundle. */ labelsEn: { revenue: string; netIncome: string }; hasPrediction?: boolean }) {
  const [selected, setSelected] = useState<number | null>(null);
  const counted = useRef(false);
  const formulaEn = `${labelsEn.netIncome} ÷ ${labelsEn.revenue}`;
  const answered = selected !== null;
  const percent = `${question.percent.toFixed(1).replace("-", "−")}%`;

  const choose = (band: number) => {
    setSelected(band);
    if (!counted.current) {
      counted.current = true;
      trackEvent("company_quiz_answer");
    }
  };

  return (
    <div className="mt-5 rounded-lg border border-border p-4 md:p-5">
      <p className="text-xs font-semibold tracking-[0.12em] text-muted-foreground">
        <T m={{ ja: "学習 ／ まず1問", en: "Learn / One question first" }} />
      </p>
      <p className="mt-2 max-w-3xl text-sm leading-7">
        <span data-l="ja">
          {question.fiscalYear}の{question.revenueLabel}は<F s={formatYen(question.revenue)} />、{question.netIncomeLabel}は
          <F s={formatYen(question.netIncome)} />でした（有価証券報告書の印字値）。純利益率（{question.formula}、計算値）は、どの区分でしょう？
        </span>
        <span data-l="en">
          In {figureEn(question.fiscalYear)}, {labelsEn.revenue} was <F s={formatYen(question.revenue)} /> and {labelsEn.netIncome} was{" "}
          <F s={formatYen(question.netIncome)} /> (as printed in the securities report). Which band is the net margin ({formulaEn}, computed) in?
        </span>
      </p>
      <div role="group" aria-label="純利益率の区分" className="mt-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
        {ONE_QUESTION_BANDS.map((band, index) => {
          const isSelected = selected === index;
          const isCorrect = answered && index === question.correctBand;
          return (
            <button
              key={band.id}
              type="button"
              aria-pressed={isSelected}
              onClick={() => choose(index)}
              className={`min-h-11 rounded-md border px-3 py-2 text-sm transition-colors ${
                isCorrect
                  ? "border-foreground bg-foreground font-semibold text-background"
                  : isSelected
                    ? "border-foreground font-semibold"
                    : "border-border hover:border-foreground"
              }`}
            >
              <T m={{ ja: band.ja, en: band.en }} />
              {isCorrect ? (
                <>
                  {" "}
                  <T m={{ ja: "（正解）", en: "(correct)" }} />
                </>
              ) : null}
            </button>
          );
        })}
      </div>
      {answered ? (
        <div aria-live="polite" className="mt-3 max-w-3xl text-sm leading-7">
          <p>
            <span data-l="ja">
              {selected === question.correctBand ? "正解です。" : "答えは上の区分です。"}計算値：{question.formula} ＝ {percent}（{question.fiscalYear}）。
              区分は割合の区分であって、会社の優劣の判定ではありません。
            </span>
            <span data-l="en">
              {selected === question.correctBand ? "Correct. " : "The answer is the band marked above. "}Computed: {formulaEn} = {percent} (
              {figureEn(question.fiscalYear)}). The bands divide a ratio; they are not a judgment of the company.
            </span>
          </p>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">
            <span data-l="ja">出典：{question.sourceTitles.join("、")}（EDINET）</span>
            <span data-l="en">Source: {question.sourceTitles.join(", ")} (EDINET)</span>
          </p>
          {/* JCE-246 (roadmap 52): the answered question is the foot of the company page, so its one
              next step is the same company's prediction panel above — place a reading of the next
              filing now, and the disclosure that arrives is its answer check. Only when the panel
              exists on this page; otherwise the lessons stay the one destination (JCE-245). */}
          <p className="mt-2">
            {hasPrediction ? (
              <TrackedLink external={false} event="company_to_prediction" href="#prediction" className="inline-flex min-h-11 items-center font-medium underline underline-offset-4 hover:text-foreground">
                <T m={{ ja: "次の開示で答え合わせ：この会社の次の決算を予測する", en: "Check it at the next filing: predict this company's next earnings" }} />
              </TrackedLink>
            ) : (
              <TrackedLink external={false} event="company_to_learn" href="/learn" className="inline-flex min-h-11 items-center underline underline-offset-4 hover:text-foreground">
                <T m={{ ja: "有報の読み方を、レッスンで順に確かめる", en: "Work through reading securities reports in the lessons" }} />
              </TrackedLink>
            )}
          </p>
        </div>
      ) : null}
    </div>
  );
}
