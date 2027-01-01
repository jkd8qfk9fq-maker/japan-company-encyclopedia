/**
 * The figures of 「財務で探す」 that come from the full statements (JCE-393). No imports, like screening.ts: the browser
 * runs this. What each one is computed from is one line (`formula`), printed beside the picker, so a reader never has
 * to guess a definition. The values are made at build time by src/lib/screening-figures.ts.
 */
export type MoreFieldText = { label: string; short: string; unit: string; scale: number; missing: string; formula: string };
export type MoreGroup = "margin" | "return" | "cash" | "balance" | "change" | "shape";

export const MORE_GROUPS: Record<MoreGroup, { ja: string; en: string }> = {
  margin: { ja: "利益の構造", en: "Profit structure" },
  return: { ja: "資本の効率", en: "Returns on capital" },
  cash: { ja: "お金の出入りと投資", en: "Cash flow and investment" },
  balance: { ja: "支払いの余力と回転日数", en: "Obligations and turnover days" },
  change: { ja: "前の期からの変化", en: "Change from the previous year" },
  shape: { ja: "期間と構成", en: "Runs of years and make-up" },
};

const PCT = ["%", "%"] as const;
const POINT = ["ポイント", "points"] as const;
const TIMES = ["倍", "×"] as const;
const DAYS = ["日", "days"] as const;
const YEARS = ["期", "years"] as const;

type Spec = { group: MoreGroup; ja: [label: string, short: string, formula: string]; en: [label: string, short: string, formula: string]; unit: readonly [string, string]; yen?: true };

const SPECS = {
  grossMargin: { group: "margin", unit: PCT, ja: ["売上総利益率（粗利率）", "粗利率", "売上総利益 ÷ 売上高"], en: ["Gross margin", "Gross margin", "gross profit ÷ revenue"] },
  sgaRatio: { group: "margin", unit: PCT, ja: ["販管費率", "販管費率", "販売費及び一般管理費 ÷ 売上高"], en: ["SG&A ratio", "SG&A ratio", "SG&A expenses ÷ revenue"] },
  rdRatio: { group: "margin", unit: PCT, ja: ["研究開発費率", "研究開発費率", "研究開発費 ÷ 売上高"], en: ["R&D ratio", "R&D ratio", "R&D expenses ÷ revenue"] },
  costRatio: { group: "margin", unit: PCT, ja: ["売上原価率", "原価率", "売上原価 ÷ 売上高"], en: ["Cost of sales ratio", "Cost ratio", "cost of sales ÷ revenue"] },
  adRatio: { group: "margin", unit: PCT, ja: ["広告宣伝費率", "広告費率", "広告宣伝費（販管費の内訳に印字がある会社だけ） ÷ 売上高"], en: ["Advertising ratio", "Ad ratio", "advertising expenses (only where printed within SG&A) ÷ revenue"] },
  ebitdaMargin: { group: "margin", unit: PCT, ja: ["EBITDAマージン", "EBITDAマージン", "（営業利益 ＋ 減価償却費） ÷ 売上高"], en: ["EBITDA margin", "EBITDA margin", "(operating income + depreciation) ÷ revenue"] },
  taxRate: { group: "margin", unit: PCT, ja: ["税負担率", "税負担率", "法人税等 ÷ 税引前利益（プラスで、0〜100%のときだけ）"], en: ["Effective tax rate", "Tax rate", "income taxes ÷ pre-tax income (positive, and only between 0 and 100%)"] },
  saleGainShare: { group: "margin", unit: PCT, ja: ["税引前利益に対する資産の売却益", "売却益の比率", "（固定資産売却益 ＋ 投資有価証券売却益） ÷ 税引前利益（印字がある年だけ）"], en: ["Gains on asset sales to pre-tax income", "Sale gains share", "(gains on sales of fixed assets + investment securities) ÷ pre-tax income (only where printed)"] },
  exchangeGainShare: { group: "margin", unit: PCT, ja: ["税引前利益に対する為替差益", "為替差益の比率", "為替差益 ÷ 税引前利益（印字がある年だけ）"], en: ["Exchange gains to pre-tax income", "FX gains share", "foreign exchange gains ÷ pre-tax income (only where printed)"] },
  marginVsIndustry: { group: "margin", unit: POINT, ja: ["営業利益率と業界中央値の差", "業界中央値との差", "営業利益率 − 同じ主業種・同じ会計基準の会社の中央値（5社以上のとき）"], en: ["Operating margin less the industry median", "vs industry median", "operating margin − median of companies with the same main industry and accounting standard (five or more)"] },
  roe: { group: "return", unit: PCT, ja: ["自己資本利益率（ROE）", "ROE", "純利益 ÷ 自己資本の期首・期末平均"], en: ["Return on equity (ROE)", "ROE", "net income ÷ average shareholders’ equity"] },
  roa: { group: "return", unit: PCT, ja: ["総資産利益率（ROA）", "ROA", "純利益 ÷ 総資産の期首・期末平均"], en: ["Return on assets (ROA)", "ROA", "net income ÷ average total assets"] },
  roce: { group: "return", unit: PCT, ja: ["使用資本利益率（ROCE）", "ROCE", "営業利益 ÷（総資産 − 流動負債）の期首・期末平均"], en: ["Return on capital employed (ROCE)", "ROCE", "operating income ÷ average of (total assets − current liabilities)"] },
  roic: { group: "return", unit: PCT, ja: ["投下資本利益率（ROIC）", "ROIC", "営業利益 ×（1 − 法人税等 ÷ 税引前利益） ÷（純資産 ＋ 有利子負債）の期首・期末平均"], en: ["Return on invested capital (ROIC)", "ROIC", "operating income × (1 − income taxes ÷ pre-tax income) ÷ average of (net assets + interest-bearing debt)"] },
  investedCapitalTurnover: { group: "return", unit: TIMES, ja: ["投下資本回転率", "投下資本回転率", "売上高 ÷（純資産 ＋ 有利子負債）の期首・期末平均"], en: ["Invested capital turnover", "Invested capital turnover", "revenue ÷ average of (net assets + interest-bearing debt)"] },
  assetTurnover: { group: "return", unit: TIMES, ja: ["総資産回転率", "総資産回転率", "売上高 ÷ 総資産の期首・期末平均"], en: ["Total asset turnover", "Asset turnover", "revenue ÷ average total assets"] },
  equityMultiplier: { group: "return", unit: TIMES, ja: ["総資産 ÷ 自己資本（財務レバレッジ）", "財務レバレッジ", "総資産の期首・期末平均 ÷ 自己資本の期首・期末平均"], en: ["Total assets ÷ equity (financial leverage)", "Leverage", "average total assets ÷ average shareholders’ equity"] },
  freeCashFlow: { group: "cash", unit: ["億円", "¥ billion"], yen: true, ja: ["フリー・キャッシュ・フロー", "フリーCF", "営業CF ＋ 投資CF"], en: ["Free cash flow", "Free CF", "operating CF + investing CF"] },
  fcfMargin: { group: "cash", unit: PCT, ja: ["フリー・キャッシュ・フロー比率", "フリーCF比率", "（営業CF ＋ 投資CF） ÷ 売上高"], en: ["Free cash flow margin", "FCF margin", "(operating CF + investing CF) ÷ revenue"] },
  cashToIncome: { group: "cash", unit: TIMES, ja: ["営業CF ÷ 純利益", "営業CF÷純利益", "営業CF ÷ 純利益（純利益がプラスの年だけ）"], en: ["Operating CF ÷ net income", "CF ÷ net income", "operating CF ÷ net income (profitable years only)"] },
  capexRatio: { group: "cash", unit: PCT, ja: ["設備投資の売上高比", "設備投資比率", "固定資産の取得による支出 ÷ 売上高"], en: ["Capital expenditure to revenue", "Capex ratio", "purchases of fixed assets ÷ revenue"] },
  capexToDepreciation: { group: "cash", unit: TIMES, ja: ["設備投資 ÷ 減価償却費", "設備投資÷償却費", "固定資産の取得による支出 ÷ キャッシュ・フロー計算書の減価償却費"], en: ["Capital expenditure ÷ depreciation", "Capex ÷ depreciation", "purchases of fixed assets ÷ depreciation in the cash flow statement"] },
  freeCash5y: { group: "cash", unit: ["億円", "¥ billion"], yen: true, ja: ["フリーCFの5年累計", "フリーCF 5年累計", "直近5年の（営業CF ＋ 投資CF）の合計"], en: ["Free cash flow, five-year total", "Free CF 5y", "sum of (operating CF + investing CF) over the latest five years"] },
  currentRatio: { group: "balance", unit: PCT, ja: ["流動比率", "流動比率", "流動資産 ÷ 流動負債"], en: ["Current ratio", "Current ratio", "current assets ÷ current liabilities"] },
  quickRatio: { group: "balance", unit: PCT, ja: ["当座比率", "当座比率", "（現金及び預金 ＋ 売上債権） ÷ 流動負債（日本基準の会社だけ）"], en: ["Quick ratio", "Quick ratio", "(cash and deposits + trade receivables) ÷ current liabilities (J-GAAP companies only)"] },
  interestBearingDebt: { group: "balance", unit: ["億円", "¥ billion"], yen: true, ja: ["有利子負債", "有利子負債", "借入金等明細表の合計 ＋ 社債明細表の合計（期末。リース債務を含む）"], en: ["Interest-bearing debt", "Debt", "total of the schedule of borrowings + total of the schedule of bonds (year-end; leases included)"] },
  netDebt: { group: "balance", unit: ["億円", "¥ billion"], yen: true, ja: ["純有利子負債（マイナスは現金及び預金のほうが多い）", "純有利子負債", "有利子負債 − 現金及び預金（期末）"], en: ["Net debt (below zero: more cash than debt)", "Net debt", "interest-bearing debt − cash and deposits (year-end)"] },
  netDebtToEquity: { group: "balance", unit: TIMES, ja: ["ネットD/Eレシオ（マイナスは現金及び預金のほうが多い）", "ネットD/E", "（有利子負債 − 現金及び預金） ÷ 自己資本（期末。自己資本がプラスのときだけ）"], en: ["Net debt ÷ equity (below zero: more cash than debt)", "Net D/E", "(interest-bearing debt − cash and deposits) ÷ shareholders’ equity (year-end; only where equity is positive)"] },
  debtToEbitda: { group: "balance", unit: TIMES, ja: ["有利子負債 ÷ EBITDA", "有利子負債÷EBITDA", "有利子負債（期末） ÷（営業利益 ＋ 減価償却費）"], en: ["Debt ÷ EBITDA", "Debt ÷ EBITDA", "interest-bearing debt (year-end) ÷ (operating income + depreciation)"] },
  borrowingCost: { group: "balance", unit: PCT, ja: ["有利子負債に対する支払利息", "支払利息の率", "支払利息 ÷ 有利子負債の期首・期末平均（20%以下のときだけ）"], en: ["Interest expense to debt", "Interest rate paid", "interest expense ÷ average interest-bearing debt (only where 20% or less)"] },
  borrowingCostAfterTax: { group: "balance", unit: PCT, ja: ["負債コスト（税引後）", "負債コスト", "支払利息 ÷ 有利子負債の期首・期末平均 ×（1 − 法人税等 ÷ 税引前利益）（利率が20%以下、税の割合が0〜50%のときだけ）"], en: ["Cost of debt after tax", "Cost of debt", "interest expense ÷ average interest-bearing debt × (1 − income taxes ÷ pre-tax income) (only where the rate is 20% or less and the tax share 0–50%)"] },
  liabilitiesToEquity: { group: "balance", unit: TIMES, ja: ["負債 ÷ 自己資本", "負債÷自己資本", "負債合計 ÷ 自己資本（期末）"], en: ["Liabilities ÷ equity", "Liabilities ÷ equity", "total liabilities ÷ shareholders’ equity (year-end)"] },
  goodwillToNetAssets: { group: "balance", unit: PCT, ja: ["のれん ÷ 純資産", "のれん÷純資産", "のれん ÷ 純資産（期末。のれんの行がある会社だけ）"], en: ["Goodwill ÷ net assets", "Goodwill ÷ net assets", "goodwill ÷ net assets (year-end; only where goodwill is printed)"] },
  receivableDays: { group: "balance", unit: DAYS, ja: ["売上債権の回転日数", "売上債権日数", "売上債権（期末） ÷ 売上高 × 365"], en: ["Receivable days", "Receivable days", "trade receivables (year-end) ÷ revenue × 365"] },
  inventoryDays: { group: "balance", unit: DAYS, ja: ["棚卸資産の回転日数", "棚卸資産日数", "棚卸資産（期末） ÷ 売上原価 × 365"], en: ["Inventory days", "Inventory days", "inventories (year-end) ÷ cost of sales × 365"] },
  cashCycle: { group: "balance", unit: DAYS, ja: ["現金化までの日数（CCC）", "CCC", "売上債権日数 ＋ 棚卸資産日数 − 仕入債務日数"], en: ["Cash conversion cycle (CCC)", "CCC", "receivable days + inventory days − payable days"] },
  workingCapitalRatio: { group: "balance", unit: PCT, ja: ["売上高に対する運転資本", "運転資本比率", "（売上債権 ＋ 棚卸資産 − 仕入債務） ÷ 売上高"], en: ["Working capital to revenue", "Working capital ratio", "(trade receivables + inventories − trade payables) ÷ revenue"] },
  revenueChange: { group: "change", unit: PCT, ja: ["売上高の前期比", "売上高の前期比", "当期 ÷ 前期 − 1（同じ会計基準・行の名前・範囲のとき）"], en: ["Revenue, year on year", "Revenue YoY", "this year ÷ last year − 1 (same standard, line and scope)"] },
  revenueAcceleration: { group: "change", unit: POINT, ja: ["売上高の前期比の変化（加速）", "伸びの加速", "当期の前期比 − 1年前の前期比"], en: ["Change in revenue growth (acceleration)", "Acceleration", "this year’s growth − the growth a year earlier"] },
  operatingIncomeChange: { group: "change", unit: PCT, ja: ["営業利益の前期比", "営業利益の前期比", "当期 ÷ 前期 − 1（前期がプラスのとき）"], en: ["Operating income, year on year", "Op. income YoY", "this year ÷ last year − 1 (where last year was positive)"] },
  marginChange: { group: "change", unit: POINT, ja: ["営業利益率の変化", "営業利益率の変化", "当期の営業利益率 − 前期の営業利益率"], en: ["Change in operating margin", "Op. margin change", "this year’s operating margin − last year’s"] },
  operatingCashChange: { group: "change", unit: ["億円", "¥ billion"], yen: true, ja: ["営業CFの増減額", "営業CFの増減", "当期の営業CF − 前期の営業CF"], en: ["Change in operating cash flow", "Operating CF change", "this year’s operating CF − last year’s"] },
  receivablesGap: { group: "change", unit: POINT, ja: ["売上債権の伸び − 売上高の伸び", "売上債権の伸び超過", "売上債権の前期比 − 売上高の前期比"], en: ["Receivables growth less revenue growth", "Receivables gap", "receivables growth − revenue growth"] },
  inventoryGap: { group: "change", unit: POINT, ja: ["棚卸資産の伸び − 売上高の伸び", "棚卸資産の伸び超過", "棚卸資産の前期比 − 売上高の前期比"], en: ["Inventory growth less revenue growth", "Inventory gap", "inventory growth − revenue growth"] },
  employeeGap: { group: "change", unit: POINT, ja: ["売上高の伸び − 従業員数の伸び", "人員増を超える伸び", "売上高の前期比 − 従業員数（連結）の前期比"], en: ["Revenue growth less headcount growth", "Growth beyond headcount", "revenue growth − growth in employees (consolidated)"] },
  revenueCagr3: { group: "shape", unit: PCT, ja: ["売上高の年平均成長率（3年）", "CAGR 3年", "（最新期 ÷ 3年前）の3乗根 − 1"], en: ["Revenue CAGR (3 years)", "CAGR 3y", "cube root of (latest ÷ three years earlier) − 1"] },
  revenueCagr10: { group: "shape", unit: PCT, ja: ["売上高の年平均成長率（10年）", "CAGR 10年", "（最新期 ÷ 10年前）の10乗根 − 1"], en: ["Revenue CAGR (10 years)", "CAGR 10y", "tenth root of (latest ÷ ten years earlier) − 1"] },
  marginSpread10: { group: "shape", unit: POINT, ja: ["純利益率のばらつき（10年の標準偏差）", "利益率のばらつき", "直近10年の純利益率の標準偏差"], en: ["Spread of net margin (10-year standard deviation)", "Margin spread", "standard deviation of net margin over the latest ten years"] },
  marginVsOwn10: { group: "shape", unit: POINT, ja: ["純利益率と、自社の10年平均との差", "自社平均との差", "最新期の純利益率 − 直近10年の平均"], en: ["Net margin less its own 10-year average", "vs own average", "latest net margin − its average over the latest ten years"] },
  largestFall10: { group: "shape", unit: PCT, ja: ["10年で最も大きかった減収", "最大の減収", "直近10年の売上高の前期比のうち、最も小さい値"], en: ["Largest fall in revenue in ten years", "Largest fall", "lowest year-on-year change in revenue over the latest ten years"] },
  operatingProfitYears: { group: "shape", unit: YEARS, ja: ["営業黒字が続く期数（掲載している財務諸表の範囲）", "営業黒字の期数", "最新期から数えた、営業利益がプラスの期の数（最大6期）"], en: ["Years in a row with operating profit (within the statements held)", "Op. profit years", "years back from the latest with positive operating income (up to six)"] },
  freeCashYears: { group: "shape", unit: YEARS, ja: ["フリーCFのプラスが続く期数（掲載している財務諸表の範囲）", "フリーCF黒字の期数", "最新期から数えた、営業CF＋投資CFがプラスの期の数（最大6期）"], en: ["Years in a row with positive free cash flow (within the statements held)", "Positive FCF years", "years back from the latest with operating + investing CF above zero (up to six)"] },
  largestSegment: { group: "shape", unit: PCT, ja: ["最大の事業の売上構成比", "最大事業の比率", "最も大きい事業の売上 ÷ 事業別の売上の合計"], en: ["Largest segment’s share of revenue", "Largest segment", "largest segment’s revenue ÷ total of the segments"] },
  segmentConcentration: { group: "shape", unit: ["点", "points"], ja: ["事業の集中度（HHI、最大10,000）", "事業の集中度", "事業ごとの構成比（%）の2乗の合計"], en: ["Business concentration (HHI, up to 10,000)", "Segment HHI", "sum of the squared shares (%) of the segments"] },
  closingMonth: { group: "shape", unit: ["月", "(month)"], ja: ["決算月", "決算月", "最新期の末日の月"], en: ["Closing month of the fiscal year", "Closing month", "month in which the latest year ends"] },
} satisfies Record<string, Spec>;

export type MoreFieldId = keyof typeof SPECS;
export const MORE_FIELD_IDS = Object.keys(SPECS) as MoreFieldId[];

const textsIn = (en: boolean): Record<MoreFieldId, MoreFieldText> =>
  Object.fromEntries(
    MORE_FIELD_IDS.map((id) => {
      const s: Spec = SPECS[id];
      const [label, short, formula] = en ? s.en : s.ja;
      return [id, {
        label, short, formula, unit: s.unit[en ? 1 : 0], scale: s.yen ? (en ? 1e9 : 1e8) : 1,
        missing: en ? `not computed unless every line of “${formula}” is printed and comparable` : `「${formula}」の材料がそろわない`,
      }];
    }),
  ) as Record<MoreFieldId, MoreFieldText>;

export const MORE_FIELDS = textsIn(false);
export const MORE_FIELDS_EN = textsIn(true);
export const groupOf = (id: MoreFieldId): MoreGroup => SPECS[id].group;
export const isYen = (id: MoreFieldId): boolean => (SPECS[id] as Spec).yen === true;
