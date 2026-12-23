import { describe, expect, it } from "vitest";
import * as ft from "../scripts/pipeline/filing-texts/extract-filing-texts.mjs";
import * as expand from "../scripts/pipeline/filing-texts/expand-filing-texts.mjs";

// 合成フィクスチャのみ。実在の有報の原文は入れない。
const wrap = (element: string, inner: string) =>
  `<div><p>前の節</p><ix:nonNumeric contextRef="FilingDateInstant" name="${element}" escape="true">${inner}</ix:nonNumeric><p>次の節</p></div>`;

const sampleInner = [
  '<h3 class="smt_head2">１ 【見出し】</h3>',
  '<p class="smt_text2">本文の一段落目です。</p>',
  "<p>&#160;</p>",
  "<p>(1)　小見出し\n  の続き<br/>改行の後</p>",
  "<table><tr><td><p>区分</p></td><th>内容</th></tr><tr></tr><tr><td>Ａ&amp;Ｂ</td><td><p>一行目</p><p>二行目</p></td></tr></table>",
  '<p>最後の段落<img src="x.jpg"/></p>',
].join("");

describe("findTextBlock", () => {
  it("要素名で中身を取り、入れ子の ix:nonNumeric を数えて対応する閉じタグまでを返す", () => {
    const html = wrap(ft.RISKS_ELEMENT, `<p>外</p><ix:nonNumeric name="jpcrp_cor:Other">内</ix:nonNumeric><p>後</p>`);
    const block = ft.findTextBlock(html, ft.RISKS_ELEMENT)!;
    expect(block.html).toBe(`<p>外</p><ix:nonNumeric name="jpcrp_cor:Other">内</ix:nonNumeric><p>後</p>`);
    expect(block.continued).toBe(false);
    expect(ft.findTextBlock(html, ft.ISSUES_ELEMENT)).toBeNull();
  });

  it("continuedAt を持つ要素は継続ありとして知らせる", () => {
    const html = `<ix:nonNumeric name="${ft.ISSUES_ELEMENT}" continuedAt="c1"><p>a</p></ix:nonNumeric>`;
    expect(ft.findTextBlock(html, ft.ISSUES_ELEMENT)!.continued).toBe(true);
  });
});

describe("htmlToBlocks", () => {
  it("段落と表の構造を保ち、文字は原文のまま（余白段落・セルの無い行は落とす）", () => {
    const { blocks, images } = ft.htmlToBlocks(sampleInner);
    expect(blocks).toEqual([
      { type: "paragraph", text: "１ 【見出し】" },
      { type: "paragraph", text: "本文の一段落目です。" },
      { type: "paragraph", text: "(1)\u3000小見出し の続き\n改行の後" },
      {
        type: "table",
        rows: [
          ["区分", "内容"],
          ["Ａ&Ｂ", "一行目\n二行目"],
        ],
      },
      { type: "paragraph", text: "最後の段落" },
    ]);
    expect(images).toBe(1);
  });

  it("入れ子の表は外側のセルの文字に含める", () => {
    const { blocks } = ft.htmlToBlocks("<table><tr><td>外<table><tr><td>内1</td><td>内2</td></tr></table></td><td>右</td></tr></table>");
    expect(blocks).toEqual([{ type: "table", rows: [["外\n内1\n内2", "右"]] }]);
  });

  it("閉じていない表は失敗させる", () => {
    expect(() => ft.htmlToBlocks("<table><tr><td>a</td></tr>")).toThrow();
  });
});

describe("csvTextBlockValue", () => {
  const csv = [
    '"要素ID"\t"項目名"\t"値"',
    `"${ft.RISKS_ELEMENT}"\t"事業等のリスク"\t"本文に ""引用"" を含む"`,
    '"jpcrp_cor:Other"\t"他"\t"x"',
  ].join("\r\n");

  it("要素の値を取り、CSVの二重引用符エスケープを戻す", () => {
    expect(ft.csvTextBlockValue(`\ufeff${csv}`, ft.RISKS_ELEMENT)).toBe('本文に "引用" を含む');
  });

  it("要素が無い・2つ以上あるときは null", () => {
    expect(ft.csvTextBlockValue(csv, ft.ISSUES_ELEMENT)).toBeNull();
    const twice = `${csv}\r\n"${ft.RISKS_ELEMENT}"\t"事業等のリスク"\t"別"`;
    expect(ft.csvTextBlockValue(twice, ft.RISKS_ELEMENT)).toBeNull();
  });
});

describe("compareWithCsv", () => {
  const { blocks } = ft.htmlToBlocks(sampleInner);

  it("空白類（改行・NBSP・全角空白）だけが違う平文とは一致する", () => {
    const csv = "１ 【見出し】本文の一段落目です。\u00a0(1)小見出しの続き改行の後区分内容Ａ&Ｂ一行目二行目 最後の段落";
    expect(ft.compareWithCsv(blocks, csv)).toEqual({ match: true });
  });

  it("type=5 が消す本文中の「<…>」は type=1 側から除いて比べる", () => {
    const withTagLike = ft.htmlToBlocks("<p>&lt;事業A&gt;本文</p>").blocks;
    expect(withTagLike[0]).toEqual({ type: "paragraph", text: "<事業A>本文" });
        expect(ft.compareWithCsv(withTagLike, "本文")).toEqual({ match: true });
  });

  it("文字が違えば不一致と最初の差分位置を返す（全角半角は吸収しない）", () => {
    const csv = "１【見出し】本文の二段落目です。";
    expect(ft.compareWithCsv(blocks, csv)).toMatchObject({ match: false, position: "１【見出し】本文の".length });
    expect(ft.compareWithCsv(ft.htmlToBlocks("<p>Ａ</p>").blocks, "A").match).toBe(false);
  });

  it("取り漏れ（type=1 側が短い）も不一致にする", () => {
    const result = ft.compareWithCsv(ft.htmlToBlocks("<p>前半</p>").blocks, "前半後半");
    expect(result).toEqual({ match: false, position: 2, extractedLength: 2, csvLength: 4 });
  });
});

describe("filingTextsSchema", () => {
  const entry = {
    fiscalYear: "2026年3月期",
    periodEnd: "2026-03-31",
    docId: "S100ABCD",
    sourceId: "yuho-2026",
    retrievedAt: "2026-12-19",
    issues: { element: ft.ISSUES_ELEMENT, blocks: [{ type: "paragraph", text: "本文" }] },
    risks: { element: ft.RISKS_ELEMENT, blocks: [{ type: "table", rows: [["a", ""]] }] },
  };

  it("設計書の形を受け入れる", () => {
    expect(ft.filingTextsSchema.safeParse({ "example-company": entry }).success).toBe(true);
    expect(ft.filingTextEntrySchema.safeParse({ ...entry, risks: undefined }).success).toBe(true);
  });

  it.each([
    ["U+FFFD を含む段落", { issues: { element: ft.ISSUES_ELEMENT, blocks: [{ type: "paragraph", text: "文字\ufffd化け" }] } }],
    ["U+FFFD を含むセル", { risks: { element: ft.RISKS_ELEMENT, blocks: [{ type: "table", rows: [["\ufffd"]] }] } }],
    ["空の段落", { issues: { element: ft.ISSUES_ELEMENT, blocks: [{ type: "paragraph", text: " \n" }] } }],
    ["空の表", { risks: { element: ft.RISKS_ELEMENT, blocks: [{ type: "table", rows: [["", " "]] }] } }],
    ["ブロックが無い", { issues: { element: ft.ISSUES_ELEMENT, blocks: [] } }],
    ["要素名の取り違え", { issues: { element: ft.RISKS_ELEMENT, blocks: [{ type: "paragraph", text: "本文" }] } }],
    ["docId の形式違い", { docId: "E00792" }],
    ["決算期の形式違い", { fiscalYear: "FY2026" }],
    ["未知のキー", { summary: "要約" }],
    ["未知のブロック種別", { issues: { element: ft.ISSUES_ELEMENT, blocks: [{ type: "heading", text: "見出し" }] } }],
  ])("拒否: %s", (_label, patch) => {
    expect(ft.filingTextEntrySchema.safeParse({ ...entry, ...patch }).success).toBe(false);
  });

  it("issues と risks のどちらも無い会社は拒否する", () => {
    expect(ft.filingTextEntrySchema.safeParse({ ...entry, issues: undefined, risks: undefined }).success).toBe(false);
  });

  it("会社 id が kebab-case でなければ拒否する", () => {
    expect(ft.filingTextsSchema.safeParse({ Example_Company: entry }).success).toBe(false);
  });
});

describe("expand-filing-texts", () => {
  it("zip内ファイル名から書類種別・EDINETコード・期末・提出日を取る", () => {
    expect(
      expand.parseFilingFileName("XBRL/PublicDoc/0101010_honbun_jpcrp030000-asr-001_E00792-000_2026-03-31_02_2026-08-31_ixbrl.htm"),
    ).toEqual({ taxonomy: "jpcrp030000", form: "asr", edinetCode: "E00792", periodEnd: "2026-03-31", submittedAt: "2026-08-31" });
    expect(expand.parseFilingFileName("PublicDoc/0000000_header.htm")).toBeNull();
  });

  it("保存段落・セルが原文HTMLの部分文字列であることを、正規化の上で確かめる", () => {
    const { blocks } = ft.htmlToBlocks(sampleInner);
    expect(expand.verifyBlocksSubstring(blocks, sampleInner)).toEqual({ checked: 8, failed: [] });
    const altered = [{ type: "paragraph", text: "本文の二段落目です。" }];
    expect(expand.verifyBlocksSubstring(altered, sampleInner).failed).toHaveLength(1);
    // 空白だけのセルは検証対象外。
    expect(expand.verifyBlocksSubstring([{ type: "table", rows: [["", "区分"]] }], sampleInner).checked).toBe(1);
  });

  it("rowspan/colspan・画像・入れ子・セル数ばらつきを数える", () => {
    const html =
      '<p><img src="a.jpg"/></p><ix:nonNumeric name="jpcrp_cor:Other">内</ix:nonNumeric>' +
      '<table><tr><td rowspan="2">a</td><td colspan="2">b</td></tr><tr><td>c</td></tr></table>';
    const { blocks } = ft.htmlToBlocks(html);
    expect(expand.scanResidualIssues(html, blocks)).toMatchObject({
      rowspan: 1,
      colspan: 1,
      images: 1,
      nestedTextBlocks: 1,
      tablesWithVaryingCellCounts: 1,
    });
  });

  it("長さ分布を出す", () => {
    expect(expand.lengthStats([10, 20, 30, 40])).toMatchObject({ count: 4, min: 10, median: 30, max: 40, mean: 25 });
    expect(expand.lengthStats([])).toBeNull();
  });
});
