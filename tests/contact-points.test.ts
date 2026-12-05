import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CONTACT_PURPOSE_EARNINGS, CONTACT_PURPOSE_LEARNING, contactSignupUrl } from "@/lib/contact-signup";

/**
 * The contact points on this side (JCE-193, 解決案4 points ②③): after a prediction is saved and
 * on a lesson's completion screen, a small link leads out to the one Google Form — the purpose
 * prefilled, the company's official name along only for the earnings notice. The site itself
 * collects and stores nothing; the click is counted by the name contact_given only, on the way
 * to the form, because a form submission cannot be observed from here (the form's own answer
 * count is the true figure). These assertions pin that wiring.
 */
describe("the contact form's prefilled addresses (JCE-193)", () => {
  it("carries the purpose verbatim, and the company only for the earnings notice", () => {
    const earnings = new URL(contactSignupUrl(CONTACT_PURPOSE_EARNINGS, "株式会社アクシーズ"));
    expect(earnings.searchParams.get("usp")).toBe("pp_url");
    expect(earnings.searchParams.get("entry.1777692072")).toBe("決算が出たら知らせる");
    expect(earnings.searchParams.get("entry.1567156817")).toBe("株式会社アクシーズ");
    const learning = new URL(contactSignupUrl(CONTACT_PURPOSE_LEARNING));
    expect(learning.searchParams.get("entry.1777692072")).toBe("学習の続きを知らせる");
    expect(learning.searchParams.get("entry.1567156817")).toBeNull();
  });
});

describe("the contact points' wiring (JCE-193)", () => {
  it("counts the click by name only, inside the consent guard's event set", () => {
    const guard = readFileSync("src/lib/analytics/guard.ts", "utf8");
    expect(guard).toContain('"contact_given"');
  });

  it("offers the earnings notice in the prediction panel, only to a reader who predicted", () => {
    const panel = readFileSync("src/components/engagement/prediction-panel.tsx", "utf8");
    expect(panel).toContain('event="contact_given"');
    expect(panel).toContain("CONTACT_PURPOSE_EARNINGS");
    expect(panel).toContain("data.officialName ?? data.name");
    // The offer stands behind the recorded prediction, never in the panel's plain state.
    expect(panel).toContain("current.length > 0");
    expect(panel.indexOf("current.length > 0")).toBeLessThan(panel.indexOf('event="contact_given"'));
  });

  it("offers the learning notice on the lesson completion screen", () => {
    const player = readFileSync("src/components/engagement/lesson-player.tsx", "utf8");
    expect(player).toContain('event="contact_given"');
    expect(player).toContain("CONTACT_PURPOSE_LEARNING");
    // Inside the lesson player's completion render, not in the review player's.
    const lessonComplete = player.indexOf("レッスン完了");
    expect(player.indexOf('event="contact_given"')).toBeGreaterThan(lessonComplete);
  });

  it("says what is collected on /privacy", () => {
    const privacy = readFileSync("src/app/privacy/page.tsx", "utf8");
    expect(privacy).toContain('id: "contact-signup"');
    expect(privacy).toContain("集めるのはメールアドレスだけです");
    expect(privacy).toContain("宛先の一覧から外します");
  });
});
