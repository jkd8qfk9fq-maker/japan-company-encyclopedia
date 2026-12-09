import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const page = readFileSync("src/app/recruiting/page.tsx", "utf8");

describe("recruiting company-understanding sample (JCE-252, roadmap 65)", () => {
  it("the sample is a live company page, not invented recruiting copy", () => {
    expect(page).toContain('href="/companies/toyota"');
    expect(existsSync("src/data/companies/toyota.json")).toBe(true);
  });
  it("one destination: the BtoB inquiry form, measured by name only", () => {
    expect(page).toContain("BTOB_INQUIRY_FORM_URL");
    expect(page).toContain('event="recruiting_to_btob"');
  });
  it("states no price and keeps annotations at the bottom", () => {
    expect(page).not.toMatch(/月額|円\/|¥/);
    expect(page.indexOf("注釈・出典")).toBeGreaterThan(page.indexOf("採用の場面での使い方"));
  });
});
