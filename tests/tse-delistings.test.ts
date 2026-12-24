import { describe, expect, it } from "vitest";
import { readdirSync } from "node:fs";
import delistings from "@/data/tse-delistings.json";
import figuresOnly from "@/data/released-figures-only.json";
import { tseDelistingOf } from "@/lib/tse-delistings";
import { foldName, matchDelistings, readDelistedPage } from "../scripts/pipeline/sync-delistings.mjs";

const json = delistings as { asOf: string; companies: { id: string; on: string }[] };
const releasedFiguresOnly = figuresOnly as { companies: { id: string; delistedOn?: string }[] };
const row = (c: string[]) => `<tr>${c.map((x) => `<td class="a">${x}\n</td>`).join("")}</tr>`;

describe("東証の上場廃止日（JCE-381）", () => {
  it("reads the rows of JPX's page and nothing else", () => {
    const html = `<table><tr><th>上場廃止日</th></tr>${row(["2026/12/17", "（株）ソフト９９コーポレーション", "4464", "スタンダード", "x"])}${row(["-", "a", "b"])}</table>`;
    expect(readDelistedPage(html)).toEqual([{ on: "2026-12-17", name: "（株）ソフト９９コーポレーション", code: "4464" }]);
  });

  it("matches by code and name, and reports a differing name instead of guessing", () => {
    expect(foldName("（株）ソフト９９コーポレーション")).toBe(foldName("株式会社ソフト99コーポレーション"));
    const { matched, differs } = matchDelistings(
      [{ on: "2026-01-01", name: "（株）甲", code: "1000" }, { on: "2026-01-02", name: "（株）乙", code: "2000" }],
      [{ id: "a", code: "1000", names: ["甲"] }, { id: "b", code: "2000", names: ["丙"] }],
    );
    expect(matched).toEqual([{ id: "a", on: "2026-01-01" }]);
    expect(differs.map((d) => d.id)).toEqual(["b"]);
  });

  it("names registered companies once each, and agrees with the dates of JCE-211", () => {
    const ids = json.companies.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    const known = new Set(readdirSync("src/data/companies").map((f) => f.replace(/\.json$/, "")));
    expect(ids.filter((id) => !known.has(id))).toEqual([]);
    const on = new Map(json.companies.map((c) => [c.id, c.on]));
    expect(releasedFiguresOnly.companies.filter((c) => on.has(c.id) && on.get(c.id) !== c.delistedOn)).toEqual([]);
  });

  it("tells a past date from a coming one by the day the list was read", () => {
    for (const { id, on } of json.companies) expect(tseDelistingOf(id)?.past).toBe(on <= json.asOf);
    expect(tseDelistingOf("no-such-company")).toBeNull();
  });
});
