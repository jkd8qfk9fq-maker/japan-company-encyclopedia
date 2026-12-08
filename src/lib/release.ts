import releasedWithNotesJson from "@/data/released-with-notes.json";
import releasedWithPrintedBlanksJson from "@/data/released-with-printed-blanks.json";
import releasedFiguresOnlyJson from "@/data/released-figures-only.json";
import { checkCompany, type ContentContext } from "@/lib/content/integrity";
import { parseContent, releasedWithNotesSchema, releasedWithPrintedBlanksSchema, releasedFiguresOnlySchema } from "@/lib/content/schemas";
import type { Company } from "@/types/company";

/**
 * Needs-attention entries released with their notes shown (JCE-057): the notes record facts a reader should know —
 * a tender offer, an event after the balance-sheet date, a stock split, the basis a table follows — not something
 * missing or doubtful. An explicit list, reviewed and committed, so what is public never depends on a guess at runtime.
 */
const releasedWithNotes = new Set(
  parseContent(releasedWithNotesSchema, releasedWithNotesJson, "src/data/released-with-notes.json").companies,
);

/**
 * Needs-attention entries released although the filing's five-year table itself prints a blank (JCE-212): the
 * blank is the 有価証券報告書's own "－" — a year with no revenue booked, a first consolidated year that prints
 * the balance sheet only, a year the company did no business — never a figure that could not be extracted.
 * The notes state which, as a fact. An explicit list, like JCE-057.
 */
const releasedWithPrintedBlanks = new Set(
  parseContent(releasedWithPrintedBlanksSchema, releasedWithPrintedBlanksJson, "src/data/released-with-printed-blanks.json").companies,
);

/** The integrity problem a printed blank raises when an entry is read as `published` (JCE-212 waives only this). */
const PRINTED_BLANK_PROBLEM_PREFIX = "財務: 確認できない数値（空欄）";

/**
 * Figures-only entries released as figures-only pages (JCE-211): formerly listed companies whose delisting a
 * primary source confirms, published with their figures and sources and no written sections. The map value is
 * the delisting date (ISO) when JPX's delisted list gives one. An explicit list, like JCE-057.
 */
const releasedFiguresOnly = new Map(
  parseContent(releasedFiguresOnlySchema, releasedFiguresOnlyJson, "src/data/released-figures-only.json").companies.map(
    (c) => [c.id, c.delistedOn] as const,
  ),
);

/**
 * The integrity problems a figures-only entry raises when read as `published` by definition — no written
 * description, and no industry classification (classifying is a judgement nobody has made for these entries).
 * JCE-211 waives exactly these two; every other problem still counts.
 */
const FIGURES_ONLY_PROBLEM_PREFIXES = ["一文の説明がありません", "業界: 主な業界をちょうど1つ選んでください"];

/**
 * The public note of a released figures-only page (JCE-211): a fixed form — the delisting fact and date when a
 * primary source confirms one, that the page carries figures only, and the filing the figures rest on (the
 * latest period's 有価証券報告書). Nothing about the company's business or history is stated, because none is
 * written for these entries.
 */
export function figuresOnlyNoteText(company: Pick<Company, "financials">, delistedOn?: string): string {
  const latest = company.financials.reduce((a, b) => (b.periodEnd > a.periodEnd ? b : a));
  const date = delistedOn
    ? `（${Number(delistedOn.slice(0, 4))}年${Number(delistedOn.slice(5, 7))}月${Number(delistedOn.slice(8, 10))}日に上場廃止）`
    : "";
  return `かつて上場していた企業です${date}。このページは財務数値のみを掲載しています。数値は${latest.fiscalYear}の有価証券報告書に基づきます。`;
}

/**
 * The release line: what a reader of the public site can see. A company is released when its page
 * has been written and passed the gates (`published`), or when it is a `needs-attention` entry on the reviewed list
 * of JCE-057 — its page then shows the notes — or a `figures-only` entry on the reviewed list of JCE-211, whose
 * page shows its figures and the fixed release note. Unlisted `figures-only` and the other `needs-attention`
 * entries stay in the repository and in the admin editor, but have no public page — they are not listed, not
 * searched, not in the sitemap, not linked from another company, and their URL is a 404.
 */
export function isReleased(company: Pick<Company, "id" | "status">): boolean {
  return (
    company.status.state === "published" ||
    (company.status.state === "needs-attention" && (releasedWithNotes.has(company.id) || releasedWithPrintedBlanks.has(company.id))) ||
    (company.status.state === "figures-only" && releasedFiguresOnly.has(company.id))
  );
}

/**
 * A released figures-only entry (JCE-211): public, but with no written sections — figures and the fixed
 * release note only. Such a page stays live and linked, but is kept out of the search index and the sitemap
 * (JCE-232): it is the same judgement that already keeps ads off it (JCE-054). When the entry is written
 * and published normally, this turns false and the page returns to the index on its own.
 */
export function isFiguresOnlyReleased(company: Pick<Company, "id" | "status">): boolean {
  return company.status.state === "figures-only" && releasedFiguresOnly.has(company.id);
}

/**
 * The notes of a released entry, as a reader sees them: the entry's own notes for a released needs-attention
 * entry (JCE-057, JCE-212), the fixed composed note for a released figures-only entry (JCE-211); none otherwise.
 */
export function publicNotes(company: Pick<Company, "id" | "status" | "financials">): string[] {
  if (company.status.state === "figures-only") {
    if (!releasedFiguresOnly.has(company.id) || company.financials.length === 0) return [];
    return [figuresOnlyNoteText(company, releasedFiguresOnly.get(company.id))];
  }
  if (company.status.state !== "needs-attention" || (!releasedWithNotes.has(company.id) && !releasedWithPrintedBlanks.has(company.id))) return [];
  // The editors' notes start with the section they concern ("businessModel: …"): the reader needs the fact, not the
  // field name. One fact written against two sections appears once.
  const seen = new Set<string>();
  return company.status.notes
    .map((n) => n.replace(/^[A-Za-z]+:\s*/, "").trim())
    .filter((n) => n.length > 0 && !seen.has(n) && seen.add(n));
}

export type Readiness = {
  /** Would promoting this entry to `published` leave the integrity rules satisfied, with nothing left to review? */
  ready: boolean;
  /** What the integrity rules would reject if the entry were `published` — what is still missing or wrong. */
  problems: string[];
  /** Review notes a person has to resolve first (`needs-attention` entries). */
  notes: string[];
};

/**
 * Release readiness: the same rules the published tier is held to (checkCompany), applied to an entry as if it
 * were already `published`. The operator-only draft console shows this next to every unreleased entry. It decides
 * nothing — promotion is still a commit — it only says what stands between the entry and the public site.
 */
export function releaseReadiness(company: Company, context: ContentContext): Readiness {
  const checked = checkCompany({ ...company, status: { state: "published" } }, context);
  // JCE-212: for an entry on the printed-blanks list, the blank problem is the filing's own printed "－",
  // accepted by that decision — it is the only problem the list waives; everything else still counts.
  // JCE-211: for an entry on the figures-only list, the missing description and the missing industry
  // classification are the definition of the tier, waived the same way; every other problem (a blank
  // figure, a bad citation, a statement that disagrees with the five-year record) still counts.
  const problems = releasedWithPrintedBlanks.has(company.id)
    ? checked.filter((p) => !p.startsWith(PRINTED_BLANK_PROBLEM_PREFIX))
    : releasedFiguresOnly.has(company.id)
      ? checked.filter((p) => !FIGURES_ONLY_PROBLEM_PREFIXES.some((prefix) => p.startsWith(prefix)))
      : checked;
  const notes = company.status.state === "needs-attention" ? company.status.notes : [];
  return { ready: problems.length === 0 && notes.length === 0, problems, notes };
}
