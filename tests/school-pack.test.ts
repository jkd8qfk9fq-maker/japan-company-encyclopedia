import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { LESSON_CATALOG } from "@/lib/micro-lessons";

const page = readFileSync("src/app/school/page.tsx", "utf8");

describe("school material pack (JCE-251, roadmap 64)", () => {
  it("contents come from the live lesson catalogue, not invented material", () => {
    expect(page).toContain("LESSON_CATALOG");
    expect(LESSON_CATALOG.length).toBeGreaterThan(0);
    expect(LESSON_CATALOG[0]!.lessons.length).toBeGreaterThan(0);
  });
  it("one destination: the BtoB inquiry form, measured by name only", () => {
    expect(page).toContain("BTOB_INQUIRY_FORM_URL");
    expect(page).toContain('event="school_to_btob"');
  });
  it("states no price and keeps annotations at the bottom", () => {
    expect(page).not.toMatch(/月額|円\/|¥/);
    expect(page.indexOf("注釈・出典")).toBeGreaterThan(page.indexOf("教材パックの目次"));
  });
});
