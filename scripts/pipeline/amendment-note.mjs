/**
 * What an amended filing changed, as a reader of the entry may see it (JCE-348). The note goes on a public page for an
 * entry released with its notes (JCE-057), so it states the fact in the filing's own section names — never an XBRL
 * element name, and never an instruction to an editor. What an editor should do is in the revision and the run report.
 */
import { headingOf } from "./find-locators.mjs";

/** The printed headings of the changed sections, each once; a section with no known heading is not guessed at. */
export function sectionNames(/** @type {string[]} */ elements) {
  const names = [...new Set(elements.map((e) => headingOf(e) ?? "その他の記載"))];
  return names.join("・");
}

export function amendedSectionsNote(/** @type {string} */ docID, /** @type {string[]} */ elements) {
  return `訂正有価証券報告書（EDINET文書番号 ${docID}）が提出され、${sectionNames(elements)}の記載が訂正されています。このページの説明文は、この訂正より前に提出された書類をもとに書いています。`;
}
