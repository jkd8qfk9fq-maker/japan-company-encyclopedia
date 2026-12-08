import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * The price ladder on /premium (JCE-234, 不足10): the four existing steps — free, the ¥390
 * diagnosis plan, the ¥1,100 premium beta, and the companies-and-schools form — shown in one
 * place. The section arranges what already exists; it must not move a price, the free/paid
 * boundary, or the beta measurement terms, and it must keep the two paid plans distinct: the
 * ¥390 plan does not open the company report (JCE-140), and the form step carries no price
 * and no product offer (JCE-228).
 */
const premium = readFileSync("src/app/premium/page.tsx", "utf8");
const ladder = premium.slice(premium.indexOf('id="premium-ladder"'), premium.indexOf('id="premium-signup"'));

describe("the plan ladder on /premium (JCE-234)", () => {
  it("shows the four steps in order, at their existing prices", () => {
    const steps = ["無料", "月額390円", "月額1,100円", "企業・学校の方へ"].map((label) => ladder.indexOf(label));
    for (const at of steps) expect(at).toBeGreaterThanOrEqual(0);
    expect([...steps].sort((a, b) => a - b)).toEqual(steps);
  });

  it("keeps the two paid plans distinct", () => {
    expect(ladder).toContain("企業レポート（分析レイヤー）はこのプランでは開きません");
    expect(ladder).toContain("学習のレッスン自体は無料のままです");
  });

  it("sends each step to its existing destination, and gives the form step no price", () => {
    expect(ladder).toContain("DIAGNOSIS_URL");
    expect(ladder).toContain("plan/");
    expect(ladder).toContain("#premium-signup");
    expect(ladder).toContain("BTOB_INQUIRY_FORM_URL");
    expect(ladder).toContain("価格表ではなく、相談の受け皿");
  });
});
