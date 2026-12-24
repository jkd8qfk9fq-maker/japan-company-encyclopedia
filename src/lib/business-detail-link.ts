import type { Business} from "@/types/company";
import type { CompanyBusinessDetail} from "@/types/business-detail";

/**
* JCE-291: from the business structure diagram (何でできている会社か) into
* the official-site business detail page (JCE-274). Every branch node links
* when the company has a detail page at all; a branch whose disclosed name
* is printed inside one of the official pages' titles or headings lands on
* that card (`#business-N`), and any other branch lands at the top of the
* detail page. The match is mechanical and strict — normalised name
* containment only, no similarity scoring — because a wrong landing would
* assert a correspondence between the filing's segment and the official
* site's page that neither source states. Measured on the committed layer
* (78 companies, 219 branches): 34 branches in 21 companies match.
*/

/** Names too generic to assert a correspondence ("その他" matches anything). */
const GENERIC_NAMES = new Set(["その他", "その他事業", "事業", "部門"]);

function normalizeName(value: string | undefined): string {
return (value?? "")
.normalize("NFKC")
.toLowerCase()
.replace(/[\s　・/／\-－—_()（）[\]「」『』:：,、。．.]+/g, "");
}

/** Drop a trailing 事業/部門/セグメント so 空港内不動産 meets 空港内不動産事業. */
function stripBusinessSuffix(normalized: string): string {
for (const suffix of ["事業セグメント", "セグメント", "事業", "部門"]) {
if (normalized.endsWith(suffix) && normalized.length > suffix.length + 1) {
return normalized.slice(0, -suffix.length);
}
}
return normalized;
}

function branchNames(business: Business): string[] {
if (GENERIC_NAMES.has(normalizeName(business.name))) return [];
const names = new Set(
[business.name, business.shortName]
.map((name) => stripBusinessSuffix(normalizeName(name)))
.filter((name) => name.length >= 3),
);
return [...names];
}

/**
* Index of the official-site page whose title or headings print this
* branch's disclosed name, or null when none does. First match wins; the
* pages are capped at six and ordered as the official site presents them.
*/
export function matchedBusinessDetailPage(
business: Business,
detail: CompanyBusinessDetail,
): number | null {
const names = branchNames(business);
if (names.length === 0) return null;
for (let index = 0; index < detail.pages.length; index += 1) {
const page = detail.pages[index];
const texts = [page.title,...page.headings].map((text) =>
stripBusinessSuffix(normalizeName(text)),
);
if (names.some((name) => texts.some((text) => text.includes(name)))) {
return index;
}
}
return null;
}

/** Anchor id of a detail card, shared by the link and the card itself. */
export function businessDetailAnchor(pageIndex: number): string {
return `business-${pageIndex + 1}`;
}

/** Where a branch node links: its matched card on the company page's
 * business tab (integrated 2026-12-22), else the official-detail block. */
export function businessDetailHref(
companyId: string,
business: Business,
detail: CompanyBusinessDetail,
): string {
const matched = matchedBusinessDetailPage(business, detail);
const base = `/companies/${companyId}`;
return matched === null? `${base}#business-detail-official`: `${base}#${businessDetailAnchor(matched)}`;
}
