/**
 * Convert the extracted statement-items dataset into the registration layer (JCE-327 仮,
 * registration preparation — NOT yet registered into src/data, no display).
 *
 *   node scripts/research/register-statement-items.mjs --input <dataset companies dir> \
 *     --output <output dir> [--generated-at YYYY-MM-DD] [--force] [--companies-dir <dir>]
 *
 * The input is the extraction output of statement-items.mjs (one `<company-id>.json` per company).
 * Nothing is recomputed or filled in: every amount is copied as extracted (printed values only,
 * components separate, no total built — a balance-sheet total is the printed 合計 row), and each period keeps its provenance — docId, 提出日, column,
 * 会計基準, 連結/単体, the overlap gate it passed — plus the source class `edinet-filing`, the
 * verified-filing class kept apart from 企業公表 / 公式サイト記載 layers. The dataset's identity
 * fields (code, name, industries) and its holds are not carried into the layer.
 *
 * Only released companies are converted. "Released" mirrors `isReleased` in src/lib/release.ts
 * exactly — `published`, or `needs-attention` on the JCE-057/JCE-212 lists, or `figures-only` on
 * the JCE-211 list — read from the committed lists, so an unreleased company cannot slip into the
 * layer. Excluded companies are named in the report with their reason, not silently dropped.
 *
 * Cross-check: where the registered entry's `financialStatements` (JCE-092) carries the same
 * period and the same role as a single line (for a cash-flow role, a line of the same printed name too —
 * CROSSCHECK_CF_ROLE_MAP), and this layer has a single item of that role, the
 * two printed values must agree. A 百万円-rounding difference is recorded and the item kept (both
 * sides are printed; the registered side is the rounded one). Any other disagreement holds the
 * item out of the converted layer and records it in `crosscheck-holds.json` — the registered value
 * is never overwritten, and the disagreement is never silently resolved either way.
 *
 * Output is sharded like business-detail (JCE-304) / shareholders (JCE-326):
 * `statement-items-<n>.json`, each shard packed under the GitHub connector's push limit (413) at
 * roughly 1.9MB, companies sorted by id so a re-run over the same input is byte-identical
 * (idempotent). Existing shards are not overwritten without --force; a re-run that shrinks the
 * shard count removes the stale shards. Writing into src/data is refused: 本登録 is a separate
 * decision taken when the serial queue reaches this track, after re-running the extractor against
 * the then-current registered data. No network.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve, sep } from "node:path";

/** The source class every converted period carries: read from the 有価証券報告書 itself (EDINET). */
export const SOURCE_CLASS = "edinet-filing";

/** Shard byte budget: under the ~2MB push-files ceiling with margin for the shard wrapper. */
export const SHARD_MAX_BYTES = 1_900_000;

export const SOURCE_NOTE =
  "有価証券報告書（EDINET）の財務諸表に印字された損益計算書の各行（売上原価・売上総利益・販売費及び一般管理費・営業利益・営業外収益・営業外費用・経常利益・特別利益・特別損失・税引前利益・法人税等）と研究開発費の注記、有利子負債の構成要素・運転資本の構成要素（売掛金・棚卸資産・買掛金・契約負債）、貸借対照表の合計行（現金及び預金・流動資産合計・有形固定資産合計・無形固定資産合計・投資その他の資産合計・固定資産合計・流動負債合計・固定負債合計・負債合計・株主資本合計・その他の包括利益累計額合計（連結のみ）・非支配株主持分・純資産合計）。印字値のみで、合計・差引は作らない。貸借対照表は印字された合計行のみで、内訳を足して合計を作らない。現金及び預金はキャッシュ・フロー計算書の現金及び現金同等物で代用しない。銀行・保険は流動/固定の区分が様式上無い。IFRSの現金及び現金同等物・親会社の所有者に帰属する持分・資本合計は別role（cashAndCashEquivalents・equityAttributableToOwnersOfParent・totalEquity）。営業外収益・特別損益・法人税等は印字された合計行のみ。印字されていない項目は行自体が無く、0ではない。銀行・保険の経常利益は別role（ordinaryIncomeFinancial）。IFRSには経常利益・営業外・特別損益が様式上無い。研究開発費は販管費・製造原価の内数で、他の項目と足し引きしない。IFRSの借入表示形式（借入金／社債及び借入金／有利子負債）はroleを分けて保持する。キャッシュ・フロー計算書の印字行（減価償却費・有形固定資産の取得による支出・無形固定資産の取得による支出・長期借入れによる収入・長期借入金の返済による支出・社債の発行による収入・社債の償還による支出・自己株式の取得による支出・配当金の支払額）は印字どおりの符号（支出は△のまま）で、合計行は取らず、内訳の加算・差引もしない。減価償却費は営業活動の調整行のみで注記・セグメント・製造原価明細の値で代用しない。IFRSの減価償却費及び償却費・無形資産の取得による支出は別role（ifrsDepreciationAndAmortization・ifrsPurchasesOfIntangibleAssets）。固定資産／有形及び無形固定資産の取得、非支配株主への配当、新株予約権付社債、自己株式の処分は読まない。IFRSの配当・利息の区分は会社の選択で、財務活動に印字された行のみ読む。各期に読み取った書類（docId・提出日・列）・会計基準・連結/単体・照合ゲート結果を併記する（scripts/research/statement-items.mjs、JCE-327）。";

/** The roles of src/types/statement-items.ts, restated so this script needs no TypeScript. Keep in step. */
export const STATEMENT_ITEM_ROLES = [
  "costOfSales",
  "grossProfit",
  "sellingGeneralAndAdministrativeExpenses",
  "operatingIncome",
  "nonOperatingIncome",
  "nonOperatingExpenses",
  "ordinaryIncome",
  "ordinaryIncomeFinancial",
  "extraordinaryIncome",
  "extraordinaryLosses",
  "incomeBeforeIncomeTaxes",
  "incomeTaxes",
  "researchAndDevelopmentExpenses",
  "shortTermBorrowings",
  "currentPortionOfLongTermBorrowings",
  "currentPortionOfBonds",
  "shortTermBonds",
  "commercialPaper",
  "bonds",
  "longTermBorrowings",
  "leaseObligationsCurrent",
  "leaseObligationsNoncurrent",
  "leaseObligationsTotal",
  "ifrsBorrowingsCurrent",
  "ifrsBorrowingsNoncurrent",
  "ifrsBondsAndBorrowingsCurrent",
  "ifrsBondsAndBorrowingsNoncurrent",
  "ifrsInterestBearingLiabilitiesCurrent",
  "ifrsInterestBearingLiabilitiesNoncurrent",
  "bankBorrowedMoney",
  "accountsReceivable",
  "inventories",
  "accountsPayable",
  "contractLiabilities",
  "cashAndDeposits",
  "currentAssets",
  "propertyPlantAndEquipment",
  "intangibleAssets",
  "investmentsAndOtherAssets",
  "nonCurrentAssets",
  "currentLiabilities",
  "nonCurrentLiabilities",
  "totalLiabilities",
  "shareholdersEquity",
  "accumulatedOtherComprehensiveIncome",
  "nonControllingInterests",
  "totalNetAssets",
  "cashAndCashEquivalents",
  "equityAttributableToOwnersOfParent",
  "totalEquity",
  "depreciationAndAmortization",
  "ifrsDepreciationAndAmortization",
  "purchasesOfPropertyPlantAndEquipment",
  "purchasesOfIntangibleAssets",
  "ifrsPurchasesOfIntangibleAssets",
  "proceedsFromLongTermBorrowings",
  "repaymentsOfLongTermBorrowings",
  "proceedsFromIssuanceOfBonds",
  "redemptionsOfBonds",
  "purchasesOfTreasuryStock",
  "dividendsPaid",
];

/** The income-statement roles (everything before the debt roles in STATEMENT_ITEM_ROLES). */
export const PL_ROLES = STATEMENT_ITEM_ROLES.slice(0, STATEMENT_ITEM_ROLES.indexOf("shortTermBorrowings"));

/** The balance-sheet total roles (BS 明細): from 現金及び預金 up to the cash-flow roles. */
export const BS_ROLES = STATEMENT_ITEM_ROLES.slice(
  STATEMENT_ITEM_ROLES.indexOf("cashAndDeposits"), STATEMENT_ITEM_ROLES.indexOf("depreciationAndAmortization"),
);

/** The cash-flow line roles (CF 明細): from 減価償却費 on, the last roles of the list. */
export const CF_ROLES = STATEMENT_ITEM_ROLES.slice(STATEMENT_ITEM_ROLES.indexOf("depreciationAndAmortization"));

// Defined by exclusion, so every non-debt role must be excluded here or it is counted as debt.
export const DEBT_ROLES = new Set(
  STATEMENT_ITEM_ROLES.filter(
    (r) => ![...PL_ROLES, "accountsReceivable", "inventories", "accountsPayable", "contractLiabilities", ...BS_ROLES,
      ...CF_ROLES].includes(r),
  ),
);

/** This layer's role -> the registered financialStatements role (JCE-092) it can be cross-checked against. */
export const CROSSCHECK_ROLE_MAP = {
  // Income-statement lines with the same definition on both sides. ordinaryIncomeFinancial (bank /
  // insurer format) and the 研究開発費 note have no same-definition registered line and are not mapped.
  costOfSales: "cost-of-sales",
  grossProfit: "gross-profit",
  sellingGeneralAndAdministrativeExpenses: "selling-general-and-administrative-expenses",
  nonOperatingIncome: "non-operating-income",
  nonOperatingExpenses: "non-operating-expense",
  ordinaryIncome: "ordinary-income",
  extraordinaryIncome: "extraordinary-income",
  extraordinaryLosses: "extraordinary-loss",
  incomeBeforeIncomeTaxes: "income-before-income-taxes",
  incomeTaxes: "income-taxes",
  operatingIncome: "operating-income",
  accountsReceivable: "accounts-receivable",
  inventories: "inventories",
  accountsPayable: "accounts-payable",
  shortTermBorrowings: "short-term-borrowings",
  currentPortionOfLongTermBorrowings: "current-portion-of-long-term-borrowings",
  currentPortionOfBonds: "current-portion-of-bonds",
  bonds: "bonds",
  longTermBorrowings: "long-term-borrowings",
  // Balance-sheet totals with the same printed definition on both sides. nonControllingInterests is not
  // mapped (the registered non-controlling-interests line is the income statement's), nor are the IFRS
  // roles of another definition (cashAndCashEquivalents, equityAttributableToOwnersOfParent, totalEquity).
  cashAndDeposits: "cash-and-deposits",
  currentAssets: "total-current-assets",
  propertyPlantAndEquipment: "total-property-plant-and-equipment",
  intangibleAssets: "total-intangible-assets",
  investmentsAndOtherAssets: "total-investments-and-other-assets",
  nonCurrentAssets: "total-non-current-assets",
  currentLiabilities: "total-current-liabilities",
  nonCurrentLiabilities: "total-non-current-liabilities",
  totalLiabilities: "total-liabilities",
  shareholdersEquity: "total-shareholders-equity",
  accumulatedOtherComprehensiveIncome: "accumulated-other-comprehensive-income",
  totalNetAssets: "total-net-assets",
};

/**
 * Cash-flow roles cross-checked against the registered cashFlowStatement (JCE-102/110) — only where the
 * registered line carries the same printed name, since its `capital-expenditure` / `depreciation` rows
 * hold whichever acquisition or depreciation line the filer prints (固定資産の取得による支出,
 * 減価償却費及び償却費 …), and a line of another name is another definition.
 */
export const CROSSCHECK_CF_ROLE_MAP = {
  depreciationAndAmortization: ["depreciation", "減価償却費"],
  ifrsDepreciationAndAmortization: ["depreciation", "減価償却費及び償却費"],
  purchasesOfPropertyPlantAndEquipment: ["capital-expenditure", "有形固定資産の取得による支出"],
};

/**
 * The release line of src/lib/release.ts (`isReleased`), restated over the committed lists.
 * @param {string} id
 * @param {string} state the entry's status.state
 * @param {{ withNotes: Set<string>, withPrintedBlanks: Set<string>, figuresOnly: Set<string> }} lists
 */
export function isReleasedId(id, state, lists) {
  return (
    state === "published" ||
    (state === "needs-attention" && (lists.withNotes.has(id) || lists.withPrintedBlanks.has(id))) ||
    (state === "figures-only" && lists.figuresOnly.has(id))
  );
}

/**
 * Pack sorted [id, block] entries into shards whose serialized form stays within the byte budget.
 * A single block larger than the budget still gets its own shard; the caller reports it. Pure.
 * @param {[string, unknown][]} entries
 * @param {(companies: Record<string, unknown>) => string} serialize
 * @param {number} maxBytes
 * @returns {Record<string, unknown>[]}
 */
export function packShards(entries, serialize, maxBytes = SHARD_MAX_BYTES) {
  /** @type {Record<string, unknown>[]} */
  const shards = [];
  /** @type {Record<string, unknown>} */
  let current = {};
  for (const [id, block] of entries) {
    const candidate = { ...current, [id]: block };
    if (Object.keys(current).length > 0 && Buffer.byteLength(serialize(candidate), "utf8") > maxBytes) {
      shards.push(current);
      current = { [id]: block };
    } else {
      current = candidate;
    }
  }
  if (Object.keys(current).length > 0) shards.push(current);
  return shards;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const DOC_ID = /^S[0-9A-Z]{7}$/;
const ELEMENT = /^[A-Za-z0-9_-]+:[A-Za-z0-9]+$/;
const OVERLAP_FIELDS = ["revenue", "profit", "netIncome", "totalAssets", "netAssets"];

/**
 * Validate one dataset company file and convert it to the registration-layer block.
 * Strict: an unknown key, role, or shape throws rather than being dropped or repaired.
 * Returns null when the company has no accepted period. Pure.
 * @param {any} parsed the dataset file's JSON
 * @param {string} id the company id from the file name
 */
export function convertCompany(parsed, id) {
  const fail = (/** @type {string} */ msg) => {
    throw new Error(`${id}: ${msg}`);
  };
  if (parsed?.id !== id) fail(`id ${parsed?.id} がファイル名と一致しない`);
  const allowedTop = new Set(["id", "code", "edinetCode", "name", "industries", "registeredPeriods", "periods", "holds"]);
  for (const key of Object.keys(parsed)) if (!allowedTop.has(key)) fail(`未知のキー ${key}`);
  if (!Array.isArray(parsed.periods)) fail("periods が配列ではない");
  if (parsed.periods.length === 0) return null;

  const allowedPeriod = new Set([
    "fiscalYear", "periodEnd", "accountingStandard", "consolidated", "basisSource", "docId",
    "docTypeCode", "submittedAt", "column", "sourceKind", "overlap", "overlapFields",
    "industryCodeDEI", "items",
  ]);
  const periods = parsed.periods.map((/** @type {any} */ p) => {
    for (const key of Object.keys(p)) if (!allowedPeriod.has(key)) fail(`期の未知のキー ${key}`);
    if (typeof p.fiscalYear !== "string" || p.fiscalYear.trim() === "") fail("fiscalYear が空");
    if (!ISO_DATE.test(p.periodEnd ?? "")) fail(`periodEnd ${p.periodEnd} が YYYY-MM-DD ではない`);
    if (!["ifrs", "jgaap", "usgaap"].includes(p.accountingStandard)) fail(`accountingStandard ${p.accountingStandard}`);
    if (typeof p.consolidated !== "boolean") fail("consolidated が真偽値ではない");
    if (p.basisSource !== "overlap-identity") fail(`basisSource ${p.basisSource}`);
    if (!DOC_ID.test(p.docId ?? "")) fail(`docId ${p.docId}`);
    if (p.docTypeCode !== null && !["120", "130"].includes(p.docTypeCode)) fail(`docTypeCode ${p.docTypeCode}`);
    if (!ISO_DATE.test(p.submittedAt ?? "")) fail(`submittedAt ${p.submittedAt}`);
    if (!["Current", "Prior1", "Prior2", "Prior3", "Prior4"].includes(p.column)) fail(`column ${p.column}`);
    if (!["statement", "summary"].includes(p.sourceKind)) fail(`sourceKind ${p.sourceKind}`);
    if (!["pass", "pass-rounding"].includes(p.overlap)) fail(`overlap ${p.overlap}`);
    if (
      !Array.isArray(p.overlapFields) ||
      p.overlapFields.length < 2 ||
      !p.overlapFields.every((/** @type {string} */ f) => OVERLAP_FIELDS.includes(f)) ||
      !(p.overlapFields.includes("revenue") || p.overlapFields.includes("totalAssets"))
    ) {
      fail(`overlapFields ${JSON.stringify(p.overlapFields)} がゲート条件を満たさない`);
    }
    if (!Array.isArray(p.items) || p.items.length === 0) fail(`${p.periodEnd}: items が空`);
    const seen = new Set();
    const items = p.items.map((/** @type {any} */ it) => {
      for (const key of Object.keys(it)) {
        if (!["role", "label", "element", "amount"].includes(key)) fail(`項目の未知のキー ${key}`);
      }
      if (!STATEMENT_ITEM_ROLES.includes(it.role)) fail(`未知の role ${it.role}`);
      if (typeof it.label !== "string" || it.label.includes("�")) fail(`label ${it.label}`);
      // A filer-extension element can carry no 項目名 in the CSV: keep that as null, never invent one.
      const label = it.label.trim() === "" ? null : it.label;
      if (!ELEMENT.test(it.element ?? "")) fail(`element ${it.element}`);
      if (!Number.isSafeInteger(it.amount)) fail(`amount ${it.amount} が安全な整数ではない`);
      const key = `${it.role}|${it.element}`;
      if (seen.has(key)) fail(`${p.periodEnd}: ${key} が重複`);
      seen.add(key);
      return { role: it.role, label, element: it.element, amount: it.amount };
    });
    return {
      fiscalYear: p.fiscalYear,
      periodEnd: p.periodEnd,
      accountingStandard: p.accountingStandard,
      consolidated: p.consolidated,
      basisSource: p.basisSource,
      docId: p.docId,
      ...(p.docTypeCode === null ? {} : { docTypeCode: p.docTypeCode }),
      submittedAt: p.submittedAt,
      column: p.column,
      sourceKind: p.sourceKind,
      sourceClass: SOURCE_CLASS,
      overlap: p.overlap,
      overlapFields: [...p.overlapFields],
      items,
    };
  });
  periods.sort((a, b) => a.periodEnd.localeCompare(b.periodEnd));
  for (let i = 1; i < periods.length; i++) {
    if (periods[i - 1].periodEnd === periods[i].periodEnd) fail(`periodEnd ${periods[i].periodEnd} が重複`);
  }
  return { periods };
}

/**
 * Cross-check a converted block against the registered entry's financialStatements.
 * Single-item role vs single registered line of the same period only — a role printed as
 * components has no single registered counterpart to agree with. Returns the block with any
 * beyond-rounding disagreement held out (a period left empty is dropped), plus the records.
 * Pure; the registered entry is read, never written.
 * @param {string} id
 * @param {{ periods: any[] }} block
 * @param {any} entry the registered company entry (may lack financialStatements)
 */
export function crossCheck(id, block, entry) {
  const statements = new Map((entry?.financialStatements ?? []).map((/** @type {any} */ s) => [s.periodEnd, s]));
  const records = { compared: 0, matched: 0, rounding: [], held: [] };
  const periods = [];
  for (const period of block.periods) {
    const stmt = statements.get(period.periodEnd);
    if (!stmt) {
      periods.push(period);
      continue;
    }
    const lines = [...(stmt.incomeStatement ?? []), ...(stmt.balanceSheet ?? [])];
    const cfLines = stmt.cashFlowStatement ?? [];
    const pairs = [
      ...Object.entries(CROSSCHECK_ROLE_MAP).map(([role, statementRole]) =>
        [role, lines.filter((/** @type {any} */ l) => l.role === statementRole)]),
      ...Object.entries(CROSSCHECK_CF_ROLE_MAP).map(([role, [statementRole, label]]) =>
        [role, cfLines.filter((/** @type {any} */ l) => l.role === statementRole && l.label === label)]),
    ];
    const heldKeys = new Set();
    for (const [role, registered] of pairs) {
      const items = period.items.filter((/** @type {any} */ i) => i.role === role);
      if (items.length !== 1 || registered.length !== 1) continue;
      records.compared++;
      const item = items[0];
      const reg = registered[0];
      if (item.amount === reg.amount) {
        records.matched++;
      } else if (
        Math.abs(item.amount - reg.amount) < 1_000_000 &&
        (item.amount % 1_000_000 === 0 || reg.amount % 1_000_000 === 0)
      ) {
        records.rounding.push({
          companyId: id, periodEnd: period.periodEnd, role, element: item.element,
          amount: item.amount, registeredLabel: reg.label, registeredAmount: reg.amount,
        });
      } else {
        heldKeys.add(`${role}|${item.element}`);
        records.held.push({
          companyId: id, periodEnd: period.periodEnd, role, element: item.element, label: item.label,
          amount: item.amount, docId: period.docId,
          registeredLabel: reg.label, registeredAmount: reg.amount,
          reason: "registered-financialStatements-mismatch",
        });
      }
    }
    const items = period.items.filter((/** @type {any} */ i) => !heldKeys.has(`${i.role}|${i.element}`));
    if (items.length > 0) periods.push({ ...period, items });
  }
  return { block: periods.length > 0 ? { periods } : null, records };
}

const isMain = process.argv[1]?.endsWith("register-statement-items.mjs");
if (isMain) {
  const args = process.argv.slice(2);
  const opt = (/** @type {string} */ n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
  const inputDir = opt("--input");
  const outputDir = opt("--output");
  const generatedAt = opt("--generated-at") ?? new Date().toISOString().slice(0, 10);
  const companiesDir = opt("--companies-dir") ?? join(process.cwd(), "src/data/companies");
  const force = args.includes("--force");
  if (!inputDir || !outputDir || !ISO_DATE.test(generatedAt)) {
    console.error("usage: register-statement-items.mjs --input <dataset companies dir> --output <output dir> [--generated-at YYYY-MM-DD] [--force] [--companies-dir <dir>]");
    process.exit(2);
  }
  const dataDir = resolve(process.cwd(), "src/data");
  if (resolve(outputDir) === dataDir || resolve(outputDir).startsWith(dataDir + sep)) {
    console.error("src/data への出力は拒否します（本登録は直列キューの順番が来た時点の別判断。JCE-327）");
    process.exit(1);
  }
  mkdirSync(outputDir, { recursive: true });
  const existing = readdirSync(outputDir).filter((f) => /^statement-items-\d+\.json$/.test(f));
  if (existing.length > 0 && !force) {
    console.error(`出力先に既存のシャードがあります（${existing.join(", ")}）。上書きする場合は --force を付けてください。`);
    process.exit(1);
  }

  const readJson = (/** @type {string} */ p) => JSON.parse(readFileSync(p, "utf8"));
  const lists = {
    withNotes: new Set(readJson(join(dataDir, "released-with-notes.json")).companies),
    withPrintedBlanks: new Set(readJson(join(dataDir, "released-with-printed-blanks.json")).companies),
    figuresOnly: new Set(readJson(join(dataDir, "released-figures-only.json")).companies.map((/** @type {{ id: string }} */ c) => c.id)),
  };

  const files = readdirSync(inputDir).filter((f) => f.endsWith(".json")).sort();
  /** @type {[string, unknown][]} */
  const entries = [];
  const excluded = { unreleased: [], noAcceptedPeriods: [], heldOutByCrossCheck: [] };
  const cross = { compared: 0, matched: 0, rounding: [], held: [] };
  const coverage = {
    periods: 0, items: 0, nullLabelItems: 0, operatingIncomePeriods: 0, debtAnyPeriods: 0, workingCapitalAll3Periods: 0,
    consolidatedPeriods: 0, summaryPeriods: 0, passRoundingPeriods: 0,
    byStandard: {}, rolePeriods: {}, roleCompanies: {}, rolePeriodsByStandard: {}, rolePeriodsByBasis: {},
    // Periods with any income-statement role other than operating income (the PL 明細第2弾 roles).
    plLineAnyPeriods: 0,
    // Periods with any balance-sheet total (BS 明細).
    bsAnyPeriods: 0,
    // Periods with any cash-flow line (CF 明細).
    cfAnyPeriods: 0,
  };
  for (const file of files) {
    const id = file.replace(/\.json$/, "");
    const block = convertCompany(readJson(join(inputDir, file)), id);
    const entryPath = join(companiesDir, `${id}.json`);
    if (!existsSync(entryPath)) throw new Error(`${file}: 会社エントリ ${entryPath} が無い（対象外社）`);
    const entry = readJson(entryPath);
    if (!isReleasedId(id, entry.status.state, lists)) {
      excluded.unreleased.push(`${id} (${entry.status.state})`);
      continue;
    }
    if (block === null) {
      excluded.noAcceptedPeriods.push(id);
      continue;
    }
    const { block: checked, records } = crossCheck(id, block, entry);
    cross.compared += records.compared;
    cross.matched += records.matched;
    cross.rounding.push(...records.rounding);
    cross.held.push(...records.held);
    if (checked === null) {
      excluded.heldOutByCrossCheck.push(id);
      continue;
    }
    entries.push([id, checked]);
    for (const period of checked.periods) {
      coverage.periods++;
      coverage.items += period.items.length;
      coverage.nullLabelItems += period.items.filter((/** @type {any} */ i) => i.label === null).length;
      const roles = new Set(period.items.map((/** @type {any} */ i) => i.role));
      if (roles.has("operatingIncome")) coverage.operatingIncomePeriods++;
      if ([...roles].some((r) => DEBT_ROLES.has(r))) coverage.debtAnyPeriods++;
      if (["accountsReceivable", "inventories", "accountsPayable"].every((r) => roles.has(r))) {
        coverage.workingCapitalAll3Periods++;
      }
      if (period.consolidated) coverage.consolidatedPeriods++;
      if (period.sourceKind === "summary") coverage.summaryPeriods++;
      if (period.overlap === "pass-rounding") coverage.passRoundingPeriods++;
      coverage.byStandard[period.accountingStandard] = (coverage.byStandard[period.accountingStandard] ?? 0) + 1;
      if ([...roles].some((r) => r !== "operatingIncome" && PL_ROLES.includes(r))) coverage.plLineAnyPeriods++;
      if ([...roles].some((r) => BS_ROLES.includes(r))) coverage.bsAnyPeriods++;
      if ([...roles].some((r) => CF_ROLES.includes(r))) coverage.cfAnyPeriods++;
      const basis = period.consolidated ? "consolidated" : "nonConsolidated";
      for (const role of roles) {
        coverage.rolePeriods[role] = (coverage.rolePeriods[role] ?? 0) + 1;
        const byStd = (coverage.rolePeriodsByStandard[role] ??= {});
        byStd[period.accountingStandard] = (byStd[period.accountingStandard] ?? 0) + 1;
        const byBasis = (coverage.rolePeriodsByBasis[role] ??= {});
        byBasis[basis] = (byBasis[basis] ?? 0) + 1;
      }
    }
    for (const role of new Set(checked.periods.flatMap((/** @type {any} */ p) => p.items.map((/** @type {any} */ i) => i.role)))) {
      coverage.roleCompanies[role] = (coverage.roleCompanies[role] ?? 0) + 1;
    }
  }
  entries.sort((a, b) => a[0].localeCompare(b[0]));

  const serialize = (/** @type {Record<string, unknown>} */ companies) =>
    JSON.stringify({ source: SOURCE_NOTE, generatedAt, companies }, null, 1) + "\n";
  const shards = packShards(entries, serialize);
  const shardReport = shards.map((companies, i) => {
    const text = serialize(companies);
    writeFileSync(join(outputDir, `statement-items-${i}.json`), text);
    return { file: `statement-items-${i}.json`, companies: Object.keys(companies).length, bytes: Buffer.byteLength(text, "utf8") };
  });
  for (const f of existing) {
    if (Number(f.match(/\d+/)[0]) >= shards.length) rmSync(join(outputDir, f));
  }
  writeFileSync(
    join(outputDir, "crosscheck-holds.json"),
    JSON.stringify({ generatedAt, compared: cross.compared, matched: cross.matched, rounding: cross.rounding, held: cross.held }, null, 1) + "\n",
  );

  console.log(JSON.stringify({
    input: files.length,
    converted: entries.length,
    excluded: {
      unreleased: excluded.unreleased.length,
      unreleasedIds: excluded.unreleased,
      noAcceptedPeriods: excluded.noAcceptedPeriods.length,
      heldOutByCrossCheck: excluded.heldOutByCrossCheck.length,
    },
    coverage,
    crossCheck: {
      compared: cross.compared, matched: cross.matched,
      rounding: cross.rounding.length, held: cross.held.length, heldRecords: cross.held,
    },
    shards: shardReport,
    totalBytes: shardReport.reduce((sum, s) => sum + s.bytes, 0),
  }, null, 1));
}
