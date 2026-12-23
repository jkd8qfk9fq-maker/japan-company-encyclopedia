#!/usr/bin/env node
/**
 * Pack acquired company logos into base64 JSON shards (JCE-320).
 *
 * The repository's push path carries UTF-8 text only (the same constraint
 * that put the premium captures in src/assets/premium as base64, JCE-167),
 * so the WebP files under public/companies/<id>/logo.webp cannot be pushed
 * as they are. This script reads every logo listed in the registry
 * (src/data/company-logos.json) and writes src/data/company-logo-images-<n>.json
 * shards of { "<id>": "<base64 webp>" }, each shard kept near 1.5 MB so a
 * push batch stays well under the size that previously failed (413 at
 * ~8.4 MB). scripts/expand-company-logos.mjs turns the shards back into
 * public/companies/<id>/logo.webp before the static build.
 *
 * Run after scripts/pipeline/company-logos.mjs finishes acquiring.
 * Deterministic: ids sorted, shards filled in order, so re-running after a
 * removal produces a minimal diff.
 */
import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const REGISTRY = join(ROOT, "src", "data", "company-logos.json");
const SHARD_TARGET_BYTES = 1_500_000;

const registry = JSON.parse(readFileSync(REGISTRY, "utf8"));
const ids = Object.keys(registry.logos).sort();

const shards = [];
let current = {};
let currentBytes = 2; // braces
let totalBytes = 0;
for (const id of ids) {
  const file = join(ROOT, "public", "companies", id, "logo.webp");
  if (!existsSync(file)) {
    console.error(`pack-company-logos: registry lists ${id} but ${file} is missing`);
    process.exit(1);
  }
  const base64 = readFileSync(file).toString("base64");
  const entryBytes = id.length + base64.length + 6;
  if (currentBytes + entryBytes > SHARD_TARGET_BYTES && Object.keys(current).length > 0) {
    shards.push(current);
    current = {};
    currentBytes = 2;
  }
  current[id] = base64;
  currentBytes += entryBytes;
  totalBytes += base64.length;
}
if (Object.keys(current).length > 0) shards.push(current);

// Remove stale shards from a previous, larger pack before writing.
for (const name of readdirSync(join(ROOT, "src", "data"))) {
  if (/^company-logo-images-\d+\.json$/.test(name)) rmSync(join(ROOT, "src", "data", name));
}
shards.forEach((shard, index) => {
  writeFileSync(join(ROOT, "src", "data", `company-logo-images-${index}.json`), JSON.stringify(shard));
});
console.log(
  `pack-company-logos: ${ids.length} logos, ${shards.length} shards, ${(totalBytes / 1e6).toFixed(1)} MB base64`,
);
