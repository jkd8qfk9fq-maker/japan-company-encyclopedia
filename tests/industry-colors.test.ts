import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { INDUSTRY_IDS } from "@/types/company";

/**
 * F 産業色 (JCE-340): on palette A the accent and hero tint take the primary
 * industry's colour. Ground and text never move, so the only readability risk
 * is the accent itself — text-seal carries small figures — hence every
 * industry accent, light and dark, is held to 4.5:1 against its ground here.
 * Palette B must stay untouched, and screens that mix industries (compare)
 * must carry no data-industry, so colours never compete there.
 */
const css = readFileSync("src/app/globals.css", "utf8");

function accent(selectorPrefix: string, id: string): string {
  const match = css.match(
    new RegExp(`${selectorPrefix} \\[data-industry="${id}"\\] \\{ --industry-accent: (#[0-9a-f]{6}); \\}`),
  );
  if (!match) throw new Error(`no industry accent for ${id} under ${selectorPrefix}`);
  return match[1];
}

function luminance(hex: string): number {
  const channel = (value: number) => {
    const c = value / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const [r, g, b] = [1, 3, 5].map((i) => channel(parseInt(hex.slice(i, i + 2), 16)));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe("F 産業色 (industry accent colours)", () => {
  it("defines a light and a dark accent for every industry, each 4.5:1 on its ground", () => {
    for (const id of INDUSTRY_IDS) {
      const light = accent(':root:not\\(\\[data-palette="konshu"\\]\\)', id);
      const dark = accent('\\.dark:not\\(\\[data-palette="konshu"\\]\\)', id);
      expect(contrast(light, "#fbf6ec"), `${id} light`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(dark, "#241a08"), `${id} dark`).toBeGreaterThanOrEqual(4.5);
      // Palette F (JCE-349) uses the same accents, as links too, on its own cooler ground.
      expect(contrast(light, "#f7f5ef"), `${id} on palette F`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("scopes every industry rule to the palettes that carry industry colours", () => {
    const rules = css.match(/^[^\n]*\[data-industry[^\n]*\{[^\n]*$/gm) ?? [];
    expect(rules.length).toBeGreaterThan(0);
    for (const rule of rules) {
      // The accents are only defined under the first form; what applies them names A and F, or F alone (JCE-349).
      expect(rule, rule).toMatch(/:not\(\[data-palette="konshu"\]\)|:is\(\[data-palette="kinari"\], \[data-palette="sangyo"\]\)|^:root\[data-palette="sangyo"\]|^\.dark\[data-palette="sangyo"\]/);
    }
  });

  it("keeps mixed-industry screens colour-free: compare carries no data-industry", () => {
    for (const path of ["src/app/compare/page.tsx", "src/components/compare/compare-tool.tsx"]) {
      let source = "";
      try {
        source = readFileSync(path, "utf8");
      } catch {
        continue;
      }
      expect(source, path).not.toContain("data-industry");
    }
  });
});
