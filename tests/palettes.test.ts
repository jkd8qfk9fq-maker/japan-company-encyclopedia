import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { NIGHT_PALETTE, PALETTES } from "@/lib/storage/storage";

/**
 * Every palette, by day and by night, keeps its text readable on each surface it stands on (JCE-349). The tokens are
 * read from globals.css and layered as the cascade does: :root, .dark, then the palette's own block.
 */
const css = readFileSync("src/app/globals.css", "utf8");

function block(selector: string): Record<string, string> {
  const start = css.indexOf(`\n${selector} {`);
  if (start < 0) return {};
  const body = css.slice(start, css.indexOf("\n}", start));
  return Object.fromEntries([...body.matchAll(/^\s*--([a-z0-9-]+):\s*([^;]+);/gm)].map((m) => [m[1], m[2]]));
}

function tokens(palette: string, dark: boolean) {
  const layers = [":root", ...(dark ? [`:root[data-palette="${palette}"]`, ".dark", `.dark[data-palette="${palette}"]`] : [`:root[data-palette="${palette}"]`, `:root[data-palette="${palette}"]:not(.dark)`])];
  return Object.assign({}, ...layers.map(block)) as Record<string, string>;
}

/** Relative luminance of a hex or a plain oklch colour. */
function luminance(colour: string): number {
  const hex = /^#([0-9a-f]{6})$/i.exec(colour);
  if (hex) {
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex[1].slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }
  const ok = /^oklch\(([\d.]+) ([\d.]+) ([\d.]+)\)$/.exec(colour);
  if (!ok) throw new Error(`unreadable colour ${colour}`);
  const [L, C, h] = [Number(ok[1]), Number(ok[2]), (Number(ok[3]) * Math.PI) / 180];
  const [a, b] = [C * Math.cos(h), C * Math.sin(h)];
  const [l, m, s] = [L + 0.3963377774 * a + 0.2158037573 * b, L - 0.1055613458 * a - 0.0638541728 * b, L - 0.0894841775 * a - 1.291485548 * b].map((x) => x ** 3);
  return 0.2126 * (4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s) + 0.7152 * (-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s) + 0.0722 * (-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s);
}

const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

const PAIRS: [text: string, surface: string][] = [
  ["foreground", "background"], ["foreground", "card"], ["foreground", "paper"], ["muted-foreground", "background"], ["muted-foreground", "card"], ["muted-foreground", "paper"],
  ["ink", "background"], ["ink", "card"], ["seal-text", "background"], ["seal-text", "card"], ["bar-foreground", "bar"], ["bar-muted", "bar"], ["thead-foreground", "thead"], ["thead-muted", "thead"],
  ["gate-foreground", "gate"], ["gate-muted", "gate"], ["signup-foreground", "signup"],
];

describe("palettes (JCE-349)", () => {
  const cases = PALETTES.flatMap((p) => (p === NIGHT_PALETTE ? [[p, true]] : [[p, false], [p, true]]) as [string, boolean][]);
  it.each(cases)("%s (night: %s) keeps text at 4.5:1 on every surface", (palette, dark) => {
    const t = tokens(palette, dark);
    for (const [text, surface] of PAIRS) {
      expect(contrast(t[text], t[surface]), `${text} ${t[text]} on ${surface} ${t[surface]}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("uses the grounds and bars of the operator's picture", () => {
    const seen = Object.fromEntries(PALETTES.map((p) => [p, tokens(p, p === NIGHT_PALETTE)]).map(([p, t]) => [p, [(t as Record<string, string>).background, (t as Record<string, string>).bar]]));
    expect(seen).toMatchObject({ kinari: ["#fbf6ec", "#f7ebdc"], daidai: ["#f7ebdc", "#e37d25"], yoru: ["#1e1608", "#2a2010"], shimbun: ["#f4f1ea", "#ece7da"], sangyo: ["#f7f5ef", "#e3ebf0"] });
    expect(seen.konshu[1]).toBe("#1e3357");
  });
});
