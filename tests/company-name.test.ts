import { describe, expect, it } from "vitest";
import { displayCompanyName } from "@/lib/company-name";

describe("displayCompanyName", () => {
  it("folds full-width Latin letters and digits to half width", () => {
    expect(displayCompanyName("ＡＣＳＬ")).toBe("ACSL");
    expect(displayCompanyName("ＶＲＡＩＮ　Ｓｏｌｕｔｉｏｎ")).toBe("VRAIN Solution");
    expect(displayCompanyName("ｆｏｏ１２３")).toBe("foo123");
  });

  it("folds full-width symbols and the ideographic space", () => {
    expect(displayCompanyName("Ａ＆Ｄ")).toBe("A&D");
    expect(displayCompanyName("ＡＳＡＨＩ　ＥＩＴＯホールディングス")).toBe("ASAHI EITOホールディングス");
  });

  it("collapses runs of spaces and trims", () => {
    expect(displayCompanyName("　ＡＢ　　 ＣＤ　")).toBe("AB CD");
  });

  it("leaves Japanese text, half-width kana and other compatibility characters as they are", () => {
    expect(displayCompanyName("トヨタ自動車")).toBe("トヨタ自動車");
    expect(displayCompanyName("ｶﾌﾞｼｷ①")).toBe("ｶﾌﾞｼｷ①");
    expect(displayCompanyName("株式会社ＮＴＴデータ")).toBe("株式会社NTTデータ");
  });

  it("leaves an empty or already half-width name unchanged", () => {
    expect(displayCompanyName("")).toBe("");
    expect(displayCompanyName("KDDI")).toBe("KDDI");
    expect(displayCompanyName("SBI Holdings")).toBe("SBI Holdings");
  });
});
