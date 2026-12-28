import { describe, expect, it } from "vitest";
import { holderKey, matchHolders } from "@/lib/shareholder-match";

const rows = (...names: string[]) => names.map((name) => ({ name }));

describe("前年の株主との対応（JCE-375）", () => {
  it("folds the ways one holder is written", () => {
    expect(holderKey("KDDI㈱")).toBe(holderKey("KDDI株式会社"));
    expect(holderKey("日本マスタートラスト信託銀行(株)(信託口)")).toBe(holderKey("日本マスタートラスト信託銀行株式会社（信託口）"));
    expect(holderKey("NIPPON ACTIVE VALUE FUND PLC(常任代理人　香港上海銀行)")).toBe(holderKey("NIPPON ACTIVE VALUE FUND PLC"));
    expect(holderKey("ＧＦＡ株式会社（注）１")).toBe(holderKey("GFA株式会社"));
    expect(holderKey("イオン共栄会（野村證券口）")).toBe(holderKey("イオン共栄会（野村証券口）"));
    expect(holderKey("山  崎　豊  和")).toBe(holderKey("山　﨑　豊　和"));
    expect(holderKey("MLPFS CUSTODY ACCOUNT（注３）（常任代理人　ＢＯＦＡ証券株式会社）")).toBe(holderKey("MLPFS CUSTODY ACCOUNT（注５）（常任代理人　ＢＯＦＡ証券株式会社）"));
  });

  it("keeps accounts, trusts and other companies apart", () => {
    expect(holderKey("STATE STREET BANK AND TRUST COMPANY 505001（常任代理人 A）")).not.toBe(holderKey("STATE STREET BANK AND TRUST COMPANY 505103（常任代理人 A）"));
    expect(holderKey("株式会社日本カストディ銀行（信託口）")).not.toBe(holderKey("株式会社日本カストディ銀行（信託口４）"));
    expect(holderKey("甲株式会社")).not.toBe(holderKey("株式会社甲"));
    expect(holderKey("水島　亨")).not.toBe(holderKey("水嶋　亨"));
  });

  it("does not guess when a folded name stands twice in one list", () => {
    const now = rows("BANK（常任代理人 A）", "BANK（常任代理人 B）");
    const before = rows("BANK（常任代理人 B）", "BANK（常任代理人 C）");
    const { previousOf, gone } = matchHolders(now, before);
    expect(previousOf.get(now[0]!)).toBeUndefined();
    expect(previousOf.get(now[1]!)).toBe(before[0]);
    expect(gone).toEqual([before[1]]);
  });
});
