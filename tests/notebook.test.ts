import { describe, expect, it } from "vitest";
import { decodeNotebook, encodeNotebook, encodeWhole, middleOf, NOTEBOOK_LIMITS, parseNotebook, percentile, renewed, withClip, type Clip, type Notebook } from "../src/lib/notebook";
import { evaluate, formulaUnit, parseFormula } from "../src/lib/formula";
import { FIELD_IDS, FIELDS, FIELDS_EN, type ScreeningRow } from "../src/lib/screening";

/** JCE-395: the reader's own table — its formulas, its middle, and what a link carries. */
const row = (o: Partial<ScreeningRow>) => ({ id: "a", topLine: null, fiscalYear: "2026年3月期", revenue: 200e8, employees: 1000, netMargin: 5, operatingMargin: null, ...o }) as ScreeningRow;
const run = (text: string, r = row({})) => { const p = parseFormula(text); if (!p.ok) throw new Error(`stopped at ${p.at}`); return evaluate(p.node, r); };

describe("a reader's formula", () => {
  it("computes in the units the table shows, with the usual precedence", () => {
    expect(run("[売上高] / [従業員] * 10000")).toBeCloseTo(2000);
    expect(run("（[売上高]＋100）÷２")).toBeCloseTo(150);
    expect(run("10 - 2 - 3 + [純利益率] * 2")).toBe(15);
    expect(run("-[純利益率] + 1,000")).toBe(995);
  });

  it("gives nothing when a figure is missing or the divisor is zero", () => {
    expect(run("[営業利益率] + 1")).toBeNull();
    expect(run("[売上高] / ([純利益率] - 5)")).toBeNull();
    expect(run("[売上高] / 2", row({ topLine: "経常収益" }))).toBeNull();
  });

  it("reads figures and arithmetic only", () => {
    for (const text of ["", "1 + 2", "[売上高] +", "([売上高]", "[ない項目] * 2", "alert(1)", "[売上高].constructor", "[]", "[売上高] [従業員]", "(".repeat(100) + "[売上高]"]) expect(parseFormula(text).ok, text).toBe(false);
  });

  it("understands every figure by the names the page shows", () => {
    for (const id of FIELD_IDS)
      for (const text of [FIELDS[id].short, FIELDS_EN[id].short]) {
        const p = parseFormula(`[${text}]`);
        expect(p.ok && p.fields[0], text).toBe(id);
      }
  });
});

describe("a formula's units", () => {
  it("names one size in both languages, whatever unit the table shows", () => {
    const size: Record<string, number> = { "億円": 1e8, "万円": 1e4, "¥100 million": 1e8, "¥10,000": 1e4 };
    for (const id of FIELD_IDS) {
      const [ja, en] = [formulaUnit(id, false), formulaUnit(id, true)];
      expect(size[en] ?? 1, id).toBe(FIELDS[id].scale);
      expect(size[ja] ?? 1, id).toBe(FIELDS[id].scale);
    }
  });
});

describe("the group", () => {
  it("has a middle from three figures on", () => {
    expect(middleOf([1, null, 3])).toBeNull();
    expect(middleOf([9, null, 1, 3])).toEqual({ median: 3, count: 3 });
    expect(middleOf([4, 1, 2, 3])).toEqual({ median: 2.5, count: 4 });
  });

  it("places a value only in a population large enough", () => {
    expect(percentile(5, [1, 2, 3])).toBeNull();
    expect(percentile(25, Array.from({ length: 100 }, (_, i) => i + 1))).toBe(25);
  });
});

describe("keeping and sharing", () => {
  const clip: Clip = { id: "c1", kind: "quote", title: "事業等のリスク", detail: "secret passage", href: "https://disclosure2dl.edinet-fsa.go.jp/searchdocument/pdf/S100XXXX.pdf", source: "有価証券報告書", savedOn: "2026-12-27", stance: "for", note: "" };
  const note: Notebook = { id: "n1", name: "自動車", companies: ["toyota", "honda"], fields: ["revenue"], formulas: [{ name: "x", text: "[売上高] * 2" }], notes: { hypothesis: "private" }, clips: [clip], read: { toyota: "2025年3月期" } };

  it("never puts the notes in a link", () => {
    const link = encodeNotebook(note);
    expect(decodeURIComponent(link)).not.toMatch(/private|secret/);
    expect(decodeNotebook(link, "n2")).toEqual({ ...note, id: "n2", notes: {}, clips: [], read: {} });
  });

  it("carries the notes and materials only in the link made for that", () => {
    expect(decodeNotebook(encodeWhole(note), "n2")).toEqual({ ...note, id: "n2", read: {} });
  });

  it("opens a notebook kept before materials existed, and drops a material that leads elsewhere", () => {
    const old: Partial<Notebook> = { ...note };
    delete old.clips;
    expect(parseNotebook(old)).toEqual({ ...note, clips: [] });
    for (const href of ["javascript:alert(1)", "//evil.example", "/\\evil.example", "https://evil.example/"]) expect(parseNotebook({ ...note, clips: [{ ...clip, href }] })?.clips, href).toEqual([]);
  });

  it("keeps one copy of the same view and stops at its limit", () => {
    expect(withClip(note, { ...clip, id: "c2" })?.clips.map((c) => c.id)).toEqual(["c2"]);
    const full = { ...note, clips: Array.from({ length: NOTEBOOK_LIMITS.clips }, (_, i) => ({ ...clip, id: `c${i}`, href: `/compare?ids=${i}` })) };
    expect(withClip(full, clip)).toBeNull();
  });

  it("drops what it did not write", () => {
    expect(parseNotebook({ ...note, companies: ["toyota", "../x", 3], fields: ["revenue", "price"], formulas: [{ name: "x", text: "alert(1)" }] })).toMatchObject({ companies: ["toyota"], fields: ["revenue"], formulas: [] });
    expect(decodeNotebook("#n=%7Bbroken", "n2")).toBeNull();
  });

  it("points out a year newer than the one read", () => {
    expect(renewed(note, new Map([["toyota", row({})], ["honda", row({})]]))).toEqual(["toyota"]);
  });
});
