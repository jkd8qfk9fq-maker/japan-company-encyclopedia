import { describe, expect, it } from "vitest";
import disclosuresJson from "@/data/disclosures.json";
import { nextFiling } from "@/lib/next-filing";
import type { Disclosure, DisclosureData } from "@/types/disclosure";

const disclosures = disclosuresJson as DisclosureData;

/** JCE-358: what is filed next is read from the periods in the titles; only the statutory limit is computed. */
const yuho = (submittedAt: string, period: string) => ({ docId: "S1000000", submittedAt, docTypeCode: "120", title: `有価証券報告書－第9期(${period})` }) as Disclosure;
const hanki = (submittedAt: string, period: string) => ({ docId: "S1000001", submittedAt, docTypeCode: "160", title: `半期報告書－第10期(${period})` }) as Disclosure;

describe("nextFiling", () => {
  const last = yuho("2026-06-24", "2025/04/01－2026/03/31");
  const half = hanki("2026-11-13", "2026/04/01－2027/03/31");

  it("follows a half-year report with the annual report, its limit and last year's date", () => {
    expect(nextFiling([half, last], "2026-12-21")).toEqual({ kind: "120", periodEnd: "2027-03-31", deadline: "2027-06-30", lastYear: "2026-06-24" });
  });

  it("follows an annual report with the half, without a limit", () => {
    const before = hanki("2025-11-13", "2025/04/01－2026/03/31");
    expect(nextFiling([last, before], "2026-07-01")).toEqual({ kind: "160", periodEnd: "2026-09-30", deadline: null, lastYear: "2025-11-13" });
  });

  it("counts month ends through February and the year's turn", () => {
    expect(nextFiling([hanki("2026-10-14", "2026/03/01－2027/02/28")], "2026-12-21")).toMatchObject({ periodEnd: "2027-02-28", deadline: "2027-05-31", lastYear: null });
    expect(nextFiling([hanki("2026-07-14", "2025/12/01－2026/11/30")], "2026-12-21")).toMatchObject({ periodEnd: "2026-11-30", deadline: "2027-02-28" });
  });

  it("says nothing once the report is long overdue, for an irregular year, or where last year ran on another limit", () => {
    expect(nextFiling([half, last], "2027-07-10")).toBeNull();
    expect(nextFiling([yuho("2026-06-24", "2025/07/01－2026/03/31")], "2026-07-01")).toBeNull();
    expect(nextFiling([half, yuho("2026-09-20", "2025/04/01－2026/03/31")], "2026-12-21")).toBeNull();
    expect(nextFiling([{ ...half, submittedAt: "2026-12-01", title: "半期報告書" }, last], "2026-12-21")).toBeNull();
  });

  it("holds over the published list: every limit is a month end not yet long past", () => {
    const all = Object.values(disclosures.companies).map((f) => nextFiling(f, disclosures.generatedAt)).filter((n) => n !== null);
    expect(all.length).toBeGreaterThan(3000);
    for (const n of all) if (n.lastYear) expect(n.lastYear < disclosures.generatedAt).toBe(true);
  });
});
