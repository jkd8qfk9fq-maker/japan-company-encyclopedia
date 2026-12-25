/**
 * The disclosures of the newest 有価証券報告書 shown as printed (JCE-392): what each is called and the order they are read
 * in. Which XBRL elements make one up is scripts/filing-text/notes.mjs; the text itself is served by the filing-text
 * Worker and fetched only when a reader asks. The names say what the section is, never whether it is good or bad.
 */
export type NoteCell = string | [text: string, colspan: number, rowspan: number];
export type NoteBlock = { type: "paragraph"; text: string } | { type: "table"; rows: NoteCell[][] };
/** `none`: the filing prints 「該当事項はありません」. `scope`: "company" when only the filing company's own is printed. */
export type FilingNote = { scope: "company" | null; none?: true; blocks?: NoteBlock[] };
export type FilingNotesData = { pdf: string; periodEnd: string; notes: Partial<Record<NoteKey, FilingNote>> };

const NOTE = {
  bonds: { ja: "社債明細表", en: "Schedule of corporate bonds" },
  "borrowings-ifrs": { ja: "社債及び借入金（IFRSの注記）", en: "Bonds and borrowings (IFRS note)" },
  covenant: { ja: "財務制限条項", en: "Financial covenants" },
  guarantees: { ja: "偶発債務・保証債務", en: "Contingent liabilities and guarantees" },
  "going-concern": { ja: "継続企業の前提に関する事項", en: "Going concern" },
  impairment: { ja: "減損損失", en: "Impairment losses" },
  provisions: { ja: "引当金", en: "Provisions" },
  leases: { ja: "リース取引", en: "Leases" },
  shares: { ja: "発行済株式総数・資本金等の推移", en: "Changes in issued shares and capital" },
  buybacks: { ja: "自己株式の取得と処分", en: "Purchase and disposal of treasury shares" },
  dividends: { ja: "配当に関する事項", en: "Dividends paid" },
  facilities: { ja: "主要な設備の状況", en: "Major facilities" },
  "facility-plans": { ja: "設備の新設・除却等の計画", en: "Planned additions and retirements of facilities" },
  "assets-by-region": { ja: "地域ごとの有形固定資産", en: "Property, plant and equipment by region" },
  affiliates: { ja: "関係会社の状況", en: "Affiliated companies" },
  contracts: { ja: "重要な契約等", en: "Material contracts" },
  combinations: { ja: "企業結合等", en: "Business combinations" },
  "subsequent-events": { ja: "重要な後発事象", en: "Significant events after the reporting period" },
  audit: { ja: "監査の状況", en: "Audits" },
  "key-audit-matters": { ja: "監査上の主要な検討事項（KAM）", en: "Key audit matters" },
  "officer-pay": { ja: "役員の報酬等", en: "Remuneration of officers" },
  "sustainability-strategy": { ja: "サステナビリティ：戦略", en: "Sustainability: strategy" },
  "sustainability-targets": { ja: "サステナビリティ：指標及び目標", en: "Sustainability: metrics and targets" },
} as const;

export type NoteKey = keyof typeof NOTE;
export const NOTE_LABELS: Record<NoteKey, { ja: string; en: string }> = NOTE;

export const NOTE_GROUPS: { ja: string; en: string; keys: NoteKey[] }[] = [
  { ja: "負債と財務の注記", en: "Debt and financial notes", keys: ["bonds", "borrowings-ifrs", "covenant", "guarantees", "going-concern", "impairment", "provisions", "leases"] },
  { ja: "設備", en: "Facilities", keys: ["facilities", "facility-plans", "assets-by-region"] },
  { ja: "グループと契約", en: "Group and contracts", keys: ["affiliates", "contracts", "combinations", "subsequent-events"] },
  { ja: "株式と配当", en: "Shares and dividends", keys: ["shares", "buybacks", "dividends"] },
  { ja: "監査と役員報酬", en: "Audit and officers' pay", keys: ["audit", "key-audit-matters", "officer-pay"] },
  { ja: "サステナビリティ", en: "Sustainability", keys: ["sustainability-strategy", "sustainability-targets"] },
];

/** Null when the site has no such file for the company. */
export async function loadNotes(id: string): Promise<FilingNotesData | null> {
  const response = await fetch(`/filing-text/notes/${id}.json`);
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`notes/${id}.json: ${response.status}`);
  return response.json() as Promise<FilingNotesData>;
}
