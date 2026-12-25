import { describe, expect, it } from "vitest";
import { matchMatters } from "../src/lib/audit-matters";
import { auditMatters } from "../src/lib/audit-matters-data";

const company = (id: string, titles: string[], industry = "banking") => ({ id, name: id, industry, periodEnd: "2026-03-31", titles });

describe("key audit matters across companies (JCE-415)", () => {
  const data = [company("a", ["のれんの評価", "ソフトウェアの資産計上"]), company("b", ["固定資産の減損"], "retail")];

  it("keeps the titles with every word, and either spelling of ソフトウエア", () => {
    expect(matchMatters(data, "のれん 評価", null)).toEqual([company("a", ["のれんの評価"])]);
    expect(matchMatters(data, "ソフトウエア", null).map((c) => c.titles)).toEqual([["ソフトウェアの資産計上"]]);
    expect(matchMatters(data, " ", "retail").map((c) => c.id)).toEqual(["b"]);
  });

  it("lists titles, never a sentence of the auditor's text", () => {
    expect(auditMatters.companies.length).toBeGreaterThan(3000);
    expect(auditMatters.companies.flatMap((c) => c.titles).filter((t) => /。$/.test(t))).toEqual([]);
  });
});
