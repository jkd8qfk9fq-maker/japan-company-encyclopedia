import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CONTACT_SIGNUP_FORM_URL } from "@/lib/contact-signup";
import { BTOB_INQUIRY_FORM_URL, CONTACT_FORM_URL } from "@/lib/support";

/**
 * The hand-raising point for companies and schools (JCE-228, 解決案9): one line in the footer
 * and on /about, leading to its own form — never a business page, and never either existing
 * form, so the monthly count of these inquiries stays separate from the notice-signup tally
 * (JCE-193) and from general contact. The click is counted by the name btob_inquiry_click
 * only; the form's own answer count is the true figure. These assertions pin that wiring.
 */
describe("the company and school inquiry point (JCE-228)", () => {
  it("leads to its own form, apart from both existing forms", () => {
    expect(BTOB_INQUIRY_FORM_URL).toMatch(/^https:\/\/docs\.google\.com\/forms\/d\/e\/.+\/viewform$/);
    expect(BTOB_INQUIRY_FORM_URL).not.toBe(CONTACT_FORM_URL);
    expect(BTOB_INQUIRY_FORM_URL).not.toBe(CONTACT_SIGNUP_FORM_URL);
  });

  it("counts the click by name only, inside the consent guard's event set", () => {
    const guard = readFileSync("src/lib/analytics/guard.ts", "utf8");
    expect(guard).toContain('"btob_inquiry_click"');
    // The existing events keep their names; this point adds one, it renames none.
    expect(guard).toContain('"contact_given"');
  });

  it("stands as one line in the footer and on /about, in both languages", () => {
    const footer = readFileSync("src/components/navigation/site-footer.tsx", "utf8");
    expect(footer).toContain("BTOB_INQUIRY_FORM_URL");
    expect(footer).toContain('event="btob_inquiry_click"');
    expect(footer).toContain("企業・学校の方へ");
    expect(footer).toContain("For companies and schools");

    const about = readFileSync("src/app/about/page.tsx", "utf8");
    expect(about).toContain("BTOB_INQUIRY_FORM_URL");
    expect(about).toContain('event="btob_inquiry_click"');
    expect(about).toContain("企業・学校の方へ");
    expect(about).toContain("For companies and schools");
  });

  it("is not a business page", () => {
    expect(existsSync("src/app/business")).toBe(false);
  });

  it("says what is collected on /privacy", () => {
    const privacy = readFileSync("src/app/privacy/page.tsx", "utf8");
    expect(privacy).toContain("企業・学校の方へ向けた専用フォームで受け取るお名前・組織名・メールアドレス・関心内容");
  });
});
