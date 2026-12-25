import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("the production deploy (JCE-389)", () => {
  it("passes every public setting the site reads, so a page does not lose one silently", () => {
    const workflow = readFileSync(".github/workflows/deploy-static.yml", "utf8");
    const read = [...readFileSync("src/lib/site.ts", "utf8").matchAll(/process\.env\.(NEXT_PUBLIC_\w+)/g)].map((m) => m[1]);
    // The base path is for the GitHub Pages preview; production is served from the root.
    const needed = [...new Set(read)].filter((name) => name !== "NEXT_PUBLIC_BASE_PATH");
    expect(needed).toContain("NEXT_PUBLIC_CF_ANALYTICS_TOKEN");
    for (const name of needed) expect(workflow, name).toMatch(new RegExp(`^ {10}${name}: \\S+`, "m"));
  });
});
