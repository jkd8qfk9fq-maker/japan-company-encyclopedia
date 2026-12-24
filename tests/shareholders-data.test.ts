import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseContent, shareholdersSchema } from "@/lib/content/schemas";
import { isReleased } from "@/lib/release";
import { shareholdersData, shareholdersOf, shareholdersShardCount } from "@/lib/shareholders-data";
import { percentOf } from "../scripts/pipeline/shareholders/extract-shareholders.mjs";
import { isReleasedId, packShards, sharesConflict } from "../scripts/pipeline/shareholders/register-shareholders.mjs";

/**
 * 株主・グループ会社データの登録層（JCE-326、登録準備）。値は有価証券報告書の印字値のみで、
 * 公開済み会社（src/lib/release.ts の isReleased）だけが入る。表示は会社ページが静的生成時に読む。
 * ここでは全件スキーマ検証・未公開社の混入なし・出典保持・シャード容量を機械的に確認する。
 */

const dataDir = join(process.cwd(), "src", "data");
const shardFiles = readdirSync(dataDir)
  .filter((f) => /^shareholders-\d+\.json$/.test(f))
  .sort();

describe("shareholders registered layer (JCE-326)", () => {
  it("shards on disk match the loader, each within the push-size budget and schema-valid", () => {
    expect(shardFiles.length).toBe(shareholdersShardCount);
    let total = 0;
    for (const file of shardFiles) {
      expect(statSync(join(dataDir, file)).size, file).toBeLessThanOrEqual(2_000_000);
      const shard = parseContent(
        shareholdersSchema,
        JSON.parse(readFileSync(join(dataDir, file), "utf8")),
        `src/data/${file}`,
      );
      expect(shard.generatedAt).toBe(shareholdersData.generatedAt);
      expect(shard.source).toBe(shareholdersData.source);
      total += Object.keys(shard.companies).length;
    }
    expect(total).toBe(Object.keys(shareholdersData.companies).length);
  });

  it("holds only released companies — no unreleased or unknown id", () => {
    const entries = Object.keys(shareholdersData.companies);
    expect(entries.length).toBeGreaterThanOrEqual(2_358);
    for (const id of entries) {
      const entry = JSON.parse(readFileSync(join(dataDir, "companies", `${id}.json`), "utf8"));
      expect(entry.id, id).toBe(id);
      expect(isReleased(entry), `${id} (${entry.status.state})`).toBe(true);
    }
    // Reads every registered company's entry file; the 5s default flakes under parallel load.
  }, 30_000);

  it("marks share counts that are a unit away from the company's own number of issued shares, and only those (JCE-382)", () => {
    const row = (shares: string, percent: string) => ({ shares, ratio: { percent } });
    // メドレー: 6,002,200株・19.42% filed as 6,002,200,000; preferred shares and a 3-for-1 split stay below the line.
    expect(sharesConflict([row("6002200000", "19.42")], 32738600)).toBe(true);
    expect(sharesConflict([row("4742", "13.04")], 36353600)).toBe(true);
    expect(sharesConflict([row("46000000", "63.2")], 26840000)).toBe(false);
    expect(sharesConflict([row("838000", "9.93")], 25335915)).toBe(false);
    expect(sharesConflict([row("4742", "13.04")], null)).toBe(false);
    for (const [id, block] of Object.entries(shareholdersData.companies)) {
      if (!block.majorShareholders) continue;
      const entry = JSON.parse(readFileSync(join(dataDir, "companies", `${id}.json`), "utf8"));
      expect(block.majorShareholders.sharesConflict ?? false, id).toBe(sharesConflict(block.majorShareholders.rows, entry.shareFacts?.issuedShares));
    }
  }, 30_000);

  it("keeps the source (docId, filed date, source class) on every company", () => {
    for (const [id, block] of Object.entries(shareholdersData.companies)) {
      expect(block.source.docId, id).toMatch(/^S100[0-9A-Z]{4}$/);
      expect(block.source.filedAt, id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(block.source.sourceClass, id).toBe("edinet-filing");
      expect(block.source.documentTypes.length, id).toBeGreaterThanOrEqual(1);
      if (block.affiliates) expect(block.source.documentTypes, id).toContain("ixbrl");
    }
  });

  it("coverage: major shareholders and ownership nearly complete, affiliates for nearly every company", () => {
    const blocks = Object.values(shareholdersData.companies);
    expect(blocks.filter((b) => b.majorShareholders).length).toBeGreaterThanOrEqual(2_357);
    expect(blocks.filter((b) => b.majorShareholders?.total).length).toBeGreaterThanOrEqual(2_357);
    expect(blocks.filter((b) => b.ownership).length).toBeGreaterThanOrEqual(2_357);
    expect(blocks.filter((b) => b.affiliates).length).toBeGreaterThanOrEqual(2_302);
  });

  it("printed values only: percent is the filed ratio with the decimal point moved, no address kept", () => {
    for (const [id, block] of Object.entries(shareholdersData.companies)) {
      const rows = block.majorShareholders?.rows ?? [];
      expect(rows.map((r) => r.rank), id).toEqual(rows.map((_, i) => i + 1));
      for (const row of rows) {
        expect(row.ratio.percent, id).toBe(percentOf(row.ratio.filed));
        expect("address" in row, id).toBe(false);
      }
      const total = block.majorShareholders?.total;
      if (total) expect(total.ratio.percent, id).toBe(percentOf(total.ratio.filed));
      for (const table of block.ownership ?? []) {
        const categories = table.rows.map((r) => r.category);
        expect(new Set(categories).size, id).toBe(categories.length);
        for (const row of table.rows) {
          if (row.ratio) expect(row.ratio.percent, id).toBe(percentOf(row.ratio.filed));
        }
      }
    }
  });

  it("shareholdersOf returns the block or undefined, never a fabricated empty", () => {
    const [id] = Object.keys(shareholdersData.companies);
    expect(shareholdersOf(id)).toBe(shareholdersData.companies[id]);
    expect(shareholdersOf("no-such-company")).toBeUndefined();
  });
});

describe("register-shareholders helpers", () => {
  it("isReleasedId mirrors the release line", () => {
    const lists = {
      withNotes: new Set(["a"]),
      withPrintedBlanks: new Set(["b"]),
      figuresOnly: new Set(["c"]),
    };
    expect(isReleasedId("x", "published", lists)).toBe(true);
    expect(isReleasedId("a", "needs-attention", lists)).toBe(true);
    expect(isReleasedId("b", "needs-attention", lists)).toBe(true);
    expect(isReleasedId("x", "needs-attention", lists)).toBe(false);
    expect(isReleasedId("c", "figures-only", lists)).toBe(true);
    expect(isReleasedId("a", "figures-only", lists)).toBe(false);
    expect(isReleasedId("x", "figures-only", lists)).toBe(false);
  });

  it("packShards keeps every shard within the byte budget and loses nothing", () => {
    const entries: [string, unknown][] = Array.from({ length: 50 }, (_, i) => [
      `company-${i}`,
      { text: "あ".repeat(100) },
    ]);
    const serialize = (companies: Record<string, unknown>) => JSON.stringify({ companies }, null, 1);
    const shards = packShards(entries, serialize, 5_000);
    expect(shards.length).toBeGreaterThan(1);
    for (const shard of shards) {
      expect(Buffer.byteLength(serialize(shard), "utf8")).toBeLessThanOrEqual(5_000);
    }
    expect(shards.flatMap((s) => Object.keys(s))).toEqual(entries.map(([id]) => id));
  });
});
