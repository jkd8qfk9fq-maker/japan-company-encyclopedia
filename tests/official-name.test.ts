import { describe, expect, it } from "vitest";
import { companies } from "@/data/companies";
import { formerName } from "@/lib/company-name";
import { coverNameFields, splitCoverName } from "../scripts/pipeline/official-name.mjs";
import { nameVariants } from "../scripts/pipeline/prose-policy.mjs";

describe("cover names (JCE-350)", () => {
  it("splits what the cover prints after the name, word for word", () => {
    expect(coverNameFields("Umios株式会社（旧会社名　マルハニチロ株式会社）", "Umios Corporation（旧英訳名　Maruha Nichiro Corporation）（注）2025年6月25日開催の")).toEqual({
      officialName: "Umios株式会社", officialNameNote: "（旧会社名　マルハニチロ株式会社）", nameEn: "Umios Corporation", nameEnNote: "（旧英訳名　Maruha Nichiro Corporation）（注）2025年6月25日開催の",
    });
    expect(splitCoverName("INCLUSIVE Holdings株式会社2025年10月1日付で商号の登記上の表記を").name).toBe("INCLUSIVE Holdings株式会社");
    expect(splitCoverName("株式会社ティーケーピー（2026年6月1日付で株式会社TKPへ商号変更を予定しております。）").name).toBe("株式会社ティーケーピー");
  });

  it("leaves a name whole when nothing follows it", () => {
    for (const name of ["株式会社ホテル、ニューグランド", "Institution for a Global Society株式会社", "株式会社（仮）企画"]) expect(splitCoverName(name)).toEqual({ name });
  });

  it("reads a former name, and none from a note that says something else", () => {
    expect(formerName({ officialNameNote: "（旧会社名：株式会社淀川製鋼所）", nameEnNote: "（旧英訳名：Yodogawa Steel Works,Ltd.）（注）" })).toEqual({ ja: "株式会社淀川製鋼所", en: "Yodogawa Steel Works,Ltd." });
    expect(formerName({ officialNameNote: "（旧会社名　株式会社クオンツ）", nameEnNote: "（旧英訳名　 M&A Research Institute Holdings Inc. （注）2025年" })?.en).toBe("M&A Research Institute Holdings Inc.");
    expect(formerName({ officialNameNote: "（定款上の商号　パーク24株式会社）" })).toBeNull();
    expect(formerName({})).toBeNull();
  });

  it("still finds a company by its former name in a filing", () => {
    expect(nameVariants("株式会社ヨドコウ（旧会社名：株式会社淀川製鋼所）")).toEqual(expect.arrayContaining(["ヨドコウ", "淀川製鋼所"]));
  });

  it("no registered name carries a cover note, and none is still its id", () => {
    const wrong = companies.filter((c) => splitCoverName(c.officialName).note || (c.nameEn && splitCoverName(c.nameEn).note) || /旧会社名/.test(c.name)
      || (c.name === c.id && c.officialName.normalize("NFKC").replace(/株式会社|\s/g, "").toLowerCase() !== c.id));
    expect(wrong.map((c) => c.id)).toEqual([]);
  });
});
