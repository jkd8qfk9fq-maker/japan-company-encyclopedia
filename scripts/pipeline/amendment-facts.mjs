/**
 * The facts layer of an entry after a 訂正有価証券報告書 is applied (JCE-262).
 *
 * Until now apply-amendment replaced `financials` alone and left every other block that
 * was read from the same filing — financialStatements, workforce, shareFacts,
 * segmentRevenue, regionalRevenue, researchAndDevelopment — standing on the original's
 * figures. When a correction restated a year those blocks disagreed with the new
 * financials and the integrity gate held the company forever (alt S100XG94 and
 * 第一三共 S100YZB3, held through the Step 4 proof): the gate was right, the update
 * was incomplete.
 *
 * The rule here is coherence, not patching: every block that cites the amended filing
 * is re-read from the filing of record as one set, and a block that cannot be re-read
 * under the same gates it was first read under is dropped whole — never kept beside
 * figures it no longer agrees with, and never repaired by hand. Blocks citing other
 * filings (an older year's statements, the 半期報告書) are untouched while their year
 * is still in the table. A correction that changes the basis itself — the years in the
 * table, a label, the accounting standard, 連結/個別 — is detected and reported so the
 * caller can flag the prose, which may quote the old basis.
 *
 * Pure: the caller reads the filing of record (draft, segment facts, statement blocks,
 * R&D fact) and hands the pieces in. Nothing here fetches or writes.
 *
 * JCE-264 adds the trigger rule (`amendmentPlan`): whether the facts layer is
 * rewritten at all is decided document against document, so extractor drift
 * between the registered entry and today's draft never masquerades as an
 * amendment (クエスト S100YOIU, ヤマハ発動機 S100YTNF).
 */

const BASIS_FIELDS = ["revenueLabel", "profitLabel", "netIncomeLabel", "totalAssetsLabel", "netAssetsLabel", "accountingStandard", "revenueBasis", "netIncomeBasis"];

/**
 * Whether an amendment rewrites the entry's facts layer at all (JCE-264).
 *
 * The amendment is judged document against document: the original filing
 * against the filing of record, both read by the same extractor. Only when
 * THAT comparison shows different figures or a different basis — and the
 * registered entry does not already match the filing of record — are the
 * facts re-read. A registered entry that merely differs from what today's
 * extractor builds from the same documents is drift (an older extractor's
 * choices: クエスト's omitted partial oldest column, ヤマハ発動機's J-GAAP
 * overlap year), not an amendment; rewriting it under the correction's name
 * is what held both companies in the Step 4 proof, because the drifted draft
 * then failed the gates for reasons the correction never caused. Drift is
 * reported, never repaired here; the text flag still applies.
 *
 * @param {{ figuresChanged: boolean, basis: string[], differences: unknown[] }} input
 *   figuresChanged/basis: original document → filing of record.
 *   differences: registered entry → filing of record.
 * @returns {{ update: boolean, driftOnly: boolean }}
 */
export function amendmentPlan({ figuresChanged, basis, differences }) {
  const documentChanged = figuresChanged || basis.length > 0;
  return {
    update: documentChanged && differences.length > 0,
    driftOnly: !documentChanged && differences.length > 0,
  };
}

/**
 * What about the series' basis changed between the original filing's financials
 * and the filing of record's? A value change is not a basis change; a different set of years,
 * a different printed label, a different standard or scope note, or a 連結/個別 flip
 * is. Pure.
 * @param {any[]} registered @param {any[]} effective
 * @param {{ nonConsolidatedBefore?: boolean|null, nonConsolidatedAfter?: boolean|null }} [scope]
 * @returns {string[]} one line per change, empty when the basis is the same
 */
export function basisChanges(registered, effective, scope = {}) {
  const changes = [];
  const before = new Map((registered ?? []).map((r) => [r.periodEnd, r]));
  const after = new Map((effective ?? []).map((r) => [r.periodEnd, r]));
  for (const [end, row] of after) if (!before.has(end)) changes.push(`年度が増えた: ${row.fiscalYear}`);
  for (const [end, row] of before) if (!after.has(end)) changes.push(`年度が消えた: ${row.fiscalYear}`);
  for (const [end, row] of after) {
    const old = before.get(end);
    if (!old) continue;
    if (old.fiscalYear !== row.fiscalYear) changes.push(`${end}: 年度の呼び方が ${old.fiscalYear} → ${row.fiscalYear}`);
    for (const field of BASIS_FIELDS) {
      if ((old[field] ?? null) !== (row[field] ?? null)) {
        changes.push(`${row.fiscalYear} ${field}: ${old[field] ?? "（なし）"} → ${row[field] ?? "（なし）"}`);
      }
    }
  }
  if (
    scope.nonConsolidatedBefore != null &&
    scope.nonConsolidatedAfter != null &&
    scope.nonConsolidatedBefore !== scope.nonConsolidatedAfter
  ) {
    changes.push(scope.nonConsolidatedAfter ? "連結 → 個別（提出会社）の系列に切り替わった" : "個別（提出会社）→ 連結の系列に切り替わった");
  }
  return changes;
}

/**
 * The entry's facts fields re-read from the filing of record, as one coherent set.
 *
 * @param {{
 *   entry: any, draft: any, sourceId: string,
 *   segmentRevenue: any|null, regionalRevenue: any|null, regionalRevenueAbsence?: any|null,
 *   researchAndDevelopment: any|null,
 *   statementBlocks: Map<string, any>, statementReasons?: string[], debtUnchanged?: boolean, replacedDocId?: string | null,
 * }} input
 *   draft: the draft-entry of the filing of record (financials, workforce, shareFacts).
 *   segmentRevenue / regionalRevenue / researchAndDevelopment: blocks rebuilt from the
 *     filing of record by the caller, or null when they could not be rebuilt.
 *   statementBlocks: financialStatements blocks re-read from the filing of record,
 *     keyed by periodEnd, already gated against the new financials.
 * @returns {{ fields: Record<string, any>, replaced: string[], dropped: string[] }}
 *   fields holds every facts field the next entry should carry; a field absent from
 *   `fields` is absent from the next entry.
 */
export function coherentAmendmentFacts({ entry, draft, sourceId, segmentRevenue, regionalRevenue, regionalRevenueAbsence = null, researchAndDevelopment, statementBlocks, statementReasons = [], debtUnchanged = false, replacedDocId = null }) {
  const financials = draft.financials;
  const years = new Set(financials.map((r) => r.fiscalYear));
  const changedYears = new Set(
    financials
      .filter((row) => {
        const old = (entry.financials ?? []).find((r) => r.periodEnd === row.periodEnd);
        return !old || ["revenue", "profit", "netIncome", "totalAssets", "netAssets", "employees"].some((f) => (old[f] ?? null) !== (row[f] ?? null));
      })
      .map((r) => r.fiscalYear),
  );
  const citesAmended = (block) => (block?.sourceIds ?? []).includes(sourceId);
  const replaced = [];
  const dropped = [];

  // A single-year block (workforce, shareFacts, segment/regional revenue, R&D): the
  // rebuilt block from the filing of record wins; failing that, the registered block
  // survives only when it cites a different filing and its year is still in the table.
  const singleYear = (name, rebuilt) => {
    if (rebuilt) {
      if (JSON.stringify(rebuilt) !== JSON.stringify(entry[name] ?? null)) replaced.push(name);
      return rebuilt;
    }
    const old = entry[name];
    if (!old) return null;
    if (!citesAmended(old) && years.has(old.fiscalYear)) return old;
    dropped.push(`${name}（${old.fiscalYear}、有効文書から読み直せなかった）`);
    return null;
  };

  const fields = { financials };
  const workforce = singleYear("workforce", draft.workforce ?? null);
  if (workforce) fields.workforce = workforce;
  const shareFacts = singleYear("shareFacts", draft.shareFacts ?? null);
  if (shareFacts) fields.shareFacts = shareFacts;
  const segment = singleYear("segmentRevenue", segmentRevenue);
  if (segment) fields.segmentRevenue = segment;
  const regional = singleYear("regionalRevenue", regionalRevenue);
  if (regional) fields.regionalRevenue = regional;
  const absence = regional ? null : singleYear("regionalRevenueAbsence", regionalRevenueAbsence);
  if (absence) fields.regionalRevenueAbsence = absence;
  const rd = singleYear("researchAndDevelopment", researchAndDevelopment);
  if (rd) fields.researchAndDevelopment = rd;
  // Read from the full dump, not here (JCE-407): kept when the correction prints the same schedules (JCE-454), and a
  // total of a schedule that was corrected goes until the next reading.
  const debt = singleYear("interestBearingDebt", debtUnchanged ? (entry.interestBearingDebt ?? null) : null);
  if (debt) fields.interestBearingDebt = debt;

  // Statements: a block whose year left the table, that cites the amended filing, or
  // whose year's figures moved must be the re-read block or nothing. The re-read is
  // gated against the new financials by the caller (statement-details checkYear), so
  // a block that survives here agrees with the financials beside it by construction.
  if (entry.financialStatements || statementBlocks.size > 0) {
    const blocks = [];
    const seen = new Set();
    for (const old of entry.financialStatements ?? []) {
      seen.add(old.periodEnd);
      if (!financials.some((r) => r.periodEnd === old.periodEnd)) {
        dropped.push(`financialStatements（${old.fiscalYear}、年度が表から消えた）`);
        continue;
      }
      // A year before may cite an older source while its rows were read from the filing now replaced (ビックカメラ).
      const mustReread = citesAmended(old) || (replacedDocId !== null && old.docId === replacedDocId) || changedYears.has(old.fiscalYear);
      if (!mustReread) {
        blocks.push(old);
        continue;
      }
      const fresh = statementBlocks.get(old.periodEnd);
      if (fresh) {
        blocks.push(fresh);
        if (JSON.stringify(fresh) !== JSON.stringify(old)) replaced.push(`financialStatements（${old.fiscalYear}）`);
      } else {
        dropped.push(`financialStatements（${old.fiscalYear}、有効文書から読み直せなかった）`);
      }
    }
    // A year the correction brought into the table that the entry never held
    // statements for: the re-read block is taken, gated the same way.
    for (const [periodEnd, fresh] of statementBlocks) {
      if (!seen.has(periodEnd) && financials.some((r) => r.periodEnd === periodEnd)) {
        blocks.push(fresh);
        replaced.push(`financialStatements（${fresh.fiscalYear}、新規）`);
      }
    }
    blocks.sort((a, b) => a.periodEnd.localeCompare(b.periodEnd));
    if (blocks.length > 0) fields.financialStatements = blocks;
    for (const reason of statementReasons) dropped.push(`financialStatements: ${reason}`);
  }

  return { fields, replaced, dropped };
}
