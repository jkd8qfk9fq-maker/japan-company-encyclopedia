import { describe, expect, it } from "vitest";
import { fiveYearFigures, tidyLabel } from "../scripts/research/evidence-pack.mjs";

/**
 * The label a series carries is the row heading the filing prints. 西日本旅客鉄道 prints the unit
 * BEFORE the heading ("百万円  営業収益  1,031,103…"), and walking back from the figures used to
 * return 「百万円営業収益」 — which verify-financials accepted, because that text is in the table.
 */

const CTX = ["Prior4Year", "Prior3Year", "Prior2Year", "Prior1Year", "CurrentYear"];
const row = (element: string, context: string, value: number) => ({ 要素ID: `jpcrp_cor:${element}`, 項目名: element, コンテキストID: context, 単位: "円", 値: String(value) });

const REVENUE = [1_031_103, 1_395_531, 1_635_023, 1_707_944, 1_845_840].map((m) => m * 1_000_000);
const NET = [-113_198, 88_528, 98_761, 113_958, 127_499].map((m) => m * 1_000_000);
const rows = CTX.flatMap((c, i) => [
  row("NetSalesSummaryOfBusinessResults", `${c}Duration`, REVENUE[i]),
  row("ProfitLossAttributableToOwnersOfParentSummaryOfBusinessResults", `${c}Duration`, NET[i]),
  row("TotalAssetsSummaryOfBusinessResults", `${c}Instant`, 3_702_421_000_000 + i * 1_000_000_000),
]);

const table = (unitFirst: boolean) =>
  unitFirst
    ? "連結経営指標等 回次第35期第36期第37期第38期第39期決算年月2022年３月2023年３月2024年３月2025年３月2026年３月 百万円    営業収益1,031,1031,395,5311,635,0231,707,9441,845,840 百万円    親会社株主に帰属する当期純利益又は親会社株主に帰属する当期純損失（△）△113,19888,52898,761113,958127,499"
    : "連結経営指標等 回次第35期第36期第37期第38期第39期決算年月2022年３月2023年３月2024年３月2025年３月2026年３月 営業収益(百万円)1,031,1031,395,5311,635,0231,707,9441,845,840 親会社株主に帰属する当期純利益又は親会社株主に帰属する当期純損失（△）(百万円)△113,19888,52898,761113,958127,499";

const labels = (unitFirst: boolean) => {
  const f = (fiveYearFigures as (...args: unknown[]) => unknown)(rows, "2026-03-31", [], table(unitFirst)) as { revenue: { label: string }[]; netIncome: { label: string }[] };
  return { revenue: f.revenue[0].label, netIncome: f.netIncome[0].label };
};

describe("printed row labels", () => {
  it("do not start with a unit printed before the heading", () => {
    expect(labels(true).revenue).toBe("営業収益");
    expect(labels(true).netIncome).toBe("親会社株主に帰属する当期純利益又は親会社株主に帰属する当期純損失（△）");
  });

  it("are unchanged when the unit follows the heading, as most filings print it", () => {
    expect(labels(false).revenue).toBe("営業収益");
    expect(labels(false).netIncome).toBe("親会社株主に帰属する当期純利益又は親会社株主に帰属する当期純損失（△）");
  });

  it("do not keep the 期 of a 「2026年９月期」 header, which survived as 「期売上収益」", () => {
    const text =
      "連結経営指標等 回次第35期第36期第37期第38期第39期決算年月2022年９月期2023年９月期2024年９月期2025年９月期2026年９月期売上収益(百万円)1,031,1031,395,5311,635,0231,707,9441,845,840 親会社株主に帰属する当期純利益又は親会社株主に帰属する当期純損失（△）(百万円)△113,19888,52898,761113,958127,499";
    const f = (fiveYearFigures as (...args: unknown[]) => unknown)(rows, "2026-09-30", [], text) as { revenue: { label: string }[] };
    expect(f.revenue[0].label).toBe("売上収益");
  });

  // 2026-11-19: five entries carried the whole table header in revenueLabel — 和暦 年月 columns and a 「(1）連結経営指標等」
  // prefix were not recognised as header, so the walk back from the figures kept them (green-cross-holdings, mikuni,
  // kuribayashi-steamship, misonoza-theatrical, rion).
  it.each([
    ["和暦の決算年月（3桁の回次の直後から）", "連結経営指標等 回次第121期第122期第123期第124期第125期決算年月令和４年３月令和５年３月令和６年３月令和７年３月令和８年３月売上高(百万円)1,031,1031,395,5311,635,0231,707,9441,845,840"],
    ["(1）連結経営指標等 と 第１期 の回次", "(1）連結経営指標等回次第１期第２期決算年月令和７年４月令和８年４月売上高(百万円)1,031,1031,395,5311,635,0231,707,9441,845,840"],
    ["(1)連結経営指標等 の直後", "(1)連結経営指標等売上高(百万円)1,031,1031,395,5311,635,0231,707,9441,845,840"],
    ["平成の決算年月", "回次第121期第122期決算年月平成30年３月平成31年３月売上高(百万円)1,031,1031,395,5311,635,0231,707,9441,845,840"],
  ])("do not keep the table header (%s)", (_, head) => {
    const text = `${head} 親会社株主に帰属する当期純利益又は親会社株主に帰属する当期純損失（△）(百万円)△113,19888,52898,761113,958127,499`;
    const f = (fiveYearFigures as (...args: unknown[]) => unknown)(rows, "2026-03-31", [], text) as { revenue: { label: string }[] };
    expect(f.revenue[0].label).toBe("売上高");
  });
});

// JCE-346: 88 registered entries carried the row above's empty cells in front of a label.
describe("tidyLabel", () => {
  it.each([
    ["－－－－純資産額", "純資産額"],
    ["―連結経常利益", "連結経常利益"],
    ["(－)(－)(－)(－)純資産額", "純資産額"],
    ["うち連結信託報酬百万円―――20連結経常利益", "連結経常利益"],
    ["事業収益（千円）－－－－－経常損失（△）", "経常損失（△）"],
    ["－－－－Ｂ種優先株式（株）66－－－－純資産額", "純資産額"],
    ["(単位:百万円)売上収益", "売上収益"],
    ["純資産額（百万円）45", "純資産額"],
    ["売上高営業利益率（％）1.20.61.00.52.2経常利益", "経常利益"],
  ])("takes other rows' cells off %s", (raw, label) => expect(tidyLabel(raw)).toBe(label));

  it.each(["売上高", "経常利益又は経常損失（△）", "当期利益(親会社の所有者に帰属)", "親会社株主に帰属する当期純利益又は親会社株主に帰属する当期純損失（△）", "インターネット・サービス収益"])("leaves %s alone", (label) =>
    expect(tidyLabel(label)).toBe(label));

  it("keeps the heading when the empty cells come after it", () => expect(tidyLabel("売上高(千円)――――")).toBe("売上高"));
});
