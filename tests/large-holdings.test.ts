import { describe, expect, it } from "vitest";
import { companies } from "@/data/companies";
import { largeHoldings, largeHoldingsPeriod } from "@/lib/large-holdings-data";
import { latestHoldings, readHolding } from "../scripts/pipeline/large-holdings.mjs";

const T = "FilingDateInstant";
type Fact = [string, string, string];
const figures = (context: string, held: string, issued: string, ratio: string, residual = "－"): Fact[] => [["TotalNumberOfStocksEtcHeld", context, held], ["TotalNumberOfOutstandingStocksEtc", context, issued], ["NumberOfResidualStocksHeld", context, residual], ["HoldingRatioOfShareCertificatesEtc", context, ratio]].map(([e, c, v]) => [`jplvh_cor:${e}`, c, v]);
const holder = (n: number, name: string, ...f: [string, string, string, string?]): Fact[] => [...figures(`${T}_x000FilerLargeVolumeHolder${n}Member`, ...f), ["jplvh_cor:Name", `${T}_x000FilerLargeVolumeHolder${n}Member`, name]];
const day = (asOf: string): Fact => ["jplvh_cor:DateWhenFilingRequirementAroseCoverPage", T, asOf];
const filing = (docId: string, submittedAt: string, facts: Fact[], more = {}) => ({ id: "a", docId, submittedAt, docTypeCode: "350", parentDocId: null, filerCode: "E1", facts, ...more });

describe("a report of a holding over 5% (JCE-423)", () => {
  const joint = filing("S1000001", "2026-04-10", [day("2026-04-02"), ...holder(1, "Ａ&amp;Ｂ　投資", "30", "1000", "0.03"), ...holder(2, "山田　花子", "40", "1000", "0.0381", "50"), ...figures(T, "70", "1000", "0.0667", "50"), ["jplvh_cor:HoldingRatioOfShareCertificatesEtcPerLastReport", T, "0.0512"]]);

  it("gives the total, the one before and each joint holder, largest first", () => {
    expect(readHolding(joint)).toEqual({ value: { docId: "S1000001", submitted: "2026-04-10", asOf: "2026-04-02", ratio: "6.67", previous: "5.12", holders: [{ name: "山田 花子", ratio: "3.81" }, { name: "A&B 投資", ratio: "3.00" }] } });
  });

  it("is left out when the shares printed give another percentage, in the total or for one holder", () => {
    expect(readHolding(filing("S1000001", "2026-04-10", [day("2026-04-02"), ...holder(1, "甲", "70", "1000", "0.0800")]))).toHaveProperty("reason");
    expect(readHolding(filing("S1000001", "2026-04-10", [day("2026-04-02"), ...holder(1, "甲", "30", "1000", "0.0500"), ...holder(2, "乙", "40", "1000", "0.0400"), ...figures(T, "70", "1000", "0.0700")]))).toHaveProperty("reason");
  });

  it("counts the potential shares of all joint holders where the form does", () => {
    const group = (n: number): Fact => ["jplvh_cor:NumberOfResidualStocksEtcHeldByFilersAndJointHolders", `${T}_x000FilerLargeVolumeHolder${n}Member`, "200"];
    const read = readHolding(filing("S1000001", "2026-06-10", [day("2026-06-02"), ...holder(1, "甲", "120", "1000", "0.1000", "100"), group(1), ...holder(2, "乙", "120", "1000", "0.1000", "100"), group(2), ...figures(T, "240", "1000", "0.2000", "200")]));
    expect(read).toMatchObject({ value: { ratio: "20.00", holders: [{ ratio: "10.00" }, { ratio: "10.00" }] } });
  });

  it("reads a joint holder below zero, whom the total counts as none", () => {
    const read = readHolding(filing("S1000001", "2026-04-10", [day("2026-04-02"), ...holder(1, "甲", "70", "1000", "0.0700"), ...holder(2, "乙", "-20", "1000", "-0.0200"), ...figures(T, "70", "1000", "0.0700")]));
    expect(read).toMatchObject({ value: { ratio: "7.00", holders: [{ ratio: "7.00" }, { name: "乙", ratio: "-2.00" }] } });
  });

  const one = (ratio: string, held: string, asOf: string) => [day(asOf), ...holder(1, "甲", held, "1000", ratio)];

  it("shows only the newest report of a filer, as corrected", () => {
    const { latest } = latestHoldings([filing("S1000001", "2026-01-10", one("0.0600", "60", "2026-01-05")), filing("S1000002", "2026-03-10", one("0.0800", "80", "2026-03-05")), filing("S1000003", "2026-03-20", one("0.0700", "70", "2026-03-05"), { docTypeCode: "360", parentDocId: "S1000002" })]);
    expect(latest.map((r) => [r.docId, r.ratio, r.corrects])).toEqual([["S1000003", "7.00", "S1000002"]]);
  });

  it("drops an older report whose largest holder stands in a newer one under another filer's code", () => {
    const older = filing("S1000001", "2026-01-10", one("0.0600", "60", "2026-01-05"));
    const newer = (name: string) => filing("S1000002", "2026-03-10", [day("2026-03-05"), ...holder(1, "乙", "70", "1000", "0.0700"), ...holder(2, name, "10", "1000", "0.0100"), ...figures(T, "80", "1000", "0.0800")], { filerCode: "E2" });
    expect(latestHoldings([older, newer("甲")]).latest.map((r) => r.docId)).toEqual(["S1000002"]);
    expect(latestHoldings([older, newer("丙")]).latest.map((r) => r.docId)).toEqual(["S1000002", "S1000001"]);
  });

  it("does not fall back on an older report when the newest cannot be read", () => {
    const { latest, unread } = latestHoldings([filing("S1000001", "2026-01-10", one("0.0600", "60", "2026-01-05")), filing("S1000002", "2026-03-10", [])]);
    expect(latest).toEqual([]);
    expect(unread).toHaveLength(1);
  });
});

describe("the holdings on file", () => {
  it("belong to entries, newest first, within the days read", () => {
    const ids = new Set(companies.map((c) => c.id));
    expect(Object.keys(largeHoldings).length).toBeGreaterThan(2400);
    const bad = Object.entries(largeHoldings).filter(([id, { reports }]) => !ids.has(id) || reports.some((r, i) => r.asOf > r.submitted || r.submitted > largeHoldingsPeriod.until || (i > 0 && r.submitted > reports[i - 1].submitted)));
    expect(bad.map(([id]) => id)).toEqual([]);
  });
});
