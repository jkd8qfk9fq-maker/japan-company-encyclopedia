/**
 * The disclosures of a 有価証券報告書 shown as printed (JCE-392): which XBRL elements each one is. filing-dump.mjs collects
 * them, build.mjs publishes them, src/lib/filing-notes.ts names them for the reader. J-GAAP and IFRS filers use
 * different elements for the same subject.
 *
 * Left out on purpose: the officers' names, birth dates and careers, and the shareholders' addresses.
 */
/** @type {Record<string, RegExp>} */
export const NOTES = {
  bonds: /^AnnexedConsolidatedDetailedScheduleOfCorporateBondsTextBlock$|^AnnexedDetailedScheduleOfCorporateBondsFinancialStatementsTextBlock$/,
  "borrowings-ifrs": /^Notes\w*Borrowings\w*IFRSTextBlock$/,
  covenant: /FinancialCovenant\w*TextBlock$/,
  guarantees: /^Notes\w*(Contingen|GuaranteeObligation)\w*TextBlock$/,
  "going-concern": /GoingConcern\w*TextBlock$/,
  impairment: /^NotesRegardingImpairmentLoss\w*TextBlock$|^NotesImpairment\w*TextBlock$/,
  provisions: /^AnnexedDetailedScheduleOfProvisionsTextBlock$|^NotesProvisions\w*IFRSTextBlock$/,
  leases: /^NotesLeases\w*TextBlock$/,
  shares: /^ChangesInNumberOfIssuedShares\w*TextBlock$/,
  buybacks: /^Acquisitions(ByResolutionOf\w+|NotBasedOnResolution\w+)TextBlock$|^DisposalsOrHoldingOfAcquiredTreasurySharesTextBlock$/,
  dividends: /^NotesRegardingDividend\w*TextBlock$|^NotesDividends\w*IFRSTextBlock$/,
  facilities: /^MajorFacilitiesTextBlock$/,
  "facility-plans": /^PlannedAdditionsRetirementsEtcOfFacilitiesTextBlock$/,
  "assets-by-region": /^PropertyPlantAndEquipmentInformationForEachRegionTextBlock$/,
  affiliates: /^OverviewOfAffiliatedEntitiesTextBlock$/,
  contracts: /^CriticalContracts(ForOperation)?TextBlock$/,
  combinations: /^NotesBusinessCombinations\w*TextBlock$/,
  "subsequent-events": /^NotesSignificantEventsAfterReportingPeriod\w*TextBlock$|^NotesSubsequentEvents\w*TextBlock$/,
  audit: /^AuditsTextBlock$/,
  "key-audit-matters": /^KeyAuditMatters\w*TextBlock$/,
  "officer-pay": /^RemunerationForDirectorsAndOtherOfficersTextBlock$/,
  "sustainability-strategy": /^StrategyTextBlock$/,
  "sustainability-targets": /^MetricsAndTargetsTextBlock$/,
};

/** The 提出会社's own statements, by the element's name or the context it is tagged in. @param {{ element: string; context: string }} b */
export const ofCompanyAlone = ({ element, context }) =>
  /NonConsolidated/.test(element) || /NonConsolidated/.test(context) || (/FinancialStatementsTextBlock$/.test(element) && !/Consolidated|IFRS/.test(element));

/**
 * The blocks of one disclosure that speak of this year and, where the filing prints both, of the group: the same note is
 * printed again for the filing company, and some tables again for last year.
 * @template {{ element: string; context: string }} B
 * @param {B[]} blocks @returns {{ scope: "company" | null; blocks: B[] }}
 */
export function chooseBlocks(blocks) {
  const current = blocks.filter((b) => !/Prior\dYear/.test(b.context));
  const now = current.length > 0 ? current : [];
  const group = now.filter((b) => !ofCompanyAlone(b));
  return group.length > 0 ? { scope: null, blocks: group } : { scope: "company", blocks: now };
}

/** 「該当事項はありません」 and nothing else: the filing answered, and the answer is none. @param {any[]} blocks */
export function saysNone(blocks) {
  if (blocks.some((b) => b.type === "table")) return false;
  const text = blocks.map((b) => b.text).join("").replace(/\s+/g, "");
  return text.length < 160 && /該当(する)?(事項|するもの|は|事項等)?.{0,6}(ありません|ございません|ない|なし)/.test(text);
}
