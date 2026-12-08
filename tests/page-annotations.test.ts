import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PageAnnotations } from "@/components/annotations/page-annotations";

/**
 * 注釈の集約 (operator instruction 2026-12-08): annotations live in one quiet
 * block at the very bottom of the page, grouped under the section they belong
 * to. Groups with no notes are dropped, and a page with no notes renders
 * nothing at all.
 */
describe("page annotations", () => {
  it("renders groups under their section names, notes in order", () => {
    const html = renderToStaticMarkup(
      createElement(PageAnnotations, {
        groups: [
          { id: "annotations-overview", title: "概要", notes: ["背景画像は業界のイメージです。"] },
          {
            id: "annotations-human",
            title: "給与・待遇・人的資本",
            notes: ["対象期：2026年3月期（提出会社）。", "出典：有価証券報告書（EDINET）"],
          },
        ],
      }),
    );
    expect(html).toContain("注釈・出典");
    expect(html).toContain('id="annotations-overview"');
    expect(html).toContain("概要");
    expect(html).toContain("背景画像は業界のイメージです。");
    expect(html.indexOf("対象期")).toBeLessThan(html.indexOf("出典：有価証券報告書"));
  });

  it("drops groups with no notes", () => {
    const html = renderToStaticMarkup(
      createElement(PageAnnotations, {
        groups: [
          { id: "annotations-empty", title: "空のセクション", notes: [] },
          { id: "annotations-full", title: "財務推移", notes: ["単位は億円です。"] },
        ],
      }),
    );
    expect(html).not.toContain("空のセクション");
    expect(html).toContain("財務推移");
  });

  it("renders nothing when there are no notes at all", () => {
    const html = renderToStaticMarkup(
      createElement(PageAnnotations, {
        groups: [{ id: "annotations-empty", title: "空のセクション", notes: [] }],
      }),
    );
    expect(html).toBe("");
  });
});
