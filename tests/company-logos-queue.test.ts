import { existsSync, readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { due, queue, reasonOf } from "../scripts/pipeline/company-logos-queue.mjs";

const read = (path: string) => JSON.parse(readFileSync(path, "utf8"));
const logos = Object.keys(read("src/data/company-logos.json").logos);
const unavailable = read("scripts/pipeline/company-logos-unavailable.json").companies as Record<
  string,
  { reason: string; evidence: string; checkedAt: string }
>;

/** JCE-475: a company without a logo is either waiting for the weekly run or registered with the reason it has none. */
describe("companies without a logo", () => {
  it("puts every company in exactly one place", () => {
    const q = queue() as Record<string, string[]>;
    const all = Object.values(q).flat();
    expect(new Set(all).size).toBe(all.length);
    expect(all.length).toBe(readdirSync("src/data/companies").filter((f) => f.endsWith(".json")).length);
  });

  it("gives a known reason, the evidence and a date for each logo that cannot be had", () => {
    const reasons = ["blocked", "timeout", "connection", "site-error", "site-not-confirmed", "gate", "no-candidate", "no-address"];
    for (const [id, entry] of Object.entries(unavailable)) {
      expect(reasons, id).toContain(entry.reason);
      expect(entry.evidence.trim(), id).not.toBe("");
      expect(entry.checkedAt, id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(existsSync(`src/data/companies/${id}.json`), id).toBe(true);
    }
    expect(logos.filter((id) => unavailable[id])).toEqual([]);
  });

  it("holds an image for every registered logo, and no other", () => {
    const images = readdirSync("src/data")
      .filter((f) => /^company-logo-images-\d+\.json$/.test(f))
      .flatMap((f) => Object.keys(read(`src/data/${f}`)));
    expect(images.sort()).toEqual([...logos].sort());
  });

  it("never asks again a site that refused, and asks the others again after half a year", () => {
    const entry = (reason: string) => ({ reason, evidence: "x", checkedAt: "2026-01-01" });
    expect(due(entry("blocked"), "2030-01-01")).toBe(false);
    expect(due(entry("timeout"), "2026-06-01")).toBe(false);
    expect(due(entry("timeout"), "2026-07-01")).toBe(true);
    expect(due(entry("no-address"), "2026-02-01")).toBe(true);
    expect(reasonOf("http-403")).toBe("blocked");
    expect(reasonOf("http-429")).toBe("blocked");
    expect(reasonOf("network:ENOTFOUND")).toBe("connection");
  });
});
