import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Design tokens (JCE-230): the brand colour has one definition, the corner-radius scale derives from
 * one --radius, and shadows/spacing are stated tokens instead of framework defaults. These checks keep
 * a second hard-coded brand hex or an arbitrary rounded-[…] from creeping back into components.
 */

const css = readFileSync("src/app/globals.css", "utf8");

function tsxFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return tsxFiles(path);
    return path.endsWith(".tsx") ? [path] : [];
  });
}

describe("design tokens", () => {
  it("defines the brand colour once and derives the illustration accent from it", () => {
    // One declaration carries the hex (the comment above it names the ui.md value in prose).
    expect(css.match(/:\s*#0056a3/gi)).toHaveLength(1);
    expect(css).toMatch(/--brand:\s*#0056a3;/);
    expect(css).toMatch(/--illustration-accent:\s*var\(--brand\);/);
    expect(css).toMatch(/--color-brand:\s*var\(--brand\);/);
  });

  it("derives every radius step from the single --radius", () => {
    for (const step of ["xs", "sm", "md", "lg", "xl", "2xl", "3xl", "4xl"]) {
      expect(css, `--radius-${step}`).toMatch(new RegExp(`--radius-${step}:\\s*(calc\\(var\\(--radius\\)|var\\(--radius\\))`));
    }
    // rounded-2xl stays the 16px card corner of the ui.md spec (JCE-224) at --radius 0.5rem.
    expect(css).toMatch(/--radius:\s*0\.5rem;/);
    expect(css).toMatch(/--radius-2xl:\s*calc\(var\(--radius\) \* 2\);/);
  });

  it("states the shadow scale and spacing base as tokens, with a deeper dark shadow", () => {
    for (const step of ["sm", "md", "lg", "xl", "2xl"]) {
      expect(css, `--shadow-${step}`).toMatch(new RegExp(`--shadow-${step}:\\s*var\\(--shadow-${step}-value\\);`));
      // Defined three times since the palettes (JCE-339): palette A light
      // in :root, deepened in .dark, and palette B's own .dark. Palette B
      // light inherits the :root shadow.
      expect(css.match(new RegExp(`--shadow-${step}-value:`, "g"))).toHaveLength(3);
    }
    expect(css).toMatch(/--spacing:\s*0\.25rem;/);
    expect(css).toMatch(/--spacing-gutter:\s*var\(--page-gutter\);/);
    expect(css).toMatch(/--container-page:\s*80rem;/);
  });

  it("keeps components on the tokens: no brand hex, no arbitrary corner radius but the phone frame", () => {
    const offenders: string[] = [];
    for (const file of tsxFiles("src")) {
      const text = readFileSync(file, "utf8");
      if (/#0056a3/i.test(text)) offenders.push(`${file}: hard-coded brand hex`);
      for (const match of text.matchAll(/rounded-\[([^\]]+)\]/g)) {
        // The premium page's phone mockup frame and shadcn's min(var(--radius-md),…) caps are deliberate.
        if (match[1] === "1.4rem" || match[1].startsWith("min(var(--radius-")) continue;
        offenders.push(`${file}: rounded-[${match[1]}]`);
      }
    }
    expect(offenders).toEqual([]);
  });
});

describe("operability floor (JCE-243, after the Digital Agency Design System)", () => {
  it("states the 44px target and focus width as tokens and uses them", () => {
    expect(css).toMatch(/--target-min:\s*2\.75rem;/);
    expect(css).toMatch(/--focus-width:\s*3px;/);
    expect(css).toMatch(/outline:\s*var\(--focus-width\) solid var\(--ink\);/);
    expect(css).toMatch(/\.tap-target\s*\{[^}]*min-height:\s*var\(--target-min\);/);
  });

  it("keeps form text at 16px and one-line fields at the 44px target", () => {
    expect(css).toMatch(/font-size:\s*max\(1rem, 1em\);/);
    expect(css).toMatch(/select\s*\{\s*min-height:\s*var\(--target-min\);/);
  });

  it("keeps input borders solid in both themes, never alpha-thinned", () => {
    const inputs = css.match(/--input:\s*[^;]+;/g) ?? [];
    // A and B, each light and dark (JCE-339); C, E and F by day and E by night (JCE-349). D, and C and F by night, inherit A's.
    expect(inputs).toHaveLength(8);
    for (const input of inputs) expect(input).not.toContain("/");
  });

  it("keeps the focus ring in forced-colours mode", () => {
    expect(css).toMatch(/@media \(forced-colors: active\)/);
    expect(css).toMatch(/outline-color:\s*Highlight;/);
  });
});
