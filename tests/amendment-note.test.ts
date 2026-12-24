import { describe, expect, it } from "vitest";
import { amendedSectionsNote, sectionNames } from "../scripts/pipeline/amendment-note.mjs";
import { PROSE_ELEMENTS } from "../scripts/research/evidence-pack.mjs";

/** The note an amended filing leaves on an entry is shown to readers (JCE-057), so it must read as one (JCE-348). */
describe("amendment note", () => {
  it("names the changed sections as the filing prints them", () => {
    expect(sectionNames(["MajorShareholdersTextBlock", "ShareholdingsTextBlock"])).toBe("【大株主の状況】・【株式の保有状況】");
    expect(sectionNames(["GovernanceTextBlock", "StrategyTextBlock"])).toBe("【サステナビリティに関する考え方及び取組】");
  });

  it("never shows an element name or an instruction, for any section the pipeline compares", () => {
    for (const element of PROSE_ELEMENTS.map((e: string) => e.replace(/^[^:]*:/, "")).concat("SomethingNewTextBlock")) {
      const note = amendedSectionsNote("S100ZL42", [element]);
      expect(note).not.toMatch(/TextBlock|docID|こと。?$|してください|要確認/);
    }
  });
});
