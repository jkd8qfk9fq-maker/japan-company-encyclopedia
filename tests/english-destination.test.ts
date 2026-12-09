import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DiagnosisCta } from "@/components/article/diagnosis-cta";

/** JCE-257 (roadmap 82): the English reader ends at the same single destination, and English demand is counted. */
describe("english destination", () => {
  it("ends articles and features at the quiz in both languages, saying the quiz is in Japanese", () => {
    const html = renderToStaticMarkup(createElement(DiagnosisCta));
    expect(html).toContain('data-l="ja"');
    expect(html).toContain('data-l="en"');
    expect(html).toContain("Take the Company Type Quiz");
    expect(html).toContain("free, in Japanese");
    expect(html).toContain("https://shindan.kigyo-hyakka.com/");
  });

  it("counts a switch into English by event name only", () => {
    const guard = readFileSync("src/lib/analytics/guard.ts", "utf8");
    expect(guard).toContain('"language_to_english"');
    const picker = readFileSync("src/components/i18n/language-picker.tsx", "utf8");
    expect(picker).toContain('trackEvent("language_to_english")');
    expect(picker).toContain('before !== "en"');
  });
});
