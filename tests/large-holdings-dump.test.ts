import { describe, expect, it } from "vitest";
import { holdingFacts, instanceFacts, readingsOf } from "../scripts/pipeline/large-holdings-dump.mjs";

describe("the facts of a 大量保有報告書 (JCE-423)", () => {
  it("keeps the holding and leaves out where a holder lives, their birth date and long texts", () => {
    const csv = [["要素ID", "項目名", "コンテキストID", "値"], ["jplvh_cor:HoldingRatioOfShareCertificatesEtc", "", "FilingDateInstant", "0.0523"], ["jplvh_cor:ResidentialAddressOrAddressOfRegisteredHeadquarter", "", "F", "東京都"], ["jplvh_cor:DateOfBirth", "", "F", "1960-01-01"], ["jplvh_cor:SomethingTextBlock", "", "F", "長い"], ["jplvh_cor:NameOfIssuer", "", "F", ""]];
    expect(holdingFacts("\uFEFF" + csv.map((r) => r.map((c) => `"${c}"`).join("\t")).join("\r\n"))).toEqual([["jplvh_cor:HoldingRatioOfShareCertificatesEtc", "FilingDateInstant", "0.0523"]]);
  });

  it("reads the same facts from the XBRL where there is no CSV", () => {
    const xml = `<xbrli:xbrl><jplvh_cor:HoldingRatioOfShareCertificatesEtc contextRef="FilingDateInstant" unitRef="pure" decimals="4">0.0523</jplvh_cor:HoldingRatioOfShareCertificatesEtc><jplvh_cor:Name contextRef="H1">A&amp;B</jplvh_cor:Name><jplvh_cor:DateOfBirth contextRef="H1">1960-01-01</jplvh_cor:DateOfBirth><jplvh_cor:FormerName contextRef="H1" xsi:nil="true"/></xbrli:xbrl>`;
    expect(instanceFacts(xml)).toEqual([["jplvh_cor:HoldingRatioOfShareCertificatesEtc", "FilingDateInstant", "0.0523"], ["jplvh_cor:Name", "H1", "A&B"], ["jplvh_cor:FormerName", "H1", "－"]]);
  });
});

it("takes from earlier dumps only the reports that were read", () => {
  const fact = [["jplvh_cor:Name", "F", "甲"]];
  const got = readingsOf([[{ docId: "S1", facts: [], problem: "429" }, { docId: "S2", facts: fact }], [{ docId: "S1", facts: fact, from: "xbrl" }]]);
  expect([...got].map(([id, r]) => [id, r.from])).toEqual([["S2", "csv"], ["S1", "xbrl"]]);
});
