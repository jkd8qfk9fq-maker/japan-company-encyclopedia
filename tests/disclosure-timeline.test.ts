import { describe, expect, it } from "vitest";
import { buildDisclosures, filingsFromDay } from "../scripts/pipeline/disclosure-timeline.mjs";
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
