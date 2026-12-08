import { describe, expect, it } from "vitest";
import { buildCategoryIndex, orderPeersByPlacement } from "@/lib/industry-categories";
import type { Industry } from "@/types/industry";

function industry(id: Industry["id"], categories: Industry["categories"]): Industry {
  return {
    id,
    name: id,
    nameEn: id,
    description: "",
    structure: "chain",
    categories,
    sources: [],
    sourceIds: [],
    status: { state: "published" },
    updatedAt: "2026-12-08",
  };
}

describe("buildCategoryIndex (JCE-239, roadmap 42)", () => {
  it("lists categories in taxonomy order and counts only published placements", () => {
    const entries = buildCategoryIndex(
      [
        industry("semiconductors", [
          { id: "design", name: "設計", description: "", companyIds: ["a", "unpublished"], sourceIds: [] },
        ]),
        industry("automotive", [
          { id: "parts", name: "部品", description: "", companyIds: ["b", "c"], sourceIds: [] },
          { id: "tires", name: "タイヤ", description: "", companyIds: [], sourceIds: [] },
        ]),
      ],
      new Set(["a", "b", "c"]),
    );
    // automotive precedes semiconductors in INDUSTRY_IDS, whatever the input order.
    expect(entries.map((e) => `${e.industryId}/${e.categoryId}`)).toEqual([
      "automotive/parts",
      "automotive/tires",
      "semiconductors/design",
    ]);
    expect(entries.map((e) => e.companyCount)).toEqual([2, 0, 1]);
  });

  it("returns nothing for industries without researched categories", () => {
    expect(buildCategoryIndex([], new Set())).toEqual([]);
    expect(buildCategoryIndex([industry("automotive", [])], new Set())).toEqual([]);
  });
});

describe("orderPeersByPlacement (JCE-240, roadmap 43)", () => {
  it("puts same-category peers first, keeping each group's order", () => {
    const peers = [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }];
    expect(orderPeersByPlacement(peers, new Set(["c", "a"])).map((p) => p.id)).toEqual(["a", "c", "b", "d"]);
    expect(orderPeersByPlacement(peers, new Set()).map((p) => p.id)).toEqual(["a", "b", "c", "d"]);
  });
});
