import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * The steps on /premium (JCE-234, 不足10; JCE-431): free, the ¥1,100 premium beta, and the
 * companies-and-schools form, in one place. The diagnosis has been free in full since 2026-11-28,
 * so no reader-facing page may offer its old ¥390 plan or send a reader to its plan page, which
 * no longer exists. The form step carries no price and no product offer (JCE-228).
 */
const read = (path: string) => readFileSync(path, "utf8");
const premium = read("src/app/premium/page.tsx");
const ladder = premium.slice(premium.indexOf('id="premium-ladder"'), premium.indexOf('id="premium-signup"'));

describe("the plan ladder on /premium (JCE-234, JCE-431)", () => {
  it("shows the three steps in order, at their existing prices", () => {
    const steps = ['ja: "無料"', "月額1,100円", "企業・学校の方へ"].map((label) => ladder.indexOf(label));
    for (const at of steps) expect(at).toBeGreaterThanOrEqual(0);
    expect([...steps].sort((a, b) => a - b)).toEqual(steps);
    expect(ladder.match(/<li /g)).toHaveLength(3);
  });

  it("says the diagnosis is free in full, and keeps the lessons free", () => {
    expect(ladder).toContain("企業タイプ診断（全機能無料）");
    expect(ladder).toContain("学習のレッスン自体は無料のままです");
  });

  it("sends each step to its existing destination, and gives the form step no price", () => {
    expect(ladder).toContain("DIAGNOSIS_URL");
    expect(ladder).toContain("#premium-signup");
    expect(ladder).toContain("BTOB_INQUIRY_FORM_URL");
    expect(ladder).toContain("価格表ではなく、相談の受け皿");
  });

  it.each([
    "src/app/premium/page.tsx",
    "src/app/help/page.tsx",
    "src/app/terms-of-use/page.tsx",
    "src/app/tokushoho/page.tsx",
    "src/components/industry/job-path.tsx",
  ])("%s offers no paid diagnosis plan", (path) => {
    const page = read(path);
    expect(page).not.toMatch(/390/);
    expect(page).not.toContain("DIAGNOSIS_URL}plan/");
    expect(page).not.toMatch(/診断[^。"]{0,12}プレミアムプラン/);
  });
});
