import { describe, expect, it } from "vitest";
import { holdingFacts } from "../scripts/pipeline/large-holdings-dump.mjs";

describe("the facts of a 大量保有報告書 (JCE-423)", () => {
  it("keeps the holding and leaves out where a holder lives, their birth date and long texts", () => {
    const csv = [["要素ID", "項目名", "コンテキストID", "値"], ["jplvh_cor:HoldingRatioOfShareCertificatesEtc", "", "FilingDateInstant", "0.0523"], ["jplvh_cor:ResidentialAddressOrAddressOfRegisteredHeadquarter", "", "F", "東京都"], ["jplvh_cor:DateOfBirth", "", "F", "1960-01-01"], ["jplvh_cor:SomethingTextBlock", "", "F", "長い"], ["jplvh_cor:NameOfIssuer", "", "F", ""]];
    expect(holdingFacts("\uFEFF" + csv.map((r) => r.map((c) => `"${c}"`).join("\t")).join("\r\n"))).toEqual([["jplvh_cor:HoldingRatioOfShareCertificatesEtc", "FilingDateInstant", "0.0523"]]);
  });
});
