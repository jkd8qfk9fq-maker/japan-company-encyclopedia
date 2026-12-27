import { describe, expect, it } from "vitest";
import { gbizPatentSubsidySchema } from "@/lib/content/schemas";

/** 特許・補助金 (JCE-446): the aggregated gBizINFO layer's shape. Fixtures are synthetic. */
describe("gbizPatentSubsidySchema", () => {
  it("accepts an aggregated patent and subsidy entry", () => {
    const parsed = gbizPatentSubsidySchema.parse({
      asOf: "2026-12-28",
      checked: ["example-company"],
      companies: {
        "example-company": {
          patent: {
            total: 12,
            trademark: 3,
            byYear: [{ year: 2023, count: 2 }],
            topClasses: [{ code: "G01N", name: "測定；試験", count: 5 }],
            recent: [{ registrationNumber: "7000000", applicationDate: "2023-01-01", title: "架空の装置" }],
          },
          subsidy: [
            { dateOfApproval: "2024-04-01", title: "架空補助事業", amount: "1000000", department: "経済産業省" },
          ],
        },
      },
    });
    expect(parsed.companies["example-company"].patent?.total).toBe(12);
  });

  it("accepts a negative subsidy amount as printed (repayments and the like)", () => {
    const parsed = gbizPatentSubsidySchema.parse({
      asOf: "2026-12-28",
      checked: ["example-company"],
      companies: {
        "example-company": {
          subsidy: [{ dateOfApproval: "2024-04-01", title: "架空補助事業", amount: "-1000000", department: "" }],
        },
      },
    });
    expect(parsed.companies["example-company"].subsidy?.[0].amount).toBe("-1000000");
  });

  it("rejects a subsidy amount that is not a plain integer string", () => {
    expect(() =>
      gbizPatentSubsidySchema.parse({
        asOf: "2026-12-28",
        checked: [],
        companies: {
          "example-company": {
            subsidy: [{ dateOfApproval: "2024-04-01", title: "架空補助事業", amount: "約100万円", department: "" }],
          },
        },
      }),
    ).toThrow();
  });
});
