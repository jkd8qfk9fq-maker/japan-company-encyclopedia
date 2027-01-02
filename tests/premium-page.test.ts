import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { FIELD_IDS } from "@/lib/screening";

/** The premium page describes the report; these hold it to what the report really has (JCE-429). */
const page = readFileSync("src/app/premium/page.tsx", "utf8");
const report = readFileSync("src/components/company/company-report.tsx", "utf8");

describe("/premium", () => {
  it("lists the report's own chapters, in the report's order", () => {
    const names = (source: string) => [...source.matchAll(/title: (?:<T m=)?\{+ ?ja: "([^"]+)", en: "([^"]+)"/g)].map((m) => `${m[1]}|${m[2]}`);
    const listed = names(page.slice(page.indexOf("const CHAPTERS"), page.indexOf("type Mark")));
    const real = names(report.slice(report.indexOf("const chapters = ["), report.indexOf(".filter((c) => c.shown)")));
    expect(real.length).toBeGreaterThan(5);
    expect(listed).toEqual(real);
    // The count is written out in the sentence above the list: it said nine for a list of eleven (2027-01-02).
    expect(page).toContain(`最大${listed.length}章`);
    expect(page).toContain(`Up to ${listed.length} chapters`);
  });

  it("counts the axes and the ready-made pairs from the map's own lists", () => {
    expect(page).toContain("FIELD_IDS.length");
    expect(page).toContain("MAP_PRESETS.length");
    expect(FIELD_IDS.length).toBeGreaterThan(30);
  });

  it("does not advertise printing, and ranks no company", () => {
    const copy = page.slice(page.indexOf("export const metadata"), page.indexOf("/**\n * The premium explainer")) + page.slice(page.indexOf("const CHAPTERS"));
    expect(copy).not.toMatch(/印刷|PDF|print/i);
    expect(copy).not.toMatch(/おすすめ|優良|割安|有望/);
  });

  it("has one paid destination", () => {
    expect([...page.matchAll(/event="begin_checkout"/g)]).toHaveLength(1);
    expect([...page.matchAll(/href=\{BETA_PAYMENT_URL\}/g)]).toHaveLength(1);
  });
});
