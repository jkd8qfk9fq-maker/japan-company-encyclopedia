import { describe, expect, it } from "vitest";
import { NOTE_GROUPS, NOTE_LABELS } from "@/lib/filing-notes";
import { COMPANY_TABS } from "@/lib/company-tabs";
import { NOTES, chooseBlocks, saysNone } from "../scripts/filing-text/notes.mjs";
import { notesOf } from "../scripts/pipeline/filing-dump.mjs";

/** The notes and schedules of a filing, shown as printed (JCE-392). */
const ix = (element: string, body: string, extra = "") => `<ix:nonNumeric contextRef="CurrentYearDuration" name="jpcrp_cor:${element}" ${extra}>${body}</ix:nonNumeric>`;

describe("reading the disclosures", () => {
  it("keeps merged cells, so a heading stays over its columns", () => {
    const table = `<table><tr><td rowspan="2">設備の内容</td><td colspan="2">投資予定額</td></tr><tr><td>総額(千円)</td><td>既支払額(千円)</td></tr><tr><td>内装</td><td><ix:nonFraction name="x:y">142,500</ix:nonFraction></td><td>―</td></tr></table>`;
    expect(notesOf([ix("PlannedAdditionsRetirementsEtcOfFacilitiesTextBlock", table)])).toEqual({
      "facility-plans": { scope: null, blocks: [{ type: "table", rows: [[["設備の内容", 1, 2], ["投資予定額", 2, 1]], ["総額(千円)", "既支払額(千円)"], ["内装", "142,500", "―"]] }] },
    });
  });

  it("follows a continued block within its own document only", () => {
    const a = ix("MajorFacilitiesTextBlock", "<p>本社</p>", 'continuedAt="c1"') + '<ix:continuation id="c1"><p>工場</p></ix:continuation>';
    const other = '<ix:continuation id="c1"><p>別の書類の続き</p></ix:continuation>';
    expect(notesOf([a, other])["facilities"].blocks.map((b) => b.text)).toEqual(["本社", "工場"]);
  });

  it("prefers the group's note and this year's, and says when only the filing company's is printed", () => {
    const group = { element: "NotesBusinessCombinationsConsolidatedFinancialStatementsTextBlock", context: "CurrentYearDuration" };
    const alone = { element: "NotesBusinessCombinationsFinancialStatementsTextBlock", context: "CurrentYearDuration_NonConsolidatedMember" };
    const last = { element: "PropertyPlantAndEquipmentInformationForEachRegionTextBlock", context: "Prior1YearDuration" };
    expect(chooseBlocks([group, alone])).toEqual({ scope: null, blocks: [group] });
    expect(chooseBlocks([alone])).toEqual({ scope: "company", blocks: [alone] });
    expect(chooseBlocks([last, { ...last, context: "CurrentYearDuration" }]).blocks).toHaveLength(1);
    expect(chooseBlocks([last]).blocks).toEqual([]);
  });

  it("tells 「該当事項はありません」 from a section with something in it", () => {
    const p = (text: string) => ({ type: "paragraph", text });
    expect(saysNone([p("(継続企業の前提に関する事項)"), p("該当事項はありません。")])).toBe(true);
    expect(saysNone([p("当社の借入金には財務制限条項が付されております。")])).toBe(false);
    expect(saysNone([p("該当事項はありません。"), { type: "table", rows: [["1"]] }])).toBe(false);
  });

  it("does not collect the officers' names, birth dates or careers", () => {
    for (const element of ["InformationAboutOfficersTextBlock", "CareerSummaryInformationAboutDirectorsAndCorporateAuditorsTextBlock", "MajorShareholdersTextBlock"])
      expect(Object.values(NOTES).some((pattern) => pattern.test(element))).toBe(false);
  });
});

describe("showing them", () => {
  it("names every disclosure once, in one group", () => {
    expect(NOTE_GROUPS.flatMap((g) => g.keys).sort()).toEqual(Object.keys(NOTES).sort());
    expect(Object.keys(NOTE_LABELS).sort()).toEqual(Object.keys(NOTES).sort());
  });
  it("puts the schedule of borrowings in a tab: a panel no tab holds is never shown", () => {
    expect(COMPANY_TABS.flatMap((t) => [...t.panels])).toContain("borrowings");
  });
});
