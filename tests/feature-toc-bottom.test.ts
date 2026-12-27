import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// JCE-293: the feature table of contents sits above the bottom navigation, never
// sticky under the header where it covered the line being read.
describe("feature table of contents placement", () => {
  const source = readFileSync(
    join(process.cwd(), "src/components/feature/feature-article.tsx"),
    "utf8",
  );

  it("fixes the contents chips above the bottom navigation", () => {
    expect(source).toContain('aria-label="目次"');
    expect(source).toContain(
      "bottom-(--bottom-nav-space)",
    );
    expect(source).not.toContain("sticky top-[calc(var(--header-height)");
  });

  it("keeps 44px tap targets and end-of-page clearance", () => {
    expect(source).toContain("min-h-11");
    expect(source).toContain('id="feature-body" className="pt-12 pb-20"');
  });
});
