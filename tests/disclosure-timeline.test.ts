import { describe, expect, it } from "vitest";
import {
  buildDisclosures,
  filingsFromDay,
  planDisclosureUpdate,
  todayJst,
} from "../scripts/pipeline/disclosure-timeline.mjs";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import disclosuresJson from "@/data/disclosures.json";
import { disclosuresSchema, parseContent } from "@/lib/content/schemas";

/**
 * 開示タイムライン (JCE-225): the generation keeps only the filing kinds the section shows, drops
 * withdrawn filings and companies outside the register, and the committed data stays sorted, capped
 * and attached to real entries.
 */

const byCode = new Map([["E00001", ["acme"]]]);

describe("filingsFromDay", () => {
  it("keeps the shown kinds for registered companies, verbatim", () => {
    const filings = filingsFromDay(
      [
        {
          docID: "S100AAAA",
          edinetCode: "E00001",
          docTypeCode: "180",
          docDescription: "臨時報告書",
          submitDateTime: "2026-12-01 15:00",
          withdrawalStatus: "0",
        },
        {
          docID: "S100BBBB",
          edinetCode: "E00001",
          docTypeCode: "350",
          docDescription: "大量保有報告書",
          submitDateTime: "2026-12-01 15:00",
          withdrawalStatus: "0",
        },
        {
          docID: "S100CCCC",
          edinetCode: "E00001",
          docTypeCode: "120",
          docDescription: "有価証券報告書－第10期",
          submitDateTime: "2026-06-20 09:00",
          withdrawalStatus: "1",
        },
        {
          docID: "S100DDDD",
          edinetCode: "E99999",
          docTypeCode: "120",
          docDescription: "有価証券報告書",
          submitDateTime: "2026-06-20 09:00",
          withdrawalStatus: "0",
        },
      ],
      byCode,
    );
    expect(filings).toEqual([
      {
        companyIds: ["acme"],
        docId: "S100AAAA",
        submittedAt: "2026-12-01",
        docTypeCode: "180",
        title: "臨時報告書",
      },
    ]);
  });
});

describe("buildDisclosures", () => {
  it("sorts newest first, deduplicates by docId and caps per company", () => {
    const filing = (docId: string, submittedAt: string) => ({
      companyIds: ["acme"],
      docId,
      submittedAt,
      docTypeCode: "120",
      title: "有価証券報告書",
    });
    const built = buildDisclosures(
      [filing("S100AAAA", "2025-06-20"), filing("S100BBBB", "2026-06-20"), filing("S100BBBB", "2026-06-20")],
      1,
    );
    expect(built.acme).toHaveLength(1);
    expect(built.acme[0].docId).toBe("S100BBBB");
  });
});

describe("planDisclosureUpdate (JCE-226 automation)", () => {
  const filing = (docId: string) => ({
    docId,
    submittedAt: "2026-12-01",
    docTypeCode: "180",
    title: "臨時報告書",
  });
  const previous = {
    source: "EDINET（金融庁）提出書類一覧",
    generatedAt: "2026-12-06",
    windowDays: 400,
    companies: { acme: [filing("S100AAAA")], beta: [filing("S100BBBB")] },
  };
  const options = { days: 400, today: "2026-12-07" };

  it("is idempotent: an unchanged map proposes no rewrite, so generatedAt does not churn", () => {
    const plan = planDisclosureUpdate(previous, structuredClone(previous.companies), options);
    expect(plan.changed).toBe(false);
    expect(plan.output).toBeNull();
    expect(plan.refused).toBeNull();
    expect(plan.addedFilings).toBe(0);
    expect(plan.removedFilings).toBe(0);
  });

  it("writes only when filings actually changed, and counts the difference", () => {
    const companies = { acme: [filing("S100CCCC"), filing("S100AAAA")], beta: [filing("S100BBBB")] };
    const plan = planDisclosureUpdate(previous, companies, options);
    expect(plan.changed).toBe(true);
    expect(plan.output?.generatedAt).toBe("2026-12-07");
    expect(plan.addedFilings).toBe(1);
    expect(plan.removedFilings).toBe(0);
    expect(plan.companies).toBe(2);
    expect(plan.filings).toBe(3);
  });

  it("refuses a collapsed result instead of overwriting the committed data", () => {
    const plan = planDisclosureUpdate(previous, { acme: [filing("S100AAAA")] }, options);
    expect(plan.changed).toBe(false);
    expect(plan.output).toBeNull();
    expect(plan.refused).toContain("companies 2 -> 1");
    const forced = planDisclosureUpdate(previous, { acme: [filing("S100AAAA")] }, { ...options, force: true });
    expect(forced.changed).toBe(true);
  });

  it("refuses an empty result, and writes a first generation with no previous file", () => {
    expect(planDisclosureUpdate(previous, {}, options).refused).not.toBeNull();
    const first = planDisclosureUpdate(null, { acme: [filing("S100AAAA")] }, options);
    expect(first.changed).toBe(true);
    expect(first.companiesBefore).toBe(0);
  });
});

describe("todayJst", () => {
  it("is the JST calendar date, not UTC (a 07:00 JST run is yesterday in UTC)", () => {
    expect(todayJst(new Date("2026-12-07T22:00:00Z"))).toBe("2026-12-08");
    expect(todayJst(new Date("2026-12-07T14:59:00Z"))).toBe("2026-12-07");
  });
});

describe("src/data/disclosures.json", () => {
  const data = parseContent(disclosuresSchema, disclosuresJson, "src/data/disclosures.json");
  // File names, not the companies index: importing every entry just to list ids is what OOMs this suite.
  const knownIds = new Set(
    readdirSync(join(process.cwd(), "src", "data", "companies"))
      .filter((f) => f.endsWith(".json"))
      .map((f) => f.slice(0, -5)),
  );

  it("attaches filings only to registered companies, newest first, at most 12 each", () => {
    for (const [companyId, filings] of Object.entries(data.companies)) {
      expect(knownIds.has(companyId), companyId).toBe(true);
      expect(filings.length).toBeGreaterThan(0);
      expect(filings.length).toBeLessThanOrEqual(12);
      const dates = filings.map((f) => f.submittedAt);
      expect(dates).toEqual([...dates].sort().reverse());
      expect(new Set(filings.map((f) => f.docId)).size).toBe(filings.length);
    }
  });
});
