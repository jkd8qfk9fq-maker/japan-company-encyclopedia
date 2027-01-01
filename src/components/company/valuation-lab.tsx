"use client";

// A Client Component: the assumptions are the reader's own, the arithmetic runs here, and what is typed stays in this browser (JCE-472).

import { F } from "@/components/i18n/figure";
import { T } from "@/components/i18n/t";
import { useLocalStore } from "@/hooks/use-local-store";
import { clearAssumptions, typeAssumption, valuationsStore } from "@/lib/storage/stores";
import { formatMillionYen, formatYen } from "@/lib/utils/format";
import { CASES, readPercent, valuation, VALUATION_MODEL, weightedCost, type AssumptionKey, type Assumptions, type Case, type Refusal, type Valuation, type ValuationBasis } from "@/lib/valuation";

type Text = { ja: string; en: string };
const CASE_NAMES: Record<Case, Text> = { high: { ja: "強気", en: "High" }, base: { ja: "基本", en: "Base" }, low: { ja: "弱気", en: "Low" } };
const CASE_ORIGIN: Record<Case, Text> = { high: { ja: "過去の最大", en: "past highest" }, base: { ja: "過去の平均", en: "past average" }, low: { ja: "過去の最小", en: "past lowest" } };
const NAMES: Record<AssumptionKey, Text> = {
  growth: { ja: "売上高の伸び", en: "Revenue growth" },
  margin: { ja: "営業利益率", en: "Operating margin" },
  tax: { ja: "税負担率", en: "Tax rate" },
  depreciation: { ja: "減価償却費 ÷ 売上高", en: "Depreciation ÷ revenue" },
  capex: { ja: "設備投資 ÷ 売上高", en: "Capital expenditure ÷ revenue" },
  workingCapital: { ja: "運転資本 ÷ 売上高", en: "Working capital ÷ revenue" },
  discount: { ja: "割引率（WACC）", en: "Discount rate (WACC)" },
  terminal: { ja: "永続成長率", en: "Terminal growth rate" },
};
const COMMON = ["tax", "depreciation", "capex", "workingCapital"] as const;
const STEPS = [-0.01, -0.005, 0, 0.005, 0.01];

const shown = (v: number | null) => (v === null ? "" : (v * 100).toFixed(1));
const percent = (v: number) => `${v < 0 ? "−" : ""}${Math.abs(v * 100).toFixed(1)}%`;

const reasonOf = (r: Refusal): Text => {
  if ("missing" in r) return { ja: `算出不可：${r.missing.map((k) => NAMES[k].ja).join("、")}が入っていません。`, en: `Cannot be computed: ${r.missing.map((k) => NAMES[k].en).join(", ")} is blank.` };
  return r.refused === "rate"
    ? { ja: "算出不可：割引率は0%より高く、永続成長率よりも高い必要があります。", en: "Cannot be computed: the discount rate has to be above zero and above the terminal growth rate." }
    : { ja: "算出不可：6年目以降のフリー・キャッシュ・フローが0以下になる前提です。", en: "Cannot be computed: under these assumptions free cash flow after the fifth year is zero or less." };
};

function Field({ id, label, note, value, onChange }: { id: string; label: Text; note?: Text; value: string; onChange: (text: string) => void }) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm"><T m={label} /></label>
      <span className="mt-1 flex items-center gap-1.5">
        <input id={id} value={value} onChange={(e) => onChange(e.target.value)} inputMode="text" autoComplete="off" maxLength={12} className="figures min-h-11 w-24 rounded-md border border-border bg-background px-2.5 text-right text-base" />
        <span className="text-sm text-muted-foreground">%</span>
      </span>
      {note && <span className="mt-1 block text-xs leading-5 text-muted-foreground"><T m={note} /></span>}
    </div>
  );
}

const cell = "px-3 py-2.5 text-right whitespace-nowrap figures";
const head = "min-w-[8.5rem] px-3 py-2.5 text-left font-medium";
const OWN: Text = { ja: "あなたの値", en: "your value" };

export function ValuationLab({ companyId, basis, openFolds = false }: { companyId: string; basis: ValuationBasis; /** The print page shows every fold open (JCE-135). */ openFolds?: boolean }) {
  const typed = useLocalStore(valuationsStore)[companyId] ?? {};
  // What is computed is what is shown: a starting point rounded on screen is rounded in the arithmetic too.
  const initial: Record<string, string> = {
    ...Object.fromEntries(CASES.flatMap((c) => [[`growth-${c}`, shown(basis.growth[c])], [`margin-${c}`, shown(basis.margin[c])]])),
    tax: shown(basis.tax), depreciation: shown(basis.depreciation), capex: shown(basis.capex), workingCapital: shown(basis.workingCapital), "debt-cost": shown(basis.debtCost),
  };
  const text = (key: string) => typed[key] ?? initial[key] ?? "";
  const set = (key: string) => (value: string) => typeAssumption(companyId, key, value === initial[key] ? null : value);
  const number = (key: string) => readPercent(text(key));
  const assumptions = (c: Case): Assumptions => ({
    growth: number(`growth-${c}`), margin: number(`margin-${c}`), tax: number("tax"), depreciation: number("depreciation"), capex: number("capex"),
    workingCapital: number("workingCapital"), discount: number("discount"), terminal: number("terminal"),
  });
  const results = CASES.map((c) => ({ c, result: valuation(basis.revenue, assumptions(c)) }));
  const base = results.find((r) => r.c === "base")!.result;
  const any = results.some((r) => "value" in r.result);
  const [discount, terminal] = [number("discount"), number("terminal")];
  const cost = weightedCost(number("equity-cost"), number("equity-share"), number("debt-cost"));
  const id = (key: string) => `valuation-${key}`;
  const field = (key: string, label: Text, note?: Text) => <Field key={key} id={id(key)} label={label} note={note} value={text(key)} onChange={set(key)} />;

  return (
    <div className="space-y-8">
      <p className="rounded-lg border border-border bg-card px-4 py-3 text-sm leading-6">
        <T m={{
          ja: "あなたの前提による試算です。この会社の価値についての見解でも、これからの予想でもありません。市場での値段、1株当たりの価値、割安かどうかは出しません。入れた数字はこのブラウザにだけ保存され、送信されません。",
          en: "An estimate under your own assumptions. It is not a view on what this company is worth, nor a forecast, and it gives no share price, per-share value or comparison with the market. What you type stays in this browser and is not sent.",
        }} />
      </p>

      <section aria-labelledby={id("own")}>
        <h3 id={id("own")} className="font-serif text-base font-semibold"><T m={{ ja: "1. あなたが決める前提", en: "1. Assumptions only you can set" }} /></h3>
        <p className="mt-1 max-w-3xl text-sm leading-6 text-muted-foreground"><T m={{ ja: "有価証券報告書からは決まらないので、初めは空欄です。", en: "No filing decides these, so they start blank." }} /></p>
        <div className="mt-3 flex flex-wrap gap-x-8 gap-y-4">
          {field("discount", NAMES.discount)}
          {field("terminal", NAMES.terminal, { ja: "6年目からずっと続く伸び", en: "growth for ever from the sixth year" })}
        </div>
        <details open={openFolds || undefined} className="mt-4 rounded-lg border border-border print:hidden">
          <summary className="flex min-h-11 cursor-pointer items-center px-4 py-2 text-sm font-medium"><T m={{ ja: "割引率を、株主資本と負債のコストから計算する", en: "Work out the discount rate from the cost of equity and debt" }} /></summary>
          <div className="border-t border-border px-4 py-4">
            <div className="flex flex-wrap gap-x-8 gap-y-4">
              {field("equity-cost", { ja: "株主資本コスト", en: "Cost of equity" })}
              {field("equity-share", { ja: "株主資本の比率", en: "Share of equity" })}
              {field("debt-cost", { ja: "負債コスト（税引後）", en: "Cost of debt after tax" }, basis.debtCost === null ? undefined : { ja: `初期値は${basis.fiscalYear}の計算値`, en: "starts at the figure computed from the latest filing" })}
            </div>
            <p className="mt-3 text-sm leading-6">
              {cost === null
                ? <T m={{ ja: "3つとも入れると計算します。式：株主資本コスト × 比率 ＋ 負債コスト ×（1 − 比率）", en: "Fill in all three. Formula: cost of equity × share + cost of debt × (1 − share)" }} />
                : <><T m={{ ja: "加重平均：", en: "Weighted average: " }} /><span className="figures font-semibold">{percent(cost)}</span>
                    <button type="button" onClick={() => set("discount")(shown(cost))} className="ml-3 min-h-11 rounded-full border border-border px-4 text-sm hover:border-foreground"><T m={{ ja: "割引率に入れる", en: "Use as the discount rate" }} /></button></>}
            </p>
          </div>
        </details>
      </section>

      <section aria-labelledby={id("company")}>
        <h3 id={id("company")} className="font-serif text-base font-semibold"><T m={{ ja: "2. 会社の過去の数字から置いた前提（変えられます）", en: "2. Assumptions set from the company’s past figures (you can change them)" }} /></h3>
        <p className="mt-1 max-w-3xl text-sm leading-6 text-muted-foreground">
          <T m={{
            ja: `${basis.years[0]!.fiscalYear}〜${basis.fiscalYear}の5期の最大・平均・最小です（伸びは4回分）。同じ値が5年続くと置いた計算で、起こりやすさを表すものではありません。`,
            en: "The highest, average and lowest of the latest five fiscal years (four changes for growth). Each is held for five years; none says how likely it is.",
          }} />
        </p>
        <div className="mt-3 overflow-x-auto">
          <table className="text-sm">
            <thead><tr><th className="sr-only"><T m={{ ja: "前提", en: "Assumption" }} /></th>{CASES.map((c) => <th key={c} className="px-1.5 pb-1 text-left font-medium"><T m={CASE_NAMES[c]} /><span className="block text-xs font-normal text-muted-foreground"><T m={typed[`growth-${c}`] !== undefined || typed[`margin-${c}`] !== undefined ? OWN : CASE_ORIGIN[c]} /></span></th>)}</tr></thead>
            <tbody>
              {(["growth", "margin"] as const).map((k) => (
                <tr key={k}>
                  <th scope="row" className="w-20 pr-2 text-left text-xs leading-5 font-normal md:w-40 md:text-sm"><T m={NAMES[k]} /> (%)</th>
                  {CASES.map((c) => (
                    <td key={c} className="px-1.5 py-1.5">
                      <label className="sr-only" htmlFor={id(`${k}-${c}`)}><T m={{ ja: `${NAMES[k].ja}（${CASE_NAMES[c].ja}）`, en: `${NAMES[k].en} (${CASE_NAMES[c].en})` }} /></label>
                      <input id={id(`${k}-${c}`)} value={text(`${k}-${c}`)} onChange={(e) => set(`${k}-${c}`)(e.target.value)} autoComplete="off" maxLength={12} className="figures min-h-11 w-[4.5rem] rounded-md border border-border bg-background px-2 text-right text-base md:w-24" />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-4 grid break-inside-avoid grid-cols-2 gap-x-6 gap-y-4 md:grid-cols-4">
          {COMMON.map((k) => field(k, NAMES[k], typed[k] !== undefined ? OWN : basis[k] === null
            ? k === "tax" ? { ja: "ふつうの年が3期に足りず空欄", en: "blank: fewer than three ordinary years" } : { ja: "有報の行から読み取れず空欄", en: "blank: not readable from the filing’s rows" }
            : k === "workingCapital" ? { ja: `${basis.fiscalYear}の値`, en: "latest fiscal year" } : { ja: "5期の平均", en: "five-year average" }))}
        </div>
        {Object.keys(typed).length > 0 && (
          <button type="button" onClick={() => clearAssumptions(companyId)} className="mt-4 min-h-11 rounded-full border border-border px-4 text-sm hover:border-foreground print:hidden"><T m={{ ja: "すべて初めの値に戻す", en: "Put everything back" }} /></button>
        )}
      </section>

      <section aria-labelledby={id("result")} aria-live="polite">
        <h3 id={id("result")} className="font-serif text-base font-semibold"><T m={{ ja: "3. 事業価値の試算", en: "3. Estimated value of the business" }} /></h3>
        {any ? (
          <>
            <div className="mt-3 grid gap-3 md:grid-cols-3">
              {results.map(({ c, result }) => (
                <div key={c} className="rounded-xl border border-border bg-card px-4 py-3.5">
                  <p className="text-sm font-medium"><T m={CASE_NAMES[c]} /><span className="ml-2 rounded border border-border px-1.5 text-xs font-normal text-muted-foreground"><T m={{ ja: "試算", en: "Estimate" }} /></span></p>
                  {"value" in result ? (
                    <>
                      <p className="figures mt-1 text-xl font-semibold"><F s={formatYen(result.value)} /></p>
                      <p className="mt-1 text-xs leading-5 text-muted-foreground"><T m={{ ja: `売上高の伸びが毎年${percent(number(`growth-${c}`)!)}、営業利益率が${percent(number(`margin-${c}`)!)}の前提`, en: `with revenue growth of ${percent(number(`growth-${c}`)!)} every year and an operating margin of ${percent(number(`margin-${c}`)!)}` }} /></p>
                      <dl className="figures mt-2 space-y-0.5 text-xs leading-5 text-muted-foreground">
                        <div className="flex justify-between gap-3"><dt><T m={{ ja: "5年分の現在価値", en: "First five years" }} /></dt><dd><F s={formatYen(result.explicit)} /></dd></div>
                        <div className="flex justify-between gap-3"><dt><T m={{ ja: "6年目以降（永続価値）", en: "Sixth year onwards" }} /></dt><dd><F s={formatYen(result.terminal)} /></dd></div>
                        {result.value > 0 && <div className="flex justify-between gap-3"><dt><T m={{ ja: "永続価値の割合", en: "Share of the latter" }} /></dt><dd>{percent(result.terminal / result.value)}</dd></div>}
                      </dl>
                    </>
                  ) : <p className="mt-2 text-sm leading-6 text-muted-foreground"><T m={reasonOf(result)} /></p>}
                </div>
              ))}
            </div>
            <p className="mt-3 max-w-3xl text-xs leading-5 text-muted-foreground"><T m={{ ja: "事業価値は、事業が生むお金の現在価値の合計で、借入金を引く前の金額です。永続価値の割合が大きいほど、結果は割引率と永続成長率の置き方で決まります。", en: "The value of the business is the present value of the cash it generates, before debt is taken off. The larger the share from the sixth year onwards, the more the result rests on the discount rate and the terminal growth rate." }} /></p>
            {basis.roic !== null && discount !== null && (
              <p className="mt-3 text-sm leading-6"><T m={{ ja: `ROIC − 割引率：${percent(basis.roic)}（${basis.fiscalYear}の計算値）− ${percent(discount)} ＝ `, en: `ROIC − discount rate: ${percent(basis.roic)} (computed, latest fiscal year) − ${percent(discount)} = ` }} /><span className="figures font-semibold"><T m={{ ja: `${percent(basis.roic - discount).replace("%", "")}ポイント`, en: `${percent(basis.roic - discount).replace("%", "")} points` }} /></span></p>
            )}
            {"value" in base && discount !== null && terminal !== null && <Detail base={base} at={(d, g) => valuation(basis.revenue, { ...assumptions("base"), discount: d, terminal: g })} discount={discount} terminal={terminal} />}
          </>
        ) : (
          <p className="mt-3 text-sm leading-6"><T m={reasonOf(base as Refusal)} /></p>
        )}
        <p className="mt-4 max-w-3xl text-xs leading-5 text-muted-foreground">
          <T m={{
            ja: `式：フリー・キャッシュ・フロー ＝ 営業利益 ×（1 − 税負担率）＋ 減価償却費 − 設備投資 − 売上高の増加分 × 運転資本の比率。${basis.fiscalYear}の売上高 ${formatYen(basis.revenue)}から5年分を計算し、年末にまとめて入るものとして割り引きます。6年目以降は永続成長率で伸びる年のフリー・キャッシュ・フロー ÷（割引率 − 永続成長率）。計算のもとの数値は有価証券報告書の印字値です（出典は末尾の章）。モデルの版：${VALUATION_MODEL}`,
            en: `Formula: free cash flow = operating profit × (1 − tax rate) + depreciation − capital expenditure − increase in revenue × working capital ratio. Five years are computed from the latest printed revenue and discounted from each year’s end. From the sixth year: that year’s free cash flow at the terminal growth rate ÷ (discount rate − terminal growth rate). The underlying figures are those printed in the annual securities reports (sources in the final chapter). Model version: ${VALUATION_MODEL}`,
          }} />
        </p>
      </section>
    </div>
  );
}

function Detail({ base, at, discount, terminal }: { base: Valuation; at: (discount: number, terminal: number) => Valuation | Refusal; discount: number; terminal: number }) {
  const rows: { label: Text; read: (y: Valuation["years"][number]) => number }[] = [
    { label: { ja: "売上高", en: "Revenue" }, read: (y) => y.revenue },
    { label: { ja: "営業利益", en: "Operating profit" }, read: (y) => y.operatingProfit },
    { label: { ja: "税引後の営業利益", en: "After tax" }, read: (y) => y.afterTax },
    { label: { ja: "減価償却費（足す）", en: "Depreciation (added)" }, read: (y) => y.depreciation },
    { label: { ja: "設備投資（引く）", en: "Capital expenditure (deducted)" }, read: (y) => -y.capex },
    { label: { ja: "運転資本の増加（引く）", en: "Increase in working capital (deducted)" }, read: (y) => -y.workingCapital },
    { label: { ja: "フリー・キャッシュ・フロー", en: "Free cash flow" }, read: (y) => y.cashFlow },
    { label: { ja: "現在価値", en: "Present value" }, read: (y) => y.present },
  ];
  return (
    <>
      <h4 className="mt-6 text-sm font-semibold"><T m={{ ja: "割引率と永続成長率を動かしたとき（基本の前提）", en: "With other discount and terminal growth rates (base case)" }} /></h4>
      <div className="mt-2 overflow-x-auto rounded-lg border border-border" tabIndex={0} role="group">
        <table className="w-full text-sm">
          <thead className="border-b border-border"><tr><th className={head}><T m={{ ja: "割引率 ＼ 永続成長率", en: "Discount ＼ growth" }} /></th>{STEPS.map((s) => <th key={s} className={`${cell} font-medium`}>{percent(terminal + s)}</th>)}</tr></thead>
          <tbody className="divide-y divide-border">
            {STEPS.map((d) => (
              <tr key={d}>
                <th scope="row" className={`${head} figures`}>{percent(discount + d)}</th>
                {STEPS.map((g) => {
                  const r = at(discount + d, terminal + g);
                  return <td key={g} className={`${cell} ${d === 0 && g === 0 ? "font-semibold underline underline-offset-4" : ""}`}>{"value" in r ? <F s={formatYen(r.value)} /> : <T m={{ ja: "算出不可", en: "n/a" }} />}</td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h4 className="mt-6 text-sm font-semibold"><T m={{ ja: "年ごとの計算（基本の前提、百万円）", en: "Year by year (base case, million yen)" }} /></h4>
      <div className="mt-2 overflow-x-auto rounded-lg border border-border" tabIndex={0} role="group">
        <table className="w-full text-sm">
          <thead className="border-b border-border"><tr><th className={head}><span className="sr-only"><T m={{ ja: "項目", en: "Item" }} /></span></th>{base.years.map((_, i) => <th key={i} className={`${cell} font-medium`}><T m={{ ja: `${i + 1}年目`, en: `Year ${i + 1}` }} /></th>)}</tr></thead>
          <tbody className="divide-y divide-border">
            {rows.map(({ label, read }) => <tr key={label.ja}><th scope="row" className={`${head} font-normal`}><T m={label} /></th>{base.years.map((y, i) => <td key={i} className={cell}>{formatMillionYen(read(y))}</td>)}</tr>)}
          </tbody>
        </table>
      </div>
    </>
  );
}
