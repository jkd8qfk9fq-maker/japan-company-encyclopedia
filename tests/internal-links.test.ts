import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/** JCE-390: /indicators was linked from three places and listed in the sitemap without having a page. */
const files = readdirSync("src", { recursive: true, encoding: "utf8" }).map((f) => `src/${f}`);

describe("internal links", () => {
  const routes = files.filter((f) => /^src\/app\/(.*\/)?page\.tsx$/.test(f)).map((file) => {
    const path = file.replace(/^src\/app/, "").replace(/\/page\.tsx$/, "").replace(/\/\([^)]*\)/g, "");
    return new RegExp(`^${path.replace(/\[[^\]]+\]/g, "[^/]+") || "/"}$`);
  });

  it("point only at pages that exist", () => {
    const missing = files.filter((f) => /\.tsx?$/.test(f) && !f.startsWith("src/data/")).flatMap((file) =>
      [...readFileSync(file, "utf8").matchAll(/(?:\bhref[=:]\s*\{?\s*|\burl\()["'`](\/[^"'`#?$]*)["'`#?]/g)]
        .map((m) => m[1].replace(/\/$/, "") || "/")
        .filter((path) => !routes.some((route) => route.test(path)))
        .map((path) => `${file}: ${path}`),
    );
    expect(routes.length).toBeGreaterThan(30);
    expect(missing).toEqual([]);
  });
});
