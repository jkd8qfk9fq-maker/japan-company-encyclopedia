import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { titlePeriodEnd } from "../scripts/pipeline/filing-tables.mjs";

type Block = { asOf: string; sourceIds: string[] };
type Entry = { id: string; workforce?: Block; shareFacts?: Block; sources: { id: string; title: string }[] };

/**
 * 従業員の状況 and 発行済株式総数 are printed as of the filing's own year-end. An entry whose newest year was missing (売上高
 * printed 「－」) once dated 2026's figures 2022 (JCE-385): the filing's title says which year it is.
 */
describe("the date of what a filing prints once", () => {
  it("reads the end of the period from the title", () => {
    expect(titlePeriodEnd("有価証券報告書－第16期(2025/04/01－2026/03/31)")).toBe("2026-03-31");
    expect(titlePeriodEnd("有価証券報告書－第92期(令和2年4月1日－令和3年3月31日)")).toBeNull();
  });

  it("matches the filing each block cites", () => {
    const wrong = readdirSync("src/data/companies").filter((f) => f.endsWith(".json")).flatMap((f) => {
      const entry: Entry = JSON.parse(readFileSync(`src/data/companies/${f}`, "utf8"));
      return (["workforce", "shareFacts"] as const).flatMap((key) => {
        const block = entry[key];
        const ends = (block?.sourceIds ?? []).flatMap((id) => titlePeriodEnd(entry.sources.find((s) => s.id === id)?.title) ?? []);
        return block && ends.length > 0 && !ends.includes(block.asOf) ? [`${entry.id} ${key} ${block.asOf}`] : [];
      });
    });
    expect(wrong).toEqual([]);
  });
});
