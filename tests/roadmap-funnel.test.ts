import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// JCE-236: the funnel's missing click events and the verification line near the
// company page entrance. Event names only, after consent (JCE-056 unchanged).
const read = (path: string) => readFileSync(path, "utf8");

describe("roadmap funnel measurement (JCE-236)", () => {
  it("registers the new event names in the analytics guard", () => {
    const guard = read("src/lib/analytics/guard.ts");
    for (const name of ["home_to_diagnosis", "company_to_learn", "company_to_feature", "verification_click"]) {
      expect(guard).toContain(`"${name}"`);
    }
  });

  it("counts the home diagnosis banner click", () => {
    expect(read("src/components/home/course-start-link.tsx")).toContain('trackEvent("home_to_diagnosis")');
  });

  it("counts company page exits to learn and features", () => {
    const editorial = read("src/components/company/editorial-links.tsx");
    expect(editorial).toContain('event="company_to_learn"');
    expect(editorial).toContain('event="company_to_feature"');
  });

  it("shows the verification line near the company page entrance", () => {
    const view = read("src/components/company/company-view.tsx");
    expect(view).toContain("数字の出典は有価証券報告書（EDINET）です。");
    expect(view).toContain('event="verification_click"');
    expect(view).toContain("/about#verification-heading");
  });
});
