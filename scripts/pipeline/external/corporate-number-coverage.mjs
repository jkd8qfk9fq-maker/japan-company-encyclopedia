/**
 * How many registered companies carry a 法人番号, measured from the entries themselves
 * (`node scripts/pipeline/external/corporate-number-coverage.mjs` → pipeline/corporate-number-coverage.json).
 * Read-only on src/data/companies: the number of the missing ones is found by matching (corporate-number-match.mjs),
 * not here.
 */
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { jstDate } from "../source-meta.mjs";

const COMPANIES_DIR = "src/data/companies";
const OUT = "pipeline/corporate-number-coverage.json";
const MISSING_REASON = "EDINETコードリスト未収録または未照合（要確認）";

/**
 * @param {{ id: string, corporateNumber?: string }[]} companies
 * @param {string} generatedAt YYYY-MM-DD
 */
export function corporateNumberCoverage(companies, generatedAt) {
  // A malformed number counts as missing: it cannot be used as a key.
  const missing = companies.filter((c) => !/^[0-9]{13}$/.test(c.corporateNumber ?? "")).map((c) => c.id).sort();
  return {
    generatedAt,
    total: companies.length,
    withCorporateNumber: companies.length - missing.length,
    withoutCorporateNumber: missing.length,
    missing: missing.map((id) => ({ id, reason: MISSING_REASON })),
  };
}

function main() {
  const companies = readdirSync(COMPANIES_DIR)
    .filter((f) => f.endsWith(".json"))
    .map((f) => JSON.parse(readFileSync(join(COMPANIES_DIR, f), "utf8")));
  const report = corporateNumberCoverage(companies, jstDate(Date.now()));
  writeFileSync(OUT, JSON.stringify(report, null, 1) + "\n");
  console.log(`${report.withCorporateNumber}/${report.total} 社が法人番号を保有、未保有 ${report.withoutCorporateNumber} 社 → ${OUT}`);
}

if (process.argv[1]?.endsWith("corporate-number-coverage.mjs")) main();
