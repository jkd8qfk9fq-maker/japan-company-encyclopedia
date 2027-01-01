import { describe, expect, it } from "vitest";
import data from "../src/data/industry-indicators.json";
import { companies } from "../src/data/companies";
import { companyExposures } from "../src/lib/company-exposure";
import { industryIndicatorsSchema } from "../src/lib/content/schemas";
import { topicShareOf } from "../src/lib/filing-topics";
import { indicatorsForIndustry, stands } from "../src/lib/indicators";
import { UI_DICTIONARY_EN } from "../src/lib/ui-dictionary-en";
import type { Company, IndustryId } from "../src/types/company";

/** JCE-468: no indicator stands beside an industry without saying what that rests on. */
describe("industry ↔ indicator links", () => {
  it("drop a link the filings no longer support, and keep the others", () => {
    const risk = (industryId: IndustryId, topic: string) => stands({ industryId, basis: { kind: "filing-risk", topic } });
    expect(risk("automotive", "exchange-rate")).toBe(true);
    expect(risk("pharmaceuticals", "public-works")).toBe(false); // nobody writes it
    expect(risk("funeral-memorial", "raw-materials")).toBe(false); // half of eight companies is four
    expect(risk("automotive", "no-such-topic")).toBe(false);
    expect(stands({ industryId: "it", basis: { kind: "editorial" } })).toBe(true);
  });

  it("cover the twelve industries asked for (banks and insurers are in finance), each with a link that is not only the editors' choice", () => {
    for (const id of ["semiconductors", "electronics", "automotive", "finance", "real-estate", "construction", "food", "retail", "transportation", "chemicals", "energy"] as IndustryId[]) {
      const grounded = indicatorsForIndustry(id).filter((l) => l.basis.kind !== "editorial");
      expect(grounded.length, id).toBeGreaterThanOrEqual(3);
    }
  });

  it("have English for the note and for the statistic's category", () => {
    for (const l of industryIndicatorsSchema.parse(data).links) {
      expect(l.noteEn ?? UI_DICTIONARY_EN[l.note], l.note).toBeTruthy();
      if (l.basis.kind === "public-statistic") expect(UI_DICTIONARY_EN[l.basis.covers], l.basis.covers).toBeTruthy();
    }
  });

  it("count within one industry", () => {
    const share = topicShareOf("exchange-rate", "automotive")!;
    expect(share.mentions).toBeLessThanOrEqual(share.companies);
  });
});

describe("what a company discloses", () => {
  const by = (c: Company) => Object.fromEntries(companyExposures(c).map((e) => [e.key, e]));
  const base = companies.find((c) => c.regionalRevenue && c.interestBearingDebt)!;

  it("is the filing's own figure, or said to be missing — never an industry's figure in its place", () => {
    const held = by(base);
    expect([held.overseas!.kind, held.debt!.kind]).toEqual(["filing", "filing"]);
    const bare = by({ ...base, regionalRevenue: undefined, regionalRevenueAbsence: undefined, interestBearingDebt: undefined });
    expect([bare.overseas!.kind, bare.debt!.kind]).toEqual(["none", "none"]);
    for (const e of Object.values(bare)) expect(e.text.ja).not.toMatch(/\d/);
  });

  it("takes an omission stated by the filing for a disclosure, and a note not read yet for a gap", () => {
    const absent = (reason: "mostly-home" | "home-only" | "other-note") =>
      by({ ...base, regionalRevenue: undefined, regionalRevenueAbsence: { reason, fiscalYear: "2026年3月期", periodEnd: "2026-03-31", sourceIds: [] } }).overseas!.kind;
    expect([absent("mostly-home"), absent("home-only"), absent("other-note")]).toEqual(["filing", "filing", "none"]);
  });

  it("leaves no Japanese in the English", () => {
    for (const c of companies.slice(0, 400)) for (const e of companyExposures(c)) for (const t of [e.label, e.text, e.detail]) if (t) expect(t.en, `${c.id} ${t.en}`).not.toMatch(/[ぁ-んァ-ヶ一-龠]/);
  });
});
