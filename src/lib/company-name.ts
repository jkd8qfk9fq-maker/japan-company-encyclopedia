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
