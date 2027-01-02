import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { countCompanies, losses } from "../scripts/pipeline/layer-guard.mjs";
import { newProblems } from "../scripts/pipeline/new-problems.mjs";
import { carryUnread } from "../scripts/pipeline/official-site.mjs";
import { jobIds, refusedIds } from "../scripts/pipeline/official-site-weekly.mjs";

/** JCE-448: what stands in for the person who used to look at each update. */

const outcomes = (...rows: [string, string][]) => ({ outcomes: rows.map(([id, result]) => ({ id, result, detail: "理由" })) });

describe("new problems", () => {
  it("is silent about what the last run already recorded, and names what is new", () => {
    const before = { financials: outcomes(["a", "held"], ["b", "failed"]) };
    expect(newProblems({ financials: outcomes(["a", "held"], ["b", "held"], ["c", "updated"]) }, before)).toEqual({ stopped: [], fresh: [] });
    expect(newProblems({ financials: outcomes(["a", "held"], ["d", "failed"]) }, before).fresh).toEqual(["年次（有報）: d — 理由"]);
  });
  it("counts the same company in another step as new, and a run that stopped or left no report always", () => {
    expect(newProblems({ financials: outcomes(), interim: outcomes(["a", "failed"]) }, { financials: outcomes(["a", "held"]) }).fresh).toHaveLength(1);
    expect(newProblems({ financials: { ...outcomes(), fatal: "index" } }, {}).stopped).toHaveLength(1);
    expect(newProblems({}, {}).stopped).toHaveLength(1);
  });
  it("does not count a company EDINET DB disagrees with, only a failure there", () => {
    expect(newProblems({ financials: outcomes(), quarterly: outcomes(["a", "held"]) }, {}).fresh).toEqual([]);
    expect(newProblems({ financials: outcomes(), quarterly: outcomes(["a", "failed"]) }, {}).fresh).toHaveLength(1);
  });
});

describe("layer guard", () => {
  const file = (n: number) => JSON.stringify({ companies: Object.fromEntries(Array.from({ length: n }, (_, i) => [`c${i}`, 1])) });
  it("adds the shards of one layer together, and refuses one that lost more than a few companies", () => {
    const before = countCompanies([["shareholders-0.json", file(600)], ["shareholders-1.json", file(400)], ["other.json", "{}"]]);
    expect([...before]).toEqual([["shareholders", 1000]]);
    expect(losses(before, countCompanies([["shareholders-0.json", file(975)]]))).toEqual([]);
    expect(losses(before, countCompanies([["shareholders-0.json", file(900)]]))).toEqual(["shareholders: 1000社 → 900社"]);
    expect(losses(before, new Map())).toHaveLength(1);
  });
});

describe("the companies' own sites, read on a machine without a cache", () => {
  it("keeps the committed entry of a company it did not read, and follows the site of one it did", () => {
    const cached = new Map([["read", { note: null }], ["blocked", { note: "blocked" }]]);
    expect(carryUnread({ read: "old", blocked: "old", absent: "old" }, {}, cached)).toEqual({ blocked: "old", absent: "old" });
    expect(carryUnread({ read: "old" }, { read: "new" }, cached)).toEqual({ read: "new" });
  });
  it("splits the week's companies over the jobs without a site that ever refused us", () => {
    const parts = [0, 1].map((i) => jobIds(["a", "b", "c", "d"], new Set(["b"]), { i, n: 2 }));
    expect(parts.flat().sort()).toEqual(["a", "c", "d"]);
    const refused = refusedIds(process.cwd());
    expect(refused.size).toBeGreaterThan(180);
    expect([...refused].every((id) => /^[a-z0-9-]+$/.test(id))).toBe(true);
  });
});

describe("the workflows a schedule starts", () => {
  const read = (f: string) => readFileSync(join(process.cwd(), ".github/workflows", f), "utf8");
  it("exist, can be started, and publish only through propose-data.sh", () => {
    const started = [...read("refresh-financials.yml").matchAll(/gh workflow run ([a-z-]+\.yml)/g)].map((m) => m[1]);
    expect(started.sort()).toEqual(["company-logos.yml", "filing-text.yml", "gbizinfo.yml", "official-site.yml"]);
    for (const f of started) {
      expect(existsSync(join(process.cwd(), ".github/workflows", f)), f).toBe(true);
      expect(read(f), f).toContain("workflow_dispatch:");
      expect(read(f), f).not.toMatch(/gh pr merge|git push/);
    }
    for (const f of ["company-logos.yml", "gbizinfo.yml", "official-site.yml"]) expect(read(f), f).toContain("bash scripts/pipeline/propose-data.sh");
    // JCE-475: an automatic choice can be another company's logo, so a person looks before it is merged.
    expect(read("company-logos.yml")).toContain('AUTO_MERGE: "0"');
  });
});
