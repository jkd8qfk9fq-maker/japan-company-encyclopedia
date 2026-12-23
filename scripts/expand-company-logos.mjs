#!/usr/bin/env node
/**
 * Expand the base64 logo shards back into image files (JCE-320).
 *
 * Logos are stored in the repository as base64 JSON shards
 * (src/data/company-logo-images-<n>.json, written by
 * scripts/pipeline/pack-company-logos.mjs) because the push path carries
 * UTF-8 text only. The static build serves each logo from
 * /companies/<id>/logo.webp, in the same shard as the company's pages, so
 * this runs before build:static and writes public/companies/<id>/logo.webp
 * for every id in the registry (src/data/company-logos.json). The output
 * directory is gitignored build input, never committed.
 *
 * Fails loudly when the registry and the shards disagree, so a logo the
 * card expects can never 404 silently.
 */
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DATA = join(ROOT, "src", "data");

const registry = JSON.parse(readFileSync(join(DATA, "company-logos.json"), "utf8"));
const registryIds = new Set(Object.keys(registry.logos));

const images = new Map();
for (const name of readdirSync(DATA).sort()) {
  if (!/^company-logo-images-\d+\.json$/.test(name)) continue;
  const shard = JSON.parse(readFileSync(join(DATA, name), "utf8"));
  for (const [id, base64] of Object.entries(shard)) {
    if (images.has(id)) throw new Error(`expand-company-logos: ${id} appears in more than one shard`);
    images.set(id, base64);
  }
}

const missing = [...registryIds].filter((id) => !images.has(id));
const extra = [...images.keys()].filter((id) => !registryIds.has(id));
if (missing.length > 0 || extra.length > 0) {
  throw new Error(
    `expand-company-logos: registry/shard mismatch — missing images: ${missing.slice(0, 5).join(", ")}` +
      `${missing.length > 5 ? ` (+${missing.length - 5})` : ""}; unregistered images: ${extra.slice(0, 5).join(", ")}` +
      `${extra.length > 5 ? ` (+${extra.length - 5})` : ""}`,
  );
}

for (const [id, base64] of images) {
  const dir = join(ROOT, "public", "companies", id);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "logo.webp"), Buffer.from(base64, "base64"));
}
console.log(`expand-company-logos: wrote ${images.size} logos to public/companies/`);
