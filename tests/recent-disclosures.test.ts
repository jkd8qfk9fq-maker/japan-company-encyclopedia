import { describe, expect, it } from "vitest";
import { groupByDate, recentDisclosures } from "@/lib/recent-disclosures";
import type { Disclosure } from "@/types/disclosure";

const filing = (docId: string, submittedAt: string): Disclosure => ({
  docId,
  submittedAt,
  docTypeCode: "160",
  title: "半期報告書",
});

describe("recentDisclosures (JCE-244)", () => {
  it("flattens every company, newest first, with stable tie-breaking", () => {
    const result = recentDisclosures({
      beta: [filing("S2", "2026-12-01"), filing("S1", "2026-12-05")],
      alpha: [filing("S3", "2026-12-05")],
    });
    expect(result.map((f) => f.docId)).toEqual(["S3", "S1", "S2"]);
    expect(result[0].companyId).toBe("alpha");
  });

  it("caps the list at the limit", () => {
    const many = Object.fromEntries(
      Array.from({ length: 10 }, (_, i) => [`c${i}`, [filing(`S${i}`, "2026-12-01")]]),
    );
    expect(recentDisclosures(many, 3)).toHaveLength(3);
  });

  it("groups consecutive filings by date", () => {
    const groups = groupByDate(
      recentDisclosures({
        a: [filing("S1", "2026-12-05"), filing("S2", "2026-12-01")],
        b: [filing("S3", "2026-12-05")],
      }),
    );
    expect(groups.map((g) => [g.date, g.filings.length])).toEqual([
      ["2026-12-05", 2],
      ["2026-12-01", 1],
    ]);
  });
});
