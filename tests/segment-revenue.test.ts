import { describe, expect, it } from "vitest";
import { mapSegmentsToBusinesses, memberLabels, namedSegmentFacts, priorRecordFor, regionalAbsence, regionalFields, regionalNoteOf, regionalRevenueFromText, segmentRevenueBlock, segmentRevenueFacts, segmentRevenuePreviousBlock } from "../scripts/pipeline/segment-revenue.mjs";

/**
 * Segment revenue from the XBRL (JCE-038). The rows are shaped as A&Aマテリアル's FY2025 filing tags them (probe of
 * 2026-11-09): two reportable segments, the その他 member, the filing's own totals, and a 調整額 of "－".
 */
const P = "jpcrp030000-asr_E01163-000";
const row = (context: string, value: string, element = "jpcrp_cor:RevenuesFromExternalCustomers", name = "外部顧客への売上高") => ({
  要素ID: element,
  項目名: name,
  コンテキストID: `CurrentYearDuration${context ? `_${context}` : ""}`,
  単位: "円",
  値: value,
});
const filing = [
  row(`${P}ConstructionAndBuildingMaterialsReportableSegmentsMember`, "23067000000"),
  row(`${P}IndustrialGoodsAndEngineeringReportableSegmentsMember`, "22575000000"),
  row("ReportableSegmentsMember", "45643000000"), // as printed: one 百万円 of rounding
  row("OperatingSegmentsNotIncludedInReportableSegmentsAndOtherRevenueGeneratingBusinessActivitiesMember", "56000000"),
  row("TotalOfReportableSegmentsAndOthersMember", "45700000000"),
  row("ReconcilingItemsMember", "－"),
  row("", "45700000000"),
  // A prior year and the 提出会社 must not be read.
  { ...row(`${P}ConstructionAndBuildingMaterialsReportableSegmentsMember`, "1"), コンテキストID: `Prior1YearDuration_${P}ConstructionAndBuildingMaterialsReportableSegmentsMember` },
];

const lab = `<link:linkbase>
<link:loc xlink:type="locator" xlink:href="x.xsd#${P}_ConstructionAndBuildingMaterialsReportableSegmentsMember" xlink:label="A"/>
<link:label xlink:type="resource" xlink:label="label_A" xlink:role="http://www.xbrl.org/2003/role/label" xml:lang="ja">建設・建材事業</link:label>
<link:label xlink:type="resource" xlink:label="label_A" xlink:role="http://www.xbrl.org/2003/role/verboseLabel" xml:lang="ja">建設・建材事業 [メンバー]</link:label>
<link:labelArc xlink:type="arc" xlink:from="A" xlink:to="label_A"/>
<link:loc xlink:type="locator" xlink:href="x.xsd#${P}_IndustrialGoodsAndEngineeringReportableSegmentsMember" xlink:label="B"/>
<link:label xlink:type="resource" xlink:label="label_B" xlink:role="http://www.xbrl.org/2003/role/label" xml:lang="ja">工業製品・エンジニアリング事業</link:label>
<link:labelArc xlink:type="arc" xlink:from="B" xlink:to="label_B"/>
</link:linkbase>`;

const businesses = [
  { id: "construction-materials", name: "建設・建材事業", shortName: "建設・建材" },
  { id: "industrial-products-engineering", name: "工業製品・エンジニアリング" },
  { id: "other", name: "その他" },
];

describe("segmentRevenueFacts", () => {
  it("reads the current year's members and checks them against the filing's own total", () => {
    const facts = segmentRevenueFacts(filing)!;
    expect(facts.label).toBe("外部顧客への売上高");
    expect(facts.items.map((i) => [i.other, i.amount])).toEqual([[false, 23067000000], [false, 22575000000], [true, 56000000]]);
  });

  it("refuses a set that does not add up (a member from another axis mixed in)", () => {
    expect(segmentRevenueFacts([...filing, row(`${P}JapanMember`, "1000")])).toBeNull();
  });

  it("reads the IFRS element and drops its （IFRS） suffix", () => {
    const ifrs = filing.map((r) => ({ ...r, 要素ID: "jpigp_cor:RevenueFromExternalCustomersIFRS", 項目名: "外部顧客への売上収益（IFRS）" }));
    expect(segmentRevenueFacts(ifrs)?.label).toBe("外部顧客への売上収益");
  });

  it("returns nothing for a filing that tags no segments (US GAAP)", () => {
    expect(segmentRevenueFacts([row("", "1000", "jppfs_cor:NetSales", "売上高")])).toBeNull();
  });
});

describe("mapSegmentsToBusinesses", () => {
  const labels = memberLabels([lab]);

  it("takes the standard Japanese label, not the verbose one", () => {
    expect(labels.get(`${P}_ConstructionAndBuildingMaterialsReportableSegmentsMember`)).toBe("建設・建材事業");
  });

  it("matches by the filing's name, with or without 事業, and その他 to その他", () => {
    expect(mapSegmentsToBusinesses(segmentRevenueFacts(filing)!, labels, businesses)).toEqual({
      items: [
        { businessId: "construction-materials", amount: 23067000000 },
        { businessId: "industrial-products-engineering", amount: 22575000000 },
        { businessId: "other", amount: 56000000 },
      ],
    });
  });

  it("gives up when a segment with an amount has no business of that name", () => {
    const renamed = [{ ...businesses[0], name: "建材", shortName: undefined }, businesses[1], businesses[2]];
    expect(mapSegmentsToBusinesses(segmentRevenueFacts(filing)!, labels, renamed)).toHaveProperty("problem");
  });
});

describe("segmentRevenueFacts — AGC's IFRS spelling", () => {
  const A = "jpcrp030000-asr_E01122-000";
  const r = (member: string, value: string) => ({ 要素ID: "jpigp_cor:SalesToExternalCustomersIFRS", 項目名: "外部顧客への売上高（IFRS）", コンテキストID: `CurrentYearDuration_${member}`, 単位: "円", 値: value });
  it("reads members without 'ReportableSegment' and checks the total that includes その他", () => {
    const rows = [
      r(`${A}GlassReportableSegmentMember`, "438811000000"),
      r(`${A}AutomotiveReportableSegmentMember`, "520324000000"),
      r(`${A}ElectronicsMember`, "353227000000"),
      r(`${A}ChemicalsMember`, "579487000000"),
      r(`${A}LifescienceReportableSegmentMember`, "129420000000"),
      r(`${A}CeramicsOthersMember`, "37560000000"),
      r("TotalOfReportableSegmentsAndOthersMember", "2058832000000"),
      r("ReconcilingItemsMember", "－"),
    ];
    const facts = segmentRevenueFacts(rows)!;
    expect(facts.label).toBe("外部顧客への売上高");
    expect(facts.items).toHaveLength(6);
  });
});

describe("segmentRevenueFacts — the prior year's column of the same note (JCE-097)", () => {
  const prow = (context: string, value: string) => ({
    要素ID: "jpcrp_cor:RevenuesFromExternalCustomers",
    項目名: "外部顧客への売上高",
    コンテキストID: `Prior1YearDuration${context ? `_${context}` : ""}`,
    単位: "円",
    値: value,
  });
  const priorFiling = [
    prow(`${P}ConstructionAndBuildingMaterialsReportableSegmentsMember`, "20000000000"),
    prow(`${P}IndustrialGoodsAndEngineeringReportableSegmentsMember`, "21000000000"),
    prow("ReportableSegmentsMember", "41000000000"),
    prow("OperatingSegmentsNotIncludedInReportableSegmentsAndOtherRevenueGeneratingBusinessActivitiesMember", "50000000"),
    prow("TotalOfReportableSegmentsAndOthersMember", "41050000000"),
  ];

  it("reads the prior year's members and checks them against the prior year's own total", () => {
    const facts = segmentRevenueFacts(priorFiling, "Prior1YearDuration")!;
    expect(facts.items.map((i) => [i.other, i.amount])).toEqual([[false, 20000000000], [false, 21000000000], [true, 50000000]]);
  });

  it("keeps the two years apart: each period reads only its own contexts", () => {
    const both = [...filing.slice(0, -1), ...priorFiling]; // the fixture's stray prior row would double-tag a member
    expect(segmentRevenueFacts(both)?.items.map((i) => i.amount)).toEqual([23067000000, 22575000000, 56000000]);
    expect(segmentRevenueFacts(both, "Prior1YearDuration")?.items.map((i) => i.amount)).toEqual([20000000000, 21000000000, 50000000]);
  });

  it("refuses a prior set that does not add up to either of the filing's totals", () => {
    const broken = priorFiling.map((r) => (r.コンテキストID.includes("ConstructionAndBuildingMaterials") ? { ...r, 値: "1" } : r));
    expect(segmentRevenueFacts(broken, "Prior1YearDuration")).toBeNull();
  });

  it("names the prior members from the same linkbase", () => {
    const named = namedSegmentFacts(priorFiling, [lab], "Prior1YearDuration")!;
    expect(named.items.map((i) => i.name)).toEqual(["建設・建材事業", "工業製品・エンジニアリング事業", "その他"]);
  });
});

describe("segmentRevenuePreviousBlock and priorRecordFor (JCE-097)", () => {
  const priorFacts = {
    label: "外部顧客への売上高",
    items: [
      { member: "a", other: false, amount: 20_000_000_000, name: "建設・建材事業" },
      { member: "b", other: false, amount: 21_000_000_000, name: "工業製品・エンジニアリング事業" },
      { member: "c", other: true, amount: 50_000_000, name: "その他" },
    ],
  };
  const year = (revenue: number | null) => ({ fiscalYear: "2025年3月期", periodEnd: "2025-03-31", revenue });

  it("builds the prior block when every member maps and the sum fits the prior revenue", () => {
    expect(segmentRevenuePreviousBlock(priorFacts, businesses, year(45_700_000_000))).toEqual({
      fiscalYear: "2025年3月期",
      periodEnd: "2025-03-31",
      items: [
        { businessId: "construction-materials", amount: 20_000_000_000 },
        { businessId: "industrial-products-engineering", amount: 21_000_000_000 },
        { businessId: "other", amount: 50_000_000 },
      ],
    });
  });

  it("refuses a prior set that adds up to more than the prior revenue line", () => {
    expect(segmentRevenuePreviousBlock(priorFacts, businesses, year(30_000_000_000))).toBeNull();
  });

  it("refuses the whole prior set when one member's name matches no business (a renamed segment)", () => {
    const renamed = { ...priorFacts, items: priorFacts.items.map((i) => (i.member === "a" ? { ...i, name: "建材ソリューション事業" } : i)) };
    expect(segmentRevenuePreviousBlock(renamed, businesses, year(45_700_000_000))).toBeNull();
  });

  it("picks the record a normal twelve months before the segment year, and nothing else", () => {
    const records = [
      { fiscalYear: "2024年3月期", periodEnd: "2024-03-31" },
      { fiscalYear: "2025年3月期", periodEnd: "2025-03-31" },
      { fiscalYear: "2026年3月期", periodEnd: "2026-03-31" },
    ];
    expect(priorRecordFor(records, "2026-03-31")?.fiscalYear).toBe("2025年3月期");
    expect(priorRecordFor(records, "2024-03-31")).toBeNull(); // no earlier record
    const skipped = [records[0], records[2]];
    expect(priorRecordFor(skipped, "2026-03-31")).toBeNull(); // a missing year between them
    const short = [records[0], { fiscalYear: "2025年9月期", periodEnd: "2025-09-30" }, records[2]];
    expect(priorRecordFor(short, "2026-03-31")).toBeNull(); // a fiscal-year change in between
  });
});

describe("regionalRevenueFromText", () => {
  // As EDINET's CSV gives アイシン's FY2025 note (probe of 2026-11-09).
  const aisin = "(4）地域に関する情報①　外部顧客に対する売上収益   （単位：百万円） 　前連結会計年度（自　2024年４月１日　　至　2025年３月31日）　当連結会計年度（自　2025年４月１日　　至　2026年３月31日）日本2,175,2162,316,889米国839,538941,282中国639,548588,382その他1,241,8021,271,209合計4,896,1045,117,764（注）　売上収益は顧客の所在地を基礎としています。 ②　非流動資産   （単位：百万円） 前連結会計年度（2025年３月31日）当連結会計年度（2026年３月31日）日本923,870890,313合計1,581,6911,599,420";
  // AGC's note as EDINET gives it: 「地域別」 heads the non-current assets too, after the revenue table.
  const agc = "（4）地域別セグメント　各年度の売上高の地域別内訳は以下のとおりであります。（単位：百万円） 前連結会計年度（自　2024年1月1日至　2024年12月31日）当連結会計年度（自　2025年1月1日至　2025年12月31日）日本649,856652,144アジア668,218646,856アメリカ256,889244,006ヨーロッパ492,639515,825合計2,067,6032,058,832（注）　売上高は、各拠点の所在地によっております。 　各年度の非流動資産の地域別内訳は以下のとおりであります。（単位：百万円） 前連結会計年度末（2024年12月31日）当連結会計年度末（2025年12月31日）日本464,705533,869アジア781,918775,248アメリカ83,38476,808ヨーロッパ336,716388,243合計1,666,7241,774,169";

  it("reads the current year's column and marks 日本", () => {
    expect(regionalRevenueFromText(aisin, 5_117_764_000_000)).toEqual({
      items: [
        { region: "日本", domestic: true, amount: 2_316_889_000_000 },
        { region: "米国", domestic: false, amount: 941_282_000_000 },
        { region: "中国", domestic: false, amount: 588_382_000_000 },
        { region: "その他", domestic: false, amount: 1_271_209_000_000 },
      ],
    });
    expect(regionalRevenueFromText(agc, 2_058_832_000_000)?.items.map((i) => i.region)).toEqual(["日本", "アジア", "アメリカ", "ヨーロッパ"]);
  });

  it("refuses a table whose 合計 is not the consolidated revenue", () => {
    expect(regionalRevenueFromText(aisin, 4_896_104_000_000)).toBeNull();
  });

  it("refuses a two-level table read flat (a region name printed twice)", () => {
    const twoLevel = "地域ごとの情報(単位:百万円)日本600アジア中国100その他50米州米国200その他50合計1,000";
    expect(regionalRevenueFromText(twoLevel, 1_000_000_000)).toBeNull();
  });

  // As EDINET's CSV gives them (probe of 2026-12-24): a total named 計 or by the revenue line, the unit in a column head (JCE-345).
  const asFiled = {
    toyota: "（３）地域に関する情報 外部顧客への営業収益及び非流動資産の地域別内訳は、以下のとおりです。 ①外部顧客への営業収益 金額：百万円３月31日に終了した１年間2025年 2026年日本10,719,120 10,985,614米国16,981,710 18,493,969その他20,335,874 21,205,369合計48,036,704 50,684,952 ②非流動資産 金額：百万円３月31日2025年 2026年日本6,246,879 6,525,712米国7,242,318 8,388,696その他4,214,833 4,874,091合計17,704,029 19,788,499",
    mitsubishi: "【地域別情報】前連結会計年度及び当連結会計年度における収益、非流動資産は以下のとおりです。 前連結会計年度（百万円）当連結会計年度（百万円）収益 日本9,134,6888,939,316 アメリカ3,007,5213,475,425 シンガポール1,735,8681,953,592 オーストラリア821,561805,608 オランダ735,358728,806 その他3,182,6053,013,248合計18,617,60118,915,995非流動資産（金融資産、繰延税金資産及び退職後給付資産を除く） オーストラリア1,034,2471,206,418 カナダ685,263986,344 日本899,941920,373 オランダ788,580903,080 その他1,002,7381,248,177合計4,410,7695,264,392",
    sony: "【地域別情報】 顧客の所在国又は地域別に分類した2024年度及び2025年度における売上高ならびに2025年３月31日及び2026年３月31日現在の非流動資産（有形固定資産、使用権資産、のれん、コンテンツ資産及びその他の無形資産）は以下のとおりです。項目2024年度2025年度金額（百万円）金額（百万円）売上高： 日本1,322,2091,333,202米国4,127,7954,064,440欧州2,630,9342,826,805中国1,244,1151,428,677アジア・太平洋地域1,640,5821,694,889その他地域1,069,2821,131,607 計12,034,91712,479,620 項目2025年３月31日2026年３月31日金額（百万円）金額（百万円）非流動資産（有形固定資産、使用権資産、のれん、コンテンツ資産及びその他の無形資産）： 日本2,090,6521,919,158米国2,915,1833,328,940欧州989,6791,119,027中国27,37229,899アジア・太平洋地域233,895243,264その他地域207,545229,961 計6,464,3266,870,249",
    hitachi: "(2) 地域別情報 前連結会計年度及び当連結会計年度における、仕向地別の外部顧客向け売上収益は下記のとおりです。 (単位：百万円) 前連結会計年度(自 2024年4月 1日 至 2025年3月31日)当連結会計年度(自 2025年4月 1日 至 2026年3月31日)日本3,779,2033,912,854北米1,528,0151,653,812欧州1,902,6172,274,956アジア1,843,2791,915,940その他の地域730,256829,219海外売上収益6,004,1676,673,927売上収益9,783,37010,586,781",
    kubota: "(3) 地域別情報仕向地別の外部顧客に対する売上高は次のとおりです。(単位：百万円) 前年度(自 2024年１月１日至 2024年12月31日)当年度(自 2025年１月１日至 2025年12月31日)日本632,476685,184北米1,272,5031,218,454欧州334,079348,954アジア(日本除く)680,514672,460その他96,70993,839計3,016,2813,018,891",
  };

  it("reads tables that close with 計 or the revenue line, whatever heads them (JCE-345)", () => {
    const read = (text: string, revenue: number) => regionalRevenueFromText(text, revenue * 1_000_000)?.items.map((i) => [i.region, i.amount / 1_000_000]);
    expect(read(asFiled.toyota, 50_684_952)).toEqual([["日本", 10_985_614], ["米国", 18_493_969], ["その他", 21_205_369]]);
    expect(read(asFiled.mitsubishi, 18_915_995)).toEqual([["日本", 8_939_316], ["アメリカ", 3_475_425], ["シンガポール", 1_953_592], ["オーストラリア", 805_608], ["オランダ", 728_806], ["その他", 3_013_248]]);
    expect(read(asFiled.sony, 12_479_620)).toEqual([["日本", 1_333_202], ["米国", 4_064_440], ["欧州", 2_826_805], ["中国", 1_428_677], ["アジア・太平洋地域", 1_694_889], ["その他地域", 1_131_607]]);
    // 海外売上収益 is the sum of the rows above it, not a region.
    expect(read(asFiled.hitachi, 10_586_781)).toEqual([["日本", 3_912_854], ["北米", 1_653_812], ["欧州", 2_274_956], ["アジア", 1_915_940], ["その他の地域", 829_219]]);
    expect(read(asFiled.kubota, 3_018_891)).toEqual([["日本", 685_184], ["北米", 1_218_454], ["欧州", 348_954], ["アジア(日本除く)", 672_460], ["その他", 93_839]]);
  });

  it("refuses them when either column does not close, or the total is not the consolidated revenue", () => {
    expect(regionalRevenueFromText(asFiled.toyota, 48_036_704_000_000)).toBeNull();
    expect(regionalRevenueFromText(asFiled.toyota.replace("18,493,969", "18,493,869"), 50_684_952_000_000)).toBeNull();
    expect(regionalRevenueFromText(asFiled.toyota.replace("16,981,710", "16,981,810"), 50_684_952_000_000)).toBeNull();
  });

  it("returns nothing when the note omits the table", () => {
    expect(regionalRevenueFromText("本邦の外部顧客への売上高が連結損益計算書の売上高の90％を超えるため、地域ごとの情報の記載を省略しております。", 1_000_000_000)).toBeNull();
  });
});

describe("regionalRevenueFromText — regions laid out across (JCE-345)", () => {
  // As filed (probe of 2026-12-24).
  const honda = "(単位：百万円) 日本 米国 その他 計 売上収益2,845,609 11,388,564 7,454,594 21,688,767 非流動資産 (金融商品を除く)3,329,692 5,441,006 1,699,183 10,469,881  当連結会計年度(自 2025年４月１日　至 2026年３月31日)(単位：百万円) 日本 米国 その他 計 売上収益2,882,484 11,160,904 7,753,222 21,796,610 非流動資産 (金融商品を除く)3,212,461 5,834,391 1,722,783 10,769,635";
  const nipponSteel = "前連結会計年度(自  2024年４月１日  至  2025年３月31日) (単位：百万円)日本海外   合計北米アジアその他5,109,7713,585,755498,7542,076,5581,010,4428,695,526  当連結会計年度(自  2025年４月１日  至  2026年３月31日)(単位：百万円)日本海外   合計北米アジアその他4,860,1475,203,0692,005,4761,848,7731,348,81810,063,216  （表示方法の変更）";
  const read = (text: string, millions: number) => regionalRevenueFromText(text, millions * 1_000_000)?.items.map((i) => [i.region, i.amount / 1_000_000]) ?? null;

  it("reads the current year's row, one figure per head", () => {
    expect(read(honda, 21_796_610)).toEqual([["日本", 2_882_484], ["米国", 11_160_904], ["その他", 7_753_222]]);
  });

  it("reads 海外 broken down again, and lists its regions instead of 海外", () => {
    expect(read(nipponSteel, 10_063_216)).toEqual([["日本", 4_860_147], ["北米", 2_005_476], ["アジア", 1_848_773], ["その他", 1_348_818]]);
  });

  it("refuses a head it does not know, a figure that breaks a sum, and another revenue", () => {
    expect(read(honda.replaceAll("米国", "新地域"), 21_796_610)).toBeNull();
    expect(read(honda.replace("11,160,904", "11,170,904"), 21_796_610)).toBeNull();
    expect(read(nipponSteel.replace("2,005,476", "2,015,476"), 10_063_216)).toBeNull();
    expect(read(honda, 21_000_000)).toBeNull();
  });
});

describe("regionalRevenueFromText — the ways filings run figures together (JCE-345)", () => {
  // As filed (probe of 130 notes, 2026-12-24).
  const read = (text: string, yen: number) => regionalRevenueFromText(text, yen)?.items.map((i) => [i.region, i.amount / 1_000_000]) ?? null;

  it("cuts a figure under a thousand by the number of heads (大同工業)", () => {
    const note = "地域ごとの情報(1）売上高（単位：百万円） 日本アジア北米南米欧州その他合計23,14119,0184,5255,5444,80448057,515 （";
    expect(read(note, 57515000000)).toEqual([["日本", 23_141], ["アジア", 19_018], ["北米", 4_525], ["南米", 5_544], ["欧州", 4_804], ["その他", 480]]);
    expect(read(note.replace("4,525", "4,625"), 57_515_000_000)).toBeNull();
  });

  it("reads figures with two commas, and その他アジア as one head (メルフ)", () => {
    const note = "地域ごとの情報(1）売上高（単位：千円） 日本韓国中国その他アジアヨーロッパ北米その他合計77,472,6643,573,9148,355,7745,481,3481,487,05310,229,723245,262106,845,741（注";
    expect(read(note, 106845741000)).toEqual([["日本", 77_472.664], ["韓国", 3_573.914], ["中国", 8_355.774], ["その他アジア", 5_481.348], ["ヨーロッパ", 1_487.053], ["北米", 10_229.723], ["その他", 245.262]]);
  });

  it("reads a region with an exclusion in its name (平河ヒューテック)", () => {
    const note = "地域ごとの情報(1）売上高（単位：百万円） 日本アメリカ中国アジア（中国除く）その他合計15,6947,2169,2906,02319938,423（注";
    expect(read(note, 38423000000)).toEqual([["日本", 15_694], ["アメリカ", 7_216], ["中国", 9_290], ["アジア(中国除く)", 6_023], ["その他", 199]]);
  });

  it("reads 連結計 as the total (パナソニック)", () => {
    const note = "(4）地域に関する情報 地域別の売上高（顧客の所在地別に分類）及び非流動資産（持分法で会計処理されている投資、金融資産、繰延税金資産及び確定給付資産の純額を除く）は、次のとおりです。 ① 売上高（単位：百万円） 前連結会計年度（自 2024年４月１日至 2025年３月31日）当連結会計年度（自 2025年４月１日至 2026年３月31日）日本3,420,2443,203,383米州1,840,5861,737,056欧州969,767922,519アジア・中国他2,227,5882,185,764連結計8,458,1858,048,722米州";
    expect(read(note, 8048722000000)).toEqual([["日本", 3_203_383], ["米州", 1_737_056], ["欧州", 922_519], ["アジア・中国他", 2_185_764]]);
  });

  it("skips the 海外 heading that carries no figure (富士通)", () => {
    const note = "（５）地域ごとの情報① 外部収益 前年度（自 2024年4月 1日 至 2025年3月31日） 当年度（自 2025年4月 1日 至 2026年3月31日） 百万円 百万円国内（日本）2,512,827 2,541,607海外 欧州633,244 580,838アメリカ179,552 187,583アジアパシフィック177,109 152,652東アジア42,388 35,096その他4,996 5,195合計3,550,116 3,502,971 （";
    expect(read(note, 3502971000000)).toEqual([["国内(日本)", 2_541_607], ["欧州", 580_838], ["アメリカ", 187_583], ["アジアパシフィック", 152_652], ["東アジア", 35_096], ["その他", 5_195]]);
  });

  it("keeps a note number out of the figure (帝人)", () => {
    const note = "(4) 地域別に関する情報 売上収益及び非流動資産の地域別内訳は、以下のとおりです。① 外部顧客への売上収益（注）1 （単位：百万円） 前連結会計年度（自 2024年4月 1日 至 2025年3月31日） 当連結会計年度（自 2025年4月 1日 至 2026年3月31日）日本409,141395,472中国174,754170,772アメリカ182,65992,074アジア89,18595,409米州（注）237,5428,482欧州他（注）3112,190110,982合計1,005,471873,190（注";
    expect(read(note, 873190000000)).toEqual([["日本", 395_472], ["中国", 170_772], ["アメリカ", 92_074], ["アジア", 95_409], ["米州", 8_482], ["欧州他", 110_982]]);
  });

  it("reads 日本 and 海外 alone, from the revenue table and not the assets (SBI)", () => {
    const note = "非流動資産及び外部顧客からの収益の地域別内訳は、次のとおりであります。 非流動資産 前期末（2025年３月31日） 当期末（2026年３月31日） 百万円 百万円日本453,694 477,948韓国113,347 937その他42,499 39,546合計609,540 518,431（注）非流動資産は、資産の所在地により区分しており、金融資産、繰延税金資産、退職給付に係る資産及び保険契約から生じる権利を含んでおりません。 外部顧客からの収益 前期（自2024年４月１日至2025年３月31日） 当期（自2025年４月１日至2026年３月31日） 百万円 百万円日本1,171,553 1,562,962海外272,180 333,645合計1,443,733 1,896,607（注";
    expect(read(note, 1896607000000)).toEqual([["日本", 1_562_962], ["海外", 333_645]]);
  });
});

describe("segmentRevenueFacts — その他 inside the reportable segments (愛知製鋼)", () => {
  const A = "jpcrp030000-asr_E01234-000";
  const r = (member: string, value: string) => ({ 要素ID: "jpigp_cor:RevenueFromExternalCustomersIFRS", 項目名: "外部顧客への売上収益（IFRS）", コンテキストID: `CurrentYearDuration_${member}`, 単位: "円", 値: value });
  it("counts OtherReportableSegmentsMember in the reportable total and names it その他", () => {
    const rows = [
      r(`${A}HaganeCompanyReportableSegmentMember`, "105567000000"),
      r(`${A}StainlessCompanyReportableSegmentMember`, "38897000000"),
      r(`${A}KitaeruCompanyReportableSegmentMember`, "134823000000"),
      r(`${A}SmartCompanyReportableSegmentMember`, "22107000000"),
      r("OtherReportableSegmentsMember", "2945000000"),
      r("ReportableSegmentsMember", "304341000000"),
    ];
    const facts = segmentRevenueFacts(rows)!;
    expect(facts.items).toHaveLength(5);
    const mapped = mapSegmentsToBusinesses(facts, new Map(), [{ id: "other", name: "その他" }]);
    expect(mapped).toHaveProperty("problem"); // the four companies have no label here: nothing is guessed
  });
});

describe("segmentRevenueBlock", () => {
  const facts = {
    label: "外部顧客への売上高",
    items: [
      { member: "a", other: false, amount: 8_155_625_000_000, name: "国内保険事業" },
      { member: "b", other: false, amount: 3_523_786_000_000, name: "海外保険事業" },
    ],
  };
  const businesses = [{ id: "domestic", name: "国内保険事業" }, { id: "overseas", name: "海外保険事業" }];
  const year = (revenue: number) => ({ fiscalYear: "2026年3月期", periodEnd: "2026-03-31", revenue });

  it("refuses segments that add up to more than the revenue line (第一生命: 経常収益 against 保険料等収入)", () => {
    expect(segmentRevenueBlock(facts, businesses, year(6_944_066_000_000), "yuho-2026")).toBeNull();
  });

  it("keeps segments that fit within the revenue line", () => {
    expect(segmentRevenueBlock(facts, businesses, year(11_700_000_000_000), "yuho-2026")?.items).toHaveLength(2);
  });
});

describe("regionalAbsence — the filing's own reason (JCE-351)", () => {
  it("reads what the sales paragraph says, not the assets paragraph", () => {
    expect(regionalAbsence("地域ごとの情報(1)売上高本邦の外部顧客への売上高が連結損益計算書の売上高の90％を超えるため、記載を省略しております。(2)有形固定資産本邦以外に所在している有形固定資産がないため、")).toBe("mostly-home");
    expect(regionalAbsence("(４）地域別に関する情報当社グループにおける本邦からの売上収益の額が全体の90％を超えているため、また、当社グループの非流動資産はほぼ全てが本邦にあることから、地域ごとの情報は省略しております。")).toBe("mostly-home");
    expect(regionalAbsence("(4）地域別に関する情報①外部顧客への収益の地域別情報本邦の外部顧客への売上収益が連結損益計算書の売上収益の大部分を占めるため、記載を省略しております。②非流動資産日本12,345")).toBe("mostly-home");
    expect(regionalAbsence("地域ごとの情報(1)売上高本邦以外の外部顧客への売上高がないため、該当事項はありません。(2)有形固定資産本邦に所在している有形固定資産の金額が90％を超える")).toBe("home-only");
    expect(regionalAbsence("(4)外部顧客への売上収益の地域別情報「27.売上収益」に記載しております。(5)非流動資産の地域別情報日本1,234")).toBe("other-note");
  });

  it("never gives a reason where a table is printed or nothing was found", () => {
    expect(regionalAbsence("地域ごとの情報(1)売上高(単位：百万円)日本アジア北米欧州その他合計中国その他162,61427,61515,8335,4171,291－212,772(注)")).toBe("unread");
    expect(regionalAbsence("地域ごとの情報（2）有形固定資産」の組替えを行っております。")).toBe("unread");
    expect(regionalAbsence(null)).toBe("no-note");
    const year = { fiscalYear: "2026年3月期", periodEnd: "2026-03-31", revenue: 212_772_000_000 };
    expect(regionalFields("地域ごとの情報(1)売上高(単位：百万円)日本アジア162,61427,615", year, "yuho-2026")).toEqual({});
    expect(regionalFields("地域ごとの情報(1)売上高本邦以外の外部顧客への売上高がないため、記載を省略しております。", year, "yuho-2026")).toEqual({
      regionalRevenueAbsence: { fiscalYear: "2026年3月期", periodEnd: "2026-03-31", reason: "home-only", sourceIds: ["yuho-2026"], locator: "【関連情報】（地域ごとの情報）" },
    });
  });

  it("starts at the heading, not at a later sentence that names it", () => {
    const rows = [{ "要素ID": "jpcrp_cor:NotesSegmentInformationEtcConsolidatedFinancialStatementsTextBlock", "コンテキストID": "CurrentYearDuration", "値": "２．地域ごとの情報(1)売上高本邦の外部顧客への売上高が90％を超える。(表示方法の変更)「２．地域ごとの情報（2）有形固定資産」の組替えを行っております。" }];
    expect(regionalNoteOf(rows)).toMatch(/^地域ごとの情報\(1\)売上高/);
  });
});
