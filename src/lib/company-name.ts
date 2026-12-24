/**
 * A company's name as shown to a Japanese reader (JCE-321, docs/decisions.md). The filing prints
 * Latin letters, digits and symbols in full width (ＡＣＳＬ, ＡＳＡＨＩ　ＥＩＴＯホールディングス); in a proportional font each takes a
 * kanji's width and the name reads as spaced out. The stored `name` keeps the filing's form — only the display changes.
 *
 * Not NFKC: that would also fold half-width kana, circled digits and compatibility kanji. Only the full-width ASCII
 * block (U+FF01–U+FF5E, a fixed offset from U+0021–U+007E) and the ideographic space are mapped.
 */
export function displayCompanyName(name: string): string {
  return name
    .replace(/[\uFF01-\uFF5E]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/\u3000/g, " ")
    .replace(/ {2,}/g, " ")
    .trim();
}

/**
 * The former name in a cover note (JCE-350): 「（旧会社名　マルハニチロ株式会社）（注）…」 → マルハニチロ株式会社. A note that says
 * anything else — another spelling, a change still to come — gives none.
 */
export function formerName(company: { officialNameNote?: string; nameEnNote?: string }): { ja: string; en: string } | null {
  const ja = /^[（(](?:旧会社名|旧社名)[\s:：]*([^（）()]+)[）)]/.exec(company.officialNameNote ?? "")?.[1].trim();
  if (!ja) return null;
  const en = /^[（(]旧英[訳社]名[\s:：]*(.+?)\s*(?:[）)]|（注|\(注)/.exec(company.nameEnNote ?? "")?.[1].trim();
  return { ja: displayCompanyName(ja), en: displayCompanyName(en ?? ja) };
}
