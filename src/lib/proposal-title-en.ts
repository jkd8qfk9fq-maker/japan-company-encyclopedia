/**
 * The titles most shareholders' meetings share, in English (JCE-419). A title is translated only when every part of it is
 * known here; any other stays in Japanese, as printed.
 */
const SEATS: [RegExp, string][] = [
  [/^(監査等委員である取締役|監査等委員取締役)$/, "audit and supervisory committee member"],
  [/^(監査等委員でない取締役|監査等委員である取締役以外の取締役)$/, "director other than audit and supervisory committee members"],
  [/^取締役$/, "director"],
  [/^監査役$/, "corporate auditor"],
];
const EXCEPT = /^\(監査等委員(である(取締役|者|もの))?を除く。?\)$/;
const FIXED: Record<string, string> = {
  剰余金処分の件: "Appropriation of surplus",
  剰余金の処分の件: "Appropriation of surplus",
  剰余金の配当の件: "Dividends from surplus",
  剰余金配当の件: "Dividends from surplus",
  定款一部変更の件: "Amendment to the articles of incorporation",
  定款の一部変更の件: "Amendment to the articles of incorporation",
  会計監査人選任の件: "Appointment of the accounting auditor",
  資本金の額の減少の件: "Reduction of share capital",
  資本準備金の額の減少の件: "Reduction of capital reserve",
  資本金及び資本準備金の額の減少の件: "Reduction of share capital and capital reserve",
  資本金及び資本準備金の額の減少並びに剰余金の処分の件: "Reduction of share capital and capital reserve, and appropriation of surplus",
  資本金及び資本準備金の額の減少並びに剰余金処分の件: "Reduction of share capital and capital reserve, and appropriation of surplus",
  吸収分割契約承認の件: "Approval of an absorption-type company split agreement",
  吸収合併契約承認の件: "Approval of an absorption-type merger agreement",
  株式併合の件: "Consolidation of shares",
  自己株式取得の件: "Purchase of the company’s own shares",
  自己株式の取得の件: "Purchase of the company’s own shares",
  役員賞与支給の件: "Bonuses to officers",
  取締役賞与支給の件: "Bonuses to directors",
};

const seat = (ja: string) => SEATS.find(([re]) => re.test(ja))?.[1];

export function proposalTitleEn(title: string): string | undefined {
  const fixed = FIXED[title];
  if (fixed) return fixed;
  const m = /^(補欠の?)?([^()0-9]+?)(\([^()]*\))? ?(?:(\d+)名)?(選任|の報酬(?:等の)?額(?:改定|決定|設定))の件$/.exec(title);
  if (!m || (m[3] && !EXCEPT.test(m[3]))) return undefined;
  const who = seat(m[2]);
  if (!who) return undefined;
  const except = m[3] ? " (excluding audit and supervisory committee members)" : "";
  const plural = who.startsWith("director other") ? who.replace("director", "directors") : `${who}s`;
  if (m[5] !== "選任") return m[1] || m[4] ? undefined : `Pay limit for ${plural}${except}`;
  if (!m[4]) return undefined;
  return `Election of ${m[4]} ${m[1] ? "substitute " : ""}${m[4] === "1" ? who : plural}${except}`;
}
