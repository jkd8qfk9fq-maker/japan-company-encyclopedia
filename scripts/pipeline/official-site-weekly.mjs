/**
 * Weekly refresh of the official-site layers (brand catalog + company announcements,
 * JCE-227, and business detail, JCE-274) without re-crawling all 3,400 registered websites every week.
 *
 * Selection (the freshness/coverage trade-off, decided for the weekly automation):
 * - Every company currently displayed in either layer is re-crawled every week, so
 *   announcement headlines — the layer readers see as a timeline — are at most a week
 *   old, and brand cards stay current for the companies that have them.
 * - Companies displayed in neither layer rotate through SHARDS weekly shards (stable
 *   hash of the company id), so each is re-checked once every SHARDS weeks for newly
 *   displayable brands/announcements. Their absence shows nothing, so a slower
 *   discovery cycle costs coverage growth, never stale display.
 * - A company in websites.json with no cache entry (newly registered website) is
 *   always included, whatever its shard.
 *
 * The crawl itself, the shrink guard, the blocked-egress refusal and the idempotent
 * no-diff write all live in official-site.mjs; this wrapper only selects, locks
 * against overlapping runs, and passes the summary through. The cache must be the
 * persistent one (OFFICIAL_SITE_CACHE_DIR): regenerating from a partial cache is
 * refused by official-site.mjs, but the crawl would still waste requests refilling it.
 *
 * Usage: OFFICIAL_SITE_CACHE_DIR=<cache> node scripts/pipeline/official-site-weekly.mjs
 *   [--dry-run] [--shard N] [--shards 4] [--concurrency 12] [--limit N]
 * --dry-run selects and regenerates from cache in memory; it crawls and writes nothing.
 * --job i/n (JCE-448, GitHub Actions): crawls only this parallel job's part and writes only its cache files. Sites that
 *   refused us before are left out; business pages are read again on the four-week rotation, not every week.
 *   `official-site.mjs --ids none --partial` then rebuilds the data from all parts.
 * Prints one JSON summary line (selection + the official-site.mjs summary).
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const WEEKLY_SHARDS = 4;

/** Stable shard for a company id: same company, same shard, every week and machine. */
export function shardOf(id, shards = WEEKLY_SHARDS) {
  let hash = 0;
  for (const ch of id) hash = (hash * 31 + ch.codePointAt(0)) >>> 0;
  return hash % shards;
}

/** Which shard runs this week: whole weeks since the epoch, so consecutive Mondays rotate. */
export function currentShard(now = new Date(), shards = WEEKLY_SHARDS) {
  const weeks = Math.floor(now.getTime() / (7 * 86_400_000));
  return ((weeks % shards) + shards) % shards;
}

/**
 * Pure selection, so tests can drive it. Returns sorted ids plus the counts a caller
 * reports: displayed companies refreshed weekly, the rotating discovery shard, and
 * cache-missing companies pulled in out of turn.
 */
/**
 * @param {{ websiteIds: string[], brandIds: string[], announcementIds: string[],
 *   businessIds?: string[], cachedIds: Set<string>, shard: number, shards?: number }} selection
 */
export function selectWeeklyIds({
  websiteIds,
  brandIds,
  announcementIds,
  businessIds = [],
  cachedIds,
  shard,
  shards = WEEKLY_SHARDS,
}) {
  const displayed = new Set([...brandIds, ...announcementIds, ...businessIds]);
  const selected = new Set();
  let displayedCount = 0;
  let shardCount = 0;
  let uncachedCount = 0;
  for (const id of websiteIds) {
    if (displayed.has(id)) {
      selected.add(id);
      displayedCount += 1;
    } else if (!cachedIds.has(id)) {
      selected.add(id);
      uncachedCount += 1;
    } else if (shardOf(id, shards) === shard) {
      selected.add(id);
      shardCount += 1;
    }
  }
  return {
    ids: [...selected].sort(),
    displayed: displayedCount,
    discoveryShard: shardCount,
    uncached: uncachedCount,
  };
}

/** Sites that answered 403 or 429 once are not asked again (operator's rule). @param {string} root */
export function refusedIds(root) {
  return new Set(
    ["business-detail", "company-logos"]
      .map((name) => join(root, `scripts/pipeline/${name}-blocked.txt`))
      .filter((path) => existsSync(path))
      .flatMap((path) => readFileSync(path, "utf8").split("\n").map((l) => l.trim().split(/\s/)[0]))
      .filter((id) => id && !id.startsWith("#")),
  );
}

/** The part of a week's companies one parallel job crawls. @param {string[]} ids @param {Set<string>} refused @param {{ i: number, n: number }} job */
export const jobIds = (ids, refused, { i, n }) => ids.filter((id) => !refused.has(id)).filter((_, at) => at % n === i);

function argValue(name) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : null;
}

function main() {
  const dryRun = process.argv.includes("--dry-run");
  const shards = Number(argValue("shards") ?? WEEKLY_SHARDS);
  const shard = Number(argValue("shard") ?? currentShard(new Date(), shards));
  const concurrency = argValue("concurrency") ?? "12";
  const limit = argValue("limit");
  const jobArg = argValue("job");
  const cacheDir =
    process.env.OFFICIAL_SITE_CACHE_DIR ??
    join(process.cwd(), ".cache", "official-site");

  const read = (path) => JSON.parse(readFileSync(join(process.cwd(), path), "utf8"));
  const websites = read("src/data/websites.json");
  const brand = read("src/data/brand-catalog.json");
  const announcements = read("src/data/announcements.json");
  const business = {
    companies: Object.assign(
      {},
      ...[0, 1, 2, 3]
        .filter((n) =>
          existsSync(join(process.cwd(), `src/data/business-detail-${n}.json`)),
        )
        .map((n) => read(`src/data/business-detail-${n}.json`).companies),
    ),
  };
  const cachedIds = new Set(
    existsSync(cacheDir)
      ? readdirSync(cacheDir)
          .filter((f) => f.endsWith(".json"))
          .map((f) => f.slice(0, -".json".length))
      : [],
  );
  const selection = selectWeeklyIds({
    websiteIds: Object.keys(websites.companies),
    brandIds: Object.keys(brand.companies),
    announcementIds: Object.keys(announcements.companies),
    // On a runner nothing is cached and nothing needs to be: what is not crawled keeps its committed entry (--partial).
    businessIds: jobArg ? [] : Object.keys(business.companies),
    cachedIds: jobArg ? new Set(Object.keys(websites.companies)) : cachedIds,
    shard,
    shards,
  });
  const job = jobArg ? { i: Number(jobArg.split("/")[0]), n: Number(jobArg.split("/")[1]) } : null;
  const wanted = job ? jobIds(selection.ids, refusedIds(process.cwd()), job) : selection.ids;
  const ids = limit ? wanted.slice(0, Number(limit)) : wanted;
  console.error(
    `weekly selection: ${ids.length} companies ` +
      `(displayed ${selection.displayed}, discovery shard ${shard}/${shards} ` +
      `${selection.discoveryShard}, uncached ${selection.uncached}); cache ${cacheDir}`,
  );

  // One run at a time: two crawls sharing the cache would interleave writes and the
  // second regeneration could read a half-refreshed cache. A lock older than the
  // longest plausible crawl is stale (crashed run) and is taken over.
  const lockPath = join(dirname(cacheDir), "official-site-weekly.lock");
  if (!dryRun) {
    if (existsSync(lockPath)) {
      const ageMs = Date.now() - Number(readFileSync(lockPath, "utf8").split(" ")[1] ?? 0);
      if (ageMs < 6 * 3_600_000) {
        throw new Error(`another weekly run holds ${lockPath} (age ${Math.round(ageMs / 60000)}m)`);
      }
      console.error(`taking over stale lock ${lockPath}`);
    }
    writeFileSync(lockPath, `${process.pid} ${Date.now()}\n`);
  }
  try {
    const script = join(dirname(fileURLToPath(import.meta.url)), "official-site.mjs");
    const args = dryRun
      ? [script, "--dry-run"]
      : [script, "--ids", ids.join(","), "--force", "--concurrency", concurrency, ...(jobArg ? ["--cache-only"] : [])];
    const child = spawnSync(process.execPath, args, {
      cwd: process.cwd(),
      env: { ...process.env, OFFICIAL_SITE_CACHE_DIR: cacheDir },
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
    });
    process.stderr.write(child.stderr ?? "");
    const summaryLine = (child.stdout ?? "").trim().split("\n").filter(Boolean).pop();
    const summary = summaryLine ? JSON.parse(summaryLine) : {};
    console.log(
      JSON.stringify({
        ...summary,
        selection: {
          shard,
          shards,
          selected: ids.length,
          displayed: selection.displayed,
          discoveryShard: selection.discoveryShard,
          uncached: selection.uncached,
        },
      }),
    );
    if (child.status !== 0) process.exit(child.status ?? 1);
  } finally {
    if (!dryRun) rmSync(lockPath, { force: true });
  }
}

if (
  process.argv[1] &&
  import.meta.url.endsWith(process.argv[1].split("/").pop())
) {
  try {
    main();
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
