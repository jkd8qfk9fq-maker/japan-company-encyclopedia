/**
 * Production health check for kigyo-hyakka.com — the deploy's other half.
 *
 *   node scripts/production-health.mjs [--base https://kigyo-hyakka.com] [--json]
 *
 * Deploys are sharded (JCE-079: main Worker + company shards, deployed one at a time), so
 * "the top page answers" does not prove a company page on another shard does, and shard lag
 * has so far been re-checked by hand with one-off crons. This samples one company page per
 * id prefix (the partition atom), plus the top page, sitemap and updates.json, and the two
 * redirects the Worker owns (www → apex 301, http → https 301). It is read-only, sequential
 * and small (~40 requests), so a daily hook can run it and wake an agent only on failure
 * (exit 1). It never retries in a loop and stops reporting a lane as healthy on any doubt:
 * a non-200, a missing marker or a wrong redirect target is a failure with its reason.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

/** One company id per leading letter — the shard partition's atom, so every shard is sampled. Pure. */
export function sampleCompanyIds(ids) {
  const byLetter = new Map();
  for (const id of [...ids].sort()) {
    const letter = id[0];
    if (!byLetter.has(letter)) byLetter.set(letter, id);
  }
  return [...byLetter.values()];
}

/** The checks, as data, so tests can drive them with a fake fetch. */
export function healthChecks(base, companyIds) {
  const origin = base.replace(/\/$/, "");
  const host = new URL(origin).hostname;
  return [
    { id: "top", url: `${origin}/`, expectStatus: 200, marker: "日本企業百科事典" },
    { id: "sitemap", url: `${origin}/sitemap.xml`, expectStatus: 200, marker: "<urlset" },
    { id: "updates", url: `${origin}/updates.json`, expectStatus: 200, marker: null },
    { id: "www-redirect", url: `https://www.${host}/`, expectStatus: 301, location: `${origin}/` },
    { id: "http-upgrade", url: `http://${host}/`, expectStatus: 301, location: `${origin}/` },
    ...companyIds.map((id) => ({ id: `company:${id}`, url: `${origin}/companies/${id}/`, expectStatus: 200, marker: "日本企業百科事典" })),
  ];
}

/** Run checks sequentially with an injected fetch. Returns one verdict per check; never throws. */
export async function runHealthChecks(checks, fetchImpl) {
  const verdicts = [];
  for (const check of checks) {
    try {
      const res = await fetchImpl(check.url, { redirect: "manual", headers: { "user-agent": "jce-production-health" } });
      const problems = [];
      if (res.status !== check.expectStatus) problems.push(`status ${res.status} ≠ ${check.expectStatus}`);
      if (check.location && res.headers.get("location") !== check.location) {
        problems.push(`location ${res.headers.get("location")} ≠ ${check.location}`);
      }
      if (check.marker) {
        const body = await res.text();
        if (!body.includes(check.marker)) problems.push(`marker「${check.marker}」なし`);
      }
      verdicts.push({ id: check.id, url: check.url, ok: problems.length === 0, problems });
    } catch (error) {
      verdicts.push({ id: check.id, url: check.url, ok: false, problems: [String(error?.message ?? error)] });
    }
  }
  return verdicts;
}

async function main() {
  const args = process.argv.slice(2);
  const base = args.includes("--base") ? args[args.indexOf("--base") + 1] : "https://kigyo-hyakka.com";
  // Only published entries are sampled: needs-attention / figures-only pages may legitimately
  // be unreleased (src/lib/release.ts), and a 404 for those is the release line working.
  const dir = join(process.cwd(), "src/data/companies");
  const ids = readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .filter((f) => JSON.parse(readFileSync(join(dir, f), "utf8")).status?.state === "published")
    .map((f) => f.slice(0, -5));
  const verdicts = await runHealthChecks(healthChecks(base, sampleCompanyIds(ids)), fetch);
  const failed = verdicts.filter((v) => !v.ok);
  if (args.includes("--json")) {
    console.log(JSON.stringify({ base, checked: verdicts.length, failed: failed.map((v) => v.id), verdicts }));
  } else {
    for (const v of failed) console.log(`FAIL ${v.id} ${v.url}: ${v.problems.join(" / ")}`);
    console.log(failed.length ? `本番ヘルスチェック失敗 ${failed.length}/${verdicts.length}` : `本番ヘルスチェック正常（${verdicts.length}件）`);
  }
  process.exit(failed.length ? 1 : 0);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
