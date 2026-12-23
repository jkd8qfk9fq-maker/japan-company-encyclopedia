import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * The Cloudflare deployment is a static site made by `npm run build:static`: its name is the first part of the free URL,
 * and the build must never delete anything from the working tree (the admin is real code, maybe not committed yet).
 */
const read = (path: string) => readFileSync(path, "utf8");
const wrangler = JSON.parse(read("wrangler.jsonc").replace(/^\s*\/\/.*$/gm, ""));
const script = read("scripts/build-static.mjs");

describe("wrangler.jsonc", () => {
  it("names the Worker nihonkigyohyakka, so the free URL starts with it", () => expect(wrangler.name).toBe("nihonkigyohyakka"));
  it("serves ./out as static assets with a 404 page; the Worker runs first where its logic is the point, and for company pages (JCE-169, JCE-170)", () => {
    expect(wrangler.assets).toEqual({
      directory: "./out",
      binding: "ASSETS",
      not_found_handling: "404-page",
      // /api/* handlers, /sw.js and its no-store headers, "$" payload paths (the %24 rewrite) and the share
      // images (their content type) — plus /companies/* since JCE-170: served by the assets layer directly,
      // a company path answered with a trailing-slash 307 and an RSC request with the full HTML, which broke
      // client navigation to every company page. The company list itself is excluded again (a plain static
      // page, the main Worker's largest single path); other pages come from the assets layer unbilled.
      run_worker_first: ["/api/*", "/sw.js", "/*$*", "/*opengraph-image", "/companies/*", "!/companies/"],
    });
  });
  it("is served at kigyo-hyakka.com; its code redirects old addresses (JCE-039) and answers /api/push (JCE-059)", () => {
    expect(wrangler.main).toBe("worker/index.ts");
    expect(wrangler.workers_dev).toBe(true);
    expect(wrangler.routes).toEqual([
      { pattern: "kigyo-hyakka.com", custom_domain: true },
      { pattern: "www.kigyo-hyakka.com", custom_domain: true },
    ]);
  });
  it("holds no secret, and no binding but the assets and the notification service of JCE-059", () => {
    expect(JSON.stringify(wrangler)).not.toMatch(/key|token|secret|password/i);
    expect(Object.keys(wrangler).sort()).toEqual(["assets", "compatibility_date", "d1_databases", "main", "name", "ratelimits", "routes", "triggers", "workers_dev"]);
    // JCE-059: one database for push subscriptions, the half-hourly announcement, and a rate limit on subscribing. The
    // VAPID keys are Worker secrets, never here.
    expect(wrangler.d1_databases).toEqual([{ binding: "PUSH_DB", database_name: "kigyo-push", database_id: "9790ec13-5ba6-417c-9c8e-d7d293953af1", migrations_dir: "migrations" }]);
    expect(wrangler.triggers).toEqual({ crons: ["*/30 * * * *"] });
    expect(wrangler.ratelimits).toEqual([
      { name: "PUSH_LIMIT", namespace_id: "3001", simple: { limit: 20, period: 60 } },
      // JCE-065: moving a reader's lists to another device, in the same database.
      { name: "SYNC_LIMIT", namespace_id: "3002", simple: { limit: 6, period: 60 } },
      // JCE-069: notifications by e-mail, in the same database.
      { name: "MAIL_LIMIT", namespace_id: "3003", simple: { limit: 10, period: 60 } },
      // JCE-100: plan checks against this site's own billing record, in the same database.
      { name: "BILLING_LIMIT", namespace_id: "3004", simple: { limit: 30, period: 60 } },
      // JCE-173: account sign-in (login links, sessions, code binding), in the same database.
      { name: "ACCOUNT_LIMIT", namespace_id: "3005", simple: { limit: 10, period: 60 } },
    ]);
    expect(wrangler.vars).toBeUndefined();
  });
});

describe("npm run build:static", () => {
  // JCE-320: expand the base64 logo shards into public/companies/ first, so the
  // copy build-static.mjs makes carries the logo files.
  it("is the script the Cloudflare build runs", () =>
    expect(JSON.parse(read("package.json")).scripts["build:static"]).toBe(
      "node scripts/expand-company-logos.mjs && node scripts/build-static.mjs",
    ));

  it("builds a COPY of the project: it removes only its own temp folder and ./out", () => {
    // join(work, ".next") is inside the temp folder: the build cache goes before the export moves,
    // so the runner never holds the export twice (JCE-284).
    const removals = [...script.matchAll(/rmSync\((join\((?:root|work), "[^"]+"\)|[a-z]+)/g)].map((m) => m[1].trim());
    expect(removals.sort()).toEqual(['join(root, "out")', 'join(work, ".next")', "work"].sort());
    expect(script).toContain("mkdtempSync");
    // …and the left-out server pages are filtered while copying, never deleted from the tree.
    expect(script).toContain("filter:");
    for (const left of ["src/app/admin", "src/app/report"]) expect(script).toContain(left);
  });

  it("gives next build a 10 GB heap unless the caller set one, sized for the 16 GB deploy runner", () => {
    expect(script).toContain("--max-old-space-size=10240");
    expect(script).not.toContain("--max-old-space-size=6144");
    expect(script).toMatch(/\/max-old-space-size\/\.test\(process\.env\.NODE_OPTIONS/);
  });

  it("unlinks the shared node_modules before removing the copy, and never recurses into it", () => {
    expect(script.indexOf("unlinkSync(link)")).toBeGreaterThan(-1);
    expect(script.indexOf("unlinkSync(link)")).toBeLessThan(script.indexOf("rmSync(work"));
  });

  it("copies no secret or working file: only what the build needs", () => {
    const top = /const TOP = \[([\s\S]*?)\];/.exec(script)?.[1] ?? "";
    for (const forbidden of [".env", "pipeline", "docs", ".git", "scripts", "tests"]) expect(top).not.toContain(`"${forbidden}`);
  });

  it("needs the server pages gone from the export, and says why in one place", () => {
    expect(read("next.config.ts")).toContain('process.env.PAGES_EXPORT === "1"');
  });
});

describe("deploy failure annotations (JCE-285)", () => {
  it("release-shard-routes names its failure as a check annotation, without the token", () => {
    const release = read("scripts/release-shard-routes.mjs");
    expect(release).toContain("::${level} title=release-shard-routes::");
    expect(release).toContain('annotate("error"');
    expect(release).toContain('annotate("notice"');
    expect(release).not.toMatch(/annotate\([^)]*token/);
  });

  it("partition-static copies _headers into every shard slice, so asset-layer answers keep the security headers", () => {
    const partition = read("scripts/partition-static.mjs");
    expect(partition).toContain('join(root, "out-main", "_headers")');
    expect(partition).toContain("shardCount * 2");
    expect(partition).toContain('"!/companies/"');
  });
  it("partition-static reports slice file counts as a check annotation", () => {
    expect(read("scripts/partition-static.mjs")).toContain("::notice title=partition-static::");
  });

  it("partition-static names every asset over the 25 MiB Workers limit before deploy (JCE-288)", () => {
    const partition = read("scripts/partition-static.mjs");
    expect(partition).toContain("25 * 1024 * 1024");
    expect(partition).toContain("::error title=partition-static::25 MiB");
  });

  it("the wrangler failure tail is annotated, redacted, until the workflow step moves (JCE-287)", () => {
    const release = read("scripts/release-shard-routes.mjs");
    expect(release).toContain('spawnSync("npx", ["-y", "wrangler@4", "deploy"');
    expect(release).toContain("JCE_SKIP_RELEASE_DEPLOY");
    expect(release).toContain(".slice(-25)");
    const slices = read("scripts/deploy-slices.mjs");
    expect(slices).toContain('JCE_SKIP_RELEASE_DEPLOY: "1"');
    expect(slices).toContain(".slice(-25)");
  });
});
