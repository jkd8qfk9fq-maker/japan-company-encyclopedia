import { describe, expect, it } from "vitest";
import { oddPeriodMonths, oddPeriodNote } from "@/lib/fiscal-period";
import type { Company } from "@/types/company";

const company = (before: string, start: string, end: string) => ({
  sources: [{ id: "s", title: `有価証券報告書－第9期(${start}－${end})` }],
  financials: [{ periodEnd: end.replaceAll("/", "-"), sourceIds: ["s"] }, { periodEnd: before, sourceIds: ["s"] }],
}) as unknown as Company;

describe("the months a newest year covers (JCE-378)", () => {
  it("reads the printed period, whole months and years that run from the 21st", () => {
    expect(oddPeriodMonths(company("2025-03-31", "2025/04/01", "2025/12/31"))).toBe(9);
    expect(oddPeriodMonths(company("2025-02-28", "2025/03/01", "2026/02/28"))).toBeNull();
    expect(oddPeriodMonths(company("2025-02-20", "2025/02/21", "2026/02/20"))).toBeNull();
    expect(oddPeriodMonths(company("2025-03-31", "2025/04/01", "2026/07/31"))).toBe(16);
    expect(oddPeriodMonths(company("2026-04-30", "2026/05/01", "2026/05/08"))).toBe(0);
    expect(oddPeriodNote(0).ja).toBe("1か月未満の決算");
  });

  it("says nothing about a missing year or a new holding company's first report", () => {
    expect(oddPeriodMonths(company("2023-03-31", "2025/04/01", "2026/03/31"))).toBeNull();
    expect(oddPeriodMonths(company("2025-05-31", "2025/12/01", "2026/05/31"))).toBeNull();
  });
});
